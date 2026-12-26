// Prüflauf des Sanitätsdienst-Hooks gegen ein echtes PocketBase, nur mit erfundenen Daten.
// Aufruf: node docs/entwuerfe/sanitaetsdienst/pruefung.mjs <pfad/zu/pocketbase> <port> [ordner-mit-hooks]
// Legt immer ein neues Verzeichnis im Temp-Ordner an, startet dort PocketBase mit einer Kopie von pb_hooks, richtet die
// Sammlungen mit scripts/sanitaet-einrichten.py ein und geht einen ganzen Dienst durch. Zeit vergeht, indem Zeitpunkte
// direkt in der Datenbank zurückgesetzt werden. Nie gegen den echten Server.
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, copyFileSync, readdirSync, readFileSync, openSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const [bin, port, hooksOrdner] = process.argv.slice(2)
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), HOOKS = hooksOrdner || join(REPO, 'pb_hooks')
const D = mkdtempSync(join(tmpdir(), `sanitaet-${port}-`)), B = `http://127.0.0.1:${port}`
mkdirSync(join(D, 'mig')); mkdirSync(join(D, 'hooks'))
for (const f of readdirSync(HOOKS)) if (f.endsWith('.js')) copyFileSync(join(HOOKS, f), join(D, 'hooks', f))
execFileSync(bin, ['superuser', 'upsert', 'probe@example.org', 'probe-passwort-123', '--dir', join(D, 'data')], { stdio: 'ignore' })
const log = openSync(join(D, 'log'), 'w')
const pb = spawn(bin, ['serve', '--dev=false', '--http', `127.0.0.1:${port}`, '--dir', join(D, 'data'), '--hooksDir', join(D, 'hooks'), '--hooksWatch=false', '--migrationsDir', join(D, 'mig'), '--automigrate=false'], { stdio: ['ignore', log, log], env: { ...process.env, RESPONDA_PUSH_URL: 'http://127.0.0.1:9', RESPONDA_PUSH_GEHEIMNIS: 'g'.repeat(40), RESPONDA_PUSH_SCHLUESSEL: 'B' + 'A'.repeat(86) } })
process.on('exit', () => pb.kill())
for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/api/health')).ok) break } catch { /* startet */ } await new Promise((r) => setTimeout(r, 100)) }

const j = async (m, u, b, t) => {
  const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: t } : {}) }, body: b ? JSON.stringify(b) : undefined })
  const x = await r.text(); let d; try { d = JSON.parse(x) } catch { d = x }
  return { s: r.status, d, g: d && d.grund, x }
}
let gut = 0; const schlecht = []
const T = (name, ok, r) => { if (ok) gut++; else { schlecht.push(name); console.log('FEHLT', name, r ? `${r.s} ${String(r.x).slice(0, 260)}` : '') } }
const S = '/api/responda/sanitaet/'
const db = () => new DatabaseSync(join(D, 'data', 'data.db'))
const sql = (q, ...p) => { const d = db(); try { d.exec('PRAGMA busy_timeout=5000'); return d.prepare(q).run(...p) } finally { d.close() } }
const lesen = (q, ...p) => { const d = db(); try { return d.prepare(q).all(...p) } finally { d.close() } }
const zeit = (min) => new Date(Date.now() + min * 60000).toISOString().replace('T', ' ')
const V = () => Array.from({ length: 15 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('')

const su = (await j('POST', '/api/collections/_superusers/auth-with-password', { identity: 'probe@example.org', password: 'probe-passwort-123' })).d.token
const txt = (n) => ({ name: n, type: 'text', max: 5000 }), js = (n) => ({ name: n, type: 'json', maxSize: 2000000 }), dt = (n) => ({ name: n, type: 'date' }), bo = (n) => ({ name: n, type: 'bool' })
const AUTO = [{ name: 'created', type: 'autodate', onCreate: true }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }]
const sammlung = async (name, fields) => { const r = await j('POST', '/api/collections', { name, type: 'base', fields: [...fields, ...AUTO], listRule: '@request.auth.id != ""', viewRule: '@request.auth.id != ""', createRule: '@request.auth.id != ""', updateRule: '@request.auth.id != ""', deleteRule: '@request.auth.id != ""' }, su); if (r.s !== 200) console.log('Sammlung', name, r.s, r.x) }
const u = (await j('GET', '/api/collections/users', null, su)).d
await j('PATCH', '/api/collections/users', { fields: [...u.fields.filter((f) => f.name !== 'name'), txt('name'), txt('organization_id'), txt('role'), bo('supervisor'), bo('disabled'), dt('expires_at'), js('permissions'), js('temp_permissions'), js('zusatzrollen'), js('push_einstellungen')] }, su)
await sammlung('organizations', [txt('org_name'), txt('org_code'), js('freigeschaltet'), js('form_config'), bo('is_active'), js('push_anlaesse')])
await sammlung('push_geraete', ['user_id', 'organization_id', 'endpoint', 'endpoint_hash', 'p256dh', 'auth', 'geraet'].map(txt).concat(dt('gemeldet_am')))
await sammlung('push_warteschlange', ['user_id', 'organization_id', 'anlass', 'schluessel', 'grund', 'lauf', 'buendel'].map(txt).concat(js('kontext'), dt('faellig_am'), { name: 'versuche', type: 'number' }))
await sammlung('push_merker', ['schluessel', 'art', 'organization_id'].map(txt).concat(js('wert'), dt('bis')))
await j('PATCH', '/api/collections/push_merker', { indexes: ['CREATE UNIQUE INDEX idx_pm ON push_merker (schluessel)'] }, su)
await sammlung('einsaetze', [txt('unit'), txt('keyword'), txt('adresse'), txt('datum'), txt('status'), txt('organization_id'), txt('alamos_id'), txt('herkunft'), dt('alarm_am'), dt('ende_am'), js('verknuepfungen'), js('organisationen')])
await sammlung('patients', [txt('organization_id'), txt('title'), txt('status'), js('payload'), txt('absender_status')])
await sammlung('einsatz_personen', [txt('einsatz_id'), txt('user_id'), txt('rolle'), txt('organization_id'), txt('user_name')])

const org = async (name, frei) => (await j('POST', '/api/collections/organizations/records', { org_name: name, org_code: V().slice(0, 6), freigeschaltet: frei, is_active: true }, su)).d.id
const A = await org('Feuerwehr Musterstadt', ['sanitaetsdienst', 'einsaetze', 'patienten']), Bo = await org('Feuerwehr Beispielhausen', ['sanitaetsdienst', 'einsaetze', 'patienten']), C = await org('Ohne Modul', ['einsaetze', 'patienten'])
const P = {}
const person = async (k, name, o, rest) => {
  const mail = `${k}@example.org`
  const r = await j('POST', '/api/collections/users/records', { email: mail, password: 'geheim-12345', passwordConfirm: 'geheim-12345', name, organization_id: o, role: 'benutzer', permissions: { dashboard: true }, verified: true, ...rest }, su)
  const a = await j('POST', '/api/collections/users/auth-with-password', { identity: mail, password: 'geheim-12345' })
  P[k] = { id: r.d.id, t: a.d.token, name }
}
await Promise.all([
  person('admin', 'Lena Berger', A, { role: 'admin' }), person('fuehrung', 'Jonas Weber', A, { permissions: { dashboard: true, einsaetze: true } }),
  person('arzt', 'Kim Muster', A, { permissions: { dashboard: true, patienten: true } }), person('h1', 'Anna Beispiel', A), person('h2', 'Ben Beispiel', A), person('h3', 'Cem Beispiel', A), person('h4', 'Dana Beispiel', A),
  person('leitstelle', 'Emil Beispiel', A), person('teil', 'Tom Teilnehmer', A, { role: 'teilnehmer' }), person('aus', 'Alt Konto', A, { disabled: true }),
  person('fremd', 'Fritz Fremd', Bo, { role: 'admin' }), person('ohne', 'Olga Ohne', C, { role: 'admin' }), person('sup', 'Sven Super', A, { supervisor: true }), person('supb', 'Sina Super', Bo, { supervisor: true }),
])
// Zwei Geräte, der Push-Dienst antwortet nicht: Jede Nachricht landet einmal je Person in der Warteschlange
for (const k of ['arzt', 'admin']) await j('POST', '/api/collections/push_geraete/records', { user_id: P[k].id, organization_id: A, endpoint: `https://web.push.apple.com/${k}`, endpoint_hash: k, p256dh: 'B' + 'A'.repeat(86), auth: 'A'.repeat(22), geraet: 'Probe' }, su)
const schlange = (k) => lesen("SELECT count(*) n FROM push_warteschlange WHERE anlass='protokoll_neu' AND user_id=?", P[k].id)[0].n
const einsatz = async (o, unit, rest) => (await j('POST', '/api/collections/einsaetze/records', { unit, keyword: 'Stadtfest Musterstadt', status: 'aktiv', organization_id: o, herkunft: 'hand', datum: '2026-12-20', alarm_am: zeit(-300), ...rest }, su)).d.id
const E1 = await einsatz(A, 'SAN-26-0001'), E2 = await einsatz(A, 'SAN-26-0002'), EP = await einsatz(A, 'PROBE-1', { herkunft: 'probe' }), EB = await einsatz(Bo, 'B-1')
const g = (p, wer) => j('GET', S + p, null, wer && P[wer].t), p = (pf, b, wer) => j('POST', S + pf, b || {}, wer && P[wer].t)

// ── Vor dem Einrichten ──
let r = await g('stand'); T('Stand ohne Anmeldung 401', r.s === 401 && r.g === 'nicht_angemeldet', r)
r = await g('stand', 'admin'); T('Stand als Mitglied 403', r.s === 403, r)
r = await g('uebersicht', 'h1'); T('Nicht eingerichtet 503', r.s === 503 && r.g === 'nicht_eingerichtet', r)
const skript = (...a) => { try { return execFileSync('python3', [join(REPO, 'scripts/sanitaet-einrichten.py'), ...a], { input: 'probe@example.org\nprobe-passwort-123\n', env: { ...process.env, RESPONDA_API: B, no_proxy: '*', PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['pipe', 'pipe', 'ignore'], detached: true }).toString() } catch (e) { return String(e.stdout || e) } }
let s = skript(); T('Skript nur ansehen ändert nichts', /würde angelegt/.test(s) && !/GEÄNDERT/.test(s)); r = await j('GET', '/api/collections/sanitaet_faelle', null, su); T('… wirklich nichts', r.s === 404, r)
s = skript('anwenden'); T('Skript legt zehn an', (s.match(/angelegt \(gesperrt\)/g) || []).length === 10 && !/ACHTUNG/.test(s)); if (/ACHTUNG/.test(s)) console.log(s)
s = skript('anwenden'); T('Skript zweimal: nichts zu tun', !/GEÄNDERT/.test(s) && /Fertig\./.test(s)); if (/GEÄNDERT|ACHTUNG/.test(s)) console.log(s)

// ── Wer überhaupt ──
r = await g('uebersicht'); T('Übersicht ohne Anmeldung', r.s === 401, r)
for (const [k, grund] of [['teil', 'konto'], ['ohne', 'modul']]) { r = await g('uebersicht', k); T('Übersicht ' + k, r.s === 403 && r.g === grund, r) }
r = await g('uebersicht', 'h1'); T('Übersicht Helfer leer', r.s === 200 && r.d.dienste.length === 0 && r.d.person.darf_ziele === false, r)
r = await g('uebersicht', 'fuehrung'); T('Übersicht Führung sieht Einsätze ohne Probe', r.s === 200 && r.d.dienste.length === 2, r)

// ── Einstellungen ──
r = await p('stellen', { einsatz_id: E1, name: 'UHS Marktplatz', bis: zeit(300), plaetze: [] }, 'fuehrung'); T('Stelle ohne bestätigte Ziele', r.s >= 400 && r.s < 500, r); const ohneZiele = r.g
const zahlen = { ziel: { rot: 0, orange: 10, gelb: 30, gruen: 90, blau: 120 }, takt: { rot: 5, orange: 10, gelb: 30, gruen: 60, blau: 120 }, erst: 10, behandlung: 30, beobachtung: 15, manv: 3, manv_text: 'Leitung rufen' }
r = await p('einstellungen', { werte: zahlen, bestaetigen: true, version: 0 }, 'h1'); T('Einstellungen Helfer', r.s === 403, r)
r = await p('einstellungen', { werte: { ...zahlen, erst: '' }, bestaetigen: true, version: 0 }, 'arzt'); T('Einstellungen unvollständig', r.s === 400 && r.g === 'unvollstaendig', r)
r = await p('einstellungen', { werte: zahlen, bestaetigen: true, version: 0 }, 'arzt'); T('Einstellungen bestätigt', r.s === 200 && r.d.gueltig.bestaetigt_name === 'Kim Muster' && r.d.version === 1, r)
r = await p('einstellungen', { werte: zahlen, bestaetigen: false, version: 0 }, 'admin'); T('Einstellungen alte Fassung 409', r.s === 409 && r.g === 'version' && r.d.version === 1, r)
r = await p('einstellungen/pin', { pin: '12' }, 'admin'); T('PIN zu kurz', r.s === 400, r)
r = await p('einstellungen/pin', { pin: '73918264' }, 'admin'); T('PIN gesetzt', r.s === 200 && r.d.pin === true, r)
r = await g('einstellungen', 'admin'); T('Einstellungen ohne PIN-Werte', r.s === 200 && r.d.pin === true && !/hash|salz|73918264/.test(r.x), r)

// ── Standorte ──
const PL = [1, 2, 3].map((n) => ({ name: 'Liege ' + n, bereich: 'Zelt 1', art: 'liege' }))
r = await p('standorte', { name: 'Marktplatz', plaetze: PL }, 'h1'); T('Standort Helfer', r.s === 403, r)
r = await p('standorte', { name: 'Marktplatz', plaetze: PL }, 'fuehrung'); const SO = r.d.standort; T('Standort angelegt', r.s === 200 && SO.plaetze.length === 3, r)
r = await p('standorte', { name: 'marktplatz', plaetze: PL }, 'fuehrung'); T('Standort doppelt', r.g === 'name_doppelt', r)
r = await p('standorte', { id: SO.id, name: 'Marktplatz', plaetze: PL, version: 9 }, 'fuehrung'); T('Standort alte Fassung', r.s === 409, r)
r = await p('standorte', { id: SO.id, name: 'X', plaetze: PL, version: 1 }, 'fremd'); T('Standort fremd 404', r.s === 404, r)

// ── Stelle eröffnen ──
const st = { einsatz_id: E1, name: 'UHS Marktplatz', bis: zeit(300), standort_id: SO.id }
r = await p('stellen', st, 'h1'); T('Stelle Helfer', r.s === 403, r)
r = await p('stellen', st, 'fremd'); T('Stelle fremder Einsatz 404', r.s === 404 && r.g === 'einsatz', r)
r = await p('stellen', { ...st, einsatz_id: EP }, 'fuehrung'); T('Stelle Probealarm', r.s >= 400 && r.g === 'probe', r)
const SID = V()
r = await p('stellen', { ...st, id: SID }, 'fuehrung'); T('Stelle eröffnet, Plätze kopiert', r.s === 200 && r.d.stelle.id === SID && r.d.stelle.plaetze.length === 3 && r.d.stelle.plaetze[0].id !== SO.plaetze[0].id, r); const ST = r.d.stelle
r = await p('stellen', { ...st, id: SID }, 'fuehrung'); T('Stelle Wiederholung', r.s === 200 && r.d.bereits === true, r)

// ── Dienstliste ──
r = await p(`stellen/${SID}/faelle`, {}, 'h1'); T('Aufnehmen ohne Eintrag', r.s === 403 && r.g === 'nicht_eingetragen', r)
r = await p('dienstliste/anfragen', { einsatz_id: E1 }, 'h1'); T('Anfrage', r.s === 200 && r.d.eintrag.status === 'angefragt', r); const A1 = r.d.eintrag.id
r = await p(`stellen/${SID}/faelle`, {}, 'h1'); T('Aufnehmen angefragt', r.g === 'angefragt', r)
r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P.h1.id }, 'h1'); T('Sich selbst bestätigen', r.s === 403, r)
r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P.h1.id }, 'fuehrung'); T('Bestätigt', r.s === 200 && r.d.eintrag.id === A1 && r.d.eintrag.status === 'aktiv', r)
r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P.h2.id, rolle: 'leitung' }, 'fuehrung'); T('Leitung der Stelle', r.s === 200 && r.d.eintrag.rolle === 'leitung', r); const A2 = r.d.eintrag.id
r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P.h3.id }, 'h2'); T('Leitung der Stelle trägt Helfer ein', r.s === 200, r); const A3 = r.d.eintrag.id
r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P.h4.id, rolle: 'leitung' }, 'h2'); T('… ernennt keine Leitung', r.s === 403, r)
r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P.h4.id, wirksam_ab: zeit(120) }, 'h2'); T('Späterer Beginn', r.s === 200, r)
r = await p(`stellen/${SID}/faelle`, {}, 'h4'); T('Noch nicht wirksam', r.g === 'noch_nicht', r)
for (const [k, n] of [['fremd', 'fremde Person'], ['teil', 'Teilnehmende'], ['aus', 'gesperrtes Konto']]) { r = await p('dienstliste/eintragen', { einsatz_id: E1, user_id: P[k].id }, 'fuehrung'); T('Eintragen: ' + n, r.s >= 400 && r.s < 500, r) }
r = await p('dienstliste/anfragen', { einsatz_id: E1 }, 'leitstelle'); r = await p('dienstliste/ablehnen', { id: r.d.eintrag.id }, 'h2'); T('Abgelehnt', r.s === 200 && r.d.eintrag.status === 'abgelehnt', r)
r = await g(`stellen/${SID}/tafel`, 'leitstelle'); T('Abgelehnt sieht nichts', r.s === 403 && r.g === 'abgelehnt', r)
r = await g(`einsatz/${E1}/personen`, 'h1'); T('Personen nur für Bestätigende', r.s === 403, r)
r = await g(`einsatz/${E1}/personen`, 'h2'); T('Personen ohne Teilnehmende, Gesperrte, E-Mail', r.s === 200 && !/Teilnehmer|Alt Konto|Fremd|@/.test(r.x), r)
r = await g(`einsatz/${E1}`, 'h1'); T('Helfer sieht nur Aktive', r.s === 200 && r.d.dienstliste.every((e) => e.status === 'aktiv') && !('bestaetigt_von' in r.d.dienstliste[0]), r)
r = await p('dienstliste/anfragen', { einsatz_id: EB }, 'h1'); T('Anfrage fremder Einsatz', r.s === 404, r)

