// Einladungslink zu Ausbildungsterminen: Rechnung des Servers (pb_hooks/einladung-regeln.js) — Schlüssel des
// Links, frische Termindaten, abgesagte Termine, Bearbeitungsschlüssel, Bremse, deutsche Meldungen — und der
// Merker „selbst zugesagt“ zwischen einladung.pb.js und push-versand.js.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { createHash } from 'node:crypto'

function laden(datei: string) {
  const modul = { exports: {} as Record<string, unknown> }
  runInNewContext(readFileSync(new URL(`../../../pb_hooks/${datei}`, import.meta.url), 'utf8'), { module: modul, exports: modul.exports })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return modul.exports as any
}
const E = laden('einladung-regeln.js')
const V = laden('push-versand.js')

const JETZT = Date.parse('2026-12-03T12:00:00.000Z')
const pbZeit = (ms: number) => new Date(ms).toISOString().replace('T', ' ')
const sha256 = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex')
const EMOJI = /\p{Extended_Pictographic}/u

// ── Nachgebautes PocketBase (nur was einladung-regeln.js braucht) ────────────────────────────────

type Werte = Record<string, unknown>
class Satz {
  id: string
  sammlung: string
  werte: Werte
  constructor(sammlung: string, id: string, werte: Werte) { this.sammlung = sammlung; this.id = id; this.werte = { ...werte } }
  getString(f: string) { const v = this.werte[f]; return v === undefined || v === null ? '' : String(v) }
  set(f: string, v: unknown) { this.werte[f] = v }
}

/** Filter wie die Hooks sie schreiben: „a = {:x} && b >= {:y}“ */
function passt(r: Satz, filter: string, p: Record<string, string>) {
  return filter.split('&&').every((teil) => {
    const m = /^\s*(\w+)\s*(=|>=|!=)\s*\{:(\w+)\}\s*$/.exec(teil)
    if (!m) throw new Error('Filter nicht nachgebaut: ' + teil)
    const wert = m[1] === 'id' ? r.id : r.getString(m[1])
    return m[2] === '=' ? wert === p[m[3]] : m[2] === '!=' ? wert !== p[m[3]] : wert >= p[m[3]]
  })
}

function umgebung(o: { hashFeld?: boolean; zeitfelder?: boolean; statusAm?: boolean } = {}) {
  const daten: Record<string, Satz[]> = { ausbildungen_termine: [], ausbildungen_einladungs_tokens: [], ausbildungen_einladungen: [] }
  let n = 0
  let uhr = JETZT - 600_000
  const logs: string[] = []
  const app = {
    findFirstRecordByFilter(s: string, f: string, p: Record<string, string>) {
      const r = (daten[s] || []).find((x) => passt(x, f, p))
      if (!r) throw new Error('sql: no rows in result set')
      return r
    },
    findRecordsByFilter(s: string, f: string, _sort: string, limit: number, _off: number, p: Record<string, string>) {
      return (daten[s] || []).filter((x) => passt(x, f, p)).slice(0, limit || undefined)
    },
    findCollectionByNameOrId(s: string) {
      const da = (f: string) => s === 'ausbildungen_einladungen' && ((f === 'schluessel_hash' && o.hashFeld !== false) || (f === 'status_am' && o.statusAm !== false) || (['created', 'updated'].includes(f) && o.zeitfelder !== false))
      return { name: s, fields: { getByName: (f: string) => (da(f) ? { name: f } : null) } }
    },
    save(r: Satz) {
      if (!r.id) { r.id = 'ant' + String(++n).padStart(12, '0'); r.werte.created = pbZeit(uhr); daten[r.sammlung].push(r) }
      r.werte.updated = pbZeit(uhr)
      uhr += 1000
    },
    logger: () => ({ error: (...a: unknown[]) => logs.push(a.map(String).join(' ')) }),
  }
  let zufall = 0
  const security = {
    sha256,
    randomString: (len: number) => ('Zufall' + String(++zufall).padStart(4, '0') + 'x'.repeat(64)).slice(0, len),
  }
  class NeuerSatz extends Satz { constructor(col: { name: string }) { super(col.name, '', {}) } }
  const U = { app, security, Record: NeuerSatz }
  const termin = (id: string, w: Werte) => { const r = new Satz('ausbildungen_termine', id, w); daten.ausbildungen_termine.push(r); return r }
  const link = (token: string, terminId: string) => daten.ausbildungen_einladungs_tokens.push(new Satz('ausbildungen_einladungs_tokens', 'tok' + token.slice(0, 12) + daten.ausbildungen_einladungs_tokens.length, { token, termin_id: terminId }))
  return { U, daten, termin, link, logs }
}

type Antwort = { code: number; body: Record<string, unknown> }
function anfrage(body: unknown, ip = '203.0.113.7', contentType = 'application/json') {
  const res: Antwort = { code: 0, body: {} }
  const kopf: Record<string, string> = {}
  const e = {
    request: { header: { get: (k: string) => (k === 'Content-Type' ? contentType : '') } },
    requestInfo: () => ({ body }),
    response: { header: () => ({ set: (k: string, v: string) => { kopf[k] = v } }) },
    realIP: () => ip,
    json: (code: number, b: Record<string, unknown>) => { res.code = code; res.body = JSON.parse(JSON.stringify(b)) },
  }
  return { e, res, kopf }
}

/** Drossel wie formular-regeln.js (anonymZaehlen je IP-Topf), mit eigenem Speicher */
function drossel() {
  const speicher: Record<string, { n: number; ab: number }> = {}
  return {
    bodyLesen: (e: { request: { header: { get: (k: string) => string } }; requestInfo: () => { body: unknown } }) =>
      e.request.header.get('Content-Type') === 'application/json' ? e.requestInfo().body as Record<string, unknown> : null,
    realIP: (e: { realIP: () => string }) => e.realIP(),
    anonymZaehlen: (_app: unknown, art: string, ip: string, g: Record<string, { fensterMs: number; max: number }>, jetzt: number) => {
      const k = art + ':' + ip
      const cfg = g[art + '_ip']
      const a = speicher[k] && speicher[k].ab + cfg.fensterMs > jetzt ? speicher[k] : { n: 0, ab: jetzt }
      if (a.n >= cfg.max) return { erlaubt: false, sekunden: Math.ceil((a.ab + cfg.fensterMs - jetzt) / 1000) }
      speicher[k] = { n: a.n + 1, ab: a.ab }
      return { erlaubt: true, sekunden: 0 }
    },
  }
}

