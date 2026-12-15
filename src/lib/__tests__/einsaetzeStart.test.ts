// Startseiten der Einsätze im Entwurf A mit Tiefe (src/pages/einsaetze/start.ts; Owner 11.12.2026: „A sehr deutlich“):
// Datum wie im Programm-Guide nach deutscher Zeit, Karten der Reihen (Zum Eintragen, Deine Einsätze, Zu prüfen, Monat),
// was der Aufmacher zeigt, welche Reihen erscheinen, Monatsreihe und Archiv der Führung.
// Testdaten erfunden: Feuerwehr Musterstadt, Lena Berger, Max Mustermann, HLF 20 „40/1“.
import { describe, expect, it } from 'vitest'
import {
  ALLE_AB, ARCHIV_KURZ, REIHE_MAX, alleZeigen, archivBloecke, archivZeile, aufmacherText, beginnTeile, deineZeile, einsaetzeText, einsatzTeile,
  einstellungenKurz, eintragenBis, fuehrungReihen, fuehrungStart, fuehrungSuche, jeMonat, karteDeine, karteEintragen, karteMonat, kartePruefen, kraftReihen,
  kraftStart, laufendeVorn, laufendWahl, pruefenKopf, seitText, stichwortTeile, stundenUhr, tagTeile, weitereText, type Monat,
} from '../../pages/einsaetze/start'
import type { Einsatz } from '../../pages/einsaetze/logik'
import { zuPruefen } from '../einsatzdoku/anwesenheit'
import { eigeneEinsaetze } from '../einsatzdoku/stunden'
import type { EdAnwesenheit, EdEinsatzKurz } from '../einsatzdoku/typen'
import { MINUTE, STUNDE, TAG, pbZeit } from '../einsatzdoku/zeit'

const K = (n: number) => String(n).padStart(15, 'a')
const LENA = K(1)
const MAX = K(2)
const ORG = K(9)
/** Fr 11.12.2026, 10:00 deutscher Zeit */
const JETZT = Date.UTC(2026, 11, 11, 9, 0)
/** Deutsche Winterzeit (UTC+1) als PocketBase-Datum */
const ber = (monat: number, tag: number, h: number, mi: number, jahr = 2026) => pbZeit(Date.UTC(jahr, monat - 1, tag, h - 1, mi))

function kurz(x: Partial<EdEinsatzKurz> & { id: string }): EdEinsatzKurz {
  return { nummer: '', stichwort: '', beginn: '', ende: '', status: 'abgeschlossen', probe: false, fahrzeuge: [], ...x }
}

function einsatz(x: Partial<Einsatz> & { id: string }): Einsatz {
  return { unit: '', keyword: '', datum: '', status: 'abgeschlossen', organization_id: ORG, created: '2026-01-01 08:00:00.000Z', ...x }
}

function eintrag(x: Partial<EdAnwesenheit>): EdAnwesenheit {
  return {
    id: K(100), organization_id: ORG, einsatz_id: K(50), user_id: LENA, user_name: 'Lena Berger', funktion: 'truppfuehrer', atemschutz: false, atemschutz_minuten: 0,
    fahrzeug_id: K(3), fahrzeug_name: 'HLF 20', ohne_fahrzeug: '', von: ber(12, 10, 19, 50), bis: ber(12, 10, 21, 20), status: 'offen',
    einsatz_nummer: '2026-0417', einsatz_stichwort: 'B3 Wohnungsbrand', einsatz_beginn: ber(12, 10, 19, 42), ...x,
  }
}

describe('Datum wie im Programm-Guide (deutsche Zeit)', () => {
  it('Wochentag, Tageszahl, Monat und Uhrzeit', () => {
    const t = tagTeile(Date.UTC(2026, 11, 10, 18, 42))
    expect(t).toMatchObject({ wochentag: 'Do', tag: '10', monat: 'Dez', zeit: '19:42', kurz: 'Do 10.12.', mitPunkt: 'Do. 10.12.', jahr: 2026, monatNr: 12 })
  })
  it('Sommerzeit: kurz nach Mitternacht ist schon der nächste Tag', () => {
    expect(tagTeile(Date.UTC(2026, 6, 1, 22, 30))).toMatchObject({ wochentag: 'Do', tag: '02', monat: 'Juli', zeit: '00:30' })
  })
  it('Jahreswechsel nach deutscher Zeit', () => {
    expect(tagTeile(Date.UTC(2026, 11, 31, 23, 15))).toMatchObject({ wochentag: 'Fr', tag: '01', monat: 'Jan', jahr: 2027, monatNr: 1 })
  })
  it('Unlesbar: null', () => {
    expect(tagTeile(null)).toBeNull()
    expect(tagTeile(undefined)).toBeNull()
    expect(tagTeile(NaN)).toBeNull()
    expect(beginnTeile('kein Datum')).toBeNull()
    expect(beginnTeile('')).toBeNull()
  })
  it('Kennt man nur den Tag, gibt es keine Uhrzeit', () => {
    const t = beginnTeile('2026-12-10 12:00:00.000Z')
    expect(t).toMatchObject({ nurTag: true, tag: '10', zeit: '' })
  })
  it('„seit …“: heute nur die Uhrzeit, sonst mit Tag, nur der Tag ohne Uhrzeit', () => {
    expect(seitText(beginnTeile(ber(12, 11, 5, 38)), JETZT)).toBe('seit 05:38 Uhr')
    expect(seitText(beginnTeile(ber(12, 10, 19, 42)), JETZT)).toBe('seit Do. 10.12., 19:42 Uhr')
    expect(seitText(beginnTeile('2026-12-10 12:00:00.000Z'), JETZT)).toBe('seit Do. 10.12.')
    expect(seitText(null, JETZT)).toBe('')
  })
  it('Eintragen bis: 30 Tage nach dem Beginn, über den Jahreswechsel', () => {
    expect(eintragenBis(beginnTeile(ber(12, 10, 19, 42)))).toBe('9.1.')
    expect(eintragenBis(beginnTeile(ber(11, 20, 8, 0)))).toBe('20.12.')
    expect(eintragenBis(null)).toBe('')
  })
  it('Dauer als Uhr', () => {
    expect(stundenUhr(2.5 * STUNDE)).toBe('2:30')
    expect(stundenUhr(45 * MINUTE)).toBe('0:45')
    expect(stundenUhr(10 * STUNDE + 5 * MINUTE)).toBe('10:05')
    expect(stundenUhr(-5)).toBe('0:00')
    expect(stundenUhr(NaN)).toBe('0:00')
  })
})