// ── Fälle ──
const fall = async (b, wer = 'h1') => { const x = await p(`stellen/${SID}/faelle`, { id: V(), ...b }, wer); return x }
const F1 = V(), pat = { name: 'Mustermann', vorname: 'Erika', alter_wert: '34', alter_einheit: 'jahre', beschwerde: 'Umgeknickt' }
r = await p(`stellen/${SID}/faelle`, { id: F1, ...pat }, 'h1'); T('Fall Nr. 1 ohne Stufe', r.s === 200 && r.d.fall.nummer === 1 && r.d.fall.stufe === '' && !/Mustermann/.test(r.x), r)
r = await p(`stellen/${SID}/faelle`, { id: F1, ...pat }, 'h1'); T('Fall Wiederholung', r.d.bereits === true && lesen('SELECT count(*) n FROM sanitaet_faelle')[0].n === 1, r)
r = await p(`stellen/${SID}/faelle`, { id: F1 }, 'h3'); T('Fremde Kennung', r.s === 409 && r.g === 'kennung' && !/Mustermann/.test(r.x), r)
const viele = await Promise.all(Array.from({ length: 8 }, () => fall({}, 'h3'))); T('Acht gleichzeitig: Nummern 2 bis 9', viele.every((x) => x.s === 200) && viele.map((x) => x.d.fall.nummer).sort((a, b) => a - b).join() === '2,3,4,5,6,7,8,9', viele.find((x) => x.s !== 200))
T('Hohes Patientenaufkommen einmal im Verlauf', lesen("SELECT count(*) n FROM sanitaet_verlauf WHERE art='viele_zugleich'")[0].n === 1)
r = await p(`stellen/${SID}/aehnlich`, pat, 'h1'); T('Ähnlicher Fall ohne Namen', r.s === 200 && r.d.aehnlich.length === 1 && !/Mustermann|Erika/.test(r.x), r)
const F = viele.map((x) => x.d.fall.id)
const sch = (f, a, b, wer = 'h1') => p(`faelle/${f}/${a}`, b, wer)
r = await sch(F1, 'einschaetzen', { stufe: 'gelb' }); T('Einschätzen ohne Fassung 409', r.s === 409 && r.g === 'version' && r.d.fall.version === 1, r)
const vg = V()
r = await sch(F1, 'einschaetzen', { stufe: 'gelb', version: 1, vorgang: vg }); T('Einschätzen', r.s === 200 && r.d.fall.stufe === 'gelb' && r.d.fall.version === 2, r)
r = await sch(F1, 'einschaetzen', { stufe: 'gelb', version: 1, vorgang: vg }); T('Einschätzen Wiederholung', r.s === 200 && r.d.bereits === true && r.d.fall.version === 2, r)
r = await sch(F1, 'einschaetzen', { stufe: 'gelb', version: 2, vorgang: vg }, 'h3'); T('Fremder Vorgang', r.s === 409 && r.g === 'vorgang', r)
r = await sch(F1, 'einschaetzen', { stufe: 'lila', version: 2 }); T('Unbekannte Stufe', r.s === 400, r)
r = await sch(F1, 'quatsch', {}); T('Unbekannter Schritt 404', r.s === 404, r)
const [L1, L2] = ST.plaetze
const beide = await Promise.all([sch(F1, 'platz', { platz_id: L1.id, version: 2 }), sch(F[0], 'platz', { platz_id: L1.id, version: 1 }, 'h3')]); T('Zwei auf einen Platz: einer gewinnt', beide.map((x) => x.s).sort().join() === '200,409' && beide.find((x) => x.s === 409).g === 'platz_belegt', beide.find((x) => x.s >= 400))
if (beide[0].s !== 200) { await sch(F[0], 'platz', { platz_id: '', version: 2 }, 'h3'); r = await sch(F1, 'platz', { platz_id: L1.id, version: 2 }) }
r = await p(`stellen/${SID}/plaetze`, { plaetze: ST.plaetze.slice(1), version: 1 }, 'h2'); T('Belegter Platz bleibt', r.g === 'platz_belegt', r)
r = await p(`stellen/${SID}/plaetze`, { plaetze: ST.plaetze, version: 1 }, 'h1'); T('Plätze ändert kein Helfer', r.s === 403, r)
r = await p(`stellen/${SID}/plaetze`, { plaetze: [...ST.plaetze, { name: 'Stuhl', bereich: 'Zelt 1', art: 'stuhl' }], version: 1 }, 'h2'); T('Platz dazu', r.s === 200 && r.d.stelle.plaetze.length === 4 && r.d.stelle.plaetze[0].id === L1.id, r)
r = await sch(F1, 'zustaendig', { user_id: P.leitstelle.id, version: 3 }); T('Zuständig nur im Dienst', r.s === 400 && r.g === 'ziel', r)
r = await sch(F1, 'zustaendig', { user_id: P.h1.id, version: 3 }); T('Zuständig', r.s === 200, r)
r = await sch(F1, 'stand', { stand: 'behandlung', version: 4 }); T('In Behandlung', r.s === 200 && r.d.fall.stand === 'behandlung', r)
r = await sch(F1, 'nachgesehen', {}, 'h3'); T('Nachgesehen ohne Fassung', r.s === 200 && r.d.fall.version === 5, r)
r = await sch(F1, 'nachgesehen-zurueck', {}, 'h3'); T('Nachgesehen zurück', r.s === 200, r)
r = await sch(F1, 'notiz', { text: 'Kühlpack' }); T('Notiz', r.s === 200, r)
r = await sch(F1, 'notiz', { text: 'x'.repeat(501) }); T('Notiz zu lang', r.s === 400, r)
r = await sch(F1, 'angaben', { beschwerde: 'Sprunggelenk', version: 5 }); T('Angaben', r.s === 200 && r.d.fall.version === 6, r)

