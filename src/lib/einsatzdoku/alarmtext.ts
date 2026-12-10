// „Alarm einfügen“ (Führung): Aus einem eingefügten Alarmtext (FE2, SMS, Pager, E-Mail der Leitstelle)
// werden nur drei Werte gelesen: Einsatznummer, Stichwort und Alarmzeit. Der Rest (Adresse, Mitteiler,
// Patient, Telefon, Bemerkungen) wird verworfen und nirgends gespeichert; das Ergebnis enthält keinen Teil
// davon, auch die Hinweise nicht. Der Text selbst liegt nur im Zustand der Seite (nie gesendet, nie gemerkt).
// Responda alarmiert nicht.
//
// stichwortKurz säubert ein Stichwort für alle, die es sehen (Route der Einsatzkräfte, Kopie in der
// Anwesenheit): Alte Einsätze aus Alamos können im Stichwort den ganzen Alarmtext samt Adresse tragen
// (pb_hooks/alamos-regeln.js nimmt als Rückfall auch message, text, title, subject). Zwilling:
// stichwortKurz in pb_hooks/einsatzdoku-regeln.js. Muster dort und hier ohne \s, \p{…}, /u und Lookbehind.
//
// Prüffälle: selbsttest.ts (Abschnitt Alarmtext) und einsatzdokuGleichlauf.test.ts (stichwortKurz).

import { nummerSchluessel } from '../einsatzNummer'
import { berlinTeile, berlinZuUtc, MINUTE, TAG } from './zeit'
import { einzeilig, LEERRAUM, nummerSauber, txt } from './text'
import { LAENGEN } from './typen'

/** Längster Text, der gelesen wird; der Rest bleibt unbeachtet (kein Fehler). */
export const ALARMTEXT_MAX = 20_000

// ── stichwortKurz (Zwilling im Hook) ─────────────────────────────────────────────────────────────

/** Schlagwort der Leitstelle „#B1710#Brand#Gebäude“: ohne Kennziffer, Teile mit „ · “. */
function schlagwortLesen(s: string): string {
  const teile = s.split('#').map(einzeilig).filter(Boolean)
  if (teile.length > 1 && /^[A-Za-z]{1,4}[0-9]{1,6}$/.test(teile[0])) teile.shift()
  return teile.join(' · ')
}

/** Höchstens so viele Wörter hat ein Stichwort; mehr ist eher ein ganzer Alarmtext (Alamos) als ein Stichwort. */
export const STICHWORT_WOERTER = 12

/**
 * Sieht der Text nach Adresse, Person oder ganzem Alarmtext aus? Postleitzahl, lange Ziffernfolgen
 * (Telefon, Nummern), Koordinaten, Straßennamen (…straße, …str, …weg, …gasse, …allee; Platz, Ring usw. mit
 * Hausnummer), ein Wort mit Großbuchstaben und Hausnummer dahinter („Hauptstr 12“; Kürzel wie „THL 1“ bleiben),
 * ein Name nach „Patient“, „Fam.“, „Herr“, „Frau“ oder „bei“, ein Alter („84 J“), Felder wie „Ort:“, „Patient:“,
 * „Mitteiler:“, E-Mail und Links, mehr als STICHWORT_WOERTER Wörter. Im Zweifel ja (Durchsicht 10.12.2026).
 */
export function wirktPersoenlich(s: string): boolean {
  const o = txt(s).replace(LEERRAUM, ' ')
  const l = o.toLowerCase()
  if (/[0-9]{6}/.test(l)) return true
  if (/(^|[^0-9])[0-9]{5}([^0-9]|$)/.test(l)) return true
  if (/[0-9][.,][0-9]{4}/.test(l)) return true
  if (/(stra(ss|ß)e|str|gasse|weg|allee|chaussee)([^a-zäöüß]|$)/.test(l)) return true
  if (/(platz|ring|damm|ufer|markt|steig|stieg|pfad|berg|hof|park|feld|graben|garten|tor|brücke|bruecke|siedlung|anger|winkel|zeile|kamp|wall|kai) ?[0-9]{1,4} ?[a-z]?([^0-9a-zäöüß]|$)/.test(l)) return true
  if (/(^|[^A-Za-zÄÖÜäöüß0-9])[A-ZÄÖÜ][a-zäöüß]{2,}\.? ?[0-9]{1,4} ?[A-Za-z]?([^0-9A-Za-zÄÖÜäöüß]|$)/.test(o)) return true
  if (/(^|[^A-Za-zÄÖÜäöüß])([Pp]atient|[Pp]atientin|[Pp]at|[Ff]am|[Ff]amilie|[Hh]err|[Ff]rau|[Hh]r|[Ff]r|[Bb]ei)\.? ?[A-ZÄÖÜ][a-zäöüß]/.test(o)) return true
  if (/(^|[^0-9])[0-9]{1,3} ?-?(j|jahre|jahren|jährig|jaehrig|jhr|jr)\.?([^a-zäöüß]|$)/.test(l)) return true
  if (/(^|[^a-zäöüß])(ort|adresse|einsatzort|objekt|patient|patientin|pat|mitteiler|anrufer|melder|name|tel|telefon|bemerkung|hinweis|info|plz|hausnummer|hnr|geb|geburtsdatum|strasse|straße|lage|einsatznummer|enr) ?\.? ?:/.test(l)) return true
  if (/@|https?:|www\./.test(l)) return true
  return l.split(' ').filter(w => /[a-zäöüß0-9]/.test(w)).length > STICHWORT_WOERTER
}

