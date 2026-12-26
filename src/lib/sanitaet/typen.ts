// Sanitätsdienst: Grenzen, Listen und Datensätze (Plan docs/entwuerfe/sanitaetsdienst/plan.md, Paket P2).
//
// Reine Rechnung ohne Netz, ohne Uhr, ohne Zufall: „jetzt“ und neue Kennungen kommen immer von außen (am Server von
// PocketBase, in der App die an der Server-Uhr ausgerichtete Zeit). Der Server rechnet mit
// pb_hooks/sanitaet-regeln.js; die Datei wird aus diesen Quellen erzeugt (npm run sanitaet-regeln), nie von Hand
// geändert. sanitaetGleichlauf.test.ts schlägt an, wenn sie veraltet ist.
//
// Fest (Owner, 14. bis 19.12.2026): Die Stufe setzt immer ein Mensch. Responda schlägt keine vor, belegt keine vor,
// sortiert nie nach Messwerten und alarmiert nie. Zielzeiten und Takte gibt Responda nicht vor.

export const GRENZEN = {
  /** Ziel-Wartezeit je Stufe, Minuten (nur technische Grenzen, keine Empfehlung) */
  ZIEL_MIN: 0,
  ZIEL_MAX: 480,
  /** Takt der Nachsichtung, „in Behandlung“ und „Beobachtung“, Minuten */
  TAKT_MIN: 5,
  TAKT_MAX: 240,
  /** Ersteinschätzung binnen, Minuten */
  ERST_MIN: 1,
  ERST_MAX: 60,
  MANV_MIN: 2,
  MANV_MAX: 500,
  /** Zugang nach dem Ende der Stelle */
  NACH_ENDE_MIN: 60,
  /** Zugang nach dem Ende, solange dort noch jemand anwesend ist */
  UEBERZIEHEN_H: 12,
  NACHLAUF_H: 24,
  NACHLAUF_FAELLE: 10,
  /** Verlängern durch die Leitung der Stelle: je Schritt, insgesamt ab Beginn */
  VERLAENGERN_SCHRITT_H: 4,
  VERLAENGERN_MAX_H: 24,
  /** Längste Dauer einer Stelle überhaupt (Führung, Leitung) */
  STELLE_MAX_TAGE: 7,
  HINWEIS_ENDE_MIN: 30,
  /** „Angekommen um …“ höchstens so weit zurück */
  ANKUNFT_RUECK_H: 3,
  /** Uhr eines Geräts darf so viel vorgehen */
  UHR_VOR_MIN: 2,
  /** Ohne Netz erfasst: höchstens so alt */
  NACHTRAG_H: 24,
  /** „Nachgesehen“ zurücknehmen */
  RUECKGAENGIG_MIN: 10,
  DIENSTLISTE_VORAUS_TAGE: 60,
  NAME_SICHTBAR_S: 30,
  ZUGRIFF_FENSTER_MIN: 10,
  AEHNLICH_H: 24,
  AEHNLICH_MAX: 3,
  UEBERFUEHREN_H: 24,
  ARBEITSDATEN_TAGE: 30,
  ZUGRIFFE_TAGE: 365,
  PLAETZE_MAX: 80,
  BEREICHE_MAX: 12,
  /** Orte je Standort für „Notfall draußen“ und Personen in einem Trupp */
  ORTE_MAX: 40,
  TRUPP_MAX: 8,
  ALTER_JAHRE_MAX: 130,
  ALTER_MONATE_MAX: 36,
  /** Code zum Koppeln eines Bildschirms */
  CODE_MIN: 10,
  BILDSCHIRME_MAX: 6,
  PIN_VERSUCHE: 5,
  PIN_SPERRE_MIN: 15,
  /** Zeichen im JSON; zusammen unter 1 MB, der Grenze eines JSON-Felds in PocketBase */
  DOKU_ZEICHEN: 300000,
  SIGNATUR_ZEICHEN: 200000,
  VERLAUF_ZEICHEN: 200000,
} as const

export const LAENGEN = {
  STELLE: 80,
  BEREICH: 40,
  PLATZ: 20,
  NAME: 100,
  INITIALEN: 4,
  KENNZEICHEN: 20,
  BESCHWERDE: 120,
  NOTIZ: 500,
  GRUND: 300,
  AN_WEN: 120,
  MANV_TEXT: 200,
  PERSON_NAME: 200,
  ORT: 40,
  ORT_GENAU: 120,
} as const

// ── Stufe und Stand ──────────────────────────────────────────────────────────────────────────────

export type StufeId = 'rot' | 'orange' | 'gelb' | 'gruen' | 'blau'
/** Leer: noch nicht eingeschätzt */
export type Stufe = StufeId | ''

export type Stand = 'draussen' | 'wartet' | 'behandlung' | 'beobachtung' | 'transport' | 'beendet' | 'storniert'

export const STAENDE: { id: Stand; name: string }[] = [
  { id: 'draussen', name: 'Außeneinsatz' },
  { id: 'wartet', name: 'Wartet' },
  { id: 'behandlung', name: 'In Behandlung' },
  { id: 'beobachtung', name: 'Beobachtung' },
  { id: 'transport', name: 'Wartet auf Transport' },
  { id: 'beendet', name: 'Beendet' },
  { id: 'storniert', name: 'Storniert' },
]
/** Stände, in denen der Patient da ist (nur zwischen ihnen wechselt „Stand“). „Draußen“ gehört nicht dazu: noch nicht hier. */
export const ANWESEND: Stand[] = ['wartet', 'behandlung', 'beobachtung', 'transport']

