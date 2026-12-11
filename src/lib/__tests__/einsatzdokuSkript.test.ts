// scripts/einsatzdoku-einrichten.py legt am Server die Sammlungen der Einsatzdokumentation an und setzt ihre Regeln.
// Die Auswahl-Werte dort müssen zu src/lib/einsatzdoku/typen.ts passen (sonst lassen sich Einträge nicht speichern),
// und die Regeln im Skript müssen wörtlich in docs/pocketbase-regeln.md stehen („Einsatzdokumentation: API-Regeln“).
// Das Skript baut seine Regeln aus Bausteinen (Python, f-Strings); dieser Prüffall setzt sie genauso zusammen.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  ANWESENHEIT_STATUS, FAHRT_ARTEN, FAHRZEUG_ARTEN, FUNKTIONEN, HERKUNFT, LAENGEN, MANGEL_SCHWERE, MANGEL_STATUS, MODI, OHNE_FAHRZEUG, QUELLEN,
} from '../einsatzdoku/typen'

const SKRIPT = readFileSync(new URL('../../../scripts/einsatzdoku-einrichten.py', import.meta.url), 'utf8')
const DOKU = readFileSync(new URL('../../../docs/pocketbase-regeln.md', import.meta.url), 'utf8')

/** Liste aus dem Skript, z. B. FAHRT_ARTEN = ["einsatz", …] (auch über mehrere Zeilen) */
function liste(name: string): string[] {
  const m = new RegExp(`^${name} = \\[([\\s\\S]*?)\\]`, 'm').exec(SKRIPT)
  if (!m) throw new Error(`Liste fehlt im Skript: ${name}`)
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])
}

