// Prüffälle zu src/lib/ausbildungen/zeit.ts: Feld <input type="datetime-local"> hin und zurück ohne
// Verschiebung (Durchsicht 03.12.2026: „Zeitzone verschiebt um 1–2 Stunden“), PocketBase-Datum lesen,
// Phase eines Termins. Gerechnet in Europe/Berlin (Winter, Sommer, Tage der Umstellung), UTC (wie die CI)
// und America/New_York.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  alsPbZeit, ausEingabe, datumText, fuerEingabe, jahrVon, parseDate, terminBegonnen, terminEndeMs, terminPhase,
  uhrzeitText, zeitMs,
} from '../ausbildungen/zeit'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
let vorher: string | undefined
function zone(z: string) {
  beforeEach(() => { vorher = env.TZ; env.TZ = z })
  afterEach(() => { if (vorher === undefined) delete env.TZ; else env.TZ = vorher })
}

const utc = (j: number, m: number, t: number, h = 0, min = 0, s = 0, ms = 0) => Date.UTC(j, m - 1, t, h, min, s, ms)

describe('zeitMs und parseDate: PocketBase-Datum lesen', () => {
  it('liest das Format von PocketBase mit Leerzeichen', () => {
    expect(zeitMs('2026-01-15 13:00:00.000Z')).toBe(utc(2026, 1, 15, 13))
    expect(zeitMs('2026-01-15 17:00:00.000Z')).toBe(utc(2026, 1, 15, 17))
    expect(zeitMs('2026-01-15 13:00:00.123456Z')).toBe(utc(2026, 1, 15, 13, 0, 0, 123))
    expect(zeitMs('2026-01-15 13:00:00z')).toBe(utc(2026, 1, 15, 13))
  })
  it('liest ISO mit T, mit Zone und ohne Zone (dann UTC)', () => {
    expect(zeitMs('2026-01-15T13:00:00.000Z')).toBe(utc(2026, 1, 15, 13))
    expect(zeitMs('2026-01-15T14:00:00+01:00')).toBe(utc(2026, 1, 15, 13))
    expect(zeitMs('2026-07-15T14:00:00+0200')).toBe(utc(2026, 7, 15, 12))
    expect(zeitMs('2026-07-15T08:00:00-04:00')).toBe(utc(2026, 7, 15, 12))
    expect(zeitMs('2026-01-15 13:00')).toBe(utc(2026, 1, 15, 13))
    expect(zeitMs('2026-01-15')).toBe(utc(2026, 1, 15))
    expect(zeitMs('  2026-01-15 13:00:00.000Z  ')).toBe(utc(2026, 1, 15, 13))
  })
  it('lehnt Unsinn und Tage ab, die es nicht gibt', () => {
    for (const w of ['', '   ', 'morgen', '15.01.2026', '2026-02-30 10:00:00Z', '2026-13-01', '2026-00-10', '2026-01-15 24:00:00Z',
      '2026-01-15 13:60:00Z', '2026-02-29 10:00:00Z', '2026-01-15T13:00:00+25:00', null, undefined, 12, {}, new Date(NaN)]) {
      expect(zeitMs(w)).toBeNull()
    }
    expect(zeitMs('2028-02-29 10:00:00Z')).toBe(utc(2028, 2, 29, 10))
    expect(zeitMs('2000-02-29 10:00:00Z')).toBe(utc(2000, 2, 29, 10))
    expect(zeitMs('2100-02-29 10:00:00Z')).toBeNull()
    expect(zeitMs('2026-04-31 10:00:00Z')).toBeNull()
  })
  it('nimmt ein Date', () => {
    expect(zeitMs(new Date(utc(2026, 5, 1)))).toBe(utc(2026, 5, 1))
  })
  it('parseDate: nicht lesbar ergibt Invalid Date statt eines falschen Tags', () => {
    expect(Number.isNaN(parseDate('kaputt').getTime())).toBe(true)
    expect(Number.isNaN(parseDate(null).getTime())).toBe(true)
    expect(parseDate('2026-01-15 13:00:00.000Z').getTime()).toBe(utc(2026, 1, 15, 13))
  })
  it('alsPbZeit schreibt das Format von PocketBase', () => {
    expect(alsPbZeit(utc(2026, 11, 14, 8, 12))).toBe('2026-11-14 08:12:00.000Z')
    expect(zeitMs(alsPbZeit(utc(2026, 11, 14, 8, 12, 5, 7)))).toBe(utc(2026, 11, 14, 8, 12, 5, 7))
  })
})

