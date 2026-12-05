// Öffentliche Einladung zu einem Ausbildungstermin (/einladung/:token, src/pages/ausbildungen/Einladung.tsx):
// was die Seite vom Server bekommt, was der Browser sich merkt, und der Rückweg für einen Server ohne den
// neuen Hook.
//
// Durchsicht 03.12.2026:
// - Die Seite zeigte eine Kopie der Termindaten vom Erzeugen des Links; Verschieben und Absagen kamen nie an.
//   Jetzt liefert der Server (POST /einladung/lesen, pb_hooks/einladung.pb.js) den Termin frisch, samt Zustand
//   (offen, abgesagt, abgeschlossen, vorbei).
// - „Zugesagt“ kam nur aus dem Speicher des Browsers, samt Namen (auf geteilten Geräten sah die nächste Person
//   ihn). Jetzt merkt sich der Browser nur den geheimen Bearbeitungsschlüssel seiner Antwort je Termin; Name
//   und Zu- oder Absage zeigt der Server. Ohne Schlüssel legt der Server eine neue Antwort an, nie überschreibt
//   er eine fremde.
// - Fehler kamen als englisches „Something went wrong.“ an. Jetzt nur deutsche Texte.
//
// Prüffälle: src/lib/__tests__/ausbildungenEinladung.test.ts

export type TerminZustand = 'offen' | 'abgesagt' | 'abgeschlossen' | 'vorbei'
export type Rueckmeldung = 'zusagen' | 'absagen'

export interface EinladungTermin {
  id: string
  name: string
  /** ISO in UTC */
  beginn: string
  /** ISO in UTC oder '' */
  ende: string
  ort: string
  beschreibung: string
  status: string
  zustand: TerminZustand
}

export interface EinladungAntwort {
  name: string
  status: Rueckmeldung
  geaendert: string
}

const ZUSTAENDE: readonly TerminZustand[] = ['offen', 'abgesagt', 'abgeschlossen', 'vorbei']

function textVon(x: unknown, max = 5000): string {
  return typeof x === 'string' ? x.slice(0, max) : ''
}

function objekt(x: unknown): Record<string, unknown> | null {
  return x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : null
}

/** Termin aus der Antwort des Servers; unbrauchbar → null */
export function terminAusServer(x: unknown): EinladungTermin | null {
  const o = objekt(x)
  if (!o || !textVon(o.id)) return null
  const zustand = ZUSTAENDE.includes(o.zustand as TerminZustand) ? o.zustand as TerminZustand : 'offen'
  return {
    id: textVon(o.id, 64), name: textVon(o.name, 300), beginn: textVon(o.beginn, 40), ende: textVon(o.ende, 40),
    ort: textVon(o.ort, 300), beschreibung: textVon(o.beschreibung), status: textVon(o.status, 40), zustand,
  }
}

/** Eigene Antwort aus der Antwort des Servers; keine oder unbrauchbar → null */
export function antwortAusServer(x: unknown): EinladungAntwort | null {
  const o = objekt(x)
  if (!o || (o.status !== 'zusagen' && o.status !== 'absagen')) return null
  return { name: textVon(o.name, 200), status: o.status, geaendert: textVon(o.geaendert, 40) }
}

/** Zustand aus dem Status des Termins (Rückweg ohne neuen Hook, nur abgesagt und abgeschlossen bekannt) */
export function zustandAusStatus(status: string | null | undefined): TerminZustand {
  return status === 'abgesagt' ? 'abgesagt' : status === 'abgeschlossen' ? 'abgeschlossen' : 'offen'
}

/** Datensatz des Einladungslinks (ausbildungen_einladungs_tokens) im bisherigen Aufbau, nur für den Rückweg */
export interface AlterLink {
  id: string
  token: string
  termin_id: string
  termin_name?: string
  termin_datum?: string
  termin_end_datum?: string
  termin_ort?: string
  termin_beschreibung?: string
  /** So heißt das Feld in PocketBase (mit s); organization_id gab es dort nie. */
  organizations_id?: string
  organization_id?: string
}

/** Rückweg ohne neuen Hook: die Kopie am Link als Termin (Zeiten wie gespeichert, Zustand unbekannt → offen) */
export function terminAusAltemLink(r: AlterLink): EinladungTermin {
  return {
    id: r.termin_id || '', name: r.termin_name || '', beginn: r.termin_datum || '', ende: r.termin_end_datum || '',
    ort: r.termin_ort || '', beschreibung: r.termin_beschreibung || '', status: '', zustand: 'offen',
  }
}

/** Organisation am alten Link (für den Rückweg ohne Hook, der direkt in ausbildungen_einladungen schreibt) */
export function organisationAmLink(r: AlterLink): string {
  return r.organizations_id || r.organization_id || ''
}

// ── Fehler ───────────────────────────────────────────────────────────────────────────────────────

interface SdkFehler { status?: unknown; data?: unknown; response?: unknown; isAbort?: unknown }

function fehlerDaten(err: unknown): { status: number; daten: Record<string, unknown> } {
  const e = (err && typeof err === 'object' ? err : {}) as SdkFehler
  const status = typeof e.status === 'number' ? e.status : 0
  // SDK: data ist der Körper der Antwort (ältere Fassungen: response)
  const daten = objekt(e.data) || objekt(e.response) || {}
  return { status, daten }
}

/**
 * Kennt der Server die Route nicht? PocketBase antwortet dann 404 ohne „grund“ (die Routen des Hooks tragen
 * immer einen) und ohne „success“ (so antwortete der bisherige Hook, wenn er einen Link nicht kannte).
 */
