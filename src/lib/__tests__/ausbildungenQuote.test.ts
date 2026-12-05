// Prüffälle zu src/lib/ausbildungen/quote.ts: Jahresplan nach Entscheidung 2 des Owners (03.12.2026).
// Gerechnet in Europe/Berlin (Jahr nach Ortszeit). Erfundene Namen.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ERREICHT_AB, jahresQuote, jahresTermine, quoteAusZahlen, type QuoteTermin } from '../ausbildungen/quote'
import type { EintragDaten, LinkDaten } from '../ausbildungen/rueckmeldung'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
let vorher: string | undefined
beforeEach(() => { vorher = env.TZ; env.TZ = 'Europe/Berlin' })
afterEach(() => { if (vorher === undefined) delete env.TZ; else env.TZ = vorher })

const NAMEN: Record<string, string> = { lena: 'Lena Berger', max: 'Max Mustermann', erika: 'Erika Muster' }
const nameVon = (id: string) => NAMEN[id]
const termin = (id: string, monat: number, tag = 10, teil: Partial<QuoteTermin> = {}): QuoteTermin =>
  ({ id, start_datetime: `2026-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')} 17:00:00.000Z`, status: 'geplant', ...teil })
let n = 0
const eintrag = (terminId: string, person: string, anwesenheit = '', teil: Partial<EintragDaten> = {}): EintragDaten =>
  ({ id: `e${++n}`, termin_id: terminId, teilnehmer_id: person, status: 'zugesagt', anwesenheit_status: anwesenheit, ...teil })
const DEZ = Date.parse('2026-12-03T12:00:00Z')

describe('quoteAusZahlen', () => {
  it('da / (da + fehlend), erreicht ab 80 % genau gerechnet', () => {
    expect(ERREICHT_AB).toBe(80)
    expect(quoteAusZahlen(4, 1)).toEqual({ prozent: 80, erreicht: true })
    expect(quoteAusZahlen(3, 1)).toEqual({ prozent: 75, erreicht: false })
    expect(quoteAusZahlen(7, 2)).toEqual({ prozent: 78, erreicht: false })
    expect(quoteAusZahlen(6, 0)).toEqual({ prozent: 100, erreicht: true })
    expect(quoteAusZahlen(0, 3)).toEqual({ prozent: 0, erreicht: false })
  })
  it('79,5 % zeigt nie 80 %', () => {
    expect(quoteAusZahlen(159, 41)).toEqual({ prozent: 79, erreicht: false })
    expect(quoteAusZahlen(199, 1)).toEqual({ prozent: 100, erreicht: true })
  })
  it('ohne gezählten Termin keine Quote und kein „Nicht erreicht“', () => {
    expect(quoteAusZahlen(0, 0)).toEqual({ prozent: null, erreicht: false })
  })
})

describe('jahresTermine', () => {
  it('nur Termine, die im Jahr (Ortszeit) beginnen, nach Beginn sortiert', () => {
    const t = [
      termin('b', 3), termin('a', 1),
      { id: 'silvester', start_datetime: '2026-12-31 23:30:00.000Z' },
      { id: 'vorjahr', start_datetime: '2025-12-31 22:30:00.000Z' },
      { id: 'ohne', start_datetime: '' },
    ]
    expect(jahresTermine(t, 2026).map(x => x.id)).toEqual(['a', 'b'])
    expect(jahresTermine(t, 2027).map(x => x.id)).toEqual(['silvester'])
    expect(jahresTermine(t, 2025).map(x => x.id)).toEqual(['vorjahr'])
  })
})

