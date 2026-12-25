// Medikation als Text (neue Patientendoku) oder Liste (Bogen, Verwaltung): Sie darf nirgends fehlen.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { seite2 } from '../aelrdSeite2'
import { medikationText, medikationZeilen } from '../medikation'
import AelrdProtokollView from '../../components/AelrdProtokollView'

const TEXT = '09:25 Paracetamol 1 g i.v.'
const LISTE = [{ zeit: '09:25', wirkstoff: 'Paracetamol', dosis: '1 g', applikation: 'i.v.' }]
const kopf = { organisation: 'Feuerwehr Musterstadt' } as never

describe('Medikation in jeder Form', () => {
  it('steht auf dem Ausdruck, als Text und als Liste', () => {
    for (const medikation of [TEXT, LISTE]) expect(seite2({ medikation }, kopf)).toContain('Paracetamol')
    expect(seite2({ medikation: `${TEXT}\n09:40 NaCl 500 ml` }, kopf)).toContain('NaCl')
    expect(seite2({ medikation: '<b>x</b>' }, kopf)).not.toContain('<b>x</b>')
  })

  it('steht in der Ansicht, „Keine Medikation dokumentiert“ nur, wenn wirklich nichts dasteht', () => {
    const ansicht = (payload: Record<string, unknown>) => renderToStaticMarkup(createElement(AelrdProtokollView, { payload }))
    for (const medikation of [TEXT, LISTE]) {
      expect(ansicht({ medikation })).toContain('Paracetamol')
      expect(ansicht({ medikation })).not.toContain('Keine Medikation dokumentiert')
    }
    for (const medikation of [undefined, '', '  ', []]) expect(ansicht({ medikation })).toContain('Keine Medikation dokumentiert')
  })

  it('Lesen verliert nichts und zerlegt nichts', () => {
    expect(medikationZeilen(TEXT)).toEqual([{ wirkstoff: TEXT }])
    expect(medikationZeilen(LISTE)).toEqual(LISTE)
    expect(medikationZeilen(['ASS 250 mg', null, ''])).toEqual([{ wirkstoff: 'ASS 250 mg' }])
    expect(medikationZeilen(undefined)).toEqual([])
    expect(medikationText(LISTE)).toBe(TEXT)
    expect(medikationText(TEXT)).toBe(TEXT)
    expect(medikationText(null)).toBe('')
  })

  it('keine Stelle liest die Medikation mehr an diesem Weg vorbei', () => {
    for (const d of ['lib/aelrdSeite2.ts', 'components/AelrdProtokollView.tsx', 'pages/patienten/AelrdFormular.tsx']) {
      expect(readFileSync(new URL(`../../${d}`, import.meta.url), 'utf8'), d).not.toMatch(/Array\.isArray\([a-z]+\.medikation\)/)
    }
  })
})
