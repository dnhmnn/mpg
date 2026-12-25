#!/usr/bin/env node
// Startprobe der Server-Hooks: Startet ein echtes PocketBase mit pb_hooks auf einem leeren
// Wegwerf-Verzeichnis und prüft, dass die Hooks geladen sind.
//
// Ein Syntaxfehler in einer Datei unter pb_hooks hält PocketBase beim Start an (geprüft auf
// 0.28.4 und 0.40.5). `node --check` findet nicht alles, was die JSVM von PocketBase ablehnt;
// diese Probe findet es, bevor der Owner die Dateien nach /opt/pb_hooks kopiert.
//
// Aufruf: node scripts/hooks-rauchprobe.mjs --bin <pfad/zu/pocketbase> [--port 8090] [--hooks pb_hooks]
//
// Prüft:
//   1. /api/health liefert 200 (sonst: Log ausgeben, Ende mit 1),
//   2. GET /api/responda/formular/rauchprobe/stand liefert 404 MIT grund "organisation"
//      (Route aus formular.pb.js geladen; die Sammlung fehlt im leeren Verzeichnis),
//   3. POST /api/crons/doku_frist als Superuser liefert 204,
//   4. GET /api/responda/formular/diagnose als Superuser nennt die Felder der eigenen Formulare
//      (form_templates.version, form_submissions.status): formular.pb.js ist der Stand mit den
//      eigenen Formularen. eigene-formulare.pb.js und cirs.pb.js startet PocketBase mit allen
//      anderen *.pb.js; ein Syntaxfehler darin fiele schon bei 1. auf,
//   5. GET /api/responda/push/stand ohne Anmeldung liefert 401 MIT grund "nicht_angemeldet"
//      (Routen aus push.pb.js geladen),
//   6. POST /api/crons/responda_push_takt als Superuser liefert 204 (Takt der Push-Hooks läuft,
//      auch ohne Sammlungen und Dienst),
//   7. GET /api/responda/einsatzdoku/stand ohne Anmeldung liefert 401 MIT grund "nicht_angemeldet"
//      (Routen aus einsatzdoku.pb.js geladen, samt einsatzdoku-server.js und einsatzdoku-regeln.js),
//   8. GET /api/responda/einsatzdoku/einstellungen ohne Anmeldung liefert 401 MIT grund "nicht_angemeldet", und der
//      FE2-Eingang GET /api/responda/alarm/<unbekannter Schlüssel> liefert 403 { ok: false, grund: "schluessel" }
//      (Paket 2 der Einsatzdokumentation: Einstellungen, Alarm-Eingang),
//   9. GET /api/collections/organizations/records?filter=patients_via_organization_id.id != "" ohne Anmeldung liefert
//      400 MIT grund "patientenpfad" (Filter über Verweise auf Patientendaten, pb_hooks/patientenzugang.pb.js, Punkt 2;
//      der Hook lehnt vor der Abfrage ab, auch ohne die Sammlungen),
//  10. GET /api/responda/sanitaet/stand als Superuser nennt die Fassung, ohne Anmeldung 401 MIT grund "nicht_angemeldet"
//      (Routen aus sanitaet.pb.js geladen, samt sanitaet-server.js und sanitaet-regeln.js).
// Nie gegen den echten Server: das Verzeichnis ist neu und wird danach gelöscht.

import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, openSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const wert = (name, vorgabe) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : vorgabe
}
const bin = wert('--bin', '')
const port = Number(wert('--port', '8090'))
const hooks = resolve(wert('--hooks', join(dirname(fileURLToPath(import.meta.url)), '..', 'pb_hooks')))

if (!bin || !existsSync(bin)) {
  console.error('Aufruf: node scripts/hooks-rauchprobe.mjs --bin <pfad/zu/pocketbase> [--port 8090]')
  process.exit(2)
}

const dir = mkdtempSync(join(tmpdir(), 'pb-rauchprobe-'))
const logDatei = join(dir, 'server.log')
const B = `http://127.0.0.1:${port}`
let server = null
let lebt = false

function ende(code, text) {
  if (text) console[code === 0 ? 'log' : 'error'](text)
  if (code !== 0) {
    try { console.error('--- PocketBase-Log ---\n' + readFileSync(logDatei, 'utf8').slice(-6000)) } catch { /* kein Log */ }
  }
  try { if (server && lebt) server.kill() } catch { /* schon beendet */ }
  setTimeout(() => {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* egal */ }
    process.exit(code)
  }, 300)
}

try {
  execFileSync(bin, ['superuser', 'upsert', 'rauchprobe@example.invalid', 'rauchprobe-12345', '--dir', join(dir, 'data')], { stdio: 'ignore' })
} catch (e) {
  ende(1, `superuser upsert fehlgeschlagen: ${e.message}`)
}

const log = openSync(logDatei, 'w')
server = spawn(bin, ['serve', '--http', `127.0.0.1:${port}`, '--dir', join(dir, 'data'), '--hooksDir', hooks, '--hooksWatch=false'], { stdio: ['ignore', log, log] })
lebt = true
server.on('exit', () => { lebt = false })

