// Einsatzdokumentation (Entwurf vom 05.12.2026, Entscheidungen des Owners vom selben Tag): wer bei
// welchem Einsatz war („Ich war dabei“), Fahrzeuge, Fahrtenbuch, Mängel und der Einsatzbericht.
//
// Sammlungen (alle Verweise als Text-Kennung mit einer Kopie des Namens, nie als Relation mit
// cascadeDelete: Einsatzstunden und Fahrten verschwinden weder mit einem Konto noch mit einem Einsatz):
//   einsatz_berichte      Adresse, Lage, Maßnahmen; lesen nur, wer Einsätze verwaltet
//   fahrzeuge             Stammdaten (Recht „Fahrzeuge verwalten“, Leitung immer)
//   einsatz_anwesenheit   „Ich war dabei“: offen, bestätigt, korrigiert, abgelehnt (auch „selbst bestätigt“)
//   fahrten               Fahrtenbuch; nie löschen, nach Bestätigung oder 24 Stunden nur noch Korrektur
//   fahrzeug_maengel      Mängel; „nicht einsatzbereit“ ist nur Anzeige und sperrt nichts
//
// Zwilling des Servers: pb_hooks/einsatzdoku-regeln.js (Grenzen, Listen und die Prüfungen des Hooks).
// Gleich hält beide src/lib/__tests__/einsatzdokuGleichlauf.test.ts.
// Keine Alarmierung: Responda alarmiert nicht, und nichts hier sperrt ein Fahrzeug.

/** Grenzen für Zeiten, Kilometer und Zahlen (der Hook prüft dieselben). */
export const GRENZEN = {
  /** So viele Tage nach dem Einsatzbeginn trägt man sich selbst noch ein (Owner 05.12.2026). */
  NACHTRAG_TAGE: 30,
  /** Längster Eintrag „Ich war dabei“ in Stunden; längere Lagen in mehreren Einträgen. */
  MAX_DAUER_H: 24,
  /** So viele Stunden vor dem Einsatzbeginn darf ein Eintrag beginnen (Bereitschaft, Anfahrt). */
  VORLAUF_H: 6,
  /** So viele Minuten darf ein Zeitpunkt in der Zukunft liegen (Uhren gehen verschieden). */
  ZUKUNFT_MIN: 10,
  /** Längste Fahrt in Stunden. */
  FAHRT_MAX_H: 72,
  /** So viele Tage zurück trägt man eine Fahrt ohne „Fahrzeuge verwalten“ ein. */
  FAHRT_NACHTRAG_TAGE: 30,
  /** Längste Strecke einer Fahrt in km. */
  MAX_KM_FAHRT: 2000,
  /** So lange nach dem Abschluss ändert man die eigene Fahrt noch direkt, danach nur als Korrektur. */
  KORREKTUR_FENSTER_H: 24,
  /** Größter Kilometerstand. */
  KM_MAX: 9_999_999,
  /** Höchstens so viele Minuten unter Atemschutz je Eintrag. */
  ATEMSCHUTZ_MAX_MIN: 600,
  /** Höchstens so viele Minuten Pumpenlaufzeit je Fahrt. */
  PUMPE_MAX_MIN: 1440,
  /** Getankt höchstens so viele Liter Kraftstoff bzw. AdBlue je Fahrt. */
  TANK_MAX_L: 1000,
  ADBLUE_MAX_L: 200,
  /** Höchstens so viele Einträge im Verlauf (die neuesten bleiben). */
  VERLAUF_MAX: 50,
  /** Reihenfolge der Fahrzeuge 0 bis so viel. */
  REIHENFOLGE_MAX: 999,
} as const

/** Längen der Textfelder (der Hook prüft dieselben). */
export const LAENGEN = {
  NUMMER: 60,
  STICHWORT: 60,
  BEMERKUNG: 300,
  PRUEF_GRUND: 300,
  PERSON_NAME: 200,
  ZWECK: 120,
  FAHRT_BEMERKUNG: 500,
  KM_HINWEIS: 200,
  KORREKTUR_GRUND: 200,
  FAHRZEUG_NAME: 40,
  FUNKRUFNAME: 60,
  KENNZEICHEN: 15,
  STANDORT: 120,
  FAHRZEUG_BEMERKUNG: 300,
  MANGEL_MIN: 3,
  MANGEL_MAX: 1000,
  MANGEL_NOTIZ: 1000,
  STRASSE: 120,
  HAUSNUMMER: 15,
  PLZ: 10,
  ORT: 80,
  ORTSTEIL: 80,
  OBJEKT: 120,
  ORT_ZUSATZ: 200,
  ADRESSE_ALT: 500,
  LAGE: 4000,
  MASSNAHMEN: 4000,
} as const

