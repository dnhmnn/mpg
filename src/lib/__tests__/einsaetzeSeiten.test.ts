// Seiten der Einsätze mit Einsatzdokumentation (src/pages/einsaetze/rechnung.ts, druck.ts; Owner 05.12.2026):
// Zeiten des Einsatzformulars (der alte Zeitfehler mit new Date(datetime-local) ist behoben), „Alarm einfügen“,
// Anzeige der Einsätze aus der Route, Einträge je Fahrzeug, Zeitraum und Druck der Bescheinigung (ohne Stichwort, ohne Ort).
// Testdaten erfunden: Feuerwehr Musterstadt, Lena Berger, Max Mustermann, HLF 20 „Florian Musterstadt 40/1“.
import { describe, expect, it } from 'vitest'
import {
  alarmEinsatz, alarmVorbelegung, beginnAnzeige, berichtSuchtext, bescheinigungZeitraum, einsatzZeiten, feldVonGrund, gesamtStand, jeFahrzeug, kurzAlsEinsatz,
  kurzAusEintrag, kurzTitel, stundenKurz, tagDanach, tageZeitraum, zeitpunktText, zeitraumText,
} from '../../pages/einsaetze/rechnung'
import { bescheinigungHtml } from '../../pages/einsaetze/druck'
import { passt, type Einsatz } from '../../pages/einsaetze/logik'
import { bescheinigung } from '../einsatzdoku/stunden'
import { pruefeEintrag } from '../einsatzdoku/anwesenheit'
import { einsatzBeginn, fuerEingabe, pbZeit, zeitMs } from '../einsatzdoku/zeit'
import type { EdAnwesenheit } from '../einsatzdoku/typen'

const K = (n: number) => String(n).padStart(15, 'a')
const LENA = K(1)
const MAX = K(2)
const HLF = K(3)
const JETZT = Date.UTC(2026, 11, 5, 15, 0) // 05.12.2026, 16:00 deutscher Zeit

/** Ortszeit des Geräts als Feldwert <input type="datetime-local"> */
const feld = (j: number, m: number, t: number, h: number, mi: number) => fuerEingabe(pbZeit(new Date(j, m - 1, t, h, mi).getTime()))

function eintrag(x: Partial<EdAnwesenheit>): EdAnwesenheit {
  return {
    id: K(100), organization_id: K(9), einsatz_id: K(50), user_id: LENA, user_name: 'Lena Berger', funktion: 'truppfuehrer', atemschutz: false, atemschutz_minuten: 0,
    fahrzeug_id: HLF, fahrzeug_name: 'HLF 20', ohne_fahrzeug: '', von: '2026-12-05 13:10:00.000Z', bis: '2026-12-05 14:40:00.000Z', status: 'bestaetigt',
    einsatz_nummer: '2026-0417', einsatz_stichwort: 'B3 Wohnungsbrand', einsatz_beginn: '2026-12-05 13:03:00.000Z', ...x,
  }
}

