// Arbeiten ohne Netz im Sanitätsdienst (src/pages/sanitaet/ohneNetz.ts, geraet.ts). Der Server ist hier nachgebaut, rechnet
// aber mit demselben Rechenkern; Netz, verlorene Antworten und die Uhr steuert der Prüffall. Erfundene Daten.
import { describe, expect, it } from 'vitest'
import { berlinZuUtc, MINUTE, pbZeit, STUNDE, zeitMs } from '../einsatzdoku/zeit'
import * as S from '../sanitaet/server'
import { VERBLEIB } from '../sanitaet/verbleib'
import type { ListenEintrag, SanFall, SanStelle, SanWerte, VerlaufEintrag, Wer } from '../sanitaet/typen'
import type { Antwort } from '../../pages/sanitaet/api'
import { aufraeumen, Geraet, type Senden } from '../../pages/sanitaet/geraet'
import { aufnahmebogenHtml, uebersichtslisteHtml } from '../../pages/sanitaet/druck'
import { bandText, fuerWen, inhalt, nurGeaendert, STAND_FRIST_MS, stummel, wasText, zuAlt, type Eintrag } from '../../pages/sanitaet/ohneNetz'
import type { FallAntwort, FallVoll, TafelAntwort } from '../../pages/sanitaet/patient'
import { istTresorSchluessel, type Speicher } from '../tresor'

const START = berlinZuUtc('2027-06-12', 14 * 60)
const id = (s: string) => (s + '000000000000000').slice(0, 15)
const ANNA: Wer = { id: id('anna'), name: 'Anna Beispiel' }, BEN: Wer = { id: id('ben'), name: 'Ben Beispiel' }
const L1 = id('l1'), L2 = id('l2'), ST = id('stelle'), EI = id('einsatz')
const WERTE: SanWerte = { ziel: { rot: 3, orange: 17, gelb: 41, gruen: 83, blau: 131 }, takt: { rot: 6, orange: 13, gelb: 29, gruen: 47, blau: 61 }, erst: 9, behandlung: 23, beobachtung: 37, manv: 50, manv_text: '' }
const STELLE: SanStelle = {
  id: ST, organization_id: 'o', einsatz_id: EI, name: 'UHS Marktplatz', status: 'offen', von: pbZeit(START - 4 * STUNDE), bis: pbZeit(START + 8 * STUNDE),
  plaetze: [{ id: L1, name: 'Liege 1', bereich: 'Zelt A', art: 'liege' }, { id: L2, name: 'Liege 2', bereich: 'Zelt A', art: 'liege' }],
}
type Weg = 'an' | 'aus' | 'stumm'
const VOR_ORT = { orte: ['Bühne 2', 'Eingang Nord'], dienst: [ANNA, BEN] }
const DIENST = VOR_ORT.dienst.map(p => ({ id: p.id, organization_id: 'o', einsatz_id: EI, user_id: p.id, name: p.name, rolle: 'helfer', status: 'aktiv', bestaetigt_von: 'x', bestaetigt_als: 'fuehrung' }) as unknown as ListenEintrag)

