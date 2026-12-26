// Einsatzzeit aus der Dienstliste (Plan 7.8; Owner, 26.12.2026): ein Vorschlag für „Ich war dabei“ und der Vergleich für
// die Führung. Die Dienstliste regelt den Zugang zu den Patienten; sie trägt niemanden ein und bestätigt nichts. Jeder
// gibt seine Zeit selbst an, die Führung bestätigt sie wie bei jedem Einsatz.

import { txt } from '../einsatzdoku/text'
import { GRENZEN as ED } from '../einsatzdoku/typen'
import { MINUTE, pbZeit, STUNDE, zeitMs } from '../einsatzdoku/zeit'
import { dienstEnde } from './auswertung'
import type { ListenEintrag, SanFall, SanStelle } from './typen'
import { bestaetigt } from './zugang'

/** So weit dürfen Beginn und Ende auseinanderliegen und gelten noch als gleich. */
export const GLEICH_MIN = 5

export interface Dienstzeit {
  user_id: string
  name: string
  von: string
  bis: string
  /** Vor dem Ende ausgetragen */
  frueher: boolean
}

const minute = (ms: number) => Math.floor(ms / MINUTE) * MINUTE

/** Zeitraum des Dienstes über alle Stellen des Einsatzes; null, solange eine offen ist oder keine eröffnet war. */
export function dienstRaum(stellen: SanStelle[], faelle: Partial<SanFall>[]): { von: number; bis: number } | null {
  let von = Infinity, bis = -Infinity
  for (const s of stellen) {
    const a = zeitMs(s.von), e = dienstEnde(s, faelle)
    if (s.status !== 'beendet' || a === null || e === null) return null
    // Vor dem geplanten Beginn beendet: Diese Stelle hat nie gearbeitet
    if (e <= a) continue
    von = Math.min(von, a)
    bis = Math.max(bis, e)
  }
  return bis > von ? { von: minute(von), bis: minute(bis) } : null
}

/**
 * Zeit einer Person: vom Beginn des Dienstes (oder ab wann sie eingetragen war) bis zum Ende (oder bis zum Austragen).
 * Keine Angabe bei angefragt, abgelehnt und entzogen, und keine über 24 Stunden: So lange war niemand am Stück da.
 */
export function dienstzeit(e: ListenEintrag, raum: { von: number; bis: number } | null): Dienstzeit | null {
  if (!raum || (e.status !== 'aktiv' && e.status !== 'ausgetragen') || !bestaetigt(e)) return null
  const ab = zeitMs(e.wirksam_ab), weg = e.status === 'ausgetragen' ? zeitMs(e.ausgetragen_am) : null
  if (txt(e.wirksam_ab) !== '' && ab === null) return null
  if (e.status === 'ausgetragen' && weg === null) return null
  const von = ab === null ? raum.von : Math.max(raum.von, minute(ab)), bis = weg === null ? raum.bis : Math.min(raum.bis, minute(weg))
  if (bis <= von || bis - von > ED.MAX_DAUER_H * STUNDE) return null
  return { user_id: e.user_id, name: txt(e.name), von: pbZeit(von), bis: pbZeit(bis), frueher: bis < raum.bis }
}

export function dienstzeiten(eintraege: ListenEintrag[], stellen: SanStelle[], faelle: Partial<SanFall>[]): Dienstzeit[] {
  const raum = dienstRaum(stellen, faelle)
  return eintraege.map(e => dienstzeit(e, raum)).filter((x): x is Dienstzeit => x !== null).sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1))
}

/** Wie viele waren im Dienst? Nur bestätigte Einträge, die vor dem Ende galten. */
export function personenImDienst(eintraege: ListenEintrag[], ende: number | null): number {
  return eintraege.filter(e => (e.status === 'aktiv' || e.status === 'ausgetragen') && bestaetigt(e) && (ende === null || (zeitMs(e.wirksam_ab) ?? 0) < ende)).length
}

/** Was der Vergleich von einem Eintrag „Ich war dabei“ braucht */
export interface ZeitEintrag { id: string; user_id: string; status?: string; von?: string; bis?: string }

export interface Abgleich<T extends ZeitEintrag> {
  /** Offen, genau ein Eintrag, Zeit wie in der Dienstliste (höchstens 5 Minuten Unterschied) */
  gleich: { e: T; d: Dienstzeit }[]
  /** Offen und anders, mehrere Einträge oder nicht in der Dienstliste (d: null): einzeln ansehen */
  anders: { e: T; d: Dienstzeit | null }[]
  /** In der Dienstliste, aber ohne Eintrag (ein abgelehnter ist einer) */
  fehlt: Dienstzeit[]
  /** Schon geprüft */
  fertig: number
}

const nah = (a: unknown, b: unknown) => { const x = zeitMs(a), y = zeitMs(b); return x !== null && y !== null && Math.abs(x - y) <= GLEICH_MIN * MINUTE }

export function zeitenAbgleich<T extends ZeitEintrag>(eintraege: T[], zeiten: Dienstzeit[]): Abgleich<T> {
  const r: Abgleich<T> = { gleich: [], anders: [], fehlt: [], fertig: 0 }
  for (const e of eintraege) {
    if (e.status !== 'offen') { r.fertig++; continue }
    const d = zeiten.find(x => x.user_id === e.user_id) || null
    const allein = eintraege.filter(x => x.user_id === e.user_id && x.status !== 'abgelehnt').length === 1
    if (d && allein && nah(e.von, d.von) && nah(e.bis, d.bis)) r.gleich.push({ e, d })
    else r.anders.push({ e, d })
  }
  r.fehlt = zeiten.filter(d => !eintraege.some(e => e.user_id === d.user_id))
  return r
}