const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f901234'
const TOKEN2 = 'f9e8d7c6b5a4039281706f5e4d3c2b1a0987'
const ALT_TOKEN = 'k3j4h5g6f7d8s9a0q1w2'

function aufbau(o: { hashFeld?: boolean; zeitfelder?: boolean; statusAm?: boolean; status?: string; start?: string; ende?: string } = {}) {
  const u = umgebung(o)
  u.termin('ter000000000001', {
    name: 'Erste Hilfe Auffrischung', start_datetime: o.start ?? '2026-12-10 17:00:00.000Z', end_datetime: o.ende ?? '2026-12-10 20:00:00.000Z',
    location: 'Gerätehaus Musterstadt', description: 'Bitte Dienstkleidung mitbringen.', status: o.status ?? 'geplant',
    organization_id: 'orgmusterstadt1', einladung_token: TOKEN, lernkonzept: 'nur für Dozenten',
  })
  u.link(ALT_TOKEN, 'ter000000000001')
  u.link(TOKEN, 'ter000000000001')
  return u
}

describe('Einladung: Eingaben', () => {
  it('nimmt Schlüssel des Links nur in der erwarteten Form', () => {
    expect([TOKEN, ALT_TOKEN, 'abcdefgh', 'a_b-c'.repeat(4)].map(E.tokenGueltig)).toEqual([true, true, true, true])
    expect(['', 'kurz', 'a b c d e f g h', 'abc"defgh', 'abcdefgh\n', 'x'.repeat(129), null, 12345678].map(E.tokenGueltig))
      .toEqual([false, false, false, false, false, false, false, false])
  })

  it('bereinigt Namen: Leerraum, unsichtbare und Steuerzeichen, Länge, Buchstaben', () => {
    expect(E.nameBereinigen('  Lena   Berger ')).toBe('Lena Berger')
    expect(E.nameBereinigen('Max\u200b Muster\u202emann')).toBe('Max Muster mann')
    expect(E.nameBereinigen('Lena\nBerger\t')).toBe('Lena Berger')
    expect(E.nameBereinigen('Žofie Nováková')).toBe('Žofie Nováková')
    expect(E.nameBereinigen('李 明')).toBe('李 明')
    expect(E.nameBereinigen('A')).toBe('')
    expect(E.nameBereinigen('12 345')).toBe('')
    expect(E.nameBereinigen('!!! ???')).toBe('')
    expect(E.nameBereinigen('x'.repeat(81))).toBe('')
    expect(E.nameBereinigen('x'.repeat(80))).toBe('x'.repeat(80))
    expect(E.nameBereinigen(null)).toBe('')
    expect(E.nameBereinigen({ name: 'Lena' })).toBe('')
  })

  it('kennt nur Zusagen und Absagen', () => {
    expect(['zusagen', 'absagen', 'zugesagt', '', 'ZUSAGEN'].map(E.statusGueltig)).toEqual(['zusagen', 'absagen', '', '', ''])
  })
})

describe('Einladung: Zustand des Termins', () => {
  const t = (w: Werte) => E.terminZustand(w, JETZT)
  it('abgesagt und abgeschlossen nehmen keine Antworten', () => {
    expect(t({ status: 'abgesagt', start_datetime: '2027-01-01 10:00:00.000Z' })).toBe('abgesagt')
    expect(t({ status: 'abgeschlossen', start_datetime: '2027-01-01 10:00:00.000Z' })).toBe('abgeschlossen')
    expect(t({ status: 'geplant', start_datetime: '2027-01-01 10:00:00.000Z' })).toBe('offen')
    expect(t({ status: 'laufend', start_datetime: pbZeit(JETZT - 3600_000) })).toBe('offen')
  })

  it('vorbei erst 6 Stunden nach dem Ende, ohne Ende 2 Stunden nach dem Beginn', () => {
    expect(t({ start_datetime: pbZeit(JETZT - 9 * 3600_000), end_datetime: pbZeit(JETZT - 6 * 3600_000 + 60_000) })).toBe('offen')
    expect(t({ start_datetime: pbZeit(JETZT - 9 * 3600_000), end_datetime: pbZeit(JETZT - 6 * 3600_000 - 60_000) })).toBe('vorbei')
    expect(t({ start_datetime: pbZeit(JETZT - 8 * 3600_000 + 60_000) })).toBe('offen')
    expect(t({ start_datetime: pbZeit(JETZT - 8 * 3600_000 - 60_000) })).toBe('vorbei')
    // Ende vor dem Beginn (Tippfehler): wie ohne Ende
    expect(t({ start_datetime: pbZeit(JETZT - 3600_000), end_datetime: pbZeit(JETZT - 30 * 3600_000) })).toBe('offen')
    expect(t({ start_datetime: '' })).toBe('offen')
  })

  it('gibt nur Name, Zeiten, Ort, Beschreibung und Status heraus, Zeiten als ISO', () => {
    const a = E.terminAusgabe({ id: 'ter1', name: 'Funk', start_datetime: '2026-12-10 17:00:00.000Z', end_datetime: '2026-12-10 16:00:00.000Z', location: 'Wache', description: 'x'.repeat(5000), status: 'geplant', lernkonzept: 'geheim', organization_id: 'org' }, JETZT)
    expect(Object.keys(a).sort()).toEqual(['beginn', 'beschreibung', 'ende', 'id', 'name', 'ort', 'status', 'zustand'])
    expect(a.beginn).toBe('2026-12-10T17:00:00.000Z')
    expect(a.ende).toBe('')
    expect(a.beschreibung.length).toBe(4000)
  })
})

