// Prüflauf: Wer liest und ändert Protokolle? Gegen ein echtes PocketBase mit allen Hooks, nur mit erfundenen Daten.
// Aufruf: node docs/entwuerfe/patienten/pruefung.mjs <pfad/zu/pocketbase> <port>
// Legt immer ein neues Verzeichnis im Temp-Ordner an, beginnt mit den Regeln aus Produktion (15.12.2026), setzt sie mit
// scripts/patienten-regeln.py und geht den Weg eines Protokolls durch: schreiben, 24 Stunden bearbeiten, freigeben,
// Rückfrage, Nachbearbeitung, nachträglich unterschreiben, archivieren. Nie gegen den echten Server.
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, copyFileSync, readdirSync, readFileSync, openSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const [bin, port] = process.argv.slice(2)
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const D = mkdtempSync(join(tmpdir(), `patienten-${port}-`)), B = `http://127.0.0.1:${port}`
for (const o of ['mig', 'hooks', 'sicherung']) mkdirSync(join(D, o))
for (const f of readdirSync(join(REPO, 'pb_hooks'))) if (f.endsWith('.js')) copyFileSync(join(REPO, 'pb_hooks', f), join(D, 'hooks', f))
execFileSync(bin, ['superuser', 'upsert', 'probe@example.org', 'probe-passwort-123', '--dir', join(D, 'data')], { stdio: 'ignore' })
const log = openSync(join(D, 'log'), 'w')
const pb = spawn(bin, ['serve', '--dev=false', '--http', `127.0.0.1:${port}`, '--dir', join(D, 'data'), '--hooksDir', join(D, 'hooks'), '--hooksWatch=false', '--migrationsDir', join(D, 'mig'), '--automigrate=false'], { stdio: ['ignore', log, log] })
process.on('exit', () => pb.kill())
for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/api/health')).ok) break } catch { /* startet */ } await new Promise((r) => setTimeout(r, 100)) }

const j = async (m, u, b, t) => {
  const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: t } : {}) }, body: b ? JSON.stringify(b) : undefined })
  const x = await r.text(); let d; try { d = JSON.parse(x) } catch { d = x }
  return { s: r.status, d, x }
}
let gut = 0; const schlecht = []
const T = (name, ok, r) => { if (ok) gut++; else { schlecht.push(name); console.log('FEHLT', name, r === undefined ? '' : (typeof r === 'string' ? r : `${r.s} ${r.x}`).slice(0, 300)) } }

// ── Aufbau wie in Produktion ──
const su = (await j('POST', '/api/collections/_superusers/auth-with-password', { identity: 'probe@example.org', password: 'probe-passwort-123' })).d.token
const f = (type) => (n) => ({ name: n, type, ...(type === 'text' ? { max: 5000 } : type === 'json' ? { maxSize: 2000000 } : {}) })
const [txt, js, dt, bo] = ['text', 'json', 'date', 'bool'].map(f)
const AUTO = [{ name: 'created', type: 'autodate', onCreate: true }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }]
const ORGREGEL = '@request.auth.organization_id = organization_id'
const sammlung = async (name, fields, regeln) => { const r = await j('POST', '/api/collections', { name, type: 'base', fields: [...fields, ...AUTO], ...regeln }, su); if (r.s !== 200) throw new Error(name + ' ' + r.x); return r.d }
const u = (await j('GET', '/api/collections/users', null, su)).d
const ru = await j('PATCH', '/api/collections/users', { fields: [...u.fields.filter((x) => x.name !== 'name'), txt('name'), txt('organization_id'), txt('role'), bo('supervisor'), bo('disabled'), dt('expires_at'), js('permissions'), js('temp_permissions'), js('zusatzrollen')], listRule: '@request.auth.id != ""', viewRule: '@request.auth.id != ""' }, su)
if (ru.s !== 200) throw new Error(ru.x)
const orgs = await sammlung('organizations', [txt('org_name'), txt('org_code'), js('freigeschaltet'), js('hidden_forms'), js('form_config'), bo('is_active')], { listRule: '', viewRule: '' })
await sammlung('patients', [{ name: 'organization_id', type: 'relation', collectionId: orgs.id, maxSelect: 1 }, txt('title'), txt('status'), js('payload'), txt('absender_status'), txt('admin_name'), txt('admin_datum'), txt('admin_unterschrift')],
  { listRule: ORGREGEL, viewRule: ORGREGEL, createRule: '', updateRule: ORGREGEL, deleteRule: '@request.auth.supervisor = true || @request.auth.role = "mpg"' })
