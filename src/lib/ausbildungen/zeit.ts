// Zeit in den Ausbildungen: PocketBase-Datum lesen, das Feld <input type="datetime-local"> füllen, den
// eingegebenen Wert zurück nach UTC rechnen und sagen, ob ein Termin bevorsteht, läuft oder vorbei ist.
//
// Fehler „Zeitzone verschiebt um 1–2 Stunden“ (Durchsicht 03.12.2026): Das Feld bekam die UTC-Zeit
// (toISOString().slice(0, 16)), las sie aber als Ortszeit. Jedes Speichern schob den Termin in
// Mitteleuropa um eine Stunde früher, im Sommer um zwei. Hier läuft der Hinweg über die Ortszeit des
// Geräts (getFullYear … getMinutes), der Rückweg über setFullYear/setHours, nie über das Lesen eines
// Textes ohne Zone (ältere Safari lesen „2026-01-15T14:00“ als UTC).
//
// PocketBase liefert „2026-01-15 13:00:00.000Z“ (Leerzeichen statt T). Ältere iOS-Fassungen lesen das
// mit new Date() als „Invalid Date“; zeitMs zerlegt den Text deshalb selbst. Ohne Zone gilt UTC, wie
// PocketBase speichert.
//
// Prüffälle: src/lib/__tests__/ausbildungenZeit.test.ts (Winter, Sommer, Tage der Umstellung, je in
// Europe/Berlin, UTC und America/New_York).

/** Ohne eingetragenes Ende gilt ein Termin so lange (wie der Hook der Einladung) */
export const OHNE_ENDE_MS = 2 * 3600_000

const MUSTER = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*([Zz]|[+-]\d{2}(?::?\d{2})?)?$/

function istSchaltjahr(j: number): boolean {
  return (j % 4 === 0 && j % 100 !== 0) || j % 400 === 0
}

function tageImMonat(jahr: number, monat: number): number {
  if (monat === 2) return istSchaltjahr(jahr) ? 29 : 28
  return [4, 6, 9, 11].includes(monat) ? 30 : 31
}

/**
 * Millisekunden seit 1970 aus einem PocketBase-Datum („2026-01-15 13:00:00.000Z“), ISO mit T, mit Zone
 * (+01:00) oder ohne Zone (dann UTC), oder aus einem Date. Nicht lesbar oder kein Kalendertag
 * (30. Februar, 25 Uhr) → null.
 */
export function zeitMs(wert: unknown): number | null {
  if (wert instanceof Date) {
    const t = wert.getTime()
    return Number.isFinite(t) ? t : null
  }
  if (typeof wert !== 'string') return null
  const m = MUSTER.exec(wert.trim())
  if (!m) return null
  const jahr = Number(m[1]), monat = Number(m[2]), tag = Number(m[3])
  const std = Number(m[4] ?? 0), min = Number(m[5] ?? 0), sek = Number(m[6] ?? 0)
  const ms = Number(((m[7] ?? '') + '000').slice(0, 3))
  if (monat < 1 || monat > 12 || tag < 1 || tag > tageImMonat(jahr, monat)) return null
  if (std > 23 || min > 59 || sek > 59) return null
  const d = new Date(0)
  d.setUTCFullYear(jahr, monat - 1, tag)
  d.setUTCHours(std, min, sek, ms)
  let t = d.getTime()
  const zone = m[8]
  if (zone && zone !== 'Z' && zone !== 'z') {
    const vz = zone[0] === '-' ? -1 : 1
    const ziffern = zone.slice(1).replace(':', '')
    const zh = Number(ziffern.slice(0, 2)), zm = ziffern.length > 2 ? Number(ziffern.slice(2, 4)) : 0
    if (zh > 23 || zm > 59) return null
    t -= vz * (zh * 60 + zm) * 60_000
  }
  return Number.isFinite(t) ? t : null
}

/** Ein PocketBase-Datum als Date, auch auf älterem iOS. Nicht lesbar → Invalid Date (getTime() ist NaN). */
export function parseDate(wert: unknown): Date {
  const t = zeitMs(wert)
  return new Date(t === null ? NaN : t)
}

const zwei = (n: number) => String(n).padStart(2, '0')

/** Ortszeit des Geräts als „YYYY-MM-DDTHH:mm“, so wie <input type="datetime-local"> sie erwartet. */
function ortszeitText(d: Date): string {
  return `${String(d.getFullYear()).padStart(4, '0')}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}`
}

/**
 * Wert für <input type="datetime-local"> aus einem PocketBase-Datum: die Ortszeit des Geräts,
 * „2026-01-15 13:00:00.000Z“ → „2026-01-15T14:00“ in Deutschland (Winter). Leer oder nicht lesbar → ''.
 */
export function fuerEingabe(wert: string | null | undefined): string {
  const t = zeitMs(wert)
  return t === null ? '' : ortszeitText(new Date(t))
}

const EINGABE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/

