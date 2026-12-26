// Was das Gerät für den Sanitätsdienst behält und nachreicht (Paket P8). Gerechnet wird in ohneNetz.ts, hier stehen
// Speicher, Uhr, Leitung und das Übertragen. Ohne React, damit sich jeder Ablauf prüfen lässt (sanitaetGeraet.test.ts).
//
// - Letzter Stand der Tafel und der Startseite: im Arbeitsspeicher, dazu verschlüsselt im Tresor (nie als Klartext), je
//   Person, höchstens 6 Stunden, ohne Namen. Lehnt der Server den Zugang ab, ist er sofort fort.
// - Wartende Einträge: je Person, höchstens 24 Stunden. Sie überstehen das Abmelden und gehen nur unter der Person raus,
//   die sie erfasst hat.
// - Übertragen wird der Reihe nach, von einem Fenster zur Zeit. Jeder Eintrag trägt seine Kennung: Kam nur die Antwort
//   nicht an, zählt die Wiederholung am Server nicht noch einmal.

import { pbZeit, zeitMs } from '../../lib/einsatzdoku/zeit'
import { aehnlicheFaelle, type Aehnlich } from '../../lib/sanitaet/aehnlich'
import type { SanFall, Wer } from '../../lib/sanitaet/typen'
import { TRESOR_SANITAET, TRESOR_STAENDE, type Speicher } from '../../lib/tresor'
import type { Antwort, Fehler, Leitung } from './api'
import type { Uebersicht } from './einrichten'
import {
  anwenden, eintragNeu, eintragPruefen, fallWeiter, fassungNachziehen, davorVon, feldStreit, nochNichtDa, nurGeaendert, offen, OHNE_NETZ, rohEinsetzen, sendung, STAND_FRIST_MS, standAmServer, stelleFuer, stummel, tafelWeiter,
  wartend, wartetAufAufnahme, zumFall, zuAlt, type Art, type Eintrag, type Kontext,
} from './ohneNetz'
import { werText, type FallAntwort, type FallVoll, type TafelAntwort } from './patient'

export type Senden = <T>(weg: 'GET' | 'POST', pfad: string, body?: Record<string, unknown>, zeitMs?: number) => Promise<Antwort<T>>
export interface GeraetOptionen {
  wer: Wer
  /** null: Dieses Gerät lässt kein Speichern zu */
  speicher: () => Speicher | null
  /** Nur dann liegt auch der Stand der Tafel auf dem Gerät */
  verschluesselt: () => boolean
  senden: Senden
  neueKennung: () => string
  jetzt?: () => number
  /** Nur ein Fenster überträgt zur Zeit (Web Locks); ohne: einfach los */
  allein?: (tun: () => Promise<void>) => Promise<void>
}

/** So lange wartet ein Schritt, der auch ohne Netz geht, auf den Server */
export const SCHRITT_MS = 8000
/** Nach einem Durchgang, bei dem etwas liegen blieb: frühestens dann wieder */
const PAUSE_MS = 10000

/** versatz: so weit ging die Uhr des Servers vor der des Geräts */
type Gemerkt<T> = { geholt: string; versatz: number; d: T }
export type Gesichert = { ok: true } | { ok: false; grund: string; text: string }
const JA: Gesichert = { ok: true }
/** Kein Stand für diesen Patienten da oder der Schritt braucht Netz */
const NUR_MIT_NETZ: Gesichert = { ok: false, grund: 'netz', text: 'Keine Verbindung. Dafür ist Netz erforderlich.' }
const SPEICHERT_NICHT: Gesichert = { ok: false, grund: 'speicher', text: 'Nicht gesichert: Dieses Gerät lässt das Speichern nicht zu. Bitte auf Papier notieren.' }

