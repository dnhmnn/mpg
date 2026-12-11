// Prüffälle der Seitenrechnung der App Fahrzeuge (src/pages/fahrzeuge/rechnung.ts, druck.ts, ablehnungText in daten.ts):
// Anzeige von Fahrten, Korrekturketten (gleich wie wirksameFahrten), Listen der Verwaltung, Formularwerte einer Fahrt
// (Zeiten bleiben beim Speichern ohne Änderung in jeder Zeitzone gleich, Kilometer ohne Tausenderpunkt), Fahrtenbuch
// als CSV (Formelschutz) und zum Drucken (maskiert). Erfundene Daten: Feuerwehr Musterstadt, HLF 20.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../pocketbase', () => ({ pb: {} }))

const { kette, kmText, fahrtTitel, fahrtLage, laufendeFahrten, kmZuPruefen, zuBestaetigen, aufgehobenZuBestaetigen, formAusFahrt, fahrtEingabe, fahrtFeldVonGrund,
  vorgabenFuerArt, fahrtenbuchZeilen, fahrtenbuchCsv, FAHRTENBUCH_KOPF, einsatzWahl, einsatzTitel, dateiName, jahrAus, zeitraumText,
  strecke, kmAusFeld, mangelKlasse, offeneMaengel, minutenText, literText, stundenText } = await import('../../pages/fahrzeuge/rechnung')
const { fahrtenbuchHtml } = await import('../../pages/fahrzeuge/druck')
const { ablehnungText } = await import('../../pages/fahrzeuge/daten')
const { SchreibFehler } = await import('../mpg/schreiben')
const { pruefeFahrt, wirksameFahrten } = await import('../einsatzdoku/kilometer')
const { B, P, JETZT, FZ_HLF, FZ_ANH, HLF, MAX, LENA } = await import('../einsatzdoku/selbsttest')
type EdFahrt = import('../einsatzdoku/typen').EdFahrt

let laufend = 0
function fahrt(x: Partial<EdFahrt> = {}): EdFahrt {
  laufend++
  return {
    id: ('fahrtseite' + String(laufend).padStart(5, '0')).slice(0, 15), organization_id: 'orgmusterstadt1', fahrzeug_id: HLF, fahrzeug_name: 'HLF 20',
    art: 'uebung', einsatz_id: '', einsatz_nummer: '', zweck: '', fahrer_id: MAX, fahrer_name: 'Max Mustermann',
    beginn: P('2026-12-05', 9, 0), ende: P('2026-12-05', 10, 0), km_beginn: 12_480, km_ende: 12_500, pumpe_minuten: 0, getankt_liter: 0, adblue_liter: 0,
    km_hinweis: '', km_pruefen: false, bemerkung: '', korrektur_von: '', korrektur_grund: '', nichtig: false, eingetragen_von: MAX,
    eingetragen_von_name: 'Max Mustermann', abgeschlossen_am: P('2026-12-05', 10, 5), bestaetigt_am: '', bestaetigt_von: '', bestaetigt_von_name: '',
    created: P('2026-12-05', 10, 5), ...x,
  }
}

