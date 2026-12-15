// Ein Einsatz und die Unterseiten im Entwurf A mit Tiefe (Owner, 11.12.2026; src/pages/einsaetze/ansicht.ts): Zeile im
// Kopf statt Pillen, Stärke im Aufmacher, Karten der Fahrzeuge, Zeilen der Fahrten und Personen, Gruppen der
// Anwesenheit, Zeiten im Bericht, Satz unter „Einsatz löschen“. Zeiten nach deutscher Zeit (Winter UTC+1, Sommer UTC+2).
// Testdaten erfunden: Feuerwehr Musterstadt, Erika Mustermann, Max Mustermann, Gerd Wart, HLF 20 „Florian Musterstadt 40/1“.
import { describe, expect, it } from 'vitest'
import {
  anzahlWert, berichtZeiten, eigeneZeile, einsatzKopf, endeHinweis, fahrtZeile, fahrzeugeImEinsatz, funkKurz, gruppeKopf, karteFahrzeug, kmText, namenKurz,
  nachMonat, personZeile, staerkeFolge, tagVon, zeitKurz, zeitspanne,
} from '../../pages/einsaetze/ansicht'
import { beginnTeile, tagTeile } from '../../pages/einsaetze/start'
import { jeFahrzeug } from '../../pages/einsaetze/rechnung'
import type { EdAnwesenheit, EdFahrt, EdFahrzeug } from '../einsatzdoku/typen'
import { pbZeit } from '../einsatzdoku/zeit'

const K = (n: number) => String(n).padStart(15, 'a')
const ERIKA = K(1), MAX = K(2), GERD = K(3)
const HLF = K(10), MTW = K(11), ANH = K(12)
/** Deutsche Winterzeit: Stunde h am 10.12.2026 */
const am10 = (h: number, m = 0) => pbZeit(Date.UTC(2026, 11, 10, h - 1, m))
const am11 = (h: number, m = 0) => pbZeit(Date.UTC(2026, 11, 11, h - 1, m))
const TAG10 = '2026-12-10'