export class Geraet {
  readonly wer: Wer
  /** Zählt bei jeder Änderung hoch (useSyncExternalStore) */
  fassung = 0
  /** Die letzte Anfrage blieb ohne Antwort */
  leitungWeg = false
  /** Übertragen geht erst nach dem Anmelden wieder */
  anmelden = false
  laeuft = false
  /** So viele Einträge kamen seit dem Öffnen der Seite an */
  uebertragen = 0
  /** Eigene Protokoll-Entwürfe, die ein Mensch ansehen muss (liegend.ts) */
  protokolle: { fall_id: string; nummer: number; stand: string; text: string }[] = []
  private o: GeraetOptionen
  private versatz = 0
  private staende = new Map<string, TafelAntwort>()
  private faelle = new Map<string, FallAntwort>()
  private start: Uebersicht | null = null
  private hoerer = new Set<() => void>()
  private lauf: Promise<void> | null = null
  private pause = 0
  private text: string | null = null
  private listeAlt: Eintrag[] = []

  constructor(o: GeraetOptionen) { this.o = o; this.wer = o.wer }

  hoeren = (f: () => void) => { this.hoerer.add(f); return () => { this.hoerer.delete(f) } }
  stand = () => this.fassung
  private geaendert() { this.fassung++; this.hoerer.forEach(f => f()) }

  // ── Uhr und Leitung ───────────────────────────────────────────────────────────────

  private uhr() { return (this.o.jetzt ?? Date.now)() }
  /** Zeit des Servers, so gut das Gerät sie kennt */
  serverJetzt() { return this.uhr() + this.versatz }

  leitung: Leitung = ({ gut, jetzt, mitte }) => {
    const t = zeitMs(jetzt)
    if (t !== null) this.versatz = t - mitte
    if (gut === this.leitungWeg) { this.leitungWeg = !gut; this.geaendert() }
    if (gut && !this.laeuft && this.uhr() >= this.pause && this.wartet() > 0) void this.uebertrage()
  }

  // ── Letzter Stand ───────────────────────────────────────────────────────────────

  private standKey(was: string) { return `${TRESOR_STAENDE}${this.wer.id}_${was}` }
  private standLesen<T extends { jetzt: string }>(was: string): T | null {
    if (!this.o.verschluesselt()) return null
    const k = this.standKey(was)
    try {
      const x = JSON.parse(this.o.speicher()?.getItem(k) ?? 'null') as Gemerkt<T> | null
      if (!x?.d) return null
      const geholt = zeitMs(x.geholt)
      if (geholt === null || Math.abs(this.uhr() - geholt) > STAND_FRIST_MS) { this.o.speicher()?.removeItem(k); return null }
      // Nach einem Neustart ohne Netz: Die Uhr des Servers gilt so weiter, wie sie zuletzt stand
      if (!this.versatz && Number.isFinite(x.versatz)) this.versatz = x.versatz
      return x.d
    } catch { return null }
  }
  private standSchreiben(was: string, d: unknown) {
    if (!this.o.verschluesselt()) return
    try {
      if (d === null) this.o.speicher()?.removeItem(this.standKey(was))
      else this.o.speicher()?.setItem(this.standKey(was), JSON.stringify({ geholt: pbZeit(this.uhr()), versatz: this.versatz, d }))
    } catch { /* bleibt im Arbeitsspeicher */ }
  }

  private roh(stelleId: string): TafelAntwort | null {
    let d = this.staende.get(stelleId) ?? null
    if (!d) { d = this.standLesen<TafelAntwort>(stelleId); if (d) this.staende.set(stelleId, d) }
    const t = zeitMs(d?.jetzt)
    if (d && t !== null && this.serverJetzt() - t <= STAND_FRIST_MS) return d
    if (d) { this.staende.delete(stelleId); this.standSchreiben(stelleId, null) }
    return null
  }
  /** Frische Tafel vom Server */
  tafelMerken(stelleId: string, d: TafelAntwort) {
    this.staende.set(stelleId, d)
    this.standSchreiben(stelleId, d.geraet ? d : null)
    this.geaendert()
  }
  /** Der Server lässt diese Person hier nicht mehr hinein */
  tafelWeg(stelleId: string) {
    this.staende.delete(stelleId)
    this.standSchreiben(stelleId, null)
    this.geaendert()
  }
  /** Der Server zeigt dieser Person diesen Patienten nicht mehr */
  fallWeg(fallId: string) {
    this.faelle.delete(fallId)
    for (const [id, d] of this.staende) {
      if (!d.geraet?.faelle.some(f => f.id === fallId)) continue
      const neu = { ...d, geraet: { ...d.geraet, faelle: d.geraet.faelle.filter(f => f.id !== fallId) } }
      this.staende.set(id, neu)
      this.standSchreiben(id, neu)
    }
    this.geaendert()
  }
  startMerken(d: Uebersicht) { this.start = d; this.standSchreiben('uebersicht', d) }
  startWeg() { this.start = null; this.standSchreiben('uebersicht', null) }
  startStand(): Uebersicht | null { return this.start ?? (this.start = this.standLesen<Uebersicht>('uebersicht')) }

