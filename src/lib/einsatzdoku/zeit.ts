// Zeit in der Einsatzdokumentation: deutsche Zeit (Europe/Berlin), unabhängig von der Zeitzone des Geräts.
// Stunden je Jahr, Grenzen der Einträge und die Bescheinigung sollen auf jedem Gerät und am Server
// dasselbe ergeben; der Server kennt kein Intl und rechnet die Sommerzeit von Hand (wie push-regeln.js).
//
// Lesen und Schreiben der Felder nur über src/lib/ausbildungen/zeit.ts: zeitMs (liest „2026-01-15
// 13:00:00.000Z“ auch auf älterem iOS), alsPbZeit (schreibt so), fuerEingabe/ausEingabe (Felder
// <input type="datetime-local">). Zwilling: zeitMs, pbZeit, berlinTeile, berlinZuUtc, tagesbeginnBerlin
// und einsatzBeginn in pb_hooks/einsatzdoku-regeln.js.

import { alsPbZeit, ausEingabe, fuerEingabe, zeitMs } from '../ausbildungen/zeit'
import { berlinTeile, berlinZuUtc } from '../push/regeln'

export { zeitMs, berlinTeile, berlinZuUtc, fuerEingabe, ausEingabe }

export const MINUTE = 60_000
export const STUNDE = 3_600_000
export const TAG = 86_400_000

/** Millisekunden als PocketBase-Datum „2026-12-05 14:03:00.000Z“. */
export function pbZeit(ms: number): string {
  return alsPbZeit(ms)
}

/** Mitternacht deutscher Zeit des Tages, in dem der Zeitpunkt liegt (als UTC-Millisekunden). */
export function tagesbeginnBerlin(ms: number): number {
  return berlinZuUtc(berlinTeile(ms).tag, 0)
}

const zwei = (n: number) => String(n).padStart(2, '0')

/** Ein Jahr nach deutscher Zeit: von 1. Januar 00:00 bis 1. Januar des Folgejahres 00:00 (ohne). */
export function jahrGrenzen(jahr: number): { von: number; bis: number } {
  return { von: berlinZuUtc(`${jahr}-01-01`, 0), bis: berlinZuUtc(`${jahr + 1}-01-01`, 0) }
}

/** Ein Monat (1 bis 12) nach deutscher Zeit. */
export function monatGrenzen(jahr: number, monat: number): { von: number; bis: number } {
  const naechster = monat === 12 ? `${jahr + 1}-01-01` : `${jahr}-${zwei(monat + 1)}-01`
  return { von: berlinZuUtc(`${jahr}-${zwei(monat)}-01`, 0), bis: berlinZuUtc(naechster, 0) }
}

/** „05.12.2026“ nach deutscher Zeit. */
export function datumBerlin(ms: number): string {
  const t = berlinTeile(ms)
  return `${zwei(t.tagImMonat)}.${zwei(t.monat)}.${t.jahr}`
}

/** „14:03“ nach deutscher Zeit. */
export function uhrzeitBerlin(ms: number): string {
  const t = berlinTeile(ms)
  return `${zwei(t.stunde)}:${zwei(t.minute)}`
}

/**
 * Beginn eines Einsatzes: die Alarmzeit, sonst das Datum. Aus der Dokumentation kennt man nur den Tag
 * (der Hook schreibt 12:00 UTC, pb_hooks/einsatz-regeln.js), ebenso bei einem reinen „JJJJ-MM-TT“:
 * Dann gilt der Tagesbeginn nach deutscher Zeit (nurTag). 12:00:00.001 UTC ist ein genauer Zeitpunkt um 12:00 UTC
 * (so schreibt beginnText ihn in Kopien und in die Route). Nicht lesbar → ms null.
 */
export function einsatzBeginn(e: { alarm_am?: unknown; datum?: unknown } | null | undefined): { ms: number | null; nurTag: boolean } {
  const a = zeitMs(e?.alarm_am)
  if (a !== null) return { ms: a, nurTag: false }
  const roh = typeof e?.datum === 'string' ? e.datum.trim() : ''
  const d = zeitMs(roh)
  if (d === null) return { ms: null, nurTag: false }
  const x = new Date(d)
  const mittag = x.getUTCHours() === 12 && x.getUTCMinutes() === 0 && x.getUTCSeconds() === 0
  const nurTag = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(roh) || (mittag && x.getUTCMilliseconds() === 0)
  // 12:00:00.001 UTC: ein genauer Zeitpunkt um 12:00 UTC in einer Kopie (genauText in einsatz.ts)
  if (mittag && x.getUTCMilliseconds() === 1) return { ms: d - 1, nurTag: false }
  if (!nurTag) return { ms: d, nurTag: false }
  const tag = `${x.getUTCFullYear()}-${zwei(x.getUTCMonth() + 1)}-${zwei(x.getUTCDate())}`
  return { ms: berlinZuUtc(tag, 0), nurTag: true }
}

/** Auf volle 5 Minuten gerundet (14:03 → 14:05, 14:02 → 14:00), zum Vorbelegen der Felder. */
export function aufFuenfMinuten(ms: number): number {
  return Math.round(ms / (5 * MINUTE)) * 5 * MINUTE
}

/**
 * Vorbelegung für „Ich war dabei“ (PocketBase-Format; ins Feld <input type="datetime-local"> mit fuerEingabe):
 * Von = Alarmzeit (kennt man nur den Tag, jetzt auf 5 Minuten gerundet), Bis = Ende des Einsatzes, sonst jetzt
 * auf 5 Minuten gerundet. Liegt Bis nicht nach Von (Einsatz in der Zukunft, Ende vor dem Alarm), bleibt Bis leer.
 */
export function vorbelegung(einsatz: { alarm_am?: unknown; datum?: unknown; ende_am?: unknown } | null | undefined, jetzt: number): { von: string; bis: string } {
  const jetztRund = aufFuenfMinuten(jetzt)
  const b = einsatzBeginn(einsatz)
  const von = b.ms !== null && !b.nurTag ? b.ms : jetztRund
  const ende = zeitMs(einsatz && einsatz.ende_am)
  const bis = ende !== null ? ende : jetztRund
  return { von: pbZeit(von), bis: bis > von ? pbZeit(bis) : '' }
}

/**
 * Wert eines Zeitfelds (<input type="datetime-local">, Ortszeit des Geräts) zum Speichern im PocketBase-Format.
 * Leer → '', nicht lesbar → null (die Seite fragt nach). vorher: der gespeicherte Wert, damit Speichern ohne
 * Änderung nichts verschiebt (ausEingabe).
 */
export function eingabeAlsPb(eingabe: string | null | undefined, vorher?: string | null): string | null {
  const iso = ausEingabe(eingabe, vorher)
  if (iso === null || iso === '') return iso
  const ms = zeitMs(iso)
  return ms === null ? null : pbZeit(ms)
}