describe('Stichwort für den Aufmacher', () => {
  it('Kürzel mit Zahl rot, Rest dunkel', () => {
    expect(stichwortTeile('THL 1 Ölspur')).toEqual({ code: 'THL 1', rest: 'Ölspur' })
    expect(stichwortTeile('B3 Wohnungsbrand')).toEqual({ code: 'B3', rest: 'Wohnungsbrand' })
    expect(stichwortTeile('B 3 Zimmerbrand')).toEqual({ code: 'B 3', rest: 'Zimmerbrand' })
    expect(stichwortTeile('RD 1')).toEqual({ code: 'RD 1', rest: '' })
    expect(stichwortTeile('BMA Brandmeldeanlage')).toEqual({ code: 'BMA', rest: 'Brandmeldeanlage' })
  })
  it('Kein Kürzel: normales Wort, einzelner Buchstabe ohne Zahl, leer', () => {
    expect(stichwortTeile('Probealarm')).toEqual({ code: '', rest: 'Probealarm' })
    expect(stichwortTeile('Ölspur')).toEqual({ code: '', rest: 'Ölspur' })
    expect(stichwortTeile('A Übung')).toEqual({ code: '', rest: 'A Übung' })
    expect(stichwortTeile('')).toEqual({ code: '', rest: '' })
    expect(stichwortTeile(null)).toEqual({ code: '', rest: '' })
  })
  it('Mehrzeilig eingefügt: eine Zeile', () => {
    expect(stichwortTeile('THL 1\nÖlspur')).toEqual({ code: 'THL 1', rest: 'Ölspur' })
  })
})