// ── Tafel, Name, Zugriffe ──
r = await g(`stellen/${SID}/tafel`, 'h1'); T('Tafel ohne Namen', r.s === 200 && !/Mustermann|Erika/.test(r.x) && /E\.?\s?M/.test(r.x), r)
T('Stand für das Gerät: im Dienst, ohne Namen, mit Fassung', r.d.geraet && r.d.geraet.werte.ziel && r.d.geraet.faelle.some((f) => f.id === F1 && f.version > 0 && f.hat_name === true && !('name' in f) && !('vorname' in f)), r)
r = await g(`stellen/${SID}/tafel`, 'admin'); T('… nicht für die, die nur zusehen', r.s !== 200 || r.d.geraet === null, r)
r = await g(`stellen/${SID}/tafel`, 'fremd'); T('Tafel fremd 404', r.s === 404, r)
r = await g(`stellen/${SID}/tafel`, 'arzt'); T('Ärztliche Leitung ohne Eintrag', [200, 403].includes(r.s), r); console.log('  Hinweis: Tafel für ärztliche Leitung ohne Eintrag:', r.s, r.g)
r = await g(`stellen/${SID}/tafel`, 'fuehrung'); console.log('  Hinweis: Tafel für Führung ohne Eintrag:', r.s, r.g)
r = await g(`faelle/${F1}`, 'fuehrung'); T('Führung öffnet keinen Fall', r.s === 403 && !/Sprunggelenk/.test(r.x), r)
r = await g(`faelle/${F1}`, 'fremd'); T('Fall fremd 404', r.s === 404 && r.g === 'nicht_gefunden', r); const fremdText = r.x
r = await g(`faelle/${V()}`, 'fremd'); T('Unbekannt klingt wie fremd', r.s === 404 && r.d.message === JSON.parse(fremdText).message && r.g === 'nicht_gefunden', r)
r = await g(`faelle/${F1}`, 'h1'); T('Fall ohne Namen', r.s === 200 && r.d.fall.hat_name === true && !/Mustermann/.test(r.x) && r.d.darf.abschliessen === true && r.d.verlauf.length >= 8, r)
r = await p(`faelle/${F1}/name`, {}, 'h3'); T('Name aufdecken', r.s === 200 && r.d.name === 'Mustermann', r)
r = await p(`faelle/${F1}/name`, {}, 'fuehrung'); T('Name nicht für Führung', r.s === 403, r)
r = await g(`faelle/${F1}/zugriffe`, 'h1'); T('Zugriffe nicht für Helfer', r.s === 403, r)
r = await g(`faelle/${F1}/zugriffe`, 'admin'); T('Zugriffe für die Leitung', r.s === 200 && r.d.zugriffe.some((z) => z.art === 'name' && z.wer === 'Cem Beispiel') && r.d.zugriffe.some((z) => z.art === 'fall'), r)

// ── Doku ──
r = await g(`faelle/${F1}/doku`, 'h1'); T('Doku vorbelegt', r.s === 200 && r.d.version === 0 && r.d.werte.einsatz_nr === 'SAN-26-0001', r); const W = r.d.werte
T('… mit Kopf für das Formular', r.d.kopf.fall_id === F1 && r.d.kopf.nummer > 0 && r.d.kopf.stelle !== '' && r.d.kopf.einsatz_nr === 'SAN-26-0001' && r.d.kopf.dokumentieren === true && r.d.kopf.abgeschlossen === false && r.d.kopf.protokoll_id === '', r)
r = await p(`faelle/${F1}/doku`, { werte: { ...W, diagnose: 'Distorsion', absender: { id: 'x' }, sanitaetsdienst: { einsatz_id: 'y' }, signature: 'data:image/png;base64,AAAA' }, version: 0 }, 'h1'); T('Doku gespeichert', r.s === 200 && r.d.version === 1, r)
T('… ohne Server-Schlüssel und Unterschrift', !/absender|sanitaetsdienst|signature/.test(lesen('SELECT werte FROM sanitaet_dokus')[0].werte))
r = await p(`faelle/${F1}/doku`, { werte: { ...W, diagnose: 'Distorsion' }, version: 0 }, 'h1'); T('Doku gleich: bereits', r.s === 200 && r.d.bereits === true, r)
r = await p(`faelle/${F1}/doku`, { werte: { ...W, diagnose: 'anders' }, version: 0 }, 'h3'); T('Doku alte Fassung 409 mit Stand', r.s === 409 && r.d.version === 1 && r.d.werte.diagnose === 'Distorsion', r)
r = await p(`faelle/${F1}/doku`, { werte: { ...W, name: '', vorname: '', diagnose: 'Distorsion', therapie: 'gekühlt' }, version: 1 }, 'h3'); T('Doku von zweiter Person', r.s === 200 && r.d.version === 2 && r.d.geschrieben.length === 2, r)
r = await g(`faelle/${F1}/doku`, 'h1'); T('Doku: Leeres aus dem Fall ergänzt', W.name === 'Mustermann' && r.d.werte.name === 'Mustermann' && r.d.werte.therapie === 'gekühlt', r)
r = await p(`faelle/${F1}/doku`, { werte: { x: 'x'.repeat(310000) }, version: 2 }, 'h1'); T('Doku zu groß 413', r.s === 413, r)
r = await p(`faelle/${F1}/doku`, { werte: W, version: 2 }, 'fuehrung'); T('Doku Führung', r.s === 403, r)

// ── Bildschirm ──
r = await p(`stellen/${SID}/bildschirm`, { name: 'Zelt 1' }, 'h1'); T('Bildschirm Helfer', r.s === 403, r)
r = await p(`stellen/${SID}/bildschirm`, { name: 'Zelt 1' }, 'h2'); T('Bildschirm Code', r.s === 200 && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(r.d.code), r); const code = r.d.code, BS = r.d.bildschirm.id
T('Code nur als Hash', !JSON.stringify(lesen('SELECT * FROM sanitaet_bildschirme')).includes(code.replace('-', '')))
r = await p('bildschirm/koppeln', { code: 'AAAA-AAAA' }); T('Falscher Code', r.s === 400 && r.g === 'code', r)
r = await p('bildschirm/koppeln', { code: code.toLowerCase() }); T('Gekoppelt', r.s === 200 && r.d.token.length === 64, r); const tok = r.d.token
r = await p('bildschirm/koppeln', { code }); T('Code nur einmal', r.s === 400, r)
r = await p('bildschirm/tafel', { token: tok }); T('Bildschirm sieht Tafel ohne Namen', r.s === 200 && r.d.pin === true && !/Mustermann|Erika/.test(r.x), r)
r = await p('bildschirm/tafel', { token: 'x'.repeat(64) }); T('Falscher Schlüssel', r.s === 403 && r.g === 'getrennt', r)
r = await p('bildschirm/name', { token: tok, fall_id: F1 }); T('Name ohne PIN', r.g === 'pin_noetig', r)
r = await p('bildschirm/name', { token: tok, fall_id: F1, pin: '73918264' }); T('Name mit PIN', r.s === 200 && /Mustermann/.test(r.x), r)
for (let i = 0; i < 5; i++) r = await p('bildschirm/name', { token: tok, fall_id: F1, pin: '1111' }); T('PIN falsch', r.g === 'pin_falsch', r)
r = await p('bildschirm/name', { token: tok, fall_id: F1, pin: '73918264' }); T('PIN gesperrt', r.s === 429 && r.g === 'pin_gesperrt', r)
for (const [m, w] of [['GET', `faelle/${F1}`], ['GET', `stellen/${SID}/tafel`], ['POST', `faelle/${F1}/name`]]) { r = await j(m, S + w, m === 'POST' ? { token: tok } : null, tok); T('Bildschirm-Schlüssel öffnet nichts: ' + w.split('/')[0] + m, r.s === 401, r) }
r = await p(`stellen/${SID}/bildschirm/trennen`, { bildschirm_id: BS }, 'h2'); r = await p('bildschirm/tafel', { token: tok }); T('Getrennt', r.s === 403 && r.g === 'getrennt', r)

// ── Beenden und Abschließen ──
const zeile = (id) => lesen('SELECT * FROM sanitaet_faelle WHERE id=?', id)[0]
r = await p(`faelle/${F1}/abschliessen`, { version: 2 }, 'h1'); T('Abschluss vor Verbleib', r.g === 'verbleib', r)
r = await sch(F1, 'beenden', { verbleib: 'quatsch', version: zeile(F1).version }); T('Verbleib unbekannt', r.s >= 400, r)
r = await sch(F1, 'beenden', { verbleib: 'entlassen', version: zeile(F1).version }); T('Beendet', r.s === 200 && r.d.fall.stand === 'beendet', r)
r = await sch(F1, 'beenden-zurueck', { version: zeile(F1).version }); T('Beenden zurück', r.s === 200 && r.d.fall.stand === 'behandlung', r)
r = await sch(F1, 'beenden', { verbleib: 'entlassen', version: zeile(F1).version }); T('Wieder beendet', r.s === 200, r)
r = await p(`faelle/${F1}/abschliessen`, { version: 2 }, 'sup'); T('Supervisor schließt nicht ab', r.s === 403, r)
r = await p(`faelle/${F1}/abschliessen`, { version: 1 }, 'h1'); T('Abschluss alte Fassung', r.s === 409, r)
const av = V(), sig = 'data:image/png;base64,iVBORw0KGgo='
const ab = await Promise.all([1, 2, 3].map(() => p(`faelle/${F1}/abschliessen`, { version: 2, signature: sig, vorgang: av }, 'h1'))); T('Dreimal abgeschlossen: ein Protokoll', ab.every((x) => x.s === 200) && new Set(ab.map((x) => x.d.protokoll_id)).size === 1 && lesen('SELECT count(*) n FROM patients')[0].n === 1, ab.find((x) => x.s !== 200))
r = await j('GET', `/api/collections/patients/records/${ab[0].d.protokoll_id}`, null, su); const PR = r.d
// Mit den Regeln aus docs/pocketbase-regeln.md („Regeln (Punkt 2)“): Protokolle lesen nur Verfasser, Mannschaft, Berechtigte
const regel = (n) => new RegExp('\\*\\*patients\\.' + n + '[^\\n]*\\*\\*\\n```\\n([^\\n]+)\\n').exec(readFileSync(join(REPO, 'docs/pocketbase-regeln.md'), 'utf8'))[1]
r = await j('PATCH', '/api/collections/patients', { listRule: regel('listRule'), viewRule: regel('listRule'), updateRule: regel('updateRule'), deleteRule: regel('deleteRule') }, su); T('Regeln von patients gesetzt', r.s === 200, r)
const leser = async (id) => (await Promise.all(['h1', 'h2', 'h3', 'h4', 'fuehrung', 'arzt', 'admin', 'sup', 'fremd', 'teil'].map(async (k) => (await j('GET', `/api/collections/patients/records/${id}`, null, P[k].t)).s === 200 ? k : ''))).filter(Boolean).join(' ')
r = await leser(PR.id); T('Protokoll lesen: wer abgeschlossen oder mitgeschrieben hat und Berechtigte', r === 'h1 h3 arzt admin sup', { s: 0, x: r })
T('Protokoll: offen, bestätigt, Absender, Einsatz', PR.status === 'offen' && PR.absender_status === 'bestaetigt' && PR.payload.absender.id === P.h1.id && PR.payload.sanitaetsdienst.einsatz_id === E1 && PR.payload.sanitaetsdienst.verbleib_id === 'entlassen' && PR.payload.name === 'Mustermann' && PR.payload.therapie === 'gekühlt' && PR.payload.signature === sig && PR.payload.einsatz_nr === 'SAN-26-0001', r)
r = await g(`faelle/${F1}/doku`, 'h1'); T('Doku nach Abschluss: Verweis für den Verfasser', r.d.kopf.abgeschlossen === true && r.d.kopf.protokoll_id === PR.id, r)
r = await g(`faelle/${F1}/doku`, 'h2'); T('… ohne Verweis, wer es nicht lesen darf', r.d.kopf.abgeschlossen === true && r.d.kopf.protokoll_id === '', r)
T('Push: eine Nachricht je Person', schlange('arzt') === 1); T('Kein zweiter Einsatz', lesen('SELECT count(*) n FROM einsaetze WHERE organization_id=?', A)[0].n === 3)
r = await p(`faelle/${F1}/doku`, { werte: W, version: 2 }, 'h1'); T('Doku nach Abschluss zu', r.s === 409 && r.g === 'abgeschlossen', r)
r = await sch(F1, 'stand', { stand: 'wartet', version: zeile(F1).version }); T('Schritt nach Abschluss', r.s === 409, r)
r = await j('PATCH', `/api/collections/patients/records/${PR.id}`, { payload: { ...PR.payload, sanitaetsdienst: { einsatz_id: 'gefaelscht' } } }, P.arzt.t); const nach = (await j('GET', `/api/collections/patients/records/${PR.id}`, null, su)).d; T('Schlüssel sanitaetsdienst nicht überschreibbar', nach.payload.sanitaetsdienst.einsatz_id === E1, r)

