// Der Server-Teil des Sanitätsdienstes besteht aus Dateien, die zusammenpassen müssen: der Hook (Wege, gesperrte
// Sammlungen), sanitaet-server.js (Felder, die er liest) und scripts/sanitaet-einrichten.py (Felder, die es anlegt).
// Fehlt ein Feld in der Sammlung, verwirft PocketBase den Wert still. Dazu die Schlüssel, die nur der Server setzt.
// Den ganzen Ablauf prüft docs/entwuerfe/sanitaetsdienst/pruefung.mjs gegen ein echtes PocketBase.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { GRENZEN, LAENGEN, ROLLEN, STAENDE } from '../sanitaet/typen'
import { STUFEN_IDS } from '../sanitaet/stufen'

const lies = (p: string) => readFileSync(new URL('../../../' + p, import.meta.url), 'utf8')
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function modul(datei: string): any {
  const m = { exports: {} as Record<string, unknown> }
  runInNewContext(lies('pb_hooks/' + datei), { module: m, exports: m.exports })
  return m.exports
}
const S = modul('sanitaet-server.js')
const HOOK = lies('pb_hooks/sanitaet.pb.js')
const SKRIPT = lies('scripts/sanitaet-einrichten.py')

type Feld = { typ: string; max: number; werte: string[]; pflicht: boolean }
/** Felder je Sammlung aus dem Skript */
function felder(): Record<string, Record<string, Feld>> {
  const block = /^FELDER = \{([\s\S]*?)^\}/m.exec(SKRIPT)![1]
  const aus: Record<string, Record<string, Feld>> = {}
  for (const t of block.split(/^ {4}(?=")/m).slice(1)) {
    const name = /^"(\w+)"/.exec(t)![1]
    const f: Record<string, Feld> = { organization_id: { typ: 'text', max: 15, werte: [], pflicht: true } }
    expect(t).toMatch(/\[\s*ORG,/)
    for (const m of t.matchAll(/(text|geheim|auswahl|zahl_|haken|datum|jsonfeld)\("(\w+)"((?:, (?:True|False|\d+|\[[^\]]*\]))*)\)/g)) {
      const zahl = /(\d+)$/.exec(m[3])
      f[m[2]] = { typ: m[1], max: m[1] === 'text' ? Number(zahl ? zahl[1] : 300) : 0, werte: [...m[3].matchAll(/"(\w+)"/g)].map(x => x[1]), pflicht: /True/.test(m[3]) }
    }
    aus[name] = f
  }
  return aus
}
const F = felder()

describe('Skript, Server-Datei und Hook passen zusammen', () => {
  it('dieselben neun Sammlungen, jedes gelesene Feld wird angelegt und umgekehrt', () => {
    expect(Object.keys(F).sort()).toEqual([...S.SAMMLUNGEN].sort())
    for (const name of S.SAMMLUNGEN) {
      const liest = [...S.FELDER[name].text, ...S.FELDER[name].bool, ...S.FELDER[name].zahl].filter((x: string) => x !== 'updated').sort()
      expect([name, Object.keys(F[name]).sort()]).toEqual([name, liest])
      for (const x of S.FELDER[name].bool) expect([name, x, F[name][x].typ]).toEqual([name, x, 'haken'])
      for (const x of S.FELDER[name].zahl) expect([name, x, F[name][x].typ]).toEqual([name, x, 'zahl_'])
    }
  })
  it('Längen und Auswahl decken, was die Rechnung erlaubt', () => {
    const f = F.sanitaet_faelle
    const lang: [string, number][] = [
      ['name', LAENGEN.NAME], ['vorname', LAENGEN.NAME], ['initialen', LAENGEN.INITIALEN + 4], ['kennzeichen', LAENGEN.KENNZEICHEN], ['beschwerde', LAENGEN.BESCHWERDE],
      ['verbleib_an', LAENGEN.AN_WEN], ['verbleib_text', LAENGEN.NOTIZ], ['storno_grund', LAENGEN.GRUND], ['zustaendig_name', LAENGEN.PERSON_NAME],
    ]
    for (const [feld, max] of lang) expect([feld, f[feld].max >= max]).toEqual([feld, true])
    for (const s of ['sanitaet_stellen', 'sanitaet_standorte']) expect(F[s].name.max).toBeGreaterThanOrEqual(LAENGEN.STELLE)
    expect(f.stand.werte.sort()).toEqual(STAENDE.map(x => x.id as string).sort())
    expect(f.stufe.werte.sort()).toEqual([...STUFEN_IDS].sort())
    expect(F.sanitaet_dienstliste.rolle.werte.sort()).toEqual([...ROLLEN].sort())
    expect(F.sanitaet_verlauf.text.max).toBeGreaterThanOrEqual(1500)
    expect(Number(/jsonfeld\("werte", (\d+)\)/.exec(SKRIPT)![1])).toBeGreaterThan(GRENZEN.DOKU_ZEICHEN * 4)
  })
  it('Schlüssel und Hashwerte sind versteckt', () => {
    for (const [s, f] of [['sanitaet_einstellungen', 'pin_hash'], ['sanitaet_einstellungen', 'pin_salz'], ['sanitaet_bildschirme', 'code_hash'], ['sanitaet_bildschirme', 'token_hash']]) expect(F[s][f].typ).toBe('geheim')
  })
  it('der Hook sperrt alle neun gegen Anlegen, Ändern und Löschen über die API und gegen Löschen vor der Frist', () => {
    for (const ereignis of ['onRecordCreateRequest', 'onRecordUpdateRequest', 'onRecordDeleteRequest', 'onRecordDelete']) {
      const m = new RegExp(`^${ereignis}\\([\\s\\S]*?^\\}, (.*)\\)$`, 'm').exec(HOOK)!
      expect([ereignis, [...m[1].matchAll(/"(\w+)"/g)].map(x => x[1]).sort()]).toEqual([ereignis, [...S.SAMMLUNGEN].sort()])
    }
    expect(SKRIPT).toContain('**{k: None for k in REGELN}')
  })
  it('jeder Weg im Hook hat eine Funktion und jede Funktion einen Weg', () => {
    const wege = [...HOOK.matchAll(/^routerAdd\("(GET|POST)", "([^"]+)", .*\.los\(e, "([\w-]+)", .*?(?:, "([\w-]+)")?\)\)$/gm)]
    expect(wege.length).toBe([...HOOK.matchAll(/^routerAdd\(/gm)].length)
    expect([...new Set(wege.map(w => w[3]))].sort()).toEqual([...S.ROUTEN].sort())
    expect(wege.filter(w => w[3] === 'schritt').map(w => w[4]).sort()).toEqual([...S.SCHRITTE].sort())
    for (const w of wege.filter(x => x[3] === 'schritt')) expect(w[2]).toBe(`/api/responda/sanitaet/faelle/{id}/${w[4]}`)
    expect(new Set(wege.map(w => w[1] + w[2])).size).toBe(wege.length)
    for (const w of wege) expect(w[2].startsWith('/api/responda/sanitaet/')).toBe(true)
  })
  it('Fehlergründe: kein Zugang 403, unbekannt 404, veralteter Stand 409, sonst 400', () => {
    expect(['recht', 'nicht_eingetragen', 'nicht_gefunden', 'einsatz', 'version', 'platz_belegt', 'zu_gross', 'name', 'constructor'].map(S.statusFuer)).toEqual([403, 403, 404, 404, 409, 409, 413, 400, 400])
  })
})

describe('Was nur der Server setzt', () => {
  it('sanitaetsdienst steht am Server und in der App bei den Server-Schlüsseln', () => {
    const liste = (text: string) => [.../SERVER_SCHLUESSEL = \[([^\]]*)\]/.exec(text)![1].matchAll(/['"](\w+)['"]/g)].map(x => x[1])
    expect(liste(lies('pb_hooks/formular-regeln.js'))).toContain('sanitaetsdienst')
    expect(liste(lies('src/lib/formular/versand.ts'))).toContain('sanitaetsdienst')
  })
  it('Klinik-Zugang gibt ihn nicht heraus', () => {
    expect(lies('pb_hooks/patientenzugang.pb.js')).toContain('delete t.payload.sanitaetsdienst')
  })
  it('Einsatz aus dem Schlüssel, nur mit gültiger Kennung', () => {
    const R = modul('einsatz-regeln.js'), id = 'abcdefghij12345'
    expect(R.ausDienst({ sanitaetsdienst: { einsatz_id: id } })).toBe(id)
    expect(R.ausDienst(JSON.stringify({ sanitaetsdienst: { einsatz_id: id } }))).toBe(id)
    for (const x of [null, {}, { sanitaetsdienst: 'x' }, { sanitaetsdienst: {} }, { sanitaetsdienst: { einsatz_id: "a' || true" } }]) expect(R.ausDienst(x)).toBe('')
  })
  it('Push zu Protokollen aus dem Dienst: eigener Text, ohne Namen und ohne Stelle', () => {
    const P = modul('push-regeln.js')
    const t = P.textProtokollNeu({ angelegtMs: Date.UTC(2026, 11, 20, 17, 5), id: 'pat000000000001', dienst: true, title: 'Erika Mustermann', stelle: 'UHS Marktplatz' })
    expect(t).toEqual({ titel: 'Protokolle aus dem Sanitätsdienst', text: 'Eingegangen ab 18:05. Zum Gegenzeichnen unter Patienten.', url: '/patienten', tag: 'protokoll_neu:pat000000000001' })
  })
})
