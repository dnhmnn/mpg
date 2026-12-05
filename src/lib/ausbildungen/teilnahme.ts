// Wer an Terminen und Modulen teilnehmen kann (Owner, 03.12.2026, Entscheidung 1: „Mitglieder ohne
// Rollenwechsel“).
//
// - Einsatzkräfte und Leitung (jedes Konto mit einer anderen Rolle als „teilnehmer“) lassen sich direkt zu
//   Terminen und Modulen hinzufügen und behalten ihre Rolle. Eine Teilnahme braucht nur die Kennung des
//   Kontos (ausbildungen_termine_user.teilnehmer_id, ausbildungen_module_progress.teilnehmer_id).
// - Ein eigenes Teilnehmer-Konto (role teilnehmer) entsteht nur für Personen ohne Konto.
// - „Entfernen“ nimmt bei Mitgliedern nur die Teilnahme weg, nie das Konto. Gelöscht wird ein Konto aus den
//   Ausbildungen nur, wenn es ein Teilnehmer-Konto ist.
// - role, zusatzrollen und permissions eines Mitgliedskontos ändern die Ausbildungen nie
//   (teilnehmerKontoAenderung lehnt Mitglieder ab; bisher machte „Verknüpfen“ aus der Leitung eine Teilnehmerin).
// - Wählbar sind nur aktive Konten der eigenen Organisation (nicht gesperrt, Zugang nicht abgelaufen).
//
// Prüffälle: src/lib/__tests__/ausbildungenTeilnahme.test.ts

import { isPlaceholderEmail, neuePlatzhalterEmail, sichtbareEmail } from '../apps'
import { zufallsPasswort } from '../passwort'
import { rechteTeilnehmende, rollenVon } from '../rollen'
import { kontoGesperrt } from './rechte'

/** Ein Konto aus users, so wie die Verwaltung es lädt (nur die Felder, die hier zählen) */
export interface Konto {
  id: string
  name?: string | null
  email?: string | null
  contact_email?: string | null
  role?: string | null
  zusatzrollen?: unknown
  organization_id?: string | null
  supervisor?: boolean | null
  disabled?: boolean | null
  expires_at?: string | null
  permissions?: Record<string, boolean> | null
}

export type PersonArt = 'mitglied' | 'teilnehmer'

export interface WaehlbarePerson {
  id: string
  name: string
  vorname: string
  nachname: string
  /** mitglied: Einsatzkraft, Leitung usw. (behält die Rolle); teilnehmer: eigenes Teilnehmer-Konto */
  art: PersonArt
}

/** Teilnehmer-Konto (role teilnehmer)? Ohne Rolle gilt Einsatzkraft, also Mitglied. */
export function istTeilnehmerKonto(k: Pick<Konto, 'role' | 'zusatzrollen'> | null | undefined): boolean {
  return !!k && rollenVon({ role: k.role ?? undefined, zusatzrollen: k.zusatzrollen })[0] === 'teilnehmer'
}

/** Mitglied der Organisation (jede Rolle außer „teilnehmer“, auch ohne Rolle)? */
export function istMitglied(k: Pick<Konto, 'role' | 'zusatzrollen'> | null | undefined): boolean {
  return !!k && !istTeilnehmerKonto(k)
}

/** Aktiv: nicht gesperrt, Zugang nicht abgelaufen (wie AKTIV in den Server-Regeln) */
export function kontoAktiv(k: Pick<Konto, 'disabled' | 'expires_at'> | null | undefined, jetzt = Date.now()): boolean {
  return !!k && !kontoGesperrt({ disabled: k.disabled ?? undefined, expires_at: k.expires_at ?? undefined }, jetzt)
}

/** „Anna Maria von Berg“ → Vorname „Anna“, Nachname „Maria von Berg“ (wie bisher in der Verwaltung) */
export function namensTeile(name: string | null | undefined): { vorname: string; nachname: string } {
  const w = (name || '').trim().split(/\s+/).filter(Boolean)
  return { vorname: w[0] || '', nachname: w.slice(1).join(' ') }
}

