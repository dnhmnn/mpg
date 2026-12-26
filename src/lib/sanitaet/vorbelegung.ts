// Vom Fall ins Protokoll: was das Formular beim ersten Öffnen schon weiß, und ob jemand etwas dokumentiert hat.
//
// Übernommen wird nur, was eindeutig dasselbe Feld ist. Monate werden nie zu Jahren: Der Bogen kennt für das Alter nur
// Jahre und Lebenstage, bei Monaten bleibt das Feld leer (die Monate stehen am Fall und im Server-Schlüssel). Die
// Kurzbeschwerde füllt nicht das Pflichtfeld „Notfallgeschehen“, sonst gälte es mit zwei Wörtern als ausgefüllt.

import { einzeilig, txt } from '../einsatzdoku/text'
import { berlinTeile, uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import { ankunftMs, beginnMs, vonDraussen } from './fristen'
import type { SanFall } from './typen'

export type FormularWerte = Record<string, unknown>

export function vorbelegungAus(f: Partial<SanFall>, einsatz: { nummer: string }): FormularWerte {
  const w: FormularWerte = {}
  const setze = (k: string, v: string) => { if (v !== '') w[k] = v }
  setze('einsatz_nr', einzeilig(einsatz.nummer))
  const beginn = beginnMs(f)
  if (beginn !== null) w.einsatz_datum = berlinTeile(beginn).tag
  const uhr = (k: string, ms: number | null) => { if (ms !== null) w[k] = uhrzeitBerlin(ms) }
  if (vonDraussen(f)) {
    // Die Zeiten des Weges sind dieselben Felder wie im Einsatz. „Eingetroffen“ hat dort keines und steht nur im Verlauf.
    uhr('zeit_uebernahme', zeitMs(f.los_am))
    uhr('zeit_ankunft_patient', zeitMs(f.patient_am))
    uhr('zeit_abfahrt', zeitMs(f.unterwegs_am))
  } else uhr('zeit_ankunft_patient', ankunftMs(f))
  if (f.stand === 'beendet' && f.verbleib === 'rettungsdienst') uhr('zeit_uebergabe', zeitMs(f.beendet_am))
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

/** Zeiten im Protokoll, die am Fall stehen */
export const FALL_ZEITEN = ['zeit_uebernahme', 'zeit_ankunft_patient', 'zeit_abfahrt', 'zeit_uebergabe']

/**
 * Eine Zeit am Fall wurde berichtigt oder zurückgenommen: Im gespeicherten Zwischenstand zieht sie mit, solange dort noch
 * genau die alte steht. Was jemand im Protokoll selbst geändert hat, bleibt. null: Es ändert sich nichts.
 */
export function zeitenNachziehen(werte: FormularWerte | null, vorher: FormularWerte, nachher: FormularWerte): FormularWerte | null {
  if (!werte) return null
  const aus: FormularWerte = { ...werte }
  let anders = false
  for (const k of FALL_ZEITEN) {
    const alt = txt(vorher[k]), neu = txt(nachher[k])
    if (alt === neu || alt === '' || txt(werte[k]) !== alt) continue
    if (neu === '') delete aus[k]
    else aus[k] = neu
    anders = true
  }
  return anders ? aus : null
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