describe('Einladung lesen', () => {
  it('liefert die Daten frisch aus dem Termin, nicht aus der Kopie am Link', () => {
    const u = aufbau()
    u.daten.ausbildungen_einladungs_tokens[1].set('termin_datum', '2026-12-08 17:00:00.000Z')
    u.daten.ausbildungen_termine[0].set('start_datetime', '2026-12-11 18:00:00.000Z')
    const { e, res, kopf } = anfrage({ token: TOKEN })
    E.routeLesen(u.U, e, drossel(), JETZT)
    expect(res.code).toBe(200)
    expect(res.body.grund).toBe('ok')
    expect((res.body.termin as Werte).beginn).toBe('2026-12-11T18:00:00.000Z')
    expect((res.body.termin as Werte).zustand).toBe('offen')
    expect(res.body.antwort).toBeNull()
    expect(JSON.stringify(res.body)).not.toContain('nur für Dozenten')
    expect(JSON.stringify(res.body)).not.toContain('orgmusterstadt1')
    expect(kopf['Cache-Control']).toBe('no-store')
  })

  it('ein neu erzeugter Link macht den alten ungültig (410), unbekannte sind 404', () => {
    const u = aufbau()
    const alt = anfrage({ token: ALT_TOKEN })
    E.routeLesen(u.U, alt.e, drossel(), JETZT)
    expect([alt.res.code, alt.res.body.grund]).toEqual([410, 'ersetzt'])
    const falsch = anfrage({ token: 'zzzzzzzzzzzzzzzzzzzz' })
    E.routeLesen(u.U, falsch.e, drossel(), JETZT)
    expect([falsch.res.code, falsch.res.body.grund]).toEqual([404, 'nicht_gefunden'])
    const kaputt = anfrage({ token: 'a" || id != "' })
    E.routeLesen(u.U, kaputt.e, drossel(), JETZT)
    expect([kaputt.res.code, kaputt.res.body.grund]).toEqual([404, 'nicht_gefunden'])
  })

  it('zeigt einen abgesagten Termin als abgesagt', () => {
    const u = aufbau({ status: 'abgesagt' })
    const { e, res } = anfrage({ token: TOKEN })
    E.routeLesen(u.U, e, drossel(), JETZT)
    expect(res.code).toBe(200)
    expect((res.body.termin as Werte).zustand).toBe('abgesagt')
  })

  it('nimmt nur JSON (kein Formular-Post)', () => {
    const u = aufbau()
    const { e, res } = anfrage({ token: TOKEN }, '203.0.113.7', 'application/x-www-form-urlencoded')
    E.routeLesen(u.U, e, drossel(), JETZT)
    expect([res.code, res.body.grund]).toEqual([400, 'anfrage'])
  })
})

