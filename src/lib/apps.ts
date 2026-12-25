import type { App, User } from '../types'
import { appFrei, rechtFrei } from './freigabe'

export const ALL_APPS: Record<string, App> = {
  // Einsätze für alle Einsatzkräfte (Owner 05.12.2026: „Ich war dabei“, eigene Stunden); verwalten mit dem Recht einsaetze
  einsaetze:    { id: 'einsaetze',    name: 'Einsätze',      icon: 'siren',      url: '/einsaetze',                permission: 'dashboard',           color: '#600812', isInternal: true },
  patienten:    { id: 'patienten',    name: 'Patienten',     icon: 'clipboard',  url: '/patienten',                 permission: 'patienten',           color: '#600812', isInternal: true },
  // Nur, wenn das Modul ausdrücklich gebucht ist; wer im Dienst was sieht, rechnet der Server aus der Dienstliste
  sanitaetsdienst: { id: 'sanitaetsdienst', name: 'Sanitätsdienst', icon: 'sanitaet', url: '/sanitaetsdienst',         permission: 'dashboard',           color: '#600812', isInternal: true },
  dokumente:    { id: 'dokumente',    name: 'Vorgänge',      icon: 'file',       url: '/vorgaenge',                 permission: 'dokumente',           color: '#7a1020', isInternal: true },
  lager:        { id: 'lager',        name: 'Lager',         icon: 'package',    url: '/lager',                     permission: 'lager',               color: '#5c3800', isInternal: true },
  dateien:      { id: 'dateien',      name: 'Dateien',       icon: 'folder',     url: '/files',                     permission: 'dateien',             color: '#8a7a68', isInternal: true },
  office:       { id: 'office',       name: 'Schreibstube',  icon: 'file-text',  url: '/office',                    permission: 'dateien',             color: '#1e3a8a', isInternal: true },
  lernbar:      { id: 'lernbar',      name: 'Unitas',        icon: 'graduation', url: '/unitas',                    permission: 'lernbar',             color: '#600812', isInternal: true },
  ausbildungen: { id: 'ausbildungen', name: 'Ausbildungen',  icon: 'book',       url: '/ausbildungen',              permission: 'ausbildungen_manage', color: '#7a1020', isInternal: true },
  unitarii:     { id: 'unitarii',     name: 'Benutzer',      icon: 'users',      url: '/unitarii',                  permission: 'unitarii',            color: '#3d0408', isInternal: true },
  mpg:          { id: 'mpg',          name: 'MPG',           icon: 'mpg',        url: '/mpg',                       permission: 'dashboard',           color: '#600812', isInternal: true },
  hygiene:      { id: 'hygiene',      name: 'Hygiene',       icon: 'hygiene',    url: '/hygiene',                   permission: 'dashboard',           color: '#600812', isInternal: true },
  // Fahrtenbuch und Mängel für alle Einsatzkräfte; Stammdaten mit „Fahrzeuge verwalten“ (Owner 05.12.2026)
  fahrzeuge:    { id: 'fahrzeuge',    name: 'Fahrzeuge',     icon: 'fahrzeug',   url: '/fahrzeuge',                 permission: 'dashboard',           color: '#600812', isInternal: true },
  chat:         { id: 'chat',         name: 'Chat',          icon: 'chat',       url: '/chat',                      permission: 'chat',                color: '#3d5c6e', isInternal: true },
  notizen:      { id: 'notizen',      name: 'Notizen',       icon: 'note',       url: '/notizen',                   permission: 'notizen',             color: '#5c3800', isInternal: true },
  settings:     { id: 'settings',     name: 'Einstellungen', icon: 'settings',   url: '#settings',                  permission: 'dashboard',           color: '#8a7a68', isInternal: true },
}

