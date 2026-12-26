// Abschluss, Überführung durch den Server, Löschfristen und Zugriffsprotokoll (Plan 1, 3.5, 5, F4).

import { txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { MINUTE, STUNDE, TAG, zeitMs } from '../einsatzdoku/zeit'
import { GRENZEN, type SanFall, type SanStelle } from './typen'
import { darfAbschliessen, stelleEnde, type FallKurz, type Zugang } from './zugang'

/** Darf aus diesem Fall jetzt das Protokoll in patients entstehen? Genau einmal, erst nach dem Verbleib. */
export function abschlussPruefen(f: SanFall, z: Zugang, personId: string): Setzen<{ fallId: string }> {
  if (f.stand === 'storniert') return { ok: false, grund: 'storniert', fehler: 'Dieser Fall ist storniert.' }
  if (txt(f.ueberfuehrt_am)) return { ok: false, grund: 'abgeschlossen', fehler: 'Das Protokoll ist bereits abgeschlossen.' }
  if (!darfAbschliessen(z, personId, f)) return { ok: false, grund: 'recht', fehler: 'Dieses Protokoll kannst du nicht abschließen.' }
  if (f.stand !== 'beendet') return { ok: false, grund: 'verbleib', fehler: 'Zuerst den Verbleib eintragen.' }
  return { ok: true, setzen: { fallId: f.id } }
}

/**
 * Fälle, die der Server jetzt selbst überführt („nicht abgeschlossen“): 24 h nach dem Ende des Zugangs zu ihrer Stelle.
 * Auch Fälle ohne Verbleib; sonst bliebe das Protokoll eines vergessenen Patienten für immer unsichtbar.
 */
export function zuUeberfuehren(stelle: SanStelle, faelle: FallKurz[], jetzt: number): { id: string; ohneVerbleib: boolean }[] {
  const ende = stelleEnde(stelle, faelle)
  if (ende === null || jetzt <= ende + GRENZEN.UEBERFUEHREN_H * STUNDE) return []
  return faelle
    .filter(f => f.stelle_id === stelle.id && f.stand !== 'storniert' && !txt(f.ueberfuehrt_am))
    .map(f => ({ id: f.id, ohneVerbleib: f.stand !== 'beendet' }))
}

/** Arbeitsdaten eines Falls (Doku-Zwischenstand, Verlauf) löschen: 30 Tage nach Überführung oder Storno, sonst nie. */
export function arbeitsdatenLoeschbar(f: Partial<SanFall>, jetzt: number): boolean {
  const t = zeitMs(f.ueberfuehrt_am) ?? (f.stand === 'storniert' ? zeitMs(f.storniert_am) : null)
  return t !== null && jetzt > t + GRENZEN.ARBEITSDATEN_TAGE * TAG
}

/** Zugriffe, Dienstliste, Bildschirme: ein Jahr. Nicht lesbar: behalten. */
export function nachweisLoeschbar(am: unknown, jetzt: number): boolean {
  const t = zeitMs(am)
  return t !== null && jetzt > t + GRENZEN.ZUGRIFFE_TAGE * TAG
}

/**
 * Zugriff protokollieren? Das Aufdecken eines Namens immer; sonst höchstens ein Eintrag je Person und Fall in 10 min
 * (`letzter`: Zeit des letzten Eintrags derselben Person, desselben Falls und derselben Art).
 */
export function zugriffSchreiben(art: 'name' | 'fall', letzter: unknown, jetzt: number): boolean {
  if (art === 'name') return true
  const t = zeitMs(letzter)
  return t === null || t > jetzt || jetzt - t >= GRENZEN.ZUGRIFF_FENSTER_MIN * MINUTE
}
