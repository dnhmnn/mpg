// Vitalwert-Ampel nach Alter (Owner, 17.12.2026). Die Tabellen und Grenzfälle kommen aus
// docs/entwuerfe/sanitaetsdienst/ampel-werte.md: Wer dort oder im Code eine Zahl ändert, muss beides ändern.
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  AF_KINDER, EINHEIT_BZ, GRUPPEN, HF_KINDER, RR_SYS_KINDER, UNGEWOEHNLICH, alterAusAngabe, alterAusGeburt, alterAusWerten,
  ampelSatz, gruppeVon, heuteBerlin, istKind, messwertVon, partnerFeld, pruefhinweis, rrSysGrenzen, unterSauerstoff, vitalAmpel,
  type Alter, type GruppenId,
} from '../vitalAmpel'

const DOKU = readFileSync(new URL('../../../docs/entwuerfe/sanitaetsdienst/ampel-werte.md', import.meta.url), 'utf8')
const abschnitt = (titel: string) => {
  const i = DOKU.indexOf(`### ${titel}`)
  if (i < 0) throw new Error(`Abschnitt fehlt: ${titel}`)
  const j = DOKU.indexOf('\n### ', i + 5)
  return DOKU.slice(i, j < 0 ? undefined : j)
}
const zeilen = (text: string) => text.split('\n').filter((z) => z.startsWith('| ')).map((z) => z.split('|').slice(1, -1).map((x) => x.trim()))

/** Ein genaues Alter in jeder Gruppe (Mitte der Gruppe) */
const ALTER: Record<GruppenId, Alter> = Object.fromEntries(([
  ['N0', '2026-01-10', '2026-01-10'], ['N1', '2026-01-01', '2026-01-11'], ['S1', '2026-01-10', '2026-03-10'],
  ['S2', '2026-01-10', '2026-05-10'], ['S3', '2026-01-10', '2026-09-10'], ['S4', '2026-01-10', '2026-11-20'],
  ['K1', '2025-01-10', '2026-03-10'], ['K2', '2025-01-10', '2026-09-10'], ['K3', '2024-01-10', '2026-06-10'],
  ['K4', '2023-01-10', '2026-06-10'], ['K5', '2022-01-10', '2026-06-10'], ['K6', '2021-01-10', '2026-06-10'],
  ['K7', '2019-01-10', '2026-06-10'], ['K8', '2016-01-10', '2026-06-10'], ['J1', '2013-01-10', '2026-06-10'],
  ['J2', '2010-01-10', '2026-06-10'], ['E', '1986-01-10', '2026-06-10'],
] as const).map(([g, geb, am]) => [g, alterAusGeburt(geb, am)])) as Record<GruppenId, Alter>

const farbe = (feld: string, wert: string | number, a: Alter | null, partner?: unknown) => {
  const b = vitalAmpel(feld, String(wert), a, partner)
  return b.stufe === null ? 'keine' : b.stufe === 'gruen' ? 'grün' : `${b.stufe} ${b.wort}`
}
const am = (geb: string, tag: string) => alterAusGeburt(geb, tag)

