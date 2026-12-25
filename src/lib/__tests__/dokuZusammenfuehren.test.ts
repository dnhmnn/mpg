// Zwei Fassungen desselben Protokolls zusammenführen (Sanitätsdienst: mehrere schreiben am selben Fall).
import { describe, expect, it } from 'vitest'
import { EINHEITEN, gleich, konfliktLoesen, zusammenfuehren, type Konflikt } from '../../pages/public/doku/zusammenfuehren'
import { massnahmeEintragen, massnahmeGrundSetzen, massnahmeStreichen, massnahmenLesen } from '../../pages/public/doku/massnahmen'
import { verlaufEintragen, verlaufLesen, verlaufStreichen } from '../../pages/public/doku/verlauf'

type W = Record<string, unknown>
const tech = (w: W, art: string, zeit: string, grund = 'basis') => massnahmeEintragen(w, { zeit, kategorie: 'medizintechnik', art, grund })
const mess = (w: W, zeit: string, werte: Record<string, string>) => verlaufEintragen(w, { zeit, werte })
const arten = (w: W) => massnahmenLesen(w).map((m) => m.art).sort()

describe('Felder', () => {
  it('nimmt die Änderung der einen und der anderen Seite', () => {
    const r = zusammenfuehren({ hf: '90', name: 'A' }, { hf: '110', name: 'A' }, { hf: '90', name: 'A', af: '18' })
    expect(r).toEqual({ werte: { hf: '110', name: 'A', af: '18' }, konflikte: [] })
  })

  it('leeren ist eine Änderung, leer gegen fehlend nicht', () => {
    expect(zusammenfuehren({ hf: '90' }, { hf: '' }, { hf: '90' }).werte.hf).toBe('')
    expect(zusammenfuehren({ check: true }, { check: false }, { check: true }).werte.check).toBe(false)
    expect(zusammenfuehren({}, { hf: '', check: false, liste: [] }, { hf: '88' })).toEqual({ werte: { hf: '88' }, konflikte: [] })
  })

  it('beide verschieden: der gespeicherte Stand bleibt, der eigene steht im Konflikt, beides ist wählbar', () => {
    const { werte, konflikte } = zusammenfuehren({ hf: '90' }, { hf: '110' }, { hf: '70' })
    expect(werte.hf).toBe('70')
    expect(konflikte).toEqual([{ art: 'felder', felder: ['hf'], basis: { hf: '90' }, meins: { hf: '110' }, anderes: { hf: '70' } }])
    expect(konfliktLoesen(werte, konflikte[0], 'meins').hf).toBe('110')
    expect(konfliktLoesen(werte, konflikte[0], 'anderes').hf).toBe('70')
  })

  it('beide gleich geändert: kein Konflikt, auch bei Zahl gegen Text und anderer Reihenfolge der Kreuze', () => {
    expect(zusammenfuehren({}, { hf: 90, haut: ['blass', 'kalt'] }, { hf: '90 ', haut: ['kalt', 'blass'] }).konflikte).toEqual([])
    expect(gleich(0, '')).toBe(false)
    expect(gleich('0', 0)).toBe(true)
  })

  it('ein Schlüssel wie __proto__ ändert nichts am Objekt', () => {
    const boese = JSON.parse('{"__proto__":{"admin":true},"hf":"90"}') as W
    const { werte } = zusammenfuehren({}, boese, {})
    expect((werte as { admin?: boolean }).admin).toBeUndefined()
    expect(werte.hf).toBe('90')
  })
})

describe('Was zusammen erhoben wird, bleibt zusammen', () => {
  it('GCS: nie Teile von zweien mit einer Summe, die nicht stimmt', () => {
    const basis = { gcs_augen: '4', gcs_verbal: '5', gcs_motorik: '6', gcs_summe: '15' }
    const meins = { ...basis, gcs_verbal: '4', gcs_summe: '14' }
    const anderes = { ...basis, gcs_motorik: '5', gcs_summe: '14' }
    const { werte, konflikte } = zusammenfuehren(basis, meins, anderes)
    expect(werte).toEqual(anderes)
    expect(konflikte).toHaveLength(1)
    expect(konfliktLoesen(werte, konflikte[0], 'meins')).toEqual(meins)
  })

  it('Blutdruck, Adresse, Alter: eine Seite ganz oder gar nicht', () => {
    const rr = zusammenfuehren({ nibp_sys: '120', nibp_dia: '80' }, { nibp_sys: '90', nibp_dia: '80' }, { nibp_sys: '120', nibp_dia: '95' })
    expect([rr.werte.nibp_sys, rr.werte.nibp_dia]).toEqual(['120', '95'])
    expect(rr.konflikte).toHaveLength(1)
    const alter = zusammenfuehren({}, { alter_wert: '4', alter_einheit: 'monate' }, { gebdatum: '1986-01-10' })
    expect(alter.konflikte).toHaveLength(1)
    const nurIch = zusammenfuehren({ gebdatum: '1986-01-10' }, { alter_wert: '4', alter_einheit: 'monate' }, { gebdatum: '1986-01-10' })
    expect(nurIch).toEqual({ werte: { alter_wert: '4', alter_einheit: 'monate' }, konflikte: [] })
  })

  it('kein Feld gehört zu zwei Gruppen', () => {
    const alle = EINHEITEN.flat()
    expect(new Set(alle).size).toBe(alle.length)
  })
})

