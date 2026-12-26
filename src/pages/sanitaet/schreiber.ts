// Das Protokoll eines Falls schreiben, während andere am selben schreiben.
//
// Die Maske ist dieselbe wie überall (public/doku/Doku.tsx); hier steht, was dahinter passiert:
//
//   - Gespeichert wird kurz nach jeder Eingabe als Zwischenstand am Server. Bis er ihn hat, liegt der Stand als Entwurf
//     verschlüsselt auf dem Gerät, je Person und Fall; danach verschwindet der Entwurf.
//   - Hat inzwischen jemand anderes geschrieben, werden beide Stände zusammengeführt (zusammenfuehren.ts). Was beide
//     verschieden geändert haben, entscheidet ein Mensch.
//   - Ging die Antwort des Servers verloren, ist offen, ob er gespeichert hat. Der abgeschickte Stand bleibt deshalb
//     gemerkt: Sonst sähe die eigene Eingabe beim nächsten Mal wie die einer anderen Person aus.
//   - Unterschrift und Abschluss brauchen Netz. Die Zeichnung liegt nie auf dem Gerät und nie im Zwischenstand.
//
// Ohne React und ohne eigenen Zugriff aufs Netz, damit sich jeder Ablauf prüfen lässt (sanitaetSchreiber.test.ts).

import { GESPERRT } from '../../lib/sanitaet/protokoll'
import { kleineHilfeNachziehen } from '../../katalog/dienst'
import type { Werte } from '../public/doku/DokuFeld'
import { gleich, konfliktLoesen, zusammenfuehren, type Konflikt } from '../public/doku/zusammenfuehren'
import { unklar, type Antwort } from './api'

export type Kopf = {
  fall_id: string; nummer: number; kennzeichen: string; stelle: string; einsatz_nr: string; stand: string; verbleib: string
  dokumentieren: boolean; abschliessen: boolean; abgeschlossen: boolean
  /** Nur, wenn diese Person das fertige Protokoll lesen darf */
  protokoll_id: string
  /** Dort lässt sich noch nachtragen (bis zur Freigabe, höchstens 24 h) */
  protokoll_offen?: boolean
}
export type DokuStand = { werte: Werte; version: number; bearbeitet_von: string; bearbeitet_am: string; geschrieben: { name: string; am: string }[]; kopf: Kopf }
export type Gespeichert = { version: number; bearbeitet_am: string; geschrieben: { name: string; am: string }[] }

export type Netz = {
  holen(): Promise<Antwort<DokuStand>>
  speichern(werte: Werte, version: number): Promise<Antwort<Gespeichert>>
  abschliessen(o: { werte: Werte; version: number; signature: string; vorgang: string }): Promise<Antwort<{ protokoll_id: string; bereits: boolean }>>
}

/** Was auf dem Gerät liegt, solange der Server es nicht hat. `stand` und `werte` heißen wie bei jedem Entwurf (tresor.ts). */
export type FallEntwurf = { stand: string; werte: Werte; basis: Werte; version: number; konflikte: Konflikt[]; unterwegs: Werte | null; kopf: Kopf }
export type Ablage = { lesen(): FallEntwurf | null; schreiben(e: FallEntwurf): boolean; weg(): void }

export type Zustand = {
  /** zu: Hier schreibt niemand mehr (abgeschlossen, storniert, Zugang beendet). fertig: selbst abgeschlossen. */
  phase: 'laedt' | 'bereit' | 'fehler' | 'zu' | 'fertig'
  /** Satz zu fehler und zu */
  text: string
  kopf: Kopf | null
  werte: Werte
  konflikte: Konflikt[]
  signature: string
  sync: 'gespeichert' | 'offen' | 'speichert' | 'netz' | 'fehler'
  /** Satz zum letzten Fehler beim Speichern */
  syncText: string
  gespeichertAm: string
  /** Wer beim jüngsten Konflikt den anderen Wert eingetragen hat */
  konfliktVon: string
  geschrieben: { name: string; am: string }[]
  /** Ohne Netz begonnen: Was andere schon geschrieben haben, ist hier noch nicht zu sehen */
  ohneStand: boolean
  /** Das Gerät behält keinen Entwurf (privates Fenster) */
  sichertNicht: boolean
  schliesst: boolean
  /** Satz zum Abschluss */
  meldung: string
  protokollId: string
  /** Dort lässt sich noch nachtragen */
  protokollOffen: boolean
  /** Felder, die es nicht mehr ins Protokoll geschafft haben (Werte stehen noch in `werte` und `konflikte`) */
  verloren: string[]
}

