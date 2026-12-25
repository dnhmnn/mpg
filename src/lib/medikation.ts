// Die Medikation eines Protokolls lesen, egal in welcher Form sie dasteht.
//
// Der Bogen und die Verwaltung führen eine Liste (Zeit, Wirkstoff, Dosis, Applikation), die neue Patientendoku eine
// Schreiblinie. Ausdruck und Ansicht kannten nur die Liste: Was als Text eingetragen war, fehlte dort, und in der
// Ansicht stand „Keine Medikation dokumentiert“ (gefunden am 25.12.2026). Deshalb liest jede Stelle hierüber.

export type MedikationZeile = Record<string, unknown>

const SPALTEN = ['zeit', 'wirkstoff', 'dosis', 'applikation'] as const

/** Die Medikation als Liste. Text steht je Zeile unter „wirkstoff“, unverändert und nicht zerlegt. */
export function medikationZeilen(wert: unknown): MedikationZeile[] {
  if (Array.isArray(wert)) {
    return wert.flatMap((z): MedikationZeile[] =>
      z && typeof z === 'object' ? [z as MedikationZeile] : String(z ?? '').trim() ? [{ wirkstoff: String(z).trim() }] : [])
  }
  if (typeof wert !== 'string') return []
  return wert.split('\n').map((t) => t.trim()).filter(Boolean).map((wirkstoff) => ({ wirkstoff }))
}

/** Die Medikation als Text, eine Zeile je Gabe. */
export function medikationText(wert: unknown, trenner = ' '): string {
  if (typeof wert === 'string') return wert
  return medikationZeilen(wert)
    .map((z) => SPALTEN.map((s) => String(z[s] ?? '').trim()).filter(Boolean).join(trenner))
    .filter(Boolean)
    .join('\n')
}
