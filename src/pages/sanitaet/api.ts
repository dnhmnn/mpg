// Der Weg zum Server: alle Daten des Sanitätsdienstes kommen über /api/responda/sanitaet/* (pb_hooks/sanitaet.pb.js),
// nie über die Sammlungen. Fehler tragen einen Grund (Kennung) und einen fertigen deutschen Satz vom Server.

import { pb } from '../../lib/pocketbase'

export type Fehler = { ok: false; status: number; grund: string; text: string; d: Record<string, unknown> }
export type Antwort<T> = { ok: true; d: T } | Fehler

/** Länger wartet niemand vor dem Patienten; danach gilt die Antwort als verloren und wird wiederholt. */
const ZEIT_MS = 20000

const OHNE_NETZ = 'Keine Verbindung zum Server.'

/** Kam gar keine verwertbare Antwort? Dann ist offen, ob der Server etwas getan hat: später mit derselben Kennung noch einmal. */
export function unklar(f: Fehler): boolean {
  return f.grund === 'netz'
}

/** Nach jeder Anfrage: Kam eine Antwort, und wie spät ist es am Server? (geraet.ts: Leitung, Uhr, Nachreichen) */
export type Leitung = (o: { gut: boolean; jetzt?: unknown; mitte: number }) => void
const hoerer = new Set<Leitung>()
export function leitungHoeren(f: Leitung): () => void { hoerer.add(f); return () => { hoerer.delete(f) } }

export async function san<T>(weg: 'GET' | 'POST', pfad: string, body?: Record<string, unknown>, zeitMs = ZEIT_MS): Promise<Antwort<T>> {
  const start = Date.now()
  const r = await fragen<T>(weg, pfad, body, zeitMs)
  const mitte = (start + Date.now()) / 2
  hoerer.forEach(f => f({ gut: r.ok === true || r.grund !== 'netz', jetzt: r.ok === true ? (r.d as { jetzt?: unknown } | null)?.jetzt : undefined, mitte }))
  return r
}

async function fragen<T>(weg: 'GET' | 'POST', pfad: string, body: Record<string, unknown> | undefined, zeitMs: number): Promise<Antwort<T>> {
  const ende = new AbortController()
  const uhr = setTimeout(() => ende.abort(), zeitMs)
  try {
    return { ok: true, d: await pb.send<T>(`/api/responda/sanitaet/${pfad}`, { method: weg, body, requestKey: null, signal: ende.signal }) }
  } catch (e) {
    const x = e as { status?: number; response?: Record<string, unknown> }
    const status = Number(x?.status) || 0, d = x?.response && typeof x.response === 'object' ? x.response : {}
    // 429 und 5xx ohne Grund: Zwischenstation oder überlasteter Server, wie ohne Netz behandeln
    if (status === 0 || (!d.grund && (status >= 500 || status === 429))) return { ok: false, status, grund: 'netz', text: OHNE_NETZ, d }
    if (status === 401) return { ok: false, status, grund: 'anmeldung', text: 'Du bist nicht mehr angemeldet.', d }
    return { ok: false, status, grund: String(d.grund ?? ''), text: String(d.grund ? d.message : '') || 'Das hat der Server nicht angenommen.', d }
  } finally {
    clearTimeout(uhr)
  }
}
