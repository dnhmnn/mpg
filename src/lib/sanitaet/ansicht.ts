// Was jemand vom Fall sieht, wenn er ihn öffnet (nur mit Zugang zu Namen, zugang.ts). Der Name selbst kommt nie mit:
// Die Seite holt ihn erst nach dem Antippen, und jedes Aufdecken steht im Zugriffsprotokoll (Owner: „Name erst beim
// Antippen“).

import { einzeilig, txt } from '../einsatzdoku/text'
import { tafelZeile, type Tafel, type TafelZeile } from './anzeige'
import type { AlterEinheit, Platz, SanFall, SanWerte, VerlaufEintrag } from './typen'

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
  }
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