/**
 * Ebene einer Funktion für die Stärke „0/1/2/10/13“ (Verbandsführer / Zugführer / Unterführer /
 * Mannschaft / gesamt, wie in der FwDV 3). Atemschutz ist ein Zusatz, keine Funktion: Wer unter
 * Atemschutz war, ist Truppführer oder Truppmann mit dem Haken „unter Atemschutz“.
 */
export type Ebene = 'V' | 'Z' | 'U' | 'M'

export type FunktionId =
  | 'verbandsfuehrer' | 'zugfuehrer' | 'gruppenfuehrer' | 'staffelfuehrer' | 'fahrzeugfuehrer' | 'truppfuehrer'
  | 'truppmann' | 'maschinist' | 'melder' | 'teamfuehrer' | 'notfallsanitaeter' | 'rettungssanitaeter'
  | 'rettungsassistent' | 'sanitaeter' | 'fahrer' | 'sonstiges'

export const FUNKTIONEN: { id: FunktionId; name: string; ebene: Ebene }[] = [
  { id: 'verbandsfuehrer', name: 'Verbandsführer', ebene: 'V' },
  { id: 'zugfuehrer', name: 'Zugführer', ebene: 'Z' },
  { id: 'gruppenfuehrer', name: 'Gruppenführer', ebene: 'U' },
  { id: 'staffelfuehrer', name: 'Staffelführer', ebene: 'U' },
  { id: 'fahrzeugfuehrer', name: 'Fahrzeugführer', ebene: 'U' },
  { id: 'teamfuehrer', name: 'Teamführer', ebene: 'U' },
  { id: 'truppfuehrer', name: 'Truppführer', ebene: 'M' },
  { id: 'truppmann', name: 'Truppmann', ebene: 'M' },
  { id: 'maschinist', name: 'Maschinist', ebene: 'M' },
  { id: 'melder', name: 'Melder', ebene: 'M' },
  { id: 'notfallsanitaeter', name: 'Notfallsanitäter', ebene: 'M' },
  { id: 'rettungssanitaeter', name: 'Rettungssanitäter', ebene: 'M' },
  { id: 'rettungsassistent', name: 'Rettungsassistent', ebene: 'M' },
  { id: 'sanitaeter', name: 'Sanitäter', ebene: 'M' },
  { id: 'fahrer', name: 'Fahrer', ebene: 'M' },
  { id: 'sonstiges', name: 'Sonstiges', ebene: 'M' },
]

export type OhneFahrzeug = 'geraetehaus' | 'nachgerueckt' | 'einsatzleitung' | 'sonstiges'
/** Wer nicht auf einem Fahrzeug war, sagt, wie er dabei war. */
export const OHNE_FAHRZEUG: { id: OhneFahrzeug; name: string }[] = [
  { id: 'geraetehaus', name: 'Im Gerätehaus' },
  { id: 'nachgerueckt', name: 'Nachgerückt' },
  { id: 'einsatzleitung', name: 'Einsatzleitung' },
  { id: 'sonstiges', name: 'Sonstiges' },
]

export type AnwesenheitStatus = 'offen' | 'bestaetigt' | 'korrigiert' | 'abgelehnt'
export const ANWESENHEIT_STATUS: { id: AnwesenheitStatus; name: string }[] = [
  { id: 'offen', name: 'Offen' },
  { id: 'bestaetigt', name: 'Bestätigt' },
  { id: 'korrigiert', name: 'Korrigiert' },
  { id: 'abgelehnt', name: 'Abgelehnt' },
]

/** Wer einen Eintrag angelegt hat: die Person selbst, die Führung, oder die Führung aus einem Protokoll. */
export type Quelle = 'selbst' | 'fuehrung' | 'protokoll'
export const QUELLEN: Quelle[] = ['selbst', 'fuehrung', 'protokoll']

/** Woher ein Einsatz kommt (Feld einsaetze.herkunft). */
export type Herkunft = 'hand' | 'alarmtext' | 'doku' | 'alamos' | 'fe2'
export const HERKUNFT: Herkunft[] = ['hand', 'alarmtext', 'doku', 'alamos', 'fe2']

