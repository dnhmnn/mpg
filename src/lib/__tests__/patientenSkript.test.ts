// Punkt 2 (19.12.2026): scripts/patienten-regeln.py härtet die Regeln von patients und access_logs. Die alten Werte im
// Skript müssen genau der Stand in Produktion sein (nur von dort aus ändert es), die Ziel-Regeln wörtlich in
// docs/pocketbase-regeln.md stehen, und die Sicherung kommt vor dem ersten PATCH. Dazu die App: PatientView ohne
// eigenen Weg (kein patients, kein access_logs, kein localStorage), die Einsatz-Ansicht lädt Protokolle nur mit fields.
// Und scripts/patienten-pruefen.py selbsttest (über python3; ohne python3 übersprungen).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { POSTEN } from '../../pages/public/doku/besatzung'
import { darfPatienten } from '../apps'
import { darfPatientennamen } from '../../pages/einsaetze/logik'
import { istMeinProtokoll } from '../formular/absender'
import type { User } from '../../types'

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
const KONTO = `${AKTIV} && @request.auth.role != "teilnehmer" && @request.auth.organization_id != "" && organization_id = @request.auth.organization_id`
/** Owner, 25.12.2026: Berechtigte in Patienten, Mannschaft, Verfasser; sonst niemand */
const BERECHTIGT = '@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.patienten = true || (@request.auth.temp_permissions.patienten.until ~ " " && @request.auth.temp_permissions.patienten.until > @now)'
const MANNSCHAFT = POSTEN.map((p) => `payload.mannschaft.${p.pos}.id = @request.auth.id`).join(' || ')
const VERFASSER = 'payload.absender.id = @request.auth.id && payload.absender.status = absender_status && (absender_status = "bestaetigt" || absender_status = "nicht_bestaetigt" || (absender_status = "ausstehend" && payload.absender.zurueckgewiesen.id != @request.auth.id))'
/** Nur im Sanitätsdienst: wer am Fall mitgeschrieben hat (Owner, 25.12.2026) */
const SCHREIBER = 'payload.sanitaetsdienst.schreiber ~ @request.auth.id'
const LESEN = `${KONTO} && (${BERECHTIGT} || ${MANNSCHAFT} || ${SCHREIBER} || (${VERFASSER}))`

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

  it('Ziel-Regeln: aktiv, keine Teilnehmenden, eigene (nicht leere) Organisation; Lesen und Ändern nur Berechtigte, Mannschaft, Verfasser; Löschen nur Supervisor', () => {
    const z = block('ZIEL')
    expect(z).toEqual({
      patients: {
        listRule: LESEN,
        viewRule: LESEN,
        updateRule: `${LESEN} && @request.body.organization_id:isset = false`,
        deleteRule: `${KONTO} && @request.auth.supervisor = true`,
      },
      access_logs: { createRule: null },
    })
    // Anlegen in patients bleibt (öffentlich bis nach dem 31.01.2027), gesperrt heißt null, nie ""
    expect('createRule' in z.patients).toBe(false)
    for (const r of Object.values(z.patients)) expect(r).not.toBe('')
    // Bausteine wie bei access_logs in Produktion
    expect(AKTIV + ' && @request.auth.role != "teilnehmer"').toBe(bausteine().AKTIV + ' && ' + bausteine().MITGLIED)
  })

  it('ändert auch von den beiden früheren Fassungen (19.12. und 25.12.2026) aus, sonst von nichts anderem', () => {
    expect(block('PUNKT2')).toEqual({ patients: { listRule: KONTO, viewRule: KONTO, updateRule: `${KONTO} && @request.body.organization_id:isset = false` } })
    const vorher = LESEN.replace(`${SCHREIBER} || `, '')
    expect(vorher).not.toContain('sanitaetsdienst')
    expect(block('OHNE_SCHREIBER')).toEqual({ patients: { listRule: vorher, viewRule: vorher, updateRule: `${vorher} && @request.body.organization_id:isset = false` } })
    expect(funktion(SKRIPT, 'plan')).toContain('not any(gleich(alt, f.get(name, {}).get(k, PROD[name][k])) for f in (PUNKT2, OHNE_SCHREIBER))')
    // Ohne absender_status oder mit payload als Text sähe der Verfasser nichts mehr: dann ändert es nichts
    expect(SKRIPT).toContain('PATIENTS_FELDER = {"organization_id": "", "payload": "json", "absender_status": ""}')
  })

  it('Berechtigte in der App wie in der Regel; „meine Protokolle“ in Unitas nie weiter als die Regel', () => {
    const u = (x: Partial<User>) => ({ id: 'ich', permissions: {}, ...x }) as User
    const bis = (ms: number) => ({ patienten: { until: new Date(Date.now() + ms).toISOString().replace('T', ' ') } })
    for (const [x, ja] of [
      [{ supervisor: true }, true], [{ role: 'admin' }, true], [{ permissions: { patienten: true } }, true], [{ temp_permissions: bis(6e4) }, true],
      [{ temp_permissions: bis(-6e4) }, false], [{ permissions: { einsaetze: true, dashboard: true } }, false], [{ role: 'mpg' }, false], [{}, false],
    ] as [Partial<User>, boolean][]) {
      expect(darfPatienten(u(x)), JSON.stringify(x)).toBe(ja)
      expect(darfPatientennamen(u(x)), JSON.stringify(x)).toBe(ja)
    }
    expect(darfPatienten(null)).toBe(false)
    for (const p of POSTEN) expect(istMeinProtokoll({ mannschaft: { [p.pos]: { id: 'ich', name: 'Anna Beispiel' } } }, 'ich')).toBe(true)
    for (const [status, mein] of [['bestaetigt', true], ['nicht_bestaetigt', true], ['ausstehend', false], ['ohne_unterschrift', false], ['ohne_konto', false]] as const) {
      expect(istMeinProtokoll({ absender: { id: 'ich', name: 'Anna Beispiel', status } }, 'ich'), status).toBe(mein)
      if (mein) expect(VERFASSER).toContain(`absender_status = "${status}"`)
    }
    expect(istMeinProtokoll({ sanitaetsdienst: { schreiber: ['ich'] } }, 'ich')).toBe(true)
    expect(istMeinProtokoll({ sanitaetsdienst: { schreiber: ['andere'], geschrieben: [{ name: 'Anna Beispiel' }] } }, 'ich')).toBe(false)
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
    expect(SKRIPT).toContain('USERS_FELDER = ["organization_id", "role", "supervisor", "disabled", "expires_at", "permissions", "temp_permissions"]')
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

  it('Seite Patienten und Glocke: alle Protokolle nur für Berechtigte', () => {
    expect(VERWALTUNG).toContain('const berechtigt = darfPatienten(user)')
    expect(VERWALTUNG).toContain('if (user && berechtigt) loadOpenData()')
    expect(VERWALTUNG.indexOf('if (!berechtigt) {')).toBeGreaterThan(0)
    expect(VERWALTUNG.indexOf('if (!berechtigt) {')).toBeLessThan(VERWALTUNG.indexOf('titel="Patienten" unter={user?.organization_name || \'Responda\'} zurueck={() => navigate(\'/hub\')} zurueckLabel="Zurück zur Übersicht"'))
    const glocke = readFileSync(new URL('../../pages/hub/useNeuigkeiten.ts', import.meta.url), 'utf8')
    expect(glocke).toContain("enabled('patienten') && darfPatienten(user)")
    expect(glocke).toContain("enabled('patienten') && !darfPatienten(user)")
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