// ── Nachtragen nach dem Abschluss (Owner, 25.12.2026: wer mitgeschrieben hat, bis zur Freigabe) ──
const NT = `/api/collections/patients/records/${PR.id}`
const nHolen = async () => (await j('GET', NT, null, su)).d
const nStand = (q) => { const e = (q.aenderungen || []).slice(-1)[0]; return e ? `${e.am}|${e.id}` : '0' }
const nachtrag = async (k, neu, rest, basis) => { const b = basis || (await nHolen()).payload; return j('PATCH', NT, { title: 'Patientendoku', payload: { ...b, ...neu }, stand: nStand(b), ...rest }, P[k].t) }
T('Mitschreibende stehen mit Kennung im Protokoll', JSON.stringify(PR.payload.sanitaetsdienst.schreiber) === JSON.stringify([P.h1.id, P.h3.id]), { s: 0, x: JSON.stringify(PR.payload.sanitaetsdienst.schreiber) })
r = await g(`faelle/${F1}/doku`, 'h3'); T('Doku nach Abschluss: Verweis und Nachtragen für Mitschreibende', r.d.kopf.protokoll_id === PR.id && r.d.kopf.protokoll_offen === true, r)
r = await nachtrag('h3', { hf: '88' }); T('Mitschreibende tragen nach', r.s === 200 && r.d.payload.hf === '88' && r.d.payload.aenderungen.slice(-1)[0].name === 'Cem Beispiel', r)
for (const k of ['h2', 'h4', 'fuehrung', 'fremd', 'teil']) { r = await nachtrag(k, { hf: '1' }); T(`Nachtragen: nicht beteiligt (${k})`, r.s === 404, r) }
r = await j('PATCH', NT, { payload: { ...(await nHolen()).payload, hf: '1' }, stand: '0' }); T('Nachtragen ohne Anmeldung', r.s === 404, r)
r = await j('PATCH', NT, { payload: { ...(await nHolen()).payload, hf: '1' } }, P.h3.t); T('Nachtragen ohne Fassung 409', r.s === 409, r)
const nAlt = (await nHolen()).payload; r = await nachtrag('h1', { af: '14' }); T('Wer abgeschlossen hat, ändert weiter', r.s === 200 && r.d.payload.af === '14', r)
r = await nachtrag('h3', { spo2: '97' }, {}, nAlt); T('Alte Fassung 409, nichts überschrieben', r.s === 409 && r.d.message === 'Jemand anderes hat dieses Protokoll inzwischen geändert.' && (await nHolen()).payload.af === '14', r)
r = await nachtrag('h1', { spo2: '97' }, {}, nAlt); T('… auch für den Verfasser', r.s === 409, r)
let nRunden = 0
for (let i = 0; i < 6; i++) { const b = (await nHolen()).payload, x = await Promise.all(['h1', 'h3', 'arzt', 'h3'].map((k, n) => nachtrag(k, { ['frei' + n]: `r${i}` }, {}, b))); if (x.filter((y) => y.s === 200).length === 1 && x.filter((y) => y.s === 409).length === 3) nRunden++ }
T('Vier im selben Augenblick: immer genau einer', nRunden === 6, { s: nRunden, x: '' })
const nVor = await nHolen()
r = await nachtrag('h3', { rr: '1', einsatz_nr: 'X-9', unterschrift: 'Cem Beispiel', signature: 'data:image/png;base64,AAAA', access_code: 'ABC123', rueckfragen: [{ id: '1' }], mannschaft_tf: 'Cem Beispiel', mannschaft: { tf: { id: P.h3.id, name: 'Cem Beispiel' } }, frist: '2099-01-01T00:00:00Z', sanitaetsdienst: { schreiber: [P.h4.id] } }, { admin_name: 'Cem', absender_status: 'x', organization_id: undefined })
let nNach = await nHolen(); T('Besatzung, Einsatznummer, Unterschrift, Code und Frist stehen fest', r.s === 200 && nNach.payload.rr === '1' && nNach.payload.einsatz_nr === 'SAN-26-0001' && nNach.payload.unterschrift === nVor.payload.unterschrift && nNach.payload.signature === sig && !nNach.payload.access_code && !nNach.payload.rueckfragen && !nNach.payload.mannschaft_tf && !(nNach.payload.mannschaft && nNach.payload.mannschaft.tf) && nNach.payload.frist === nVor.payload.frist && nNach.payload.sanitaetsdienst.schreiber.length === 2 && nNach.absender_status === 'bestaetigt', r)
r = await j('PATCH', NT, { status: 'freigegeben' }, P.h3.t); T('Mitschreibende geben nicht frei', r.s === 403 && /Freigeben kann/.test(r.x) && (await nHolen()).status === 'offen', r)
r = await nachtrag('h3', { rr: '2' }, { status: 'freigegeben' }); T('… auch nicht mit einer Änderung', r.s === 403 && (await nHolen()).payload.rr === '1', r)
r = await nachtrag('h3', {}, { organization_id: Bo }); T('… und wechseln die Organisation nicht', r.s === 404, r)
r = await j('DELETE', NT, null, P.h3.t); T('… und löschen nicht', r.s === 404, r)
const nFrist = nNach.payload.frist, fristAuf = async (x) => j('PATCH', NT, { payload: { ...(await nHolen()).payload, frist: x } }, su)
await fristAuf(new Date(Date.now() - 1000).toISOString()); r = await nachtrag('h3', { rr: '3' }); T('Nach der Frist nur lesen', r.s === 403 && /Frist ist abgelaufen/.test(r.x) && (await j('GET', NT, null, P.h3.t)).s === 200, r)
r = await g(`faelle/${F1}/doku`, 'h3'); T('… der Verweis sagt es', r.d.kopf.protokoll_id === PR.id && r.d.kopf.protokoll_offen === false, r); await fristAuf(nFrist)
const nWett = await Promise.all([j('PATCH', NT, { status: 'freigegeben' }, P.h1.t), nachtrag('h3', { rr: '4' })]); nNach = await nHolen(); T('Freigabe im selben Augenblick bleibt bestehen', nWett[0].s === 200 && nNach.status === 'freigegeben' && [200, 403, 409].includes(nWett[1].s), nWett[1])
r = await nachtrag('h3', { rr: '5' }); T('Nach der Freigabe nur lesen', r.s === 403 && /freigegeben/.test(r.x) && (await j('GET', NT, null, P.h3.t)).s === 200, r)
r = await nachtrag('arzt', { rr: '6' }); T('Berechtigte ändern weiter', r.s === 200 && r.d.payload.rr === '6', r)

// ── Storno, Sperren am Einsatz ──
r = await sch(F[1], 'stornieren', { grund: 'doppelt', version: zeile(F[1]).version }); T('Storno Helfer', r.s === 403, r)
r = await sch(F[1], 'stornieren', { grund: 'doppelt', version: zeile(F[1]).version }, 'h2'); T('Storno Leitung der Stelle', r.s === 200, r)
await p(`faelle/${F[2]}/doku`, { werte: { diagnose: 'Schürfwunde' }, version: 0 }, 'h3'); r = await p(`faelle/${F[2]}/doku`, { werte: { diagnose: 'Schürfwunde', hf: '76' }, version: 1 }, 'h2'); T('Zwei schreiben an der Doku', r.s === 200 && r.d.geschrieben.length === 2, r)
r = await sch(F[2], 'stornieren', { grund: 'doppelt', version: zeile(F[2]).version }, 'h2'); T('Storno mit Doku nur Aufsicht', r.s === 403 && r.g === 'doku', r)
for (const [n, b] of [['Nummer', { unit: 'SAN-26-9' }], ['Status', { status: 'abgeschlossen' }]]) for (const [w, t] of [['Führung', P.fuehrung.t], ['Superuser', su]]) { r = await j('PATCH', `/api/collections/einsaetze/records/${E1}`, b, t); T(`Einsatz ${n} gesperrt (${w})`, r.s === 400, r) }
r = await j('PATCH', `/api/collections/einsaetze/records/${E1}`, { keyword: 'Stadtfest' }, P.fuehrung.t); T('Stichwort geht', r.s === 200, r)
r = await j('DELETE', `/api/collections/einsaetze/records/${E1}`, null, P.fuehrung.t); T('Einsatz löschen gesperrt', r.s >= 400, r)
r = await j('DELETE', `/api/collections/einsaetze/records/${E1}`, null, su); T('Einsatz löschen gesperrt (Superuser)', r.s >= 400, r)

// ── Sammlungen gesperrt ──
for (const c of ['sanitaet_faelle', 'sanitaet_dokus', 'sanitaet_verlauf', 'sanitaet_zugriffe', 'sanitaet_dienstliste']) {
  r = await j('GET', `/api/collections/${c}/records`, null, P.admin.t); T('Liste gesperrt ' + c, r.s === 403 || (r.s === 200 && r.d.items.length === 0), r)
  const id = lesen(`SELECT id FROM ${c} LIMIT 1`)[0].id
  r = await j('PATCH', `/api/collections/${c}/records/${id}`, { organization_id: Bo }, su); T('Ändern gesperrt ' + c, r.s >= 400, r)
  r = await j('DELETE', `/api/collections/${c}/records/${id}`, null, su); T('Löschen gesperrt ' + c, r.s >= 400, r)
}
r = await j('PATCH', '/api/collections/sanitaet_faelle', { listRule: '' }, su); T('Regel bleibt null', r.s >= 400, r)
r = await j('DELETE', '/api/collections/sanitaet_faelle', null, su); T('Sammlung bleibt', r.s >= 400, r)
r = await j('DELETE', '/api/collections/sanitaet_faelle/truncate', null, su); T('Leeren gesperrt', r.s >= 400 && lesen('SELECT count(*) n FROM sanitaet_faelle')[0].n === 9, r)

for (const [n, q] of [['@collection', '@collection.sanitaet_faelle.name ~ "Muster"'], ['@collection mit Alias', '@collection.sanitaet_faelle:x.vorname ~ "E"'], ['Doku', '@collection.sanitaet_dokus.werte ~ "Dist"']]) {
  for (const [w, t] of [['Helfer', P.h1.t], ['ohne Anmeldung', undefined]]) { r = await j('GET', `/api/collections/einsaetze/records?filter=${encodeURIComponent(q)}`, null, t); T(`Suchfilter ${n} (${w})`, r.s === 400 && r.g === 'patientenpfad', r) }
}

