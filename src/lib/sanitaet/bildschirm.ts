// Der große Bildschirm ist ein gekoppeltes Gerät der Stelle, keine persönliche Anmeldung (F8). Die Leitung der Stelle
// erzeugt einen Code, das Gerät tauscht ihn einmal gegen einen langen Schlüssel. Er zeigt nur die Tafel dieser einen
// Stelle und auf Antippen den Namen; mit dem Ende der Stelle gilt er nicht mehr.

import { einzeilig, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { istProbe } from '../einsatzdoku/einsatz'
import { zeitMs } from '../einsatzdoku/zeit'
import { LAENGEN, type SanEinsatz, type SanStelle } from './typen'
import { stelleOffen, type FallKurz } from './zugang'

export type BildschirmStatus = 'wartet' | 'gekoppelt' | 'getrennt'

export interface SanBildschirm {
  id: string
  organization_id: string
  einsatz_id: string
  stelle_id: string
  name: string
  status: BildschirmStatus
  code_bis?: string
}

/** Ohne Zeichen, die man am Bildschirm verwechselt (I, L, O, 0, 1) */
export const CODE_ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LAENGE = 8

/** Eingegebener Code: groß, ohne Leerzeichen und Striche; nicht lesbar → leer. */
export function codeSauber(x: unknown): string {
  const s = txt(x).toUpperCase().replace(/[^A-Z0-9]+/g, '')
  if (s.length !== CODE_LAENGE) return ''
  for (let i = 0; i < s.length; i++) if (CODE_ZEICHEN.indexOf(s.charAt(i)) < 0) return ''
  return s
}

/** „ABCD-EFGH“ zum Ablesen */
export function codeText(code: string): string {
  return code.slice(0, 4) + '-' + code.slice(4)
}

/** Wahlweise PIN der Organisation vor dem Aufdecken eines Namens: 4 bis 8 Ziffern; leer: nicht lesbar. */
export function pinSauber(x: unknown): string {
  const s = einzeilig(x)
  return /^[0-9]{4,8}$/.test(s) ? s : ''
}

export function bildschirmName(x: unknown): string {
  return einzeilig(x).slice(0, LAENGEN.STELLE) || 'Bildschirm'
}

/** Läuft der Dienst dieses Bildschirms noch? Dieselben Zeiten wie für den Zugang der Personen. */
export function bildschirmGilt(o: {
  bildschirm: SanBildschirm | null; stelle: SanStelle | null; einsatz: SanEinsatz | null; modul: boolean; faelle: FallKurz[]; jetzt: number
}): Setzen<Record<string, never>> {
  const { bildschirm: b, stelle: s, einsatz: e } = o
  const nein = (grund: string, fehler: string) => ({ ok: false as const, grund, fehler })
  if (!b || b.status !== 'gekoppelt') return nein('getrennt', 'Dieser Bildschirm ist nicht gekoppelt.')
  if (!o.modul || !s || !e || s.id !== b.stelle_id || s.einsatz_id !== e.id || s.organization_id !== b.organization_id || e.organization_id !== b.organization_id || istProbe(e)) {
    return nein('getrennt', 'Dieser Bildschirm ist nicht gekoppelt.')
  }
  if (e.status !== 'aktiv' || !stelleOffen(s, o.faelle, o.jetzt)) return nein('beendet', 'Der Dienst ist beendet.')
  return { ok: true, setzen: {} }
}

/** Lässt sich mit diesem Code noch koppeln? */
export function codeGilt(b: SanBildschirm | null, jetzt: number): boolean {
  const bis = b ? zeitMs(b.code_bis) : null
  return !!b && b.status === 'wartet' && bis !== null && jetzt <= bis
}
