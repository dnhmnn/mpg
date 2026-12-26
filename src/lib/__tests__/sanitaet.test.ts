// Rechenkern des Sanitätsdienstes (src/lib/sanitaet/, Plan docs/entwuerfe/sanitaetsdienst/plan.md). Erfundene Daten:
// Stadtfest Musterstadt, UHS Marktplatz. Zeiten in deutscher Zeit über B(); die Rechnung hängt nicht am Gerät.
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { BUCHBARE_MODULE, MODULE } from '../freigabe'
import { berlinZuUtc, MINUTE, pbZeit, STUNDE, TAG, uhrzeitBerlin } from '../einsatzdoku/zeit'
import * as S from '../sanitaet/server'
import type { ListenEintrag, Platz, SanFall, SanStelle, SanWerte, Stand, Stufe } from '../sanitaet/typen'
import type { FallKurz, Lage } from '../sanitaet/zugang'

const B = (tag: string, h: number, m = 0) => berlinZuUtc(tag, h * 60 + m)
const pb = pbZeit
const T = '2027-06-12'
const VON = B(T, 10), BIS = B(T, 22), JETZT = B(T, 15)
const id = (s: string) => (s + '000000000000000').slice(0, 15)
const ORG = id('orga'), ANDERE = id('orgb'), EINSATZ = id('einsatz'), STELLE = id('stelle')
const LENA = { id: id('lena'), name: 'Lena Berger' }, JONAS = { id: id('jonas'), name: 'Jonas Weber' }, KIM = { id: id('kim'), name: 'Kim Muster' }

let zaehler = 0
const neueId = () => id('neu' + String(++zaehler).padStart(6, '0'))
/** Erfundene Zahlen, nur zum Rechnen; keine Empfehlung */
const W: SanWerte = {
  ziel: { rot: 3, orange: 17, gelb: 41, gruen: 83, blau: 131 }, takt: { rot: 6, orange: 13, gelb: 29, gruen: 47, blau: 61 },
  erst: 9, behandlung: 23, beobachtung: 37, manv: 5, manv_text: '',
}
const PLAETZE: Platz[] = [
  { id: id('l1'), name: 'Liege 1', bereich: 'Zelt A', art: 'liege' }, { id: id('l2'), name: 'Liege 2', bereich: 'Zelt A', art: 'liege', gesperrt: true },
  { id: id('s1'), name: 'Stuhl 1', bereich: 'Zelt B', art: 'stuhl' }, { id: id('b1'), name: 'B 1', bereich: 'Zelt B', art: 'beobachtung' },
]
const einsatz = { id: EINSATZ, organization_id: ORG, status: 'aktiv', herkunft: 'hand' }
const stelle = (x: Partial<SanStelle> = {}): SanStelle => ({ id: STELLE, organization_id: ORG, einsatz_id: EINSATZ, name: 'UHS Marktplatz', status: 'offen', von: pb(VON), bis: pb(BIS), plaetze: PLAETZE, ...x })
let nr = 0
const fall = (x: Partial<SanFall> = {}): SanFall => ({
  id: id('fall' + ++nr), organization_id: ORG, einsatz_id: EINSATZ, stelle_id: STELLE, nummer: nr, stufe: '', stand: 'wartet', erfasst_am: pb(JETZT - 30 * MINUTE), ...x,
})
const eintrag = (x: Partial<ListenEintrag> = {}): ListenEintrag => ({
  id: id('e' + ++nr), organization_id: ORG, einsatz_id: EINSATZ, user_id: LENA.id, rolle: 'helfer', status: 'aktiv', bestaetigt_von: KIM.id, bestaetigt_als: 'fuehrung', wirksam_ab: pb(VON), ...x,
})
const konto = (x: Record<string, unknown> = {}) => ({ id: LENA.id, organization_id: ORG, role: 'sanitaeter', permissions: { dashboard: true }, ...x })
const person = (x: Record<string, unknown> = {}, jetzt = JETZT) => S.personAus(konto(x), jetzt)
const lage = (x: Partial<Lage> = {}): Lage => ({ person: person(), modul: true, einsatz, eintraege: [eintrag()], stellen: [stelle()], faelle: [], jetzt: JETZT, ...x })
const zugang = (x: Partial<Lage> = {}) => S.zugangVon(lage(x))
const IM_DIENST = zugang()
const FUEHRUNG = zugang({ person: person({ permissions: { einsaetze: true } }), eintraege: [] })
const LEITER = zugang({ eintraege: [eintrag({ rolle: 'leitung' })] })
const grund = (p: { ok: boolean }) => (p.ok ? 'ok' : (p as unknown as { grund: string }).grund)
const STAENDE = S.STAENDE.map(s => s.id), STUFEN: Stufe[] = ['', ...S.STUFEN_IDS]

describe('Stufen', () => {
  it('fünf Stufen mit Wort, in der Reihenfolge der Dringlichkeit', () => {
    expect(S.STUFEN.map(s => [s.id, s.wort])).toEqual([['rot', 'Sofort'], ['orange', 'Sehr dringend'], ['gelb', 'Dringend'], ['gruen', 'Normal'], ['blau', 'Nicht dringend']])
    expect(S.stufeText('orange')).toBe('Sehr dringend · orange')
    expect(S.stufeText('')).toBe('Ersteinschätzung offen')
  })
  it('Unbekanntes ist nie eine Stufe', () => {
    for (const x of ['schwarz', 'ROT', null, undefined, 1, {}, 'constructor']) expect(S.stufeLesen(x)).toBe('')
  })
  it('Schrift auf der Farbe ist lesbar (Kontrast mindestens 4,5)', () => {
    const l = (h: string) => { const k = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2] }
    for (const s of S.STUFEN) { const [a, b] = [l(s.farbe), l(s.schrift)].sort((x, y) => y - x); expect((a + 0.05) / (b + 0.05), s.id).toBeGreaterThanOrEqual(4.5) }
  })
})

describe('Zielzeiten und Intervalle', () => {
  const voll = { ...W, ziel: { ...W.ziel }, takt: { ...W.takt } }
  const leer: S.SanEinstellungen = { gueltig: null, entwurf: null }
  it('Responda gibt keine Zahl vor', () => {
    const w = S.leereWerte()
    expect([...Object.values(w.ziel), ...Object.values(w.takt), w.erst, w.behandlung, w.beobachtung, w.manv].every(x => x === null)).toBe(true)
    expect(S.fehlend(w)).toHaveLength(14)
    expect(S.fehlend(null)).toHaveLength(14)
    expect(S.einstellungenLesen(null)).toEqual(leer)
    expect(S.einstellungenLesen({ gueltig: '', entwurf: 'kaputt{' })).toEqual(leer)
  })
  it('leer ist nicht 0: ein Ziel von 0 min ist eine Angabe', () => {
    const p = S.wertePruefen({ ziel: { rot: 0, orange: '', gelb: ' 12 ' } })
    expect(p.ok && [p.setzen.ziel.rot, p.setzen.ziel.orange, p.setzen.ziel.gelb]).toEqual([0, null, 12])
  })
  it('technische Grenzen', () => {
    const f = (x: unknown) => grund(S.wertePruefen(x))
    expect([f({ ziel: { rot: 480 } }), f({ ziel: { rot: 481 } }), f({ takt: { blau: 4 } }), f({ takt: { blau: 5 } }), f({ takt: { blau: 241 } })]).toEqual(['ok', 'ziel.rot', 'takt.blau', 'ok', 'takt.blau'])
    expect([f({ erst: 0 }), f({ erst: 1 }), f({ erst: 61 }), f({ behandlung: 4 }), f({ beobachtung: 240 }), f({ manv: 1 })]).toEqual(['erst', 'ok', 'erst', 'behandlung', 'ok', 'manv'])
    expect([f({ erst: 'zehn' }), f({ erst: 1.5 }), f({ erst: -5 }), f({ erst: true }), f({ erst: NaN }), f([]), f(null)]).toEqual(['erst', 'erst', 'erst', 'erst', 'erst', 'werte', 'werte'])
  })
  it('bestätigen nur vollständig; ein Entwurf ändert die gültigen Zahlen nicht', () => {
    expect(grund(S.einstellungenSpeichern(leer, { werte: { ...voll, erst: '' }, bestaetigen: true }, LENA, JETZT))).toBe('unvollstaendig')
    const a = S.einstellungenSpeichern(leer, { werte: voll, bestaetigen: true }, LENA, JETZT)
    if (a.ok === false) throw new Error(a.fehler)
    expect(a.setzen.gueltig).toEqual({ werte: W, bestaetigt_von: LENA.id, bestaetigt_name: 'Lena Berger', bestaetigt_am: pb(JETZT) })
    const b = S.einstellungenSpeichern(a.setzen, { werte: { ...voll, erst: 12 } }, KIM, JETZT)
    if (b.ok === false) throw new Error(b.fehler)
    expect([b.setzen.gueltig.werte.erst, b.setzen.entwurf.erst]).toEqual([9, 12])
    expect(S.einstellungenLesen(JSON.parse(JSON.stringify(b.setzen)))).toEqual(b.setzen)
  })
  it('gespeichert, aber unvollständig oder ohne Namen der Bestätigung: gilt nicht', () => {
    const g = { werte: W, bestaetigt_von: LENA.id, bestaetigt_name: 'x', bestaetigt_am: pb(JETZT) }
    expect(S.einstellungenLesen({ gueltig: g }).gueltig).not.toBeNull()
    expect(S.einstellungenLesen({ gueltig: { ...g, bestaetigt_von: '' } }).gueltig).toBeNull()
    expect(S.einstellungenLesen({ gueltig: { ...g, bestaetigt_am: '' } }).gueltig).toBeNull()
    expect(S.einstellungenLesen({ gueltig: { ...g, werte: { ...W, beobachtung: null } } }).gueltig).toBeNull()
  })
  it('vertauschte Zahlen fallen auf, werden aber nicht verboten', () => {
    expect(S.auffaellig(W)).toEqual([])
    expect(S.auffaellig({ ...W, ziel: { ...W.ziel, orange: 170 } })).toEqual(['Wartezeit: Sehr dringend ist länger als Dringend.'])
    expect(S.auffaellig({ ...W, ziel: { ...W.ziel, orange: null, gelb: 2 } })).toEqual(['Wartezeit: Sofort ist länger als Dringend.'])
  })
})

