// Was jemand vom Fall sieht, wenn er ihn öffnet (nur mit Zugang zu Namen, zugang.ts). Der Name selbst kommt nie mit:
// Die Seite holt ihn erst nach dem Antippen, und jedes Aufdecken steht im Zugriffsprotokoll (Owner: „Name erst beim
// Antippen“).

import { einzeilig, txt } from '../einsatzdoku/text'
import { tafelZeile, type Tafel, type TafelZeile } from './anzeige'
import { istLaufend, vonDraussen } from './fristen'
import type { AlterEinheit, Platz, SanFall, SanWerte, VerlaufEintrag, Wer } from './typen'
import { haltBelegt, truppLesen } from './weg'

export interface FallAnsicht extends TafelZeile {
  stelle_id: string
  /** Ist ein Name eingetragen? Welcher, sagt nur die eigene Abfrage. */
  hat_name: boolean
  unbekannt: boolean
  alter_wert: string
  alter_einheit: AlterEinheit | ''
  alter_geschaetzt: boolean
  platz_id: string
  erfasst_am: string
  ankunft_angegeben: string
  eingeschaetzt_am: string
  letzte_sichtung_am: string
  /** Nur für „Rückgängig“: Kennung der Person, die zuletzt nachgesehen hat */
  letzte_sichtung_von: string
  behandlung_ab: string
  zustaendig_id: string
  abschluss_durch: string
  beendet_am: string
  verbleib: string
  verbleib_an: string
  verbleib_text: string
  storniert_am: string
  storno_grund: string
  ueberfuehrt_am: string
  /** Begann als Notfall draußen, auch wenn der Patient inzwischen hier ist */
  von_draussen: boolean
  los_am: string
  patient_am: string
  unterwegs_am: string
  angekommen_am: string
  ort: string
  ort_genau: string
  trupp: Wer[]
  halt_platz_id: string
  /** Der freigehaltene Platz ist gerade nicht zu haben, ein Vermerk sperrt ja nichts */
  halt_belegt: boolean
}

export function fallAnsicht(f: SanFall, plaetze: Platz[], alle: Partial<SanFall>[], w: SanWerte, jetzt: number): FallAnsicht {
  return {
    ...tafelZeile(f, plaetze, alle, w, jetzt),
    stelle_id: f.stelle_id, hat_name: einzeilig(f.name) !== '' || einzeilig(f.vorname) !== '', unbekannt: f.unbekannt === true,
    alter_wert: txt(f.alter_wert), alter_einheit: f.alter_einheit || '', alter_geschaetzt: f.alter_geschaetzt === true,
    platz_id: txt(f.platz_id), erfasst_am: txt(f.erfasst_am), ankunft_angegeben: txt(f.ankunft_angegeben),
    eingeschaetzt_am: txt(f.eingeschaetzt_am), letzte_sichtung_am: txt(f.letzte_sichtung_am), letzte_sichtung_von: txt(f.letzte_sichtung_von),
    behandlung_ab: txt(f.behandlung_ab), zustaendig_id: txt(f.zustaendig), abschluss_durch: txt(f.abschluss_durch),
    beendet_am: txt(f.beendet_am), verbleib: txt(f.verbleib), verbleib_an: txt(f.verbleib_an), verbleib_text: txt(f.verbleib_text),
    storniert_am: txt(f.storniert_am), storno_grund: txt(f.storno_grund), ueberfuehrt_am: txt(f.ueberfuehrt_am),
    von_draussen: vonDraussen(f), los_am: txt(f.los_am), patient_am: txt(f.patient_am), unterwegs_am: txt(f.unterwegs_am), angekommen_am: txt(f.angekommen_am),
    ort: txt(f.ort), ort_genau: txt(f.ort_genau), trupp: truppLesen(f.trupp), halt_platz_id: txt(f.halt_platz_id),
    halt_belegt: haltBelegt(f, plaetze, alle),
  }
}

/** Was ein Gerät im Dienst von einem Fall behält, um ohne Netz weiterzurechnen: alles für die Tafel, nie den Namen. */
const FELDER_GERAET = ['id', 'stelle_id', 'nummer', 'version', 'kennzeichen', 'initialen', 'unbekannt', 'alter_wert', 'alter_einheit', 'alter_geschaetzt', 'beschwerde',
  'stufe', 'stand', 'platz_id', 'erfasst_am', 'ankunft_angegeben', 'eingeschaetzt_am', 'letzte_sichtung_am', 'behandlung_ab', 'zustaendig_name', 'beendet_am', 'verbleib',
  'verbleib_an', 'los_am', 'patient_am', 'unterwegs_am', 'angekommen_am', 'ort', 'ort_genau', 'halt_platz_id'] as const
export type FallRoh = Pick<SanFall, (typeof FELDER_GERAET)[number]> & { hat_name: boolean; trupp?: Wer[] }

export function fallFuerGeraet(f: SanFall): FallRoh {
  const aus: Record<string, unknown> = { hat_name: einzeilig(f.name) !== '' || einzeilig(f.vorname) !== '' }
  for (const k of FELDER_GERAET) { const v = f[k]; if (v !== undefined && v !== '' && v !== false) aus[k] = v }
  const trupp = truppLesen(f.trupp)
  if (trupp.length) aus.trupp = trupp
  return aus as unknown as FallRoh
}

/** Für die Tafel auf dem Gerät: wer da oder draußen ist, dazu Beendete mit offenem Protokoll */
export function faelleFuerGeraet(stelleId: string, faelle: SanFall[]): FallRoh[] {
  return faelle.filter(f => f.stelle_id === stelleId && (istLaufend(f) || (f.stand === 'beendet' && !txt(f.ueberfuehrt_am)))).map(fallFuerGeraet)
}

/** Die Tafel für den Bildschirm der Stelle: ohne Patienten, die nicht mehr da sind (offene Protokolle gehen ihn nichts an). */
export function tafelFuerBildschirm(t: Tafel): Tafel {
  return { ...t, protokollOffen: [] }
}

/** Ein Verlaufseintrag für die Anzeige und das Protokoll: nur gefüllte Felder, ohne Kennung der Person. */
export function verlaufKurz(v: Partial<VerlaufEintrag>): Record<string, unknown> {
  const aus: Record<string, unknown> = { art: txt(v.art), am: txt(v.am), wer: txt(v.person_name) }
  if (txt(v.von) !== '') aus.von = txt(v.von)
  if (txt(v.nach) !== '') aus.nach = txt(v.nach)
  if (txt(v.text) !== '') aus.text = txt(v.text)
  if (v.nachgetragen === true) aus.nachgetragen = true
  return aus
}