export type FahrtArt = 'einsatz' | 'uebung' | 'werkstatt' | 'bewegung' | 'dienst' | 'sonstiges' | 'zaehlerstand'
/** zaehlerstand: nur mit „Fahrzeuge verwalten“, setzt die Basis neu (Tachotausch). */
export const FAHRT_ARTEN: { id: FahrtArt; name: string }[] = [
  { id: 'einsatz', name: 'Einsatz' },
  { id: 'uebung', name: 'Übung' },
  { id: 'werkstatt', name: 'Werkstatt' },
  { id: 'bewegung', name: 'Bewegungsfahrt' },
  { id: 'dienst', name: 'Dienstfahrt' },
  { id: 'sonstiges', name: 'Sonstiges' },
  { id: 'zaehlerstand', name: 'Zählerstand' },
]

export type FahrzeugArt =
  | 'kdow' | 'elw' | 'mtw' | 'hlf' | 'lf' | 'tsf' | 'tlf' | 'dlk' | 'rw' | 'gw' | 'wlf'
  | 'rtw' | 'ktw' | 'nef' | 'anhaenger' | 'boot' | 'sonstiges'
export const FAHRZEUG_ARTEN: { id: FahrzeugArt; name: string }[] = [
  { id: 'kdow', name: 'Kommandowagen' },
  { id: 'elw', name: 'Einsatzleitwagen' },
  { id: 'mtw', name: 'Mannschaftstransportwagen' },
  { id: 'hlf', name: 'Hilfeleistungslöschfahrzeug' },
  { id: 'lf', name: 'Löschgruppenfahrzeug' },
  { id: 'tsf', name: 'Tragkraftspritzenfahrzeug' },
  { id: 'tlf', name: 'Tanklöschfahrzeug' },
  { id: 'dlk', name: 'Drehleiter' },
  { id: 'rw', name: 'Rüstwagen' },
  { id: 'gw', name: 'Gerätewagen' },
  { id: 'wlf', name: 'Wechselladerfahrzeug' },
  { id: 'rtw', name: 'Rettungswagen' },
  { id: 'ktw', name: 'Krankentransportwagen' },
  { id: 'nef', name: 'Notarzteinsatzfahrzeug' },
  { id: 'anhaenger', name: 'Anhänger' },
  { id: 'boot', name: 'Boot' },
  { id: 'sonstiges', name: 'Sonstiges' },
]

export type MangelSchwere = 'gering' | 'eingeschraenkt' | 'nicht_einsatzbereit'
export const MANGEL_SCHWERE: { id: MangelSchwere; name: string }[] = [
  { id: 'gering', name: 'Gering' },
  { id: 'eingeschraenkt', name: 'Eingeschränkt einsatzbereit' },
  { id: 'nicht_einsatzbereit', name: 'Nicht einsatzbereit' },
]

export type MangelStatus = 'offen' | 'in_arbeit' | 'behoben' | 'kein_mangel'
export const MANGEL_STATUS: { id: MangelStatus; name: string }[] = [
  { id: 'offen', name: 'Offen' },
  { id: 'in_arbeit', name: 'In Arbeit' },
  { id: 'behoben', name: 'Behoben' },
  { id: 'kein_mangel', name: 'Kein Mangel' },
]

// ── Datensätze ───────────────────────────────────────────────────────────────────────────────

/** Einsatz, soweit die Einsatzdokumentation ihn braucht (Sammlung einsaetze). */
export interface EdEinsatz {
  id: string
  organization_id?: string
  /** Einsatznummer */
  unit?: string
  keyword?: string
  /** Alarmzeit (neu); ist sie gesetzt, gilt sie */
  alarm_am?: string
  /** Bisheriges Datum; aus der Dokumentation nur der Tag (12:00 UTC) */
  datum?: string
  ende_am?: string
  status?: string
  herkunft?: string
}

/** Was eine Einsatzkraft über die Route GET /api/responda/einsatzdoku/einsaetze sieht. */
export interface EdEinsatzKurz {
  id: string
  nummer: string
  stichwort: string
  beginn: string
  ende: string
  status: string
}

/** Die eigene Angabe der Person: Kopie der Werte beim Eintragen (setzt der Server). */
export interface AnwesenheitWerte {
  funktion: string
  atemschutz: boolean
  atemschutz_minuten: number
  fahrzeug_id: string
  fahrzeug_name?: string
  ohne_fahrzeug: string
  von: string
  bis: string
}

export interface VerlaufEintrag {
  am: string
  wer_id: string
  wer_name: string
  status: AnwesenheitStatus
  /** Die Führungskraft hat ihren eigenen Eintrag geprüft (Owner 05.12.2026: erlaubt, aber sichtbar) */
  selbst?: boolean
  grund?: string
  /** Bei „korrigiert“: die Werte nach der Korrektur */
  werte?: AnwesenheitWerte
}

