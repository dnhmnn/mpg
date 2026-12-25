// Vitalwert-Ampel nach Alter: eine Rechnung für alle Stellen, an denen ein Messwert steht.
//
// Entscheidung des Owners (17.12.2026): Die Ampel bleibt und richtet sich nach dem Alter; Responda bringt die Werte
// mit, die ärztliche Leitung kann sie anpassen. Herkunft, Regel und offene Fragen jeder Zahl:
// docs/entwuerfe/sanitaetsdienst/ampel-werte.md (Abschnittsnummern stehen hier dabei). Vorher galten feste Werte für
// Erwachsene: HF 70 beim Säugling stand grün.
//
// Zugesagt und hier festgehalten:
//   - Ohne bekanntes Alter keine Farbe.
//   - Gelb und Rot immer mit Wort, nie Farbe allein. Grün hat kein Wort.
//   - Grün nur in einem belegten Bereich; eine Seite ohne Quelle bleibt ohne Farbe.
//   - Die Ampel ist eine Lesehilfe am Messwert. Nichts sortiert, stuft oder erinnert nach ihr (Prüffall P9).
//
// Eingabeprüfung (pruefhinweis) und Ampel sind getrennt: Ein Wert, den es so nicht geben kann, bekommt nur den Hinweis
// „ungewöhnlich, bitte prüfen“ und keine Farbe.

export type Stufe = 'gruen' | 'gelb' | 'rot'
export type Wort = 'niedrig' | 'hoch' | 'deutlich niedrig' | 'deutlich hoch'

/** Ergebnis für einen Messwert: keine Farbe (stufe null) oder Stufe, bei Gelb und Rot mit Wort. */
export type Bewertung = { stufe: Stufe | null; wort: Wort | null }

export type Messwert = 'hf' | 'af' | 'rr_sys' | 'rr_dia' | 'spo2' | 'etco2' | 'temp' | 'bz' | 'gcs'

const KEINE: Bewertung = { stufe: null, wort: null }
const GRUEN: Bewertung = { stufe: 'gruen', wort: null }
const NIEDRIG: Bewertung = { stufe: 'gelb', wort: 'niedrig' }
const HOCH: Bewertung = { stufe: 'gelb', wort: 'hoch' }
const DEUTLICH_NIEDRIG: Bewertung = { stufe: 'rot', wort: 'deutlich niedrig' }
const DEUTLICH_HOCH: Bewertung = { stufe: 'rot', wort: 'deutlich hoch' }

/**
 * Zu welchem Messwert ein Feld gehört (4.0): ÄLRD-Bogen, DIVI, Übergabe (ub_…), Verlauf und altes Formular.
 * Der Puls zählt wie die Herzfrequenz, der invasive Druck wie der gemessene (E13).
 */
const FELDER: Record<string, Messwert> = {
  hf: 'hf', puls: 'hf', af: 'af',
  nibp_sys: 'rr_sys', rr_sys: 'rr_sys', ibp_sys: 'rr_sys',
  nibp_dia: 'rr_dia', rr_dia: 'rr_dia', ibp_dia: 'rr_dia',
  spo2: 'spo2', etco2: 'etco2', temp: 'temp', bz: 'bz', bz_mg: 'bz', gcs_summe: 'gcs', gcs: 'gcs',
}

export function messwertVon(feldId: string): Messwert | null {
  const id = feldId.startsWith('ub_') ? feldId.slice(3) : feldId
  return Object.prototype.hasOwnProperty.call(FELDER, id) ? FELDER[id] : null
}

// ── Altersgruppen (3.1) ─────────────────────────────────────────────────────────────────────────

export type GruppenId =
  | 'N0' | 'N1' | 'S1' | 'S2' | 'S3' | 'S4' | 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'K7' | 'K8' | 'J1' | 'J2' | 'E'

type Gruppe = { id: GruppenId; name: string; von: number; bis: number }