describe('Einladung beantworten', () => {
  it('legt eine neue Antwort an und gibt den Bearbeitungsschlüssel nur einmal heraus; am Server nur sein Hash', () => {
    const u = aufbau()
    const F = drossel()
    const a = anfrage({ token: TOKEN, name: ' Lena  Berger ', status: 'zusagen' })
    E.routeAntworten(u.U, a.e, F, JETZT)
    expect(a.res.code).toBe(200)
    expect(a.res.body.success).toBe(true)
    expect(a.res.body.antwort).toMatchObject({ name: 'Lena Berger', status: 'zusagen' })
    const schl = a.res.body.schluessel as string
    expect(E.schluesselGueltig(schl)).toBe(true)
    const satz = u.daten.ausbildungen_einladungen[0]
    expect(satz.getString('schluessel_hash')).toBe(sha256(schl))
    expect(JSON.stringify(satz.werte)).not.toContain(schl)
    expect(satz.getString('organization_id')).toBe('orgmusterstadt1')
    expect(satz.getString('termin_id')).toBe('ter000000000001')

    // Lesen mit dem Schlüssel zeigt den Stand am Server
    const l = anfrage({ token: TOKEN, schluessel: schl })
    E.routeLesen(u.U, l.e, F, JETZT)
    expect(l.res.body.antwort).toMatchObject({ name: 'Lena Berger', status: 'zusagen' })

    // Ändern nur mit dem Schlüssel, ohne neuen Schlüssel
    const b = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'absagen', schluessel: schl })
    E.routeAntworten(u.U, b.e, F, JETZT)
    expect(b.res.code).toBe(200)
    expect(b.res.body.schluessel).toBeUndefined()
    expect(u.daten.ausbildungen_einladungen.length).toBe(1)
    expect(satz.getString('status')).toBe('absagen')
  })

  it('überschreibt nie eine fremde Antwort: gleicher Name ohne oder mit falschem Schlüssel ergibt eine neue', () => {
    const u = aufbau()
    const F = drossel()
    const erste = anfrage({ token: TOKEN, name: 'Max Mustermann', status: 'zusagen' })
    E.routeAntworten(u.U, erste.e, F, JETZT)
    const fremd = anfrage({ token: TOKEN, name: 'max mustermann', status: 'absagen' })
    E.routeAntworten(u.U, fremd.e, F, JETZT)
    const geraten = anfrage({ token: TOKEN, name: 'Max Mustermann', status: 'absagen', schluessel: 'A'.repeat(40) })
    E.routeAntworten(u.U, geraten.e, F, JETZT)
    expect(u.daten.ausbildungen_einladungen.map((r) => r.getString('status'))).toEqual(['zusagen', 'absagen', 'absagen'])
    expect(fremd.res.body.schluessel).not.toBe(erste.res.body.schluessel)
  })

  it('der Schlüssel gilt nur für seinen Termin, aber auch über einen neu erzeugten Link', () => {
    const u = aufbau()
    const F = drossel()
    const a = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' })
    E.routeAntworten(u.U, a.e, F, JETZT)
    const schl = a.res.body.schluessel as string
    // neuer Link für denselben Termin
    const NEU = 'f'.repeat(36)
    u.daten.ausbildungen_termine[0].set('einladung_token', NEU)
    u.link(NEU, 'ter000000000001')
    const b = anfrage({ token: NEU, name: 'Lena Berger', status: 'absagen', schluessel: schl })
    E.routeAntworten(u.U, b.e, F, JETZT)
    expect(u.daten.ausbildungen_einladungen.length).toBe(1)
    expect(u.daten.ausbildungen_einladungen[0].getString('token')).toBe(NEU)
    // anderer Termin: der Schlüssel passt nicht
    u.termin('ter000000000002', { name: 'Funk', start_datetime: '2026-12-12 17:00:00.000Z', status: 'geplant', organization_id: 'orgmusterstadt1', einladung_token: 'b'.repeat(36) })
    const c = anfrage({ token: 'b'.repeat(36), schluessel: schl })
    E.routeLesen(u.U, c.e, F, JETZT)
    expect(c.res.body.antwort).toBeNull()
  })

  it('nimmt keine Antworten für abgesagte, abgeschlossene und vorbei gegangene Termine und nicht über alte Links', () => {
    for (const [o, grund] of [[{ status: 'abgesagt' }, 'abgesagt'], [{ status: 'abgeschlossen' }, 'abgeschlossen'],
      [{ start: pbZeit(JETZT - 30 * 3600_000), ende: pbZeit(JETZT - 26 * 3600_000) }, 'vorbei']] as const) {
      const u = aufbau(o)
      const a = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' })
      E.routeAntworten(u.U, a.e, drossel(), JETZT)
      expect([a.res.code, a.res.body.grund]).toEqual([409, grund])
      expect(u.daten.ausbildungen_einladungen.length).toBe(0)
    }
    const u = aufbau()
    const alt = anfrage({ token: ALT_TOKEN, name: 'Lena Berger', status: 'zusagen' })
    E.routeAntworten(u.U, alt.e, drossel(), JETZT)
    expect([alt.res.code, alt.res.body.grund]).toEqual([410, 'ersetzt'])
    expect(u.daten.ausbildungen_einladungen.length).toBe(0)
  })

  it('prüft Name und Status', () => {
    const u = aufbau()
    for (const [body, grund] of [[{ token: TOKEN, name: 'L', status: 'zusagen' }, 'name'], [{ token: TOKEN, name: 'Lena Berger', status: 'zugesagt' }, 'status'],
      [{ token: TOKEN, name: ['Lena'], status: 'zusagen' }, 'name'], [{ token: TOKEN, name: 'x'.repeat(200), status: 'zusagen' }, 'name']] as const) {
      const a = anfrage(body)
      E.routeAntworten(u.U, a.e, drossel(), JETZT)
      expect([a.res.code, a.res.body.grund]).toEqual([400, grund])
    }
    expect(u.daten.ausbildungen_einladungen.length).toBe(0)
  })

  it('bremst je Absender (30 in 10 Minuten), je Absender und Termin (20 neue in einer Stunde) und je Termin (150 neue in einer Stunde)', () => {
    const u = aufbau()
    u.termin('ter000000000002', { name: 'Funkausbildung', start_datetime: '2026-12-11 17:00:00.000Z', status: 'geplant', organization_id: 'orgmusterstadt1', einladung_token: TOKEN2 })
    const F = drossel()
    const name = (i: number) => 'Person ' + 'abcdefghijklmnopqrstuvwxyzäöüß'.charAt(i) + 'x'
    let letzte: Antwort | null = null
    for (let i = 0; i < 21; i++) {
      const a = anfrage({ token: TOKEN, name: name(i), status: 'zusagen' })
      E.routeAntworten(u.U, a.e, F, JETZT)
      letzte = a.res
    }
    // je Absender und Termin: 20, dann gebremst (Gerätehaus-WLAN: viele hinter einer IP, aber kein Fluten eines Termins)
    expect([letzte!.code, letzte!.body.grund]).toEqual([429, 'zu_viele'])
    expect(u.daten.ausbildungen_einladungen.length).toBe(20)
    // ein anderer Termin vom selben Absender geht, bis die Grenze je Absender (30 Anfragen in 10 Minuten) greift
    for (let i = 0; i < 10; i++) {
      const a = anfrage({ token: TOKEN2, name: name(i), status: 'zusagen' })
      E.routeAntworten(u.U, a.e, F, JETZT)
      letzte = a.res
    }
    expect([letzte!.code, letzte!.body.grund]).toEqual([429, 'zu_viele'])
    expect(u.daten.ausbildungen_einladungen.filter((x) => x.getString('termin_id') === 'ter000000000002').length).toBe(9)
    // anderer Absender darf weiter
    const b = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' }, '198.51.100.4')
    E.routeAntworten(u.U, b.e, F, JETZT)
    expect(b.res.code).toBe(200)
    // eine Änderung mit Bearbeitungsschlüssel zählt nicht als neue Antwort
    const schl = String(b.res.body.schluessel)
    const c = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'absagen', schluessel: schl }, '198.51.100.4')
    E.routeAntworten(u.U, c.e, F, JETZT)
    expect([c.res.code, c.res.body.antwort]).toMatchObject([200, { status: 'absagen' }])

    const v = aufbau()
    const viele = drossel()
    for (let i = 0; i < 150; i++) {
      const a = anfrage({ token: TOKEN, name: 'Person Nummer', status: 'zusagen' }, '10.0.' + Math.floor(i / 20) + '.' + (i % 20))
      E.routeAntworten(v.U, a.e, viele, JETZT)
      expect(a.res.code).toBe(200)
    }
    const zuviel = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' }, '192.0.2.200')
    E.routeAntworten(v.U, zuviel.e, viele, JETZT)
    expect([zuviel.res.code, zuviel.res.body.grund]).toEqual([429, 'termin_voll'])
    // „Neu generieren“ beendet eine Flut über den alten Link: gezählt wird je Termin und Link
    v.daten.ausbildungen_termine[0].set('einladung_token', TOKEN2)
    v.link(TOKEN2, 'ter000000000001')
    const neu = anfrage({ token: TOKEN2, name: 'Lena Berger', status: 'zusagen' }, '192.0.2.201')
    E.routeAntworten(v.U, neu.e, viele, JETZT)
    expect([neu.res.code, neu.res.body.grund]).toEqual([200, 'gespeichert'])
  })

  it('ohne die Felder created und updated (über die API angelegte Sammlung): speichert, nur die Grenze insgesamt', () => {
    const u = aufbau({ zeitfelder: false })
    const a = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' })
    E.routeAntworten(u.U, a.e, drossel(), JETZT)
    expect([a.res.code, a.res.body.grund]).toEqual([200, 'gespeichert'])
  })

  it('ohne das Feld schluessel_hash (Skript noch nicht gelaufen): jede Antwort neu, kein Schlüssel', () => {
    const u = aufbau({ hashFeld: false })
    const a = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' })
    E.routeAntworten(u.U, a.e, drossel(), JETZT)
    expect(a.res.code).toBe(200)
    expect(a.res.body.schluessel).toBeUndefined()
    expect(u.daten.ausbildungen_einladungen[0].getString('schluessel_hash')).toBe('')
  })

  it('gibt bei einem Fehler am Server nur einen festen deutschen Text heraus, den Fehler nur ins Log', () => {
    const u = aufbau()
    u.U.app.save = () => { throw new Error('constraint failed: UNIQUE intern /opt/pb_data') }
    const a = anfrage({ token: TOKEN, name: 'Lena Berger', status: 'zusagen' })
    E.routeAntworten(u.U, a.e, drossel(), JETZT)
    expect([a.res.code, a.res.body.grund]).toEqual([503, 'fehler'])
    expect(JSON.stringify(a.res.body)).not.toContain('constraint')
    expect(u.logs.join(' ')).toContain('constraint')
  })

  it('alle Meldungen deutsch, ohne Emojis; jede Antwort trägt grund und message', () => {
    for (const [k, t] of Object.entries(E.TEXTE as Record<string, string>)) {
      expect(t, k).not.toMatch(EMOJI)
      expect(t, k).not.toMatch(/something|error|failed/i)
      expect(E.meldung(k)).toBe(t)
    }
    expect(E.meldung('gibt es nicht')).toBe(E.TEXTE.fehler)
  })
})

