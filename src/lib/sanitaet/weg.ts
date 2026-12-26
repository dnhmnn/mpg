// Außeneinsatz, der lesende Teil: die vier Zeiten des Weges, Ort, Trupp und die Orte eines Standorts. Die Schritte
// dazu stehen in draussen.ts. „Draußen“ heißt: Das Protokoll läuft schon, der Patient ist noch nicht hier. Er belegt
// keinen Platz, wartet nicht und wird nicht angemahnt; Responda ruft niemanden.

import { einzeilig, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import { istDraussen, istLaufend, vonDraussen } from './fristen'
import { GRENZEN, LAENGEN, type Platz, type SanFall, type Wer } from './typen'

export type WegId = 'los' | 'patient' | 'unterwegs' | 'angekommen'
export type WegFeld = 'los_am' | 'patient_am' | 'unterwegs_am' | 'angekommen_am'

/** Die Zeiten in ihrer Reihenfolge */
export const WEG: { id: WegId; feld: WegFeld; name: string }[] = [
  { id: 'los', feld: 'los_am', name: 'Ausgerückt' },
  { id: 'patient', feld: 'patient_am', name: 'Beim Patienten' },
  { id: 'unterwegs', feld: 'unterwegs_am', name: 'Transportbeginn' },
  { id: 'angekommen', feld: 'angekommen_am', name: 'Eingetroffen' },
]

function liste(x: unknown): unknown[] {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return [] }
  }
  return Array.isArray(v) ? v : []
}

/** Der Trupp eines Falls; Unlesbares fällt weg. */
export function truppLesen(x: unknown): Wer[] {
  const aus: Wer[] = []
  for (const e of liste(x)) {
    if (!e || typeof e !== 'object') continue
    const id = txt((e as Wer).id), name = einzeilig((e as Wer).name)
    if (id && !aus.some(p => p.id === id)) aus.push({ id, name })
  }
  return aus
}

/** Wer zum Team gehört, kurz und klar als Helfer erkennbar: „Lena B.“, nie nur Buchstaben wie bei Patienten. */
export function helferKurz(name: unknown): string {
  const t = einzeilig(name).split(' ').filter(Boolean)
  if (t.length < 2) return t[0] || ''
  return `${t[0]} ${t[t.length - 1].charAt(0).toUpperCase()}.`
}

/** Orte eines Standorts zum Antippen: ohne Leeres und Doppeltes */
export function orteLesen(x: unknown): string[] {
  const aus: string[] = []
  for (const e of liste(x)) {
    const o = einzeilig(e)
    if (o && !aus.some(y => y.toLowerCase() === o.toLowerCase())) aus.push(o)
  }
  return aus.slice(0, GRENZEN.ORTE_MAX)
}

export function ortePruefen(roh: unknown): Setzen<string[]> {
  if (!Array.isArray(roh)) return { ok: false, grund: 'orte', fehler: 'Die Orte sind nicht lesbar.' }
  const aus: string[] = []
  for (const e of roh) {
    const o = einzeilig(e)
    if (!o) continue
    if (o.length > LAENGEN.ORT) return { ok: false, grund: 'orte', fehler: `Ein Ort hat höchstens ${LAENGEN.ORT} Zeichen.` }
    if (aus.some(y => y.toLowerCase() === o.toLowerCase())) return { ok: false, grund: 'orte', fehler: `Den Ort ${o} gibt es zweimal.` }
    aus.push(o)
  }
  if (aus.length > GRENZEN.ORTE_MAX) return { ok: false, grund: 'orte', fehler: `Höchstens ${GRENZEN.ORTE_MAX} Orte.` }
  return { ok: true, setzen: aus }
}

/** Der weiteste Schritt, der gemeldet ist, mit seiner Zeit. null: keine lesbar. */
export function wegStand(f: Partial<SanFall>): { id: WegId; name: string; ms: number } | null {
  for (let i = WEG.length - 1; i >= 0; i--) {
    const ms = zeitMs(f[WEG[i].feld])
    if (ms !== null) return { id: WEG[i].id, name: WEG[i].name, ms }
  }
  return null
}

export interface WegKurz {
  /** Der weiteste gemeldete Schritt */
  schritt: WegId | ''
  /** Uhrzeit dazu */
  seit: string
  ort: string
  /** „Dana B., Emil B.“ */
  trupp: string
}

/** Für Tafel und Bildschirm, nur solange der Patient draußen ist: Ort und Trupp, nie die genaue Beschreibung. */
export function wegKurz(f: Partial<SanFall>): WegKurz | null {
  if (!istDraussen(f)) return null
  const w = wegStand(f)
  return { schritt: w ? w.id : '', seit: w ? uhrzeitBerlin(w.ms) : '', ort: txt(f.ort), trupp: truppLesen(f.trupp).map(p => helferKurz(p.name)).filter(Boolean).join(', ') }
}

/** Für wen dieser Platz freigehalten wird: ein laufender Fall ohne eigenen Platz. Nur ein Vermerk, keine Sperre. */
export function gehaltenFuer<T extends Partial<SanFall>>(platzId: string, faelle: T[]): T | null {
  return platzId ? faelle.find(f => istLaufend(f) && txt(f.halt_platz_id) === platzId && !txt(f.platz_id)) || null : null
}

/** Der freigehaltene Platz ist inzwischen belegt oder gesperrt. Der Vermerk bleibt stehen: Wird der Platz wieder frei, gilt er. */
export function haltBelegt(f: Partial<SanFall>, plaetze: Platz[], faelle: Partial<SanFall>[]): boolean {
  const id = txt(f.halt_platz_id)
  if (id === '') return false
  const p = plaetze.find(x => x.id === id)
  return !p || p.gesperrt === true || faelle.some(x => x.id !== f.id && istLaufend(x) && txt(x.platz_id) === id)
}

export function platzName(id: unknown, plaetze: Platz[], sonst: string): string {
  const p = plaetze.find(x => x.id === txt(id))
  return p ? p.name : sonst
}

/** Die Zeiten für das Protokoll, wie sie am Fall stehen */
export function wegFuerProtokoll(f: Partial<SanFall>): Record<string, unknown> | null {
  if (!vonDraussen(f)) return null
  return {
    los_am: txt(f.los_am), patient_am: txt(f.patient_am), unterwegs_am: txt(f.unterwegs_am), angekommen_am: txt(f.angekommen_am),
    ort: txt(f.ort), ort_genau: txt(f.ort_genau), trupp: truppLesen(f.trupp).map(p => p.name).filter(Boolean),
  }
}