/**
 * Grenzen in Monaten, „von“ gehört dazu, „bis“ nicht. N0 und N1 trennt der erste Lebenstag (in Tagen, siehe
 * beruehrteGruppen). Jede Gruppe beginnt, wo die vorige endet.
 */
export const GRUPPEN: readonly Gruppe[] = [
  { id: 'N0', name: 'Tag der Geburt', von: 0, bis: 0 },
  { id: 'N1', name: 'Neugeborene', von: 0, bis: 1 },
  { id: 'S1', name: 'Säuglinge, 1 bis 3 Monate', von: 1, bis: 3 },
  { id: 'S2', name: 'Säuglinge, 3 bis 6 Monate', von: 3, bis: 6 },
  { id: 'S3', name: 'Säuglinge, 6 bis 9 Monate', von: 6, bis: 9 },
  { id: 'S4', name: 'Säuglinge, 9 bis 12 Monate', von: 9, bis: 12 },
  { id: 'K1', name: 'Kleinkinder, 12 bis 18 Monate', von: 12, bis: 18 },
  { id: 'K2', name: 'Kleinkinder, 18 bis 24 Monate', von: 18, bis: 24 },
  { id: 'K3', name: 'Kinder, 2 Jahre', von: 24, bis: 36 },
  { id: 'K4', name: 'Kinder, 3 Jahre', von: 36, bis: 48 },
  { id: 'K5', name: 'Kinder, 4 Jahre', von: 48, bis: 60 },
  { id: 'K6', name: 'Kinder, 5 Jahre', von: 60, bis: 72 },
  { id: 'K7', name: 'Kinder, 6 bis 7 Jahre', von: 72, bis: 96 },
  { id: 'K8', name: 'Kinder, 8 bis 11 Jahre', von: 96, bis: 144 },
  { id: 'J1', name: 'Jugendliche, 12 bis 14 Jahre', von: 144, bis: 180 },
  { id: 'J2', name: 'Jugendliche, 15 bis 17 Jahre', von: 180, bis: 216 },
  { id: 'E', name: 'Erwachsene', von: 216, bis: Infinity },
]

const NEUGEBOREN: readonly GruppenId[] = ['N0', 'N1']
const UNTER_1_JAHR: readonly GruppenId[] = ['N0', 'N1', 'S1', 'S2', 'S3', 'S4']
const UNTER_2_JAHRE: readonly GruppenId[] = [...UNTER_1_JAHR, 'K1', 'K2']

// ── Werte (4) ───────────────────────────────────────────────────────────────────────────────────

/** [P1, P10, P90, P99]: unter P1 rot, P1 bis unter P10 gelb, P10 bis P90 grün, bis P99 gelb, darüber rot (2.2). */
type Perzentilen = readonly [number, number, number, number]
type Kindergruppe = Exclude<GruppenId, 'E'>

/** HF und Puls bei Kindern (4.1). Quelle jeder Zahl: Fleming et al., Lancet 2011;377:1011, Web-Anhang, Web Table 5. */
export const HF_KINDER: Record<Kindergruppe, Perzentilen> = {
  N0: [107, 123, 164, 181], // Zeile 0–3 Monate
  N1: [107, 123, 164, 181], // Zeile 0–3 Monate
  S1: [107, 123, 164, 181], // Zeile 0–3 Monate
  S2: [104, 120, 159, 175], // 3–6 Monate
  S3: [98, 114, 152, 168], // 6–9 Monate
  S4: [93, 109, 145, 161], // 9–12 Monate
  K1: [88, 103, 140, 156], // 12–18 Monate
  K2: [82, 98, 135, 149], // 18–24 Monate
  K3: [76, 92, 128, 142], // 2–3 Jahre
  K4: [70, 86, 123, 136], // 3–4 Jahre
  K5: [65, 81, 117, 131], // 4–6 Jahre
  K6: [65, 81, 117, 131], // 4–6 Jahre
  K7: [59, 74, 111, 123], // 6–8 Jahre
  K8: [52, 67, 103, 115], // 8–12 Jahre
  J1: [47, 62, 96, 108], // 12–15 Jahre
  J2: [43, 58, 92, 104], // 15–18 Jahre
}

