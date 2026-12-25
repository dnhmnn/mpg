// Punkt 2 (19.12.2026): Filter, Sortierung und expand über Verweise auf Patientendaten
// (pb_hooks/patientenzugang-regeln.js; der Hook pb_hooks/patientenzugang.pb.js lehnt sie für alle außer dem
// Superuser ab, bevor PocketBase abfragt). PocketBase 0.23.4 prüft bei Rückverweisen (…_via_…), Relationen mit
// Punkt und @collection die Regeln der Zielsammlung nicht: Über die öffentliche Sammlung organizations ließ sich
// „patients_via_organization_id.payload ?~ "Erika"“ ohne Anmeldung Zeichen für Zeichen erraten (Probe 19.12.2026).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const modul = { exports: {} as Record<string, unknown> }
runInNewContext(readFileSync(new URL('../../../pb_hooks/patientenzugang-regeln.js', import.meta.url), 'utf8'), { module: modul, exports: modul.exports })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Z = modul.exports as any
const HOOK = readFileSync(new URL('../../../pb_hooks/patientenzugang.pb.js', import.meta.url), 'utf8')

/** Aufbau wie in Produktion denkbar (organization_id als Relation), dazu Relationen in Patientendaten und Sichten */
const SAMMLUNGEN = [
  { id: 'pbc_org', name: 'organizations', type: 'base', fields: [{ name: 'org_name', type: 'text' }] },
  { id: '_pb_users_auth_', name: 'users', type: 'auth', fields: [{ name: 'organization_id', type: 'relation', collectionId: 'pbc_org' }] },
  { id: 'pbc_pat', name: 'patients', type: 'base', fields: [{ name: 'organization_id', type: 'relation', collectionId: 'pbc_org' }, { name: 'payload', type: 'json' }] },
  { id: 'pbc_acc', name: 'access_logs', type: 'base', fields: [{ name: 'patient_id', type: 'relation', collectionId: 'pbc_pat' }] },
  { id: 'pbc_aud', name: 'audit_logs', type: 'base', fields: [{ name: 'user_id', type: 'relation', collectionId: '_pb_users_auth_' }] },
  { id: 'pbc_ein', name: 'einsaetze', type: 'base', fields: [{ name: 'protokoll_id', type: 'relation', collectionId: 'pbc_pat' }] },
  { id: 'pbc_ber', name: 'einsatz_berichte', type: 'base', fields: [{ name: 'einsatz_id', type: 'relation', collectionId: 'pbc_ein' }] },
  { id: 'pbc_pers', name: 'einsatz_personen', type: 'base', fields: [{ name: 'user_id', type: 'relation', collectionId: '_pb_users_auth_' }, { name: 'einsatz_id', type: 'relation', collectionId: 'pbc_ein' }] },
  { id: 'pbc_sf', name: 'sanitaet_faelle', type: 'base', fields: [] },
  { id: 'pbc_v1', name: 'v_protokolle', type: 'view', viewQuery: 'SELECT p.id, p.status FROM "Patients" p', fields: [] },
  { id: 'pbc_v2', name: 'v_zahlen', type: 'view', viewQuery: 'SELECT id, status FROM v_protokolle', fields: [] },
  { id: 'pbc_v3', name: 'v_orgs', type: 'view', viewQuery: 'SELECT id, org_name FROM organizations', fields: [] },
]
const SCHEMA = Z.schemaAus(SAMMLUNGEN)
const pfad = (text: string, start = 'organizations', auth = 'users') => Z.nenntPatientenPfad(text, start, SCHEMA, auth)
const gesperrt = (paare: [string, string][], start = 'organizations') => Z.pfadGesperrt(paare, start, SCHEMA, 'users')
const sdk = (sammlung: string, optionen: unknown) => `${sammlung}/*?options=${encodeURIComponent(JSON.stringify(optionen))}`

