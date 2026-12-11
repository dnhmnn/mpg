// Fälle für den Gleichlauf zwischen src/lib/einsatzdoku/*.ts und pb_hooks/einsatzdoku-regeln.js: jede Prüfung,
// die der Hook braucht, mit denselben Eingaben durch beide (einsatzdokuGleichlauf.test.ts). Alle Eingaben sind
// JSON (keine Funktionen, kein NaN), damit dieselben Fälle auch in der JSVM von PocketBase laufen können.
// Erfundene Daten (Feuerwehr Musterstadt), wie im Selbsttest.

import { befristetGueltig, rechteVon } from '../einsatzdoku/rechte'
import { stichwortKurz, wirktPersoenlich } from '../einsatzdoku/alarmtext'
import {
  aenderungAnwesenheit, anwesenheitPruefungVerborgen, anwesenheitWerte, besatzungZuruecksetzen, fuehrerFenster, nenntAnwesenheitPruefung, fuehrungsFunktion, imFuehrerFenster, loeschenAnwesenheit, neuAnwesenheit, neuBesatzung,
  pruefeEintrag, ueberschneidet, werteGleich,
} from '../einsatzdoku/anwesenheit'
import { pruefeBericht } from '../einsatzdoku/bericht'
import {
  beginnText, einsatzEingabe, einsatzFahrzeugeKurz, einsatzFahrzeugeLesen, einsatzKurz, einsatzLoeschen, fensterAb, genauText, herkunftGueltig, imFenster, istProbe,
  merkerLesen, nenntEinsatzPfad, routeTage,
} from '../einsatzdoku/einsatz'
import { einstellungenAusDatensatz, einstellungenFuerAnsicht, einstellungenPruefen, entfernungM, geofencePruefen } from '../einsatzdoku/einstellungen'
import {
  alarmAdresse, alarmLesen, alarmNummerSchluessel, alarmPlan, alarmZeit, probeNummerAus, bremse, bremseErstatten, fahrzeugeZuordnen, fahrzeugSchluessel, fahrzeugTexte, fe2Vorlage, fe2Wert, nenntAdresse,
  schluesselFormat,
} from '../einsatzdoku/alarm'
import { fahrzeugLoeschen, pruefeFahrzeug } from '../einsatzdoku/fahrzeuge'
import {
  aenderungFahrt, bearbeitbar, darfKorrigieren, entwurfNachfuehren, fahrtAbgeschlossen, fahrtEntwurf, fahrtLoeschbar, fahrtLoeschen, fahrtPersonVerborgen, herausnehmenPruefen,
  istEntwurf, ketteSperre, kmPruefen, neueFahrt, nenntFahrtPerson, pruefeFahrt, wirksameFahrten,
} from '../einsatzdoku/kilometer'
import { aenderungMangel, mangelErledigt, mangelLoeschen, neuMangel } from '../einsatzdoku/maengel'
import type { EdFahrt } from '../einsatzdoku/typen'
import {
  ALT_FZ, ANNA, B, E1, E2, E_ALT, EINSATZ, EINSATZ_ALT, EINSATZ_TAG, ERIKA, FAHRZEUGE, FUEHRUNG, FZ_ALT, FZ_ANH, FZ_HLF, FZ_MTW, HLF, JETZT, KRAFT,
  LENA, MAX, MTW, P, eintrag, fahrt,
} from '../einsatzdoku/selbsttest'
import {
  einzeilig, hat, kennungOk, kennzeichenSauber, mehrzeilig, namensSchluessel, nummerSauber, tausender, txt, wahr, zahl,
} from '../einsatzdoku/text'
import { berlinTeile, berlinZuUtc, einsatzBeginn, pbZeit, STUNDE, tagesbeginnBerlin, zeitMs } from '../einsatzdoku/zeit'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fn = (...a: any[]) => unknown

/** Die Zwillinge der App, unter dem Namen, den sie in pb_hooks/einsatzdoku-regeln.js tragen */
export const APP: Record<string, Fn> = {
  txt, einzeilig, mehrzeilig, zahl, wahr, namensSchluessel, nummerSauber, kennzeichenSauber, kennungOk, hat, tausender,
  zeitMs, pbZeit, berlinTeile, berlinZuUtc, tagesbeginnBerlin, einsatzBeginn,
  befristetGueltig, rechteAus: rechteVon, wirktPersoenlich, stichwortKurz,
  genauText, beginnText, einsatzKurz, routeTage, fensterAb, imFenster, herkunftGueltig, einsatzLoeschen, nenntEinsatzPfad,
  nenntFahrtPerson, fahrtPersonVerborgen,
  anwesenheitWerte, werteGleich, ueberschneidet, pruefeEintrag, neuAnwesenheit, aenderungAnwesenheit, loeschenAnwesenheit,
  wirksameFahrten, kmPruefen, fahrtAbgeschlossen, ketteSperre, bearbeitbar, darfKorrigieren, pruefeFahrt, neueFahrt, aenderungFahrt, fahrtLoeschen,
  pruefeFahrzeug, fahrzeugLoeschen, mangelErledigt, neuMangel, aenderungMangel, mangelLoeschen, pruefeBericht,
  // Paket 2 (Owner 10.12.2026)
  istProbe, einsatzFahrzeugeLesen, einsatzFahrzeugeKurz, merkerLesen, einsatzEingabe, fuehrungsFunktion, neuBesatzung, fuehrerFenster, imFuehrerFenster, besatzungZuruecksetzen,
  nenntAnwesenheitPruefung, anwesenheitPruefungVerborgen,
  einstellungenAusDatensatz, einstellungenFuerAnsicht, einstellungenPruefen, entfernungM, geofencePruefen,
  fahrzeugSchluessel, fe2Wert, fahrzeugTexte, alarmZeit, alarmLesen, fahrzeugeZuordnen, alarmNummerSchluessel, probeNummerAus, alarmPlan, nenntAdresse, alarmAdresse,
  schluesselFormat, fe2Vorlage, bremse, bremseErstatten,
  istEntwurf, fahrtEntwurf, entwurfNachfuehren, herausnehmenPruefen, fahrtLoeschbar,
}

export type Fall = [string, unknown[]]

const kreuz = <A, C>(as: A[], cs: C[]): [A, C][] => as.flatMap(a => cs.map(c => [a, c] as [A, C]))