// Icon-Fläche eines Moduls: die tiefen Rot- und Brauntöne laufen über Tokens,
// damit sie im Dunkelmodus heller werden (globals.css, --lbf-kachel-*).
const KACHEL_TOKEN: Record<string, string> = {
  '#600812': 'var(--lbf-kachel-rot)',
  '#3d0408': 'var(--lbf-kachel-tief)',
  '#7a1020': 'var(--lbf-kachel-wein)',
  '#5c3800': 'var(--lbf-kachel-braun)',
}
export function kachelFarbe(farbe: string): string {
  return KACHEL_TOKEN[farbe.toLowerCase()] ?? farbe
}

/**
 * Darf der Nutzer ein Modul nutzen? Supervisor immer; sonst das Recht selbst
 * oder ein befristetes, das noch läuft. Dieselbe Regel wie die Kacheln im Hub.
 */
export function hatRecht(user: User | null | undefined, recht: string, jetzt = Date.now()): boolean {
  if (!user) return false
  if (user.supervisor) return true
  if (user.permissions?.[recht]) return true
  // Die Leitung verwaltet Benutzer immer, wie in den Server-Regeln (role = "admin"),
  // auch wenn ihr gespeichertes Häkchen aus alter Zeit fehlt
  if (recht === 'unitarii' && user.role === 'admin') return true
  const bis = user.temp_permissions?.[recht]?.until
  return !!bis && zeitpunktBefristung(bis) > jetzt
}

/**
 * Berechtigt in Patienten: Supervisor, Leitung oder Recht „patienten“ (auch befristet). Alle anderen lesen nur Protokolle,
 * die sie geschrieben haben oder in deren Mannschaft sie stehen (Owner, 25.12.2026). Dieselbe Bedingung wie in der
 * Regel von `patients` (scripts/patienten-regeln.py, BERECHTIGT); Teilnehmende und fremde Organisationen sperrt sie dort.
 */
export function darfPatienten(user: User | null | undefined, jetzt = Date.now()): boolean {
  return !!user && (user.role === 'admin' || hatRecht(user, 'patienten', jetzt))
}

/**
 * Ablaufdatum einer Befristung, wie es gespeichert wird: im PocketBase-Format
 * „2026-10-18 07:00:00.000Z“ (Leerzeichen statt „T“). Nur so vergleichen die
 * API-Regeln es richtig mit @now (docs/pocketbase-regeln.md, „Befristete Rechte“).
 */
export function befristungBis(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ')
}

/** Ablaufdatum lesen — neues Format und das alte ISO-Format. NaN → 0 (abgelaufen). */
export function zeitpunktBefristung(bis: string): number {
  const t = new Date(bis.replace(' ', 'T')).getTime()
  return Number.isFinite(t) ? t : 0
}

// Was jede vorgegebene Rolle gibt. Rechte kommen nur aus Rollen (src/lib/rollen.ts,
// rechteAusRollen): Hat jemand mehrere, zählen sie zusammen. users.permissions ist die
// gespeicherte Kopie, die App und Server-Regeln prüfen (+ supervisor + temp_permissions).
// Grundrechte: Unitas, Geräte prüfen und Einstellungen (dashboard), Chat, Notizen.
const GRUND = { dashboard: true, lernbar: true, chat: true, notizen: true }
export const ROLES: Record<string, { permissions: Record<string, boolean> }> = {
  // Leitung: alle Rechte samt Benutzerverwaltung, fest. Rechte gesperrter Module wirken erst, wenn das Modul frei ist.
  admin:     { permissions: { ...GRUND, mpg_verwalten: true, hygiene_verwalten: true, fahrzeuge_verwalten: true, einsaetze: true, lager: true, lager_verwalten: true, produktausgabe: true, ausbildungen_manage: true, dokumente: true, patienten: true, dateien: true, qr: true, unitarii: true } },
  benutzer:  { permissions: { ...GRUND } },
  fuehrung:  { permissions: { ...GRUND, einsaetze: true, dateien: true } },
  medizin:   { permissions: { ...GRUND, patienten: true } },
  mpg:       { permissions: { ...GRUND, mpg_verwalten: true, lager: true, dateien: true } },
  lager:     { permissions: { ...GRUND, lager: true, lager_verwalten: true, produktausgabe: true, dateien: true, dokumente: true } },
  ausbildung:{ permissions: { ...GRUND, ausbildungen_manage: true, dateien: true } },
  qm:        { permissions: { ...GRUND, dokumente: true, dateien: true } },
}

