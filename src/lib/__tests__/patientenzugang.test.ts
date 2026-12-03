// Patientenzugang /p/:code: Rechnung des Servers (pb_hooks/patientenzugang-regeln.js) — Code, Geburtsdatum,
// Ablauf, Sperre, mehrere Protokolle mit demselben Code.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const modul = { exports: {} as Record<string, unknown> }
runInNewContext(readFileSync(new URL('../../../pb_hooks/patientenzugang-regeln.js', import.meta.url), 'utf8'), { module: modul, exports: modul.exports })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Z = modul.exports as any

const JETZT = Date.parse('2026-11-29T12:00:00.000Z')
const vor = (stunden: number) => new Date(JETZT - stunden * 3600000).toISOString()
const satz = (id: string, p: Record<string, unknown>, als: 'objekt' | 'text' | 'doppelt' = 'text') =>
  ({ id, payload: als === 'objekt' ? p : als === 'text' ? JSON.stringify(p) : JSON.stringify(JSON.stringify(p)) })

describe('Patientenzugang: Code und Geburtsdatum', () => {
  it('nimmt nur Ziffern als Code (4 bis 12)', () => {
    expect(['1234', '000000', '123456789012'].map(Z.codeGueltig)).toEqual([true, true, true])
    expect(['123', '1234567890123', '12a4', '12"4', '12%4', ' 1234', '', null, 1234].map(Z.codeGueltig)).toEqual([false, false, false, false, false, false, false, false, false])
  })

  it('vergleicht Geburtsdaten in jeder üblichen Schreibweise', () => {
    expect(Z.gebNorm('1980-02-01')).toBe('1980-02-01')
    expect(Z.gebNorm('01.02.1980')).toBe('1980-02-01')
    expect(Z.gebNorm('1.2.1980')).toBe('1980-02-01')
    expect(Z.gebNorm(' 1 . 2 . 1980 ')).toBe('1980-02-01')
    expect(Z.gebGleich('1.2.1980', '1980-02-01')).toBe(true)
    expect(Z.gebGleich('01.02.1980', '02.01.1980')).toBe(false)
  })

  it('nimmt Unmögliches und Unklares nie als Treffer', () => {
    expect(['31.02.1980', '1980-13-01', '01.02.80', 'gestern', '', null, undefined, '1879-01-01'].map(Z.gebNorm)).toEqual(['', '', '', '', '', '', '', ''])
    expect(Z.gebGleich('', '')).toBe(false)
    expect(Z.gebGleich('31.02.1980', '31.02.1980')).toBe(false)
  })
})

describe('Patientenzugang: Ablauf und Auswahl', () => {
  it('gilt 24 Stunden ab dem Speichern des Codes', () => {
    expect(Z.gueltigBis({ access_code_created: vor(1) })).toBe(JETZT - 3600000 + 24 * 3600000)
    expect(Z.gueltigBis({})).toBe(0)
    expect(Z.gueltigBis({ access_code_created: 'irgendwann' })).toBe(0)
  })

  it('findet nur genau den Code, auch aus Text und doppelt kodiert', () => {
    const k = Z.kandidaten([
      satz('a', { access_code: '1234', access_code_created: vor(2) }, 'objekt'),
      satz('b', { access_code: '1234', access_code_created: vor(30) }),
      satz('c', { access_code: '12345', access_code_created: vor(1) }),
      satz('d', { access_code: '1234', access_code_created: vor(3) }, 'doppelt'),
      { id: 'e', payload: 'kaputt{' },
      satz('f', { notiz: '"access_code":"1234"' }),
    ], '1234', JETZT)
    expect(k.alle.map((x: { id: string }) => x.id)).toEqual(['a', 'b', 'd'])
    expect(k.aktiv.map((x: { id: string }) => x.id)).toEqual(['a', 'd'])
  })
})