/** Alle Fälle (Name der Funktion, Argumente) */
export function gleichlaufFaelle(): Fall[] {
  const f: Fall[] = []
  const add = (name: string, ...args: unknown[]) => f.push([name, args])

  // ── Text ──
  const texte: unknown[] = ['', '  a  b ', 'Zeile 1\r\nZeile 2 ', 'HLF 20/1', 'hlf-20', '  m–ab  12 ', '12 500', '1,5', '-3', 'x', 'true', 'false', 12, 0, -7.5, true, false, null, {}, [], 'Ä ö ü ß']
  for (const t of texte) {
    for (const n of ['txt', 'einzeilig', 'mehrzeilig', 'zahl', 'wahr', 'namensSchluessel', 'nummerSauber', 'kennzeichenSauber']) add(n, t)
  }
  add('nummerSauber', 'x'.repeat(80))
  for (const k of ['lenaberger00001', 'LENABERGER00001', 'kurz', '', 'lenaberger000012']) { add('kennungOk', k); add('kennungOk', k, true) }
  for (const [o, feld] of [[{ a: 1 }, 'a'], [{ a: null }, 'a'], [{}, 'a'], [null, 'a'], ['text', 'length']] as [unknown, string][]) add('hat', o, feld)
  for (const n of [0, 7, 999, 1000, 12500, 1234567, -2000, 9999999]) add('tausender', n)

  // ── Zeit ──
  for (const z of ['2026-12-05 14:03:00.000Z', '2026-12-05T14:03:00Z', '2026-12-05', '2026-12-05 14:03', '2026-02-30 10:00:00Z', '2026-12-05T15:03:00+01:00', '2026-12-05T25:00:00Z', 'kaputt', '', null, 5]) add('zeitMs', z)
  for (const ms of [JETZT, B('2026-03-29', 1, 59), B('2026-03-29', 3, 0), B('2026-10-25', 2, 30), B('2025-12-31', 23, 30), 0]) {
    add('pbZeit', ms); add('berlinTeile', ms); add('tagesbeginnBerlin', ms)
  }
  for (const ms of [B('2026-12-05', 13, 0), B('2026-07-05', 14, 0), B('2026-12-05', 13, 0) + 1, JETZT, 0]) add('genauText', ms)
  for (const [tag, min] of [['2026-12-05', 843], ['2026-03-29', 150], ['2026-10-25', 150], ['2026-07-01', 0], ['kaputt', 0]] as [string, number][]) add('berlinZuUtc', tag, min)
  for (const e of [EINSATZ, EINSATZ_TAG, EINSATZ_ALT, { datum: '2026-07-01' }, { datum: '2026-07-01 10:15:00.000Z' }, { alarm_am: 'kaputt', datum: '2026-07-01' }, {}, null,
    { alarm_am: '2026-12-05 12:00:00.000Z', datum: '2026-12-05 12:00:00.000Z' }, { datum: '2026-12-05 12:00:00.001Z' }, { datum: '2026-12-05 12:00:00.002Z' }]) {
    add('einsatzBeginn', e); add('beginnText', e); add('imFenster', e, JETZT, 30); add('einsatzKurz', e)
  }

  // ── Rechte ──
  const konten: unknown[] = [
    null, {}, { id: MAX, permissions: { dashboard: true } }, { id: MAX, permissions: '{"dashboard":true,"einsaetze":true}' },
    { id: LENA, role: 'admin', permissions: {} }, { id: LENA, supervisor: true }, { id: MAX, role: 'teilnehmer', permissions: { dashboard: true } },
    { id: MAX, disabled: true, permissions: { dashboard: true } }, { id: MAX, expires_at: '2026-12-01 00:00:00.000Z', permissions: { dashboard: true } },
    { id: MAX, expires_at: '2027-01-01 00:00:00.000Z', permissions: { dashboard: true } }, { id: MAX, expires_at: 'kaputt', permissions: { dashboard: true } },
    { id: MAX, temp_permissions: { einsaetze: { until: '2026-12-06 00:00:00.000Z' }, dashboard: { until: '2026-12-06 00:00:00.000Z' } } },
    { id: MAX, temp_permissions: { einsaetze: { until: '2026-12-01 00:00:00.000Z' } } }, { id: MAX, temp_permissions: { fahrzeuge_verwalten: { until: '2026-12-06T00:00:00.000Z' } } },
    { id: MAX, temp_permissions: '{"fahrzeuge_verwalten":{"until":"2026-12-06 00:00:00.000Z"}}' }, { id: MAX, permissions: { fahrzeuge_verwalten: true, einsaetze: false } },
  ]
  for (const k of konten) add('rechteAus', k, JETZT)
  for (const b of [{ until: '2026-12-06 00:00:00.000Z' }, { until: '2026-12-06T00:00:00Z' }, { until: '2026-12-01 00:00:00.000Z' }, '{"until":"2026-12-06 00:00:00.000Z"}', null, 'x']) add('befristetGueltig', b, JETZT)

  // ── Stichwort ──
  for (const s of [
    'B 3 Wohnungsbrand', 'B3 Wohnungsbrand', '#B1710#Brand#Gebäude', '#R1101#RD#Notfall', 'THL 1 - Musterweg 3, Musterdorf',
    'Brand Wohnhaus Musterstraße 12, 86150 Musterstadt, Mitteiler Max Mustermann', 'THL Musterweg 3', 'B 3 Wohnung 86150', 'Patient: x',
    'B 1 info@example.org', 'B 1 https://example.org', 'THL 2 Verkehrsunfall mehrere Fahrzeuge eingeklemmte Person auslaufende Betriebsstoffe Gefahrgut',
    'Ölspur Marktplatz 3', 'Brand 48.1234', '  RD  1  ', '', null, 'x'.repeat(30000), 'Unfall auf der B 12', 'BMA Schule',
    'Hilfeleistung Hauptstr 12 Musterstadt', 'RD 2 Patientin Erika Musterfrau 84 J', 'THL 1 Person in Wohnung, Fam. Mustermann',
    'B2 Kaminbrand bei Mustermann', 'Hilflose Frau in Wohnung', 'THL 1 Ölspur B 12', 'Lindenhof 4a Brand', 'RD 1 Sturz, 84-jährig',
    'eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn', 'Herr Beispiel gestürzt', 'THL 1 Tür öffnen',
  ]) { add('stichwortKurz', s); add('wirktPersoenlich', s) }
  for (const t of ['einsatz_id.adresse ~ "M%"', 'einsatz_id . adresse', 'EINSATZ_ID.keyword', 'einsatz_personen_via_user_id.einsatz_id = "x"',
    'einsaetze_via_x.adresse', 'einsatz_id = "einsatz00000001" && user_id = "x"', '-einsatz_id.adresse', 'created', '', null, 5]) add('nenntEinsatzPfad', t)
  for (const t of ['fahrer_id = "maxmustermann01"', 'FAHRER_NAME ~ "M%"', '-eingetragen_von_name', 'bestaetigt_am = ""', 'organization_id = "x" && beginn >= "2026"',
    'korrektur_von != ""', 'bemerkung~"x"', 'xfahrer_id = 1', 'km_hinweis', '', null]) add('nenntFahrtPerson', t)
  const einsatzFahrt = { art: 'einsatz', einsatz_id: E1, fahrer_id: MAX, eingetragen_von: ERIKA }
  for (const fahrtX of [einsatzFahrt, { ...einsatzFahrt, art: 'uebung', einsatz_id: '' }, { ...einsatzFahrt, art: 'uebung' }, {}, null]) {
    for (const konto of [null, { superuser: true }, { id: MAX, rechte: {} }, { id: ERIKA, rechte: {} }, { id: ANNA, rechte: {} }, { id: ANNA, rechte: { fuehrung: true } },
      { id: ANNA, rechte: { fahrzeugeVerwalten: true } }, { id: '', rechte: {} }]) add('fahrtPersonVerborgen', fahrtX, konto)
  }

  // ── Einsatz ──
  for (const t of ['7', '0', '1', '90', '91', 'abc', '', null, ' 30 ', 15]) add('routeTage', t)
  add('fensterAb', JETZT, 30)
  for (const h of ['hand', 'alarmtext', 'doku', 'alamos', 'fe2', 'sonst', '', null]) add('herkunftGueltig', h)
  for (const z of [{ anwesenheit: 0, fahrten: 0 }, { anwesenheit: 1 }, { fahrten: '2' }, { anwesenheit: 1, fahrten: 1 }, {}, null]) add('einsatzLoeschen', z)

  // ── Anwesenheit ──
  const gut = { funktion: 'truppmann', fahrzeug_id: HLF, von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55) }
  const varianten: Record<string, unknown>[] = [
    {}, { user_id: ERIKA }, { user_id: 'x' }, { funktion: 'held' }, { atemschutz: false, atemschutz_minuten: 30 }, { atemschutz: true, atemschutz_minuten: 25 },
    { atemschutz: true, atemschutz_minuten: 12.5 }, { atemschutz: 'true', atemschutz_minuten: '50' }, { atemschutz: true, atemschutz_minuten: 51 }, { atemschutz: true, atemschutz_minuten: 601 },
    { fahrzeug_id: '' }, { fahrzeug_id: '', ohne_fahrzeug: 'nachgerueckt' }, { fahrzeug_id: 'HLF 20' }, { fahrzeug_id: MTW }, { fahrzeug_id: ALT_FZ }, { ohne_fahrzeug: 'geraetehaus' },
    { von: '' }, { bis: 'gestern' }, { bis: P('2026-12-05', 14, 5) }, { von: P('2026-12-04', 14, 54), bis: P('2026-12-05', 14, 55) },
    { bis: P('2026-12-05', 15, 10) }, { bis: P('2026-12-05', 15, 11) }, { von: P('2026-12-05', 8, 3) }, { von: P('2026-12-05', 8, 2) },
    { von: P('2026-12-05', 13, 0), bis: P('2026-12-05', 14, 3) }, { von: P('2026-12-03', 18, 0), bis: P('2026-12-03', 23, 0) }, { von: P('2026-12-04', 6, 0), bis: P('2026-12-04', 7, 0) },
    { von: P('2026-11-01', 10, 0), bis: P('2026-11-01', 12, 0) }, { bemerkung: 'x'.repeat(301) }, { bemerkung: ' Hinweis \r\n zweite Zeile ' },
    { status: 'bestaetigt' }, { status: 'korrigiert' }, { status: 'offen', user_id: LENA }, { status: 'bestaetigt', user_id: LENA }, { status: 'bestaetigt', user_id: ERIKA },
    { id: 'anwesend0000001' },
  ]
  const da = eintrag({ id: 'anwesend0000001', status: 'offen', von: P('2026-12-05', 14, 30), bis: P('2026-12-05', 15, 0) })
  const listen: unknown[][] = [[], [da], [{ ...da, status: 'abgelehnt' }], [{ ...da, einsatz_id: E2 }], [{ ...da, user_id: ERIKA }]]
  const wers = [KRAFT, FUEHRUNG, { id: ERIKA, name: 'Erika Mustermann', fuehrung: false }]
  const einsaetze = [EINSATZ, EINSATZ_TAG, EINSATZ_ALT, null]
  for (const v of varianten) {
    for (const [wer, einsatz] of kreuz(wers, einsaetze)) {
      add('pruefeEintrag', { ...gut, ...v }, einsatz, JETZT, { id: wer.id, fuehrung: wer.fuehrung })
      add('neuAnwesenheit', { ...gut, ...v }, { einsatz, jetzt: JETZT, wer, fahrzeuge: FAHRZEUGE, personName: 'Max Mustermann' })
    }
    for (const l of listen) add('pruefeEintrag', { ...gut, ...v }, EINSATZ, JETZT, { id: MAX, fuehrung: false }, l)
  }
  add('neuAnwesenheit', gut, { einsatz: EINSATZ, jetzt: JETZT, wer: FUEHRUNG, fahrzeuge: FAHRZEUGE, ausProtokoll: true, personName: 'Erika Mustermann' })
  add('neuAnwesenheit', { ...gut, user_id: ERIKA }, { einsatz: EINSATZ, jetzt: JETZT, wer: FUEHRUNG, fahrzeuge: FAHRZEUGE, ausProtokoll: true, personName: 'Erika Mustermann' })
  add('neuAnwesenheit', gut, { einsatz: EINSATZ, jetzt: JETZT, wer: KRAFT, fahrzeuge: null })
  add('neuAnwesenheit', gut, { einsatz: { ...EINSATZ, keyword: 'B 3 Musterweg 5, 86150 Musterstadt', unit: ' 2612 0500 17 ' }, jetzt: JETZT, wer: KRAFT, fahrzeuge: FAHRZEUGE, personName: '' })
  add('neuAnwesenheit', gut, { einsatz: EINSATZ, jetzt: JETZT, wer: KRAFT, fahrzeuge: FAHRZEUGE, andere: [da] })

  for (const x of [eintrag(), eintrag({ atemschutz: true, atemschutz_minuten: 20 }), eintrag({ fahrzeug_id: '', ohne_fahrzeug: 'geraetehaus' }), { ...gut, von: 'kaputt' }, null, {}]) {
    add('anwesenheitWerte', x)
    add('werteGleich', x, eintrag())
  }
  add('werteGleich', eintrag(), { ...eintrag(), von: '2026-12-05T13:05:00Z' })
  for (const l of listen) add('ueberschneidet', { user_id: MAX, einsatz_id: E1, von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55) }, l)
  add('ueberschneidet', { id: da.id, user_id: MAX, einsatz_id: E1, von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55) }, [da])
  add('ueberschneidet', { user_id: MAX, einsatz_id: '', von: P('2026-12-05', 14, 5), bis: P('2026-12-05', 14, 55) }, [{ ...da, einsatz_id: E2 }])

  // ändern
  const n1 = neuAnwesenheit(gut, { einsatz: EINSATZ, jetzt: JETZT, wer: KRAFT, fahrzeuge: FAHRZEUGE, personName: 'Max Mustermann' }) as unknown as { setzen: Record<string, unknown> }
  const offen = { ...n1.setzen, id: 'anwesend0000002', organization_id: 'orgmusterstadt1' }
  const bestaetigt = { ...offen, status: 'bestaetigt', geprueft_von: LENA, verlauf: [{ am: pbZeit(JETZT - STUNDE), wer_id: LENA, wer_name: 'Lena Berger', status: 'bestaetigt', selbst: false }] }
  const korrigiert = { ...offen, status: 'korrigiert', bis: P('2026-12-05', 14, 40), geprueft_von: LENA, verlauf: JSON.stringify([{ am: pbZeit(JETZT - STUNDE), wer_id: LENA, wer_name: 'Lena Berger', status: 'korrigiert' }]) }
  const abgelehnt = { ...offen, status: 'abgelehnt', pruef_grund: 'Nicht dabei.' }
  const eigenLena = { ...offen, user_id: LENA, user_name: 'Lena Berger', eingetragen_von: LENA }
  const fuehrungAngelegt = { ...offen, quelle: 'fuehrung', eingetragen_von: LENA, angabe: JSON.stringify(n1.setzen.angabe) }
  const alteDaten = [offen, bestaetigt, korrigiert, abgelehnt, eigenLena, fuehrungAngelegt, { ...offen, fahrzeug_id: ALT_FZ, fahrzeug_name: 'LF 8', angabe: { ...(n1.setzen.angabe as object), fahrzeug_id: ALT_FZ, fahrzeug_name: 'LF 8' } }]
  const aenderungen: Record<string, unknown>[] = [
    {}, { bis: P('2026-12-05', 14, 45), funktion: 'maschinist' }, { status: 'bestaetigt' }, { status: 'bestaetigt', user_id: MAX }, { status: 'bestaetigt', bis: P('2026-12-05', 14, 40) },
    { status: 'korrigiert', bis: P('2026-12-05', 14, 40), pruef_grund: 'Ende laut Lagemeldung' }, { status: 'abgelehnt' }, { status: 'abgelehnt', pruef_grund: 'Nicht im Einsatz.' },
    { status: 'abgelehnt', pruef_grund: 'Nicht dabei.' }, { status: 'abgelehnt', pruef_grund: 'x'.repeat(301) }, { status: 'abgelehnt', pruef_grund: 'Zu lang', bis: P('2026-12-05', 14, 30) },
    { status: 'offen' }, { status: 'offen', bis: P('2026-12-05', 14, 30) }, { status: 'offen', bemerkung: 'neu' }, { status: 'unsinn' }, { einsatz_id: E2 }, { user_id: ERIKA },
    { organization_id: 'andere00000001' }, { fahrzeug_id: MTW }, { fahrzeug_id: ALT_FZ }, { fahrzeug_id: 'fahrzeugneu0001' }, { status: 'bestaetigt', bis: P('2026-12-06', 14, 0) },
    { bemerkung: 'x' }, { status: 'bestaetigt', pruef_grund: 'x'.repeat(301) },
  ]
  for (const alt of alteDaten) {
    for (const [e, wer] of kreuz(aenderungen, wers)) {
      add('aenderungAnwesenheit', alt, e, { einsatz: EINSATZ, jetzt: JETZT, wer, fahrzeuge: FAHRZEUGE, andere: [] })
    }
    add('aenderungAnwesenheit', alt, { status: 'bestaetigt' }, { einsatz: EINSATZ, jetzt: JETZT, wer: FUEHRUNG, fahrzeuge: FAHRZEUGE, andere: [da] })
    add('aenderungAnwesenheit', alt, { bemerkung: 'spät' }, { einsatz: EINSATZ, jetzt: JETZT + 40 * 24 * STUNDE, wer: KRAFT, fahrzeuge: FAHRZEUGE, andere: [] })
    for (const wer of [KRAFT, FUEHRUNG, { id: ERIKA, fuehrung: false }, null]) add('loeschenAnwesenheit', alt, wer)
  }
  const vollerVerlauf = { ...bestaetigt, verlauf: Array.from({ length: 50 }, (_, i) => ({ am: pbZeit(JETZT - (60 - i) * STUNDE), wer_id: LENA, wer_name: 'Lena Berger', status: i % 2 ? 'offen' : 'bestaetigt' })) }
  add('aenderungAnwesenheit', vollerVerlauf, { status: 'abgelehnt', pruef_grund: 'Doppelt eingetragen.' }, { einsatz: EINSATZ, jetzt: JETZT, wer: FUEHRUNG, fahrzeuge: FAHRZEUGE })

  // ── Fahrtenbuch ──
  const vorg = fahrt('fahrt0000000001', P('2026-12-01', 10, 0), 12400, 12500)
  const nachf = fahrt('fahrt0000000003', P('2026-12-03', 10, 0), 12600, 12700)
  const zs = fahrt('fahrt0000000004', P('2026-12-02', 9, 0), 500, 500, { art: 'zaehlerstand', km_hinweis: 'Tachotausch' })
  const ur = fahrt('fahrt0000000010', P('2026-12-01', 10, 0), 12400, 12500, { created: '2026-12-01 12:00:00.000Z' })
  const k1 = fahrt('fahrt0000000011', P('2026-12-01', 10, 0), 12400, 12510, { korrektur_von: ur.id, korrektur_grund: 'Tippfehler', created: '2026-12-02 12:00:00.000Z' })
  const k2 = fahrt('fahrt0000000012', P('2026-12-01', 10, 0), 12400, 12520, { korrektur_von: k1.id, korrektur_grund: 'nochmal', created: '2026-12-03 12:00:00.000Z' })
  const k3 = fahrt('fahrt0000000013', P('2026-12-01', 10, 0), 12400, 12530, { korrektur_von: ur.id, korrektur_grund: 'doppelt', created: '2026-12-04 12:00:00.000Z' })
  const nichtig = fahrt('fahrt0000000014', P('2026-12-01', 10, 0), 0, 0, { korrektur_von: ur.id, korrektur_grund: 'falsches Fahrzeug', nichtig: true, created: '2026-12-02 12:00:00.000Z' })
  const x1 = fahrt('fahrt0000000021', P('2026-12-01', 10, 0), 1, 2, { korrektur_von: 'fahrt0000000022' })
  const x2 = fahrt('fahrt0000000022', P('2026-12-01', 10, 0), 1, 2, { korrektur_von: 'fahrt0000000021' })
  const mtwFahrt = fahrt('fahrt0000000030', P('2026-12-02', 10, 0), 50000, 50100, { fahrzeug_id: MTW })
  for (const l of [[], [ur], [ur, k1], [ur, nichtig], [ur, k1, k2], [ur, k1, k3], [ur, x1, x2], [k1], [vorg, nachf, zs, ur, k1, mtwFahrt], [vorg, vorg], [null, {}, { id: '' }]]) add('wirksameFahrten', l)
  const wirk = (l: unknown[]) => wirksameFahrten(l as never).fahrten
  const kmNeu: Record<string, unknown>[] = [
    { beginn: P('2026-12-02', 10, 0), km_beginn: 12500, km_ende: 12490 }, { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12480, km_ende: 12490 },
    { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12480, km_ende: 12490, km_hinweis: 'verschrieben' },
    { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500, km_ende: 12600 }, { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500, km_ende: 12650 },
    { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500, km_ende: 12650, km_hinweis: 'geprüft' }, { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12530, km_ende: 12540 },
    { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-04', 10, 0), km_beginn: 12500, km_ende: 14501 }, { beginn: P('2026-12-02', 10, 0), km_beginn: 0 },
    { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500 }, { beginn: P('2026-12-02', 10, 0), km_beginn: 12500.5 }, { beginn: P('2026-12-02', 10, 0), km_beginn: 12500 },
    { beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 520, km_ende: 600 }, { beginn: P('2026-12-01', 20, 0), ende: P('2026-12-01', 21, 0), km_beginn: 12500, km_ende: 12550 },
    { art: 'zaehlerstand', beginn: P('2026-12-02', 10, 0), km_beginn: 100 }, { nichtig: true }, { beginn: 'kaputt', km_beginn: 1, km_ende: 2 },
    { beginn: ur.beginn, ende: ur.ende, km_beginn: 12300, km_ende: 12350, korrektur_von: ur.id }, { id: vorg.id, beginn: vorg.beginn, ende: vorg.ende, km_beginn: 12300, km_ende: 12350 },
  ]
  for (const [neu, liste] of kreuz(kmNeu, [[vorg], [vorg, nachf], [vorg, zs], [vorg, ur, k1], []])) {
    for (const fz of [FZ_HLF, FZ_ANH, null]) add('kmPruefen', wirk(liste), { fahrzeug_id: HLF, art: 'uebung', ...neu }, fz)
  }
  for (const [x, fz] of kreuz([vorg, { ...vorg, ende: '' }, { ...vorg, km_ende: 0 }, { ...vorg, nichtig: true }, {}], [FZ_HLF, FZ_ANH, null])) add('fahrtAbgeschlossen', x, fz)
  const abg = (h: number, m = 0) => pbZeit(JETZT - h * STUNDE - m * 60000)
  const meine = fahrt('fahrt0000000040', P('2026-12-04', 10, 0), 12400, 12500, { abgeschlossen_am: abg(23, 59) })
  const verw = { id: LENA, verwalten: true }
  const kraft = { id: MAX, verwalten: false }
  const fremd = { id: ERIKA, verwalten: false }
  for (const x of [meine, { ...meine, abgeschlossen_am: abg(24) }, { ...meine, bestaetigt_am: abg(1) }, { ...meine, eingetragen_von: ERIKA, fahrer_id: ERIKA }, { ...meine, ende: '', abgeschlossen_am: '' }, { ...meine, nichtig: true }, { ...meine, fahrer_id: ERIKA }]) {
    for (const w of [kraft, verw, fremd]) { add('bearbeitbar', x, JETZT, w); add('darfKorrigieren', x, w) }
  }
  // Ketten (Durchsicht 10.12.2026): Max fährt, Lena bestätigt, Lena korrigiert; Max korrigiert selbst, Lena bestätigt
  const urMax = fahrt('fahrt0000000060', P('2026-12-04', 8, 0), 12000, 12020, { eingetragen_von: MAX, fahrer_id: MAX, abgeschlossen_am: abg(30), bestaetigt_am: abg(28) })
  const kLena = fahrt('fahrt0000000061', P('2026-12-04', 8, 0), 12000, 12025, { korrektur_von: urMax.id, eingetragen_von: LENA, fahrer_id: MAX, abgeschlossen_am: abg(1) })
  const urOffen = { ...urMax, bestaetigt_am: '' }
  const kMax = fahrt('fahrt0000000062', P('2026-12-04', 8, 0), 12000, 12022, { korrektur_von: urMax.id, eingetragen_von: MAX, fahrer_id: MAX, abgeschlossen_am: abg(1) })
  const kAnna = fahrt('fahrt0000000063', P('2026-12-04', 8, 0), 12000, 12022, { korrektur_von: urMax.id, eingetragen_von: ANNA, fahrer_id: MAX, abgeschlossen_am: abg(1) })
  const ketten: [Partial<EdFahrt>, Partial<EdFahrt>[]][] = [
    [kLena, [urMax]], [kLena, [urOffen]], [kMax, [urOffen]], [{ ...kMax, bestaetigt_am: abg(0, 30) }, [urOffen]], [kMax, [urMax]], [kAnna, [urOffen]],
    [kAnna, [{ ...urOffen, eingetragen_von: ANNA }]], [urOffen, []], [kMax, []], [kMax, [null as never]],
  ]
  for (const [x, vg] of ketten) {
    for (const w of [kraft, verw, fremd, { id: ANNA, verwalten: false }]) {
      add('ketteSperre', x, vg, w); add('bearbeitbar', x, JETZT, w, vg); add('darfKorrigieren', x, w, vg)
    }
  }
  add('ketteSperre', null, null, kraft)

  const fgut = { fahrzeug_id: HLF, art: 'uebung', beginn: P('2026-12-05', 10, 0), ende: P('2026-12-05', 12, 0), km_beginn: 12500, km_ende: 12540, pumpe_minuten: 15 }
  const fahrtVarianten: Record<string, unknown>[] = [
    {}, { pumpe_minuten: 1441 }, { pumpe_minuten: 2.5 }, { fahrzeug_id: MTW }, { art: 'zaehlerstand' }, { art: 'zaehlerstand', km_beginn: 500, km_hinweis: 'Tachotausch' },
    { art: 'einsatz' }, { art: 'einsatz', einsatz_id: E1 }, { einsatz_id: E1 }, { art: 'flug' }, { zweck: 'x'.repeat(121) }, { zweck: '  Übung  Gruppe 2 ' }, { fahrer_id: 'x' }, { fahrer_id: ERIKA },
    { beginn: P('2026-12-05', 15, 11), ende: '' }, { ende: P('2026-12-05', 10, 0) }, { ende: 'kaputt' }, { beginn: '' },
    { beginn: P('2026-12-02', 9, 0), ende: P('2026-12-05', 9, 1), km_beginn: 12500, km_ende: 12600 }, { beginn: P('2026-11-04', 10, 0), ende: P('2026-11-04', 11, 0), km_beginn: 12300, km_ende: 12350 },
    { getankt_liter: 1001 }, { adblue_liter: -1 }, { getankt_liter: '45,678', adblue_liter: '10' }, { korrektur_von: ur.id }, { korrektur_von: 'X' }, { nichtig: true },
    { korrektur_von: ur.id, korrektur_grund: 'Falsches Fahrzeug', nichtig: true, km_beginn: 0 }, { korrektur_von: vorg.id, korrektur_grund: 'Tippfehler', beginn: vorg.beginn, ende: vorg.ende, km_beginn: 12400, km_ende: 12490 },
    { korrektur_grund: 'x'.repeat(201), korrektur_von: ur.id }, { bemerkung: 'x'.repeat(501) }, { km_hinweis: 'x'.repeat(201) }, { km_beginn: 12480, km_ende: 12500 },
    { km_beginn: 12480, km_ende: 12500, km_hinweis: 'verschrieben' }, { ende: '', km_ende: 0 }, { fahrzeug_id: ALT_FZ },
  ]
  const fahrzeugListe = [FZ_HLF, FZ_MTW, FZ_ANH, FZ_ALT, null]
  const wersFahrt = [{ id: MAX, name: 'Max Mustermann', verwalten: false }, { id: LENA, name: 'Lena Berger', verwalten: true }]
  for (const v of fahrtVarianten) {
    for (const [fz, wer] of kreuz(fahrzeugListe, wersFahrt)) {
      add('pruefeFahrt', { ...fgut, ...v }, { fahrzeug: fz, jetzt: JETZT, wer, wirksame: wirk([vorg]) })
      add('neueFahrt', { ...fgut, ...v }, { fahrzeug: fz, jetzt: JETZT, wer, wirksame: wirk([vorg, nachf]), ur: v.korrektur_von === vorg.id ? vorg : v.korrektur_von === ur.id ? ur : null, einsatzNummer: ' 2612050017 ', fahrerName: 'Max Mustermann' })
    }
  }
  add('pruefeFahrt', { ...fgut, fahrzeug_id: ALT_FZ, korrektur_von: 'fahrt0000000040', korrektur_grund: 'Tippfehler' }, { fahrzeug: FZ_ALT, jetzt: JETZT, wer: wersFahrt[0], wirksame: [], ur: { id: 'fahrt0000000040', fahrzeug_id: ALT_FZ } })
  add('neueFahrt', { ...fgut, korrektur_von: vorg.id, korrektur_grund: 'Tippfehler' }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), ur: { ...vorg, bestaetigt_am: abg(2) } })
  add('neueFahrt', { ...fgut, korrektur_von: vorg.id, korrektur_grund: 'Tippfehler' }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: { id: ERIKA, name: 'Erika', verwalten: false }, wirksame: wirk([vorg]), ur: vorg })
  // Korrektur einer Kette: nur das letzte Glied, keine Korrektur über ein bestätigtes oder von der Verwaltung stammendes Glied
  const kWerte = { ...fgut, beginn: urMax.beginn, ende: urMax.ende, km_beginn: 12000, km_ende: 12030, korrektur_grund: 'Tippfehler' }
  for (const [ziel, vg, korrigiert] of [[kLena, [urMax], false], [kMax, [urOffen], false], [kMax, [urOffen], true], [urOffen, [], true], [kAnna, [urOffen], false]] as [Partial<EdFahrt>, Partial<EdFahrt>[], boolean][]) {
    for (const wer of [...wersFahrt, { id: ANNA, name: 'Anna Beispiel', verwalten: false }]) {
      add('neueFahrt', { ...kWerte, korrektur_von: ziel.id }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer, wirksame: wirk([vorg]), ur: ziel, urVorgaenger: vg, urKorrigiert: korrigiert })
      add('aenderungFahrt', ziel, { km_ende: 12030 }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer, wirksame: wirk([vorg]), vorgaenger: vg, korrigiert })
      add('aenderungFahrt', ziel, { bestaetigen: true }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer, wirksame: wirk([vorg]), vorgaenger: vg, korrigiert })
    }
  }

  const nf = neueFahrt({ ...fgut, ende: '', km_ende: 0 }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), fahrerName: 'Max Mustermann' }) as unknown as { setzen: Record<string, unknown> }
  const lauf = { ...nf.setzen, id: 'fahrt0000000050', organization_id: 'orgmusterstadt1' }
  const fertig = { ...lauf, ende: P('2026-12-05', 12, 0), km_ende: 12540, abgeschlossen_am: pbZeit(JETZT - STUNDE) }
  const alteFahrten = [lauf, fertig, { ...fertig, bestaetigt_am: abg(1) }, { ...fertig, abgeschlossen_am: abg(24) }, { ...fertig, eingetragen_von: ERIKA, fahrer_id: ERIKA }, { ...fertig, art: 'einsatz', einsatz_id: E1, einsatz_nummer: '2612050017' }]
  const fahrtAenderungen: Record<string, unknown>[] = [
    {}, { ende: P('2026-12-05', 12, 0), km_ende: 12540 }, { bemerkung: 'x' }, { bestaetigen: true }, { bestaetigen: 'true', km_ende: 12541 }, { bestaetigen: true, km_ende: 12540, ende: fertig.ende },
    { korrektur_von: ur.id }, { organization_id: 'andere00000001' }, { art: 'zaehlerstand' }, { fahrer_id: ERIKA }, { art: 'einsatz', einsatz_id: E2 }, { beginn: P('2026-10-01', 10, 0) },
    { km_beginn: 12480 }, { km_beginn: 12480, km_hinweis: 'verschrieben' },
  ]
  for (const alt of alteFahrten) {
    for (const [e, wer] of kreuz(fahrtAenderungen, wersFahrt)) {
      add('aenderungFahrt', alt, e, { fahrzeug: FZ_HLF, jetzt: JETZT, wer, wirksame: wirk([vorg]) })
    }
    add('aenderungFahrt', alt, { fahrer_id: ERIKA }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), fahrerName: 'Erika Mustermann', einsatzNummer: '2612050018' })
    add('aenderungFahrt', alt, { bemerkung: 'x' }, { fahrzeug: FZ_ANH, jetzt: JETZT, wer: wersFahrt[0], wirksame: [] })
  }
  add('fahrtLoeschen')

  // ── Fahrzeuge ──
  const fzk = (x: Record<string, unknown>) => ({ alt: null, jetzt: JETZT, andere: [FZ_HLF, FZ_MTW, FZ_ALT], lagerOrte: { lagerort0000001: 'Gerätehaus Nord' }, ...x })
  const fzVarianten: Record<string, unknown>[] = [
    { name: '', art: 'lf' }, { name: 'x'.repeat(41), art: 'lf' }, { name: 'hlf-20', art: 'hlf' }, { name: 'LF 8', art: 'lf' }, { name: 'HLF 20', art: 'hlf', archiviert: pbZeit(JETZT) },
    { name: ' TLF  3000 ', art: 'tlf', kennzeichen: 'm-ab 1234', funkrufname: 'Florian Musterstadt 23/1', lager_ort_id: 'lagerort0000001', pumpe: true, reihenfolge: 3 },
    { name: 'X', art: 'panzer' }, { name: 'X', art: 'lf', lager_ort_id: 'lagerort0000002' }, { name: 'X', art: 'lf', reihenfolge: 1000 }, { name: 'X', art: 'lf', reihenfolge: '7' },
    { name: 'X', art: 'lf', kennzeichen: 'M-AB 1234 EXTRA LANG' }, { name: 'X', art: 'lf', funkrufname: 'x'.repeat(61) }, { name: 'X', art: 'lf', standort: 'x'.repeat(121) },
    { name: 'X', art: 'lf', bemerkung: 'x'.repeat(301) }, { name: 'X', art: 'anhaenger', ohne_km: 'true' }, { archiviert: '' }, { archiviert: 'false' }, { archiviert: '1999-01-01 00:00:00.000Z' }, {},
    { lager_ort_id: 'lagerort0000009' }, { name: 'HLF 20' },
  ]
  const altFz = [null, FZ_HLF, FZ_MTW, FZ_ALT, { ...FZ_MTW, lager_ort_id: 'lagerort0000009', lager_ort_name: 'Alter Ort' }]
  for (const [e, alt] of kreuz(fzVarianten, altFz)) {
    add('pruefeFahrzeug', e, fzk({ alt }))
    add('pruefeFahrzeug', e, fzk({ alt, lagerOrte: null }))
  }
  for (const z of [{ fahrten: 0, anwesenheit: 0, maengel: 0 }, { maengel: 1 }, { fahrten: 3 }, null]) add('fahrzeugLoeschen', z)

  // ── Mängel ──
  const mw = { id: MAX, name: 'Max Mustermann', verwalten: false }
  const vw = { id: LENA, name: 'Lena Berger', verwalten: true }
  const mangelNeu: Record<string, unknown>[] = [
    { beschreibung: ' Blaulicht hinten links defekt ', schwere: 'eingeschraenkt', fahrt_id: vorg.id }, { beschreibung: 'ab', schwere: 'gering' }, { beschreibung: 'Reifen', schwere: 'egal' },
    { beschreibung: 'Reifen', schwere: 'gering', status: 'behoben' }, { beschreibung: 'Reifen', schwere: 'gering', status: 'offen' }, { beschreibung: 'Reifen', schwere: 'gering', fahrt_id: 'X' },
    { beschreibung: 'x'.repeat(1001), schwere: 'gering' }, { beschreibung: 'Reifen', schwere: 'nicht_einsatzbereit' },
  ]
  for (const [e, ctx] of kreuz(mangelNeu, [
    { fahrzeug: FZ_HLF, fahrt: vorg }, { fahrzeug: FZ_HLF, fahrt: null }, { fahrzeug: FZ_HLF, fahrt: { ...vorg, fahrzeug_id: MTW } }, { fahrzeug: FZ_ALT, fahrt: null }, { fahrzeug: null, fahrt: null },
  ])) add('neuMangel', e, { ...ctx, jetzt: JETZT, wer: mw })
  const nm = neuMangel(mangelNeu[0], { fahrzeug: FZ_HLF, fahrt: vorg, jetzt: JETZT, wer: mw }) as unknown as { setzen: Record<string, unknown> }
  const mOffen: Record<string, unknown> = { ...nm.setzen, id: 'mangel000000009' }
  const mBehoben = { ...mOffen, status: 'behoben', erledigt_am: abg(5) }
  const mAlt = { ...mOffen, schwere: 'egal', status: 'egal', verlauf: 'kaputt' }
  const mStale = { ...mOffen, status: 'in_arbeit', erledigt_am: abg(5) }
  for (const [alt, e] of kreuz([mOffen, mBehoben, mAlt, mStale], [
    {}, { status: 'behoben', notiz: 'Birne getauscht' }, { status: 'kein_mangel' }, { status: 'offen' }, { status: 'in_arbeit' }, { schwere: 'nicht_einsatzbereit' }, { schwere: 'quatsch' },
    { status: 'quatsch' }, { notiz: 'x'.repeat(1001) }, { notiz: ' nur Notiz ' }, { beschreibung: 'anders' }, { beschreibung: mOffen.beschreibung }, { fahrzeug_id: MTW }, { gemeldet_von: ANNA },
  ] as Record<string, unknown>[])) {
    add('aenderungMangel', alt, e, { jetzt: JETZT, wer: vw })
    add('aenderungMangel', alt, e, { jetzt: JETZT, wer: mw })
  }
  for (const s of ['offen', 'in_arbeit', 'behoben', 'kein_mangel', '', null]) add('mangelErledigt', s)
  add('mangelLoeschen')

  // ── Bericht ──
  const bk = (x: Record<string, unknown>) => ({ alt: null, einsatzDa: true, schonEiner: false, jetzt: JETZT, wer: { id: LENA, name: 'Lena Berger' }, ...x })
  const altBericht = { id: 'bericht00000001', einsatz_id: E1, adresse_alt: 'Musterweg 5, 86150 Musterstadt', strasse: 'Alt', breite: 48.1, laenge: 10.9 }
  const berichtVarianten: Record<string, unknown>[] = [
    { einsatz_id: E1, strasse: ' Musterweg ', hausnummer: '5', plz: '86150', ort: 'Musterstadt', lage: ' Rauch aus Fenster \r\n2. OG ', breite: 48.37, laenge: 10.89 },
    { einsatz_id: 'x' }, { einsatz_id: E2 }, { einsatz_id: E1, plz: '12345678901' }, { einsatz_id: E1, lage: 'x'.repeat(4001) }, { einsatz_id: E1, massnahmen: 'x'.repeat(4001) },
    { einsatz_id: E1, breite: 48.1 }, { einsatz_id: E1, breite: 91, laenge: 10 }, { einsatz_id: E1, breite: '48,5', laenge: '10,5' }, { einsatz_id: E1, breite: 'Nord', laenge: 1 },
    { einsatz_id: E1, eingetroffen_am: P('2026-12-05', 14, 15) }, { einsatz_id: E1, eingetroffen_am: P('2026-12-05', 16, 0) }, { einsatz_id: E1, ausgerueckt_am: 'bald' },
    { adresse_alt: '' }, { adresse_alt: 'Neuer Text' }, { einsatz_id: E1, adresse_alt: 'Neuer Text' }, { lage: 'x' }, {}, { einsatz_id: E1, strasse: 'x'.repeat(121) }, { einsatz_id: E1, objekt: 'Schule', ort_zusatz: 'Turnhalle' },
  ]
  for (const [e, k] of kreuz(berichtVarianten, [bk({}), bk({ einsatzDa: false }), bk({ schonEiner: true }), bk({ alt: altBericht }), bk({ alt: { ...altBericht, adresse_alt: '' } })])) add('pruefeBericht', e, k)

  // ── Paket 2 (Owner 10.12.2026): Einstellungen, Standortprüfung, Gruppenführer, Alarm-Eingang, Entwürfe, Probe ──
  const PROBE = { ...EINSATZ, id: 'einsatzprobe001', unit: 'PROBE-20261205-1403-K7Q', herkunft: 'probe' }
  for (const h of ['probe', 'Probe']) add('herkunftGueltig', h)
  for (const e of [EINSATZ, PROBE, { herkunft: 'fe2' }, null, 'probe', { herkunft: 'probe ' }]) add('istProbe', e)
  const fzAmEinsatz: unknown[] = [
    null, '', '[]', 'kaputt', '{"id":"x"}', [], [{ id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1', quelle: 'alarm' }, { id: HLF, name: 'doppelt' }],
    [{ id: '', text: ' Florian  Musterstadt 44/1 ', quelle: 'alarm' }, { text: 'florian-musterstadt 44/1' }, { id: 'X', name: 'falsch' }, null, 'HLF', [1]],
    JSON.stringify([{ id: MTW, name: 'x'.repeat(50), funkrufname: 'y'.repeat(70), quelle: 'quatsch' }]), Array.from({ length: 35 }, (_, i) => ({ id: '', text: 'Fahrzeug ' + i })),
  ]
  for (const x of fzAmEinsatz) { add('einsatzFahrzeugeLesen', x); add('einsatzFahrzeugeKurz', x); add('einsatzKurz', { ...EINSATZ, einsatz_fahrzeuge: x }) }
  add('einsatzKurz', PROBE)
  for (const x of [null, '', '[]', [HLF, HLF, 'x', MTW], JSON.stringify([MTW]), 'kaputt', Array.from({ length: 120 }, (_, i) => 'fahrzeug' + String(i).padStart(7, '0'))]) add('merkerLesen', x)
  const karteFz = { [HLF]: { name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }, [MTW]: { name: 'MTW', funkrufname: '' }, [ALT_FZ]: { name: 'LF 8', archiviert: '2026-01-01 00:00:00.000Z' } }
  const altEinsatz = { ...EINSATZ, herkunft: 'fe2', fahrt_merker: [MTW], einsatz_fahrzeuge: [{ id: ALT_FZ, name: 'LF 8', quelle: 'alarm' }, { id: '', text: 'Florian Musterstadt 44/1', quelle: 'alarm' }] }
  const einsatzEingaben: Record<string, unknown>[] = [
    {}, { herkunft: 'hand' }, { herkunft: 'alarmtext' }, { herkunft: 'probe' }, { herkunft: 'fe2' }, { herkunft: '' }, { fahrt_merker: [] }, { fahrt_merker: [MTW] },
    { einsatz_fahrzeuge: [{ id: HLF }] }, { einsatz_fahrzeuge: [{ id: ALT_FZ }] }, { einsatz_fahrzeuge: [{ id: 'fahrzeugneu0001' }] }, { einsatz_fahrzeuge: [{ id: 'X' }] },
    { einsatz_fahrzeuge: [{ text: 'florian musterstadt 44/1' }, { text: '' }, { id: HLF }] }, { einsatz_fahrzeuge: 'kaputt' }, { einsatz_fahrzeuge: JSON.stringify([{ id: MTW }]) },
    { einsatz_fahrzeuge: Array.from({ length: 31 }, () => ({ text: 'x' })) },
  ]
  for (const [e, alt] of kreuz(einsatzEingaben, [null, EINSATZ, altEinsatz, PROBE, { ...EINSATZ, herkunft: '' }, { ...EINSATZ, herkunft: 'alarmtext' }])) {
    add('einsatzEingabe', alt, e, { neu: alt === null, fahrzeuge: karteFz })
  }
  add('einsatzEingabe', EINSATZ, { einsatz_fahrzeuge: [{ id: HLF }] }, { neu: false, fahrzeuge: null })
  for (const z of [{ probe: true }, { probe: true, anwesenheit: 2 }, { probe: true, fahrten: 1, darf: true }, { probe: 'true', anwesenheit: 1 }, { probe: true, anwesenheit: 1, darf: false }]) add('einsatzLoeschen', z)

  // Einstellungen und Standortprüfung (Gerätehaus Musterstadt, erfunden)
  const GH = { name: 'Gerätehaus', lat: 49.3762, lng: 10.1784, radius: 300 }
  const SUED = { name: 'Wache Süd', lat: 49.36, lng: 10.19, radius: 500 }
  const datensaetze: unknown[] = [
    null, {}, { modus: 'gruppenfuehrer' }, { modus: 'quatsch' }, { geofence_an: true }, { geofence_an: true, standorte: [GH, SUED] }, { geofence_an: false, standorte: JSON.stringify([GH]) },
    { geofence_an: 'true', standorte: [GH, { ...GH, radius: 20 }, { ...GH, lat: 'x' }, { name: '', lat: 1, lng: 1, radius: 100 }, null, [1], { ...GH, radius: '300' }, { ...SUED, lat: '49,36' }] },
    { geofence_an: true, standorte: Array.from({ length: 12 }, (_, i) => ({ ...GH, name: 'Ort ' + i })) },
    { fe2_an: true, fe2_hash: 'a'.repeat(64), fe2_erzeugt_am: '2026-12-01 10:00:00.000Z', fe2_letzte_am: '2026-12-05 13:03:00.000Z', fe2_letzte_ergebnis: ' neu ' },
    { fe2_an: true, fe2_hash: 'kurz' }, { fe2_an: false, fe2_hash: 'a'.repeat(64), fe2_letzte_ergebnis: 'x'.repeat(80) },
  ]
  for (const d of datensaetze) {
    const einst = einstellungenAusDatensatz(d)
    add('einstellungenAusDatensatz', d)
    add('einstellungenFuerAnsicht', einst, true)
    add('einstellungenFuerAnsicht', einst, false)
  }
  add('einstellungenFuerAnsicht', null, true)
  add('einstellungenFuerAnsicht', { modus: 'x', geofence: { an: true, standorte: [] }, fe2: null }, 'ja')
  const einstAlt = einstellungenAusDatensatz({ modus: 'gruppenfuehrer', geofence_an: true, standorte: [GH] })
  const einstEingaben: unknown[] = [
    {}, null, { modus: 'selbst' }, { modus: 'gruppenfuehrer' }, { modus: 'alle' }, { geofence: null }, { geofence: [1] }, { geofence: { an: false } }, { geofence: { an: true, standorte: [] } },
    { geofence: { an: true, standorte: [GH, SUED] } }, { geofence: { an: true, standorte: 'kaputt' } }, { geofence: { standorte: JSON.stringify([SUED]) } },
    { geofence: { an: true, standorte: [{ ...GH, name: '  ' }] } }, { geofence: { an: true, standorte: [{ ...GH, name: 'x'.repeat(61) }] } },
    { geofence: { an: true, standorte: [GH, { ...SUED, name: 'gerätehaus' }] } }, { geofence: { an: true, standorte: [{ ...GH, lat: 91 }] } }, { geofence: { an: true, standorte: [{ ...GH, lng: '-181' }] } },
    { geofence: { an: true, standorte: [{ ...GH, lat: 0, lng: 0 }] } }, { geofence: { an: true, standorte: [{ ...GH, lat: '49,376234567', lng: '10,17841234' }] } },
    { geofence: { an: true, standorte: [{ ...GH, radius: 49 }] } }, { geofence: { an: true, standorte: [{ ...GH, radius: 5001 }] } }, { geofence: { an: true, standorte: [{ ...GH, radius: 250.5 }] } },
    { geofence: { an: true, standorte: [{ ...GH, radius: '' }] } }, { geofence: { an: true, standorte: [{ ...GH, radius: undefined }] } }, { geofence: { an: true, standorte: [{ ...GH, lat: true }] } },
    { geofence: { an: true, standorte: [null] } }, { geofence: { an: true, standorte: Array.from({ length: 11 }, (_, i) => ({ ...GH, name: 'Ort ' + i })) } },
    { modus: 'selbst', geofence: { an: 'true', standorte: [{ name: 'Wache', lat: '49.37', lng: '10.18' }] } },
  ]
  for (const [e, alt] of kreuz(einstEingaben, [einstAlt, einstellungenAusDatensatz(null), null])) add('einstellungenPruefen', alt, e)
  for (const [a, b] of [[GH, SUED], [GH, GH], [{ lat: 0, lng: 0 }, { lat: 0, lng: 180 }], [{ lat: 90, lng: 0 }, { lat: -90, lng: 0 }], [null, GH], [{ lat: '49,3762', lng: '10,1784' }, { lat: 49.379, lng: 10.1784 }]] as unknown[][]) add('entfernungM', a, b)
  const einstGeo = einstellungenAusDatensatz({ geofence_an: true, standorte: [GH, SUED] })
  const standorte: unknown[] = [
    undefined, null, 'kaputt', JSON.stringify({ lat: 49.3765, lng: 10.1784, genauigkeit: 15 }), [49.37, 10.17], { lat: 49.3765, lng: 10.1784 }, { lat: 49.3765, lng: 10.1784, genauigkeit: 15 },
    { lat: 49.3762 + 0.0035, lng: 10.1784, genauigkeit: 10 }, { lat: 49.3762 + 0.0035, lng: 10.1784, genauigkeit: 80 }, { lat: 49.3762 + 0.0035, lng: 10.1784, genauigkeit: 500 },
    { lat: 49.3762 + 0.0035, lng: 10.1784, genauigkeit: -5 }, { lat: 49.3762 + 0.0035, lng: 10.1784, genauigkeit: 'x' }, { lat: 49.30, lng: 10.10, genauigkeit: 20 },
    { lat: 49.30, lng: 10.10, genauigkeit: 20000 }, { lat: 49.362, lng: 10.19, genauigkeit: 5 }, { lat: 0, lng: 0 }, { lat: 91, lng: 10 }, { lat: '49,3765', lng: '10,1784', genauigkeit: '12' },
    { lat: 49.3762, lng: 10.1784, genauigkeit: true }, { lat: true, lng: 10 },
  ]
  for (const [st, einst] of kreuz(standorte, [einstGeo, einstellungenAusDatensatz({ geofence_an: false, standorte: [GH] }), einstellungenAusDatensatz(null), null])) add('geofencePruefen', einst, st)

  // Gruppenführer-Modus und Standortprüfung beim Anlegen
  for (const f of ['gruppenfuehrer', 'fahrzeugfuehrer', 'zugfuehrer', 'verbandsfuehrer', 'teamfuehrer', 'truppfuehrer', 'maschinist', '', null, 'GRUPPENFUEHRER']) add('fuehrungsFunktion', f)
  const pos = { lat: 49.3765, lng: 10.1784, genauigkeit: 15 }
  const fern = { lat: 49.30, lng: 10.10, genauigkeit: 15 }
  const anlegenGF: Record<string, unknown>[] = [
    {}, { funktion: 'gruppenfuehrer' }, { funktion: 'fahrzeugfuehrer', fahrzeug_id: MTW }, { fahrzeug_id: '', ohne_fahrzeug: 'geraetehaus' }, { geo: pos }, { geo: fern },
    { funktion: 'gruppenfuehrer', geo: fern }, { geo: JSON.stringify(pos) }, { user_id: ERIKA, geo: fern }, { status: 'bestaetigt', geo: pos },
  ]
  for (const [v, wer] of kreuz(anlegenGF, wers)) {
    for (const k of [{ modus: 'gruppenfuehrer' }, { modus: 'selbst', geofence: einstGeo }, { modus: 'gruppenfuehrer', geofence: einstGeo }, { geofence: null }]) {
      add('neuAnwesenheit', { ...gut, ...v }, { einsatz: EINSATZ, jetzt: JETZT, wer, fahrzeuge: FAHRZEUGE, personName: 'Max Mustermann', ...k })
    }
  }
  add('neuAnwesenheit', gut, { einsatz: PROBE, jetzt: JETZT, wer: KRAFT, fahrzeuge: FAHRZEUGE, personName: 'Max Mustermann' })
  const besatzung: Record<string, unknown>[] = [
    { user_id: MAX }, { user_id: MAX, fahrzeug_id: MTW }, { user_id: MAX, fahrzeug_id: '' }, { user_id: LENA }, { user_id: 'x' }, {}, { user_id: MAX, funktion: 'maschinist', atemschutz: true, atemschutz_minuten: 20 },
    { user_id: MAX, von: P('2026-11-01', 10, 0), bis: P('2026-11-01', 12, 0) }, { user_id: MAX, status: 'offen', quelle: 'selbst' }, { user_id: MAX, fahrzeug_id: 'fahrzeugneu0001' },
  ]
  const gfWer = { id: LENA, name: 'Lena Berger' }
  const gfHlf = eintrag({ id: 'anwesendgf00001', user_id: LENA, user_name: 'Lena Berger', funktion: 'gruppenfuehrer', status: 'offen', von: P('2026-12-05', 14, 0), bis: P('2026-12-05', 15, 5) })
  const gfMtw = { ...gfHlf, id: 'anwesendgf00002', fahrzeug_id: MTW, funktion: 'fahrzeugfuehrer', von: P('2026-12-05', 14, 10), bis: P('2026-12-05', 15, 0) }
  const gfListen: unknown[] = [
    [gfHlf], [gfMtw, gfHlf], [], [{ ...gfHlf, status: 'abgelehnt' }], [{ ...gfHlf, funktion: 'maschinist' }], [{ ...gfHlf, user_id: MAX }], [{ ...gfHlf, bis: P('2026-12-05', 14, 30) }, { ...gfHlf, id: 'x', von: P('2026-12-05', 14, 30) }],
    [{ ...gfHlf, von: 'kaputt' }], 'kaputt', null, [null, 7],
  ]
  for (const v of besatzung) {
    for (const k of [
      { modus: 'gruppenfuehrer', gfEintraege: [gfHlf] }, { modus: 'gruppenfuehrer', gfEintraege: [gfMtw, gfHlf] }, { modus: 'gruppenfuehrer', gfEintraege: [] }, { modus: 'selbst', gfEintraege: [gfHlf] },
      { modus: 'gruppenfuehrer', gfEintraege: [gfHlf], andere: [{ ...da, user_id: MAX }] }, { modus: 'gruppenfuehrer', gfEintraege: gfHlf },
      { modus: 'gruppenfuehrer', gfEintraege: [{ ...gfHlf, status: 'abgelehnt' }] }, { modus: 'gruppenfuehrer', gfEintraege: [{ ...gfHlf, bis: P('2026-12-05', 14, 30) }] },
      { modus: 'gruppenfuehrer', gfEintraege: [gfHlf], andere: [{ ...da, user_id: MAX, von: P('2026-12-05', 14, 56), bis: P('2026-12-05', 15, 0), quelle: 'gruppenfuehrer' }] },
      { modus: 'gruppenfuehrer', gfEintraege: [gfHlf], andere: [{ ...da, user_id: MAX, status: 'abgelehnt', von: P('2026-12-05', 14, 56), bis: P('2026-12-05', 15, 0) }] },
    ]) {
      add('neuBesatzung', { ...gut, ...v }, { einsatz: EINSATZ, jetzt: JETZT, wer: gfWer, fahrzeuge: FAHRZEUGE, personName: 'Max Mustermann', ...k })
    }
  }
  add('neuBesatzung', { ...gut, user_id: MAX }, { einsatz: PROBE, jetzt: JETZT, wer: gfWer, modus: 'gruppenfuehrer', gfEintraege: [gfHlf], fahrzeuge: FAHRZEUGE, personName: '' })
  add('neuBesatzung', { ...gut, user_id: MAX }, { einsatz: EINSATZ, jetzt: JETZT + 40 * 24 * STUNDE, wer: gfWer, modus: 'gruppenfuehrer', gfEintraege: [gfHlf], fahrzeuge: FAHRZEUGE })
  for (const [l, fz] of kreuz(gfListen, [HLF, MTW, '', null])) for (const u of [LENA, MAX, '']) add('fuehrerFenster', l, fz, u)
  // Sekunden am Eintrag des Führers (über die API): die Besatzung aus dem Formular (volle Minuten) liegt trotzdem darin
  const sek = { von: '2026-12-05 13:00:27.000Z', bis: '2026-12-05 13:45:27.000Z' }
  for (const [v, b] of [['2026-12-05 13:00:00.000Z', '2026-12-05 13:45:00.000Z'], ['2026-12-05 13:00:00.000Z', '2026-12-05 13:46:00.000Z'], ['2026-12-05 12:59:00.000Z', '2026-12-05 13:30:00.000Z'],
    ['2026-12-05 13:00:00.000Z', '2026-12-05 13:46:00.001Z']]) add('imFuehrerFenster', [sek], v, b)
  const fenster = fuehrerFenster([gfHlf, gfMtw], HLF, LENA)
  for (const [v, b] of [[P('2026-12-05', 14, 0), P('2026-12-05', 15, 5)], [P('2026-12-05', 13, 59), P('2026-12-05', 15, 0)], [P('2026-12-05', 14, 30), P('2026-12-05', 15, 6)],
    ['kaputt', P('2026-12-05', 15, 0)], [P('2026-12-05', 14, 30), null]] as unknown[][]) {
    add('imFuehrerFenster', [{ von: '2026-12-05 13:00:27.000Z', bis: '2026-12-05 13:45:27.000Z' }], v, b)
    for (const f of [fenster, [], null, 'x', [{ von: 'x', bis: 'y' }], [null]]) add('imFuehrerFenster', f, v, b)
  }
  const crew = eintrag({ id: 'besatzung000001', user_id: MAX, status: 'bestaetigt', quelle: 'gruppenfuehrer', eingetragen_von: LENA, geprueft_von: LENA,
    verlauf: [{ am: P('2026-12-05', 16, 0), wer_id: LENA, wer_name: 'Lena Berger', status: 'bestaetigt', selbst: false, gruppenfuehrer: true }] })
  const crewListen: unknown[] = [
    [crew], [{ ...crew, geprueft_von: ERIKA }], [{ ...crew, status: 'korrigiert' }], [{ ...crew, quelle: 'fuehrung' }], [{ ...crew, eingetragen_von: ERIKA }], [{ ...crew, user_id: LENA }],
    [{ ...crew, fahrzeug_id: MTW, von: P('2026-12-05', 15, 45), bis: P('2026-12-05', 16, 0) }], [{ ...crew, verlauf: JSON.stringify(crew.verlauf) }], [{ ...crew, verlauf: 'kaputt' }],
    [{ ...crew, id: 'x' }], [crew, { ...crew, id: 'besatzung000002', von: P('2026-12-05', 15, 0), bis: P('2026-12-05', 15, 50) }], null, 'x',
  ]
  for (const [l, b] of kreuz(gfListen.slice(0, 7), crewListen)) add('besatzungZuruecksetzen', LENA, l, b, JETZT)
  add('besatzungZuruecksetzen', '', [gfHlf], [crew], JETZT)
  for (const t of ['pruef_grund ~ "krank"', 'verlauf ~ "x"', '-geprueft_von_name', 'geprueft_von="a"', 'PRUEF_GRUND != ""', 'mein_pruef_grund = 1', 'pruef_grunde = 1',
    'geprueft_am > "2026"', 'status = "abgelehnt"', '', null, 7]) add('nenntAnwesenheitPruefung', t)
  for (const [e, k] of kreuz([crew, { user_id: LENA }, {}, null] as unknown[], [
    { id: MAX, rechte: { fuehrung: false } }, { id: LENA, rechte: { fuehrung: false } }, { id: ERIKA, rechte: { fuehrung: true } }, { superuser: true }, { id: '', rechte: {} },
    { id: ERIKA, rechte: 'x' }, null,
  ] as unknown[])) add('anwesenheitPruefungVerborgen', e, k)
  add('besatzungZuruecksetzen', MAX, [], [crew], JETZT)
  const vomGF = { ...offen, status: 'bestaetigt', quelle: 'gruppenfuehrer', eingetragen_von: LENA, einsatz_probe: true, geo_im_bereich: true, geo_standort: 'Gerätehaus' }
  for (const [alt, e] of kreuz([offen, vomGF, { ...offen, funktion: 'gruppenfuehrer' }], [{}, { funktion: 'maschinist' }, { fahrzeug_id: '', ohne_fahrzeug: 'nachgerueckt' }, { status: 'offen', funktion: 'truppmann' }] as Record<string, unknown>[])) {
    for (const wer of wers) add('aenderungAnwesenheit', alt, e, { einsatz: EINSATZ, jetzt: JETZT, wer, fahrzeuge: FAHRZEUGE, andere: [], modus: 'gruppenfuehrer' })
  }
  for (const wer of [KRAFT, FUEHRUNG, null]) for (const alt of [vomGF, { ...vomGF, einsatz_probe: 'true' }, { ...vomGF, einsatz_probe: false }, null]) add('loeschenAnwesenheit', alt, wer)

  // Alarm-Eingang (FE2, Probealarm)
  for (const x of ['Florian Musterstadt 40/1', 'florian-musterstadt  40-1', 'HLF_20', '', null, 7]) add('fahrzeugSchluessel', x)
  for (const x of ['&STICHW&', ' &EXTERNE_ID& ', '&A&B&', 'B 3', ['B 3', 'x'], [], 12, null, '&stichw&']) add('fe2Wert', x)
  for (const x of ['Florian Musterstadt 40/1; Florian Musterstadt 44/1', 'HLF 20, hlf-20\nLF 8\r\nMTW;;', '&EINSATZMITTEL_EIGENE&', '', null, ['A; B', 'C'],
    Array.from({ length: 40 }, (_, i) => 'Fahrzeug ' + i).join(';'), 'x'.repeat(80)]) add('fahrzeugTexte', x)
  for (const [d, z] of [['05.12.2026', '14:03'], ['5.12.26', '14:03'], ['2026-12-05', '14:03:30'], ['31.02.2026', '10:00'], ['05.12.2026', '24:00'], ['29.03.2026', '02:30'], ['25.10.2026', '02:30'],
    ['&D&', '&U&'], ['', ''], ['05.12.2026', ''], ['05/12/2026', '14:03'], ['05.12.2026', '14.03'], [['05.12.2026'], ['14:03']]] as unknown[][]) add('alarmZeit', d, z)
  const fe2Params: unknown[] = [
    { nummer: '2612050017', stichwort: 'B 3 Wohnungsbrand', fahrzeuge: 'Florian Musterstadt 40/1;Florian Musterstadt 44/1', datum: '05.12.2026', zeit: '14:03' },
    { nummer: '&EXTERNE_ID&', stichwort: '&STICHW&', fahrzeuge: '&EINSATZMITTEL_EIGENE&', datum: '&D&', zeit: '&U&' },
    { stichwort: 'THL 1' }, { fahrzeuge: 'MTW' }, { nummer: ' 2612 0500 17 ' }, {}, null, { nummer: 'x'.repeat(80), stichwort: 'y'.repeat(250) },
    { nummer: '1', datum: '05.12.2026', zeit: '15:11' }, { nummer: '1', datum: '05.12.2026', zeit: '15:09' }, { nummer: '1', datum: '04.11.2026', zeit: '14:00' }, { nummer: '1', datum: '06.11.2026', zeit: '10:00' },
    { nummer: ['2612050017', '2612050018'], stichwort: ['B 3'] }, { nummer: '1', stichwort: 'B 3 Musterweg 5', strasse: 'Musterweg' },
  ]
  for (const p0 of fe2Params) add('alarmLesen', p0, JETZT)
  const orgFz = [
    { id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }, { id: MTW, name: 'MTW', funkrufname: 'Florian Musterstadt 19/1' },
    { id: ALT_FZ, name: 'LF 8', funkrufname: 'Florian Musterstadt 42/1', archiviert: '2026-01-01 00:00:00.000Z' }, { id: 'fahrzeugrw00001', name: 'RW', funkrufname: 'Florian Musterstadt 52/1' },
    { id: 'fahrzeugrw00002', name: 'RW 2', funkrufname: 'Florian Musterstadt 52/1' }, { id: 'X', name: 'Kaputt' }, null,
  ]
  const fzTexte: unknown[] = [
    ['Florian Musterstadt 40/1', 'florian musterstadt 40-1', 'MTW', 'Florian Musterstadt 42/1', 'Florian Musterstadt 52/1', 'Florian Nachbarort 40/1', 'florian nachbarort 40/1', 'Kaputt', ''],
    [], null, 'Florian Musterstadt 40/1', ['hlf20', 'HLF 20', 'Florian Musterstadt 19/1'],
  ]
  for (const [t, fz] of kreuz(fzTexte, [orgFz, [], null])) add('fahrzeugeZuordnen', t, fz)
  for (const x of ['2026 - 0417', '2026-0417', ' FE2-20261205-1403 ', '', null]) add('alarmNummerSchluessel', x)
  for (const x of ['2026-0950', 'probe 17', 'PROBE-17', 'Probe-', ' probe--  3 ', 'PROBEALARM', 'x'.repeat(70), '', null, 12]) add('probeNummerAus', x)
  const alarmA = (alarmLesen(fe2Params[0], JETZT) as unknown as { alarm: Record<string, unknown> }).alarm
  const ohneNr = { ...alarmA, nummer: '' }
  const zuo = fahrzeugeZuordnen(['Florian Musterstadt 40/1', 'Florian Nachbarort 40/1'], orgFz)
  const zuo2 = fahrzeugeZuordnen(['Florian Musterstadt 19/1', 'Florian Musterstadt 40/1', 'florian nachbarort 40/1'], orgFz)
  const kandEcht = { id: 'einsatzecht0001', unit: '2612050017', keyword: 'B 3', alarm_am: P('2026-12-05', 14, 3), herkunft: 'fe2', einsatz_fahrzeuge: [{ id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1', quelle: 'alarm' }, { id: '', text: 'Florian Nachbarort 40/1', quelle: 'alarm' }] }
  const kandHand = { id: 'einsatzhand0001', unit: '2612 0500 17', keyword: '', datum: '2026-12-05 12:00:00.000Z', herkunft: 'alarmtext' }
  const kandProbe = { id: 'einsatzprobe001', unit: '2612050017', keyword: 'B 3', alarm_am: P('2026-12-05', 14, 3), herkunft: 'probe' }
  const kandAlt = { ...kandEcht, id: 'einsatzalt00001', alarm_am: P('2026-09-01', 10, 0) }
  const kandEchtProbeNr = { ...kandEcht, id: 'einsatzecht0002', unit: 'PROBE-2612050017' }
  const kandProbeNr = { ...kandProbe, id: 'einsatzprobe002', unit: 'probe 2612050017' }
  const kandOhne = { id: 'einsatzfe2ohne1', unit: 'FE2-20261205-1403', keyword: 'B 3 Wohnungsbrand', alarm_am: P('2026-12-05', 14, 3), herkunft: 'fe2' }
  const kandOhneAnders = { ...kandOhne, id: 'einsatzfe2ohne2', keyword: 'THL 1' }
  const kandidatenListen: unknown[][] = [[], [kandEcht], [kandHand], [kandProbe], [kandAlt], [kandEcht, kandProbe], [kandOhne], [kandOhneAnders], [kandOhneAnders, { ...kandOhneAnders, id: 'x', unit: 'FE2-20261205-1403-2' }], [null, 'x', { unit: '2612050017' }], [kandEchtProbeNr], [kandProbeNr], [kandEcht, kandProbeNr]]
  for (const [alarm, liste] of kreuz([alarmA, ohneNr, { ...alarmA, stichwort: '' }, { ...alarmA, alarm_am: 'kaputt' }, null], kandidatenListen)) {
    for (const [z, h] of kreuz([zuo, zuo2, null], ['fe2', 'probe'])) add('alarmPlan', alarm, z, liste, h)
  }
  add('alarmPlan', alarmA, zuo, [], 'hand')
  add('alarmPlan', { ...alarmA, alarm_am: P('2026-12-05', 13, 0) }, zuo, [], 'fe2')
  const adressen: unknown[] = [
    { strasse: ' Musterweg ', hausnummer: '5', plz: '86150', ort: 'Musterstadt', ortsteil: 'Nord', objekt: 'Schule' }, { adresse: 'Musterweg 5, 86150 Musterstadt' },
    { strasse: '&STRASSE&' }, {}, null, { strasse: 'x'.repeat(200), plz: '123456789012' }, { nummer: '1', stichwort: 'B 3' }, { ort: ['Musterstadt', 'x'] },
  ]
  for (const a of adressen) { add('nenntAdresse', a); add('alarmAdresse', a) }
  for (const x of ['Ab3dE5fG7hJ9kL2mN4pQ6rS8tU0vW1xY', 'kurz', 'a'.repeat(33), 'ä'.repeat(32), '', null, 32]) { add('schluesselFormat', x); add('fe2Vorlage', x) }
  for (const [st, jetzt] of [[null, JETZT], [{ start: JETZT - 1000, n: 2 }, JETZT], [{ start: JETZT - 1000, n: 3 }, JETZT], [{ start: JETZT - 600000, n: 99 }, JETZT],
    [JSON.stringify({ start: JETZT, n: 1 }), JETZT], ['kaputt', JETZT], [{ start: JETZT + 5000, n: 9 }, JETZT], [{ start: '1', n: 'x' }, JETZT], [{ start: JETZT, n: -3 }, JETZT]] as [unknown, number][]) {
    add('bremse', st, jetzt, 3, 600000)
    add('bremseErstatten', st)
  }
  for (const st of [{ start: JETZT, n: 0 }, { start: JETZT, n: 2.7 }, { start: JETZT }, { n: 3 }, JSON.stringify({ start: JETZT, n: 5 }), 7, '']) add('bremseErstatten', st)

  // Automatische Einsatzfahrten
  const entwurf = (fahrtEntwurf({ ...EINSATZ, ende_am: P('2026-12-05', 14, 50) }, FZ_HLF, JETZT) as unknown as { setzen: Record<string, unknown> }).setzen
  const ew = { ...entwurf, id: 'entwurf00000001', organization_id: 'orgmusterstadt1' }
  const ausgefuellt = { ...ew, entwurf: false, eingetragen_von: MAX, fahrer_id: MAX, km_beginn: 12500, km_ende: 12520, abgeschlossen_am: abg(1) }
  for (const x of [ew, ausgefuellt, { ...ew, bestaetigt_am: abg(1) }, { ...ew, nichtig: true }, { ...ew, automatisch: false }, { ...ew, entwurf: 'true', automatisch: 'true' }, {}, null]) {
    add('istEntwurf', x); add('fahrtLoeschbar', x); add('fahrtLoeschbar', { ...(x || {}), einsatz_probe: true })
    for (const k of [{ wer: { fuehrung: true } }, { wer: { verwalten: true } }, { beteiligt: true }, {}, { wer: { verwalten: true }, korrigiert: true }, null]) add('herausnehmenPruefen', x, k)
  }
  for (const [ein, fz] of kreuz([EINSATZ, PROBE, EINSATZ_TAG, EINSATZ_ALT, { ...EINSATZ, alarm_am: P('2026-12-05', 16, 0) }, { ...EINSATZ, ende_am: P('2026-12-05', 13, 0) },
    { ...EINSATZ, ende_am: P('2026-12-09', 10, 0) }, { ...EINSATZ, ende_am: P('2026-12-05', 15, 30) }, { id: 'x' }, null], [FZ_HLF, FZ_ANH, FZ_ALT, { id: 'X' }, null])) add('fahrtEntwurf', ein, fz, JETZT)
  for (const [f, ein] of kreuz([ew, ausgefuellt, { ...ew, beginn: P('2026-12-05', 13, 0) }], [EINSATZ, { ...EINSATZ, ende_am: P('2026-12-05', 14, 50) }, { ...EINSATZ, unit: '2612050099', herkunft: 'probe' }, null])) add('entwurfNachfuehren', f, ein, JETZT)
  // Entwürfe und Proben zählen in keiner Kilometer-Prüfung
  const ewKm = { ...ew, beginn: P('2026-12-02', 9, 0), km_beginn: 0 }
  const probeKm = fahrt('fahrt0000000070', P('2026-12-02', 9, 0), 99000, 99100, { einsatz_probe: true })
  for (const liste of [[vorg, ewKm], [vorg, probeKm], [vorg, { ...ewKm, km_beginn: 99000, km_ende: 99100 }]]) {
    add('kmPruefen', wirk(liste), { fahrzeug_id: HLF, art: 'uebung', beginn: P('2026-12-02', 10, 0), ende: P('2026-12-02', 11, 0), km_beginn: 12500, km_ende: 12550 }, FZ_HLF)
  }
  for (const w of [kraft, verw, fremd, { ...kraft, beteiligt: true }, { ...fremd, fuehrung: true }]) { add('bearbeitbar', ew, JETZT, w); add('bearbeitbar', ausgefuellt, JETZT, w) }
  // ausfüllen, bestätigen, korrigieren, doppelte Einsatzfahrt
  const fuellen: Record<string, unknown>[] = [
    {}, { km_beginn: 12500, km_ende: 12520 }, { km_beginn: 12500, km_ende: 12520, fahrer_id: ERIKA }, { km_beginn: 12500 }, { bestaetigen: true }, { fahrzeug_id: MTW, km_beginn: 1, km_ende: 2 },
    { einsatz_id: E2 }, { art: 'uebung' }, { km_beginn: 12480, km_ende: 12500 }, { km_beginn: 12500, km_ende: 12520, beginn: P('2026-12-05', 14, 10) },
  ]
  for (const [e, ctx] of kreuz(fuellen, [
    { wer: wersFahrt[0], entwurfDarf: true }, { wer: wersFahrt[0], entwurfDarf: false }, { wer: wersFahrt[1], entwurfDarf: true }, { wer: wersFahrt[0], entwurfDarf: true, fahrerName: 'Erika Mustermann' },
  ] as Record<string, unknown>[])) {
    add('aenderungFahrt', ew, e, { fahrzeug: FZ_HLF, jetzt: JETZT, wirksame: wirk([vorg, ew]), ...ctx })
    add('aenderungFahrt', { ...ew, einsatz_probe: true }, e, { fahrzeug: FZ_ANH, jetzt: JETZT, wirksame: [], ...ctx })
  }
  for (const ctx of [{ einsatzProbe: true }, { einsatzProbe: false }, {}]) {
    add('aenderungFahrt', alteFahrten[5], { art: 'einsatz', einsatz_id: E2 }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), ...ctx })
    add('aenderungFahrt', { ...alteFahrten[5], einsatz_probe: true, automatisch: true }, { bemerkung: 'x' }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), ...ctx })
    add('aenderungFahrt', { ...alteFahrten[1], einsatz_probe: true, automatisch: true }, { bestaetigen: true }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[1], wirksame: wirk([vorg]), ...ctx })
  }
  const einsatzFahrtNeu = { ...fgut, art: 'einsatz', einsatz_id: E1 }
  for (const ctx of [{ entwurfDa: true }, { entwurfDa: true, einsatzProbe: true }, { einsatzProbe: true }, {}]) {
    add('neueFahrt', einsatzFahrtNeu, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), einsatzNummer: '2612050017', fahrerName: 'Max Mustermann', ...ctx })
    add('neueFahrt', { ...einsatzFahrtNeu, korrektur_von: ew.id, korrektur_grund: 'Tippfehler' }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[1], wirksame: wirk([vorg]), ur: ew, ...ctx })
    add('neueFahrt', { ...fgut, art: 'uebung' }, { fahrzeug: FZ_HLF, jetzt: JETZT, wer: wersFahrt[0], wirksame: wirk([vorg]), ...ctx })
  }

  return f
}

/** Damit die Fälle selbst geprüft werden können: wie viele je Funktion */
export function faelleJeFunktion(faelle: Fall[]): Record<string, number> {
  const z: Record<string, number> = {}
  for (const [n] of faelle) z[n] = (z[n] || 0) + 1
  return z
}

