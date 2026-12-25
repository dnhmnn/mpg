#!/usr/bin/env node
// Erzeugt pb_hooks/sanitaet-regeln.js aus src/lib/sanitaet/server.ts: npm run sanitaet-regeln
//
// App und Server rechnen im Sanitätsdienst mit denselben Quellen. Die Datei für PocketBase entsteht hier und wird nie
// von Hand geändert; src/lib/__tests__/sanitaetGleichlauf.test.ts baut sie nach und schlägt an, wenn sie veraltet ist
// (auch nach einer neuen esbuild-Fassung: dann einfach neu erzeugen).
//
// Die JSVM von PocketBase (goja, 0.23.4 bis 0.40.5) kann ES2015; neuere Schreibweisen übersetzt esbuild. Was es dort
// nicht gibt und esbuild nicht ersetzen kann, darf in den Quellen nicht vorkommen: Intl, \p{…}, Lookbehind.
// esbuild kommt mit vite.

import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const R = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const ZIEL = `${R}/pb_hooks/sanitaet-regeln.js`

const KOPF = `// ERZEUGT aus src/lib/sanitaet/ mit „npm run sanitaet-regeln“. Nicht von Hand ändern.
//
// Rechenkern des Sanitätsdienstes für den Server: dieselben Quellen wie in der App. Der Hook lädt die Datei im
// Handler mit require(\`\${__hooks}/sanitaet-regeln.js\`). Eingaben sind einfache Objekte (JSON-Kopien), nie Records.
// Erklärungen stehen in den Quellen.`

/** Der fertige Text der Datei. */
export async function bauen() {
  const e = await build({
    entryPoints: [`${R}/src/lib/sanitaet/server.ts`],
    bundle: true, write: false, format: 'cjs', platform: 'neutral', target: 'es2015', charset: 'utf8', legalComments: 'none',
    absWorkingDir: R, banner: { js: KOPF }, logLevel: 'error',
    // Damit die Datei nicht von den Einstellungen der App abhängt
    tsconfigRaw: { compilerOptions: { target: 'ES2020' } },
  })
  return e.outputFiles[0].text
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = await bauen()
  writeFileSync(ZIEL, text)
  console.log(`geschrieben: pb_hooks/sanitaet-regeln.js (${text.split('\n').length} Zeilen)`)
}
