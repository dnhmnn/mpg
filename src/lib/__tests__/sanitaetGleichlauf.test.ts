// @vitest-environment node
// Gleichlauf des Sanitätsdienstes: pb_hooks/sanitaet-regeln.js entsteht aus denselben Quellen wie die App
// (npm run sanitaet-regeln). Hier wird sie nachgebaut und verglichen, und zufällige Lagen laufen durch beide.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { bauen } from '../../../scripts/sanitaet-regeln-bauen.mjs'
import * as APP from '../sanitaet/server'
import { rechne, sanitaetFaelle } from './sanitaetFaelle'

const DATEI = readFileSync(new URL('../../../pb_hooks/sanitaet-regeln.js', import.meta.url), 'utf8')

function laden(): Record<string, unknown> {
  const modul = { exports: {} as Record<string, unknown> }
  // Leerer Kontext wie die JSVM: ohne process, window, console, Intl
  runInNewContext('var Intl = undefined;\n' + DATEI, { module: modul, exports: modul.exports })
  return modul.exports
}

describe('Sanitätsdienst: App und Server rechnen gleich', () => {
  it('die Datei des Servers ist aktuell (sonst: npm run sanitaet-regeln)', async () => {
    expect(DATEI === await bauen(), 'pb_hooks/sanitaet-regeln.js ist veraltet: npm run sanitaet-regeln').toBe(true)
  })
  it('nichts, was die JSVM von PocketBase nicht kann oder was an der Zeitzone des Rechners hängt', () => {
    const code = DATEI.replace(/^\s*(\/\/|\/?\*).*$/gm, '')
    expect(code).not.toMatch(/\bIntl\b|\\p\{|\(\?<[=!]|toLocale|\.at\(|structuredClone|replaceAll|\basync\b|\bawait\b/)
    expect(code).not.toMatch(/\.(getHours|getMinutes|getDate|getDay|getMonth|getFullYear|getTimezoneOffset)\(/)
    // rechteVon bringt „jetzt = Date.now()“ als Vorgabe mit; der Sanitätsdienst übergibt „jetzt“ immer selbst
    expect(code.replace(/jetzt = Date\.now\(\)/g, '')).not.toMatch(/Date\.now|Math\.random|new Date\(\)/)
  })
  it('dieselben Namen auf beiden Seiten', () => {
    expect(Object.keys(laden()).sort()).toEqual(Object.keys(APP).sort())
  })
  it('zufällige Lagen durch beide', () => {
    const R = laden(), faelle = sanitaetFaelle(250)
    expect(faelle.length).toBeGreaterThan(6500)
    const gut: Record<string, Set<string>> = {}
    for (const f of faelle) {
      const a = rechne(APP as unknown as Record<string, unknown>, f)
      if (a !== rechne(R, f)) expect(rechne(R, f), `${f.fn} ${JSON.stringify(f.args).slice(0, 400)}`).toBe(a)
      ;(gut[f.fn] ??= new Set()).add(a)
    }
    // Jede Funktion bekam Fälle mit verschiedenen Ergebnissen
    expect(Object.entries(gut).filter(([, v]) => v.size < 2).map(([k]) => k)).toEqual([])
  })
})