describe('Karten', () => {
  it('Zum Eintragen: Plakat mit Tag, Nummer darunter, bis wann', () => {
    const k = karteEintragen(kurz({ id: K(51), nummer: '2026-0418', stichwort: 'THL 1 Person in Aufzug', beginn: ber(12, 10, 19, 42) }), false)
    expect(k).toMatchObject({ oben: 'Do', zahl: '10', unter: 'Dez · 19:42', ton: '', marke: '', titel: 'THL 1 Person in Aufzug', zeile: 'Nr. 2026-0418', tun: 'Eintragen bis 9.1.' })
    expect(k.label).toContain('eintragen bis 9.1.')
  })
  it('Zum Eintragen ohne Stichwort: Nummer im Titel', () => {
    const k = karteEintragen(kurz({ id: K(52), nummer: '2026-0414', beginn: ber(12, 8, 7, 55) }), false)
    expect(k).toMatchObject({ titel: 'Einsatz 2026-0414', zeile: 'ohne Stichwort', oben: 'Di', zahl: '08' })
  })
  it('Zum Eintragen: läuft dunkel, Probe eingelassen (Probe geht vor)', () => {
    const laeuft = karteEintragen(kurz({ id: K(53), stichwort: 'RD 1', beginn: ber(12, 11, 6, 10), status: 'aktiv' }), false)
    expect(laeuft).toMatchObject({ ton: 'dunkel', marke: 'Läuft' })
    const probe = karteEintragen(kurz({ id: K(54), stichwort: 'Probealarm', beginn: ber(12, 7, 19, 0), status: 'aktiv' }), true)
    expect(probe).toMatchObject({ ton: 'probe', marke: 'Probe' })
    expect(probe.label).toContain('Probealarm')
  })
  it('Zum Eintragen ohne Beginn: Strich statt Zahl, kein Datum erfunden', () => {
    const k = karteEintragen(kurz({ id: K(55), stichwort: 'B1' }), false)
    expect(k).toMatchObject({ oben: '', zahl: '–', unter: '', tun: 'Eintragen' })
  })

  it('Deine Einsätze: deine Zeit groß, Stand darunter, Atemschutz-Minuten', () => {
    const e1 = eintrag({ id: K(101), von: ber(12, 10, 19, 50), bis: ber(12, 10, 21, 20), atemschutz: true, atemschutz_minuten: 25 })
    const e2 = eintrag({ id: K(102), von: ber(12, 10, 21, 30), bis: ber(12, 10, 22, 30) })
    const [z] = eigeneEinsaetze([e1, e2], 2026)
    const k = karteDeine(z, false)
    expect(k).toMatchObject({ oben: 'Do 10.12.', zahl: '2:30', einheit: 'Std.', marke: 'Offen', ton: '', zeile: 'Atemschutz 25 Min.', tun: '2 Einträge offen', tunArt: '' })
  })
  it('Deine Einsätze: bestätigt grün, selbst bestätigt, abgelehnt', () => {
    const [b] = eigeneEinsaetze([eintrag({ status: 'bestaetigt' })], 2026)
    expect(karteDeine(b, false)).toMatchObject({ ton: 'ok', tunArt: 'ok', tun: 'Bestätigt', marke: '', zeile: 'Nr. 2026-0417', zahl: '1:30' })
    const [s] = eigeneEinsaetze([eintrag({ status: 'bestaetigt', selbst_bestaetigt: true })], 2026)
    expect(karteDeine(s, false).tun).toBe('Selbst bestätigt')
    const [a] = eigeneEinsaetze([eintrag({ status: 'abgelehnt' })], 2026)
    expect(karteDeine(a, false)).toMatchObject({ tunArt: 'nein', tun: 'Abgelehnt', ton: 'grau', zahl: '1:30', einheit: 'Std.', marke: '' })
    const [o] = eigeneEinsaetze([eintrag({})], 2026)
    expect(karteDeine(o, false).tun).toBe('Offen')
  })
  it('Deine Einsätze abgelehnt: eingetragene Zeit grau statt „0:00“ in Rot; überschneidende Einträge einmal', () => {
    const [z] = eigeneEinsaetze([
      eintrag({ id: K(101), status: 'abgelehnt', von: ber(12, 10, 19, 50), bis: ber(12, 10, 21, 20) }),
      eintrag({ id: K(102), status: 'abgelehnt', von: ber(12, 10, 21, 0), bis: ber(12, 10, 22, 0) }),
    ], 2026)
    const k = karteDeine(z, false)
    expect(k).toMatchObject({ zahl: '2:10', einheit: 'Std.', ton: 'grau', tun: 'Abgelehnt', tunArt: 'nein' })
    expect(k.zahl).not.toBe('0:00')
    expect(k.label).toContain('2:10 Stunden eingetragen')
    expect(k.label).toContain('Abgelehnt')
    // Ohne lesbare Zeit (nur in der Liste denkbar): ein Strich, keine Einheit
    const ohne = { ...z, eintraege: [{ ...z.eintraege[0], von: '', bis: '' }] }
    expect(karteDeine(ohne, false)).toMatchObject({ zahl: '–', einheit: '', ton: 'grau' })
    // Ein bestätigter Eintrag neben einem abgelehnten: bestätigt (grün), die abgelehnte Zeit zählt nicht
    const [m] = eigeneEinsaetze([eintrag({ id: K(103), status: 'bestaetigt' }), eintrag({ id: K(104), status: 'abgelehnt', von: ber(12, 10, 22, 0), bis: ber(12, 10, 23, 0) })], 2026)
    expect(karteDeine(m, false)).toMatchObject({ zahl: '1:30', ton: 'ok' })
  })
  it('Deine Einsätze: korrigiert (Werte weichen von der eigenen Angabe ab)', () => {
    const angabe = { funktion: 'truppfuehrer', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: K(3), ohne_fahrzeug: '', von: ber(12, 10, 19, 50), bis: ber(12, 10, 22, 0) }
    const [z] = eigeneEinsaetze([eintrag({ status: 'bestaetigt', angabe })], 2026)
    expect(karteDeine(z, false)).toMatchObject({ tun: 'Korrigiert', tunArt: 'ok', ton: 'ok' })
  })
  it('Deine Einsätze: Probe eingelassen und markiert', () => {
    const [z] = eigeneEinsaetze([eintrag({ status: 'bestaetigt' })], 2026)
    const k = karteDeine(z, true)
    expect(k).toMatchObject({ ton: 'probe', marke: 'Probe' })
    expect(k.label).toContain('Probealarm')
  })
  it('Deine Einsätze als Zeile (unter „Alle“): Zeit bestätigt und offen, Atemschutz, zuletzt die Uhrzeit', () => {
    const [z] = eigeneEinsaetze([
      eintrag({ id: K(101), status: 'bestaetigt', atemschutz: true, atemschutz_minuten: 20 }),
      eintrag({ id: K(102), von: ber(12, 10, 21, 30), bis: ber(12, 10, 22, 0) }),
    ], 2026)
    expect(deineZeile(z)).toMatchObject({ id: K(50), wochentag: 'Do', tag: '10', titel: 'B3 Wohnungsbrand', unter: '1 Std. 30 Min. · 30 Min. offen · Atemschutz · 19:50 Uhr', status: 'offen' })
  })

  it('Zu prüfen: Zahl der offenen Einsatzzeiten', () => {
    const [g] = zuPruefen([eintrag({ id: K(101) }), eintrag({ id: K(102), user_id: MAX, user_name: 'Max Mustermann' }), eintrag({ id: K(103), status: 'bestaetigt' })])
    const k = kartePruefen(g, false)
    expect(k).toMatchObject({ oben: 'Do 10.12.', zahl: '2', einheit: 'offen', tun: 'Prüfen', titel: 'B3 Wohnungsbrand', zeile: 'Nr. 2026-0417', ton: '' })
    expect(k.label).toContain('2 Einsatzzeiten offen')
    const [g1] = zuPruefen([eintrag({})])
    expect(kartePruefen(g1, true)).toMatchObject({ ton: 'probe', marke: 'Probe' })
    expect(kartePruefen(g1, false).label).toContain('1 Einsatzzeit offen')
  })
  it('Zu prüfen: Titel und Nummer aus dem Einsatz, die Kopie am Eintrag nur als Rückfall (langes Stichwort)', () => {
    // Über 60 Zeichen: die Kopie am Eintrag bleibt leer, die Karte hieße sonst „Einsatz 2026-0415“
    const lang = 'THL 3 Verkehrsunfall eingeklemmte Person Bundesstraße 13 zwischen Musterstadt und Beispielort'
    const [g] = zuPruefen([eintrag({ einsatz_id: K(51), einsatz_stichwort: '', einsatz_nummer: '2026-0415', einsatz_beginn: ber(12, 9, 7, 12) })])
    expect(kartePruefen(g, false)).toMatchObject({ titel: 'Einsatz 2026-0415', zeile: '' })
    const e = einsatz({ id: K(51), keyword: lang, unit: '2026-0415', alarm_am: ber(12, 9, 7, 12) })
    const k = kartePruefen(g, false, e)
    expect(k).toMatchObject({ titel: lang, zeile: 'Nr. 2026-0415', oben: 'Mi 09.12.' })
    expect(k.label).toContain(lang)
    expect(pruefenKopf(g, e).t?.zeit).toBe('07:12')
    // Einsatz ohne Alarmzeit und Datum: der Beginn von der Kopie am Eintrag
    expect(pruefenKopf(g, einsatz({ id: K(51), keyword: 'B1', created: '' })).t?.zeit).toBe('07:12')
    expect(pruefenKopf(g, null).titel).toBe('Einsatz 2026-0415')
  })

  it('Monat: läuft dunkel, FE2 als Marke, Probe eingelassen, abgebrochen', () => {
    expect(karteMonat(einsatz({ id: K(60), keyword: 'THL 1 Ölspur', unit: '2026-0419', alarm_am: ber(12, 11, 5, 38), status: 'aktiv', herkunft: 'fe2' })))
      .toMatchObject({ oben: 'Fr', zahl: '11', unter: 'Dez · 05:38', marke: 'Läuft', ton: 'dunkel', zeile: 'Nr. 2026-0419', tun: '' })
    expect(karteMonat(einsatz({ id: K(61), keyword: 'B3 Wohnungsbrand', unit: '2026-0417', alarm_am: ber(12, 10, 13, 8), herkunft: 'fe2' })))
      .toMatchObject({ marke: 'FE2', ton: '' })
    const p = karteMonat(einsatz({ id: K(62), keyword: 'Probealarm', unit: 'PROBE-0003', alarm_am: ber(12, 7, 19, 0), status: 'aktiv', herkunft: 'probe' }))
    expect(p).toMatchObject({ marke: 'Probe', ton: 'probe' })
    expect(karteMonat(einsatz({ id: K(63), unit: '2026-0400', alarm_am: ber(11, 30, 9, 0), status: 'abgebrochen' })))
      .toMatchObject({ marke: 'Abgebrochen', titel: 'Einsatz 2026-0400', zeile: '' })
  })
  it('Monat: nur der Tag bekannt (aus der Dokumentation), keine Uhrzeit erfunden', () => {
    expect(karteMonat(einsatz({ id: K(64), keyword: 'B1 Mülltonne', unit: '2026-0398', datum: '2026-11-28 12:00:00.000Z' })))
      .toMatchObject({ oben: 'Sa', zahl: '28', unter: 'Nov' })
  })
})

