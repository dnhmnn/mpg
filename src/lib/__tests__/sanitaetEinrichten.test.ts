import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { FELDER, leereWerte, wertePruefen } from '../sanitaet/einstellungen'
import { plaetzePruefen } from '../sanitaet/plaetze'
import type { Platz } from '../sanitaet/typen'
import {
  bereicheVon, bereichVorschlag, bestaetigtText, dienstGruppen, dienstZeile, eigenerStand, endePlus, nochPlaetze, plaetzeDazu, plaetzeFuerServer, plaetzeGleich, plaetzeText,
  startAnsicht, stelleZeit, verlaufText, zeitText, zieleAbweichung, zieleForm, zieleFuerServer, type DienstEintrag, type DienstKurz, type ZugangKurz,
} from '../../pages/sanitaet/einrichten'

// 25.12.2026, 15:00 in Berlin
const JETZT = Date.parse('2026-12-25T14:00:00Z')
const pb = (iso: string) => iso.replace('T', ' ')
const zugang = {} as ZugangKurz
const dienst = (id: string, stellen: string[], status?: string): DienstKurz => ({
  einsatz: { id, nummer: `SAN-${id}`, stichwort: 'Stadtfest', beginn: '' }, anfragen: 0, zugang,
  stellen: stellen.map((name, i) => ({ id: id + i, name, von: '', bis: '', offen: true })),
  eintrag: status ? { id: 'e' + id, status: status as never, rolle: 'helfer', wirksam_ab: '' } : null,
})

describe('Zeiten', () => {
  it('heute nur die Uhrzeit, sonst mit Tag, anderes Jahr mit Jahr, immer Berliner Zeit', () => {
    expect(zeitText(pb('2026-12-25T21:00:00.000Z'), JETZT)).toBe('22:00')
    expect(zeitText(pb('2026-12-25T23:30:00.000Z'), JETZT)).toBe('26.12., 00:30')
    expect(zeitText(pb('2027-01-01T01:00:00.000Z'), JETZT)).toBe('01.01.2027, 02:00')
    for (const x of ['', null, undefined, 'quatsch']) expect(zeitText(x, JETZT)).toBe('')
  })
  it('läuft, vorbei, später, beendet', () => {
    const s = { von: pb('2026-12-25T09:00:00Z'), bis: pb('2026-12-25T21:00:00Z') }
    expect(stelleZeit(s, JETZT)).toBe('läuft bis 22:00')
    expect(stelleZeit({ ...s, bis: pb('2026-12-25T13:00:00Z') }, JETZT)).toBe('Ende war 14:00')
    expect(stelleZeit({ ...s, von: pb('2026-12-26T09:00:00Z'), bis: pb('2026-12-26T19:00:00Z') }, JETZT)).toBe('ab 26.12., 10:00')
    expect(stelleZeit({ ...s, status: 'beendet', beendet_am: pb('2026-12-25T12:30:00Z') }, JETZT)).toBe('beendet 13:30')
  })
  it('verlängern zählt ab dem Ende, ist es vorbei ab jetzt', () => {
    expect(endePlus(pb('2026-12-25T21:00:00.000Z'), 2, JETZT)).toBe('2026-12-25 23:00:00.000Z')
    expect(endePlus(pb('2026-12-25T10:00:00.000Z'), 1, JETZT)).toBe('2026-12-25 15:00:00.000Z')
  })
})

describe('Start', () => {
  it('zuerst der eigene Dienst, dann die wartende Anfrage, sonst die Reihenfolge des Servers', () => {
    const a = dienst('a', ['UHS 1']), b = dienst('b', ['UHS 2'], 'angefragt'), c = dienst('c', ['UHS 3'], 'aktiv'), d = dienst('d', [], 'aktiv')
    const s = startAnsicht([a, b, c, d])
    expect(s.haupt).toBe(c)
    expect(s.weitere).toEqual([b, a])
    expect(s.ohne).toEqual([d])
    expect(startAnsicht([]).haupt).toBeNull()
    expect(startAnsicht([d]).haupt).toBeNull()
  })
  it('kleine Zeile nennt höchstens zwei Stellen', () => {
    expect(dienstZeile(dienst('a', ['UHS 1']))).toBe('UHS 1 · Nr. SAN-a')
    expect(dienstZeile(dienst('a', ['1', '2', '3', '4']))).toBe('1, 2 und 2 weitere · Nr. SAN-a')
    expect(dienstZeile(dienst('a', []))).toBe('Nr. SAN-a')
  })
})

