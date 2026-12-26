// Das Protokoll eines Falls in der Maske: Schreiber (schreiber.ts) mit Netz, Gerätespeicher und Takt verbunden.

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { newId } from '../../lib/ids'
import { pb } from '../../lib/pocketbase'
import { ENTWURF_FRIST_MS, entwurfNachruecken, tresorBereit } from '../../lib/tresor'
import { entwurfSchluessel, entwurfSpeicher } from '../public/doku/entwurf'
import { vorbelegungAus } from '../../lib/sanitaet/vorbelegung'
import type { SanFall } from '../../lib/sanitaet/typen'
import type { Werte } from '../public/doku/DokuFeld'
import { san, type Antwort, type Fehler } from './api'
import { SCHRITT_MS, type Geraet } from './geraet'
import { FallSchreiber, ZEITEN, type Ablage, type FallEntwurf, type Kopf, type Netz, type Zustand } from './schreiber'

/** Protokolle, die in diesem Fenster gerade offen sind (liegend.ts lässt sie in Ruhe) */
export const offeneProtokolle = new Set<string>()

const NOCH_NICHT: Fehler = { ok: false, status: 0, grund: 'netz', text: 'Die Eingaben zu diesem Patienten sind noch nicht übertragen.', d: {} }

/** Zuerst geht raus, was zu diesem Patienten auf dem Gerät wartet: Ohne seine Aufnahme kennt ihn der Server nicht. */
export function netzVon(fallId: string, g: Geraet): Netz {
  const pfad = `faelle/${encodeURIComponent(fallId)}`
  const danach = async <T>(alles: boolean, tun: () => Promise<Antwort<T>>): Promise<Antwort<T>> => {
    if (g.wartetZu(fallId)) await g.vorher(fallId)
    return g.nochNichtDa(fallId) || (alles && g.wartetZu(fallId)) ? NOCH_NICHT : tun()
  }
  return {
    // Kennt das Gerät den Patienten, wartet niemand lange: Dann beginnt das Protokoll ohne Netz
    holen: () => danach(false, () => san('GET', `${pfad}/doku`, undefined, g.fall(fallId) ? SCHRITT_MS : undefined)),
    speichern: (werte, version) => danach(false, () => san('POST', `${pfad}/doku`, { werte, version })),
    abschliessen: (o) => danach(true, () => san('POST', `${pfad}/abschliessen`, o)),
  }
}

/** Womit ein Protokoll ohne Netz beginnt: was die Tafel auf dem Gerät weiß, und der Name nur, wenn er hier eingetippt wurde */
export function ersatzVon(fallId: string, g: Geraet): { kopf: Kopf; werte: Werte } | null {
  const d = g.fall(fallId)
  if (!d || !d.darf.dokumentieren) return null
  const f = d.fall, b = g.aufnahme(fallId)?.body
  return {
    kopf: {
      fall_id: fallId, nummer: f.nummer, kennzeichen: f.kennzeichen, stelle: d.stelle.name, einsatz_nr: d.einsatz.nummer, stand: f.stand, verbleib: f.verbleib,
      dokumentieren: true, abschliessen: false, abgeschlossen: false, protokoll_id: '',
    },
    werte: vorbelegungAus({ ...f, vorname: String(b?.vorname ?? ''), name: String(b?.name ?? '') } as Partial<SanFall>, { nummer: d.einsatz.nummer }) as Werte,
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

export function useFallSchreiber(fallId: string, orgCode: string, g: Geraet): { schreiber: FallSchreiber | null; zustand: Zustand | null } {
  const [schreiber, setSchreiber] = useState<FallSchreiber | null>(null)
  const userId = g.wer.id

  useEffect(() => {
    if (!fallId || !orgCode || !userId) return
    const s = new FallSchreiber({ netz: netzVon(fallId, g), ersatz: () => ersatzVon(fallId, g), ablage: ablageVon(`${orgCode}_u_${userId}_fall_${fallId}`, () => nochAngemeldet(userId)), neueKennung: newId })
    let aus = false
    offeneProtokolle.add(fallId)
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
      void s.verlassen().finally(() => { offeneProtokolle.delete(fallId) })
    }
  }, [fallId, orgCode, userId, g])

  const leer = useCallback(() => null, [])
  const zustand = useSyncExternalStore<Zustand | null>(schreiber?.hoeren ?? NICHTS, schreiber?.lesen ?? leer)
  return { schreiber, zustand }
}
