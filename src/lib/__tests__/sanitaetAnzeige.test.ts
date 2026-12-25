// Angaben in Worten: Konflikte und was nicht mehr ins Protokoll kam (Sanitätsdienst P5)
import { describe, expect, it } from 'vitest'
import { AELRD_FELDER } from '../../katalog/aelrd'
import { normalbefund } from '../../katalog/uebernahme'
import { konfliktText, verlorenText, wertText } from '../../pages/sanitaet/anzeige'
import { massnahmeEintragen, massnahmenLesen } from '../../pages/public/doku/massnahmen'
import { verlaufEintragen, verlaufLesen } from '../../pages/public/doku/verlauf'
import { zusammenfuehren } from '../../pages/public/doku/zusammenfuehren'

describe('wertText', () => {
  it('nennt Werte, wie sie auf dem Bogen heißen, nie die Kennung', () => {
    expect(wertText('hf', '110')).toBe('110 /Min')
    expect(wertText('geschlecht', 'maennlich')).toBe('männlich')
    expect([wertText('hf', ''), wertText('hf', undefined), wertText('haut', []), wertText('keine_medikation', true)]).toEqual(['leer', 'leer', 'leer', 'ja'])
    for (const [f, w] of Object.entries(normalbefund())) expect(wertText(f, w), f).not.toMatch(/_|\[object/)
    for (const f of AELRD_FELDER) for (const o of f.optionen ?? []) expect(wertText(f.id, f.typ === 'mehrfach' ? [o.wert] : o.wert)).toBe(o.text)
  })
  it('Medikation als Liste', () => {
    expect(wertText('medikation', [{ id: 'a', wirkstoff: 'Beispielstoff', dosis: '1 mg' }])).toContain('Beispielstoff')
    expect(wertText('medikation', [{ id: 'a', wirkstoff: 'Beispielstoff', dosis: '1 mg' }])).not.toMatch(/^a |object/)
  })
})

describe('Konflikte', () => {
  it('ein Feld: der eigene Wert und der, der gerade im Protokoll steht', () => {
    const { konflikte } = zusammenfuehren({}, { hf: '110' }, { hf: '90' })
    expect(konfliktText(konflikte[0], { hf: '95' })).toEqual({ titel: 'HF', meins: '110 /Min', jetzt: '95 /Min', zettel: 'messwerte' })
  })
  it('Blutdruck zusammen', () => {
    const { konflikte, werte } = zusammenfuehren({}, { nibp_sys: '120', nibp_dia: '80' }, { nibp_sys: '90', nibp_dia: '60' })
    const t = konfliktText(konflikte[0], werte)
    expect(t.meins).toMatch(/120.*80/); expect(t.jetzt).toMatch(/90.*60/)
  })
  it('Einträge im Verlauf, auch gestrichen', () => {
    const basis = verlaufEintragen({}, { zeit: '12:00', werte: { hf: '80' } })
    const [s] = verlaufLesen(basis)
    const { konflikte, werte } = zusammenfuehren(basis, { ...basis, verlauf: [{ ...s, werte: { hf: '88' } }] }, { ...basis, verlauf: [{ ...s, werte: { hf: '99' } }] })
    expect(konflikte).toHaveLength(1)
    const t = konfliktText(konflikte[0], werte)
    expect([t.titel, t.zettel]).toEqual(['Verlauf der Messwerte', 'verlauf'])
    expect(t.meins).toMatch(/12:00.*88/); expect(t.jetzt).toMatch(/12:00.*99/)
    expect(konfliktText(konflikte[0], {}).jetzt).toBe('gestrichen')
  })
})

it('was nicht mehr ins Protokoll kam: in der Reihenfolge des Bogens, aus Konflikten der eigene Wert', () => {
  const w = massnahmeEintragen({ hf: '90', af: '20' }, { zeit: '12:00', kategorie: 'lagerung', art: 'Beine hoch', grund: 'basis' })
  expect(massnahmenLesen(w)).toHaveLength(1)
  const { konflikte } = zusammenfuehren({}, { hf: '110' }, { hf: '90' })
  const t = verlorenText(['massnahmen', 'hf', 'af', 'unbekanntes_feld'], w, konflikte)
  expect(t.filter((e) => e.name === 'AF' || e.name === 'HF')).toEqual([{ name: 'AF', wert: '20 /Min' }, { name: 'HF', wert: '110 /Min' }])
  expect(t.find((e) => e.name === 'Maßnahmen im Verlauf')!.wert).toContain('Beine hoch')
  expect(t).toHaveLength(3)
})