describe('Der eigene Stand', () => {
  const e = (status: string, rest = {}) => eigenerStand({ id: 'x', status: status as never, rolle: 'helfer', wirksam_ab: '', ...rest }, JETZT)
  it('anfragen geht genau dann, wenn es der Server annimmt', () => {
    expect(eigenerStand(null, JETZT)).toMatchObject({ art: 'nicht', anfragen: true })
    expect(['aktiv', 'angefragt', 'abgelehnt', 'ausgetragen', 'entzogen'].map(s => e(s).anfragen)).toEqual([false, false, true, true, false])
  })
  it('vorab eingetragen ist noch nicht im Dienst', () => {
    expect(e('aktiv', { wirksam_ab: pb('2026-12-25T17:00:00Z') })).toMatchObject({ art: 'spaeter', marke: 'Ab 18:00' })
    expect(e('aktiv', { wirksam_ab: pb('2026-12-25T13:00:00Z') }).art).toBe('dienst')
    expect(e('aktiv', { rolle: 'leitung' }).text).toMatch(/Leitung der Stelle/)
  })
})

describe('Dienstliste', () => {
  const p = (name: string, status: string, rest: Partial<DienstEintrag> = {}): DienstEintrag => ({ id: name, user_id: name, name, rolle: 'helfer', status: status as never, wirksam_ab: '', gilt: true, ...rest })
  it('Gruppen: Anfragen, im Dienst (Leitung zuerst), später, vorbei', () => {
    const g = dienstGruppen([
      p('Cem', 'aktiv'), p('Anna', 'aktiv'), p('Dana', 'aktiv', { rolle: 'leitung' }), p('Emil', 'angefragt'), p('Ben', 'entzogen'), p('Kim', 'ausgetragen'), p('Lena', 'abgelehnt'),
      p('Nora', 'aktiv', { wirksam_ab: pb('2026-12-26T09:00:00Z') }), p('Max', 'aktiv', { wirksam_ab: pb('2026-12-25T17:00:00Z') }),
    ], JETZT)
    expect(g.da.map(x => x.name)).toEqual(['Dana', 'Anna', 'Cem'])
    expect(g.spaeter.map(x => x.name)).toEqual(['Max', 'Nora'])
    expect(g.anfragen.map(x => x.name)).toEqual(['Emil'])
    expect(g.vorbei.map(x => x.name)).toEqual(['Ben', 'Kim', 'Lena'])
  })
  it('wer eingetragen hat', () => {
    expect(bestaetigtText(p('Anna', 'aktiv', { bestaetigt_von: 'Lena Berger', bestaetigt_als: 'admin', bestaetigt_am: pb('2026-12-25T13:03:00Z') }), JETZT)).toBe('Eingetragen von Lena Berger (Leitung), 14:03')
    expect(bestaetigtText(p('Anna', 'aktiv'), JETZT)).toBe('')
  })
})