describe('Maßnahmen und Verlauf, Eintrag für Eintrag', () => {
  const start = tech({}, 'ecmo', '09:00')

  it('beide tragen ein: beide Einträge und beide Kreuze stehen da', () => {
    const { werte, konflikte } = zusammenfuehren(start, tech(start, 'notfallpacer', '09:05'), tech(start, 'spritzenpumpe_n', '09:04'))
    expect(konflikte).toEqual([])
    expect(arten(werte)).toEqual(['ecmo', 'notfallpacer', 'spritzenpumpe_n'])
    expect([...(werte.medizintechnik as string[])].sort()).toEqual(['ecmo', 'notfallpacer', 'spritzenpumpe_n'])
  })

  it('fortlaufende Kennungen aus älteren Entwürfen: zwei verschiedene „m1“ bleiben zwei Einträge', () => {
    const alt = (art: string): W => ({ massnahmen: [{ id: 'm1', zeit: '09:00', kategorie: 'medizintechnik', art }], medizintechnik: [art] })
    const { werte } = zusammenfuehren({}, alt('ecmo'), alt('notfallpacer'))
    expect(arten(werte)).toEqual(['ecmo', 'notfallpacer'])
    expect(new Set(massnahmenLesen(werte).map((m) => m.id)).size).toBe(2)
  })

  it('gestrichen auf einer Seite: weg, auch das Kreuz; dort noch einmal eingetragen: das Kreuz bleibt', () => {
    const weg = massnahmeStreichen(start, massnahmenLesen(start)[0].id)
    const a = zusammenfuehren(start, weg, tech(start, 'notfallpacer', '09:05')).werte
    expect(arten(a)).toEqual(['notfallpacer'])
    expect(a.medizintechnik).toEqual(['notfallpacer'])
    const b = zusammenfuehren(start, weg, tech(start, 'ecmo', '09:30')).werte
    expect(arten(b)).toEqual(['ecmo'])
    expect(b.medizintechnik).toEqual(['ecmo'])
  })

  it('hier gestrichen, dort begründet (und umgekehrt): bleibt stehen, ein Mensch entscheidet', () => {
    const id = massnahmenLesen(start)[0].id
    const weg = massnahmeStreichen(start, id), begruendet = massnahmeGrundSetzen(start, id, 'delegiert')
    for (const [m, a] of [[weg, begruendet], [begruendet, weg]]) {
      const { werte, konflikte } = zusammenfuehren(start, m, a)
      expect(arten(werte)).toEqual(['ecmo'])
      const k = konflikte.find((x) => x.art === 'eintrag') as Konflikt
      const streichen = konfliktLoesen(werte, k, m === weg ? 'meins' : 'anderes')
      expect(arten(streichen)).toEqual([])
      expect(String(streichen.aelrd_delegationen ?? '')).not.toContain('ECMO')
      expect(massnahmenLesen(konfliktLoesen(werte, k, m === weg ? 'anderes' : 'meins'))[0].grund).toBe('delegiert')
    }
  })

  it('Begründungen beider Seiten stehen auf der Zeile der Delegationen, getippte Zeilen bleiben', () => {
    const basis = { ...start, aelrd_delegationen: 'von Hand notiert' }
    const { werte } = zusammenfuehren(basis, tech(basis, 'notfallpacer', '09:05', 'notstand'), tech(basis, 'spritzenpumpe_n', '09:04', 'delegiert'))
    const text = String(werte.aelrd_delegationen)
    for (const t of ['von Hand notiert', '09:05', '09:04', '§ 34 StGB', 'delegiert']) expect(text).toContain(t)
    expect(text.split('09:05')).toHaveLength(2)
  })

  it('Schreiblinie der Zugänge: beide Zeilen, keine doppelt', () => {
    const zu = (w: W, ort: string, zeit: string) => massnahmeEintragen(w, { zeit, kategorie: 'zugaenge', art: 'peripherer Zugang', grund: 'delegiert', groesse: '18 G', ort })
    const { werte } = zusammenfuehren({}, zu({}, 'ellenbeuge_l', '09:05'), zu({}, 'ellenbeuge_r', '09:06'))
    expect(massnahmenLesen(werte)).toHaveLength(2)
    expect(String(werte.zugaenge).split(' · ')).toHaveLength(2)
  })

  it('„keine Medizintechnik“ gegen ein Gerät: Konflikt statt Widerspruch auf dem Bogen', () => {
    const { werte, konflikte } = zusammenfuehren({}, { medizintechnik: ['keine_medizintechnik'] }, tech({}, 'ecmo', '09:00'))
    expect(werte.medizintechnik).toEqual(['ecmo'])
    expect(konflikte).toHaveLength(1)
  })

  it('Messwerte im Verlauf: beide Messungen, gestrichene bleiben weg', () => {
    const basis = mess({}, '09:00', { hf: '90' })
    const { werte, konflikte } = zusammenfuehren(basis, mess(basis, '09:10', { hf: '95' }), mess(verlaufStreichen(basis, verlaufLesen(basis)[0].id), '09:05', { spo2: '97' }))
    expect(konflikte).toEqual([])
    expect(verlaufLesen(werte).map((s) => s.zeit).sort()).toEqual(['09:05', '09:10'])
  })
})