await sammlung('access_logs', ['access_code', 'patient_id', 'patient_name', 'organization_id', 'event', 'user_agent'].map(txt),
  { createRule: '@request.body.organization_id != "" && @request.body.access_code != "" && (@request.body.event = "granted" || @request.body.event = "dob_failed" || @request.body.event = "locked" || @request.body.event = "expired")' })

const org = async (name) => (await j('POST', '/api/collections/organizations/records', { org_name: name, org_code: name.slice(-6).toLowerCase(), freigeschaltet: ['patienten', 'einsaetze'], is_active: true }, su)).d.id
const A = await org('Feuerwehr Musterstadt'), Bo = await org('Feuerwehr Beispielhausen')
const PW = 'geheim-12345', P = {}
const person = async (k, name, o, rest) => {
  const mail = `${k}@example.org`
  const r = await j('POST', '/api/collections/users/records', { email: mail, password: PW, passwordConfirm: PW, name, organization_id: o, role: 'benutzer', permissions: { dashboard: true }, verified: true, ...rest }, su)
  if (r.s !== 200) throw new Error(k + ' ' + r.x)
  P[k] = { id: r.d.id, name, t: (await j('POST', '/api/collections/users/auth-with-password', { identity: mail, password: PW })).d.token }
}
const inMs = (ms) => new Date(Date.now() + ms).toISOString().replace('T', ' ')
await Promise.all([
  person('verf', 'Anna Beispiel', A), person('tf', 'Ben Beispiel', A), person('m1', 'Cem Beispiel', A), person('m2', 'Dana Beispiel', A), person('m3', 'Emil Beispiel', A),
  person('neben', 'Nora Neben', A), person('fuehrung', 'Jonas Weber', A, { permissions: { dashboard: true, einsaetze: true } }),
  person('arzt', 'Kim Muster', A, { permissions: { dashboard: true, patienten: true } }), person('leitung', 'Lena Berger', A, { role: 'admin' }), person('sup', 'Sven Super', A, { supervisor: true }),
  person('zeit', 'Zora Zeit', A, { temp_permissions: { patienten: { until: inMs(36e5) } } }), person('vorbei', 'Vera Vorbei', A, { temp_permissions: { patienten: { until: inMs(-36e5) } } }),
  person('teil', 'Tom Teilnehmer', A, { role: 'teilnehmer' }), person('geraet', 'Gerd Geraet', A, { role: 'mpg' }),
  person('fremd', 'Fritz Fremd', Bo, { role: 'admin' }), person('fsup', 'Sina Super', Bo, { supervisor: true }),
])
const ALLE = Object.keys(P), BERECHTIGT = ['arzt', 'leitung', 'sup', 'zeit']
const R = '/api/collections/patients/records'
const liest = async (id) => {
  const aus = []
  const alle = await Promise.all(ALLE.map(async (k) => [k, ...await Promise.all([j('GET', `${R}/${id}`, null, P[k].t), j('GET', `${R}?perPage=200&fields=id`, null, P[k].t)])]))
  for (const [k, v, l] of alle) {
    const inListe = l.s === 200 && l.d.items.some((x) => x.id === id)
    if ((v.s === 200) !== inListe) T(`Einzelabruf und Liste gleich (${k})`, false, v)
    if (v.s === 200) aus.push(k)
  }
  return aus.sort().join(' ')
}
const soll = (...k) => [...BERECHTIGT, ...k].sort().join(' ')
let nr = 0
const kennung = () => ('p' + String(++nr) + 'abcdefghijklmnop').slice(0, 15)
const senden = async (payload, wer, rest) => {
  const id = kennung()
  const code = (await j('GET', '/api/collections/organizations/records/' + A)).d.org_code
  const r = await j('POST', `/api/responda/formular/${code}/absenden`, { formular: 'patienten', maske: 'doku', id, daten: { title: 'Protokoll', payload }, ...rest }, wer && P[wer].t)
  return { id, r }
}
const besatzung = { mannschaft_tf: 'Ben Beispiel', mannschaft_1: 'Cem Beispiel', mannschaft_2: 'Dana Beispiel', mannschaft_3: 'Emil Beispiel' }