  /** Eine Antwort zu einem Fall: die volle (Seite des Patienten) oder nur der Fall nach einem Schritt */
  fallMerken(f: FallVoll, voll?: FallAntwort) {
    if (voll) this.faelle.set(f.id, voll)
    // Kommt er in eine andere Behandlungsstelle, steht er nur noch dort
    else if ((this.faelle.get(f.id)?.stelle.id ?? f.stelle_id) !== f.stelle_id) this.faelle.delete(f.id)
    for (const [id, x] of this.staende) {
      if (id === f.stelle_id || !x.geraet?.faelle.some(y => y.id === f.id)) continue
      const neu = { ...x, geraet: { ...x.geraet, faelle: x.geraet.faelle.filter(y => y.id !== f.id) } }
      this.staende.set(id, neu)
      this.standSchreiben(id, neu)
    }
    const d = this.roh(f.stelle_id)
    if (d?.geraet) {
      const neu = { ...d, geraet: { ...d.geraet, faelle: rohEinsetzen(d.geraet.faelle, f) } }
      this.staende.set(f.stelle_id, neu)
      this.standSchreiben(f.stelle_id, neu)
    }
    this.geaendert()
  }

  /** Die Tafel, wie sie auf diesem Gerät gerade aussieht. null: kein Stand da (oder älter als 6 Stunden). */
  tafel(stelleId: string): TafelAntwort | null {
    const d = this.roh(stelleId)
    return d && tafelWeiter(d, this.liste(), this.wer, this.serverJetzt())
  }
  private stelleVon(fallId: string): TafelAntwort | null {
    const bekannt = this.faelle.get(fallId)?.stelle.id ?? this.liste().find(e => e.fall_id === fallId)?.stelle_id
    if (bekannt) return this.roh(bekannt)
    for (const id of this.staendeIds()) { const d = this.roh(id); if (d?.geraet?.faelle.some(f => f.id === fallId)) return d }
    return null
  }
  private staendeIds(): string[] {
    const s = this.startStand()
    return [...new Set([...this.staende.keys(), ...(s?.dienste.flatMap(x => x.stellen.map(y => y.id)) ?? [])])]
  }
  fall(fallId: string): FallAntwort | null {
    return fallWeiter(fallId, this.stelleVon(fallId), this.faelle.get(fallId) ?? null, this.liste(), this.wer, this.serverJetzt())
  }

  private kontext(fallId: string): Kontext | null {
    const d = this.fall(fallId), voll = this.faelle.get(fallId)
    const f = d?.fall ?? voll?.fall, st = d?.stelle ?? voll?.stelle, ei = d?.einsatz ?? voll?.einsatz
    return f && st && ei ? { stelle_id: st.id, stelle: st.name, einsatz_id: ei.id, nummer: f.nummer, wem: werText(f), version: f.version } : null
  }

  // ── Wartende Einträge ───────────────────────────────────────────────────────────────

