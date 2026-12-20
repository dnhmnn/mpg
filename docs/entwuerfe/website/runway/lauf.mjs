// Allgemein: RUNWAY_KEY=… node lauf.mjs <name> <endpunkt> <body.json> [ext]
// body.json darf "promptImage": "@aufgabe:<id>" enthalten -> erste Ausgabe dieser Aufgabe (frische URL).
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'
const [name, endpunkt, bodyDatei, ext = 'mp4'] = process.argv.slice(2)
const key = process.env.RUNWAY_KEY
const kopf = { Authorization: `Bearer ${key}`, 'X-Runway-Version': '2024-11-06', 'Content-Type': 'application/json' }
const API = 'https://api.dev.runwayml.com'
const body = JSON.parse(readFileSync(bodyDatei, 'utf8'))
async function ersetze(x) {
  if (typeof x === 'string' && x.startsWith('@aufgabe:')) return (await (await fetch(`${API}/v1/tasks/${x.slice(9)}`, { headers: kopf })).json()).output[0]
  if (typeof x === 'string' && x.startsWith('@datei:')) return 'data:image/jpeg;base64,' + readFileSync(new URL(x.slice(7), import.meta.url)).toString('base64')
  if (Array.isArray(x)) return Promise.all(x.map(ersetze))
  if (x && typeof x === 'object') { for (const k of Object.keys(x)) x[k] = await ersetze(x[k]); return x }
  return x
}
await ersetze(body)
const r = await fetch(`${API}${endpunkt}`, { method: 'POST', headers: kopf, body: JSON.stringify(body) })
const t = await r.json()
if (!r.ok) { console.error('Fehler', r.status, JSON.stringify(t)); process.exit(1) }
appendFileSync(new URL('./aufgaben.txt', import.meta.url), `${name} ${t.id}\n`)
console.log('Aufgabe', t.id)
let warte = 4000
for (;;) {
  await new Promise(res => setTimeout(res, warte)); warte = Math.min(warte * 1.5, 20000)
  const s = await (await fetch(`${API}/v1/tasks/${t.id}`, { headers: kopf })).json()
  if (s.status === 'SUCCEEDED') {
    const v = await fetch(s.output[0]); if (!v.ok) { console.error('Download', v.status); process.exit(2) }
    writeFileSync(new URL(`./videos/${name}.${ext}`, import.meta.url), Buffer.from(await v.arrayBuffer()))
    console.log('gespeichert', name); break
  }
  if (['FAILED', 'CANCELLED'].includes(s.status)) { console.error('Status', s.status, s.failure, s.failureCode); process.exit(3) }
}
