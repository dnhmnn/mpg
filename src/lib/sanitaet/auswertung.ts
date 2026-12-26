// Auswertung eines Dienstes: nur Zahlen (Plan 7.8; Owner, 26.12.2026). Gerechnet wird je Behandlungsstelle, nach ihrem
// Ende und aus den Fällen; gespeichert wird nur, was hier herauskommt: kein Name, keine Nummer, keine Kennung eines Falls
// oder einer Einsatzkraft, und nie zwei Angaben zu demselben Patienten nebeneinander.
//
// Fest: unter 5 Patienten nur die Gesamtzahl; Zeiten erst ab 3 Patienten; Verstorbene, Polizei und Sonstiges stehen
// zusammen unter „Anderes“, damit sich niemand wiederfindet. Keine Auswertung je Einsatzkraft. Das Ziel ist das der
// Organisation zur Zeit der Rechnung; Responda gibt keines vor und bewertet nichts.

import { aufFuenfMinuten, berlinTeile, jahrGrenzen, MINUTE, pbZeit, STUNDE, zeitMs } from '../einsatzdoku/zeit'
import { txt } from '../einsatzdoku/text'
import { ankunftMs, beginnMs, istLaufend, vonDraussen, wartezeit } from './fristen'
import type { Person } from './personen'
import { STUFEN, stufeLesen } from './stufen'
import { GRENZEN, type SanFall, type SanStelle, type SanWerte, type Stufe } from './typen'
import { minderjaehrig, VERBLEIB } from './verbleib'
import type { FallKurz } from './zugang'

/** Ab so vielen Patienten zeigt und speichert Responda mehr als die Gesamtzahl. */
export const AUSWERTUNG_AB = 5
/** Ab so vielen gemessenen Zeiten gibt es einen Schnitt. */
export const ZEITEN_AB = 3
/** Diese Ausgänge stehen nie einzeln da. */
const ANDERES = ['polizei', 'verstorben', 'sonstiges', '']
/** Höchstens so viele Säulen */
const SAEULEN_MAX = 12
const SCHRITTE = [1, 2, 3, 6, 12, 24]

export interface Saeule {
  /** „2026-09-12“, deutscher Kalendertag */
  tag: string
  /** Stunde, mit der die Säule beginnt (deutsche Zeit) */
  h: number
  n: number
}

export interface StufeZahl {
  /** Leer: ohne Einschätzung */
  stufe: Stufe
  n: number
  /** Bei so vielen ist die Wartezeit bekannt (Beginn der Behandlung eingetragen) */
  gemessen: number
  /** Schnitt in Minuten; null: weniger als ZEITEN_AB gemessen */
  schnitt: number | null
  /** Ziel der Organisation in Minuten; null: keins oder zu wenige gemessen */
  ziel: number | null
  im_ziel: number | null
}

export interface AuswertungZahlen {
  patienten: number
  /** Weniger als AUSWERTUNG_AB: Alles Weitere fehlt */
  nur_gesamt: boolean
  draussen: number
  /** Schnitt vom Losgehen bis zum Patienten, Minuten */
  draussen_min: number | null
  uebergeben: number
  unter18: number
  ohne_alter: number
  /** Ohne eingetragenen Beginn der Behandlung (zählen bei keiner Wartezeit) */
  ohne_beginn: number
  /** Breite einer Säule in Stunden */
  schritt: number
  saeulen: Saeule[]
  stufen: StufeZahl[]
  /** Nach Häufigkeit; „anderes“ immer zuletzt */
  verbleib: { id: string; n: number }[]
  /** Meiste Patienten zugleich, Zeit auf 5 Minuten */
  voll: { n: number; am: string } | null
}

const LEER: Omit<AuswertungZahlen, 'patienten'> = {
  nur_gesamt: true, draussen: 0, draussen_min: null, uebergeben: 0, unter18: 0, ohne_alter: 0, ohne_beginn: 0, schritt: 1, saeulen: [], stufen: [], verbleib: [], voll: null,
}

const schnitt = (l: number[]) => (l.length < ZEITEN_AB ? null : Math.round(l.reduce((s, x) => s + x, 0) / l.length))
const zwei = (n: number) => (n < 10 ? '0' : '') + n

/** Patienten dieser Stelle; Storniertes zählt nicht. */
export function gezaehlt<T extends FallKurz>(stelle: { id: string }, faelle: T[]): T[] {
  return faelle.filter(f => f.stelle_id === stelle.id && f.stand !== 'storniert')
}

