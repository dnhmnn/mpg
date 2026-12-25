// Zwei Fassungen desselben Protokolls zusammenführen.
//
// Im Sanitätsdienst schreiben mehrere am selben Fall, auch ohne Netz. Wer speichert, kennt den Stand, von dem er
// ausging (basis), seinen eigenen (meins) und den inzwischen gespeicherten (anderes). Regeln:
//
//   - Hat nur eine Seite etwas geändert, gilt diese Änderung. Leeren ist auch eine Änderung.
//   - Haben beide dasselbe Feld verschieden geändert, entscheidet ein Mensch: Der gespeicherte Stand bleibt vorerst
//     stehen, der eigene steht im Konflikt daneben. Nichts geht still verloren, nichts wird geraten.
//   - Was zusammen erhoben wird (GCS, Blutdruck, Adresse, Alter …), bleibt zusammen. Einzeln gemischt ergäbe sich ein
//     Befund, den niemand erhoben hat: Augen von der einen, Motorik von der anderen, die Summe von keiner.
//   - Maßnahmen und Messwerte im Verlauf werden Eintrag für Eintrag vereint, die Felder des Bogens dazu nachgezogen.

import { aelrdFeld } from '../../../katalog/aelrd'
import { MASSNAHMEN_KATEGORIEN, artText } from '../../../katalog/massnahmenArten'
import { gcsFelder } from '../../../katalog/gcs'
import { newId } from '../../../lib/ids'
import type { Werte } from './DokuFeld'
import {
  DELEGATIONEN, TRENNER, delegationenNachziehen, massnahmeStreichen, massnahmenLesen, zeile, type Massnahme,
} from './massnahmen'
import { verlaufStreichen } from './verlauf'

type Eintrag = { id: string } & Record<string, unknown>
export type Liste = 'massnahmen' | 'verlauf'

export type Konflikt =
  /** Felder, die beide Seiten verschieden geändert haben; mehrere, wenn sie zusammengehören. */
  | { art: 'felder'; felder: string[]; basis: Werte; meins: Werte; anderes: Werte }
  /** Ein Eintrag, den beide Seiten verschieden geändert haben; null heißt: dort gestrichen. */
  | { art: 'eintrag'; liste: Liste; id: string; meins: Eintrag | null; anderes: Eintrag | null }

const mitUebergabe = (felder: string[]) => [felder, felder.map((f) => `ub_${f}`)]

/** Felder, die nur gemeinsam einen Sinn ergeben. */
export const EINHEITEN: readonly string[][] = [
  gcsFelder(), gcsFelder('ub_'),
  ...mitUebergabe(['nibp_sys', 'nibp_dia']),
  ...mitUebergabe(['ibp_sys', 'ibp_dia']),
  ...mitUebergabe(['spo2', 'spo2_mit_o2']),
  ...mitUebergabe(['temp', 'temp_ort']),
  ...mitUebergabe(['schmerz', 'schmerz_nicht_beurteilbar', 'schmerz_tolerabel']),
  ['gebdatum', 'gebdatum_geschaetzt', 'alter_wert', 'alter_einheit', 'alter_geschaetzt'],
  ...['transport_von', 'transport_ziel'].map((f) => [f, `${f}_strasse`, `${f}_plz`, `${f}_ort`]),
  ['symptombeginn', 'symptombeginn_geschaetzt'],
  ['tracerdiagnose', 'fuehrende_diagnose'],
  ['keine_medikation', 'medikation'],
  ['mannschaft', 'mannschaft_tf', 'mannschaft_1', 'mannschaft_2', 'mannschaft_3'],
  ['unterschrift', 'signature'],
]

const einheitVon = new Map<string, string[]>(EINHEITEN.flatMap((e) => e.map((f) => [f, e] as const)))
const LISTEN: readonly Liste[] = ['massnahmen', 'verlauf']
const VERBOTEN = '__proto__'

// ── Vergleichen ─────────────────────────────────────────────────────────────────────────────────

const leer = (w: unknown) =>
  w === undefined || w === null || w === false || (typeof w === 'string' && w.trim() === '') || (Array.isArray(w) && w.length === 0)

