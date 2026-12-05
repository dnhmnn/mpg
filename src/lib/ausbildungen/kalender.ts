// Kalendereintrag zu einem Ausbildungstermin: .ics-Datei (RFC 5545) und Link für Google Kalender.
//
// Durchsicht 03.12.2026: Die Dateien der Einladung (und der Lernbar) hatten weder UID noch DTSTAMP (beides
// Pflicht, Outlook lehnt solche Dateien ab), ohne Ende galt Ende = Beginn (ein Termin mit 0 Minuten), und
// Kommas, Semikolons und Zeilenumbrüche in Name, Ort und Beschreibung wurden nicht maskiert.
//
// - UID ist die Kennung des Termins (termin-id@responda.systems): Ein zweites Herunterladen nach einer
//   Verschiebung ersetzt den Eintrag, statt einen zweiten anzulegen.
// - Ohne Ende (oder Ende nicht nach dem Beginn) dauert der Termin 2 Stunden, wie am Server
//   (pb_hooks/einladung-regeln.js, DAUER_MS).
// - Zeilen werden nach 75 Oktetten gefaltet, ohne ein Zeichen zu zerteilen.
//
// Prüffälle: src/lib/__tests__/ausbildungenEinladung.test.ts

export interface KalenderTermin {
  id: string
  name: string
  /** ISO („2026-12-10T17:00:00.000Z“) oder PocketBase („2026-12-10 17:00:00.000Z“) */
  beginn: string
  ende?: string | null
  ort?: string | null
  beschreibung?: string | null
}

/** Ohne Ende gilt der Termin so lange (wie am Server) */
export const STANDARD_DAUER_MS = 2 * 3600_000

/** ms aus ISO oder PocketBase-Datum; ohne Zone gilt UTC (so speichert PocketBase). Nicht lesbar → null. */
export function kalenderZeitMs(wert: string | null | undefined): number | null {
  if (typeof wert !== 'string' || !wert.trim()) return null
  let s = wert.trim().replace(' ', 'T')
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z'
  const ms = Date.parse(s)
  return Number.isFinite(ms) ? ms : null
}

/** Beginn und Ende in ms; ohne lesbaren Beginn null */
export function zeitraum(t: Pick<KalenderTermin, 'beginn' | 'ende'>): { beginn: number; ende: number } | null {
  const a = kalenderZeitMs(t.beginn)
  if (a === null) return null
  const b = kalenderZeitMs(t.ende ?? '')
  return { beginn: a, ende: b !== null && b > a ? b : a + STANDARD_DAUER_MS }
}

/** „20261210T170000Z“ */
export function icsZeit(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** Text für SUMMARY, LOCATION, DESCRIPTION: Backslash, Semikolon, Komma und Zeilenumbrüche maskiert */
export function icsText(s: string | null | undefined): string {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n')
}

function oktette(zeichen: string): number {
  const c = zeichen.codePointAt(0) ?? 0
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
}

/** Eine Zeile nach 75 Oktetten falten (CRLF und ein Leerzeichen), ohne ein Zeichen zu zerteilen */
export function zeileFalten(zeile: string): string {
  const teile: string[] = []
  let aktuell = ''
  let laenge = 0
  for (const z of Array.from(zeile)) {
    const n = oktette(z)
    const max = teile.length === 0 ? 75 : 74
    if (laenge + n > max) {
      teile.push(aktuell)
      aktuell = ''
      laenge = 0
    }
    aktuell += z
    laenge += n
  }
  teile.push(aktuell)
  return teile.join('\r\n ')
}

/** Inhalt der .ics-Datei; ohne lesbaren Beginn null */
export function icsDatei(t: KalenderTermin, jetztMs: number = Date.now()): string | null {
  const z = zeitraum(t)
  if (!z) return null
  const uid = (t.id || 'termin').replace(/[^A-Za-z0-9_-]/g, '') + '@responda.systems'
  const zeilen = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Responda//Ausbildung//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${icsZeit(jetztMs)}`,
    `DTSTART:${icsZeit(z.beginn)}`,
    `DTEND:${icsZeit(z.ende)}`,
    `SUMMARY:${icsText(t.name || 'Ausbildung')}`,
  ]
  if (t.ort) zeilen.push(`LOCATION:${icsText(t.ort)}`)
  if (t.beschreibung) zeilen.push(`DESCRIPTION:${icsText(t.beschreibung)}`)
  zeilen.push('END:VEVENT', 'END:VCALENDAR')
  return zeilen.map(zeileFalten).join('\r\n') + '\r\n'
}

/** Dateiname der .ics: Name des Termins ohne Sonderzeichen */
export function icsDateiname(name: string | null | undefined): string {
  const s = String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
  return (s || 'Termin') + '.ics'
}

/** Link „Termin in Google Kalender anlegen“; ohne lesbaren Beginn null */
export function googleKalenderLink(t: KalenderTermin): string | null {
  const z = zeitraum(t)
  if (!z) return null
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: t.name || 'Ausbildung',
    dates: `${icsZeit(z.beginn)}/${icsZeit(z.ende)}`,
    details: t.beschreibung || '',
    location: t.ort || '',
  })
  return 'https://calendar.google.com/calendar/render?' + p.toString()
}

/** .ics im Browser herunterladen; die Adresse erst später freigeben (Safari brach den Download sonst ab) */
export function icsHerunterladen(t: KalenderTermin): boolean {
  const inhalt = icsDatei(t)
  if (!inhalt) return false
  const url = URL.createObjectURL(new Blob([inhalt], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = icsDateiname(t.name)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return true
}
