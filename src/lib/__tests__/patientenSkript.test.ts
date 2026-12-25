// Punkt 2 (19.12.2026): scripts/patienten-regeln.py härtet die Regeln von patients und access_logs. Die alten Werte im
// Skript müssen genau der Stand in Produktion sein (nur von dort aus ändert es), die Ziel-Regeln wörtlich in
// docs/pocketbase-regeln.md stehen, und die Sicherung kommt vor dem ersten PATCH. Dazu die App: PatientView ohne
// eigenen Weg (kein patients, kein access_logs, kein localStorage), die Einsatz-Ansicht lädt Protokolle nur mit fields.
// Und scripts/patienten-pruefen.py selbsttest (über python3; ohne python3 übersprungen).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SKRIPT = readFileSync(new URL('../../../scripts/patienten-regeln.py', import.meta.url), 'utf8')
const PRUEFEN = readFileSync(new URL('../../../scripts/patienten-pruefen.py', import.meta.url), 'utf8')
const DOKU = readFileSync(new URL('../../../docs/pocketbase-regeln.md', import.meta.url), 'utf8')
const VIEW = readFileSync(new URL('../../pages/public/PatientView.tsx', import.meta.url), 'utf8')
const DETAIL = readFileSync(new URL('../../pages/einsaetze/detail.tsx', import.meta.url), 'utf8')
const VERWALTUNG = readFileSync(new URL('../../pages/patienten/Patienten.tsx', import.meta.url), 'utf8')

/** Stand in Produktion (Ausgabe von scripts/patienten-pruefen.py am 15.12.2026) */
const PRODUKTION = {
  patients: {
    listRule: '@request.auth.organization_id = organization_id',
    viewRule: '@request.auth.organization_id = organization_id',
    updateRule: '@request.auth.organization_id = organization_id',
    deleteRule: '@request.auth.supervisor = true || @request.auth.role = "mpg"',
  },
  access_logs: {
    createRule: '@request.body.organization_id != "" && @request.body.access_code != "" && (@request.body.event = "granted" || @request.body.event = "dob_failed" || @request.body.event = "locked" || @request.body.event = "expired")',
  },
}

const AKTIV = '@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now)'
const LESEN = `${AKTIV} && @request.auth.role != "teilnehmer" && @request.auth.organization_id != "" && organization_id = @request.auth.organization_id`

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