  private get key() { return `${TRESOR_SANITAET}${this.wer.id}` }
  liste(): Eintrag[] {
    let t: string | null = null
    try { t = this.o.speicher()?.getItem(this.key) ?? null } catch { t = null }
    if (t !== this.text) {
      this.text = t
      try { const l = JSON.parse(t ?? '[]'); this.listeAlt = Array.isArray(l) ? l.filter((e): e is Eintrag => !!e && typeof e.id === 'string' && typeof e.fall_id === 'string' && !!e.body) : [] } catch { this.listeAlt = [] }
    }
    return this.listeAlt
  }
  private schreiben(l: Eintrag[]): boolean {
    try {
      const s = this.o.speicher()
      if (!s) return false
      if (l.length) s.setItem(this.key, JSON.stringify(l)); else s.removeItem(this.key)
    } catch { return false }
    this.geaendert()
    return true
  }
  private aendere(id: string, fn: (e: Eintrag) => Eintrag | null) {
    this.schreiben(this.liste().flatMap(e => { if (e.id !== id) return [e]; const n = fn(e); return n ? [n] : [] }))
  }
  wartet() { return wartend(this.liste()).length }
  offen() { return offen(this.liste()).length }
  /** Etwas zu diesem Patienten ist noch nicht am Server */
  wartetZu(fallId: string) { return wartend(this.liste()).some(e => e.fall_id === fallId) }
  /** Die Aufnahme, solange sie noch nicht am Server ist, mit allen Angaben, die danach dazukamen */
  aufnahme(fallId: string): Eintrag | null {
    const e = this.liste().find(x => x.fall_id === fallId && x.art === 'aufnehmen' && x.lage !== 'nummer')
    if (!e) return null
    const dazu = wartend(this.liste()).filter(x => x.fall_id === fallId && x.art === 'angaben')
    return dazu.length ? { ...e, body: Object.assign({}, e.body, ...dazu.map(x => x.body)) } : e
  }
  /** Ähnliche Patienten nach dem Stand des Geräts (ohne Netz fragt niemand den Server) */
  aehnlich(stelleId: string, body: Record<string, unknown>): Aehnlich[] {
    const d = this.roh(stelleId)
    return d?.geraet ? aehnlicheFaelle(body as Partial<SanFall>, anwenden(stelleFuer(d), d.geraet.faelle, this.liste(), this.wer, this.serverJetzt()), this.serverJetzt()) : []
  }
  protokolleSetzen(l: Geraet['protokolle']) { if (JSON.stringify(l) !== JSON.stringify(this.protokolle)) { this.protokolle = l; this.geaendert() } }
  /** „Jetzt übertragen“ */
  jetzt() { this.pause = 0; void this.uebertrage() }
  /** Ein anderes Fenster hat etwas geändert */
  neuLesen() { this.geaendert() }