/** AF bei Kindern (4.2). Quelle jeder Zahl: Fleming et al., Lancet 2011, Web-Anhang, Web Table 4. */
export const AF_KINDER: Record<Kindergruppe, Perzentilen> = {
  N0: [25, 34, 57, 66], // Zeile 0–3 Monate (für die AF gibt es keine Zeile „Birth“)
  N1: [25, 34, 57, 66],
  S1: [25, 34, 57, 66],
  S2: [24, 33, 55, 64],
  S3: [23, 31, 52, 61],
  S4: [22, 30, 50, 58],
  K1: [21, 28, 46, 53],
  K2: [19, 25, 40, 46],
  K3: [18, 22, 34, 38],
  K4: [17, 21, 29, 33],
  K5: [17, 20, 27, 29],
  K6: [17, 20, 27, 29],
  K7: [16, 18, 24, 27],
  K8: [14, 16, 22, 25],
  J1: [12, 15, 21, 23],
  J2: [11, 13, 19, 22],
}

/**
 * Systolischer Druck bei Kindern ab 1 Monat (4.3): [Alter in Monaten, P5, P10] in mmHg, dazwischen linear.
 * Quelle: Resuscitation Council UK, Paediatric Life Support 2025 (nach ERC 2025), Tab. 1. Unter P5 Hypotonie.
 */
export const RR_SYS_KINDER: readonly (readonly [number, number, number])[] = [
  [1, 50, 55], [12, 70, 75], [24, 73, 77], [60, 75, 80], [120, 80, 85], [216, 90, 105],
]

/** Kinder ab 1 Jahr: ab 140 bzw. 90 mmHg „hoch“ (AAP 2017, Stufe 2, über zwei Wiedergaben belegt; 4.3, 4.4). */
export const RR_KINDER_HOCH = { sys: 140, dia: 90 } as const

/**
 * Erwachsene ab 18 Jahren (4.1 bis 4.9, Gegenüberstellung mit den früheren Werten in 5).
 *   HF, AF Grün: RCUK 2025 (Normalbereich mit 18 Jahren); obere Stufen, RR niedrig, Temperatur: NICE NG253 Tab. 1
 *   RR hoch: NICE NG136 (140/90 und 180/120); SpO₂: BTS 2017 (Ziel 94–98 %, unter 85 % dringlich); etCO₂: RCUK 2025
 *   Rote Stufen nach unten bei HF und AF und jede rote Stufe bei etCO₂ fehlen: keine geprüfte Quelle (Fragen E2, E5).
 */
export const ERWACHSENE = {
  hf: { gruen: [60, 100], rotAb: 131 },
  af: { gruen: [12, 20], rotAb: 25 },
  rr_sys: { rotBis: 90, gruen: [101, 139], rotAb: 180 },
  rr_dia: { gelbAb: 90, rotAb: 120 },
  spo2: { rotUnter: 85, gruenAb: 94 },
  etco2: { gruen: [35, 45] },
} as const

/** SpO₂ bei Kindern ab dem 2. Lebenstag (4.5): RCUK 2025 Tab. 2 (90–93 % mäßig, unter 90 % schwer), NICE NG254. */
export const SPO2_KINDER = { rotUnter: 90, gruenAb: 94 } as const

/** Temperatur (4.7): RCUK 2025 (Neugeborene 36,5–37,5; Hypothermie unter 35), NICE NG143 und NG254. */
export const TEMP = {
  neugeboren: { gruen: [36.5, 37.5], rotUnter: 36, rotAb: 38 },
  unter3Monaten: { rotUnter: 36, rotAb: 38 },
  unter6Monaten: { rotUnter: 36, gelbAb: 39 },
  unter5Jahren: { rotUnter: 36 },
  ab5Jahren: { rotUnter: 35, gelbUnter: 36 },
} as const