export const ZEITEN = { ENTWURF_MS: 400, SPEICHERN_MS: 1500, SPAETESTENS_MS: 10000, FRISCH_MS: 30000, WIEDER_MS: [3000, 10000, 30000] }
/** So oft hintereinander wird nach „jemand war schneller“ sofort neu gespeichert, danach nach einer Pause. */
const SOFORT = 4

/** Ohne, was nur der Server setzt oder erst zum Abschluss gehört */
export function gemeinsam(w: Werte): Werte {
  const aus = { ...w }
  for (const k of GESPERRT) delete aus[k]
  return aus
}

/** Felder, die in zwei Ständen verschieden sind */
export function unterschied(a: Werte, b: Werte): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((f) => !gleich(a[f], b[f]))
}

type Eintrag = { id: string }
const eintraege = (w: unknown): Eintrag[] => (Array.isArray(w) ? w.filter((e): e is Eintrag => !!e && typeof e === 'object' && typeof (e as Eintrag).id === 'string') : [])

/**
 * Der gemeinsame Ausgangsstand, wenn offen ist, ob der eigene letzte Stand angekommen ist: Was am Server genau so steht,
 * wie es abgeschickt wurde, gilt als angekommen. Was danach weitergetippt wurde, ist dann eine Änderung und kein Streit
 * mit sich selbst.
 */
export function basisMitEigenem(basis: Werte, unterwegs: Werte | null, server: Werte): Werte {
  if (!unterwegs) return basis
  const aus = { ...basis }
  for (const f of new Set([...Object.keys(unterwegs), ...Object.keys(server)])) {
    if (gleich(server[f], unterwegs[f])) { aus[f] = unterwegs[f]; continue }
    if (f !== 'massnahmen' && f !== 'verlauf') continue
    // Listen: Eintrag für Eintrag, dazwischen kann jemand anderes etwas ergänzt haben
    const s = eintraege(server[f]), u = eintraege(unterwegs[f])
    const angekommen = u.filter((e) => gleich(s.find((x) => x.id === e.id), e))
    const alt = eintraege(aus[f])
    const gestrichen = alt.filter((e) => !u.some((x) => x.id === e.id) && !s.some((x) => x.id === e.id)).map((e) => e.id)
    aus[f] = [...alt.filter((e) => !gestrichen.includes(e.id)).map((e) => angekommen.find((x) => x.id === e.id) ?? e), ...angekommen.filter((e) => !alt.some((x) => x.id === e.id))]
  }
  return aus
}

function schluessel(k: Konflikt): string {
  return k.art === 'felder' ? `f|${k.felder.join(',')}` : `e|${k.liste}|${k.id}`
}

function jetzigerWert(w: Werte, k: Konflikt): unknown {
  if (k.art === 'eintrag') return eintraege(w[k.liste]).find((e) => e.id === k.id) ?? null
  return k.felder.map((f) => w[f] ?? null)
}
function eigenerWert(k: Konflikt): unknown {
  return k.art === 'eintrag' ? k.meins : k.felder.map((f) => k.meins[f] ?? null)
}

/** Neue Konflikte zu den offenen: je Stelle der jüngste eigene Wert; was inzwischen gleich ist, ist geklärt. */
export function konflikteVereinen(alt: Konflikt[], neu: Konflikt[], werte: Werte): Konflikt[] {
  const m = new Map<string, Konflikt>()
  for (const k of [...alt, ...neu]) m.set(schluessel(k), k)
  return [...m.values()].filter((k) => {
    const a = jetzigerWert(werte, k), b = eigenerWert(k)
    return Array.isArray(a) && Array.isArray(b) ? a.some((x, i) => !gleich(x, b[i])) : !gleich(a, b)
  })
}

export const konfliktSchluessel = schluessel

const LEER: Zustand = {
  phase: 'laedt', text: '', kopf: null, werte: {}, konflikte: [], signature: '', sync: 'gespeichert', syncText: '', gespeichertAm: '', konfliktVon: '',
  geschrieben: [], ohneStand: false, sichertNicht: false, schliesst: false, meldung: '', protokollId: '', protokollOffen: false, verloren: [],
}

