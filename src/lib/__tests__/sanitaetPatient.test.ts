// Rechnung der Seiten am Patienten (src/pages/sanitaet/patient.ts): Tafel, Aufnahme, Patient, Bildschirm. Erfundene
// Daten: Stadtfest Musterstadt. Die Zeilen kommen aus dem echten Rechenkern, damit Anzeige und Server zusammenpassen.
import { describe, expect, it } from 'vitest'
import { berlinZuUtc, MINUTE, pbZeit, STUNDE, uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import * as S from '../sanitaet/server'
import type { Platz, SanFall, SanStelle, SanWerte } from '../sanitaet/typen'
import * as P from '../../pages/sanitaet/patient'

const B = (tag: string, h: number, m = 0) => berlinZuUtc(tag, h * 60 + m)
const pb = pbZeit
const T = '2027-06-12', JETZT = B(T, 15)
const id = (s: string) => (s + '000000000000000').slice(0, 15)
const LENA = id('lena'), JONAS = id('jonas'), WER = { id: LENA, name: 'Lena Berger' }
const W: SanWerte = {
  ziel: { rot: 3, orange: 17, gelb: 41, gruen: 83, blau: 131 }, takt: { rot: 6, orange: 13, gelb: 29, gruen: 47, blau: 61 },
  erst: 9, behandlung: 23, beobachtung: 37, manv: 5, manv_text: '',
}
const PLAETZE: Platz[] = [
  { id: id('l1'), name: 'Liege 1', bereich: 'Zelt A', art: 'liege' }, { id: id('l2'), name: 'Liege 2', bereich: 'Zelt A', art: 'liege', gesperrt: true },
  { id: id('l3'), name: 'Liege 3', bereich: 'Zelt A', art: 'liege' }, { id: id('s1'), name: 'Stuhl 1', bereich: 'Zelt B', art: 'stuhl' },
]
const STELLE: SanStelle = { id: id('stelle'), organization_id: id('orga'), einsatz_id: id('einsatz'), name: 'UHS Marktplatz', status: 'offen', von: pb(B(T, 10)), bis: pb(B(T, 22)), plaetze: PLAETZE }
let nr = 0
const fall = (x: Partial<SanFall> = {}): SanFall => ({ id: id('fall' + ++nr), organization_id: id('orga'), einsatz_id: id('einsatz'), stelle_id: STELLE.id, nummer: nr, stufe: '', stand: 'wartet', erfasst_am: pb(JETZT - 30 * MINUTE), ...x })
const tafel = (faelle: SanFall[], jetzt = JETZT) => S.tafel(STELLE, faelle, W, jetzt)
const voll = (f: SanFall, jetzt = JETZT) => S.fallAnsicht(f, PLAETZE, [f], W, jetzt) as P.FallVoll
const VL = (art: string, am: number, x: Partial<P.FallVerlaufZeile> = {}): P.FallVerlaufZeile => ({ id: id(art), art, am: pb(am), wer: 'Lena Berger', ...x })

describe('Wer ist es', () => {
  it('Nummer zuerst, dann Initialen und Alter; nie ein Name', () => {
    const [z] = P.wartende(tafel([fall({ nummer: 7, vorname: 'Paul', name: 'Neumuster', initialen: 'P. N.', alter_wert: '19', alter_einheit: 'jahre' })]))
    expect(P.fallTitel(z)).toBe('Nr. 7 · P. N., 19 J.')
    expect(JSON.stringify(z)).not.toMatch(/Paul|Neumuster/)
    expect(P.fallTitel({ nummer: 9, kurz: '', alter: '' })).toBe('Nr. 9')
    expect(P.fallTitel({ nummer: 9, kurz: 'unbekannt', alter: 'ca. 30 J.' })).toBe('Nr. 9 · unbekannt, ca. 30 J.')
  })
  it('Helfer stehen nie nur mit Buchstaben da', () => {
    expect(P.helferKurz('Lena Berger')).toBe('Lena B.')
    expect(P.helferKurz('Anna Maria  von Muster')).toBe('Anna M.')
    expect(P.helferKurz('Kim')).toBe('Kim')
    expect(P.helferKurz('')).toBe('')
  })
  it('vorgelesen steht die Stufe als Wort dabei, auch wenn keine gesetzt ist', () => {
    const t = tafel([fall({ nummer: 1 }), fall({ nummer: 2, stufe: 'gelb', eingeschaetzt_am: pb(JETZT - 5 * MINUTE) })])
    const [a, b] = P.wartende(t)
    expect(P.vorlesen(a)).toContain('Noch nicht eingeschätzt')
    expect(P.vorlesen(b)).toContain('Dringend')
    expect(P.vorlesen(b)).toContain('wartet 30 min')
  })
})

describe('Tafel', () => {
  const t = tafel([
    fall({ nummer: 1, stufe: 'gruen', eingeschaetzt_am: pb(JETZT - 2 * MINUTE) }),
    fall({ nummer: 2 }),
    fall({ nummer: 3, stufe: 'rot', eingeschaetzt_am: pb(JETZT - MINUTE), platz_id: id('l1') }),
    fall({ nummer: 4, stufe: 'gelb', stand: 'behandlung', behandlung_ab: pb(JETZT - 5 * MINUTE), platz_id: id('s1') }),
    fall({ nummer: 5, stufe: 'gelb', stand: 'beobachtung', behandlung_ab: pb(JETZT - 5 * MINUTE) }),
    fall({ nummer: 6, stufe: 'gelb', stand: 'beendet', beendet_am: pb(JETZT - 5 * MINUTE), verbleib: 'entlassen' }),
  ])
  it('nicht eingeschätzte stehen vorn, dann die gesetzte Stufe', () => {
    expect(P.wartende(t).map(z => z.nummer)).toEqual([2, 3, 1])
  })
  it('auf einen Platz kann nur, wer noch keinen hat', () => {
    expect(P.ohnePlatzAlle(t).map(z => z.nummer)).toEqual([2, 1, 5])
  })
  it('freie Plätze: ohne gesperrte und belegte', () => {
    expect(P.freiePlaetze(t)).toEqual([{ bereich: 'Zelt A', plaetze: [{ id: id('l3'), name: 'Liege 3', halt: 0 }] }])
    expect(t.bereiche.map(P.bereichText)).toEqual(['1 frei, 1 gesperrt', 'alle belegt'])
    expect(P.platzVon(t, id('l1'))?.faelle[0].nummer).toBe(3)
    expect(P.platzVon(t, 'gibtesnicht')).toBeNull()
  })
  it('jede Zeile trägt ihre Fassung für den nächsten Schritt', () => {
    expect(tafel([fall({ version: 4 })]).nichtEingeschaetzt[0].version).toBe(4)
    expect(tafel([fall()]).nichtEingeschaetzt[0].version).toBe(0)
  })
  it('Bildschirm: jeder Anwesende genau einmal, Beendete nie', () => {
    const sp = P.spalten(S.tafelFuerBildschirm(t))
    expect(sp.map(s => s.titel)).toEqual(['Wartebereich', 'Ohne Platz', 'Zelt A', 'Zelt B'])
    const alle = sp.flatMap(s => [...(s.wartend ?? []), ...(s.plaetze ?? []).flatMap(p => p.faelle)]).map(z => z.nummer)
    expect([...alle].sort()).toEqual([1, 2, 3, 4, 5])
    expect(P.spalten(tafel([]))[0].zusatz).toBe('niemand')
  })
})

describe('Aufnehmen', () => {
  const a = (x: Partial<P.Angaben> = {}): P.Angaben => ({ ...P.LEERE_ANGABEN, ...x })
  it('zeigt vorher, was auf der Tafel stehen wird: wie der Server', () => {
    for (const x of [a({ vorname: 'Lena', name: 'Muster' }), a({ initialen: 'lm' }), a({ unbekannt: true }), a({ name: 'Muster', unbekannt: true }), a()]) {
      const b = P.angabenBody(x, JETZT)
      expect(b.ok).toBe(true)
      if (b.ok !== true) continue
      const r = S.aufnehmen({ body: b.body, stelle: STELLE, faelle: [], wer: WER, jetzt: JETZT })
      expect(r.ok).toBe(true)
      if (r.ok === true) expect(P.tafelInitialen(x)).toBe(tafel([fall(r.setzen.fall)]).nichtEingeschaetzt[0].kurz)
    }
  })
  it('Ankunft: heute, kurz nach Mitternacht gestern, in deutscher Zeit', () => {
    expect(P.ankunftPb('', JETZT)).toBe('')
    expect(zeitMs(P.ankunftPb('14:20', JETZT))).toBe(B(T, 14, 20))
    expect(zeitMs(P.ankunftPb('15:01', JETZT))).toBe(B(T, 15, 1))
    expect(zeitMs(P.ankunftPb('23:50', B('2027-06-13', 0, 10)))).toBe(B(T, 23, 50))
    for (const x of ['25:00', '12:60', 'gleich', '12']) expect(P.ankunftPb(x, JETZT)).toBeNull()
  })
  it('Zeitumstellung: gestern bleibt gestern', () => {
    expect(uhrzeitBerlin(zeitMs(P.ankunftPb('23:40', B('2027-03-28', 0, 20)))!)).toBe('23:40')
    expect(zeitMs(P.ankunftPb('23:40', B('2027-11-01', 0, 20)))).toBe(B('2027-10-31', 23, 40))
  })
  it('eine spätere Uhrzeit wird nie still zu gestern', () => {
    const b = P.angabenBody(a({ ankunft: '15:40' }), JETZT)
    expect(b.ok).toBe(false)
    if (b.ok === false) expect(b.feld).toBe('ankunft')
    expect(P.angabenBody(a({ ankunft: '11:00' }), JETZT).ok).toBe(false)
    expect(P.angabenBody(a({ ankunft: '12:30' }), JETZT).ok).toBe(true)
  })
  it('ähnliche Fälle nur mit Kennzeichen oder Initialen', () => {
    expect(P.aehnlichFragen(a({ alter_wert: '17' }))).toBe(false)
    expect(P.aehnlichFragen(a({ kennzeichen: 'A 12' }))).toBe(true)
    expect(P.aehnlichFragen(a({ name: 'Muster' }))).toBe(true)
    expect(P.aehnlichText({ id: 'x', nummer: 13, kurz: 'L. M.', alter: '17 J.', um: '15:12', gleichesKennzeichen: true, draussen: false })).toBe('Nr. 13 · L. M., 17 J., da seit 15:12, gleiches Kennzeichen')
  })
  it('Fehler landen an ihrem Feld', () => {
    expect(P.feldZuGrund('alter_einheit')).toBe('alter')
    expect(P.feldZuGrund('platz_belegt')).toBe('platz')
    expect(P.feldZuGrund('kennzeichen')).toBe('kennzeichen')
  })
})

describe('Angaben ändern', () => {
  const basis = P.angabenAus(voll(fall({ vorname: 'Lena', name: 'Muster', alter_wert: '17', alter_einheit: 'jahre', beschwerde: 'Übelkeit', kennzeichen: 'A 1' })))
  it('der Name kommt nie von selbst ins Formular und geht verdeckt nicht mit', () => {
    expect([basis.vorname, basis.name, basis.initialen]).toEqual(['', '', ''])
    const b = P.angabenBody({ ...basis, beschwerde: 'Schwindel' }, JETZT, P.unveraendert(basis, basis, false))
    expect(b.ok).toBe(true)
    if (b.ok === true) {
      expect(Object.keys(b.body).sort()).toEqual(['alter_einheit', 'alter_geschaetzt', 'alter_wert', 'beschwerde', 'kennzeichen'])
      const r = S.angabenAendern(fall({ vorname: 'Lena', name: 'Muster' }), b.body, WER, JETZT)
      expect(r.ok).toBe(true)
      if (r.ok === true) expect(Object.keys(r.setzen.fall)).not.toContain('name')
    }
  })
  it('eine nicht angefasste Ankunft geht nicht mit', () => {
    expect(P.unveraendert(basis, basis, true)).toEqual(['ankunft'])
    expect(P.unveraendert({ ...basis, ankunft: '14:00' }, basis, true)).toEqual([])
  })
  it('zwei ändern zugleich: fremdes übernehmen, eigenes behalten, Unterschied zeigen', () => {
    const form = { ...basis, beschwerde: 'Schwindel', alter_wert: '18' }
    const neu = { ...basis, beschwerde: 'Kopfschmerz', kennzeichen: 'B 2' }
    const z = P.angabenZusammen(form, basis, neu)
    expect(z.form).toMatchObject({ beschwerde: 'Schwindel', kennzeichen: 'B 2', alter_wert: '18' })
    expect(z.anders).toEqual({ beschwerde: 'Kopfschmerz' })
    expect(P.angabenZusammen({ ...basis, beschwerde: 'x' }, basis, { ...basis, beschwerde: '' }).anders).toEqual({ beschwerde: 'leer' })
  })
})

describe('Nachsehen und Einschätzen', () => {
  it('ohne Stufe wird zuerst eingeschätzt, nicht „unverändert“', () => {
    const s = P.sichtung(voll(fall()), [], LENA, JETZT)
    expect(s).toMatchObject({ titel: 'Noch nicht eingeschätzt', nachgesehen: false, faellig: true, kicker: 'Jetzt fällig' })
  })
  it('sagt, wer wann zuletzt da war', () => {
    const am = JETZT - 3 * MINUTE
    const f = fall({ stufe: 'gelb', eingeschaetzt_am: pb(am), letzte_sichtung_am: pb(am), letzte_sichtung_von: LENA })
    const s = P.sichtung(voll(f), [VL('einschaetzung', am)], LENA, JETZT)
    expect(s.titel).toContain('Zuletzt gesehen')
    expect(s.titel).toContain('von Lena Berger')
    expect(s).toMatchObject({ faellig: false, nachgesehen: true })
  })
  it('zurücknehmen nur das eigene und nur 10 Minuten', () => {
    const f = (min: number) => voll(fall({ stufe: 'gelb', letzte_sichtung_am: pb(JETZT - min * MINUTE), letzte_sichtung_von: LENA }))
    expect(P.sichtung(f(9), [], LENA, JETZT).zurueck).toBe(true)
    expect(P.sichtung(f(11), [], LENA, JETZT).zurueck).toBe(false)
    expect(P.sichtung(f(1), [], JONAS, JETZT).zurueck).toBe(false)
    expect(P.sichtung(voll(fall({ letzte_sichtung_am: pb(JETZT) })), [], '', JETZT).zurueck).toBe(false)
  })
  it('die geltende Stufe steht mit Zeit und Person da', () => {
    const am = JETZT - 14 * MINUTE
    expect(P.stufeGesetzt(voll(fall({ stufe: 'gelb', eingeschaetzt_am: pb(am) })), [VL('einschaetzung', am, { nach: 'Dringend' })], JETZT)).toMatch(/^Jetzt Dringend, gesetzt .*14:46.* von Lena Berger$/)
    expect(P.stufeGesetzt(voll(fall()), [], JETZT)).toBe('')
  })
})

describe('Verlauf, Übergabe, Verbleib', () => {
  it('jeder Schritt des Servers hat Worte', () => {
    expect(P.fallVerlaufText(VL('einschaetzung', JETZT, { von: 'Normal', nach: 'Dringend' }))).toBe('Eingeschätzt: Normal → Dringend')
    expect(P.fallVerlaufText(VL('einschaetzung', JETZT, { von: 'Normal', nach: 'Normal' }))).toBe('Eingeschätzt: Normal (unverändert)')
    expect(P.fallVerlaufText(VL('storniert', JETZT, { text: 'doppelt' }))).toBe('Storniert: doppelt')
    expect(P.fallVerlaufText(VL('neueArt', JETZT))).toBe('Eintrag')
  })
  it('übergeben nur an Leute, die gerade im Dienst sind; ich zuerst', () => {
    const e = (uid: string, name: string, x = {}) => ({ id: uid, user_id: uid, name, rolle: 'helfer', status: 'aktiv', wirksam_ab: '', gilt: true, ...x }) as unknown as Parameters<typeof P.uebergabeListe>[0][number]
    expect(P.uebergabeListe([e('a', 'Anna Beispiel'), e('b', 'Ben Beispiel', { gilt: false }), e('c', 'Cem Beispiel', { status: 'ausgetragen' }), e(LENA, 'Lena Berger')], LENA).map(x => x.name)).toEqual(['Lena Berger', 'Anna Beispiel'])
  })
  it('Verbleib: die Pflichtfelder wie am Server', () => {
    const kind = { alter_wert: '8', alter_einheit: 'jahre' as const }, erw = { alter_wert: '40', alter_einheit: 'jahre' as const }
    for (const v of S.VERBLEIB) for (const f of [kind, erw, {}]) {
      const felder = P.verbleibFelder(v.id, f)
      const bereit = S.beenden(fall({ stand: 'behandlung', ...f }), { verbleib: v.id }, WER, JETZT)
      expect(bereit.ok, `${v.id} ${JSON.stringify(f)}`).toBe(!(felder.an?.pflicht || felder.text?.pflicht))
    }
    expect(P.verbleibFelder('', erw)).toEqual({ an: null, text: null })
  })
  it('zurück in der Liste der Stände geht nur, was kein Ende ist', () => {
    expect(P.STAND_WAHL.map(s => s.id)).not.toContain('beendet')
    expect(P.STAND_WAHL.map(s => s.id)).not.toContain('storniert')
    expect(P.STAND_WAHL.length).toBeGreaterThan(2)
  })
})

describe('Bildschirm', () => {
  it('ein alter Stand fällt auf, eine einzelne verpasste Abfrage nicht', () => {
    expect(P.SCHIRM_ALT_MS).toBeGreaterThan(2 * P.SCHIRM_TAKT_MS)
    expect(P.SCHIRM_ALT_MS).toBeLessThanOrEqual(MINUTE)
  })
  it('zuletzt gesehen in Worten', () => {
    expect(P.herText(pb(JETZT - 30000), JETZT)).toBe('gerade eben')
    expect(P.herText(pb(JETZT - 12 * MINUTE), JETZT)).toBe('vor 12 min')
    expect(P.herText(pb(JETZT - 3 * STUNDE), JETZT)).toContain('12:00')
    expect(P.herText('', JETZT)).toBe('')
  })
  it('Zeit des Servers, sonst die eigene', () => {
    expect(P.serverZeit({ jetzt: pb(JETZT) }, 1)).toBe(JETZT)
    expect(P.serverZeit({}, 1)).toBe(1)
    expect(P.serverZeit(null, 2)).toBe(2)
  })
})

describe('Notfall draußen', () => {
  const um = (h: number, m: number) => pb(B(T, h, m))
  const DANA = { id: id('dana'), name: 'Dana Beispiel' }, EMIL = { id: id('emil'), name: 'Emil Beispiel' }
  const weg = (x: Partial<SanFall> = {}) => fall({ nummer: 12, stand: 'draussen', erfasst_am: um(14, 30), los_am: um(14, 30), ort: 'Bühne 2', trupp: [DANA, EMIL], ...x })
  it('auf der Tafel in Worten, vorgelesen mit Ort', () => {
    const t = tafel([weg(), weg({ nummer: 13, patient_am: um(14, 35), unterwegs_am: um(14, 45), halt_platz_id: id('l1') }), fall({ nummer: 14 })])
    expect(t.draussen.map(z => [z.nummer, P.wegText(z.weg!)])).toEqual([[13, 'Kommt, unterwegs seit\u00a014:45'], [12, 'Trupp geht hin, seit\u00a014:30']])
    expect(P.vorlesen(t.draussen[0])).toContain('Kommt, unterwegs seit\u00a014:45, Bühne 2')
    expect(P.wartende(t).map(z => z.nummer)).toEqual([14])
    expect(P.bereichText(t.bereiche[0])).toBe('1 frei, 1 freigehalten, 1 gesperrt')
    // Belegen geht trotzdem; dabei steht, für wen freigehalten ist
    expect(P.freiePlaetze(t)[0].plaetze).toEqual([{ id: id('l1'), name: 'Liege 1', halt: 13 }, { id: id('l3'), name: 'Liege 3', halt: 0 }])
  })
  it('der nächste Tipp und die vier Zeiten', () => {
    const s = (x: Partial<SanFall>) => P.naechsterSchritt(voll(weg(x)))
    expect([s({}), s({ patient_am: um(14, 35) }), s({ unterwegs_am: um(14, 45) }), P.naechsterSchritt(voll(weg({ stand: 'wartet', angekommen_am: um(14, 50) })))]).toEqual(['patient', 'unterwegs', 'angekommen', ''])
    expect(P.wegZeilen(voll(weg({ patient_am: um(14, 35) }))).map(x => [x.name, x.um])).toEqual([['Losgegangen', '14:30'], ['Beim Patienten', '14:35'], ['Unterwegs', ''], ['Angekommen', '']])
  })
  it('Verlauf ohne Lücke, das Neueste oben, in Abschnitten', () => {
    const f = voll(weg({ stand: 'beendet', patient_am: um(14, 35), unterwegs_am: um(14, 45), angekommen_am: um(14, 50), beendet_am: um(14, 58), verbleib: 'rettungsdienst' }))
    const v = [VL('beginn_draussen', B(T, 14, 30), { nach: 'Losgegangen', text: 'Bühne 2' }), VL('weg', B(T, 14, 35), { nach: 'Beim Patienten' }), VL('weg', B(T, 14, 45), { nach: 'Unterwegs' }), VL('freihalten', B(T, 14, 46), { nach: 'Liege 1' }),
      VL('angekommen', B(T, 14, 50), { nach: 'Liege 1' }), VL('notiz', B(T, 14, 52), { text: 'ruhig' }), VL('beendet', B(T, 14, 58), { nach: 'An den Rettungsdienst übergeben' })]
    expect(P.verlaufGruppen(f, v).map(g => [g.titel, g.zeilen.map(P.fallVerlaufText)])).toEqual([
      ['Übergabe', ['Beendet: An den Rettungsdienst übergeben']], ['In der Behandlungsstelle', ['ruhig', 'Angekommen, Liege 1']],
      ['Draußen', ['Liege 1 freigehalten', 'Unterwegs', 'Beim Patienten', 'Notfall draußen, Bühne 2, Trupp losgegangen']],
    ])
    expect(P.verlaufGruppen(voll(fall()), [VL('aufnahme', JETZT)]).map(g => g.titel)).toEqual([''])
  })
  it('was sonst im Verlauf stehen kann', () => {
    expect([VL('zeit_berichtigt', JETZT, { text: 'Beim Patienten', von: '14:35', nach: '14:33' }), VL('freihalten', JETZT, { von: 'Liege 1', nach: '' }), VL('stelle_gewechselt', JETZT, { von: 'UHS Marktplatz', nach: 'UHS Festwiese' }), VL('beginn_draussen', JETZT, { nach: 'Beim Patienten' })].map(P.fallVerlaufText))
      .toEqual(['Zeit berichtigt, Beim Patienten: 14:35 → 14:33', 'Liege 1 nicht mehr freigehalten', 'Kommt in eine andere Behandlungsstelle: UHS Marktplatz → UHS Festwiese', 'Notfall draußen, Trupp schon beim Patienten'])
  })
  it('Ankommen ist kein Stand zum Auswählen; Orte aus dem Textfeld, einer je Zeile', () => {
    expect(P.STAND_WAHL.map(s => s.id)).not.toContain('draussen')
    expect(P.orteAusText('Bühne 1\n\n  Bühne  2 \n')).toEqual(['Bühne 1', 'Bühne 2'])
  })
})
