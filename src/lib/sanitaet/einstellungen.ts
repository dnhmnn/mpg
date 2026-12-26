// „Zielzeiten und Intervalle“ einer Organisation. Responda gibt keine Zahlen vor (Owner, F13): Alle Felder sind leer, bis die
// ärztliche Leitung sie einträgt und bestätigt; ohne Bestätigung lässt sich keine Stelle eröffnen.
//
// Gespeichert werden zwei Stände: `gueltig` (bestätigt, damit rechnen alle Stellen) und `entwurf` (angefangen). Wer im
// laufenden Dienst etwas ändert, ändert den Entwurf; die gültigen Zahlen gelten weiter, bis die neuen bestätigt sind.

import { einzeilig, hat, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { pbZeit, zeitMs } from '../einsatzdoku/zeit'
import { STUFEN, STUFEN_IDS } from './stufen'
import { GRENZEN, LAENGEN, type SanWerte, type Wer, type Zeiten } from './typen'

export interface GueltigeWerte {
  werte: SanWerte
  bestaetigt_von: string
  bestaetigt_name: string
  bestaetigt_am: string
}

export interface SanEinstellungen {
  gueltig: GueltigeWerte | null
  entwurf: SanWerte | null
}

function leereZeiten(): Zeiten {
  return { rot: null, orange: null, gelb: null, gruen: null, blau: null }
}

/** Alles leer: So beginnt jede Organisation. */
export function leereWerte(): SanWerte {
  return { ziel: leereZeiten(), takt: leereZeiten(), erst: null, behandlung: null, beobachtung: null, manv: null, manv_text: '' }
}

function objekt(x: unknown): Record<string, unknown> | null {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return null }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null
}

/** Ganze Zahl aus Zahl oder Text; leer → null, nicht lesbar oder außerhalb → NaN. Leer ist nie 0: Ein Ziel von 0 min ist eine Angabe. */
function ganz(x: unknown, min: number, max: number): number | null {
  if (x === null || x === undefined) return null
  if (typeof x !== 'number' && typeof x !== 'string') return NaN
  const s = einzeilig(x)
  if (s === '') return typeof x === 'number' ? NaN : null
  if (!/^[0-9]{1,4}$/.test(s)) return NaN
  const n = Number(s)
  return n >= min && n <= max ? n : NaN
}

interface Feld { pfad: string; name: string; min: number; max: number; lesen: (w: Record<string, unknown>) => unknown; setzen: (w: SanWerte, n: number | null) => void }

const teil = (w: Record<string, unknown>, k: string): Record<string, unknown> => objekt(w[k]) || {}

/** Alle Zahlenfelder in der Reihenfolge der Seite */
export const FELDER: Feld[] = [
  ...STUFEN.map((s): Feld => ({
    pfad: 'ziel.' + s.id, name: 'Wartezeit ' + s.wort, min: GRENZEN.ZIEL_MIN, max: GRENZEN.ZIEL_MAX,
    lesen: w => teil(w, 'ziel')[s.id], setzen: (w, n) => { w.ziel[s.id] = n },
  })),
  ...STUFEN.map((s): Feld => ({
    pfad: 'takt.' + s.id, name: 'Kontrolle ' + s.wort, min: GRENZEN.TAKT_MIN, max: GRENZEN.TAKT_MAX,
    lesen: w => teil(w, 'takt')[s.id], setzen: (w, n) => { w.takt[s.id] = n },
  })),
  { pfad: 'erst', name: 'Ersteinschätzung binnen', min: GRENZEN.ERST_MIN, max: GRENZEN.ERST_MAX, lesen: w => w.erst, setzen: (w, n) => { w.erst = n } },
  { pfad: 'behandlung', name: 'Kontrolle in Behandlung', min: GRENZEN.TAKT_MIN, max: GRENZEN.TAKT_MAX, lesen: w => w.behandlung, setzen: (w, n) => { w.behandlung = n } },
  { pfad: 'beobachtung', name: 'Kontrolle in Beobachtung', min: GRENZEN.TAKT_MIN, max: GRENZEN.TAKT_MAX, lesen: w => w.beobachtung, setzen: (w, n) => { w.beobachtung = n } },
  { pfad: 'manv', name: 'Hohes Patientenaufkommen ab', min: GRENZEN.MANV_MIN, max: GRENZEN.MANV_MAX, lesen: w => w.manv, setzen: (w, n) => { w.manv = n } },
]