describe('Altersgruppen', () => {
  it('17 Gruppen, jede beginnt, wo die vorige endet, wie in der Doku', () => {
    expect(GRUPPEN.map((g) => g.id)).toEqual(['N0', 'N1', 'S1', 'S2', 'S3', 'S4', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'J1', 'J2', 'E'])
    for (let i = 2; i < GRUPPEN.length; i++) expect(GRUPPEN[i].von, GRUPPEN[i].id).toBe(GRUPPEN[i - 1].bis)
    expect(GRUPPEN[GRUPPEN.length - 1].bis).toBe(Infinity)
    const doku = zeilen(abschnitt('3.1 Gruppen')).slice(1).filter((z) => /^[NSKJE]\d?$/.test(z[0])).map((z) => z[0])
    expect(doku).toEqual(GRUPPEN.map((g) => g.id))
    for (const g of GRUPPEN) expect(gruppeVon(ALTER[g.id])?.id, g.id).toBe(g.id)
  })

  it('Grenzen auf den Tag: Geburt, 1 Tag, 1 Monat, 3 Monate, 18 Jahre', () => {
    const id = (geb: string, tag: string) => gruppeVon(am(geb, tag))?.id
    expect(id('2026-05-20', '2026-05-20')).toBe('N0')
    expect(id('2026-05-20', '2026-05-21')).toBe('N1')
    expect(id('2026-05-20', '2026-06-19')).toBe('N1')
    expect(id('2026-05-20', '2026-06-20')).toBe('S1')
    expect(id('2026-05-20', '2026-08-19')).toBe('S1')
    expect(id('2026-05-20', '2026-08-20')).toBe('S2')
    expect(id('2008-12-25', '2026-12-24')).toBe('J2')
    expect(id('2008-12-25', '2026-12-25')).toBe('E')
  })

  it('Monatsende und Schalttag: der 31. zählt am Monatsletzten, der 29. Februar am 28.', () => {
    expect(am('2026-01-31', '2026-02-28')?.vonMonate).toBe(1)
    expect(am('2026-01-31', '2026-02-27')?.vonMonate).toBeLessThan(1)
    expect(am('2008-02-29', '2026-02-28')?.vonMonate).toBe(216)
    expect(gruppeVon(am('2008-02-29', '2026-02-27'))?.id).toBe('J2')
  })

  it('unmögliches Alter ist unbekannt', () => {
    expect(am('2026-05-20', '2026-05-19')).toBeNull()
    expect(am('1880-01-01', '2026-01-01')).toBeNull()
    expect(am('2026-02-30', '2026-05-01')).toBeNull()
    expect(am('', '2026-05-01')).toBeNull()
    expect(alterAusAngabe('131', 'jahre')).toBeNull()
    expect(alterAusAngabe('-3', 'jahre')).toBeNull()
    expect(alterAusAngabe('4,5', 'jahre')).toBeNull()
    expect(alterAusAngabe('4', 'wochen')).toBeNull()
  })
})

describe('Alter aus dem Protokoll', () => {
  it('Geburtsdatum am Einsatztag geht vor; ohne Einsatztag zählt heute', () => {
    expect(alterAusWerten({ gebdatum: '2026-01-10', einsatz_datum: '2026-05-10', alter_wert: '40', alter_einheit: 'jahre' }, '2030-01-01')?.text).toBe('4 Monate')
    expect(alterAusWerten({ gebdatum: '1986-01-10' }, '2026-12-25')?.text).toBe('40 Jahre')
    expect(alterAusWerten({ gebdatum: '2026-12-26', alter_wert: '40' }, '2026-12-25')).toBeNull()
  })

  it('ÄLRD-Bogen, DIVI und altes Formular', () => {
    expect(alterAusWerten({ alter_einheit: '1_7_tg' }, '2026-12-25')).toMatchObject({ vonTage: 0, bisTage: 7, genau: false })
    expect(gruppeVon(alterAusWerten({ alter_einheit: '8_28_tg', alter_wert: '9' }, '2026-12-25'))?.id).toBe('N1')
    expect(gruppeVon(alterAusWerten({ alter_wert: '40' }, '2026-12-25'))?.id).toBe('E')
    expect(alterAusWerten({ alter_wert: '4', alter_einheit: 'monate' }, '2026-12-25')).toMatchObject({ vonMonate: 4, bisMonate: 5 })
    expect(gruppeVon(alterAusWerten({ alter: 40 }, '2026-12-25'))?.id).toBe('E')
    expect(alterAusWerten({}, '2026-12-25')).toBeNull()
    expect(alterAusWerten({ alter_wert: '40', alter_geschaetzt: true }, '2026-12-25')?.geschaetzt).toBe(true)
  })

  it('30 Tage können ein Monat sein oder nicht: beide Gruppen', () => {
    expect(gruppeVon(alterAusAngabe('30', 'tage'))).toBeNull()
    expect(gruppeVon(alterAusAngabe('10', 'tage'))?.id).toBe('N1')
    expect(gruppeVon(alterAusAngabe('0', 'tage'))?.id).toBe('N0')
  })

  it('heute in Deutschland, auch kurz nach Mitternacht', () => {
    expect(heuteBerlin(Date.UTC(2026, 11, 24, 23, 30))).toBe('2026-12-25')
    expect(heuteBerlin(Date.UTC(2026, 6, 1, 21, 59))).toBe('2026-07-01')
  })
})