export class FallSchreiber {
  zustand: Zustand = LEER
  private basis: Werte = {}
  private version = 0
  private unterwegs: Werte | null = null
  private laeuft: Promise<void> | null = null
  private hoerer = new Set<() => void>()
  private entwurfUhr: ReturnType<typeof setTimeout> | null = null
  private speicherUhr: ReturnType<typeof setTimeout> | null = null
  private spaetestens = 0
  private versuch = 0
  private entwurfStand = ''
  private zuEnde = false
  /** Kennung des Abschlusses und was damit zuerst abgeschickt wurde: eine Wiederholung schließt nie zweimal ab. */
  private abschluss: { vorgang: string; werte: Werte } | null = null

  private netz: Netz
  private ablage: Ablage
  private neueKennung: () => string
  private jetzt: () => number
  private ersatz: () => { kopf: Kopf; werte: Werte } | null
  /** ersatz: womit das Protokoll beginnt, wenn weder der Server noch ein Entwurf da ist (Stand der Tafel auf dem Gerät) */
  constructor(o: { netz: Netz; ablage: Ablage; neueKennung: () => string; jetzt?: () => number; ersatz?: () => { kopf: Kopf; werte: Werte } | null }) {
    this.ersatz = o.ersatz ?? (() => null)
    this.netz = o.netz
    this.ablage = o.ablage
    this.neueKennung = o.neueKennung
    this.jetzt = o.jetzt ?? Date.now
  }

  hoeren = (f: () => void) => { this.hoerer.add(f); return () => { this.hoerer.delete(f) } }
  lesen = () => this.zustand
  private setze(teil: Partial<Zustand>) {
    this.zustand = { ...this.zustand, ...teil }
    this.hoerer.forEach((f) => f())
  }

  /** Steht hier etwas, das der Server noch nicht hat? */
  private get offen() { return unterschied(this.zustand.werte, this.basis).length > 0 }

  // ── Öffnen ────────────────────────────────────────────────────────────────────────────────────

  async oeffnen(): Promise<void> {
    this.setze({ ...LEER })
    const r = await this.netz.holen()
    if (this.zuEnde) return
    const e = this.ablage.lesen()
    if (r.ok === true) {
      this.kopfSetzen(r.d)
      this.basis = gemeinsam(r.d.werte)
      this.version = r.d.version
      this.setze({ phase: 'bereit', werte: this.basis })
      if (e) {
        this.basis = e.basis
        this.unterwegs = e.unterwegs
        this.setze({ werte: e.werte, konflikte: e.konflikte })
        this.uebernehmen(r.d)
      }
      if (this.istZu(r.d.kopf)) return
      // Der Verbleib kann inzwischen gegen die kleine Hilfeleistung sprechen
      this.setze({ werte: this.kleineHilfe(this.zustand.werte) })
      this.geaendert()
      return
    }
    if (unklar(r) && e) {
      // Ohne Netz weiterschreiben, wo der Entwurf aufhört
      this.basis = e.basis
      this.version = e.version
      this.unterwegs = e.unterwegs
      this.setze({ phase: 'bereit', kopf: e.kopf, werte: e.werte, konflikte: e.konflikte, sync: 'netz', syncText: r.text })
      this.wiederholen()
      return
    }
    const neu = unklar(r) ? this.ersatz() : null
    if (neu) {
      this.basis = gemeinsam(neu.werte)
      this.version = 0
      this.setze({ phase: 'bereit', kopf: neu.kopf, werte: this.kleineHilfe(this.basis), sync: 'netz', syncText: r.text, ohneStand: true })
      this.wiederholen()
      return
    }
    this.setze({ phase: 'fehler', text: unklar(r) ? 'Ohne Netz lässt sich dieses Protokoll nicht öffnen.' : r.text })
  }

  /** Abgeschlossen oder storniert: Hier ist nichts mehr zu schreiben. */
  private istZu(k: Kopf): boolean {
    if (k.abgeschlossen) this.schliessen('Dieses Protokoll ist abgeschlossen.', true)
    else if (k.stand === 'storniert') this.schliessen('Dieser Fall ist storniert.', false)
    else return false
    return true
  }

  private kopfSetzen(d: DokuStand) {
    this.setze({ kopf: d.kopf, protokollId: d.kopf.protokoll_id, protokollOffen: !!d.kopf.protokoll_offen, gespeichertAm: d.bearbeitet_am, geschrieben: d.geschrieben })
  }

  /** Den Stand des Servers einarbeiten. */
  private uebernehmen(d: DokuStand) {
    this.kopfSetzen(d)
    const server = gemeinsam(d.werte)
    const r = zusammenfuehren(basisMitEigenem(this.basis, this.unterwegs, server), this.zustand.werte, server)
    const werte = this.kleineHilfe(r.werte)
    this.basis = server
    this.version = d.version
    this.unterwegs = null
    this.setze({ werte, konflikte: konflikteVereinen(this.zustand.konflikte, r.konflikte, werte), ...(r.konflikte.length > 0 ? { konfliktVon: d.bearbeitet_von } : {}) })
    this.entwurfBald()
  }