  /** Einen Schritt am Patienten auf dem Gerät sichern, geprüft wie am Server. */
  schrittSichern(fallId: string, name: string, vorgang: string, body: Record<string, unknown>): Gesichert {
    const bekannt = this.kontext(fallId)
    if (!OHNE_NETZ.includes(name) || !bekannt) return NUR_MIT_NETZ
    // Es gilt die Fassung, die der Mensch vor sich hatte
    const k = Number(body.version) > 0 ? { ...bekannt, version: Number(body.version) } : bekannt
    let b = body, davor: Record<string, unknown> | undefined
    if (name === 'angaben') {
      const wartendeAufnahme = this.liste().find(e => e.fall_id === fallId && e.art === 'aufnehmen' && e.lage === 'wartet' && !e.body.draussen)
      // Noch gar nicht übertragen: Dann ändert sich einfach die Aufnahme selbst
      if (wartendeAufnahme) {
        const { version: _v, vorgang: _g, am: _a, ...felder } = body
        const neu = { ...wartendeAufnahme, body: { ...wartendeAufnahme.body, ...felder } }
        return this.dazu(neu, this.liste().map(e => (e.id === neu.id ? neu : e)))
      }
      const f = this.fall(fallId)?.fall ?? this.faelle.get(fallId)?.fall
      if (!f) return NUR_MIT_NETZ
      const n = nurGeaendert(body, f)
      if (!Object.keys(n.body).length) return JA
      b = n.body; davor = n.davor
    }
    // Der Platz bei der Ankunft braucht Netz; ein freigehaltener bleibt stehen, bis ihn jemand dorthin legt
    if (name === 'angekommen') { const { platz_id: _p, ...rest } = body; b = rest }
    if (name === 'zeit-berichtigen' || name === 'ort-trupp') {
      const f = this.fall(fallId)?.fall ?? this.faelle.get(fallId)?.fall
      if (f) davor = davorVon(name, body, f)
    }
    const e = eintragNeu(name as Art, vorgang, fallId, k, b, this.serverJetzt(), davor)
    return this.dazu(e, [...this.liste().filter(x => x.id !== e.id), e])
  }
  private dazu(e: Eintrag, l: Eintrag[]): Gesichert {
    // Was der Server sicher ablehnt, gar nicht erst sichern: Jetzt steht der Mensch noch davor
    const nein = this.roh(e.stelle_id) ? eintragPruefen(e, this.roh(e.stelle_id)!, this.liste().filter(x => x.id !== e.id), this.wer, this.serverJetzt()) : null
    if (nein) return nein
    if (!this.schreiben(l)) return SPEICHERT_NICHT
    this.wemNeu(e.fall_id)
    return JA
  }
  /** Initialen und Alter in den Zeilen nachziehen */
  private wemNeu(fallId: string) {
    const wem = werText(this.fall(fallId)?.fall ?? { kurz: '', alter: '' } as FallVoll)
    if (wem && this.liste().some(e => e.fall_id === fallId && e.wem !== wem)) this.schreiben(this.liste().map(e => (e.fall_id === fallId && e.lage === 'wartet' ? { ...e, wem } : e)))
  }
  /** Eine Aufnahme sichern. gesendet: Ein Versuch ging schon raus, ohne dass eine Antwort kam. */
  aufnahmeSichern(stelleId: string, id: string, body: Record<string, unknown>, gesendet?: string): Gesichert {
    const d = this.roh(stelleId)
    if (!d) return NUR_MIT_NETZ
    const k: Kontext = { stelle_id: stelleId, stelle: d.stelle.name, einsatz_id: d.einsatz.id, nummer: 0, wem: '', version: 1 }
    const e = { ...eintragNeu('aufnehmen', id, id, k, body, this.serverJetzt()), ...(gesendet ? { gesendet } : {}) }
    return this.dazu(e, [...this.liste().filter(x => x.id !== id), e])
  }
  verwerfen(id: string) {
    const e = this.liste().find(x => x.id === id)
    // Ohne die Aufnahme hängt der Rest in der Luft
    this.schreiben(this.liste().filter(x => (e?.art === 'aufnehmen' && e.lage !== 'nummer' ? x.fall_id !== e.fall_id : x.id !== id)))
  }
  /** „Trotzdem“: ein Mensch hat den Stand am Server gesehen und will es so */
  trotzdem(id: string) { this.aendere(id, e => ({ ...e, lage: 'wartet', version: e.jetzt?.version ?? e.version, jetzt: undefined, text: undefined })); this.pause = 0; void this.uebertrage() }
  /** Einen abgelehnten Eintrag noch einmal versuchen */
  nochmal(id: string) { this.aendere(id, e => ({ ...e, lage: 'wartet', text: undefined })); this.pause = 0; void this.uebertrage() }

  // ── Übertragen ──────────────────────────────────────────────────────────────────────

  /** Alles, was wartet, der Reihe nach. Läuft schon ein Durchgang, wartet der Aufruf auf ihn. */
  uebertrage(): Promise<void> {
    if (this.lauf) return this.lauf
    const alt = this.liste().filter(e => zuAlt(e, this.serverJetzt()) && e.lage !== 'nummer' && e.lage !== 'abgelaufen').map(e => e.id)
    if (alt.length) this.schreiben(this.liste().map(e => (alt.includes(e.id) ? stummel(e) : e)))
    if (!this.wartet()) return Promise.resolve()
    this.laeuft = true
    this.geaendert()
    // Erst merken, dass es läuft, dann anfangen: Schon die erste Antwort würde sonst noch einmal starten
    this.lauf = Promise.resolve().then(() => (this.o.allein ?? (f => f()))(() => this.durchgang())).catch(() => { /* beim nächsten Mal */ }).finally(() => {
      this.lauf = null
      this.laeuft = false
      if (this.wartet()) this.pause = this.uhr() + PAUSE_MS
      this.geaendert()
    })
    return this.lauf
  }

