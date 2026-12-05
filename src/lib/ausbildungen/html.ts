// HTML aus Textblöcken der Lernbücher bereinigen (Durchsicht 03.12.2026: „HTML aus Textblöcken wird
// ungefiltert gespeichert und ausgeführt (Stored XSS)“). Ein über die API eingetragenes
// <img src=x onerror=…> lief mit der Anmeldung dessen, der den Beitrag öffnete.
//
// Weg: eine eigene, kleine Zerlegung in Zeichen, Anfangs- und End-Tags (nach den Regeln des
// HTML-Standards für Tags, Attribute in Anführungszeichen, Kommentare und Rohtext wie <script>), danach wird
// das Ergebnis neu geschrieben. Erlaubt sind nur p, br, b, strong, i, em, u, ul, ol, li, immer ohne
// Attribute; Text wird immer maskiert (&, <, >). Was die Zerlegung anders liest als ein Browser, kann so
// höchstens Text verlieren oder als Text zeigen, nie ein anderes Tag oder Attribut durchlassen: Die Ausgabe
// besteht nur aus diesen zehn Tags und maskiertem Text. Dieselbe Funktion läuft im Browser und in vitest
// (kein DOMParser, kein jsdom nötig), tut also überall dasselbe.
//
// - div, h1–h6, blockquote, pre, section … werden zu <p> (contentEditable schreibt Zeilen als <div>).
// - script, style, iframe, svg, math, template, object, textarea, title, noscript … fallen samt Inhalt weg.
// - Alle anderen Tags (a, span, img, font, table …) fallen weg, ihr Text bleibt.
// - Die Ausgabe ist wohlgeformt und stabil: bereinigen(bereinigen(x)) === bereinigen(x), und was ein
//   Browser aus der Ausgabe liest, schreibt er per innerHTML genauso zurück. Sauberes HTML aus dem
//   Editor (nur erlaubte Tags) bleibt unverändert.
//
// Wo: beim Speichern eines Textblocks, vor innerHTML im Editor und vor jeder Ausgabe in der Lernbar
// (dangerouslySetInnerHTML nur mit htmlBereinigen(...)).
//
// Dazu textAlsHtml (Durchsicht: „Buch mit KI erstellen: Absätze und Aufzählungen gehen verloren“) und
// sichereAdresse (Durchsicht F9: Links im Wissensanhang ohne Prüfung des Schemas).
//
// Prüffälle: src/lib/__tests__/ausbildungenHtml.test.ts

export const ERLAUBTE_TAGS = ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li'] as const

const INLINE = new Set(['b', 'strong', 'i', 'em', 'u'])
const LISTE = new Set(['ul', 'ol'])
/** Werden zu <p> */
const ALS_ABSATZ = new Set([
  'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'listing', 'section', 'article', 'header',
  'footer', 'address', 'figure', 'figcaption', 'main', 'aside', 'nav', 'center', 'details', 'summary', 'dl', 'dt',
  'dd', 'table', 'caption', 'tr', 'form', 'fieldset', 'legend', 'hgroup', 'menu', 'dir',
])
/** Elemente ohne Inhalt und ohne End-Tag */
const LEER = new Set([
  'area', 'base', 'basefont', 'bgsound', 'br', 'col', 'embed', 'frame', 'hr', 'image', 'img', 'input', 'keygen',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
])
/** Rohtext: alles bis zum passenden End-Tag ist Text und fällt weg */
const ROHTEXT = new Set(['script', 'style', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'textarea', 'title'])
/** Fallen samt Inhalt weg (normal zerlegt, verschachtelt gezählt) */
const MIT_INHALT_WEG = new Set([
  'svg', 'math', 'template', 'object', 'applet', 'select', 'datalist', 'canvas', 'audio', 'video', 'picture', 'map',
  'frameset', 'portal',
])

/** Höchstens so viele offene Elemente; tiefer Verschachteltes kommt als Text in das letzte */
const MAX_TIEFE = 32
/** Höchstens so viele gleichzeitig wirkende Auszeichnungen (b, i, …) */
const MAX_AKTIV = 12

type Token = { art: 'text'; text: string } | { art: 'start'; name: string } | { art: 'ende'; name: string }

const istLeerraum = (c: string | undefined) => c === ' ' || c === '\t' || c === '\n' || c === '\f'
const istBuchstabe = (c: string | undefined) => !!c && /^[A-Za-z]$/.test(c)
/** Nur ASCII klein (wie der HTML-Standard; toLowerCase würde z. B. „İ“ verlängern) */
const klein = (s: string) => s.replace(/[A-Z]/g, c => c.toLowerCase())