describe('Europe/Berlin: Eingabefeld hin und zurück', () => {
  zone('Europe/Berlin')

  it('rechnet in der verlangten Zeitzone', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(-60)
    expect(new Date(2026, 6, 15).getTimezoneOffset()).toBe(-120)
  })

  it('Winter: 13:00 UTC steht als 14:00 im Feld und wird wieder 13:00 UTC', () => {
    expect(fuerEingabe('2026-01-15 13:00:00.000Z')).toBe('2026-01-15T14:00')
    expect(ausEingabe('2026-01-15T14:00')).toBe('2026-01-15T13:00:00.000Z')
  })

  it('Sommer: 12:00 UTC steht als 14:00 im Feld und wird wieder 12:00 UTC', () => {
    expect(fuerEingabe('2026-07-15 12:00:00.000Z')).toBe('2026-07-15T14:00')
    expect(ausEingabe('2026-07-15T14:00')).toBe('2026-07-15T12:00:00.000Z')
  })

  it('Fehler der Durchsicht: zehnmal Bearbeiten und Speichern verschiebt nichts', () => {
    for (const start of ['2026-01-15 13:00:00.000Z', '2026-07-15 12:00:00.000Z', '2026-12-31 22:45:00.000Z']) {
      let gespeichert = start
      for (let i = 0; i < 10; i++) gespeichert = ausEingabe(fuerEingabe(gespeichert))!.replace('T', ' ')
      expect(zeitMs(gespeichert)).toBe(zeitMs(start))
    }
  })

  it('so verschob es der alte Weg (UTC ins Feld, als Ortszeit gelesen): eine Stunde je Speichern', () => {
    const alt = (s: string) => new Date(new Date(s.replace(' ', 'T')).toISOString().slice(0, 16)).toISOString()
    expect(alt('2026-01-15 13:00:00.000Z')).toBe('2026-01-15T12:00:00.000Z')
    expect(ausEingabe(fuerEingabe('2026-01-15 13:00:00.000Z'))).toBe('2026-01-15T13:00:00.000Z')
  })

  it('jede halbe Stunde über beide Tage der Umstellung bleibt gleich (außer der doppelten Stunde ohne vorher)', () => {
    for (const tag of [utc(2026, 3, 28), utc(2026, 10, 24)]) {
      for (let t = tag; t < tag + 3 * 86400_000; t += 30 * 60_000) {
        const iso = new Date(t).toISOString()
        const feld = fuerEingabe(iso)
        // Mit dem gespeicherten Wert bleibt er immer, auch in der doppelten Stunde
        expect(ausEingabe(feld, iso)).toBe(iso)
        const ohne = ausEingabe(feld)!
        const doppelt = feld.startsWith('2026-10-25T02:')
        if (!doppelt) expect(ohne).toBe(iso)
        else expect(fuerEingabe(ohne)).toBe(feld)
      }
    }
  })

  it('Umstellung auf Sommerzeit (29.03.2026): 02:30 gibt es nicht, es wird 03:30 Sommerzeit', () => {
    expect(fuerEingabe('2026-03-29 00:59:00.000Z')).toBe('2026-03-29T01:59')
    expect(fuerEingabe('2026-03-29 01:00:00.000Z')).toBe('2026-03-29T03:00')
    expect(ausEingabe('2026-03-29T02:30')).toBe('2026-03-29T01:30:00.000Z')
    expect(fuerEingabe(ausEingabe('2026-03-29T02:30'))).toBe('2026-03-29T03:30')
    expect(ausEingabe('2026-03-29T01:30')).toBe('2026-03-29T00:30:00.000Z')
    expect(ausEingabe('2026-03-29T03:30')).toBe('2026-03-29T01:30:00.000Z')
  })

  it('Umstellung auf Winterzeit (25.10.2026): 02:30 gibt es zweimal; ohne vorher die erste, mit vorher bleibt die gespeicherte', () => {
    expect(fuerEingabe('2026-10-25 00:30:00.000Z')).toBe('2026-10-25T02:30')
    expect(fuerEingabe('2026-10-25 01:30:00.000Z')).toBe('2026-10-25T02:30')
    expect(ausEingabe('2026-10-25T02:30')).toBe('2026-10-25T00:30:00.000Z')
    expect(ausEingabe('2026-10-25T02:30', '2026-10-25 01:30:00.000Z')).toBe('2026-10-25T01:30:00.000Z')
    expect(ausEingabe('2026-10-25T03:30')).toBe('2026-10-25T02:30:00.000Z')
  })

  it('Sekunden bleiben, wenn nur Ort oder Status geändert wurde; eine neue Zeit gilt', () => {
    expect(ausEingabe('2026-01-15T14:00', '2026-01-15 13:00:30.000Z')).toBe('2026-01-15T13:00:30.000Z')
    expect(ausEingabe('2026-01-15T15:00', '2026-01-15 13:00:30.000Z')).toBe('2026-01-15T14:00:00.000Z')
    expect(ausEingabe('2026-01-15T14:00:30')).toBe('2026-01-15T13:00:30.000Z')
  })

  it('leer bleibt leer, Unsinn und Tage, die es nicht gibt, ergeben null', () => {
    expect(ausEingabe('')).toBe('')
    expect(ausEingabe('  ')).toBe('')
    expect(ausEingabe(null)).toBe('')
    expect(ausEingabe(undefined)).toBe('')
    expect(ausEingabe('2026-02-30T10:00')).toBeNull()
    expect(ausEingabe('2026-01-15T25:00')).toBeNull()
    expect(ausEingabe('15.01.2026 14:00')).toBeNull()
    expect(ausEingabe('2026-01-15')).toBeNull()
    expect(fuerEingabe('')).toBe('')
    expect(fuerEingabe(null)).toBe('')
    expect(fuerEingabe('kaputt')).toBe('')
  })

  it('Jahr, Datum und Uhrzeit in Ortszeit', () => {
    expect(jahrVon('2026-12-31 23:30:00.000Z')).toBe(2027)
    expect(jahrVon('2026-12-31 22:30:00.000Z')).toBe(2026)
    expect(jahrVon('kaputt')).toBeNull()
    expect(datumText('2026-01-15 13:00:00.000Z')).toBe('15.01.2026')
    expect(uhrzeitText('2026-01-15 13:00:00.000Z')).toBe('14:00')
    expect(uhrzeitText('2026-07-15 13:00:00.000Z')).toBe('15:00')
    expect(datumText('kaputt')).toBe('–')
    expect(uhrzeitText(undefined)).toBe('–')
  })
})