const STAMM: Partial<EdFahrzeug>[] = [
  { id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' },
  { id: MTW, name: 'MTW', funkrufname: 'Florian Musterstadt 11/1' },
  { id: ANH, name: 'Anhänger Ölwehr', ohne_km: true },
]

function e(x: Partial<EdAnwesenheit>): Partial<EdAnwesenheit> {
  return { id: K(100), einsatz_id: K(50), user_id: ERIKA, user_name: 'Erika Mustermann', funktion: 'truppmann', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: HLF, fahrzeug_name: 'HLF 20', von: am10(13, 8), bis: am10(15, 8), status: 'offen', ...x }
}
function fahrt(x: Partial<EdFahrt>): Partial<EdFahrt> {
  return { id: K(200), fahrzeug_id: HLF, fahrzeug_name: 'HLF 20', art: 'einsatz', einsatz_id: K(50), beginn: am10(13, 8), ende: am10(15, 10), km_beginn: 48210, km_ende: 48224, ...x }
}

describe('Kopf: eine Textzeile statt Pillen', () => {
  it('am selben Tag: „Do. 10.12.2026, 13:08 bis 15:08 Uhr“', () => {
    expect(zeitspanne(beginnTeile(am10(13, 8)), am10(15, 8))).toBe('Do. 10.12.2026, 13:08 bis 15:08 Uhr')
  })
  it('über Mitternacht mit dem zweiten Tag', () => {
    expect(zeitspanne(beginnTeile(am10(23, 10)), am11(1, 30))).toBe('Do. 10.12.2026, 23:10 bis Fr. 11.12., 01:30 Uhr')
  })
  it('ohne Ende nur der Beginn; Ende gleich Beginn ebenso', () => {
    expect(zeitspanne(beginnTeile(am10(5, 38)), '')).toBe('Do. 10.12.2026, 05:38 Uhr')
    expect(zeitspanne(beginnTeile(am10(5, 38)), am10(5, 38))).toBe('Do. 10.12.2026, 05:38 Uhr')
  })
  it('nur der Tag bekannt: keine Uhrzeit erfinden, ein Ende als „Ende …“', () => {
    const t = beginnTeile('2026-12-10')
    expect(t?.nurTag).toBe(true)
    expect(zeitspanne(t, '')).toBe('Do. 10.12.2026')
    expect(zeitspanne(t, am10(18, 0))).toBe('Do. 10.12.2026, Ende 18:00 Uhr')
  })
  it('Sommerzeit: 18.07.2026 14:05 deutscher Zeit ist 12:05 UTC (genau 12:00 UTC hieße: nur der Tag)', () => {
    expect(zeitspanne(beginnTeile(pbZeit(Date.UTC(2026, 6, 18, 12, 5))), pbZeit(Date.UTC(2026, 6, 18, 13, 45)))).toBe('Sa. 18.07.2026, 14:05 bis 15:45 Uhr')
  })
  it('ohne Beginn: leer', () => {
    expect(zeitspanne(null, am10(15))).toBe('')
  })
  it('Stand und Herkunft in Versalien, Probe als eigene Marke, unbekannter Stand fällt weg', () => {
    const t = beginnTeile(am10(13, 8))
    expect(einsatzKopf({ status: 'abgeschlossen', herkunft: 'FE2', t, ende: am10(15, 8) })).toEqual({ marken: ['Abgeschlossen', 'FE2'], probe: false, zeit: 'Do. 10.12.2026, 13:08 bis 15:08 Uhr' })
    expect(einsatzKopf({ status: 'aktiv', herkunft: 'Probe', t, ende: '' })).toEqual({ marken: ['Läuft'], probe: true, zeit: 'Do. 10.12.2026, 13:08 Uhr' })
    expect(einsatzKopf({ status: '', herkunft: '', t: null, ende: '' })).toEqual({ marken: [], probe: false, zeit: '' })
    expect(einsatzKopf({ status: 'abgebrochen', herkunft: '', t, ende: '' }).marken).toEqual(['Abgebrochen'])
  })
})

describe('Aufmacher mit der Stärke', () => {
  const vier = [
    e({ id: K(101), user_id: ERIKA, status: 'bestaetigt', funktion: 'gruppenfuehrer' }),
    e({ id: K(102), user_id: GERD }),
    e({ id: K(103), user_id: MAX, funktion: 'truppfuehrer' }),
    e({ id: K(104), user_id: MAX, fahrzeug_id: MTW, fahrzeug_name: 'MTW', von: am10(15, 18), bis: am10(15, 48) }),
  ]
  it('Überblick: „3 Einsatzzeiten offen“, darunter Einträge und Einsatzdauer', () => {
    expect(staerkeFolge(vier, { ueberblick: true, alarm: am10(13, 8), ende: am10(15, 8) })).toEqual({ zahl: 3, text: 'Einsatzzeiten offen', zeile: '4 Einträge, 2 Std. Einsatzdauer', offen: 3, eintraege: 4 })
  })
  it('Reiter Anwesenheit: „3 von 4 Einträgen offen“, ohne Einsatzdauer', () => {
    const f = staerkeFolge(vier, { ueberblick: false, alarm: am10(13, 8), ende: am10(15, 8) })
    expect(f.zahl).toBe(3)
    expect(f.text).toBe('von 4 Einträgen offen')
    expect(f.zeile).toBe('')
  })
  it('eine offene: Einzahl', () => {
    expect(staerkeFolge([e({})], { ueberblick: true }).text).toBe('Einsatzzeit offen')
    expect(staerkeFolge([e({})], { ueberblick: false }).text).toBe('von 1 Eintrag offen')
  })
  it('alles geprüft: keine rote Zahl; abgelehnte stehen dabei', () => {
    const f = staerkeFolge([e({ status: 'bestaetigt' }), e({ id: K(105), user_id: MAX, status: 'abgelehnt' })], { ueberblick: true, alarm: am10(13, 8), ende: am10(13, 53) })
    expect(f).toEqual({ zahl: 0, text: 'Alle 2 Einträge geprüft', zeile: '2 Einträge, 1 abgelehnt, 45 Min. Einsatzdauer', offen: 0, eintraege: 2 })
    expect(staerkeFolge([e({ status: 'bestaetigt' })], { ueberblick: false }).text).toBe('Der Eintrag ist geprüft')
  })
  it('niemand eingetragen; Einsatzdauer nur mit Alarm und späterem Ende', () => {
    expect(staerkeFolge([], { ueberblick: true, alarm: am10(13), ende: am10(14, 30) })).toEqual({ zahl: 0, text: 'Noch niemand eingetragen', zeile: '1 Std. 30 Min. Einsatzdauer', offen: 0, eintraege: 0 })
    expect(staerkeFolge([], { ueberblick: true, alarm: am10(13), ende: '' }).zeile).toBe('')
    expect(staerkeFolge([], { ueberblick: true, alarm: am10(13), ende: am10(12) }).zeile).toBe('')
  })
})

describe('Fahrzeuge am Einsatz', () => {
  it('kurzer Funkrufname fürs Plakat', () => {
    expect(funkKurz('Florian Musterstadt 40/1')).toBe('40/1')
    expect(funkKurz('Rotkreuz Musterstadt 71/83-1')).toBe('71/83-1')
    expect(funkKurz('MTW')).toBe('MTW')
    expect(funkKurz('HLF 20')).toBe('20')
    expect(funkKurz('Anhänger Ölwehr')).toBe('')
    expect(funkKurz('')).toBe('')
    expect(funkKurz('40/1')).toBe('40/1')
  })
  it('Reihenfolge: am Einsatz, dann aus Fahrten und Anwesenheit nach Stammdaten, zuletzt Namen aus dem Alarm', () => {
    const l = fahrzeugeImEinsatz({
      amEinsatz: { fahrzeuge: [{ id: MTW, name: 'MTW', funkrufname: 'Florian Musterstadt 11/1' }], unbekannt: ['DLK 23/1'] },
      fahrten: [fahrt({ fahrzeug_id: ANH, fahrzeug_name: 'Anhänger Ölwehr' })],
      eintraege: [e({ fahrzeug_id: HLF }), e({ id: K(106), user_id: MAX, fahrzeug_id: HLF }), e({ id: K(107), user_id: MAX, fahrzeug_id: HLF, von: am10(16), bis: am10(17) })],
      stamm: STAMM,
    })
    expect(l.map(x => x.name)).toEqual(['MTW', 'HLF 20', 'Anhänger Ölwehr', 'DLK 23/1'])
    expect(l[1].personen).toBe(2)
    expect(l[2].ohneKm).toBe(true)
    expect(l[3]).toMatchObject({ id: '', ausAlarm: true })
  })
  it('abgelehnte Einträge bringen kein Fahrzeug und zählen nicht als Person', () => {
    const l = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [], unbekannt: [] }, fahrten: [], eintraege: [e({ status: 'abgelehnt' })], stamm: STAMM })
    expect(l).toEqual([])
  })
  it('Karte mit bestätigter Fahrt: Name oben, Funkrufname groß, Zeit und Kilometer', () => {
    const [x] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [{ id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }], unbekannt: [] }, fahrten: [fahrt({ bestaetigt_am: am10(18) })], eintraege: [e({}), e({ id: K(108), user_id: MAX }), e({ id: K(109), user_id: GERD })], stamm: STAMM })
    const k = karteFahrzeug(x, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })
    expect(k).toMatchObject({ oben: 'HLF 20', zahl: '40/1', unter: '3 Personen', titel: 'Florian Musterstadt 40/1', zeile: '13:08 bis 15:10 · 14 km', tun: 'Fahrt bestätigt', tunArt: 'ok', ton: '', marke: '' })
    expect(k.label).toContain('Florian Musterstadt 40/1')
  })
  it('automatischer Entwurf: „ab 15:18 · automatisch“, Kilometer fehlen (ohne Kilometer: noch auszufüllen)', () => {
    const entwurf = fahrt({ fahrzeug_id: MTW, beginn: am10(15, 18), ende: '', km_beginn: 0, km_ende: 0, automatisch: true, entwurf: true })
    const [x] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [{ id: MTW, name: 'MTW', funkrufname: 'Florian Musterstadt 11/1' }], unbekannt: [] }, fahrten: [entwurf], eintraege: [], stamm: STAMM })
    expect(karteFahrzeug(x, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })).toMatchObject({ zahl: '11/1', zeile: 'ab 15:18 · automatisch', tun: 'Kilometer fehlen', unter: '' })
    const [a] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [], unbekannt: [] }, fahrten: [{ ...entwurf, fahrzeug_id: ANH }], eintraege: [], stamm: STAMM })
    expect(karteFahrzeug(a, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true }).tun).toBe('Noch auszufüllen')
  })
  it('automatischer Entwurf mit Ende (Einsatz beendet): nur „ab …“ und „automatisch“ auf der Karte, die volle Zeit im Label', () => {
    const entwurf = fahrt({ fahrzeug_id: MTW, beginn: am10(14, 39), ende: am10(16, 39), km_beginn: 0, km_ende: 0, automatisch: true, entwurf: true })
    const [x] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [{ id: MTW, name: 'MTW', funkrufname: 'Florian Musterstadt 11/1' }], unbekannt: [] }, fahrten: [entwurf], eintraege: [], stamm: STAMM })
    const k = karteFahrzeug(x, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })
    expect(k).toMatchObject({ zeile: 'ab 14:39 · automatisch', tun: 'Kilometer fehlen' })
    // Kurz genug für die Karte am Telefon (Entwurf: „ab 15:18 · automatisch“)
    expect(k.zeile.length).toBeLessThanOrEqual('ab 15:18 · automatisch'.length)
    expect(k.label).toContain('14:39 bis 16:39 · automatisch angelegt')
    // Eine ausgefüllte Fahrt behält ihre volle Zeit
    const [y] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [], unbekannt: [] }, fahrten: [fahrt({ beginn: am10(14, 39), ende: am10(16, 39) })], eintraege: [], stamm: STAMM })
    expect(karteFahrzeug(y, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true }).zeile).toBe('14:39 bis 16:39 · 14 km')
  })
  it('laufende Fahrt dunkel, ohne Fahrt „Fahrt eintragen“ (ohne Fahrtenbuch leise), Probe eingelassen', () => {
    const [x] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [{ id: HLF, name: 'HLF 20', funkrufname: '' }], unbekannt: [] }, fahrten: [fahrt({ ende: '', km_ende: 0 })], eintraege: [], stamm: [] })
    expect(karteFahrzeug(x, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })).toMatchObject({ oben: '', zahl: '20', titel: 'HLF 20', zeile: 'ab 13:08', tun: 'Fahrt läuft', ton: 'dunkel', marke: 'Läuft' })
    const [y] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [{ id: MTW, name: 'MTW', funkrufname: '' }], unbekannt: [] }, fahrten: [], eintraege: [], stamm: [] })
    expect(karteFahrzeug(y, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })).toMatchObject({ zahl: 'MTW', zeile: '', tun: 'Fahrt eintragen', tunArt: '' })
    expect(karteFahrzeug(y, { bezugTag: TAG10, probe: true, mitFahrtenbuch: false })).toMatchObject({ tun: 'Keine Fahrt', tunArt: 'still', ton: 'probe' })
    // Solange das Fahrtenbuch lädt oder fehlt: nichts über Fahrten behaupten
    expect(karteFahrzeug(y, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true, fahrtenBekannt: false })).toMatchObject({ tun: '', tunArt: '' })
  })
  it('fertige, nicht bestätigte Fahrt; mehrere Fahrten; Fahrt am nächsten Tag mit Tag', () => {
    const [x] = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [], unbekannt: [] }, fahrten: [fahrt({}), fahrt({ id: K(201), beginn: am11(1, 10), ende: am11(2, 0), km_beginn: 48230, km_ende: 48241 })], eintraege: [], stamm: STAMM })
    const k = karteFahrzeug(x, { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })
    expect(k.zeile).toBe('2 Fahrten · Fr. 11.12., 01:10 bis 02:00 · 11 km')
    expect(k).toMatchObject({ tun: 'Noch nicht bestätigt', tunArt: 'still' })
  })
  it('Name aus dem Alarm: keinem Fahrzeug zugeordnet', () => {
    const l = fahrzeugeImEinsatz({ amEinsatz: { fahrzeuge: [], unbekannt: ['Florian Nachbarort 44/1'] }, fahrten: [], eintraege: [], stamm: [] })
    expect(karteFahrzeug(l[0], { bezugTag: TAG10, probe: false, mitFahrtenbuch: true })).toMatchObject({ oben: 'Aus dem Alarm', zahl: '44/1', titel: 'Florian Nachbarort 44/1', zeile: 'Nicht zugeordnet', tun: '' })
  })
  it('Kilometer nur mit Beginn und späterem Ende', () => {
    expect(kmText(fahrt({}))).toBe('14 km')
    expect(kmText(fahrt({ km_beginn: 99500, km_ende: 101250 }))).toBe('1.750 km')
    expect(kmText(fahrt({ km_ende: 0 }))).toBe('')
    expect(kmText(fahrt({ km_ende: 48000 }))).toBe('')
  })
  it('Zeile einer Fahrt: Zeit, Kilometer, Fahrer, Personen; Stand als Marke', () => {
    expect(fahrtZeile(fahrt({ fahrer_name: 'Gerd Wart', bestaetigt_am: am10(18) }), { fahrzeug: 'Florian Musterstadt 40/1 (HLF 20)', bezugTag: TAG10, personen: 3 }))
      .toEqual({ titel: 'Florian Musterstadt 40/1 (HLF 20)', unter: '13:08 bis 15:10 · 14 km · Fahrer Gerd Wart · 3 Personen', marke: 'bestätigt', label: 'Florian Musterstadt 40/1 (HLF 20), 13:08 bis 15:10 · 14 km · Fahrer Gerd Wart · 3 Personen, bestätigt' })
    expect(fahrtZeile(fahrt({ automatisch: true, entwurf: true, ende: '', km_beginn: 0, km_ende: 0, fahrer_name: '' }), { fahrzeug: '', bezugTag: TAG10, personen: 0 }))
      .toMatchObject({ titel: 'HLF 20', unter: 'ab 13:08 · Kilometer fehlen', marke: 'automatisch' })
    expect(fahrtZeile(fahrt({ ende: '' }), { fahrzeug: 'HLF 20', bezugTag: TAG10, personen: 0 }).marke).toBe('läuft')
    expect(fahrtZeile(fahrt({}), { fahrzeug: 'HLF 20', bezugTag: '', personen: 0 }).unter).toBe('Do. 10.12., 13:08 bis 15:10 · 14 km')
  })
})

