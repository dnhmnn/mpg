// Prüffälle des Rechenkerns der Einsatzdokumentation (Entwurf vom 05.12.2026, Abschnitt 4, verbindliche Fälle
// mit erfundenen Daten): Alarmtext, stichwortKurz, Stunden, Anwesenheit, Kilometer, Fahrzeuge, Mängel, Bericht,
// Einsatz, Rechte, Zeit. Angebunden an vitest in src/lib/__tests__/einsatzdoku.test.ts (in Europe/Berlin, UTC und
// America/New_York: Die Rechnung hängt nie von der Zeitzone des Geräts ab). Auch in der App aufrufbar.
// Den Gleichlauf mit pb_hooks/einsatzdoku-regeln.js prüft einsatzdokuGleichlauf.test.ts.

import { nummerSchluessel } from '../einsatzNummer'
import { alarmtextLesen, stichwortKurz } from './alarmtext'
import {
  aenderungAnwesenheit, funktionAusRolle, loeschenAnwesenheit, neuAnwesenheit, planeEintrag, planePruefung, pruefeEintrag,
  selbstBestaetigt, staerke, statusText, vorschlaege, zaehlt, zumEintragen, zuPruefen, zustand,
} from './anwesenheit'
import { kartenSuche, ortsText, pruefeBericht } from './bericht'
import { beginnText, einsatzKurz, einsatzLoeschen, imFenster, nenntEinsatzPfad, routeTage } from './einsatz'
import { fahrzeugLage, fahrzeugLoeschen, fahrzeugZahlen, pruefeFahrzeug } from './fahrzeuge'
import {
  aenderungFahrt, bearbeitbar, darfKorrigieren, fahrtenJahr, fahrtLoeschen, kmPruefen, letzterStand, neueFahrt, pruefeFahrt, wirksameFahrten,
} from './kilometer'
import { aenderungMangel, mangelLoeschen, neuMangel } from './maengel'
import { darfBericht, darfEintragen, darfFahrzeugeVerwalten, darfFuehrung, rechteVon } from './rechte'
import { bescheinigung, csvZeilen, eigeneEinsaetze, stundenJeJahr, uebersicht, vereinigen } from './stunden'
import { kennzeichenSauber, namensSchluessel, zahl } from './text'
import type { EdAnwesenheit, EdEinsatz, EdFahrt, EdFahrzeug } from './typen'
import { aufFuenfMinuten, berlinZuUtc, eingabeAlsPb, einsatzBeginn, fuerEingabe, MINUTE, pbZeit, STUNDE, TAG, vorbelegung } from './zeit'
import type { User } from '../../types'

export interface TestErgebnis { name: string; ok: boolean; erwartet: string; erhalten: string }

function eq(name: string, erhalten: unknown, erwartet: unknown): TestErgebnis {
  const e = JSON.stringify(erwartet), h = JSON.stringify(erhalten)
  return { name, ok: e === h, erwartet: e, erhalten: h }
}

// ── Erfundene Daten (Feuerwehr Musterstadt) ──────────────────────────────────────────────────────

/** Deutsche Uhrzeit an einem Tag als Millisekunden */
export const B = (tag: string, h: number, m = 0) => berlinZuUtc(tag, h * 60 + m)
/** … als PocketBase-Datum */
export const P = (tag: string, h: number, m = 0) => pbZeit(B(tag, h, m))
/** Jetzt in allen Fällen: Samstag, 05.12.2026, 15:00 deutscher Zeit */
export const JETZT = B('2026-12-05', 15, 0)

export const LENA = 'lenaberger00001'
export const MAX = 'maxmustermann01'
export const ERIKA = 'erikamuster0001'
export const ANNA = 'annabeispiel001'
export const E1 = 'einsatz00000001'
export const E2 = 'einsatz00000002'
export const E_ALT = 'einsatz00000003'
export const HLF = 'fahrzeughlf0001'
export const MTW = 'fahrzeugmtw0001'
export const ANH = 'fahrzeuganh0001'
export const ALT_FZ = 'fahrzeugalt0001'

/** Einsatz von heute 14:03 (Alarm), B 3 Wohnungsbrand */
export const EINSATZ: EdEinsatz = { id: E1, organization_id: 'orgmusterstadt1', unit: '2612050017', keyword: 'B 3 Wohnungsbrand', alarm_am: P('2026-12-05', 14, 3), status: 'aktiv' }
/** Einsatz aus der Dokumentation: nur der Tag bekannt (12:00 UTC) */
export const EINSATZ_TAG: EdEinsatz = { id: E2, unit: '2612040003', keyword: 'RD 1', datum: '2026-12-04 12:00:00.000Z', status: 'abgeschlossen' }
/** Einsatz vor 34 Tagen */
export const EINSATZ_ALT: EdEinsatz = { id: E_ALT, unit: '2611010001', keyword: 'THL 1', alarm_am: P('2026-11-01', 10, 0), ende_am: P('2026-11-01', 12, 0), status: 'abgeschlossen' }