/** Uhr, Server und Geräte. stumm: Der Server tut es, aber die Antwort kommt nie an. */
function welt() {
  let t = START, zaehler = 0
  const faelle: SanFall[] = [], verlauf: (VerlaufEintrag & { id: string; fall_id: string })[] = []
  const log: string[] = []
  let kaputt = 0, zu = false
  const kennung = () => id('k' + String(++zaehler).padStart(6, '0'))
  const nein = (status: number, grund: string, text = grund, d = {}): Antwort<never> => ({ ok: false, status, grund, text, d: { grund, ...d } })
  const alsVoll = (f: SanFall) => S.fallAnsicht(f, STELLE.plaetze, faelle, WERTE, t) as FallVoll
  const tafel = (arbeiten = true) => ({
    stelle: { ...STELLE, standort_name: '', version: 1, offen: true, hinweis: '', eroeffnet_von: '', beendet_am: '' }, tafel: S.tafel(STELLE, faelle, WERTE, t),
    zugang: { tafel: true, namen: true, arbeiten, leiten: false, verwalten: false, aufsicht: false, nachlauf: [], nachlauf_mehr: 0, nachlauf_bis: '', grund: '', text: '' },
    einsatz: { id: EI, nummer: 'SAN-1', stichwort: 'Stadtfest' }, jetzt: pbZeit(t), geraet: arbeiten ? { werte: WERTE, faelle: S.faelleFuerGeraet(ST, faelle) } : null, vor_ort: arbeiten ? VOR_ORT : null,
  }) as unknown as TafelAntwort
  const fallAntwort = (fallId: string) => {
    const f = faelle.find(x => x.id === fallId)!
    return {
      fall: alsVoll(f), verlauf: verlauf.filter(v => v.fall_id === fallId).map(v => ({ id: v.id, art: v.art, am: v.am, wer: v.person_name })), doku: { version: 0, leer: true, bearbeitet_von: '', bearbeitet_am: '' },
      darf: { arbeiten: true, dokumentieren: true, abschliessen: true, uebernehmen: true, stornieren: false }, stelle: { id: ST, name: STELLE.name, plaetze: STELLE.plaetze }, einsatz: { id: EI, nummer: 'SAN-1' }, jetzt: pbZeit(t),
    } as FallAntwort
  }
  const tun = (wer: Wer, weg: string, pfad: string, body: Record<string, unknown>): Antwort<never> => {
    const ok = (d: object) => ({ ok: true, d: { jetzt: pbZeit(t), ...d } } as unknown as Antwort<never>)
    if (weg === 'GET') return pfad === 'uebersicht' ? ok({}) : ok(tafel())
    if (kaputt > 0) { kaputt--; return nein(500, 'server', 'Der Server hat einen Fehler gemeldet.') }
    log.push(`${wer.name.split(' ')[0]} ${pfad.split('/').pop()}`)
    if (/^stellen\/.*\/faelle$/.test(pfad)) {
      const da = faelle.find(f => f.id === body.id)
      if (da) return ok({ fall: alsVoll(da), bereits: true })
      if (zu) return nein(403, 'beendet', 'Diese Behandlungsstelle ist beendet.')
      const r = body.draussen ? S.beginnen({ body, stelle: STELLE, dienst: DIENST, faelle, wer, jetzt: t }) : S.aufnehmen({ body, stelle: STELLE, faelle, wer, jetzt: t })
      if (r.ok === false) return nein(400, r.grund, r.fehler)
      const f = { ...r.setzen.fall, id: String(body.id), version: 1 } as SanFall
      faelle.push(f); verlauf.push({ ...r.setzen.verlauf, id: kennung(), fall_id: f.id })
      return ok({ fall: alsVoll(f), bereits: false })
    }
    const [, fallId, name] = /^faelle\/([^/]+)\/([^/]+)$/.exec(pfad)!
    const i = faelle.findIndex(f => f.id === fallId)
    if (i < 0) return nein(404, 'nicht_gefunden')
    const f = faelle[i]
    if (verlauf.some(v => v.id === body.vorgang)) return ok({ fall: alsVoll(f), bereits: true })
    const frei = ['nachgesehen', 'notiz', 'weg', 'angekommen', 'freihalten'].includes(name) || (name === 'einschaetzen' && !!body.am)
    if (!frei && body.version !== f.version) return nein(409, 'version', 'Inzwischen geändert.', { fall: alsVoll(f) })
    const r = name === 'einschaetzen' ? S.einschaetzen(f, body, wer, t) : name === 'nachgesehen' ? S.nachgesehen(f, body, wer, t) : name === 'notiz' ? S.notieren(f, body, wer, t) : name === 'beenden' ? S.beenden(f, body, wer, t)
      : name === 'weg' ? S.zeitMelden(f, body, wer, t) : name === 'angekommen' ? S.angekommen(f, body, STELLE.plaetze, faelle, wer, t) : name === 'zeit-berichtigen' ? S.zeitBerichtigen(f, body, wer, t)
      : name === 'ort-trupp' ? S.ortTruppAendern(f, body, DIENST, wer, t) : name === 'freihalten' ? S.freihalten(f, body, STELLE.plaetze, faelle, wer, t)
      : name === 'angaben' ? S.angabenAendern(f, body, wer, t) : S.standAendern(f, body.stand, wer, t)
    if (r.ok === false) return nein(400, r.grund, r.fehler)
    faelle[i] = { ...f, ...r.setzen.fall, version: f.version! + (['notiz', 'nachgesehen'].includes(name) || (frei && !Object.keys(r.setzen.fall).length) ? 0 : 1) }
    verlauf.push({ ...r.setzen.verlauf, id: String(body.vorgang), fall_id: f.id })
    return ok({ fall: alsVoll(faelle[i]), bereits: false, vorher: f.version })
  }
  const geraet = (wer: Wer, o: { speicher?: Map<string, string>; verschluesselt?: boolean; uhrFalsch?: number } = {}) => {
    const d = o.speicher ?? new Map<string, string>(), netz = { weg: 'an' as Weg }
    const sp: Speicher = { getItem: k => d.get(k) ?? null, setItem: (k, v) => { d.set(k, v) }, removeItem: k => { d.delete(k) } }
    const eigen = () => t + (o.uhrFalsch ?? 0)
    let g: Geraet
    const senden: Senden = async (weg, pfad, body) => {
      const nichts = { ok: false, status: 0, grund: 'netz', text: '', d: {} } as Antwort<never>
      let r: Antwort<never> = nichts
      if (netz.weg !== 'aus') { r = tun(wer, weg, pfad, JSON.parse(JSON.stringify(body ?? {}))); if (netz.weg === 'stumm' && weg === 'POST') r = nichts }
      g.leitung({ gut: r.ok === true || r.grund !== 'netz', jetzt: r.ok === true ? (r.d as { jetzt: string }).jetzt : undefined, mitte: eigen() })
      return r as Antwort<never>
    }
    g = new Geraet({ wer, speicher: () => sp, verschluesselt: () => o.verschluesselt !== false, senden, neueKennung: kennung, jetzt: eigen })
    const frisch = async () => { const r = await senden<TafelAntwort>('GET', `stellen/${ST}/tafel`); if (r.ok === true) g.tafelMerken(ST, r.d) }
    return { g, d, netz, senden, frisch }
  }
  return {
    faelle, verlauf, log, tafel, fallAntwort, kennung, geraet, jetzt: () => t, vor: (min: number) => { t += min * MINUTE }, kaputt: (n: number) => { kaputt = n }, schliessen: () => { zu = true },
    server: (wer: Wer, f: string, name: string, body: Record<string, unknown> = {}) => tun(wer, 'POST', `faelle/${f}/${name}`, { vorgang: kennung(), version: faelle.find(x => x.id === f)?.version, ...body }),
    neu: (wer: Wer, body: Record<string, unknown> = {}) => { const k = kennung(); const r = tun(wer, 'POST', `stellen/${ST}/faelle`, { id: k, ...body }); if (!r.ok) throw new Error('neu'); return k },
  }
}