  private kleineHilfe(w: Werte): Werte {
    return this.zustand.kopf?.dokumentieren === false ? w : gemeinsam(kleineHilfeNachziehen({ ...w, ...this.dienst() }))
  }
  private dienst(): Werte { return { sanitaetsdienst: { verbleib_id: this.zustand.kopf?.verbleib ?? '' } } }

  // ── Schreiben ─────────────────────────────────────────────────────────────────────────────────

  aendern(fn: (alt: Werte) => Werte) {
    if (this.zustand.phase !== 'bereit' || this.zustand.schliesst || this.zustand.kopf?.dokumentieren === false) return
    const alt = { ...this.zustand.werte, signature: this.zustand.signature, ...this.dienst() }
    const neu = fn(alt)
    if (neu === alt) return
    const werte = this.kleineHilfe(neu)
    this.setze({ werte, signature: String(neu.signature ?? ''), meldung: '', konflikte: konflikteVereinen(this.zustand.konflikte, [], werte) })
    this.geaendert()
  }

  klaeren(k: Konflikt, wahl: 'meins' | 'lassen') {
    if (this.zustand.phase !== 'bereit' || this.zustand.schliesst) return
    const rest = this.zustand.konflikte.filter((x) => schluessel(x) !== schluessel(k))
    const werte = wahl === 'meins' ? this.kleineHilfe(konfliktLoesen(this.zustand.werte, k, 'meins')) : this.zustand.werte
    this.setze({ konflikte: konflikteVereinen(rest, [], werte), werte, meldung: '' })
    this.geaendert()
  }

  private geaendert() {
    this.entwurfBald()
    if (!this.offen) { if (this.zustand.sync === 'offen') this.setze({ sync: 'gespeichert' }); return }
    if (this.zustand.sync !== 'netz' && this.zustand.sync !== 'speichert') this.setze({ sync: 'offen', syncText: '' })
    const t = this.jetzt()
    if (!this.spaetestens) this.spaetestens = t + ZEITEN.SPAETESTENS_MS
    // Wer durchgehend tippt, wird trotzdem spätestens nach zehn Sekunden gespeichert
    this.speichernIn(this.zustand.sync === 'netz' ? null : Math.max(0, Math.min(ZEITEN.SPEICHERN_MS, this.spaetestens - t)))
  }

  private speichernIn(ms: number | null) {
    if (ms === null && this.speicherUhr) return
    if (this.speicherUhr) clearTimeout(this.speicherUhr)
    this.speicherUhr = setTimeout(() => { this.speicherUhr = null; void this.speichern() }, ms ?? 0)
  }
  private wiederholen() {
    if (this.speicherUhr) clearTimeout(this.speicherUhr)
    const ms = ZEITEN.WIEDER_MS[Math.min(this.versuch++, ZEITEN.WIEDER_MS.length - 1)]
    this.speicherUhr = setTimeout(() => { this.speicherUhr = null; void this.speichern() }, ms)
  }

  /** Jetzt speichern, wenn etwas offen ist; läuft schon eines, darauf warten und den Rest nachziehen. */
  async speichern(): Promise<void> {
    while (this.laeuft) await this.laeuft
    if (this.zuEnde || this.zustand.phase !== 'bereit') return
    if (this.speicherUhr) { clearTimeout(this.speicherUhr); this.speicherUhr = null }
    this.laeuft = this.durchgang().finally(() => { this.laeuft = null })
    await this.laeuft
  }

  /** Ohne Netz begonnen: Erst den Stand des Servers einarbeiten, dann speichern. false: geht noch nicht. */
  private async standHolen(): Promise<boolean> {
    const r = await this.netz.holen()
    if (this.zuEnde || this.zustand.phase !== 'bereit') return false
    if (r.ok === true) {
      this.setze({ ohneStand: false })
      this.uebernehmen(r.d)
      return !this.istZu(r.d.kopf)
    }
    if (unklar(r)) { this.setze({ sync: 'netz', syncText: r.text }); this.entwurf(); this.wiederholen() } else this.schliessen(r.text, false)
    return false
  }

