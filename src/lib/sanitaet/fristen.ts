// Wartezeit, Ziel und Erinnerung eines Falls. Gerechnet wird nur aus Zeiten, der vom Menschen gesetzten Stufe, dem
// Stand und den Zahlen der Organisation; Beschwerde, Alter und Messwerte kommen hier nicht vor.
//
// Im Zweifel fällig: Ist eine Zeit nicht lesbar oder liegt sie in der Zukunft, gilt die nächstältere Angabe. Fehlt
// jede, ist der Fall jetzt fällig, statt still zu verschwinden.

import { MINUTE, zeitMs } from '../einsatzdoku/zeit'
import { stufeLesen } from './stufen'
import { ANWESEND, GRENZEN, type SanFall, type SanWerte, type Stand } from './typen'

type Zeitfelder = Partial<SanFall>

export function istAnwesend(f: { stand?: unknown }): boolean {
  return ANWESEND.indexOf(f.stand as Stand) >= 0
}

/** Notfall draußen: Der Fall läuft, der Patient ist noch nicht in der Behandlungsstelle. */
export function istDraussen(f: { stand?: unknown }): boolean {
  return f.stand === 'draussen'
}

/** Um diesen Patienten kümmert sich gerade jemand, hier oder draußen. */
export function istLaufend(f: { stand?: unknown }): boolean {
  return istAnwesend(f) || istDraussen(f)
}

/** Der Fall begann draußen, auch wenn der Patient inzwischen hier oder fort ist. */
export function vonDraussen(f: Zeitfelder): boolean {
  return istDraussen(f) || zeitMs(f.los_am) !== null || zeitMs(f.patient_am) !== null
}

/** Von draußen und (noch) nie hier angekommen */
const nieHier = (f: Zeitfelder) => vonDraussen(f) && zeitMs(f.angekommen_am) === null

function bisJetzt(x: unknown, jetzt: number): number | null {
  const t = zeitMs(x)
  return t !== null && t <= jetzt + GRENZEN.UHR_VOR_MIN * MINUTE ? t : null
}

/** Ankunft in der Behandlungsstelle: von draußen „Angekommen“, sonst die angegebene, sonst wann der Fall erfasst wurde. */
export function ankunftMs(f: Zeitfelder): number | null {
  return zeitMs(f.angekommen_am) ?? zeitMs(f.ankunft_angegeben) ?? zeitMs(f.erfasst_am)
}

/** Womit der Fall begann: draußen mit dem Losgehen oder beim Patienten, sonst mit der Ankunft. */
export function beginnMs(f: Zeitfelder): number | null {
  return zeitMs(f.los_am) ?? zeitMs(f.patient_am) ?? ankunftMs(f)
}

const minuten = (ms: number) => Math.max(0, Math.floor(ms / MINUTE))

/**
 * Wartezeit in ganzen Minuten: von der Ankunft bis zum Beginn der Behandlung, sonst bis zum Ende, sonst bis jetzt. Wer
 * noch draußen ist oder nie hier ankam, wartet nicht: Die Wartezeit beginnt erst hier.
 */
export function wartezeit(f: Zeitfelder, jetzt: number): number | null {
  if (nieHier(f)) return null
  const von = ankunftMs(f)
  if (von === null) return null
  const beginn = zeitMs(f.behandlung_ab)
  const ende = zeitMs(f.beendet_am) ?? zeitMs(f.storniert_am)
  return minuten((beginn ?? (istAnwesend(f) ? jetzt : ende ?? jetzt)) - von)
}

export interface ZielStand {
  /** Ziel der jetzigen Stufe in Minuten; null: keine Stufe */
  ziel: number | null
  wartet: number | null
  ueberschritten: boolean
  /** Wartet noch immer (anwesend, Behandlung nicht begonnen) */
  offen: boolean
}

/** Ziel überschritten: Wartezeit größer als das Ziel der jetzigen Stufe. Eine höhere Stufe macht das Ziel strenger. */
export function zielStand(f: Zeitfelder, w: SanWerte, jetzt: number): ZielStand {
  const stufe = stufeLesen(f.stufe)
  const ziel = stufe ? w.ziel[stufe] : null
  const wartet = wartezeit(f, jetzt)
  return {
    ziel, wartet,
    ueberschritten: ziel !== null && ziel !== undefined && wartet !== null && wartet > ziel,
    offen: istAnwesend(f) && zeitMs(f.behandlung_ab) === null,
  }
}

export type ErinnerungArt = 'ersteinschaetzung' | 'nachsichtung' | 'behandlung' | 'beobachtung'

export interface Erinnerung {
  art: ErinnerungArt
  /** Takt oder Frist in Minuten; null: Die Organisation hat keinen eingetragen */
  takt: number | null
  /** Woran gemessen wird; null: keine Zeit lesbar */
  bezug: number | null
  /** Wann es fällig ist; null: ohne Takt oder ohne Zeit */
  faellig: number | null
  istFaellig: boolean
}

/**
 * Welche Erinnerung gilt. Jeder Stand, in dem der Patient da ist, hat genau eine Regel, mit und ohne Stufe:
 *   wartet, transport   Takt der Stufe; ohne Stufe die Ersteinschätzung ab Ankunft (Nachsehen schiebt sie nicht auf)
 *   behandlung          Takt „zuletzt gesehen“
 *   beobachtung         Takt „Beobachtung“
 *   draussen            keine (der Trupp ist beim Patienten); alles beginnt mit der Ankunft
 *   beendet, storniert  keine
 */
export function erinnerung(f: Zeitfelder, w: SanWerte, jetzt: number): Erinnerung | null {
  if (!istAnwesend(f)) return null
  const stufe = stufeLesen(f.stufe)
  let art: ErinnerungArt
  let takt: number | null
  if (f.stand === 'behandlung') { art = 'behandlung'; takt = w.behandlung }
  else if (f.stand === 'beobachtung') { art = 'beobachtung'; takt = w.beobachtung }
  else if (stufe) { art = 'nachsichtung'; takt = w.takt[stufe] }
  else { art = 'ersteinschaetzung'; takt = w.erst }
  if (takt === undefined) takt = null

  const hier = bisJetzt(f.angekommen_am, jetzt)
  const ankunft = hier ?? bisJetzt(f.ankunft_angegeben, jetzt) ?? bisJetzt(f.erfasst_am, jetzt)
  let bezug = art === 'ersteinschaetzung' ? ankunft : bisJetzt(f.letzte_sichtung_am, jetzt) ?? ankunft
  // Draußen eingeschätzt: Der Takt beginnt mit der Ankunft, nicht mitten auf dem Weg
  if (hier !== null && bezug !== null && bezug < hier) bezug = hier
  const faellig = takt === null || bezug === null ? null : bezug + takt * MINUTE
  return { art, takt, bezug, faellig, istFaellig: faellig === null || jetzt >= faellig }
}

/** Offene Ersteinschätzung: anwesend und noch keine Stufe. */
export function ohneEinschaetzung(f: Zeitfelder): boolean {
  return istAnwesend(f) && stufeLesen(f.stufe) === ''
}