describe('Fahrt zum Lesen', () => {
  it('Kilometer: fertig, laufend, Zählerstand, ohne', () => {
    expect(kmText(fahrt())).toBe('12.480 bis 12.500 km (20 km)')
    expect(kmText(fahrt({ km_ende: 0, ende: '' }))).toBe('ab 12.480 km')
    expect(kmText(fahrt({ art: 'zaehlerstand', km_beginn: 3000, km_ende: 3000 }))).toBe('Stand 3.000 km')
    expect(kmText(fahrt({ km_beginn: 0, km_ende: 0 }))).toBe('')
    expect(strecke(fahrt({ km_ende: 12_470 }))).toBe(0)
  })
  it('Titel: Einsatz mit Nummer, Art mit Zweck', () => {
    expect(fahrtTitel(fahrt({ art: 'einsatz', einsatz_nummer: '2612050017' }))).toBe('Einsatz 2612050017')
    expect(fahrtTitel(fahrt({ art: 'uebung', zweck: '  Gruppe   2 ' }))).toBe('Übung · Gruppe 2')
    expect(fahrtTitel(fahrt({ art: 'werkstatt', zweck: 'TÜV' }))).toBe('Werkstatt · TÜV')
    expect(fahrtTitel({ art: 'unbekannt' })).toBe('Fahrt')
  })
  it('Stand: aufgehoben, bestätigt, läuft, km prüfen, offen; ohne km reicht das Ende', () => {
    expect(fahrtLage(fahrt({ nichtig: true }), FZ_HLF)).toBe('aufgehoben')
    expect(fahrtLage(fahrt({ bestaetigt_am: P('2026-12-05', 12, 0) }), FZ_HLF)).toBe('bestaetigt')
    expect(fahrtLage(fahrt({ ende: '' }), FZ_HLF)).toBe('laeuft')
    expect(fahrtLage(fahrt({ km_ende: 0 }), FZ_HLF)).toBe('laeuft')
    expect(fahrtLage(fahrt({ km_pruefen: true }), FZ_HLF)).toBe('pruefen')
    expect(fahrtLage(fahrt(), FZ_HLF)).toBe('offen')
    expect(fahrtLage(fahrt({ fahrzeug_id: FZ_ANH.id, km_beginn: 0, km_ende: 0 }), FZ_ANH)).toBe('offen')
  })
  it('Minuten und Liter', () => {
    expect(minutenText(45)).toBe('45 Min.')
    expect(minutenText(125)).toBe('2 Std. 5 Min.')
    expect(minutenText(120)).toBe('2 Std.')
    expect(literText(52.5)).toBe('52,5 l')
    expect(stundenText(45)).toBe('45 Min.')
    expect(stundenText(80)).toBe('1,3 Std.')
    expect(stundenText(720)).toBe('12 Std.')
  })
  it('Zeitraum nach deutscher Zeit, über Mitternacht mit beiden Daten', () => {
    expect(zeitraumText(P('2026-12-05', 14, 0), P('2026-12-05', 16, 30))).toBe('05.12.2026, 14:00 bis 16:30')
    expect(zeitraumText(P('2026-12-31', 23, 0), P('2027-01-01', 1, 0))).toBe('31.12.2026, 23:00 bis 01.01.2027, 01:00')
    expect(zeitraumText(P('2026-12-05', 14, 0), '')).toBe('05.12.2026, ab 14:00')
  })
})

describe('Korrekturketten', () => {
  const ur = fahrt({ created: P('2026-12-01', 10, 0) })
  const k1 = fahrt({ korrektur_von: ur.id, korrektur_grund: 'km vertippt', km_ende: 12_510, created: P('2026-12-02', 10, 0) })
  const k2 = fahrt({ korrektur_von: k1.id, korrektur_grund: 'Fahrer falsch', fahrer_id: LENA, created: P('2026-12-03', 10, 0) })
  const alle = [k2, ur, k1]
  it('von jeder Kennung der Kette: ursprüngliche Fahrt, Glieder nach Anlegen, letztes Glied', () => {
    for (const id of [ur.id, k1.id, k2.id]) {
      const k = kette(alle, id)!
      expect(k.ur.id).toBe(ur.id)
      expect(k.glieder.map(x => x.id)).toEqual([ur.id, k1.id, k2.id])
      expect(k.letzte.id).toBe(k2.id)
      expect(k.aufgehoben).toBe(false)
      expect(k.doppelt).toBe(false)
    }
  })
  it('gleich wie wirksameFahrten', () => {
    const w = wirksameFahrten(alle).fahrten
    expect(w.length).toBe(1)
    expect(w[0].id).toBe(kette(alle, ur.id)!.letzte.id)
    expect(w[0].ur).toBe(ur.id)
  })
  it('aufgehoben, doppelt, Kreis, unbekannt', () => {
    const weg = fahrt({ korrektur_von: k2.id, nichtig: true, korrektur_grund: 'doppelt', created: P('2026-12-04', 10, 0) })
    expect(kette([...alle, weg], ur.id)!.aufgehoben).toBe(true)
    expect(wirksameFahrten([...alle, weg]).fahrten.length).toBe(0)
    const zweite = fahrt({ korrektur_von: ur.id, created: P('2026-12-04', 11, 0) })
    const k = kette([...alle, zweite], k1.id)!
    expect(k.doppelt).toBe(true)
    expect(k.letzte.id).toBe(zweite.id)
    expect(k.letzte.id).toBe(wirksameFahrten([...alle, zweite]).fahrten[0].id)
    const a = fahrt({ id: 'kreisaaaaaaaaaa', korrektur_von: 'kreisbbbbbbbbbb' })
    const b = fahrt({ id: 'kreisbbbbbbbbbb', korrektur_von: 'kreisaaaaaaaaaa' })
    const kk = kette([a, b], a.id)!
    expect(kk.glieder.length).toBe(2)
    expect(kette(alle, 'unbekannt000000')).toBeNull()
  })
})