// ── Ohne Netz erfasst, danach angekommen ──
{
  const id = V(), am = zeit(-20), B1 = { id, beschwerde: 'Kreislauf', initialen: 'N. N.', stufe: 'gelb', am }
  r = await p(`stellen/${SID}/faelle`, B1, 'h1'); T('Aufnahme von vorhin', r.s === 200 && r.d.fall.ankunft_angegeben.slice(0, 16) === am.slice(0, 16), r)
  r = await p(`stellen/${SID}/faelle`, B1, 'h1'); T('… noch einmal: bereits', r.s === 200 && r.d.bereits === true && r.d.fall.version === 1, r)
  // Mit „vorher“ erkennt das Gerät fremde Änderungen dazwischen; Notiz und Nachgesehen lassen die Fassung stehen
  for (const [n, body, um] of [['notiz', { text: 'Verband' }, 0], ['nachgesehen', { am: zeit(-15) }, 0], ['einschaetzen', { stufe: 'gelb', am: zeit(-14) }, 1], ['stand', { stand: 'behandlung' }, 1], ['stand', { stand: 'wartet' }, 1]]) {
    const v0 = zeile(id).version; r = await sch(id, n, { ...body, version: v0, vorgang: V() }); T(`vorher und Fassung: ${n}`, r.s === 200 && r.d.vorher === v0 && r.d.fall.version === v0 + um, r)
  }
  const vz = zeile(id).version
  const b = V(); r = await sch(id, 'beenden', { verbleib: 'gegangen', am: zeit(-5), version: vz + 6, vorgang: b }); T('Beenden mit falscher Fassung bleibt liegen', r.s === 409 && r.g === 'version', r)
  r = await sch(id, 'beenden', { verbleib: 'gegangen', am: zeit(-5), version: vz, vorgang: b }); T('Beenden von vorhin', r.s === 200 && r.d.fall.stand === 'beendet' && Math.abs(Date.parse(zeile(id).beendet_am.replace(' ', 'T')) - (Date.now() - 5 * 60000)) < 5000, r)
  r = await sch(id, 'beenden', { verbleib: 'gegangen', am: zeit(-5), version: vz, vorgang: b }); T('… Wiederholung zählt einmal', r.s === 200 && r.d.bereits === true, r)
  await sch(id, 'uebernehmen', { version: zeile(id).version }, 'h1'); r = await p(`faelle/${id}/abschliessen`, { version: 0, vorgang: V() }, 'h1'); T('… und abgeschlossen', r.s === 200, r)
}

// ── Austragen ──
r = await p('dienstliste/austragen', { id: A2, art: 'normal' }, 'fuehrung'); T('Letzte Leitung bleibt', r.s === 409 && r.g === 'letzte_leitung', r)
r = await sch(F[3], 'zustaendig', { user_id: P.h3.id, version: zeile(F[3]).version }, 'h3'); T('h3 zuständig', r.s === 200, r)
r = await p('dienstliste/austragen', { id: A3, art: 'normal' }, 'h3'); T('Mit anwesendem Patienten erst übergeben', r.s === 409 && r.g === 'uebergabe', r)
r = await p('dienstliste/austragen', { id: A3, art: 'entzogen' }, 'h2'); T('Entziehen nicht durch die Leitung der Stelle', r.s === 403, r)
r = await p('dienstliste/austragen', { id: A3, art: 'entzogen' }, 'fuehrung'); T('Entzogen: Fall ohne Zuständigen', r.s === 200 && r.d.ohne_zustaendig.length === 1 && zeile(F[3]).zustaendig === '', r)
r = await g(`faelle/${F[3]}`, 'h3'); T('Entzogen sieht nichts', r.s === 403, r)
r = await p(`stellen/${SID}/beenden`, {}, 'h2'); T('Beenden mit Anwesenden', r.s === 409 && r.g === 'anwesend', r)

// ── Zeit vergeht: nach dem Ende ──
await sch(F[3], 'zustaendig', { user_id: P.h1.id, version: zeile(F[3]).version }); await sch(F[4], 'beenden', { verbleib: 'gegangen', version: zeile(F[4]).version })
r = await sch(F[3], 'beenden', { verbleib: 'gegangen', version: zeile(F[3]).version }); T('F3 beendet', r.s === 200, r)
sql('UPDATE sanitaet_stellen SET von=?, bis=? WHERE id=?', zeit(-600), zeit(-120), SID)
sql('UPDATE sanitaet_dienstliste SET wirksam_ab=? WHERE user_id=?', zeit(-6000), P.h1.id)
r = await g(`stellen/${SID}/tafel`, 'h1'); T('Überziehen mit Anwesenden', r.s === 200, r)
sql('UPDATE sanitaet_stellen SET von=?, bis=? WHERE id=?', zeit(-1500), zeit(-13 * 60), SID)
r = await g(`stellen/${SID}/tafel`, 'h1'); T('Nach 12 h Schluss', r.s === 403 && r.g === 'beendet', r)
r = await g(`faelle/${F[3]}`, 'h1'); T('Nachlauf: eigener Fall', r.s === 200, r)
r = await g(`faelle/${F[5]}`, 'h1'); T('Nachlauf: fremder Fall nicht', r.s === 403, r)
r = await g('uebersicht', 'h1'); T('Übersicht nennt Nachlauf', r.s === 200 && r.d.nachlauf.some((n) => n.fall_id === F[3]), r)
// Das Netz kam erst nach dem Dienst wieder: was vorher war, geht noch, was danach war, nicht
{
  const id = V(), vorhin = zeit(-14 * 60), B1 = { id, beschwerde: 'Schwindel', initialen: 'S. P.', am: vorhin }
  r = await p(`stellen/${SID}/faelle`, { ...B1, id: V(), am: '' }, 'h1'); T('Nach dem Dienst keine neue Aufnahme', r.s === 403 && r.g === 'beendet', r)
  r = await p(`stellen/${SID}/faelle`, { ...B1, id: V(), am: zeit(-30) }, 'h1'); T('… auch nicht mit einer Zeit nach dem Ende', r.s === 403, r)
  r = await p(`stellen/${SID}/faelle`, B1, 'h3'); T('… nicht nach „entzogen“', r.s === 403, r)
  r = await p(`stellen/${SID}/faelle`, B1, 'h1'); T('Aufnahme aus dem Dienst, spät angekommen', r.s === 200 && zeile(id).zustaendig === P.h1.id, r)
  r = await sch(id, 'einschaetzen', { stufe: 'gruen', am: zeit(-14 * 60 + 2) }); T('… samt Einschätzung', r.s === 200 && r.d.fall.stufe === 'gruen', r)
  r = await sch(id, 'nachgesehen', {}); T('… ohne Uhrzeit nicht', r.s === 403, r)
  r = await sch(F[5], 'notiz', { text: 'Decke gebracht', am: vorhin }); T('… Notiz am fremden Fall von damals', r.s === 200 && !/verlauf/.test(r.x), r)
  r = await sch(F[5], 'angaben', { beschwerde: 'x', am: vorhin, version: zeile(F[5]).version }); T('… Angaben nicht', r.s === 403, r)
  r = await sch(id, 'beenden', { verbleib: 'gegangen', am: zeit(-13.5 * 60), version: zeile(id).version }); T('… und beendet', r.s === 200, r)
  r = await p(`faelle/${id}/abschliessen`, { version: 0, vorgang: V() }, 'h1'); T('… und im Nachlauf abgeschlossen', r.s === 200, r)
}
r = await sch(F[4], 'uebernehmen', { version: zeile(F[4]).version }, 'arzt'); T('Ärztliche Leitung übernimmt', r.s === 200, r)
r = await p(`faelle/${F[4]}/abschliessen`, { version: 0, werte: { diagnose: 'Prellung' }, vorgang: V() }, 'arzt'); T('… und schließt ab', r.s === 200, r)
const nv = V(), n1 = await p(`faelle/${F[3]}/abschliessen`, { version: 0, vorgang: nv }, 'h1'); r = await p(`faelle/${F[3]}/abschliessen`, { version: 0, vorgang: nv }, 'h1'); T('Abschluss im Nachlauf, Wiederholung bekommt dasselbe', n1.s === 200 && r.s === 200 && r.d.bereits === true && r.d.protokoll_id === n1.d.protokoll_id, r)
r = await p(`faelle/${F[3]}/abschliessen`, { version: 0, vorgang: nv }, 'h3'); T('… aber nur dieselbe Person', r.s === 403, r)
r = await g(`faelle/${F[3]}`, 'h1'); T('Nach dem Abschluss zu', r.s === 403, r)
r = await j('POST', S + 'takt', {}, su); T('Takt vor 24 h: nichts', r.s === 200 && r.d.ueberfuehrt === 0 && r.d.fehler === 0, r)
sql('UPDATE sanitaet_stellen SET von=?, bis=? WHERE id=?', zeit(-3600), zeit(-37 * 60), SID)
const vorPat = lesen('SELECT count(*) n FROM patients')[0].n
r = await j('POST', S + 'takt', {}, su); T('Takt nach 24 h: übernimmt alle offenen', r.s === 200 && r.d.ueberfuehrt === 5 && r.d.beendet === 1 && r.d.fehler === 0, r)
T('… jedes genau einmal', lesen('SELECT count(*) n FROM patients')[0].n === vorPat + 5 && lesen("SELECT count(*) n FROM sanitaet_faelle WHERE ueberfuehrt_am='' AND stand!='storniert'")[0].n === 0)
r = await j('GET', `/api/collections/patients/records/${zeile(F[2]).protokoll_id}`, null, su); T('Server-Protokoll ohne Unterschrift, mit Doku', r.d.absender_status === 'ohne_unterschrift' && r.d.payload.absender.abschluss.name === 'Server' && r.d.payload.diagnose === 'Schürfwunde' && !r.d.payload.signature, r)
r = await leser(zeile(F[2]).protokoll_id); T('Server-Protokoll: wer mitgeschrieben hat, liest es, nach dem Entziehen nicht', r === 'h2 arzt admin sup', { s: 0, x: r })
r = await j('GET', `/api/collections/patients/records/${zeile(F[2]).protokoll_id}`, null, P.h2.t); r = await j('PATCH', `/api/collections/patients/records/${r.d.id}`, { payload: { ...r.d.payload, hf: '1' }, stand: '0' }, P.h2.t); T('… ohne Unterschrift nur lesen', r.s === 403, r)
r = await j('POST', S + 'takt', {}, su); T('Takt noch einmal: nichts', r.d.ueberfuehrt === 0 && r.d.beendet === 0, r)
T('Push: sieben weitere Protokolle, keine weitere Nachricht', schlange('arzt') === 1 && lesen("SELECT count(*) n FROM push_merker WHERE art='protokoll_dienst'")[0].n === 1); T('Kein zweiter Einsatz (Takt)', lesen('SELECT count(*) n FROM einsaetze WHERE organization_id=?', A)[0].n === 3)
r = await j('PATCH', `/api/collections/einsaetze/records/${E1}`, { unit: 'SAN-26-0100' }, P.fuehrung.t); T('Nummer jetzt änderbar', r.s === 200 && lesen('SELECT einsatz_nummer n FROM sanitaet_stellen')[0].n === 'SAN-26-0100', r)
r = await j('DELETE', `/api/collections/einsaetze/records/${E1}`, null, P.fuehrung.t); T('Einsatz mit Patienten bleibt', r.s >= 400, r)

// ── Löschfristen ──
sql('UPDATE sanitaet_faelle SET ueberfuehrt_am=? WHERE id=?', zeit(-29 * 1440), F1); r = await j('POST', S + 'takt', {}, su); T('Nach 29 Tagen noch da', r.d.geloescht === 0 && !!zeile(F1), r)
sql('UPDATE sanitaet_faelle SET ueberfuehrt_am=? WHERE id=?', zeit(-31 * 1440), F1); sql('UPDATE sanitaet_faelle SET storniert_am=? WHERE id=?', zeit(-31 * 1440), F[1])
r = await j('POST', S + 'takt', {}, su); T('Nach 31 Tagen fort, samt Doku und Verlauf', r.d.geloescht === 2 && !zeile(F1) && !zeile(F[1]) && lesen('SELECT count(*) n FROM sanitaet_verlauf WHERE fall_id=?', F1)[0].n === 0 && lesen('SELECT count(*) n FROM sanitaet_dokus WHERE fall_id=?', F1)[0].n === 0, r)
T('Zugriffe bleiben ein Jahr', lesen('SELECT count(*) n FROM sanitaet_zugriffe WHERE fall_id=?', F1)[0].n > 0 && (await j('GET', `/api/collections/patients/records/${PR.id}`, null, su)).s === 200)
sql('UPDATE sanitaet_zugriffe SET am=?', zeit(-366 * 1440)); r = await j('POST', S + 'takt', {}, su); T('… dann fort', lesen('SELECT count(*) n FROM sanitaet_zugriffe')[0].n === 0, r)