describe('Einsätze aus der Route', () => {
  it('Kurzfassung als Einsatz für die Prüfungen: ein reiner Tag bleibt ein Tag', () => {
    const e = kurzAlsEinsatz({ id: K(50), nummer: '2026-0417', stichwort: 'B3', beginn: '2026-12-05 12:00:00.000Z', ende: '', status: 'aktiv' })
    expect(e).toEqual({ id: K(50), unit: '2026-0417', keyword: 'B3', datum: '2026-12-05 12:00:00.000Z', ende_am: '', status: 'aktiv' })
    expect(einsatzBeginn(e).nurTag).toBe(true)
  })
  it('Alarm um 12:00 UTC (13:00 deutscher Zeit) bleibt genau, auch in der Route (Durchsicht 10.12.2026)', () => {
    const e = kurzAlsEinsatz({ id: K(51), nummer: '2026-0418', stichwort: 'THL 1', beginn: '2026-12-05 12:00:00.001Z', ende: '', status: 'aktiv' })
    expect(einsatzBeginn(e)).toEqual({ ms: Date.UTC(2026, 11, 5, 12), nurTag: false })
    expect(beginnAnzeige('2026-12-05 12:00:00.001Z')).toBe('05.12.2026, 13:00 Uhr')
  })
  it('aus den Kopien eines Eintrags (älter als das Fenster der Route)', () => {
    expect(kurzAusEintrag(eintrag({}))).toEqual({ id: K(50), nummer: '2026-0417', stichwort: 'B3 Wohnungsbrand', beginn: '2026-12-05 13:03:00.000Z', ende: '', status: '', probe: false, fahrzeuge: [] })
    // Eintrag eines Probealarms (einsatz_probe vom Server): der Einsatz bleibt als Probe erkennbar
    expect(kurzAusEintrag(eintrag({ einsatz_probe: true })).probe).toBe(true)
  })
  it('Titel: Stichwort, sonst Nummer, sonst „Einsatz“', () => {
    expect(kurzTitel({ nummer: '2026-0417', stichwort: ' B3  Wohnungsbrand ' })).toBe('B3 Wohnungsbrand')
    expect(kurzTitel({ nummer: '2026-0417', stichwort: '' })).toBe('Einsatz 2026-0417')
    expect(kurzTitel(null)).toBe('Einsatz')
  })
  it('Beginn nach deutscher Zeit; nur der Tag ohne erfundene Uhrzeit', () => {
    expect(beginnAnzeige('2026-12-05 13:03:00.000Z')).toBe('05.12.2026, 14:03 Uhr')
    expect(beginnAnzeige('2026-12-05 12:00:00.000Z')).toBe('05.12.2026')
    expect(beginnAnzeige('')).toBe('')
    expect(zeitpunktText('2026-07-01 22:30:00.000Z')).toBe('02.07.2026, 00:30')
  })
  it('Zeitraum am selben Tag und über Mitternacht', () => {
    expect(zeitraumText('2026-12-05 13:10:00.000Z', '2026-12-05 14:40:00.000Z')).toBe('05.12.2026, 14:10 bis 15:40')
    expect(zeitraumText('2026-12-31 22:00:00.000Z', '2027-01-01 01:00:00.000Z')).toBe('31.12.2026, 23:00 bis 01.01.2027, 02:00')
    expect(zeitraumText('2026-12-05 13:10:00.000Z', '')).toBe('05.12.2026, ab 14:10')
  })
  it('Stunden kurz mit einer Stelle', () => {
    expect(stundenKurz(3.5 * 3_600_000)).toBe('3,5')
    expect(stundenKurz(2 * 3_600_000)).toBe('2')
    expect(stundenKurz(-5)).toBe('0')
  })
})

describe('Einträge', () => {
  it('Meldungen der Prüfung landen am richtigen Feld', () => {
    expect(feldVonGrund('vor_einsatz')).toBe('zeit')
    expect(feldVonGrund('ueberschneidung')).toBe('zeit')
    expect(feldVonGrund('atemschutz_dauer')).toBe('atemschutz')
    expect(feldVonGrund('fahrzeug')).toBe('fahrzeug')
    expect(feldVonGrund('nur_selbst')).toBe('person')
    expect(feldVonGrund('unbekannt')).toBe('zeit')
  })
  it('jede Meldung von pruefeEintrag hat ein Feld', () => {
    const einsatz = { id: K(50), alarm_am: '2026-12-05 13:03:00.000Z' }
    const p = pruefeEintrag({ funktion: 'truppmann', ohne_fahrzeug: 'geraetehaus', von: '2026-12-05 03:00:00.000Z', bis: '2026-12-05 04:00:00.000Z' }, einsatz, JETZT, { id: LENA, fuehrung: false })
    expect(p.ok).toBe(false)
    expect(feldVonGrund((p as { grund: string }).grund)).toBe('zeit')
  })
  it('Gesamtstand: offen vor korrigiert vor bestätigt vor abgelehnt, „selbst bestätigt“ bleibt sichtbar', () => {
    expect(gesamtStand([eintrag({ status: 'abgelehnt' }), eintrag({ id: K(101), status: 'offen' })]).status).toBe('offen')
    expect(gesamtStand([eintrag({ status: 'abgelehnt' }), eintrag({ id: K(101) })]).status).toBe('bestaetigt')
    expect(gesamtStand([eintrag({ status: 'abgelehnt' })]).status).toBe('abgelehnt')
    expect(gesamtStand([eintrag({ selbst_bestaetigt: true })])).toEqual({ status: 'bestaetigt', selbst: true })
    expect(gesamtStand([])).toEqual({ status: 'offen', selbst: false })
  })
  it('je Fahrzeug: Fahrzeuge in der Reihenfolge der Liste, dann ohne Fahrzeug', () => {
    const fz = [{ id: K(4), name: 'MTW' }, { id: HLF, name: 'HLF 20' }]
    const g = jeFahrzeug([
      eintrag({ id: K(101), user_id: MAX, user_name: 'Max Mustermann', fahrzeug_id: '', fahrzeug_name: '', ohne_fahrzeug: 'nachgerueckt' }),
      eintrag({ id: K(102), von: '2026-12-05 13:20:00.000Z' }),
      eintrag({ id: K(103), user_id: MAX, user_name: 'Max Mustermann', fahrzeug_id: K(4), fahrzeug_name: 'MTW' }),
      eintrag({ id: K(104), user_id: K(7), user_name: 'Anna Beispiel', fahrzeug_id: '', fahrzeug_name: '', ohne_fahrzeug: 'geraetehaus' }),
      eintrag({ id: K(105), user_id: K(8), user_name: 'Erika Mustermann' }),
    ], fz)
    expect(g.map(x => x.titel)).toEqual(['MTW', 'HLF 20', 'Im Gerätehaus', 'Nachgerückt'])
    expect(g[1].eintraege.map(e => e.id)).toEqual([K(105), K(102)])
  })
})

