// Mehrere schreiben am selben Protokoll, mit Funklöchern und verlorenen Antworten (Sanitätsdienst P5).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Antwort, Fehler } from '../../pages/sanitaet/api'
import {
  FallSchreiber, ZEITEN, basisMitEigenem, konflikteVereinen, type Ablage, type DokuStand, type FallEntwurf, type Kopf, type Netz,
} from '../../pages/sanitaet/schreiber'
import { liegende, liegendeSenden } from '../../pages/sanitaet/liegend'
import { gleich, type Konflikt } from '../../pages/public/doku/zusammenfuehren'
import { massnahmeEintragen, massnahmenLesen } from '../../pages/public/doku/massnahmen'
import { verlaufEintragen, verlaufLesen } from '../../pages/public/doku/verlauf'
import { kleineHilfeSetzen } from '../../katalog/dienst'

type W = Record<string, unknown>
const NETZ: Fehler = { ok: false, status: 0, grund: 'netz', text: 'Keine Verbindung zum Server.', d: {} }
const nein = (status: number, grund: string, d: W = {}): Fehler => ({ ok: false, status, grund, text: `(${grund})`, d })

/** Rechnet wie pb_hooks/sanitaet-server.js: Fassung vergleichen, gleicher Inhalt ist in Ordnung, Abschluss genau einmal. */
class Server {
  werte: W = {}
  version = 0
  von = ''
  kopf: Kopf = { fall_id: 'f', nummer: 7, kennzeichen: 'EM', stelle: 'Süd', einsatz_nr: 'S-1', stand: 'beendet', verbleib: 'entlassen', dokumentieren: true, abschliessen: true, abgeschlossen: false, protokoll_id: '' }
  protokolle: { werte: W; signature: string; vorgang: string }[] = []
  schreibt = 0
  /** Was mit den nächsten Anfragen passiert: hin (kommt nie an), her (Antwort geht verloren) oder eine Ablehnung */
  stoerung: ('hin' | 'her' | Fehler)[] = []
  stand(): DokuStand {
    return { werte: { ...structuredClone(this.werte), einsatz_nr: 'S-1' }, version: this.version, bearbeitet_von: this.von, bearbeitet_am: `t${this.version}`, geschrieben: [], kopf: { ...this.kopf } }
  }
  private async weg<T>(tun: () => Antwort<T>): Promise<Antwort<T>> {
    await new Promise((r) => setTimeout(r, 50))
    const s = this.stoerung.shift()
    if (s && typeof s === 'object') return s
    if (s === 'hin') return NETZ
    const r = tun()
    return s === 'her' ? NETZ : r
  }
  private schreiben(werte: W, version: number, wer: string): Fehler | null {
    if (this.kopf.abgeschlossen) return nein(409, 'abgeschlossen')
    if (this.version > 0 && gleich(werte, this.werte)) return null
    if (version !== this.version) return nein(409, 'version', this.stand() as unknown as W)
    this.werte = structuredClone(werte); this.version++; this.von = wer; this.schreibt++
    return null
  }
  fuer(wer: string): Netz {
    return {
      holen: () => this.weg(() => ({ ok: true, d: this.stand() })),
      speichern: (werte, version) => this.weg(() => this.schreiben(werte, version, wer) ?? { ok: true, d: { version: this.version, bearbeitet_am: `t${this.version}`, geschrieben: [] } }),
      abschliessen: (o) => this.weg<{ protokoll_id: string; bereits: boolean }>(() => {
        const da = this.protokolle.find((p) => p.vorgang === o.vorgang)
        if (da) return { ok: true, d: { protokoll_id: 'p', bereits: true } }
        const f = this.schreiben(o.werte, o.version, wer)
        if (f) return f
        this.protokolle.push({ werte: this.werte, signature: o.signature, vorgang: o.vorgang })
        this.kopf = { ...this.kopf, abgeschlossen: true, protokoll_id: 'p' }
        return { ok: true, d: { protokoll_id: 'p', bereits: false } }
      }),
    }
  }
}
class Geraet implements Ablage {
  liegt: string | null = null
  voll = false
  lesen() { return this.liegt ? JSON.parse(this.liegt) as FallEntwurf : null }
  schreiben(e: FallEntwurf) { if (this.voll) return false; this.liegt = JSON.stringify(e); return true }
  weg() { this.liegt = null }
}
let n = 0
const person = async (s: Server, name: string, g = new Geraet()) => {
  const p = new FallSchreiber({ netz: s.fuer(name), ablage: g, neueKennung: () => `vorgang${++n}` })
  const o = p.oeffnen()
  await vi.advanceTimersByTimeAsync(60)
  await o
  return Object.assign(p, { g, setze1: (f: string, w: unknown) => p.aendern((v) => ({ ...v, [f]: w })) })
}
const ruhe = (ms = 3000) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('Speichern', () => {
  it('speichert kurz nach der Eingabe, einmal für viele Tasten, und lässt danach nichts auf dem Gerät', async () => {
    const s = new Server(), a = await person(s, 'A')
    for (const t of ['H', 'He', 'Heu']) { a.setze1('notfallgeschehen', t); await ruhe(300) }
    expect(a.g.liegt).not.toBeNull()
    expect(a.zustand.sync).toBe('offen')
    await ruhe()
    expect(s.werte).toEqual({ notfallgeschehen: 'Heu' })
    expect(s.schreibt).toBe(1)
    expect(a.zustand.sync).toBe('gespeichert')
    expect(a.g.liegt).toBeNull()
  })

  it('wer ohne Pause tippt, ist trotzdem nach spätestens rund zehn Sekunden gespeichert', async () => {
    const s = new Server(), a = await person(s, 'A')
    for (let i = 0; i < 24; i++) { a.setze1('notfallgeschehen', 'x'.repeat(i + 1)); await ruhe(500) }
    expect(s.schreibt).toBe(1)
    await ruhe()
    expect(s.werte.notfallgeschehen).toBe('x'.repeat(24))
  })

  it('öffnen und wieder schließen schreibt nichts', async () => {
    const s = new Server(), a = await person(s, 'A')
    await ruhe(60000)
    await Promise.all([a.verlassen(), ruhe()])
    expect(s.schreibt).toBe(0)
  })

  it('was nur der Server setzt und die Zeichnung der Unterschrift gehen nie in Zwischenstand oder Entwurf', async () => {
    const s = new Server(), a = await person(s, 'A')
    s.stoerung = ['hin']
    a.aendern((v) => ({ ...v, signature: 'data:image/png;base64,xx', unterschrift: 'Fremd', einsatz_nr: 'X', absender: {}, hf: '80' }))
    await ruhe(1700)
    expect(a.zustand.signature).toContain('base64')
    expect(a.g.liegt).not.toMatch(/base64|Fremd|absender/)
    await ruhe(5000)
    expect(s.werte).toEqual({ hf: '80' })
  })
})

