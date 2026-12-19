// Patientenzugang /p/:code über den Server (pb_hooks/patientenzugang.pb.js, Owner 29.11.2026): Code,
// Geburtsdatum, Fehlversuche und Ablauf prüft der Server; das Protokoll kommt erst danach. Kennt der
// Server die Route nicht (404 ohne „grund“: alter_server), zeigt die Seite seit Punkt 2 „Keine Verbindung“.

import { pb } from './pocketbase'

export interface ZugangDatensatz {
  id: string
  created: string
  organization_id: string
  absender_status: string
  payload: Record<string, unknown>
}

export type ZugangAntwort =
  | { art: 'geburtsdatum' }
  | { art: 'ok'; datensatz: ZugangDatensatz; gueltigBis: string }
  | { art: 'falsch'; versuche: number }
  | { art: 'gesperrt' }
  | { art: 'abgelaufen' }
  | { art: 'nicht_gefunden' }
  | { art: 'zu_viele'; sekunden: number }
  | { art: 'alter_server' }
  | { art: 'fehler' }

const zahl = (x: unknown, sonst: number) => (typeof x === 'number' && Number.isFinite(x) ? x : sonst)
const text = (x: unknown) => (typeof x === 'string' ? x : '')

/** Antwort des Servers lesen (rein, für die Prüffälle). status: HTTP-Status, body: JSON oder null. */
export function zugangLesen(status: number, body: unknown): ZugangAntwort {
  const b = body && typeof body === 'object' ? body as Record<string, unknown> : {}
  const grund = text(b.grund)
  if (!grund) return status === 404 ? { art: 'alter_server' } : { art: 'fehler' }
  switch (grund) {
    // Ohne Zahlen und ohne Organisation: so sieht ein unbekannter Code genauso aus
    case 'geburtsdatum': return { art: 'geburtsdatum' }
    case 'ok': {
      const d = b.datensatz && typeof b.datensatz === 'object' ? b.datensatz as Record<string, unknown> : null
      const payload = d && d.payload && typeof d.payload === 'object' && !Array.isArray(d.payload) ? d.payload as Record<string, unknown> : null
      if (!d || !payload || !text(d.id)) return { art: 'fehler' }
      return {
        art: 'ok', gueltigBis: text(b.gueltig_bis),
        datensatz: { id: text(d.id), created: text(d.created), organization_id: text(d.organization_id), absender_status: text(d.absender_status), payload },
      }
    }
    case 'falsch': return { art: 'falsch', versuche: zahl(b.versuche, 0) }
    case 'gesperrt': return { art: 'gesperrt' }
    case 'abgelaufen': return { art: 'abgelaufen' }
    case 'nicht_gefunden': return { art: 'nicht_gefunden' }
    case 'zu_viele': return { art: 'zu_viele', sekunden: zahl(b.sekunden, 60) }
    default: return { art: 'fehler' }
  }
}

/** Beim Server fragen: erst nur mit Code, dann mit Geburtsdatum. */
export async function zugangAnfragen(code: string, geburtsdatum = ''): Promise<ZugangAntwort> {
  try {
    const r = await pb.send<Record<string, unknown>>('/api/responda/patientenzugang', {
      method: 'POST', body: { code, geburtsdatum }, requestKey: null,
    })
    return zugangLesen(200, r)
  } catch (e) {
    const f = e as { status?: number; response?: unknown; data?: unknown }
    // Netz weg oder abgebrochen: status 0
    if (!f || typeof f.status !== 'number' || f.status === 0) return { art: 'fehler' }
    return zugangLesen(f.status, f.response ?? f.data)
  }
}