/** Rollen, die eine Organisation nicht anpassen kann: Leitung hat immer alles, Teilnehmende bekommen Unitas über die Ausbildungen */
export const FESTE_ROLLEN = ['admin', 'teilnehmer']

/**
 * Die vorgegebenen Rollen, nach Aufgabe benannt (für alle Hilfsorganisationen und
 * Feuerwehren). Die Kennungen bleiben, wo der Server sie kennt (admin, mpg, lager, teilnehmer).
 */
export const ROLLEN: { id: string; name: string; hinweis: string }[] = [
  { id: 'admin',      name: 'Leitung (Admin)',      hinweis: 'Alle Rechte, immer mit Benutzerverwaltung.' },
  { id: 'benutzer',   name: 'Einsatzkraft',         hinweis: 'Grundrolle: Unitas, Geräte prüfen und Defekte melden, eigene Einsätze und Fahrten eintragen, Einstellungen, Chat und Notizen.' },
  { id: 'fuehrung',   name: 'Führung',              hinweis: 'Einsätze verwalten (Einsatzzeiten prüfen, Berichte) und Dateien. Für Gruppen-, Zug- und Bereitschaftsführung.' },
  { id: 'medizin',    name: 'Medizinische Leitung', hinweis: 'Patientenprotokolle einsehen, prüfen und freigeben.' },
  { id: 'mpg',        name: 'Medizinprodukte',      hinweis: 'Geräte verwalten, sperren und freigeben, dazu Lager und Dateien.' },
  { id: 'lager',      name: 'Material & Lager',     hinweis: 'Lager und Bestand verwalten, Dateien und Vorgänge.' },
  { id: 'ausbildung', name: 'Ausbildung',           hinweis: 'Kurse, Termine und Module pflegen, dazu Dateien.' },
  { id: 'qm',         name: 'Qualitätsmanagement',  hinweis: 'Vorgänge mit CIRS, dazu Dateien.' },
  { id: 'teilnehmer', name: 'Teilnehmende',         hinweis: 'Kursteilnehmende: nur Unitas, gesteuert über die Ausbildungen.' },
]

export function rollenName(id: string | undefined): string {
  return ROLLEN.find(r => r.id === id)?.name ?? (id || 'Einsatzkraft')
}

export const DEFAULT_DOCK_PINS = ['einsaetze', 'patienten', 'ausbildungen', 'mpg']
export const MAX_DOCK_PINS = 6
export const MAX_DOCK_RECENT = 5

export const PERM_LABELS: { key: string; label: string }[] = [
  { key: 'lernbar',            label: 'Unitas' },
  { key: 'patienten',          label: 'Patienten' },
  { key: 'einsaetze',          label: 'Einsätze verwalten' },
  { key: 'dokumente',          label: 'Vorgänge' },
  { key: 'lager',              label: 'Lager' },
  { key: 'lager_verwalten',    label: 'Lager verwalten' },
  { key: 'dateien',            label: 'Dateien' },
  { key: 'qr',                 label: 'QR-Codes' },
  { key: 'ausbildungen_manage',label: 'Ausbildungen' },
  { key: 'unitarii',           label: 'Benutzerverwaltung' },
  { key: 'dashboard',          label: 'MPG-Dashboard' },
  { key: 'mpg_verwalten',      label: 'MPG verwalten' },
  { key: 'hygiene_verwalten',  label: 'Hygiene verwalten' },
  { key: 'fahrzeuge_verwalten',label: 'Fahrzeuge verwalten' },
  { key: 'chat',               label: 'Chat' },
  { key: 'notizen',            label: 'Notizen' },
]

/**
 * Die Rechte, die in dieser Organisation vergeben werden können — nur die
 * freigeschalteter Module, mit Namen, die sagen, was sie öffnen.
 * Schon vergebene Rechte gesperrter Module bleiben am Benutzer stehen.
 */