describe('Zu zweit', () => {
  it('verschiedene Felder, gleichzeitig: beides steht danach bei beiden, ohne Rückfrage', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.setze1('hf', '80'); b.setze1('af', '16')
    a.aendern((v) => massnahmeEintragen(v, { zeit: '12:00', kategorie: 'medizintechnik', art: '12_kanal_ekg', grund: 'basis' }))
    b.aendern((v) => verlaufEintragen(v, { zeit: '12:05', werte: { hf: '82' } }))
    await ruhe()
    await Promise.all([a.frisch(), b.frisch(), ruhe(200)])
    for (const x of [a, b]) {
      expect([x.zustand.werte.hf, x.zustand.werte.af, x.zustand.konflikte.length, x.zustand.sync]).toEqual(['80', '16', 0, 'gespeichert'])
      expect(massnahmenLesen(x.zustand.werte)).toHaveLength(1)
      expect(verlaufLesen(x.zustand.werte)).toHaveLength(1)
    }
    expect(a.zustand.werte).toEqual(b.zustand.werte)
  })

  it('dasselbe Feld verschieden: der erste Stand bleibt, der zweite wird gefragt, bis ein Mensch entscheidet', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.setze1('hf', '80'); await ruhe(1550); b.setze1('hf', '120'); await ruhe()
    expect(s.werte.hf).toBe('80')
    expect(b.zustand.konflikte).toHaveLength(1)
    expect(b.zustand.werte.hf).toBe('80')
    expect(b.g.lesen()!.konflikte).toHaveLength(1)
    b.klaeren(b.zustand.konflikte[0], 'meins')
    await ruhe()
    expect([s.werte.hf, b.zustand.konflikte.length, b.g.liegt]).toEqual(['120', 0, null])
    await Promise.all([a.frisch(), ruhe(200)])
    expect([a.zustand.werte.hf, a.zustand.konflikte.length]).toEqual(['120', 0])
  })

  it('„so lassen“ ändert nichts; wer von Hand auf den eigenen Wert tippt, hat den Konflikt auch geklärt', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.setze1('hf', '80'); await ruhe(1550); b.setze1('hf', '120'); await ruhe()
    const k = b.zustand.konflikte[0]
    b.klaeren(k, 'lassen'); await ruhe()
    expect([s.werte.hf, s.schreibt, b.zustand.konflikte.length]).toEqual(['80', 1, 0])
    expect(konflikteVereinen([k], [], { hf: 120 })).toEqual([])
  })

  it('der Konflikt überlebt Schließen und Öffnen der Seite', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.setze1('hf', '80'); await ruhe(1550); b.setze1('hf', '120'); await ruhe()
    await Promise.all([b.verlassen(), ruhe()])
    const b2 = await person(s, 'B', b.g)
    expect(b2.zustand.konflikte).toHaveLength(1)
  })

  it('zufällig: zwei schreiben durcheinander, mit Verlusten; nichts geht still verloren, keiner streitet mit sich selbst', async () => {
    let z = 7
    const zufall = (m: number) => { z = (z * 1103515245 + 12345) % 2147483648; return z % m }
    for (let runde = 0; runde < 25; runde++) {
      const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
      const soll: W = {}
      for (let i = 0; i < 12; i++) {
        // Jede Person hat eigene Felder: Konflikte darf es dann nie geben
        const wer = zufall(2), f = `${wer ? 'a' : 'b'}${zufall(3)}`
        soll[f] = `w${i}`
        ;(wer ? a : b).setze1(f, soll[f])
        if (zufall(3) === 0) s.stoerung.push((['hin', 'her'] as const)[zufall(2)])
        await ruhe(zufall(2500))
      }
      s.stoerung = []
      await ruhe(70000)
      await Promise.all([a.frisch(), b.frisch(), ruhe(300)])
      expect(s.werte).toEqual(soll)
      for (const x of [a, b]) expect([x.zustand.werte, x.zustand.konflikte, x.zustand.sync, x.g.liegt]).toEqual([soll, [], 'gespeichert', null])
    }
  })
})