  private async durchgang() {
    if (this.zustand.ohneStand && !(await this.standHolen())) return
    for (let i = 0; i < SOFORT; i++) {
      this.spaetestens = 0
      if (!this.offen && !this.unterwegs) { this.erledigt(); return }
      // Ist offen, ob der letzte Stand ankam, zuerst genau ihn noch einmal: Danach steht fest, worauf der Rest aufbaut
      const nachfrage = this.unterwegs
      const gesendet = nachfrage ?? this.zustand.werte
      this.unterwegs = gesendet
      this.setze({ sync: 'speichert', syncText: '' })
      this.entwurf()
      const r = await this.netz.speichern(gesendet, this.version)
      if (r.ok === true) {
        this.basis = gesendet
        this.version = r.d.version
        this.unterwegs = null
        this.versuch = 0
      }
      if (this.zuEnde || this.zustand.phase !== 'bereit') return
      if (r.ok === true) {
        this.setze({ gespeichertAm: r.d.bearbeitet_am, geschrieben: r.d.geschrieben })
        if (!this.offen) { this.erledigt(); return }
        if (nachfrage) continue
        // Währenddessen weitergetippt: nach der üblichen Pause
        this.setze({ sync: 'offen' })
        this.geaendert()
        return
      }
      if (r.grund === 'version') { this.uebernehmen(r.d as unknown as DokuStand); continue }
      if (unklar(r)) { this.setze({ sync: 'netz', syncText: r.text }); this.entwurf(); this.wiederholen(); return }
      // Abgelehnt: Es ist sicher nichts gespeichert
      this.unterwegs = null
      if (['abgeschlossen', 'storniert'].includes(r.grund) || [401, 403, 404].includes(r.status)) { this.schliessen(r.text, r.grund === 'abgeschlossen'); return }
      this.setze({ sync: 'fehler', syncText: r.text })
      this.entwurf()
      return
    }
    this.setze({ sync: 'offen' })
    this.wiederholen()
  }

  private erledigt() {
    this.setze({ sync: 'gespeichert', syncText: '' })
    this.entwurf()
  }

  /**
   * Hier schreibt niemand mehr weiter. Was der Server nicht mehr genommen hat, wird genannt, nicht verschwiegen. Nur nach
   * dem Abschluss geht auch der Entwurf; sonst (abgemeldet, Zugang beendet, Storno) bleibt er seinen Tag liegen, falls
   * es doch noch weitergeht.
   */
  private schliessen(text: string, endgueltig: boolean) {
    const z = this.zustand
    const verloren = [...new Set([...unterschied(z.werte, this.basis), ...z.konflikte.flatMap((k) => (k.art === 'felder' ? k.felder : [k.liste]))])]
    if (!endgueltig) this.entwurf()
    this.uhrenAus()
    if (endgueltig) this.ablage.weg()
    this.setze({ phase: 'zu', text, verloren, sync: 'gespeichert' })
  }

  // ── Entwurf auf dem Gerät ─────────────────────────────────────────────────────────────────────

  private entwurfBald() {
    if (this.entwurfUhr) return
    this.entwurfUhr = setTimeout(() => { this.entwurfUhr = null; this.entwurf() }, ZEITEN.ENTWURF_MS)
  }

  /** Liegt nur auf dem Gerät, solange der Server etwas nicht hat oder ein Konflikt offen ist. */
  entwurf() {
    const z = this.zustand
    if (z.phase !== 'bereit' || !z.kopf) return
    if (this.entwurfUhr) { clearTimeout(this.entwurfUhr); this.entwurfUhr = null }
    if (!this.offen && !this.unterwegs && z.konflikte.length === 0) { this.entwurfStand = ''; this.ablage.weg(); if (z.sichertNicht) this.setze({ sichertNicht: false }); return }
    this.entwurfStand = new Date(this.jetzt()).toISOString()
    const ging = this.ablage.schreiben({ stand: this.entwurfStand, werte: z.werte, basis: this.basis, version: this.version, konflikte: z.konflikte, unterwegs: this.unterwegs, kopf: z.kopf })
    if (ging === z.sichertNicht) this.setze({ sichertNicht: !ging })
  }

  // ── Was andere schreiben ──────────────────────────────────────────────────────────────────────