export interface EdAnwesenheit {
  id: string
  organization_id: string
  einsatz_id: string
  einsatz_nummer?: string
  einsatz_stichwort?: string
  einsatz_beginn?: string
  user_id: string
  user_name?: string
  funktion: string
  atemschutz: boolean
  atemschutz_minuten: number
  fahrzeug_id: string
  fahrzeug_name?: string
  ohne_fahrzeug: string
  von: string
  bis: string
  status: AnwesenheitStatus
  angabe?: AnwesenheitWerte | null
  verlauf?: VerlaufEintrag[] | null
  quelle?: Quelle
  eingetragen_von?: string
  eingetragen_von_name?: string
  geprueft_von?: string
  geprueft_von_name?: string
  geprueft_am?: string
  /** Vom Server gesetzt: die Führungskraft hat ihre eigene Einsatzzeit bestätigt */
  selbst_bestaetigt?: boolean
  bemerkung?: string
  pruef_grund?: string
  created?: string
  updated?: string
}

export interface EdFahrzeug {
  id: string
  organization_id?: string
  name: string
  funkrufname?: string
  kennzeichen?: string
  art?: FahrzeugArt | string
  standort?: string
  /** Anhänger, Boot: Fahrten ohne Kilometerstand */
  ohne_km?: boolean
  /** Pumpenlaufzeit im Fahrtenbuch abfragen */
  pumpe?: boolean
  lager_ort_id?: string
  lager_ort_name?: string
  reihenfolge?: number
  bemerkung?: string
  /** Leer = in Gebrauch; sonst seit wann archiviert */
  archiviert?: string
}

export interface EdFahrt {
  id: string
  organization_id?: string
  fahrzeug_id: string
  fahrzeug_name?: string
  art: FahrtArt | string
  einsatz_id?: string
  einsatz_nummer?: string
  zweck?: string
  fahrer_id?: string
  fahrer_name?: string
  beginn: string
  /** Leer = Fahrt läuft */
  ende?: string
  km_beginn?: number
  km_ende?: number
  pumpe_minuten?: number
  getankt_liter?: number
  adblue_liter?: number
  km_hinweis?: string
  km_pruefen?: boolean
  bemerkung?: string
  korrektur_von?: string
  korrektur_grund?: string
  /** Korrektur, die die Fahrt aufhebt */
  nichtig?: boolean
  eingetragen_von?: string
  eingetragen_von_name?: string
  abgeschlossen_am?: string
  bestaetigt_am?: string
  bestaetigt_von?: string
  bestaetigt_von_name?: string
  created?: string
}

export interface MangelVerlauf {
  am: string
  wer_id: string
  wer_name: string
  status: MangelStatus
  schwere?: MangelSchwere
  schwere_vorher?: MangelSchwere
}

export interface EdMangel {
  id: string
  organization_id?: string
  fahrzeug_id: string
  fahrzeug_name?: string
  fahrt_id?: string
  beschreibung: string
  schwere: MangelSchwere | string
  status: MangelStatus | string
  gemeldet_von?: string
  gemeldet_von_name?: string
  bearbeitet_von?: string
  bearbeitet_von_name?: string
  erledigt_am?: string
  notiz?: string
  verlauf?: MangelVerlauf[] | null
  created?: string
}

export interface EdBericht {
  id?: string
  organization_id?: string
  einsatz_id?: string
  strasse?: string
  hausnummer?: string
  plz?: string
  ort?: string
  ortsteil?: string
  objekt?: string
  ort_zusatz?: string
  adresse_alt?: string
  breite?: number
  laenge?: number
  ausgerueckt_am?: string
  eingetroffen_am?: string
  einsatzbereit_am?: string
  lage?: string
  massnahmen?: string
  bearbeitet_von?: string
  bearbeitet_von_name?: string
}

/** Ergebnis einer Prüfung: die gesäuberten Werte, oder ein deutscher Text mit Kennung (für Tests und die Seite). */
export type Pruefung<T> = { ok: true; werte: T } | { ok: false; grund: string; fehler: string }

/** Was der Server bei einem Anlegen oder Ändern setzt, oder warum er ablehnt. */
export type Setzen<T = Record<string, unknown>> = { ok: true; setzen: T } | { ok: false; grund: string; fehler: string }

/** Kennung eines Datensatzes (PocketBase: 15 Zeichen a-z0-9) */
export const KENNUNG = /^[a-z0-9]{15}$/

/** Abgelehnt? (Wächter für Pruefung und Setzen; ohne strictNullChecks engt `!p.ok` nicht ein) */
export function istFehler(p: { ok: boolean }): p is { ok: false; grund: string; fehler: string } {
  return p.ok === false
}