describe('jahresQuote: Fälle der Durchsicht', () => {
  it('zwei Lehrgänge mit je 6 Terminen: Lena war bei allen 6 ihres Lehrgangs, also 100 % und erreicht', () => {
    const a = [1, 2, 3, 4, 5, 6].map(m => termin(`A${m}`, m))
    const b = [1, 2, 3, 4, 5, 6].map(m => termin(`B${m}`, m, 20))
    const eintraege = [
      ...a.map(t => eintrag(t.id, 'lena', 'da')),
      ...b.slice(0, 4).map(t => eintrag(t.id, 'max', 'da')),
      eintrag('B5', 'max', 'fehlend'), eintrag('B6', 'max', 'krank'),
    ]
    const q = jahresQuote({ termine: [...a, ...b], eintraege, links: [], nameVon, jetzt: DEZ })
    expect(q.jahr).toBe(2026)
    expect(q.termine).toHaveLength(12)
    expect(q.personen.map(p => p.personId)).toEqual(['lena', 'max'])
    expect(q.personen[0]).toMatchObject({ da: 6, fehlend: 0, basis: 6, prozent: 100, erreicht: true })
    expect(q.personen[1]).toMatchObject({ da: 4, fehlend: 1, krank: 1, basis: 5, prozent: 80, erreicht: true })
    expect(q.personen[0].zellen.filter(z => z.art === 'nicht_eingetragen')).toHaveLength(6)
  })

  it('im März: 10 geplante, 2 vergangene (beide da) → 100 %, die künftigen zählen nicht', () => {
    const termine = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(m => termin(`T${m}`, m, 5))
    const eintraege = termine.map((t, i) => eintrag(t.id, 'lena', i < 2 ? 'da' : ''))
    const q = jahresQuote({ termine, eintraege, links: [], nameVon, jetzt: Date.parse('2026-03-15T12:00:00Z') })
    const lena = q.personen[0]
    expect(lena).toMatchObject({ da: 2, basis: 2, prozent: 100, erreicht: true, offen: 1 })
    expect(lena.zellen.map(z => z.art)).toEqual(['zaehlt', 'zaehlt', 'zaehlt', ...Array(7).fill('noch_nicht')])
  })

  it('abgesagte Termine zählen nicht, auch nicht mit eingetragenem „fehlend“', () => {
    const termine = [termin('T1', 1), termin('T2', 2, 10, { status: 'abgesagt' })]
    const q = jahresQuote({ termine, eintraege: [eintrag('T1', 'lena', 'da'), eintrag('T2', 'lena', 'fehlend')], links: [], nameVon, jetzt: DEZ })
    expect(q.personen[0]).toMatchObject({ da: 1, fehlend: 0, prozent: 100, erreicht: true })
    expect(q.personen[0].zellen.map(z => z.art)).toEqual(['zaehlt', 'abgesagt'])
    expect(q.personen[0].zellen[1].anwesenheit).toBe('fehlend')
  })

  it('krank und entschuldigt (auch abgeleitet aus einer Absage über den Link) fallen aus der Rechnung; ohne Eintrag offen', () => {
    const termine = [1, 2, 3, 4, 5].map(m => termin(`T${m}`, m))
    const eintraege = [
      eintrag('T1', 'lena', 'da'), eintrag('T2', 'lena', 'krank'), eintrag('T3', 'lena', 'entschuldigt'),
      eintrag('T4', 'lena', '', { status: 'eingeladen' }), eintrag('T5', 'lena', ''),
    ]
    const links: LinkDaten[] = [{ id: 'l1', termin_id: 'T4', name: 'Lena Berger', status: 'absagen', created: '2026-04-01 10:00:00.000Z' }]
    const q = jahresQuote({ termine, eintraege, links, nameVon, jetzt: DEZ })
    expect(q.personen[0]).toMatchObject({ da: 1, krank: 1, entschuldigt: 2, offen: 1, fehlend: 0, basis: 1, prozent: 100, erreicht: true })
    expect(q.personen[0].zellen[3]).toMatchObject({ anwesenheit: 'entschuldigt', anwesenheitQuelle: 'abgeleitet', zusage: 'abgesagt' })
  })

  it('nur „fehlend“ senkt die Quote', () => {
    const termine = [1, 2, 3, 4].map(m => termin(`T${m}`, m))
    const eintraege = [eintrag('T1', 'max', 'da'), eintrag('T2', 'max', 'da'), eintrag('T3', 'max', 'fehlend'), eintrag('T4', 'max', 'krank')]
    expect(jahresQuote({ termine, eintraege, links: [], nameVon, jetzt: DEZ }).personen[0]).toMatchObject({ prozent: 67, erreicht: false, basis: 3 })
  })

  it('über eine zugeordnete Link-Rückmeldung eingetragen zählt mit (Anwesenheit an der Antwort)', () => {
    const termine = [termin('T1', 1), termin('T2', 2)]
    const links: LinkDaten[] = [
      { id: 'l1', termin_id: 'T1', name: 'Erika M.', status: 'zusagen', teilnehmer_id: 'erika', anwesenheit_status: 'da', created: '2026-01-01 10:00:00.000Z' },
      { id: 'l2', termin_id: 'T2', name: 'Erika Muster', status: 'zusagen', created: '2026-02-01 10:00:00.000Z' },
    ]
    const q = jahresQuote({ termine, eintraege: [], links, nameVon, jetzt: DEZ })
    expect(q.personen.map(p => p.personId)).toEqual(['erika'])
    expect(q.personen[0]).toMatchObject({ da: 1, offen: 0, basis: 1, prozent: 100 })
    // Nur über den Namen (ohne Zuordnung, ohne Eintrag) ist niemand eingetragen
    expect(q.personen[0].zellen.map(z => z.art)).toEqual(['zaehlt', 'nicht_eingetragen'])
  })

  it('ohne gezählten Termin: keine Quote; vorgegebene Personen auch ohne Eintrag', () => {
    const q = jahresQuote({ termine: [termin('T1', 1)], eintraege: [], links: [], nameVon, jetzt: DEZ, personen: ['max', 'max'] })
    expect(q.personen).toHaveLength(1)
    expect(q.personen[0]).toMatchObject({ personId: 'max', prozent: null, erreicht: false, basis: 0 })
    expect(q.personen[0].zellen).toEqual([{ terminId: 'T1', art: 'nicht_eingetragen', eingetragen: false, zusage: null, anwesenheit: '', anwesenheitQuelle: 'keine' }])
  })

  it('Jahr nach Ortszeit: ein Termin am 31.12. um 23:30 UTC gehört in Deutschland zu 2027', () => {
    const termine = [{ id: 'S', start_datetime: '2026-12-31 23:30:00.000Z', status: 'geplant' }]
    const eintraege = [eintrag('S', 'lena', 'da')]
    expect(jahresQuote({ termine, eintraege, links: [], nameVon, jetzt: DEZ }).termine).toHaveLength(0)
    const q27 = jahresQuote({ termine, eintraege, links: [], nameVon, jetzt: Date.parse('2027-01-05T12:00:00Z') })
    expect(q27.jahr).toBe(2027)
    expect(q27.personen[0]).toMatchObject({ da: 1, prozent: 100 })
  })
})