describe('Eigenschaften über viele zufällige Fassungen', () => {
  // Fester Startwert, damit ein Fehler wiederholbar ist
  const zufall = (() => { let x = 20261225; return (n: number) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n) } })()
  const FELDER = ['hf', 'nibp_sys', 'nibp_dia', 'gcs_augen', 'gcs_summe', 'name', 'notfallgeschehen', 'alter_wert']
  const GERAETE = ['ecmo', 'notfallpacer', 'spritzenpumpe_n']
  const aendern = (w: W): W => {
    let aus = { ...w }
    for (let i = zufall(5); i > 0; i--) {
      const was = zufall(5)
      if (was <= 1) aus = { ...aus, [FELDER[zufall(FELDER.length)]]: zufall(4) === 0 ? '' : String(zufall(50)) }
      else if (was === 2) aus = tech(aus, GERAETE[zufall(3)], `10:${10 + zufall(49)}`, ['basis', 'delegiert', 'notstand'][zufall(3)])
      else if (was === 3) aus = mess(aus, `11:${10 + zufall(49)}`, { hf: String(60 + zufall(60)) })
      else { const m = massnahmenLesen(aus); if (m.length) aus = zufall(2) ? massnahmeStreichen(aus, m[zufall(m.length)].id) : massnahmeGrundSetzen(aus, m[zufall(m.length)].id, 'notsang_2a') }
    }
    return aus
  }

  it('verliert keinen Eintrag, bleibt bei einer Seite genau, löst sich in beide Richtungen auf', () => {
    for (let n = 0; n < 1500; n++) {
      const basis = aendern(aendern({})), meins = aendern(basis), anderes = aendern(basis)
      const { werte, konflikte } = zusammenfuehren(basis, meins, anderes)
      expect(gleich(zusammenfuehren(basis, meins, basis).werte, meins)).toBe(true)
      expect(gleich(zusammenfuehren(basis, basis, anderes).werte, anderes)).toBe(true)
      expect(zusammenfuehren(basis, meins, meins).konflikte).toEqual([])
      const ids = (w: W) => [...massnahmenLesen(w), ...verlaufLesen(w)].map((e) => e.id)
      const alt = new Set(ids(basis)), da = new Set(ids(werte))
      for (const id of [...ids(meins), ...ids(anderes)]) if (!alt.has(id)) expect(da.has(id), `neuer Eintrag ${id} in Lauf ${n}`).toBe(true)
      expect(da.size).toBe(ids(werte).length)
      // Jeder Eintrag steht auch als Kreuz auf dem Bogen, und kein Kreuz ohne Eintrag
      expect([...new Set(arten(werte))]).toEqual([...((werte.medizintechnik as string[]) ?? [])].sort())
      for (const f of FELDER) {
        const v = werte[f]
        expect(gleich(v, meins[f]) || gleich(v, anderes[f]), `${f} in Lauf ${n}`).toBe(true)
        // Eine eigene Änderung ist entweder übernommen oder steht im Konflikt
        if (!gleich(meins[f], basis[f]) && !gleich(v, meins[f])) expect(konflikte.some((k) => k.art === 'felder' && k.felder.includes(f)), `${f} in Lauf ${n}`).toBe(true)
      }
      const geloest = konflikte.reduce((w, k) => konfliktLoesen(w, k, 'meins'), werte)
      for (const f of FELDER) if (!gleich(meins[f], basis[f])) expect(gleich(geloest[f], meins[f]), `${f} gelöst in Lauf ${n}`).toBe(true)
    }
  })
})