// ── Organisation aus, Rücknahme bei Fehlern, Log ──
r = await p('stellen', { einsatz_id: E2, name: 'UHS Nord', bis: zeit(300), plaetze: PL }, 'fuehrung'); const S2 = r.d.stelle.id
await p('dienstliste/eintragen', { einsatz_id: E2, user_id: P.h1.id }, 'fuehrung')
sql("CREATE TRIGGER kaputt BEFORE INSERT ON sanitaet_verlauf WHEN NEW.art='aufnahme' BEGIN SELECT RAISE(ABORT,'Geheimname'); END")
const n0 = lesen('SELECT count(*) n FROM sanitaet_faelle')[0].n
r = await p(`stellen/${S2}/faelle`, pat, 'h1'); T('Fehler nimmt alles zurück', r.s === 500 && r.g === 'server' && !/Geheim/.test(r.x) && lesen('SELECT count(*) n FROM sanitaet_faelle')[0].n === n0, r); sql('DROP TRIGGER kaputt')
r = await p(`stellen/${S2}/faelle`, pat, 'h1'); T('Danach geht es wieder', r.s === 200, r); const F9 = r.d.fall.id
r = await p('dienstliste/austragen', { id: lesen('SELECT id FROM sanitaet_dienstliste WHERE einsatz_id=? AND user_id=?', E2, P.h1.id)[0].id, art: 'normal' }, 'h1'); T('Selbst austragen ohne eigene Fälle', r.s === 200, r)
r = await g(`faelle/${F9}`, 'h1'); T('Ausgetragen sieht fremden Fall nicht', r.s === 403, r)
// Der Einsatz ist zu alt, um ihn über die Nummer zu finden: Das Protokoll gehört trotzdem dazu
r = await p('dienstliste/eintragen', { einsatz_id: E2, user_id: P.h1.id }, 'fuehrung')
sql('UPDATE einsaetze SET created=?, datum=?, alarm_am=? WHERE id=?', zeit(-90 * 1440), zeit(-90 * 1440), zeit(-90 * 1440), E2)
await sch(F9, 'beenden', { verbleib: 'gegangen', version: 1 }); r = await p(`faelle/${F9}/abschliessen`, { version: 0, vorgang: V() }, 'h1')
T('Alter Einsatz: kein zweiter', r.s === 200 && lesen('SELECT count(*) n FROM einsaetze WHERE organization_id=?', A)[0].n === 3, r)
r = await p(`stellen/${S2}/faelle`, pat, 'h1'); const F10 = r.d.fall.id

// ── Notfall draußen (Owner, 26.12.2026) ──
{
  const E3 = await einsatz(A, 'SAN-26-0003'), S3 = V(), S4 = V(), uhr = (x) => new Date(String(x).replace(' ', 'T')).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
  r = await p('standorte', { id: SO.id, name: 'Marktplatz', plaetze: PL, orte: ['Bühne 2', ' Eingang  Nord '], version: 1 }, 'fuehrung'); T('Orte am Standort', r.s === 200 && r.d.standort.orte.join() === 'Bühne 2,Eingang Nord', r)
  r = await p('standorte', { id: SO.id, name: 'Marktplatz', plaetze: PL, version: 2 }, 'fuehrung'); T('… bleiben, wenn die Anfrage keine nennt', r.s === 200 && r.d.standort.orte.length === 2, r)
  r = await p('standorte', { id: SO.id, name: 'Marktplatz', plaetze: PL, orte: ['A', 'a'], version: 3 }, 'fuehrung'); T('… doppelte nicht', r.s === 400 && r.g === 'orte', r)
  r = await p('stellen', { id: S3, einsatz_id: E3, name: 'UHS Marktplatz', bis: zeit(300), standort_id: SO.id }, 'fuehrung'); const plaetze = r.d.stelle.plaetze
  r = await p('stellen', { id: S4, einsatz_id: E3, name: 'UHS Festwiese', bis: zeit(300), plaetze: PL }, 'fuehrung'); T('Zwei Stellen in einem Dienst', r.s === 200, r)
  for (const k of ['h1', 'h4']) await p('dienstliste/eintragen', { einsatz_id: E3, user_id: P[k].id }, 'fuehrung')
  const N = V(), am = zeit(-20), B0 = { id: N, draussen: 'los', am, ort: 'Bühne 2', ort_genau: 'links', trupp: [P.h1.id, P.h4.id, P.fremd.id] }
  r = await p(`stellen/${S3}/faelle`, { ...B0, id: V(), draussen: 'quatsch' }, 'h1'); T('Beginn unbekannt', r.s === 400 && r.g === 'draussen', r)
  r = await p(`stellen/${S3}/faelle`, B0, 'h2'); T('Beginnen nur aus der Dienstliste', r.s === 403, r)
  r = await p(`stellen/${S3}/faelle`, B0, 'h1'); T('Außeneinsatz begonnen', r.s === 200 && r.d.fall.nummer === 1 && r.d.fall.stand === 'draussen' && r.d.fall.stufe === '' && r.d.fall.trupp.map((x) => x.name).join() === 'Anna Beispiel,Dana Beispiel' && r.d.fall.los_am.slice(0, 19) === am.slice(0, 19), r)
  r = await p(`stellen/${S3}/faelle`, B0, 'h1'); T('… noch einmal: bereits', r.s === 200 && r.d.bereits === true && lesen('SELECT count(*) n FROM sanitaet_faelle WHERE einsatz_id=?', E3)[0].n === 1, r)
  r = await p(`stellen/${S4}/faelle`, { id: V(), beschwerde: 'Schnitt' }, 'h1'); T('Nummern zählen im ganzen Dienst', r.s === 200 && r.d.fall.nummer === 2, r)
  const zugleich = await Promise.all([S3, S4, S3, S4].map((x, i) => p(`stellen/${x}/faelle`, i % 2 ? { id: V() } : { id: V(), draussen: 'patient' }, 'h1'))); T('… auch gleichzeitig in zwei Stellen', zugleich.every((x) => x.s === 200) && zugleich.map((x) => x.d.fall.nummer).sort().join() === '3,4,5,6', zugleich.find((x) => x.s !== 200))
  r = await g(`stellen/${S3}/tafel`, 'h4'); T('Tafel: im Außeneinsatz mit Ort und Trupp, nichts fällig', r.s === 200 && r.d.tafel.zahlen.draussen === 3 && r.d.tafel.zahlen.anwesend === 0 && r.d.tafel.draussen.some((z) => z.weg.ort === 'Bühne 2' && z.weg.trupp === 'Anna B., Dana B.') && r.d.tafel.jetztFaellig.length === 0 && r.d.vor_ort.orte.length === 2 && r.d.vor_ort.dienst.length === 2, r)
  r = await sch(N, 'weg', { zeit: 'patient', am: zeit(-16), vorgang: V() }, 'h4'); T('Beim Patienten', r.s === 200 && r.d.fall.patient_am !== '' && r.d.fall.version === 2, r)
  r = await sch(N, 'weg', { zeit: 'patient', vorgang: V() }, 'h1'); T('… zweites Gerät: steht schon da', r.s === 409 && r.g === 'gleich', r)
  r = await sch(N, 'stand', { stand: 'behandlung', version: 2 }, 'h1'); T('Stand erst nach der Ankunft', r.s === 409 && r.g === 'noch_draussen', r)
  r = await sch(N, 'einschaetzen', { stufe: 'orange', version: 2 }, 'h4'); T('Einschätzen im Außeneinsatz', r.s === 200 && r.d.fall.stufe === 'orange' && r.d.fall.stand === 'draussen', r)
  r = await g(`faelle/${N}/doku`, 'h4'); T('Protokoll beginnt im Außeneinsatz, Zeiten vorbelegt', r.s === 200 && r.d.werte.zeit_uebernahme === uhr(am) && r.d.werte.zeit_ankunft_patient === uhr(zeile(N).patient_am) && !r.d.werte.zeit_abfahrt, r); const W3 = r.d.werte
  r = await p(`faelle/${N}/doku`, { werte: { ...W3, diagnose: 'Kreislauf' }, version: 0 }, 'h4'); T('… und wird im Außeneinsatz gespeichert', r.s === 200, r)
  r = await sch(N, 'zeit-berichtigen', { zeit: 'patient', um: zeit(-14), version: zeile(N).version }, 'h1'); T('Zeit berichtigt, das Protokoll zieht mit', r.s === 200 && JSON.parse(lesen('SELECT werte FROM sanitaet_dokus WHERE fall_id=?', N)[0].werte).zeit_ankunft_patient === uhr(zeile(N).patient_am) && lesen('SELECT version FROM sanitaet_dokus WHERE fall_id=?', N)[0].version === 2, r)
  T('… im Verlauf stehen beide', lesen("SELECT von, nach FROM sanitaet_verlauf WHERE fall_id=? AND art='zeit_berichtigt'", N).every((x) => /^\d\d:\d\d$/.test(x.von) && x.von !== x.nach))
  r = await sch(N, 'zeit-berichtigen', { zeit: 'patient', um: zeit(-40), version: zeile(N).version }, 'h1'); T('… nie vor dem Losgehen', r.s === 400 && r.g === 'um', r)
  r = await sch(N, 'ort-trupp', { ort: 'Eingang Nord', trupp: [P.h4.id], version: zeile(N).version }, 'h1'); T('Ort und Trupp geändert', r.s === 200 && r.d.fall.ort === 'Eingang Nord' && r.d.fall.trupp.length === 1, r)
  r = await p('dienstliste/austragen', { id: lesen('SELECT id FROM sanitaet_dienstliste WHERE einsatz_id=? AND user_id=?', E3, P.h4.id)[0].id, art: 'normal' }, 'h4'); T('Austragen erst nach der Ankunft', r.s === 409 && r.g === 'uebergabe', r)
  r = await sch(N, 'freihalten', { platz_id: plaetze[1].id, vorgang: V() }, 'h1'); T('Liege freigehalten', r.s === 200 && r.d.fall.halt_platz_id === plaetze[1].id, r)
  r = await sch(zugleich.find((x) => x.d.fall.stand === 'draussen').d.fall.id, 'freihalten', { platz_id: plaetze[1].id }, 'h1'); T('… nur für einen', r.s === 409 && r.g === 'platz_gehalten', r)
  r = await g(`stellen/${S3}/tafel`, 'h1'); T('Tafel: 2 frei, 1 freigehalten', r.d.tafel.zahlen.frei === 2 && r.d.tafel.zahlen.gehalten === 1 && r.d.tafel.bereiche[0].plaetze[1].halt.nummer === 1, r)
  r = await p(`stellen/${S3}/faelle`, { id: V(), platz_id: plaetze[1].id }, 'h1'); const dr = r.d.fall; T('Belegen geht trotzdem', r.s === 200 && dr.platz_id === plaetze[1].id, r)
  r = await g(`faelle/${N}`, 'h4'); T('… und der Trupp sieht es', r.s === 200 && r.d.fall.halt_belegt === true, r)
  r = await sch(dr.id, 'beenden', { verbleib: 'entlassen', version: dr.version }, 'h1'); r = await g(`faelle/${N}`, 'h4'); T('… wieder frei, der Vermerk gilt wieder', r.s === 200 && r.d.fall.halt_belegt === false, r)
  r = await sch(N, 'weg', { zeit: 'unterwegs', am: zeit(-7), vorgang: V() }, 'h4'); T('Unterwegs', r.s === 200 && r.d.fall.unterwegs_am !== '', r)
  r = await g(`faelle/${N}`, 'h4'); T('Andere Behandlungsstelle mit freien Plätzen', r.s === 200 && r.d.andere_stellen.length === 1 && r.d.andere_stellen[0].name === 'UHS Festwiese' && r.d.andere_stellen[0].frei === 3, r)
  r = await sch(N, 'stelle', { stelle_id: SID, version: zeile(N).version }, 'h4'); T('Nicht in einen anderen Dienst', r.s === 400 && r.g === 'stelle', r)
  const wv = V(), wb = { stelle_id: S4, version: zeile(N).version, vorgang: wv }
  r = await sch(N, 'stelle', wb, 'h4'); T('Wechsel: Nummer bleibt, Platz nicht mehr freigehalten', r.s === 200 && r.d.fall.stelle_id === S4 && r.d.fall.nummer === 1 && r.d.fall.halt_platz_id === '', r)
  r = await g(`faelle/${N}`, 'h4'); T('… und zurück ginge es auch', r.s === 200 && r.d.andere_stellen[0].id === S3 && r.d.vor_ort.dienst.length === 2, r)
  r = await sch(N, 'stelle', wb, 'h4'); T('… Wiederholung nach dem Wechsel zählt einmal', r.s === 200 && r.d.bereits === true && lesen("SELECT count(*) n FROM sanitaet_verlauf WHERE fall_id=? AND art='stelle_gewechselt'", N)[0].n === 1, r)
  r = await p(`stellen/${S3}/faelle`, B0, 'h1'); T('… auch der Beginn von vorhin', r.s === 200 && r.d.bereits === true && r.d.fall.stelle_id === S4, r)
  r = await g(`stellen/${S4}/tafel`, 'h1'); T('Drüben unter „Außeneinsatz“', r.d.tafel.draussen.some((z) => z.id === N && z.weg.schritt === 'unterwegs'), r)
  const pl4 = r.d.tafel.bereiche[0].plaetze
  r = await sch(N, 'angekommen', { platz_id: pl4[0].id, vorgang: V() }, 'h1'); T('Eingetroffen auf Liege 1', r.s === 200 && r.d.fall.stand === 'wartet' && r.d.fall.platz_id === pl4[0].id && r.d.fall.angekommen_am !== '', r)
  r = await sch(N, 'angekommen', { am: zeit(-3), vorgang: V() }, 'h4'); T('… später noch einmal gemeldet: nur im Verlauf', r.s === 200 && r.d.fall.platz_id === pl4[0].id && r.d.fall.version === zeile(N).version && r.d.vorher === zeile(N).version, r)
  r = await sch(N, 'beenden', { verbleib: 'rettungsdienst', version: zeile(N).version }, 'h1'); T('Übergeben', r.s === 200, r)
  await sch(N, 'uebernehmen', { version: zeile(N).version }, 'h4'); const dv = lesen('SELECT version FROM sanitaet_dokus WHERE fall_id=?', N)[0].version
  r = await p(`faelle/${N}/abschliessen`, { version: dv, signature: sig, vorgang: V() }, 'h4'); T('Abgeschlossen', r.s === 200, r)
  const pr = (await j('GET', `/api/collections/patients/records/${r.d.protokoll_id}`, null, su)).d.payload
  T('Ein Protokoll, alle Zeiten, ohne Lücke', pr.zeit_uebernahme === uhr(am) && pr.zeit_ankunft_patient === uhr(zeile(N).patient_am) && pr.zeit_abfahrt === uhr(zeile(N).unterwegs_am) && pr.zeit_uebergabe === uhr(zeile(N).beendet_am) && pr.sanitaetsdienst.draussen.ort === 'Eingang Nord' && pr.sanitaetsdienst.draussen.trupp.join() === 'Dana Beispiel', { s: 0, x: JSON.stringify(pr).slice(0, 900) })
  // Vor Ort versorgt, ohne je hier gewesen zu sein; solange jemand draußen ist, bleibt die Stelle offen
  r = await p(`stellen/${S3}/beenden`, {}, 'fuehrung'); T('Stelle beenden: noch jemand im Außeneinsatz', r.s === 409 && r.g === 'anwesend' && /Außeneins(atz|ätze)/.test(r.x), r)
  for (const x of zugleich.filter((y) => y.d.fall.stand === 'draussen')) { r = await sch(x.d.fall.id, 'beenden', { verbleib: 'entlassen', version: 1 }, 'h1'); T('Vor Ort versorgt', r.s === 200 && r.d.fall.stand === 'beendet', r) }
  r = await p(`stellen/${S3}/beenden`, {}, 'fuehrung'); T('… dann geht es', r.s === 200, r)
  // Fassung vor „Notfall draußen“: erst das Skript, dann geht es weiter
  const c = (await j('GET', '/api/collections/sanitaet_faelle', null, su)).d
  await j('PATCH', '/api/collections/sanitaet_faelle', { fields: c.fields.filter((f) => f.name !== 'los_am').map((f) => (f.name === 'stand' ? { ...f, values: f.values.filter((x) => x !== 'draussen') } : f)) }, su)
  r = await g('uebersicht', 'h1'); T('Alte Sammlung: nicht eingerichtet', r.s === 503 && r.g === 'nicht_eingerichtet', r)
  s = skript('anwenden'); T('Skript ergänzt Feld und Auswahl', /los_am/.test(s) && /stand um draussen/.test(s) && !/ACHTUNG/.test(s), { s: 0, x: s })
  s = skript('anwenden'); T('… danach nichts mehr zu tun', !/GEÄNDERT/.test(s) && !/ACHTUNG/.test(s), { s: 0, x: s })
  r = await g('uebersicht', 'h1'); T('… und es läuft', r.s === 200, r)
}

