// Pflichtangaben im Sanitätsdienst und „Kleine Hilfeleistung“ (Plan docs/entwuerfe/sanitaetsdienst/plan.md, P5)
import { describe, expect, it } from 'vitest'
import { offeneErwartung, offenePflicht, pflichtStand } from '../../katalog/pflicht'
import {
  KLEINE_HILFE_TEXT, kleineHilfe, kleineHilfeGetan, kleineHilfeGetanSetzen, kleineHilfeHindernisse, kleineHilfeNachziehen, kleineHilfeSetzen,
} from '../../katalog/dienst'
import { AELRD_FELDER, aelrdFeld } from '../../katalog/aelrd'
import { messwertVon } from '../vitalAmpel'
import { normalbefund } from '../../katalog/uebernahme'
import { massnahmeEintragen } from '../../pages/public/doku/massnahmen'
import { verlaufEintragen } from '../../pages/public/doku/verlauf'
import { VERBLEIB } from '../sanitaet/verbleib'

type W = Record<string, unknown>
const dienst = (verbleib = '', w: W = {}): W => ({ sanitaetsdienst: { verbleib_id: verbleib }, ...w })
const offen = (p: W) => offenePflicht(p).map((s) => s.feld)
const NUR_EINSATZ = ['auftrags_nr', 'zeit_alarm', 'einsatz_art', 'mannschaft_tf', 'zeit_ankunft_ort', 'transport_ziel', 'uebergabeort']

describe('Pflicht im Dienst', () => {
  it('verlangt nichts, was es an einer Behandlungsstelle nicht gibt, sonst dasselbe wie im Einsatz', () => {
    const einsatz = offen({}), hier = offen(dienst('rettungsdienst'))
    expect(einsatz.filter((f) => !hier.includes(f)).sort()).toEqual([...NUR_EINSATZ].sort())
    expect(hier.filter((f) => !einsatz.includes(f))).toEqual([])
    expect(offeneErwartung(dienst()).map((s) => s.feld)).toContain('mannschaft_tf')
  })

  it('verlangt den Übergabe-Befund nur, wenn jemand weiterbehandelt', () => {
    const mit = VERBLEIB.map((v) => v.id).filter((v) => offen(dienst(v)).includes('ub_atemwege'))
    expect(mit).toEqual(['rettungsdienst', 'andere_stelle'])
    expect([...offenePflicht(dienst()), ...offeneErwartung(dienst())].map((s) => s.feld).filter((f) => f.startsWith('ub_') || f.includes('uebergabe'))).toEqual([])
    expect(offeneErwartung({}).map((s) => s.feld)).toContain('naca_uebergabe')
  })

  it('nennt jedes Feld höchstens einmal, im Einsatz wie im Dienst', () => {
    for (const p of [{}, dienst(), dienst('rettungsdienst'), kleineHilfeSetzen(dienst(), true)]) {
      const f = pflichtStand(p).map((s) => s.feld)
      expect(new Set(f).size).toBe(f.length)
    }
  })

  it('ein Einsatz wird durch den Schalter allein nicht zur kleinen Hilfeleistung', () => {
    expect(offen({ kleine_hilfeleistung: true })).toEqual(offen({}))
    expect(offen({ sanitaetsdienst: 'x' })).toEqual(offen({}))
  })
})

