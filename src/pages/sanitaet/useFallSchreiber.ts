// Das Protokoll eines Falls in der Maske: Schreiber (schreiber.ts) mit Netz, Gerätespeicher und Takt verbunden.

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { newId } from '../../lib/ids'
import { pb } from '../../lib/pocketbase'
import { ENTWURF_FRIST_MS, entwurfNachruecken, tresorBereit } from '../../lib/tresor'
import { entwurfSchluessel, entwurfSpeicher } from '../public/doku/entwurf'
import { san } from './api'
import { FallSchreiber, ZEITEN, type Ablage, type FallEntwurf, type Netz, type Zustand } from './schreiber'

function netzVon(fallId: string): Netz {
  const pfad = `faelle/${encodeURIComponent(fallId)}`
  return {
    holen: () => san('GET', `${pfad}/doku`),
    speichern: (werte, version) => san('POST', `${pfad}/doku`, { werte, version }),
    abschliessen: (o) => san('POST', `${pfad}/abschliessen`, o),
  }
}

/**
 * Ist diese Person hier noch angemeldet? Nach dem Abmelden (auch in einem anderen Fenster) ist das Konto weg; eine nur
 * abgelaufene Anmeldung zählt noch, sonst ginge der Text beim Ablauf verloren.
 */
const nochAngemeldet = (userId: string) => ((pb.authStore.record ?? pb.authStore.model) as { id?: string } | null)?.id === userId

/**
 * Der Entwurf je Person und Fall, verschlüsselt wie jeder Entwurf (tresor.ts); verfällt nach einem Tag. Nach dem Abmelden
 * schreibt ein noch offenes Fenster keinen mehr: Das Abmelden hat die Entwürfe gerade gelöscht.
 */
export function ablageVon(ort: string, darf: () => boolean = () => true): Ablage {
  const k = entwurfSchluessel(ort)
  const weg = () => { try { entwurfSpeicher().removeItem(k) } catch { /* war nie da */ } }
  return {
    lesen() {
      try {
        entwurfNachruecken(k)
        const e = JSON.parse(entwurfSpeicher().getItem(k) ?? 'null') as FallEntwurf | null
        if (!e || typeof e !== 'object' || !e.werte || !e.basis || !e.kopf || !Array.isArray(e.konflikte)) return null
        if (!(Math.abs(Date.now() - Date.parse(e.stand)) <= ENTWURF_FRIST_MS)) { weg(); return null }
        return e
      } catch { return null }
    },
    schreiben(e) { if (!darf()) return false; try { entwurfSpeicher().setItem(k, JSON.stringify(e)); return true } catch { return false } },
    weg,
  }
}

const NICHTS = () => () => {}

export function useFallSchreiber(fallId: string, orgCode: string, userId: string): { schreiber: FallSchreiber | null; zustand: Zustand | null } {
  const [schreiber, setSchreiber] = useState<FallSchreiber | null>(null)

  useEffect(() => {
    if (!fallId || !orgCode || !userId) return
    const s = new FallSchreiber({ netz: netzVon(fallId), ablage: ablageVon(`${orgCode}_u_${userId}_fall_${fallId}`, () => nochAngemeldet(userId)), neueKennung: newId })
    let aus = false
    // Erst den Gerätespeicher öffnen, sonst bliebe ein liegender Entwurf unbemerkt
    void tresorBereit().then(() => { if (!aus) { setSchreiber(s); void s.oeffnen() } })
    const uhr = setInterval(() => { if (document.visibilityState !== 'hidden') void s.frisch() }, ZEITEN.FRISCH_MS)
    const sicht = () => { if (document.visibilityState === 'hidden') { s.entwurf(); void s.speichern() } else void s.frisch() }
    const online = () => { if (s.zustand.phase === 'fehler') void s.oeffnen(); else void s.frisch() }
    const weg = () => s.entwurf()
    document.addEventListener('visibilitychange', sicht)
    window.addEventListener('online', online)
    window.addEventListener('pagehide', weg)
    return () => {
      aus = true
      clearInterval(uhr)
      document.removeEventListener('visibilitychange', sicht)
      window.removeEventListener('online', online)
      window.removeEventListener('pagehide', weg)
      setSchreiber(null)
      void s.verlassen()
    }
  }, [fallId, orgCode, userId])

  const leer = useCallback(() => null, [])
  const zustand = useSyncExternalStore<Zustand | null>(schreiber?.hoeren ?? NICHTS, schreiber?.lesen ?? leer)
  return { schreiber, zustand }
}
