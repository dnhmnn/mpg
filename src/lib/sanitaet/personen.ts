// Was ein Konto unabhängig vom Dienst darf (Plan 3.3). Kein neues Recht: Führung = „Einsätze verwalten“ (einsaetze),
// ärztliche Leitung = „Patienten“ (patienten), beide auch befristet; Leitung = role admin. Der Supervisor zählt nur in
// der eigenen Organisation, und dort wie die Leitung; er ist nie Absender eines Protokolls.
//
// Das Modul ist nur frei, wenn es ausdrücklich gebucht ist (F14). Anders als bei den übrigen Modulen heißt „nichts
// eingetragen“ hier: nicht frei.

import { txt } from '../einsatzdoku/text'
import { befristetGueltig, rechteVon } from '../einsatzdoku/rechte'

export const MODUL_ID = 'sanitaetsdienst'
/** Ohne diese beiden Module läuft der Sanitätsdienst nicht; sie werden nicht mitgebucht. */
export const MODUL_BRAUCHT = ['einsaetze', 'patienten']

export interface Person {
  id: string
  organization_id: string
  supervisor: boolean
  /** Leitung der Organisation (role admin) oder Supervisor in der eigenen Organisation */
  leitung: boolean
  /** Einsätze verwalten (Leitung immer) */
  fuehrung: boolean
  /** Ärztliche Leitung: Recht patienten */
  aerztlich: boolean
}

function objekt(x: unknown): Record<string, unknown> {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return {} }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
}

/** Konto prüfen: aktiv, nicht abgelaufen, keine Teilnehmenden, Organisation gesetzt; sonst null. */
export function personAus(user: unknown, jetzt: number): Person | null {
  const u = user as Parameters<typeof rechteVon>[0]
  const r = rechteVon(u, jetzt)
  const org = txt((objekt(user)).organization_id)
  if (!r.aktiv || !org) return null
  const leitung = r.leitung || r.supervisor
  return {
    id: u.id, organization_id: org, supervisor: r.supervisor, leitung, fuehrung: r.fuehrung,
    aerztlich: objekt(u.permissions).patienten === true || befristetGueltig(objekt(u.temp_permissions).patienten, jetzt),
  }
}

/** Modul ausdrücklich gebucht, samt Einsätzen und Patienten? */
export function modulGebucht(org: unknown): boolean {
  let l = objekt(org).freigeschaltet
  if (typeof l === 'string') {
    try { l = JSON.parse(l) } catch { return false }
  }
  if (!Array.isArray(l)) return false
  const gebucht = l
  return [MODUL_ID, ...MODUL_BRAUCHT].every(m => gebucht.indexOf(m) >= 0)
}

/** Zielzeiten und Intervalle eintragen und bestätigen: Leitung und ärztliche Leitung. */
export function darfZiele(p: Person | null): boolean {
  return !!p && (p.leitung || p.aerztlich)
}

/** Standorte und ihre Vorlagen, Stelle eröffnen: Leitung und Führung. */
export function darfStandorte(p: Person | null): boolean {
  return !!p && (p.leitung || p.fuehrung)
}