// ── Vorher: jedes Mitglied liest alles ──
const eins = await senden({ vorname: 'Erika', name: 'Mustermann', einsatz_nr: 'E-1', unterschrift: 'Anna Beispiel', ...besatzung }, 'verf')
T('Protokoll angemeldet gesendet', eins.r.s === 200 && eins.r.d.absender && eins.r.d.absender.status === 'bestaetigt', eins.r)
const vorher = await liest(eins.id); T('Vorher liest auch, wer nicht beteiligt ist', /neben/.test(vorher) && /teil/.test(vorher), vorher)

// ── Skript ──
const alt = async (p, st) => { const id = kennung(); const x = await j('POST', R, { id, organization_id: A, title: 'Alt', status: 'freigegeben', payload: p, absender_status: st || '' }, su); if (x.s !== 200) throw new Error(x.x); return id }
const nurName = await alt({ name: 'Mustermann', mannschaft_tf: 'Ben Beispiel' }), leer = await alt(null)
const skript = (...a) => { try { return execFileSync('python3', [join(REPO, 'scripts/patienten-regeln.py'), ...a], { env: { ...process.env, RESPONDA_API: B, RESPONDA_SUPERUSER: 'probe@example.org', RESPONDA_SUPERUSER_PASSWORT: 'probe-passwort-123', RESPONDA_SICHERUNG: join(D, 'sicherung'), no_proxy: '*', PYTHONDONTWRITEBYTECODE: '1' } }).toString() } catch (e) { return String(e.stdout) + String(e.stderr) } }
const regeln = async () => { const c = (await j('GET', '/api/collections/patients', null, su)).d; return [c.listRule, c.viewRule, c.updateRule, c.deleteRule] }
const dateien = () => readdirSync(join(D, 'sicherung')).sort()
let s = skript(); T('Nur zeigen ändert nichts', !/GEÄNDERT/.test(s) && (await regeln())[0] === ORGREGEL, s)
T('Zahlen vorab', /3 Protokolle: 1 mit verknüpfter Mannschaft oder Verfasser, 2 danach nur/.test(s) && !/Erika|Mustermann/.test(s), s)
s = skript('anwenden'); T('Anwenden aus Produktion', /patients: listRule, viewRule, updateRule, deleteRule gesetzt/.test(s) && !/ACHTUNG/.test(s), s)
const ziel = await regeln()
s = skript('zurueck', join(D, 'sicherung', dateien()[0])); T('Zurück', (await regeln())[0] === ORGREGEL, s)
// Von der ersten Fassung (19.12.2026) aus
const konto = ziel[0].slice(0, ziel[0].indexOf(' && (@request.auth.supervisor'))
let r = await j('PATCH', '/api/collections/patients', { listRule: konto, viewRule: konto, updateRule: konto + ' && @request.body.organization_id:isset = false', deleteRule: ziel[3] }, su)
T('Erste Fassung gesetzt', r.s === 200, r); T('Erste Fassung: Unbeteiligte lesen', /neben/.test(await liest(eins.id)))
s = skript('anwenden'); T('Anwenden aus der ersten Fassung', /erste Fassung vom 19\.12\.2026 gefunden/.test(s) && JSON.stringify(await regeln()) === JSON.stringify(ziel), s)
// Von der zweiten Fassung (25.12.2026, noch ohne Sanitätsdienst) aus
const ohneDienst = ziel.map((x) => x.replace('payload.sanitaetsdienst.schreiber ~ @request.auth.id || ', '')); T('Regel kennt Mitschreibende im Sanitätsdienst', ohneDienst[0] !== ziel[0] && ohneDienst[2] !== ziel[2])
r = await j('PATCH', '/api/collections/patients', { listRule: ohneDienst[0], viewRule: ohneDienst[1], updateRule: ohneDienst[2], deleteRule: ohneDienst[3] }, su); s = skript('anwenden')
T('Anwenden aus der zweiten Fassung', r.s === 200 && /Fassung vom 25\.12\.2026 gefunden/.test(s) && JSON.stringify(await regeln()) === JSON.stringify(ziel), s)
s = skript('anwenden'); T('Zweimal: nichts zu ändern', !/GEÄNDERT/.test(s) && /nichts zu ändern/.test(s), s)
await j('PATCH', '/api/collections/patients', { viewRule: '@request.auth.id != ""' }, su); s = skript('anwenden')
T('Fremde Regel bleibt stehen', /weicht vom Stand/.test(s) && (await regeln())[1] === '@request.auth.id != ""', s)
await j('PATCH', '/api/collections/patients', { viewRule: ziel[1] }, su)