describe('Verweise auf Patientendaten: gesperrt', () => {
  it('Rückverweise …_via_… (auch über die Kennung, Groß/Klein egal, mit :length und ?~)', () => {
    for (const t of [
      'patients_via_organization_id.payload ?~ "Erika"',
      'patients_via_organization_id.id != ""',
      'PATIENTS_via_organization_id.id != ""',
      'Patients_via_organization_id.payload ~ "1980-02"',
      'pbc_pat_via_organization_id.id != ""',
      'PBC_PAT_via_organization_id.id != ""',
      'patients_via_organization_id:length > 0',
      'access_logs_via_patient_id:length > 2',
      'audit_logs_via_user_id.id != ""',
      'patient_docs_nacherfassung_via_organization_id.id != ""',
      'sanitaet_faelle_via_stelle_id.id != ""',
      'id != "" && (org_name = "x" || patients_via_organization_id.status = "offen")',
    ]) expect(pfad(t), t).toBe(true)
  })

  it('@collection auf Patientendaten (auch mit Alias, „ſ“ wie Go: strings.EqualFold, Sichten)', () => {
    for (const t of [
      '@collection.patients.payload ~ "x"',
      '@collection.Patients:p.id != ""',
      '@collection.patientſ.id != ""',
      '@collection.pbc_pat.id != ""',
      '@collection.v_protokolle.status = "offen"',
      '@collection.v_zahlen.id != ""',
      '@collection.sanitaet_stellen.id != ""',
      '@collection.einsaetze.protokoll_id.payload ~ "x"',
    ]) expect(pfad(t), t).toBe(true)
  })

  it('Relationen mit Punkt in Patientendaten, auch über mehrere Stufen und ab @request.auth', () => {
    expect(pfad('protokoll_id.payload ~ "x"', 'einsaetze')).toBe(true)
    expect(pfad('PROTOKOLL_ID.status = "offen"', 'einsaetze')).toBe(true)
    expect(pfad('einsatz_id.protokoll_id.payload ~ "x"', 'einsatz_berichte')).toBe(true)
    expect(pfad('einsatz_id.protokoll_id:each ~ "x"', 'einsatz_personen')).toBe(true)
    expect(pfad('patient_id.payload ~ "x"', 'access_logs')).toBe(true)
    expect(pfad('@request.auth.organization_id.patients_via_organization_id.id != ""', 'users')).toBe(true)
    expect(pfad('@request.body.protokoll_id.payload ~ "x"', 'einsaetze')).toBe(true)
    // über die Kennung der Sammlung als Start
    expect(pfad('protokoll_id.payload ~ "x"', 'pbc_ein')).toBe(true)
  })

  it('Sortierung und expand', () => {
    expect(gesperrt([['sort', '-patients_via_organization_id.created']])).toBe(true)
    expect(gesperrt([['expand', 'patients_via_organization_id']])).toBe(true)
    expect(gesperrt([['expand', 'protokoll_id']], 'einsaetze')).toBe(true)
    expect(gesperrt([['expand', 'user_id, einsatz_id.protokoll_id']], 'einsatz_personen')).toBe(true)
    expect(gesperrt([['EXPAND', 'protokoll_id']], 'einsaetze')).toBe(true)
  })

  it('auch ohne Aufbau der Sammlungen: feste Namen und Präfix', () => {
    expect(Z.nenntPatientenPfad('patients_via_organization_id.id != ""', 'organizations', [], 'users')).toBe(true)
    expect(Z.nenntPatientenPfad('@collection.audit_logs.id != ""', '', [], '')).toBe(true)
    expect(Z.nenntPatientenPfad('@collection.sanitaet_neu.id != ""', '', [], '')).toBe(true)
  })
})