function kuerzen(s: string, max: number): string {
  let k = s
  if (k.length > max) {
    const teil = k.slice(0, max + 1)
    const i = teil.lastIndexOf(' ')
    k = i > 0 ? teil.slice(0, i) : k.slice(0, max)
  }
  return k.replace(/[ ,;:\-–—·|/]+$/, '').trim()
}

/**
 * Stichwort zum Zeigen: eine Zeile, höchstens 60 Zeichen (am Wortende gekürzt), Schlagwort „#B1710#Brand#Gebäude“
 * als „Brand · Gebäude“. Sieht der Text nach Adresse oder Person aus (wirktPersoenlich), ist es leer:
 * lieber kein Stichwort als eine Adresse in der Liste der Einsatzkräfte.
 */
export function stichwortKurz(roh: unknown): string {
  let s = txt(roh).slice(0, ALARMTEXT_MAX)
  const zeile = s.replace(LEERRAUM, ' ').trim()
  if (zeile.charAt(0) === '#') s = schlagwortLesen(zeile)
  s = s.replace(LEERRAUM, ' ').trim()
  if (!s || wirktPersoenlich(s)) return ''
  return kuerzen(s, LAENGEN.STICHWORT)
}

// ── alarmtextLesen (nur in der App) ──────────────────────────────────────────────────────────────

export type AlarmHinweisCode =
  | 'leer' | 'gekuerzt' | 'keine_nummer' | 'nummer_auftrag' | 'mehrere_nummern' | 'kein_stichwort'
  | 'keine_zeit' | 'nur_datum' | 'jahr_ergaenzt' | 'datum_ergaenzt' | 'zeit_zukunft'

export interface AlarmHinweis { code: AlarmHinweisCode; text: string }

export interface AlarmGelesen {
  /** Einsatznummer wie getippt (Leerraum zusammengezogen), sonst '' */
  nummer: string
  /** Gesäubertes Stichwort (stichwortKurz), sonst '' */
  stichwort: string
  /** Alarmzeit in Millisekunden, sonst null */
  alarmMs: number | null
  /** Was fehlt oder ergänzt wurde; nie ein Teil des Textes */
  hinweise: AlarmHinweis[]
}

const HINWEIS: Record<AlarmHinweisCode, string> = {
  leer: 'Der Text ist leer.',
  gekuerzt: 'Der Text war sehr lang; gelesen wurden die ersten 20.000 Zeichen.',
  keine_nummer: 'Keine Einsatznummer gefunden. Bitte von Hand eintragen.',
  nummer_auftrag: 'Keine Einsatznummer gefunden; übernommen ist die Auftragsnummer. Bitte prüfen.',
  mehrere_nummern: 'Im Text stehen mehrere Einsatznummern; übernommen ist die erste. Bitte prüfen.',
  kein_stichwort: 'Kein Stichwort gefunden.',
  keine_zeit: 'Keine Alarmzeit gefunden. Bitte von Hand eintragen.',
  nur_datum: 'Zur Alarmzeit steht nur ein Datum im Text. Bitte die Uhrzeit eintragen.',
  jahr_ergaenzt: 'Das Jahr der Alarmzeit stand nicht im Text und wurde ergänzt. Bitte prüfen.',
  datum_ergaenzt: 'Zur Alarmzeit stand nur die Uhrzeit im Text; das Datum wurde ergänzt. Bitte prüfen.',
  zeit_zukunft: 'Die Alarmzeit liegt mehr als einen Tag in der Zukunft und wurde nicht übernommen.',
}

const hinweis = (code: AlarmHinweisCode): AlarmHinweis => ({ code, text: HINWEIS[code] })