export const FAHRZEUGE: Record<string, string> = { [HLF]: 'HLF 20', [MTW]: 'MTW' }
export const FZ_HLF: EdFahrzeug = { id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1', art: 'hlf', pumpe: true, ohne_km: false }
export const FZ_MTW: EdFahrzeug = { id: MTW, name: 'MTW', art: 'mtw', pumpe: false, ohne_km: false }
export const FZ_ANH: EdFahrzeug = { id: ANH, name: 'Anhänger', art: 'anhaenger', ohne_km: true }
export const FZ_ALT: EdFahrzeug = { id: ALT_FZ, name: 'LF 8', art: 'lf', archiviert: '2026-01-01 00:00:00.000Z' }

export const FUEHRUNG = { id: LENA, name: 'Lena Berger', fuehrung: true }
export const KRAFT = { id: MAX, name: 'Max Mustermann', fuehrung: false }

let laufend = 0
/** Ein Eintrag „Ich war dabei“ (Vorgabe: Max, bestätigt, HLF, 14:05 bis 14:55) */
export function eintrag(x: Partial<EdAnwesenheit> = {}): EdAnwesenheit {
  laufend++
  const id = ('anw' + String(laufend).padStart(12, '0')).slice(0, 15)
  const basis: EdAnwesenheit = {
    id, organization_id: 'orgmusterstadt1', einsatz_id: E1, einsatz_nummer: '2612050017', einsatz_stichwort: 'B 3 Wohnungsbrand',
    einsatz_beginn: P('2026-12-05', 14, 3), user_id: MAX, user_name: 'Max Mustermann', funktion: 'truppmann', atemschutz: false,
    atemschutz_minuten: 0, fahrzeug_id: HLF, fahrzeug_name: 'HLF 20', ohne_fahrzeug: '', von: P('2026-12-05', 14, 5),
    bis: P('2026-12-05', 14, 55), status: 'bestaetigt', quelle: 'selbst',
  }
  const e = { ...basis, ...x }
  if (!('angabe' in x)) {
    e.angabe = { funktion: e.funktion, atemschutz: e.atemschutz, atemschutz_minuten: e.atemschutz_minuten, fahrzeug_id: e.fahrzeug_id, ohne_fahrzeug: e.ohne_fahrzeug, von: e.von, bis: e.bis }
  }
  return e
}

/** Eine Fahrt (Vorgabe: HLF, Übung, Max, abgeschlossen) */
export function fahrt(id: string, beginn: string, km_beginn: number, km_ende: number, x: Partial<EdFahrt> = {}): EdFahrt {
  return {
    id, fahrzeug_id: HLF, art: 'uebung', beginn, ende: pbZeit((zeitOder(beginn)) + 2 * STUNDE), km_beginn, km_ende,
    fahrer_id: MAX, eingetragen_von: MAX, created: beginn, ...x,
  }
}
function zeitOder(pb: string): number { return Date.parse(pb.replace(' ', 'T')) }

export function laufeEinsatzdokuSelbsttest(): TestErgebnis[] {
  const r: TestErgebnis[] = []
  laufend = 0

  // ── Alarmtext ──────────────────────────────────────────────────────────────────────────────────
  const fe2 = [
    'ALARM FEUERWEHR MUSTERSTADT',
    'Einsatznummer: 2612050017',
    'Stichwort: B 3 Wohnungsbrand',
    'Alarmzeit: 05.12.2026 14:03',
    'Straße: Musterweg 5',
    'PLZ/Ort: 86150 Musterstadt',
    'Mitteiler: Max Mustermann, Tel. 0821 1234567',
    'Patient: Erika Musterfrau',
    'Bemerkung: Rauch aus Fenster im 2. OG',
  ].join('\n')
  const a1 = alarmtextLesen(fe2, JETZT)
  r.push(eq('Alarmtext 1: FE2 – nur Nummer, Stichwort, Alarmzeit', [a1.nummer, a1.stichwort, a1.alarmMs, a1.hinweise], ['2612050017', 'B 3 Wohnungsbrand', B('2026-12-05', 14, 3), []]))
  const json1 = JSON.stringify(a1)
  r.push(eq('Alarmtext 1: weder Straße noch PLZ, Ort, Mitteiler, Telefon oder Patient im Ergebnis',
    ['Musterweg', '86150', 'Musterstadt', 'Mustermann', 'Musterfrau', 'Erika', '1234567', 'Rauch'].filter(w => json1.indexOf(w) >= 0), []))
  const a2 = alarmtextLesen('ALARM;B 3;Wohnungsbrand;Musterweg 5;86150 Musterstadt;ENR:2612050017', JETZT)
  r.push(eq('Alarmtext 2: SMS in einer Zeile', [a2.nummer, a2.stichwort, a2.alarmMs, JSON.stringify(a2).indexOf('Musterweg')], ['2612050017', 'B 3', null, -1]))
  r.push(eq('Alarmtext 3: Stichwort mit Ort dahinter', alarmtextLesen('Stichwort: THL 1 - Musterweg 3, Musterdorf', JETZT).stichwort, 'THL 1'))
  const a4 = alarmtextLesen('Stichwort: THL 1\nAlarmzeit: 05.12.2026 14:03', JETZT)
  r.push(eq('Alarmtext 4: ohne Nummer leer, mit Hinweis', [a4.nummer, a4.hinweise.map(h => h.code)], ['', ['keine_nummer']]))
  const a5 = alarmtextLesen('Auftragsnummer: 4711-0815\nEinsatznummer: 2612050017\nStichwort: B 2', JETZT)
  r.push(eq('Alarmtext 5: Einsatznummer gewinnt vor Auftragsnummer', [a5.nummer, a5.hinweise.some(h => h.code === 'nummer_auftrag')], ['2612050017', false]))
  const a5b = alarmtextLesen('Auftragsnummer: 4711-0815\nStichwort: B 2', JETZT)
  r.push(eq('Alarmtext 5: nur Auftragsnummer, mit Hinweis', [a5b.nummer, a5b.hinweise.some(h => h.code === 'nummer_auftrag')], ['4711-0815', true]))
  r.push(eq('Alarmtext 6: nur Schlagwort', alarmtextLesen('#B1710#Brand#Gebäude', JETZT).stichwort, 'Brand · Gebäude'))
  const a7 = alarmtextLesen('Einsatznummer: T 4.1 261205 0012\nStichwort: B 1', JETZT)
  r.push(eq('Alarmtext 7: Nummer mit Leerzeichen bleibt wie getippt, Abgleich über nummerSchluessel',
    [a7.nummer, nummerSchluessel(a7.nummer) === nummerSchluessel('T 4.1 2612050012')], ['T 4.1 261205 0012', true]))
  const a8a = alarmtextLesen('Stichwort: B 1\nAlarmzeit: 05.12. 14:03', JETZT)
  r.push(eq('Alarmtext 8: Datum ohne Jahr → dieses Jahr, Hinweis', [a8a.alarmMs, a8a.hinweise.map(h => h.code)], [B('2026-12-05', 14, 3), ['keine_nummer', 'jahr_ergaenzt']]))
  const a8b = alarmtextLesen('Alarmzeit: 14:03', JETZT)
  r.push(eq('Alarmtext 8: nur Uhrzeit → heute (deutsche Zeit), Hinweis', [a8b.alarmMs, a8b.hinweise.some(h => h.code === 'datum_ergaenzt')], [B('2026-12-05', 14, 3), true]))
  r.push(eq('Alarmtext 8: nur Uhrzeit nach jetzt → gestern', alarmtextLesen('Alarmzeit: 23:50', JETZT).alarmMs, B('2026-12-04', 23, 50)))
  const a8c = alarmtextLesen('Alarmzeit: 07.12.2026 14:03', JETZT)
  r.push(eq('Alarmtext 8: mehr als einen Tag in der Zukunft verworfen, Hinweis', [a8c.alarmMs, a8c.hinweise.some(h => h.code === 'zeit_zukunft')], [null, true]))
  r.push(eq('Alarmtext 8: Datum am Jahreswechsel ohne Jahr nicht in der Zukunft', alarmtextLesen('Alarmzeit: 31.12. 23:00', B('2027-01-01', 0, 30)).alarmMs, B('2026-12-31', 23, 0)))
  let fehler9 = ''
  let a9: ReturnType<typeof alarmtextLesen> | null = null
  let a9b: ReturnType<typeof alarmtextLesen> | null = null
  try {
    a9 = alarmtextLesen('', JETZT)
    a9b = alarmtextLesen('Einsatznummer: 2612050017\n' + 'Rauch '.repeat(4000), JETZT)
    alarmtextLesen(null, JETZT)
  } catch (err) { fehler9 = String(err) }
  r.push(eq('Alarmtext 9: leer und über 20.000 Zeichen ohne Fehler', [fehler9, a9 && a9.hinweise.map(h => h.code), a9b && a9b.nummer, a9b && a9b.hinweise.some(h => h.code === 'gekuerzt')], ['', ['leer'], '2612050017', true]))
  r.push(eq('Alarmtext 10: Kürzel nur am Zeilenanfang („B 12“ mitten im Satz ist kein Stichwort)',
    [alarmtextLesen('Unfall auf der B 12 Richtung Musterstadt\nEinsatznummer: 2612050018', JETZT).stichwort, alarmtextLesen('THL 1 Verkehrsunfall\nEinsatznummer: 2612050018', JETZT).stichwort],
    ['', 'THL 1 Verkehrsunfall']))
  r.push(eq('Alarmtext: ISO mit Zone und Datum/Uhrzeit getrennt', [
    alarmtextLesen('Alarmzeit: 2026-12-05T13:03:00Z', JETZT).alarmMs, alarmtextLesen('Datum: 05.12.2026\nUhrzeit: 14:03', JETZT).alarmMs,
  ], [B('2026-12-05', 14, 3), B('2026-12-05', 14, 3)]))
  r.push(eq('Alarmtext: Geburtsdatum des Patienten wird nie Alarmzeit', alarmtextLesen('Patient: Erika Musterfrau, geb. 01.02.1950\nEinsatznummer: 1', JETZT).alarmMs, null))

  // stichwortKurz
  r.push(eq('stichwortKurz: langer Alamos-Text mit PLZ, Straße und Hausnummer → leer', [
    stichwortKurz('Brand Wohnhaus Musterstraße 12, 86150 Musterstadt, Mitteiler Max Mustermann'),
    stichwortKurz('THL Musterweg 3 Musterdorf'), stichwortKurz('B 3 Wohnung 86150'),
  ], ['', '', '']))
  r.push(eq('stichwortKurz: „B3 Wohnungsbrand“ bleibt', stichwortKurz('  B3   Wohnungsbrand '), 'B3 Wohnungsbrand'))
  const lang = stichwortKurz('THL 2 Verkehrsunfall mehrere Fahrzeuge eingeklemmte Person auslaufende Betriebsstoffe Gefahrgut')
  r.push(eq('stichwortKurz: über 60 Zeichen am Wortende gekürzt', [lang, lang.length <= 60], ['THL 2 Verkehrsunfall mehrere Fahrzeuge eingeklemmte Person', true]))
  r.push(eq('stichwortKurz: Felder wie „Patient:“, E-Mail und Links → leer', ['Patient: x', 'B 1 info@example.org', 'B 1 https://example.org'].map(stichwortKurz), ['', '', '']))
  r.push(eq('stichwortKurz: Schlagwort, leer, kein Text', [stichwortKurz('#R1101#RD#Notfall'), stichwortKurz(''), stichwortKurz(null), stichwortKurz({})], ['RD · Notfall', '', '', '']))
  // Durchsicht 10.12.2026: Adressen ohne „str.“, Namen ohne Doppelpunkt, Alter
  r.push(eq('stichwortKurz: „Hauptstr 12“, Namen nach Patientin, Fam., bei, Alter → leer', [
    'Hilfeleistung Hauptstr 12 Musterstadt', 'RD 2 Patientin Erika Musterfrau 84 J', 'THL 1 Person in Wohnung, Fam. Mustermann',
    'B2 Kaminbrand bei Mustermann', 'Lindenhof 4a Brand', 'RD 1 Sturz, 84-jährig', 'Herr Beispiel gestürzt',
  ].map(stichwortKurz), ['', '', '', '', '', '', '']))
  r.push(eq('stichwortKurz: Kürzel mit Zahl und Einsatzarten bleiben', ['THL 1 Tür öffnen', 'THL 1 Ölspur B 12', 'Hilflose Frau in Wohnung', 'RD 2 internistischer Notfall'].map(stichwortKurz),
    ['THL 1 Tür öffnen', 'THL 1 Ölspur B 12', 'Hilflose Frau in Wohnung', 'RD 2 internistischer Notfall']))
  r.push(eq('stichwortKurz: mehr als 12 Wörter (ganzer Alarmtext) → leer', stichwortKurz('B 3 Brand im Gasthaus zur Post in der Ortsmitte von Musterdorf mit Rauch'), ''))

  // ── Stunden ────────────────────────────────────────────────────────────────────────────────────
  const s1 = [
    eintrag({ user_id: LENA, einsatz_id: E1, einsatz_beginn: P('2026-11-10', 17, 55), von: P('2026-11-10', 18, 0), bis: P('2026-11-10', 20, 0) }),
    eintrag({ user_id: LENA, einsatz_id: E2, einsatz_beginn: P('2026-11-10', 19, 25), von: P('2026-11-10', 19, 30), bis: P('2026-11-10', 21, 0) }),
  ]
  const st1 = stundenJeJahr(s1, 2026)
  r.push(eq('Stunden 1: 18–20 und 19:30–21 → 3,0 Stunden, Überschneidung gemeldet', [st1.stundenBestaetigt, st1.ueberschneidungen.length, st1.ueberschneidungen[0]?.minuten, st1.einsaetze], [3, 1, 30, 2]))
  const s2 = [eintrag({ von: P('2025-12-31', 23, 0), bis: P('2026-01-01', 2, 0) })]
  r.push(eq('Stunden 2: Silvester 23 bis 2 Uhr → 1 Stunde im alten, 2 im neuen Jahr', [stundenJeJahr(s2, 2025).stundenBestaetigt, stundenJeJahr(s2, 2026).stundenBestaetigt], [1, 2]))
  r.push(eq('Stunden 2: der Einsatz zählt im Jahr seines Beginns', [stundenJeJahr(s2, 2025).einsaetze, stundenJeJahr(s2, 2026).einsaetze], [1, 0]))
  const s3 = [eintrag({ von: P('2026-03-29', 1, 0), bis: P('2026-03-29', 4, 0) })]
  r.push(eq('Stunden 3: Nacht der Umstellung auf Sommerzeit 01:00 bis 04:00 → 2 Stunden', stundenJeJahr(s3, 2026).stundenBestaetigt, 2))
  const s3b = [eintrag({ von: P('2026-10-25', 1, 0), bis: P('2026-10-25', 4, 0) })]
  r.push(eq('Stunden 3: Nacht der Umstellung auf Winterzeit 01:00 bis 04:00 → 4 Stunden', stundenJeJahr(s3b, 2026).stundenBestaetigt, 4))
  const s4 = [
    eintrag({ einsatz_id: 'einsatz00000011', von: P('2026-06-01', 10, 0), bis: P('2026-06-01', 12, 0), status: 'bestaetigt' }),
    eintrag({ einsatz_id: 'einsatz00000012', von: P('2026-06-02', 10, 0), bis: P('2026-06-02', 13, 0), status: 'abgelehnt' }),
    eintrag({ einsatz_id: 'einsatz00000013', von: P('2026-06-03', 10, 0), bis: P('2026-06-03', 11, 0), status: 'offen' }),
    eintrag({
      einsatz_id: 'einsatz00000014', von: P('2026-06-04', 10, 0), bis: P('2026-06-04', 11, 30), status: 'korrigiert',
      angabe: { funktion: 'truppmann', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: HLF, ohne_fahrzeug: '', von: P('2026-06-04', 10, 0), bis: P('2026-06-04', 14, 0) },
    }),
  ]
  const st4 = stundenJeJahr(s4, 2026)
  r.push(eq('Stunden 4: abgelehnt zählt nicht, offen getrennt, korrigiert mit den korrigierten Werten', [st4.stundenBestaetigt, st4.stundenOffen, st4.einsaetze, st4.einsaetzeOffen], [3.5, 1, 2, 1]))
  const s4b = [eintrag({ status: 'bestaetigt', von: P('2026-06-04', 10, 0), bis: P('2026-06-04', 11, 30), angabe: { funktion: 'truppmann', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: HLF, ohne_fahrzeug: '', von: P('2026-06-04', 10, 0), bis: P('2026-06-04', 14, 0) } })]
  r.push(eq('Stunden 4: „bestätigt“ mit Werten ungleich der Angabe zählt als korrigiert', [zustand(s4b[0]), stundenJeJahr(s4b, 2026).stundenBestaetigt], ['korrigiert', 1.5]))
  const s4c = [eintrag({ status: 'offen', von: P('2026-06-05', 10, 0), bis: P('2026-06-05', 12, 0) }), eintrag({ status: 'bestaetigt', von: P('2026-06-05', 11, 0), bis: P('2026-06-05', 13, 0) })]
  r.push(eq('Stunden 4: offene Zeit, die schon bestätigt zählt, steht nicht doppelt', [stundenJeJahr(s4c, 2026).stundenBestaetigt, stundenJeJahr(s4c, 2026).stundenOffen], [2, 1]))
  const s5 = [
    eintrag({ einsatz_id: E1, von: P('2026-07-01', 8, 0), bis: P('2026-07-01', 16, 0) }),
    eintrag({ einsatz_id: E1, von: P('2026-07-01', 20, 0), bis: P('2026-07-02', 4, 0) }),
  ]
  r.push(eq('Stunden 5: zwei Schichten in einem Einsatz zählen als ein Einsatz', [stundenJeJahr(s5, 2026).einsaetze, stundenJeJahr(s5, 2026).stundenBestaetigt], [1, 16]))
  const s6 = [eintrag({ user_id: ANNA, user_name: 'Anna Beispiel', einsatz_id: 'einsatz00000021', einsatz_beginn: P('2026-02-01', 9, 50), von: P('2026-02-01', 10, 0), bis: P('2026-02-01', 11, 0) })]
  r.push(eq('Stunden 6: Konto gelöscht – die Person bleibt mit user_name', [uebersicht(s6, 2026, {}).personen.map(p => p.name), uebersicht(s6, 2026, { [ANNA]: 'Anna Beispiel-Neu' }).personen.map(p => p.name)], [['Anna Beispiel'], ['Anna Beispiel-Neu']]))
  const leer = stundenJeJahr([], 2026)
  r.push(eq('Stunden 7: leere Liste', [leer.stundenBestaetigt, leer.stundenOffen, leer.einsaetze, uebersicht([], 2026).personen.length, uebersicht([], 2026).summe], [0, 0, 0, 0, { einsaetze: 0, personenStunden: 0, personenStundenOffen: 0 }]))
  const ueb = uebersicht([...s1, ...s6, eintrag({ user_id: ERIKA, user_name: 'Erika Mustermann', einsatz_beginn: P('2026-11-10', 17, 55), atemschutz: true, atemschutz_minuten: 25, von: P('2026-11-10', 18, 0), bis: P('2026-11-10', 19, 0) })], 2026, { [LENA]: 'Lena Berger', [ERIKA]: 'Erika Mustermann' })
  r.push(eq('Übersicht: je Person nach Namen, Atemschutz, Monate', [
    ueb.personen.map(p => [p.name, p.stundenBestaetigt, p.einsaetze, p.atemschutzMinuten]),
    ueb.monate[1].personenStunden, ueb.monate[1].einsaetze, ueb.monate[10].personenStunden, ueb.monate[10].einsaetze, ueb.summe,
  ], [[['Anna Beispiel', 1, 1, 0], ['Erika Mustermann', 1, 1, 25], ['Lena Berger', 3, 2, 0]], 1, 1, 4, 2, { einsaetze: 3, personenStunden: 5, personenStundenOffen: 0 }]))
  r.push(eq('Übersicht: CSV-Zeilen mit Kopf und Komma', csvZeilen(ueb).slice(0, 2), [
    ['Person', 'Einsätze', 'Stunden bestätigt', 'Stunden offen', 'Einsätze unter Atemschutz', 'Minuten unter Atemschutz', 'Überschneidungen'],
    ['Anna Beispiel', '1', '1,00', '0,00', '0', '0', '0'],
  ]))
  const besch = bescheinigung([...s5, eintrag({ status: 'offen', von: P('2026-07-03', 8, 0), bis: P('2026-07-03', 9, 0) })], B('2026-07-01', 0), B('2026-08-01', 0))
  r.push(eq('Bescheinigung: Datum, von, bis, Dauer, Nummer; kein Stichwort, nur zählende', [besch.zeilen, besch.summe], [[
    { datum: '01.07.2026', von: '08:00', bis: '16:00', dauer: '8 Std.', dauerMs: 8 * STUNDE, nummer: '2612050017' },
    { datum: '01.07.2026', von: '20:00', bis: '02.07.2026 04:00', dauer: '8 Std.', dauerMs: 8 * STUNDE, nummer: '2612050017' },
  ], '16 Std.']))
  const eig = eigeneEinsaetze([...s4, ...s5], 2026)
  r.push(eq('Deine Einsätze: je Einsatz eine Zeile, neueste zuerst, abgelehnte stehen mit 0', eig.map(z => [z.einsatz_id, z.bestaetigtMs / STUNDE, z.offenMs / STUNDE, z.eintraege.length]), [
    [E1, 16, 0, 2], ['einsatz00000014', 1.5, 0, 1], ['einsatz00000013', 0, 1, 1], ['einsatz00000012', 0, 0, 1], ['einsatz00000011', 2, 0, 1],
  ]))
  r.push(eq('Intervalle vereinigen', vereinigen([[5, 7], [1, 3], [2, 4], [7, 8], [9, 9]]), [[1, 4], [5, 8]]))

  // ── Anwesenheit: pruefeEintrag ─────────────────────────────────────────────────────────────────
  const gut = { funktion: 'truppmann', fahrzeug_id: HLF, von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55) }
  const pe = (x: Record<string, unknown>, wer: { id: string; fuehrung: boolean } = KRAFT, einsatz: EdEinsatz = EINSATZ, andere: unknown[] = []) => {
    const p = pruefeEintrag({ ...gut, ...x }, einsatz, JETZT, wer, andere)
    return p.ok ? 'ok' : (p as { grund: string }).grund
  }
  r.push(eq('Eintrag: gültig, Person ist man selbst', [pe({}), (pruefeEintrag(gut, EINSATZ, JETZT, KRAFT) as { werte: { user_id: string } }).werte.user_id], ['ok', MAX]))
  r.push(eq('Eintrag: selbst gegen Führung (andere Person nur mit Führung)', [pe({ user_id: ERIKA }), pe({ user_id: ERIKA }, FUEHRUNG), pe({ user_id: 'x' }, FUEHRUNG)], ['nur_selbst', 'ok', 'person']))
  r.push(eq('Eintrag: Funktion aus der Liste', [pe({ funktion: 'held' }), pe({ funktion: '' }), pe({ funktion: 'maschinist' })], ['funktion', 'funktion', 'ok']))
  const ohneAs = pruefeEintrag({ ...gut, atemschutz: false, atemschutz_minuten: 30 }, EINSATZ, JETZT, KRAFT)
  r.push(eq('Eintrag: Atemschutz-Minuten ohne Atemschutz werden 0', (ohneAs as { werte: { atemschutz_minuten: number } }).werte.atemschutz_minuten, 0))
  r.push(eq('Eintrag: Atemschutz-Minuten ganz, 0 bis 600, nicht länger als der Eintrag', [
    pe({ atemschutz: true, atemschutz_minuten: 25 }), pe({ atemschutz: true, atemschutz_minuten: 12.5 }), pe({ atemschutz: true, atemschutz_minuten: 601 }),
    pe({ atemschutz: true, atemschutz_minuten: -1 }), pe({ atemschutz: true, atemschutz_minuten: 51 }), pe({ atemschutz: 'true', atemschutz_minuten: '50' }),
  ], ['ok', 'atemschutz_minuten', 'atemschutz_minuten', 'atemschutz_minuten', 'atemschutz_dauer', 'ok']))
  r.push(eq('Eintrag: Fahrzeug oder „ohne Fahrzeug“', [
    pe({ fahrzeug_id: '' }), pe({ fahrzeug_id: '', ohne_fahrzeug: 'nachgerueckt' }), pe({ fahrzeug_id: 'HLF 20' }), pe({ fahrzeug_id: '', ohne_fahrzeug: 'zuhause' }),
  ], ['fahrzeug', 'ok', 'fahrzeug', 'fahrzeug']))
  const mitBeidem = pruefeEintrag({ ...gut, ohne_fahrzeug: 'geraetehaus' }, EINSATZ, JETZT, KRAFT) as { werte: { ohne_fahrzeug: string } }
  r.push(eq('Eintrag: mit Fahrzeug wird „ohne Fahrzeug“ leer', mitBeidem.werte.ohne_fahrzeug, ''))
  r.push(eq('Eintrag: Zeiten Pflicht, Ende nach Beginn', [pe({ von: '' }), pe({ bis: 'gestern' }), pe({ bis: P('2026-12-05', 14, 5) }), pe({ bis: P('2026-12-05', 14, 0) })], ['von', 'bis', 'reihenfolge', 'reihenfolge']))
  r.push(eq('Eintrag: höchstens 24 Stunden (genau 24 geht)', [
    pe({ von: P('2026-12-04', 14, 55), bis: P('2026-12-05', 14, 55) }, FUEHRUNG, EINSATZ_TAG), pe({ von: P('2026-12-04', 14, 54), bis: P('2026-12-05', 14, 55) }, FUEHRUNG, EINSATZ_TAG),
  ], ['ok', 'dauer']))
  r.push(eq('Eintrag: Ende höchstens 10 Minuten in der Zukunft', [pe({ bis: P('2026-12-05', 15, 10) }), pe({ bis: P('2026-12-05', 15, 11) })], ['ok', 'zukunft']))
  r.push(eq('Eintrag: Beginn höchstens 6 Stunden vor dem Einsatz, Ende nach dem Einsatzbeginn', [
    pe({ von: P('2026-12-05', 8, 3) }), pe({ von: P('2026-12-05', 8, 2) }), pe({ von: P('2026-12-05', 13, 0), bis: P('2026-12-05', 14, 3) }),
  ], ['ok', 'vor_einsatz', 'ende_vor_einsatz']))
  r.push(eq('Eintrag: nur ein Tag vom Einsatz bekannt → Tagesbeginn (deutsche Zeit) zählt', [
    pe({ von: P('2026-12-03', 18, 0), bis: P('2026-12-03', 23, 0) }, KRAFT, EINSATZ_TAG), pe({ von: P('2026-12-03', 17, 59), bis: P('2026-12-04', 1, 0) }, KRAFT, EINSATZ_TAG),
    pe({ von: P('2026-12-04', 6, 0), bis: P('2026-12-04', 7, 0) }, KRAFT, EINSATZ_TAG),
  ], ['ende_vor_einsatz', 'vor_einsatz', 'ok']))
  r.push(eq('Eintrag: selbst höchstens 30 Tage nach dem Einsatz, die Führung immer', [
    pe({ von: P('2026-11-01', 10, 0), bis: P('2026-11-01', 12, 0) }, KRAFT, EINSATZ_ALT), pe({ von: P('2026-11-01', 10, 0), bis: P('2026-11-01', 12, 0) }, FUEHRUNG, EINSATZ_ALT),
    pruefeEintrag({ ...gut, von: P('2026-11-01', 10, 0), bis: P('2026-11-01', 12, 0) }, EINSATZ_ALT, B('2026-12-01', 9, 59), KRAFT).ok,
  ], ['nachtrag', 'ok', true]))
  r.push(eq('Eintrag: Bemerkung höchstens 300 Zeichen', [pe({ bemerkung: 'x'.repeat(300) }), pe({ bemerkung: 'x'.repeat(301) })], ['ok', 'bemerkung']))
  const da = eintrag({ id: 'anwesend0000001', status: 'offen', von: P('2026-12-05', 14, 30), bis: P('2026-12-05', 15, 0) })
  r.push(eq('Eintrag: keine Überschneidung im selben Einsatz (abgelehnte, andere Einsätze und der Eintrag selbst zählen nicht)', [
    pe({}, KRAFT, EINSATZ, [da]), pe({}, KRAFT, EINSATZ, [{ ...da, status: 'abgelehnt' }]), pe({}, KRAFT, EINSATZ, [{ ...da, einsatz_id: E2 }]),
    pe({ id: da.id }, KRAFT, EINSATZ, [da]), pe({ bis: P('2026-12-05', 14, 30) }, KRAFT, EINSATZ, [da]), pe({}, KRAFT, EINSATZ, [{ ...da, user_id: ERIKA }]),
  ], ['ueberschneidung', 'ok', 'ok', 'ok', 'ok', 'ok']))
  const ueberText = pruefeEintrag(gut, EINSATZ, JETZT, KRAFT, [da]) as { fehler: string }
  r.push(eq('Eintrag: Meldung bei Überschneidung', ueberText.fehler, 'Für diesen Einsatz bist du in dieser Zeit schon eingetragen.'))

  // ── Anwesenheit: Zustand, Stärke, Rollen ───────────────────────────────────────────────────────
  r.push(eq('Zustand: bestätigt mit Werten ungleich der Angabe ist korrigiert', [
    zustand(eintrag({ status: 'bestaetigt', bis: P('2026-12-05', 14, 50) , angabe: { funktion: 'truppmann', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: HLF, ohne_fahrzeug: '', von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55) } })),
    zustand(eintrag({ status: 'bestaetigt' })), zustand(eintrag({ status: 'abgelehnt' })), zustand(eintrag({ status: 'unsinn' as never })),
  ], ['korrigiert', 'bestaetigt', 'abgelehnt', 'offen']))
  r.push(eq('Zählt: ja, offen, nein', [zaehlt(eintrag({ status: 'korrigiert' })), zaehlt(eintrag({ status: 'offen' })), zaehlt(eintrag({ status: 'abgelehnt' }))], ['ja', 'offen', 'nein']))
  r.push(eq('Selbst bestätigt: Marke und Text', [
    selbstBestaetigt(eintrag({ user_id: LENA, geprueft_von: LENA, selbst_bestaetigt: true })), statusText(eintrag({ user_id: LENA, geprueft_von: LENA, selbst_bestaetigt: true })),
    selbstBestaetigt(eintrag({ geprueft_von: LENA })), selbstBestaetigt(eintrag({ status: 'offen', selbst_bestaetigt: true })),
  ], [true, 'Bestätigt, selbst bestätigt', false, false]))
  const mannschaft = Array.from({ length: 10 }, (_, i) => eintrag({ user_id: ('mann' + String(i).padStart(11, '0')), funktion: i % 2 ? 'maschinist' : 'truppmann' }))
  const stk = staerke([
    eintrag({ user_id: LENA, funktion: 'zugfuehrer' }), eintrag({ user_id: ERIKA, funktion: 'gruppenfuehrer' }), eintrag({ user_id: ANNA, funktion: 'gruppenfuehrer' }),
    ...mannschaft, eintrag({ user_id: 'abgelehnt000001', funktion: 'truppmann', status: 'abgelehnt' }), eintrag({ user_id: ANNA, funktion: 'truppmann' }),
  ])
  r.push(eq('Stärke: 1 Zugführer, 2 Gruppenführer, 10 weitere → 0/1/2/10/13', stk.text, '0/1/2/10/13'))
  r.push(eq('Stärke: leer', staerke([]).text, '0/0/0/0/0'))
  r.push(eq('Funktion aus der Rolle im Protokoll', [funktionAusRolle('Teamführer'), funktionAusRolle('Atemschutz'), funktionAusRolle('Notfallsanitäter'), funktionAusRolle('Kaffeekoch'), funktionAusRolle('')],
    [{ funktion: 'teamfuehrer', atemschutz: false }, { funktion: 'truppmann', atemschutz: true }, { funktion: 'notfallsanitaeter', atemschutz: false }, null, null]))
  r.push(eq('Vorschläge aus dem Protokoll: ohne Eintrag, jede Person einmal', vorschlaege([
    { user_id: MAX, rolle: 'Atemschutz', name: 'Max Mustermann' }, { user_id: ERIKA, rolle: 'Maschinist', name: 'Erika Mustermann' }, { user_id: ERIKA, rolle: 'Fahrer' }, { user_id: 'kaputt', rolle: 'x' },
  ], [eintrag({ user_id: MAX, status: 'abgelehnt' })]).map(v => [v.user_id, v.funktion, v.atemschutz]), [[ERIKA, 'maschinist', false]]))

  // ── Anwesenheit: anlegen ───────────────────────────────────────────────────────────────────────
  const nk = (wer: { id: string; name?: string; fuehrung: boolean }, x: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
    neuAnwesenheit({ ...gut, ...x }, { einsatz: EINSATZ, jetzt: JETZT, wer, fahrzeuge: FAHRZEUGE, personName: 'Max Mustermann', ...extra })
  const n1 = nk(KRAFT) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Anlegen selbst: offen, Kopien vom Einsatz, Angabe, Name vom Server', [
    n1.setzen.status, n1.setzen.quelle, n1.setzen.einsatz_nummer, n1.setzen.einsatz_stichwort, n1.setzen.einsatz_beginn, n1.setzen.fahrzeug_name, n1.setzen.user_name,
    n1.setzen.verlauf, n1.setzen.selbst_bestaetigt, (n1.setzen.angabe as Record<string, unknown>).bis,
  ], ['offen', 'selbst', '2612050017', 'B 3 Wohnungsbrand', P('2026-12-05', 14, 3), 'HLF 20', 'Max Mustermann', [], false, P('2026-12-05', 14, 55)]))
  r.push(eq('Anlegen selbst: „bestätigt“ geht nur mit Führung', [nk(KRAFT, { status: 'bestaetigt' }).ok, (nk(KRAFT, { status: 'bestaetigt' }) as { grund: string }).grund], [false, 'status']))
  const n2 = nk(FUEHRUNG, { user_id: LENA, status: 'bestaetigt' }, { personName: 'Lena Berger' }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Anlegen Führung für sich, bestätigt: erlaubt, „selbst bestätigt“ am Eintrag und im Verlauf (Owner 05.12.2026)', [
    n2.setzen.status, n2.setzen.selbst_bestaetigt, n2.setzen.geprueft_von, (n2.setzen.verlauf as { selbst: boolean }[])[0].selbst, n2.setzen.quelle,
  ], ['bestaetigt', true, LENA, true, 'selbst']))
  const n3 = nk(FUEHRUNG, { user_id: ERIKA, status: 'bestaetigt' }, { personName: 'Erika Mustermann' }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Anlegen Führung für andere: quelle fuehrung, bestätigt ohne „selbst“', [n3.setzen.quelle, n3.setzen.selbst_bestaetigt, n3.setzen.eingetragen_von, n3.setzen.user_name], ['fuehrung', false, LENA, 'Erika Mustermann']))
  r.push(eq('Anlegen aus dem Protokoll und mit unbekanntem Fahrzeug', [
    (nk(FUEHRUNG, { user_id: ERIKA }, { ausProtokoll: true }) as { setzen: { quelle: string } }).setzen.quelle,
    (nk(KRAFT, { fahrzeug_id: ALT_FZ }) as { grund: string }).grund, (nk(KRAFT, {}, { fahrzeuge: null }) as { grund: string }).grund,
    (nk(FUEHRUNG, { user_id: ERIKA, status: 'korrigiert' }) as { grund: string }).grund,
  ], ['protokoll', 'fahrzeug', 'fahrzeug', 'status']))
  r.push(eq('Anlegen: Name ohne Konto „Unbekannt“, Stichwort gesäubert', [
    (nk(KRAFT, {}, { personName: '' }) as { setzen: { user_name: string } }).setzen.user_name,
    (neuAnwesenheit(gut, { einsatz: { ...EINSATZ, keyword: 'B 3 Musterweg 5, 86150 Musterstadt' }, jetzt: JETZT, wer: KRAFT, fahrzeuge: FAHRZEUGE }) as { setzen: { einsatz_stichwort: string } }).setzen.einsatz_stichwort,
  ], ['Unbekannt', '']))

  // ── Anwesenheit: ändern und prüfen ─────────────────────────────────────────────────────────────
  const offenMax = { ...n1.setzen, id: 'anwesend0000002', organization_id: 'orgmusterstadt1' } as unknown as EdAnwesenheit
  const ak = (wer: { id: string; name?: string; fuehrung: boolean }) => ({ einsatz: EINSATZ, jetzt: JETZT, wer, fahrzeuge: FAHRZEUGE, andere: [] })
  const ae1 = aenderungAnwesenheit(offenMax, { bis: P('2026-12-05', 14, 45), funktion: 'maschinist' }, ak(KRAFT)) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Ändern selbst, solange offen: Angabe geht mit, Status bleibt offen', [ae1.setzen.status, ae1.setzen.funktion, (ae1.setzen.angabe as Record<string, unknown>).funktion, (ae1.setzen.angabe as Record<string, unknown>).bis], ['offen', 'maschinist', 'maschinist', P('2026-12-05', 14, 45)]))
  r.push(eq('Ändern selbst: nicht nach der Prüfung, nicht fremde, nicht den Status, nicht Einsatz oder Person', [
    (aenderungAnwesenheit({ ...offenMax, status: 'bestaetigt' }, { bemerkung: 'x' }, ak(KRAFT)) as { grund: string }).grund,
    (aenderungAnwesenheit({ ...offenMax, user_id: ERIKA }, { bemerkung: 'x' }, ak(KRAFT)) as { grund: string }).grund,
    (aenderungAnwesenheit(offenMax, { status: 'bestaetigt' }, ak(KRAFT)) as { grund: string }).grund,
    (aenderungAnwesenheit(offenMax, { einsatz_id: E2 }, ak(FUEHRUNG)) as { grund: string }).grund,
    (aenderungAnwesenheit(offenMax, { user_id: ERIKA }, ak(FUEHRUNG)) as { grund: string }).grund,
  ], ['geprueft', 'nicht_eigen', 'status', 'unveraenderlich', 'unveraenderlich']))
  const ae2 = aenderungAnwesenheit(offenMax, { user_id: MAX, status: 'bestaetigt' }, ak(FUEHRUNG)) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Prüfen: Bestätigen ohne Änderung → bestätigt, Prüfende und Verlauf vom Server', [
    ae2.setzen.status, ae2.setzen.geprueft_von, ae2.setzen.geprueft_von_name, ae2.setzen.geprueft_am, ae2.setzen.selbst_bestaetigt,
    (ae2.setzen.verlauf as { status: string; selbst: boolean }[]).map(v => [v.status, v.selbst]),
  ], ['bestaetigt', LENA, 'Lena Berger', pbZeit(JETZT), false, [['bestaetigt', false]]]))
  const ae3 = aenderungAnwesenheit(offenMax, { status: 'bestaetigt', bis: P('2026-12-05', 14, 40) }, ak(FUEHRUNG)) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Prüfen: andere Werte → korrigiert, Angabe bleibt, Verlauf mit den neuen Werten', [
    ae3.setzen.status, ae3.setzen.bis, (ae3.setzen.angabe as Record<string, unknown>).bis, (ae3.setzen.verlauf as { werte?: { bis: string } }[])[0].werte?.bis,
  ], ['korrigiert', P('2026-12-05', 14, 40), P('2026-12-05', 14, 55), P('2026-12-05', 14, 40)]))
  r.push(eq('Prüfen: Ablehnen nur mit Grund', [
    (aenderungAnwesenheit(offenMax, { status: 'abgelehnt' }, ak(FUEHRUNG)) as { grund: string }).grund,
    (aenderungAnwesenheit(offenMax, { status: 'abgelehnt', pruef_grund: 'Nicht im Einsatz.' }, ak(FUEHRUNG)) as { setzen: { status: string; pruef_grund: string } }).setzen.status,
  ], ['grund', 'abgelehnt']))
  const korrigiert = { ...offenMax, ...ae3.setzen } as unknown as EdAnwesenheit
  const ae4 = aenderungAnwesenheit(korrigiert, { status: 'offen' }, ak(FUEHRUNG)) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Prüfen: zurück auf offen setzt die Angabe der Person wieder ein', [ae4.setzen.status, ae4.setzen.bis, ae4.setzen.geprueft_von, (ae4.setzen.verlauf as unknown[]).length], ['offen', P('2026-12-05', 14, 55), '', 2]))
  r.push(eq('Prüfen: zurück auf offen mit anderen Werten geht nicht', (aenderungAnwesenheit(korrigiert, { status: 'offen', bis: P('2026-12-05', 14, 30) }, ak(FUEHRUNG)) as { grund: string }).grund, 'offen_werte'))
  const eigenOffen = { ...offenMax, user_id: LENA, user_name: 'Lena Berger', eingetragen_von: LENA } as EdAnwesenheit
  const ae5 = aenderungAnwesenheit(eigenOffen, { status: 'bestaetigt' }, ak(FUEHRUNG)) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Prüfen: Führung bestätigt die eigene Einsatzzeit → „selbst bestätigt“', [ae5.setzen.status, ae5.setzen.selbst_bestaetigt, (ae5.setzen.verlauf as { selbst: boolean }[])[0].selbst], ['bestaetigt', true, true]))
  const ae6 = aenderungAnwesenheit({ ...offenMax, ...ae2.setzen } as unknown as EdAnwesenheit, { status: 'bestaetigt', user_id: MAX }, ak(FUEHRUNG)) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Prüfen: nochmal bestätigen ohne Änderung schreibt keinen Verlauf', (ae6.setzen.verlauf as unknown[]).length, 1))
  r.push(eq('Prüfen: Zeiten gelten auch für die Führung', (aenderungAnwesenheit(offenMax, { status: 'bestaetigt', bis: P('2026-12-06', 14, 0) }, ak(FUEHRUNG)) as { grund: string }).grund, 'zukunft'))
  r.push(eq('Löschen: offen eigen ja, geprüft nie, fremd nur mit Führung, Admin-Oberfläche nur offen', [
    loeschenAnwesenheit(offenMax, KRAFT).ok, (loeschenAnwesenheit({ ...offenMax, status: 'bestaetigt' }, FUEHRUNG) as { grund: string }).grund,
    (loeschenAnwesenheit({ ...offenMax, user_id: ERIKA }, KRAFT) as { grund: string }).grund, loeschenAnwesenheit({ ...offenMax, user_id: ERIKA }, FUEHRUNG).ok,
    loeschenAnwesenheit(offenMax, null).ok, loeschenAnwesenheit({ ...offenMax, status: 'abgelehnt' }, null).ok,
  ], [true, 'nachweis', 'nicht_eigen', true, true, false]))

  // ── Anwesenheit: Listen und Pläne ──────────────────────────────────────────────────────────────
  const route = [einsatzKurz(EINSATZ), einsatzKurz(EINSATZ_TAG), einsatzKurz(EINSATZ_ALT), einsatzKurz({ ...EINSATZ, id: 'einsatz00000009', alarm_am: P('2026-12-07', 10, 0) })]
  r.push(eq('Zum Eintragen: letzte 30 Tage, ohne eigenen Eintrag, neueste zuerst', zumEintragen(route, [eintrag({ einsatz_id: E2, user_id: MAX, status: 'abgelehnt' })], JETZT, MAX).map(e => e.id), [E1]))
  r.push(eq('Zum Eintragen: Einträge anderer zählen nicht', zumEintragen(route, [eintrag({ einsatz_id: E2, user_id: ERIKA })], JETZT, MAX).map(e => e.id), [E1, E2]))
  r.push(eq('Zu prüfen: offene je Einsatz', zuPruefen([eintrag({ status: 'offen' }), eintrag({ status: 'offen', einsatz_id: E2, einsatz_beginn: '2026-12-04 12:00:00.000Z' }), eintrag({ status: 'bestaetigt' })]).map(g => [g.einsatz_id, g.eintraege.length]), [[E1, 1], [E2, 1]]))
  r.push(eq('Plan „Ich war dabei“: einzeln, Status und Person gehen mit', planeEintrag({ id: 'anwesend0000009', neu: true, organization_id: 'orgmusterstadt1', einsatz_id: E1, werte: { user_id: MAX, ...gut, atemschutz: false } }), [{
    collection: 'einsatz_anwesenheit', aktion: 'create', id: 'anwesend0000009', body: {
      user_id: MAX, funktion: 'truppmann', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: HLF, ohne_fahrzeug: '', von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55),
      bemerkung: '', status: 'offen', organization_id: 'orgmusterstadt1', einsatz_id: E1,
    },
  }]))
  r.push(eq('Plan Prüfen: Ablehnen mit Grund', planePruefung({ id: 'anwesend0000009', user_id: MAX, status: 'abgelehnt', grund: ' Nicht dabei. ' })[0].body, { user_id: MAX, status: 'abgelehnt', pruef_grund: 'Nicht dabei.' }))

  // ── Kilometer ──────────────────────────────────────────────────────────────────────────────────
  const vorg = fahrt('fahrt0000000001', P('2026-12-01', 10, 0), 12400, 12500)
  const nachf = fahrt('fahrt0000000003', P('2026-12-03', 10, 0), 12600, 12700)
  const kp = (neu: Partial<EdFahrt>, liste: Partial<EdFahrt>[] = [vorg], fz: EdFahrzeug = FZ_HLF) => {
    const k = kmPruefen(wirksameFahrten(liste).fahrten, { fahrzeug_id: HLF, art: 'uebung', ...neu }, fz)
    return [k.ok, k.grund ?? '', k.hinweise.map(h => [h.code, h.km]), k.pruefen]
  }
  r.push(eq('km: Ende kleiner als Beginn ist ein Fehler', kp({ beginn: P('2026-12-02', 10, 0), km_beginn: 12500, km_ende: 12490 }), [false, 'km_reihenfolge', [], false]))
  r.push(eq('km: Vorgänger endet bei 12.500, neue beginnt bei 12.480 → ohne Begründung abgelehnt', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12480, km_ende: 12490 }), [false, 'km_begruendung', [['rueckwaerts', 20]], false]))
  r.push(eq('km: rückwärts mit Begründung erlaubt und zur Prüfung markiert', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12480, km_ende: 12490, km_hinweis: 'Stand beim letzten Mal verschrieben' }), [true, '', [['rueckwaerts', 20]], true]))
  r.push(eq('km: Nachtrag zwischen zwei Fahrten passt', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500, km_ende: 12600 }, [vorg, nachf]), [true, '', [], false]))
  r.push(eq('km: Nachtrag ragt über den Nachfolger → vor_nachfolger', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500, km_ende: 12650, km_hinweis: 'geprüft' }, [vorg, nachf]), [true, '', [['vor_nachfolger', 50]], true]))
  r.push(eq('km: von 12.500 auf 12.530 → Hinweis Lücke 30 km', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12530, km_ende: 12540 }), [true, '', [['luecke', 30]], false]))
  r.push(eq('km: mehr als 2.000 km ist ein Fehler', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-04', 10, 0), km_beginn: 12500, km_ende: 14501 }), [false, 'km_strecke', [], false]))
  r.push(eq('km: Fahrzeug ohne Kilometer verlangt keine', kp({ fahrzeug_id: ANH, beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0) }, [], FZ_ANH), [true, '', [], false]))
  r.push(eq('km: Beginn Pflicht, Ende Pflicht sobald die Fahrt endet, ganze Zahlen', [
    kp({ beginn: P('2026-12-02', 10, 0), km_beginn: 0 })[1], kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500 })[1],
    kp({ beginn: P('2026-12-02', 10, 0), km_beginn: 12500.5 })[1], kp({ beginn: P('2026-12-02', 10, 0), km_beginn: 12500 })[0],
  ], ['km_beginn', 'km_ende', 'km_zahl', true]))
  const zs = fahrt('fahrt0000000004', P('2026-12-02', 9, 0), 500, 500, { art: 'zaehlerstand', km_hinweis: 'Tachotausch' })
  r.push(eq('km: ein Zählerstand setzt die Basis neu', kp({ beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 520, km_ende: 600 }, [vorg, zs]), [true, '', [['luecke', 20]], false]))
  r.push(eq('km: vor einem Zählerstand wird nicht gegen ihn verglichen', kp({ beginn: P('2026-12-01', 20, 0), ende: P('2026-12-01', 21, 0), km_beginn: 12500, km_ende: 12550 }, [vorg, zs]), [true, '', [], false]))

  // Korrekturen
  const ur = fahrt('fahrt0000000010', P('2026-12-01', 10, 0), 12400, 12500, { created: '2026-12-01 12:00:00.000Z' })
  const k1 = fahrt('fahrt0000000011', P('2026-12-01', 10, 0), 12400, 12510, { korrektur_von: ur.id, korrektur_grund: 'Tippfehler', created: '2026-12-02 12:00:00.000Z' })
  const k2 = fahrt('fahrt0000000012', P('2026-12-01', 10, 0), 12400, 12520, { korrektur_von: k1.id, korrektur_grund: 'nochmal', created: '2026-12-03 12:00:00.000Z' })
  const k3 = fahrt('fahrt0000000013', P('2026-12-01', 10, 0), 12400, 12530, { korrektur_von: ur.id, korrektur_grund: 'doppelt', created: '2026-12-04 12:00:00.000Z' })
  const nichtig = fahrt('fahrt0000000014', P('2026-12-01', 10, 0), 0, 0, { korrektur_von: ur.id, korrektur_grund: 'falsches Fahrzeug', nichtig: true, created: '2026-12-02 12:00:00.000Z' })
  const wf = (l: Partial<EdFahrt>[]) => { const w = wirksameFahrten(l); return [w.fahrten.map(f => [f.id, f.ur]), w.hinweise.map(h => [h.code, h.id])] }
  r.push(eq('Korrektur ersetzt die Urfahrt', wf([ur, k1]), [[[k1.id, ur.id]], []]))
  r.push(eq('Korrektur „nichtig“ hebt die Fahrt auf', wf([ur, nichtig]), [[], []]))
  r.push(eq('Korrektur der Korrektur zählt', wf([ur, k1, k2]), [[[k2.id, ur.id]], []]))
  r.push(eq('Zwei Korrekturen derselben Fahrt: die neueste gilt, mit Hinweis', wf([ur, k1, k3]), [[[k3.id, ur.id]], [['doppelte_korrektur', ur.id]]]))
  const x1 = fahrt('fahrt0000000021', P('2026-12-01', 10, 0), 1, 2, { korrektur_von: 'fahrt0000000022', korrektur_grund: 'x' })
  const x2 = fahrt('fahrt0000000022', P('2026-12-01', 10, 0), 1, 2, { korrektur_von: 'fahrt0000000021', korrektur_grund: 'x' })
  r.push(eq('Ein Kreis in den Korrekturen bricht ab', wf([ur, x1, x2]), [[[ur.id, ur.id]], [['kreis', x1.id], ['kreis', x2.id]]]))
  r.push(eq('Korrektur einer unbekannten Fahrt gilt selbst als Anfang', wf([k1]), [[[k1.id, k1.id]], []]))
  r.push(eq('km: eine Korrektur vergleicht nicht mit der Fahrt, die sie korrigiert', kmPruefen(wirksameFahrten([vorg, ur]).fahrten.filter(f => f.id !== vorg.id), { fahrzeug_id: HLF, art: 'uebung', beginn: ur.beginn, ende: ur.ende, km_beginn: 12300, km_ende: 12350, korrektur_von: ur.id }, FZ_HLF).ok, true))

  // bearbeitbar
  const abg = (h: number, m = 0) => pbZeit(JETZT - h * STUNDE - m * MINUTE)
  const meine = fahrt('fahrt0000000030', P('2026-12-04', 10, 0), 12400, 12500, { abgeschlossen_am: abg(23, 59) })
  const verw = { id: LENA, verwalten: true }
  const kraft = { id: MAX, verwalten: false }
  r.push(eq('bearbeitbar: 23 h 59 min nach dem Abschluss ja, nach 24 Stunden Korrektur', [bearbeitbar(meine, JETZT, kraft), bearbeitbar({ ...meine, abgeschlossen_am: abg(24) }, JETZT, kraft)], ['ja', 'korrektur']))
  r.push(eq('bearbeitbar: nach der Bestätigung nur noch Korrektur (Verwaltung), Ersteller nicht mehr', [bearbeitbar({ ...meine, bestaetigt_am: abg(1) }, JETZT, verw), bearbeitbar({ ...meine, bestaetigt_am: abg(1) }, JETZT, kraft)], ['korrektur', 'nein']))
  r.push(eq('bearbeitbar: fremde Fahrt nein, Verwaltung nur als Korrektur, laufende eigene ja', [
    bearbeitbar({ ...meine, eingetragen_von: ERIKA, fahrer_id: ERIKA }, JETZT, kraft), bearbeitbar({ ...meine, eingetragen_von: ERIKA, fahrer_id: ERIKA }, JETZT, verw),
    bearbeitbar({ ...meine, ende: '', abgeschlossen_am: '' }, JETZT, kraft), bearbeitbar({ ...meine, fahrer_id: MAX, eingetragen_von: ERIKA }, JETZT, kraft),
  ], ['nein', 'korrektur', 'ja', 'ja']))

  // Ketten (Durchsicht 10.12.2026): Nach der Bestätigung oder einer Korrektur der Verwaltung ändert nur noch die Verwaltung
  const urMax = fahrt('fahrt0000000060', P('2026-12-04', 8, 0), 12000, 12020, { eingetragen_von: MAX, fahrer_id: MAX, abgeschlossen_am: abg(30), bestaetigt_am: abg(28) })
  const kLena = fahrt('fahrt0000000061', P('2026-12-04', 8, 0), 12000, 12025, { korrektur_von: urMax.id, eingetragen_von: LENA, fahrer_id: MAX, abgeschlossen_am: abg(1) })
  const urOffen = { ...urMax, bestaetigt_am: '' }
  r.push(eq('Kette: Korrektur der Verwaltung an einer bestätigten Fahrt ändert der Fahrer nicht (auch nicht im Fenster)', [
    bearbeitbar(kLena, JETZT, kraft, [urMax]), darfKorrigieren(kLena, kraft, [urMax]), bearbeitbar(kLena, JETZT, verw, [urMax]), darfKorrigieren(kLena, verw, [urMax]),
    bearbeitbar(kLena, JETZT, kraft, [urOffen]), darfKorrigieren(kLena, kraft, [urOffen]), bearbeitbar(kLena, JETZT, kraft),
  ], ['nein', 'bestaetigt', 'ja', 'ja', 'nein', 'verwaltung', 'ja']))
  const kMax = fahrt('fahrt0000000062', P('2026-12-04', 8, 0), 12000, 12022, { korrektur_von: urMax.id, eingetragen_von: MAX, fahrer_id: MAX, abgeschlossen_am: abg(1) })
  r.push(eq('Kette: eigene Korrektur einer offenen Fahrt im Fenster ja; ist die Urfahrt bestätigt, nein', [bearbeitbar(kMax, JETZT, kraft, [urOffen]), bearbeitbar(kMax, JETZT, kraft, [urMax])], ['ja', 'nein']))

  // Fahrt prüfen, anlegen, ändern
  const fk = (fz: EdFahrzeug = FZ_HLF, wer = { id: MAX, name: 'Max Mustermann', verwalten: false }, wirksame: Partial<EdFahrt>[] = [vorg]) => ({ fahrzeug: fz, jetzt: JETZT, wer, wirksame: wirksameFahrten(wirksame).fahrten })
  const fgut = { fahrzeug_id: HLF, art: 'uebung', beginn: P('2026-12-05', 10, 0), ende: P('2026-12-05', 12, 0), km_beginn: 12500, km_ende: 12540, pumpe_minuten: 15 }
  const pf = (x: Record<string, unknown>, k = fk()) => { const p = pruefeFahrt({ ...fgut, ...x }, k); return p.ok ? 'ok' : (p as { grund: string }).grund }
  r.push(eq('Fahrt: gültig, Fahrer ohne Angabe ist man selbst', [pf({}), (pruefeFahrt(fgut, fk()) as { werte: { fahrer_id: string } }).werte.fahrer_id], ['ok', MAX]))
  r.push(eq('Fahrt: Pumpenlaufzeit nur bei Fahrzeugen mit Haken', [
    (pruefeFahrt(fgut, fk()) as { werte: { pumpe_minuten: number } }).werte.pumpe_minuten,
    (pruefeFahrt({ ...fgut, fahrzeug_id: MTW }, fk(FZ_MTW, undefined, [])) as { werte: { pumpe_minuten: number } }).werte.pumpe_minuten,
    pf({ pumpe_minuten: 1441 }), pf({ pumpe_minuten: 2.5 }),
  ], [15, 0, 'pumpe', 'pumpe']))
  r.push(eq('Fahrt: Zählerstand nur mit „Fahrzeuge verwalten“ und mit Grund', [
    pf({ art: 'zaehlerstand' }), pf({ art: 'zaehlerstand' }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true })),
    pf({ art: 'zaehlerstand', km_beginn: 500, km_hinweis: 'Tachotausch' }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true })),
  ], ['zaehlerstand', 'zaehlerstand_grund', 'ok']))
  r.push(eq('Fahrt: Einsatz nur und immer bei Art Einsatz', [pf({ art: 'einsatz' }), pf({ art: 'einsatz', einsatz_id: E1 }), (pruefeFahrt({ ...fgut, einsatz_id: E1 }, fk()) as { werte: { einsatz_id: string } }).werte.einsatz_id], ['einsatz', 'ok', '']))
  r.push(eq('Fahrt: Zeiten (Zukunft, Reihenfolge, 72 Stunden, 30 Tage ohne Verwaltung)', [
    pf({ beginn: P('2026-12-05', 15, 11), ende: '' }), pf({ ende: P('2026-12-05', 10, 0) }), pf({ beginn: P('2026-12-02', 9, 0), ende: P('2026-12-05', 9, 1), km_beginn: 12500, km_ende: 12600 }),
    pf({ beginn: P('2026-11-04', 10, 0), ende: P('2026-11-04', 11, 0), km_beginn: 12300, km_ende: 12350 }, fk(FZ_HLF, undefined, [])),
    pf({ beginn: P('2026-11-04', 10, 0), ende: P('2026-11-04', 11, 0), km_beginn: 12300, km_ende: 12350 }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true }, [])),
  ], ['zukunft', 'reihenfolge', 'dauer', 'nachtrag', 'ok']))
  r.push(eq('Fahrt: Tanken in den Grenzen, auf zwei Stellen', [pf({ getankt_liter: 1001 }), pf({ adblue_liter: -1 }), (pruefeFahrt({ ...fgut, getankt_liter: '45,678' }, fk()) as { werte: { getankt_liter: number } }).werte.getankt_liter], ['tanken', 'adblue', 45.68]))
  r.push(eq('Fahrt: archiviertes Fahrzeug nur für die Korrektur einer seiner Fahrten', [
    pf({ fahrzeug_id: ALT_FZ }, fk(FZ_ALT, undefined, [])),
    (() => { const p = pruefeFahrt({ ...fgut, fahrzeug_id: ALT_FZ, korrektur_von: 'fahrt0000000040', korrektur_grund: 'Tippfehler' }, { ...fk(FZ_ALT, undefined, []), ur: { id: 'fahrt0000000040', fahrzeug_id: ALT_FZ } }); return p.ok ? 'ok' : (p as { grund: string }).grund })(),
  ], ['fahrzeug_archiviert', 'ok']))
  r.push(eq('Fahrt: Korrektur braucht einen Grund, nur eine Korrektur hebt auf', [pf({ korrektur_von: ur.id }), pf({ nichtig: true }), pf({ korrektur_von: ur.id, korrektur_grund: 'Falsches Fahrzeug', nichtig: true, km_beginn: 0 })], ['korrektur_grund', 'nichtig', 'ok']))
  const nf = neueFahrt(fgut, { ...fk(), einsatzNummer: '', fahrerName: 'Max Mustermann' }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Neue Fahrt: abgeschlossen, Namen vom Server, nicht bestätigt', [nf.setzen.abgeschlossen_am, nf.setzen.fahrzeug_name, nf.setzen.fahrer_name, nf.setzen.eingetragen_von, nf.setzen.bestaetigt_am], [pbZeit(JETZT), 'HLF 20', 'Max Mustermann', MAX, '']))
  const nfLauf = neueFahrt({ ...fgut, ende: '', km_ende: 0 }, { ...fk(), fahrerName: 'Max Mustermann' }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Neue Fahrt: läuft noch → nicht abgeschlossen', nfLauf.setzen.abgeschlossen_am, ''))
  r.push(eq('Neue Fahrt bei Einsatz: Nummer kopiert', (neueFahrt({ ...fgut, art: 'einsatz', einsatz_id: E1 }, { ...fk(), einsatzNummer: ' 2612050017 ', fahrerName: 'Max' }) as { setzen: { einsatz_nummer: string } }).setzen.einsatz_nummer, '2612050017'))
  const urBest = { ...vorg, bestaetigt_am: abg(2), bestaetigt_von: LENA }
  r.push(eq('Korrektur: Ersteller nur solange nicht bestätigt, Verwaltung immer, fremde nie', [
    (neueFahrt({ ...fgut, beginn: vorg.beginn, ende: vorg.ende, km_beginn: 12400, km_ende: 12490, korrektur_von: vorg.id, korrektur_grund: 'Tippfehler' }, { ...fk(), ur: urBest }) as { grund: string }).grund,
    neueFahrt({ ...fgut, beginn: vorg.beginn, ende: vorg.ende, km_beginn: 12400, km_ende: 12490, korrektur_von: vorg.id, korrektur_grund: 'Tippfehler' }, { ...fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true }), ur: urBest }).ok,
    (neueFahrt({ ...fgut, beginn: vorg.beginn, ende: vorg.ende, km_beginn: 12400, km_ende: 12490, korrektur_von: vorg.id, korrektur_grund: 'Tippfehler' }, { ...fk(FZ_HLF, { id: ERIKA, name: 'Erika Mustermann', verwalten: false }), ur: vorg }) as { grund: string }).grund,
    (neueFahrt({ ...fgut, korrektur_von: 'fahrt0000000099', korrektur_grund: 'x y z' }, { ...fk(), ur: null }) as { grund: string }).grund,
  ], ['korrektur_recht', true, 'korrektur_recht', 'korrektur_von']))
  const lauf = { ...nfLauf.setzen, id: 'fahrt0000000050' } as unknown as EdFahrt
  const ende = aenderungFahrt(lauf, { ende: P('2026-12-05', 12, 0), km_ende: 12540 }, fk()) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Ändern: laufende eigene Fahrt beenden setzt abgeschlossen_am', [ende.ok, ende.setzen.abgeschlossen_am, ende.setzen.km_ende], [true, pbZeit(JETZT), 12540]))
  const fertig = { ...lauf, ...ende.setzen } as EdFahrt
  r.push(eq('Ändern: Bestätigen nur Verwaltung, nur fertige, ohne Änderungen', [
    (aenderungFahrt(fertig, { bestaetigen: true }, fk()) as { grund: string }).grund,
    (aenderungFahrt(lauf, { bestaetigen: true }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true })) as { grund: string }).grund,
    (aenderungFahrt(fertig, { bestaetigen: true, km_ende: 12541 }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true })) as { grund: string }).grund,
    (aenderungFahrt(fertig, { bestaetigen: true, km_ende: 12540, ende: fertig.ende }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true })) as { setzen: { bestaetigt_von: string } }).setzen.bestaetigt_von,
  ], ['bestaetigen_recht', 'laeuft', 'nur_bestaetigen', LENA]))
  r.push(eq('Ändern: nach Bestätigung oder 24 Stunden nur Korrektur, fremde Fahrt der Verwaltung nur Korrektur', [
    (aenderungFahrt({ ...fertig, bestaetigt_am: abg(1) }, { bemerkung: 'x' }, fk()) as { grund: string }).grund,
    (aenderungFahrt({ ...fertig, abgeschlossen_am: abg(24) }, { bemerkung: 'x' }, fk()) as { grund: string }).grund,
    (aenderungFahrt(fertig, { bemerkung: 'x' }, fk(FZ_HLF, { id: LENA, name: 'Lena Berger', verwalten: true })) as { grund: string }).grund,
    (aenderungFahrt(fertig, { bemerkung: 'x' }, fk(FZ_HLF, { id: ERIKA, name: 'Erika Mustermann', verwalten: false })) as { grund: string }).grund,
    (aenderungFahrt(fertig, { korrektur_von: ur.id }, fk()) as { grund: string }).grund,
  ], ['abgeschlossen', 'abgeschlossen', 'nur_korrektur', 'nicht_eigen', 'unveraenderlich']))
  r.push(eq('Fahrten werden nie gelöscht', fahrtLoeschen().ok, false))
  const wirk = wirksameFahrten([vorg, nachf, zs, ur, k1]).fahrten
  r.push(eq('Letzter Stand: neueste Fahrt, Zählerstand gilt, vor einem Zeitpunkt', [letzterStand(wirk, HLF)?.km, letzterStand(wirk, HLF, B('2026-12-02', 9, 30))?.km, letzterStand(wirk, MTW)], [12700, 500, null]))
  const fj = fahrtenJahr(wirk, 2026, HLF)
  r.push(eq('Fahrten eines Jahres: Summen je Art, Zählerstand zählt nicht', [fj.fahrten.length, fj.jeArt.uebung, fj.gesamt.km], [4, { anzahl: 3, km: 310, minuten: 360 }, 310]))

  // ── Fahrzeuge ──────────────────────────────────────────────────────────────────────────────────
  const fzk = (x: Record<string, unknown> = {}) => ({ alt: null, jetzt: JETZT, andere: [FZ_HLF, FZ_MTW, FZ_ALT], lagerOrte: { lagerort0000001: 'Gerätehaus Nord' }, ...x })
  const pz = (e: Record<string, unknown>, k = fzk()) => { const p = pruefeFahrzeug(e, k); return p.ok ? 'ok' : (p as { grund: string }).grund }
  r.push(eq('Fahrzeug: Name Pflicht, höchstens 40, eindeutig unter den nicht archivierten', [
    pz({ name: '', art: 'lf' }), pz({ name: 'x'.repeat(41), art: 'lf' }), pz({ name: 'hlf-20', art: 'hlf' }), pz({ name: 'LF 8', art: 'lf' }),
    pz({ name: 'HLF 20', art: 'hlf' }, fzk({ alt: FZ_HLF })), pz({ name: 'HLF 20', art: 'hlf', archiviert: '2026-12-05 10:00:00.000Z' }),
  ], ['name', 'name_lang', 'name_doppelt', 'ok', 'ok', 'ok']))
  const fz1 = pruefeFahrzeug({ name: ' TLF  3000 ', art: 'tlf', kennzeichen: 'm-ab 1234', funkrufname: 'Florian Musterstadt 23/1', lager_ort_id: 'lagerort0000001', pumpe: true, reihenfolge: 3 }, fzk()) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Fahrzeug: gesäubert, Lager-Ort mit Namen vom Server', [fz1.setzen.name, fz1.setzen.kennzeichen, fz1.setzen.lager_ort_name, fz1.setzen.pumpe, fz1.setzen.ohne_km, fz1.setzen.archiviert], ['TLF 3000', 'M-AB 1234', 'Gerätehaus Nord', true, false, '']))
  r.push(eq('Fahrzeug: Art, Lager-Ort, Reihenfolge, Kennzeichen geprüft; ohne Lager-Sammlung leer', [
    pz({ name: 'X', art: 'panzer' }), pz({ name: 'X', art: 'lf', lager_ort_id: 'lagerort0000002' }), pz({ name: 'X', art: 'lf', reihenfolge: 1000 }),
    pz({ name: 'X', art: 'lf', kennzeichen: 'M-AB 1234 EXTRA LANG' }), (pruefeFahrzeug({ name: 'X', art: 'lf', lager_ort_id: 'lagerort0000002' }, fzk({ lagerOrte: null })) as { setzen: { lager_ort_id: string } }).setzen.lager_ort_id,
  ], ['art', 'lager_ort', 'reihenfolge', 'kennzeichen', '']))
  const arch = pruefeFahrzeug({ archiviert: '1999-01-01 00:00:00.000Z' }, fzk({ alt: FZ_MTW })) as { setzen: { archiviert: string; name: string } }
  r.push(eq('Fahrzeug: Archivieren mit dem Zeitpunkt des Servers, ein schon archiviertes behält seinen, leer holt zurück', [
    arch.setzen.archiviert, arch.setzen.name, (pruefeFahrzeug({ archiviert: pbZeit(JETZT) }, fzk({ alt: FZ_ALT })) as { setzen: { archiviert: string } }).setzen.archiviert,
    (pruefeFahrzeug({ archiviert: '' }, fzk({ alt: FZ_ALT })) as { setzen: { archiviert: string } }).setzen.archiviert,
  ], [pbZeit(JETZT), 'MTW', '2026-01-01 00:00:00.000Z', '']))
  r.push(eq('Fahrzeug: Löschen nur ohne Verweise', [fahrzeugLoeschen({ fahrten: 0, anwesenheit: 0, maengel: 0 }).ok, fahrzeugLoeschen({ maengel: 1 }).ok], [true, false]))
  const mg = [
    { id: 'mangel000000001', fahrzeug_id: HLF, beschreibung: 'Blaulicht defekt', schwere: 'eingeschraenkt', status: 'offen' },
    { id: 'mangel000000002', fahrzeug_id: MTW, beschreibung: 'Bremse', schwere: 'nicht_einsatzbereit', status: 'in_arbeit' },
    { id: 'mangel000000003', fahrzeug_id: ANH, beschreibung: 'Reifen', schwere: 'nicht_einsatzbereit', status: 'behoben' },
  ]
  r.push(eq('Fahrzeug: Lage nach offenen Mängeln (nur Anzeige)', [fahrzeugLage(HLF, mg).lage, fahrzeugLage(MTW, mg).lage, fahrzeugLage(ANH, mg).lage, fahrzeugZahlen([FZ_HLF, FZ_MTW, FZ_ANH, FZ_ALT], mg)],
    ['mangel', 'nicht_einsatzbereit', 'einsatzbereit', { einsatzbereit: 1, mangel: 1, nicht_einsatzbereit: 1 }]))
  r.push(eq('Namen vergleichen und Kennzeichen säubern', [namensSchluessel('HLF 20'), namensSchluessel('hlf-20'), kennzeichenSauber(' m–ab  12 '), zahl('12 500'), zahl('1,5'), zahl('x')], ['hlf20', 'hlf20', 'M AB 12', 12500, 1.5, NaN]))

  // ── Mängel ─────────────────────────────────────────────────────────────────────────────────────
  const mw = { id: MAX, name: 'Max Mustermann', verwalten: false }
  const vw = { id: LENA, name: 'Lena Berger', verwalten: true }
  const nm = neuMangel({ beschreibung: ' Blaulicht hinten links defekt ', schwere: 'eingeschraenkt', fahrt_id: vorg.id }, { fahrzeug: FZ_HLF, fahrt: vorg, jetzt: JETZT, wer: mw }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Mangel melden: offen, Meldende und Fahrzeugname vom Server, Verlauf', [nm.setzen.status, nm.setzen.gemeldet_von, nm.setzen.fahrzeug_name, nm.setzen.beschreibung, (nm.setzen.verlauf as unknown[]).length], ['offen', MAX, 'HLF 20', 'Blaulicht hinten links defekt', 1]))
  const nmf = (e: Record<string, unknown>, k: Record<string, unknown> = {}) => { const p = neuMangel({ beschreibung: 'Reifen platt', schwere: 'gering', ...e }, { fahrzeug: FZ_HLF, fahrt: null, jetzt: JETZT, wer: mw, ...k }); return p.ok ? 'ok' : (p as { grund: string }).grund }
  r.push(eq('Mangel melden: Prüfungen', [
    nmf({ beschreibung: 'ab' }), nmf({ schwere: 'egal' }), nmf({ status: 'behoben' }), nmf({ fahrt_id: vorg.id }), nmf({ fahrt_id: vorg.id }, { fahrt: { ...vorg, fahrzeug_id: MTW } }),
    nmf({}, { fahrzeug: FZ_ALT }), nmf({}, { fahrzeug: null }), nmf({ beschreibung: 'x'.repeat(1001) }),
  ], ['beschreibung', 'schwere', 'status', 'fahrt', 'fahrt', 'fahrzeug_archiviert', 'fahrzeug', 'beschreibung_lang']))
  const mOffen = { ...nm.setzen, id: 'mangel000000009' } as never
  const am1 = aenderungMangel(mOffen, { status: 'behoben', notiz: 'Birne getauscht' }, { jetzt: JETZT, wer: vw }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Mangel bearbeiten: behoben setzt erledigt_am und Verlauf', [am1.setzen.status, am1.setzen.erledigt_am, am1.setzen.bearbeitet_von, am1.setzen.notiz, (am1.setzen.verlauf as unknown[]).length], ['behoben', pbZeit(JETZT), LENA, 'Birne getauscht', 2]))
  const am2 = aenderungMangel({ ...(mOffen as object), ...am1.setzen } as never, { status: 'offen' }, { jetzt: JETZT, wer: vw }) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Mangel bearbeiten: zurück auf offen leert erledigt_am', [am2.setzen.status, am2.setzen.erledigt_am], ['offen', '']))
  const am3 = aenderungMangel(mOffen, { schwere: 'nicht_einsatzbereit' }, { jetzt: JETZT, wer: vw }) as { ok: true; setzen: { verlauf: { schwere?: string; schwere_vorher?: string }[] } }
  r.push(eq('Mangel bearbeiten: Schwere ändern mit Eintrag im Verlauf', [am3.setzen.verlauf[1].schwere, am3.setzen.verlauf[1].schwere_vorher], ['nicht_einsatzbereit', 'eingeschraenkt']))
  r.push(eq('Mangel bearbeiten: nur Verwaltung, Beschreibung und Fahrzeug bleiben, nie löschen', [
    (aenderungMangel(mOffen, { status: 'behoben' }, { jetzt: JETZT, wer: mw }) as { grund: string }).grund,
    (aenderungMangel(mOffen, { beschreibung: 'anders' }, { jetzt: JETZT, wer: vw }) as { grund: string }).grund,
    (aenderungMangel(mOffen, { fahrzeug_id: MTW }, { jetzt: JETZT, wer: vw }) as { grund: string }).grund, mangelLoeschen().ok,
  ], ['recht', 'unveraenderlich', 'unveraenderlich', false]))

  // ── Bericht ────────────────────────────────────────────────────────────────────────────────────
  const bk = (x: Record<string, unknown> = {}) => ({ alt: null, einsatzDa: true, schonEiner: false, jetzt: JETZT, wer: { id: LENA, name: 'Lena Berger' }, ...x })
  const pb = (e: Record<string, unknown>, k = bk()) => { const p = pruefeBericht(e, k); return p.ok ? 'ok' : (p as { grund: string }).grund }
  const b1 = pruefeBericht({ einsatz_id: E1, strasse: ' Musterweg ', hausnummer: '5', plz: '86150', ort: 'Musterstadt', lage: ' Rauch aus Fenster \r\n2. OG ', breite: 48.37, laenge: 10.89 }, bk()) as unknown as { ok: true; setzen: Record<string, unknown> }
  r.push(eq('Bericht: gesäubert, Bearbeitende vom Server', [b1.setzen.strasse, b1.setzen.lage, b1.setzen.bearbeitet_von, b1.setzen.adresse_alt, b1.setzen.ausgerueckt_am], ['Musterweg', 'Rauch aus Fenster \n2. OG', LENA, '', '']))
  r.push(eq('Bericht: Einsatz der Organisation, nur einer je Einsatz, Einsatz bleibt', [
    pb({ einsatz_id: E1 }, bk({ einsatzDa: false })), pb({ einsatz_id: E1 }, bk({ schonEiner: true })), pb({ einsatz_id: 'x' }),
    pb({ einsatz_id: E2 }, bk({ alt: { id: 'bericht00000001', einsatz_id: E1 } })), pb({ einsatz_id: E1, lage: 'neu' }, bk({ alt: { id: 'bericht00000001', einsatz_id: E1 } })),
  ], ['einsatz', 'schon_einer', 'einsatz', 'unveraenderlich', 'ok']))
  r.push(eq('Bericht: Längen, Koordinaten, Zeiten', [
    pb({ einsatz_id: E1, plz: '12345678901' }), pb({ einsatz_id: E1, lage: 'x'.repeat(4001) }), pb({ einsatz_id: E1, breite: 48.1 }), pb({ einsatz_id: E1, breite: 91, laenge: 10 }),
    pb({ einsatz_id: E1, eingetroffen_am: P('2026-12-05', 14, 15) }), pb({ einsatz_id: E1, eingetroffen_am: P('2026-12-05', 16, 0) }), pb({ einsatz_id: E1, eingetroffen_am: 'bald' }),
  ], ['plz', 'lage', 'koordinaten', 'koordinaten', 'ok', 'eingetroffen_am', 'eingetroffen_am']))
  const altBericht = { id: 'bericht00000001', einsatz_id: E1, adresse_alt: 'Musterweg 5, 86150 Musterstadt' }
  r.push(eq('Bericht: frühere Adresse lässt sich nur leeren, nie setzen', [
    pb({ adresse_alt: '' }, bk({ alt: altBericht })), pb({ adresse_alt: 'Neuer Text' }, bk({ alt: altBericht })), pb({ einsatz_id: E1, adresse_alt: 'Neuer Text' }),
    (pruefeBericht({ lage: 'x' }, bk({ alt: altBericht })) as { setzen: { adresse_alt: string } }).setzen.adresse_alt,
  ], ['ok', 'adresse_alt', 'adresse_alt', 'Musterweg 5, 86150 Musterstadt']))
  r.push(eq('Bericht: Einsatzort zum Anzeigen und Text für die Karte (nur Straße, Nummer, PLZ, Ort)', [
    ortsText({ strasse: 'Musterweg', hausnummer: '5', plz: '86150', ort: 'Musterstadt', ortsteil: 'Nord', objekt: 'Schule' }), ortsText({ adresse_alt: 'Musterweg 5' }),
    kartenSuche({ strasse: 'Musterweg', hausnummer: '5', plz: '86150', ort: 'Musterstadt', objekt: 'Schule', lage: 'x' }), kartenSuche({ strasse: 'Musterweg' }), kartenSuche(null),
  ], [{ zeile: 'Musterweg 5, 86150 Musterstadt (Nord)', zusatz: 'Schule' }, { zeile: 'Musterweg 5', zusatz: '' }, 'Musterweg 5, 86150 Musterstadt', '', '']))

  // ── Einsatz ────────────────────────────────────────────────────────────────────────────────────
  const kurz = einsatzKurz({ ...EINSATZ, keyword: 'B 3 Musterweg 5, 86150 Musterstadt', adresse: 'Musterweg 5', interne_vermerke: 'geheim', ende_am: P('2026-12-05', 16, 0) } as never)
  r.push(eq('Einsatz für Einsatzkräfte: nur Kennung, Nummer, Stichwort gesäubert, Beginn, Ende, Status', kurz,
    { id: E1, nummer: '2612050017', stichwort: '', beginn: P('2026-12-05', 14, 3), ende: P('2026-12-05', 16, 0), status: 'aktiv' }))
  r.push(eq('Einsatz: Beginn aus Alarmzeit, Datum oder reinem Tag', [beginnText(EINSATZ), beginnText(EINSATZ_TAG), beginnText({ datum: '2026-12-04' }), beginnText({ datum: 'kaputt' }), beginnText(null)],
    [P('2026-12-05', 14, 3), '2026-12-04 12:00:00.000Z', '2026-12-04 12:00:00.000Z', '', '']))
  r.push(eq('Einsatz: Zeitfenster der Route (1 bis 90 Tage, sonst 30)', [routeTage('7'), routeTage('0'), routeTage('91'), routeTage('abc'), routeTage(undefined), routeTage(' 90 ')], [7, 30, 30, 30, 30, 90]))
  r.push(eq('Einsatz: im Fenster', [imFenster(EINSATZ, JETZT, 30), imFenster(EINSATZ_ALT, JETZT, 30), imFenster(EINSATZ_ALT, JETZT, 40), imFenster({ datum: '' }, JETZT, 30)], [true, false, true, false]))
  r.push(eq('Einsatz löschen: gesperrt, solange Einsatzzeiten oder Fahrten daran hängen', [einsatzLoeschen({ anwesenheit: 0, fahrten: 0 }).ok, einsatzLoeschen({ anwesenheit: 1 }).ok, einsatzLoeschen({ fahrten: 2 }).ok], [true, false, false]))

  r.push(eq('Einsatz löschen: Einsatzzeiten und Fahrten mit eigener Meldung', [(einsatzLoeschen({ anwesenheit: 1, fahrten: 1 }) as { fehler: string }).fehler.includes('Einsatzzeiten'), (einsatzLoeschen({ fahrten: 1 }) as { fehler: string }).fehler.includes('Korrektur')], [true, true]))
  r.push(eq('Einsatz: Alarm um 12:00 UTC bleibt in der Kopie ein genauer Zeitpunkt', [
    beginnText({ alarm_am: '2026-12-05 12:00:00.000Z' }), einsatzBeginn({ datum: beginnText({ alarm_am: '2026-12-05 12:00:00.000Z' }) }), einsatzBeginn({ datum: '2026-12-05 12:00:00.000Z' }).nurTag,
  ], ['2026-12-05 12:00:00.001Z', { ms: Date.UTC(2026, 11, 5, 12), nurTag: false }, true]))
  r.push(eq('Filter über Einsätze (einsatz_id.…, …_via_…) erkannt, einfache Filter nicht', [
    nenntEinsatzPfad('einsatz_id.adresse ~ "M%"'), nenntEinsatzPfad('einsatz_personen_via_user_id.einsatz_id = "x"'), nenntEinsatzPfad('-EINSATZ_ID.keyword'),
    nenntEinsatzPfad('einsatz_id = "einsatz00000001" && user_id = "x"'), nenntEinsatzPfad(''),
  ], [true, true, true, false, false]))

  // ── Rechte ─────────────────────────────────────────────────────────────────────────────────────
  const u = (x: Partial<User>) => ({ id: MAX, email: 'probe@example.invalid', name: 'Max Mustermann', ...x }) as User
  r.push(eq('Rechte: Einsatzkraft mit Grundrecht trägt ein, sieht keinen Bericht', [darfEintragen(u({ permissions: { dashboard: true } }), JETZT), darfFuehrung(u({ permissions: { dashboard: true } }), JETZT), darfBericht(u({ permissions: { dashboard: true } }), JETZT)], [true, false, false]))
  r.push(eq('Rechte: Einsätze verwalten – Leitung, Recht (auch befristet), Supervisor', [
    darfFuehrung(u({ role: 'admin' }), JETZT), darfFuehrung(u({ permissions: { einsaetze: true } }), JETZT), darfFuehrung(u({ supervisor: true }), JETZT),
    darfFuehrung(u({ temp_permissions: { einsaetze: { until: '2026-12-06 00:00:00.000Z' } } }), JETZT), darfFuehrung(u({ temp_permissions: { einsaetze: { until: '2026-12-01 00:00:00.000Z' } } }), JETZT),
    darfFuehrung(u({ temp_permissions: { einsaetze: { until: '2026-12-06T00:00:00.000Z' } } }), JETZT), darfBericht(u({ permissions: { einsaetze: true } }), JETZT),
  ], [true, true, true, true, false, false, true]))
  r.push(eq('Rechte: Fahrzeuge verwalten – Leitung immer, eigenes Recht; „Einsätze verwalten“ allein nicht', [
    darfFahrzeugeVerwalten(u({ role: 'admin' }), JETZT), darfFahrzeugeVerwalten(u({ permissions: { fahrzeuge_verwalten: true } }), JETZT), darfFahrzeugeVerwalten(u({ permissions: { einsaetze: true } }), JETZT),
  ], [true, true, false]))
  r.push(eq('Rechte: Teilnehmende, gesperrte und abgelaufene Konten nie', [
    rechteVon(u({ role: 'teilnehmer', permissions: { dashboard: true, einsaetze: true } }), JETZT).aktiv, darfEintragen(u({ disabled: true, permissions: { dashboard: true } }), JETZT),
    darfFuehrung(u({ role: 'admin', expires_at: '2026-12-01 00:00:00.000Z' }), JETZT), darfFuehrung(u({ role: 'admin', expires_at: '2026-12-31 00:00:00.000Z' }), JETZT), rechteVon(null, JETZT).aktiv,
  ], [false, false, false, true, false]))
  r.push(eq('Rechte: Leitung ohne Grundrecht trägt nicht ein (wie die API-Regel)', darfEintragen(u({ role: 'admin', permissions: {} }), JETZT), false))

  // ── Zeit ───────────────────────────────────────────────────────────────────────────────────────
  r.push(eq('Zeit: Einsatzbeginn aus Alarmzeit, nur Tag → Tagesbeginn deutscher Zeit', [einsatzBeginn(EINSATZ), einsatzBeginn(EINSATZ_TAG), einsatzBeginn({ datum: '2026-07-01' }), einsatzBeginn({})],
    [{ ms: B('2026-12-05', 14, 3), nurTag: false }, { ms: B('2026-12-04', 0), nurTag: true }, { ms: B('2026-07-01', 0), nurTag: true }, { ms: null, nurTag: false }]))
  r.push(eq('Zeit: auf 5 Minuten gerundet', [aufFuenfMinuten(B('2026-12-05', 14, 3)), aufFuenfMinuten(B('2026-12-05', 14, 2))], [B('2026-12-05', 14, 5), B('2026-12-05', 14, 0)]))
  r.push(eq('Zeit: Vorbelegung „Ich war dabei“', [vorbelegung(EINSATZ, JETZT + 2 * MINUTE), vorbelegung(EINSATZ_ALT, JETZT), vorbelegung(EINSATZ_TAG, JETZT), vorbelegung({ alarm_am: P('2026-12-05', 16, 0) }, JETZT)], [
    { von: P('2026-12-05', 14, 3), bis: P('2026-12-05', 15, 0) }, { von: P('2026-11-01', 10, 0), bis: P('2026-11-01', 12, 0) },
    { von: P('2026-12-05', 15, 0), bis: '' }, { von: P('2026-12-05', 16, 0), bis: '' },
  ]))
  r.push(eq('Zeit: Feld hin und zurück verschiebt nichts (jede Zeitzone)', [
    eingabeAlsPb(fuerEingabe(P('2026-12-05', 14, 3))), eingabeAlsPb(fuerEingabe(P('2026-07-01', 2, 30))), eingabeAlsPb(''), eingabeAlsPb('2026-02-30T10:00'),
    eingabeAlsPb(fuerEingabe('2026-12-05 13:03:27.000Z'), '2026-12-05 13:03:27.000Z'),
  ], [P('2026-12-05', 14, 3), P('2026-07-01', 2, 30), '', null, '2026-12-05 13:03:27.000Z']))
  r.push(eq('Zeit: Tag hat 24 Stunden in Ruhe, Rechnung unabhängig vom Gerät', [B('2026-12-06', 0) - B('2026-12-05', 0), B('2026-03-30', 0) - B('2026-03-29', 0)], [TAG, TAG - STUNDE]))
  return r
}