describe('Push nur bei eigener Zu- oder Absage', () => {
  const satz = (w: Werte) => new Satz('ausbildungen_termine_user', 'tu0000000000001', w)
  const speicher = () => {
    const m = new Map<string, unknown>()
    return { m, get: (k: string) => m.get(k), set: (k: string, v: unknown) => { m.set(k, JSON.parse(JSON.stringify(v))) }, remove: (k: string) => { m.delete(k) } }
  }

  it('gleicher Schlüssel in einladung-regeln.js und push-versand.js, unter dem Präfix der Drossel', () => {
    expect(V.AUSBILDUNG_SELBST).toBe(E.SELBST_PREFIX)
    expect(E.SELBST_PREFIX.startsWith('responda:formular:')).toBe(true)
  })

  it('merkt sich nur die eigene Änderung auf zugesagt oder abgesagt', () => {
    const s = speicher()
    const alt = satz({ teilnehmer_id: 'lena00000000001', status: 'eingeladen' })
    expect(E.selbstMerken(s, 'lena00000000001', satz({ teilnehmer_id: 'lena00000000001', status: 'zugesagt' }), alt, JETZT)).toBe(E.SELBST_PREFIX + 'tu0000000000001')
    // Verwaltung setzt den Status einer anderen Person
    const v = speicher()
    expect(E.selbstMerken(v, 'dozent000000001', satz({ teilnehmer_id: 'lena00000000001', status: 'zugesagt' }), alt, JETZT)).toBe('')
    expect(v.m.size).toBe(0)
    // nur Anwesenheit, kein neuer Status, zurück auf eingeladen
    expect(E.selbstMerken(v, 'lena00000000001', satz({ teilnehmer_id: 'lena00000000001', status: 'eingeladen' }), alt, JETZT)).toBe('')
    expect(E.selbstMerken(v, 'lena00000000001', satz({ teilnehmer_id: 'lena00000000001', status: 'zugesagt' }), satz({ teilnehmer_id: 'lena00000000001', status: 'zugesagt' }), JETZT)).toBe('')
    // Person umgehängt
    expect(E.selbstMerken(v, 'lena00000000001', satz({ teilnehmer_id: 'max000000000001', status: 'zugesagt' }), alt, JETZT)).toBe('')
    expect(E.selbstMerken(v, '', satz({ teilnehmer_id: '', status: 'zugesagt' }), satz({ teilnehmer_id: '', status: 'eingeladen' }), JETZT)).toBe('')
    expect(v.m.size).toBe(0)
  })

  it('push-versand.js nimmt den Merker genau einmal, nur mit gleichem Status und nicht abgelaufen', () => {
    const s = speicher()
    const alt = satz({ teilnehmer_id: 'lena00000000001', status: 'eingeladen' })
    E.selbstMerken(s, 'lena00000000001', satz({ teilnehmer_id: 'lena00000000001', status: 'zugesagt' }), alt, JETZT)
    const U = { store: s, jetztMs: JETZT + 1000 }
    expect(V.selbstGeantwortet(U, 'tu0000000000001', 'abgesagt')).toBe(false)
    expect(V.selbstGeantwortet(U, 'tu0000000000002', 'zugesagt')).toBe(false)
    expect(V.selbstGeantwortet(U, 'tu0000000000001', 'zugesagt')).toBe(true)
    expect(V.selbstGeantwortet(U, 'tu0000000000001', 'zugesagt')).toBe(false)
    E.selbstMerken(s, 'lena00000000001', satz({ teilnehmer_id: 'lena00000000001', status: 'abgesagt' }), alt, JETZT)
    expect(V.selbstGeantwortet({ store: s, jetztMs: JETZT + E.SELBST_MS + 1 }, 'tu0000000000001', 'abgesagt')).toBe(false)
    // ohne Merker (Verwaltung, alter Hook): nie
    expect(V.selbstGeantwortet({ store: speicher(), jetztMs: JETZT }, 'tu0000000000001', 'zugesagt')).toBe(false)
  })

  it('push-versand.js nimmt bei Antworten über den Link nie den getippten Namen', () => {
    const quelle = readFileSync(new URL('../../../pb_hooks/push-versand.js', import.meta.url), 'utf8')
    const teil = quelle.slice(quelle.indexOf('case "ausbildung": {'), quelle.indexOf('case "woche":'))
    expect(teil).not.toContain('r.getString("name")')
    expect(teil).toContain('nameVon(U, "users"')
  })
})

// ── Durchsicht 04.12.2026 ────────────────────────────────────────────────────────────────────────

