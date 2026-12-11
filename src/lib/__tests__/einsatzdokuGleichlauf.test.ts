// Gleichlauf der Einsatzdokumentation: Die Prüfungen des Hooks (pb_hooks/einsatzdoku-regeln.js) und der App
// (src/lib/einsatzdoku/*.ts) rechnen gleich. Grenzen, Längen und Listen werden aus beiden Dateien gelesen und
// verglichen, dann laufen dieselben Fälle (einsatzdokuFaelle.ts) durch beide Zwillinge, in drei Zeitzonen.
// Schlägt der Test an, wurde nur eine Seite geändert: beide gleich ziehen.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { APP, faelleJeFunktion, gleichlaufFaelle } from './einsatzdokuFaelle'
import {
  ANWESENHEIT_STATUS, FAHRT_ARTEN, FAHRZEUG_ARTEN, FAHRZEUG_QUELLEN, FUNKTIONEN, GRENZEN, HERKUNFT, LAENGEN, MANGEL_SCHWERE, MANGEL_STATUS, MODI, OHNE_FAHRZEUG,
  QUELLEN,
} from '../einsatzdoku/typen'
import { ALARM_ADRESSE, FE2_PARAMETER } from '../einsatzdoku/alarm'
import { ALARMTEXT_MAX, STICHWORT_WOERTER } from '../einsatzdoku/alarmtext'
import { ANWESENHEIT_PRUEF_FELDER, ANWESENHEIT_SERVER_FELDER, WERTE_FELDER } from '../einsatzdoku/anwesenheit'
import { BERICHT_TEXTE, BERICHT_ZEILEN, BERICHT_ZEITEN } from '../einsatzdoku/bericht'
import { ROUTE_MAX, ROUTE_TAGE } from '../einsatzdoku/einsatz'
import { FAHRZEUG_FELDER } from '../einsatzdoku/fahrzeuge'
import { FAHRT_FELDER, FAHRT_PERSON_FELDER } from '../einsatzdoku/kilometer'

const QUELLE = readFileSync(new URL('../../../pb_hooks/einsatzdoku-regeln.js', import.meta.url), 'utf8')

function laden() {
  const modul = { exports: {} as Record<string, unknown> }
  runInNewContext(QUELLE, { module: modul, exports: modul.exports })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return modul.exports as any
}
const R = laden()
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
/** Kopie über JSON: Werte aus dem anderen Kontext (Objekte, Listen) vergleichbar machen, NaN bleibt NaN */
const kopie = (x: unknown): unknown => (x === undefined ? undefined : JSON.parse(JSON.stringify(x, (_k, v) => (typeof v === 'number' && Number.isNaN(v) ? '__NaN__' : v))))

