// Nachtragen im Sanitätsdienst (Owner, 25.12.2026): zusammenführen statt überschreiben, was für wen feststeht, und der
// Gleichlauf mit pb_hooks/formular-regeln.js (Server) samt dem Hook, der ihn benutzt.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { festFuer, mehrereSchreiben, standUebernehmen, zuletztVon } from '../../pages/public/doku/nachtrag'
import { POSTEN } from '../../pages/public/doku/besatzung'
import * as A from '../formular/absender'

const modul = { exports: {} as Record<string, unknown> }
runInNewContext(readFileSync(new URL('../../../pb_hooks/formular-regeln.js', import.meta.url), 'utf8'), { module: modul, exports: modul.exports })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const R = modul.exports as any
const HOOK = readFileSync(new URL('../../../pb_hooks/formular.pb.js', import.meta.url), 'utf8')

const JETZT = Date.parse('2026-12-25T12:00:00Z')
const frist = '2026-12-26T10:00:00.000Z'
const bestaetigt = { id: 'lena', name: 'Lena Berger', status: 'bestaetigt' }
const p = {
  name: 'Mustermann', einsatz_nr: 'S 1', unterschrift: 'Lena Berger', signature: 'data:x', hf: '80', frist, absender: bestaetigt,
  mannschaft: { tf: { id: 'tom', name: 'Tom Beispiel' }, m1: null, m2: null, m3: null }, mannschaft_tf: 'Tom Beispiel', mannschaft_1: '',
  sanitaetsdienst: { schreiber: ['lena', 'kim'] }, aenderungen: [{ am: 'A', id: 'lena', name: 'Lena Berger' }],
}

describe('zusammenführen', () => {
  const server = { ...p, af: '14', aenderungen: [...p.aenderungen, { am: 'B', id: 'kim', name: 'Kim Muster' }], frist: 'neu' }
  it('beides bleibt; was nur der Server setzt, kommt von ihm', () => {
    const r = standUebernehmen(p, { ...p, spo2: '97' }, server)
    expect(r.konflikte).toEqual([])
    expect(r.werte).toMatchObject({ hf: '80', af: '14', spo2: '97', frist: 'neu', aenderungen: server.aenderungen, sanitaetsdienst: p.sanitaetsdienst, absender: bestaetigt })
    expect(A.standVon(r.werte)).toBe('B|kim')
    expect(zuletztVon(server)).toBe('Kim Muster')
  })
  it('dieselbe Angabe verschieden: Der Wert des Servers steht, der eigene ist der Konflikt', () => {
    const r = standUebernehmen(p, { ...p, hf: '95' }, { ...server, hf: '110' })
    expect(r.werte.hf).toBe('110')
    expect(r.konflikte).toMatchObject([{ art: 'felder', felder: ['hf'], meins: { hf: '95' } }])
  })
  it('wer abgeschlossen hat, ändert weiter Einsatznummer und Unterschrift', () => {
    expect(standUebernehmen(p, { ...p, einsatz_nr: 'S 2', signature: 'data:y' }, server).werte).toMatchObject({ einsatz_nr: 'S 2', signature: 'data:y' })
  })
  it('nur Protokolle aus dem Sanitätsdienst', () => {
    expect([mehrereSchreiben(p), mehrereSchreiben({ hf: '80' }), mehrereSchreiben({ sanitaetsdienst: {} })]).toEqual([true, false, false])
  })
})

describe('was feststeht', () => {
  it('nur für Mitschreibende: Einsatznummer, Name, Besatzung', () => {
    expect(festFuer(p, 'kim')).toEqual({ einsatz_nr: 'S 1', unterschrift: 'Lena Berger', besatzung: 'Tom Beispiel' })
    for (const u of ['lena', 'tom', 'fremd', '']) expect(festFuer(p, u)).toEqual({})
  })
  it('am Server dasselbe, dazu Code der Klinik und Nachbearbeitung', () => {
    expect(R.NACHTRAG_FEST).toEqual(expect.arrayContaining(['mannschaft', 'einsatz_nr', ...POSTEN.map((x) => x.feld), 'access_code', 'access_code_created', 'tf_reopen']))
    expect(HOOK).toContain('nachtrag ? R.NACHTRAG_FEST : []')
  })
})

describe('Gleichlauf mit dem Server', () => {
  const org = 'o1'
  const u = (id: string, x = {}) => ({ id, sammlung: 'users', role: 'user', organization_id: org, name: id, email: 'x@beispiel.test', verified: true, disabled: false, expires_at: '', permissions: {}, temp_permissions: {}, supervisor: false, ...x })
  it('hat mitgeschrieben, nur mitgeschrieben, Fassung', () => {
    for (const w of [p, { ...p, sanitaetsdienst: null }, { ...p, sanitaetsdienst: { schreiber: 'kim' } }, { ...p, aenderungen: [] }, {}]) {
      for (const id of ['lena', 'kim', 'tom', 'fremd', '']) {
        expect(R.hatMitgeschrieben(w, id), id).toBe(A.hatMitgeschrieben(w, id))
        expect(R.nurMitgeschrieben(w, (w as typeof p).absender ?? null, u(id), org, JETZT), id).toBe(A.nurMitgeschrieben(w, id))
      }
      expect(R.standVon(w)).toBe(A.standVon(w))
    }
  })
  it('Berechtigte in Patienten sind nie „nur“ mitgeschrieben', () => {
    for (const x of [{ role: 'admin' }, { supervisor: true }, { permissions: { patienten: true } }]) expect(R.nurMitgeschrieben(p, bestaetigt, u('kim', x), org, JETZT)).toBe(false)
  })
  it('nachtragen: offen, in der Frist, unterschrieben', () => {
    expect(R.nachtragenOffen('offen', p, JETZT)).toBe(true)
    expect(R.nachtragenOffen('freigegeben', p, JETZT)).toBe(false)
    expect(R.nachtragenOffen('archiviert', p, JETZT)).toBe(false)
    expect(R.nachtragenOffen('offen', { ...p, frist: '2026-12-25T11:59:59Z' }, JETZT)).toBe(false)
    expect(R.nachtragenOffen('offen', { ...p, frist: '' }, JETZT)).toBe(false)
    expect(R.nachtragenOffen('offen', { ...p, absender: { ...bestaetigt, status: 'ohne_unterschrift' } }, JETZT)).toBe(false)
    expect(R.nachtragenOffen('offen', { ...p, absender: null }, JETZT)).toBe(false)
  })
})