// ── Nachbereitung (Owner, 26.12.2026): Zahlen ohne Namen, Zeiten aus der Dienstliste ──
{
  const E4 = await einsatz(A, 'SAN-26-0004'), S5 = V(), takt = () => j('POST', S + 'takt', {}, su), saetze = () => lesen('SELECT * FROM sanitaet_auswertungen WHERE einsatz_id=?', E4), jahr = new Date().getFullYear()
  await sammlung('einsatz_anwesenheit', ['organization_id', 'einsatz_id', 'user_id', 'user_name', 'status', 'funktion'].map(txt).concat(dt('von'), dt('bis')))
  r = await p('stellen', { id: S5, einsatz_id: E4, name: 'UHS Marktplatz', bis: zeit(300), plaetze: PL }, 'fuehrung'); T('Dienst für die Nachbereitung', r.s === 200, r)
  for (const k of ['h1', 'h2', 'h3']) await p('dienstliste/eintragen', { einsatz_id: E4, user_id: P[k].id }, 'fuehrung')
  await p('dienstliste/anfragen', { einsatz_id: E4 }, 'h4')
  const ids = []
  for (let i = 0; i < 7; i++) { const f = V(); ids.push(f); r = await p(`stellen/${S5}/faelle`, { id: f, name: 'Mustermann', vorname: 'Erika', initialen: 'EM', alter_wert: i === 2 || i === 3 ? '9' : '40', alter_einheit: 'jahre', beschwerde: 'Umgeknickt', ...(i < 2 ? { draussen: 'los' } : {}) }, 'h1'); if (r.s !== 200) T('Aufnehmen ' + i, false, r) }
  r = await g(`einsatz/${E4}/auswertung`, 'fuehrung'); T('Auswertung: solange der Dienst läuft, keine Zahlen', r.s === 200 && r.d.stellen.length === 0 && r.d.offen === 1, r)
  r = await g('meine-zeiten', 'h1'); T('Zeiten: solange der Dienst läuft, kein Vorschlag', r.s === 200 && !r.d.zeiten.some((z) => z.einsatz_id === E4), r)
  r = await sch(ids[6], 'stornieren', { grund: 'doppelt', version: zeile(ids[6]).version }, 'admin'); T('Einer storniert', r.s === 200, r)
  for (const [i, f] of ids.slice(0, 6).entries()) { if (i > 1) { await sch(f, 'einschaetzen', { stufe: 'gelb', version: zeile(f).version }); await sch(f, 'stand', { stand: 'behandlung', version: zeile(f).version }) } r = await sch(f, 'beenden', { verbleib: i ? 'entlassen' : 'rettungsdienst', verbleib_an: 'Mutter', version: zeile(f).version }); if (r.s !== 200) T('Beenden ' + i, false, r) }
  // Der Dienst war gestern: 4 Stunden, die Patienten im Abstand von 20 Minuten, je 12 Minuten gewartet, 15 behandelt
  const ab = -26 * 60, von = zeit(ab), bis = zeit(ab + 240)
  await p('dienstliste/austragen', { id: lesen('SELECT id FROM sanitaet_dienstliste WHERE einsatz_id=? AND user_id=?', E4, P.h2.id)[0].id, art: 'normal' }, 'h2')
  r = await p(`stellen/${S5}/beenden`, {}, 'fuehrung'); T('Stelle beendet, 6 Protokolle offen', r.s === 200 && r.d.offene_protokolle === 6, r)
  sql('UPDATE sanitaet_stellen SET von=?, bis=?, beendet_am=? WHERE id=?', von, bis, zeit(ab + 250), S5); sql('UPDATE einsaetze SET alarm_am=? WHERE id=?', von, E4)
  sql("UPDATE sanitaet_dienstliste SET wirksam_ab=? WHERE einsatz_id=? AND status!='angefragt'", von, E4); sql("UPDATE sanitaet_dienstliste SET ausgetragen_am=? WHERE einsatz_id=? AND status='ausgetragen'", zeit(ab + 180), E4)
  ids.slice(0, 6).forEach((f, i) => sql('UPDATE sanitaet_faelle SET erfasst_am=?, los_am=?, patient_am=?, angekommen_am=?, behandlung_ab=?, beendet_am=? WHERE id=?', zeit(ab + i * 20), i < 2 ? zeit(ab + i * 20) : '', i < 2 ? zeit(ab + i * 20 + 4) : '', '', i > 1 ? zeit(ab + i * 20 + 12) : '', i === 5 ? zeit(ab + 245) : zeit(ab + i * 20 + 27), f))

  r = await g(`einsatz/${E4}/auswertung`, 'h1'); T('Auswertung: nicht für Einsatzkräfte', r.s === 403 && r.g === 'recht', r)
  r = await g(`auswertungen/${jahr}`, 'h1'); T('… auch nicht das Jahr', r.s === 403, r)
  r = await g(`einsatz/${E4}/nachbereitung`, 'h1'); T('… und nicht die Nachbereitung', r.s === 403, r)
  r = await g(`einsatz/${E4}/auswertung`, 'fremd'); T('Fremde Organisation: unbekannt', r.s === 404 && r.g === 'einsatz', r)
  const min = (a, b) => Math.round((Date.parse(b.replace(' ', 'T')) - Date.parse(a.replace(' ', 'T'))) / 60000)
  const fest = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v))
  const zahlenVon = (x) => { const y = x.d.stellen[0].zahlen; return fest([y.patienten, y.uebergeben, y.draussen, y.draussen_min, y.unter18, y.ohne_beginn, y.stufen, y.verbleib, y.voll && y.voll.n, y.saeulen.reduce((n, q) => n + q.n, 0)]) }
  const soll = fest([6, 1, 2, null, 2, 2, [{ stufe: 'gelb', n: 4, gemessen: 4, schnitt: 12, ziel: 30, im_ziel: 4 }, { stufe: '', n: 2, gemessen: 0, schnitt: null, ziel: null, im_ziel: null }], [{ id: 'entlassen', n: 5 }, { id: 'rettungsdienst', n: 1 }], 2, 6])
  for (const k of ['fuehrung', 'arzt', 'admin']) { r = await g(`einsatz/${E4}/auswertung`, k); T('Auswertung aus den Fällen: ' + k, r.s === 200 && zahlenVon(r) === soll && r.d.stellen[0].personen === 3 && min(r.d.stellen[0].von, r.d.stellen[0].bis) === 245, r); if (zahlenVon(r) !== soll) console.log(zahlenVon(r)) }
  const ohneNamen = (x) => !/Mustermann|Erika|"EM"|Umgeknickt|Beispiel|Mutter/.test(x) && !ids.some((f) => x.includes(f)); T('… ohne Namen und ohne Kennung eines Patienten', ohneNamen(r.x))

  // Zeiten aus der Dienstliste: bis zum letzten Patienten (5 Minuten nach dem geplanten Ende)
  r = await g('meine-zeiten', 'h1'); let m = r.d.zeiten.find((z) => z.einsatz_id === E4); T('Eigene Zeit als Vorschlag', r.s === 200 && m && min(m.von, m.bis) === 245 && m.stichwort === 'Stadtfest Musterstadt', r)
  r = await g('meine-zeiten', 'h2'); m = r.d.zeiten.find((z) => z.einsatz_id === E4); T('… früher ausgetragen', m && min(m.von, m.bis) === 180, r)
  for (const k of ['h4', 'leitstelle', 'fuehrung']) { r = await g('meine-zeiten', k); T('… nichts für ' + k, r.s === 200 && !r.d.zeiten.some((z) => z.einsatz_id === E4), r) }
  r = await g(`einsatz/${E4}/nachbereitung`, 'fuehrung')
  T('Nachbereitung: offen sind 6 Protokolle, eingetragen ist noch niemand', r.s === 200 && r.d.fertig && r.d.protokolle.gesamt === 6 && r.d.protokolle.fertig === 0 && r.d.protokolle.offen.length === 6 && !r.d.darf_protokolle && r.d.zeiten.offen === 0 && r.d.zeiten.fehlt === 3 && r.d.zeiten.liste.map((z) => z.name).join() === 'Anna Beispiel,Ben Beispiel,Cem Beispiel', r)
  T('… Ende der Stelle wie in der Dienstliste', min(r.d.stellen[0].von, r.d.stellen[0].bis) === 245, r)
  const dz = r.d.zeiten.liste, da = (k, v, b, st = 'offen') => sql('INSERT INTO einsatz_anwesenheit (id, organization_id, einsatz_id, user_id, status, von, bis) VALUES (?,?,?,?,?,?,?)', V(), A, E4, P[k].id, st, v, b)
  da('h1', dz[0].von, dz[0].bis); da('h2', dz[0].von, dz[0].bis); da('h4', dz[0].von, dz[0].bis, 'bestaetigt')
  r = await g(`einsatz/${E4}/nachbereitung`, 'fuehrung'); T('… zwei Zeiten zu prüfen, eine Person fehlt', r.d.zeiten.offen === 2 && r.d.zeiten.fehlt === 1, r)
  r = await g(`einsatz/${E4}/nachbereitung`, 'arzt'); T('… die ärztliche Leitung sieht die Zeiten nicht', r.s === 200 && r.d.zeiten === null && r.d.darf_protokolle === true, r)
  r = await g('nachbereitung', 'fuehrung'); m = r.d.dienste.find((d) => d.einsatz.id === E4); T('Startseite: Dienst mit dem, was offen ist', r.s === 200 && m && m.protokolle_offen === 6 && m.zeiten_offen === 2 && m.patienten === 6, r)
  r = await g('nachbereitung', 'h1'); T('… für Einsatzkräfte leer', r.s === 200 && r.d.dienste.length === 0, r)

  // Festhalten: erst, wenn nichts mehr offen ist; genau einmal; danach gehen die Fälle, die Zahlen bleiben
  r = await takt(); T('Takt: noch offene Protokolle, nichts gesichert', r.s === 200 && saetze().length === 0 && r.d.fehler === 0, r)
  sql("UPDATE sanitaet_faelle SET ueberfuehrt_am=? WHERE einsatz_id=? AND stand='beendet'", zeit(-60), E4)
  r = await takt(); T('Takt: gesichert', r.d.gesichert === 1 && saetze().length === 1 && r.d.fehler === 0, r)
  T('… im Datensatz steht niemand', ohneNamen(JSON.stringify(saetze()[0])) && !/user|person_|fall/.test(Object.keys(saetze()[0]).join()))
  r = await takt(); T('… genau einmal', r.d.gesichert === 0 && saetze().length === 1, r)
  const sid = saetze()[0].id
  for (const [m2, b] of [['PATCH', { personen: 99 }], ['DELETE', null]]) { r = await j(m2, `/api/collections/sanitaet_auswertungen/records/${sid}`, b, su); T(`… ${m2} auch für den Superuser nicht`, r.s === 400 || r.s === 403, r) }
  r = await j('GET', '/api/collections/sanitaet_auswertungen/records', null, P.admin.t); T('… über die API gesperrt', r.s === 403, r)
  sql("UPDATE sanitaet_faelle SET ueberfuehrt_am=? WHERE einsatz_id=? AND stand='beendet'", zeit(-31 * 1440), E4); sql("UPDATE sanitaet_faelle SET storniert_am=? WHERE einsatz_id=? AND stand='storniert'", zeit(-31 * 1440), E4)
  r = await takt(); T('Nach 30 Tagen sind die Patienten fort', r.d.geloescht === 7 && lesen('SELECT count(*) n FROM sanitaet_faelle WHERE einsatz_id=?', E4)[0].n === 0, r)
  r = await g(`einsatz/${E4}/auswertung`, 'arzt'); T('… die Zahlen dieselben', zahlenVon(r) === soll && r.d.stellen[0].personen === 3, r)
  r = await g('meine-zeiten', 'h1'); m = r.d.zeiten.find((z) => z.einsatz_id === E4); T('… der Vorschlag auch', m && min(m.von, m.bis) === 245, r)
  r = await g(`einsatz/${E4}/nachbereitung`, 'fuehrung'); T('… alle Protokolle fertig', r.d.protokolle.gesamt === 6 && r.d.protokolle.fertig === 6 && min(r.d.stellen[0].von, r.d.stellen[0].bis) === 245, r)
  await j('PATCH', `/api/collections/einsaetze/records/${E4}`, { keyword: 'Stadtfest Musterstadt Samstag' }, P.fuehrung.t)
  r = await g(`auswertungen/${new Date(Date.now() + ab * 60000).getFullYear()}`, 'admin'); m = r.d.stellen.find((x) => x.einsatz_id === E4); T('Jahr: alle Dienste, Titel wie jetzt am Einsatz', r.s === 200 && m && m.zahlen.patienten === 6 && m.einsatz_titel === 'Stadtfest Musterstadt Samstag' && r.d.stellen.length >= 2 && ohneNamen(r.x), r)
  r = await g(`auswertungen/${jahr - 1}`, 'admin'); T('… ein anderes Jahr nicht', r.s === 200 && !r.d.stellen.some((x) => x.einsatz_id === E4 && jahr === new Date(Date.now() + ab * 60000).getFullYear()), r)
  r = await g(`auswertungen/${jahr}`, 'fremd'); T('… fremde Organisation nicht', r.s === 200 && r.d.stellen.length === 0, r)
  for (const x of ['1999', 'abc', '2026.5', String(jahr + 5)]) { r = await g(`auswertungen/${x}`, 'admin'); T('… Jahr ' + x, r.s === 400 && r.g === 'jahr', r) }
  // Den Einsatz gibt es nicht mehr: Die Zahlen bleiben mit der Kopie des Namens
  sql('DELETE FROM einsaetze WHERE id=?', E4); r = await g(`einsatz/${E4}/auswertung`, 'admin'); T('Einsatz gelöscht: Zahlen bleiben', r.s === 200 && r.d.stellen[0].einsatz_titel === 'Stadtfest Musterstadt' && r.d.stellen[0].einsatz_nummer === 'SAN-26-0004', r)
  r = await g(`einsatz/${E4}/auswertung`, 'fremd'); T('… für andere weiter unbekannt', r.s === 404, r)
  // Lange kein Takt: erst die Zahlen, dann löschen
  const E5 = await einsatz(A, 'SAN-26-0005'), S6 = V(), sp = lesen('PRAGMA table_info(sanitaet_faelle)').map((c) => c.name), vorlage = zeile(F10 || '')
  await p('stellen', { id: S6, einsatz_id: E5, name: 'UHS Nord', bis: zeit(300), plaetze: PL }, 'fuehrung')
  if (vorlage) {
    for (let i = 0; i < 5; i++) sql(`INSERT INTO sanitaet_faelle (${sp.map((c) => '`' + c + '`').join()}) VALUES (${sp.map(() => '?').join()})`, ...sp.map((c) => ({ id: V(), einsatz_id: E5, stelle_id: S6, nummer: i + 1, stand: 'beendet', verbleib: 'entlassen', erfasst_am: zeit(-100 * 1440), beendet_am: zeit(-100 * 1440 + 30), ueberfuehrt_am: zeit(-99 * 1440) })[c] ?? vorlage[c]))
    sql("UPDATE sanitaet_stellen SET status='beendet', von=?, bis=?, beendet_am=? WHERE id=?", zeit(-100 * 1440 - 60), zeit(-100 * 1440 + 200), zeit(-100 * 1440 + 200), S6)
    r = await takt(); const x = lesen('SELECT zahlen FROM sanitaet_auswertungen WHERE stelle_id=?', S6)[0]
    T('Lange kein Takt: erst gesichert, dann gelöscht', r.d.gesichert === 1 && r.d.geloescht === 5 && r.d.fehler === 0 && x && JSON.parse(x.zahlen).patienten === 5, r)
  }
}