describe('Fristen', () => {
  const seit = (min: number, x: Partial<SanFall> = {}) => fall({ erfasst_am: pb(JETZT - min * MINUTE), ...x })
  it('alle Stände mal alle Stufen haben eine Regel', () => {
    const erwartet: Record<string, (s: Stufe) => [string, number] | null> = {
      wartet: s => (s ? ['nachsichtung', W.takt[s]] : ['ersteinschaetzung', 9]), transport: s => (s ? ['nachsichtung', W.takt[s]] : ['ersteinschaetzung', 9]),
      behandlung: () => ['behandlung', 23], beobachtung: () => ['beobachtung', 37], beendet: () => null, storniert: () => null, draussen: () => null,
    }
    for (const stand of STAENDE) for (const stufe of STUFEN) {
      const e = S.erinnerung(seit(0, { stand, stufe }), W, JETZT)
      expect(e && [e.art, e.takt], `${stand}/${stufe || 'leer'}`).toEqual(erwartet[stand](stufe))
    }
  })
  it('fällig genau mit dem Takt, gemessen an der letzten Sichtung', () => {
    const f = seit(200, { stufe: 'gelb', letzte_sichtung_am: pb(JETZT - 29 * MINUTE + 1000) })
    expect(S.erinnerung(f, W, JETZT).istFaellig).toBe(false)
    expect(S.erinnerung(f, W, JETZT + 1000).istFaellig).toBe(true)
  })
  it('ohne Stufe zählt die Ankunft; Kontrolle schiebt die Ersteinschätzung nicht auf', () => {
    const f = seit(9, { letzte_sichtung_am: pb(JETZT) })
    expect(S.erinnerung(f, W, JETZT).istFaellig).toBe(true)
    expect(S.erinnerung({ ...f, ankunft_angegeben: pb(JETZT - 8 * MINUTE) }, W, JETZT).istFaellig).toBe(false)
  })
  it('im Zweifel fällig: Zeit aus der Zukunft, unlesbar oder kein Takt', () => {
    expect(S.erinnerung(seit(60, { stufe: 'gelb', letzte_sichtung_am: pb(JETZT + STUNDE) }), W, JETZT).istFaellig).toBe(true)
    expect(S.erinnerung(seit(0, { stufe: 'gelb', erfasst_am: 'kaputt' }), W, JETZT)).toMatchObject({ bezug: null, istFaellig: true })
    expect(S.erinnerung(seit(0, { stand: 'behandlung' }), { ...W, behandlung: null }, JETZT)).toMatchObject({ faellig: null, istFaellig: true })
    // Die Uhr darf 2 min vorgehen
    expect(S.erinnerung(seit(60, { stufe: 'gelb', letzte_sichtung_am: pb(JETZT + 90_000) }), W, JETZT).istFaellig).toBe(false)
  })
  it('Wartezeit: angegebene Ankunft vor Erfassung, Ende mit der Behandlung, nie negativ', () => {
    expect(S.wartezeit(seit(30, { ankunft_angegeben: pb(JETZT - 50 * MINUTE) }), JETZT)).toBe(50)
    expect(S.wartezeit(seit(30, { behandlung_ab: pb(JETZT - 10 * MINUTE), stand: 'behandlung' }), JETZT)).toBe(20)
    expect(S.wartezeit(seit(90, { stand: 'beendet', beendet_am: pb(JETZT - 60 * MINUTE) }), JETZT)).toBe(30)
    expect(S.wartezeit(seit(-5), JETZT)).toBe(0)
    expect(S.wartezeit(fall({ erfasst_am: '' }), JETZT)).toBeNull()
  })
  it('Ziel überschritten erst nach der vollen Minute; eine höhere Stufe macht es strenger', () => {
    expect(S.zielStand(seit(41, { stufe: 'gelb' }), W, JETZT).ueberschritten).toBe(false)
    expect(S.zielStand(seit(42, { stufe: 'gelb' }), W, JETZT).ueberschritten).toBe(true)
    expect(S.zielStand(seit(20, { stufe: 'gelb' }), W, JETZT).ueberschritten).toBe(false)
    expect(S.zielStand(seit(20, { stufe: 'orange' }), W, JETZT).ueberschritten).toBe(true)
    expect(S.zielStand(seit(500), W, JETZT)).toMatchObject({ ziel: null, ueberschritten: false })
    expect(S.zielStand(seit(1, { stufe: 'rot' }), { ...W, ziel: { ...W.ziel, rot: 0 } }, JETZT).ueberschritten).toBe(true)
  })
  it('über die Zeitumstellung zählt die wirkliche Dauer', () => {
    const vor = B('2026-10-25', 1, 30), nach = vor + 2 * STUNDE
    expect([uhrzeitBerlin(vor), uhrzeitBerlin(nach)]).toEqual(['01:30', '02:30'])
    expect(S.wartezeit(fall({ erfasst_am: pb(vor) }), nach)).toBe(120)
  })
  it('viele zugleich: ab der Zahl, reines Zählen', () => {
    const f = (n: number, x: Partial<SanFall>) => Array.from({ length: n }, () => fall(x))
    expect(S.vieleZugleich(f(4, { stufe: 'blau' }), W).ueber).toBe(false)
    expect(S.vieleZugleich(f(5, { stufe: 'blau' }), W)).toMatchObject({ ueber: true, wartend: 5, offen: 0, text: 'Viele Patienten zugleich: Wartebereich 5, Ersteinschätzung offen 0' })
    expect(S.vieleZugleich(f(5, { stand: 'transport' }), W).ueber).toBe(true)
    expect(S.vieleZugleich(f(50, { stand: 'beendet' }), W).ueber).toBe(false)
    expect(S.vieleZugleich(f(50, {}), { ...W, manv: null }).ueber).toBe(false)
    expect(S.vieleZugleich(f(5, {}), { ...W, manv_text: 'Einsatzleitung rufen' }).text).toMatch(/^Einsatzleitung rufen \(/)
  })
})

describe('Plätze', () => {
  it('Vorlage prüfen: neue Kennungen vom Server, eine fremde Kennung gilt nicht', () => {
    const p = S.plaetzePruefen([{ id: id('fremd'), name: ' Liege  1 ', bereich: 'A', art: 'liege' }, { id: PLAETZE[0].id, name: 'L2', bereich: 'A', art: 'liege' }], neueId, PLAETZE)
    if (p.ok === false) throw new Error(p.fehler)
    expect(p.setzen[0].id).not.toBe(id('fremd'))
    expect([p.setzen[0].name, p.setzen[1].id]).toEqual(['Liege 1', PLAETZE[0].id])
  })
  it('Fehler', () => {
    const f = (x: unknown) => grund(S.plaetzePruefen(x, neueId))
    const p = (x: object) => ({ name: 'L1', bereich: 'A', art: 'liege', ...x })
    expect([f([p({ name: '' })]), f([p({ bereich: ' ' })]), f([p({ art: 'sofa' })]), f([p({}), p({ name: 'l1' })]), f([p({}), p({ bereich: 'B' })]), f('kaputt{')])
      .toEqual(['platz_name', 'platz_bereich', 'platz_art', 'platz_doppelt', 'ok', 'plaetze'])
    expect(f(Array.from({ length: 81 }, (_, i) => p({ name: 'L' + i })))).toBe('plaetze_zu_viele')
    expect(f(Array.from({ length: 13 }, (_, i) => p({ bereich: 'B' + i })))).toBe('bereiche_zu_viele')
  })
  it('Kopie bekommt eigene Kennungen', () => {
    const k = S.plaetzeKopieren(PLAETZE, neueId)
    expect(k.map(x => x.name)).toEqual(PLAETZE.map(x => x.name))
    expect(k.some(x => PLAETZE.some(y => y.id === x.id))).toBe(false)
  })
  it('belegt, gesperrt, frei; beendet und storniert geben frei', () => {
    const drauf = fall({ platz_id: PLAETZE[0].id })
    expect(grund(S.platzPruefen(PLAETZE[0].id, 'x', PLAETZE, [drauf]))).toBe('platz_belegt')
    expect(grund(S.platzPruefen(PLAETZE[0].id, drauf.id, PLAETZE, [drauf]))).toBe('ok')
    for (const stand of ['beendet', 'storniert'] as Stand[]) expect(grund(S.platzPruefen(PLAETZE[0].id, 'x', PLAETZE, [{ ...drauf, stand }]))).toBe('ok')
    expect(grund(S.platzPruefen(PLAETZE[1].id, 'x', PLAETZE, []))).toBe('platz_gesperrt')
    expect(grund(S.platzPruefen(id('weg'), 'x', PLAETZE, []))).toBe('platz_unbekannt')
    expect(S.belegung(PLAETZE, [drauf]).map(b => [b.bereich, b.frei, b.belegt, b.gesperrt])).toEqual([['Zelt A', 0, 1, 1], ['Zelt B', 2, 0, 0]])
  })
  it('ein belegter Platz lässt sich nicht entfernen', () => {
    const drauf = fall({ platz_id: PLAETZE[0].id })
    expect(grund(S.plaetzeAendern(PLAETZE, PLAETZE.slice(1), [drauf], neueId))).toBe('platz_belegt')
    expect(grund(S.plaetzeAendern(PLAETZE, PLAETZE.slice(1), [], neueId))).toBe('ok')
  })
})

describe('Konto und Modul', () => {
  it('kein Zugang: gesperrt, abgelaufen, Teilnehmende, ohne Organisation', () => {
    expect(person()).toMatchObject({ leitung: false, fuehrung: false, aerztlich: false })
    for (const x of [{ disabled: true }, { expires_at: pb(JETZT - 1) }, { role: 'teilnehmer' }, { organization_id: '' }, { id: '' }]) expect(person(x), JSON.stringify(x)).toBeNull()
    expect(S.personAus(null, JETZT)).toBeNull()
  })
  it('Rechte, auch befristet', () => {
    expect(person({ temp_permissions: { patienten: { until: pb(JETZT + 1000) } } }).aerztlich).toBe(true)
    expect(person({ temp_permissions: { patienten: { until: pb(JETZT) } } }).aerztlich).toBe(false)
    expect(person({ permissions: { einsaetze: true } })).toMatchObject({ fuehrung: true, leitung: false })
    expect(person({ role: 'admin' })).toMatchObject({ leitung: true, fuehrung: true, supervisor: false })
    expect(person({ supervisor: true })).toMatchObject({ leitung: true, supervisor: true })
    expect([S.darfZiele(person({ permissions: { patienten: true } })), S.darfZiele(person({ permissions: { einsaetze: true } })), S.darfStandorte(person({ permissions: { patienten: true } })), S.darfStandorte(null)]).toEqual([true, false, false, false])
  })
  it('Modul nur bei ausdrücklicher Buchung (F14); nichts eingetragen heißt hier nicht frei', () => {
    const f = (x: unknown) => S.modulGebucht({ freigeschaltet: x })
    expect([f(['sanitaetsdienst', 'einsaetze', 'patienten']), f(JSON.stringify(['sanitaetsdienst', 'einsaetze', 'patienten']))]).toEqual([true, true])
    expect([f(undefined), f(null), f(''), f([]), f('sanitaetsdienst'), f(['sanitaetsdienst', 'einsaetze']), f(BUCHBARE_MODULE.filter(m => m !== 'sanitaetsdienst')), S.modulGebucht(null)]).toEqual([false, false, false, false, false, false, false, false])
    // Kein anderes Modul schließt eines der drei ein, sonst müsste modulGebucht die Ketten kennen
    expect(MODULE.filter(m => (m.enthaelt ?? []).some(e => ['sanitaetsdienst', 'einsaetze', 'patienten'].includes(e)))).toEqual([])
  })
})

describe('Zugang', () => {
  const voll = { tafel: true, namen: true, arbeiten: true }
  const nichts = { tafel: false, namen: false, arbeiten: false, leiten: false, verwalten: false, aufsicht: false, abschliessen: false, nachlauf: [] }
  it('Helfer in der Dienstliste', () => {
    expect(IM_DIENST).toMatchObject({ ...voll, leiten: false, verwalten: false, aufsicht: false, abschliessen: true, grund: '' })
  })
  it('ohne gültigen Eintrag nichts, mit Grund', () => {
    const f = (x: Partial<Lage>) => { const z = zugang(x); expect(z).toMatchObject(nichts); return z.grund }
    expect(f({ eintraege: [] })).toBe('nicht_eingetragen')
    expect(f({ eintraege: [eintrag({ status: 'angefragt', bestaetigt_von: '', bestaetigt_als: '' })] })).toBe('angefragt')
    expect(f({ eintraege: [eintrag({ status: 'abgelehnt' })] })).toBe('abgelehnt')
    expect(f({ eintraege: [eintrag({ status: 'ausgetragen', ausgetragen_am: pb(JETZT - 1) })] })).toBe('ausgetragen')
    expect(f({ eintraege: [eintrag({ status: 'entzogen' })] })).toBe('ausgetragen')
    expect(f({ eintraege: [eintrag({ wirksam_ab: pb(JETZT + 1) })] })).toBe('noch_nicht')
    expect(f({ eintraege: [eintrag({ wirksam_ab: 'kaputt' })] })).toBe('noch_nicht')
    expect(f({ stellen: [] })).toBe('keine_stelle')
    expect(f({ modul: false })).toBe('modul')
    expect(f({ person: null })).toBe('konto')
    expect(f({ einsatz: { ...einsatz, herkunft: 'probe' } })).toBe('probe')
    expect(f({ einsatz: { ...einsatz, status: 'abgeschlossen' } })).toBe('beendet')
    expect(f({ einsatz: null })).toBe('einsatz')
  })
  it('aktiv, aber nicht bestätigt (oder nicht von jemandem, der darf): kein Zugang', () => {
    for (const x of [{ bestaetigt_von: '' }, { bestaetigt_als: '' as const }, { bestaetigt_als: 'selbst' as never }]) expect(zugang({ eintraege: [eintrag(x)] })).toMatchObject(nichts)
  })
  it('fremde Einträge, fremde Organisation, anderer Einsatz zählen nicht', () => {
    expect(zugang({ eintraege: [eintrag({ user_id: JONAS.id })] })).toMatchObject(nichts)
    expect(zugang({ eintraege: [eintrag({ organization_id: ANDERE })] })).toMatchObject(nichts)
    expect(zugang({ eintraege: [eintrag({ einsatz_id: id('anderer') })] })).toMatchObject(nichts)
    expect(zugang({ einsatz: { ...einsatz, organization_id: ANDERE } })).toMatchObject({ ...nichts, grund: 'einsatz' })
    expect(zugang({ stellen: [stelle({ organization_id: ANDERE })] })).toMatchObject(nichts)
    expect(zugang({ stellen: [stelle({ einsatz_id: id('anderer') })] })).toMatchObject(nichts)
    for (const x of [{ role: 'admin' }, { supervisor: true }, { permissions: { einsaetze: true, patienten: true } }]) expect(zugang({ person: person({ ...x, organization_id: ANDERE }) })).toMatchObject(nichts)
  })
  it('60 min nach dem Ende, auf die Sekunde', () => {
    const ende = BIS + 60 * MINUTE
    expect(zugang({ jetzt: ende }).arbeiten).toBe(true)
    expect(zugang({ jetzt: ende + 1000 })).toMatchObject({ ...nichts, grund: 'beendet' })
  })
  it('mit anwesenden Patienten höchstens 12 h nach dem Ende', () => {
    const da = [fall({ stand: 'transport' })]
    expect(zugang({ jetzt: BIS + 12 * STUNDE, faelle: da }).arbeiten).toBe(true)
    expect(zugang({ jetzt: BIS + 12 * STUNDE + 1000, faelle: da }).arbeiten).toBe(false)
    expect(zugang({ jetzt: BIS + 2 * STUNDE, faelle: [fall({ stand: 'beendet', beendet_am: pb(BIS) })] }).arbeiten).toBe(false)
    // Anwesend an einer anderen Stelle (nicht dieses Einsatzes) verlängert nichts
    expect(zugang({ jetzt: BIS + 2 * STUNDE, faelle: [fall({ stelle_id: id('fremd') })] }).arbeiten).toBe(false)
  })
  it('Ende nicht lesbar oder Stelle beendet: kein Zugang', () => {
    expect(zugang({ stellen: [stelle({ bis: '' })] })).toMatchObject(nichts)
    expect(zugang({ stellen: [stelle({ status: 'beendet', beendet_am: pb(JETZT - 1) })] })).toMatchObject(nichts)
  })
  it('Leitung der Stelle nur, wenn Führung oder Leitung sie ernannt hat', () => {
    expect(LEITER).toMatchObject({ ...voll, leiten: true, verwalten: false, aufsicht: false })
    expect(zugang({ eintraege: [eintrag({ rolle: 'leitung', bestaetigt_als: 'leitung' })] })).toMatchObject({ ...voll, leiten: false })
  })
  it('Führung ohne Eintrag: Tafel und Verwalten, aber kein Name, keine Doku', () => {
    expect(FUEHRUNG).toMatchObject({ tafel: true, namen: false, arbeiten: false, leiten: true, verwalten: true, aufsicht: false, abschliessen: false })
    // Auch wenn der Zugang der Helfer längst vorbei ist, solange die Stelle offen steht; danach nicht mehr
    const f = { person: person({ permissions: { einsaetze: true } }), eintraege: [] }
    expect(zugang({ ...f, jetzt: BIS + 3 * TAG }).tafel).toBe(true)
    expect(zugang({ ...f, stellen: [stelle({ status: 'beendet' })] }).tafel).toBe(false)
  })
  it('ärztliche Leitung und Leitung: Name und Doku auch danach, dokumentieren nur mit Eintrag', () => {
    for (const x of [{ permissions: { patienten: true } }, { role: 'admin' }]) {
      const z = zugang({ person: person(x), eintraege: [], stellen: [stelle({ status: 'beendet' })], einsatz: { ...einsatz, status: 'abgeschlossen' } })
      expect(z).toMatchObject({ tafel: true, namen: true, arbeiten: false, aufsicht: true, abschliessen: true })
      const f = fall({ stand: 'beendet' })
      expect(S.darfAbschliessen(z, LENA.id, f)).toBe(false)
      expect(S.darfAbschliessen(z, LENA.id, { ...f, abschluss_durch: LENA.id })).toBe(true)
    }
    expect(zugang({ person: person({ permissions: { patienten: true } }), eintraege: [] }).verwalten).toBe(false)
  })
  it('Supervisor schließt nie ab, auch mit Eintrag', () => {
    const z = zugang({ person: person({ supervisor: true }) })
    expect(z).toMatchObject({ arbeiten: true, abschliessen: false })
    expect(S.darfAbschliessen(z, LENA.id, fall({ stand: 'beendet', abschluss_durch: LENA.id }))).toBe(false)
  })
  it('die Bestätigung bleibt gültig, wenn die Leitung der Stelle später ausgetragen wird', () => {
    expect(zugang({ eintraege: [eintrag({ bestaetigt_als: 'leitung', bestaetigt_von: KIM.id }), eintrag({ user_id: KIM.id, status: 'ausgetragen' })] }).arbeiten).toBe(true)
  })
})

describe('Nachlauf', () => {
  const meiner = (x: Partial<SanFall> = {}) => fall({ stand: 'beendet', beendet_am: pb(BIS - STUNDE), zustaendig: LENA.id, ...x })
  const ENDE = BIS + STUNDE
  it('24 h nach dem Ende des eigenen Zugangs, nur zugeordnete Fälle', () => {
    const a = meiner(), b = meiner({ zustaendig: JONAS.id }), c = meiner({ zustaendig: '', abschluss_durch: LENA.id })
    const z = zugang({ jetzt: ENDE + 24 * STUNDE, faelle: [a, b, c] })
    expect(z).toMatchObject({ tafel: false, namen: false, arbeiten: false, abschliessen: true, nachlaufBis: ENDE + 24 * STUNDE })
    expect(z.nachlauf).toEqual([a.id, c.id])
    expect([S.darfFall(z, a.id), S.darfFall(z, b.id), S.darfAbschliessen(z, LENA.id, a), S.darfAbschliessen(z, LENA.id, b)]).toEqual([true, false, true, false])
    expect(zugang({ jetzt: ENDE + 24 * STUNDE + 1000, faelle: [a] })).toMatchObject({ nachlauf: [], abschliessen: false })
  })
  it('nicht für abgeschlossene oder stornierte Fälle', () => {
    expect(zugang({ jetzt: ENDE + STUNDE, faelle: [meiner({ ueberfuehrt_am: pb(ENDE) }), meiner({ stand: 'storniert' })] }).nachlauf).toEqual([])
  })
  it('höchstens 10, die ältesten zuerst; der Rest wird gezählt', () => {
    const alle = Array.from({ length: 13 }, (_, i) => meiner({ erfasst_am: pb(VON + (13 - i) * MINUTE) }))
    const z = zugang({ jetzt: ENDE + STUNDE, faelle: alle })
    expect(z.nachlauf).toEqual(alle.slice(3).reverse().map(f => f.id))
    expect(z.nachlaufMehr).toBe(3)
  })
  it('ausgetragen: ab dann; entzogen: keiner; neu eingetragen: wieder', () => {
    const aus = eintrag({ status: 'ausgetragen', ausgetragen_am: pb(JETZT - STUNDE) })
    expect(zugang({ eintraege: [aus], faelle: [meiner()] })).toMatchObject({ arbeiten: false, nachlaufBis: JETZT + 23 * STUNDE })
    expect(zugang({ eintraege: [aus], faelle: [meiner()], jetzt: JETZT + 23 * STUNDE + 1000 }).nachlauf).toEqual([])
    expect(zugang({ eintraege: [{ ...aus, status: 'entzogen' }], faelle: [meiner()] })).toMatchObject({ nachlauf: [], abschliessen: false })
    expect(zugang({ eintraege: [{ ...aus, status: 'entzogen' }, eintrag()], faelle: [meiner()], jetzt: ENDE + STUNDE }).nachlauf).toHaveLength(1)
  })
  it('wer nie wirksam eingetragen war, hat keinen', () => {
    expect(zugang({ eintraege: [eintrag({ wirksam_ab: pb(JETZT + 5 * MINUTE) })], faelle: [meiner()] }).nachlauf).toEqual([])
    expect(zugang({ eintraege: [eintrag({ status: 'angefragt' })], faelle: [meiner()] }).nachlauf).toEqual([])
    expect(zugang({ eintraege: [eintrag({ status: 'ausgetragen', wirksam_ab: pb(JETZT), ausgetragen_am: pb(JETZT - STUNDE) })], faelle: [meiner()] }).nachlauf).toEqual([])
  })
  it('endet mit dem Konto', () => {
    expect(zugang({ person: person({ disabled: true }), jetzt: ENDE + STUNDE, faelle: [meiner()] }).nachlauf).toEqual([])
  })
  it('Ende der Stelle: der letzte Patient, höchstens 12 h; vorzeitig beendet zählt das Beenden', () => {
    const f = (x: Partial<SanFall>): FallKurz[] => [fall(x)]
    expect(S.stelleEnde(stelle(), [])).toBe(ENDE)
    expect(S.stelleEnde(stelle(), f({}))).toBe(BIS + 12 * STUNDE)
    expect(S.stelleEnde(stelle(), f({ stand: 'beendet', beendet_am: pb(BIS + 5 * STUNDE) }))).toBe(BIS + 5 * STUNDE)
    expect(S.stelleEnde(stelle(), f({ stand: 'beendet', beendet_am: pb(BIS + 30 * STUNDE) }))).toBe(BIS + 12 * STUNDE)
    expect(S.stelleEnde(stelle({ status: 'beendet', beendet_am: pb(JETZT) }), [])).toBe(JETZT)
  })
  it('kein Zeitpunkt ohne Zuständigen: Nachlauf reicht genau bis zur Überführung durch den Server', () => {
    for (const x of [{ stand: 'beendet' as Stand, beendet_am: pb(BIS + 3 * STUNDE) }, { stand: 'wartet' as Stand, beendet_am: '' }]) {
      const f = meiner(x)
      const ende = S.stelleEnde(stelle(), [f]) + 24 * STUNDE
      expect([zugang({ jetzt: ende, faelle: [f] }).nachlauf.length, S.zuUeberfuehren(stelle(), [f], ende).length]).toEqual([1, 0])
      expect([zugang({ jetzt: ende + 1000, faelle: [f] }).nachlauf.length, S.zuUeberfuehren(stelle(), [f], ende + 1000)]).toEqual([0, [{ id: f.id, ohneVerbleib: x.stand !== 'beendet' }]])
    }
  })
})

describe('Ohne Netz erfasst, erst später angekommen', () => {
  const damals = (am: number, x: Partial<Lage> = {}) => S.arbeiteteDamals(lage({ jetzt: BIS + 5 * STUNDE, ...x }), STELLE, am)
  it('zählt, wer zu dem Zeitpunkt im Dienst dieser Stelle war', () => {
    expect([damals(JETZT), damals(BIS + STUNDE), damals(BIS + STUNDE + 1000), damals(VON - 1000)]).toEqual([true, true, false, false])
    expect(damals(BIS + 6 * STUNDE)).toBe(false)
    expect(S.arbeiteteDamals(lage(), id('andere'), JETZT)).toBe(false)
  })
  it('ausgetragen: nur bis dahin; entzogen, angefragt oder abgelehnt: nie', () => {
    const aus = eintrag({ status: 'ausgetragen', ausgetragen_am: pb(JETZT) })
    expect([damals(JETZT - MINUTE, { eintraege: [aus] }), damals(JETZT + MINUTE, { eintraege: [aus] })]).toEqual([true, false])
    for (const status of ['entzogen', 'angefragt', 'abgelehnt'] as const) expect(damals(JETZT, { eintraege: [eintrag({ status, bestaetigt_von: status === 'entzogen' ? KIM.id : '' })] })).toBe(false)
    expect(damals(JETZT, { eintraege: [aus, eintrag({ status: 'entzogen' })] })).toBe(false)
  })
  it('beendete Stelle: nur, was davor war; ohne Modul, fremde Organisation, Probe: nie', () => {
    const zu = [stelle({ status: 'beendet', beendet_am: pb(JETZT) })]
    expect([damals(JETZT - MINUTE, { stellen: zu }), damals(JETZT + MINUTE, { stellen: zu })]).toEqual([true, false])
    expect([damals(JETZT, { modul: false }), damals(JETZT, { person: person({ organization_id: ANDERE }) }), damals(JETZT, { einsatz: { ...einsatz, herkunft: 'probe' } }), damals(JETZT, { person: null })]).toEqual([false, false, false, false])
  })
  it('beenden mit Uhrzeit: gilt ab dann, nie vor der Ankunft, als nachgetragen erkennbar', () => {
    const f = fall({ stand: 'behandlung' })
    const b = (x: object) => { const r = S.beenden(f, { verbleib: 'entlassen', ...x }, LENA, JETZT); if (r.ok === false) throw new Error(r.grund); return [r.setzen.fall.beendet_am, r.setzen.verlauf.am, r.setzen.verlauf.nachgetragen ?? false] }
    expect(b({})).toEqual([pb(JETZT), pb(JETZT), false])
    expect(b({ am: pb(JETZT - 12 * MINUTE) })).toEqual([pb(JETZT - 12 * MINUTE), pb(JETZT - 12 * MINUTE), true])
    expect(b({ am: pb(JETZT - 2 * STUNDE) })).toEqual([pb(JETZT - 30 * MINUTE), pb(JETZT - 30 * MINUTE), true])
    expect(b({ am: pb(JETZT + MINUTE) })).toEqual([pb(JETZT), pb(JETZT), false])
    expect([{ am: 'x' }, { am: pb(JETZT + 5 * MINUTE) }, { am: pb(JETZT - 25 * STUNDE) }].map(x => grund(S.beenden(f, { verbleib: 'entlassen', ...x }, LENA, JETZT)))).toEqual(['am', 'am_zukunft', 'am_alt'])
  })
  it('der Stand für das Gerät: nie ein Name, aber dieselbe Tafel', () => {
    const f = [
      fall({ name: 'Mustermann', vorname: 'Erika', initialen: 'E. M.', stufe: 'gelb', stand: 'behandlung', platz_id: PLAETZE[0].id, eingeschaetzt_am: pb(JETZT - 25 * MINUTE), letzte_sichtung_am: pb(JETZT - 25 * MINUTE), behandlung_ab: pb(JETZT - 24 * MINUTE), version: 3, storno_grund: 'geheim' } as Partial<SanFall>),
      fall({ stufe: 'gelb', alter_wert: '30', alter_einheit: 'jahre' }), fall({ stand: 'transport' }), fall({ stand: 'beendet', beendet_am: pb(JETZT - MINUTE), verbleib: 'entlassen' }),
      fall({ stand: 'beendet', beendet_am: pb(JETZT), ueberfuehrt_am: pb(JETZT) }), fall({ stand: 'storniert' }), fall({ stelle_id: id('andere') }),
    ]
    const g = S.faelleFuerGeraet(STELLE, f)
    expect(g).toHaveLength(4)
    expect(JSON.stringify(g)).not.toMatch(/Mustermann|Erika|geheim/)
    expect([g[0].hat_name, g[1].hat_name]).toEqual([true, false])
    for (const d of [0, 7, 61]) expect(S.tafel(stelle(), g as unknown as SanFall[], W, JETZT + d * MINUTE)).toEqual(S.tafel(stelle(), f, W, JETZT + d * MINUTE))
  })
})

describe('Stelle', () => {
  const gueltig: S.SanEinstellungen = { gueltig: { werte: W, bestaetigt_von: LENA.id, bestaetigt_name: '', bestaetigt_am: pb(JETZT) }, entwurf: null }
  const chef = person({ permissions: { einsaetze: true } })
  const auf = (body: object = {}, x: object = {}) => S.stelleEroeffnen({ body: { name: 'UHS Marktplatz', bis: pb(BIS), plaetze: PLAETZE, ...body }, person: chef, einsatz, einstellungen: gueltig, neueId, jetzt: JETZT, ...x })
  it('eröffnen', () => {
    const p = auf()
    expect(p.ok && { ...p.setzen, plaetze: p.setzen.plaetze.length }).toEqual({ organization_id: ORG, einsatz_id: EINSATZ, name: 'UHS Marktplatz', status: 'offen', von: pb(JETZT), bis: pb(BIS), beendet_am: '', plaetze: 4 })
  })
  it('nicht ohne bestätigte Ziele, Ende, Recht; nicht an Probe oder beendetem Einsatz', () => {
    expect([auf({}, { einstellungen: { gueltig: null, entwurf: W } }), auf({ bis: '' }), auf({ bis: pb(JETZT) }), auf({ bis: pb(JETZT + 7 * TAG + 1000) }), auf({ name: ' ' })].map(grund)).toEqual(['ziele', 'bis', 'bis', 'bis', 'name'])
    expect([auf({}, { person: person() }), auf({}, { person: null }), auf({}, { person: person({ permissions: { patienten: true } }) })].map(grund)).toEqual(['recht', 'recht', 'recht'])
    expect([auf({}, { einsatz: { ...einsatz, herkunft: 'probe' } }), auf({}, { einsatz: { ...einsatz, status: 'abgeschlossen' } }), auf({}, { einsatz: { ...einsatz, organization_id: ANDERE } }), auf({}, { einsatz: null })].map(grund)).toEqual(['probe', 'einsatz_beendet', 'einsatz', 'einsatz'])
  })
  it('verlängern: Leitung der Stelle je 4 h, höchstens 24 h ab Beginn; Führung bis 7 Tage', () => {
    const f = (t: number, z = LEITER, jetzt = JETZT, s = stelle()) => grund(S.endeAendern(s, pb(t), z, jetzt))
    expect([f(BIS + 4 * STUNDE), f(BIS + 4 * STUNDE + 1000), f(BIS + 5 * STUNDE, FUEHRUNG)]).toEqual(['ok', 'bis_schritt', 'ok'])
    const spaet = stelle({ bis: pb(VON + 22 * STUNDE) })
    expect([f(VON + 24 * STUNDE, LEITER, JETZT, spaet), f(VON + 24 * STUNDE + 1000, LEITER, JETZT, spaet), f(VON + 7 * TAG, FUEHRUNG), f(VON + 7 * TAG + 1000, FUEHRUNG)]).toEqual(['ok', 'bis_grenze', 'ok', 'bis_grenze'])
    // Überzogen: der Schritt zählt ab jetzt
    expect([f(BIS + 6 * STUNDE, LEITER, BIS + 2 * STUNDE), f(BIS + 7 * STUNDE, LEITER, BIS + 2 * STUNDE)]).toEqual(['ok', 'bis_schritt'])
    expect([f(JETZT + STUNDE), f(JETZT), f(BIS + STUNDE, IM_DIENST), f(BIS + STUNDE, LEITER, JETZT, stelle({ status: 'beendet' }))]).toEqual(['ok', 'bis', 'recht', 'beendet'])
  })
  it('beenden erst, wenn niemand mehr da ist', () => {
    expect(grund(S.stelleBeenden(stelle(), [fall()], LEITER, JETZT))).toBe('anwesend')
    expect(grund(S.stelleBeenden(stelle(), [fall({ stand: 'beendet' }), fall({ stelle_id: id('andere') })], LEITER, JETZT))).toBe('ok')
    expect(grund(S.stelleBeenden(stelle(), [], IM_DIENST, JETZT))).toBe('recht')
  })
  it('Hinweis ab 30 min vor dem Ende', () => {
    const da = [fall(), fall(), fall({ stand: 'beendet' })]
    expect(S.endeHinweis(stelle(), da, BIS - 30 * MINUTE - 1000)).toBe('')
    expect(S.endeHinweis(stelle(), da, BIS - 30 * MINUTE)).toBe('Dienst endet um 22:00, verlängern?')
    expect(S.endeHinweis(stelle(), da, BIS)).toBe('Dienst überzogen: 2 Patienten anwesend. Verlängern oder Verbleib eintragen.')
    expect(S.endeHinweis(stelle(), [fall()], BIS)).toBe('Dienst überzogen: 1 Patient anwesend. Verlängern oder Verbleib eintragen.')
    expect(S.endeHinweis(stelle(), [], BIS)).toBe('Dienst endete um 22:00. Verlängern oder beenden.')
  })
})

describe('Dienstliste', () => {
  const ziel = S.personAus(konto({ id: JONAS.id }), JETZT)
  const chef = person({ id: KIM.id, permissions: { einsaetze: true } }), admin = person({ id: KIM.id, role: 'admin' }), helfer = person({ id: KIM.id })
  const ein = (x: object = {}) => S.eintragen({ body: {}, ziel, zielName: JONAS.name, bisher: null, person: chef, zugang: FUEHRUNG, jetzt: JETZT, ...x })
  it('anfragen gibt noch keinen Zugang', () => {
    const p = S.anfragen(person(), null)
    expect(p.ok && [p.setzen.status, p.setzen.bestaetigt_als]).toEqual(['angefragt', ''])
    expect(zugang({ eintraege: [eintrag({ ...(p.ok ? p.setzen : {}) })] }).arbeiten).toBe(false)
    expect([S.anfragen(person(), eintrag()), S.anfragen(person(), eintrag({ status: 'angefragt' })), S.anfragen(person(), eintrag({ status: 'entzogen' })), S.anfragen(person(), eintrag({ status: 'ausgetragen' })), S.anfragen(null, null)].map(grund)).toEqual(['schon', 'schon', 'entzogen', 'ok', 'konto'])
  })
  it('bestätigen schreibt fest, als was; das Ergebnis gibt Zugang', () => {
    const als = (x: object) => { const p = ein(x); return p.ok ? p.setzen.bestaetigt_als : grund(p) }
    expect([als({}), als({ person: admin, zugang: zugang({ person: admin }) }), als({ person: helfer, zugang: LEITER }), als({ person: helfer, zugang: IM_DIENST }), als({ person: null })]).toEqual(['fuehrung', 'admin', 'leitung', 'recht', 'recht'])
    const p = ein()
    expect(S.zugangVon(lage({ person: ziel, eintraege: [{ id: 'x', organization_id: ORG, einsatz_id: EINSATZ, ...(p.ok ? p.setzen : {}) } as ListenEintrag] })).arbeiten).toBe(true)
  })
  it('zur Leitung der Stelle ernennen nur Führung oder Leitung', () => {
    expect([ein({ body: { rolle: 'leitung' } }), ein({ body: { rolle: 'leitung' }, person: helfer, zugang: LEITER }), ein({ body: { rolle: 'chef' } })].map(grund)).toEqual(['ok', 'rolle_recht', 'rolle'])
  })
  it('kein fremdes, gesperrtes oder schon eingetragenes Konto; Vorausplanung begrenzt', () => {
    expect([ein({ ziel: null }), ein({ ziel: S.personAus(konto({ id: JONAS.id, organization_id: ANDERE }), JETZT) }), ein({ bisher: eintrag() }), ein({ bisher: eintrag({ status: 'angefragt' }) })].map(grund)).toEqual(['ziel', 'ziel', 'schon', 'ok'])
    expect([ein({ body: { wirksam_ab: pb(JETZT + 60 * TAG) } }), ein({ body: { wirksam_ab: pb(JETZT + 60 * TAG + 1000) } }), ein({ body: { wirksam_ab: 'x' } })].map(grund)).toEqual(['ok', 'wirksam_ab', 'wirksam_ab'])
    expect([ein({ bisher: eintrag({ status: 'entzogen' }) }), ein({ bisher: eintrag({ status: 'entzogen' }), person: helfer, zugang: LEITER })].map(grund)).toEqual(['ok', 'entzogen'])
  })
  const aus = (x: object = {}) => {
    const e = eintrag()
    return S.austragen({ eintrag: e, art: 'normal', liste: [e], faelle: [], stelleOffen: true, person: person(), zugang: IM_DIENST, jetzt: JETZT, ...x })
  }
  it('austragen: selbst, erst nach der Übergabe der Anwesenden', () => {
    expect(grund(aus())).toBe('ok')
    expect(aus({ faelle: [fall({ zustaendig: LENA.id, nummer: 12 })] })).toMatchObject({ ok: false, grund: 'uebergabe', fehler: 'Zuerst übergeben: Nr. 12.' })
    expect(grund(aus({ faelle: [fall({ zustaendig: LENA.id, stand: 'beendet' })] }))).toBe('ok')
    expect([aus({ person: helfer }), aus({ person: helfer, zugang: LEITER }), aus({ person: null })].map(grund)).toEqual(['recht', 'ok', 'konto'])
  })
  it('die letzte Leitung der offenen Stelle nur mit Nachfolge', () => {
    const e = eintrag({ rolle: 'leitung' }), zweite = eintrag({ rolle: 'leitung', user_id: JONAS.id })
    const f = (x: object) => grund(aus({ eintrag: e, liste: [e], ...x }))
    expect([f({}), f({ liste: [e, zweite] }), f({ stelleOffen: false }), f({ liste: [e, { ...zweite, wirksam_ab: pb(JETZT + 1000) }] }), f({ liste: [e, { ...zweite, bestaetigt_als: 'leitung' }] }), f({ person: helfer, zugang: LEITER, liste: [e, zweite] })])
      .toEqual(['letzte_leitung', 'ok', 'ok', 'letzte_leitung', 'letzte_leitung', 'rolle_recht'])
  })
  it('entziehen wirkt sofort und nennt die Fälle ohne Zuständigen', () => {
    const f = fall({ zustaendig: LENA.id })
    expect(aus({ art: 'entzogen', person: chef, zugang: FUEHRUNG, faelle: [f] })).toEqual({ ok: true, setzen: { eintrag: { status: 'entzogen', ausgetragen_am: pb(JETZT) }, ohneZustaendig: [f.id] } })
    expect([aus({ art: 'entzogen', person: helfer, zugang: LEITER }), aus({ art: 'entzogen' })].map(grund)).toEqual(['recht', 'recht'])
    // Auch nachträglich, um den Nachlauf zu beenden
    expect(grund(aus({ art: 'entzogen', person: chef, zugang: FUEHRUNG, eintrag: eintrag({ status: 'ausgetragen', ausgetragen_am: pb(VON) }) }))).toBe('ok')
  })
  it('Rolle ändern', () => {
    const e = eintrag({ rolle: 'leitung' })
    const f = (rolle: string, x: object = {}) => grund(S.rolleAendern({ eintrag: e, rolle, liste: [e], stelleOffen: true, person: chef, zugang: FUEHRUNG, jetzt: JETZT, ...x }))
    expect([f('helfer'), f('helfer', { stelleOffen: false }), f('leitung'), f('leitung', { eintrag: eintrag() }), f('leitung', { eintrag: eintrag(), person: helfer, zugang: LEITER })]).toEqual(['letzte_leitung', 'ok', 'schon', 'ok', 'rolle_recht'])
  })
  it('ablehnen nur eine Anfrage', () => {
    expect([S.ablehnen(eintrag({ status: 'angefragt' }), chef, FUEHRUNG), S.ablehnen(eintrag(), chef, FUEHRUNG), S.ablehnen(eintrag({ status: 'angefragt' }), helfer, IM_DIENST)].map(grund)).toEqual(['ok', 'status', 'recht'])
  })
})

describe('Aufnehmen', () => {
  const auf = (body: object = {}, faelle: SanFall[] = [], jetzt = JETZT) => S.aufnehmen({ body: body as Record<string, unknown>, stelle: stelle(), faelle, wer: LENA, jetzt })
  const f = (body: object = {}, faelle: SanFall[] = []) => { const p = auf(body, faelle); if (p.ok === false) throw new Error(p.grund); return p.setzen.fall }
  it('Pflicht ist nur der Tipp', () => {
    expect(f()).toMatchObject({ nummer: 1, stand: 'wartet', stufe: '', platz_id: '', erfasst_am: pb(JETZT), ankunft_angegeben: '', letzte_sichtung_am: '', initialen: '', unbekannt: false })
  })
  it('Nummern werden nie neu vergeben und zählen im ganzen Einsatz, damit sie beim Wechsel der Stelle bleiben', () => {
    expect(f({}, [fall({ nummer: 4, stand: 'storniert' }), fall({ nummer: 9, stelle_id: id('andere') })]).nummer).toBe(10)
  })
  it('keine Stufe ohne Eingabe, auch nicht bei schwerer Beschwerde; Unbekanntes wird abgelehnt', () => {
    expect(f({ beschwerde: 'Bewusstlos, keine Atmung', alter_wert: '80' }).stufe).toBe('')
    expect(grund(auf({ stufe: 'schwarz' }))).toBe('stufe')
    expect(f({ stufe: 'rot' })).toMatchObject({ stufe: 'rot', eingeschaetzt_am: pb(JETZT), letzte_sichtung_am: pb(JETZT), stand: 'wartet' })
  })
  it('Initialen aus dem Namen, sonst von Hand; Name schlägt „unbekannt“', () => {
    expect(f({ vorname: 'erika', name: 'mustermann', initialen: 'XY', unbekannt: true })).toMatchObject({ initialen: 'E. M.', unbekannt: false })
    expect(f({ initialen: 'öß.z' }).initialen).toBe('Ö. ß. Z.')
    expect(f({ unbekannt: true })).toMatchObject({ unbekannt: true, initialen: '' })
  })
  it('Alter in Jahren oder Monaten', () => {
    expect(f({ alter_wert: 8, alter_einheit: 'monate' })).toMatchObject({ alter_wert: '8', alter_einheit: 'monate' })
    expect(f({ alter_wert: '034' })).toMatchObject({ alter_wert: '34', alter_einheit: 'jahre' })
    expect(f({ alter_einheit: 'monate', alter_geschaetzt: true })).toMatchObject({ alter_wert: '', alter_einheit: '', alter_geschaetzt: false })
    expect([auf({ alter_wert: 131 }), auf({ alter_wert: 37, alter_einheit: 'monate' }), auf({ alter_wert: '3,5' }), auf({ alter_wert: 3, alter_einheit: 'tage' })].map(grund)).toEqual(['alter_wert', 'alter_wert', 'alter_wert', 'alter_einheit'])
  })
  it('„Ankunft um“ höchstens 3 h zurück, nie in der Zukunft', () => {
    expect(f({ ankunft_angegeben: pb(JETZT - 3 * STUNDE) }).ankunft_angegeben).toBe(pb(JETZT - 3 * STUNDE))
    expect(f({ ankunft_angegeben: pb(JETZT + MINUTE) }).ankunft_angegeben).toBe(pb(JETZT))
    expect([auf({ ankunft_angegeben: pb(JETZT - 3 * STUNDE - 1000) }), auf({ ankunft_angegeben: pb(JETZT + 3 * MINUTE) }), auf({ ankunft_angegeben: '14:30' })].map(grund)).toEqual(['ankunft', 'ankunft', 'ankunft'])
  })
  it('ohne Netz erfasst: die Wartezeit beginnt am Gerät; höchstens 24 h', () => {
    const am = JETZT - 5 * STUNDE
    expect(f({ am: pb(am), stufe: 'gelb' })).toMatchObject({ erfasst_am: pb(JETZT), ankunft_angegeben: pb(am), eingeschaetzt_am: pb(am) })
    expect(S.wartezeit(f({ am: pb(am) }), JETZT)).toBe(300)
    expect([auf({ am: pb(JETZT - 24 * STUNDE - 1000) }), auf({ am: pb(JETZT + STUNDE) })].map(grund)).toEqual(['am_alt', 'am_zukunft'])
    const p = auf({ am: pb(am) })
    expect(p.ok && p.setzen.verlauf).toMatchObject({ am: pb(am), nachgetragen: true })
  })
  it('belegter Platz und zu langer Text', () => {
    expect(grund(auf({ platz_id: PLAETZE[0].id }, [fall({ platz_id: PLAETZE[0].id })]))).toBe('platz_belegt')
    expect([auf({ beschwerde: 'x'.repeat(121) }), auf({ name: 'x'.repeat(101) }), auf({ kennzeichen: 'x'.repeat(21) })].map(grund)).toEqual(['beschwerde', 'name', 'kennzeichen'])
  })
})

describe('Am Fall', () => {
  const wert = <X,>(p: { ok: true; setzen: X } | { ok: false; grund: string }): X => { if (p.ok === false) throw new Error((p as { grund: string }).grund); return (p as { setzen: X }).setzen }
  const nach = (f: SanFall, p: Parameters<typeof wert<S.Schritt>>[0]): SanFall => ({ ...f, ...wert(p).fall })
  it('einschätzen: gewählte Stufe, Verlauf mit Wort vor Farbe', () => {
    const f = fall({ stufe: 'gelb', eingeschaetzt_am: pb(JETZT - STUNDE), letzte_sichtung_am: pb(JETZT - STUNDE) })
    const s = wert(S.einschaetzen(f, { stufe: 'orange' }, LENA, JETZT))
    expect(s.fall).toEqual({ stufe: 'orange', eingeschaetzt_am: pb(JETZT), letzte_sichtung_am: pb(JETZT), letzte_sichtung_von: '', sichtung_davor: '' })
    expect(s.verlauf).toMatchObject({ art: 'einschaetzung', von: 'Dringend · gelb', nach: 'Sehr dringend · orange', person_name: 'Lena Berger' })
    expect(grund(S.einschaetzen(f, {}, LENA, JETZT))).toBe('stufe')
    expect(grund(S.einschaetzen(f, { stufe: 'gelb' }, LENA, JETZT))).toBe('ok')
  })
  it('nachgetragen: kommt in den Verlauf, ändert aber keinen neueren Stand', () => {
    const f = fall({ stufe: 'rot', eingeschaetzt_am: pb(JETZT - 10 * MINUTE), letzte_sichtung_am: pb(JETZT - 5 * MINUTE) })
    const s = wert(S.einschaetzen(f, { stufe: 'blau', am: pb(JETZT - 20 * MINUTE) }, LENA, JETZT))
    expect(s.fall).toEqual({})
    expect(s.verlauf).toMatchObject({ nach: 'Nicht dringend · blau', nachgetragen: true, am: pb(JETZT - 20 * MINUTE) })
    expect(s.verlauf.von).toBeUndefined()
    // Zwischen Einschätzung und Nachsehen: neue Stufe ja, letzte Sichtung bleibt
    expect(wert(S.einschaetzen(f, { stufe: 'blau', am: pb(JETZT - 7 * MINUTE) }, LENA, JETZT)).fall).toEqual({ stufe: 'blau', eingeschaetzt_am: pb(JETZT - 7 * MINUTE) })
    expect(wert(S.nachgesehen(f, { am: pb(JETZT - 7 * MINUTE) }, LENA, JETZT)).fall).toEqual({})
    // Der Patient ist inzwischen fort: nur Verlauf
    expect(wert(S.einschaetzen({ ...f, stand: 'beendet' }, { stufe: 'blau', am: pb(JETZT - 7 * MINUTE) }, LENA, JETZT)).fall).toEqual({})
  })
  it('nachgesehen und zurücknehmen', () => {
    const f = fall({ stufe: 'gelb', letzte_sichtung_am: pb(JETZT - 40 * MINUTE) })
    const g = nach(f, S.nachgesehen(f, {}, LENA, JETZT))
    expect(S.erinnerung(g, W, JETZT).istFaellig).toBe(false)
    expect([S.nachgesehenZurueck(g, JONAS, JETZT), S.nachgesehenZurueck(g, LENA, JETZT + 10 * MINUTE + 1000), S.nachgesehenZurueck(f, LENA, JETZT)].map(grund)).toEqual(['fremd', 'zu_spaet', 'nichts'])
    const h = nach(g, S.nachgesehenZurueck(g, LENA, JETZT + MINUTE))
    expect(h.letzte_sichtung_am).toBe(f.letzte_sichtung_am)
    expect(grund(S.nachgesehenZurueck(h, LENA, JETZT + MINUTE))).toBe('nichts')
    // Nach einer neuen Einschätzung gibt es nichts mehr zurückzunehmen
    expect(grund(S.nachgesehenZurueck(nach(g, S.einschaetzen(g, { stufe: 'rot' }, KIM, JETZT)), LENA, JETZT))).toBe('nichts')
  })
  it('wer wartet und nicht eingeschätzt ist, braucht zuerst eine Stufe', () => {
    expect((['wartet', 'transport', 'behandlung', 'beobachtung'] as Stand[]).map(stand => grund(S.nachgesehen(fall({ stand }), {}, LENA, JETZT)))).toEqual(['erst_einschaetzen', 'erst_einschaetzen', 'ok', 'ok'])
  })
  it('Stand: Wartezeit endet mit der Behandlung und läuft nach „wartet“ wieder ab der Ankunft', () => {
    const f = fall({ stufe: 'gelb' })
    const b = nach(f, S.standAendern(f, 'behandlung', LENA, JETZT))
    expect(b.behandlung_ab).toBe(pb(JETZT))
    expect(nach(b, S.standAendern(b, 'beobachtung', LENA, JETZT + STUNDE)).behandlung_ab).toBe(pb(JETZT))
    expect(S.wartezeit(nach(b, S.standAendern(b, 'wartet', LENA, JETZT + STUNDE)), JETZT + STUNDE)).toBe(90)
    expect(nach(f, S.standAendern(f, 'transport', LENA, JETZT)).behandlung_ab).toBeUndefined()
    expect([S.standAendern(f, 'wartet', LENA, JETZT), S.standAendern(f, 'beendet', LENA, JETZT), S.standAendern(f, 'storniert', LENA, JETZT), S.standAendern(f, 'x', LENA, JETZT)].map(grund)).toEqual(['gleich', 'stand', 'stand', 'stand'])
  })
  it('verlegen', () => {
    const f = fall({ platz_id: PLAETZE[0].id })
    expect(wert(S.verlegen(f, PLAETZE[2].id, PLAETZE, [f], LENA, JETZT)).verlauf).toMatchObject({ von: 'Liege 1', nach: 'Stuhl 1' })
    expect(wert(S.verlegen(f, '', PLAETZE, [f], LENA, JETZT))).toMatchObject({ fall: { platz_id: '' }, verlauf: { nach: 'ohne Platz' } })
    expect([S.verlegen(f, PLAETZE[0].id, PLAETZE, [f], LENA, JETZT), S.verlegen(f, PLAETZE[2].id, PLAETZE, [f, fall({ platz_id: PLAETZE[2].id })], LENA, JETZT)].map(grund)).toEqual(['gleich', 'platz_belegt'])
  })
  it('Zuständigkeit und „ich schließe ab“', () => {
    const f = fall()
    expect(wert(S.zustaendigSetzen(f, JONAS, LENA, JETZT))).toMatchObject({ fall: { zustaendig: JONAS.id, zustaendig_name: 'Jonas Weber' }, verlauf: { von: 'niemand', nach: 'Jonas Weber' } })
    const arzt = zugang({ person: person({ permissions: { patienten: true } }), eintraege: [] })
    expect([S.abschlussUebernehmen(f, IM_DIENST, LENA, JETZT), S.abschlussUebernehmen(f, arzt, LENA, JETZT), S.abschlussUebernehmen(f, FUEHRUNG, LENA, JETZT)].map(grund)).toEqual(['ok', 'ok', 'recht'])
  })
  it('Angaben ändern: der Verlauf nennt nur die Felder, nie die Werte', () => {
    const f = fall({ name: 'Mustermann', vorname: 'Max', initialen: 'M. M.' })
    const s = wert(S.angabenAendern(f, { vorname: 'Erika', alter_wert: '34', alter_geschaetzt: true }, LENA, JETZT))
    expect(s.fall).toEqual({ vorname: 'Erika', initialen: 'E. M.', alter_wert: '34', alter_einheit: 'jahre', alter_geschaetzt: true })
    expect(s.verlauf.text).toBe('Vorname, Initialen, Alter')
    expect(JSON.stringify(s.verlauf)).not.toMatch(/Erika|Mustermann|34/)
    expect(grund(S.angabenAendern(f, { vorname: ' Max ' }, LENA, JETZT))).toBe('gleich')
    // Ohne Netz eingetippt: Im Verlauf steht die Uhrzeit von damals
    expect(wert(S.angabenAendern(f, { beschwerde: 'Sturz', am: pb(JETZT - 20 * MINUTE) }, LENA, JETZT)).verlauf).toMatchObject({ am: pb(JETZT - 20 * MINUTE), nachgetragen: true })
    // Name gelöscht: auch die Initialen daraus
    expect(wert(S.angabenAendern(f, { name: '', vorname: '' }, LENA, JETZT)).fall).toEqual({ name: '', vorname: '', initialen: '' })
    expect(grund(S.angabenAendern(fall({ initialen: 'A. B.' }), { beschwerde: 'Schnittwunde' }, LENA, JETZT))).toBe('ok')
    expect(wert(S.angabenAendern(fall({ initialen: 'A. B.' }), { beschwerde: 'Schnittwunde' }, LENA, JETZT)).fall).toEqual({ beschwerde: 'Schnittwunde' })
  })
  it('Ankunft berichtigen: 3 h vor der Aufnahme, nicht Schritt für Schritt weiter', () => {
    let f = fall({ erfasst_am: pb(JETZT) })
    f = nach(f, S.angabenAendern(f, { ankunft_angegeben: pb(JETZT - 3 * STUNDE) }, LENA, JETZT))
    expect(grund(S.angabenAendern(f, { ankunft_angegeben: pb(JETZT - 3 * STUNDE - MINUTE) }, LENA, JETZT))).toBe('ankunft')
    expect(grund(S.angabenAendern(f, { ankunft_angegeben: '' }, LENA, JETZT))).toBe('ok')
  })
  it('beenden mit Verbleib', () => {
    const f = fall({ platz_id: PLAETZE[0].id, stand: 'behandlung' })
    const g = nach(f, S.beenden(f, { verbleib: 'entlassen' }, LENA, JETZT))
    expect(g).toMatchObject({ stand: 'beendet', stand_davor: 'behandlung', beendet_am: pb(JETZT), verbleib: 'entlassen' })
    expect(S.belegtVon(PLAETZE[0].id, [g])).toEqual([])
    expect([S.beenden(f, {}, LENA, JETZT), S.beenden(g, { verbleib: 'entlassen' }, LENA, JETZT), S.beenden(f, { verbleib: 'abgelehnt' }, LENA, JETZT), S.beenden(f, { verbleib: 'verstorben' }, LENA, JETZT), S.beenden(f, { verbleib: 'sorgeberechtigte' }, LENA, JETZT)].map(grund))
      .toEqual(['verbleib', 'nicht_da', 'verbleib_text', 'verbleib_text', 'verbleib_an'])
  })
  it('unter 18: an wen? Bei unbekanntem Alter keine Pflicht', () => {
    const b = (alter: Partial<SanFall>, body: object = {}) => grund(S.beenden(fall(alter), { verbleib: 'entlassen', ...body }, LENA, JETZT))
    expect([b({ alter_wert: '17', alter_einheit: 'jahre' }), b({ alter_wert: '18', alter_einheit: 'jahre' }), b({ alter_wert: '30', alter_einheit: 'monate' }), b({}), b({ alter_wert: '17', alter_einheit: 'jahre' }, { verbleib_an: 'Mutter' })]).toEqual(['verbleib_an', 'ok', 'verbleib_an', 'ok', 'ok'])
    expect(grund(S.beenden(fall({ alter_wert: '9', alter_einheit: 'jahre' }), { verbleib: 'rettungsdienst' }, LENA, JETZT))).toBe('ok')
  })
  it('Beenden zurücknehmen; ein inzwischen belegter Platz fällt weg', () => {
    const f = fall({ platz_id: PLAETZE[0].id, stand: 'behandlung' }), g = nach(f, S.beenden(f, { verbleib: 'entlassen' }, LENA, JETZT))
    expect(nach(g, S.beendenZurueck(g, PLAETZE, [g], LENA, JETZT))).toMatchObject({ stand: 'behandlung', platz_id: PLAETZE[0].id, verbleib: '', beendet_am: '' })
    expect(nach(g, S.beendenZurueck(g, PLAETZE, [g, fall({ platz_id: PLAETZE[0].id })], LENA, JETZT)).platz_id).toBe('')
    expect([S.beendenZurueck(f, PLAETZE, [], LENA, JETZT), S.beendenZurueck({ ...g, ueberfuehrt_am: pb(JETZT) }, PLAETZE, [], LENA, JETZT)].map(grund)).toEqual(['nicht_beendet', 'abgeschlossen'])
  })
  it('Storno: leer die Leitung der Stelle, mit Doku nur Leitung und ärztliche Leitung', () => {
    const arzt = zugang({ person: person({ permissions: { patienten: true } }), eintraege: [] })
    const f = (leer: boolean, z: S.Zugang, g = 'doppelt angelegt') => grund(S.stornieren(fall(), g, leer, z, LENA, JETZT))
    expect([f(true, LEITER), f(false, LEITER), f(false, arzt), f(true, IM_DIENST), f(true, LEITER, ' ')]).toEqual(['ok', 'doku', 'ok', 'recht', 'grund'])
  })
  it('storniert oder abgeschlossen: nichts geht mehr', () => {
    for (const x of [{ stand: 'storniert' as Stand }, { stand: 'beendet' as Stand, ueberfuehrt_am: pb(JETZT) }]) {
      const f = fall(x), g = x.stand === 'storniert' ? 'storniert' : 'abgeschlossen'
      const alle = [S.einschaetzen(f, { stufe: 'rot' }, LENA, JETZT), S.nachgesehen(f, {}, LENA, JETZT), S.nachgesehenZurueck(f, LENA, JETZT), S.standAendern(f, 'behandlung', LENA, JETZT), S.verlegen(f, '', [], [], LENA, JETZT), S.zustaendigSetzen(f, JONAS, LENA, JETZT),
        S.abschlussUebernehmen(f, IM_DIENST, LENA, JETZT), S.angabenAendern(f, { name: 'X' }, LENA, JETZT), S.beenden(f, { verbleib: 'entlassen' }, LENA, JETZT), S.beendenZurueck(f, [], [], LENA, JETZT), S.stornieren(f, 'x', true, LEITER, LENA, JETZT), S.abschlussPruefen(f, IM_DIENST, LENA.id)]
      expect(new Set(alle.map(grund))).toEqual(new Set([g]))
    }
  })
  it('abschließen erst nach dem Verbleib', () => {
    expect([S.abschlussPruefen(fall(), IM_DIENST, LENA.id), S.abschlussPruefen(fall({ stand: 'beendet' }), IM_DIENST, LENA.id), S.abschlussPruefen(fall({ stand: 'beendet' }), FUEHRUNG, LENA.id)].map(grund)).toEqual(['verbleib', 'ok', 'recht'])
  })
})

describe('Anzeige', () => {
  it('Dauern immer mit Einheit', () => {
    expect([0, 42, 59.9, 60, 72, 120, 1505, null, -3].map(S.dauerText)).toEqual(['0 min', '42 min', '59 min', '1 h', '1 h 12 min', '2 h', '25 h 5 min', '', '0 min'])
  })
  it('Alter: Monate nie als Jahre', () => {
    expect([S.alterText({ alter_wert: '34', alter_einheit: 'jahre' }), S.alterText({ alter_wert: '8', alter_einheit: 'monate' }), S.alterText({ alter_wert: '40', alter_einheit: 'jahre', alter_geschaetzt: true }), S.alterText({}), S.alterText({ alter_wert: 'alt' })]).toEqual(['34 J.', '8 Mon.', 'ca. 40 J.', '', ''])
  })
  it('Initialen', () => {
    expect([S.initialenAus('Lena', 'Berger'), S.initialenAus('', 'berger'), S.initialenAus('Özlem', "d'Angelo"), S.initialenAus(' ', '-'), S.initialenAus('Юлия', 'Ω'), S.initialenAus('1a', '„Q“')]).toEqual(['L. B.', 'B.', 'Ö. D.', '', 'Ю. Ω.', 'A. Q.'])
    expect([S.initialenSauber('l.b'), S.initialenSauber('L B'), S.initialenSauber('abcdef'), S.initialenSauber(null)]).toEqual(['L. B.', 'L. B.', 'A. B. C. D.', ''])
  })
  it('„Jetzt fällig“ als Text', () => {
    const f = (min: number, x: Partial<SanFall>) => S.faelligTexte(fall({ erfasst_am: pb(JETZT - min * MINUTE), ...x }), W, JETZT)
    expect(f(45, { stufe: 'gelb', letzte_sichtung_am: pb(JETZT) })).toEqual(['Ziel 41 min, wartet 45 min'])
    expect(f(12, {})).toEqual(['Ersteinschätzung fällig, Ankunft vor 12 min'])
    expect(f(90, { stand: 'behandlung', behandlung_ab: pb(JETZT - STUNDE), stufe: 'rot', letzte_sichtung_am: pb(JETZT - 64 * MINUTE) })).toEqual(['Letzte Kontrolle vor 1 h 4 min, Intervall 23 min'])
    expect(f(5, { stufe: 'gelb' })).toEqual([])
    expect(f(500, { stand: 'beendet' })).toEqual([])
    expect(f(0, { erfasst_am: '', stufe: 'gelb' })).toEqual(['Zeit nicht lesbar, bitte kontrollieren'])
  })
  it('gleiche Initialen fallen auf, gezählt nur Anwesende', () => {
    const a = fall({ initialen: 'L. M.' }), b = fall({ initialen: 'L. M.' }), c = fall({ initialen: 'L. M.', stand: 'beendet' })
    expect(S.tafel(stelle(), [a, b, c], W, JETZT).nichtEingeschaetzt.map(z => z.gleich)).toEqual(['2 × L. M.', '2 × L. M.'])
    expect(S.tafel(stelle(), [a, c], W, JETZT).nichtEingeschaetzt[0].gleich).toBe('')
  })
  it('Wartebereich nach gesetzter Stufe, dann Wartezeit; nicht Eingeschätzte in eigener Gruppe', () => {
    const f = (stufe: Stufe, min: number) => fall({ stufe, erfasst_am: pb(JETZT - min * MINUTE) })
    const [a, b, c, d, e] = [f('blau', 300), f('gelb', 5), f('gelb', 9), f('', 1), f('rot', 0)]
    const t = S.tafel(stelle(), [a, b, c, d, e], W, JETZT)
    expect(t.wartebereich.map(z => z.id)).toEqual([e.id, c.id, b.id, a.id])
    expect(t.nichtEingeschaetzt.map(z => z.id)).toEqual([d.id])
  })
  it('Name nur nach dem Antippen, ohne Geburtsdatum', () => {
    expect([S.nameFuerBildschirm({ vorname: 'Erika', name: 'Mustermann', beschwerde: 'x' }), S.nameFuerBildschirm({ unbekannt: true }), S.nameFuerBildschirm({})]).toEqual(['Erika Mustermann', 'Name unbekannt', 'Kein Name eingetragen'])
  })
})

describe('Tafel mit 400 zufälligen Lagen', () => {
  let s = 20271206
  const zufall = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
  const aus = <X,>(l: readonly X[]): X => l[Math.floor(zufall() * l.length)]
  const PLATZ = ['', ...PLAETZE.map(p => p.id), id('weg')]
  const lagen = Array.from({ length: 400 }, () => Array.from({ length: Math.floor(zufall() * 14) }, () => fall({
    stand: aus(STAENDE), stufe: aus(STUFEN), platz_id: aus(PLATZ), vorname: 'Geheimvorname', name: 'Geheimname', initialen: aus(['', 'G. G.', 'L. M.']), beschwerde: aus(['', 'Sturz']),
    alter_wert: aus(['', '3', '80']), alter_einheit: 'jahre', erfasst_am: aus([pb(JETZT - Math.floor(zufall() * 300) * MINUTE), '']), verbleib_an: 'Geheimkontakt', verbleib_text: 'Geheimtext', storno_grund: 'Geheimgrund',
    letzte_sichtung_am: aus(['', pb(JETZT - Math.floor(zufall() * 90) * MINUTE)]), ueberfuehrt_am: aus(['', '', pb(JETZT)]), stelle_id: aus([STELLE, STELLE, STELLE, id('andere')]),
    los_am: aus(['', pb(JETZT - Math.floor(zufall() * 60) * MINUTE)]), ort: 'Bühne 2', ort_genau: 'Geheimort', trupp: [{ id: KIM.id, name: 'Kim Geheimnachname' }], halt_platz_id: aus(PLATZ),
  })))
  const alleIds = (t: S.Tafel) => new Set([...t.nichtEingeschaetzt, ...t.wartebereich, ...t.ohnePlatz, ...t.bereiche.flatMap(b => b.plaetze.flatMap(p => p.faelle))].map(z => z.id))
  it('jeder Anwesende der Stelle steht auf der Tafel, sonst niemand', () => {
    for (const l of lagen) {
      const t = S.tafel(stelle(), l, W, JETZT), da = l.filter(f => f.stelle_id === STELLE && S.istAnwesend(f))
      expect([...alleIds(t)].sort()).toEqual(da.map(f => f.id).sort())
      expect(t.zahlen.anwesend).toBe(da.length)
      expect(t.jetztFaellig.every(z => da.some(f => f.id === z.id))).toBe(true)
      expect(t.protokollOffen.map(z => z.id)).toEqual(l.filter(f => f.stelle_id === STELLE && f.stand === 'beendet' && !f.ueberfuehrt_am).map(f => f.id))
      expect(t.zahlen.frei + t.zahlen.gehalten).toBe(PLAETZE.filter(p => !p.gesperrt && !da.some(f => f.platz_id === p.id)).length)
      const weg = l.filter(f => f.stelle_id === STELLE && S.istDraussen(f))
      expect(t.draussen.map(z => z.id).sort()).toEqual(weg.map(f => f.id).sort())
      expect(t.zahlen.draussen).toBe(weg.length)
      expect(t.draussen.every(z => z.faellig.length === 0 && z.wartet === '' && z.weg !== null)).toBe(true)
    }
  })
  it('nie ein Name, ein Verbleib oder ein Grund auf der Tafel', () => {
    for (const l of lagen) expect(JSON.stringify(S.tafel(stelle(), l, W, JETZT))).not.toMatch(/Geheim/)
  })
  it('Beschwerde, Alter und Name ändern weder Reihenfolge noch Fälligkeit', () => {
    const kern = (t: S.Tafel) => [t.jetztFaellig, t.nichtEingeschaetzt, t.wartebereich, t.ohnePlatz, t.protokollOffen].map(x => x.map(z => [z.id, z.faellig, z.stufe]))
    for (const l of lagen) {
      const m = l.map(f => ({ ...f, beschwerde: 'Atemnot, SpO2 70', alter_wert: '99', name: 'Anders', initialen: 'Z. Z.' }))
      expect(kern(S.tafel(stelle(), m, W, JETZT))).toEqual(kern(S.tafel(stelle(), l, W, JETZT)))
    }
  })
  it('die Reihenfolge hängt nicht davon ab, wie der Server die Fälle liefert', () => {
    for (const l of lagen.slice(0, 100)) expect(S.tafel(stelle(), l.slice().reverse(), W, JETZT).wartebereich).toEqual(S.tafel(stelle(), l, W, JETZT).wartebereich)
  })
})

describe('Ähnliche Fälle', () => {
  const f = (x: Partial<SanFall>) => fall({ initialen: 'E. M.', alter_wert: '34', alter_einheit: 'jahre', stufe: 'rot', beschwerde: 'Geheim', ...x })
  it('Initialen und passendes Alter, oder gleiches Kennzeichen; nie der Zustand', () => {
    const a = f({}), b = f({ alter_wert: '60' }), c = f({ initialen: 'X. Y.', kennzeichen: 'A-17' })
    const r = S.aehnlicheFaelle({ vorname: 'Erika', name: 'Muster', alter_wert: '35', alter_einheit: 'jahre', kennzeichen: 'a 17' }, [a, b, c], JETZT)
    expect(r.map(x => [x.id, x.gleichesKennzeichen])).toEqual([[c.id, true], [a.id, false]])
    expect(r[1]).toEqual({ id: a.id, nummer: a.nummer, kurz: 'E. M.', alter: '34 J.', um: '14:30', gleichesKennzeichen: false, draussen: false })
    expect(JSON.stringify(r)).not.toMatch(/rot|Geheim|stand/)
  })
  it('ohne Angaben kein Hinweis; storniert und zu alt zählt nicht; höchstens drei', () => {
    expect(S.aehnlicheFaelle({}, [f({ initialen: '' })], JETZT)).toEqual([])
    expect(S.aehnlicheFaelle({ initialen: 'em' }, [f({ stand: 'storniert' }), f({ erfasst_am: pb(JETZT - 25 * STUNDE) })], JETZT)).toEqual([])
    expect(S.aehnlicheFaelle({ initialen: 'em' }, [f({}), f({}), f({}), f({})], JETZT)).toHaveLength(3)
  })
  it('Alter: Monate gegen Jahre, geschätzt mit Spielraum, unbekannt passt', () => {
    expect([S.alterPasst({ alter_wert: '11', alter_einheit: 'monate' }, { alter_wert: '11', alter_einheit: 'jahre' }), S.alterPasst({ alter_wert: '40', alter_geschaetzt: true }, { alter_wert: '50' }), S.alterPasst({ alter_wert: '40' }, { alter_wert: '50' }), S.alterPasst({}, { alter_wert: '50' })]).toEqual([false, true, false, true])
  })
})

describe('Vorbelegung und leere Doku', () => {
  const f = fall({ name: 'Mustermann', vorname: 'Erika', alter_wert: '34', alter_einheit: 'jahre', alter_geschaetzt: true, beschwerde: 'Sturz', stufe: 'rot', ankunft_angegeben: pb(B('2027-06-13', 0, 20)) })
  it('nur, was dasselbe Feld ist; Tag und Uhrzeit nach deutscher Zeit', () => {
    expect(S.vorbelegungAus(f, { nummer: ' S 2027-14 ' })).toEqual({ einsatz_nr: 'S 2027-14', einsatz_datum: '2027-06-13', zeit_ankunft_patient: '00:20', name: 'Mustermann', vorname: 'Erika', alter_wert: '34', alter_einheit: 'jahre', alter_geschaetzt: true })
  })
  it('Monate werden nie zu Jahren', () => {
    const w = S.vorbelegungAus({ ...f, alter_wert: '8', alter_einheit: 'monate' }, { nummer: '' })
    expect(Object.keys(w).filter(k => /alter/.test(k))).toEqual([])
  })
  it('leer: nur Vorbelegtes, Verwaltung und leere Felder', () => {
    const v = S.vorbelegungAus(f, { nummer: 'S1' })
    expect([S.dokuLeer(v, v), S.dokuLeer({ ...v, unterschrift: 'Lena Berger', massnahmen: [], verlauf: '', x: false, y: { a: '' } }, v), S.dokuLeer(null), S.dokuLeer(''), S.dokuLeer('{}')]).toEqual([true, true, true, true, true])
    expect([S.dokuLeer({ ...v, name: 'Meier' }, v), S.dokuLeer({ ...v, hf: '80' }, v), S.dokuLeer({ ...v, unbekanntes_feld: 0 }, v), S.dokuLeer({ massnahmen: [{ id: 'm1' }] }, v), S.dokuLeer('kaputt{'), S.dokuLeer(v)]).toEqual([false, false, false, false, false, false])
  })
})

describe('Aufbewahrung', () => {
  it('Arbeitsdaten 30 Tage nach Überführung oder Storno, sonst nie', () => {
    const t = pb(JETZT - 30 * TAG)
    expect([{ ueberfuehrt_am: t }, { stand: 'storniert' as Stand, storniert_am: t }, { stand: 'beendet' as Stand, beendet_am: pb(0) }, {}].map(x => S.arbeitsdatenLoeschbar(x, JETZT + 1000))).toEqual([true, true, false, false])
    expect(S.arbeitsdatenLoeschbar({ ueberfuehrt_am: t }, JETZT)).toBe(false)
  })
  it('Nachweise ein Jahr; Unlesbares bleibt', () => {
    expect([S.nachweisLoeschbar(pb(JETZT - 366 * TAG), JETZT), S.nachweisLoeschbar(pb(JETZT - 364 * TAG), JETZT), S.nachweisLoeschbar('', JETZT)]).toEqual([true, false, false])
  })
  it('Zugriffsprotokoll: Name immer, sonst höchstens alle 10 min', () => {
    const vor = (min: number) => pb(JETZT - min * MINUTE)
    expect([S.zugriffSchreiben('name', vor(0), JETZT), S.zugriffSchreiben('fall', '', JETZT), S.zugriffSchreiben('fall', vor(9), JETZT), S.zugriffSchreiben('fall', vor(10), JETZT), S.zugriffSchreiben('fall', vor(-5), JETZT)]).toEqual([true, true, false, true, true])
  })
})

describe('Ansicht, Bildschirm, Protokoll (Server-Teil)', () => {
  const f = fall({ name: 'Mustermann', vorname: 'Erika', initialen: 'E. M.', alter_wert: '34', alter_einheit: 'jahre', stufe: 'gelb', beschwerde: 'Sturz', kennzeichen: 'A-17' })
  it('die Ansicht eines Falls nennt nie den Namen, nur dass es einen gibt', () => {
    const a = S.fallAnsicht(f, PLAETZE, [f], W, JETZT)
    expect(JSON.stringify(a)).not.toMatch(/Mustermann|Erika/)
    expect([a.hat_name, a.kurz, a.alter_wert, a.stelle_id]).toEqual([true, 'E. M.', '34', STELLE])
    expect(S.fallAnsicht(fall(), PLAETZE, [], W, JETZT).hat_name).toBe(false)
  })
  it('der Bildschirm sieht keine offenen Protokolle von Leuten, die weg sind', () => {
    const weg = fall({ stand: 'beendet', beendet_am: pb(JETZT) })
    const t = S.tafel(stelle(), [f, weg], W, JETZT)
    expect([t.protokollOffen.length, S.tafelFuerBildschirm(t).protokollOffen.length, S.tafelFuerBildschirm(t).wartebereich.length]).toEqual([1, 0, 1])
  })
  it('Code und PIN', () => {
    expect([S.codeSauber(' abcd-efgh '), S.codeSauber('ABCD-EFG'), S.codeSauber('ABCD-EFG0'), S.codeSauber(null), S.codeText('ABCDEFGH')]).toEqual(['ABCDEFGH', '', '', '', 'ABCD-EFGH'])
    expect(['1234', '12345678', '123', '12a4', 1234].map(S.pinSauber)).toEqual(['1234', '12345678', '', '', '1234'])
    const b = { id: id('bild'), organization_id: ORG, einsatz_id: EINSATZ, stelle_id: STELLE, name: 'Zelt', status: 'wartet' as const, code_bis: pb(JETZT) }
    expect([S.codeGilt(b, JETZT), S.codeGilt(b, JETZT + 1), S.codeGilt({ ...b, status: 'gekoppelt' }, JETZT), S.codeGilt({ ...b, code_bis: '' }, JETZT), S.codeGilt(null, JETZT)]).toEqual([true, false, false, false, false])
  })
  it('der Bildschirm gilt genau so lange wie der Dienst seiner Stelle', () => {
    const b = { id: id('bild'), organization_id: ORG, einsatz_id: EINSATZ, stelle_id: STELLE, name: 'Zelt', status: 'gekoppelt' as const }
    const g = (x: Partial<Parameters<typeof S.bildschirmGilt>[0]> = {}) => grund(S.bildschirmGilt({ bildschirm: b, stelle: stelle(), einsatz, modul: true, faelle: [], jetzt: JETZT, ...x }))
    expect(g()).toBe('ok')
    expect([g({ bildschirm: { ...b, status: 'getrennt' } }), g({ modul: false }), g({ stelle: stelle({ id: id('andere') }) }), g({ stelle: stelle({ organization_id: ANDERE }) }), g({ einsatz: { ...einsatz, herkunft: 'probe' } }), g({ stelle: null })]).toEqual(Array(6).fill('getrennt'))
    expect([g({ stelle: stelle({ status: 'beendet' }) }), g({ einsatz: { ...einsatz, status: 'abgeschlossen' } }), g({ jetzt: BIS + 61 * MINUTE }), g({ jetzt: BIS + 61 * MINUTE, faelle: [f] }), g({ jetzt: BIS + 13 * STUNDE, faelle: [f] })]).toEqual(['beendet', 'beendet', 'beendet', 'ok', 'beendet'])
  })
  it('Notiz: nur Verlauf, nie am Fall; leer und zu lang abgelehnt', () => {
    const n = S.notieren(f, { text: ' ruhiger\r\nschläft ' }, LENA, JETZT)
    expect(n.ok && n.setzen).toEqual({ fall: {}, verlauf: { art: 'notiz', am: pb(JETZT), person_id: LENA.id, person_name: 'Lena Berger', text: 'ruhiger\nschläft' } })
    expect([grund(S.notieren(f, { text: ' ' }, LENA, JETZT)), grund(S.notieren(f, { text: 'x'.repeat(501) }, LENA, JETZT)), grund(S.notieren({ ...f, ueberfuehrt_am: pb(JETZT) }, { text: 'x' }, LENA, JETZT))]).toEqual(['text', 'text', 'abgeschlossen'])
  })
  it('Zwischenstand der Doku: ohne Nummer, Unterschrift und Server-Schlüssel', () => {
    const r = S.dokuWertePruefen(JSON.parse('{"hf":"80","einsatz_nr":"fremd","unterschrift":"x","signature":"y","absender":{"status":"bestaetigt"},"sanitaetsdienst":{},"frist":"z","__proto__":{"a":1}}'))
    expect(r.ok && r.setzen).toEqual({ hf: '80' })
    expect([grund(S.dokuWertePruefen([])), grund(S.dokuWertePruefen('x')), grund(S.dokuWertePruefen({ a: 'x'.repeat(300001) }))]).toEqual(['werte', 'werte', 'zu_gross'])
  })
  it('ergänzt nur, was leer blieb, und mischt nie Name oder Alter aus zwei Quellen', () => {
    const v = S.vorbelegungAus(f, { nummer: 'S 1' })
    expect(S.werteErgaenzen({}, v)).toMatchObject({ name: 'Mustermann', vorname: 'Erika', alter_wert: '34', einsatz_datum: T })
    expect(S.werteErgaenzen({ name: 'Muster', gebdatum: '1990-01-01' }, v)).toEqual({ name: 'Muster', gebdatum: '1990-01-01', einsatz_datum: T, zeit_ankunft_patient: '14:30' })
  })
  it('Inhalt des Protokolls: Nummer vom Einsatz, Fassung, Unterschrift nur aus dem Abschluss', () => {
    const w = S.protokollWerte({ werte: { hf: '80', einsatz_nr: 'fremd', signature: 'alt', absender: 1 }, vorbelegt: {}, einsatzNummer: ' S  2027-14 ' })
    expect(w).toEqual({ hf: '80', einsatz_nr: 'S 2027-14', protokoll_version: 2 })
    expect(S.protokollWerte({ werte: {}, vorbelegt: {}, einsatzNummer: '1', signature: 'data:image/png;base64,AA' }).signature).toBe('data:image/png;base64,AA')
    expect([grund(S.signaturPruefen('')), grund(S.signaturPruefen('data:image/png;base64,AA')), grund(S.signaturPruefen('javascript:1')), grund(S.signaturPruefen('data:text/html,x'))]).toEqual(['ok', 'ok', 'signatur', 'signatur'])
    expect([S.protokollTitel({ vorname: 'Erika', name: 'Mustermann' }, 4), S.protokollTitel({ einsatz_nr: 'S 1' }, 4), S.protokollTitel({}, 4)]).toEqual(['Patientendoku: Erika Mustermann', 'Patientendoku: Einsatz S 1, Nr. 4', 'Patientendoku: Nr. 4'])
  })
  it('Server-Schlüssel: Verlauf, Schreibende, Verbleib; nie der Name des Patienten; zu lang wird vorn gekürzt', () => {
    const verlauf = [{ art: 'aufnahme', am: pb(VON), person_id: LENA.id, person_name: LENA.name, nach: 'Dringend · gelb' }, { art: 'notiz', am: pb(JETZT), person_id: KIM.id, person_name: KIM.name, text: 'ruhig' }]
    const geschrieben = S.geschriebenDazu(S.geschriebenDazu('[]', LENA, pb(VON)), KIM, pb(JETZT))
    const x = S.sanitaetSchluessel({ fall: { ...f, stand: 'beendet', verbleib: 'entlassen' }, stelle: stelle(), verlauf, geschrieben, dienst: [], abschluss: { art: 'person', am: pb(JETZT) } })
    expect(x).toMatchObject({ einsatz_id: EINSATZ, stelle: 'UHS Marktplatz', stufe_text: 'Dringend · gelb', verbleib: 'Entlassen', abschluss: 'person', geschrieben: [{ name: 'Lena Berger' }, { name: 'Kim Muster' }], schreiber: [LENA.id, KIM.id] })
    expect((x.verlauf as unknown[])[1]).toEqual({ art: 'notiz', am: pb(JETZT), wer: 'Kim Muster', text: 'ruhig' })
    expect(JSON.stringify(x)).not.toMatch(/Mustermann|Erika/)
    const lang = S.sanitaetSchluessel({ fall: f, stelle: stelle(), verlauf: Array.from({ length: 600 }, () => ({ ...verlauf[1], text: 'x'.repeat(500) })), geschrieben: [], dienst: [], abschluss: { art: 'server', am: '', ohneVerbleib: true } })
    expect(JSON.stringify(lang).length).toBeLessThan(210000)
    expect((lang.verlauf as unknown[]).length + (lang.verlauf_gekuerzt as number)).toBe(600)
    expect(lang.ohne_verbleib).toBe(true)
  })
  it('nachtragen darf, wer mitgeschrieben hat; wem der Zugang entzogen wurde, nur nach neuem Eintrag', () => {
    const g = S.geschriebenDazu(S.geschriebenDazu(null, LENA, 'a'), KIM, 'b')
    const e = (user_id: string, status: string, bestaetigt = true) => ({ user_id, status, ...(bestaetigt ? { bestaetigt_von: 'x', bestaetigt_als: 'admin' } : {}) }) as unknown as S.ListenEintrag
    expect(S.mitschreibende(g, [])).toEqual([LENA.id, KIM.id])
    expect(S.mitschreibende(g, [e(LENA.id, 'aktiv'), e(KIM.id, 'ausgetragen')])).toEqual([LENA.id, KIM.id])
    expect(S.mitschreibende(g, [e(KIM.id, 'entzogen')])).toEqual([LENA.id])
    expect(S.mitschreibende(g, [e(KIM.id, 'entzogen'), e(KIM.id, 'aktiv', false)])).toEqual([LENA.id])
    expect(S.mitschreibende(g, [e(KIM.id, 'entzogen'), e(KIM.id, 'aktiv')])).toEqual([LENA.id, KIM.id])
    expect(S.mitschreibende([{ id: '', name: 'Server', am: '' }], [])).toEqual([])
  })
  it('wer zweimal schreibt, steht einmal da, mit dem letzten Mal', () => {
    expect(S.geschriebenDazu(S.geschriebenDazu(S.geschriebenDazu(null, LENA, 'a'), KIM, 'b'), LENA, 'c')).toEqual([{ id: KIM.id, name: 'Kim Muster', am: 'b' }, { id: LENA.id, name: 'Lena Berger', am: 'c' }])
  })
})

describe('Grundsätze in den Quellen', () => {
  const ordner = new URL('../sanitaet/', import.meta.url)
  const quellen = readdirSync(ordner).filter(n => n.endsWith('.ts')).map(n => [n, readFileSync(new URL(n, ordner), 'utf8')] as const)
  it('kein Weg von Messwerten oder Formular zur Stufe, kein Netz, keine eigene Uhr, kein Zufall', () => {
    for (const [name, q] of quellen) {
      expect(q, name).not.toMatch(/from '[^']*(vitalAmpel|katalog|pocketbase|public\/doku)/)
      expect(q.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), name).not.toMatch(/Date\.now|Math\.random|new Date\(\)|fetch\(|\bIntl\b|console\./)
    }
  })
  it('jede Quelle steckt auch im Server', () => {
    const s = quellen.find(([n]) => n === 'server.ts')[1]
    expect(quellen.map(([n]) => n.replace('.ts', '')).filter(n => n !== 'server' && !s.includes(`'./${n}'`))).toEqual([])
  })
})
