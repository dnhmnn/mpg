// Seiten der Einsatzdokumentation, Paket vom 10.12.2026 (Owner): Einstellungen je Organisation (wer trägt ein,
// Standortprüfung, FE2-Adresse), Probealarme, Fahrzeuge am Einsatz mit Funkrufnamen, Gruppenführer, automatische
// Einsatzfahrten als Entwurf. Rechnung in src/pages/einsaetze/einstellung.ts, rechnung.ts und
// src/pages/fahrzeuge/rechnung.ts. Testdaten erfunden: Feuerwehr Musterstadt, „Florian Musterstadt 40/1“.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { gleichlaufFaelle } from './einsatzdokuFaelle'
import {
  darfEinstellen, einstellungenLesen, FE2_ERGEBNISSE, fe2ErgebnisText, fe2Url, geoFehlerAusCode, geoFehlerText, koordinateAusFeld, standortePruefen, standorteText, GEO,
  SCHLUESSEL_PLATZHALTER,
} from '../../pages/einsaetze/einstellung'
import {
  bereichVon, darfProbeLoeschen, eintragIstProbe, feldVonGrund, loeschenPruefen, einsatzFahrzeuge, fahrzeugAnzeige, fahrzeugeAmEinsatzZuerst, fuehrerEintrag, herkunftMarke, istFuehrerFunktion, istProbe,
  namenListe, ohneProbe, vomGruppenfuehrer,
} from '../../pages/einsaetze/rechnung'
import { entwuerfe, entwurfDarf, fahrtLage, istAutoFahrt, istEntwurf, istProbeFahrt, laufendeFahrten, zuBestaetigen } from '../../pages/fahrzeuge/rechnung'
import { fahrzeugeText, probeEingabe, probeListeLesen, probeNummer } from '../../pages/supervisor/probealarm'
import type { WirksameFahrt } from '../einsatzdoku/kilometer'
import { fuerEingabe, pbZeit } from '../einsatzdoku/zeit'
import type { EdAnwesenheit, EdFahrt, EdFahrzeug } from '../einsatzdoku/typen'

const K = (n: number) => String(n).padStart(15, 'a')
const HLF = K(3)
const MTW = K(4)
const ELW = K(5)
const LENA = K(1)
const MAX = K(2)
const EINSATZ = K(50)