describe('Archiv-Zeile', () => {
  it('Tag wie im Kalender, Uhrzeit und Nummer', () => {
    expect(archivZeile(einsatz({ id: K(70), keyword: 'B1 Mülltonne', unit: '2026-0398', alarm_am: ber(11, 28, 18, 22) })))
      .toMatchObject({ wochentag: 'Sa', tag: '28', titel: 'B1 Mülltonne', unter: '18:22 Uhr · Nr. 2026-0398', marke: '', laeuft: false, abgebrochen: false })
  })
  it('Ohne Stichwort steht die Nummer nur im Titel; Herkunft und Stand', () => {
    const a = archivZeile(einsatz({ id: K(71), unit: '2026-0383', alarm_am: ber(11, 17, 2, 41), herkunft: 'fe2', status: 'abgebrochen' }))
    expect(a).toMatchObject({ titel: 'Einsatz 2026-0383', unter: '02:41 Uhr', marke: 'FE2', abgebrochen: true })
    expect(a.label).toContain('aus FE2')
    expect(archivZeile(einsatz({ id: K(72), keyword: 'RD 1', status: 'aktiv', alarm_am: ber(12, 11, 6, 10) })).laeuft).toBe(true)
  })
  it('Ohne jedes Datum: Strich, kein Absturz', () => {
    expect(archivZeile(einsatz({ id: K(73), keyword: 'B2', created: '' }))).toMatchObject({ wochentag: '', tag: '–', unter: '' })
  })
})