describe('Einsatzdokumentation: Grenzen und Listen in App und Hook gleich', () => {
  it('Grenzen und Längen', () => {
    expect(kopie(R.GRENZEN)).toEqual({ ...GRENZEN })
    expect(kopie(R.LAENGEN)).toEqual({ ...LAENGEN })
    expect(R.ALARMTEXT_MAX).toBe(ALARMTEXT_MAX)
    expect(R.STICHWORT_WOERTER).toBe(STICHWORT_WOERTER)
    expect(kopie(R.ROUTE_TAGE)).toEqual({ ...ROUTE_TAGE })
    expect(R.ROUTE_MAX).toBe(ROUTE_MAX)
  })

  it('Auswahllisten (wie im Einrichtungsskript)', () => {
    expect(kopie(R.FUNKTIONEN)).toEqual(FUNKTIONEN.map(f => ({ id: f.id, ebene: f.ebene })))
    expect(kopie(R.OHNE_FAHRZEUG)).toEqual(OHNE_FAHRZEUG.map(x => x.id))
    expect(kopie(R.ANWESENHEIT_STATUS)).toEqual(ANWESENHEIT_STATUS.map(x => x.id))
    expect(kopie(R.QUELLEN)).toEqual(QUELLEN)
    expect(kopie(R.HERKUNFT)).toEqual(HERKUNFT)
    expect(kopie(R.FAHRT_ARTEN)).toEqual(FAHRT_ARTEN.map(x => x.id))
    expect(kopie(R.FAHRZEUG_ARTEN)).toEqual(FAHRZEUG_ARTEN.map(x => x.id))
    expect(kopie(R.MANGEL_SCHWERE)).toEqual(MANGEL_SCHWERE.map(x => x.id))
    expect(kopie(R.MANGEL_STATUS)).toEqual(MANGEL_STATUS.map(x => x.id))
    expect(kopie(R.MODI)).toEqual(MODI)
    expect(kopie(R.FAHRZEUG_QUELLEN)).toEqual(FAHRZEUG_QUELLEN)
    expect(kopie(R.FE2_PARAMETER)).toEqual(FE2_PARAMETER)
    expect(kopie(R.ALARM_ADRESSE)).toEqual(ALARM_ADRESSE)
  })

  it('Feldlisten', () => {
    expect(kopie(R.WERTE_FELDER)).toEqual([...WERTE_FELDER])
    expect(kopie(R.ANWESENHEIT_SERVER_FELDER)).toEqual([...ANWESENHEIT_SERVER_FELDER])
    expect(kopie(R.ANWESENHEIT_PRUEF_FELDER)).toEqual([...ANWESENHEIT_PRUEF_FELDER])
    expect(kopie(R.FAHRT_FELDER)).toEqual([...FAHRT_FELDER])
    expect(kopie(R.FAHRT_PERSON_FELDER)).toEqual([...FAHRT_PERSON_FELDER])
    expect(kopie(R.FAHRZEUG_FELDER)).toEqual([...FAHRZEUG_FELDER])
    expect(kopie(R.BERICHT_ZEILEN)).toEqual(BERICHT_ZEILEN)
    expect(kopie(R.BERICHT_TEXTE)).toEqual(BERICHT_TEXTE)
    expect(kopie(R.BERICHT_ZEITEN)).toEqual([...BERICHT_ZEITEN])
  })

  it('jede Funktion des Hooks hat ihren Zwilling in der App und umgekehrt', () => {
    const imHook = Object.keys(R).filter(k => typeof R[k] === 'function').sort()
    expect(imHook).toEqual(Object.keys(APP).sort())
  })

  it('die Datei hält die Regeln für die JSVM ein (kein Spread, kein ?., kein ??, kein Map/Set, kein Intl, kein \\p, kein Lookbehind)', () => {
    const code = QUELLE.replace(/\/\/[^\n]*/g, '').replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    expect(code).not.toMatch(/\.\.\.[A-Za-z_[{(]/)
    expect(code).not.toMatch(/\?\.|\?\?/)
    expect(code).not.toMatch(/new (Map|Set)\b|\bIntl\b|\\p\{|\(\?<[=!]/)
    expect(code).not.toMatch(/function [A-Za-z_]+\([^)]*=[^)]*\)/)
  })
})

const faelle = gleichlaufFaelle()

describe('Einsatzdokumentation: die Fälle decken jede Funktion ab', () => {
  it('jede Funktion hat Fälle', () => {
    const z = faelleJeFunktion(faelle)
    expect(Object.keys(APP).filter(n => !z[n])).toEqual([])
    expect(faelle.length).toBeGreaterThan(3000)
  })
})

for (const zone of ['Europe/Berlin', 'UTC', 'America/New_York']) {
  describe(`Einsatzdokumentation: App und Hook rechnen gleich (${zone})`, () => {
    const vorher = env.TZ
    env.TZ = zone
    const abweichend: { i: number; name: string; app: unknown; hook: unknown }[] = []
    const fehlerArt: string[] = []
    try {
      faelle.forEach(([name, args], i) => {
        const a = APP[name](...(kopie(args) as unknown[]))
        const h = R[name](...(kopie(args) as unknown[]))
        const x = kopie(a), y = kopie(h)
        if (JSON.stringify(x) !== JSON.stringify(sortiert(y, x))) abweichend.push({ i, name, app: x, hook: y })
      })
    } catch (err) {
      fehlerArt.push(String(err))
    } finally {
      if (vorher === undefined) delete env.TZ
      else env.TZ = vorher
    }

    it('kein Fehler beim Rechnen', () => {
      expect(fehlerArt).toEqual([])
    })

    it(`${faelle.length} Fälle ohne Abweichung`, () => {
      expect(abweichend.slice(0, 5)).toEqual([])
    })
  })
}

/** Schlüssel von y in der Reihenfolge von x (die Zwillinge bauen Objekte verschieden auf; Werte zählen) */
function sortiert(y: unknown, x: unknown): unknown {
  if (Array.isArray(y)) return y.map((v, i) => sortiert(v, Array.isArray(x) ? x[i] : undefined))
  if (!y || typeof y !== 'object') return y
  const aus: Record<string, unknown> = {}
  const yo = y as Record<string, unknown>
  const xo = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  for (const k of Object.keys(xo)) if (k in yo) aus[k] = sortiert(yo[k], xo[k])
  for (const k of Object.keys(yo)) if (!(k in aus)) aus[k] = sortiert(yo[k], undefined)
  return aus
}