/** Blutzucker ab 1 Monat in mg/dl (4.8): ADA Standards of Care 2026, Abschnitt 6 (54, 70) und 2 (140, 200). */
export const BZ = { rotUnter: 54, gelbUnter: 70, gelbAb: 140, rotAb: 200 } as const

/** GCS-Summe ab 2 Jahren (4.9): NICE NG232 (15 normal, 8 oder weniger Koma). */
export const GCS = { rotBis: 8, gruen: 15 } as const

function perzentil(v: number, [p1, p10, p90, p99]: Perzentilen): Bewertung {
  if (v < p1) return DEUTLICH_NIEDRIG
  if (v < p10) return NIEDRIG
  if (v <= p90) return GRUEN
  if (v <= p99) return HOCH
  return DEUTLICH_HOCH
}

/** P5 und P10 des systolischen Drucks im Alter `monate` (ab 1), auf ganze mmHg, ,5 aufgerundet. */
export function rrSysGrenzen(monate: number): { p5: number; p10: number } | null {
  if (monate < RR_SYS_KINDER[0][0]) return null
  const letzte = RR_SYS_KINDER[RR_SYS_KINDER.length - 1]
  if (monate >= letzte[0]) return { p5: letzte[1], p10: letzte[2] }
  const i = RR_SYS_KINDER.findIndex(([m]) => m > monate)
  const [m0, a5, a10] = RR_SYS_KINDER[i - 1]
  const [m1, b5, b10] = RR_SYS_KINDER[i]
  const t = (monate - m0) / (m1 - m0)
  // Auf 6 Stellen gerundet, damit 82,5 nicht als 82,49999 abgerundet wird
  const ganz = (x: number) => Math.round(Number(x.toFixed(6)))
  return { p5: ganz(a5 + (b5 - a5) * t), p10: ganz(a10 + (b10 - a10) * t) }
}