describe('Aufmacher: was gerade läuft', () => {
  type L = { id: string; b: number | null; p: boolean }
  const opt = { id: (x: L) => x.id, beginn: (x: L) => x.b, probe: (x: L) => x.p }
  it('Echte vor Proben, dann der neueste; „Auch laufend“ und weitere', () => {
    const w = laufendWahl<L>([
      { id: 'a', b: 100, p: false }, { id: 'b', b: 300, p: true }, { id: 'c', b: 200, p: false }, { id: 'd', b: null, p: false },
    ], opt)
    expect(w.aufmacher?.id).toBe('c')
    expect(w.auch?.id).toBe('a')
    expect(w.weitere).toBe(2)
  })
  it('Nichts läuft: leer', () => {
    expect(laufendWahl<L>([], opt)).toEqual({ aufmacher: null, auch: null, weitere: 0 })
  })

  it('Einsatzkraft: nur laufende, in die man sich noch eintragen kann; was oben steht, nicht noch einmal in der Reihe', () => {
    const oel = kurz({ id: K(80), nummer: '2026-0419', stichwort: 'THL 1 Ölspur', beginn: ber(12, 11, 5, 38), status: 'aktiv' })
    const rd = kurz({ id: K(81), nummer: '2026-0420', stichwort: 'RD 1', beginn: ber(12, 11, 6, 10), status: 'aktiv' })
    const alt = kurz({ id: K(82), stichwort: 'B2 Vergessen', beginn: ber(11, 1, 8, 0), status: 'aktiv' })
    const zukunft = kurz({ id: K(83), stichwort: 'Übung', beginn: pbZeit(JETZT + 30 * MINUTE), status: 'aktiv' })
    const zu = kurz({ id: K(84), stichwort: 'THL 1 Person in Aufzug', beginn: ber(12, 10, 19, 42) })
    const m = kraftStart({ kurz: [oel, rd, alt, zukunft, zu], eigene: [], eintragen: [rd, oel, zu], uid: LENA, jetzt: JETZT, probeIds: new Set() })
    expect(m.aufmacher?.id).toBe(K(81))
    expect(m.auch?.id).toBe(K(80))
    expect(m.weitere).toBe(0)
    expect(m.eingetragen).toBe(false)
    expect(m.zumEintragen.map(k => k.id)).toEqual([K(84)])
  })
  it('Einsatzkraft: eingetragen, wenn ein eigener Eintrag am Aufmacher hängt; Proben zuletzt', () => {
    const oel = kurz({ id: K(80), stichwort: 'THL 1 Ölspur', beginn: ber(12, 11, 5, 38), status: 'aktiv' })
    const probe = kurz({ id: K(85), stichwort: 'Probealarm', beginn: ber(12, 11, 9, 0), status: 'aktiv', probe: true })
    const m = kraftStart({ kurz: [probe, oel], eigene: [eintrag({ einsatz_id: K(80) })], eintragen: [probe], uid: LENA, jetzt: JETZT, probeIds: new Set() })
    expect(m.aufmacher?.id).toBe(K(80))
    expect(m.eingetragen).toBe(true)
    expect(m.auch?.id).toBe(K(85))
    expect(m.zumEintragen).toEqual([])
    // Der Eintrag einer anderen Person zählt nicht
    const n = kraftStart({ kurz: [oel], eigene: [eintrag({ einsatz_id: K(80), user_id: MAX })], eintragen: [], uid: LENA, jetzt: JETZT, probeIds: new Set() })
    expect(n.eingetragen).toBe(false)
  })
  it('Einsatzkraft: „Zum Eintragen“ mit laufenden vorn, echte vor Probealarmen, dann nach Zeit', () => {
    // Aufmacher und „Auch laufend“ sind schon oben; in der Reihe bleiben ein dritter laufender und eine neuere Probe
    const a = kurz({ id: K(70), stichwort: 'B 2 Brand Gartenhütte', beginn: ber(12, 11, 8, 0), status: 'aktiv' })
    const b = kurz({ id: K(71), stichwort: 'THL 1 Tier in Notlage', beginn: ber(12, 11, 7, 0), status: 'aktiv' })
    const c = kurz({ id: K(72), stichwort: 'THL 1 Ölspur', beginn: ber(12, 11, 5, 38), status: 'aktiv' })
    const probe = kurz({ id: K(73), stichwort: 'Probe THL 1', nummer: 'PROBE-0004', beginn: ber(12, 11, 9, 30), status: 'aktiv', probe: true })
    const rd = kurz({ id: K(74), stichwort: 'RD 1', beginn: ber(12, 11, 9, 45) })
    const zu = kurz({ id: K(75), stichwort: 'THL 1 Person in Aufzug', beginn: ber(12, 10, 19, 42) })
    // So liefert lib/zumEintragen: neueste zuerst
    const eintragen = [rd, probe, a, b, c, zu]
    const m = kraftStart({ kurz: [a, b, c, probe, rd, zu], eigene: [], eintragen, uid: LENA, jetzt: JETZT, probeIds: new Set() })
    expect([m.aufmacher?.id, m.auch?.id, m.weitere]).toEqual([K(70), K(71), 2])
    expect(m.zumEintragen.map(k => k.id)).toEqual([K(72), K(73), K(74), K(75)])
    // Probe nur über die Kennungen bekannt: genauso nach hinten
    const n = kraftStart({ kurz: [], eigene: [], eintragen: [{ ...probe, probe: false }, c, rd], uid: LENA, jetzt: JETZT, probeIds: new Set([K(73)]) })
    expect(n.zumEintragen.map(k => k.id)).toEqual([K(72), K(73), K(74)])
  })
  it('laufendeVorn: laufende sortiert vorn, der Rest in seiner Reihenfolge, leere Werte fallen weg', () => {
    type L = { id: string; b: number | null; p: boolean; l: boolean }
    const o = { id: (x: L) => x.id, beginn: (x: L) => x.b, probe: (x: L) => x.p, laeuft: (x: L) => x.l }
    const liste: L[] = [
      { id: 'r1', b: 500, p: false, l: false }, { id: 'p', b: 400, p: true, l: true }, { id: 'e1', b: 300, p: false, l: true },
      { id: 'r2', b: 600, p: true, l: false }, { id: 'e2', b: 350, p: false, l: true },
    ]
    expect(laufendeVorn([...liste, null as unknown as L], o).map(x => x.id)).toEqual(['e2', 'e1', 'p', 'r1', 'r2'])
    expect(laufendeVorn<L>([], o)).toEqual([])
  })
  it('Einsatzkraft: Probe auch über die Kennungen erkannt', () => {
    const a = kurz({ id: K(86), stichwort: 'Probealarm', beginn: ber(12, 11, 9, 0), status: 'aktiv' })
    const b = kurz({ id: K(87), stichwort: 'B1', beginn: ber(12, 11, 7, 0), status: 'aktiv' })
    expect(kraftStart({ kurz: [a, b], eigene: [], eintragen: [], uid: LENA, jetzt: JETZT, probeIds: new Set([K(86)]) }).aufmacher?.id).toBe(K(87))
  })

  it('Text: Einsatzkraft mit Tag, Nummer und „du bist eingetragen“', () => {
    const t = beginnTeile(ber(12, 11, 5, 38))
    expect(aufmacherText({ t, jetzt: JETZT, stichwort: 'THL 1 Ölspur', nummer: '2026-0419', mitTag: true, eingetragen: true }))
      .toEqual({ kicker: 'Läuft seit 05:38 Uhr', zusatz: '', code: 'THL 1', rest: 'Ölspur', zeile: 'Fr. 11.12. · Nr. 2026-0419 · du bist eingetragen' })
  })
  it('Text: Führung mit Herkunft, Fahrzeugen (höchstens zwei und +N) und offenen Einträgen', () => {
    const t = beginnTeile(ber(12, 11, 5, 38))
    expect(aufmacherText({ t, jetzt: JETZT, stichwort: 'THL 1 Ölspur', nummer: '2026-0419', fe2: true, fahrzeuge: ['40/1', '40/2', 'ELW'], offen: 2 }))
      .toEqual({ kicker: 'Läuft seit 05:38 Uhr', zusatz: 'aus FE2', code: 'THL 1', rest: 'Ölspur', zeile: 'Nr. 2026-0419 · 40/1, 40/2 +1 · 2 Einträge offen' })
    expect(aufmacherText({ t, jetzt: JETZT, stichwort: 'RD 1', nummer: '', fahrzeuge: ['40/1'], offen: 1 }).zeile).toBe('40/1 · 1 Eintrag offen')
  })
  it('Text: ohne Stichwort die Nummer als Titel, ohne Beginn nur „Läuft“', () => {
    expect(aufmacherText({ t: null, jetzt: JETZT, stichwort: '', nummer: '2026-0419' })).toEqual({ kicker: 'Läuft', zusatz: '', code: '', rest: 'Einsatz 2026-0419', zeile: '' })
    expect(aufmacherText({ t: null, jetzt: JETZT, stichwort: '', nummer: '' }).rest).toBe('Einsatz')
  })
})

