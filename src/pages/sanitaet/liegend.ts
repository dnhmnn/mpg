// Protokolle, die ohne Netz weitergeschrieben und dann geschlossen wurden, nachträglich zum Server bringen (P8). Sonst lägen
// sie, bis jemand sie wieder öffnet, und fielen nach einem Tag weg. Zusammengeführt wird wie immer (schreiber.ts); was zwei
// verschieden geändert haben oder was der Server nicht mehr nimmt, bleibt als Entwurf liegen, bis ein Mensch es ansieht.
import { tresorSchluesselMit } from '../../lib/tresor'
import type { Geraet } from './geraet'
import { FallSchreiber, type Ablage, type Netz } from './schreiber'

export const ENTWURF_ANFANG = 'doku_entwurf_'
/** Entwürfe dieser Person zu Fällen: Ort (für die Ablage) und Kennung des Falls */
export function liegende(schluessel: string[], userId: string): { ort: string; fall_id: string }[] {
  const teil = `_u_${userId}_fall_`
  return schluessel.flatMap(k => { const i = k.indexOf(teil); return k.startsWith(ENTWURF_ANFANG) && i > 0 ? [{ ort: k.slice(ENTWURF_ANFANG.length), fall_id: k.slice(i + teil.length) }] : [] })
}

export interface LiegendOptionen { netz: (fallId: string) => Netz; ablage: (ort: string) => Ablage; offen: (fallId: string) => boolean; neueKennung: () => string; schluessel?: () => string[] }

let laeuft = false
export async function liegendeSenden(g: Geraet, o: LiegendOptionen): Promise<void> {
  if (laeuft) return
  laeuft = true
  try {
    const klaeren: Geraet['protokolle'] = []
    for (const { ort, fall_id } of liegende((o.schluessel ?? (() => tresorSchluesselMit(ENTWURF_ANFANG)))(), g.wer.id)) {
      if (o.offen(fall_id) || g.wartetZu(fall_id) || g.nochNichtDa(fall_id)) continue
      const echt = o.ablage(ort), alt = echt.lesen()
      if (!alt) continue
      const nummer = alt.kopf.nummer
      // Schon gemeldet und seitdem unverändert: nicht bei jedem Durchgang wieder öffnen
      const gemeldet = g.protokolle.find(x => x.fall_id === fall_id && x.stand === alt.stand)
      if (gemeldet) { klaeren.push(gemeldet); continue }
      if (alt.konflikte.length) { klaeren.push({ fall_id, nummer, stand: alt.stand, text: STREIT }); continue }
      // Löschen erst, wenn feststeht, dass alles angekommen ist
      const s = new FallSchreiber({ netz: o.netz(fall_id), ablage: { lesen: () => echt.lesen(), schreiben: e => echt.schreiben(e), weg: () => {} }, neueKennung: o.neueKennung })
      await s.oeffnen()
      if (s.zustand.phase === 'bereit' && s.zustand.konflikte.length === 0) await s.speichern()
      const z = s.zustand
      if (z.phase === 'bereit' && z.konflikte.length === 0 && z.sync === 'gespeichert') { s.beiseite(); echt.weg(); continue }
      s.beiseite()
      if (z.phase === 'bereit' && z.konflikte.length > 0) { echt.schreiben(alt); klaeren.push({ fall_id, nummer: z.kopf?.nummer || nummer, stand: alt.stand, text: STREIT }) }
      // Abgeschlossen oder kein Zugang mehr: Der Entwurf bleibt, das Protokoll zeigt beim Öffnen, was fehlt
      else if (z.phase === 'zu') { echt.schreiben(alt); klaeren.push({ fall_id, nummer: z.kopf?.nummer || nummer, stand: alt.stand, text: `${z.text} Ohne Netz erfasste Angaben sind noch auf diesem Gerät gespeichert.` }) }
      else if (z.sync === 'netz') return
    }
    g.protokolleSetzen(klaeren)
  } finally { laeuft = false }
}
const STREIT = 'Eine andere Person hat abweichende Angaben eingetragen. Bitte prüfen und entscheiden.'
