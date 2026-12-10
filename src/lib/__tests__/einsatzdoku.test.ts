// Bindet den Selbsttest der Einsatzdokumentation (src/lib/einsatzdoku/selbsttest.ts) an vitest an: Alarmtext,
// stichwortKurz, Stunden, Anwesenheit, Kilometer, Fahrzeuge, Mängel, Bericht, Einsatz, Rechte, Zeit.
// Die Rechnung läuft nach deutscher Zeit, unabhängig vom Gerät: Die Fälle laufen deshalb in Deutschland, in UTC
// (wie die CI) und in New York. Fiele eine Rechnung auf die Zeitzone des Geräts zurück, schlüge sie hier an.
import { describe, expect, it } from 'vitest'
import { laufeEinsatzdokuSelbsttest } from '../einsatzdoku/selbsttest'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

for (const zone of ['Europe/Berlin', 'UTC', 'America/New_York']) {
  describe(`Einsatzdokumentation: Rechenkern (${zone})`, () => {
    const vorher = env.TZ
    env.TZ = zone
    const versatz = new Date(2026, 6, 1).getTimezoneOffset()
    const ergebnisse = laufeEinsatzdokuSelbsttest()
    if (vorher === undefined) delete env.TZ
    else env.TZ = vorher

    it('rechnet in der verlangten Zeitzone', () => {
      expect(versatz).toBe(zone === 'UTC' ? 0 : zone === 'Europe/Berlin' ? -120 : 240)
    })

    it('hat Prüffälle', () => {
      expect(ergebnisse.length).toBeGreaterThan(100)
    })

    it('Namen sind eindeutig', () => {
      const namen = ergebnisse.map(e => e.name)
      expect(namen.filter((n, i) => namen.indexOf(n) !== i)).toEqual([])
    })

    for (const e of ergebnisse) {
      it(e.name, () => {
        expect(e.ok, `erwartet ${e.erwartet}, erhalten ${e.erhalten}`).toBe(true)
      })
    }
  })
}