export function vergebbareRechte(org: unknown): { key: string; label: string }[] {
  return PERM_LABELS
    .filter(p => rechtFrei(org, p.key))
    .map(p => {
      // "dashboard" öffnet MPG, Hygiene, Einsätze, Fahrzeuge, Sanitätsdienst und die Einstellungen — der Name sagt, was davon freigeschaltet ist
      if (p.key === 'dashboard') return { ...p, label: [appFrei(org, 'mpg') && 'MPG', appFrei(org, 'hygiene') && 'Hygiene', appFrei(org, 'einsaetze') && 'Einsätze', appFrei(org, 'fahrzeuge') && 'Fahrzeuge', appFrei(org, 'sanitaetsdienst') && 'Sanitätsdienst', 'Einstellungen'].filter(Boolean).join(' & ').replace(/ & (?=.* & )/g, ', ') }
      // "dateien" öffnet auch die Schreibstube
      if (p.key === 'dateien') return { ...p, label: 'Dateien & Schreibstube' }
      return p
    })
}

export const EMPTY_PERMS = Object.fromEntries(PERM_LABELS.map(p => [p.key, false])) as Record<string, boolean>

/**
 * Ein Konto, das nach dem Anmelden nichts sieht: kein Recht, auch kein noch
 * laufendes befristetes, und kein Supervisor. Teilnehmer (Ausbildungen) haben
 * absichtlich keine eigenen Rechte und zählen nicht.
 */
export function ohneRechte(
  u: { role?: string; supervisor?: boolean; permissions?: Record<string, boolean>; temp_permissions?: Record<string, { until?: string } | undefined> },
  jetzt = Date.now(),
): boolean {
  if (u.supervisor || u.role === 'teilnehmer') return false
  if (Object.values(u.permissions || {}).some(v => v === true)) return false
  return !Object.values(u.temp_permissions || {}).some(v => !!v?.until && zeitpunktBefristung(v.until) > jetzt)
}

// Erkennt automatisch generierte Platzhalter-E-Mails (z.B. für Teilnehmer ohne eigenen Account),
// die nicht als "echte" Kontakt-E-Mail angezeigt werden sollen.
export function isPlaceholderEmail(email?: string): boolean {
  return !!email && email.endsWith('@kein-email.intern')
}

// Die Adresse zum Anzeigen: leer bei einer erzeugten Platzhalter-Adresse (Person ohne E-Mail).
export function sichtbareEmail(email?: string): string {
  return isPlaceholderEmail(email) ? '' : email || ''
}

// Anmelde-Adresse für eine Person ohne E-Mail (Benutzerverwaltung). PocketBase braucht
// eine; diese kommt nie an und wird über isPlaceholderEmail überall ausgeblendet.
export function neuePlatzhalterEmail(): string {
  const zeichen = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const z = new Uint32Array(12)
  crypto.getRandomValues(z)
  return `ohne-email-${Array.from(z, (n) => zeichen[n % zeichen.length]).join('')}@kein-email.intern`
}

// Liefert die Rechte-Vorlage für eine Rolle: organisationsspezifische Anpassung
// (organizations.role_permissions) falls vorhanden, sonst die globale ROLES-Vorlage.
export function getRoleTemplate(role: string, org?: { role_permissions?: Record<string, Record<string, boolean>> } | null): Record<string, boolean> {
  // Leitung und Teilnehmende sind fest: Eine Organisation kann der Leitung nichts wegnehmen
  if (FESTE_ROLLEN.includes(role)) return ROLES[role]?.permissions ?? {}
  return org?.role_permissions?.[role] ?? ROLES[role]?.permissions ?? {}
}

export function getDockPins(userId: string): string[] {
  try {
    const saved = localStorage.getItem(`dock_pins_${userId}`)
    if (saved) return JSON.parse(saved)
  } catch {}
  return [...DEFAULT_DOCK_PINS]
}

export function setDockPins(userId: string, pins: string[]) {
  localStorage.setItem(`dock_pins_${userId}`, JSON.stringify(pins))
}