// ── Zeichenreferenzen ────────────────────────────────────────────────────────────────────────────

const BENANNT: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0', shy: '\u00AD',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  eacute: 'é', egrave: 'è', ecirc: 'ê', aacute: 'á', agrave: 'à', acirc: 'â', oacute: 'ó', ograve: 'ò',
  uacute: 'ú', iacute: 'í', ccedil: 'ç', ntilde: 'ñ', Eacute: 'É',
  euro: '€', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”',
  lsquo: '‘', rsquo: '’', sbquo: '‚', copy: '©', reg: '®', trade: '™', deg: '°', middot: '·', bull: '•',
  times: '×', divide: '÷', plusmn: '±', sect: '§', para: '¶', micro: 'µ', frac12: '½', frac14: '¼',
  frac34: '¾', sup2: '²', sup3: '³', larr: '←', rarr: '→', uarr: '↑', darr: '↓', harr: '↔', le: '≤', ge: '≥',
  ne: '≠', asymp: '≈', minus: '−', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwnj: '\u200C', zwj: '\u200D',
}
/** Alte Namen, die Browser auch ohne Semikolon lesen (Auszug) */
const OHNE_SEMIKOLON = ['amp', 'lt', 'gt', 'quot', 'nbsp', 'auml', 'ouml', 'uuml', 'Auml', 'Ouml', 'Uuml', 'szlig',
  'copy', 'reg', 'deg', 'sect', 'para', 'micro', 'times', 'divide', 'plusmn', 'laquo', 'raquo', 'shy',
  'eacute', 'egrave', 'aacute', 'agrave', 'ccedil', 'ntilde']
/** &#128; … &#159; meinen in HTML die Zeichen von Windows-1252 */
const CP1252: Record<number, number> = {
  0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02C6,
  0x89: 0x2030, 0x8A: 0x0160, 0x8B: 0x2039, 0x8C: 0x0152, 0x8E: 0x017D, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201C,
  0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02DC, 0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A,
  0x9C: 0x0153, 0x9E: 0x017E, 0x9F: 0x0178,
}

function zeichenAusNummer(n: number): string {
  if (!Number.isFinite(n) || n === 0 || n > 0x10FFFF || (n >= 0xD800 && n <= 0xDFFF)) return '\uFFFD'
  return String.fromCodePoint(CP1252[n] ?? n)
}

/** Zeichenreferenzen (&amp; &#60; &#x3C; &auml; …) im Text auflösen; Unbekanntes bleibt, wie es ist. */
function referenzenLesen(t: string): string {
  if (t.indexOf('&') < 0) return t
  return t.replace(/&(#[xX][0-9a-fA-F]{1,8}|#[0-9]{1,10}|[A-Za-z][A-Za-z0-9]{0,31})(;?)/g, (ganz, kern: string, semi: string) => {
    if (kern[0] === '#') {
      const n = kern[1] === 'x' || kern[1] === 'X' ? parseInt(kern.slice(2), 16) : parseInt(kern.slice(1), 10)
      return zeichenAusNummer(n)
    }
    if (semi && Object.prototype.hasOwnProperty.call(BENANNT, kern)) return BENANNT[kern]
    // Ohne Semikolon nur die alten Namen, als längster Anfang („&ampx“ → „&x“)
    let bester = ''
    for (const name of OHNE_SEMIKOLON) if (kern.startsWith(name) && name.length > bester.length) bester = name
    if (!bester) return ganz
    return BENANNT[bester] + kern.slice(bester.length) + semi
  })
}

/** Steuerzeichen außer Tab und Zeilenwechsel entfernen */
function ohneSteuerzeichen(t: string): string {
  return t.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
}

/** Text für HTML maskieren, so wie Browser Textknoten per innerHTML schreiben */
export function maskieren(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00A0/g, '&nbsp;')
}

// ── Zerlegen ─────────────────────────────────────────────────────────────────────────────────────