describe('status_am an Antworten über den Link (setzt der Hook)', () => {
  it('neue Antwort und Änderung mit Bearbeitungsschlüssel bekommen die Serverzeit', () => {
    const u = aufbau()
    const F = drossel()
    const a = anfrage({ token: TOKEN, name: 'Max Mustermann', status: 'absagen' })
    E.routeAntworten(u.U, a.e, F, JETZT)
    const satz = u.daten.ausbildungen_einladungen[0]
    expect(satz.getString('status_am')).toBe(pbZeit(JETZT))
    const b = anfrage({ token: TOKEN, name: 'Max Mustermann', status: 'zusagen', schluessel: String(a.res.body.schluessel) })
    E.routeAntworten(u.U, b.e, F, JETZT + 2 * 86_400_000 - 3_600_000)
    expect(u.daten.ausbildungen_einladungen.length).toBe(1)
    expect(satz.getString('status_am')).toBe(pbZeit(JETZT + 2 * 86_400_000 - 3_600_000))
    expect(satz.getString('status')).toBe('zusagen')
  })
  it('ohne das Feld (Skript noch nicht gelaufen): nichts gesetzt', () => {
    const u = aufbau({ statusAm: false })
    const a = anfrage({ token: TOKEN, name: 'Max Mustermann', status: 'absagen' })
    E.routeAntworten(u.U, a.e, drossel(), JETZT)
    expect(a.res.code).toBe(200)
    expect(u.daten.ausbildungen_einladungen[0].werte.status_am).toBeUndefined()
  })
  it('status_am am Eintrag: Serverzeit, sobald die Anfrage status schickt; der Wert aus der Anfrage zählt nie', () => {
    expect(E.statusAmWert('aendern', true, 'zugesagt', '2026-12-01 10:00:00.000Z', JETZT)).toBe(pbZeit(JETZT))
    // gleicher Status nochmals (Zusagen nach einer neueren Absage über den Link): auch neu
    expect(E.statusAmWert('aendern', true, 'zugesagt', pbZeit(JETZT - 1000), JETZT)).toBe(pbZeit(JETZT))
    // Anwesenheit oder Notiz ändern: bisheriger Wert bleibt
    expect(E.statusAmWert('aendern', false, 'zugesagt', '2026-12-01 10:00:00.000Z', JETZT)).toBe('2026-12-01 10:00:00.000Z')
    expect(E.statusAmWert('aendern', false, 'eingeladen', '', JETZT)).toBe('')
    expect(E.statusAmWert('anlegen', true, 'zugesagt', '', JETZT)).toBe(pbZeit(JETZT))
    expect(E.statusAmWert('anlegen', true, 'eingeladen', '', JETZT)).toBe('')
    expect(E.statusAmWert('anlegen', false, '', '', JETZT)).toBe('')
    expect([E.statusGesendet({ status: 'zugesagt' }), E.statusGesendet({ status: '' }), E.statusGesendet({ anwesenheit_status: 'da' }), E.statusGesendet({ status: null }), E.statusGesendet(null)])
      .toEqual([true, true, false, false, false])
  })
  it('statusAmSetzen am Datensatz der Anfrage (nur mit dem Feld)', () => {
    const rec = (feld: boolean, werte: Werte, vorher: Werte, body: Record<string, unknown>) => {
      const r = new Satz('ausbildungen_termine_user', 'tu1', werte)
      const alt = new Satz('ausbildungen_termine_user', 'tu1', vorher)
      const e = {
        record: Object.assign(r, { collection: () => ({ fields: { getByName: (f: string) => (feld && f === 'status_am' ? { name: f } : null) } }), original: () => alt }),
        requestInfo: () => ({ body }),
      }
      return e
    }
    const fern = '2099-01-01 00:00:00.000Z'
    const e1 = rec(true, { status: 'zugesagt', status_am: fern }, { status: 'eingeladen', status_am: '' }, { status: 'zugesagt', status_am: fern })
    E.statusAmSetzen(e1, 'aendern', JETZT)
    expect(e1.record.getString('status_am')).toBe(pbZeit(JETZT))
    const e2 = rec(true, { status: 'zugesagt', anwesenheit_status: 'da', status_am: fern }, { status: 'zugesagt', status_am: '2026-12-01 10:00:00.000Z' }, { anwesenheit_status: 'da', status_am: fern })
    E.statusAmSetzen(e2, 'aendern', JETZT)
    expect(e2.record.getString('status_am')).toBe('2026-12-01 10:00:00.000Z')
    const e3 = rec(false, { status: 'zugesagt', status_am: fern }, { status: 'eingeladen' }, { status: 'zugesagt' })
    E.statusAmSetzen(e3, 'aendern', JETZT)
    expect(e3.record.getString('status_am')).toBe(fern)
  })
  it('nur ein Superuser setzt status_am selbst (Skript trägt ältere Einträge nach); angemeldete Konten nie', () => {
    const rec = (su: boolean | 'wirft', body: Record<string, unknown>) => {
      const r = new Satz('ausbildungen_termine_user', 'tu1', { status: 'zugesagt', status_am: String(body.status_am ?? '') })
      const alt = new Satz('ausbildungen_termine_user', 'tu1', { status: 'zugesagt', status_am: '' })
      return {
        record: Object.assign(r, { collection: () => ({ fields: { getByName: (f: string) => (f === 'status_am' ? { name: f } : null) } }), original: () => alt }),
        requestInfo: () => ({ body }),
        hasSuperuserAuth: () => { if (su === 'wirft') throw new Error('x'); return su },
      }
    }
    const nachgetragen = '2026-11-20 08:00:00.000Z'
    const s1 = rec(true, { status_am: nachgetragen })
    E.statusAmSetzen(s1, 'aendern', JETZT)
    expect(s1.record.getString('status_am')).toBe(nachgetragen)
    // Konto (kein Superuser) mit demselben Wert: der bisherige bleibt
    const s2 = rec(false, { status_am: nachgetragen })
    E.statusAmSetzen(s2, 'aendern', JETZT)
    expect(s2.record.getString('status_am')).toBe('')
    const s3 = rec('wirft', { status_am: nachgetragen })
    E.statusAmSetzen(s3, 'aendern', JETZT)
    expect(s3.record.getString('status_am')).toBe('')
    // Superuser ohne status_am, aber mit status: Serverzeit wie bei allen
    const s4 = rec(true, { status: 'abgesagt' })
    E.statusAmSetzen(s4, 'aendern', JETZT)
    expect(s4.record.getString('status_am')).toBe(pbZeit(JETZT))
  })
})