describe('Ohne Netz weiterrechnen', () => {
  it('die Tafel läuft weiter: Wartezeiten und Fälliges wie am Server', async () => {
    const w = welt(), a = w.geraet(ANNA)
    w.neu(ANNA, { stufe: 'gelb', initialen: 'EM', platz_id: L1 }); w.neu(ANNA, { stufe: 'gruen' }); w.neu(BEN, {})
    await a.frisch(); a.netz.weg = 'aus'
    for (const min of [0, 10, 35, 60]) { w.vor(min); expect(a.g.tafel(ST)!.tafel).toEqual(w.tafel().tafel) }
  })
  it('nach 6 Stunden, nach einer Ablehnung und ohne Tresor ist kein Stand mehr da', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.geraet(ANNA, { verschluesselt: false })
    await a.frisch(); await k.frisch()
    expect([k.d.size, [...a.d.keys()].every(istTresorSchluessel)]).toEqual([0, true])
    const neu = () => w.geraet(ANNA, { speicher: a.d }).g
    w.vor(5 * 60); expect(neu().tafel(ST)).not.toBeNull()
    expect(w.geraet(BEN, { speicher: a.d }).g.tafel(ST)).toBeNull()
    w.vor(61); expect([neu().tafel(ST), a.g.tafel(ST)]).toEqual([null, null])
    await a.frisch(); expect(a.g.tafel(ST)).not.toBeNull()
    a.g.tafelWeg(ST); expect([a.g.tafel(ST), a.d.size]).toEqual([null, 0])
  })
  it('wer nur zusieht, behält nichts auf dem Gerät', () => {
    const w = welt(), a = w.geraet(ANNA)
    a.g.tafelMerken(ST, w.tafel(false))
    expect(a.d.size).toBe(0)
  })
  it('aufgenommen ohne Netz: steht im Wartebereich, ohne Nummer; der Name bleibt im Eintrag, nicht im Stand', async () => {
    const w = welt(), a = w.geraet(ANNA)
    w.neu(BEN, { stufe: 'gruen' }); await a.frisch(); a.netz.weg = 'aus'; w.vor(5)
    const k = w.kennung()
    expect(a.g.aufnahmeSichern(ST, k, { vorname: 'Erika', name: 'Mustermann', stufe: 'orange', platz_id: L1, alter_wert: '34', alter_einheit: 'jahre' })).toEqual({ ok: true })
    const t = a.g.tafel(ST)!.tafel
    expect(t.wartebereich.map(z => [z.nummer, z.kurz, z.wort, z.platz])).toEqual([[0, 'E. M.', 'Sehr dringend', 'Liege 1'], [1, '', 'Normal', '']])
    expect(JSON.stringify(a.g.tafel(ST)!.geraet) + JSON.stringify(t) + JSON.stringify(a.g.fall(k))).not.toMatch(/Mustermann|Erika/)
    expect([a.g.fall(k)!.fall.hat_name, a.g.fall(k)!.darf.arbeiten, a.g.fall(k)!.darf.stornieren]).toEqual([true, true, false])
    w.vor(20); expect(a.g.tafel(ST)!.tafel.wartebereich[0].wartet).toBe('20 min')
    expect(a.g.schrittSichern(k, 'beenden', w.kennung(), { verbleib: 'gegangen' })).toEqual({ ok: true })
    expect([a.g.tafel(ST)!.tafel.zahlen.anwesend, a.g.tafel(ST)!.tafel.protokollOffen.length]).toEqual([1, 1])
    expect(fuerWen(a.g.liste()[1], a.g.liste(), w.jetzt())).toBe('Neu um 14:05 · E. M., 34 J.')
  })
  it('Platz, Stand und Übergabe gehen nicht ohne Netz', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, {}); await a.frisch(); a.netz.weg = 'aus'
    for (const n of ['platz', 'stand', 'zustaendig', 'stornieren', 'beenden-zurueck', 'abschliessen']) expect(a.g.schrittSichern(k, n, w.kennung(), {})).toMatchObject({ ok: false, grund: 'netz' })
    // Und was der Server sicher ablehnt, sagt das Gerät gleich
    expect([a.g.schrittSichern(k, 'nachgesehen', w.kennung(), {}), a.g.schrittSichern(k, 'beenden', w.kennung(), { verbleib: '' }), a.g.schrittSichern(k, 'notiz', w.kennung(), { text: ' ' }), a.g.aufnahmeSichern(ST, w.kennung(), { beschwerde: 'x'.repeat(200) }), a.g.schrittSichern('unbekannt', 'notiz', w.kennung(), { text: 'x' })].map(r => (r.ok === false ? r.grund : 'ok')))
      .toEqual(['erst_einschaetzen', 'verbleib', 'text', 'beschwerde', 'netz'])
    expect(a.g.wartet()).toBe(0)
  })
  it('kann das Gerät nichts speichern, sagt es das, statt etwas zu versprechen', async () => {
    const w = welt(), g = new Geraet({ wer: ANNA, speicher: () => null, verschluesselt: () => false, senden: (async () => ({ ok: false, status: 0, grund: 'netz', text: '', d: {} })) as unknown as Senden, neueKennung: w.kennung, jetzt: w.jetzt })
    g.tafelMerken(ST, w.tafel())
    expect(g.aufnahmeSichern(ST, w.kennung(), {})).toMatchObject({ ok: false, grund: 'speicher' })
  })
})