/** Ende eines Tags ab p (erstes Zeichen des Namens): Name und Stelle nach „>“; Ende der Eingabe im Tag → null */
function tagLesen(s: string, p: number): { name: string; weiter: number } | null {
  const n = s.length
  let j = p
  while (j < n && !istLeerraum(s[j]) && s[j] !== '/' && s[j] !== '>') j++
  const name = klein(s.slice(p, j))
  for (;;) {
    while (j < n && (istLeerraum(s[j]) || s[j] === '/')) j++
    if (j >= n) return null
    if (s[j] === '>') return { name, weiter: j + 1 }
    // Attributname (das erste Zeichen gehört immer dazu, auch ein „=“)
    j++
    while (j < n && !istLeerraum(s[j]) && s[j] !== '/' && s[j] !== '>' && s[j] !== '=') j++
    while (j < n && istLeerraum(s[j])) j++
    if (j < n && s[j] === '=') {
      j++
      while (j < n && istLeerraum(s[j])) j++
      if (j >= n) return null
      const q = s[j]
      if (q === '"' || q === "'") {
        const e = s.indexOf(q, j + 1)
        if (e < 0) return null
        j = e + 1
      } else {
        while (j < n && !istLeerraum(s[j]) && s[j] !== '>') j++
      }
    }
  }
}

/** Stelle des End-Tags </name (ohne Rücksicht auf Groß/klein) ab p, sonst -1 */
function rohtextEnde(kleinS: string, name: string, p: number): number {
  let i = p
  for (;;) {
    const k = kleinS.indexOf('</' + name, i)
    if (k < 0) return -1
    const c = kleinS[k + 2 + name.length]
    if (c === undefined || istLeerraum(c) || c === '/' || c === '>') return k
    i = k + 2
  }
}

function zerlegen(eingabe: string): Token[] {
  const s = eingabe.replace(/\r\n?/g, '\n').replace(/\u0000/g, '')
  const kleinS = klein(s)
  const n = s.length
  const aus: Token[] = []
  let text = ''
  const textEnde = () => { if (text) { aus.push({ art: 'text', text }); text = '' } }
  /** Bis zum nächsten „>“ überspringen (Kommentar ohne Inhalt, <!DOCTYPE>, <?…>, </ 1>) */
  const bisSpitze = (ab: number) => { const e = s.indexOf('>', ab); return e < 0 ? n : e + 1 }
  let i = 0
  while (i < n) {
    const lt = s.indexOf('<', i)
    if (lt < 0) { text += s.slice(i); break }
    if (lt > i) text += s.slice(i, lt)
    i = lt
    const c1 = s[i + 1]
    if (c1 === '!') {
      textEnde()
      if (s.startsWith('<!--', i)) {
        if (s.startsWith('<!-->', i)) { i += 5; continue }
        if (s.startsWith('<!--->', i)) { i += 6; continue }
        const a = s.indexOf('-->', i + 4)
        const b = s.indexOf('--!>', i + 4)
        const e = a < 0 ? b : b < 0 ? a : Math.min(a, b)
        i = e < 0 ? n : e + (e === b ? 4 : 3)
        continue
      }
      i = bisSpitze(i + 2)
      continue
    }
    if (c1 === '?') { textEnde(); i = bisSpitze(i + 2); continue }
    if (c1 === '/') {
      const c2 = s[i + 2]
      if (istBuchstabe(c2)) {
        textEnde()
        const t = tagLesen(s, i + 2)
        if (!t) { i = n; break }
        aus.push({ art: 'ende', name: t.name })
        i = t.weiter
        continue
      }
      if (c2 === '>') { i += 3; continue }
      if (c2 === undefined) { text += '</'; i = n; break }
      textEnde()
      i = bisSpitze(i + 2)
      continue
    }
    if (istBuchstabe(c1)) {
      textEnde()
      const t = tagLesen(s, i + 1)
      if (!t) { i = n; break }
      aus.push({ art: 'start', name: t.name })
      i = t.weiter
      if (t.name === 'plaintext') { i = n; break }
      if (ROHTEXT.has(t.name)) {
        const e = rohtextEnde(kleinS, t.name, i)
        i = e < 0 ? n : e
      }
      continue
    }
    // „<“ vor Leerzeichen, Ziffer, „<“ …: einfach ein Zeichen
    text += '<'
    i++
  }
  textEnde()
  return aus
}

// ── Neu schreiben ────────────────────────────────────────────────────────────────────────────────

/**
 * HTML auf die Erlaubnisliste bereinigen: nur p, br, b, strong, i, em, u, ul, ol, li ohne Attribute, Text
 * maskiert, wohlgeformt. Kein Text (null, Zahl …) → ''.
 */