describe('Ohne Netz', () => {
  it('die Antwort ging verloren, weitergetippt, dazwischen schrieb jemand anderes: kein Streit mit sich selbst', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    s.stoerung = ['her']
    a.setze1('notfallgeschehen', 'Sturz'); await ruhe(1600)
    expect([s.werte.notfallgeschehen, a.zustand.sync]).toEqual(['Sturz', 'netz'])
    a.setze1('notfallgeschehen', 'Sturz vom Rad')
    await Promise.all([b.frisch(), ruhe(100)])
    b.setze1('af', '18'); await ruhe(1700)
    await ruhe(12000)
    expect(s.werte).toEqual({ notfallgeschehen: 'Sturz vom Rad', af: '18' })
    expect(a.zustand.konflikte).toEqual([])
  })

  it('verlorene Antwort und Listen: der eigene Eintrag kommt nicht doppelt, ein gestrichener bleibt gestrichen', () => {
    const e = (id: string, x = 1) => ({ id, x })
    const basis = { massnahmen: [e('1'), e('2')] }, unterwegs = { massnahmen: [e('1'), e('3')] }
    expect(basisMitEigenem(basis, unterwegs, { massnahmen: [e('1'), e('3'), e('4')] })).toEqual({ massnahmen: [e('1'), e('3')] })
    expect(basisMitEigenem(basis, unterwegs, { massnahmen: [e('1'), e('2'), e('4')] })).toEqual(basis)
    expect(basisMitEigenem(basis, null, {})).toBe(basis)
  })

  it('App im Funkloch geschlossen: beim nächsten Öffnen ist alles da und geht raus', async () => {
    const s = new Server(), g = new Geraet(), a = await person(s, 'A', g), b = await person(s, 'B')
    s.stoerung = Array(3).fill('hin')
    a.setze1('hf', '90'); await ruhe(1600)
    await Promise.all([a.verlassen(), ruhe()])
    expect([s.schreibt, g.lesen()!.werte.hf]).toEqual([0, '90'])
    s.stoerung = []
    b.setze1('af', '20'); await ruhe()
    const a2 = await person(s, 'A', g)
    expect(a2.zustand.werte).toEqual({ hf: '90', af: '20' })
    await ruhe()
    expect([s.werte, g.liegt]).toEqual([{ hf: '90', af: '20' }, null])
  })

  it('ohne Netz öffnen: mit Entwurf weiterschreiben, ohne Entwurf ein klarer Satz', async () => {
    const s = new Server(), g = new Geraet(), a = await person(s, 'A', g)
    s.stoerung = Array(4).fill('hin')
    a.setze1('hf', '90'); await ruhe(1600)
    await Promise.all([a.verlassen(), ruhe()])
    const a2 = await person(s, 'A', g)
    expect([a2.zustand.phase, a2.zustand.werte.hf, a2.zustand.kopf?.nummer, a2.zustand.sync]).toEqual(['bereit', '90', 7, 'netz'])
    a2.setze1('af', '12')
    s.stoerung = []
    await ruhe(5000)
    expect(s.werte).toEqual({ hf: '90', af: '12' })
    s.stoerung = ['hin']
    const c = await person(s, 'C')
    expect([c.zustand.phase, c.zustand.text]).toEqual(['fehler', 'Ohne Netz lässt sich dieses Protokoll nicht öffnen.'])
  })

  it('Seite verlassen schickt den Rest noch ab und räumt den Entwurf weg, aber nie den einer neuen Seite', async () => {
    const s = new Server(), g = new Geraet(), a = await person(s, 'A', g)
    a.setze1('hf', '90')
    await Promise.all([a.verlassen(), ruhe()])
    expect([s.werte.hf, g.liegt]).toEqual(['90', null])
    const b = await person(s, 'A', g)
    b.setze1('hf', '91')
    const weg = b.verlassen()
    g.schreiben({ ...g.lesen()!, stand: 'neuer' })
    await Promise.all([weg, ruhe()])
    expect(g.lesen()!.stand).toBe('neuer')
  })

  it('behält das Gerät nichts, steht es da', async () => {
    const s = new Server(), g = new Geraet(), a = await person(s, 'A', g)
    g.voll = true
    a.setze1('hf', '90'); await ruhe(500)
    expect(a.zustand.sichertNicht).toBe(true)
    await ruhe()
    expect(a.zustand.sichertNicht).toBe(false)
  })
})