type LabelArt = 'nummer1' | 'nummer2' | 'stichwort1' | 'stichwort2' | 'stichwort3' | 'zeit' | 'datum' | 'uhrzeit' | 'anders'

const LABEL_ARTEN: [Exclude<LabelArt, 'anders'>, RegExp][] = [
  ['nummer1', /^(einsatz ?-? ?(nummer|nr\.?)|einsatznr\.?|e-?nr\.?|enr)$/i],
  ['nummer2', /^((auftrags?|alarm|ereignis|vorgangs?) ?-? ?(nummer|nr\.?))$/i],
  ['stichwort1', /^((einsatz|alarm)?stichwort|stichw\.?)$/i],
  ['stichwort2', /^schlagwort$/i],
  ['stichwort3', /^einsatzart$/i],
  ['zeit', /^(alarm(ierungs)?zeit|alarmierung|alarmiert( am| um)?|alarm (am|um)|einsatzbeginn|einsatzzeit|datum ?\/ ?uhrzeit|datum und uhrzeit)$/i],
  ['datum', /^datum$/i],
  ['uhrzeit', /^(uhrzeit|zeit)$/i],
]

/** Bekannte Felder (auch mit Leerzeichen) oder ein einzelnes Wort, gefolgt von „:“ oder „=“. */
const LABEL = new RegExp(
  '(^|[^A-Za-zÄÖÜäöüß0-9])(' +
  'einsatz ?-? ?(?:nummer|nr\\.?)|einsatznr\\.?|e-?nr\\.?|enr|' +
  '(?:auftrags?|alarm|ereignis|vorgangs?) ?-? ?(?:nummer|nr\\.?)|' +
  '(?:einsatz|alarm)?stichwort|stichw\\.?|schlagwort|einsatzart|' +
  'alarm(?:ierungs)?zeit|alarmierung|alarmiert(?: am| um)?|alarm (?:am|um)|einsatzbeginn|einsatzzeit|datum ?\\/ ?uhrzeit|datum und uhrzeit|' +
  '[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß.\\-]{1,30}' +
  ') *[:=]', 'gi')

function labelArt(t: string): LabelArt {
  const s = t.replace(/ +/g, ' ').trim()
  for (const [art, re] of LABEL_ARTEN) if (re.test(s)) return art
  return 'anders'
}

interface Feld { art: LabelArt; wert: string }

/** Ein Abschnitt (Zeile oder Teil zwischen „;“ bzw. „|“) in den freien Anfang und die Felder zerlegen. */
function zerlegen(seg: string): { frei: string; felder: Feld[] } {
  const treffer: { start: number; ende: number; art: LabelArt }[] = []
  LABEL.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = LABEL.exec(seg)) !== null) {
    const start = m.index + m[1].length
    treffer.push({ start, ende: m.index + m[0].length, art: labelArt(m[2]) })
    if (LABEL.lastIndex === m.index) LABEL.lastIndex++
  }
  const frei = (treffer.length ? seg.slice(0, treffer[0].start) : seg).trim()
  const felder = treffer.map((t, i) => ({ art: t.art, wert: seg.slice(t.ende, i + 1 < treffer.length ? treffer[i + 1].start : seg.length).trim() }))
  return { frei, felder }
}

/** Nummer aus dem Wert eines Feldes: Teile mit Ziffern, kurze Vorsilben („T 4.1 …“); Ort und Rest fallen weg. */
function nummerAusWert(w: string): string {
  const teile = einzeilig(w).split(' ').map(t => t.replace(/[,;:)]+$/, '').replace(/\.$/, '')).filter(Boolean)
  const aus: string[] = []
  for (let i = 0; i < teile.length; i++) {
    const t = teile[i]
    const naechstes = teile[i + 1] ?? ''
    if (/[0-9]/.test(t)) {
      if (aus.length && /^[0-9]{5}$/.test(t) && /^[A-ZÄÖÜ][a-zäöüß]/.test(naechstes)) break
      aus.push(t)
    } else if (/^[-/.]$/.test(t) && aus.length && /[0-9]/.test(naechstes)) {
      aus.push(t)
    } else if (!aus.length && /^[A-ZÄÖÜ]{1,3}[-/.]?$/.test(t) && /[0-9]/.test(naechstes)) {
      aus.push(t)
    } else {
      break
    }
  }
  const n = nummerSauber(aus.join(' '))
  return /[0-9]/.test(n) ? n : ''
}

/** Stichwort-Kürzel am Anfang: „B 3“, „THL 1“, „B3“, „RD 2“, „THL VU“, „B BMA“. */
const KUERZEL = /^(B|F|H|THL|TH|RD|ABC|CBRN|G|W|S|U|VU|BMA|ÖL|OEL|SON|INF|KAT)(?: ?[0-9]{1,2}(?:[.,][0-9]{1,2})?| [A-ZÄÖÜ]{1,5})(?=$|[ ,;:\-])/