describe('Schlüssel des Links gehört genau einem Termin', () => {
  const B_TOKEN = '0b1b2c3d4e5f60718293a4b5c6d7e8f90123'
  function zweiOrgs() {
    const u = aufbau()
    u.termin('terbeispiel0001', { name: 'Reanimation', start_datetime: '2026-12-09 17:00:00.000Z', status: 'geplant', organization_id: 'orgbeispiel0001', einladung_token: B_TOKEN })
    u.link(B_TOKEN, 'terbeispiel0001')
    return u
  }
  it('trägt ein zweiter Termin denselben Schlüssel (ohne eindeutigen Index), gilt er für keinen', () => {
    const u = zweiOrgs()
    u.daten.ausbildungen_termine[0].set('einladung_token', B_TOKEN)
    const { e, res } = anfrage({ token: B_TOKEN })
    E.routeLesen(u.U, e, drossel(), JETZT)
    expect([res.code, res.body.grund]).toEqual([404, 'nicht_gefunden'])
    const a = anfrage({ token: B_TOKEN, name: 'Paula Probe', status: 'zusagen' })
    E.routeAntworten(u.U, a.e, drossel(), JETZT)
    expect([a.res.code, a.res.body.grund]).toEqual([404, 'nicht_gefunden'])
    expect(u.daten.ausbildungen_einladungen.length).toBe(0)
  })
  it('tokenBelegt: Schlüssel eines anderen Termins oder eines alten Links eines anderen Termins', () => {
    const u = zweiOrgs()
    // Musterstadt will den Schlüssel von Beispielhausen an A1 setzen
    expect(E.tokenBelegt(u.U, 'ter000000000001', B_TOKEN)).toBe(true)
    // Beispielhausen erzeugt einen neuen Link; der alte bleibt in der Liste der Links an seinem Termin
    u.daten.ausbildungen_termine[1].set('einladung_token', 'neuerschluessel000000000000000000000b')
    expect(E.tokenBelegt(u.U, 'ter000000000001', B_TOKEN)).toBe(true)
    // auch mit einem selbst angelegten Eintrag in der Liste der Links für A1
    u.link(B_TOKEN, 'ter000000000001')
    expect(E.tokenBelegt(u.U, 'ter000000000001', B_TOKEN)).toBe(true)
    // eigener neuer Schlüssel (Eintrag nur für diesen Termin): frei; leer: frei
    u.link('eigenerschluessel0000000000000000000a', 'ter000000000001')
    expect(E.tokenBelegt(u.U, 'ter000000000001', 'eigenerschluessel0000000000000000000a')).toBe(false)
    expect(E.tokenBelegt(u.U, 'ter000000000001', '')).toBe(false)
    // der eigene, schon gesetzte Schlüssel des Termins selbst ist frei
    expect(E.tokenBelegt(u.U, 'ter000000000001', TOKEN)).toBe(false)
  })
  it('tokenBelegt: auch ein alter Schlüssel, der nur noch an Antworten eines anderen Termins steht', () => {
    const u = zweiOrgs()
    const ALT_B = '0c1b2c3d4e5f60718293a4b5c6d7e8f90123'
    // älterer Link von Beispielhausen, nie in ausbildungen_einladungs_tokens, aber mit einer Antwort
    u.daten.ausbildungen_einladungen.push(new Satz('ausbildungen_einladungen', 'antalt000000001', { token: ALT_B, termin_id: 'terbeispiel0001', name: 'Paula Probe', status: 'zusagen' }))
    expect(E.tokenBelegt(u.U, 'ter000000000001', ALT_B)).toBe(true)
    expect(E.tokenBelegt(u.U, 'terbeispiel0001', ALT_B)).toBe(false)
  })
  it('tokenPruefen lehnt vor dem Speichern mit deutscher Meldung ab; unverändert oder frei geht', () => {
    const u = zweiOrgs()
    const versuch = (neu: string, vorher: string, art = 'aendern') => {
      const r = new Satz('ausbildungen_termine', 'ter000000000001', { einladung_token: neu })
      const alt = new Satz('ausbildungen_termine', 'ter000000000001', { einladung_token: vorher })
      const res: Antwort = { code: 0, body: {} }
      const e = { record: Object.assign(r, { original: () => alt }), json: (c: number, b: Record<string, unknown>) => { res.code = c; res.body = b } }
      return { abgelehnt: E.tokenPruefen(u.U, e, art), res }
    }
    const a = versuch(B_TOKEN, TOKEN)
    expect(a.abgelehnt).toBe(true)
    expect([a.res.code, a.res.body.grund]).toEqual([400, 'token_belegt'])
    expect(String(a.res.body.message)).toMatch(/anderen Termin/)
    expect(versuch(TOKEN, TOKEN).abgelehnt).toBe(false)
    expect(versuch('', TOKEN).abgelehnt).toBe(false)
    u.link('eigenerschluessel0000000000000000000a', 'ter000000000001')
    expect(versuch('eigenerschluessel0000000000000000000a', TOKEN).abgelehnt).toBe(false)
    expect(versuch(B_TOKEN, '', 'anlegen').abgelehnt).toBe(true)
  })
})