describe('Verweise auf Patientendaten: die App darf weiter', () => {
  it('Filter auf payload.einsatz_nr, Zeitpunkte und Felder der Sammlung selbst', () => {
    for (const [t, s] of [
      ['payload.einsatz_nr = "E-1" && created >= "2026-12-01 00:00:00.000Z"', 'patients'],
      ['status="offen"&&organization_id="abc123def456ghi"', 'patients'],
      ["payload ~ '\"access_code\":\"482913\"'", 'patients'],
      ['payload.mannschaft.tf.id = "x"', 'patients'],
      ['org_code = "PA" && org_name ~ "Wache"', 'organizations'],
      ['organization_id = "x" && event = "granted"', 'access_logs'],
      ['email = "a.b@example.org"', 'users'],
    ] as const) expect(pfad(t, s), t).toBe(false)
  })

  it('Relationen ohne Patientendaten, fields und expand der App', () => {
    expect(pfad('organization_id.org_name ~ "a"', 'users')).toBe(false)
    expect(pfad('einsatz_id = "abc" && user_id.name ~ "M"', 'einsatz_personen')).toBe(false)
    expect(gesperrt([['expand', 'user_id'], ['fields', 'id,einsatz_id,user_id,rolle,expand.user_id.id,expand.user_id.name']], 'einsatz_personen')).toBe(false)
    expect(gesperrt([['fields', 'id,status,created,payload.einsatz_nr,payload.unit,payload.mannschaft,payload.mannschaft_tf,payload.vorname,payload.name']], 'patients')).toBe(false)
    expect(gesperrt([['sort', '-created'], ['perPage', '500'], ['skipTotal', '1']], 'patients')).toBe(false)
    expect(gesperrt([['expand', 'organization_id']], 'patients')).toBe(false)
    expect(gesperrt([['filter', '@collection.v_orgs.id != ""']])).toBe(false)
  })

  it('braucht den Aufbau nur bei Punkt, Rückverweis oder expand', () => {
    expect(Z.brauchtAufbau([['filter', 'status = "offen"'], ['sort', '-created']])).toBe(false)
    expect(Z.brauchtAufbau([['filter', 'payload.einsatz_nr = "1"']])).toBe(true)
    expect(Z.brauchtAufbau([['filter', 'PATIENTS_VIA_x != ""']])).toBe(true)
    expect(Z.brauchtAufbau([['expand', 'user_id']])).toBe(true)
    let geladen = 0
    expect(Z.anfragenGesperrt([{ sammlung: 'patients', paare: [['filter', 'status = "offen"']] }], 'users', 1, () => { geladen++; return SAMMLUNGEN })).toBe(false)
    expect(geladen).toBe(0)
  })
})

describe('Geschützte Sammlungen', () => {
  it('feste Namen, Präfix sanitaet_ und Sichten, deren Abfrage eine nennt (auch über andere Sichten)', () => {
    const s = Z.geschuetzt(SCHEMA)
    for (const n of ['patients', 'access_logs', 'patient_docs_nacherfassung', 'audit_logs', 'sanitaet_faelle', 'pbc_pat', 'pbc_sf', 'v_protokolle', 'pbc_v1', 'v_zahlen', 'pbc_v2']) expect(s[n], n).toBe(true)
    for (const n of ['organizations', 'users', 'einsaetze', 'v_orgs']) expect(s[n], n).toBeUndefined()
  })

  it('liest den Aufbau aus PocketBase (fields, auch alte schema/options) und hält ihn kurz', () => {
    const alt = Z.schemaAus([{ id: 'x1', name: 'alt', type: 'base', schema: [{ name: 'p', type: 'relation', options: { collectionId: 'pbc_pat' } }] }])
    expect(alt[0].relationen).toEqual({ p: 'pbc_pat' })
    let n = 0
    const laden = () => { n++; return SAMMLUNGEN }
    Z.schemaMitSpeicher(1_000_000, laden)
    Z.schemaMitSpeicher(1_000_000 + Z.SCHEMA_MS - 1, laden)
    expect(n).toBe(1)
    Z.schemaMitSpeicher(1_000_000 + Z.SCHEMA_MS, laden)
    expect(n).toBe(2)
    expect(Z.schemaMitSpeicher(9_000_000, () => { throw new Error('kaputt') })).toEqual([])
  })
})