describe('Anwesenheit: Gruppen und Personen', () => {
  it('Zeit kurz: am Tag des Einsatzes ohne Datum, über Mitternacht mit Tag, ohne Ende „ab“', () => {
    expect(zeitKurz(am10(13, 8), am10(15, 8), TAG10)).toBe('13:08 bis 15:08')
    expect(zeitKurz(am10(23, 30), am11(1, 15), TAG10)).toBe('23:30 bis Fr. 11.12., 01:15')
    expect(zeitKurz(am11(0, 30), am11(1, 15), TAG10)).toBe('Fr. 11.12., 00:30 bis 01:15')
    expect(zeitKurz(am10(13, 8), '', TAG10)).toBe('ab 13:08')
    expect(zeitKurz('', am10(15), TAG10)).toBe('')
  })
  it('Tag nach deutscher Zeit: 23:30 am 10.12. ist noch der 10.', () => {
    expect(tagVon(am10(23, 30))).toBe(TAG10)
    expect(tagVon(Date.UTC(2026, 11, 10, 23, 30))).toBe('2026-12-11')
    expect(tagVon('')).toBe('')
  })
  it('Gruppenkopf: Funkrufname groß, Name und Zahl daneben; ohne Funkrufnamen der Name', () => {
    const g = jeFahrzeug([e({}), e({ id: K(110), user_id: MAX }), e({ id: K(111), user_id: MAX, von: am10(16), bis: am10(17) })], STAMM)
    expect(gruppeKopf(g[0], STAMM)).toEqual({ titel: 'Florian Musterstadt 40/1', zusatz: 'HLF 20 · 2' })
    const ohne = jeFahrzeug([e({ fahrzeug_id: '', fahrzeug_name: '', ohne_fahrzeug: 'geraetehaus' })], STAMM)
    expect(gruppeKopf(ohne[0], STAMM)).toEqual({ titel: 'Im Gerätehaus', zusatz: '1' })
    const unbekannt = jeFahrzeug([e({ fahrzeug_id: K(99), fahrzeug_name: 'RTW' })], STAMM)
    expect(gruppeKopf(unbekannt[0], STAMM)).toEqual({ titel: 'RTW', zusatz: '1' })
  })
  it('Person offen: roter Strich, keine Marke (dort steht „Bestätigen“), Atemschutz eigene Zeile', () => {
    expect(personZeile(e({ user_id: MAX, user_name: 'Max Mustermann', funktion: 'truppfuehrer', atemschutz: true, atemschutz_minuten: 25 }), { uid: ERIKA, bezugTag: TAG10 })).toEqual({
      id: K(100), name: 'Max Mustermann', unter: 'Truppführer · 13:08 bis 15:08', atemschutz: 'Atemschutz 25 Min.', status: 'offen', ton: 'offen', marke: '', zusatz: '',
      label: 'Max Mustermann, Truppführer · 13:08 bis 15:08, Atemschutz 25 Min., offen',
    })
  })
  it('selbst bestätigt: grün, „(du)“, Marke und Zusatz', () => {
    const p = personZeile(e({ funktion: 'gruppenfuehrer', status: 'bestaetigt', selbst_bestaetigt: true }), { uid: ERIKA, bezugTag: TAG10 })
    expect(p).toMatchObject({ name: 'Erika Mustermann (du)', ton: 'ok', marke: 'Bestätigt', zusatz: 'selbst bestätigt', atemschutz: '' })
  })
  it('vom Gruppenführer eingetragen, korrigiert, abgelehnt', () => {
    expect(personZeile(e({ status: 'bestaetigt', quelle: 'gruppenfuehrer' }), { uid: '', bezugTag: TAG10 })).toMatchObject({ ton: 'ok', marke: 'Bestätigt', zusatz: 'vom Gruppenführer' })
    const korr = e({ status: 'bestaetigt', bis: am10(14, 30), angabe: { funktion: 'truppmann', atemschutz: false, atemschutz_minuten: 0, fahrzeug_id: HLF, fahrzeug_name: 'HLF 20', ohne_fahrzeug: '', von: am10(13, 8), bis: am10(15, 8) } })
    expect(personZeile(korr, { uid: '', bezugTag: TAG10 })).toMatchObject({ status: 'korrigiert', ton: 'ok', marke: 'Korrigiert' })
    expect(personZeile(e({ status: 'abgelehnt' }), { uid: '', bezugTag: TAG10 })).toMatchObject({ ton: 'aus', marke: 'Abgelehnt' })
    expect(personZeile(e({ user_name: '', atemschutz: true, atemschutz_minuten: 0 }), { uid: '', bezugTag: TAG10 })).toMatchObject({ name: 'Unbekannt', atemschutz: 'Atemschutz' })
  })
})