  private async durchgang() {
    // Erst fragen, ob überhaupt jemand antwortet; dabei stellt sich die Uhr
    const r = await this.o.senden<{ jetzt: string }>('GET', 'uebersicht', undefined, SCHRITT_MS)
    if (r.ok === false && this.abbruch(r)) return
    this.anmelden = false
    const zu = new Set<string>(), fertig = new Set<string>()
    for (let i = 0; i < 1000; i++) {
      // Jedes Mal frisch: Inzwischen kann jemand etwas dazugelegt oder verworfen haben
      const e = this.liste().find(x => x.lage === 'wartet' && !fertig.has(x.id) && !zu.has(x.fall_id) && !wartetAufAufnahme(this.liste(), x))
      if (!e) return
      const w = await this.einen(e)
      if (w === 'stopp') return
      if (w === 'spaeter') zu.add(e.fall_id)
      else if (w === 'weiter') fertig.add(e.id)
    }
  }
  /** Ohne Antwort oder abgemeldet: Alles bleibt liegen. */
  private abbruch(r: Fehler): boolean {
    if (r.status === 401) { this.anmelden = true; return true }
    return r.grund === 'netz'
  }

  /** weiter: erledigt oder beiseitegelegt. nochmal: gleich noch einmal ansehen. spaeter: an diesem Fall geht es erst später weiter. */
  private async einen(e: Eintrag): Promise<'weiter' | 'nochmal' | 'spaeter' | 'stopp'> {
    if (zuAlt(e, this.serverJetzt())) { this.aendere(e.id, stummel); return e.art === 'aufnehmen' ? 'spaeter' : 'weiter' }
    const s = sendung(e, this.serverJetzt())
    const r = await this.o.senden<{ fall: FallVoll; bereits?: boolean; vorher?: number }>('POST', s.pfad, s.body)
    if (r.ok === true) { this.angekommen(e, r.d); return 'weiter' }
    if (r.grund === 'netz') { if (e.art === 'aufnehmen') this.aendere(e.id, x => ({ ...x, gesendet: x.gesendet ?? JSON.stringify(e.body) })); return 'stopp' }
    if (this.abbruch(r)) return 'stopp'
    if (r.status >= 500) { this.aendere(e.id, x => ({ ...x, text: 'Der Server meldet einen Fehler. Es wird weiter versucht.' })); return 'spaeter' }
    if (r.grund === 'am_alt') { this.aendere(e.id, stummel); return e.art === 'aufnehmen' ? 'spaeter' : 'weiter' }
    if (e.art === 'aufnehmen' && r.grund.startsWith('platz')) {
      const platz = this.roh(e.stelle_id)?.stelle.plaetze.find(p => p.id === e.body.platz_id)?.name || 'Der Platz'
      this.aendere(e.id, x => ({ ...x, body: { ...x.body, platz_id: '' }, text: `${platz} war nicht mehr frei, jetzt im Wartebereich.` }))
      return 'nochmal'
    }
    if (r.grund === 'version') {
      const f = r.d.fall as FallVoll | undefined
      if (f && e.davor && !feldStreit(e, f)) { this.aendere(e.id, x => ({ ...x, version: f.version })); return 'nochmal' }
      if (f) this.fallMerken(f)
      this.aendere(e.id, x => ({ ...x, lage: 'braucht', text: 'Eine andere Person hat diesen Patienten inzwischen geändert.', jetzt: f ? { version: f.version, text: standAmServer(f) } : undefined }))
      return 'spaeter'
    }
    // „Daran ändert sich nichts“: Genau das steht schon da
    if (r.grund === 'gleich') { this.aendere(e.id, () => null); return 'weiter' }
    this.aendere(e.id, x => ({ ...x, lage: 'abgelehnt', text: r.text }))
    return e.art === 'aufnehmen' ? 'spaeter' : 'weiter'
  }

