// Beim Start der App (main.tsx): alte Stände und Einträge des Sanitätsdienstes vom Gerät nehmen und Wartendes übertragen,
// auch wenn niemand den Sanitätsdienst öffnet. Wird nur geladen, wenn auf dem Gerät etwas davon liegt.
import { pb } from '../../lib/pocketbase'
import { TRESOR_SANITAET, tresorSchluesselMit, tresorWeiche } from '../../lib/tresor'
import { aufraeumen } from './geraet'
import { ENTWURF_ANFANG, liegende } from './liegend'
import { sendenVon } from './useGeraet'

export function sanitaetStart(jetzt = Date.now()) {
  const s = tresorWeiche()
  if (!s) return
  aufraeumen(s, tresorSchluesselMit, jetzt)
  const m = pb.authStore.model as { id?: string; name?: string } | null
  if (m?.id && pb.authStore.isValid && (tresorSchluesselMit(TRESOR_SANITAET + m.id).length || liegende(tresorSchluesselMit(ENTWURF_ANFANG), m.id).length)) void sendenVon({ id: m.id, name: String(m.name ?? '') })
}

/** Was von dieser Person noch nicht am Server ist (Warnung beim Abmelden) */
export function sanitaetWartend(userId: string): number {
  try { return (JSON.parse(tresorWeiche()?.getItem(TRESOR_SANITAET + userId) ?? '[]') as { lage?: string }[]).filter(e => ['wartet', 'braucht', 'abgelehnt'].includes(e.lage ?? '')).length } catch { return 0 }
}