// ── Wer liest ──
r = await liest(eins.id); T('Verfasser, ganze Mannschaft und Berechtigte, sonst niemand', r === soll('verf', 'tf', 'm1', 'm2', 'm3'), r)
r = await j('GET', `${R}?perPage=200`); T('Ohne Anmeldung nichts', r.s === 200 && r.d.totalItems === 0, r)
r = await j('GET', `${R}/${eins.id}`); T('Ohne Anmeldung kein Einzelabruf', r.s === 404, r)
r = await j('GET', `${R}?filter=${encodeURIComponent('payload.name = "Mustermann"')}`, null, P.neben.t); T('Suche nach Namen verrät Unbeteiligten nichts', r.s === 200 && r.d.totalItems === 0, r)
r = await j('GET', `/api/collections/organizations/records?filter=${encodeURIComponent('patients_via_organization_id.id != ""')}`, null, P.neben.t); T('Filter über Verweis gesperrt', r.s === 400, r)
r = await senden({ vorname: 'Max', name: 'Mustermann' }, 'neben'); const zwei = r.id
r = await liest(zwei); T('Ohne Mannschaft: nur Verfasser und Berechtigte', r === soll('neben'), r)

// Mitschreibende gibt es nur im Sanitätsdienst, und nur der Server trägt sie ein
r = await senden({ vorname: 'Erika', name: 'Mustermann', unterschrift: 'Anna Beispiel', sanitaetsdienst: { schreiber: [P.neben.id] } }, 'verf'); const unter = r.id
r = await j('PATCH', `${R}/${unter}`, { payload: { name: 'Mustermann', sanitaetsdienst: { schreiber: [P.neben.id] } } }, P.verf.t); T('Untergeschobene Liste: gespeichert ohne sie', r.s === 200 && !r.d.payload.sanitaetsdienst, r)
r = await liest(unter); T('Untergeschobene Liste öffnet nichts', r === soll('verf'), r); await j('DELETE', `${R}/${unter}`, null, su)

// Die Glocke zählt ohne Berechtigung nur, was man selbst noch bearbeiten kann (Filter wörtlich aus der App)
const glocke = /const EIGENE_OFFENE = '([^']+)'/.exec(readFileSync(join(REPO, 'src/pages/hub/useNeuigkeiten.ts'), 'utf8'))[1]
const offene = async (k) => { const x = await j('GET', `${R}?fields=id&filter=${encodeURIComponent(glocke.replaceAll('{:org}', `"${A}"`).replaceAll('{:ich}', `"${P[k].id}"`))}`, null, P[k].t); return x.s === 200 ? x.d.totalItems : x.x }
r = [await offene('verf'), await offene('tf'), await offene('m1'), await offene('neben'), await offene('fuehrung')].join(); T('Glocke: Verfasser und Teamführer je eins, Mannschaft und Unbeteiligte keins', r === '1,1,0,1,0', r)