describe('Einsatzformular: Alarm und Ende (Zeitfehler behoben)', () => {
  it('liest das Feld als Ortszeit des Geräts, nicht als UTC', () => {
    const z = einsatzZeiten({ alarm: '2026-12-05T14:03', ende: '' }, null, JETZT)
    expect(z).toEqual({ ok: true, alarm: pbZeit(new Date(2026, 11, 5, 14, 3).getTime()), ende: '' })
  })
  it('Speichern ohne Änderung verschiebt nichts (Sekunden bleiben)', () => {
    const vorher = { alarm_am: '2026-12-05 13:03:27.500Z', ende_am: '2026-12-05 14:50:05.000Z' }
    const z = einsatzZeiten({ alarm: fuerEingabe(vorher.alarm_am), ende: fuerEingabe(vorher.ende_am) }, vorher, JETZT)
    expect(z).toEqual({ ok: true, alarm: vorher.alarm_am, ende: vorher.ende_am })
  })
  it('Pflicht, lesbar, Ende nach dem Alarm, nicht in der Zukunft', () => {
    expect(einsatzZeiten({ alarm: '', ende: '' }, null, JETZT)).toMatchObject({ ok: false, feld: 'alarm' })
    expect(einsatzZeiten({ alarm: '', ende: '' }, null, JETZT, false)).toEqual({ ok: true, alarm: '', ende: '' })
    expect(einsatzZeiten({ alarm: '2026-02-30T10:00', ende: '' }, null, JETZT)).toMatchObject({ ok: false, feld: 'alarm', fehler: 'Die Alarmzeit ist kein gültiger Zeitpunkt.' })
    expect(einsatzZeiten({ alarm: feld(2026, 12, 5, 14, 0), ende: feld(2026, 12, 5, 13, 0) }, null, JETZT)).toMatchObject({ ok: false, feld: 'ende' })
    const morgen = new Date(JETZT + 86_400_000 + 3_600_000)
    expect(einsatzZeiten({ alarm: feld(2026, 12, 1, 8, 0), ende: fuerEingabe(pbZeit(morgen.getTime())) }, null, JETZT)).toMatchObject({ ok: false, feld: 'ende', fehler: 'Das Ende liegt in der Zukunft.' })
    expect(einsatzZeiten({ alarm: fuerEingabe(pbZeit(JETZT + 2 * 86_400_000)), ende: '' }, null, JETZT)).toMatchObject({ ok: false, feld: 'alarm' })
  })
  it('Vorbelegung: Alarmzeit, sonst Datum mit Uhrzeit; nur ein Tag bleibt leer', () => {
    expect(alarmVorbelegung({ alarm_am: '2026-12-05 13:03:00.000Z', datum: '2026-12-05 12:00:00.000Z' })).toBe('2026-12-05 13:03:00.000Z')
    expect(alarmVorbelegung({ datum: '2026-12-05 13:03:00.000Z' })).toBe('2026-12-05 13:03:00.000Z')
    expect(alarmVorbelegung({ datum: '2026-12-05 12:00:00.000Z' })).toBe('')
  })
})

describe('Alarm einfügen', () => {
  const alle = [{ id: K(60), unit: '2026-0417' }]
  it('nur Nummer, Stichwort und Alarmzeit; datum = Alarmzeit, läuft, Herkunft alarmtext', () => {
    const a = alarmEinsatz({ nummer: ' 2026-0418 ', stichwort: 'THL 1', alarm: '2026-12-05T14:03' }, alle, JETZT)
    const t = pbZeit(new Date(2026, 11, 5, 14, 3).getTime())
    expect(a).toEqual({ ok: true, daten: { keyword: 'THL 1', unit: '2026-0418', datum: t, alarm_am: t, status: 'aktiv', herkunft: 'alarmtext' } })
  })
  it('gibt es die Nummer schon (ohne Rücksicht auf Leerzeichen), kommt der vorhandene Einsatz zurück', () => {
    expect(alarmEinsatz({ nummer: '2026 - 0417', stichwort: 'B3', alarm: '2026-12-05T14:03' }, alle, JETZT)).toMatchObject({ ok: false, feld: 'nummer', vorhanden: K(60) })
  })
  it('ohne Nummer vergibt Responda eine; ohne Nummer und Stichwort nicht', () => {
    const a = alarmEinsatz({ nummer: '', stichwort: 'B3', alarm: '2026-12-05T14:03' }, alle, JETZT, () => 0.5)
    expect(a.ok && a.daten.unit).toBe('E-2026-55000')
    expect(alarmEinsatz({ nummer: '', stichwort: ' ', alarm: '2026-12-05T14:03' }, alle, JETZT)).toMatchObject({ ok: false, feld: 'stichwort' })
    expect(alarmEinsatz({ nummer: '1', stichwort: '', alarm: '' }, alle, JETZT)).toMatchObject({ ok: false, feld: 'alarm' })
  })
})