export function htmlBereinigen(eingabe: unknown): string {
  if (typeof eingabe !== 'string' || !eingabe) return ''
  const aus: string[] = []
  const stapel: string[] = []
  /** Auszeichnungen, die gerade gelten (werden vor dem nächsten Text wieder geöffnet, wie im Browser) */
  let aktiv: string[] = []
  let weg: string[] = []

  const oeffnen = (name: string) => { aus.push(`<${name}>`); stapel.push(name) }
  const schliessenBis = (laenge: number) => { while (stapel.length > laenge) aus.push(`</${stapel.pop()}>`) }
  /** Anzahl der Auszeichnungen oben auf dem Stapel */
  const inlineOben = () => { let k = stapel.length; while (k > 0 && INLINE.has(stapel[k - 1])) k--; return stapel.length - k }
  /** Auszeichnungen oben schließen, danach ein offenes <p> direkt darunter */
  const absatzSchliessen = () => {
    schliessenBis(stapel.length - inlineOben())
    if (stapel[stapel.length - 1] === 'p') schliessenBis(stapel.length - 1)
  }
  /** Vor Text: geltende Auszeichnungen öffnen, die oben fehlen */
  const wiederOeffnen = () => {
    const k = inlineOben()
    const offen = stapel.slice(stapel.length - k)
    let gleich = 0
    while (gleich < offen.length && gleich < aktiv.length && offen[gleich] === aktiv[gleich]) gleich++
    if (gleich < offen.length) schliessenBis(stapel.length - k + gleich)
    for (const name of aktiv.slice(gleich)) {
      if (stapel.length >= MAX_TIEFE) break
      oeffnen(name)
    }
  }
  const block = (name: string) => {
    absatzSchliessen()
    if (stapel.length < MAX_TIEFE) oeffnen(name)
  }

  for (const t of zerlegen(eingabe)) {
    if (weg.length) {
      if (t.art === 'start' && MIT_INHALT_WEG.has(t.name)) weg.push(t.name)
      else if (t.art === 'ende') {
        const k = weg.lastIndexOf(t.name)
        if (k >= 0) weg = weg.slice(0, k)
      }
      continue
    }
    if (t.art === 'text') {
      const inhalt = ohneSteuerzeichen(referenzenLesen(t.text))
      if (!inhalt) continue
      if (/\S/.test(inhalt.replace(/\u00A0/g, 'x'))) wiederOeffnen()
      aus.push(maskieren(inhalt))
      continue
    }
    const name = t.name
    if (t.art === 'start') {
      if (ROHTEXT.has(name)) continue
      if (MIT_INHALT_WEG.has(name)) { weg = [name]; continue }
      if (name === 'br') { wiederOeffnen(); aus.push('<br>'); continue }
      if (name === 'hr') { absatzSchliessen(); continue }
      if (INLINE.has(name)) { if (aktiv.length < MAX_AKTIV) aktiv.push(name); continue }
      if (ALS_ABSATZ.has(name)) { block('p'); continue }
      if (LISTE.has(name)) { block(name); continue }
      // Tabellenzellen: ein Leerzeichen, damit Wörter nicht zusammenlaufen
      if (name === 'td' || name === 'th') { aus.push(' '); continue }
      if (name === 'li') {
        absatzSchliessen()
        if (stapel[stapel.length - 1] === 'li') schliessenBis(stapel.length - 1)
        if (!LISTE.has(stapel[stapel.length - 1])) { if (stapel.length >= MAX_TIEFE - 1) continue; oeffnen('ul') }
        oeffnen('li')
        continue
      }
      continue // alles andere: Tag weg, Text bleibt
    }
    // End-Tags
    if (name === 'br') { wiederOeffnen(); aus.push('<br>'); continue }
    if (INLINE.has(name)) {
      const k = aktiv.lastIndexOf(name)
      if (k < 0) continue
      aktiv = aktiv.slice(0, k).concat(aktiv.slice(k + 1))
      const oben = inlineOben()
      const s = stapel.lastIndexOf(name)
      if (s >= stapel.length - oben) schliessenBis(s)
      continue
    }
    if (ALS_ABSATZ.has(name)) {
      schliessenBis(stapel.length - inlineOben())
      if (stapel[stapel.length - 1] === 'p') schliessenBis(stapel.length - 1)
      continue
    }
    if (name === 'li') {
      absatzSchliessen()
      if (stapel[stapel.length - 1] === 'li') schliessenBis(stapel.length - 1)
      continue
    }
    if (LISTE.has(name)) {
      const k = stapel.lastIndexOf(name)
      if (k >= 0) schliessenBis(k)
      continue
    }
  }
  schliessenBis(0)
  // Leere Absätze (etwa aus <table> oder <div></div>) entfallen
  return aus.join('').replace(/<p><\/p>/g, '')
}