describe('Zahlen im Code gleich den Tabellen der Doku', () => {
  for (const [titel, tabelle] of [['4.1 HF und Puls', HF_KINDER], ['4.2 AF', AF_KINDER]] as const) {
    it(titel, () => {
      const kinder = zeilen(abschnitt(titel)).filter((z) => /^[NSKJ]\d$/.test(z[0]))
      expect(kinder.length).toBe(16)
      for (const [g, , rotUnten, gelbUnten, gruen, gelbOben, rotOben] of kinder) {
        const [p1, p10, p90, p99] = tabelle[g as keyof typeof tabelle]
        expect([rotUnten, gelbUnten, gruen, gelbOben, rotOben], g).toEqual([
          `unter ${p1}`, `${p1}–${p10 - 1}`, `${p10}–${p90}`, `${p90 + 1}–${p99}`, `über ${p99}`,
        ])
      }
    })
  }

  it('4.3 RR systolisch: Stützstellen und die Liste in ganzen Jahren', () => {
    const t = zeilen(abschnitt('4.3 RR systolisch'))
    const p5 = t.find((z) => z[0].startsWith('P5 systolisch'))!.slice(1).map(Number)
    const p10 = t.find((z) => z[0].startsWith('P10 systolisch'))!.slice(1).map(Number)
    expect(RR_SYS_KINDER.map((x) => x[1])).toEqual(p5)
    expect(RR_SYS_KINDER.map((x) => x[2])).toEqual(p10)
    expect(RR_SYS_KINDER.map((x) => x[0])).toEqual([1, 12, 24, 60, 120, 216])
    const jahre = [...abschnitt('4.3 RR systolisch').matchAll(/(\d+)\s+J\s+(\d+)\/(\d+)/g)]
    expect(jahre.length).toBe(17)
    for (const [, j, a, b] of jahre) expect(rrSysGrenzen(Number(j) * 12), `${j} J`).toEqual({ p5: Number(a), p10: Number(b) })
  })
})

