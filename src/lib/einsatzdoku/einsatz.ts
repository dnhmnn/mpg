// Der Einsatz, wie ihn die Einsatzdokumentation braucht: Beginn zum Kopieren, die Kurzfassung für
// Einsatzkräfte (Route GET /api/responda/einsatzdoku/einsaetze), das Zeitfenster der Route, Herkunft und die
// Sperre beim Löschen.
//
// Einsatzkräfte lesen einsaetze nie direkt (Owner 05.12.2026): Die Route liefert nur Kennung, Nummer, ein
// gesäubertes Stichwort (stichwortKurz), Beginn, Ende und Status. Nie Adresse, Bericht, interne Vermerke,
// Karte, Organisationen, Verknüpfungen oder die Kennung von Alamos.
//
// Zwilling: genauText, beginnText, einsatzKurz, routeTage, imFenster, herkunftGueltig, einsatzLoeschen und nenntEinsatzPfad in
// pb_hooks/einsatzdoku-regeln.js. Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import { stichwortKurz } from './alarmtext'
import { nummerSauber, txt } from './text'
import { HERKUNFT, type EdEinsatz, type EdEinsatzKurz, type Setzen } from './typen'
import { einsatzBeginn, pbZeit, TAG, zeitMs } from './zeit'

/** Zeitfenster der Route in Tagen: Vorgabe, kleinster und größter Wert */
export const ROUTE_TAGE = { VORGABE: 30, MIN: 1, MAX: 90 } as const
/** Höchstens so viele Einsätze liefert die Route (neueste zuerst) */
export const ROUTE_MAX = 200

/**
 * Beginn des Einsatzes zum Kopieren (einsatz_beginn in der Anwesenheit, beginn in der Route): die Alarmzeit,
 * sonst das Datum; ein reiner Tag „JJJJ-MM-TT“ als 12:00 UTC (wie die Dokumentation ihn schreibt). Nicht lesbar: ''.
 */
export function beginnText(einsatz: Partial<EdEinsatz> | null | undefined): string {
  const a = zeitMs(einsatz && einsatz.alarm_am)
  if (a !== null) return genauText(a)
  const roh = txt(einsatz && einsatz.datum).trim()
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(roh)) return zeitMs(roh) === null ? '' : roh + ' 12:00:00.000Z'
  const b = einsatzBeginn({ datum: roh })
  if (b.ms === null) return ''
  if (b.nurTag) return pbZeit(zeitMs(roh) as number)
  return genauText(b.ms)
}

/**
 * Ein genauer Zeitpunkt, der zufällig auf 12:00:00.000 UTC fällt (Alarm um 13:00 deutscher Winterzeit), bekäme in der
 * Kopie die Bedeutung „nur der Tag bekannt“ (so schreibt die Dokumentation ein Datum ohne Uhrzeit). Er bekommt eine
 * Millisekunde dazu und bleibt so ein genauer Zeitpunkt (Durchsicht 10.12.2026).
 */
export function genauText(ms: number): string {
  const x = new Date(ms)
  const mittag = x.getUTCHours() === 12 && x.getUTCMinutes() === 0 && x.getUTCSeconds() === 0 && x.getUTCMilliseconds() === 0
  return pbZeit(mittag ? ms + 1 : ms)
}

/** Was eine Einsatzkraft vom Einsatz sieht. Nummer und Stichwort gesäubert, Zeiten im PocketBase-Format. */
export function einsatzKurz(e: Partial<EdEinsatz> | null | undefined): EdEinsatzKurz {
  const ende = zeitMs(e && e.ende_am)
  return {
    id: txt(e && e.id),
    nummer: nummerSauber(e && e.unit),
    stichwort: stichwortKurz(e && e.keyword),
    beginn: beginnText(e),
    ende: ende === null ? '' : pbZeit(ende),
    status: txt(e && e.status),
  }
}

/** Parameter „tage“ der Route: ganze Zahl von 1 bis 90, sonst 30. */
export function routeTage(roh: unknown): number {
  const s = txt(roh).trim()
  if (!/^[0-9]{1,3}$/.test(s)) return ROUTE_TAGE.VORGABE
  const n = Number(s)
  return n >= ROUTE_TAGE.MIN && n <= ROUTE_TAGE.MAX ? n : ROUTE_TAGE.VORGABE
}

/** Grenze für den Filter der Route (PocketBase-Format): Beginn ab hier. */
export function fensterAb(jetzt: number, tage: number): string {
  return pbZeit(jetzt - tage * TAG)
}

/**
 * Liegt der Beginn des Einsatzes im Fenster der letzten „tage“ Tage (und nicht mehr als einen Tag in der
 * Zukunft)? Kennt man nur den Tag, zählt der Tagesbeginn (deutsche Zeit).
 */
export function imFenster(e: Partial<EdEinsatz> | null | undefined, jetzt: number, tage: number): boolean {
  const b = einsatzBeginn(e)
  return b.ms !== null && b.ms >= jetzt - tage * TAG && b.ms <= jetzt + TAG
}

/** Herkunft eines Einsatzes, wie die App sie setzt (hand, alarmtext) oder ein Hook (doku, alamos, fe2). */
export function herkunftGueltig(x: unknown): boolean {
  return (HERKUNFT as string[]).indexOf(txt(x)) >= 0
}

/**
 * Einen Einsatz löschen: gesperrt, solange Einsatzzeiten oder Fahrten daran hängen (Owner 05.12.2026, Frage 7).
 * zahlen: wie viele Einträge in einsatz_anwesenheit und fahrten diese einsatz_id tragen.
 */
export function einsatzLoeschen(zahlen: { anwesenheit?: number; fahrten?: number } | null | undefined): Setzen<Record<string, never>> {
  const a = Number(zahlen && zahlen.anwesenheit) || 0
  const f = Number(zahlen && zahlen.fahrten) || 0
  if (a > 0) {
    return { ok: false, grund: 'nachweise', fehler: 'Zu diesem Einsatz gibt es Einsatzzeiten, er bleibt als Nachweis. Offene Einträge vorher entfernen.' }
  }
  if (f > 0) {
    return { ok: false, grund: 'nachweise', fehler: 'Zu diesem Einsatz gibt es Fahrten im Fahrtenbuch, er bleibt als Nachweis. Die Fahrten vorher per Korrektur einem anderen Einsatz zuordnen oder aufheben.' }
  }
  return { ok: true, setzen: {} }
}

/**
 * Nennt ein Filter oder eine Sortierung einen Weg in einen Einsatz oder in einsatz_personen (einsatz_id.adresse,
 * einsatz_personen_via_user_id.…, einsaetze_via_…)? PocketBase 0.23.4 prüft dabei die Regeln der Zielsammlung nicht;
 * der Hook lässt solche Wege nur für die Führung und den Superuser zu (Durchsicht 10.12.2026). Die App braucht sie nicht.
 */
export function nenntEinsatzPfad(text: unknown): boolean {
  return typeof text === 'string' && /(einsatz_id *\.|einsaetze_via_|einsatz_personen_via_)/i.test(text)
}