function stichwortAusWert(w: string): string {
  const s = einzeilig(w)
  if (!s) return ''
  if (s.charAt(0) === '#') return stichwortKurz(s)
  const erster = s.split(/ [-–—|] |,|;| \/ |\(/)[0]
  const k = stichwortKurz(erster)
  if (k) return k
  const m = KUERZEL.exec(s)
  return m ? stichwortKurz(m[0]) : ''
}

const zwei = (n: number) => String(n).padStart(2, '0')

function tageImMonat(jahr: number, monat: number): number {
  return new Date(Date.UTC(jahr, monat, 0)).getUTCDate()
}

/** Deutsche Uhrzeit an einem Tag als Millisekunden, oder null (kein Kalendertag, keine Uhrzeit). */
function wandzeit(j: number, mo: number, t: number, h: number, mi: number, s: number): number | null {
  if (mo < 1 || mo > 12 || t < 1 || t > tageImMonat(j, mo) || h > 23 || mi > 59 || s > 59) return null
  const ms = berlinZuUtc(`${String(j).padStart(4, '0')}-${zwei(mo)}-${zwei(t)}`, h * 60 + mi)
  return Number.isFinite(ms) ? ms + s * 1000 : null
}

type ZeitFund = { ms: number | null; code?: AlarmHinweisCode } | null

/** Datum und Uhrzeit aus einem Text; mitNurZeit: auch eine Uhrzeit ohne Datum (nur in einem Feld „Alarmzeit“). */
function zeitAusText(w: string, jetzt: number, mitNurZeit: boolean): ZeitFund {
  const iso = /([0-9]{4})-([0-9]{2})-([0-9]{2})[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?:[.,][0-9]+)?(Z|[+-][0-9]{2}:?[0-9]{2})?/.exec(w)
  if (iso) {
    if (iso[7]) {
      const t = Date.parse(`${iso[1]}-${iso[2]}-${iso[3]}T${iso[4]}:${iso[5]}:${iso[6] ?? '00'}${iso[7].length === 5 ? iso[7].slice(0, 3) + ':' + iso[7].slice(3) : iso[7]}`)
      return Number.isFinite(t) ? { ms: t } : null
    }
    const ms = wandzeit(+iso[1], +iso[2], +iso[3], +iso[4], +iso[5], +(iso[6] ?? 0))
    if (ms !== null) return { ms }
  }
  const de = /(^|[^0-9])([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{4}|[0-9]{2})?(?![0-9])(?:[ ,]*(?:um )?([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9]))?/.exec(w)
  if (de) {
    const tag = +de[2], monat = +de[3]
    const heute = berlinTeile(jetzt)
    let jahr = de[4] ? (de[4].length === 2 ? 2000 + +de[4] : +de[4]) : heute.jahr
    if (de[5] === undefined) return { ms: null, code: 'nur_datum' }
    const h = +de[5], mi = +de[6], s = +(de[7] ?? 0)
    let ms = wandzeit(jahr, monat, tag, h, mi, s)
    if (ms === null) return null
    if (!de[4]) {
      if (ms > jetzt + TAG) {
        jahr -= 1
        ms = wandzeit(jahr, monat, tag, h, mi, s)
        if (ms === null) return null
      }
      return { ms, code: 'jahr_ergaenzt' }
    }
    return { ms }
  }
  if (mitNurZeit) {
    const nz = /(^|[^0-9.:])([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9])/.exec(w)
    if (nz) {
      const heute = berlinTeile(jetzt)
      let ms = wandzeit(heute.jahr, heute.monat, heute.tagImMonat, +nz[2], +nz[3], +(nz[4] ?? 0))
      if (ms === null) return null
      if (ms > jetzt + 10 * MINUTE) {
        const gestern = berlinTeile(ms - TAG)
        ms = wandzeit(gestern.jahr, gestern.monat, gestern.tagImMonat, +nz[2], +nz[3], +(nz[4] ?? 0))
        if (ms === null) return null
      }
      return { ms, code: 'datum_ergaenzt' }
    }
  }
  return null
}

/**
 * Einsatznummer, Stichwort und Alarmzeit aus einem Alarmtext. Alles andere wird verworfen.
 *
 * - Nummer: aus „Einsatznummer:“, „Einsatz-Nr.:“, „ENR:“ (vor „Auftragsnummer:“ und ähnlichen); so wie getippt
 *   („T 4.1 261205 0012“), abgeglichen wird über nummerSchluessel.
 * - Stichwort: aus „Stichwort:“, sonst „Schlagwort:“ (#B1710#Brand#Gebäude → „Brand · Gebäude“), sonst
 *   „Einsatzart:“, sonst ein Kürzel am Anfang einer Zeile oder eines Abschnitts („B 3“, „THL 1“); mitten im
 *   Satz („Unfall auf der B 12“) zählt es nicht. Immer durch stichwortKurz.
 * - Alarmzeit: aus „Alarmzeit:“ und ähnlichen Feldern, sonst „Datum:“ und „Uhrzeit:“, sonst das erste
 *   Datum mit Uhrzeit im Text; deutsche Zeit. Ohne Jahr: dieses Jahr (lag es dann mehr als einen Tag in der
 *   Zukunft, das vorige); nur die Uhrzeit (nur in einem Feld): heute, lag sie mehr als 10 Minuten in der
 *   Zukunft, gestern. Mehr als einen Tag in der Zukunft: verworfen, mit Hinweis.
 */
export function alarmtextLesen(text: unknown, jetzt: number): AlarmGelesen {
  const hinweise: AlarmHinweis[] = []
  let roh = txt(text)
  if (roh.length > ALARMTEXT_MAX) {
    hinweise.push(hinweis('gekuerzt'))
    roh = roh.slice(0, ALARMTEXT_MAX)
  }
  if (!roh.replace(LEERRAUM, '')) return { nummer: '', stichwort: '', alarmMs: null, hinweise: [hinweis('leer')] }

  const segmente = roh.replace(/\r\n?/g, '\n').split(/[\n;|]/)
    .map(s => s.replace(/[\t\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]/g, ' ').replace(/ +/g, ' ').trim())
    .filter(Boolean)

  const freie: string[] = []
  const felder: Feld[] = []
  for (const seg of segmente) {
    const z = zerlegen(seg)
    if (z.frei) freie.push(z.frei)
    felder.push(...z.felder)
  }
  const werte = (art: LabelArt) => felder.filter(f => f.art === art).map(f => f.wert)

  // Nummer
  let nummer = ''
  const erste = werte('nummer1').map(nummerAusWert).filter(Boolean)
  if (erste.length) {
    nummer = erste[0]
    if (erste.some(n => nummerSchluessel(n) !== nummerSchluessel(nummer))) hinweise.push(hinweis('mehrere_nummern'))
  } else {
    const zweite = werte('nummer2').map(nummerAusWert).filter(Boolean)
    if (zweite.length) {
      nummer = zweite[0]
      hinweise.push(hinweis('nummer_auftrag'))
    } else {
      hinweise.push(hinweis('keine_nummer'))
    }
  }

  // Stichwort
  let stichwort = ''
  for (const art of ['stichwort1', 'stichwort2', 'stichwort3'] as LabelArt[]) {
    for (const w of werte(art)) {
      stichwort = stichwortAusWert(w)
      if (stichwort) break
    }
    if (stichwort) break
  }
  if (!stichwort) {
    for (const f of freie) {
      if (KUERZEL.test(f)) { stichwort = stichwortAusWert(f); if (stichwort) break }
    }
  }
  if (!stichwort) {
    for (const f of freie) {
      if (f.charAt(0) === '#') { stichwort = stichwortKurz(f); if (stichwort) break }
    }
  }
  if (!stichwort) hinweise.push(hinweis('kein_stichwort'))

  // Alarmzeit
  let fund: ZeitFund = null
  for (const w of werte('zeit')) {
    fund = zeitAusText(w, jetzt, true)
    if (fund) break
  }
  if (!fund) {
    const d = werte('datum')[0]
    const u = werte('uhrzeit')[0]
    if (d !== undefined && u !== undefined) fund = zeitAusText(`${d} ${u}`, jetzt, false)
    else if (d !== undefined) fund = zeitAusText(d, jetzt, false)
    else if (u !== undefined) fund = zeitAusText(u, jetzt, true)
  }
  if (!fund) {
    for (const s of segmente) {
      const f = zeitAusText(s, jetzt, false)
      if (f && f.ms !== null) { fund = f; break }
    }
  }
  let alarmMs: number | null = null
  if (!fund) hinweise.push(hinweis('keine_zeit'))
  else if (fund.ms === null) hinweise.push(hinweis(fund.code ?? 'keine_zeit'))
  else if (fund.ms > jetzt + TAG) hinweise.push(hinweis('zeit_zukunft'))
  else {
    alarmMs = fund.ms
    if (fund.code) hinweise.push(hinweis(fund.code))
  }

  return { nummer, stichwort, alarmMs, hinweise }
}