describe('Hier ist Schluss', () => {
  it('jemand anderes hat abgeschlossen: gesperrt, und was fehlt, wird genannt', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    await Promise.all([b.abschliessen(), ruhe()])
    a.setze1('hf', '90'); await ruhe()
    expect([a.zustand.phase, a.zustand.verloren, a.g.liegt]).toEqual(['zu', ['hf'], null])
    a.setze1('hf', '91')
    expect(a.zustand.werte.hf).toBe('90')
  })

  it('Zugang beendet, abgemeldet: gesperrt, der Entwurf bleibt', async () => {
    for (const f of [nein(403, 'recht'), nein(401, 'anmeldung')]) {
      const s = new Server(), a = await person(s, 'A')
      s.stoerung = [f]
      a.setze1('hf', '90'); await ruhe()
      expect([a.zustand.phase, a.zustand.text, a.g.lesen()?.werte.hf]).toEqual(['zu', `(${f.grund})`, '90'])
    }
  })

  it('storniert, und nur lesen dürfen', async () => {
    const s = new Server()
    s.kopf.stand = 'storniert'
    expect((await person(s, 'A')).zustand.phase).toBe('zu')
    s.kopf.stand = 'beendet'; s.kopf.dokumentieren = false
    const a = await person(s, 'A')
    a.setze1('hf', '90'); await ruhe()
    expect([a.zustand.phase, a.zustand.werte.hf, s.schreibt]).toEqual(['bereit', undefined, 0])
  })

  it('abgelehnt (zum Beispiel zu groß): es steht da, die Eingaben bleiben, der nächste Takt versucht es wieder', async () => {
    const s = new Server(), a = await person(s, 'A')
    s.stoerung = [nein(400, 'gross')]
    a.setze1('hf', '90'); await ruhe()
    expect([a.zustand.sync, a.zustand.syncText, a.g.lesen()?.werte.hf]).toEqual(['fehler', '(gross)', '90'])
    await Promise.all([a.frisch(), ruhe(200)])
    expect([a.zustand.sync, s.werte.hf]).toEqual(['gespeichert', '90'])
  })
})