describe('Übertragen', () => {
  it('ein ganzer Ablauf kommt an, mit den Zeiten vom Gerät und genau einmal', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); a.netz.weg = 'aus'
    const k = w.kennung()
    a.g.aufnahmeSichern(ST, k, { vorname: 'Max', name: 'Mustermann', beschwerde: 'Schnitt', platz_id: L1 }); w.vor(3)
    a.g.schrittSichern(k, 'einschaetzen', w.kennung(), { stufe: 'gelb' }); w.vor(20)
    a.g.schrittSichern(k, 'nachgesehen', w.kennung(), {}); a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'Verband' }); w.vor(5)
    a.g.schrittSichern(k, 'beenden', w.kennung(), { verbleib: 'entlassen' }); w.vor(30)
    await a.g.uebertrage(); expect([a.g.wartet(), w.faelle.length]).toEqual([5, 0])
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect(w.verlauf.map(v => [v.art, v.am, v.nachgetragen])).toEqual([['aufnahme', 0], ['einschaetzung', 3], ['nachgesehen', 23], ['notiz', 23], ['beendet', 28]].map(([x, m]) => [x, pbZeit(START + Number(m) * MINUTE), true]))
    expect(w.faelle[0]).toMatchObject({ nummer: 1, stufe: 'gelb', stand: 'beendet', verbleib: 'entlassen', beendet_am: pbZeit(START + 28 * MINUTE), platz_id: L1, name: 'Mustermann' })
    // Die Nummer bleibt als Merkzettel stehen, ohne Angaben zur Person
    expect(a.g.liste()).toMatchObject([{ lage: 'nummer', nummer: 1, body: {} }])
    expect([...a.d.values()].join()).not.toMatch(/Mustermann|Verband/)
    a.g.verwerfen(k); expect(a.g.liste()).toEqual([])
  })
  it('die Antwort ging verloren: Die Wiederholung zählt nicht noch einmal', async () => {
    const w = welt(), a = w.geraet(ANNA), da = w.neu(ANNA, { stufe: 'gelb' }); await a.frisch(); a.netz.weg = 'aus'; w.vor(4)
    const k = w.kennung()
    a.g.aufnahmeSichern(ST, k, { initialen: 'KM' }); a.g.schrittSichern(da, 'nachgesehen', w.kennung(), {}); a.g.schrittSichern(da, 'beenden', w.kennung(), { verbleib: 'gegangen' })
    for (let i = 0; i < 5; i++) { a.netz.weg = 'stumm'; await a.g.uebertrage(); a.netz.weg = 'an'; await a.g.uebertrage() }
    expect([w.faelle.length, w.verlauf.map(v => v.art).sort(), a.g.wartet(), a.g.offen()]).toEqual([2, ['aufnahme', 'aufnahme', 'beendet', 'nachgesehen'], 0, 0])
  })
  it('nach stummem Versuch noch geändert: Der Rest kommt als Angaben und Einschätzung hinterher', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); const k = w.kennung()
    a.netz.weg = 'aus'; a.g.aufnahmeSichern(ST, k, { beschwerde: 'Sturz' }); a.netz.weg = 'stumm'; await a.g.uebertrage()
    a.g.schrittSichern(k, 'angaben', w.kennung(), { vorname: 'Kim', name: 'Muster', beschwerde: 'Sturz, Handgelenk' })
    expect(a.g.liste()).toHaveLength(1)
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect(w.faelle[0]).toMatchObject({ name: 'Muster', beschwerde: 'Sturz, Handgelenk', initialen: 'K. M.' })
    expect([w.faelle.length, a.g.wartet()]).toEqual([1, 0])
  })
  it('hat jemand anderes geändert, wartet das Beenden auf einen Menschen; „Trotzdem“ geht dann durch', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, { stufe: 'gelb' }); await a.frisch(); a.netz.weg = 'aus'; w.vor(2)
    a.g.schrittSichern(k, 'nachgesehen', w.kennung(), {}); a.g.schrittSichern(k, 'beenden', w.kennung(), { verbleib: 'gegangen' })
    w.server(BEN, k, 'stand', { stand: 'behandlung' })
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect(w.faelle[0].stand).toBe('behandlung')
    expect(a.g.liste()).toMatchObject([{ art: 'beenden', lage: 'braucht', jetzt: { text: 'In Behandlung, Dringend' } }])
    expect(a.g.tafel(ST)!.tafel.zahlen.anwesend).toBe(1)
    a.g.trotzdem(a.g.liste()[0].id); await a.g.uebertrage()
    expect([w.faelle[0].stand, a.g.liste()]).toEqual(['beendet', []])
  })
  it('verlorene Antwort: Die Wiederholung verdeckt nie, was jemand anderes geändert hat', async () => {
    for (const art of ['nachgesehen', 'notiz', 'einschaetzen'] as const) for (const fremd of [false, true]) {
      const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, { stufe: 'gelb' }); await a.frisch(); a.netz.weg = 'aus'
      a.g.schrittSichern(k, art, w.kennung(), art === 'notiz' ? { text: 'Verband' } : art === 'einschaetzen' ? { stufe: 'gruen' } : {}); a.g.schrittSichern(k, 'beenden', w.kennung(), { verbleib: 'gegangen' })
      if (fremd) w.server(BEN, k, 'stand', { stand: 'behandlung' })
      a.netz.weg = 'stumm'; await a.g.uebertrage(); a.netz.weg = 'an'; await a.g.uebertrage()
      expect([art, fremd, w.faelle[0].stand, a.g.wartet() + a.g.offen()]).toEqual([art, fremd, fremd ? 'behandlung' : 'beendet', fremd ? 1 : 0])
    }
  })
  it('Angaben: andere Felder gleichzeitig geändert stört nicht, dieselben schon', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, { beschwerde: 'Sturz' }), k2 = w.neu(ANNA, { beschwerde: 'Biene' }); await a.frisch(); a.netz.weg = 'aus'
    a.g.schrittSichern(k, 'angaben', w.kennung(), { kennzeichen: 'A-17', beschwerde: 'Sturz', alter_wert: '', alter_einheit: 'jahre', alter_geschaetzt: false })
    a.g.schrittSichern(k2, 'angaben', w.kennung(), { kennzeichen: '', beschwerde: 'Wespenstich' })
    expect(a.g.liste().map(e => e.body)).toEqual([{ kennzeichen: 'A-17' }, { beschwerde: 'Wespenstich' }])
    w.server(BEN, k, 'angaben', { beschwerde: 'Sturz vom Rad' }); w.server(BEN, k2, 'angaben', { beschwerde: 'Bienenstich' })
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect(w.faelle.map(f => [f.kennzeichen, f.beschwerde])).toEqual([['A-17', 'Sturz vom Rad'], ['', 'Bienenstich']])
    expect(a.g.liste()).toMatchObject([{ fall_id: k2, lage: 'braucht' }])
  })
  it('Platz inzwischen vergeben: kommt in den Wartebereich, mit Hinweis', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); a.netz.weg = 'aus'
    a.g.aufnahmeSichern(ST, w.kennung(), { platz_id: L1, initialen: 'KM' }); w.neu(BEN, { platz_id: L1 })
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect([w.faelle[1].platz_id, a.g.liste()[0].text, a.g.liste()[0].lage]).toEqual(['', 'Liege 1 war nicht mehr frei, jetzt im Wartebereich.', 'nummer'])
  })
  it('abgelehnt: Der Inhalt bleibt zum Abschreiben, andere Patienten gehen weiter, Verwerfen nimmt alles zum Patienten mit', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, {}); await a.frisch(); a.netz.weg = 'aus'
    const s = w.kennung(); a.g.aufnahmeSichern(ST, s, { beschwerde: 'Schwindel', vorname: 'Max' }); a.g.schrittSichern(s, 'notiz', w.kennung(), { text: 'Pflaster' })
    a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'wartet im Außeneinsatz' })
    w.schliessen(); a.netz.weg = 'an'; await a.g.uebertrage()
    expect(w.verlauf[w.verlauf.length - 1].text).toBe('wartet im Außeneinsatz')
    expect(a.g.liste().map(e => [e.art, e.lage])).toEqual([['aufnehmen', 'abgelehnt'], ['notiz', 'wartet']])
    expect(inhalt(a.g.liste()[0]).map(x => x.name)).toEqual(['Vorname', 'Beschwerde'])
    a.g.verwerfen(s); expect(a.g.liste()).toEqual([])
  })
  it('liegt die Aufnahme fest, geht nichts zu diesem Patienten allein raus', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); a.netz.weg = 'aus'
    const s = w.kennung(); a.g.aufnahmeSichern(ST, s, { vorname: 'Max' })
    w.schliessen(); a.netz.weg = 'an'; await a.g.uebertrage()
    a.g.schrittSichern(s, 'notiz', w.kennung(), { text: 'Pflaster' }); await a.g.uebertrage()
    expect([w.log.filter(x => x.endsWith('notiz')), a.g.liste()[0].lage]).toEqual([[], 'abgelehnt'])
  })
  it('Serverfehler: bleibt liegen, wird später noch einmal versucht', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, {}), k2 = w.neu(ANNA, {}); await a.frisch(); a.netz.weg = 'aus'
    a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'eins' }); a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'zwei' }); a.g.schrittSichern(k2, 'notiz', w.kennung(), { text: 'drei' })
    a.netz.weg = 'an'; w.kaputt(1); await a.g.uebertrage()
    expect(a.g.liste().map(e => e.body.text)).toEqual(['eins', 'zwei'])
    await a.g.uebertrage(); expect(w.verlauf.filter(v => v.art === 'notiz').map(v => v.text)).toEqual(['drei', 'eins', 'zwei'])
  })
  it('nach 24 Stunden: Inhalt weg, der Hinweis bleibt; auch beim Start der App und für andere Personen', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); a.netz.weg = 'aus'
    a.g.aufnahmeSichern(ST, w.kennung(), { vorname: 'Max', name: 'Mustermann', beschwerde: 'Schnitt' })
    w.vor(24 * 60 - 1); expect(zuAlt(a.g.liste()[0], w.jetzt())).toBe(false)
    w.vor(2)
    const kopie = new Map(a.d), sp: Speicher = { getItem: k => kopie.get(k) ?? null, setItem: (k, v) => { kopie.set(k, v) }, removeItem: k => { kopie.delete(k) } }
    aufraeumen(sp, x => [...kopie.keys()].filter(k => k.startsWith(x)), w.jetzt())
    a.g.tafel(ST); a.netz.weg = 'an'; await a.g.uebertrage()
    for (const d of [a.d, kopie]) expect([[...d.values()].join().match(/Mustermann|Max|Schnitt|M\. M\./), d.size]).toEqual([null, 1])
    expect([a.g.liste()[0].lage, w.faelle.length, wasText(a.g.liste()[0])]).toEqual(['abgelaufen', 0, 'Aufnahme'])
    expect(JSON.stringify(stummel({ ...a.g.liste()[0], wem: 'M. M.', body: { name: 'x' }, davor: { a: 1 } }))).not.toMatch(/M\. M\.|"x"|davor/)
    expect(STAND_FRIST_MS).toBe(6 * STUNDE)
  })
  it('abgemeldet: alles bleibt liegen, und nur die Person selbst überträgt', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, {}); await a.frisch(); a.netz.weg = 'aus'
    a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'eins' })
    const b = w.geraet(BEN, { speicher: a.d }); await b.frisch(); await b.g.uebertrage()
    expect([b.g.liste().length, w.verlauf.length]).toEqual([0, 1])
    const neu = w.geraet(ANNA, { speicher: a.d }); await neu.g.uebertrage()
    expect([neu.g.wartet(), w.verlauf[w.verlauf.length - 1]]).toMatchObject([0, { text: 'eins', person_id: ANNA.id }])
  })
  it('falsche Uhr am Gerät: Es gilt die Zeit des Servers', async () => {
    for (const falsch of [-90, 45]) {
      const w = welt(), a = w.geraet(ANNA, { uhrFalsch: falsch * MINUTE }), k = w.neu(ANNA, { stufe: 'gelb' }); await a.frisch(); w.vor(10); a.netz.weg = 'aus'
      a.g.schrittSichern(k, 'nachgesehen', w.kennung(), {}); w.vor(10); a.netz.weg = 'an'; await a.g.uebertrage()
      expect(zeitMs(w.faelle[0].letzte_sichtung_am)).toBe(START + 10 * MINUTE)
      const neu = w.geraet(ANNA, { speicher: a.d, uhrFalsch: falsch * MINUTE }); neu.netz.weg = 'aus'
      neu.g.tafel(ST); expect(neu.g.serverJetzt()).toBe(w.jetzt())
    }
  })
  it('ein Schritt mit Netz wartet auf das, was zum selben Patienten noch liegt', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, {}); await a.frisch(); a.netz.weg = 'aus'
    a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'eins' })
    expect([await a.g.vorher('anderer'), await a.g.vorher(k)]).toEqual([true, false])
    a.netz.weg = 'an'; expect([await a.g.vorher(k), w.verlauf.length]).toEqual([true, 2])
  })
  it('kommt das Netz zurück, geht es von selbst los', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(ANNA, {}); await a.frisch(); a.netz.weg = 'aus'
    a.g.schrittSichern(k, 'notiz', w.kennung(), { text: 'eins' }); await a.frisch(); expect(a.g.leitungWeg).toBe(true)
    a.netz.weg = 'an'; await a.frisch(); await a.g.uebertrage()
    expect([a.g.leitungWeg, a.g.wartet(), a.g.uebertragen]).toEqual([false, 0, 1])
  })
  it('zwei Geräte, 300 zufällige Abläufe: Nichts geht verloren, nichts zählt doppelt', async () => {
    let z = 7
    const zufall = (n: number) => { z = (z * 48271) % 2147483647; return z % n }
    for (let lauf = 0; lauf < 300; lauf++) {
      const w = welt(), ger = [w.geraet(ANNA), w.geraet(BEN)], erfasst = new Set<string>(), neue = new Set<string>()
      w.neu(ANNA, { stufe: 'gelb' }); w.neu(BEN, {})
      for (const g of ger) await g.frisch()
      for (let i = 0; i < 25; i++) {
        const { g, netz, frisch } = ger[zufall(2)]
        const tafel = g.tafel(ST)!.tafel
        const da = [...tafel.nichtEingeschaetzt, ...tafel.wartebereich]
        const wer = da.length ? da[zufall(da.length)].id : '', v = w.kennung()
        switch (zufall(8)) {
          case 0: netz.weg = (['an', 'aus', 'stumm'] as Weg[])[zufall(3)]; break
          case 1: g.aufnahmeSichern(ST, v, { stufe: ['', 'gelb', 'rot'][zufall(3)], platz_id: ['', L1, L2][zufall(3)] }).ok && neue.add(v); break
          case 2: if (wer && g.schrittSichern(wer, 'einschaetzen', v, { stufe: ['rot', 'gelb', 'blau'][zufall(3)] }).ok) erfasst.add(v); break
          case 3: if (wer && g.schrittSichern(wer, 'notiz', v, { text: v }).ok) erfasst.add(v); break
          case 4: if (wer && g.schrittSichern(wer, 'beenden', v, { verbleib: 'gegangen' }).ok) erfasst.add(v); break
          case 5: await g.uebertrage(); break
          case 6: await frisch(); break
          default: w.vor(zufall(20))
        }
      }
      for (const g of ger) { g.netz.weg = 'an'; await g.g.uebertrage(); await g.g.uebertrage() }
      const liegt = new Set(ger.flatMap(g => g.g.liste().filter(e => e.lage !== 'nummer').map(e => e.id)))
      for (const v of neue) expect(w.faelle.filter(f => f.id === v).length).toBe(1)
      for (const v of erfasst) expect([v, w.verlauf.filter(x => x.id === v).length + (liegt.has(v) ? 1 : 0)]).toEqual([v, 1])
      expect(ger.map(g => g.g.wartet())).toEqual([0, 0])
      expect(new Set(w.faelle.map(f => f.nummer)).size).toBe(w.faelle.length)
      // Liegen bleibt nur, worüber ein Mensch entscheiden muss: Beenden, wo ein anderer etwas geändert hat, oder ein schon beendeter Fall
      for (const g of ger) for (const e of g.g.liste()) if (e.lage === 'braucht') expect(e.art).toBe('beenden')
      const plaetze = w.faelle.filter(f => f.stand !== 'beendet' && f.platz_id).map(f => f.platz_id)
      expect(new Set(plaetze).size).toBe(plaetze.length)
    }
  })
  it('nur Geändertes geht mit: Alter und Name als Ganzes', () => {
    const f = { kennzeichen: 'A-1', beschwerde: '', ankunft_angegeben: '', alter_wert: '34', alter_einheit: 'jahre', alter_geschaetzt: false, hat_name: false, unbekannt: false, kurz: 'E. M.' } as unknown as FallVoll
    const alles = { kennzeichen: 'A-1', vorname: '', name: '', initialen: 'E. M.', unbekannt: false, beschwerde: '', alter_wert: '34', alter_einheit: 'jahre', alter_geschaetzt: false, ankunft_angegeben: '' }
    expect(nurGeaendert(alles, f).body).toEqual({})
    expect(nurGeaendert({ ...alles, alter_geschaetzt: true }, f).body).toEqual({ alter_wert: '34', alter_einheit: 'jahre', alter_geschaetzt: true })
    expect(nurGeaendert({ ...alles, vorname: 'Erika' }, f)).toEqual({ body: { vorname: 'Erika', name: '', initialen: 'E. M.', unbekannt: false }, davor: { hat_name: false, initialen: 'E. M.', unbekannt: false } })
  })
})

