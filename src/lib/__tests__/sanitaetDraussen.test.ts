// Notfall draußen (src/lib/sanitaet/draussen.ts, weg.ts). Erfundene Daten: Stadtfest Musterstadt, UHS Marktplatz und
// UHS Festwiese. Zeiten in deutscher Zeit; U('21:14') ist eine Uhrzeit am Tag des Dienstes.
import { describe, expect, it } from 'vitest'
import { berlinZuUtc, MINUTE, pbZeit, STUNDE, uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import * as S from '../sanitaet/server'
import type { ListenEintrag, Platz, SanFall, SanStelle, SanWerte } from '../sanitaet/typen'

const T = '2027-06-12'
const U = (t: string, sek = 0) => { const [h, m] = t.split(':').map(Number); return berlinZuUtc(T, h * 60 + m) + sek * 1000 }
const P = (t: string, sek = 0) => pbZeit(U(t, sek))
const id = (s: string) => (s + '000000000000000').slice(0, 15)
const ORG = id('orga'), EINSATZ = id('einsatz'), MARKT = id('markt'), WIESE = id('wiese')
const DANA = { id: id('dana'), name: 'Dana Beispiel' }, EMIL = { id: id('emil'), name: 'Emil Beispiel' }, ANNA = { id: id('anna'), name: 'Anna Beispiel' }
const L3 = id('l3'), L4 = id('l4'), L5 = id('l5')
const PLAETZE: Platz[] = [
  { id: L3, name: 'Liege 3', bereich: 'Zelt A', art: 'liege' }, { id: L4, name: 'Liege 4', bereich: 'Zelt A', art: 'liege' }, { id: L5, name: 'Liege 5', bereich: 'Zelt A', art: 'liege', gesperrt: true },
]
const stelle = (x: Partial<SanStelle> = {}): SanStelle => ({ id: MARKT, organization_id: ORG, einsatz_id: EINSATZ, name: 'UHS Marktplatz', status: 'offen', von: P('16:00'), bis: P('23:30'), plaetze: PLAETZE, ...x })
const FESTWIESE = stelle({ id: WIESE, name: 'UHS Festwiese', plaetze: [] })
const dienst = (p: { id: string; name: string }, x: Partial<ListenEintrag> = {}): ListenEintrag => ({ id: id('e' + p.id), organization_id: ORG, einsatz_id: EINSATZ, user_id: p.id, name: p.name, rolle: 'helfer', status: 'aktiv', bestaetigt_von: 'x', bestaetigt_als: 'fuehrung', wirksam_ab: P('16:00'), ...x })
const DIENST = [dienst(DANA), dienst(EMIL), dienst(ANNA)]
let n = 0
const fall = (x: Partial<SanFall> = {}): SanFall => ({ id: id('fall' + ++n), organization_id: ORG, einsatz_id: EINSATZ, stelle_id: MARKT, nummer: 12, stufe: '', stand: 'draussen', erfasst_am: P('21:14'), los_am: P('21:14'), ...x })
const W: SanWerte = { ziel: { rot: 3, orange: 17, gelb: 41, gruen: 83, blau: 131 }, takt: { rot: 6, orange: 13, gelb: 29, gruen: 47, blau: 61 }, erst: 9, behandlung: 23, beobachtung: 37, manv: 3, manv_text: '' }
const grund = (p: { ok: boolean }) => (p.ok ? 'ok' : (p as unknown as { grund: string }).grund)
type Ergebnis = ReturnType<typeof S.zeitMelden>
const gut = (r: Ergebnis) => { if (r.ok === false) throw new Error(r.grund + ': ' + r.fehler); return r.setzen }
const drauf = (f: SanFall, r: Ergebnis): SanFall => ({ ...f, ...gut(r).fall })
const los = (body: object = {}, jetzt = U('21:14'), faelle: SanFall[] = []) => S.beginnen({ body: { draussen: 'los', ...body }, stelle: stelle(), dienst: DIENST, faelle, wer: DANA, jetzt })
const begonnen = (body: object = {}, jetzt = U('21:14'), faelle: SanFall[] = []) => { const r = los(body, jetzt, faelle); if (r.ok === false) throw new Error(r.grund); return r.setzen }

describe('Beginnen', () => {
  it('Pflicht ist nur der Tipp: Nummer, Zeit, keine Stufe, kein Platz', () => {
    const { fall: f, verlauf } = begonnen({}, U('21:14'), [fall({ nummer: 11, stelle_id: WIESE })])
    expect(f).toMatchObject({ nummer: 12, stand: 'draussen', stufe: '', platz_id: '', los_am: P('21:14'), ort: '', trupp: [] })
    expect(f.patient_am).toBeUndefined()
    expect(verlauf).toMatchObject({ art: 'beginn_draussen', nach: 'Ausgerückt', person_name: 'Dana Beispiel' })
  })
  it('schon beim Patienten: Ausgerückt bleibt offen', () => {
    const { fall: f, verlauf } = begonnen({ draussen: 'patient' })
    expect([f.los_am, f.patient_am, verlauf.nach]).toEqual([undefined, P('21:14'), 'Beim Patienten'])
  })
  it('Ort und Trupp aus der Dienstliste; an einer unbekannten Person scheitert der Beginn nie', () => {
    const { fall: f, verlauf } = begonnen({ ort: ' Bühne  2 ', ort_genau: 'links neben dem Getränkestand', trupp: [DANA.id, EMIL.id, DANA.id, id('fremd'), 7] })
    expect(f).toMatchObject({ ort: 'Bühne 2', ort_genau: 'links neben dem Getränkestand', trupp: [DANA, EMIL] })
    expect(verlauf.text).toBe('Bühne 2')
    expect(grund(los({ ort: 'x'.repeat(41) }))).toBe('ort')
    expect(grund(los({ draussen: 'ja' }))).toBe('draussen')
  })
  it('ohne Netz begonnen: Es gilt die Zeit am Gerät, höchstens 24 h', () => {
    const { fall: f, verlauf } = begonnen({ am: P('21:14') }, U('22:40'))
    expect([f.los_am, f.erfasst_am, verlauf.nachgetragen]).toEqual([P('21:14'), P('22:40'), true])
    expect(grund(los({ am: P('21:14') }, U('21:14') + 25 * STUNDE))).toBe('am_alt')
  })
})

describe('Zeiten auf dem Weg', () => {
  it('der ganze Weg ohne Lücke', () => {
    let f = fall()
    f = drauf(f, S.zeitMelden(f, { zeit: 'patient' }, DANA, U('21:18')))
    f = drauf(f, S.zeitMelden(f, { zeit: 'unterwegs' }, DANA, U('21:27')))
    expect(S.wegStand(f)).toMatchObject({ id: 'unterwegs', ms: U('21:27') })
    f = drauf(f, S.angekommen(f, { platz_id: L4 }, PLAETZE, [f], DANA, U('21:33')))
    expect(f).toMatchObject({ stand: 'wartet', los_am: P('21:14'), patient_am: P('21:18'), unterwegs_am: P('21:27'), angekommen_am: P('21:33'), platz_id: L4 })
    expect(S.wegStand(f)?.id).toBe('angekommen')
  })
  it('ein zweiter Tipp überschreibt nichts; spät von einem anderen Gerät steht er nur im Verlauf', () => {
    const f = fall({ patient_am: P('21:18') })
    expect(grund(S.zeitMelden(f, { zeit: 'patient' }, EMIL, U('21:19')))).toBe('gleich')
    const r = gut(S.zeitMelden(f, { zeit: 'patient', am: P('21:20') }, EMIL, U('21:40')))
    expect(r.fall).toEqual({})
    expect(r.verlauf).toMatchObject({ nachgetragen: true, text: 'Es gilt die bereits eingetragene Zeit: 21:18 Uhr.' })
  })
  it('spät übertragen füllt der Tipp eine leere Zeit auch nach der Ankunft, ohne den Stand zu ändern, und nie außer der Reihe', () => {
    const f = fall({ stand: 'behandlung', angekommen_am: P('21:33'), unterwegs_am: P('21:27') })
    expect(gut(S.zeitMelden(f, { zeit: 'patient', am: P('21:18') }, DANA, U('21:50'))).fall).toEqual({ patient_am: P('21:18') })
    // Eine falsch gehende Uhr: zwischen die Nachbarn
    expect(gut(S.zeitMelden(f, { zeit: 'patient', am: P('21:30') }, DANA, U('21:50'))).fall).toEqual({ patient_am: P('21:27') })
    expect(gut(S.zeitMelden(f, { zeit: 'patient', am: P('21:02') }, DANA, U('21:50'))).fall).toEqual({ patient_am: P('21:14') })
    expect(grund(S.zeitMelden(f, { zeit: 'patient' }, DANA, U('21:50')))).toBe('nicht_draussen')
  })
  it('unterwegs geht auch, wenn „Beim Patienten“ vergessen wurde; andere Schritte nicht über diesen Weg', () => {
    expect(gut(S.zeitMelden(fall(), { zeit: 'unterwegs' }, DANA, U('21:27'))).fall).toEqual({ unterwegs_am: P('21:27') })
    for (const zeit of ['los', 'angekommen', '', undefined, 'constructor']) expect(grund(S.zeitMelden(fall(), { zeit }, DANA, U('21:27')))).toBe('zeit')
  })
  it('nicht bei jemandem, der hier aufgenommen wurde', () => {
    const f = fall({ stand: 'wartet', los_am: '' })
    expect(grund(S.zeitMelden(f, { zeit: 'patient' }, DANA, U('21:27')))).toBe('nicht_draussen')
    expect(grund(S.angekommen(f, {}, PLAETZE, [f], DANA, U('21:27')))).toBe('nicht_draussen')
    expect(grund(S.zeitBerichtigen(f, { zeit: 'los', um: P('21:10') }, DANA, U('21:27')))).toBe('nicht_draussen')
  })
})

describe('Eingetroffen', () => {
  it('belegter Platz: nein; freigehalten für jemand anderen: ja, es ist nur ein Vermerk', () => {
    const f = fall(), liegt = fall({ stand: 'behandlung', platz_id: L4, nummer: 3 }), andere = fall({ nummer: 13, halt_platz_id: L3 })
    expect(grund(S.angekommen(f, { platz_id: L4 }, PLAETZE, [f, liegt], DANA, U('21:33')))).toBe('platz_belegt')
    expect(grund(S.angekommen(f, { platz_id: L5 }, PLAETZE, [f], DANA, U('21:33')))).toBe('platz_gesperrt')
    expect(gut(S.angekommen(f, { platz_id: L3 }, PLAETZE, [f, andere], DANA, U('21:33'))).fall.platz_id).toBe(L3)
  })
  it('ohne Platz bleibt der freigehaltene stehen, bis ihn jemand dorthin legt', () => {
    let f = fall({ halt_platz_id: L4 })
    f = drauf(f, S.angekommen(f, { am: P('21:33') }, PLAETZE, [f], DANA, U('21:50')))
    expect(f).toMatchObject({ stand: 'wartet', halt_platz_id: L4, platz_id: '' })
    expect(S.tafel(stelle(), [f], W, U('21:50')).bereiche[0].plaetze[1].halt).toMatchObject({ nummer: 12, schritt: 'angekommen', seit: '21:33' })
    f = drauf(f, S.verlegen(f, L4, PLAETZE, [f], ANNA, U('21:51')))
    expect(f).toMatchObject({ platz_id: L4, halt_platz_id: '' })
  })
  it('zweimal gemeldet: einmal gezählt; im Außeneinsatz beendet: kein Zurück auf „da“', () => {
    const da = fall({ stand: 'wartet', angekommen_am: P('21:33') }), fort = fall({ stand: 'beendet', beendet_am: P('21:30'), verbleib: 'rettungsdienst' })
    expect(grund(S.angekommen(da, {}, PLAETZE, [da], ANNA, U('21:34')))).toBe('gleich')
    expect(gut(S.angekommen(da, { am: P('21:34') }, PLAETZE, [da], ANNA, U('21:50'))).fall).toEqual({})
    expect(gut(S.angekommen(fort, { am: P('21:34') }, PLAETZE, [fort], ANNA, U('21:50'))).fall).toEqual({})
    expect(grund(S.angekommen(fort, {}, PLAETZE, [fort], ANNA, U('21:34')))).toBe('nicht_draussen')
  })
})

describe('Außeneinsatz wartet niemand und nichts wird angemahnt', () => {
  it('Wartezeit und Erinnerungen beginnen mit der Ankunft', () => {
    const f = fall({ stufe: 'orange', eingeschaetzt_am: P('21:20'), letzte_sichtung_am: P('21:20') })
    for (const min of [0, 60, 600]) {
      expect(S.erinnerung(f, W, U('21:20') + min * MINUTE)).toBeNull()
      expect(S.faelligTexte(f, W, U('21:20') + min * MINUTE)).toEqual([])
      expect(S.wartezeit(f, U('21:20') + min * MINUTE)).toBeNull()
    }
    const da = drauf(f, S.angekommen(f, {}, PLAETZE, [f], DANA, U('21:33')))
    expect(S.wartezeit(da, U('21:40'))).toBe(7)
    expect(S.erinnerung(da, W, U('21:40'))).toMatchObject({ art: 'nachsichtung', bezug: U('21:33'), faellig: U('21:46') })
    // Danach zählt wieder die letzte Sichtung
    expect(S.erinnerung(drauf(da, S.nachgesehen(da, {}, ANNA, U('21:45'))), W, U('21:46'))?.bezug).toBe(U('21:45'))
  })
  it('Ersteinschätzung offen angekommen: die Frist läuft ab der Ankunft', () => {
    const da = fall({ stand: 'wartet', angekommen_am: P('21:33') })
    expect(S.erinnerung(da, W, U('21:41'))).toMatchObject({ art: 'ersteinschaetzung', bezug: U('21:33'), istFaellig: false })
    expect(S.erinnerung(da, W, U('21:42'))?.istFaellig).toBe(true)
  })
  it('„Hohes Patientenaufkommen“ zählt nur, wer hier ist', () => {
    expect(S.vieleZugleich([fall(), fall(), fall(), fall()], W)).toMatchObject({ ueber: false, wartend: 0, offen: 0 })
  })
  it('einschätzen geht im Außeneinsatz, nachsehen erst danach; die Stufe setzt immer ein Mensch', () => {
    const f = fall()
    expect(grund(S.nachgesehen(f, {}, DANA, U('21:19')))).toBe('erst_einschaetzen')
    const e = drauf(f, S.einschaetzen(f, { stufe: 'orange' }, DANA, U('21:20')))
    expect(e).toMatchObject({ stufe: 'orange', stand: 'draussen', eingeschaetzt_am: P('21:20') })
    for (const r of [S.zeitMelden(f, { zeit: 'patient', stufe: 'rot' }, DANA, U('21:20')), S.angekommen(f, { stufe: 'rot' }, PLAETZE, [f], DANA, U('21:20'))]) expect(gut(r).fall).not.toHaveProperty('stufe')
  })
  it('Stand und Platz erst nach der Ankunft', () => {
    expect(grund(S.standAendern(fall(), 'behandlung', DANA, U('21:20')))).toBe('noch_draussen')
    expect(grund(S.verlegen(fall(), L4, PLAETZE, [], DANA, U('21:20')))).toBe('noch_draussen')
    expect(grund(S.standAendern(fall({ stand: 'wartet' }), 'draussen', DANA, U('21:20')))).toBe('stand')
  })
})

describe('Zeiten berichtigen', () => {
  const f = () => fall({ los_am: P('21:14', 40), patient_am: P('21:18', 12), unterwegs_am: P('21:27', 5) })
  const b = (x: SanFall, zeit: string, um: string, jetzt = U('21:30')) => S.zeitBerichtigen(x, { zeit, um: um && P(um) }, ANNA, jetzt)
  it('im Verlauf stehen beide Zeiten', () => {
    const r = gut(b(f(), 'patient', '21:16'))
    expect(r.fall).toEqual({ patient_am: P('21:16') })
    expect(r.verlauf).toMatchObject({ art: 'zeit_berichtigt', text: 'Beim Patienten', von: '21:18', nach: '21:16', person_name: 'Anna Beispiel' })
  })
  it('Vergessenes nachtragen', () => {
    const r = gut(b(fall({ unterwegs_am: P('21:27') }), 'patient', '21:19'))
    expect([r.fall, r.verlauf.von]).toEqual([{ patient_am: P('21:19') }, 'noch offen'])
  })
  it('die Reihenfolge bleibt; dieselbe Minute wie der Nachbar geht', () => {
    expect(grund(b(f(), 'patient', '21:13'))).toBe('um')
    expect(grund(b(f(), 'patient', '21:28'))).toBe('um')
    expect(grund(b(f(), 'unterwegs', '21:31'))).toBe('ok')
    expect(grund(b(f(), 'unterwegs', '21:35'))).toBe('um')
    expect(gut(b(f(), 'patient', '21:14')).fall).toEqual({ patient_am: P('21:14', 40) })
    expect(gut(b(f(), 'patient', '21:27')).fall).toEqual({ patient_am: P('21:27') })
    expect(grund(b(f(), 'patient', '21:18'))).toBe('gleich')
    expect(grund(S.zeitBerichtigen(f(), { zeit: 'patient', um: 'halb zehn' }, ANNA, U('21:30')))).toBe('um')
  })
  it('entfernen; der Beginn bleibt', () => {
    expect(gut(b(f(), 'unterwegs', '')).fall).toEqual({ unterwegs_am: '' })
    expect(gut(b(f(), 'los', '')).fall).toEqual({ los_am: '' })
    expect(grund(b(fall(), 'los', ''))).toBe('zeit_beginn')
    expect(grund(b(fall(), 'unterwegs', ''))).toBe('gleich')
  })
  it('„Eingetroffen“ aus Versehen: wieder im Außeneinsatz, aber nicht, wenn hier schon behandelt wird', () => {
    const da = { ...f(), stand: 'wartet' as const, angekommen_am: P('21:33'), platz_id: L4 }
    expect(gut(b(da, 'angekommen', '', U('21:34')))).toMatchObject({ fall: { stand: 'draussen', angekommen_am: '', platz_id: '' }, verlauf: { nach: 'entfernt, wieder im Außeneinsatz' } })
    expect(grund(b({ ...da, stand: 'behandlung', behandlung_ab: P('21:34') }, 'angekommen', '', U('21:40')))).toBe('in_behandlung')
    expect(grund(b({ ...da, stand: 'behandlung', behandlung_ab: P('21:34') }, 'angekommen', '21:36', U('21:40')))).toBe('um')
    expect(gut(b(da, 'angekommen', '21:31', U('21:40'))).fall).toEqual({ angekommen_am: P('21:31') })
    expect(grund(b(f(), 'angekommen', '21:31', U('21:40')))).toBe('nicht_da')
  })
  it('nach dem Beenden noch, nach dem Abschluss nicht mehr', () => {
    const fort = { ...f(), stand: 'beendet' as const, beendet_am: P('21:29') }
    expect(gut(b(fort, 'unterwegs', '21:26')).fall).toEqual({ unterwegs_am: P('21:26') })
    expect(grund(b(fort, 'unterwegs', '21:30'))).toBe('um')
    expect(grund(b({ ...fort, ueberfuehrt_am: P('21:30') }, 'unterwegs', '21:26'))).toBe('abgeschlossen')
  })
  it('die Ankunft gehört zu den Zeiten, nicht zu den Angaben', () => {
    const da = fall({ stand: 'wartet', angekommen_am: P('21:33') })
    expect(gut(S.angabenAendern(da, { beschwerde: 'Sturz', ankunft_angegeben: P('21:20') }, ANNA, U('21:40'))).fall).toEqual({ beschwerde: 'Sturz' })
  })
})

describe('Ort, Trupp, Freihalten', () => {
  it('Ort und Trupp ändern steht im Verlauf; wer nicht im Dienst ist, kann nicht dazu', () => {
    const f = fall({ ort: 'Bühne 1', trupp: JSON.stringify([DANA]) })
    const r = gut(S.ortTruppAendern(f, { ort: 'Bühne 2', trupp: [DANA.id, EMIL.id] }, DIENST, ANNA, U('21:20')))
    expect(r.fall).toEqual({ ort: 'Bühne 2', ort_genau: '', trupp: [DANA, EMIL] })
    expect(r.verlauf.text).toBe('Ort: Bühne 2. Trupp: Dana Beispiel, Emil Beispiel')
    expect(grund(S.ortTruppAendern(f, { trupp: [id('fremd')] }, DIENST, ANNA, U('21:20')))).toBe('trupp')
    expect(grund(S.ortTruppAendern(f, { ort: 'Bühne 1', trupp: [DANA.id] }, DIENST, ANNA, U('21:20')))).toBe('gleich')
    // Inzwischen ausgetragen: Er war dabei und bleibt stehen
    expect(gut(S.ortTruppAendern(f, { trupp: [DANA.id, EMIL.id] }, [dienst(DANA, { status: 'ausgetragen' }), dienst(EMIL)], ANNA, U('21:20'))).fall.trupp).toEqual([DANA, EMIL])
  })
  it('freihalten: nur frei, nur für im Außeneinsatz, ein Platz für einen', () => {
    const f = fall(), g = fall({ nummer: 13, halt_platz_id: L3 }), liegt = fall({ stand: 'wartet', platz_id: L4, nummer: 3 })
    const h = (x: SanFall, p: string, l: SanFall[]) => S.freihalten(x, { platz_id: p }, PLAETZE, l, ANNA, U('21:22'))
    expect(gut(h(f, L4, [f, g]))).toMatchObject({ fall: { halt_platz_id: L4 }, verlauf: { art: 'freihalten', nach: 'Liege 4' } })
    expect(grund(h(f, L3, [f, g]))).toBe('platz_gehalten')
    expect(grund(h(f, L4, [f, liegt]))).toBe('platz_belegt')
    expect(grund(h(f, L5, [f]))).toBe('platz_gesperrt')
    expect(grund(h(liegt, L3, [liegt]))).toBe('nicht_draussen')
    expect(gut(h(g, '', [g]))).toMatchObject({ fall: { halt_platz_id: '' }, verlauf: { von: 'Liege 3', nach: '' } })
    expect(grund(h(f, '', [f]))).toBe('gleich')
  })
  it('auf der Tafel: freigehalten zählt nicht als frei, lässt sich aber belegen; belegt schlägt den Vermerk', () => {
    const f = fall({ halt_platz_id: L4, unterwegs_am: P('21:27') })
    const t = S.tafel(stelle(), [f], W, U('21:30'))
    expect(t.zahlen).toMatchObject({ anwesend: 0, draussen: 1, frei: 1, gehalten: 1, plaetze: 3 })
    expect(t.bereiche[0].plaetze[1]).toMatchObject({ frei: true, halt: { nummer: 12, schritt: 'unterwegs', seit: '21:27' } })
    const liegt = fall({ stand: 'behandlung', platz_id: L4, nummer: 3 })
    expect(S.tafel(stelle(), [f, liegt], W, U('21:30')).bereiche[0].plaetze[1]).toMatchObject({ frei: false, halt: null })
  })
  it('der Trupp sieht sofort, wenn der freigehaltene Platz weg ist', () => {
    const f = fall({ halt_platz_id: L4 }), sicht = (alle: SanFall[], plaetze = stelle().plaetze as Platz[]) => S.fallAnsicht(f, plaetze, alle, W, U('21:30')).halt_belegt
    const liegt = fall({ id: 'faelleanderer01', stand: 'behandlung', platz_id: L4, nummer: 3 })
    expect([sicht([f]), sicht([f, liegt]), sicht([f, { ...liegt, stand: 'beendet' }]), sicht([f, { ...liegt, platz_id: L3 }])]).toEqual([false, true, false, false])
    expect(sicht([f], (stelle().plaetze as Platz[]).map(p => (p.id === L4 ? { ...p, gesperrt: true } : p)))).toBe(true)
    expect(S.fallAnsicht(fall(), stelle().plaetze as Platz[], [liegt], W, U('21:30')).halt_belegt).toBe(false)
  })
  it('mit dem Beenden, dem Storno und dem Belegen ist der Vermerk fort', () => {
    const f = fall({ halt_platz_id: L4 })
    expect(gut(S.beenden(f, { verbleib: 'entlassen' }, DANA, U('21:30'))).fall.halt_platz_id).toBe('')
    expect(S.gehaltenFuer(L4, [{ ...f, stand: 'storniert' }])).toBeNull()
    expect(S.gehaltenFuer(L4, [{ ...f, stand: 'wartet', platz_id: L3 }])).toBeNull()
  })
  it('Orte eines Standorts', () => {
    expect(S.ortePruefen([' Bühne  1 ', '', 'Eingang Nord'])).toEqual({ ok: true, setzen: ['Bühne 1', 'Eingang Nord'] })
    expect([S.ortePruefen('x'), S.ortePruefen(['A', 'a']), S.ortePruefen(['x'.repeat(41)]), S.ortePruefen(Array.from({ length: 41 }, (_, i) => 'Ort ' + i))].map(grund)).toEqual(['orte', 'orte', 'orte', 'orte'])
    expect(S.orteLesen('["Bühne 1","bühne 1",null]')).toEqual(['Bühne 1'])
  })
})

describe('Andere Behandlungsstelle', () => {
  const w = (f: SanFall, ziel: SanStelle | null, alle: SanFall[] = [f]) => S.stelleWechseln(f, ziel, stelle(), alle, ANNA, U('21:28'))
  it('Nummer, Zeiten und Stufe gehen mit; der freigehaltene Platz nicht', () => {
    const f = fall({ halt_platz_id: L4, stufe: 'orange', unterwegs_am: P('21:27') })
    const r = gut(w(f, FESTWIESE))
    expect(r.fall).toEqual({ stelle_id: WIESE, halt_platz_id: '', platz_id: '' })
    expect(r.verlauf).toMatchObject({ art: 'stelle_gewechselt', von: 'UHS Marktplatz', nach: 'UHS Festwiese' })
    const neu = { ...f, ...r.fall }
    expect(S.tafel(FESTWIESE, [neu], W, U('21:28')).draussen.map(z => [z.nummer, z.stufe])).toEqual([[12, 'orange']])
    expect(S.tafel(stelle(), [neu], W, U('21:28')).zahlen.draussen).toBe(0)
  })
  it('eine schon vergebene Nummer (Altbestand) wird nie doppelt', () => {
    const f = fall(), schon = fall({ stelle_id: WIESE, nummer: 12 }), hoch = fall({ stelle_id: WIESE, nummer: 20 })
    expect(gut(w(f, FESTWIESE, [f, schon, hoch])).fall.nummer).toBe(21)
  })
  it('nur im Außeneinsatz, nur in eine offene Stelle dieses Dienstes', () => {
    expect(grund(w(fall({ stand: 'wartet' }), FESTWIESE))).toBe('nicht_draussen')
    expect(grund(w(fall({ stand: 'beendet' }), FESTWIESE))).toBe('nicht_da')
    expect(grund(w(fall(), stelle()))).toBe('gleich')
    expect(grund(w(fall(), { ...FESTWIESE, status: 'beendet', beendet_am: P('21:00') }))).toBe('stelle_zu')
    for (const z of [null, { ...FESTWIESE, einsatz_id: id('anderer') }, { ...FESTWIESE, organization_id: id('fremd') }]) expect(grund(w(fall(), z))).toBe('stelle')
  })
})

describe('Beenden, Dienstende, Austragen', () => {
  it('vor Ort versorgt oder an den Rettungsdienst, ohne je angekommen zu sein', () => {
    const f = fall({ patient_am: P('21:18') })
    const r = gut(S.beenden(f, { verbleib: 'rettungsdienst' }, DANA, U('21:41')))
    expect(r.fall).toMatchObject({ stand: 'beendet', stand_davor: 'draussen', beendet_am: P('21:41') })
    expect(S.wartezeit({ ...f, ...r.fall }, U('22:00'))).toBeNull()
    expect(gut(S.beendenZurueck({ ...f, ...r.fall } as SanFall, PLAETZE, [], DANA, U('21:42'))).fall.stand).toBe('draussen')
    // Nie vor dem letzten Schritt des Weges
    expect(gut(S.beenden(f, { verbleib: 'entlassen', am: P('21:16') }, DANA, U('21:41'))).fall.beendet_am).toBe(P('21:18'))
  })
  it('die Stelle endet erst, wenn niemand mehr im Außeneinsatz ist; so lange bleibt der Zugang', () => {
    const f = fall(), z = { leiten: true } as S.Zugang
    const r = S.stelleBeenden(stelle(), [f], z, U('23:40'))
    expect(r.ok === false && r.fehler).toMatch(/Ein Außeneinsatz ist noch nicht beendet/)
    expect(S.endeHinweis(stelle(), [f, fall({ stand: 'wartet' })], U('23:40'))).toBe('Dienst überzogen: 1 Patient anwesend, 1 im Außeneinsatz. Verlängern oder Verbleib eintragen.')
    expect(S.stelleOffen(stelle(), [f], U('23:30') + 5 * STUNDE)).toBe(true)
    expect(S.stelleOffen(stelle(), [], U('23:30') + 5 * STUNDE)).toBe(false)
  })
  it('wer mit einem Trupp im Außeneinsatz ist, trägt sich nicht aus', () => {
    const p = S.personAus({ id: DANA.id, organization_id: ORG, role: 'sanitaeter', permissions: { dashboard: true } }, U('21:20'))
    const aus = (faelle: SanFall[]) => S.austragen({ eintrag: DIENST[0], art: 'normal', liste: DIENST, faelle, stelleOffen: true, person: p, zugang: { leiten: false } as S.Zugang, jetzt: U('21:20') })
    const r = aus([fall({ trupp: JSON.stringify([DANA]) })])
    expect(r.ok === false && r.fehler).toMatch(/Nr\. 12/)
    expect(grund(aus([fall({ trupp: [EMIL] }), fall({ stand: 'wartet', trupp: [DANA] })]))).toBe('ok')
  })
})

describe('Ins Protokoll', () => {
  const f = fall({ los_am: P('21:14'), patient_am: P('21:18'), unterwegs_am: P('21:27'), angekommen_am: P('21:33'), stand: 'beendet', beendet_am: P('22:06'), verbleib: 'rettungsdienst', ort: 'Bühne 2', ort_genau: 'links', trupp: JSON.stringify([DANA, EMIL]) })
  it('vier Zeiten stehen schon da; „Eingetroffen“ hat dort kein Feld', () => {
    expect(S.vorbelegungAus(f, { nummer: 'S 1' })).toEqual({ einsatz_nr: 'S 1', einsatz_datum: T, zeit_uebernahme: '21:14', zeit_ankunft_patient: '21:18', zeit_abfahrt: '21:27', zeit_uebergabe: '22:06' })
  })
  it('fehlt „Beim Patienten“, steht dort nichts Falsches; ohne Rettungsdienst keine Übergabe', () => {
    const w = S.vorbelegungAus({ ...f, patient_am: '', verbleib: 'entlassen' }, { nummer: '' })
    expect(w).not.toHaveProperty('zeit_ankunft_patient')
    expect(w).not.toHaveProperty('zeit_uebergabe')
  })
  it('Beginn vor Mitternacht: Es gilt der Tag des Losgehens', () => {
    expect(S.vorbelegungAus(fall({ los_am: P('23:50'), angekommen_am: pbZeit(U('23:50') + 20 * MINUTE) }), { nummer: '' }).einsatz_datum).toBe(T)
  })
  it('ergänzt wird jede leere Zeit einzeln', () => {
    expect(S.werteErgaenzen({ zeit_ankunft_patient: '21:17' }, S.vorbelegungAus(f, { nummer: '' }))).toMatchObject({ zeit_ankunft_patient: '21:17', zeit_uebernahme: '21:14', zeit_uebergabe: '22:06' })
  })
  it('eine berichtigte Zeit zieht mit, solange im Protokoll noch die alte steht', () => {
    const vor = { zeit_uebernahme: '21:14', zeit_abfahrt: '21:27' }
    expect(S.zeitenNachziehen({ zeit_uebernahme: '21:14', zeit_abfahrt: '21:25', hf: '80' }, vor, { zeit_uebernahme: '21:12', zeit_abfahrt: '21:26' })).toEqual({ zeit_uebernahme: '21:12', zeit_abfahrt: '21:25', hf: '80' })
    expect(S.zeitenNachziehen({ zeit_abfahrt: '21:27' }, vor, { zeit_uebernahme: '21:14' })).toEqual({})
    expect(S.zeitenNachziehen({ hf: '80' }, vor, { zeit_uebernahme: '21:12' })).toBeNull()
    expect(S.zeitenNachziehen(null, vor, {})).toBeNull()
  })
  it('Ort, Trupp und alle vier Zeiten hängen am Protokoll; sonst steht dort nichts davon', () => {
    const s = (x: SanFall) => S.sanitaetSchluessel({ fall: x, stelle: stelle(), verlauf: [], geschrieben: [], dienst: [], abschluss: { art: 'person', am: '' } })
    expect(s(f).draussen).toEqual({ los_am: P('21:14'), patient_am: P('21:18'), unterwegs_am: P('21:27'), angekommen_am: P('21:33'), ort: 'Bühne 2', ort_genau: 'links', trupp: ['Dana Beispiel', 'Emil Beispiel'] })
    expect(s(fall({ stand: 'beendet', los_am: '' }))).not.toHaveProperty('draussen')
  })
})

describe('Tafel und Gerät', () => {
  it('zuerst, wer unterwegs ist, dann wie im Wartebereich (noch nicht Eingeschätzte vor den Stufen); Ort und Trupp kurz, nie der Name oder die genaue Beschreibung', () => {
    const a = fall({ nummer: 1, stufe: 'rot' }), b = fall({ nummer: 2, stufe: 'gelb', unterwegs_am: P('21:27') }), c = fall({ nummer: 3, los_am: P('21:10') })
    const t = S.tafel(stelle(), [c, a, b, fall({ nummer: 4, name: 'Mustermann', vorname: 'Erika', ort: 'Bühne 2', ort_genau: 'Haus Muster', trupp: [DANA, EMIL], los_am: P('21:29') })], W, U('21:30'))
    expect(t.draussen.map(z => z.nummer)).toEqual([2, 3, 4, 1])
    expect(t.draussen[2].weg).toEqual({ schritt: 'los', seit: '21:29', ort: 'Bühne 2', trupp: 'Dana B., Emil B.' })
    expect(JSON.stringify(t)).not.toMatch(/Mustermann|Erika|Haus Muster|Dana Beispiel/)
  })
  it('das Gerät behält alles, um ohne Netz weiterzurechnen', () => {
    const f = fall({ name: 'Mustermann', ort: 'Bühne 2', ort_genau: 'links', trupp: JSON.stringify([DANA]), halt_platz_id: L4, unterwegs_am: P('21:27') })
    const roh = S.faelleFuerGeraet(MARKT, [f])
    expect(JSON.stringify(roh)).not.toMatch(/Mustermann/)
    const wieder = JSON.parse(JSON.stringify(roh)) as SanFall[]
    expect(S.tafel(stelle(), wieder, W, U('21:30')).draussen).toMatchObject([{ nummer: 12, weg: { schritt: 'unterwegs', ort: 'Bühne 2', trupp: 'Dana B.' } }])
    expect(S.tafel(stelle(), wieder, W, U('21:30')).bereiche[0].gehalten).toBe(1)
  })
  it('eine unlesbare Zeit macht aus im Außeneinsatz kein „da“', () => {
    const f = fall({ los_am: 'kaputt' })
    expect(S.vonDraussen(f)).toBe(true)
    expect(S.tafel(stelle(), [f], W, U('21:30')).draussen[0].weg).toMatchObject({ schritt: '', seit: '' })
    expect(uhrzeitBerlin(zeitMs(P('21:30')))).toBe('21:30')
  })
})