/** Ein Wert als vergleichbarer Text: leer ist leer, 5 ist „5“, Kreuze ohne Reihenfolge, Objekte ohne leere Teile. */
function form(w: unknown): string {
  if (leer(w)) return ''
  if (Array.isArray(w)) {
    return w.every((x) => typeof x !== 'object') ? JSON.stringify(w.map(String).sort()) : JSON.stringify(w.map(form))
  }
  if (typeof w === 'object') {
    const o = w as Record<string, unknown>
    const teile = Object.keys(o).sort().map((k) => [k, form(o[k])]).filter(([, v]) => v !== '')
    return teile.length === 0 ? '' : JSON.stringify(teile)
  }
  return typeof w === 'string' ? w.trim() : String(w)
}

export function gleich(a: unknown, b: unknown): boolean {
  return form(a) === form(b)
}

function auswahl(w: Werte, felder: string[]): Werte {
  const aus: Werte = {}
  for (const f of felder) if (Object.prototype.hasOwnProperty.call(w, f)) aus[f] = w[f]
  return aus
}

function uebernehmen(ziel: Werte, quelle: Werte, felder: string[]): void {
  for (const f of felder) {
    if (Object.prototype.hasOwnProperty.call(quelle, f)) ziel[f] = quelle[f]
    else delete ziel[f]
  }
}

// ── Listen ──────────────────────────────────────────────────────────────────────────────────────

function eintraegeLesen(w: Werte, liste: Liste): Eintrag[] {
  const l = w[liste]
  if (!Array.isArray(l)) return []
  return l.filter((e): e is Eintrag => Boolean(e) && typeof e === 'object' && typeof (e as Eintrag).id === 'string')
}

/** Einträge vereinen: Reihenfolge des gespeicherten Stands, danach die eigenen neuen. */
function listeVereinen(liste: Liste, basis: Eintrag[], meins: Eintrag[], anderes: Eintrag[]): { eintraege: Eintrag[]; konflikte: Konflikt[] } {
  const finde = (l: Eintrag[], id: string) => l.find((e) => e.id === id) ?? null
  const eintraege: Eintrag[] = []
  const konflikte: Konflikt[] = []
  const eigeneNeu: Eintrag[] = []

  for (const a of anderes) {
    const b = finde(basis, a.id), m = finde(meins, a.id)
    if (!b) {
      eintraege.push(a)
      // Dieselbe Kennung, aber nie ein gemeinsamer Eintrag: fortlaufende Kennungen aus älteren Entwürfen
      if (m && !gleich(m, a)) eigeneNeu.push({ ...m, id: `${m.id.slice(0, 1)}${newId()}` })
    } else if (!m) {
      // Hier gestrichen. Dort inzwischen geändert: stehen lassen und fragen
      if (!gleich(a, b)) { eintraege.push(a); konflikte.push({ art: 'eintrag', liste, id: a.id, meins: null, anderes: a }) }
    } else if (gleich(m, a) || gleich(m, b)) {
      eintraege.push(a)
    } else if (gleich(a, b)) {
      eintraege.push(m)
    } else {
      eintraege.push(a)
      konflikte.push({ art: 'eintrag', liste, id: a.id, meins: m, anderes: a })
    }
  }
  for (const m of meins) {
    if (finde(anderes, m.id)) continue
    const b = finde(basis, m.id)
    if (!b) eigeneNeu.push(m)
    // Dort gestrichen, hier geändert: ebenso stehen lassen und fragen
    else if (!gleich(m, b)) { eintraege.push(m); konflikte.push({ art: 'eintrag', liste, id: m.id, meins: m, anderes: null }) }
  }
  return { eintraege: [...eintraege, ...eigeneNeu], konflikte }
}

/** Mengen vereinen: was eine Seite dazugesetzt hat, kommt dazu, was eine gestrichen hat, geht. */
function mengeVereinen(basis: string[], meins: string[], anderes: string[]): string[] {
  const aus = anderes.filter((x) => meins.includes(x) || !basis.includes(x))
  for (const x of meins) if (!basis.includes(x) && !aus.includes(x)) aus.push(x)
  return aus
}

const zeilenLesen = (w: unknown) => (typeof w === 'string' ? w.split(TRENNER).map((t) => t.trim()).filter(Boolean) : [])
const kreuzeLesen = (w: unknown) => (Array.isArray(w) ? w.map(String) : [])

/** Felder des Bogens, die aus den Maßnahmen entstehen und mehrere Angaben tragen: als Schreiblinie oder als Kreuze. */
type Sammelart = 'zeilen' | 'kreuze'
const SAMMELFELDER = new Map<string, Sammelart>([[DELEGATIONEN, 'zeilen']])
for (const k of MASSNAHMEN_KATEGORIEN) {
  if (k.frei) SAMMELFELDER.set(k.id, 'zeilen')
  else if (aelrdFeld(k.id)?.typ === 'mehrfach') SAMMELFELDER.set(k.id, 'kreuze')
}