export type PlatzArt = 'liege' | 'stuhl' | 'beobachtung' | 'sonstiges'
export const PLATZ_ARTEN: { id: PlatzArt; name: string }[] = [
  { id: 'liege', name: 'Liege' },
  { id: 'stuhl', name: 'Stuhl' },
  { id: 'beobachtung', name: 'Beobachtung' },
  { id: 'sonstiges', name: 'Sonstiges' },
]

// ── Dienstliste ──────────────────────────────────────────────────────────────────────────────────

export type Rolle = 'helfer' | 'leitung'
export const ROLLEN: Rolle[] = ['helfer', 'leitung']
/** ausgetragen: Nachlauf bleibt; entzogen: auch der Nachlauf endet */
export type ListenStatus = 'angefragt' | 'aktiv' | 'abgelehnt' | 'ausgetragen' | 'entzogen'
export const LISTEN_STATUS: ListenStatus[] = ['angefragt', 'aktiv', 'abgelehnt', 'ausgetragen', 'entzogen']
/** Als was jemand bestätigt hat, festgeschrieben beim Bestätigen */
export type BestaetigtAls = 'fuehrung' | 'admin' | 'leitung'
export const BESTAETIGT_ALS: BestaetigtAls[] = ['fuehrung', 'admin', 'leitung']

// ── Datensätze (Zeiten im PocketBase-Format, Verweise als Text-Kennung) ──────────────────────────

export interface Platz {
  id: string
  name: string
  bereich: string
  art: PlatzArt
  /** Zurzeit nicht nutzbar */
  gesperrt?: boolean
}

export interface SanStelle {
  id: string
  organization_id: string
  einsatz_id: string
  name: string
  status: 'offen' | 'beendet'
  von: string
  bis: string
  beendet_am?: string
  plaetze: Platz[]
}

export interface SanEinsatz {
  id: string
  organization_id: string
  status: string
  herkunft?: string
}

export interface ListenEintrag {
  id: string
  organization_id: string
  einsatz_id: string
  user_id: string
  name?: string
  rolle: Rolle
  status: ListenStatus
  wirksam_ab?: string
  bestaetigt_von?: string
  bestaetigt_als?: BestaetigtAls | ''
  bestaetigt_am?: string
  ausgetragen_am?: string
}

export type AlterEinheit = 'jahre' | 'monate'

export interface SanFall {
  id: string
  organization_id: string
  einsatz_id: string
  stelle_id: string
  /** Laufende Nummer im Einsatz, vergibt der Server; sie bleibt auch beim Wechsel der Behandlungsstelle */
  nummer: number
  kennzeichen?: string
  name?: string
  vorname?: string
  initialen?: string
  /** Name nicht feststellbar */
  unbekannt?: boolean
  /** Text; leer: unbekannt */
  alter_wert?: string
  alter_einheit?: AlterEinheit | ''
  alter_geschaetzt?: boolean
  beschwerde?: string
  stufe: Stufe
  stand: Stand
  platz_id?: string
  /** Wann der Server den Fall angelegt hat */
  erfasst_am: string
  ankunft_angegeben?: string
  eingeschaetzt_am?: string
  /** Letzte Einschätzung oder Nachsichtung */
  letzte_sichtung_am?: string
  letzte_sichtung_von?: string
  /** Stand davor, damit sich „Nachgesehen“ zurücknehmen lässt */
  sichtung_davor?: string
  behandlung_ab?: string
  zustaendig?: string
  zustaendig_name?: string
  /** „Ich schließe ab“ */
  abschluss_durch?: string
  beendet_am?: string
  stand_davor?: Stand | ''
  verbleib?: string
  verbleib_an?: string
  verbleib_text?: string
  storniert_am?: string
  storno_grund?: string
  /** Protokoll in patients angelegt */
  ueberfuehrt_am?: string
  protokoll_id?: string
  // Notfall draußen (draussen.ts): vier Zeiten des Weges, Ort, Trupp und der freigehaltene Platz (nur ein Vermerk)
  los_am?: string
  patient_am?: string
  unterwegs_am?: string
  angekommen_am?: string
  ort?: string
  ort_genau?: string
  /** Wer hingegangen ist: Liste aus Kennung und Name (am Server als JSON-Text), lesen mit truppLesen */
  trupp?: Wer[] | string
  halt_platz_id?: string
  /** Zählt der Server bei jeder Änderung hoch */
  version?: number
}

export interface Zeiten {
  rot: number | null
  orange: number | null
  gelb: number | null
  gruen: number | null
  blau: number | null
}

/** Die von der ärztlichen Leitung festgelegten Zahlen einer Organisation; null: nicht eingetragen. */
export interface SanWerte {
  /** Ziel-Wartezeit je Stufe */
  ziel: Zeiten
  /** Nachsichtung je Stufe, solange wartend oder auf Transport wartend */
  takt: Zeiten
  /** Ersteinschätzung binnen */
  erst: number | null
  /** Takt „in Behandlung, zuletzt gesehen“ */
  behandlung: number | null
  beobachtung: number | null
  /** Ab so vielen Wartenden oder offenen Ersteinschätzungen gilt „viele zugleich“ */
  manv: number | null
  manv_text: string
}

/** Ereignis im Verlauf eines Falls. Nie der Name des Patienten; bei Stammdaten nur, welche Felder. */
export interface VerlaufEintrag {
  art: string
  am: string
  person_id: string
  person_name: string
  von?: string
  nach?: string
  text?: string
  /** Ohne Netz erfasst und später übertragen */
  nachgetragen?: boolean
}

export interface Wer {
  id: string
  name: string
}