export function routeFehlt(err: unknown): boolean {
  const { status, daten } = fehlerDaten(err)
  return status === 404 && typeof daten.grund !== 'string' && !('success' in daten)
}

/** Grund aus einer Antwort des Hooks („ersetzt“, „abgesagt“ …) oder '' */
export function grundVon(err: unknown): string {
  const g = fehlerDaten(err).daten.grund
  return typeof g === 'string' ? g : ''
}

export const TEXTE = {
  ungueltig: 'Dieser Einladungslink ist ungültig.',
  ersetzt: 'Dieser Einladungslink gilt nicht mehr. Bitte frag nach dem neuen Link.',
  verbindung: 'Keine Verbindung zum Server. Bitte später noch einmal versuchen.',
  zu_viele: 'Zu viele Anfragen. Bitte in ein paar Minuten noch einmal versuchen.',
  fehler: 'Das hat gerade nicht geklappt. Bitte später noch einmal versuchen.',
  name: 'Bitte gib deinen Vor- und Nachnamen ein.',
} as const

/**
 * Deutsche Meldung für die Seite. Vom Hook kommt sie fertig in „message“ (nur mit „grund“ übernommen, damit
 * nie ein englischer Text von PocketBase erscheint); sonst ein fester Text nach dem Status.
 */
export function meldungAusFehler(err: unknown): string {
  const { status, daten } = fehlerDaten(err)
  if (typeof daten.grund === 'string' && typeof daten.message === 'string' && daten.message.trim()) return daten.message.slice(0, 300)
  if (status === 0) return TEXTE.verbindung
  if (status === 404) return TEXTE.ungueltig
  if (status === 410) return TEXTE.ersetzt
  if (status === 429) return TEXTE.zu_viele
  return TEXTE.fehler
}

// ── Merker im Browser ────────────────────────────────────────────────────────────────────────────

/** Ein Eintrag im localStorage: Bearbeitungsschlüssel je Termin, Termin je Link. Nie Name oder Antwort. */
export const SPEICHER_SCHLUESSEL = 'responda:einladung'
const SCHLUESSEL_MUSTER = /^[A-Za-z0-9]{32,64}$/
const KENNUNG_MUSTER = /^[A-Za-z0-9_-]{1,128}$/
/** So viele Termine merkt sich ein Browser höchstens (die ältesten fallen weg) */
export const MERKER_MAX = 50

export interface Merker {
  /** Termin-ID → Bearbeitungsschlüssel */
  termine: Record<string, string>
  /** Schlüssel des Links → Termin-ID (damit der erste Aufruf den Schlüssel gleich mitschicken kann) */
  links: Record<string, string>
}

export function leererMerker(): Merker {
  return { termine: {}, links: {} }
}

/** Merker aus dem Text im Speicher; Fremdes und Kaputtes fällt weg */
export function merkerAusText(text: string | null | undefined): Merker {
  const m = leererMerker()
  if (!text) return m
  let roh: unknown
  try { roh = JSON.parse(text) } catch { return m }
  const o = objekt(roh)
  if (!o) return m
  for (const [k, v] of Object.entries(objekt(o.termine) || {})) {
    if (KENNUNG_MUSTER.test(k) && typeof v === 'string' && SCHLUESSEL_MUSTER.test(v)) m.termine[k] = v
  }
  for (const [k, v] of Object.entries(objekt(o.links) || {})) {
    if (KENNUNG_MUSTER.test(k) && typeof v === 'string' && KENNUNG_MUSTER.test(v)) m.links[k] = v
  }
  return m
}

/** Bearbeitungsschlüssel zu einem Link, wenn der Browser den Termin schon kennt */
export function schluesselZumLink(m: Merker, token: string): string {
  const t = m.links[token]
  return (t && m.termine[t]) || ''
}

/** Schlüssel zum Termin oder '' */
export function schluesselZumTermin(m: Merker, terminId: string): string {
  return m.termine[terminId] || ''
}

function kuerzen(o: Record<string, string>): Record<string, string> {
  const k = Object.keys(o)
  if (k.length <= MERKER_MAX) return o
  return Object.fromEntries(k.slice(k.length - MERKER_MAX).map((x) => [x, o[x]]))
}

/** Link und Termin merken, mit Schlüssel (neu oder bestätigt) oder ohne (nur den Termin des Links) */
export function merkerMit(m: Merker, token: string, terminId: string, schluessel?: string): Merker {
  const termine = { ...m.termine }
  const links = { ...m.links }
  if (KENNUNG_MUSTER.test(token) && KENNUNG_MUSTER.test(terminId)) {
    delete links[token]
    links[token] = terminId
  }
  if (schluessel && SCHLUESSEL_MUSTER.test(schluessel) && KENNUNG_MUSTER.test(terminId)) {
    delete termine[terminId]
    termine[terminId] = schluessel
  }
  return { termine: kuerzen(termine), links: kuerzen(links) }
}

/** Schlüssel eines Termins vergessen (Antwort am Server gelöscht, oder „für eine andere Person antworten“) */
export function merkerOhne(m: Merker, terminId: string): Merker {
  const termine = { ...m.termine }
  delete termine[terminId]
  return { termine, links: { ...m.links } }
}

/** Alte Einträge der bisherigen Seite (Antwort, Name, Kennung je Link): nur noch zum Löschen */
export function alteSpeicherSchluessel(token: string): string[] {
  return [`einladung_${token}`, `einladung_${token}_name`, `einladung_${token}_id`]
}