/** Ein Wert in genau einer Gruppe; `monate` nur für die stetigen Grenzen des Blutdrucks. */
function inGruppe(m: Messwert, v: number, g: GruppenId, monate: number): Bewertung {
  switch (m) {
    case 'hf': {
      if (g !== 'E') return perzentil(v, HF_KINDER[g])
      const e = ERWACHSENE.hf
      return v < e.gruen[0] ? NIEDRIG : v <= e.gruen[1] ? GRUEN : v < e.rotAb ? HOCH : DEUTLICH_HOCH
    }
    case 'af': {
      if (g !== 'E') return perzentil(v, AF_KINDER[g])
      const e = ERWACHSENE.af
      return v < e.gruen[0] ? NIEDRIG : v <= e.gruen[1] ? GRUEN : v < e.rotAb ? HOCH : DEUTLICH_HOCH
    }
    case 'rr_sys': {
      if (g === 'E') {
        const e = ERWACHSENE.rr_sys
        return v <= e.rotBis ? DEUTLICH_NIEDRIG : v < e.gruen[0] ? NIEDRIG : v <= e.gruen[1] ? GRUEN : v < e.rotAb ? HOCH : DEUTLICH_HOCH
      }
      if (NEUGEBOREN.includes(g)) return KEINE
      const p = rrSysGrenzen(monate)
      if (!p) return KEINE
      if (v < p.p5) return DEUTLICH_NIEDRIG
      if (v < p.p10) return NIEDRIG
      return !UNTER_1_JAHR.includes(g) && v >= RR_KINDER_HOCH.sys ? HOCH : KEINE
    }
    case 'rr_dia':
      if (g === 'E') return v >= ERWACHSENE.rr_dia.rotAb ? DEUTLICH_HOCH : v >= ERWACHSENE.rr_dia.gelbAb ? HOCH : KEINE
      return !UNTER_1_JAHR.includes(g) && v >= RR_KINDER_HOCH.dia ? HOCH : KEINE
    case 'spo2': {
      // Am Tag der Geburt gelten Zielwerte je Minute seit der Geburt; die kennt Responda nicht
      if (g === 'N0') return KEINE
      const e = g === 'E' ? ERWACHSENE.spo2 : SPO2_KINDER
      return v < e.rotUnter ? DEUTLICH_NIEDRIG : v < e.gruenAb ? NIEDRIG : GRUEN
    }
    case 'etco2': {
      if (g !== 'E') return KEINE
      const [von, bis] = ERWACHSENE.etco2.gruen
      return v < von ? NIEDRIG : v <= bis ? GRUEN : HOCH
    }
    case 'temp': {
      if (NEUGEBOREN.includes(g)) {
        const t = TEMP.neugeboren
        return v < t.rotUnter ? DEUTLICH_NIEDRIG : v < t.gruen[0] ? NIEDRIG : v <= t.gruen[1] ? GRUEN : v < t.rotAb ? HOCH : DEUTLICH_HOCH
      }
      if (g === 'S1') return v < TEMP.unter3Monaten.rotUnter ? DEUTLICH_NIEDRIG : v >= TEMP.unter3Monaten.rotAb ? DEUTLICH_HOCH : KEINE
      if (g === 'S2') return v < TEMP.unter6Monaten.rotUnter ? DEUTLICH_NIEDRIG : v >= TEMP.unter6Monaten.gelbAb ? HOCH : KEINE
      if (UNTER_2_JAHRE.includes(g) || g === 'K3' || g === 'K4' || g === 'K5') return v < TEMP.unter5Jahren.rotUnter ? DEUTLICH_NIEDRIG : KEINE
      return v < TEMP.ab5Jahren.rotUnter ? DEUTLICH_NIEDRIG : v < TEMP.ab5Jahren.gelbUnter ? NIEDRIG : KEINE
    }
    case 'bz':
      if (NEUGEBOREN.includes(g)) return KEINE
      return v < BZ.rotUnter ? DEUTLICH_NIEDRIG : v < BZ.gelbUnter ? NIEDRIG : v < BZ.gelbAb ? GRUEN : v < BZ.rotAb ? HOCH : DEUTLICH_HOCH
    case 'gcs':
      // Unter 2 Jahren verlangt NICE die Kinder-GCS; ob sie benutzt wurde, hält der Bogen nicht fest (E9)
      if (UNTER_2_JAHRE.includes(g)) return KEINE
      return v <= GCS.rotBis ? DEUTLICH_NIEDRIG : v < GCS.gruen ? NIEDRIG : GRUEN
  }
}

// ── Alter (3.2 bis 3.4) ─────────────────────────────────────────────────────────────────────────

/**
 * Ein bekanntes Alter als Spanne: Tage und Monate seit der Geburt, „von“ gehört dazu, „bis“ nicht. Bei einem genauen
 * Geburtsdatum fallen beide zusammen (genau). Monate sind Kalendermonate, der angebrochene als Bruchteil.
 */
export type Alter = {
  vonTage: number; bisTage: number
  vonMonate: number; bisMonate: number
  genau: boolean
  /** Für die Anzeige: „4 Monate“, „7 Jahre“, „1. bis 7. Lebenstag“ */
  text: string
  geschaetzt: boolean
}

const TAG_MS = 86_400_000

function tagUtc(s: unknown): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? '').trim())
  if (!m) return null
  const [j, mo, t] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(j, mo - 1, t))
  return d.getUTCFullYear() === j && d.getUTCMonth() === mo - 1 && d.getUTCDate() === t ? d.getTime() : null
}

/** Monate vom Geburtstag bis zum Tag, der angebrochene Monat als Bruchteil. Der 31. zählt am Monatsletzten als erreicht. */
function monateZwischen(geb: number, am: number): number {
  const g = new Date(geb), a = new Date(am)
  const plus = (n: number) => {
    const letzter = new Date(Date.UTC(g.getUTCFullYear(), g.getUTCMonth() + n + 1, 0)).getUTCDate()
    return Date.UTC(g.getUTCFullYear(), g.getUTCMonth() + n, Math.min(g.getUTCDate(), letzter))
  }
  let n = (a.getUTCFullYear() - g.getUTCFullYear()) * 12 + a.getUTCMonth() - g.getUTCMonth()
  if (plus(n) > am) n--
  const start = plus(n), ende = plus(n + 1)
  return n + (am - start) / (ende - start)
}

const mehrzahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`

function textAusMonaten(monate: number, tage: number): string {
  if (monate < 1) return tage === 0 ? 'am Tag der Geburt' : mehrzahl(tage, 'Tag', 'Tage')
  if (monate < 24) return mehrzahl(Math.floor(monate), 'Monat', 'Monate')
  return mehrzahl(Math.floor(monate / 12), 'Jahr', 'Jahre')
}

/** Alter aus dem Geburtsdatum am Tag der Messung (JJJJ-MM-TT); null, wenn eins fehlt oder die Geburt danach liegt. */
export function alterAusGeburt(gebdatum: unknown, am: unknown, geschaetzt = false): Alter | null {
  const g = tagUtc(gebdatum), a = tagUtc(am)
  if (g === null || a === null || g > a) return null
  const tage = Math.round((a - g) / TAG_MS)
  const monate = monateZwischen(g, a)
  if (monate / 12 > 130) return null
  return { vonTage: tage, bisTage: tage, vonMonate: monate, bisMonate: monate, genau: true, text: textAusMonaten(monate, tage), geschaetzt }
}

/**
 * Alter aus Zahl und Einheit: DIVI Jahre, Monate, Tage; ÄLRD-Bogen Jahre, „1-7 Tg“, „8-28 Tg“ (dort auch ohne Zahl).
 * Fehlt die Einheit, gelten Jahre: So ist das Feld auf dem Bogen beschriftet.
 */
export function alterAusAngabe(wert: unknown, einheit: unknown, geschaetzt = false): Alter | null {
  const e = String(einheit ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  if (e === '1_7_tg') return tageSpanne(0, 7, '1. bis 7. Lebenstag', geschaetzt)
  if (e === '8_28_tg') return tageSpanne(7, 28, '8. bis 28. Lebenstag', geschaetzt)
  const t = String(wert ?? '').trim()
  if (!/^\d{1,5}$/.test(t)) return null
  const n = Number(t)
  if (e === 'tage' || e === 'tag') return n > 130 * 366 ? null : tageSpanne(n, n + 1, mehrzahl(n, 'Tag', 'Tage'), geschaetzt)
  const monate = e === 'monate' || e === 'monat'
  if (!monate && e !== '' && e !== 'jahre' && e !== 'jahr') return null
  const vonM = monate ? n : n * 12, bisM = monate ? n + 1 : (n + 1) * 12
  if (vonM / 12 > 130) return null
  return {
    vonMonate: vonM, bisMonate: bisM,
    // Untergrenze in Tagen nur für den Tag der Geburt nötig; ein Monat hat mindestens 28 Tage
    vonTage: vonM * 28, bisTage: bisM * 31,
    genau: false, text: monate ? mehrzahl(n, 'Monat', 'Monate') : mehrzahl(n, 'Jahr', 'Jahre'), geschaetzt,
  }
}

function tageSpanne(von: number, bis: number, text: string, geschaetzt: boolean): Alter {
  // Wie viele Monate n Tage sind, hängt vom Monat ab (28 bis 31): die Spanne so weit, dass keine Gruppe fehlt
  return { vonTage: von, bisTage: bis, vonMonate: von / 31, bisMonate: bis / 28, genau: false, text, geschaetzt }
}

export type Werte = Record<string, unknown>

/**
 * Das Alter eines Protokolls: Geburtsdatum am Einsatztag (ersatzweise `heute`), sonst Alter mit Einheit, sonst das
 * Feld „Alter“ des alten Formulars (Jahre). null heißt unbekannt: keine Farbe.
 */
export function alterAusWerten(werte: Werte, heute: string): Alter | null {
  const geschaetzt = Boolean(werte.gebdatum_geschaetzt || werte.alter_geschaetzt)
  const am = tagUtc(werte.einsatz_datum) !== null ? werte.einsatz_datum : heute
  if (tagUtc(werte.gebdatum) !== null) return alterAusGeburt(werte.gebdatum, am, geschaetzt)
  return alterAusAngabe(werte.alter_wert, werte.alter_einheit, geschaetzt)
    ?? alterAusAngabe(werte.alter, 'jahre', geschaetzt)
}

/** Der heutige Tag in Deutschland als JJJJ-MM-TT. */
export function heuteBerlin(jetzt = Date.now()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(jetzt))
}

type Teilspanne = { gruppe: Gruppe; vonMonate: number; bisMonate: number }

/** Alle Gruppen, die das Alter berührt, mit dem Teil der Spanne, der in ihnen liegt. */
function beruehrteGruppen(a: Alter): Teilspanne[] {
  const aus: Teilspanne[] = []
  for (const g of GRUPPEN) {
    if (g.id === 'N0') {
      if (a.vonTage < 1) aus.push({ gruppe: g, vonMonate: a.vonMonate, bisMonate: a.vonMonate })
      continue
    }
    if (g.id === 'N1' && (a.genau ? a.vonTage < 1 : a.bisTage <= 1)) continue
    const drin = a.genau ? a.vonMonate >= g.von && a.vonMonate < g.bis : a.vonMonate < g.bis && a.bisMonate > g.von
    if (drin) aus.push({ gruppe: g, vonMonate: Math.max(a.vonMonate, g.von), bisMonate: Math.min(a.bisMonate, g.bis) })
  }
  return aus
}

/** Name der Altersgruppe, wenn das Alter genau in einer liegt. */
export function gruppeVon(a: Alter | null): Gruppe | null {
  const g = a ? beruehrteGruppen(a) : []
  return g.length === 1 ? g[0].gruppe : null
}

// ── Eingabeprüfung (2.5, E12) ───────────────────────────────────────────────────────────────────

/** Eine Zahl aus der Eingabe („36,8“), sonst null. */
export function zahlLesen(roh: unknown): number | null {
  const t = String(roh ?? '').trim().replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null
  return Number(t)
}

/**
 * Was überhaupt gemessen werden kann, wie `min`/`max` im Katalog. Kein Normbereich: Die Grenzen gelten für jedes Alter
 * und jeden Zustand; wer sie enger zieht, macht daraus eine Bewertung.
 */
const MESSBAR: Record<Messwert, { min: number; max: number; ganz: boolean }> = {
  hf: { min: 0, max: 300, ganz: true }, af: { min: 0, max: 80, ganz: true },
  rr_sys: { min: 0, max: 300, ganz: true }, rr_dia: { min: 0, max: 200, ganz: true },
  spo2: { min: 0, max: 100, ganz: true }, etco2: { min: 0, max: 150, ganz: true },
  temp: { min: 20, max: 45, ganz: false }, bz: { min: 0, max: 1000, ganz: true }, gcs: { min: 3, max: 15, ganz: true },
}

export const UNGEWOEHNLICH = 'ungewöhnlich, bitte prüfen'
export const EINHEIT_BZ = 'Einheit mg/dl?'

/** Das andere Feld desselben Blutdrucks (systolisch ↔ diastolisch), in jeder Schreibweise. */
export function partnerFeld(feldId: string): string | null {
  if (/_sys$/.test(feldId)) return feldId.replace(/_sys$/, '_dia')
  if (/_dia$/.test(feldId)) return feldId.replace(/_dia$/, '_sys')
  return null
}

/**
 * Hinweis zur Eingabe, unabhängig vom Alter, oder null: außerhalb des Messbaren, ein Komma, wo ganze Zahlen abgelesen
 * werden, systolisch nicht über diastolisch. `partner` ist der Wert des anderen Blutdruckfelds.
 */
export function pruefhinweis(feldId: string, roh: unknown, partner?: unknown): string | null {
  const m = messwertVon(feldId)
  const t = String(roh ?? '').trim()
  if (!m || t === '') return null
  const v = zahlLesen(roh)
  if (v === null) return UNGEWOEHNLICH
  const g = MESSBAR[m]
  if (m === 'bz' && (!Number.isInteger(v) || (v > 0 && v < 30))) return EINHEIT_BZ
  if (v < g.min || v > g.max || (g.ganz && !Number.isInteger(v))) return UNGEWOEHNLICH
  if (m === 'rr_sys' || m === 'rr_dia') {
    const p = zahlLesen(partner)
    if (p !== null && (m === 'rr_sys' ? v <= p : p <= v)) return UNGEWOEHNLICH
  }
  return null
}

/**
 * Wurde SpO₂ unter Sauerstoff gemessen? Der Erstbefund hat dafür eine Auswahl (raumluft, o2_gabe), die Übergabe eine
 * Schreiblinie („unter O2-Gabe“, „15 l/min“, „ja“).
 */
export function unterSauerstoff(angabe: unknown): boolean {
  const t = String(angabe ?? '').trim().toLowerCase()
  if (!t || /raum|nein|ohne|kein/.test(t)) return false
  return /o2|o₂|sauerstoff|^ja\b|\d\s*l\b/.test(t)
}

// ── Bewertung ───────────────────────────────────────────────────────────────────────────────────

const gleich = (a: Bewertung, b: Bewertung) => a.stufe === b.stufe && a.wort === b.wort

/**
 * Die Ampel für ein Feld. Keine Farbe ohne Alter, bei einem Wert, den es so nicht gibt, und wenn eine Altersspanne
 * mehrere Gruppen berührt, die Verschiedenes ergeben (`uneinig`: dann hilft ein genaueres Alter).
 */
export function vitalAmpel(feldId: string, roh: unknown, alter: Alter | null, partner?: unknown): Bewertung & { uneinig: boolean } {
  const keine = { ...KEINE, uneinig: false }
  const m = messwertVon(feldId)
  const v = zahlLesen(roh)
  if (!m || v === null || !alter) return keine
  const hinweis = pruefhinweis(feldId, roh, partner)
  // Ein niedriger ganzer BZ kann echt sein: Farbe und Frage nach der Einheit zugleich
  if (hinweis && !(hinweis === EINHEIT_BZ && Number.isInteger(v))) return keine
  const ergebnisse: Bewertung[] = []
  for (const s of beruehrteGruppen(alter)) {
    ergebnisse.push(inGruppe(m, v, s.gruppe.id, s.vonMonate))
    if (s.bisMonate !== s.vonMonate) ergebnisse.push(inGruppe(m, v, s.gruppe.id, s.bisMonate))
  }
  if (ergebnisse.length === 0) return keine
  if (ergebnisse.every((e) => gleich(e, ergebnisse[0]))) return { ...ergebnisse[0], uneinig: false }
  return { ...KEINE, uneinig: true }
}

/** Ein Satz über den Messwerten: für welches Alter die Farben gelten oder warum es keine gibt. */
export function ampelSatz(alter: Alter | null): string {
  if (!alter) return 'Ohne Alter keine Farben. Geburtsdatum oder Alter eintragen.'
  const g = gruppeVon(alter)
  const zusatz = alter.geschaetzt ? ', Alter geschätzt' : ''
  if (g?.id === 'E') return `Farben für Erwachsene${zusatz}.`
  return `Farben für das Alter: ${alter.text}${zusatz}.${g ? '' : ' Genauer mit Monaten oder Geburtsdatum.'}`
}

/** Fester Hinweis beim Blutdruck von Kindern (7.1 Nr. 10): Hypotonie ist bei ihnen ein spätes Zeichen. */
export const SCHOCK_HINWEIS = 'Beim Kind schließt ein normaler Blutdruck einen Schock nicht aus.'

export function istKind(alter: Alter | null): boolean {
  return Boolean(alter) && (alter as Alter).vonMonate < 216
}