describe('Dazu gehört, Bericht, Löschen', () => {
  it('Namen kurz', () => {
    expect(namenKurz(['Rettungsdienst', 'Polizei'])).toBe('Rettungsdienst, Polizei')
    expect(namenKurz(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C +2')
    expect(namenKurz([' ', ''])).toBe('')
  })
  it('Anzahl rechts: Zahl oder leise „keine“', () => {
    expect(anzahlWert(2)).toEqual({ wert: '2', still: false })
    expect(anzahlWert(0)).toEqual({ wert: 'keine', still: true })
    expect(anzahlWert(NaN)).toEqual({ wert: 'keine', still: true })
  })
  it('Zeiten im Bericht: am Tag des Alarms nur die Uhrzeit, danach mit Tag, fehlende fallen weg', () => {
    expect(berichtZeiten({ alarm: am10(23, 8), ende: am11(1, 40), bericht: { ausgerueckt_am: am10(23, 12), eingetroffen_am: am10(23, 21), einsatzbereit_am: '' } })).toEqual([
      { name: 'Alarm', wert: 'Do. 10.12.2026, 23:08 Uhr' },
      { name: 'Ausgerückt', wert: '23:12 Uhr' },
      { name: 'Eingetroffen', wert: '23:21 Uhr' },
      { name: 'Ende', wert: 'Fr. 11.12., 01:40 Uhr' },
    ])
  })
  it('ohne Alarm: jede Zeit mit vollem Tag; ohne Bericht nur das Ende', () => {
    expect(berichtZeiten({ alarm: '', ende: am10(15, 8), bericht: null })).toEqual([{ name: 'Ende', wert: 'Do. 10.12.2026, 15:08 Uhr' }])
    expect(berichtZeiten({ alarm: '', ende: '', bericht: null })).toEqual([])
  })
  it('Satz unter „Einsatz löschen“', () => {
    expect(endeHinweis({ probe: false, darf: true, anwesenheit: 4, fahrten: 0, laeuft: false, mitEnde: true })).toBe('Löschen geht erst, wenn keine Einsatzzeiten und Fahrten mehr daran hängen.')
    expect(endeHinweis({ probe: false, darf: true, anwesenheit: 0, fahrten: 1, laeuft: false, mitEnde: true })).toBe('Löschen geht erst, wenn keine Einsatzzeiten und Fahrten mehr daran hängen.')
    expect(endeHinweis({ probe: false, darf: true, anwesenheit: 0, fahrten: 0, laeuft: false, mitEnde: true })).toBe('')
    expect(endeHinweis({ probe: false, darf: false, anwesenheit: 0, fahrten: 0, laeuft: true, mitEnde: false })).toBe('Das Ende trägst du unter Bearbeiten ein.')
    expect(endeHinweis({ probe: true, darf: true, anwesenheit: 3, fahrten: 0, laeuft: false, mitEnde: true })).toBe('Ein Probealarm geht samt Einträgen und automatischen Fahrten.')
    expect(endeHinweis({ probe: true, darf: false, anwesenheit: 3, fahrten: 0, laeuft: false, mitEnde: true })).toBe('Mit Einträgen löschen ihn Leitung oder Supervisor.')
    expect(endeHinweis({ probe: true, darf: false, anwesenheit: 0, fahrten: 0, laeuft: true, mitEnde: false })).toBe('Das Ende trägst du unter Bearbeiten ein.')
  })
  it('tagTeile bleibt die Grundlage (Wochentag mit Punkt)', () => {
    expect(tagTeile(Date.UTC(2026, 11, 10, 12, 8))?.mitPunkt).toBe('Do. 10.12.')
  })
})

describe('Unterseiten: je Monat, eigene Einträge', () => {
  it('je Monat in der Reihenfolge der Liste, Jahreswechsel, ohne Datum zuletzt', () => {
    const l = [
      { id: 'a', von: am10(13) },
      { id: 'x', von: '' },
      { id: 'b', von: am10(9) },
      { id: 'c', von: pbZeit(Date.UTC(2026, 10, 30, 23, 30)) }, // 01.12.2026, 00:30 deutscher Zeit
      { id: 'd', von: pbZeit(Date.UTC(2026, 10, 30, 22, 30)) }, // 30.11.2026, 23:30
      { id: 'e', von: pbZeit(Date.UTC(2025, 11, 31, 23, 30)) }, // 01.01.2026, 00:30
    ]
    const g = nachMonat(l, x => x.von)
    expect(g.map(x => [x.titel, x.eintraege.map(y => y.id).join('')])).toEqual([
      ['Dezember 2026', 'abc'], ['November 2026', 'd'], ['Januar 2026', 'e'], ['Ohne Datum', 'x'],
    ])
    expect(nachMonat([], () => '')).toEqual([])
  })
  it('eigener Eintrag: Funktion, Atemschutz, Fahrzeug oder wie dabei, Zeit und Dauer', () => {
    expect(eigeneZeile(e({ funktion: 'truppfuehrer', atemschutz: true }), TAG10)).toEqual({ titel: 'Truppführer, unter Atemschutz', unter: 'HLF 20 · 13:08 bis 15:08 · 2 Std.' })
    expect(eigeneZeile(e({ fahrzeug_id: '', fahrzeug_name: '', ohne_fahrzeug: 'geraetehaus', von: am10(13), bis: am10(13, 45) }), TAG10)).toEqual({ titel: 'Truppmann', unter: 'Im Gerätehaus · 13:00 bis 13:45 · 45 Min.' })
    expect(eigeneZeile(e({ funktion: '', fahrzeug_id: '', ohne_fahrzeug: '' }), '')).toEqual({ titel: 'Eintrag', unter: 'Do. 10.12., 13:08 bis 15:08 · 2 Std.' })
  })
})