describe('Anfrage und Realtime lesen', () => {
  it('Sammlung aus Pfad und Thema', () => {
    expect(Z.sammlungAus('/api/collections/organizations/records')).toBe('organizations')
    expect(Z.sammlungAus('/api/collections/pbc_pat/records/abc')).toBe('pbc_pat')
    expect(Z.sammlungAus('/api/collections/users/auth-with-password')).toBe('users')
    expect(Z.sammlungAus('/api/batch')).toBe('')
    expect(Z.sammlungAus('patients/*?options=x')).toBe('patients')
    expect(Z.sammlungAus('organizations?options=x')).toBe('organizations')
  })

  it('Abfrage wie Go (+ ist Leerzeichen), nicht sauber lesbare abgelehnt', () => {
    expect(Z.abfrageWerte('filter=a%20%3D%20%22x%22&sort=-created&x')).toEqual([['filter', 'a = "x"'], ['sort', '-created'], ['x', '']])
    expect(Z.abfrageWerte('filter=a+%3D+1')).toEqual([['filter', 'a = 1']])
    expect(Z.abfrageWerte('f%69lter=patients_via_x')).toEqual([['filter', 'patients_via_x']])
    expect(Z.abfrageWerte('')).toEqual([])
    expect(Z.abfrageWerte('filter=%C3%28')).toBeNull()
    expect(Z.abfrageWerte('filter=%zz')).toBeNull()
    expect(Z.abfrageWerte('x='.padEnd(Z.ABFRAGE_MAX + 1, 'a'))).toBeNull()
  })

  it('Realtime wie das SDK (requestKey, eigene Filter) geht durch', () => {
    for (const t of [
      'patients/*',
      sdk('patients', { query: {} }),
      sdk('patients', { query: { filter: 'status = "offen"' } }),
      'patients/abc123def456ghi?options=' + encodeURIComponent(JSON.stringify({ query: {}, headers: {} })),
      sdk('einsatz_personen', { query: { expand: 'user_id' } }),
      'patients/*?options={"query":{}}', // nicht kodiert, aber lesbar (Go liest es genauso)
    ]) {
      const r = Z.realtimeAbfrage(t)
      expect(r, t).not.toBeNull()
      expect(Z.pfadGesperrt(r.paare, r.sammlung, SCHEMA, 'users'), t).toBe(false)
    }
  })

  it('Realtime mit Verweis gesperrt, auch versteckt (QUERY, Liste, Fragment, deprecated Form)', () => {
    const roh = (o: string) => 'organizations/*?options=' + encodeURIComponent(o)
    for (const t of [
      sdk('organizations', { query: { filter: 'patients_via_organization_id.payload ?~ "E"' } }),
      roh('{"QUERY":{"filter":"patients_via_organization_id.id != \'\'"}}'),
      roh('{"query":{"filter":"x"},"Query":{"filter":"@collection.patients.id != \'\'"}}'),
      sdk('organizations', { query: { expand: 'patients_via_organization_id' } }),
      sdk('einsaetze', { query: { expand: 'protokoll_id' } }),
      'organizations/*?x=1#&options=' + encodeURIComponent(JSON.stringify({ query: { filter: 'patients_via_organization_id.id != ""' } })),
      'organizations?options=' + encodeURIComponent(JSON.stringify({ query: { filter: 'patients_via_organization_id.id != ""' } })),
    ]) {
      const r = Z.realtimeAbfrage(t)
      expect(r, t).not.toBeNull()
      expect(Z.pfadGesperrt(r.paare, r.sammlung, SCHEMA, ''), t).toBe(true)
    }
  })

  it('Realtime nur so geschrieben, wie JSON.stringify schreibt: doppelte Schlüssel, \\u005f und Leerzeichen abgelehnt', () => {
    const roh = (o: string) => 'organizations/*?options=' + encodeURIComponent(o)
    const v = 'patients\\u005fvia\\u005forganization\\u005fid.payload ?~ \\"Erika\\"'
    for (const o of [
      `{"query":{"filter":"${v}"},"query":{}}`, // 25.12.2026 nachgestellt: JavaScript liest {}, Go legt beide zusammen
      `{"query":{"filter":"${v}","filter":"x"}}`,
      `{"query":{"filter":"${v}"}}`,
      '{"query":{"filter":"x"},"query":{"filter":"x"}}',
      '{ "query":{}}',
      '{"query":{}} ',
      '{"query":{"filter":"\\/"}}',
    ]) expect(Z.realtimeAbfrage(roh(o)), o).toBeNull()
    // Was das SDK schreibt, bleibt lesbar, auch mit Umlauten, Anführungszeichen und Steuerzeichen
    for (const f of ['name = "Müller"', "a = 'ß' && b = \"\\\\\"", 'x ~ "<&>"', 'z = "\n\t"', 'e = "\u{1F691}"']) {
      const r = Z.realtimeAbfrage(sdk('einsaetze', { query: { filter: f } }))
      expect(r, f).not.toBeNull()
      expect(r.paare).toContainEqual(['filter', f])
    }
  })

  it('Batch: Adressen in jeder Schreibweise der Schlüssel (Go unterscheidet Groß und Klein nicht)', () => {
    expect(Z.batchAdressen({ requests: [{ method: 'POST', url: '/a' }, { URL: '/b', url: '/c' }] })).toEqual(['/a', '/b', '/c'])
    expect(Z.batchAdressen({ REQUESTS: [{ Url: '/a' }], Requests: { 0: { url: '/b' } } })).toEqual(['/a', '/b'])
    expect(Z.batchAdressen({ 'requests.0.url': '/a', 'requests[1][URL]': '/b', 'requests.0.method': 'POST' })).toEqual(['/a', '/b'])
    expect(Z.batchAdressen(null)).toEqual([])
    expect(Z.batchAdressen({ requests: [null, 'x', 3] })).toEqual([])
  })

  it('Scheitert die genaue Prüfung, sperrt die grobe Rückverweise und @collection, sonst nichts', () => {
    const a = (k: string, v: string) => [{ sammlung: 'organizations', paare: [[k, v]] }]
    expect(Z.grobGesperrt(a('filter', 'patients_VIA_organization_id.id != ""'))).toBe(true)
    expect(Z.grobGesperrt(a('sort', '@collection.patients.id'))).toBe(true)
    expect(Z.grobGesperrt(a('filter', 'payload.einsatz_nr = "1" && created > "2026-12-25 10:00:00.000Z"'))).toBe(false)
    expect(Z.grobGesperrt([])).toBe(false)
    expect(HOOK.match(/grobGesperrt\(anfragen\)/g)?.length).toBe(2)
  })

  it('Realtime nicht sauber lesbar: abgelehnt (null)', () => {
    for (const t of [
      'organizations/*?options=%7B%22query%22%3A%7B%22filter%22%3A%22%C3%28%22%7D%7D', // ungültiges UTF-8
      'organizations/*?options=%7B%22query%22%3A%7B%22filter%22%3A%22\uFFFD%22%7D%7D', // Ersatzzeichen
      'organizations/*?options=%7Bkaputt',
      'organizations/*?options=' + encodeURIComponent('[1]'),
      'organizations/*?options=' + encodeURIComponent('"x"'),
      'organizations/*?options=' + encodeURIComponent(JSON.stringify({ a: { b: { c: { d: { e: { f: { g: 1 } } } } } } })),
      'organizations/*?options=%zz',
      'organizations/*?' + 'a=1&'.repeat(1100),
      'patients/*\u0000',
      42,
    ]) expect(Z.realtimeAbfrage(t), String(t).slice(0, 80)).toBeNull()
  })
})

describe('Hook: Reihenfolge und Superuser', () => {
  it('routerUse vor der Abfrage, onRecordsListRequest als Netz, Realtime; Superuser frei; e.next() nie in try', () => {
    expect(HOOK).toContain('routerUse((e) => {')
    expect(HOOK).toContain('onRecordsListRequest((e) => {')
    expect(HOOK).toContain('onRealtimeSubscribeRequest((e) => {')
    expect(HOOK.match(/grund: "patientenpfad"/g)?.length).toBe(3)
    expect(HOOK).toContain('e.hasSuperuserAuth()')
    // Auf 0.23.4 kommt ein Fehler der Abfrage hinter e.next() als Ausnahme zurück; in try verschluckt, sperrte der
    // Hook sonst den Superuser mit „patientenpfad“ (Probe 19.12.2026)
    expect(HOOK).not.toMatch(/try \{[^}]*return e\.next\(\)/)
  })
})