describe('UTC (wie die CI)', () => {
  zone('UTC')
  it('Feld zeigt UTC, zurück ohne Verschiebung', () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(0)
    expect(fuerEingabe('2026-01-15 13:00:00.000Z')).toBe('2026-01-15T13:00')
    expect(ausEingabe('2026-01-15T13:00')).toBe('2026-01-15T13:00:00.000Z')
    expect(jahrVon('2026-12-31 23:30:00.000Z')).toBe(2026)
  })
})

describe('America/New_York (Umstellung an anderen Tagen)', () => {
  zone('America/New_York')
  it('Winter und Sommer', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(300)
    expect(fuerEingabe('2026-01-15 13:00:00.000Z')).toBe('2026-01-15T08:00')
    expect(ausEingabe('2026-01-15T08:00')).toBe('2026-01-15T13:00:00.000Z')
    expect(fuerEingabe('2026-07-15 12:00:00.000Z')).toBe('2026-07-15T08:00')
    expect(ausEingabe('2026-07-15T08:00')).toBe('2026-07-15T12:00:00.000Z')
  })
  it('8.3.2026: 02:30 gibt es nicht; 1.11.2026: 01:30 gibt es zweimal', () => {
    expect(ausEingabe('2026-03-08T02:30')).toBe('2026-03-08T07:30:00.000Z')
    expect(fuerEingabe('2026-03-08T07:30:00.000Z')).toBe('2026-03-08T03:30')
    expect(ausEingabe('2026-11-01T01:30')).toBe('2026-11-01T05:30:00.000Z')
    expect(ausEingabe('2026-11-01T01:30', '2026-11-01 06:30:00.000Z')).toBe('2026-11-01T06:30:00.000Z')
  })
})

describe('Termin: begonnen, Ende, Phase', () => {
  const t = { start_datetime: '2026-03-10 17:00:00.000Z', end_datetime: '2026-03-10 19:00:00.000Z', status: 'geplant' }
  it('vor dem Beginn bevorstehend, bis zum Ende laufend, danach vorbei', () => {
    expect(terminPhase(t, utc(2026, 3, 10, 16, 59))).toBe('bevorstehend')
    expect(terminPhase(t, utc(2026, 3, 10, 17))).toBe('laufend')
    expect(terminPhase(t, utc(2026, 3, 10, 18, 59))).toBe('laufend')
    expect(terminPhase(t, utc(2026, 3, 10, 19))).toBe('vorbei')
  })
  it('abgesagt geht vor, abgeschlossen ist vorbei', () => {
    expect(terminPhase({ ...t, status: 'abgesagt' }, utc(2026, 1, 1))).toBe('abgesagt')
    expect(terminPhase({ ...t, status: 'abgesagt' }, utc(2027, 1, 1))).toBe('abgesagt')
    expect(terminPhase({ ...t, status: 'abgeschlossen' }, utc(2026, 1, 1))).toBe('vorbei')
  })
  it('ohne oder mit falschem Ende: zwei Stunden', () => {
    expect(terminEndeMs({ start_datetime: t.start_datetime })).toBe(utc(2026, 3, 10, 19))
    expect(terminEndeMs({ start_datetime: t.start_datetime, end_datetime: '2026-03-10 16:00:00.000Z' })).toBe(utc(2026, 3, 10, 19))
    expect(terminPhase({ start_datetime: t.start_datetime }, utc(2026, 3, 10, 18, 30))).toBe('laufend')
    expect(terminPhase({ start_datetime: t.start_datetime }, utc(2026, 3, 10, 19, 1))).toBe('vorbei')
    expect(terminEndeMs({})).toBeNull()
  })
  it('ohne lesbaren Beginn: bevorstehend und nicht begonnen', () => {
    expect(terminPhase({ start_datetime: '' }, utc(2026, 1, 1))).toBe('bevorstehend')
    expect(terminBegonnen({ start_datetime: 'kaputt' }, utc(2030, 1, 1))).toBe(false)
    expect(terminBegonnen(t, utc(2026, 3, 10, 17))).toBe(true)
    expect(terminBegonnen(t, utc(2026, 3, 10, 16, 59))).toBe(false)
  })
})
