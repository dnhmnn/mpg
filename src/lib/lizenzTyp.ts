// Altes Feld organizations.license_type beim Anlegen einer Organisation (Owner, 29.11.2026: „Org hat
// ungültigen Lizenztyp“). Das Feld hat keine Bedeutung mehr (die Module stehen in „freigeschaltet“), ist am
// Server aber ein Auswahlfeld mit eigenen Werten, die die App nicht lesen kann. Die App schickte seit
// Oktober „standard“; das kennt das Auswahlfeld nicht, also scheiterte jedes Anlegen.
// Deshalb der Reihe nach: der Wert, den die bestehenden Organisationen tragen (der ist sicher erlaubt), dann
// die Werte der früheren Verwaltung, zuletzt ohne das Feld. Ein abgelehnter Versuch legt nichts an.
// Prüffälle: src/lib/__tests__/lizenzTyp.test.ts.

/** Werte der früheren Verwaltung (supervisor-dashboard.html) */
const FRUEHERE = ['professional', 'basic', 'enterprise', 'trial', 'standard']

/**
 * Werte zum Durchprobieren: zuerst die der bestehenden Organisationen (der häufigste zuerst), dann die
 * früheren, zuletzt undefined (ohne das Feld).
 */
export function lizenzKandidaten(bestehende: readonly unknown[]): (string | undefined)[] {
  const zahl = new Map<string, number>()
  for (const w of bestehende) {
    if (typeof w !== 'string' || !w.trim()) continue
    zahl.set(w, (zahl.get(w) ?? 0) + 1)
  }
  const vorhanden = [...zahl.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w)
  const aus: (string | undefined)[] = [...vorhanden]
  for (const w of FRUEHERE) if (!aus.includes(w)) aus.push(w)
  aus.push(undefined)
  return aus
}

/** Lehnt PocketBase nur wegen dieses Felds ab (und wegen keines anderen)? Dann lohnt der nächste Wert. */
export function nurAmFeld(fehler: unknown, feld: string): boolean {
  const e = (fehler ?? {}) as { status?: number; response?: { data?: unknown }; data?: { data?: unknown } }
  if (e.status !== 400) return false
  const daten = (e.response?.data ?? e.data?.data) as Record<string, unknown> | undefined
  if (!daten || typeof daten !== 'object') return false
  const felder = Object.keys(daten).filter(k => daten[k] && typeof daten[k] === 'object')
  return felder.length === 1 && felder[0] === feld
}