const fahrzeuge: EdFahrzeug[] = [
  { id: ELW, name: 'ELW 1', funkrufname: 'Florian Musterstadt 11/1' },
  { id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' },
  { id: MTW, name: 'MTW', funkrufname: '' },
]

describe('Einstellungen lesen', () => {
  it('Vorgabe bei nichts oder Unsinn: selbst, Standortprüfung aus', () => {
    for (const roh of [null, undefined, '', 'kaputt', 42, [], { modus: 'alle' }]) {
      const e = einstellungenLesen(roh)
      expect(e.modus).toBe('selbst')
      expect(e.geofence.an).toBe(false)
      expect(e.geofence.standorte).toEqual([])
      expect(e.fe2).toBeNull()
    }
  })
  it('Leitung: mit Koordinaten, Radius in den Grenzen, sonst Vorgabe 300', () => {
    const e = einstellungenLesen({
      modus: 'gruppenfuehrer',
      geofence: { an: true, standorte: [{ name: 'Gerätehaus', lat: 49.3762, lng: 10.1784, radius: 250 }, { name: 'Wache Süd', lat: '49,1', lng: '10,2', radius: 99999 }] },
      fe2: { an: true, letzte: { am: '2026-12-10 08:00:00.000Z', ergebnis: 'neu' } },
    })
    expect(e.modus).toBe('gruppenfuehrer')
    expect(e.geofence.an).toBe(true)
    expect(e.mitKoordinaten).toBe(true)
    expect(e.geofence.standorte).toEqual([
      { name: 'Gerätehaus', lat: 49.3762, lng: 10.1784, radius: 250 },
      { name: 'Wache Süd', lat: 49.1, lng: 10.2, radius: GEO.RADIUS_VORGABE },
    ])
    expect(e.fe2).toEqual({ an: true, letzteAm: '2026-12-10 08:00:00.000Z', letzteErgebnis: 'neu' })
  })
  it('Mitglieder: ohne Koordinaten, als Text und geschachtelt', () => {
    const e = einstellungenLesen(JSON.stringify({ einstellungen: { modus: 'selbst', geofence: { an: true, standorte: [{ name: 'Gerätehaus', radius: 300 }] } } }))
    expect(e.geofence.an).toBe(true)
    expect(e.mitKoordinaten).toBe(false)
    expect(e.geofence.standorte[0]).toEqual({ name: 'Gerätehaus', radius: 300, lat: null, lng: null })
    expect(standorteText(e.geofence.standorte)).toBe('Gerätehaus (300 m)')
    expect(standorteText([{ name: 'A', radius: 1500, lat: null, lng: null }])).toBe('A (1,5 km)')
  })
  it('an ohne Standort gilt als aus', () => {
    expect(einstellungenLesen({ geofence: { an: true, standorte: [] } }).geofence.an).toBe(false)
  })
})

describe('Standorte prüfen', () => {
  const gut = { name: 'Gerätehaus', lat: '49,3762', lng: '10.1784', radius: '300' }
  it('gut, mit Komma oder Punkt, gerundet auf sechs Stellen', () => {
    const r = standortePruefen(true, [{ ...gut, lat: '49,37621234' }])
    expect(r).toEqual({ ok: true, standorte: [{ name: 'Gerätehaus', lat: 49.376212, lng: 10.1784, radius: 300 }] })
  })
  it('an ohne Standort, zu viele, doppelte Namen', () => {
    expect(standortePruefen(true, [])).toMatchObject({ ok: false, feld: 'liste' })
    expect(standortePruefen(false, [])).toEqual({ ok: true, standorte: [] })
    expect(standortePruefen(true, Array.from({ length: 11 }, (_, i) => ({ ...gut, name: `S${i}` })))).toMatchObject({ ok: false, feld: 'liste' })
    expect(standortePruefen(true, [gut, { ...gut, name: 'gerätehaus' }])).toMatchObject({ ok: false, index: 1, feld: 'name' })
  })
  it('Radius 50 bis 5000 ganze Meter', () => {
    expect(standortePruefen(true, [{ ...gut, radius: '49' }])).toMatchObject({ ok: false, feld: 'radius' })
    expect(standortePruefen(true, [{ ...gut, radius: '5001' }])).toMatchObject({ ok: false, feld: 'radius' })
    expect(standortePruefen(true, [{ ...gut, radius: '300,5' }])).toMatchObject({ ok: false, feld: 'radius' })
    expect(standortePruefen(true, [{ ...gut, radius: '50' }]).ok).toBe(true)
    expect(standortePruefen(true, [{ ...gut, radius: '5000' }]).ok).toBe(true)
  })
  it('Koordinaten: Grenzen, Text, 0/0', () => {
    expect(standortePruefen(true, [{ ...gut, lat: '91' }])).toMatchObject({ ok: false, feld: 'lat' })
    expect(standortePruefen(true, [{ ...gut, lng: '-181' }])).toMatchObject({ ok: false, feld: 'lng' })
    expect(standortePruefen(true, [{ ...gut, lat: 'Hauptstraße 1' }])).toMatchObject({ ok: false, feld: 'lat' })
    expect(standortePruefen(true, [{ ...gut, lat: '0', lng: '0' }])).toMatchObject({ ok: false, feld: 'lat' })
    expect(standortePruefen(true, [{ ...gut, name: '  ' }])).toMatchObject({ ok: false, feld: 'name' })
    expect(koordinateAusFeld('-33,8688', 90)).toBe(-33.8688)
    expect(koordinateAusFeld('1e3', 90)).toBeNull()
    expect(koordinateAusFeld('', 90)).toBeNull()
  })
})

describe('Standort des Geräts', () => {
  it('Fehler der Ortung als verständlicher Hinweis', () => {
    expect(geoFehlerAusCode(1)).toBe('verweigert')
    expect(geoFehlerAusCode(2)).toBe('nicht_verfuegbar')
    expect(geoFehlerAusCode(3)).toBe('zeit')
    expect(geoFehlerAusCode(undefined)).toBe('nicht_verfuegbar')
    for (const c of ['kein_geraet', 'verweigert', 'nicht_verfuegbar', 'zeit', 'ungenau'] as const) expect(geoFehlerText(c).length).toBeGreaterThan(20)
  })
})

describe('FE2-Adresse', () => {
  it('mit Platzhaltern von FE2, Schlüssel nur wenn gültig', () => {
    const ohne = fe2Url('https://api.responda.systems/')
    expect(ohne).toBe(`https://api.responda.systems/api/responda/alarm/${SCHLUESSEL_PLATZHALTER}?nummer=&EXTERNE_ID&&stichwort=&STICHW&&fahrzeuge=&EINSATZMITTEL_EIGENE&&datum=&D&&zeit=&U&`)
    expect(fe2Url('https://api.responda.systems', 'abcDEF123_-xyz789')).toContain('/alarm/abcDEF123_-xyz789?nummer=')
    expect(fe2Url('https://x', 'kurz')).toContain(`/alarm/${SCHLUESSEL_PLATZHALTER}?`)
    expect(fe2Url('https://x', '../../evil')).toContain(`/alarm/${SCHLUESSEL_PLATZHALTER}?`)
    // nie eine Adresse des Einsatzorts in der Adresse
    const namen = ohne.split('?')[1].split(/&[A-Z_]+&&?/).map(t => t.replace(/=$/, '')).filter(Boolean)
    expect(namen).toEqual(['nummer', 'stichwort', 'fahrzeuge', 'datum', 'zeit'])
  })
  it('Ergebnis der letzten Meldung', () => {
    expect(fe2ErgebnisText('neu')).toBe('Einsatz angelegt')
    expect(fe2ErgebnisText('ergaenzt')).toBe('Einsatz ergänzt')
    expect(fe2ErgebnisText('')).toBe('–')
    expect(fe2ErgebnisText('etwas_neues')).toBe('etwas_neues')
    expect(fe2ErgebnisText('unveraendert')).toBe('Schon bekannt, nichts geändert')
    expect(fe2ErgebnisText('zu_alt')).toBe('Älter als 30 Tage, nicht übernommen')
    expect(fe2ErgebnisText('neu_adresse_ignoriert')).toBe('Einsatz angelegt; Adresse in der Adresszeile nicht übernommen, bitte in FE2 POST nutzen')
    expect(fe2ErgebnisText('toString')).toBe('toString')
  })
  it('einstellen dürfen Leitung und Supervisor', () => {
    expect(darfEinstellen({ role: 'admin' })).toBe(true)
    expect(darfEinstellen({ role: 'user', supervisor: true })).toBe(true)
    expect(darfEinstellen({ role: 'user', permissions: { einsaetze: true } })).toBe(false)
    expect(darfEinstellen({ role: 'admin', disabled: true })).toBe(false)
    expect(darfEinstellen(null)).toBe(false)
  })
})

describe('Probealarm', () => {
  it('Herkunft und Marke', () => {
    expect(istProbe({ herkunft: 'probe' })).toBe(true)
    expect(istProbe({ probe: true })).toBe(true)
    expect(istProbe({ herkunft: 'fe2' })).toBe(false)
    expect(istProbe(null)).toBe(false)
    expect(herkunftMarke({ herkunft: 'probe' })).toBe('Probe')
    expect(herkunftMarke({ herkunft: 'fe2' })).toBe('FE2')
    expect(herkunftMarke({ herkunft: 'hand' })).toBe('')
  })
  it('Einträge von Proben zählen nicht', () => {
    const probe = new Set([K(60)])
    const l = [{ id: 'a', einsatz_id: EINSATZ }, { id: 'b', einsatz_id: K(60) }, { id: 'c', einsatz_id: K(61), einsatz_probe: true }, { id: 'd', einsatz_id: K(62), einsatz_herkunft: 'probe' }]
    expect(ohneProbe(l, probe).map(x => x.id)).toEqual(['a'])
    expect(eintragIstProbe(null, probe)).toBe(false)
  })
})

describe('Probealarm löschen', () => {
  it('Probe ohne Einträge: jede Führung; mit Einträgen nur Leitung oder Supervisor', () => {
    expect(loeschenPruefen({ anwesenheit: 0, fahrten: 0, probe: true, darf: false })).toEqual({ ok: true, mitEintraegen: false })
    expect(loeschenPruefen({ anwesenheit: 3, fahrten: 1, probe: true, darf: true })).toEqual({ ok: true, mitEintraegen: true })
    expect(loeschenPruefen({ anwesenheit: 3, fahrten: 0, probe: true, darf: false }).ok).toBe(false)
  })
  it('echter Einsatz: Einsatzzeiten und Fahrten sperren, auch für die Leitung', () => {
    expect(loeschenPruefen({ anwesenheit: 1, fahrten: 0, probe: false, darf: true }).ok).toBe(false)
    expect(loeschenPruefen({ anwesenheit: 0, fahrten: 2, probe: false, darf: true }).ok).toBe(false)
    expect(loeschenPruefen({ anwesenheit: 0, fahrten: 0, probe: false, darf: false })).toEqual({ ok: true, mitEintraegen: false })
  })
  it('wer darf', () => {
    expect(darfProbeLoeschen({ role: 'admin' })).toBe(true)
    expect(darfProbeLoeschen({ role: 'benutzer', supervisor: true })).toBe(true)
    expect(darfProbeLoeschen({ role: 'benutzer' })).toBe(false)
    expect(darfProbeLoeschen({ role: 'admin', disabled: true })).toBe(false)
    expect(darfProbeLoeschen(null)).toBe(false)
  })
  it('Gründe des Gruppenführer-Modus landen am richtigen Feld', () => {
    expect(feldVonGrund('modus_gruppenfuehrer')).toBe('funktion')
    expect(feldVonGrund('kein_fuehrer')).toBe('fahrzeug')
    expect(feldVonGrund('selbst')).toBe('person')
  })
})

describe('Fahrzeuge am Einsatz', () => {
  it('Kennungen, Objekte und Text aus FE2, in der Reihenfolge der Stammdaten', () => {
    const r = einsatzFahrzeuge({ fahrzeug_ids: JSON.stringify([MTW, HLF, HLF]), fahrzeuge_unbekannt: 'Florian Nachbarort 44/1; RTW 1\nrtw 1' }, fahrzeuge)
    expect(r.fahrzeuge).toEqual([
      { id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' },
      { id: MTW, name: 'MTW', funkrufname: '' },
    ])
    expect(r.unbekannt).toEqual(['Florian Nachbarort 44/1', 'RTW 1'])
  })
  it('Kopie am Einsatz, wenn das Fahrzeug nicht in den Stammdaten steht', () => {
    const r = einsatzFahrzeuge({ fahrzeuge: [{ id: K(7), name: 'TLF 3000', funkrufname: 'Florian Musterstadt 23/1' }, { name: 'Kran' }] }, fahrzeuge)
    expect(r.fahrzeuge).toEqual([{ id: K(7), name: 'TLF 3000', funkrufname: 'Florian Musterstadt 23/1' }])
    expect(r.unbekannt).toEqual(['Kran'])
  })
  it('Liste des Servers (einsatz_fahrzeuge): zugeordnete und Text aus dem Alarm', () => {
    const r = einsatzFahrzeuge({
      einsatz_fahrzeuge: JSON.stringify([
        { id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1', quelle: 'alarm' },
        { id: '', text: 'Florian Nachbarort 44/1', quelle: 'alarm' },
        { id: MTW, name: 'MTW', funkrufname: '', quelle: 'anwesenheit' },
      ]),
    }, fahrzeuge)
    expect(r.fahrzeuge.map(x => x.id)).toEqual([HLF, MTW])
    expect(r.unbekannt).toEqual(['Florian Nachbarort 44/1'])
    // Route der Einsatzkräfte: fahrzeuge, nur zugeordnete
    expect(einsatzFahrzeuge({ fahrzeuge: [{ id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }] }, []).fahrzeuge)
      .toEqual([{ id: HLF, name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }])
  })
  it('nichts da', () => {
    expect(einsatzFahrzeuge(null)).toEqual({ fahrzeuge: [], unbekannt: [] })
    expect(einsatzFahrzeuge({ fahrzeuge: 'kaputt[' })).toEqual({ fahrzeuge: [], unbekannt: [] })
    expect(namenListe(['A', ' a ', '', 'B'])).toEqual(['A', 'B'])
  })
  it('Anzeige und Reihenfolge zur Wahl', () => {
    expect(fahrzeugAnzeige({ name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' })).toBe('Florian Musterstadt 40/1 (HLF 20)')
    expect(fahrzeugAnzeige({ name: 'MTW' })).toBe('MTW')
    expect(fahrzeugAnzeige({ name: 'HLF', funkrufname: 'hlf' })).toBe('hlf')
    expect(fahrzeugeAmEinsatzZuerst(fahrzeuge, [MTW, HLF]).map(f => f.id)).toEqual([MTW, HLF, ELW])
    expect(fahrzeugeAmEinsatzZuerst(fahrzeuge, []).map(f => f.id)).toEqual([ELW, HLF, MTW])
  })
})

describe('Gruppenführer', () => {
  const e = (x: Partial<EdAnwesenheit>): Partial<EdAnwesenheit> => ({
    id: K(100), einsatz_id: EINSATZ, user_id: LENA, funktion: 'gruppenfuehrer', fahrzeug_id: HLF, status: 'offen', von: '2026-12-10 08:00:00.000Z', bis: '2026-12-10 09:00:00.000Z', ...x,
  })
  it('Funktionen der Führungsebene', () => {
    expect(istFuehrerFunktion('gruppenfuehrer')).toBe(true)
    expect(istFuehrerFunktion('fahrzeugfuehrer')).toBe(true)
    expect(istFuehrerFunktion('zugfuehrer')).toBe(true)
    expect(istFuehrerFunktion('truppfuehrer')).toBe(false)
    expect(istFuehrerFunktion('maschinist')).toBe(false)
    expect(istFuehrerFunktion('')).toBe(false)
  })
  it('eigener Eintrag als Führer eines Fahrzeugs', () => {
    expect(fuehrerEintrag([e({})], EINSATZ, LENA)?.id).toBe(K(100))
    expect(fuehrerEintrag([e({ fahrzeug_id: '', ohne_fahrzeug: 'einsatzleitung' })], EINSATZ, LENA)).toBeNull()
    expect(fuehrerEintrag([e({ funktion: 'truppmann' })], EINSATZ, LENA)).toBeNull()
    expect(fuehrerEintrag([e({ status: 'abgelehnt' })], EINSATZ, LENA)).toBeNull()
    expect(fuehrerEintrag([e({ user_id: MAX })], EINSATZ, LENA)).toBeNull()
    expect(fuehrerEintrag([e({ einsatz_id: K(51) })], EINSATZ, LENA)).toBeNull()
    // zwei Schichten: die neuere zählt
    expect(fuehrerEintrag([e({ id: K(101), fahrzeug_id: MTW, von: '2026-12-10 10:00:00.000Z', bis: '2026-12-10 11:00:00.000Z' }), e({})], EINSATZ, LENA)?.fahrzeug_id).toBe(MTW)
  })
  it('Quelle und Standort vom Server', () => {
    expect(vomGruppenfuehrer({ quelle: 'gruppenfuehrer' })).toBe(true)
    expect(vomGruppenfuehrer({ quelle: 'selbst' })).toBe(false)
    expect(bereichVon({ geo_standort: 'Gerätehaus' })).toBe('Gerätehaus')
    expect(bereichVon({})).toBe('')
  })
})

describe('Automatische Einsatzfahrten', () => {
  const f = (x: Partial<EdFahrt> & Record<string, unknown>): WirksameFahrt => ({
    id: K(200), ur: K(200), fahrzeug_id: HLF, art: 'einsatz', einsatz_id: EINSATZ, beginn: '2026-12-10 08:00:00.000Z', ende: '', km_beginn: 0, km_ende: 0,
    automatisch: true, entwurf: true, eingetragen_von: '', created: '2026-12-10 08:00:01.000Z', ...x,
  } as WirksameFahrt)
  it('Entwurf wie am Server: automatisch und entwurf, unbestätigt, nicht aufgehoben', () => {
    expect(istAutoFahrt(f({}))).toBe(true)
    expect(istAutoFahrt(f({ automatisch: false }))).toBe(false)
    expect(istAutoFahrt(f({ automatisch: 'true' as unknown as boolean }))).toBe(true)
    expect(istEntwurf(f({}))).toBe(true)
    // ausgefüllt (mit Kilometern): eine normale Fahrt dessen, der sie ausgefüllt hat
    expect(istEntwurf(f({ km_beginn: 12480, eingetragen_von: LENA, entwurf: false }))).toBe(false)
    expect(istAutoFahrt(f({ km_beginn: 12480, eingetragen_von: LENA, entwurf: false }))).toBe(true)
    expect(istEntwurf(f({ bestaetigt_am: '2026-12-10 12:00:00.000Z' }))).toBe(false)
    expect(istEntwurf(f({ nichtig: true }))).toBe(false)
    expect(istEntwurf(f({ automatisch: false }))).toBe(false)
    expect(istProbeFahrt(f({ einsatz_probe: true }))).toBe(true)
    expect(istProbeFahrt(f({}))).toBe(false)
  })
  it('Entwurf läuft nicht und steht nicht unter „zu bestätigen“', () => {
    const fz = { id: HLF, name: 'HLF 20', ohne_km: true }
    const e = f({ ende: '2026-12-10 09:00:00.000Z' })
    expect(fahrtLage(f({}), fz)).toBe('entwurf')
    expect(laufendeFahrten([f({})])).toEqual([])
    expect(zuBestaetigen([e], [fz])).toEqual([])
    expect(entwuerfe([f({}), f({ id: K(201), km_beginn: 100, eingetragen_von: MAX, entwurf: false }), f({ id: K(202), fahrzeug_id: MTW })], HLF).map(x => x.id)).toEqual([K(200)])
    // normale laufende Fahrt bleibt laufend
    expect(laufendeFahrten([f({ automatisch: false, entwurf: false, km_beginn: 100, eingetragen_von: MAX })]).length).toBe(1)
  })
  it('herausnehmen und nachtragen: Verwaltung, Führung, Leitung oder wer auf dem Fahrzeug war', () => {
    expect(entwurfDarf(f({}), { fahrzeugeVerwalten: true })).toBe(true)
    expect(entwurfDarf(f({}), { fuehrung: true })).toBe(true)
    expect(entwurfDarf(f({}), { leitung: true })).toBe(true)
    expect(entwurfDarf(f({}), {}, [{ einsatz_id: EINSATZ, fahrzeug_id: HLF, status: 'offen' }])).toBe(true)
    expect(entwurfDarf(f({}), {}, [{ einsatz_id: EINSATZ, fahrzeug_id: HLF, status: 'abgelehnt' }])).toBe(false)
    expect(entwurfDarf(f({}), {}, [{ einsatz_id: EINSATZ, fahrzeug_id: MTW, status: 'bestaetigt' }])).toBe(false)
    expect(entwurfDarf(f({}), {}, [])).toBe(false)
    // keine Entwürfe mehr: nie löschen
    expect(entwurfDarf(f({ km_beginn: 12480, eingetragen_von: LENA, entwurf: false }), { fahrzeugeVerwalten: true })).toBe(false)
    expect(entwurfDarf(f({ automatisch: false }), { fahrzeugeVerwalten: true })).toBe(false)
  })
})

describe('Probealarm senden: Eingaben wie FE2', () => {
  const JETZT = Date.UTC(2026, 11, 10, 13, 3) // 10.12.2026, 14:03 deutscher Zeit
  const ORG = K(9)
  it('Nummer automatisch, Fahrzeuge mit Funkrufnamen, Datum und Zeit deutsch', () => {
    const r = probeEingabe({ orgId: ORG, stichwort: ' Probe  THL 1 ', nummer: '', alarm: '', fahrzeuge: [fahrzeuge[1], fahrzeuge[2], fahrzeuge[1]] }, JETZT, () => 0)
    expect(r).toEqual({ ok: true, eingabe: {
      organization_id: ORG, nummer: 'PROBE-20261210-1403-AAA', stichwort: 'Probe THL 1', fahrzeuge: 'Florian Musterstadt 40/1; MTW', datum: '10.12.2026', zeit: '14:03',
    } })
  })
  it('eigene Nummer, Zeit aus dem Feld', () => {
    const feld = fuerEingabe(pbZeit(Date.UTC(2026, 11, 10, 12, 30)))
    const r = probeEingabe({ orgId: ORG, stichwort: 'Probe B2', nummer: 'T-1', alarm: feld, fahrzeuge: [] }, JETZT)
    expect(r).toMatchObject({ ok: true, eingabe: { nummer: 'PROBE-T-1', fahrzeuge: '', datum: '10.12.2026', zeit: '13:30' } })
  })
  it('eigene Nummer beginnt immer mit „PROBE-“ (wie am Server)', () => {
    const nr = (nummer: string) => (probeEingabe({ orgId: ORG, stichwort: 'x', nummer, alarm: '', fahrzeuge: [] }, JETZT, () => 0) as { eingabe: { nummer: string } }).eingabe.nummer
    expect(nr('2026-0950')).toBe('PROBE-2026-0950')
    expect(nr('probe 17')).toBe('PROBE-17')
    expect(nr('PROBE-17')).toBe('PROBE-17')
    expect(nr('Probe-')).toBe('PROBE-20261210-1403-AAA')
  })
  it('Fehler: Organisation, Stichwort, Zeit', () => {
    expect(probeEingabe({ orgId: '', stichwort: 'x', nummer: '', alarm: '', fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'organisation' })
    expect(probeEingabe({ orgId: ORG, stichwort: ' ', nummer: '', alarm: '', fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'stichwort' })
    expect(probeEingabe({ orgId: ORG, stichwort: 'x'.repeat(61), nummer: '', alarm: '', fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'stichwort' })
    expect(probeEingabe({ orgId: ORG, stichwort: 'x', nummer: 'n'.repeat(61), alarm: '', fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'nummer' })
    expect(probeEingabe({ orgId: ORG, stichwort: 'x', nummer: '', alarm: '2026-13-40T10:00', fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'zeit' })
    expect(probeEingabe({ orgId: ORG, stichwort: 'x', nummer: '', alarm: fuerEingabe(pbZeit(JETZT + 3_600_000)), fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'zeit' })
    expect(probeEingabe({ orgId: ORG, stichwort: 'x', nummer: '', alarm: fuerEingabe(pbZeit(JETZT - 31 * 86_400_000)), fahrzeuge: [] }, JETZT)).toMatchObject({ ok: false, feld: 'zeit' })
  })
  it('Antwort der Supervisor-Route lesen (Fahrzeuge und Probealarme auch fremder Organisationen)', () => {
    const l = probeListeLesen({
      organization_id: ORG,
      fahrzeuge: [{ id: K(1), name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }, { id: 'kaputt', name: 'X' }, { id: K(1), name: 'doppelt' }, null],
      einsaetze: [
        { id: K(5), nummer: 'PROBE-20261210-1403-AAA', stichwort: 'Probe THL 1', alarm_am: '2026-12-10 13:03:00.000Z', status: 'aktiv',
          fahrzeuge: [{ id: K(1), name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }], unbekannt: ['Florian Nachbarort 40/1', 7], eintraege: 2, fahrten: 1 },
        { id: 'x' }, { id: K(6), eintraege: -1, fahrten: 'drei' },
      ],
      fe2: { an: false },
    })
    expect(l.fahrzeuge).toEqual([{ id: K(1), name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }])
    expect(l.einsaetze).toEqual([
      { id: K(5), nummer: 'PROBE-20261210-1403-AAA', stichwort: 'Probe THL 1', alarm_am: '2026-12-10 13:03:00.000Z',
        fahrzeuge: [{ id: K(1), name: 'HLF 20', funkrufname: 'Florian Musterstadt 40/1' }], unbekannt: ['Florian Nachbarort 40/1'], eintraege: 2, fahrten: 1 },
      { id: K(6), nummer: '', stichwort: '', alarm_am: '', fahrzeuge: [], unbekannt: [], eintraege: 0, fahrten: 0 },
    ])
    expect(probeListeLesen(null)).toEqual({ fahrzeuge: [], einsaetze: [] })
    expect(probeListeLesen({ fahrzeuge: 'x', einsaetze: {} })).toEqual({ fahrzeuge: [], einsaetze: [] })
  })
  it('Nummer und Fahrzeugtext', () => {
    expect(probeNummer(Date.UTC(2026, 6, 1, 22, 5), () => 0.999)).toBe('PROBE-20260702-0005-999')
    expect(fahrzeugeText([{ name: 'HLF 20', funkrufname: '' }, { name: 'X', funkrufname: 'Florian Musterstadt 40/1' }])).toBe('HLF 20; Florian Musterstadt 40/1')
  })
})

describe('FE2: jedes Ergebnis des Servers hat einen Text (Durchsicht 11.12.2026)', () => {
  it('Codes aus routeAlarm, alarmVerarbeiten, alarmLesen und alarmPlan', () => {
    const server = readFileSync(new URL('../../../pb_hooks/einsatzdoku-server.js', import.meta.url), 'utf8')
    const modul = { exports: {} as Record<string, unknown> }
    runInNewContext(readFileSync(new URL('../../../pb_hooks/einsatzdoku-regeln.js', import.meta.url), 'utf8'), { module: modul, exports: modul.exports })
    const R = modul.exports as Record<string, (...a: unknown[]) => { ok?: boolean; grund?: string }>
    const codes = new Set<string>(['neu', 'ergaenzt', 'unveraendert'])
    // feste Codes, die routeAlarm speichert (letzteMeldung) und die alarmVerarbeiten selbst liefert
    for (const m of server.matchAll(/letzteMeldung\(app, rec, jetzt, "([a-z_]+)"\)/g)) codes.add(m[1])
    const verarbeiten = server.slice(server.indexOf('function alarmVerarbeiten'), server.indexOf('function berichtAusAlarm'))
    for (const m of verarbeiten.matchAll(/grund: "([a-z_]+)"/g)) codes.add(m[1])
    // Ablehnungen der Rechnung auf dem Weg von FE2 (nicht die des Probealarms)
    for (const [n, a] of gleichlaufFaelle()) {
      if (n !== 'alarmLesen' && !(n === 'alarmPlan' && a[3] === 'fe2')) continue
      const x = R[n](...a)
      if (x && x.ok === false && x.grund) codes.add(x.grund)
    }
    expect([...codes].sort()).toEqual(expect.arrayContaining(['bremse', 'fehler', 'leer', 'nicht_eingerichtet', 'zu_alt']))
    for (const c of codes) {
      expect(Object.keys(FE2_ERGEBNISSE), c).toContain(c)
      expect(fe2ErgebnisText(c + '_adresse_ignoriert')).toContain('POST')
    }
  })
})
