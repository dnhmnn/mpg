// Verbindet den Übertrager (geraet.ts) mit der App: ein Gerät je angemeldeter Person, verschlüsselter Speicher, Leitung,
// Auslöser zum Übertragen. Läuft auch, wenn gerade keine Seite des Sanitätsdienstes offen ist (hintergrund.ts).

import { useEffect, useSyncExternalStore } from 'react'
import { newId } from '../../lib/ids'
import { pb } from '../../lib/pocketbase'
import { TRESOR_EREIGNIS, TRESOR_OFFEN_EREIGNIS, tresorSchluesselMit, tresorWeiche, tresorZustand } from '../../lib/tresor'
import { leitungHoeren, san } from './api'
import { Geraet } from './geraet'
import { ENTWURF_ANFANG, liegende, liegendeSenden } from './liegend'

const SPERRE = 'responda-sanitaet-senden'
/** So oft wird ohne offene Seite nachgesehen, ob das Netz wieder da ist */
const TAKT_MS = 20000
const NOCHMAL_MS = 1500

let dieses: Geraet | null = null
let verbunden = false

/** Nur ein Fenster überträgt; hat ein anderes die Sperre, ist nichts zu tun. */
async function allein(tun: () => Promise<void>): Promise<void> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (!locks) return tun()
  await locks.request(SPERRE, { ifAvailable: true }, async schloss => { if (schloss) await tun() })
}

const werAngemeldet = () => { const m = pb.authStore.model as { id?: string; name?: string } | null; return m?.id ? { id: m.id, name: String(m.name ?? '') } : null }

/** Erst die Einträge, dann Protokolle, die ohne Netz liegen geblieben sind */
async function allesSenden(g: Geraet) {
  await g.uebertrage()
  if (!liegende(tresorSchluesselMit(ENTWURF_ANFANG), g.wer.id).length) { g.protokolleSetzen([]); return }
  if (g.leitungWeg || g.anmelden) return
  const { ablageVon, netzVon, offeneProtokolle } = await import('./useFallSchreiber')
  await liegendeSenden(g, { netz: id => netzVon(id, g), ablage: ort => ablageVon(ort, () => werAngemeldet()?.id === g.wer.id), offen: id => offeneProtokolle.has(id), neueKennung: newId })
}

function verbinden() {
  if (verbunden || typeof window === 'undefined') return
  verbunden = true
  const los = () => { if (dieses && dieses.wer.id === werAngemeldet()?.id && document.visibilityState !== 'hidden') void allesSenden(dieses) }
  leitungHoeren(o => {
    const warDa = dieses?.leitungWeg === false
    dieses?.leitung(o)
    // Oft ist es nur ein Aussetzer: gleich noch einmal, bevor jemand die Uhrzeit statt der Nummer aufs Bändchen schreibt
    if (!o.gut && warDa) setTimeout(() => { if (dieses?.wartet()) los() }, NOCHMAL_MS)
  })
  const neu = () => dieses?.neuLesen()
  window.addEventListener('online', los)
  document.addEventListener('visibilitychange', los)
  window.addEventListener(TRESOR_EREIGNIS, neu)
  window.addEventListener(TRESOR_OFFEN_EREIGNIS, neu)
  setInterval(() => { if (dieses && (dieses.wartet() || dieses.protokolle.length || liegende(tresorSchluesselMit(ENTWURF_ANFANG), dieses.wer.id).length)) los() }, TAKT_MS)
}

/** Beim Start der App (hintergrund.ts) */
export const sendenVon = (wer: { id: string; name: string }) => allesSenden(geraetVon(wer))

/** Das Gerät dieser Person; wechselt die Anmeldung, beginnt es neu (die Einträge der anderen bleiben unter ihr liegen). */
export function geraetVon(wer: { id: string; name: string }): Geraet {
  if (dieses?.wer.id !== wer.id) {
    dieses = new Geraet({ wer, speicher: tresorWeiche, verschluesselt: () => tresorZustand() === 'verschluesselt', senden: san, neueKennung: newId, allein })
  }
  verbinden()
  return dieses!
}

/** Zeichnet neu, sobald sich etwas ändert: Eintrag dazu, übertragen, Leitung weg oder wieder da */
export function useGeraet(wer: { id: string; name: string }): Geraet {
  const g = geraetVon(wer)
  useSyncExternalStore(g.hoeren, g.stand)
  useEffect(() => { void allesSenden(g) }, [g])
  return g
}