  private angekommen(e: Eintrag, d: { fall: FallVoll; bereits?: boolean; vorher?: number }) {
    const jetzt = this.liste().find(x => x.id === e.id)
    let l = fassungNachziehen(this.liste(), e, { version: d.fall.version, vorher: d.vorher, bereits: d.bereits })
    if (e.art !== 'aufnehmen') l = l.filter(x => x.id !== e.id)
    else {
      // Die Nummer bleibt stehen, bis sie jemand aufs Bändchen geschrieben hat
      l = l.map(x => (x.id === e.id ? { ...x, lage: 'nummer', nummer: d.fall.nummer, body: e.body.draussen ? { draussen: e.body.draussen } : {}, gesendet: undefined } : x.fall_id === e.fall_id ? { ...x, nummer: d.fall.nummer } : x))
      // Während des Sendens oder nach einem ersten, stummen Versuch noch geändert: Das gehört hinterher
      const drin = d.bereits && e.gesendet ? JSON.parse(e.gesendet) as Record<string, unknown> : e.body
      const soll = jetzt?.body ?? e.body
      if (JSON.stringify(drin) !== JSON.stringify(soll)) l = this.hinterher(l, e, d.fall, soll)
    }
    this.uebertragen++
    this.schreiben(l)
    this.fallMerken(d.fall)
  }
  private hinterher(l: Eintrag[], e: Eintrag, f: FallVoll, soll: Record<string, unknown>): Eintrag[] {
    const k: Kontext = { stelle_id: e.stelle_id, stelle: e.stelle, einsatz_id: e.einsatz_id, nummer: f.nummer, wem: e.wem, version: f.version }
    const { stufe, platz_id: _p, ...rest } = soll
    const n = nurGeaendert(rest, f), neu: Eintrag[] = []
    // Die Angaben zuerst: Sie bauen genau auf der Fassung auf, die der Server gerade genannt hat
    if (Object.keys(n.body).length) neu.push(eintragNeu('angaben', this.o.neueKennung(), e.fall_id, k, n.body, this.serverJetzt(), n.davor))
    if (stufe && stufe !== f.stufe) neu.push(eintragNeu('einschaetzen', this.o.neueKennung(), e.fall_id, k, { stufe, am: e.am }, this.serverJetzt()))
    const i = l.findIndex(x => x.id === e.id)
    return [...l.slice(0, i + 1), ...neu, ...l.slice(i + 1)]
  }

  /** Vor einem Schritt, der Netz braucht: Erst muss am Server sein, was zu diesem Patienten noch wartet. */
  async vorher(fallId: string): Promise<boolean> {
    if (!this.wartetZu(fallId)) return true
    this.pause = 0
    await this.uebertrage()
    return !this.wartetZu(fallId)
  }

  nochNichtDa(fallId: string) { return nochNichtDa(this.liste(), fallId) }
  zumFall(fallId: string) { return zumFall(this.liste(), fallId) }
}

/** Beim Start der App: zu alte Stände löschen, zu alte Einträge aller Personen auf den Stummel kürzen. */
export function aufraeumen(speicher: Speicher, schluesselMit: (anfang: string) => string[], jetzt: number) {
  for (const k of schluesselMit(TRESOR_STAENDE)) {
    let t: number | null = null
    try { t = zeitMs((JSON.parse(speicher.getItem(k) ?? 'null') as Gemerkt<unknown> | null)?.geholt) } catch { t = null }
    if (t === null || Math.abs(jetzt - t) > STAND_FRIST_MS) speicher.removeItem(k)
  }
  for (const k of schluesselMit(TRESOR_SANITAET)) {
    try {
      const l = JSON.parse(speicher.getItem(k) ?? '[]') as Eintrag[]
      const neu = l.filter(e => !(e.lage === 'nummer' && zuAlt(e, jetzt))).map(e => (e.lage !== 'nummer' && e.lage !== 'abgelaufen' && zuAlt(e, jetzt) ? stummel(e) : e))
      if (JSON.stringify(neu) !== JSON.stringify(l)) { if (neu.length) speicher.setItem(k, JSON.stringify(neu)); else speicher.removeItem(k) }
    } catch { speicher.removeItem(k) }
  }
}