describe('Monate, Monatsreihe und Archiv der Führung', () => {
  const dez1 = einsatz({ id: K(1), keyword: 'THL 1 Person in Aufzug', unit: '2026-0418', alarm_am: ber(12, 10, 19, 42) })
  const dez2 = einsatz({ id: K(2), keyword: 'THL 2 Baum auf Fahrbahn', unit: '2026-0416', alarm_am: ber(12, 9, 21, 14) })
  const oel = einsatz({ id: K(3), keyword: 'THL 1 Ölspur', unit: '2026-0419', alarm_am: ber(12, 11, 5, 38), status: 'aktiv' })
  const nov = (n: number, tag: number) => einsatz({ id: K(100 + n), keyword: `B${n}`, unit: `2026-03${n}`, alarm_am: ber(11, tag, 10, 0) })
  const okt = einsatz({ id: K(200), keyword: 'B1', unit: '2026-0300', alarm_am: ber(10, 3, 10, 0) })
  const sep = einsatz({ id: K(201), keyword: 'B1', unit: '2026-0290', alarm_am: ber(9, 3, 10, 0) })

  it('Je Monat nach deutscher Zeit, neueste zuerst, ohne Datum zuletzt', () => {
    // 30.11. 23:30 UTC ist der 1.12. nach deutscher Zeit
    const grenze = einsatz({ id: K(5), keyword: 'B1', alarm_am: '2026-11-30 23:30:00.000Z' })
    const ohne = einsatz({ id: K(6), keyword: 'B9', created: '' })
    const m = jeMonat([okt, ohne, grenze, dez1, nov(1, 5)])
    expect(m.map(x => x.titel)).toEqual(['Dezember 2026', 'November 2026', 'Oktober 2026', 'Ohne Datum'])
    expect(m[0].einsaetze.map(e => e.id)).toEqual([K(1), K(5)])
  })

  it('Reihe: der neueste Monat, laufende vorn; Archiv ohne diesen Monat und ohne laufende', () => {
    const m = fuehrungStart([sep, nov(1, 5), dez2, oel, nov(2, 20), dez1, okt])
    expect(m.aufmacher?.id).toBe(K(3))
    expect(m.reihe?.titel).toBe('Dezember 2026')
    expect(m.reihe?.einsaetze.map(e => e.id)).toEqual([K(3), K(1), K(2)])
    expect(m.reihe?.mehr).toBe(0)
    expect(m.archiv.map(x => x.titel)).toEqual(['November 2026', 'Oktober 2026', 'September 2026'])
    expect(m.archiv[0].einsaetze.map(e => e.id)).toEqual([K(102), K(101)])
  })
  it('Ein vergessener laufender Einsatz aus einem älteren Monat steht vorn in der Reihe, nicht im Archiv', () => {
    const vergessen = einsatz({ id: K(7), keyword: 'B2 Vergessen', alarm_am: ber(10, 20, 10, 0), status: 'aktiv' })
    const m = fuehrungStart([dez1, vergessen, okt])
    expect(m.reihe?.einsaetze.map(e => e.id)).toEqual([K(7), K(1)])
    expect(m.archiv.map(x => x.titel)).toEqual(['Oktober 2026'])
    expect(m.archiv[0].einsaetze.map(e => e.id)).toEqual([K(200)])
    // Ein Monat nur mit einem laufenden fällt im Archiv weg
    expect(fuehrungStart([dez1, vergessen]).archiv).toEqual([])
  })
  it('Höchstens REIHE_MAX Karten, alle unter „Alle“', () => {
    const viele = Array.from({ length: REIHE_MAX + 3 }, (_, i) => einsatz({ id: K(300 + i), keyword: `B${i}`, alarm_am: ber(12, 1 + (i % 10), 8, i) }))
    const r = fuehrungStart(viele).reihe!
    expect(r.karten).toHaveLength(REIHE_MAX)
    expect(r.einsaetze).toHaveLength(REIHE_MAX + 3)
    expect(r.mehr).toBe(3)
  })
  it('Reihe: ein neuer Probealarm steht nach den echten laufenden (wie beim Aufmacher), die übrigen nach Zeit', () => {
    const gartenhuette = einsatz({ id: K(10), keyword: 'B 2 Brand Gartenhütte', alarm_am: ber(12, 11, 8, 0), status: 'aktiv' })
    const probe = einsatz({ id: K(11), keyword: 'Probe THL 1', unit: 'PROBE-0004', alarm_am: ber(12, 11, 9, 30), status: 'aktiv', herkunft: 'probe' })
    const tier = einsatz({ id: K(12), keyword: 'THL 1 Tier in Notlage', alarm_am: ber(12, 11, 7, 0), status: 'aktiv' })
    const altProbe = einsatz({ id: K(13), keyword: 'Probealarm', unit: 'PROBE-0001', alarm_am: ber(12, 10, 19, 0), herkunft: 'probe' })
    const m = fuehrungStart([tier, probe, dez1, altProbe, gartenhuette])
    expect(m.aufmacher?.id).toBe(K(10))
    expect(m.reihe?.einsaetze.map(e => e.id)).toEqual([K(10), K(12), K(11), K(1), K(13)])
    // Die Suche ordnet die laufenden genauso
    expect(fuehrungSuche([tier, probe, gartenhuette], 'thl', {})[0].einsaetze.map(e => e.id)).toEqual([K(12), K(11)])
  })
  it('Keine Einsätze: keine Reihe, kein Archiv, kein Aufmacher', () => {
    expect(fuehrungStart([])).toEqual({ aufmacher: null, auch: null, weitere: 0, reihe: null, archiv: [] })
  })
  it('Aufmacher der Führung: echte vor Proben, jedes Alter', () => {
    const probe = einsatz({ id: K(8), keyword: 'Probealarm', alarm_am: ber(12, 11, 9, 0), status: 'aktiv', herkunft: 'probe' })
    const alt = einsatz({ id: K(9), keyword: 'B2', alarm_am: ber(9, 1, 9, 0), status: 'aktiv' })
    const m = fuehrungStart([probe, alt])
    expect(m.aufmacher?.id).toBe(K(9))
    expect(m.auch?.id).toBe(K(8))
  })

  it('Suche über alle Einsätze: laufende als eigene Gruppe vorn, dann je Monat; auch über den Ort aus dem Bericht', () => {
    const t = fuehrungSuche([dez1, oel, okt, nov(1, 5)], 'thl', {})
    expect(t.map(x => x.titel)).toEqual(['Laufend', 'Dezember 2026'])
    expect(t[0].einsaetze.map(e => e.id)).toEqual([K(3)])
    expect(fuehrungSuche([dez1, okt], 'Hauptstraße', { [K(200)]: 'Hauptstraße 5, Musterstadt' }).map(x => x.einsaetze[0].id)).toEqual([K(200)])
    expect(fuehrungSuche([dez1], 'gibtesnicht', {})).toEqual([])
  })

  it('Archiv: erster Monat kurz (drei und „N weitere“), die übrigen zugeklappt in einem Bündel', () => {
    const monate: Monat[] = [
      { schluessel: '2026-11', titel: 'November 2026', einsaetze: [1, 2, 3, 4, 5, 6].map(n => nov(n, 20 - n)) },
      { schluessel: '2026-10', titel: 'Oktober 2026', einsaetze: [okt] },
      { schluessel: '2026-09', titel: 'September 2026', einsaetze: [sep] },
    ]
    const b = archivBloecke(monate, {})
    expect(b).toHaveLength(2)
    expect(b[0]).toMatchObject({ art: 'offen', weitere: 3 })
    if (b[0].art === 'offen') expect(b[0].zeigen).toHaveLength(ARCHIV_KURZ)
    expect(b[1]).toMatchObject({ art: 'zu' })
    if (b[1].art === 'zu') expect(b[1].monate.map(m => m.titel)).toEqual(['Oktober 2026', 'September 2026'])
  })
  it('Archiv: fehlt nur einer, steht er gleich da; gewählte Monate offen oder zu', () => {
    const vier: Monat = { schluessel: '2026-11', titel: 'November 2026', einsaetze: [1, 2, 3, 4].map(n => nov(n, 20 - n)) }
    const b = archivBloecke([vier], {})
    expect(b[0]).toMatchObject({ art: 'offen', weitere: 0 })
    if (b[0].art === 'offen') expect(b[0].zeigen).toHaveLength(4)
    const monate: Monat[] = [vier, { schluessel: '2026-10', titel: 'Oktober 2026', einsaetze: [okt] }, { schluessel: '2026-09', titel: 'September 2026', einsaetze: [sep] }]
    // Oktober aufgeklappt trennt die zugeklappten Monate davor und danach
    const c = archivBloecke(monate, { '2026-11': 'zu', '2026-10': 'voll' })
    expect(c.map(x => x.art)).toEqual(['zu', 'offen', 'zu'])
  })
  it('Archiv bei der Suche: jeder Monat ganz', () => {
    const sechs: Monat = { schluessel: '2026-11', titel: 'November 2026', einsaetze: [1, 2, 3, 4, 5, 6].map(n => nov(n, 20 - n)) }
    const b = archivBloecke([sechs, { schluessel: '2026-10', titel: 'Oktober 2026', einsaetze: [okt] }], { '2026-11': 'zu' }, true)
    expect(b.map(x => x.art)).toEqual(['offen', 'offen'])
    if (b[0].art === 'offen') expect(b[0].weitere).toBe(0)
  })
  it('Texte: „N weitere im …“, Anzahl der Einsätze', () => {
    expect(weitereText({ schluessel: '2026-11' }, 8)).toBe('8 weitere im November')
    expect(weitereText({ schluessel: '2026-03' }, 2)).toBe('2 weitere im März')
    expect(weitereText({ schluessel: 'ohne' }, 2)).toBe('2 weitere ohne Datum')
    expect(weitereText({ schluessel: 'laufend' }, 3)).toBe('3 weitere laufende')
    expect(einsaetzeText(1)).toBe('1 Einsatz')
    expect(einsaetzeText(9)).toBe('9 Einsätze')
  })
  it('einsatzTeile: Alarmzeit, sonst Datum, sonst angelegt', () => {
    expect(einsatzTeile(einsatz({ id: K(1), alarm_am: ber(12, 11, 5, 38), datum: '2026-12-01 12:00:00.000Z' }))?.zeit).toBe('05:38')
    expect(einsatzTeile(einsatz({ id: K(1), datum: '2026-12-01 12:00:00.000Z' }))).toMatchObject({ nurTag: true, tag: '01' })
    expect(einsatzTeile(einsatz({ id: K(1), created: '2026-12-02 08:00:00.000Z' }))).toMatchObject({ tag: '02', zeit: '09:00' })
    expect(einsatzTeile(einsatz({ id: K(1), created: '' }))).toBeNull()
  })
})