describe('Suche mit dem Ort aus dem Bericht', () => {
  const e = { id: K(50), unit: '2026-0417', keyword: 'B3', datum: '', status: 'aktiv', organization_id: K(9), created: '' } as Einsatz
  it('Ort, Ortsteil, Objekt und Zusatz sind suchbar', () => {
    const t = berichtSuchtext({ strasse: 'Musterweg', hausnummer: '5', plz: '86150', ort: 'Musterstadt', ortsteil: 'Nord', objekt: 'Grundschule' })
    expect(t).toBe('Musterweg 5, 86150 Musterstadt (Nord) Grundschule')
    expect(passt(e, 'musterstadt grundschule', t)).toBe(true)
    expect(passt(e, 'musterstadt', '')).toBe(false)
    expect(berichtSuchtext(null)).toBe('')
  })
})

describe('Bescheinigung', () => {
  it('Tage: der Tag danach, Jahreswechsel, ungültige Tage', () => {
    expect(tagDanach('2026-12-31')).toBe('2027-01-01')
    expect(tagDanach('2028-02-28')).toBe('2028-02-29')
    expect(tagDanach('2026-02-30')).toBe('')
    expect(tagDanach('kaputt')).toBe('')
  })
  it('Zeitraum nach deutscher Zeit, beide Tage eingeschlossen; umgekehrt oder leer: null', () => {
    const z = tageZeitraum('2026-01-01', '2026-12-31')!
    expect(pbZeit(z.von)).toBe('2025-12-31 23:00:00.000Z')
    expect(pbZeit(z.bis)).toBe('2026-12-31 23:00:00.000Z')
    const sommer = tageZeitraum('2026-03-29', '2026-03-29')!
    expect((sommer.bis - sommer.von) / 3_600_000).toBe(23)
    expect(tageZeitraum('2026-12-31', '2026-01-01')).toBeNull()
    expect(tageZeitraum('', '2026-01-01')).toBeNull()
  })
  it('Zeitraum nur im geladenen Jahr (sonst fehlten Einsätze; Durchsicht 10.12.2026)', () => {
    expect(bescheinigungZeitraum('2025-06-01', '2026-12-31', 2026)).toBe('jahr')
    expect(bescheinigungZeitraum('2026-06-01', '2027-01-05', 2026)).toBe('jahr')
    expect(bescheinigungZeitraum('2026-12-31', '2026-01-01', 2026)).toBe('ungueltig')
    expect(bescheinigungZeitraum('2026-01-01', '2026-12-31', 2026)).toEqual(tageZeitraum('2026-01-01', '2026-12-31'))
    expect(bescheinigungZeitraum('2026-03-01', '2026-03-31', 2026)).toEqual(tageZeitraum('2026-03-01', '2026-03-31'))
  })
  it('Seite: Datum, Zeiten, Dauer, Nummer; kein Stichwort, kein Ort, alles maskiert', () => {
    const z = tageZeitraum('2026-01-01', '2026-12-31')!
    const b = bescheinigung([eintrag({}), eintrag({ id: K(101), status: 'offen', einsatz_nummer: '2026-0999' })], z.von, z.bis)
    const html = bescheinigungHtml({ organisation: 'Feuerwehr Musterstadt', person: 'Lena <Berger>', zeitraum: '01.01.2026 bis 31.12.2026', zeilen: b.zeilen, summe: b.summe, erstellt: '05.12.2026' })
    expect(html).toContain('<td>05.12.2026</td><td>14:10</td><td>15:40</td><td class="zahl">1 Std. 30 Min.</td><td>2026-0417</td>')
    expect(html).toContain('Lena &lt;Berger&gt;')
    expect(html).not.toContain('Wohnungsbrand')
    expect(html).not.toContain('2026-0999')
    expect(html).toContain('1 Std. 30 Min.')
    const leer = bescheinigungHtml({ organisation: 'Feuerwehr Musterstadt', person: 'Max Mustermann', zeitraum: '–', zeilen: [], summe: '0 Min.', erstellt: '05.12.2026' })
    expect(leer).toContain('keine bestätigten Einsatzzeiten')
    expect(zeitMs('2026-12-05 13:10:00.000Z')).not.toBeNull()
  })
})
