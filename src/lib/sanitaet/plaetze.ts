// Plätze einer Stelle: Liegen, Stühle, Beobachtung aus der Vorlage eines Standorts, beim Dienst übernommen und
// angepasst (Owner, 14.12.2026). Belegt ist ein Platz, solange ein anwesender Fall auf ihm steht; ein beendeter oder
// stornierter Fall gibt ihn frei, ohne dass jemand etwas tun muss.

import { einzeilig, kennungOk, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { istAnwesend } from './fristen'
import { gehaltenFuer } from './weg'
import { GRENZEN, LAENGEN, PLATZ_ARTEN, type Platz, type PlatzArt, type SanFall } from './typen'

function liste(x: unknown): unknown[] | null {
  let v = x
  if (typeof v === 'string') {
    if (v.trim() === '') return []
    try { v = JSON.parse(v) } catch { return null }
  }
  if (v === null || v === undefined) return []
  return Array.isArray(v) ? v : null
}

/** Gespeicherte Plätze lesen; Unlesbares fällt weg. */
export function plaetzeLesen(x: unknown): Platz[] {
  const aus: Platz[] = []
  for (const e of liste(x) || []) {
    if (!e || typeof e !== 'object') continue
    const o = e as Record<string, unknown>
    const id = txt(o.id)
    if (!id || aus.some(p => p.id === id)) continue
    const art = PLATZ_ARTEN.find(a => a.id === o.art)
    aus.push({ id, name: einzeilig(o.name), bereich: einzeilig(o.bereich), art: art ? art.id : 'sonstiges', gesperrt: o.gesperrt === true })
  }
  return aus
}

const schluessel = (p: { bereich: string; name: string }) => p.bereich.toLowerCase() + '\n' + p.name.toLowerCase()

/**
 * Plätze einer Vorlage oder Stelle prüfen. `neueId` liefert Kennungen für Plätze ohne eigene (15 Zeichen, vom Server);
 * eine mitgeschickte Kennung gilt nur, wenn es den Platz schon gibt (`bisher`), sonst bekäme ein fremder Platz sie.
 */
export function plaetzePruefen(roh: unknown, neueId: () => string, bisher: Platz[] = []): Setzen<Platz[]> {
  const l = liste(roh)
  if (!l) return { ok: false, grund: 'plaetze', fehler: 'Die Plätze sind nicht lesbar.' }
  if (l.length > GRENZEN.PLAETZE_MAX) return { ok: false, grund: 'plaetze_zu_viele', fehler: `Höchstens ${GRENZEN.PLAETZE_MAX} Plätze.` }
  const aus: Platz[] = []
  const bereiche: string[] = []
  for (const e of l) {
    const o = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>
    const name = einzeilig(o.name), bereich = einzeilig(o.bereich)
    if (!name) return { ok: false, grund: 'platz_name', fehler: 'Jeder Platz braucht einen Namen.' }
    if (name.length > LAENGEN.PLATZ) return { ok: false, grund: 'platz_name', fehler: `Der Name eines Platzes hat höchstens ${LAENGEN.PLATZ} Zeichen.` }
    if (!bereich) return { ok: false, grund: 'platz_bereich', fehler: `Platz ${name}: Bitte den Bereich nennen.` }
    if (bereich.length > LAENGEN.BEREICH) return { ok: false, grund: 'platz_bereich', fehler: `Der Name eines Bereichs hat höchstens ${LAENGEN.BEREICH} Zeichen.` }
    const art = PLATZ_ARTEN.find(a => a.id === o.art)
    if (!art) return { ok: false, grund: 'platz_art', fehler: `Platz ${name}: Bitte Liege, Stuhl, Beobachtung oder Sonstiges wählen.` }
    const id = txt(o.id)
    const p: Platz = { id: bisher.some(b => b.id === id) && !aus.some(b => b.id === id) ? id : neueId(), name, bereich, art: art.id, gesperrt: o.gesperrt === true }
    if (aus.some(b => schluessel(b) === schluessel(p))) return { ok: false, grund: 'platz_doppelt', fehler: `Den Platz ${name} gibt es im Bereich ${bereich} zweimal.` }
    if (bereiche.indexOf(bereich.toLowerCase()) < 0) bereiche.push(bereich.toLowerCase())
    if (bereiche.length > GRENZEN.BEREICHE_MAX) return { ok: false, grund: 'bereiche_zu_viele', fehler: `Höchstens ${GRENZEN.BEREICHE_MAX} Bereiche.` }
    aus.push(p)
  }
  return { ok: true, setzen: aus }
}

/** Vorlage für eine neue Stelle kopieren: gleiche Plätze, neue Kennungen (spätere Änderungen berühren sich nicht). */
export function plaetzeKopieren(vorlage: Platz[], neueId: () => string): Platz[] {
  return vorlage.map(p => ({ id: neueId(), name: p.name, bereich: p.bereich, art: p.art, gesperrt: p.gesperrt === true }))
}

/** Plätze einer laufenden Stelle ändern: Ein belegter Platz lässt sich nicht entfernen (sperren geht). */
export function plaetzeAendern(bisher: Platz[], roh: unknown, faelle: Partial<SanFall>[], neueId: () => string): Setzen<Platz[]> {
  const p = plaetzePruefen(roh, neueId, bisher)
  if (p.ok === false) return p
  for (const b of bisher) {
    if (!p.setzen.some(x => x.id === b.id) && belegtVon(b.id, faelle).length) {
      return { ok: false, grund: 'platz_belegt', fehler: `Platz ${b.name} ist belegt und lässt sich nicht entfernen.` }
    }
  }
  return p
}

/** Anwesende Fälle auf diesem Platz (mehr als einer nur, wenn zwei Geräte gleichzeitig verlegt haben). */
export function belegtVon<T extends Partial<SanFall>>(platzId: string, faelle: T[]): T[] {
  return platzId ? faelle.filter(f => istAnwesend(f) && f.platz_id === platzId) : []
}

/** Darf dieser Fall auf den Platz? Leer nimmt ihn vom Platz (Wartebereich). */
export function platzPruefen(platzId: unknown, fallId: string, plaetze: Platz[], faelle: Partial<SanFall>[]): Setzen<{ platz_id: string }> {
  const id = txt(platzId)
  if (id === '') return { ok: true, setzen: { platz_id: '' } }
  const p = plaetze.find(x => x.id === id)
  if (!p || !kennungOk(id)) return { ok: false, grund: 'platz_unbekannt', fehler: 'Diesen Platz gibt es an der Stelle nicht mehr.' }
  if (p.gesperrt) return { ok: false, grund: 'platz_gesperrt', fehler: `Platz ${p.name} ist gesperrt.` }
  const andere = belegtVon(id, faelle).filter(f => f.id !== fallId)
  if (andere.length) return { ok: false, grund: 'platz_belegt', fehler: `Platz ${p.name} ist bereits belegt (Nr. ${andere[0].nummer}).` }
  return { ok: true, setzen: { platz_id: id } }
}

export interface Belegung<T> {
  platz: Platz
  faelle: T[]
  /** Lässt sich belegen, auch wenn er freigehalten wird */
  frei: boolean
  /** Für wen er freigehalten wird (kommt von draußen); nur bei einem freien Platz */
  halt: T | null
}

export interface BereichBelegung<T> {
  bereich: string
  plaetze: Belegung<T>[]
  /** Frei und für niemanden freigehalten */
  frei: number
  gehalten: number
  belegt: number
  gesperrt: number
}

/** Belegung je Bereich, in der Reihenfolge der Vorlage. faelle: alle laufenden der Stelle, auch die draußen. */
export function belegung<T extends Partial<SanFall>>(plaetze: Platz[], faelle: T[]): BereichBelegung<T>[] {
  const aus: BereichBelegung<T>[] = []
  for (const platz of plaetze) {
    let b = aus.find(x => x.bereich.toLowerCase() === platz.bereich.toLowerCase())
    if (!b) { b = { bereich: platz.bereich, plaetze: [], frei: 0, gehalten: 0, belegt: 0, gesperrt: 0 }; aus.push(b) }
    const drauf = belegtVon(platz.id, faelle)
    const frei = !drauf.length && !platz.gesperrt
    const halt = frei ? gehaltenFuer(platz.id, faelle) : null
    b.plaetze.push({ platz, faelle: drauf, frei, halt })
    if (drauf.length) b.belegt++
    else if (platz.gesperrt) b.gesperrt++
    else if (halt) b.gehalten++
    else b.frei++
  }
  return aus
}

export function platzArtName(x: PlatzArt | string): string {
  const a = PLATZ_ARTEN.find(p => p.id === x)
  return a ? a.name : 'Sonstiges'
}