describe('Kleine Hilfeleistung', () => {
  const klein = kleineHilfeSetzen(dienst('entlassen', { einsatz_nr: 'SAN-1', einsatz_datum: '2026-12-20' }), true)

  it('verlangt was geschah, was festgestellt und was getan wurde, und die Unterschrift', () => {
    expect(offen(klein)).toEqual(['notfallgeschehen', 'unterschrift', 'diagnosetext', 'bemerkungen'])
    const fertig = kleineHilfeGetanSetzen({ ...klein, notfallgeschehen: 'Neue Schuhe', diagnosetext: 'Blase an der Ferse', unterschrift: 'Anna Beispiel' }, 'Blasenpflaster')
    expect(offen(fertig)).toEqual([])
    expect(fertig.bemerkungen).toBe(`${KLEINE_HILFE_TEXT}\nBlasenpflaster`)
    expect(offen({ ...klein, lagerung: 'Beine hoch' })).not.toContain('bemerkungen')
  })

  it('der Satz allein gilt nicht als Angabe, was getan wurde; Leerzeichen beim Tippen bleiben', () => {
    expect(kleineHilfeGetan(klein)).toBe('')
    expect(kleineHilfeGetan(kleineHilfeGetanSetzen(klein, 'Pflaster '))).toBe('Pflaster ')
    expect(offen(kleineHilfeGetanSetzen(klein, '  '))).toContain('bemerkungen')
  })

  it('gilt nur, solange der Satz im Protokoll steht', () => {
    expect(kleineHilfe({ ...klein, bemerkungen: 'Pflaster' })).toBe(false)
    expect(kleineHilfe({ ...klein, bemerkungen: `Hausarzt Mitte\n${KLEINE_HILFE_TEXT}` })).toBe(true)
  })

  it('jeder Messwert, auch im Verlauf und bei der Übergabe, führt zurück zum vollen Protokoll', () => {
    const felder = AELRD_FELDER.map((f) => f.id).filter((f) => messwertVon(f))
    expect(felder.length).toBeGreaterThan(20)
    for (const f of felder) expect(kleineHilfe({ ...klein, [f]: '1' }), f).toBe(false)
    expect(kleineHilfe(verlaufEintragen(klein, { zeit: '12:00', werte: { hf: '80' } }))).toBe(false)
  })

  it('jeder Befund, jede Medikation und jede erweiterte Maßnahme ebenso', () => {
    for (const [f, w] of Object.entries(normalbefund())) expect(kleineHilfe({ ...klein, [f]: w }), f).toBe(false)
    for (const w of [
      { medikation: [{ wirkstoff: 'x' }] }, { medikation: 'x' }, { zugaenge: 'x' }, { o2_gabe: '4' }, { blutentnahme: ['x'] }, { sonstige_massnahme: ['magensonde'] },
      { rea_massnahme: ['x'] }, { medizintechnik: ['12_kanal_ekg'] }, { erweitertes_monitoring: ['x'] }, { intubation: ['x'] },
    ]) expect(kleineHilfe({ ...klein, ...w }), JSON.stringify(w)).toBe(false)
    expect(kleineHilfe(massnahmeEintragen(klein, { zeit: '12:00', kategorie: 'lagerung', art: 'x', grund: 'basis' }))).toBe(true)
    for (const grund of ['delegiert', 'notstand', 'notsang_2a']) expect(kleineHilfe(massnahmeEintragen(klein, { zeit: '12:00', kategorie: 'lagerung', art: 'x', grund }))).toBe(false)
  })

  it('ausdrücklich „keine“ und die Beschreibung der Verletzung stören nicht', () => {
    const keine = (feld: string) => (aelrdFeld(feld)?.optionen ?? []).filter((o) => /^kein/i.test(o.text)).map((o) => o.wert)
    expect(keine('medizintechnik').length + keine('erweitertes_monitoring').length).toBeGreaterThan(0)
    expect(kleineHilfeHindernisse({ ...klein, keine_medikation: true, medizintechnik: keine('medizintechnik'), erweitertes_monitoring: keine('erweitertes_monitoring'), verl_untere_extr: 'leicht', aktive_kuehlung: ['x'] })).toEqual([])
  })

  it('nicht bei Übergabe, Ablehnung oder Tod; bei jedem anderen Verbleib schon', () => {
    const geht = VERBLEIB.map((v) => v.id).filter((v) => kleineHilfe({ ...klein, sanitaetsdienst: { verbleib_id: v } }))
    expect(geht).toEqual(['entlassen', 'arzt', 'sorgeberechtigte', 'polizei', 'gegangen', 'sonstiges'])
  })

  it('kommt ein Messwert dazu, verschwindet der Satz, das Getane bleibt', () => {
    const w = kleineHilfeGetanSetzen(klein, 'Pflaster')
    expect(kleineHilfeNachziehen(w)).toBe(w)
    const n = kleineHilfeNachziehen({ ...w, hf: '80' })
    expect(n.bemerkungen).toBe('Pflaster')
    expect('kleine_hilfeleistung' in n).toBe(false)
    expect(offen(n)).toContain('kreislauf')
    expect(kleineHilfeSetzen(kleineHilfeSetzen({ bemerkungen: 'Text' }, true), false)).toEqual({ bemerkungen: 'Text' })
  })
})
