// „Hohes Patientenaufkommen“ (Owner, F12): Ab einer Zahl, die die Organisation festlegt, zeigen Tafel und Bildschirm ein ruhiges
// Band, und die Aufnahme fragt nur Kennzeichen und Platz. Reines Zählen; Responda übernimmt keine Sichtung, bildet keine
// Kategorien und alarmiert nicht.

import { ohneEinschaetzung } from './fristen'
import type { SanFall, SanWerte } from './typen'

export interface VieleZugleich {
  ueber: boolean
  wartend: number
  /** Anwesend und noch nicht eingeschätzt */
  offen: number
  text: string
}

export function vieleZugleich(faelle: Partial<SanFall>[], w: SanWerte): VieleZugleich {
  const wartend = faelle.filter(f => f.stand === 'wartet').length
  const offen = faelle.filter(ohneEinschaetzung).length
  const ueber = typeof w.manv === 'number' && w.manv > 0 && Math.max(wartend, offen) >= w.manv
  const zahlen = `Wartebereich ${wartend}, Ersteinschätzung offen ${offen}`
  return { ueber, wartend, offen, text: !ueber ? '' : w.manv_text ? `${w.manv_text} (${zahlen})` : `Viele Patienten zugleich: ${zahlen}` }
}