// ── 24 Stunden bearbeiten, wie die App es tut ──
const payload = async (id) => (await j('GET', `${R}/${id}`, null, su)).d.payload
const aendern = async (id, wer, neu, rest) => j('PATCH', `${R}/${id}`, { payload: { ...(await payload(id)), ...neu }, ...rest }, P[wer].t)
T('Frist 24 Stunden', Math.abs(Date.parse((await payload(eins.id)).frist) - Date.now() - 864e5) < 6e4)
r = await aendern(eins.id, 'verf', { hf: '80' }); T('Verfasser ändert', r.s === 200 && r.d.payload.hf === '80', r)
r = await aendern(eins.id, 'tf', { hf: '82' }); T('Teamführer ändert', r.s === 200 && r.d.payload.hf === '82', r)
T('Änderungen vermerkt', (await payload(eins.id)).aenderungen.map((x) => x.name).join() === 'Anna Beispiel,Ben Beispiel')
for (const k of ['neben', 'fuehrung', 'teil', 'vorbei', 'geraet', 'fremd']) { r = await aendern(eins.id, k, { hf: '1' }); T(`Ändern abgelehnt (${k})`, r.s === 404, r) }
r = await aendern(eins.id, 'verf', { mannschaft_3: 'Nora Neben', mannschaft: { ...(await payload(eins.id)).mannschaft, m3: null } }); T('Mannschaft geändert', r.s === 200 && r.d.payload.mannschaft.m3.id === P.neben.id, r)
r = await liest(eins.id); T('Neue Person liest, die herausgenommene nicht mehr', r === soll('verf', 'tf', 'm1', 'm2', 'neben'), r)
r = await j('PATCH', `${R}/${eins.id}`, { organization_id: Bo }, P.tf.t); T('Organisation wechseln geht nicht', r.s === 404, r)
r = await j('PATCH', `${R}/${eins.id}`, { status: 'freigegeben' }, P.tf.t); T('Teamführer gibt frei', r.s === 200 && r.d.status === 'freigegeben', r)
r = await liest(eins.id); T('Freigegeben: dieselben lesen', r === soll('verf', 'tf', 'm1', 'm2', 'neben'), r)
r = await aendern(eins.id, 'arzt', { rueckfragen: [{ id: '1', frage: 'Uhrzeit?', status: 'offen' }] }); T('Rückfrage der Berechtigten', r.s === 200, r)
r = await aendern(eins.id, 'tf', { stellungnahmen: [{ id: '2', rueckfrage_id: '1', text: '10:15' }] }); T('Antwort nach der Freigabe', r.s === 200 && r.d.payload.stellungnahmen.length === 1, r)
r = await aendern(eins.id, 'leitung', { tf_reopen: { expires_at: new Date(Date.now() + 36e5).toISOString() } }); T('Nachbearbeitung geöffnet', r.s === 200, r)
r = await aendern(eins.id, 'tf', { hf: '84' }); T('Nachbearbeitung durch den Teamführer', r.s === 200 && r.d.payload.hf === '84', r)
r = await j('PATCH', `${R}/${eins.id}`, { status: 'archiviert', admin_name: 'Lena Berger' }, P.leitung.t); T('Archiviert', r.s === 200, r)
r = await liest(eins.id); T('Archiviert: dieselben lesen weiter', r === soll('verf', 'tf', 'm1', 'm2', 'neben'), r)
// Frist abgelaufen: die App der Mannschaft gibt frei, der stündliche Lauf ebenso
await j('PATCH', `${R}/${zwei}`, { payload: { ...(await payload(zwei)), frist: new Date(Date.now() - 1000).toISOString() } }, su)
r = await j('PATCH', `${R}/${zwei}`, { status: 'freigegeben' }, P.neben.t); T('Nach der Frist gibt die App des Verfassers frei', r.s === 200 && r.d.status === 'freigegeben', r)

// ── Unterschrift ausstehend ──
r = await senden({ vorname: 'Erika', name: 'Mustermann', unterschrift: 'Anna Beispiel', ...besatzung }, null, { absender: { name: 'Anna Beispiel', ausstehend: true } }); const drei = r.id
T('Ohne Anmeldung unter dem Namen: wartet auf Unterschrift', r.r.s === 200 && r.r.d.absender.status === 'ausstehend', r.r)
r = await liest(drei); T('Ausstehend: nur wer unterschreiben soll und Berechtigte', r === soll('verf'), r)
r = await j('GET', '/api/responda/formular/unterschriften', null, P.verf.t); T('Steht unter „Wartet auf deine Unterschrift“', r.s === 200 && r.x.includes(drei), r)
r = await j('POST', '/api/responda/formular/unterschreiben', { formular: 'patienten', id: drei }, P.verf.t); T('Unterschrieben', r.s === 200, r)
r = await liest(drei); T('Danach auch die Mannschaft', r === soll('verf', 'tf', 'm1', 'm2', 'm3'), r)
r = await senden({ vorname: 'Max', name: 'Mustermann', unterschrift: 'Anna Beispiel' }, null, { absender: { name: 'Anna Beispiel', ausstehend: true } }); const vier = r.id
r = await j('POST', '/api/responda/formular/zurueckweisen', { formular: 'patienten', id: vier }, P.verf.t); T('„Das war ich nicht“', r.s === 200, r)
r = await liest(vier); T('Danach nur noch Berechtigte', r === soll(), r)
r = await j('POST', '/api/responda/formular/ohne-unterschrift', { formular: 'patienten', id: vier, grund: 'Verfasser unbekannt, geprüft' }, P.leitung.t); T('Ohne Unterschrift abgeschlossen', r.s === 200, r)
r = await liest(vier); T('Ohne Unterschrift: nur Berechtigte', r === soll(), r)