describe('Außeneinsatz ohne Netz', () => {
  const min = (m: number) => pbZeit(START + m * MINUTE)
  it('vom Losgehen bis zur Ankunft und Übergabe: Alles kommt mit den Uhrzeiten von damals an', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); a.netz.weg = 'aus'
    const k = w.kennung(), s = (name: string, body: Record<string, unknown> = {}) => a.g.schrittSichern(k, name, w.kennung(), body)
    expect(a.g.aufnahmeSichern(ST, k, { draussen: 'los', ort: '', ort_genau: '', trupp: [ANNA.id] })).toEqual({ ok: true })
    expect(a.g.tafel(ST)!.tafel.draussen).toMatchObject([{ nummer: 0, weg: { schritt: 'los', seit: '14:00', ort: '', trupp: 'Anna B.' } }])
    expect(a.g.tafel(ST)!.tafel.zahlen).toMatchObject({ anwesend: 0, draussen: 1 })
    expect(s('ort-trupp', { ort: 'Bühne 2', ort_genau: 'links', version: 1 })).toEqual({ ok: true })
    w.vor(4); expect(s('weg', { zeit: 'patient' })).toEqual({ ok: true })
    expect(s('weg', { zeit: 'patient' })).toMatchObject({ ok: false, grund: 'gleich' })
    s('einschaetzen', { stufe: 'orange' }); s('angaben', { vorname: 'Erika', name: 'Mustermann', beschwerde: 'Atemnot', version: 1 })
    // Die Angaben ändern nicht den Beginn selbst, sondern warten für sich; der Name lässt sich trotzdem ansehen
    expect([a.g.liste().map(e => e.art), a.g.aufnahme(k)!.body.name]).toEqual([['aufnehmen', 'ort-trupp', 'weg', 'einschaetzen', 'angaben'], 'Mustermann'])
    w.vor(9); s('weg', { zeit: 'unterwegs' }); w.vor(3); s('angekommen', { platz_id: L1 })
    const f = a.g.fall(k)!
    expect(f.fall).toMatchObject({ stand: 'wartet', ort: 'Bühne 2', platz: '', von_draussen: true, los_am: min(0), patient_am: min(4), unterwegs_am: min(13), angekommen_am: min(16) })
    expect(f.verlauf.map(v => v.art)).toEqual(['beginn_draussen', 'ort_trupp', 'weg', 'einschaetzung', 'angaben', 'weg', 'angekommen'])
    w.vor(20); s('beenden', { verbleib: 'rettungsdienst', version: 1 }); w.vor(5)
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect([a.g.wartet(), a.g.offen(), a.g.liste()]).toMatchObject([0, 0, [{ lage: 'nummer', nummer: 1, body: { draussen: 'los' } }]])
    expect(w.faelle).toMatchObject([{ nummer: 1, stufe: 'orange', stand: 'beendet', verbleib: 'rettungsdienst', name: 'Mustermann', platz_id: '', los_am: min(0), patient_am: min(4), unterwegs_am: min(13), angekommen_am: min(16), beendet_am: min(36), trupp: [ANNA], ort: 'Bühne 2' }])
  })
  it('die Antwort ging jedes Mal verloren: ein Protokoll, jeder Schritt einmal', async () => {
    const w = welt(), a = w.geraet(ANNA); await a.frisch(); a.netz.weg = 'aus'
    const k = w.kennung(); a.g.aufnahmeSichern(ST, k, { draussen: 'patient', ort: 'Bühne 2', trupp: [] }); w.vor(5)
    a.g.schrittSichern(k, 'weg', w.kennung(), { zeit: 'unterwegs' }); a.g.schrittSichern(k, 'ort-trupp', w.kennung(), { trupp: [ANNA.id, BEN.id], version: 1 }); w.vor(2); a.g.schrittSichern(k, 'angekommen', w.kennung(), {})
    for (let i = 0; i < 6; i++) { a.netz.weg = 'stumm'; await a.g.uebertrage(); a.netz.weg = 'an'; await a.g.uebertrage() }
    expect([w.faelle.length, w.verlauf.map(v => v.art), a.g.wartet() + a.g.offen()]).toEqual([1, ['beginn_draussen', 'weg', 'ort_trupp', 'angekommen'], 0])
  })
  it('zwei tippen: Der spätere Tipp verschiebt keine Zeit, ein anderer Ort wartet auf einen Menschen', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(BEN, { draussen: 'los', ort: 'Bühne 2' }), k2 = w.neu(BEN, { draussen: 'los' }); await a.frisch(); a.netz.weg = 'aus'; w.vor(4)
    a.g.schrittSichern(k, 'weg', w.kennung(), { zeit: 'patient' }); a.g.schrittSichern(k, 'ort-trupp', w.kennung(), { ort: 'Eingang Nord', ort_genau: '', version: 1 })
    a.g.schrittSichern(k2, 'ort-trupp', w.kennung(), { trupp: [ANNA.id], version: 1 })
    w.server(BEN, k, 'weg', { zeit: 'patient', am: min(3) }); w.server(BEN, k, 'ort-trupp', { ort: 'Bühne 1' }); w.server(BEN, k2, 'ort-trupp', { ort: 'Bühne 1' })
    w.vor(5); a.netz.weg = 'an'; await a.g.uebertrage()
    // Verschiedene Felder am selben Patienten stören sich nicht
    expect(w.faelle).toMatchObject([{ patient_am: min(3), ort: 'Bühne 1' }, { ort: 'Bühne 1', trupp: [ANNA] }])
    expect(a.g.liste()).toMatchObject([{ art: 'ort-trupp', fall_id: k, lage: 'braucht' }])
    a.g.trotzdem(a.g.liste()[0].id); await a.g.uebertrage()
    expect([w.faelle[0].ort, a.g.liste()]).toEqual(['Eingang Nord', []])
  })
  it('Zeit berichtigen geht ohne Netz und streitet nur um dieselbe Zeit', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(BEN, { draussen: 'los' }); w.vor(6); w.server(BEN, k, 'weg', { zeit: 'patient' }); await a.frisch(); a.netz.weg = 'aus'; w.vor(1)
    expect(a.g.schrittSichern(k, 'zeit-berichtigen', w.kennung(), { zeit: 'patient', um: min(-5), version: 2 })).toMatchObject({ ok: false })
    expect(a.g.schrittSichern(k, 'zeit-berichtigen', w.kennung(), { zeit: 'patient', um: min(4), version: 2 })).toEqual({ ok: true })
    expect(wasText(a.g.liste()[0])).toBe('Zeit berichtigt: Beim Patienten, 14:04')
    w.server(BEN, k, 'weg', { zeit: 'unterwegs' }); a.netz.weg = 'an'; await a.g.uebertrage()
    expect([w.faelle[0].patient_am, a.g.liste()]).toEqual([min(4), []])
  })
  it('freihalten, Platz und Behandlungsstelle gehen nur mit Netz; freigehaltenes bleibt stehen', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(BEN, { draussen: 'patient' }); w.server(BEN, k, 'freihalten', { platz_id: L2 }); await a.frisch(); a.netz.weg = 'aus'
    for (const n of ['freihalten', 'stelle', 'platz']) expect(a.g.schrittSichern(k, n, w.kennung(), { platz_id: L1, stelle_id: 'x' })).toMatchObject({ ok: false, grund: 'netz' })
    a.g.schrittSichern(k, 'angekommen', w.kennung(), { platz_id: L2 })
    expect(a.g.fall(k)!.fall).toMatchObject({ stand: 'wartet', platz: '', halt_platz_id: L2 })
    a.netz.weg = 'an'; await a.g.uebertrage()
    expect(w.faelle[0]).toMatchObject({ stand: 'wartet', platz_id: '', halt_platz_id: L2 })
  })
  it('kommt jemand in eine andere Behandlungsstelle, steht er auf dem Gerät nicht mehr hier', async () => {
    const w = welt(), a = w.geraet(ANNA), k = w.neu(BEN, { draussen: 'los' }); await a.frisch()
    a.g.fallMerken(a.g.fall(k)!.fall, w.fallAntwort(k)); expect(a.g.tafel(ST)!.tafel.zahlen.draussen).toBe(1)
    a.g.fallMerken({ ...w.fallAntwort(k).fall, stelle_id: id('andere'), version: 9 })
    expect([a.g.tafel(ST)!.tafel.zahlen.draussen, a.g.fall(k)]).toEqual([0, null])
  })
  it('in Worten: was gerade auf das Netz wartet', () => {
    const e = (art: string, body = {}) => wasText({ art, body, lage: 'wartet' } as unknown as Eintrag)
    expect([e('aufnehmen', { draussen: 'los', ort: 'Bühne 2' }), e('weg', { zeit: 'unterwegs' }), e('angekommen'), e('ort-trupp'), e('zeit-berichtigen', { zeit: 'los', um: '' })])
      .toEqual(['Außeneinsatz, Bühne 2', 'Transportbeginn', 'Eingetroffen', 'Ort und Trupp geändert', 'Zeit berichtigt: Ausgerückt entfernt'])
  })
})