describe('Grenzfälle der Doku', () => {
  for (const [titel, feld] of [['6.2 HF und Puls', 'hf'], ['6.3 AF', 'af']] as const) {
    it(`${titel}, jede Gruppe auf beiden Seiten`, () => {
      const t = zeilen(abschnitt(titel)).filter((z) => /^[NSKJ]\d/.test(z[0]))
      expect(t.length).toBe(13)
      let n = 0
      for (const [gruppen, ...faelle] of t) {
        for (const g of gruppen.split(',').map((x) => x.trim()) as GruppenId[]) {
          faelle.forEach((f, i) => {
            const [wert, stufe] = f.split(' ')
            const wort = stufe === 'grün' ? 'grün' : `${stufe} ${stufe === 'rot' ? 'deutlich ' : ''}${i < 4 ? 'niedrig' : 'hoch'}`
            expect(farbe(feld, wert, ALTER[g]), `${g} ${feld} ${wert}`).toBe(wort)
            n++
          })
        }
      }
      expect(n).toBe(16 * 8)
    })
  }

  it('6.4 Erwachsene', () => {
    const felder: Record<string, string> = { HF: 'hf', AF: 'af', 'RR sys': 'nibp_sys', 'RR dia': 'nibp_dia', 'SpO₂': 'spo2', 'etCO₂': 'etco2', Temperatur: 'temp', BZ: 'bz', GCS: 'gcs_summe' }
    let n = 0
    for (const [name, faelle] of zeilen(abschnitt('6.4 Erwachsene'))) {
      if (!felder[name]) continue
      for (const f of faelle.split(';')) {
        const [, wert, stufe, wort] = /^\s*([\d,]+)\s+(\S+)(?:\s+„([^"]+)")?/.exec(f)!
        const ist = vitalAmpel(felder[name], wert, ALTER.E)
        expect(ist.stufe ?? 'keine', `${name} ${wert}`).toBe(stufe === 'grün' ? 'gruen' : stufe)
        if (wort) expect(ist.wort, `${name} ${wert}`).toBe(wort)
        n++
      }
    }
    expect(n).toBe(54)
  })

  it('6.5 Blutdruck bei Kindern', () => {
    expect(farbe('nibp_sys', 40, am('2026-05-01', '2026-05-21'), 20)).toBe('keine')
    const monat = am('2026-05-20', '2026-06-20')
    expect([49, 50, 54, 55].map((v) => farbe('nibp_sys', v, monat))).toEqual(['rot deutlich niedrig', 'gelb niedrig', 'gelb niedrig', 'keine'])
    const jahre = (n: number) => am(`${2026 - n}-05-20`, '2026-05-20')
    for (const [n, werte] of [[1, [69, 70, 74, 75]], [10, [79, 80, 84, 85]], [12, [82, 83, 89, 90]], [17, [88, 89, 102, 103]]] as const) {
      expect(werte.map((v) => farbe('nibp_sys', v, jahre(n))), `${n} Jahre`).toEqual(['rot deutlich niedrig', 'gelb niedrig', 'gelb niedrig', 'keine'])
    }
    expect(farbe('nibp_sys', 150, am('2026-01-20', '2026-07-20'))).toBe('keine')
    expect(farbe('nibp_sys', 139, jahre(2))).toBe('keine')
    expect(farbe('nibp_sys', 140, jahre(2))).toBe('gelb hoch')
    expect(farbe('nibp_dia', 89, jahre(2))).toBe('keine')
    expect(farbe('nibp_dia', 90, jahre(2))).toBe('gelb hoch')
    const sieben = alterAusAngabe('7', 'jahre')
    expect(vitalAmpel('nibp_sys', '77', sieben)).toEqual({ stufe: null, wort: null, uneinig: true })
    expect(farbe('nibp_sys', 76, sieben)).toBe('rot deutlich niedrig')
  })

  it('6.6 SpO₂, Temperatur, BZ und GCS bei Kindern', () => {
    const f = (g: GruppenId, feld: string, ...werte: (string | number)[]) => werte.map((w) => farbe(feld, w, ALTER[g]))
    expect(f('N0', 'spo2', 80, 99)).toEqual(['keine', 'keine'])
    expect(f('N0', 'temp', '36,4', '38,0')).toEqual(['gelb niedrig', 'rot deutlich hoch'])
    const woche = alterAusAngabe('', '1_7_tg')
    expect(vitalAmpel('spo2', '80', woche).uneinig).toBe(true)
    expect(farbe('hf', 100, woche)).toBe('rot deutlich niedrig')
    expect(f('N1', 'spo2', 89, 90, 93, 94)).toEqual(['rot deutlich niedrig', 'gelb niedrig', 'gelb niedrig', 'grün'])
    expect(f('N1', 'temp', '35,9', '36,0', '36,4', '36,5', '37,5', '37,55', '37,6', '37,9', '38,0')).toEqual([
      'rot deutlich niedrig', 'gelb niedrig', 'gelb niedrig', 'grün', 'grün', 'gelb hoch', 'gelb hoch', 'gelb hoch', 'rot deutlich hoch'])
    expect(f('N1', 'bz', 40)).toEqual(['keine'])
    expect(f('N1', 'gcs_summe', 10)).toEqual(['keine'])
    expect(f('S1', 'temp', '35,9', '36,0', '37,9', '38,0')).toEqual(['rot deutlich niedrig', 'keine', 'keine', 'rot deutlich hoch'])
    expect(f('S1', 'bz', 53, 54, 70)).toEqual(['rot deutlich niedrig', 'gelb niedrig', 'grün'])
    expect(f('S2', 'temp', '38,9', '39,0', '35,9')).toEqual(['keine', 'gelb hoch', 'rot deutlich niedrig'])
    expect(f('S3', 'temp', '40,5', '35,9')).toEqual(['keine', 'rot deutlich niedrig'])
    expect(farbe('temp', '35,9', am('2021-06-20', '2026-05-20'))).toBe('rot deutlich niedrig')
    const fuenf = am('2021-05-20', '2026-05-20')
    expect(farbe('temp', '35,9', fuenf)).toBe('gelb niedrig')
    expect(farbe('temp', '34,9', fuenf)).toBe('rot deutlich niedrig')
    expect(f('K2', 'gcs_summe', 9)).toEqual(['keine'])
    expect(f('K3', 'gcs_summe', 8, 9, 14, 15)).toEqual(['rot deutlich niedrig', 'gelb niedrig', 'gelb niedrig', 'grün'])
    expect(f('J2', 'spo2', 89)).toEqual(['rot deutlich niedrig'])
    expect(f('E', 'spo2', 89)).toEqual(['gelb niedrig'])
  })
})

describe('Zusagen an den Owner', () => {
  it('P1 bis P3: Säugling mit HF 70 ist rot, nie grün; uneinige Gruppen ohne Farbe', () => {
    expect(farbe('hf', 70, am('2026-01-10', '2026-05-10'))).toBe('rot deutlich niedrig')
    const null_ = alterAusAngabe('0', 'jahre')
    expect(farbe('hf', 70, null_)).toBe('rot deutlich niedrig')
    expect(vitalAmpel('hf', '115', null_)).toEqual({ stufe: null, wort: null, uneinig: true })
    expect(ampelSatz(null_)).toContain('Genauer mit Monaten oder Geburtsdatum')
  })

  it('P4, P5: ohne Alter keine Farbe, für keinen Messwert', () => {
    for (const [f, v] of [['hf', 70], ['spo2', 80], ['nibp_sys', 60], ['nibp_dia', 30], ['temp', 34], ['bz', 40], ['gcs_summe', 3], ['af', 5], ['etco2', 20]] as const) {
      expect(vitalAmpel(f, String(v), null), f).toEqual({ stufe: null, wort: null, uneinig: false })
    }
    expect(ampelSatz(null)).toContain('Ohne Alter keine Farben')
  })

  it('P7: Gelb und Rot nie ohne Wort, Grün und keine Farbe nie mit Wort (alle Gruppen, alle Messwerte)', () => {
    const felder = { hf: 300, af: 80, nibp_sys: 300, nibp_dia: 200, spo2: 100, etco2: 150, temp: 45, bz: 1000, gcs_summe: 15 }
    let n = 0
    for (const g of GRUPPEN) for (const [f, max] of Object.entries(felder)) {
      for (let v = 0; v <= max; v += f === 'temp' ? 0.5 : 1) {
        const b = vitalAmpel(f, String(v), ALTER[g.id])
        expect(b.wort !== null, `${g.id} ${f} ${v}`).toBe(b.stufe === 'gelb' || b.stufe === 'rot')
        n++
      }
    }
    expect(n).toBeGreaterThan(30000)
  })

  it('P8: derselbe Wert an jeder Stelle gleich (Erstbefund, Übergabe, Verlauf, altes Formular)', () => {
    for (const [namen, v] of [[['hf', 'ub_hf', 'puls', 'ub_puls'], 185], [['nibp_sys', 'ub_nibp_sys', 'rr_sys', 'ub_rr_sys'], 60], [['bz', 'ub_bz', 'bz_mg'], 45], [['gcs_summe', 'ub_gcs_summe', 'ub_gcs'], 7]] as const) {
      const soll = farbe(namen[0], v, ALTER.K4)
      expect(soll).not.toBe('keine')
      for (const f of namen) expect(farbe(f, v, ALTER.K4), f).toBe(soll)
    }
    expect(messwertVon('schmerz')).toBeNull()
    expect(messwertVon('ub_zeitpunkt')).toBeNull()
    expect(messwertVon('constructor')).toBeNull()
  })

  it('P9: Nichts außer den Formularen fragt die Ampel (keine Stufe, keine Reihenfolge, keine Erinnerung)', () => {
    const wurzel = new URL('../../', import.meta.url).pathname
    const treffer: string[] = []
    const lies = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n)
        if (statSync(p).isDirectory()) { if (n !== '__tests__') lies(p) } else if (/\.tsx?$/.test(n) && /from '[^']*vitalAmpel'/.test(readFileSync(p, 'utf8'))) treffer.push(p.slice(wurzel.length))
      }
    }
    lies(wurzel)
    expect(treffer.sort()).toEqual([
      'pages/public/OrgPatienten.tsx', 'pages/public/doku/Doku.tsx', 'pages/public/doku/DokuFeld.tsx', 'pages/public/doku/Verlauf.tsx', 'pages/public/doku/VitalHinweis.tsx',
    ])
  })
})