describe('Patientenzugang: was der Server herausgibt', () => {
  const mit = (id: string, geb: string, stunden = 1) => ({ id, payload: { access_code: '1234', access_code_created: vor(stunden), gebdatum: geb }, bis: JETZT - stunden * 3600000 + 24 * 3600000 })
  const null0 = () => 0

  it('zeigt ohne Geburtsdatum nichts vom Protokoll und keine Zahlen (wie bei einem unbekannten Code)', () => {
    expect(Z.entscheiden([mit('a', '01.02.1980')], '', null0)).toEqual({ art: 'geburtsdatum' })
    expect(Z.entscheiden([mit('a', '01.02.1980')], '   ', () => 4)).toEqual({ art: 'geburtsdatum' })
  })

  it('prüft mit Geburtsdatum nur Protokolle unter fünf Fehlversuchen, je Protokoll gezählt', () => {
    const zwei = [mit('a', '01.02.1980', 2), mit('b', '03.04.1990', 1)]
    expect(Z.entscheiden(zwei, '1990-04-03', (id: string) => (id === 'a' ? 5 : 1)).erlaubt.map((k: { id: string }) => k.id)).toEqual(['b'])
    expect(Z.entscheiden(zwei, '1990-04-03', () => 5)).toEqual({ art: 'gesperrt' })
  })

  it('findet unter den erlaubten das passende, bei gleichem Datum das zuletzt gespeicherte', () => {
    const zwei = [mit('a', '01.02.1980', 2), mit('b', '03.04.1990', 1), mit('c', '1990-04-03', 5)]
    expect(Z.treffer(zwei, '1990-04-03').id).toBe('b')
    expect(Z.treffer(zwei, '1980-02-01').id).toBe('a')
    expect(Z.treffer(zwei, '1980-02-02')).toBeNull()
  })

  it('zählt die verbleibenden Versuche nach einem Fehlversuch', () => {
    expect(Z.uebrig([mit('a', 'x')], () => 0)).toBe(4)
    expect(Z.uebrig([mit('a', 'x')], () => 4)).toBe(0)
    expect(Z.uebrig([mit('a', 'x'), mit('b', 'y')], (id: string) => (id === 'a' ? 1 : 3))).toBe(1)
  })

  it('ohne eingetragenes Geburtsdatum: das einzige Protokoll öffnet mit dem Code allein (wie bisher)', () => {
    expect(Z.entscheiden([mit('a', '')], '', null0)).toMatchObject({ art: 'ok', treffer: { id: 'a' } })
    expect(Z.entscheiden([mit('a', '  ')], '1980-01-01', () => 9)).toMatchObject({ art: 'ok', treffer: { id: 'a' } })
  })

  it('ein eingetragenes, aber unlesbares Geburtsdatum öffnet nie ohne Eingabe (Durchsicht 29.11.2026)', () => {
    for (const geb of ['0080-02-01', '19800-02-01', '01.02.80', '1.2.80', '1870-02-01', 'unbekannt']) {
      expect(Z.hatGeb({ gebdatum: geb })).toBe(true)
      expect(Z.entscheiden([mit('a', geb)], '', null0)).toEqual({ art: 'geburtsdatum' })
    }
    // zweistelliges Jahr passt über Tag, Monat und die letzten zwei Stellen
    expect(Z.gebGleich('01.02.80', '1980-02-01')).toBe(true)
    expect(Z.gebGleich('1.2.80', '01.02.1980')).toBe(true)
    expect(Z.gebGleich('01.02.80', '1981-02-01')).toBe(false)
    expect(Z.gebGleich('0080-02-01', '1980-02-01')).toBe(false)
    expect(Z.gebNorm('1980-02-01T00:00:00.000Z')).toBe('1980-02-01')
  })

  it('teilen sich zwei Protokolle einen Code, öffnet ohne Eingabe keines', () => {
    expect(Z.entscheiden([mit('a', ''), mit('b', '03.04.1990')], '', null0)).toEqual({ art: 'geburtsdatum' })
    expect(Z.entscheiden([mit('a', ''), mit('b', '')], '', null0)).toEqual({ art: 'geburtsdatum' })
  })

  it('Zeitpunkt für Filter auf created', () => {
    expect(Z.pbZeit(Date.parse('2026-11-29T09:57:33.000Z'))).toBe('2026-11-29 09:57:33.000Z')
  })

  it('Bremse je Absender wie die öffentlichen Formulare (30 in 10 Minuten)', () => {
    expect(Z.GRENZEN).toEqual({ pz_ip: { fensterMs: 600000, max: 30 }, pz_blk: { fensterMs: 600000, max: 120 } })
  })
})

describe('Patientenzugang: die App liest die Antworten', async () => {
  const { zugangLesen } = await import('../patientenzugang')
  it('erkennt einen Server ohne die Route nur an 404 ohne grund', () => {
    expect(zugangLesen(404, { message: 'The requested resource wasn\'t found.' })).toEqual({ art: 'alter_server' })
    expect(zugangLesen(404, { status: 404, grund: 'nicht_gefunden' })).toEqual({ art: 'nicht_gefunden' })
    expect(zugangLesen(500, {})).toEqual({ art: 'fehler' })
  })
  it('liest alle Gründe', () => {
    expect(zugangLesen(200, { grund: 'geburtsdatum' })).toEqual({ art: 'geburtsdatum' })
    expect(zugangLesen(403, { grund: 'falsch', versuche: 2 })).toEqual({ art: 'falsch', versuche: 2 })
    expect(zugangLesen(423, { grund: 'gesperrt' })).toEqual({ art: 'gesperrt' })
    expect(zugangLesen(410, { grund: 'abgelaufen' })).toEqual({ art: 'abgelaufen' })
    expect(zugangLesen(429, { grund: 'zu_viele', sekunden: 30 })).toEqual({ art: 'zu_viele', sekunden: 30 })
    expect(zugangLesen(400, { grund: 'anfrage' })).toEqual({ art: 'fehler' })
  })
  it('öffnet nur mit vollständigem Satz', () => {
    const d = { id: 'p1', created: 'c', organization_id: 'o1', absender_status: '', payload: { name: 'Mustermann' } }
    expect(zugangLesen(200, { grund: 'ok', gueltig_bis: 'g', datensatz: d })).toEqual({ art: 'ok', gueltigBis: 'g', datensatz: d })
    expect(zugangLesen(200, { grund: 'ok', datensatz: { ...d, payload: 'text' } })).toEqual({ art: 'fehler' })
    expect(zugangLesen(200, { grund: 'ok', datensatz: { ...d, id: '' } })).toEqual({ art: 'fehler' })
    expect(zugangLesen(200, { grund: 'ok' })).toEqual({ art: 'fehler' })
  })
})