/** Eingabe lesen. Leere Felder bleiben leer; ein unlesbarer oder zu großer Wert lehnt das Ganze ab. */
export function wertePruefen(roh: unknown): Setzen<SanWerte> {
  const o = objekt(roh)
  if (!o) return { ok: false, grund: 'werte', fehler: 'Die Angaben sind nicht lesbar.' }
  const w = leereWerte()
  for (const f of FELDER) {
    const n = ganz(f.lesen(o), f.min, f.max)
    if (n !== null && n !== n) {
      const einheit = f.pfad === 'manv' ? 'Patienten' : 'Minuten'
      return { ok: false, grund: f.pfad, fehler: `${f.name}: bitte eine ganze Zahl von ${f.min} bis ${f.max} (${einheit}).` }
    }
    f.setzen(w, n)
  }
  const text = einzeilig(o.manv_text)
  if (text.length > LAENGEN.MANV_TEXT) return { ok: false, grund: 'manv_text', fehler: `Der Text für „hohes Patientenaufkommen“ ist zu lang (höchstens ${LAENGEN.MANV_TEXT} Zeichen).` }
  w.manv_text = text
  return { ok: true, setzen: w }
}

/** Namen der Felder, die noch leer sind. */
export function fehlend(w: SanWerte | null): string[] {
  const o = objekt(w) || {}
  return FELDER.filter(f => {
    const n = ganz(f.lesen(o), f.min, f.max)
    return n === null || n !== n
  }).map(f => f.name)
}

/**
 * Auffälliges, das niemand verbietet, aber jemand ansehen soll: Eine dringendere Stufe hat ein längeres Ziel oder
 * einen längeren Takt als eine weniger dringende (meist vertippt).
 */
export function auffaellig(w: SanWerte | null): string[] {
  const aus: string[] = []
  if (!w) return aus
  const reihen: [string, Zeiten][] = [['Wartezeit', w.ziel], ['Kontrolle', w.takt]]
  for (const [name, z] of reihen) {
    let vorher = -1
    for (let i = 0; i < STUFEN_IDS.length; i++) {
      const n = z[STUFEN_IDS[i]]
      if (n === null || n === undefined) continue
      if (vorher >= 0 && n < (z[STUFEN_IDS[vorher]] as number)) aus.push(`${name}: ${STUFEN[vorher].wort} ist länger als ${STUFEN[i].wort}.`)
      vorher = i
    }
  }
  return aus
}

/** Gespeicherten Datensatz lesen. Ein unvollständiger oder unlesbarer Stand gilt nie als bestätigt. */
export function einstellungenLesen(satz: unknown): SanEinstellungen {
  const o = objekt(satz) || {}
  const g = objekt(o.gueltig)
  let gueltig: GueltigeWerte | null = null
  if (g) {
    const w = wertePruefen(g.werte)
    if (w.ok && fehlend(w.setzen).length === 0 && txt(g.bestaetigt_von) !== '' && zeitMs(g.bestaetigt_am) !== null) {
      gueltig = { werte: w.setzen, bestaetigt_von: txt(g.bestaetigt_von), bestaetigt_name: txt(g.bestaetigt_name), bestaetigt_am: txt(g.bestaetigt_am) }
    }
  }
  const e = objekt(o.entwurf) ? wertePruefen(o.entwurf) : null
  return { gueltig, entwurf: e && e.ok ? e.setzen : null }
}

/**
 * Speichern. Ohne `bestaetigen` entsteht nur ein Entwurf, die gültigen Zahlen bleiben. Mit `bestaetigen` müssen alle
 * Felder da sein; dann gelten sie ab sofort. Wer darf, prüft darfZiele (zugang.ts).
 */
export function einstellungenSpeichern(bisher: SanEinstellungen, body: unknown, wer: Wer, jetzt: number): Setzen<SanEinstellungen> {
  const o = objekt(body) || {}
  const w = wertePruefen(hat(o, 'werte') ? o.werte : null)
  if (w.ok === false) return w
  if (o.bestaetigen !== true) return { ok: true, setzen: { gueltig: bisher.gueltig, entwurf: w.setzen } }
  const leer = fehlend(w.setzen)
  if (leer.length) return { ok: false, grund: 'unvollstaendig', fehler: `Zum Bestätigen fehlt noch: ${leer.join(', ')}.` }
  return {
    ok: true,
    setzen: { gueltig: { werte: w.setzen, bestaetigt_von: wer.id, bestaetigt_name: einzeilig(wer.name).slice(0, LAENGEN.PERSON_NAME), bestaetigt_am: pbZeit(jetzt) }, entwurf: null },
  }
}