/** Name zum Anzeigen: der Name, sonst die sichtbare E-Mail (nie ein Platzhalter), sonst „Unbekannt“ */
export function anzeigeName(k: Pick<Konto, 'name' | 'email' | 'contact_email'> | null | undefined): string {
  if (!k) return 'Unbekannt'
  const n = (k.name || '').trim().replace(/\s+/g, ' ')
  if (n) return n
  return sichtbareEmail(k.contact_email || '') || sichtbareEmail(k.email || '') || 'Unbekannt'
}

/**
 * Die Personen, die sich zu Terminen und Modulen hinzufügen lassen: aktive Konten der Organisation, Mitglieder
 * und Teilnehmer-Konten, nach Namen sortiert. `ohne`: schon Eingetragene (erscheinen nicht noch einmal).
 * Ohne organisationId wird nicht nach Organisation gefiltert (die Liste kommt dann schon gefiltert).
 */
export function waehlbarePersonen(
  konten: readonly Konto[],
  opt: { jetzt?: number; organisationId?: string | null; ohne?: Iterable<string> } = {},
): WaehlbarePerson[] {
  const jetzt = opt.jetzt ?? Date.now()
  const ohne = new Set(opt.ohne ?? [])
  const gesehen = new Set<string>()
  const aus: WaehlbarePerson[] = []
  for (const k of konten) {
    if (!k || !k.id || gesehen.has(k.id) || ohne.has(k.id)) continue
    if (opt.organisationId && k.organization_id !== opt.organisationId) continue
    if (!kontoAktiv(k, jetzt)) continue
    gesehen.add(k.id)
    const name = anzeigeName(k)
    aus.push({ id: k.id, name, ...namensTeile(name === 'Unbekannt' ? '' : name), art: istTeilnehmerKonto(k) ? 'teilnehmer' : 'mitglied' })
  }
  return aus.sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

/** Darf die Verwaltung dieses Konto löschen? Nur Teilnehmer-Konten, nie Mitglieder, nie Supervisor. */
export function darfKontoLoeschen(k: Konto | null | undefined): boolean {
  return !!k && k.supervisor !== true && istTeilnehmerKonto(k)
}

/**
 * Was „Entfernen“ in der Liste der Teilnehmenden tut: bei einem Teilnehmer-Konto das Konto löschen (nach
 * Rückfrage), bei einem Mitglied nur die Teilnahmen (Einträge an Terminen, Fortschritte) entfernen.
 */
export function entfernenArt(k: Konto | null | undefined): 'konto_loeschen' | 'nur_teilnahme' {
  return darfKontoLoeschen(k) ? 'konto_loeschen' : 'nur_teilnahme'
}

/** Ein Schritt beim Entfernen der Teilnahmen eines Mitglieds */
export type EntfernenSchritt =
  | { art: 'loeschen'; sammlung: 'ausbildungen_termine_user' | 'ausbildungen_module_progress'; id: string }
  | { art: 'aendern'; sammlung: 'ausbildungen_einladungen'; id: string; daten: { teilnehmer_id: '' } }

interface MitPerson { id: string; teilnehmer_id?: string | null }

/**
 * „Teilnahmen entfernen“ bei einem Mitglied (Durchsicht 04.12.2026): Einträge an Terminen und Lernfortschritte
 * löschen und an von Hand zugeordneten Rückmeldungen über den Link nur die Zuordnung leeren (die Antwort bleibt, ohne
 * Person). Bisher blieben diese Zuordnungen stehen, und die Person stand weiter in der Liste, am Termin und im
 * Jahresplan. Nur Datensätze genau dieser Person; das Konto selbst nie.
 */
export function teilnahmenEntfernenPlan(personId: string, eintraege: readonly MitPerson[], fortschritte: readonly MitPerson[],
  zugeordnet: readonly MitPerson[]): EntfernenSchritt[] {
  if (!personId) return []
  const von = (x: MitPerson) => !!x?.id && x.teilnehmer_id === personId
  return [
    ...eintraege.filter(von).map((x): EntfernenSchritt => ({ art: 'loeschen', sammlung: 'ausbildungen_termine_user', id: x.id })),
    ...fortschritte.filter(von).map((x): EntfernenSchritt => ({ art: 'loeschen', sammlung: 'ausbildungen_module_progress', id: x.id })),
    ...zugeordnet.filter(von).map((x): EntfernenSchritt => ({ art: 'aendern', sammlung: 'ausbildungen_einladungen', id: x.id, daten: { teilnehmer_id: '' } })),
  ]
}

/** Rückfrage vor „Teilnahmen entfernen“ bei einem Mitglied, mit den Zahlen aus dem Plan */
export function teilnahmenEntfernenFrage(name: string, plan: readonly EntfernenSchritt[]): string {
  const zahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`
  const termine = plan.filter(s => s.sammlung === 'ausbildungen_termine_user').length
  const module = plan.filter(s => s.sammlung === 'ausbildungen_module_progress').length
  const links = plan.filter(s => s.sammlung === 'ausbildungen_einladungen').length
  const wer = sauber(name, 120) || 'Diese Person'
  return `${wer} ist Mitglied der Organisation. Entfernt werden nur die Teilnahmen (${zahl(termine, 'Termin', 'Termine')}, `
    + `${zahl(module, 'Modul', 'Module')} samt Lernfortschritt`
    + (links ? `; ${zahl(links, 'zugeordnete Rückmeldung', 'zugeordnete Rückmeldungen')} über den Link ${links === 1 ? 'bleibt' : 'bleiben'} ohne Person` : '')
    + '). Das Konto bleibt. Fortfahren?'
}

// ── Teilnehmer-Konten anlegen und ändern ─────────────────────────────────────────────────────────

export interface TeilnehmerFormular {
  vorname: string
  nachname: string
  /** Echte E-Mail (contact_email) */
  email: string
  telefon: string
  whatsapp: string
  ausbildung_typ: string
  notizen: string
  lernbar_zugang_aktiv: boolean
}

export type KontoPlan =
  | {
    ok: true
    daten: Record<string, unknown>
    /** Neu: Die echte E-Mail ist die Anmeldeadresse (Willkommens-E-Mail kommt vom Server) */
    anmeldeAdresseEcht: boolean
    /** Ändern: Lernbar an, aber noch keine echte Anmeldeadresse; die Seite trägt sie nach oder erzeugt einen Link */
    anmeldeAdresseNachtragen: boolean
  }
  | { ok: false; grund: 'name' | 'email' | 'mitglied'; text: string }

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/

const sauber = (t: unknown, max = 500) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** Vor- und Nachname zusammen, Leerraum bereinigt; leer → '' */
export function vollerName(f: Pick<TeilnehmerFormular, 'vorname' | 'nachname'>): string {
  return sauber(`${f.vorname ?? ''} ${f.nachname ?? ''}`, 120)
}

/** Ist das eine brauchbare E-Mail-Adresse (kein Platzhalter)? */
export function emailGueltig(e: string | null | undefined): boolean {
  const a = (e || '').trim()
  return !!a && a.length <= 254 && EMAIL.test(a) && !isPlaceholderEmail(a)
}

/** Rechte eines Teilnehmer-Kontos: nur Unitas (Lernbar), wenn freigegeben (rollen.ts, rechteTeilnehmende) */
export function lernbarRechte(an: boolean): Record<string, boolean> {
  return rechteTeilnehmende({ lernbar: an === true })
}

/**
 * Daten für ein neues Teilnehmer-Konto (nur für Personen ohne Konto; vorher prüfen, ob es die Adresse
 * schon gibt). Mit Lernbar-Zugang und echter E-Mail ist diese die Anmeldeadresse (nicht sichtbar), dann
 * schickt der Server die Willkommens-E-Mail „Passwort festlegen“; sonst eine Platzhalter-Adresse ohne Namen.
 * Nie zusatzrollen oder temp_permissions (die Server-Regel lehnt sie für die Ausbildung ab).
 */
export function teilnehmerKontoNeu(
  f: TeilnehmerFormular,
  organisationId: string,
  hilfen: { platzhalter?: () => string; passwort?: () => string } = {},
): KontoPlan {
  const name = vollerName(f)
  if (!name) return { ok: false, grund: 'name', text: 'Bitte Vor- oder Nachnamen eingeben.' }
  const kontakt = (f.email || '').trim()
  if (kontakt && !emailGueltig(kontakt)) return { ok: false, grund: 'email', text: 'Die E-Mail-Adresse ist ungültig.' }
  const echt = !!kontakt && f.lernbar_zugang_aktiv === true
  const pw = (hilfen.passwort ?? zufallsPasswort)()
  return {
    ok: true,
    anmeldeAdresseEcht: echt,
    anmeldeAdresseNachtragen: false,
    daten: {
      name,
      email: echt ? kontakt : (hilfen.platzhalter ?? neuePlatzhalterEmail)(),
      emailVisibility: false,
      contact_email: kontakt,
      phone: sauber(f.telefon, 60),
      whatsapp: sauber(f.whatsapp, 60),
      ausbildung_typ: sauber(f.ausbildung_typ, 120),
      notizen: String(f.notizen ?? '').trim().slice(0, 5000),
      role: 'teilnehmer',
      permissions: lernbarRechte(f.lernbar_zugang_aktiv === true),
      organization_id: organisationId,
      password: pw,
      passwordConfirm: pw,
    },
  }
}

/**
 * Änderung an einem bestehenden Teilnehmer-Konto. Bei Mitgliedern nie (Entscheidung 1): Deren Daten pflegt die
 * Benutzerverwaltung, hier zählt nur die Teilnahme. Nie role, zusatzrollen, email oder Anmeldedaten;
 * permissions nur, wenn sich der Lernbar-Zugang ändert, und dann nur Unitas.
 * anmeldeAdresseNachtragen: true, wenn das Konto mit Lernbar-Zugang noch eine Platzhalter-Anmeldeadresse hat
 * und eine echte E-Mail bekannt ist (die Seite trägt sie dann wie die Benutzerverwaltung nach oder erzeugt einen
 * Link zum Passwort-Festlegen); email steht nie in daten.
 */
export function teilnehmerKontoAenderung(k: Konto, f: TeilnehmerFormular): KontoPlan {
  if (!istTeilnehmerKonto(k)) {
    return { ok: false, grund: 'mitglied', text: 'Mitglieder werden in der Benutzerverwaltung bearbeitet. Hier zählt nur die Teilnahme.' }
  }
  const name = vollerName(f)
  if (!name) return { ok: false, grund: 'name', text: 'Bitte Vor- oder Nachnamen eingeben.' }
  const kontakt = (f.email || '').trim()
  if (kontakt && !emailGueltig(kontakt)) return { ok: false, grund: 'email', text: 'Die E-Mail-Adresse ist ungültig.' }
  const daten: Record<string, unknown> = {
    name,
    contact_email: kontakt,
    phone: sauber(f.telefon, 60),
    whatsapp: sauber(f.whatsapp, 60),
    ausbildung_typ: sauber(f.ausbildung_typ, 120),
    notizen: String(f.notizen ?? '').trim().slice(0, 5000),
  }
  const vorher = k.permissions?.lernbar === true
  const nachher = f.lernbar_zugang_aktiv === true
  if (vorher !== nachher) daten.permissions = lernbarRechte(nachher)
  const ohneAnmeldung = !k.email || isPlaceholderEmail(k.email)
  return { ok: true, daten, anmeldeAdresseEcht: !ohneAnmeldung, anmeldeAdresseNachtragen: nachher && ohneAnmeldung && !!kontakt }
}