/** Säulen über die ganze Zeit, auch leere: so breit, dass höchstens 12 dastehen. Gezählt nach der Uhr an der Wand. */
function saeulenVon(zeiten: number[]): { schritt: number; saeulen: Saeule[] } {
  if (!zeiten.length) return { schritt: 1, saeulen: [] }
  // Stunde an der Wand als fortlaufende Zahl: So verschiebt auch die Zeitumstellung keine Säule
  const wand = zeiten.map(ms => { const t = berlinTeile(ms); return Math.round(Date.UTC(t.jahr, t.monat - 1, t.tagImMonat) / STUNDE) + t.stunde })
  const von = Math.min(...wand), bis = Math.max(...wand)
  const schritt = SCHRITTE.find(s => Math.floor(bis / s) - Math.floor(von / s) + 1 <= SAEULEN_MAX) || 24
  const saeulen: Saeule[] = []
  for (let k = Math.floor(von / schritt); k <= Math.floor(bis / schritt); k++) {
    const d = new Date(k * schritt * STUNDE)
    saeulen.push({ tag: `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`, h: d.getUTCHours(), n: wand.filter(w => Math.floor(w / schritt) === k).length })
  }
  return { schritt, saeulen }
}

/** Wie viele waren höchstens zugleich hier, und wann zuerst? Wer geht, macht Platz, bevor der Nächste zählt. */
function vollste(faelle: FallKurz[]): { n: number; am: string } | null {
  const w: { t: number; d: number }[] = []
  for (const f of faelle) {
    if (vonDraussen(f) && zeitMs(f.angekommen_am) === null) continue
    const von = ankunftMs(f), bis = zeitMs(f.beendet_am)
    if (von === null || bis === null || bis <= von) continue
    w.push({ t: von, d: 1 }, { t: bis, d: -1 })
  }
  w.sort((a, b) => a.t - b.t || a.d - b.d)
  let da = 0, n = 0, am = 0
  for (const x of w) { da += x.d; if (da > n) { n = da; am = x.t } }
  return n ? { n, am: pbZeit(aufFuenfMinuten(am)) } : null
}

/** Die Zahlen einer beendeten Behandlungsstelle. */
export function auswerten(stelle: { id: string }, alle: FallKurz[], werte: SanWerte): AuswertungZahlen {
  const f = gezaehlt(stelle, alle)
  if (f.length < AUSWERTUNG_AB) return { patienten: f.length, ...LEER }

  const wege: number[] = []
  for (const x of f) { const los = zeitMs(x.los_am), da = zeitMs(x.patient_am); if (los !== null && da !== null && da >= los) wege.push(Math.round((da - los) / MINUTE)) }

  const gewartet = (x: FallKurz) => (zeitMs(x.behandlung_ab) === null ? null : wartezeit(x, 0))
  const stufen: StufeZahl[] = []
  for (const stufe of [...STUFEN.map(s => s.id), ''] as Stufe[]) {
    const l = f.filter(x => stufeLesen(x.stufe) === stufe)
    if (!l.length) continue
    const zeiten = l.map(gewartet).filter((x): x is number => x !== null)
    const genug = zeiten.length >= ZEITEN_AB
    const ziel = genug && stufe ? werte.ziel[stufe] ?? null : null
    stufen.push({ stufe, n: l.length, gemessen: zeiten.length, schnitt: schnitt(zeiten), ziel, im_ziel: ziel === null ? null : zeiten.filter(x => x <= ziel).length })
  }

  const verbleib: { id: string; n: number }[] = []
  for (const v of VERBLEIB) {
    const n = f.filter(x => x.verbleib === v.id).length
    if (ANDERES.indexOf(v.id) < 0 && n) verbleib.push({ id: v.id, n })
  }
  verbleib.sort((a, b) => b.n - a.n)
  const anderes = f.length - verbleib.reduce((s, x) => s + x.n, 0)
  if (anderes) verbleib.push({ id: 'anderes', n: anderes })

  const alter = f.map(minderjaehrig)
  return {
    patienten: f.length, nur_gesamt: false,
    draussen: f.filter(vonDraussen).length, draussen_min: schnitt(wege),
    uebergeben: f.filter(x => x.verbleib === 'rettungsdienst').length,
    unter18: alter.filter(x => x === true).length, ohne_alter: alter.filter(x => x === null).length,
    ohne_beginn: f.filter(x => zeitMs(x.behandlung_ab) === null).length,
    ...saeulenVon(f.map(beginnMs).filter((x): x is number => x !== null)),
    stufen, verbleib, voll: vollste(f),
  }
}

/** Name eines Ausgangs in der Auswertung */
export function ausgangName(id: string): string {
  return VERBLEIB.find(v => v.id === id)?.name ?? 'Sonstiger Verbleib'
}

/** Sehen: wer Einsätze verwaltet, die ärztliche Leitung und die Leitung. */
export function darfAuswertung(p: Person | null): boolean {
  return !!p && (p.leitung || p.fuehrung || p.aerztlich)
}

/** Fertig zum Sichern: Die Stelle ist beendet, und jeder Fall ist Protokoll oder storniert. Danach ändert sich nichts mehr. */
export function auswertungFertig(stelle: Pick<SanStelle, 'id' | 'status'>, faelle: FallKurz[]): boolean {
  return stelle.status === 'beendet' && !faelle.some(f => f.stelle_id === stelle.id && (istLaufend(f) || (f.stand !== 'storniert' && !txt(f.ueberfuehrt_am))))
}

