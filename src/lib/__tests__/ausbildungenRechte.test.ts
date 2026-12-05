// Prüffälle zu src/lib/ausbildungen/rechte.ts (Durchsicht 03.12.2026: „Keine Rechteprüfung: Jede
// angemeldete Person, auch Teilnehmende, öffnet die Verwaltung und kann alles ändern“).
import { describe, expect, it } from 'vitest'
import { darfAusbildungenVerwalten, dozentenAuswahl, kontoGesperrt } from '../ausbildungen/rechte'
import { ROLES } from '../apps'
import type { User } from '../../types'

const JETZT = Date.UTC(2026, 11, 3, 12)
const u = (teil: Partial<User>): User => ({ id: 'u1', email: 'lena@example.org', ...teil })

describe('darfAusbildungenVerwalten', () => {
  it('Leitung und Supervisor immer, auch ohne gespeichertes Häkchen', () => {
    expect(darfAusbildungenVerwalten(u({ role: 'admin', permissions: {} }), JETZT)).toBe(true)
    expect(darfAusbildungenVerwalten(u({ role: 'admin', permissions: ROLES.admin.permissions }), JETZT)).toBe(true)
    expect(darfAusbildungenVerwalten(u({ supervisor: true }), JETZT)).toBe(true)
  })
  it('mit „Ausbildungen“ (dauerhaft)', () => {
    expect(darfAusbildungenVerwalten(u({ role: 'ausbildung', permissions: ROLES.ausbildung.permissions }), JETZT)).toBe(true)
    expect(darfAusbildungenVerwalten(u({ role: 'benutzer', permissions: { dashboard: true, ausbildungen_manage: true } }), JETZT)).toBe(true)
  })
  it('befristet: nur solange die Frist läuft (beide Schreibweisen)', () => {
    const bis = (t: string) => u({ role: 'benutzer', permissions: { dashboard: true }, temp_permissions: { ausbildungen_manage: { until: t } } })
    expect(darfAusbildungenVerwalten(bis('2026-12-10 07:00:00.000Z'), JETZT)).toBe(true)
    expect(darfAusbildungenVerwalten(bis('2026-12-10T07:00:00.000Z'), JETZT)).toBe(true)
    expect(darfAusbildungenVerwalten(bis('2026-12-01 07:00:00.000Z'), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(bis('kaputt'), JETZT)).toBe(false)
  })
  it('ohne das Recht nicht: Einsatzkraft, Führung, Lager, Rolle „ausbildung“ ohne gespeicherte Rechte', () => {
    expect(darfAusbildungenVerwalten(u({ role: 'benutzer', permissions: ROLES.benutzer.permissions }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'fuehrung', permissions: ROLES.fuehrung.permissions }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'lager', permissions: ROLES.lager.permissions }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'ausbildung', permissions: {} }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({}), JETZT)).toBe(false)
  })
  it('Teilnehmende nie, auch nicht mit eingeschleustem Häkchen oder Befristung', () => {
    expect(darfAusbildungenVerwalten(u({ role: 'teilnehmer', permissions: { lernbar: true } }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'teilnehmer', permissions: { lernbar: true, ausbildungen_manage: true } }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'teilnehmer', temp_permissions: { ausbildungen_manage: { until: '2027-01-01 00:00:00.000Z' } } }), JETZT)).toBe(false)
  })
  it('gesperrte oder abgelaufene Konten nie, auch nicht Leitung oder Supervisor', () => {
    expect(darfAusbildungenVerwalten(u({ role: 'admin', disabled: true }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ supervisor: true, disabled: true }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'admin', expires_at: '2026-12-01 00:00:00.000Z' }), JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(u({ role: 'admin', expires_at: '2026-12-31 00:00:00.000Z' }), JETZT)).toBe(true)
    expect(darfAusbildungenVerwalten(u({ role: 'admin', expires_at: '' }), JETZT)).toBe(true)
  })
  it('ohne Konto nie', () => {
    expect(darfAusbildungenVerwalten(null, JETZT)).toBe(false)
    expect(darfAusbildungenVerwalten(undefined, JETZT)).toBe(false)
  })
})

describe('kontoGesperrt', () => {
  it('gesperrt, abgelaufen, offen', () => {
    expect(kontoGesperrt({ disabled: true }, JETZT)).toBe(true)
    expect(kontoGesperrt({ expires_at: '2026-12-03 12:00:00.000Z' }, JETZT)).toBe(true)
    expect(kontoGesperrt({ expires_at: '2026-12-03 12:00:01.000Z' }, JETZT)).toBe(false)
    expect(kontoGesperrt({ expires_at: 'kaputt' }, JETZT)).toBe(false)
    expect(kontoGesperrt({}, JETZT)).toBe(false)
    expect(kontoGesperrt(null, JETZT)).toBe(true)
  })
})

describe('dozentenAuswahl', () => {
  it('nur wer verwalten darf, aus der eigenen Organisation, nach Namen', () => {
    const konten = [
      { id: 'a', name: 'Max Mustermann', organization_id: 'org1', role: 'ausbildung', permissions: { ausbildungen_manage: true } },
      { id: 'b', name: 'Lena Berger', organization_id: 'org1', role: 'admin' },
      { id: 'c', name: 'Tim Teilnehmer', organization_id: 'org1', role: 'teilnehmer', permissions: { lernbar: true } },
      { id: 'd', name: 'Erika Einsatz', organization_id: 'org1', role: 'benutzer', permissions: { dashboard: true } },
      { id: 'e', name: 'Gesa Gesperrt', organization_id: 'org1', role: 'admin', disabled: true },
      { id: 'f', name: 'Fremd Leitung', organization_id: 'org2', role: 'admin' },
    ]
    expect(dozentenAuswahl(konten, 'org1', JETZT).map(k => k.id)).toEqual(['b', 'a'])
    expect(dozentenAuswahl(konten, null, JETZT).map(k => k.id)).toEqual(['f', 'b', 'a'])
  })
})