describe('Abschluss', () => {
  it('nimmt mit, was gerade noch getippt wurde, samt Unterschrift; auf dem Gerät bleibt nichts', async () => {
    const s = new Server(), a = await person(s, 'A')
    a.aendern((v) => ({ ...v, hf: '90', signature: 'data:x' }))
    await Promise.all([a.abschliessen(), ruhe()])
    expect(s.protokolle).toEqual([{ werte: { hf: '90' }, signature: 'data:x', vorgang: expect.any(String) }])
    expect([a.zustand.phase, a.zustand.protokollId, a.zustand.verloren, a.g.liegt, a.zustand.signature]).toEqual(['fertig', 'p', [], null, ''])
  })

  it('Antwort verloren, noch einmal getippt: nur ein Protokoll', async () => {
    const s = new Server(), a = await person(s, 'A')
    a.setze1('hf', '90'); await ruhe()
    s.stoerung = ['her']
    await Promise.all([a.abschliessen(), ruhe(200)])
    expect([a.zustand.phase, a.zustand.schliesst]).toEqual(['bereit', false])
    expect(a.zustand.meldung).toContain('Keine Antwort')
    await Promise.all([a.abschliessen(), ruhe(200)])
    expect([a.zustand.phase, s.protokolle.length]).toEqual(['fertig', 1])
  })

  it('jemand anderes hat gerade weitergeschrieben: erst ansehen, dann noch einmal', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.setze1('hf', '90'); await ruhe()
    await Promise.all([b.frisch(), ruhe(100)])
    b.setze1('af', '30'); await ruhe()
    await Promise.all([a.abschliessen(), ruhe(500)])
    expect([a.zustand.phase, a.zustand.werte.af, s.protokolle.length]).toEqual(['bereit', '30', 0])
    expect(a.zustand.meldung).toMatch(/^B hat das Protokoll inzwischen ergänzt/)
    await Promise.all([a.abschliessen(), ruhe(500)])
    expect(s.protokolle.map((p) => p.werte)).toEqual([{ hf: '90', af: '30' }])
  })

  it('nicht ohne Netz und nicht mit offenem Konflikt', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.setze1('hf', '80'); await ruhe(1550); b.setze1('hf', '120'); await ruhe()
    await Promise.all([b.abschliessen(), ruhe(500)])
    expect(b.zustand.meldung).toContain('Erst die offenen Angaben')
    b.klaeren(b.zustand.konflikte[0], 'meins')
    s.stoerung = ['hin']
    await Promise.all([b.abschliessen(), ruhe(500)])
    expect(b.zustand.meldung).toContain('Ohne Netz')
    expect(s.protokolle).toHaveLength(0)
  })
})

