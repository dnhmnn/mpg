// Leiser Hinweis beim Aufnehmen: Gibt es heute schon jemanden mit demselben Kennzeichen oder denselben Initialen und
// passendem Alter? Verglichen werden nur Kennzeichen, Initialen und Alter; gezeigt nur Nummer, Initialen, Alter und
// Uhrzeit, nie der Zustand (Plan 1).

import { einzeilig, txt } from '../einsatzdoku/text'
import { STUNDE, uhrzeitBerlin } from '../einsatzdoku/zeit'
import { alterText, initialenAus, initialenSauber } from './anzeige'
import { beginnMs, istDraussen } from './fristen'
import { GRENZEN, type SanFall } from './typen'

export interface Aehnlich { id: string; nummer: number; kurz: string; alter: string; um: string; gleichesKennzeichen: boolean; draussen: boolean }

function jahre(f: Partial<SanFall>): number | null {
  const t = einzeilig(f.alter_wert)
  if (!/^[0-9]{1,3}$/.test(t)) return null
  return f.alter_einheit === 'monate' ? Number(t) / 12 : Number(t)
}

/** Unbekanntes Alter passt immer; geschätzt mit 10 Jahren Spielraum, sonst mit einem. */
export function alterPasst(a: Partial<SanFall>, b: Partial<SanFall>): boolean {
  const x = jahre(a), y = jahre(b)
  if (x === null || y === null) return true
  return Math.abs(x - y) <= (a.alter_geschaetzt || b.alter_geschaetzt ? 10 : 1)
}

const kz = (x: unknown) => einzeilig(x).toLowerCase().replace(/[^a-z0-9äöü]+/g, '')

export function aehnlicheFaelle(neu: Partial<SanFall>, faelle: SanFall[], jetzt: number): Aehnlich[] {
  const ini = initialenAus(neu.vorname, neu.name) || initialenSauber(neu.initialen)
  const kennzeichen = kz(neu.kennzeichen)
  if (!ini && !kennzeichen) return []
  return faelle
    .filter(f => f.id !== neu.id && f.stand !== 'storniert')
    .map(f => ({ f, an: beginnMs(f), k: kennzeichen !== '' && kz(f.kennzeichen) === kennzeichen }))
    .filter(x => x.an !== null && jetzt - x.an <= GRENZEN.AEHNLICH_H * STUNDE && (x.k || (ini !== '' && txt(x.f.initialen) === ini && alterPasst(neu, x.f))))
    .sort((a, b) => Number(b.k) - Number(a.k) || b.an - a.an || b.f.nummer - a.f.nummer)
    .slice(0, GRENZEN.AEHNLICH_MAX)
    .map(x => ({ id: x.f.id, nummer: x.f.nummer, kurz: txt(x.f.initialen), alter: alterText(x.f), um: uhrzeitBerlin(x.an), gleichesKennzeichen: x.k, draussen: istDraussen(x.f) }))
}