/** „keine Medizintechnik“ neben einem Gerät: ein Widerspruch, den nur ein Mensch auflöst. */
function widerspruch(feld: string, kreuze: string[]): boolean {
  return kreuze.length > 1 && kreuze.some((k) => /^kein/i.test(artText(feld, k)))
}

/** Jeder vereinte Eintrag steht auch im Feld des Bogens, die Zeilen der Delegationen werden neu geschrieben. */
function bogenNachziehen(werte: Werte, eintraege: Massnahme[], offen: Set<string>): Werte {
  const aus = { ...werte }
  for (const m of eintraege) {
    const art = SAMMELFELDER.get(m.kategorie)
    if (offen.has(m.kategorie)) continue
    if (art === 'zeilen') {
      const teile = zeilenLesen(aus[m.kategorie])
      if (!teile.includes(zeile(m))) aus[m.kategorie] = [...teile, zeile(m)].join(TRENNER)
    } else if (art === 'kreuze') {
      const kreuze = kreuzeLesen(aus[m.kategorie])
      if (!kreuze.includes(m.art)) aus[m.kategorie] = [...kreuze, m.art]
    }
  }
  return delegationenNachziehen(aus, eintraege)
}

// ── Zusammenführen ──────────────────────────────────────────────────────────────────────────────

export function zusammenfuehren(basis: Werte, meins: Werte, anderes: Werte): { werte: Werte; konflikte: Konflikt[] } {
  let werte: Werte = { ...anderes }
  const konflikte: Konflikt[] = []
  const erledigt = new Set<string>(LISTEN)
  const offen = new Set<string>()

  for (const feld of new Set([...Object.keys(basis), ...Object.keys(meins), ...Object.keys(anderes)])) {
    if (erledigt.has(feld) || feld === VERBOTEN) continue
    const felder = einheitVon.get(feld) ?? [feld]
    felder.forEach((f) => erledigt.add(f))
    const [b, m, a] = [basis, meins, anderes].map((w) => auswahl(w, felder))
    if (gleich(m, b) || gleich(m, a)) continue
    if (gleich(a, b)) { uebernehmen(werte, meins, felder); continue }

    const sammel = SAMMELFELDER.get(feld)
    if (sammel === 'zeilen') {
      werte[feld] = mengeVereinen(zeilenLesen(basis[feld]), zeilenLesen(meins[feld]), zeilenLesen(anderes[feld])).join(TRENNER)
      continue
    }
    if (sammel === 'kreuze') {
      const vereint = mengeVereinen(kreuzeLesen(basis[feld]), kreuzeLesen(meins[feld]), kreuzeLesen(anderes[feld]))
      if (!widerspruch(feld, vereint)) { werte[feld] = vereint; continue }
    }
    offen.add(feld)
    konflikte.push({ art: 'felder', felder, basis: b, meins: m, anderes: a })
  }

  for (const liste of LISTEN) {
    const [b, m, a] = [basis, meins, anderes].map((w) => eintraegeLesen(w, liste))
    if (gleich(m, b) || gleich(m, a)) continue
    if (gleich(a, b)) { werte[liste] = m; continue }
    const vereint = listeVereinen(liste, b, m, a)
    werte[liste] = vereint.eintraege
    konflikte.push(...vereint.konflikte)
    if (liste === 'massnahmen') werte = bogenNachziehen(werte, massnahmenLesen(werte), offen)
  }
  return { werte, konflikte }
}

/** Die Entscheidung zu einem Konflikt eintragen. */
export function konfliktLoesen(werte: Werte, k: Konflikt, wahl: 'meins' | 'anderes'): Werte {
  if (k.art === 'felder') {
    const aus = { ...werte }
    uebernehmen(aus, k[wahl], k.felder)
    return aus
  }
  const gewaehlt = k[wahl]
  if (!gewaehlt) return k.liste === 'massnahmen' ? massnahmeStreichen(werte, k.id) : verlaufStreichen(werte, k.id)
  const eintraege = eintraegeLesen(werte, k.liste)
  const aus: Werte = {
    ...werte,
    [k.liste]: eintraege.some((e) => e.id === k.id) ? eintraege.map((e) => (e.id === k.id ? gewaehlt : e)) : [...eintraege, gewaehlt],
  }
  return k.liste === 'massnahmen' ? bogenNachziehen(aus, massnahmenLesen(aus), new Set()) : aus
}