function bausteine(): Record<string, string> {
  const b: Record<string, string> = {}
  for (const z of SKRIPT.split('\n')) {
    const m = /^([A-Z_]+) = (f?['"].*['"])\s*$/.exec(z)
    if (m) b[m[1]] = wert(m[2], b)
  }
  return b
}

function block(name: string): Record<string, Record<string, string | null>> {
  const b = bausteine()
  const m = new RegExp(`^${name} = \\{([\\s\\S]*?)^\\}`, 'm').exec(SKRIPT)
  if (!m) throw new Error(`${name} fehlt im Skript`)
  const aus: Record<string, Record<string, string | null>> = {}
  for (const s of m[1].matchAll(/^ {4}"(\w+)": \{([\s\S]*?)^ {4}\},/gm)) {
    const r: Record<string, string | null> = {}
    for (const x of s[2].matchAll(/"(\w+Rule)": (None|[A-Z_]+|f?(['"]).*?\3),?\s*$/gm)) {
      r[x[1]] = x[2] === 'None' ? null : /^[A-Z_]+$/.test(x[2]) ? b[x[2]] : wert(x[2], b)
    }
    aus[s[1]] = r
  }
  return aus
}

function abschnitt(titel: string): string {
  const a = DOKU.indexOf(titel)
  if (a < 0) throw new Error(`Abschnitt fehlt: ${titel}`)
  const b = DOKU.indexOf('\n## ', a + titel.length)
  return DOKU.slice(a, b < 0 ? undefined : b)
}

/** Funktion aus dem Python-Skript (bis zur nächsten Funktion auf oberster Ebene) */
function funktion(quelle: string, name: string): string {
  const a = quelle.indexOf(`\ndef ${name}(`)
  if (a < 0) throw new Error(`Funktion fehlt: ${name}`)
  const b = quelle.indexOf('\ndef ', a + 5)
  return quelle.slice(a, b < 0 ? undefined : b)
}

describe('scripts/patienten-regeln.py', () => {
  it('alte Werte sind genau der Stand in Produktion', () => {
    expect(block('PROD')).toEqual(PRODUKTION)
  })

  it('Ziel-Regeln: aktiv, keine Teilnehmenden, eigene (nicht leere) Organisation; Ändern ohne Wechsel, Löschen nur Supervisor', () => {
    const z = block('ZIEL')
    expect(z).toEqual({
      patients: {
        listRule: LESEN,
        viewRule: LESEN,
        updateRule: `${LESEN} && @request.body.organization_id:isset = false`,
        deleteRule: `${LESEN} && @request.auth.supervisor = true`,
      },
      access_logs: { createRule: null },
    })
    // Anlegen in patients bleibt (öffentlich bis nach dem 31.01.2027), gesperrt heißt null, nie ""
    expect('createRule' in z.patients).toBe(false)
    for (const r of Object.values(z.patients)) expect(r).not.toBe('')
    // Bausteine wie bei access_logs in Produktion
    expect(AKTIV + ' && @request.auth.role != "teilnehmer"').toBe(bausteine().AKTIV + ' && ' + bausteine().MITGLIED)
  })

  it('Regeln wörtlich in der Doku (Abschnitt „Patientenzugang“, „Regeln (Punkt 2)“), dazu der Stand vorher', () => {
    const doku = abschnitt('## Patientenzugang')
    expect(doku).toContain('### Regeln (Punkt 2)')
    const z = block('ZIEL')
    for (const [s, regeln] of Object.entries(z)) for (const [k, r] of Object.entries(regeln)) {
      if (r !== null) expect(doku, `${s}.${k}`).toContain('```\n' + r + '\n```')
    }
    for (const [s, regeln] of Object.entries(PRODUKTION)) for (const [k, r] of Object.entries(regeln)) expect(doku, `vorher ${s}.${k}`).toContain(r)
    for (const t of ['### Filter über Verweise', '### Weitere Sammlungen mit Patientendaten', '### Offen (Owner)']) expect(doku).toContain(t)
  })

  it('sichert vor dem ersten PATCH in eine neue Datei (open x); ändert nur, was genau der Produktion entspricht', () => {
    const setzen = funktion(SKRIPT, 'setzen_mit_sicherung')
    const sichern = setzen.indexOf('open(datei, "x")')
    expect(sichern).toBeGreaterThan(0)
    expect(setzen.indexOf('anfrage("PATCH"')).toBeGreaterThan(sichern)
    expect(setzen).toContain('sys.exit(1)')
    // PATCH nur dort und beim Zurück
    const ohne = SKRIPT.replace(setzen, '').replace(funktion(SKRIPT, 'zurueck'), '')
    expect(ohne).not.toContain('anfrage("PATCH"')
    const plan = funktion(SKRIPT, 'plan')
    expect(plan).toContain('gleich(alt, PROD[name][k])')
    // access_logs nur mit laufendem Patientenzugang (404 MIT grund), 429 zählt nicht
    expect(plan).toContain('not hook_ok')
    const hook = funktion(SKRIPT, 'hook_pruefen')
    expect(hook).toContain('s == 404 and isinstance(d, dict) and d.get("grund")')
    expect(SKRIPT).toContain('"patienten-regeln-vorher-"')
    // Vorher die Felder an users
    expect(SKRIPT).toContain('USERS_FELDER = ["organization_id", "role", "supervisor", "disabled", "expires_at"]')
  })
})

describe('App ohne eigenen Weg an Patientendaten', () => {
  it('PatientView: kein patients, kein access_logs, kein localStorage; ohne Route „Keine Verbindung“', () => {
    expect(VIEW).not.toMatch(/collection\(\s*['"]patients['"]/)
    expect(VIEW).not.toMatch(/collection\(\s*['"]access_logs['"]/)
    expect(VIEW).not.toContain('localStorage')
    expect(VIEW).toMatch(/case 'alter_server': setStatus\('error'\)/)
    expect(VIEW).toContain('Keine Verbindung')
    expect(VIEW).toContain('Erneut versuchen')
  })

  it('Einsatz-Ansicht lädt Protokolle nur mit fields (protokollFelder), Namen nur mit Recht', () => {
    const aufrufe = [...DETAIL.matchAll(/collection\('patients'\)[^\n]*/g)].map((m) => m[0])
    expect(aufrufe.length).toBeGreaterThan(0)
    for (const a of aufrufe) expect(a).toContain('fields: protokollFelder(namen)')
    expect(DETAIL).toContain('const namen = darfPatientennamen(user)')
    expect(DETAIL).toContain('protokollKuerzen(x, namen)')
  })

  it('Verwaltung: Löschen nur für den Supervisor, „gelöscht“ erst nach dem Löschen, Fehler gezählt', () => {
    expect(VERWALTUNG).toContain('const darfLoeschen = user?.supervisor === true')
    expect(VERWALTUNG).toContain("{darfLoeschen && <button className=\"pat-btn danger\" onClick={() => deleteRecord(")
    const loeschen = VERWALTUNG.slice(VERWALTUNG.indexOf('async function deleteRecord('), VERWALTUNG.indexOf('async function deleteOldRecords('))
    expect(loeschen.indexOf(".delete(id)")).toBeLessThan(loeschen.indexOf("auditLog('gelöscht'"))
    const alt = VERWALTUNG.slice(VERWALTUNG.indexOf('async function deleteOldRecords('), VERWALTUNG.indexOf('const archiveByYear'))
    expect(alt.indexOf('.delete(r.id)')).toBeLessThan(alt.indexOf("auditLog('gelöscht (Aufbewahrungsfrist)'"))
    expect(alt).not.toContain('.catch(() => {})')
    expect(alt).toContain('fehler++')
  })
})

describe('scripts/patienten-pruefen.py', () => {
  const python = spawnSync('python3', ['--version']).status === 0
  it.skipIf(!python)('selbsttest (Zerlegen an && und ||, Ziel-Regeln ohne Warnung, Produktion mit allen, Sammlungen wie im Hook)', () => {
    const r = spawnSync('python3', ['-B', fileURLToPath(new URL('../../../scripts/patienten-pruefen.py', import.meta.url)), 'selbsttest'], { encoding: 'utf8' })
    expect(r.stdout + r.stderr).toMatch(/selbsttest: \d+ Prüfungen bestanden/)
    expect(r.status).toBe(0)
  })

  it('liest nur (kein PATCH, POST nur an die Route und die Anmeldung) und zeigt keine Inhalte', () => {
    expect(PRUEFEN).not.toContain('"PATCH"')
    expect(PRUEFEN).not.toContain('"DELETE"')
    const posts = [...PRUEFEN.matchAll(/anfrage\("POST", "([^"]+)"/g)].map((m) => m[1])
    expect(new Set(posts)).toEqual(new Set(['/api/collections/_superusers/auth-with-password', '/api/responda/patientenzugang']))
  })
})
