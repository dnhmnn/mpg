// Wer in der Einsatzdokumentation was darf (Owner, 05.12.2026):
// - Eintragen („Ich war dabei“, Fahrten, Mängel melden): jede aktive Einsatzkraft mit dem Grundrecht
//   „dashboard“ (auch befristet), Supervisor immer. Teilnehmende nie.
// - Führung („Einsätze verwalten“, Recht einsaetze, auch befristet), Leitung (role admin) und Supervisor:
//   Einsätze, Bericht mit voller Adresse, Prüfen der Einsatzzeiten, Übersicht und Stunden aller.
// - „Fahrzeuge verwalten“ (fahrzeuge_verwalten, auch befristet), Leitung und Supervisor immer: Stammdaten,
//   Zählerstand, Fahrten bestätigen, Mängel bearbeiten.
// Den Bericht sehen nur, wer Einsätze verwaltet (darfBericht = darfFuehrung).
//
// Genau wie die API-Regeln (Bausteine A, Z, F, V im Entwurf, Abschnitt 3.1): Befristungen gelten nur im
// PocketBase-Format mit Leerzeichen („2026-12-31 23:00:00.000Z“) und solange sie in der Zukunft liegen.
// Zwilling: rechteAus in pb_hooks/einsatzdoku-regeln.js. Die App blendet nur aus; durchgesetzt wird es
// in den Regeln und im Hook.

import type { User } from '../../types'
import { zeitMs } from './zeit'

export interface EdRechte {
  /** Angemeldet, nicht gesperrt, nicht abgelaufen, keine Teilnehmerin, kein Teilnehmer */
  aktiv: boolean
  /** Grundrecht dashboard: eintragen, eigene Einsätze und Stunden */
  zugang: boolean
  /** Einsätze verwalten: Leitung, Recht einsaetze, Supervisor */
  fuehrung: boolean
  /** Fahrzeuge verwalten: Leitung, Recht fahrzeuge_verwalten, Supervisor */
  fahrzeugeVerwalten: boolean
  /** Einsatzbericht mit Adresse lesen und schreiben (wie fuehrung) */
  bericht: boolean
  supervisor: boolean
  /** Leitung (role admin): mit dem Supervisor die Einstellungen der Organisation (Owner 10.12.2026) */
  leitung: boolean
}

const KEINE: EdRechte = { aktiv: false, zugang: false, fuehrung: false, fahrzeugeVerwalten: false, bericht: false, supervisor: false, leitung: false }

function objekt(x: unknown): Record<string, unknown> {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return {} }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
}

/** Befristung gültig: Text im PocketBase-Format (mit Leerzeichen) und noch nicht abgelaufen. */
export function befristetGueltig(eintrag: unknown, jetzt: number): boolean {
  const bis = objekt(eintrag).until
  if (typeof bis !== 'string' || bis.indexOf(' ') < 0) return false
  const t = zeitMs(bis)
  return t !== null && t > jetzt
}

/** Alle Rechte der Einsatzdokumentation einer Person (wie die Regeln des Servers). */
export function rechteVon(user: Partial<User> | null | undefined, jetzt = Date.now()): EdRechte {
  if (!user || typeof user.id !== 'string' || !user.id) return { ...KEINE }
  const ablauf = typeof user.expires_at === 'string' ? user.expires_at.trim() : ''
  const ablaufMs = ablauf ? zeitMs(ablauf) : null
  const aktiv = user.disabled !== true && (ablauf === '' || (ablaufMs !== null && ablaufMs > jetzt)) && user.role !== 'teilnehmer'
  if (!aktiv) return { ...KEINE }
  const perms = objekt(user.permissions)
  const temp = objekt(user.temp_permissions)
  const supervisor = user.supervisor === true
  const leitung = user.role === 'admin'
  const recht = (r: string) => perms[r] === true || befristetGueltig(temp[r], jetzt)
  const fuehrung = supervisor || leitung || recht('einsaetze')
  return {
    aktiv,
    zugang: supervisor || recht('dashboard'),
    fuehrung,
    fahrzeugeVerwalten: supervisor || leitung || recht('fahrzeuge_verwalten'),
    bericht: fuehrung,
    supervisor,
    leitung,
  }
}

/**
 * Einstellungen der Einsatzdokumentation (wer die Anwesenheit einträgt, Standortprüfung, FE2-Anbindung): nur Leitung
 * (role admin) und Supervisor, nicht das Recht „Einsätze verwalten“ allein (Owner 10.12.2026).
 */
export function darfEinstellen(user: Partial<User> | null | undefined, jetzt = Date.now()): boolean {
  const r = rechteVon(user, jetzt)
  return r.leitung || r.supervisor
}

/** „Ich war dabei“, Fahrten und Mängel eintragen; eigene Einsätze und Stunden sehen. */
export function darfEintragen(user: Partial<User> | null | undefined, jetzt = Date.now()): boolean {
  return rechteVon(user, jetzt).zugang
}

/** Einsätze verwalten (in der Oberfläche „Einsätze verwalten“): prüfen, Übersicht, Stunden aller. */
export function darfFuehrung(user: Partial<User> | null | undefined, jetzt = Date.now()): boolean {
  return rechteVon(user, jetzt).fuehrung
}

/** Fahrzeuge verwalten: Stammdaten, Zählerstand, Fahrten bestätigen, Mängel bearbeiten. */
export function darfFahrzeugeVerwalten(user: Partial<User> | null | undefined, jetzt = Date.now()): boolean {
  return rechteVon(user, jetzt).fahrzeugeVerwalten
}

/** Einsatzbericht mit voller Adresse, Lage und Maßnahmen: nur wer Einsätze verwaltet (Owner 05.12.2026). */
export function darfBericht(user: Partial<User> | null | undefined, jetzt = Date.now()): boolean {
  return rechteVon(user, jetzt).bericht
}