/**
 * Wann der Dienst an einer Stelle wirklich zu Ende war: geplantes Ende; früher, wenn sie vorher beendet wurde; später,
 * wenn noch Patienten da waren. Ein Fall, den erst der Server am nächsten Tag beendet hat, sagt darüber nichts.
 */
export function dienstEnde(stelle: Pick<SanStelle, 'id' | 'bis' | 'beendet_am'>, faelle: Partial<SanFall>[]): number | null {
  const bis = zeitMs(stelle.bis)
  if (bis === null) return null
  let ende = bis
  for (const f of faelle) {
    if (f.stelle_id !== stelle.id || f.stand === 'storniert') continue
    const t = zeitMs(f.beendet_am)
    if (t !== null && t <= bis + GRENZEN.UEBERZIEHEN_H * STUNDE) ende = Math.max(ende, t)
  }
  const zu = zeitMs(stelle.beendet_am)
  return zu === null ? ende : Math.min(ende, zu)
}

// ── Ein Jahr ────────────────────────────────────────────────────────────────

/** Eine Behandlungsstelle in der Liste eines Jahres (vom Server) */
export interface AuswertungKopf {
  einsatz_id: string
  einsatz_nummer: string
  einsatz_titel: string
  stelle_id: string
  stelle_name: string
  von: string
  bis: string
  /** So viele standen in der Dienstliste des Einsatzes */
  personen: number
}
export interface AuswertungSatz extends AuswertungKopf { zahlen: AuswertungZahlen }

/** Ein Dienst: alle Stellen eines Einsatzes zusammen */
export interface DienstSumme {
  einsatz_id: string
  nummer: string
  titel: string
  von: string
  bis: string
  personen: number
  stellen: AuswertungSatz[]
  patienten: number
  /** null: in keiner Stelle genug Patienten für diese Angabe */
  uebergeben: number | null
}

/** Dienste, der neueste zuerst; mehrere Behandlungsstellen eines Einsatzes zählen als einer. */
export function dienste(l: AuswertungSatz[]): DienstSumme[] {
  const m: Record<string, DienstSumme> = {}
  const folge: DienstSumme[] = []
  for (const x of l) {
    let d = m[x.einsatz_id]
    if (!d) {
      d = m[x.einsatz_id] = { einsatz_id: x.einsatz_id, nummer: x.einsatz_nummer, titel: x.einsatz_titel, von: x.von, bis: x.bis, personen: 0, stellen: [], patienten: 0, uebergeben: null }
      folge.push(d)
    }
    if (x.von < d.von) d.von = x.von
    if (x.bis > d.bis) d.bis = x.bis
    // Die Dienstliste gilt für den ganzen Einsatz: nicht je Stelle dazuzählen
    d.personen = Math.max(d.personen, x.personen)
    d.patienten += x.zahlen.patienten
    if (!x.zahlen.nur_gesamt) d.uebergeben = (d.uebergeben ?? 0) + x.zahlen.uebergeben
    d.stellen.push(x)
  }
  for (const d of folge) d.stellen.sort((a, b) => (a.von < b.von ? -1 : a.von > b.von ? 1 : a.stelle_name < b.stelle_name ? -1 : 1))
  return folge.sort((a, b) => (a.von < b.von ? 1 : a.von > b.von ? -1 : 0))
}

export function jahrSumme(l: DienstSumme[]): { dienste: number; patienten: number; uebergeben: number; ohne: number } {
  return {
    dienste: l.length,
    patienten: l.reduce((s, d) => s + d.patienten, 0),
    uebergeben: l.reduce((s, d) => s + (d.uebergeben ?? 0), 0),
    /** Dienste mit Patienten, bei denen eine Stelle nur die Gesamtzahl hat */
    ohne: l.filter(d => d.stellen.some(x => x.zahlen.nur_gesamt && x.zahlen.patienten > 0)).length,
  }
}

/** Dauer in Tagen und Stunden zählt nach echter Zeit, nicht nach der Uhr. */
export function dauerMs(von: unknown, bis: unknown): number {
  const a = zeitMs(von), b = zeitMs(bis)
  return a === null || b === null ? 0 : Math.max(0, b - a)
}

/** Mehr als ein Kalendertag (deutsche Zeit)? Dann stehen an den Säulen auch die Tage. */
export function mehrereTage(z: AuswertungZahlen): boolean {
  return z.saeulen.length > 1 && z.saeulen[0].tag !== z.saeulen[z.saeulen.length - 1].tag
}

/** Jahr eines Zeitpunkts nach deutscher Zeit; null: nicht lesbar */
export function jahrVon(am: unknown): number | null {
  const t = zeitMs(am)
  return t === null ? null : berlinTeile(t).jahr
}
/** Beginn dieses und des nächsten Jahres (deutsche Zeit), zum Suchen am Server */
export function jahrSpanne(jahr: number): { von: string; bis: string } {
  const g = jahrGrenzen(jahr)
  return { von: pbZeit(g.von), bis: pbZeit(g.bis) }
}
