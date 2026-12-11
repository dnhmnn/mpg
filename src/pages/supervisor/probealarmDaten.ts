// Daten des Probealarms (nur Supervisor, Owner 10.12.2026): Organisationen, ihre Fahrzeuge (mit Funkrufnamen) und ihre
// Probealarme über die Supervisor-Route (die API-Regeln von fahrzeuge und einsaetze lassen nur die eigene Organisation
// zu; Durchsicht 11.12.2026), Senden über die Supervisor-Route (derselbe Verarbeitungsweg wie der FE2-Eingang, nur ohne
// Schlüssel, Herkunft „probe“) und Löschen über die Route (samt Einträgen und automatischen Fahrten; die Löschsperre gilt
// für Proben nicht). Responda alarmiert nie: kein Push, keine Benachrichtigung.
// Namen der Routen an einer Stelle (PROBE_API); die Rechnung steht in probealarm.ts.
import { pb } from '../../lib/pocketbase'
import { pbOptionen } from '../../lib/mpg/schreiben'
import { probeListeLesen, type ProbeEingabe, type ProbeEinsatz, type ProbeFahrzeug } from './probealarm'

export const PROBE_API = {
  /** POST { organization_id, nummer, stichwort, fahrzeuge, datum, zeit } → { ok, grund, einsatz_id, nummer, neu, zugeordnet, unbekannt } */
  senden: '/api/responda/alarm/probe',
  /** GET ?organization_id=… → { fahrzeuge: [{ id, name, funkrufname }], einsaetze: [{ id, nummer, stichwort, alarm_am, fahrzeuge, unbekannt, eintraege, fahrten }] } */
  liste: '/api/responda/alarm/probe',
  /** POST { id } → { ok, eintraege, fahrten } */
  loeschen: '/api/responda/alarm/probe/loeschen',
} as const

export interface OrgKurz { id: string; name: string; code: string }

export async function organisationenLaden(): Promise<OrgKurz[]> {
  const l = await pb.collection('organizations').getFullList<{ id: string; org_name?: string; org_code?: string }>({ fields: 'id,org_name,org_code', sort: 'org_name', ...pbOptionen() })
  return l.map(o => ({ id: o.id, name: (o.org_name || '').trim() || 'Ohne Namen', code: o.org_code || '' }))
}

/** Fahrzeuge (nicht archiviert) und die letzten Probealarme einer Organisation; nie Adresse oder Bericht. */
export async function probeListe(orgId: string): Promise<{ fahrzeuge: ProbeFahrzeug[]; einsaetze: ProbeEinsatz[] }> {
  const a = await pb.send<unknown>(PROBE_API.liste, { method: 'GET', query: { organization_id: orgId }, ...pbOptionen() })
  return probeListeLesen(a)
}

/** Einen Probealarm löschen; der Server nimmt nur Einsätze mit Herkunft „probe“ und räumt Einträge und Fahrten mit ab. */
export async function probeLoeschen(id: string): Promise<void> {
  await pb.send(PROBE_API.loeschen, { method: 'POST', body: { id }, ...pbOptionen(30_000) })
}

export interface ProbeAntwort { ok: boolean; grund: string; einsatzId: string; nummer: string; neu: boolean | null; unbekannt: string[] }

/** Probealarm senden. Wirft bei Ablehnung oder ohne Verbindung (Text über probeFehlerText). */
export async function probeSenden(e: ProbeEingabe): Promise<ProbeAntwort> {
  const a = await pb.send<Record<string, unknown>>(PROBE_API.senden, { method: 'POST', body: e, ...pbOptionen(30_000) })
  const unbekannt = Array.isArray(a?.unbekannt) ? (a.unbekannt as unknown[]).filter((x): x is string => typeof x === 'string') : []
  return {
    ok: a?.ok !== false,
    grund: typeof a?.grund === 'string' ? a.grund : '',
    einsatzId: typeof a?.einsatz_id === 'string' ? a.einsatz_id : typeof a?.id === 'string' ? a.id : '',
    nummer: typeof a?.nummer === 'string' ? a.nummer : e.nummer,
    neu: typeof a?.neu === 'boolean' ? a.neu : null,
    unbekannt,
  }
}

/** Text einer Ablehnung der Route (der Server antwortet deutsch), sonst ein allgemeiner. */
export function probeFehlerText(e: unknown): string {
  const f = (e ?? {}) as { status?: number; response?: { message?: string; grund?: string } }
  if (f.status === 0) return 'Keine Verbindung zum Server. Bitte erneut versuchen.'
  if (f.status === 404 && !f.response?.grund) return 'Der Probealarm ist am Server noch nicht eingerichtet.'
  const satz = (f.response?.message || '').trim()
  if (satz && !/^(The |Only |You |Failed |Something |Missing |Not )/i.test(satz)) return satz
  if (f.status === 403) return 'Nur der Supervisor kann einen Probealarm senden.'
  return 'Der Probealarm wurde nicht angenommen.'
}
