// Einsatzstunden je Person und Jahr, Übersicht für die Kommandantin oder den Kommandanten, CSV und
// Bescheinigung für den Arbeitgeber. Reine Rechnung, deutsche Zeit (Jahres- und Monatsgrenzen nach
// Europe/Berlin, unabhängig vom Gerät).
//
// - Zählt: bestätigt und korrigiert (mit den korrigierten Werten); offen steht getrennt; abgelehnt zählt nie.
// - Überschneiden sich Einträge einer Person, zählt die Zeit einmal (Vereinigung), und die Überschneidung wird
//   gemeldet. Offene Stunden sind die offene Zeit, die nicht schon bestätigt zählt.
// - Ein Eintrag über Silvester zählt anteilig in beiden Jahren (Stunden), ein Einsatz einmal: im Jahr des
//   ersten zählenden Eintrags der Person. Zwei Schichten in einem Einsatz sind ein Einsatz.
// - Ist ein Konto gelöscht, bleibt die Person mit dem Namen aus dem Eintrag (user_name).
// - Einträge zu einem Probealarm (einsatz_probe, vom Server gesetzt) zählen nirgends: nicht in Stunden, Übersicht,
//   CSV, „Deine Einsätze“ und Bescheinigung (Owner 10.12.2026).
// Prüffälle: selbsttest.ts (Abschnitt Stunden).

import { csvText } from '../csv'
import { funktionName, statusText, ueberschneidungen, zaehlt, type Ueberschneidung } from './anwesenheit'
import { einzeilig, txt } from './text'
import type { EdAnwesenheit } from './typen'
import { datumBerlin, jahrGrenzen, berlinTeile, monatGrenzen, MINUTE, STUNDE, uhrzeitBerlin, zeitMs } from './zeit'

export { jahrGrenzen }

export type Intervall = [number, number]

/** Ohne Einträge zu einem Probealarm (einsatz_probe): Sie zählen in keiner Stunden-Übersicht, Bescheinigung oder Statistik. */
export function ohneProbeEintraege<T extends Partial<EdAnwesenheit>>(liste: T[] | null | undefined): T[] {
  return (liste || []).filter(e => !!e && e.einsatz_probe !== true)
}

/** Intervalle vereinigen: sortiert, überlappende und aneinanderstoßende zusammengefasst, leere weg. */
export function vereinigen(intervalle: Intervall[]): Intervall[] {
  const s = intervalle
    .filter(i => Array.isArray(i) && Number.isFinite(i[0]) && Number.isFinite(i[1]) && i[1] > i[0])
    .map(i => [i[0], i[1]] as Intervall)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const aus: Intervall[] = []
  for (const i of s) {
    const letzt = aus[aus.length - 1]
    if (letzt && i[0] <= letzt[1]) letzt[1] = Math.max(letzt[1], i[1])
    else aus.push(i)
  }
  return aus
}

/** Summe der Längen (ms) */
export function summe(intervalle: Intervall[]): number {
  return intervalle.reduce((n, i) => n + (i[1] - i[0]), 0)
}

/** Auf [von, bis) beschneiden */
export function schneiden(intervalle: Intervall[], von: number, bis: number): Intervall[] {
  const aus: Intervall[] = []
  for (const i of intervalle) {
    const a = Math.max(i[0], von)
    const b = Math.min(i[1], bis)
    if (b > a) aus.push([a, b])
  }
  return aus
}

/** a ohne b (beide vereinigt) */
export function abziehen(a: Intervall[], b: Intervall[]): Intervall[] {
  let rest = vereinigen(a)
  for (const x of vereinigen(b)) {
    const neu: Intervall[] = []
    for (const i of rest) {
      if (x[1] <= i[0] || x[0] >= i[1]) { neu.push(i); continue }
      if (x[0] > i[0]) neu.push([i[0], x[0]])
      if (x[1] < i[1]) neu.push([x[1], i[1]])
    }
    rest = neu
  }
  return rest
}