describe('Felder nur für die Verwaltung', () => {
  const morgen = pbZeit(JETZT + 86_400_000)
  const gestern = pbZeit(JETZT - 86_400_000)
  it('verwaltetWieRegel wie VERWALTEN (Supervisor, Leitung, Recht auch befristet, nie Teilnehmende)', () => {
    const fall = (u: Record<string, unknown> | null) => E.verwaltetWieRegel(u, JETZT)
    expect(fall({ role: 'admin' })).toBe(true)
    expect(fall({ role: 'benutzer', permissions: { ausbildungen_manage: true } })).toBe(true)
    expect(fall({ role: 'benutzer', temp_permissions: { ausbildungen_manage: { until: morgen } } })).toBe(true)
    expect(fall({ role: 'benutzer', temp_permissions: { ausbildungen_manage: { until: gestern } } })).toBe(false)
    expect(fall({ role: 'benutzer', temp_permissions: { ausbildungen_manage: { until: new Date(JETZT + 86_400_000).toISOString() } } })).toBe(false)
    expect(fall({ role: 'benutzer', permissions: { ausbildungen_manage: 'true' } })).toBe(false)
    expect(fall({ role: 'teilnehmer', permissions: { ausbildungen_manage: true } })).toBe(false)
    expect(fall({ role: 'teilnehmer', supervisor: true })).toBe(true)
    expect(fall({ role: 'benutzer' })).toBe(false)
    expect(fall(null)).toBe(false)
  })
  it('verborgenFuer: ohne Anmeldung, Mitglieder und Teilnehmende ja; Verwaltung und Superuser nein', () => {
    expect(E.verborgenFuer(null, JETZT)).toBe(true)
    expect(E.verborgenFuer({ role: 'teilnehmer' }, JETZT)).toBe(true)
    expect(E.verborgenFuer({ role: 'benutzer' }, JETZT)).toBe(true)
    expect(E.verborgenFuer({ role: 'admin' }, JETZT)).toBe(false)
    expect(E.verborgenFuer({ superuser: true }, JETZT)).toBe(false)
  })
  it('kontoAusAuth liest Rechte als Text (auch doppelt kodiert); Superuser erkannt', () => {
    const auth = (werte: Werte, sammlung = 'users') => Object.assign(new Satz(sammlung, 'u1', werte), {
      getBool: (f: string) => werte[f] === true, collection: () => ({ name: sammlung }),
    })
    expect(E.kontoAusAuth(auth({ role: 'benutzer', permissions: '{"ausbildungen_manage":true}' }))).toMatchObject({ role: 'benutzer', permissions: { ausbildungen_manage: true } })
    expect(E.kontoAusAuth(auth({ role: 'benutzer', permissions: JSON.stringify('{"ausbildungen_manage":true}') })).permissions).toEqual({ ausbildungen_manage: true })
    expect(E.kontoAusAuth(auth({ role: 'benutzer', permissions: 'kaputt' })).permissions).toEqual({})
    expect(E.kontoAusAuth(auth({}, '_superusers'))).toEqual({ superuser: true })
    expect(E.kontoAusAuth(null)).toBeNull()
  })
  it('Liste der Felder: Dozenten-Info, Notizen, Dozenten-Dateien, Schlüssel des Links; nie die für Teilnehmende', () => {
    for (const f of ['lernkonzept', 'notizen', 'dozent_todos', 'dozent_aufgaben', 'co_dozenten', 'dateien', 'dateien_links', 'dateien_names', 'einladung_token'])
      expect(E.NUR_VERWALTUNG).toContain(f)
    for (const f of ['name', 'teilnehmer_info', 'anhang', 'anhang_links', 'anhang_names', 'description', 'start_datetime', 'status'])
      expect(E.NUR_VERWALTUNG).not.toContain(f)
    // einladung.pb.js nennt dieselbe Liste als Rückfall, falls die Rechnung nicht lädt
    const pb = readFileSync(new URL('../../../pb_hooks/einladung.pb.js', import.meta.url), 'utf8')
    expect(pb).toContain('let namen = ' + JSON.stringify(E.NUR_VERWALTUNG).replace(/,/g, ', '))
  })
  it('listParameter liest filter und sort aus requestInfo().query (auf 0.23.4 ließ url.query().get den Filter durch)', () => {
    expect(E.listParameter({ requestInfo: () => ({ query: { filter: 'lernkonzept ~ "a"', sort: '-name', page: '1' } }) }))
      .toEqual({ filter: 'lernkonzept ~ "a"', sort: '-name' })
    expect(E.listParameter({ requestInfo: () => ({ query: { filter: ['a = 1', 'notizen ~ "x"'] } }) }))
      .toEqual({ filter: 'a = 1 notizen ~ "x"', sort: '' })
    expect(E.listParameter({ requestInfo: () => ({ query: {} }) })).toEqual({ filter: '', sort: '' })
    expect(E.listParameter({ requestInfo: () => { throw new Error('x') } })).toEqual({ filter: '', sort: '' })
    const pb = readFileSync(new URL('../../../pb_hooks/einladung.pb.js', import.meta.url), 'utf8')
    expect(pb).toContain('E.listParameter(e)')
    expect(pb).not.toContain('url.query()')
  })
  it('nenntVerborgenesFeld: Filter und Sortierung über diese Felder, auch über Pfade aus anderen Sammlungen', () => {
    const T = 'ausbildungen_termine'
    expect(E.nenntVerborgenesFeld(T, 'lernkonzept ~ "Prüfung"')).toBe(true)
    expect(E.nenntVerborgenesFeld(T, '(id = "x" || LERNKONZEPT~"a%")')).toBe(true)
    expect(E.nenntVerborgenesFeld(T, '-dateien,name')).toBe(true)
    expect(E.nenntVerborgenesFeld(T, 'einladung_token != ""')).toBe(true)
    expect(E.nenntVerborgenesFeld('ausbildungen_termine_user', 'termin_id.lernkonzept ~ "a"')).toBe(true)
    expect(E.nenntVerborgenesFeld('ausbildungen_dokumente', 'termin_id . dateien:length > 0')).toBe(true)
    expect(E.nenntVerborgenesFeld('users', '@collection.ausbildungen_termine.notizen ?~ "x"')).toBe(true)
    expect(E.nenntVerborgenesFeld('organizations', 'ausbildungen_termine_via_organization_id.dozent_todos ~ "x"')).toBe(true)
    // was die App filtert, bleibt erlaubt
    expect(E.nenntVerborgenesFeld(T, 'id = "a" || id = "b"')).toBe(false)
    expect(E.nenntVerborgenesFeld('ausbildungen_termine_user', 'teilnehmer_id = "x"')).toBe(false)
    expect(E.nenntVerborgenesFeld('users', 'notizen ~ "x"')).toBe(false)
    expect(E.nenntVerborgenesFeld(T, 'anhang_links != ""')).toBe(false)
    expect(E.nenntVerborgenesFeld(T, '')).toBe(false)
    expect(E.nenntVerborgenesFeld(T, null)).toBe(false)
  })
  it('realtimeThema: Sammlung und entschlüsselter Text mit Filter', () => {
    const t = E.realtimeThema('ausbildungen_termine/*?options=' + encodeURIComponent(JSON.stringify({ query: { filter: 'lernkonzept ~ "a"' } })))
    expect(t.sammlung).toBe('ausbildungen_termine')
    expect(E.nenntVerborgenesFeld(t.sammlung, t.text)).toBe(true)
    const ok = E.realtimeThema('ausbildungen_termine/abc123')
    expect(E.nenntVerborgenesFeld(ok.sammlung, ok.text)).toBe(false)
  })
  it('realtimeThema: versteckte Schreibweisen und Kennung statt Name (25.12.2026)', () => {
    const roh = (o: string) => 'ausbildungen_termine/*?options=' + encodeURIComponent(o)
    for (const thema of [
      roh('{"query":{"filter":"lern\\u006bonzept ~ \\"a\\""}}'),
      roh('{"query":{"filter":"lern\\u006Bonzept ~ \\"a\\""},"query":{}}'),
      'ausbildungen_termine/*?options=%7B%22x%22%3A%22%C3%28%22%2C%22query%22%3A%7B%22filter%22%3A%22lern%6Bonzept%20~%20%5C%22a%5C%22%22%7D%7D', // ungültiges UTF-8
    ]) {
      const t = E.realtimeThema(thema)
      expect(E.nenntVerborgenesFeld(t.sammlung, t.text), thema).toBe(true)
    }
    const k = E.realtimeThema('pbc_123/*?options=' + encodeURIComponent('{"query":{"filter":"lernkonzept ~ 1"}}'), (x: string) => (x === 'pbc_123' ? 'ausbildungen_termine' : ''))
    expect(k.sammlung).toBe('ausbildungen_termine')
    expect(E.nenntVerborgenesFeld(k.sammlung, k.text)).toBe(true)
    expect(E.realtimeThema('chat_messages/*', () => '').sammlung).toBe('chat_messages')
  })
  it('GET /einladung/fassung meldet den Schutz und das Feld status_am', () => {
    const u = aufbau()
    const { e, res } = anfrage(null)
    E.routeFassung(u.U, e, true)
    expect(res.body).toMatchObject({ fassung: 2, schluesselfeld: true, status_am: true, push_selbst: true, verborgen: true })
  })
})
