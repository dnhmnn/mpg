// Neue Organisation trotz unbekannter Werte des alten Auswahlfelds license_type (Owner, 29.11.2026)
import { describe, expect, it } from 'vitest'
import { lizenzKandidaten, nurAmFeld } from '../lizenzTyp'

describe('Lizenztyp beim Anlegen einer Organisation', () => {
  it('nimmt zuerst den Wert der bestehenden Organisationen, den häufigsten zuerst', () => {
    expect(lizenzKandidaten(['basic', 'professional', 'basic', '', null, undefined, 3])).toEqual(['basic', 'professional', 'enterprise', 'trial', 'standard', undefined])
  })
  it('ohne bestehende: die früheren Werte, zuletzt ohne das Feld', () => {
    expect(lizenzKandidaten([])).toEqual(['professional', 'basic', 'enterprise', 'trial', 'standard', undefined])
  })
  it('nimmt eigene Werte des Servers mit', () => {
    expect(lizenzKandidaten(['gold'])).toEqual(['gold', 'professional', 'basic', 'enterprise', 'trial', 'standard', undefined])
  })
  it('probiert nur weiter, wenn allein dieses Feld abgelehnt wird', () => {
    const am = (data: Record<string, unknown>, status = 400) => ({ status, response: { data } })
    expect(nurAmFeld(am({ license_type: { code: 'validation_invalid_value' } }), 'license_type')).toBe(true)
    expect(nurAmFeld(am({ license_type: { code: 'validation_required' } }), 'license_type')).toBe(true)
    expect(nurAmFeld(am({ license_type: { code: 'x' }, org_code: { code: 'validation_not_unique' } }), 'license_type')).toBe(false)
    expect(nurAmFeld(am({ org_code: { code: 'validation_not_unique' } }), 'license_type')).toBe(false)
    expect(nurAmFeld(am({ license_type: { code: 'x' } }, 403), 'license_type')).toBe(false)
    expect(nurAmFeld({ status: 0 }, 'license_type')).toBe(false)
    expect(nurAmFeld(null, 'license_type')).toBe(false)
  })
})
