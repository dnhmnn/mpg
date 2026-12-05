// Wer die Ausbildungen verwalten darf (Durchsicht 03.12.2026: „Keine Rechteprüfung: Jede angemeldete
// Person, auch Teilnehmende, öffnet die Verwaltung und kann alles ändern“).
//
// Verwalten (Termine, Teilnehmende, Anwesenheit, Module, Konzepte, Beiträge): Leitung (role admin),
// Supervisor und wer „Ausbildungen“ hat (permissions.ausbildungen_manage), auch befristet über
// temp_permissions. Teilnehmende nie, auch nicht mit einem eingeschleusten Häkchen; gesperrte Konten nie.
// Dieselbe Regel wie die Kachel im Hub (hatRecht) und die API-Regeln am Server
// (scripts/ausbildungen-regeln.py, docs/pocketbase-regeln.md „Ausbildungen und Lernbar: API-Regeln“).
// Die App blendet nur aus und leitet weiter; durchgesetzt wird es am Server.
//
// Prüffälle: src/lib/__tests__/ausbildungenRechte.test.ts

import type { User } from '../../types'
import { hatRecht } from '../apps'
import { zeitMs } from './zeit'

/** Das Recht in users.permissions bzw. temp_permissions */
export const RECHT_AUSBILDUNGEN = 'ausbildungen_manage'

type Konto = Pick<User, 'role' | 'supervisor' | 'permissions' | 'temp_permissions' | 'disabled' | 'expires_at'>

/** Gesperrt oder Zugang abgelaufen (wie AKTIV in den Server-Regeln); ein nicht lesbares Ablaufdatum sperrt nicht. */
export function kontoGesperrt(k: Pick<User, 'disabled' | 'expires_at'> | null | undefined, jetzt = Date.now()): boolean {
  if (!k) return true
  if (k.disabled === true) return true
  const bis = zeitMs(k.expires_at)
  return bis !== null && bis <= jetzt
}

/**
 * Darf diese Person die Ausbildungen verwalten? Ohne Konto, Teilnehmende und gesperrte Konten nie;
 * Supervisor und Leitung immer; sonst nur mit „Ausbildungen“ (dauerhaft oder befristet, noch nicht abgelaufen).
 */
export function darfAusbildungenVerwalten(user: Konto | null | undefined, jetzt = Date.now()): boolean {
  if (!user || kontoGesperrt(user, jetzt)) return false
  if (user.supervisor === true) return true
  if ((user.role || '') === 'teilnehmer') return false
  if (user.role === 'admin') return true
  return hatRecht(user as User, RECHT_AUSBILDUNGEN, jetzt)
}

/**
 * Wer sich als Dozent oder Co-Dozent eintragen lässt (Durchsicht: Teilnehmende und gesperrte Konten waren
 * wählbar): nur Konten derselben Organisation, die die Ausbildungen verwalten dürfen. Nach Namen sortiert.
 */
export function dozentenAuswahl<K extends Konto & { id: string; name?: string | null; organization_id?: string | null }>(
  konten: readonly K[], organisationId: string | null | undefined, jetzt = Date.now(),
): K[] {
  return konten
    .filter(k => !!k && (!organisationId || k.organization_id === organisationId) && darfAusbildungenVerwalten(k, jetzt))
    .slice()
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de', { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}
