// Die fünf Stufen der Ersteinschätzung (Owner, 14.12.2026), Wort immer vor der Farbe. Die Stufe setzt ein Mensch;
// hier gibt es keine Funktion, die eine Stufe aus irgendetwas ableitet, und es soll keine geben. Die Stufen werden nie
// auf Sichtungskategorien (MANV) abgebildet: Blau bedeutet dort etwas anderes.

import { txt } from '../einsatzdoku/text'
import type { Stufe, StufeId } from './typen'

export interface StufeInfo {
  id: StufeId
  wort: string
  farbname: string
  /** Funktionsfarbe, getrennt von den Statusfarben der App; nie ohne das Wort */
  farbe: string
  schrift: string
}

/** Reihenfolge = Dringlichkeit, wie der Mensch sie gesetzt hat */
export const STUFEN: StufeInfo[] = [
  { id: 'rot', wort: 'Sofort', farbname: 'rot', farbe: '#c4161c', schrift: '#ffffff' },
  { id: 'orange', wort: 'Sehr dringend', farbname: 'orange', farbe: '#ef7d1a', schrift: '#1a0e08' },
  { id: 'gelb', wort: 'Dringend', farbname: 'gelb', farbe: '#f5c518', schrift: '#1a0e08' },
  { id: 'gruen', wort: 'Normal', farbname: 'grün', farbe: '#1a7a3a', schrift: '#ffffff' },
  { id: 'blau', wort: 'Nicht dringend', farbname: 'blau', farbe: '#1c5fb8', schrift: '#ffffff' },
]
export const STUFEN_IDS: StufeId[] = STUFEN.map(s => s.id)

export const OHNE_STUFE = 'Noch nicht eingeschätzt'

export function stufeInfo(x: unknown): StufeInfo | null {
  const id = txt(x)
  return STUFEN.find(s => s.id === id) || null
}

/** Gültige Stufe oder leer (unbekannte Werte gelten als „noch nicht eingeschätzt“, nie als eine Stufe). */
export function stufeLesen(x: unknown): Stufe {
  const s = stufeInfo(x)
  return s ? s.id : ''
}

export function stufeWort(x: unknown): string {
  const s = stufeInfo(x)
  return s ? s.wort : OHNE_STUFE
}

/** „Sehr dringend · orange“ für Verlauf, Übergabe und Druck; ohne Stufe nur das Wort. */
export function stufeText(x: unknown): string {
  const s = stufeInfo(x)
  return s ? s.wort + ' · ' + s.farbname : OHNE_STUFE
}

/**
 * Platz in der Reihenfolge des Wartebereichs: noch nicht Eingeschätzte zuerst (niemand hat sie bisher angesehen),
 * dann nach der gesetzten Stufe.
 */
export function stufeRang(x: unknown): number {
  const s = stufeInfo(x)
  return s ? 1 + STUFEN.indexOf(s) : 0
}