describe('Listen der Verwaltung', () => {
  const lauf = fahrt({ ende: '', km_ende: 0, abgeschlossen_am: '', beginn: P('2026-12-05', 14, 0) })
  const fremd = fahrt({ ende: '', km_ende: 0, abgeschlossen_am: '', fahrer_id: LENA, eingetragen_von: LENA })
  const fertig = fahrt()
  const pruefen = fahrt({ km_pruefen: true, km_hinweis: 'Nachtrag' })
  const bestaetigt = fahrt({ bestaetigt_am: P('2026-12-05', 12, 0) })
  const zaehler = fahrt({ art: 'zaehlerstand', km_beginn: 3000, km_ende: 3000, ende: P('2026-12-05', 9, 0) })
  const w = wirksameFahrten([lauf, fremd, fertig, pruefen, bestaetigt, zaehler]).fahrten
  it('laufende Fahrten, auch nur die eigenen', () => {
    expect(laufendeFahrten(w).map(f => f.id).sort()).toEqual([lauf.id, fremd.id].sort())
    expect(laufendeFahrten(w, MAX).map(f => f.id)).toEqual([lauf.id])
  })
  it('Kilometer prüfen und zu bestätigen getrennt; ohne Zählerstand, laufende und bestätigte', () => {
    expect(kmZuPruefen(w).map(f => f.id)).toEqual([pruefen.id])
    expect(zuBestaetigen(w, [FZ_HLF]).map(f => f.id)).toEqual([fertig.id])
  })
  it('aufgehobene Fahrten ohne Bestätigung: nur das letzte Glied, neueste zuerst', () => {
    const ur1 = fahrt({ created: '2026-12-01 10:00:00.000Z' })
    const weg1 = fahrt({ korrektur_von: ur1.id, nichtig: true, korrektur_grund: 'falsches Fahrzeug', created: '2026-12-02 10:00:00.000Z' })
    const ur2 = fahrt({ created: '2026-12-01 11:00:00.000Z' })
    const weg2 = fahrt({ korrektur_von: ur2.id, nichtig: true, korrektur_grund: 'doppelt', created: '2026-12-03 10:00:00.000Z' })
    const ur3 = fahrt({ created: '2026-12-01 12:00:00.000Z' })
    const weg3 = fahrt({ korrektur_von: ur3.id, nichtig: true, korrektur_grund: 'doppelt', created: '2026-12-02 11:00:00.000Z', bestaetigt_am: P('2026-12-04', 9, 0) })
    const ur4 = fahrt({ created: '2026-12-01 13:00:00.000Z' })
    const weg4 = fahrt({ korrektur_von: ur4.id, nichtig: true, korrektur_grund: 'Versehen', created: '2026-12-02 12:00:00.000Z' })
    const wieder4 = fahrt({ korrektur_von: weg4.id, korrektur_grund: 'doch gefahren', created: '2026-12-02 13:00:00.000Z' })
    const liste = [ur1, weg1, ur2, weg2, ur3, weg3, ur4, weg4, wieder4]
    // bestätigt (weg3) und wieder eingesetzt (weg4 hat eine Korrektur) fallen weg
    expect(aufgehobenZuBestaetigen(liste).map(f => f.id)).toEqual([weg2.id, weg1.id])
    expect(aufgehobenZuBestaetigen([])).toEqual([])
    // Im Fahrtenbuch fehlen sie (wirksameFahrten)
    expect(wirksameFahrten(liste).fahrten.map(f => f.ur).sort()).toEqual([ur4.id])
  })
  it('Mängel: offen und Klassen', () => {
    const m = [
      { id: 'm1', fahrzeug_id: HLF, status: 'offen', schwere: 'nicht_einsatzbereit' },
      { id: 'm2', fahrzeug_id: HLF, status: 'behoben', schwere: 'gering' },
      { id: 'm3', fahrzeug_id: 'anderes', status: 'in_arbeit', schwere: 'eingeschraenkt' },
    ]
    expect(offeneMaengel(m).map(x => x.id)).toEqual(['m1', 'm3'])
    expect(offeneMaengel(m, HLF).map(x => x.id)).toEqual(['m1'])
    expect(m.map(mangelKlasse)).toEqual(['schwer', 'erledigt', 'mittel'])
  })
})