describe('Plätze', () => {
  const vier = plaetzeDazu([], { bereich: ' Zelt 1 ', art: 'liege', anzahl: 4 })
  it('zählt über die ganze Stelle weiter und bleibt beim Bereich', () => {
    expect(vier.map(p => [p.bereich, p.name])).toEqual([1, 2, 3, 4].map(n => ['Zelt 1', `Liege ${n}`]))
    const mehr = plaetzeDazu(plaetzeDazu(vier, { bereich: 'Zelt 2', art: 'liege', anzahl: 1 }), { bereich: 'zelt 1', art: 'stuhl', anzahl: 2 })
    expect(mehr.map(p => `${p.bereich}/${p.name}`)).toEqual(['Zelt 1/Liege 1', 'Zelt 1/Liege 2', 'Zelt 1/Liege 3', 'Zelt 1/Liege 4', 'Zelt 1/Stuhl 1', 'Zelt 1/Stuhl 2', 'Zelt 2/Liege 5'])
    expect(new Set(mehr.map(p => p.id)).size).toBe(7)
    expect(bereicheVon(mehr).map(b => [b.bereich, b.plaetze.length])).toEqual([['Zelt 1', 6], ['Zelt 2', 1]])
    expect(plaetzeText(mehr)).toBe('5 Liegen, 2 Stühle')
  })
  it('was so entsteht, nimmt der Server an; bestehende Kennungen bleiben, vorläufige gehen nicht mit', () => {
    let n = 0
    const r = plaetzePruefen(plaetzeFuerServer(vier), () => `platz000000000${++n}`)
    expect(r.ok).toBe(true)
    if (r.ok === false) return
    const gespeichert = r.setzen as Platz[]
    expect(gespeichert.every(p => p.id.length === 15)).toBe(true)
    const neu = plaetzeFuerServer(plaetzeDazu(gespeichert, { bereich: 'Zelt 1', art: 'beobachtung', anzahl: 1 }))
    expect(neu.map(p => p.id)).toEqual([...gespeichert.map(p => p.id), undefined])
    expect(plaetzeGleich(gespeichert, gespeichert.map(p => ({ ...p, gesperrt: false })))).toBe(true)
    expect(plaetzeGleich(gespeichert, gespeichert.map((p, i) => ({ ...p, gesperrt: i === 0 })))).toBe(false)
  })
  it('leer, Einzahl, Grenze, Vorschlag', () => {
    expect(plaetzeText([])).toBe('ohne Plätze')
    expect(plaetzeText(plaetzeDazu([], { bereich: 'x', art: 'liege', anzahl: 3 }).map((p, i) => ({ ...p, gesperrt: !i })))).toBe('3 Liegen, davon 1 gesperrt')
    expect(plaetzeText(plaetzeDazu([], { bereich: 'x', art: 'sonstiges', anzahl: 1 }))).toBe('1 sonstiger Platz')
    expect(bereichVorschlag([])).toBe('Bereich 1')
    expect(bereichVorschlag(vier)).toBe('Zelt 1')
    expect(nochPlaetze(vier)).toBe(76)
  })
})

describe('Zielzeiten und Intervalle: Felder', () => {
  it('leer bleibt leer, 0 bleibt 0, hin und zurück ohne Verlust', () => {
    const leer = zieleForm(null)
    expect(Object.keys(leer).length).toBe(FELDER.length + 1)
    expect(Object.values(leer).every(x => x === '')).toBe(true)
    expect(wertePruefen(zieleFuerServer(leer))).toEqual({ ok: true, setzen: leereWerte() })
    const w = { ...leereWerte(), erst: 10, manv: 5, manv_text: 'Leitung rufen' }
    w.ziel.rot = 0
    w.takt.blau = 120
    expect(zieleForm(w)['ziel.rot']).toBe('0')
    expect(wertePruefen(zieleFuerServer(zieleForm(w)))).toEqual({ ok: true, setzen: w })
  })
  it('nennt, was inzwischen anders gespeichert ist', () => {
    const w = { ...leereWerte(), erst: 10 }
    expect(zieleAbweichung({ ...zieleForm(w), erst: '15', manv: '3' }, w)).toEqual({ erst: '10', manv: 'leer' })
    expect(zieleAbweichung(zieleForm(w), w)).toEqual({})
  })
})

describe('Verlauf der Stelle', () => {
  it('jede Art, die der Server für Stelle und Dienstliste schreibt, hat einen eigenen Satz', () => {
    const server = readFileSync(new URL('../../../pb_hooks/sanitaet-server.js', import.meta.url), 'utf8')
    const arten = [...new Set([...server.matchAll(/"((?:stelle|dienst|plaetze|viele|bildschirm)_?[a-z_]*)"/g)].map(m => m[1]))]
      .filter(a => /^(stelle_(eroeffnet|ende|beendet)|plaetze|dienst_(angefragt|eingetragen|abgelehnt|rolle|ausgetragen|entzogen)|viele_zugleich(_ende)?|bildschirm_(code|gekoppelt|getrennt))$/.test(a))
    expect(arten.length).toBeGreaterThanOrEqual(12)
    for (const art of arten) {
      const t = verlaufText({ art, am: '', wer: 'Lena Berger', von: '4 Plätze', nach: 'Helfer', ...(art === 'stelle_beendet' ? {} : { text: 'Anna Beispiel' }) }, JETZT)
      expect([art, t]).not.toEqual([art, 'Anna Beispiel'])
      expect(t).not.toBe('Eintrag')
    }
  })
  it('Texte', () => {
    expect(verlaufText({ art: 'stelle_ende', am: '', wer: '', von: pb('2026-12-25T21:00:00Z'), nach: pb('2026-12-25T23:00:00Z') }, JETZT)).toBe('Ende geändert: 22:00 → 26.12., 00:00')
    expect(verlaufText({ art: 'unbekannt', am: '', wer: '' }, JETZT)).toBe('Eintrag')
  })
})
