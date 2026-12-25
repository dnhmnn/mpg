// Vom Fall ins Protokoll: was das Formular beim ersten Öffnen schon weiß, und ob jemand etwas dokumentiert hat.
//
// Übernommen wird nur, was eindeutig dasselbe Feld ist. Monate werden nie zu Jahren: Der Bogen kennt für das Alter nur
// Jahre und Lebenstage, bei Monaten bleibt das Feld leer (die Monate stehen am Fall und im Server-Schlüssel). Die
// Kurzbeschwerde füllt nicht das Pflichtfeld „Notfallgeschehen“, sonst gälte es mit zwei Wörtern als ausgefüllt.

import { einzeilig, txt } from '../einsatzdoku/text'
import { berlinTeile, uhrzeitBerlin } from '../einsatzdoku/zeit'
import { ankunftMs } from './fristen'
import type { SanFall } from './typen'

export type FormularWerte = Record<string, unknown>

export function vorbelegungAus(f: Partial<SanFall>, einsatz: { nummer: string }): FormularWerte {
  const w: FormularWerte = {}
  const setze = (k: string, v: string) => { if (v !== '') w[k] = v }
  setze('einsatz_nr', einzeilig(einsatz.nummer))
  const an = ankunftMs(f)
  if (an !== null) {
    w.einsatz_datum = berlinTeile(an).tag
    w.zeit_ankunft_patient = uhrzeitBerlin(an)
  }
  setze('name', einzeilig(f.name))
  setze('vorname', einzeilig(f.vorname))
  const alter = einzeilig(f.alter_wert)
  if (/^[0-9]{1,3}$/.test(alter) && f.alter_einheit === 'jahre') {
    w.alter_wert = String(Number(alter))
    w.alter_einheit = 'jahre'
    if (f.alter_geschaetzt) w.alter_geschaetzt = true
  }
  return w
}

/**
 * Schlüssel, die keine Dokumentation sind: die gesperrte Einsatznummer, der Name des Absenders (belegt das Formular mit
 * dem Konto vor) und was nur der Server setzt (wie SERVER_SCHLUESSEL in pb_hooks/formular-regeln.js).
 */
export const VERWALTUNG = ['einsatz_nr', 'unterschrift', 'protokoll_version', 'absender', 'frist', 'abgesendet', 'eingang_sha256', 'aenderungen', 'sanitaetsdienst']

export function leererWert(v: unknown): boolean {
  if (v === null || v === undefined || v === false) return true
  if (typeof v === 'string') return einzeilig(v) === ''
  if (Array.isArray(v)) return v.every(leererWert)
  if (typeof v === 'object') return Object.keys(v).every(k => leererWert((v as Record<string, unknown>)[k]))
  return false
}

/**
 * Hat noch niemand etwas dokumentiert? Was genau der Vorbelegung entspricht, zählt nicht. Jeder andere gefüllte
 * Schlüssel zählt, auch ein unbekannter: im Zweifel gilt die Doku als nicht leer.
 */
export function dokuLeer(werte: unknown, vorbelegt: FormularWerte = {}): boolean {
  let o = werte
  if (typeof o === 'string') {
    if (o.trim() === '') return true
    try { o = JSON.parse(o) } catch { return false }
  }
  if (o === null || o === undefined) return true
  if (typeof o !== 'object' || Array.isArray(o)) return false
  for (const k of Object.keys(o)) {
    const v = (o as FormularWerte)[k]
    if (VERWALTUNG.indexOf(k) >= 0 || leererWert(v)) continue
    if (Object.prototype.hasOwnProperty.call(vorbelegt, k) && txt(v) !== '' && txt(v) === txt(vorbelegt[k])) continue
    return false
  }
  return true
}
