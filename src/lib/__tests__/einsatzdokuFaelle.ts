// Fälle für den Gleichlauf zwischen src/lib/einsatzdoku/*.ts und pb_hooks/einsatzdoku-regeln.js: jede Prüfung,
// die der Hook braucht, mit denselben Eingaben durch beide (einsatzdokuGleichlauf.test.ts). Alle Eingaben sind
// JSON (keine Funktionen, kein NaN), damit dieselben Fälle auch in der JSVM von PocketBase laufen können.
// Erfundene Daten (Feuerwehr Musterstadt), wie im Selbsttest.

import { befristetGueltig, rechteVon } from '../einsatzdoku/rechte'
import { stichwortKurz, wirktPersoenlich } from '../einsatzdoku/alarmtext'
import { aenderungAnwesenheit, anwesenheitWerte, loeschenAnwesenheit, neuAnwesenheit, pruefeEintrag, ueberschneidet, werteGleich } from '../einsatzdoku/anwesenheit'
import { pruefeBericht } from '../einsatzdoku/bericht'
import { beginnText, einsatzKurz, einsatzLoeschen, fensterAb, genauText, herkunftGueltig, imFenster, nenntEinsatzPfad, routeTage } from '../einsatzdoku/einsatz'
import { fahrzeugLoeschen, pruefeFahrzeug } from '../einsatzdoku/fahrzeuge'
import {
  aenderungFahrt, bearbeitbar, darfKorrigieren, fahrtAbgeschlossen, fahrtLoeschen, fahrtPersonVerborgen, ketteSperre, kmPruefen, neueFahrt, nenntFahrtPerson, pruefeFahrt,
  wirksameFahrten,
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

  return f
}

/** Damit die Fälle selbst geprüft werden können: wie viele je Funktion */
export function faelleJeFunktion(faelle: Fall[]): Record<string, number> {
  const z: Record<string, number> = {}
  for (const [n] of faelle) z[n] = (z[n] || 0) + 1
  return z
}

