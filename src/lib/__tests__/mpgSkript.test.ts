// scripts/mpg-einrichten.py ergänzt am Server die Auswahl „type“ um die Gerätearten der App (reparieren).
// Die Liste dort muss zu DEVICE_TYPES passen, sonst lassen sich Geräte neuer Arten nicht anlegen.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { DEVICE_TYPES } from '../../pages/mpg/typen'

describe('MPG-Einrichtungsskript', () => {
  it('kennt dieselben Gerätearten wie die App', () => {
    const skript = readFileSync(new URL('../../../scripts/mpg-einrichten.py', import.meta.url), 'utf8')
    const m = /GERAETEARTEN = \[([\s\S]*?)\]/.exec(skript)
    expect(m).not.toBeNull()
    const arten = [...m![1].matchAll(/"([^"]+)"/g)].map(x => x[1])
    expect(arten).toEqual([...DEVICE_TYPES])
  })
})