describe('Kleine Hilfeleistung unter mehreren', () => {
  it('trägt jemand anderes einen Messwert ein, geht die kleine Karte bei allen aus', async () => {
    const s = new Server(), a = await person(s, 'A'), b = await person(s, 'B')
    a.aendern((v) => kleineHilfeSetzen(v, true)); await ruhe()
    expect(s.werte.kleine_hilfeleistung).toBe(true)
    b.setze1('hf', '110'); await ruhe()
    await Promise.all([a.frisch(), ruhe(3000)])
    for (const x of [a.zustand.werte, b.zustand.werte, s.werte]) expect([x.kleine_hilfeleistung, x.bemerkungen || '', x.hf]).toEqual([undefined, '', '110'])
  })

  it('ein neuer Verbleib „an den Rettungsdienst“ ebenso', async () => {
    const s = new Server(), a = await person(s, 'A')
    a.aendern((v) => kleineHilfeSetzen(v, true)); await ruhe()
    s.kopf.verbleib = 'rettungsdienst'
    await Promise.all([a.frisch(), ruhe(ZEITEN.SPEICHERN_MS + 500)])
    expect(s.werte.kleine_hilfeleistung).toBeUndefined()
  })
})

it('zum selben Feld gibt es höchstens einen Konflikt, mit dem jüngsten eigenen Wert', () => {
  const k: Konflikt = { art: 'felder', felder: ['hf'], basis: {}, meins: { hf: '1' }, anderes: { hf: '2' } }
  expect(konflikteVereinen([k], [{ ...k, meins: { hf: '3' } }], { hf: '2' })).toEqual([{ ...k, meins: { hf: '3' } }])
})