// ── Ältere Protokolle und untergeschobene Angaben ──
r = await liest(await alt({ name: 'Mustermann', mannschaft: { tf: { id: P.tf.id, name: 'Ben Beispiel' }, m1: { id: '', name: 'Unbekannt' } } })); T('Altes Protokoll mit Kennung: Teamführer', r === soll('tf'), r)
r = await liest(nurName); T('Altes Protokoll nur mit Namen: Berechtigte', r === soll(), r)
r = await liest(await alt({ name: 'Mustermann', absender: { id: P.neben.id, name: 'Nora Neben', status: 'bestaetigt' } })); T('Verfasser ohne Bestätigung des Servers zählt nicht', r === soll(), r)
r = await liest(await alt({ name: 'Mustermann', mannschaft: { m2: { id: P.teil.id } } })); T('Teilnehmende nie, auch nicht in der Mannschaft', r === soll(), r)
r = await liest(await alt({ name: 'Mustermann', mannschaft: { m2: { id: P.fremd.id } } })); T('Andere Organisation nie', r === soll(), r)
r = await liest(leer); T('Leerer Inhalt: nur Berechtigte', r === soll(), r)
const deakt = P.m1; await j('PATCH', '/api/collections/users/records/' + deakt.id, { disabled: true }, su); r = await liest(drei); T('Deaktiviert: Mannschaft liest nicht mehr', r === soll('verf', 'tf', 'm2', 'm3'), r)

// ── Löschen ──
for (const k of ['verf', 'tf', 'arzt', 'leitung', 'geraet', 'fsup']) { r = await j('DELETE', `${R}/${drei}`, null, P[k].t); T(`Löschen abgelehnt (${k})`, r.s === 404, r) }
r = await j('DELETE', `${R}/${drei}`, null, P.sup.t); T('Supervisor löscht', r.s === 204, r)

// ── Live-Meldungen (Unitas lädt darüber neu) ──
const live = async (k) => {
  const ab = new AbortController(), x = await fetch(B + '/api/realtime', { signal: ab.signal }), l = x.body.getReader(), z = new TextDecoder()
  let puffer = ''; const da = []
  const erst = z.decode((await l.read()).value); const cid = /"clientId":"([^"]+)"/.exec(erst)[1]
  await j('POST', '/api/realtime', { clientId: cid, subscriptions: ['patients/*'] }, P[k].t)
  ;(async () => { try { for (;;) { const { value, done } = await l.read(); if (done) break; puffer += z.decode(value); da.push(puffer) } } catch { /* zu */ } })()
  return { text: () => puffer, zu: () => ab.abort() }
}
const [lv, ln, la] = [await live('m2'), await live('fuehrung'), await live('arzt')]
await aendern(eins.id, 'arzt', { hf: '90' }); await new Promise((x) => setTimeout(x, 700))
T('Live: Mannschaft', lv.text().includes(eins.id)); T('Live: Berechtigte', la.text().includes(eins.id)); T('Live: Unbeteiligte nichts', !ln.text().includes(eins.id), ln.text())
for (const x of [lv, ln, la]) x.zu()

const pr = (() => { try { return execFileSync('python3', [join(REPO, 'scripts/patienten-pruefen.py')], { env: { ...process.env, RESPONDA_API: B, RESPONDA_SUPERUSER: 'probe@example.org', RESPONDA_SUPERUSER_PASSWORT: 'probe-passwort-123', no_proxy: '*', PYTHONDONTWRITEBYTECODE: '1' } }).toString() } catch (e) { return String(e.stdout) + String(e.stderr) } })()
T('patienten-pruefen.py bestätigt die Regeln', /lesen nur Verfasser, Mannschaft und Berechtigte/.test(pr) && !/Mustermann/.test(pr), pr)
T('Log ohne Namen', !/Mustermann/.test(readFileSync(join(D, 'log'), 'utf8')))
console.log(`${gut} bestanden, ${schlecht.length} nicht; Daten in ${D}`)
process.exit(schlecht.length ? 1 : 0)