describe('Eingabeprüfung, unabhängig vom Alter', () => {
  it('meldet nur, was es so nicht geben kann', () => {
    for (const [f, v] of [['spo2', '101'], ['hf', '7,2'], ['hf', '301'], ['temp', '3,68'], ['temp', '368'], ['gcs_summe', '2'], ['gcs_summe', '16'], ['etco2', '5,3'], ['hf', '-5'], ['af', 'abc']]) {
      expect(pruefhinweis(f, v), `${f} ${v}`).toBe(UNGEWOEHNLICH)
      expect(farbe(f, v, ALTER.E), `${f} ${v}`).toBe('keine')
    }
    // Säugling, Kind, Erwachsener: alles, was vorkommt, bleibt ohne Hinweis
    for (const [f, v] of [['hf', '190'], ['hf', '30'], ['af', '60'], ['nibp_sys', '50'], ['temp', '27,5'], ['temp', '41,8'], ['bz', '31'], ['bz', '640'], ['spo2', '100'], ['gcs_summe', '3'], ['hf', '0']]) {
      expect(pruefhinweis(f, v), `${f} ${v}`).toBeNull()
    }
    expect(pruefhinweis('hf', '')).toBeNull()
    expect(pruefhinweis('schmerz', '99')).toBeNull()
  })

  it('systolisch nicht über diastolisch: beide Felder mit Hinweis, ohne Farbe', () => {
    expect(partnerFeld('ub_nibp_sys')).toBe('ub_nibp_dia')
    expect(partnerFeld('rr_dia')).toBe('rr_sys')
    expect(partnerFeld('hf')).toBeNull()
    expect(pruefhinweis('nibp_sys', '80', '120')).toBe(UNGEWOEHNLICH)
    expect(pruefhinweis('nibp_dia', '120', '80')).toBe(UNGEWOEHNLICH)
    expect(pruefhinweis('nibp_sys', '80', '80')).toBe(UNGEWOEHNLICH)
    expect(pruefhinweis('nibp_sys', '120', '80')).toBeNull()
    expect(pruefhinweis('nibp_sys', '120', '')).toBeNull()
    expect(farbe('nibp_sys', 80, ALTER.E, 120)).toBe('keine')
  })

  it('BZ in mmol/l: Frage nach der Einheit; ein ganzer niedriger Wert behält seine Farbe', () => {
    expect(pruefhinweis('bz', '5,5')).toBe(EINHEIT_BZ)
    expect(farbe('bz', '5,5', ALTER.E)).toBe('keine')
    expect(pruefhinweis('bz', '22')).toBe(EINHEIT_BZ)
    expect(farbe('bz', 22, ALTER.E)).toBe('rot deutlich niedrig')
  })
})