describe('Ohne Netz begonnen (P8)', () => {
  const KOPF: Kopf = { fall_id: 'f', nummer: 0, kennzeichen: '', stelle: 'Süd', einsatz_nr: 'S-1', stand: 'wartet', verbleib: '', dokumentieren: true, abschliessen: false, abgeschlossen: false, protokoll_id: '' }
  const ohne = async (s: Server, g = new Geraet()) => {
    s.stoerung = ['hin']
    const p = new FallSchreiber({ netz: s.fuer('A'), ablage: g, neueKennung: () => `v${++n}`, ersatz: () => ({ kopf: KOPF, werte: { einsatz_nr: 'S-1', alter_wert: '34' } }) })
    const o = p.oeffnen(); await vi.advanceTimersByTimeAsync(60); await o
    return Object.assign(p, { g, setze1: (f: string, w: unknown) => p.aendern((v) => ({ ...v, [f]: w })) })
  }
  it('schreibt los und führt später mit dem zusammen, was andere eingetragen haben', async () => {
    const s = new Server(); s.werte = { name: 'Mustermann', alter_wert: '34', hf: '80' }; s.version = 3; s.von = 'B'
    const p = await ohne(s)
    expect([p.zustand.phase, p.zustand.ohneStand, p.zustand.kopf?.nummer, p.zustand.werte.alter_wert]).toEqual(['bereit', true, 0, '34'])
    p.setze1('spo2', '97'); await ruhe(8000)
    expect([p.zustand.ohneStand, p.zustand.kopf?.nummer, p.zustand.konflikte]).toEqual([false, 7, []])
    expect(s.werte).toMatchObject({ name: 'Mustermann', alter_wert: '34', hf: '80', spo2: '97' })
    expect(p.g.liegt).toBeNull()
  })
  it('sagt nie „gespeichert“, solange es den Stand am Server nicht kennt, auch ohne eigene Eingabe', async () => {
    const s = new Server(), p = await ohne(s)
    s.stoerung = ['hin', 'hin']; await ruhe(3100)
    expect([p.zustand.sync, p.zustand.ohneStand]).toEqual(['netz', true])
    await ruhe(45000); expect([p.zustand.sync, p.zustand.ohneStand]).toEqual(['gespeichert', false])
  })
  it('beide haben dasselbe Feld gefüllt: ein Mensch entscheidet', async () => {
    const s = new Server(); s.werte = { hf: '80' }; s.version = 1
    const p = await ohne(s); p.setze1('hf', '120'); await ruhe(8000)
    expect([p.zustand.konflikte.length, s.werte.hf]).toEqual([1, '80'])
  })

  const g = (nochNicht = false) => { const x = { wer: { id: 'u1', name: 'A' }, protokolle: [] as unknown[], wartetZu: () => false, nochNichtDa: () => nochNicht, protokolleSetzen(l: unknown[]) { x.protokolle = l } }; return x }
  const senden = async (s: Server, abl: Geraet, x = g(), offen = false) => {
    const r = liegendeSenden(x as never, { netz: () => s.fuer('A'), ablage: () => abl, offen: () => offen, neueKennung: () => `v${++n}`, schluessel: () => ['doku_entwurf_wache_u_u1_fall_f', 'doku_entwurf_wache_u_u2_fall_f', 'doku_entwurf_wache'] })
    await ruhe(1000); await r
    return x
  }
  const geschlossen = async (s: Server) => { const p = await ohne(s); p.setze1('spo2', '97'); s.stoerung = ['hin']; const v = p.verlassen(); await ruhe(100); await v; expect(p.g.liegt).not.toBeNull(); s.stoerung = []; return p.g }
  it('findet nur die eigenen Entwürfe', () => {
    expect(liegende(['doku_entwurf_wache_u_u1_fall_f', 'doku_entwurf_wache_u_u2_fall_f', 'doku_entwurf_wache', 'x_u_u1_fall_f'], 'u1')).toEqual([{ ort: 'wache_u_u1_fall_f', fall_id: 'f' }])
  })
  it('ein geschlossenes Protokoll geht von selbst raus, sobald Netz da ist', async () => {
    const s = new Server(), abl = await geschlossen(s)
    await senden(s, abl, g(true)); expect(s.version).toBe(0)
    await senden(s, abl, g(), true); expect(s.version).toBe(0)
    s.stoerung = ['hin', 'hin']; await senden(s, abl); expect(abl.liegt).not.toBeNull()
    const x = await senden(s, abl)
    expect([s.werte.spo2, abl.liegt, x.protokolle]).toEqual(['97', null, []])
  })
  it('Streit oder bereits abgeschlossen: Der Entwurf bleibt, und jemand wird gebraucht', async () => {
    const s = new Server(), abl = await geschlossen(s)
    s.werte = { spo2: '91' }; s.version = 1
    let x = await senden(s, abl); x = await senden(s, abl)
    expect([x.protokolle.length, s.werte.spo2, abl.lesen()?.werte.spo2 === '97' || !!abl.lesen()?.konflikte.length]).toEqual([1, '91', true])
    const s2 = new Server(), abl2 = await geschlossen(s2), vorher = abl2.lesen()?.werte
    s2.kopf.abgeschlossen = true
    x = await senden(s2, abl2)
    expect([x.protokolle.length, abl2.lesen()?.werte]).toEqual([1, vorher])
  })
})