let gesund = false
for (let i = 0; i < 200 && lebt; i++) {
  try { if ((await fetch(`${B}/api/health`)).status === 200) { gesund = true; break } } catch { /* startet noch */ }
  await new Promise((r) => setTimeout(r, 100))
}
if (!gesund) ende(1, lebt ? 'PocketBase antwortet nicht auf /api/health.' : 'PocketBase hat sich beim Start beendet (Syntaxfehler in pb_hooks?).')
else {
  const stand = await fetch(`${B}/api/responda/formular/rauchprobe/stand`)
  let body = null
  try { body = await stand.json() } catch { body = null }
  if (stand.status !== 404 || !body || body.grund !== 'organisation') {
    ende(1, `Route /api/responda/formular/{code}/stand nicht geladen: ${stand.status} ${JSON.stringify(body)}`)
  } else {
    const auth = await fetch(`${B}/api/collections/_superusers/auth-with-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'rauchprobe@example.invalid', password: 'rauchprobe-12345' }),
    })
    const token = (await auth.json().catch(() => ({}))).token
    // POST /api/crons/{id} gibt es erst ab PocketBase 0.24; auf 0.23.x (Produktion) antwortet es 404.
    const cron = await fetch(`${B}/api/crons/doku_frist`, { method: 'POST', headers: { Authorization: token || '' } })
    const ohneCronRoute = cron.status === 404
    if (cron.status !== 204 && !ohneCronRoute) ende(1, `POST /api/crons/doku_frist: ${cron.status} ${await cron.text()}`)
    else {
      const diag = await fetch(`${B}/api/responda/formular/diagnose`, { headers: { Authorization: token || '' } })
      const d = await diag.json().catch(() => ({}))
      const felder = d && d.felder ? Object.keys(d.felder) : []
      if (diag.status !== 200 || !felder.includes('form_templates.version') || !felder.includes('form_submissions.status')) {
        ende(1, `GET /api/responda/formular/diagnose: ${diag.status} ${JSON.stringify(d).slice(0, 300)} (formular.pb.js ohne die eigenen Formulare?)`)
      } else {
        const push = await fetch(`${B}/api/responda/push/stand`)
        const pb = await push.json().catch(() => null)
        if (push.status !== 401 || !pb || pb.grund !== 'nicht_angemeldet') ende(1, `GET /api/responda/push/stand: ${push.status} ${JSON.stringify(pb)} (push.pb.js nicht geladen?)`)
        else {
          // Ohne /api/crons (0.23.x): den Takt über die eigene Route der Push-Hooks anstoßen
          const takt = ohneCronRoute
            ? await fetch(`${B}/api/responda/push/takt`, { method: 'POST', headers: { Authorization: token || '', 'Content-Type': 'application/json' }, body: '{}' })
            : await fetch(`${B}/api/crons/responda_push_takt`, { method: 'POST', headers: { Authorization: token || '' } })
          if (takt.status !== (ohneCronRoute ? 200 : 204)) ende(1, `Push-Takt: ${takt.status} ${await takt.text()}`)
          else {
            const ed = await fetch(`${B}/api/responda/einsatzdoku/stand`)
            const eb = await ed.json().catch(() => null)
            if (ed.status !== 401 || !eb || eb.grund !== 'nicht_angemeldet') ende(1, `GET /api/responda/einsatzdoku/stand: ${ed.status} ${JSON.stringify(eb)} (einsatzdoku.pb.js nicht geladen?)`)
            else {
              const es = await fetch(`${B}/api/responda/einsatzdoku/einstellungen`)
              const esb = await es.json().catch(() => null)
              const al = await fetch(`${B}/api/responda/alarm/${'R'.repeat(32)}?nummer=1&stichwort=Rauchprobe`)
              const alb = await al.json().catch(() => null)
              if (es.status !== 401 || !esb || esb.grund !== 'nicht_angemeldet') ende(1, `GET /api/responda/einsatzdoku/einstellungen: ${es.status} ${JSON.stringify(esb)} (Paket 2 nicht geladen?)`)
              else if (al.status !== 403 || !alb || alb.ok !== false || alb.grund !== 'schluessel') ende(1, `GET /api/responda/alarm/<Schlüssel>: ${al.status} ${JSON.stringify(alb)} (FE2-Eingang nicht geladen?)`)
              else {
                const vf = await fetch(`${B}/api/collections/organizations/records?filter=${encodeURIComponent('patients_via_organization_id.id != ""')}`)
                const vfb = await vf.json().catch(() => null)
                if (vf.status !== 400 || !vfb || vfb.grund !== 'patientenpfad') ende(1, `Verweis-Filter auf Patientendaten: ${vf.status} ${JSON.stringify(vfb)} (patientenzugang.pb.js ohne Punkt 2?)`)
                else {
                  const sa = await fetch(`${B}/api/responda/sanitaet/stand`)
                  const sab = await sa.json().catch(() => null)
                  const ss = await fetch(`${B}/api/responda/sanitaet/stand`, { headers: { Authorization: token || '' } })
                  const ssb = await ss.json().catch(() => null)
                  if (sa.status !== 401 || !sab || sab.grund !== 'nicht_angemeldet') ende(1, `GET /api/responda/sanitaet/stand: ${sa.status} ${JSON.stringify(sab)} (sanitaet.pb.js nicht geladen?)`)
                  else if (ss.status !== 200 || !ssb || !(ssb.fassung >= 1) || !(ssb.regeln >= 1)) ende(1, `GET /api/responda/sanitaet/stand als Superuser: ${ss.status} ${JSON.stringify(ssb)} (sanitaet-server.js oder sanitaet-regeln.js?)`)
                  else ende(0, `Rauchprobe bestanden: ${bin} startet mit ${hooks}, Formular-Routen (mit eigenen Formularen), ${ohneCronRoute ? 'Frist-Lauf registriert (von Hand anstoßen geht in dieser Version nicht)' : 'Frist-Lauf'}, Push-Routen, Push-Takt, Einsatzdokumentation, FE2-Eingang, die Sperre für Verweis-Filter auf Patientendaten und der Sanitätsdienst sind geladen.`)
                }
              }
            }
          }
        }
      }
    }
  }
}