function intervallVon(e: Partial<EdAnwesenheit>): Intervall | null {
  const v = zeitMs(e.von)
  const b = zeitMs(e.bis)
  return v !== null && b !== null && b > v ? [v, b] : null
}

const zahl2 = (ms: number) => Math.round((ms / STUNDE) * 100) / 100

/** Stunden mit Komma und zwei Stellen: „3,50“ (für Tabellen und CSV). */
export function stundenDezimal(ms: number): string {
  return zahl2(ms).toFixed(2).replace('.', ',')
}

/** Dauer zum Lesen: „2 Std. 27 Min.“, „45 Min.“, „3 Std.“ */
export function dauerText(ms: number): string {
  const min = Math.round(Math.max(0, ms) / MINUTE)
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} Min.`
  return m ? `${h} Std. ${m} Min.` : `${h} Std.`
}

/** Beginn eines Einsatzes für die Zählung: Kopie im Eintrag, sonst der früheste Beginn der Einträge */
function einsatzStart(eintraege: Partial<EdAnwesenheit>[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const e of eintraege) {
    const id = txt(e.einsatz_id)
    if (!id) continue
    const t = zeitMs(e.einsatz_beginn) ?? zeitMs(e.von)
    if (t === null) continue
    const bisher = m.get(id)
    if (bisher === undefined || t < bisher) m.set(id, t)
  }
  return m
}

export interface JahrStunden {
  jahr: number
  /** Bestätigte Zeit (ms) und Stunden mit zwei Stellen */
  bestaetigtMs: number
  stundenBestaetigt: number
  /** Offene Zeit, die nicht schon bestätigt zählt */
  offenMs: number
  stundenOffen: number
  /** Einsätze mit zählendem Eintrag (der erste beginnt in diesem Jahr) */
  einsaetze: number
  /** Einsätze nur mit offenen Einträgen */
  einsaetzeOffen: number
  atemschutzEinsaetze: number
  atemschutzMinuten: number
  ueberschneidungen: Ueberschneidung[]
}

/**
 * Stunden einer Person in einem Jahr (deutsche Zeit). eintraege: die Einträge dieser einen Person
 * (aus einsatz_anwesenheit, beliebige Jahre).
 */
export function stundenJeJahr(alle: Partial<EdAnwesenheit>[], jahr: number): JahrStunden {
  const eintraege = ohneProbeEintraege(alle)
  const g = jahrGrenzen(jahr)
  const ja: Intervall[] = []
  const offen: Intervall[] = []
  for (const e of eintraege) {
    const i = intervallVon(e)
    if (!i) continue
    const z = zaehlt(e)
    if (z === 'ja') ja.push(i)
    else if (z === 'offen') offen.push(i)
  }
  const jaJahr = schneiden(vereinigen(ja), g.von, g.bis)
  const offenJahr = abziehen(schneiden(vereinigen(offen), g.von, g.bis), jaJahr)
  const bestaetigtMs = summe(jaJahr)
  const offenMs = summe(offenJahr)

  // Einsätze: im Jahr des ersten zählenden (bzw. offenen) Eintrags je Einsatz
  const erster = (art: 'ja' | 'offen') => {
    const m = new Map<string, Partial<EdAnwesenheit>[]>()
    for (const e of eintraege) {
      if (zaehlt(e) !== art || !txt(e.einsatz_id)) continue
      const l = m.get(txt(e.einsatz_id)) ?? []
      l.push(e)
      m.set(txt(e.einsatz_id), l)
    }
    return m
  }
  const imJahr = (l: Partial<EdAnwesenheit>[]) => {
    const t = Math.min(...l.map(e => zeitMs(e.von) ?? Infinity))
    return t >= g.von && t < g.bis
  }
  const jaJe = erster('ja')
  const offenJe = erster('offen')
  let einsaetze = 0
  let atemschutzEinsaetze = 0
  for (const l of jaJe.values()) {
    if (!imJahr(l)) continue
    einsaetze++
    if (l.some(e => e.atemschutz === true)) atemschutzEinsaetze++
  }
  let einsaetzeOffen = 0
  for (const [id, l] of offenJe) if (!jaJe.has(id) && imJahr(l)) einsaetzeOffen++

  let atemschutzMinuten = 0
  for (const e of eintraege) {
    if (zaehlt(e) !== 'ja' || e.atemschutz !== true) continue
    const v = zeitMs(e.von)
    if (v === null || v < g.von || v >= g.bis) continue
    const m = Number(e.atemschutz_minuten)
    if (Number.isFinite(m) && m > 0) atemschutzMinuten += m
  }

  const ueb = ueberschneidungen(eintraege).filter(u => {
    const a = eintraege.find(e => e.id === u.a)
    const v = a ? zeitMs(a.von) : null
    return v !== null && v < g.bis && (zeitMs(a!.bis) ?? 0) > g.von
  })

  return {
    jahr, bestaetigtMs, stundenBestaetigt: zahl2(bestaetigtMs), offenMs, stundenOffen: zahl2(offenMs),
    einsaetze, einsaetzeOffen, atemschutzEinsaetze, atemschutzMinuten, ueberschneidungen: ueb,
  }
}

export interface EinsatzZeile {
  einsatz_id: string
  nummer: string
  stichwort: string
  /** Beginn des ersten Eintrags (PocketBase-Format) */
  beginn: string
  /** Zählende Zeit (bestätigt, korrigiert) und offene Zeit dieses Einsatzes, je vereinigt */
  bestaetigtMs: number
  offenMs: number
  atemschutz: boolean
  /** Die Einträge (auch abgelehnte), nach Beginn */
  eintraege: Partial<EdAnwesenheit>[]
}

/**
 * „Deine Einsätze“ einer Person in einem Jahr: je Einsatz eine Zeile mit allen eigenen Einträgen (auch abgelehnten),
 * zählender und offener Zeit; neueste zuerst. Ein Einsatz gehört in das Jahr seines ersten Eintrags.
 */
export function eigeneEinsaetze(alle: Partial<EdAnwesenheit>[], jahr: number): EinsatzZeile[] {
  const eintraege = ohneProbeEintraege(alle)
  const g = jahrGrenzen(jahr)
  const je = new Map<string, Partial<EdAnwesenheit>[]>()
  for (const e of eintraege || []) {
    const id = txt(e && e.einsatz_id)
    if (!id || !intervallVon(e)) continue
    const l = je.get(id) ?? []
    l.push(e)
    je.set(id, l)
  }
  const zeilen: EinsatzZeile[] = []
  for (const [id, l] of je) {
    l.sort((a, b) => (zeitMs(a.von) ?? 0) - (zeitMs(b.von) ?? 0) || txt(a.id).localeCompare(txt(b.id)))
    const erster = zeitMs(l[0].von) as number
    if (erster < g.von || erster >= g.bis) continue
    const ja = vereinigen(l.filter(e => zaehlt(e) === 'ja').map(intervallVon) as Intervall[])
    const offen = abziehen(l.filter(e => zaehlt(e) === 'offen').map(intervallVon) as Intervall[], ja)
    const neuester = l.map(e => e).sort((a, b) => txt(b.updated || b.created).localeCompare(txt(a.updated || a.created)))[0]
    zeilen.push({
      einsatz_id: id,
      nummer: txt(neuester.einsatz_nummer),
      stichwort: txt(neuester.einsatz_stichwort),
      beginn: txt(l[0].von),
      bestaetigtMs: summe(ja),
      offenMs: summe(offen),
      atemschutz: l.some(e => zaehlt(e) !== 'nein' && e.atemschutz === true),
      eintraege: l,
    })
  }
  return zeilen.sort((a, b) => (zeitMs(b.beginn) ?? 0) - (zeitMs(a.beginn) ?? 0) || a.einsatz_id.localeCompare(b.einsatz_id))
}

export interface PersonZeile extends JahrStunden {
  user_id: string
  name: string
}

export interface MonatZeile {
  monat: number
  /** Einsätze, deren Beginn in diesem Monat liegt (mit mindestens einem zählenden Eintrag) */
  einsaetze: number
  /** Summe der bestätigten Stunden aller Personen in diesem Monat */
  personenStunden: number
  personenMs: number
}

export interface Uebersicht {
  jahr: number
  personen: PersonZeile[]
  monate: MonatZeile[]
  summe: { einsaetze: number; personenStunden: number; personenStundenOffen: number }
}

/**
 * Übersicht eines Jahres für die Führung: je Person Einsätze, Stunden (bestätigt, offen), Atemschutz und
 * Überschneidungen, nach Namen sortiert; je Monat Einsätze und Personenstunden.
 * namen: aktuelle Namen der Konten (Kennung → Name); fehlt ein Konto (gelöscht), gilt user_name aus dem Eintrag.
 */
export function uebersicht(alle: Partial<EdAnwesenheit>[], jahr: number, namen: Record<string, string> = {}): Uebersicht {
  const eintraege = ohneProbeEintraege(alle)
  const je = new Map<string, Partial<EdAnwesenheit>[]>()
  for (const e of eintraege) {
    const u = txt(e.user_id)
    if (!u) continue
    const l = je.get(u) ?? []
    l.push(e)
    je.set(u, l)
  }
  const personen: PersonZeile[] = []
  for (const [u, l] of je) {
    const s = stundenJeJahr(l, jahr)
    if (!s.bestaetigtMs && !s.offenMs && !s.einsaetze && !s.einsaetzeOffen) continue
    const ausEintrag = [...l].sort((a, b) => txt(b.updated || b.created).localeCompare(txt(a.updated || a.created))).map(e => einzeilig(e.user_name)).find(Boolean)
    const name = einzeilig(Object.prototype.hasOwnProperty.call(namen, u) ? namen[u] : '') || ausEintrag || 'Unbekannt'
    personen.push({ ...s, user_id: u, name })
  }
  personen.sort((a, b) => a.name.localeCompare(b.name, 'de') || a.user_id.localeCompare(b.user_id))

  const starts = einsatzStart(eintraege.filter(e => zaehlt(e) === 'ja'))
  const monate: MonatZeile[] = []
  for (let m = 1; m <= 12; m++) {
    const g = monatGrenzen(jahr, m)
    let einsaetze = 0
    for (const t of starts.values()) if (t >= g.von && t < g.bis) einsaetze++
    let ms = 0
    for (const l of je.values()) {
      const ja = l.filter(e => zaehlt(e) === 'ja').map(intervallVon).filter((i): i is Intervall => !!i)
      ms += summe(schneiden(vereinigen(ja), g.von, g.bis))
    }
    monate.push({ monat: m, einsaetze, personenStunden: zahl2(ms), personenMs: ms })
  }
  const gesamtMs = personen.reduce((n, p) => n + p.bestaetigtMs, 0)
  const offenMs = personen.reduce((n, p) => n + p.offenMs, 0)
  return {
    jahr,
    personen,
    monate,
    summe: { einsaetze: monate.reduce((n, m) => n + m.einsaetze, 0), personenStunden: zahl2(gesamtMs), personenStundenOffen: zahl2(offenMs) },
  }
}

/** Zeilen der Übersicht für die CSV (erste Zeile: Kopf). Mit csvText (src/lib/csv.ts) zur Datei. */
export function csvZeilen(u: Uebersicht): string[][] {
  const kopf = ['Person', 'Einsätze', 'Stunden bestätigt', 'Stunden offen', 'Einsätze unter Atemschutz', 'Minuten unter Atemschutz', 'Überschneidungen']
  return [kopf, ...u.personen.map(p => [
    p.name, String(p.einsaetze), stundenDezimal(p.bestaetigtMs), stundenDezimal(p.offenMs),
    String(p.atemschutzEinsaetze), String(p.atemschutzMinuten), String(p.ueberschneidungen.length),
  ])]
}

/** Alle Einträge eines Jahres als CSV-Zeilen (für die Führung): je Eintrag eine Zeile, nach Beginn. */
export function csvEintraege(alle: Partial<EdAnwesenheit>[], jahr: number, namen: Record<string, string> = {}): string[][] {
  const eintraege = ohneProbeEintraege(alle)
  const g = jahrGrenzen(jahr)
  const kopf = ['Datum', 'Einsatznummer', 'Stichwort', 'Person', 'Funktion', 'Atemschutz (Minuten)', 'Fahrzeug', 'Von', 'Bis', 'Stunden', 'Status']
  const zeilen = eintraege
    .map(e => ({ e, i: intervallVon(e) }))
    .filter((x): x is { e: Partial<EdAnwesenheit>; i: Intervall } => !!x.i && x.i[0] < g.bis && x.i[1] > g.von)
    .sort((a, b) => a.i[0] - b.i[0] || txt(a.e.id).localeCompare(txt(b.e.id)))
    .map(({ e, i }) => [
      datumBerlin(i[0]), txt(e.einsatz_nummer), txt(e.einsatz_stichwort),
      einzeilig(namen[txt(e.user_id)]) || einzeilig(e.user_name) || 'Unbekannt',
      funktionName(txt(e.funktion)), e.atemschutz === true ? String(Number(e.atemschutz_minuten) || 0) : '',
      txt(e.fahrzeug_name) || (txt(e.ohne_fahrzeug) ? 'ohne Fahrzeug' : ''),
      `${datumBerlin(i[0])} ${uhrzeitBerlin(i[0])}`, `${datumBerlin(i[1])} ${uhrzeitBerlin(i[1])}`,
      stundenDezimal(i[1] - i[0]), statusText(e),
    ])
  return [kopf, ...zeilen]
}

/** CSV-Text (BOM, Semikolon, CRLF, Formelschutz) */
export function csvAus(zeilen: string[][]): string {
  return csvText(zeilen)
}

export interface BescheinigungZeile {
  datum: string
  von: string
  /** Uhrzeit, bei einem anderen Tag mit Datum davor */
  bis: string
  dauer: string
  dauerMs: number
  nummer: string
}

/**
 * Zeilen einer Bescheinigung für den Arbeitgeber (Owner 05.12.2026): Datum, von, bis, Dauer, Einsatznummer.
 * Kein Stichwort, kein Ort. Nur zählende Einträge (bestätigt, korrigiert) einer Person, die im Zeitraum
 * [von, bis) beginnen, nach Beginn sortiert; überschneidende Einträge zählen in der Summe einmal.
 */
export function bescheinigung(alle: Partial<EdAnwesenheit>[], von: number, bis: number): { zeilen: BescheinigungZeile[]; summeMs: number; summe: string } {
  const eintraege = ohneProbeEintraege(alle)
  const gezaehlt = eintraege
    .filter(e => zaehlt(e) === 'ja')
    .map(e => ({ e, i: intervallVon(e) }))
    .filter((x): x is { e: Partial<EdAnwesenheit>; i: Intervall } => !!x.i && x.i[0] >= von && x.i[0] < bis)
    .sort((a, b) => a.i[0] - b.i[0] || txt(a.e.id).localeCompare(txt(b.e.id)))
  const zeilen = gezaehlt.map(({ e, i }) => {
    const gleicherTag = berlinTeile(i[0]).tag === berlinTeile(i[1]).tag
    return {
      datum: datumBerlin(i[0]),
      von: uhrzeitBerlin(i[0]),
      bis: gleicherTag ? uhrzeitBerlin(i[1]) : `${datumBerlin(i[1])} ${uhrzeitBerlin(i[1])}`,
      dauer: dauerText(i[1] - i[0]),
      dauerMs: i[1] - i[0],
      nummer: txt(e.einsatz_nummer),
    }
  })
  const summeMs = summe(vereinigen(gezaehlt.map(x => x.i)))
  return { zeilen, summeMs, summe: dauerText(summeMs) }
}