// ── Viele Fälle: Zeiten (nur Anzeige) ──
{
  const d = db(), sp = d.prepare('PRAGMA table_info(sanitaet_faelle)').all().map((c) => c.name), alt = d.prepare('SELECT * FROM sanitaet_faelle WHERE id=?').get(F10)
  const ein = d.prepare(`INSERT INTO sanitaet_faelle (${sp.map((c) => '`' + c + '`').join()}) VALUES (${sp.map(() => '?').join()})`)
  d.exec('BEGIN'); for (let i = 0; i < 499; i++) ein.run(...sp.map((c) => c === 'id' ? V() : c === 'nummer' ? 100 + i : c === 'stand' ? (i % 5 ? 'beendet' : 'wartet') : alt[c])); d.exec('COMMIT'); d.close()
  const mitte = async (fn, n = 7) => { const z = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(); z.push(performance.now() - t) } return Math.round(z.sort((a, b) => a - b)[n >> 1]) }
  const tafel = () => g(`stellen/${S2}/tafel`, 'h1')
  console.log(`  500 Fälle: Tafel ${await mitte(tafel)} ms, zehn Geräte zugleich ${await mitte(() => Promise.all(Array.from({ length: 10 }, tafel)), 3)} ms, Schritt ${await mitte(() => sch(F10, 'nachgesehen', {}))} ms, Aufnehmen ${await mitte(() => p(`stellen/${S2}/faelle`, { id: V() }, 'h1'))} ms`)
}
// ── Aufnehmen, während ein anderer Lauf schreibt ──
// push.pb.js schreibt jede Minute auf einer eigenen Verbindung (db().newQuery). Schreibt sie zwischen dem Lesen und dem
// Schreiben unserer Transaktion, scheiterte die Aufnahme nach 7 s mit „database is locked“ (gefunden am 26.12.2026).
{
  let n = 0; const d = db(); d.exec('PRAGMA busy_timeout=5000'); const schreibt = d.prepare('UPDATE push_geraete SET geraet=?')
  const takt = setInterval(() => { schreibt.run(String(n++)) }, 2), t0 = performance.now(), aus = []
  for (let i = 0; i < 12 && performance.now() - t0 < 20000; i++) aus.push((await p(`stellen/${S2}/faelle`, { id: V(), name: 'Mustermann' }, 'h1')).s)
  clearInterval(takt); d.close(); const ms = Math.round(performance.now() - t0)
  T('Aufnehmen, während ein anderer Lauf schreibt', aus.length === 12 && aus.every((x) => x === 200) && n > 20, { s: 0, x: `${aus.join()} nach ${ms} ms, ${n} fremde Schreibvorgänge` })
}

await j('PATCH', `/api/collections/organizations/records/${A}`, { is_active: false }, su); r = await g(`stellen/${S2}/tafel`, 'admin'); T('Organisation aus', r.s === 403 && r.g === 'modul', r)
r = await g('uebersicht', 'supb'); T('Supervisor anderer Organisation sieht nichts', r.s === 200 && r.d.dienste.every((d) => d.einsatz.id === EB), r)
await new Promise((x) => setTimeout(x, 3500))
const logs = new DatabaseSync(join(D, 'data', 'auxiliary.db')).prepare('SELECT message, data FROM _logs').all().map((l) => l.message + l.data).join('\n') + readFileSync(join(D, 'log'), 'utf8')
T('Log ohne Namen, Doku, PIN, Code', !/Mustermann|Erika|Sprunggelenk|Distorsion|73918264|Umgeknickt/.test(logs) && !logs.includes(code) && !logs.includes(tok))
const san = logs.split('\n').filter((l) => /\[sanitaet\]|gescheitert/.test(l)); console.log('  Log-Einträge des Hooks:', san.length, san.filter((l) => !/Takt/.test(l)).slice(0, 5).join(' | ').slice(0, 600))
console.log(`${gut} bestanden, ${schlecht.length} nicht (${ohneZiele}); Daten in ${D}`)
process.exit(schlecht.length ? 1 : 0)