  /** Nachsehen, ob sich am Server etwas getan hat (im Takt und beim Zurückkommen aus dem Hintergrund). */
  async frisch(): Promise<void> {
    if (this.laeuft || this.zuEnde || this.zustand.schliesst || this.zustand.phase !== 'bereit') return
    if (this.zustand.sync === 'netz' || this.offen || this.unterwegs) { await this.speichern(); return }
    const version = this.version
    const r = await this.netz.holen()
    // Währenddessen selbst gespeichert: Diese Antwort ist älter
    if (this.zuEnde || this.zustand.phase !== 'bereit' || this.laeuft || this.version !== version) return
    if (r.ok === false) {
      if ([401, 403, 404].includes(r.status)) this.schliessen(r.text, false)
      return
    }
    if (r.d.version < this.version) return
    this.uebernehmen(r.d)
    if (this.istZu(r.d.kopf)) return
    if (this.offen) this.geaendert()
  }

  // ── Abschluss ─────────────────────────────────────────────────────────────────────────────────

  async abschliessen(): Promise<void> {
    if (this.zustand.schliesst || this.zustand.phase !== 'bereit') return
    this.setze({ schliesst: true, meldung: '' })
    try {
      await this.speichern()
      const z = this.zustand
      if (z.phase !== 'bereit') return
      if (this.offen || this.unterwegs) {
        this.setze({ meldung: z.sync === 'netz' ? 'Ohne Netz lässt sich das Protokoll nicht abschließen. Deine Angaben sind auf dem Gerät gesichert.' : z.syncText || 'Es ist noch nicht alles gespeichert. Bitte noch einmal versuchen.' })
        return
      }
      if (z.konflikte.length > 0) { this.setze({ meldung: 'Erst die offenen Angaben oben klären, dann abschließen.' }); return }
      if (!this.abschluss) this.abschluss = { vorgang: this.neueKennung(), werte: z.werte }
      const r = await this.netz.abschliessen({ werte: z.werte, version: this.version, signature: z.signature, vorgang: this.abschluss.vorgang })
      if (this.zuEnde) return
      if (r.ok === true) {
        const drin = r.d.bereits ? this.abschluss.werte : z.werte
        const verloren = unterschied(this.zustand.werte, drin)
        this.uhrenAus()
        this.ablage.weg()
        this.setze({ phase: 'fertig', protokollId: r.d.protokoll_id, protokollOffen: true, verloren, signature: '' })
        return
      }
      if (unklar(r)) { this.setze({ meldung: 'Keine Antwort vom Server. Bitte noch einmal abschließen: Es entsteht dabei kein zweites Protokoll.' }); return }
      this.abschluss = null
      if (r.grund === 'version') {
        const wer = String((r.d as { bearbeitet_von?: unknown }).bearbeitet_von ?? '')
        this.uebernehmen(r.d as unknown as DokuStand)
        this.geaendert()
        this.setze({ meldung: `${wer || 'Jemand anderes'} hat inzwischen weitergeschrieben. Bitte kurz ansehen und noch einmal abschließen.` })
        return
      }
      if (['abgeschlossen', 'storniert'].includes(r.grund) || r.status === 401) { this.schliessen(r.text, r.grund === 'abgeschlossen'); return }
      this.setze({ meldung: r.text })
    } finally {
      this.setze({ schliesst: false })
    }
  }

  // ── Ende ──────────────────────────────────────────────────────────────────────────────────────

  private uhrenAus() {
    if (this.entwurfUhr) clearTimeout(this.entwurfUhr)
    if (this.speicherUhr) clearTimeout(this.speicherUhr)
    this.entwurfUhr = null
    this.speicherUhr = null
  }

  /** Ohne Seite benutzt (liegend.ts): aufhören, ohne noch etwas zu senden oder zu löschen. */
  beiseite() { this.zuEnde = true; this.uhrenAus() }

  /** Seite verlassen: den Entwurf sichern und den Rest noch abschicken. */
  verlassen(): Promise<void> {
    this.entwurf()
    this.zuEnde = true
    this.uhrenAus()
    return this.zustand.phase === 'bereit' ? this.nachsenden() : Promise.resolve()
  }

  /** Nach dem Verlassen: ein Versuch. Was nicht ankommt, liegt als Entwurf bereit und wird beim nächsten Öffnen eingearbeitet. */
  private async nachsenden() {
    const stand = this.entwurfStand
    while (this.laeuft) await this.laeuft
    if (this.offen || this.unterwegs) {
      const r = await this.netz.speichern(this.zustand.werte, this.version)
      if (r.ok === false) return
    }
    // Nur den eigenen Entwurf wegnehmen: Ist die Seite schon wieder offen, liegt dort vielleicht ein neuerer
    if (stand && this.zustand.konflikte.length === 0 && this.ablage.lesen()?.stand === stand) this.ablage.weg()
  }
}
