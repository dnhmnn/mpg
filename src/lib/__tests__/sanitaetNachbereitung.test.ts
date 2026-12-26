// Nachbereitung eines Sanitätsdienstes: Auswertung ohne Namen und Zeiten aus der Dienstliste (Owner, 26.12.2026).
// Erfundene Daten: Stadtfest Musterstadt, UHS Marktplatz. Zeiten in deutscher Zeit über B().
import { describe, expect, it } from 'vitest'
import { berlinZuUtc, MINUTE, pbZeit as pb, STUNDE, uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import * as S from '../sanitaet/server'
import type { ListenEintrag, SanFall, SanStelle, SanWerte } from '../sanitaet/typen'

const B = (tag: string, h: number, m = 0) => berlinZuUtc(tag, h * 60 + m)
const T = '2027-06-12'
const id = (s: string) => (s + '000000000000000').slice(0, 15)
const ORG = id('orga'), EINSATZ = id('einsatz'), STELLE = id('stelle')
const W: SanWerte = {
  ziel: { rot: 3, orange: 17, gelb: 41, gruen: 83, blau: 131 }, takt: { rot: 6, orange: 13, gelb: 29, gruen: 47, blau: 61 },
  erst: 9, behandlung: 23, beobachtung: 37, manv: 5, manv_text: '',
}
const stelle = (x: Partial<SanStelle> = {}): SanStelle => ({
  id: STELLE, organization_id: ORG, einsatz_id: EINSATZ, name: 'UHS Marktplatz', status: 'beendet', von: pb(B(T, 17, 30)), bis: pb(B(T, 23, 30)), beendet_am: pb(B(T, 23, 40)), plaetze: [], ...x,
})
let nr = 0
/** kam und ging in Minuten nach 17:00, behandelt nach so vielen Minuten Wartezeit (null: kein Beginn eingetragen) */
const fall = (kam: number, ging: number, wartet: number | null, x: Partial<SanFall> = {}): SanFall => {
  const an = B(T, 17) + kam * MINUTE
  return {
    id: id('fall' + ++nr), organization_id: ORG, einsatz_id: EINSATZ, stelle_id: STELLE, nummer: nr, stufe: 'gruen', stand: 'beendet', erfasst_am: pb(an), ankunft_angegeben: '',
    behandlung_ab: wartet === null ? '' : pb(an + wartet * MINUTE), beendet_am: pb(B(T, 17) + ging * MINUTE), verbleib: 'entlassen', ueberfuehrt_am: pb(B(T, 23)), alter_wert: '30', alter_einheit: 'jahre',
    name: 'Mustermann', vorname: 'Max', initialen: 'MM', ...x,
  }
}

describe('Auswertung eines Dienstes', () => {
  it('unter 5 Patienten bleibt nur die Gesamtzahl, auch im gespeicherten Datensatz', () => {
    for (const n of [0, 1, 4]) {
      const z = S.auswerten(stelle(), Array.from({ length: n }, () => fall(60, 90, 5, { stufe: 'rot', verbleib: 'rettungsdienst', alter_wert: '9' })), W)
      expect(z).toEqual({ patienten: n, nur_gesamt: true, draussen: 0, draussen_min: null, uebergeben: 0, unter18: 0, ohne_alter: 0, ohne_beginn: 0, schritt: 1, saeulen: [], stufen: [], verbleib: [], voll: null })
    }
    expect(S.auswerten(stelle(), Array.from({ length: 5 }, () => fall(60, 90, 5)), W).nur_gesamt).toBe(false)
  })

  it('Storniertes und Patienten anderer Stellen zählen nicht', () => {
    const l = [...Array.from({ length: 5 }, () => fall(60, 90, 5)), fall(60, 90, 5, { stand: 'storniert' }), fall(60, 90, 5, { stelle_id: id('andere') })]
    expect(S.auswerten(stelle(), l, W).patienten).toBe(5)
  })

  it('Wartezeit erst ab 3 gemessenen, Ziel der Organisation, „ohne Beginn“ zählt nicht mit', () => {
    const l = [
      fall(10, 60, 2, { stufe: 'rot' }), fall(20, 60, 9, { stufe: 'rot' }),
      fall(30, 90, 10, { stufe: 'gelb' }), fall(31, 90, 41, { stufe: 'gelb' }), fall(32, 120, 42, { stufe: 'gelb' }), fall(33, 90, null, { stufe: 'gelb' }),
      fall(40, 90, 5, { stufe: '' }),
    ]
    const z = S.auswerten(stelle(), l, W)
    expect(z.stufen).toEqual([
      { stufe: 'rot', n: 2, gemessen: 2, schnitt: null, ziel: null, im_ziel: null },
      { stufe: 'gelb', n: 4, gemessen: 3, schnitt: 31, ziel: 41, im_ziel: 2 },
      { stufe: '', n: 1, gemessen: 1, schnitt: null, ziel: null, im_ziel: null },
    ])
    expect(z.ohne_beginn).toBe(1)
    // Ohne Ziel der Organisation gibt es keinen Vergleich, den Schnitt schon
    const ohne = S.auswerten(stelle(), l, { ...W, ziel: { ...W.ziel, gelb: null } } as SanWerte).stufen[1]
    expect([ohne.schnitt, ohne.ziel, ohne.im_ziel]).toEqual([31, null, null])
  })

  it('Verbleib: nach Häufigkeit; Verstorbene, Polizei und Sonstiges nur zusammen als „Sonstiger Verbleib“', () => {
    const l = ['entlassen', 'entlassen', 'rettungsdienst', 'verstorben', 'polizei', 'sonstiges', '', 'rettungsdienst', 'rettungsdienst'].map(v => fall(60, 90, 5, { verbleib: v }))
    const z = S.auswerten(stelle(), l, W)
    expect(z.verbleib).toEqual([{ id: 'rettungsdienst', n: 3 }, { id: 'entlassen', n: 2 }, { id: 'anderes', n: 4 }])
    expect(z.uebergeben).toBe(3)
    expect(z.verbleib.map(v => S.ausgangName(v.id))).toEqual(['An den Rettungsdienst übergeben', 'Entlassen', 'Sonstiger Verbleib'])
    expect(JSON.stringify(z)).not.toMatch(/verstorben|polizei/)
  })

  it('je Stunde nach deutscher Zeit, leere Stunden bleiben stehen', () => {
    const z = S.auswerten(stelle(), [5, 59, 60, 190, 191].map(k => fall(k, 300, 5)), W)
    expect(z.schritt).toBe(1)
    expect(z.saeulen).toEqual([{ tag: T, h: 17, n: 2 }, { tag: T, h: 18, n: 1 }, { tag: T, h: 19, n: 0 }, { tag: T, h: 20, n: 2 }])
  })

  it('lange Dienste: breitere Säulen statt vieler, höchstens 12, zusammen alle Patienten', () => {
    for (const stunden of [11, 12, 20, 30, 47, 72, 167]) {
      const l = Array.from({ length: 40 }, (_, i) => { const am = B(T, 9) + Math.round(i / 39 * stunden * 60) * MINUTE; return fall(0, 0, null, { erfasst_am: pb(am), beendet_am: pb(am + 10 * MINUTE) }) })
      const z = S.auswerten(stelle(), l, W)
      expect(z.saeulen.length).toBeLessThanOrEqual(12)
      expect(z.saeulen.reduce((s, x) => s + x.n, 0)).toBe(40)
      expect(z.saeulen.every(s => s.h % z.schritt === 0)).toBe(true)
    }
  })

  it('Zeitumstellung: Säulen stehen nach der Uhr an der Wand', () => {
    const tag = '2027-10-31'
    const z = S.auswerten(stelle(), [B(tag, 0, 30), B(tag, 1, 30), B(tag, 3, 30), B(tag, 4, 30), B(tag, 4, 40)].map(am => fall(0, 0, null, { erfasst_am: pb(am), beendet_am: pb(am + STUNDE) })), W)
    expect(z.saeulen.map(s => [s.h, s.n])).toEqual([[0, 1], [1, 1], [2, 0], [3, 1], [4, 2]])
  })

  it('am vollsten: zugleich da, wer geht, macht zuerst Platz; Uhrzeit auf 5 Minuten', () => {
    const z = S.auswerten(stelle(), [fall(0, 60, 5), fall(30, 90, 5), fall(62, 100, 5), fall(63, 120, 5), fall(90, 130, 5)], W)
    expect(z.voll?.n).toBe(3)
    expect(uhrzeitBerlin(zeitMs(z.voll?.am) || 0)).toBe('18:05')
  })

  it('draußen: Weg zum Patienten erst ab 3, wer nie ankam, war nicht zugleich da', () => {
    const d = (los: number, da: number, x: Partial<SanFall> = {}) => fall(los, 200, null, { los_am: pb(B(T, 17) + los * MINUTE), patient_am: pb(B(T, 17) + da * MINUTE), angekommen_am: '', ...x })
    const l = [d(10, 14), d(20, 23), d(30, 35), fall(10, 20, 5), fall(30, 40, 5)]
    const z = S.auswerten(stelle(), l, W)
    expect([z.draussen, z.draussen_min, z.voll?.n]).toEqual([3, 4, 1])
    expect(S.auswerten(stelle(), [d(10, 14), d(20, 23), ...Array.from({ length: 3 }, () => fall(1, 5, 1))], W).draussen_min).toBe(null)
  })

  it('unter 18 und ohne Alter', () => {
    const z = S.auswerten(stelle(), [fall(1, 9, 1, { alter_wert: '17' }), fall(1, 9, 1, { alter_wert: '18' }), fall(1, 9, 1, { alter_wert: '20', alter_einheit: 'monate' }), fall(1, 9, 1, { alter_wert: '' }), fall(1, 9, 1)], W)
    expect([z.unter18, z.ohne_alter]).toEqual([2, 1])
  })

  it('im Ergebnis steht nichts, was zu einem Menschen führt', () => {
    const l = Array.from({ length: 9 }, (_, i) => fall(i * 7, 200, 5, { stufe: i % 2 ? 'gelb' : 'rot', beschwerde: 'Sturz', kennzeichen: 'A1', zustaendig: id('lena'), zustaendig_name: 'Lena Berger', protokoll_id: id('prot') } as Partial<SanFall>))
    const t = JSON.stringify(S.auswerten(stelle(), l, W))
    for (const x of ['Mustermann', 'Max', 'MM', 'Sturz', 'A1', 'Lena', 'fall', 'prot', STELLE, 'nummer', 'name']) expect(t).not.toContain(x)
  })

  it('gesichert wird erst, wenn die Stelle beendet und jeder Fall Protokoll oder storniert ist', () => {
    const ok = [fall(1, 9, 1), fall(1, 9, 1, { stand: 'storniert', ueberfuehrt_am: '' })]
    expect(S.auswertungFertig(stelle(), ok)).toBe(true)
    expect(S.auswertungFertig(stelle({ status: 'offen' }), ok)).toBe(false)
    expect(S.auswertungFertig(stelle(), [...ok, fall(1, 9, 1, { ueberfuehrt_am: '' })])).toBe(false)
    expect(S.auswertungFertig(stelle(), [...ok, fall(1, 9, 1, { stand: 'draussen' })])).toBe(false)
    expect(S.auswertungFertig(stelle(), [...ok, fall(1, 9, 1, { ueberfuehrt_am: '', stelle_id: id('andere') })])).toBe(true)
  })

  it('sehen nur Führung, ärztliche Leitung und Leitung', () => {
    const p = (x: Record<string, unknown>) => S.personAus({ id: id('lena'), organization_id: ORG, role: 'sanitaeter', permissions: { dashboard: true }, ...x }, B(T, 12))
    expect(S.darfAuswertung(p({}))).toBe(false)
    expect(S.darfAuswertung(null)).toBe(false)
    for (const x of [{ permissions: { einsaetze: true } }, { permissions: { patienten: true } }, { role: 'admin' }]) expect(S.darfAuswertung(p(x))).toBe(true)
  })

  it('ein Jahr: Stellen eines Einsatzes sind ein Dienst; die Dienstliste zählt einmal; kleine Stellen nur gesamt', () => {
    const satz = (e: string, s: string, von: number, patienten: number, uebergeben: number, personen = 6): S.AuswertungSatz => ({
      einsatz_id: id(e), einsatz_nummer: e, einsatz_titel: e, stelle_id: id(s), stelle_name: s, von: pb(B(T, von)), bis: pb(B(T, von + 4)), personen,
      zahlen: { ...S.auswerten(stelle(), [], W), patienten, nur_gesamt: patienten < 5, uebergeben: patienten < 5 ? 0 : uebergeben },
    })
    const l = S.dienste([satz('A', 'b', 11, 20, 3), satz('B', 'x', 14, 4, 2), satz('A', 'a', 10, 3, 1)])
    expect(l.map(d => [d.nummer, d.patienten, d.uebergeben, d.personen, d.stellen.map(s => s.stelle_name)])).toEqual([['B', 4, null, 6, ['x']], ['A', 23, 3, 6, ['a', 'b']]])
    expect([l[1].von, l[1].bis]).toEqual([pb(B(T, 10)), pb(B(T, 15))])
    expect(S.jahrSumme(l)).toEqual({ dienste: 2, patienten: 27, uebergeben: 3, ohne: 2 })
  })
})

describe('Wann war der Dienst zu Ende', () => {
  const e = (s: SanStelle, f: SanFall[] = []) => { const x = S.dienstEnde(s, f); return x === null ? null : uhrzeitBerlin(x) }
  it('geplant, früher beendet, später mit dem letzten Patienten', () => {
    expect(e(stelle())).toBe('23:30')
    expect(e(stelle({ beendet_am: pb(B(T, 22, 50)) }))).toBe('22:50')
    expect(e(stelle({ beendet_am: pb(B(T, 24, 20)) }), [fall(0, 7 * 60 + 5, 5)])).toBe('00:05')
  })
  it('vom Server erst am nächsten Tag beendet: das geplante Ende gilt', () => {
    const spaet = pb(B(T, 23, 30) + 37 * STUNDE)
    expect(e(stelle({ beendet_am: spaet }), [fall(0, 0, null, { beendet_am: spaet })])).toBe('23:30')
  })
})

describe('Zeiten aus der Dienstliste', () => {
  const eintrag = (name: string, x: Partial<ListenEintrag> = {}): ListenEintrag => ({
    id: id('e' + name), organization_id: ORG, einsatz_id: EINSATZ, user_id: id(name.toLowerCase()), name, rolle: 'helfer', status: 'aktiv', bestaetigt_von: id('kim'), bestaetigt_als: 'fuehrung', wirksam_ab: pb(B(T, 16)), ...x,
  })
  const zeit = (x: S.Dienstzeit) => `${x.name} ${uhrzeitBerlin(zeitMs(x.von) || 0)} ${uhrzeitBerlin(zeitMs(x.bis) || 0)}${x.frueher ? ' früher' : ''}`

  it('Beginn und Ende des Dienstes, später dazugekommen, früher ausgetragen', () => {
    const l = S.dienstzeiten([
      eintrag('Cem'), eintrag('Anna', { wirksam_ab: '' }), eintrag('Ben', { wirksam_ab: pb(B(T, 19, 12) + 41000) }),
      eintrag('Dana', { status: 'ausgetragen', ausgetragen_am: pb(B(T, 21)) }),
    ], [stelle()], [])
    expect(l.map(zeit)).toEqual(['Anna 17:30 23:30', 'Ben 19:12 23:30', 'Cem 17:30 23:30', 'Dana 17:30 21:00 früher'])
  })
  it('kein Vorschlag: nur angefragt, abgelehnt, entzogen, nicht bestätigt, vor dem Beginn weg, unlesbar', () => {
    const l = [
      eintrag('A', { status: 'angefragt' }), eintrag('B', { status: 'abgelehnt' }), eintrag('C', { status: 'entzogen', ausgetragen_am: pb(B(T, 20)) }), eintrag('D', { bestaetigt_von: '' }),
      eintrag('E', { status: 'ausgetragen', ausgetragen_am: pb(B(T, 17)) }), eintrag('F', { wirksam_ab: 'gestern' }), eintrag('G', { status: 'ausgetragen', ausgetragen_am: '' }), eintrag('H', { wirksam_ab: pb(B(T, 23, 50)) }),
    ]
    expect(S.dienstzeiten(l, [stelle()], [])).toEqual([])
  })
  it('erst, wenn alle Stellen beendet sind; mehrere zusammen; eine nie genutzte zählt nicht', () => {
    const e = [eintrag('Anna')]
    expect(S.dienstzeiten(e, [], [])).toEqual([])
    expect(S.dienstzeiten(e, [stelle(), stelle({ id: id('zwei'), status: 'offen' })], [])).toEqual([])
    const zwei = stelle({ id: id('zwei'), von: pb(B(T, 15)), bis: pb(B(T, 20)), beendet_am: pb(B(T, 20)) })
    expect(S.dienstzeiten(e, [stelle(), zwei], []).map(x => uhrzeitBerlin(zeitMs(x.von) || 0))).toEqual(['16:00'])
    const nie = stelle({ id: id('nie'), von: pb(B(T, 8)), bis: pb(B(T, 12)), beendet_am: pb(B(T, 7)) })
    expect(S.dienstzeiten([eintrag('Anna', { wirksam_ab: '' })], [stelle(), nie], []).map(zeit)).toEqual(['Anna 17:30 23:30'])
  })
  it('länger als 24 Stunden: kein Vorschlag, wer später kam, bekommt einen', () => {
    const lang = stelle({ von: pb(B(T, 8)), bis: pb(B('2027-06-14', 8)), beendet_am: pb(B('2027-06-14', 8)) })
    expect(S.dienstzeiten([eintrag('Anna', { wirksam_ab: '' }), eintrag('Ben', { wirksam_ab: pb(B('2027-06-13', 20)) })], [lang], []).map(x => x.name)).toEqual(['Ben'])
  })
  it('wie viele im Dienst waren', () => {
    const l = [eintrag('Anna'), eintrag('Ben', { status: 'ausgetragen' }), eintrag('Cem', { status: 'angefragt' }), eintrag('Dana', { status: 'entzogen' }), eintrag('Emil', { wirksam_ab: pb(B(T, 23, 45)) })]
    expect(S.personenImDienst(l, B(T, 23, 30))).toBe(2)
  })

  it('Abgleich: gleich nur mit einem offenen Eintrag und höchstens 5 Minuten Unterschied', () => {
    const z = S.dienstzeiten(['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Nora'].map(n => eintrag(n)), [stelle()], [])
    const e = (name: string, von: number, bis: number, x: Record<string, unknown> = {}) => ({ id: id('x' + name + von), user_id: id(name.toLowerCase()), status: 'offen', von: pb(B(T, 17) + von * MINUTE), bis: pb(B(T, 17) + bis * MINUTE), ...x })
    const a = S.zeitenAbgleich([
      e('Anna', 30, 390), e('Ben', 25, 395), e('Cem', 24, 390), e('Dana', 30, 390, { status: 'bestaetigt' }),
      e('Emil', 30, 390), e('Emil', 400, 420), e('Paul', 30, 390),
    ], z)
    expect(a.gleich.map(x => x.d.name)).toEqual(['Anna', 'Ben'])
    expect(a.anders.map(x => [x.e.user_id, x.d?.name ?? null])).toEqual([[id('cem'), 'Cem'], [id('emil'), 'Emil'], [id('emil'), 'Emil'], [id('paul'), null]])
    expect(a.fehlt.map(x => x.name)).toEqual(['Nora'])
    expect(a.fertig).toBe(1)
  })
  it('ein abgelehnter Eintrag ist einer: Die Person fehlt nicht, und ihr neuer zählt für sich', () => {
    const z = S.dienstzeiten([eintrag('Anna')], [stelle()], [])
    const alt = { id: id('x1'), user_id: id('anna'), status: 'abgelehnt', von: z[0].von, bis: z[0].bis }
    expect(S.zeitenAbgleich([alt], z)).toEqual({ gleich: [], anders: [], fehlt: [], fertig: 1 })
    expect(S.zeitenAbgleich([alt, { ...alt, id: id('x2'), status: 'offen' }], z).gleich.length).toBe(1)
  })
})

// ── Seiten (src/pages/sanitaet/nachbereitung.ts) ─────────────────────────────────────────────────
import { ausserdem, dienstOffen, dienstUnter, jahrTabelle, nachText, offeneZeiten, protokolleTitel, saeulenBild, SAEULE_HOCH, stundenText, uhrBis, wartezeitText, zeitraum, type Nachbereitung } from '../../pages/sanitaet/nachbereitung'
import { dienste as jeDienst, type AuswertungSatz, type AuswertungZahlen } from '../sanitaet/auswertung'

const Z0: AuswertungZahlen = { patienten: 0, nur_gesamt: false, draussen: 0, draussen_min: null, uebergeben: 0, unter18: 0, ohne_alter: 0, ohne_beginn: 0, schritt: 1, saeulen: [], stufen: [], verbleib: [], voll: null }
const nachb = (o: { p?: number; g?: number; z?: number | null; f?: number }): Nachbereitung => ({
  fertig: true, stellen: [], darf_protokolle: false, jetzt: '', protokolle: { gesamt: o.g ?? 5, fertig: (o.g ?? 5) - (o.p ?? 0), offen: Array.from({ length: o.p ?? 0 }, (_, i) => ({ fall_id: 'f' + i, nummer: i + 1, zustaendig: '', bis: '' })) },
  zeiten: o.z === null ? null : { offen: o.z ?? 0, fehlt: o.f ?? 0, liste: [] },
})

describe('Nachbereitung: Texte der Seiten', () => {
  it('Zeitraum: über Mitternacht ohne Tag, mehrere Tage mit', () => {
    expect(zeitraum('2026-09-12 15:30:00.000Z', '2026-09-12 21:30:00.000Z')).toBe('Sa 12.09., 17:30 bis 23:30')
    expect(uhrBis('2026-09-12 15:30:00.000Z', '2026-09-12 23:15:00.000Z')).toBe('17:30 bis 01:15')
    expect(uhrBis('2026-09-12 15:30:00.000Z', '2026-09-13 15:00:00.000Z')).toBe('17:30 bis So 13.09., 17:00')
    expect(zeitraum('', 'x')).toBe('')
  })
  it('Dauer auf eine halbe Stunde', () => {
    expect([45, 60, 90, 360, 375].map(m => stundenText(m * 60000))).toEqual(['45 Minuten', '1 Stunde', '1 ½ Stunden', '6 Stunden', '6 ½ Stunden'])
  })
  it('Was offen ist', () => {
    expect(nachText(nachb({ p: 1, z: 5 }))).toEqual({ titel: '2 Aufgaben offen', zeile: '1 Protokoll vervollständigen, 5 Einsatzzeiten prüfen.', offen: 2 })
    expect(nachText(nachb({ z: 1 }))).toMatchObject({ titel: '1 Aufgabe offen', zeile: '1 Einsatzzeit prüfen.' })
    expect(nachText(nachb({ f: 2 }))).toMatchObject({ titel: 'Keine offenen Aufgaben', zeile: 'Alle Protokolle sind abgeschlossen. Einsatzzeit von 2 Personen ausstehend.' })
    expect(nachText(nachb({ z: null, g: 0 }))).toMatchObject({ titel: 'Keine offenen Aufgaben', zeile: 'Es wurden keine Patienten aufgenommen.' })
    expect(protokolleTitel(nachb({ p: 1, g: 23 }).protokolle)).toBe('22 von 23 Protokollen abgeschlossen')
    expect(dienstOffen({ einsatz: { id: '', nummer: '', stichwort: '', beginn: '' }, patienten: 3, protokolle_offen: 1, zeiten_offen: 2 })).toBe('1 Protokoll offen, 2 Einsatzzeiten zu prüfen')
  })
  it('Säulen: enge Beschriftung lässt jede zweite weg, der Tag steht beim ersten Balken eines Tages', () => {
    const s = (n: number) => Array.from({ length: n }, (_, i) => ({ tag: i < 2 ? '2026-09-12' : '2026-09-13', h: (22 + i) % 24, n: i }))
    const eng = saeulenBild({ ...Z0, saeulen: s(12) }), weit = saeulenBild({ ...Z0, saeulen: s(3) })
    expect(eng.l.map(x => x.uhr)).toEqual(['22', '', '00', '', '02', '', '04', '', '06', '', '08', ''])
    expect(weit.l.map(x => [x.uhr, x.tag])).toEqual([['22 Uhr', '12.09.'], ['23 Uhr', ''], ['00 Uhr', '13.09.']])
    expect(weit.l.map(x => x.hoehe)).toEqual([0, Math.round(SAEULE_HOCH / 2), SAEULE_HOCH])
    expect(weit.label).toBe('Patienten je Stunde: 12.09. 22 Uhr 0, 23 Uhr 1, 13.09. 00 Uhr 2')
    expect(saeulenBild({ ...Z0, schritt: 24, saeulen: [{ tag: '2026-09-12', h: 0, n: 3 }] })).toMatchObject({ titel: 'Patienten je Tag', l: [{ uhr: '12.09.', tag: '' }] })
  })
  it('Wartezeit sagt, was fehlt', () => {
    const w = (o: object) => wartezeitText({ stufe: 'gelb', n: 6, gemessen: 6, schnitt: 11, ziel: 30, im_ziel: 5, ...o })
    expect(w({})).toBe('Mittlere Wartezeit 11 min\nZielzeit (30 min) bei 5 von 6 eingehalten')
    expect(w({ gemessen: 4, im_ziel: 4 })).toBe('Mittlere Wartezeit 11 min\nZielzeit (30 min) bei 4 von 4 eingehalten\nBehandlungsbeginn bei 2 nicht dokumentiert')
    expect(w({ gemessen: 2, schnitt: null, ziel: null, im_ziel: null })).toBe('Wartezeit wird ab 3 Patienten ausgewiesen')
    expect(w({ gemessen: 0, schnitt: null })).toBe('Behandlungsbeginn nicht dokumentiert')
    expect(w({ schnitt: 0, ziel: null, im_ziel: null })).toBe('Mittlere Wartezeit unter 1 min')
    expect(w({ stufe: 'rot', ziel: 0, im_ziel: 6, schnitt: 0 })).toBe('Mittlere Wartezeit unter 1 min\nZielzeit (sofort) bei 6 von 6 eingehalten')
  })
  it('Weitere Kennzahlen nennen fehlende Angaben', () => {
    expect(ausserdem({ ...Z0, draussen: 2, unter18: 1, ohne_alter: 3 })).toEqual([
      { art: 'draussen', titel: '2 Außeneinsätze', unter: 'Eintreffzeit wird ab 3 Außeneinsätzen ausgewiesen' }, { art: 'alter', titel: '1 minderjähriger Patient', unter: 'Alter bei 3 nicht dokumentiert' }])
    expect(ausserdem(Z0)).toEqual([])
    expect(ausserdem({ ...Z0, patienten: 9, ohne_alter: 2 })).toEqual([{ art: 'alter', titel: 'Alter bei 2 nicht dokumentiert', unter: 'alle übrigen Patienten volljährig' }])
    expect(ausserdem({ ...Z0, patienten: 9, ohne_alter: 9 })[0].titel).toBe('Alter nicht dokumentiert')
  })
  it('Tabelle: unter 5 Patienten bleibt alles außer der Gesamtzahl leer', () => {
    const satz = (id: string, zahlen: AuswertungZahlen): AuswertungSatz => ({ einsatz_id: id, einsatz_nummer: 'SAN-' + id, einsatz_titel: 'Volkslauf', stelle_id: 's' + id, stelle_name: 'UHS', von: `2026-0${id}-12 08:00:00.000Z`, bis: `2026-0${id}-12 13:00:00.000Z`, personen: 4, zahlen })
    const l = jeDienst([satz('5', { ...Z0, patienten: 6, draussen: 1, uebergeben: 1, stufen: [{ stufe: 'gelb', n: 6, gemessen: 6, schnitt: 9, ziel: 30, im_ziel: 6 }], verbleib: [{ id: 'entlassen', n: 5 }, { id: 'rettungsdienst', n: 1 }] }), satz('7', { ...Z0, patienten: 3, nur_gesamt: true })])
    const [kopf, a, b] = jahrTabelle(l), spalte = (z: string[], n: string) => z[kopf.indexOf(n)]
    expect([a.length, b.length]).toEqual([kopf.length, kopf.length])
    expect([spalte(a, 'Datum'), spalte(a, 'Patienten'), spalte(a, 'Dringend (gelb)'), spalte(a, 'Sofort (rot)'), spalte(a, 'Mittlere Wartezeit gelb (min)'), spalte(a, 'Mittlere Wartezeit rot (min)'), spalte(a, 'Sonstiger Verbleib')]).toEqual(['12.05.2026', '6', '6', '0', '9', '', '0'])
    expect(spalte(b, 'Patienten')).toBe('3')
    expect(b.slice(kopf.indexOf('Patienten') + 1).every(x => x === '')).toBe(true)
    expect(dienstUnter(l[1])).toEqual(['6 Patienten, 1 an den Rettungsdienst übergeben', '4 Einsatzkräfte, 5 Stunden'])
    expect(dienstUnter(l[0])[0]).toBe('3 Patienten')
  })
  it('Vorschlag nur ohne eigenen Eintrag', () => {
    const z = ['a', 'b'].map(id => ({ einsatz_id: id, nummer: '', stichwort: '', beginn: '', von: '', bis: '' }))
    expect(offeneZeiten(z, [{ einsatz_id: 'a' }]).map(x => x.einsatz_id)).toEqual(['b'])
  })
})