describe('In Worten und auf Papier', () => {
  const o = { laeuft: false, anmelden: false, protokolle: 0 }
  const e = (lage: string, x = {}) => ({ lage, wem: '', nummer: 0, ...x }) as Eintrag
  it('das Band nennt zuerst, was einen Menschen braucht', () => {
    expect(bandText([], o)).toBeNull()
    expect(bandText([e('wartet')], o)).toEqual({ fett: '1 Eingabe wartet auf das Netz.', rest: '', braucht: false })
    expect(bandText([e('wartet'), e('wartet'), e('braucht'), e('nummer', { nummer: 12, wem: 'E. M., 34 J.' })], { ...o, protokolle: 1 }))
      .toEqual({ fett: '2 Eingaben erfordern deine Rückmeldung.', rest: 'Nr. 12 bitte auf das Patientenband schreiben (E. M., 34 J.). 2 Eingaben warten auf das Netz.', braucht: true })
    expect(bandText([e('wartet')], { ...o, laeuft: true })!.fett).toBe('1 Eingabe wird übertragen.')
    expect(bandText([e('wartet')], { ...o, anmelden: true })).toMatchObject({ braucht: true, fett: '1 Eingabe noch auf dem Gerät: Zum Übertragen bitte neu anmelden.' })
  })
  it('die Vorlagen sind leer, maskiert und nennen alle Stufen und Verbleibe, aber keine Zielzeit', () => {
    const k = { organisation: 'Feuerwehr <Musterstadt>', stelle: 'UHS & Markt', dienst: 'Stadtfest' }
    for (const h of [aufnahmebogenHtml(k), uebersichtslisteHtml(k)]) {
      expect(h).toContain('Feuerwehr &lt;Musterstadt&gt;'); expect(h).toContain('UHS &amp; Markt')
      for (const s of S.STUFEN) expect(h).toContain(s.wort)
      expect(h).not.toMatch(/undefined|null|\d+ min/)
    }
    for (const v of VERBLEIB) expect(aufnahmebogenHtml(k)).toContain(v.name.replace(/&/g, '&amp;'))
  })
})