/** Ein Python-Textwert ('…', "…", f'…' oder f"…") mit eingesetzten Bausteinen */
function wert(roh: string, bausteine: Record<string, string>): string {
  const m = /^(f?)(['"])(.*)\2$/.exec(roh.trim())
  if (!m) throw new Error(`kein Text: ${roh}`)
  if (!m[1]) return m[3]
  return m[3].replace(/\{(\w+)\}/g, (_, n: string) => {
    if (!(n in bausteine)) throw new Error(`Baustein fehlt: ${n}`)
    return bausteine[n]
  })
}

/** Bausteine: Zeilen der Form NAME = '…' / f"…" auf oberster Ebene, in der Reihenfolge des Skripts */
function bausteine(): Record<string, string> {
  const b: Record<string, string> = {}
  for (const z of SKRIPT.split('\n')) {
    const m = /^([A-Z_]+) = (f?['"].*['"])\s*$/.exec(z)
    if (m) b[m[1]] = wert(m[2], b)
  }
  return b
}

/** Regeln eines Ziel-Blocks im Skript: "<sammlung>": { "listRule": …, … } bzw. NAME = { … } */
function regelnAus(block: string, b: Record<string, string>): Record<string, string | null> {
  const r: Record<string, string | null> = {}
  for (const m of block.matchAll(/"(\w+Rule)": (None|[A-Z_]+|f?(['"]).*?\3),?\s*$/gm)) {
    const v = m[2]
    r[m[1]] = v === 'None' ? null : /^[A-Z_]+$/.test(v) ? b[v] : wert(v, b)
  }
  return r
}

function zielRegeln(): Record<string, Record<string, string | null>> {
  const b = bausteine()
  const ziel = /^ZIEL = \{([\s\S]*?)^\}/m.exec(SKRIPT)
  if (!ziel) throw new Error('ZIEL fehlt im Skript')
  const aus: Record<string, Record<string, string | null>> = {}
  for (const m of ziel[1].matchAll(/^ {4}"(\w+)": \{([\s\S]*?)^ {4}\},/gm)) aus[m[1]] = regelnAus(m[2], b)
  for (const [name, sammlung] of [['EINSAETZE_ZIEL', 'einsaetze'], ['PERSONEN_ZIEL', 'einsatz_personen']] as const) {
    const m = new RegExp(`^${name} = \\{([\\s\\S]*?)^\\}`, 'm').exec(SKRIPT)
    if (!m) throw new Error(`${name} fehlt im Skript`)
    aus[sammlung] = regelnAus(m[1], b)
  }
  return aus
}

function abschnitt(titel: string): string {
  const a = DOKU.indexOf(titel)
  if (a < 0) throw new Error(`Abschnitt fehlt: ${titel}`)
  const b = DOKU.indexOf('\n## ', a + titel.length)
  return DOKU.slice(a, b < 0 ? undefined : b)
}

/** Regel im Code-Block nach **<label>** */
function dokuRegel(text: string, label: string): string {
  const i = text.indexOf(`**${label}**`)
  if (i < 0) throw new Error(`Regel fehlt in der Doku: ${label}`)
  const a = text.indexOf('```\n', i) + 4
  return text.slice(a, text.indexOf('\n```', a)).trim()
}

describe('Einrichtungsskript der Einsatzdokumentation', () => {
  it('kennt dieselben Auswahl-Werte wie die App (typen.ts)', () => {
    expect(liste('FUNKTIONEN')).toEqual(FUNKTIONEN.map((f) => f.id))
    expect(liste('OHNE_FAHRZEUG')).toEqual(OHNE_FAHRZEUG.map((f) => f.id))
    expect(liste('ANWESENHEIT_STATUS')).toEqual(ANWESENHEIT_STATUS.map((f) => f.id))
    expect(liste('QUELLEN')).toEqual([...QUELLEN])
    expect(liste('HERKUNFT')).toEqual([...HERKUNFT])
    expect(liste('FAHRT_ARTEN')).toEqual(FAHRT_ARTEN.map((f) => f.id))
    expect(liste('FAHRZEUG_ARTEN')).toEqual(FAHRZEUG_ARTEN.map((f) => f.id))
    expect(liste('MANGEL_SCHWERE')).toEqual(MANGEL_SCHWERE.map((f) => f.id))
    expect(liste('MANGEL_STATUS')).toEqual(MANGEL_STATUS.map((f) => f.id))
    expect(liste('MODI')).toEqual([...MODI])
  })

  it('Feldlängen am Server mindestens so groß wie die Grenzen der Rechnung', () => {
    const laenge = (sammlung: string, feld: string) => {
      const block = new RegExp(`^ {4}"${sammlung}": \\[([\\s\\S]*?)^ {4}\\]`, 'm').exec(SKRIPT)
      if (!block) throw new Error(`Felder fehlen: ${sammlung}`)
      const m = new RegExp(`text\\("${feld}", (?:True|False), (\\d+)\\)`).exec(block[1])
      if (!m) throw new Error(`Feld fehlt: ${sammlung}.${feld}`)
      return Number(m[1])
    }
    expect(laenge('einsatz_anwesenheit', 'einsatz_nummer')).toBeGreaterThanOrEqual(LAENGEN.NUMMER)
    expect(laenge('einsatz_anwesenheit', 'einsatz_stichwort')).toBeGreaterThanOrEqual(LAENGEN.STICHWORT)
    expect(laenge('einsatz_anwesenheit', 'bemerkung')).toBeGreaterThanOrEqual(LAENGEN.BEMERKUNG)
    expect(laenge('einsatz_anwesenheit', 'pruef_grund')).toBeGreaterThanOrEqual(LAENGEN.PRUEF_GRUND)
    expect(laenge('einsatz_anwesenheit', 'user_name')).toBeGreaterThanOrEqual(LAENGEN.PERSON_NAME)
    expect(laenge('einsatz_anwesenheit', 'fahrzeug_name')).toBeGreaterThanOrEqual(LAENGEN.FAHRZEUG_NAME)
    expect(laenge('fahrten', 'zweck')).toBeGreaterThanOrEqual(LAENGEN.ZWECK)
    expect(laenge('fahrten', 'bemerkung')).toBeGreaterThanOrEqual(LAENGEN.FAHRT_BEMERKUNG)
    expect(laenge('fahrten', 'km_hinweis')).toBeGreaterThanOrEqual(LAENGEN.KM_HINWEIS)
    expect(laenge('fahrten', 'korrektur_grund')).toBeGreaterThanOrEqual(LAENGEN.KORREKTUR_GRUND)
    expect(laenge('fahrten', 'einsatz_nummer')).toBeGreaterThanOrEqual(LAENGEN.NUMMER)
    expect(laenge('fahrzeuge', 'name')).toBeGreaterThanOrEqual(LAENGEN.FAHRZEUG_NAME)
    expect(laenge('fahrzeuge', 'funkrufname')).toBeGreaterThanOrEqual(LAENGEN.FUNKRUFNAME)
    expect(laenge('fahrzeuge', 'kennzeichen')).toBeGreaterThanOrEqual(LAENGEN.KENNZEICHEN)
    expect(laenge('fahrzeuge', 'standort')).toBeGreaterThanOrEqual(LAENGEN.STANDORT)
    expect(laenge('fahrzeuge', 'bemerkung')).toBeGreaterThanOrEqual(LAENGEN.FAHRZEUG_BEMERKUNG)
    expect(laenge('fahrzeug_maengel', 'beschreibung')).toBeGreaterThanOrEqual(LAENGEN.MANGEL_MAX)
    expect(laenge('fahrzeug_maengel', 'notiz')).toBeGreaterThanOrEqual(LAENGEN.MANGEL_NOTIZ)
    expect(laenge('einsatz_anwesenheit', 'geo_standort')).toBeGreaterThanOrEqual(LAENGEN.GEO_NAME)
    for (const [f, n] of [['strasse', LAENGEN.STRASSE], ['hausnummer', LAENGEN.HAUSNUMMER], ['plz', LAENGEN.PLZ], ['ort', LAENGEN.ORT],
      ['ortsteil', LAENGEN.ORTSTEIL], ['objekt', LAENGEN.OBJEKT], ['ort_zusatz', LAENGEN.ORT_ZUSATZ], ['adresse_alt', LAENGEN.ADRESSE_ALT],
      ['lage', LAENGEN.LAGE], ['massnahmen', LAENGEN.MASSNAHMEN]] as const) {
      expect(laenge('einsatz_berichte', f), f).toBeGreaterThanOrEqual(n)
    }
  })

  it('setzt Regeln für alle Sammlungen; gesperrt heißt null, nie leer', () => {
    const r = zielRegeln()
    expect(Object.keys(r).sort()).toEqual(['einsaetze', 'einsatz_anwesenheit', 'einsatz_berichte', 'einsatz_einstellungen', 'einsatz_personen', 'fahrten', 'fahrzeug_maengel', 'fahrzeuge'])
    for (const [s, regeln] of Object.entries(r)) for (const [k, v] of Object.entries(regeln)) expect(v, `${s}.${k}`).not.toBe('')
    for (const s of ['einsatz_berichte', 'fahrzeuge', 'fahrzeug_maengel']) expect(r[s].deleteRule, s).toBeNull()
    // Einstellungen (Standorte, Hash des FE2-Schlüssels) nur über die Routen des Hooks
    expect(Object.values(r.einsatz_einstellungen)).toEqual([null, null, null, null, null])
    // Fahrten löschen nur als automatischer, unbestätigter Entwurf (wer darf, prüft der Hook)
    expect(r.fahrten.deleteRule).toContain('automatisch = true && entwurf = true && bestaetigt_am = ""')
    // Jede gesetzte Regel verlangt ein aktives Konto ohne Teilnehmende und die eigene Organisation
    for (const [s, regeln] of Object.entries(r)) {
      for (const [k, v] of Object.entries(regeln)) {
        if (v === null) continue
        expect(v.startsWith('@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && '), `${s}.${k}`).toBe(true)
        expect(v.includes('= @request.auth.organization_id'), `${s}.${k}`).toBe(true)
      }
    }
    // Bericht (Adresse) nur, wer Einsätze verwaltet; nie das Grundrecht allein
    for (const k of ['listRule', 'viewRule', 'createRule', 'updateRule']) {
      expect(r.einsatz_berichte[k]).toContain('@request.auth.permissions.einsaetze = true')
      expect(r.einsatz_berichte[k]).not.toContain('dashboard')
    }
    // Einsatzkräfte lesen nur die eigenen Einsatzzeiten
    expect(r.einsatz_anwesenheit.listRule).toContain('(user_id = @request.auth.id || (quelle = "gruppenfuehrer" && eingetragen_von = @request.auth.id) || @request.auth.supervisor = true')
  })

  it('die Regeln stehen wörtlich in docs/pocketbase-regeln.md', () => {
    const r = zielRegeln()
    const d = abschnitt('## Einsatzdokumentation: API-Regeln')
    const paare: [string, string, string][] = [
      ['einsaetze', 'listRule', 'einsaetze List/Search und View'], ['einsaetze', 'viewRule', 'einsaetze List/Search und View'],
      ['einsaetze', 'createRule', 'einsaetze Create'], ['einsaetze', 'updateRule', 'einsaetze Update'],
      ['einsatz_berichte', 'listRule', 'einsatz_berichte List/Search und View'], ['einsatz_berichte', 'viewRule', 'einsatz_berichte List/Search und View'],
      ['einsatz_berichte', 'createRule', 'einsatz_berichte Create'], ['einsatz_berichte', 'updateRule', 'einsatz_berichte Update'],
      ['fahrzeuge', 'listRule', 'fahrzeuge List/Search und View'], ['fahrzeuge', 'viewRule', 'fahrzeuge List/Search und View'],
      ['fahrzeuge', 'createRule', 'fahrzeuge Create'], ['fahrzeuge', 'updateRule', 'fahrzeuge Update'],
      ['einsatz_anwesenheit', 'listRule', 'einsatz_anwesenheit List/Search und View'], ['einsatz_anwesenheit', 'viewRule', 'einsatz_anwesenheit List/Search und View'],
      ['einsatz_anwesenheit', 'createRule', 'einsatz_anwesenheit Create'], ['einsatz_anwesenheit', 'updateRule', 'einsatz_anwesenheit Update'],
      ['einsatz_anwesenheit', 'deleteRule', 'einsatz_anwesenheit Delete'],
      ['fahrten', 'listRule', 'fahrten List/Search und View'], ['fahrten', 'viewRule', 'fahrten List/Search und View'],
      ['fahrten', 'createRule', 'fahrten Create'], ['fahrten', 'updateRule', 'fahrten Update'], ['fahrten', 'deleteRule', 'fahrten Delete'],
      ['fahrzeug_maengel', 'listRule', 'fahrzeug_maengel List/Search und View'], ['fahrzeug_maengel', 'viewRule', 'fahrzeug_maengel List/Search und View'],
      ['fahrzeug_maengel', 'createRule', 'fahrzeug_maengel Create'], ['fahrzeug_maengel', 'updateRule', 'fahrzeug_maengel Update'],
      ['einsatz_personen', 'listRule', 'einsatz_personen List/Search und View'], ['einsatz_personen', 'viewRule', 'einsatz_personen List/Search und View'],
    ]
    for (const [s, k, label] of paare) expect(dokuRegel(d, label), `${s}.${k}`).toBe(r[s][k])
    // Die Löschregel von einsaetze bleibt wortgleich mit der in „Einsätze aus der Dokumentation“ (und mit List/View)
    const alt = abschnitt('## Einsätze aus der Dokumentation (einsaetze)')
    const a = alt.indexOf('```\n') + 4
    expect(alt.slice(a, alt.indexOf('\n```', a)).trim()).toBe(r.einsaetze.listRule)
    expect(SKRIPT).toMatch(/^EINSAETZE_LOESCHEN = LESEN_FUEHRUNG$/m)
  })

  it('die Bausteine in der Doku entsprechen denen im Skript', () => {
    const b = bausteine()
    const d = abschnitt('## Einsatzdokumentation: API-Regeln')
    expect(dokuRegel(d, 'Aktiv')).toBe(b.AKTIV)
    expect(dokuRegel(d, 'Zugang')).toBe(b.ZUGANG)
    expect(dokuRegel(d, 'Führung')).toBe(b.FUEHRUNG)
    expect(dokuRegel(d, 'Fahrzeuge verwalten')).toBe(b.VERWALTEN)
    expect(dokuRegel(d, 'Organisation bleibt')).toBe(b.BLEIBT)
  })
})