describe('Formular einer Fahrt', () => {
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
  for (const zone of ['Europe/Berlin', 'UTC', 'America/New_York']) {
    it(`Speichern ohne Änderung verschiebt nichts (${zone})`, () => {
      const vorher = env.TZ
      env.TZ = zone
      try {
        // Sekunden im gespeicherten Wert: das Feld zeigt nur Minuten, gespeichert bleibt der genaue Zeitpunkt
        const alt = fahrt({ beginn: '2026-10-25 00:30:17.000Z', ende: '2026-10-25 01:45:00.000Z' })
        const e = fahrtEingabe(formAusFahrt(alt), alt)
        expect(e.ok).toBe(true)
        if (!e.ok) return
        expect(e.eingabe.beginn).toBe('2026-10-25 00:30:17.000Z')
        expect(e.eingabe.ende).toBe('2026-10-25 01:45:00.000Z')
        expect(e.eingabe.km_beginn).toBe('12480')
      } finally {
        if (vorher === undefined) delete env.TZ
        else env.TZ = vorher
      }
    })
  }
  it('Kilometer ohne Tausenderpunkt, Liter mit Komma; die Prüfung nimmt es an', () => {
    const f = { ...formAusFahrt(fahrt()), beginn: '', ende: '' }
    const e = fahrtEingabe({ ...f, km_beginn: '12.500', km_ende: '12 530', getankt_liter: '52,5', beginn: '2026-12-05T09:00', ende: '2026-12-05T10:00' })
    expect(e.ok).toBe(true)
    if (!e.ok) return
    expect(e.eingabe.km_beginn).toBe('12500')
    expect(e.eingabe.km_ende).toBe('12530')
    const p = pruefeFahrt({ ...e.eingabe, beginn: P('2026-12-05', 9, 0), ende: P('2026-12-05', 10, 0) },
      { fahrzeug: FZ_HLF, jetzt: JETZT, wer: { id: MAX, verwalten: false }, wirksame: [] })
    expect(p.ok).toBe(true)
    if (!p.ok) return
    expect(p.werte.km_beginn).toBe(12_500)
    expect(p.werte.km_ende).toBe(12_530)
    expect(p.werte.getankt_liter).toBe(52.5)
    expect(kmAusFeld('1.234.567')).toBe('1234567')
  })
  it('Einsatz nur bei „Einsatz“, Zählerstand ohne Ende, unlesbare Zeit wird gemeldet', () => {
    const f = formAusFahrt(fahrt({ einsatz_id: 'einsatz00000001' }))
    const e1 = fahrtEingabe({ ...f, art: 'uebung' })
    expect(e1.ok && e1.eingabe.einsatz_id).toBe('')
    const e2 = fahrtEingabe({ ...f, art: 'einsatz' })
    expect(e2.ok && e2.eingabe.einsatz_id).toBe('einsatz00000001')
    const e3 = fahrtEingabe({ ...f, art: 'zaehlerstand', ende: '2026-12-05T10:00', km_ende: '9' })
    expect(e3.ok && e3.eingabe.ende).toBe('')
    expect(e3.ok && e3.eingabe.km_ende).toBe('')
    expect(fahrtEingabe({ ...f, beginn: '2026-02-30T10:00' })).toMatchObject({ ok: false, grund: 'beginn' })
    expect(fahrtEingabe({ ...f, ende: 'morgen' })).toMatchObject({ ok: false, grund: 'ende' })
    expect(fahrtEingabe({ ...f, ende: '' })).toMatchObject({ ok: true })
  })
  it('jede Meldung der Prüfung einer Fahrt hat ihren Platz im Formular', () => {
    const quelle = readFileSync(new URL('../einsatzdoku/kilometer.ts', import.meta.url), 'utf8')
    const gruende = [...quelle.matchAll(/nein\('([a-z_]+)'/g), ...quelle.matchAll(/kmFehler\('([a-z_]+)'/g)].map(m => m[1])
    // Keine Feldmeldung: Ablehnungen des Änderns und Bestätigens (die Seite zeigt sie allgemein)
    const allgemein = new Set(['abgeschlossen', 'veraltet', 'unveraenderlich', 'bestaetigen_recht', 'laeuft', 'nur_bestaetigen', 'nur_korrektur', 'nicht_eigen', 'nachweis',
      // Automatische Einsatzfahrten (Owner 10.12.2026): Ausfüllen, Herausnehmen, schon ein Entwurf da
      'entwurf', 'entwurf_da', 'fehlt', 'fahrzeug_archiviert_entwurf', 'nicht_automatisch', 'bestaetigt', 'ausgefuellt', 'korrigiert', 'recht'])
    const ohne = [...new Set(gruende)].filter(g => !allgemein.has(g) && fahrtFeldVonGrund(g) === 'allgemein')
    expect(gruende.length).toBeGreaterThan(20)
    expect(ohne).toEqual([])
    expect(fahrtFeldVonGrund('km_begruendung')).toBe('km')
    expect(fahrtFeldVonGrund('nachtrag')).toBe('beginn')
    expect(fahrtFeldVonGrund('korrektur_grund')).toBe('grund')
  })
})

describe('Fahrzeuge, Einsätze, Jahr', () => {
  it('Vorgaben je Art', () => {
    expect(vorgabenFuerArt('anhaenger')).toEqual({ ohne_km: true, pumpe: false })
    expect(vorgabenFuerArt('hlf')).toEqual({ ohne_km: false, pumpe: true })
    expect(vorgabenFuerArt('mtw')).toEqual({ ohne_km: false, pumpe: false })
  })
  it('Einsatz der Fahrt steht immer zur Wahl', () => {
    const l = [{ id: 'einsatz00000001', nummer: '2612050017', stichwort: 'B 3 Wohnungsbrand', beginn: P('2026-12-05', 14, 3), ende: '', status: 'aktiv', probe: false, fahrzeuge: [] }]
    expect(einsatzWahl(l, { id: 'einsatz00000001' }).length).toBe(1)
    const w = einsatzWahl(l, { id: 'einsatz00000003', nummer: '2611010001' })
    expect(w.map(x => x.id)).toEqual(['einsatz00000003', 'einsatz00000001'])
    expect(einsatzTitel(w[0])).toBe('Einsatz 2611010001')
    expect(einsatzTitel(w[1])).toBe('B 3 Wohnungsbrand')
  })
  it('Jahr aus der Adresse: zehn Jahre zurück bis heute', () => {
    expect(jahrAus('2025', JETZT)).toBe(2025)
    expect(jahrAus('2027', JETZT)).toBe(2026)
    expect(jahrAus('2015', JETZT)).toBe(2026)
    expect(jahrAus(null, B('2027-01-01', 0, 30))).toBe(2027)
  })
  it('Dateiname ohne Umlaute und Sonderzeichen', () => {
    expect(dateiName('HLF 20', 2026)).toBe('fahrtenbuch-hlf-20-2026.csv')
    expect(dateiName('Anhänger Ölsperre', 2026)).toBe('fahrtenbuch-anhaenger-oelsperre-2026.csv')
    expect(dateiName('///', 2026)).toBe('fahrtenbuch-fahrzeug-2026.csv')
  })
})

describe('Fahrtenbuch als Tabelle', () => {
  const a = fahrt({ beginn: P('2026-12-05', 9, 0), zweck: '=SUMME(A1:A9)', getankt_liter: 52.5 })
  const b = fahrt({ beginn: P('2026-12-01', 9, 0), art: 'einsatz', einsatz_nummer: '2612010004', bemerkung: '<script>x</script>' })
  const z = fahrt({ beginn: P('2026-12-02', 8, 0), art: 'zaehlerstand', km_beginn: 3000, km_ende: 3000, fahrer_name: 'Lena Berger' })
  const weg = fahrt({ nichtig: true })
  it('nach Beginn aufsteigend, ohne aufgehobene; Zählerstand ohne Fahrer und Ende', () => {
    const zeilen = fahrtenbuchZeilen([a, b, z, weg])
    expect(zeilen.length).toBe(3)
    expect(zeilen.map(x => x[0])).toEqual(['01.12.2026 09:00', '02.12.2026 08:00', '05.12.2026 09:00'])
    expect(zeilen[0][3]).toBe('2612010004')
    expect(zeilen[1][5]).toBe('')
    expect(zeilen[1][6]).toBe('3000')
    expect(zeilen[1][7]).toBe('')
    expect(zeilen[2][10]).toBe('52,5')
    expect(zeilen.every(x => x.length === FAHRTENBUCH_KOPF.length)).toBe(true)
  })
  it('CSV mit BOM, Semikolon und Formelschutz', () => {
    const csv = fahrtenbuchCsv([a])
    expect(csv.startsWith('﻿Beginn;Ende;Art;')).toBe(true)
    expect(csv).toContain("'=SUMME(A1:A9)")
    expect(csv).not.toContain(';=SUMME')
  })
  it('Druck maskiert alle Werte', () => {
    const html = fahrtenbuchHtml({
      organisation: 'Feuerwehr Musterstadt', fahrzeug: 'HLF 20', unter: 'Florian Musterstadt 40/1', jahr: 2026,
      zeilen: fahrtenbuchZeilen([a, b]), summen: [{ titel: 'Fahrten', wert: '2' }], erstellt: '05.12.2026',
    })
    expect(html).not.toContain('<script>x')
    expect(html).toContain('&lt;script&gt;x')
    expect(html).toContain('Fahrtenbuch HLF 20 · 2026')
    expect(fahrtenbuchHtml({ organisation: 'O', fahrzeug: 'F', unter: '', jahr: 2026, zeilen: [], summen: [], erstellt: '' })).toContain('keine Fahrt eingetragen')
  })
})

describe('Ablehnungen des Hooks', () => {
  it('der deutsche Satz des Hooks gilt auch bei 403, der allgemeine englische nicht', () => {
    const hook = { status: 403, response: { message: 'Bestätigen kann, wer Fahrzeuge verwaltet.' } }
    expect(ablehnungText(new SchreibFehler('allgemein', 'abgelehnt', false, hook))).toBe('Bestätigen kann, wer Fahrzeuge verwaltet.')
    const regel = { status: 403, response: { message: 'Only superusers can perform this action.' } }
    expect(ablehnungText(new SchreibFehler('Keine Berechtigung', 'abgelehnt', false, regel))).toBe('Keine Berechtigung')
    expect(ablehnungText(new SchreibFehler('Der Kilometerstand am Ende ist kleiner als am Beginn.', 'abgelehnt', false, { status: 400 }))).toBe('Der Kilometerstand am Ende ist kleiner als am Beginn.')
  })
})