/**
 * Den Wert aus <input type="datetime-local"> (Ortszeit) als Zeitpunkt in UTC (ISO mit Z) zum Speichern.
 *
 * - leer → '' (das Feld bleibt leer); nicht lesbar oder kein Kalendertag (30.02.) → null, damit die
 *   Seite fragt, statt still ein Datum zu löschen.
 * - `vorher` ist der gespeicherte Wert: Steht im Feld noch genau das, was fuerEingabe(vorher) ergab,
 *   bleibt der gespeicherte Zeitpunkt. So verschiebt Speichern ohne Änderung nie etwas, auch nicht in
 *   der doppelten Stunde am Ende der Sommerzeit (02:30 gibt es dort zweimal) oder bei Sekunden.
 * - Eine Uhrzeit, die es wegen der Umstellung auf Sommerzeit nicht gibt (02:30 am letzten
 *   Märzsonntag), rechnet JavaScript mit dem Versatz davor: 03:30 Sommerzeit.
 * - Die doppelte Stunde im Oktober (02:30) gilt als die erste, also noch Sommerzeit.
 */
export function ausEingabe(eingabe: string | null | undefined, vorher?: string | null): string | null {
  const roh = (eingabe ?? '').trim()
  if (!roh) return ''
  const m = EINGABE.exec(roh)
  if (!m) return null
  const jahr = Number(m[1]), monat = Number(m[2]), tag = Number(m[3])
  const std = Number(m[4]), min = Number(m[5]), sek = Number(m[6] ?? 0), ms = Number(((m[7] ?? '') + '000').slice(0, 3))
  if (monat < 1 || monat > 12 || tag < 1 || tag > tageImMonat(jahr, monat) || std > 23 || min > 59 || sek > 59) return null
  if (vorher && m[6] === undefined) {
    const alt = zeitMs(vorher)
    if (alt !== null && ortszeitText(new Date(alt)) === `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`) return new Date(alt).toISOString()
  }
  const d = new Date(2000, 0, 1, 0, 0, 0, 0)
  d.setFullYear(jahr, monat - 1, tag)
  d.setHours(std, min, sek, ms)
  const t = d.getTime()
  return Number.isFinite(t) ? d.toISOString() : null
}

/** Millisekunden als PocketBase-Datum: „2026-11-14 08:12:00.000Z“ (für Felder wie status_am). */
export function alsPbZeit(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ')
}

/** Jahr in Ortszeit (für den Jahresplan); nicht lesbar → null. */
export function jahrVon(wert: unknown): number | null {
  const t = zeitMs(wert)
  return t === null ? null : new Date(t).getFullYear()
}

/** „15.01.2026“; nicht lesbar → „–“. */
export function datumText(wert: unknown): string {
  const d = parseDate(wert)
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** „14:00“; nicht lesbar → „–“. */
export function uhrzeitText(wert: unknown): string {
  const d = parseDate(wert)
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

/** „15.01.2026, 14:00“; nicht lesbar → „–“. */
export function datumUhrzeitText(wert: unknown): string {
  const d = parseDate(wert)
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// ── Termin: bevorstehend, laufend, vorbei, abgesagt ──────────────────────────────────────────────

export interface TerminZeit {
  start_datetime?: string | null
  end_datetime?: string | null
  status?: string | null
}

export type TerminPhase = 'bevorstehend' | 'laufend' | 'vorbei' | 'abgesagt'

/** Ende eines Termins in ms: das eingetragene, wenn es nach dem Beginn liegt, sonst Beginn plus 2 Stunden. */
export function terminEndeMs(t: TerminZeit): number | null {
  const a = zeitMs(t.start_datetime)
  const b = zeitMs(t.end_datetime)
  if (b !== null && (a === null || b > a)) return b
  return a === null ? null : a + OHNE_ENDE_MS
}

/** Hat der Termin begonnen? Ohne lesbaren Beginn: nein. */
export function terminBegonnen(t: TerminZeit, jetzt: number): boolean {
  const a = zeitMs(t.start_datetime)
  return a !== null && a <= jetzt
}

/**
 * Wo ein Termin steht (Lernbar „Bevorstehend“, Zusagen-Knopf, Jahresplan): „abgesagt“ vor allem anderen;
 * „abgeschlossen“ (von Hand) ist vorbei; sonst nach der Uhr: vor dem Beginn bevorstehend, bis zum Ende
 * (ohne Ende 2 Stunden) laufend, danach vorbei. Ohne lesbaren Beginn bevorstehend.
 */
export function terminPhase(t: TerminZeit, jetzt: number): TerminPhase {
  const st = String(t.status || '')
  if (st === 'abgesagt') return 'abgesagt'
  if (st === 'abgeschlossen') return 'vorbei'
  const a = zeitMs(t.start_datetime)
  if (a === null || jetzt < a) return 'bevorstehend'
  const e = terminEndeMs(t)
  return e !== null && jetzt < e ? 'laufend' : 'vorbei'
}