it('SpO₂ unter Sauerstoff, in Auswahl und Freitext', () => {
  for (const t of ['o2_gabe', 'unter O2-Gabe', 'unter O₂', '15 l/min', '2l', 'ja', 'Sauerstoff']) expect(unterSauerstoff(t), t).toBe(true)
  for (const t of ['raumluft', 'bei Raumluft', 'nein', 'ohne O2', '', null, undefined, 'jahrelang']) expect(unterSauerstoff(t), String(t)).toBe(false)
})

describe('Satz über den Messwerten', () => {
  it('nennt das Alter, für das die Farben gelten', () => {
    expect(ampelSatz(ALTER.E)).toBe('Farben für Erwachsene.')
    expect(ampelSatz(am('2026-01-10', '2026-05-10'))).toBe('Farben für das Alter: 4 Monate.')
    expect(ampelSatz(am('2026-01-10', '2026-01-11'))).toBe('Farben für das Alter: 1 Tag.')
    expect(ampelSatz(alterAusAngabe('40', 'jahre', true))).toBe('Farben für Erwachsene, Alter geschätzt.')
    expect(ampelSatz(alterAusAngabe('', '1_7_tg'))).toContain('1. bis 7. Lebenstag')
  })
  it('Schock-Hinweis nur bei Kindern', () => {
    expect(istKind(ALTER.J2)).toBe(true)
    expect(istKind(ALTER.E)).toBe(false)
    expect(istKind(null)).toBe(false)
  })
})