describe('Welche Reihen erscheinen', () => {
  it('Einsatzkraft: „Zum Eintragen“ mit Karten, ruhig leer, oder aus, wenn der Aufmacher auf den Eintrag wartet', () => {
    expect(kraftReihen({ zumEintragen: 2, deine: 0, aufmacherOffen: true })).toEqual({ eintragen: 'reihe', deine: 'leer' })
    expect(kraftReihen({ zumEintragen: 0, deine: 3, aufmacherOffen: true })).toEqual({ eintragen: 'aus', deine: 'reihe' })
    expect(kraftReihen({ zumEintragen: 0, deine: 3, aufmacherOffen: false })).toEqual({ eintragen: 'leer', deine: 'reihe' })
  })
  it('Führung: „Zu prüfen“ nur mit offenen Zeiten, Monat und Archiv nur mit Einsätzen, Suche bleibt beim Suchen', () => {
    expect(fuehrungReihen({ pruefen: 2, anwesenheitGeladen: true, einsaetze: 5, suche: false })).toEqual({ pruefen: 'reihe', monat: 'reihe', archiv: true })
    expect(fuehrungReihen({ pruefen: 2, anwesenheitGeladen: false, einsaetze: 5, suche: false }).pruefen).toBe('aus')
    expect(fuehrungReihen({ pruefen: 0, anwesenheitGeladen: true, einsaetze: 0, suche: false })).toEqual({ pruefen: 'aus', monat: 'leer', archiv: false })
    expect(fuehrungReihen({ pruefen: 0, anwesenheitGeladen: true, einsaetze: 0, suche: true })).toEqual({ pruefen: 'aus', monat: 'aus', archiv: true })
  })
  it('Weiteres: Zeile „Einstellungen“ kurz (passt am Telefon in eine Zeile)', () => {
    expect(einstellungenKurz({ modus: 'gruppenfuehrer', geofence: { an: true }, fe2: { an: true } })).toBe('Gruppenführer trägt ein, Standorte, FE2')
    expect(einstellungenKurz({ modus: 'selbst', geofence: { an: false }, fe2: null })).toBe('Selbst eintragen')
    expect(einstellungenKurz({ modus: 'selbst', geofence: { an: true }, fe2: { an: false } })).toBe('Selbst eintragen, Standorte')
    expect(einstellungenKurz({ modus: 'selbst', geofence: { an: false }, fe2: null }, true)).toBe('Wer einträgt, Standorte, FE2')
    expect(einstellungenKurz(null)).toBe('Wer einträgt, Standorte, FE2')
    expect(einstellungenKurz({ modus: 'gruppenfuehrer', geofence: { an: true }, fe2: { an: true } }).length).toBeLessThanOrEqual(40)
  })
  it('„Alle“ erst ab ALLE_AB Karten', () => {
    expect(alleZeigen(ALLE_AB - 1)).toBe(false)
    expect(alleZeigen(ALLE_AB)).toBe(true)
    expect(alleZeigen(NaN)).toBe(false)
  })
  it('Prüfgrenze Eintragen: genau 30 Tage noch, danach nicht mehr (Aufmacher der Einsatzkraft)', () => {
    const b = JETZT - 30 * TAG
    const genau = kurz({ id: K(90), stichwort: 'B1', beginn: pbZeit(b), status: 'aktiv' })
    expect(kraftStart({ kurz: [genau], eigene: [], eintragen: [], uid: LENA, jetzt: JETZT, probeIds: new Set() }).aufmacher?.id).toBe(K(90))
    const drueber = kurz({ id: K(91), stichwort: 'B1', beginn: pbZeit(b - MINUTE), status: 'aktiv' })
    expect(kraftStart({ kurz: [drueber], eigene: [], eintragen: [], uid: LENA, jetzt: JETZT, probeIds: new Set() }).aufmacher).toBeNull()
  })
})