/** Ist der Text schon bereinigt (Ausgabe des Editors nur mit erlaubten Tags)? */
export function htmlIstSauber(eingabe: unknown): boolean {
  return typeof eingabe === 'string' && htmlBereinigen(eingabe) === eingabe
}

/**
 * Nur der Text eines Textblocks (Vorschau, Suche, Länge): bereinigt, Absätze, Listenpunkte und <br> als
 * Zeilenwechsel, Zeichenreferenzen aufgelöst.
 */
export function htmlAlsText(eingabe: unknown): string {
  const sauber = htmlBereinigen(eingabe)
  const t = sauber
    .replace(/<br>/g, '\n')
    .replace(/<\/(p|li)>/g, '\n')
    .replace(/<li>/g, '• ')
    .replace(/<[^>]*>/g, '')
  return referenzenLesen(t).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * Klartext der KI („Buch mit KI erstellen“) als HTML: Leerzeilen trennen Absätze, Zeilen mit „- “, „* “
 * oder „• “ werden zu einer Aufzählung, „1. “ oder „1) “ zu einer nummerierten Liste, andere Zeilenwechsel
 * zu <br>, „**fett**“ zu <b>. Alles andere ist Text (ein „<“ bleibt ein „<“). Danach bereinigt.
 */
export function textAlsHtml(eingabe: unknown): string {
  if (typeof eingabe !== 'string') return ''
  const zeile = (t: string) => maskieren(t.trim()).replace(/\*\*(?=\S)([^*]*?\S)\*\*/g, '<b>$1</b>')
  const teile: string[] = []
  for (const absatz of eingabe.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    const zeilen = absatz.split('\n').map(z => z.replace(/\s+$/, '')).filter(z => z.trim())
    let liste: { art: 'ul' | 'ol'; punkte: string[] } | null = null
    let text: string[] = []
    const textAus = () => { if (text.length) teile.push(`<p>${text.join('<br>')}</p>`); text = [] }
    const listeAus = () => { if (liste) teile.push(`<${liste.art}>${liste.punkte.map(p => `<li>${p}</li>`).join('')}</${liste.art}>`); liste = null }
    for (const z of zeilen) {
      const pkt = /^\s*[-*•–]\s+(.*)$/.exec(z)
      const nr = pkt ? null : /^\s*\d{1,3}[.)]\s+(.*)$/.exec(z)
      const art: 'ul' | 'ol' | null = pkt ? 'ul' : nr ? 'ol' : null
      if (art) {
        textAus()
        if (liste && liste.art !== art) listeAus()
        if (!liste) liste = { art, punkte: [] }
        liste.punkte.push(zeile((pkt || nr)![1]))
      } else {
        listeAus()
        text.push(zeile(z))
      }
    }
    textAus()
    listeAus()
  }
  return htmlBereinigen(teile.join(''))
}

/**
 * Adresse für einen Link (Wissensanhang der Konzepte): nur http und https. Ohne Schema wird https://
 * ergänzt („www.dguv.de/…“), sonst (javascript:, data:, mailto:, Leerzeichen, Zugangsdaten in der Adresse)
 * null. Gibt die vollständige Adresse zurück.
 */
export function sichereAdresse(eingabe: unknown): string | null {
  if (typeof eingabe !== 'string') return null
  let a = eingabe.trim()
  if (!a || a.length > 2000) return null
  // Steuerzeichen und Leerraum mitten in der Adresse: nie (auch „java\tscript:“)
  if (/[\u0000-\u0020\u007F-\u00A0\u2028\u2029]/.test(a)) return null
  if (a.startsWith('//')) a = 'https:' + a
  // Ein Schema hat keinen Punkt: „www.dguv.de:8080/…“ ist ein Rechner mit Port
  else if (!/^[A-Za-z][A-Za-z0-9+-]*:/.test(a)) a = 'https://' + a
  else if (!/^https?:\/\//i.test(a)) return null
  let u: URL
  try { u = new URL(a) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (!u.hostname || u.username || u.password) return null
  // Ein Rechnername braucht einen Punkt (www.dguv.de), außer localhost wäre gewollt: hier nicht
  if (!u.hostname.includes('.') && !u.hostname.startsWith('[')) return null
  return u.href
}
