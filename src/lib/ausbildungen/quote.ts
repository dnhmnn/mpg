// Jahresplan: Anwesenheitsquote je Person (Owner, 03.12.2026, Entscheidung 2).
//
// Bisher teilte die Quote durch alle Termine des Jahres, auch künftige, abgesagte und solche, zu denen die
// Person gar nicht eingetragen war; vor Jahresende oder mit zwei Lehrgängen erreichte praktisch niemand 80 %.
//
// Jetzt:
// - Gezählt werden nur Termine des Jahres (Ortszeit), zu denen die Person eingetragen ist (auch über eine von
//   Hand zugeordnete Link-Rückmeldung), die schon begonnen haben und nicht abgesagt sind.
// - Krank und entschuldigt (auch abgeleitet aus einer Absage) fallen aus der Rechnung, weder Zähler noch
//   Nenner. Nur „fehlend“ senkt die Quote. Ohne eingetragene Anwesenheit zählt ein Termin auch nicht (offen).
// - Quote = da / (da + fehlend). „Erreicht“ ab 80 % wie bisher, genau gerechnet; angezeigt wird gerundet, aber
//   nie 80 %, solange 80 % nicht erreicht sind. Ohne gezählten Termin gibt es keine Quote (null), also auch
//   kein „Nicht erreicht“.
// - Link-Rückmeldungen aller Termine fließen ein (rueckmeldung.ts), nicht nur die des zuletzt geöffneten.
//
// Prüffälle: src/lib/__tests__/ausbildungenQuote.test.ts

import { rueckmeldungenNachTermin, type Anwesenheit, type AnwesenheitQuelle, type EintragDaten, type LinkDaten, type TerminRueckmeldungen, type Zusage } from './rueckmeldung'
import { jahrVon, terminBegonnen, zeitMs } from './zeit'

/** Ab dieser Quote (Prozent) gilt das Jahr als erreicht */
export const ERREICHT_AB = 80

export interface QuoteTermin {
  id: string
  start_datetime?: string | null
  end_datetime?: string | null
  status?: string | null
}

/**
 * Wie ein Termin für eine Person zählt:
 * - zaehlt: eingetragen, begonnen, nicht abgesagt (geht in die Quote ein, wenn da oder fehlend)
 * - nicht_eingetragen, abgesagt, noch_nicht (beginnt erst): zählt nicht
 */
export type ZellenArt = 'zaehlt' | 'nicht_eingetragen' | 'abgesagt' | 'noch_nicht'

export interface QuoteZelle {
  terminId: string
  art: ZellenArt
  eingetragen: boolean
  zusage: Zusage | null
  anwesenheit: Anwesenheit | ''
  anwesenheitQuelle: AnwesenheitQuelle
}

export interface PersonQuote {
  personId: string
  da: number
  fehlend: number
  krank: number
  entschuldigt: number
  /** Gezählte Termine ohne eingetragene Anwesenheit */
  offen: number
  /** Nenner: da + fehlend */
  basis: number
  /** Gerundet, nie 80, solange nicht erreicht; null ohne Basis */
  prozent: number | null
  erreicht: boolean
  /** Je Termin des Jahres (in der Reihenfolge von termine) */
  zellen: QuoteZelle[]
}

export interface JahresQuote {
  jahr: number
  /** Termine des Jahres, nach Beginn sortiert (Spalten des Jahresplans) */
  termine: QuoteTermin[]
  personen: PersonQuote[]
}

/** Termine, die im Jahr (Ortszeit) beginnen, nach Beginn sortiert; ohne lesbaren Beginn nicht dabei */
export function jahresTermine<T extends QuoteTermin>(termine: readonly T[], jahr: number): T[] {
  return termine
    .filter(t => t && jahrVon(t.start_datetime) === jahr)
    .slice()
    .sort((a, b) => (zeitMs(a.start_datetime) ?? 0) - (zeitMs(b.start_datetime) ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** Quote aus den Zahlen: { prozent, erreicht } wie oben beschrieben */
export function quoteAusZahlen(da: number, fehlend: number): { prozent: number | null; erreicht: boolean } {
  const basis = Math.max(0, da) + Math.max(0, fehlend)
  if (basis <= 0) return { prozent: null, erreicht: false }
  const erreicht = da * 100 >= ERREICHT_AB * basis
  let prozent = Math.round((da * 100) / basis)
  if (!erreicht && prozent >= ERREICHT_AB) prozent = ERREICHT_AB - 1
  return { prozent, erreicht }
}

/**
 * Jahresplan: je Person und Termin des Jahres die Zelle und die Quote.
 * - personen: wessen Quote; ohne Angabe jede Person, die an einem Termin des Jahres eingetragen oder
 *   zugeordnet ist, nach nameVon sortiert.
 * - rueckmeldungen: schon gerechnete Rückmeldungen (rueckmeldungenNachTermin), sonst aus eintraege und links.
 */
export function jahresQuote(opt: {
  termine: readonly QuoteTermin[]
  eintraege: readonly EintragDaten[]
  links: readonly LinkDaten[]
  nameVon: (personId: string) => string | null | undefined
  jetzt: number
  jahr?: number
  personen?: readonly string[]
  rueckmeldungen?: Map<string, TerminRueckmeldungen>
}): JahresQuote {
  const jahr = opt.jahr ?? new Date(opt.jetzt).getFullYear()
  const termine = jahresTermine(opt.termine, jahr)
  const r = opt.rueckmeldungen ?? rueckmeldungenNachTermin(opt.eintraege, opt.links, opt.nameVon, termine.map(t => t.id))

  let personIds: string[]
  if (opt.personen) personIds = [...new Set(opt.personen)]
  else {
    const s = new Set<string>()
    for (const t of termine) for (const p of r.get(t.id)?.personen ?? []) s.add(p.personId)
    personIds = [...s].sort((a, b) => (opt.nameVon(a) || '').localeCompare(opt.nameVon(b) || '', 'de', { sensitivity: 'base' }) || (a < b ? -1 : 1))
  }

  const personen = personIds.map((personId): PersonQuote => {
    const q: PersonQuote = { personId, da: 0, fehlend: 0, krank: 0, entschuldigt: 0, offen: 0, basis: 0, prozent: null, erreicht: false, zellen: [] }
    for (const t of termine) {
      const p = r.get(t.id)?.personen.find(x => x.personId === personId) ?? null
      let art: ZellenArt
      if (!p) art = 'nicht_eingetragen'
      else if (String(t.status || '') === 'abgesagt') art = 'abgesagt'
      else if (!terminBegonnen(t, opt.jetzt)) art = 'noch_nicht'
      else art = 'zaehlt'
      q.zellen.push({
        terminId: t.id, art, eingetragen: !!p, zusage: p ? p.zusage : null,
        anwesenheit: p ? p.anwesenheit : '', anwesenheitQuelle: p ? p.anwesenheitQuelle : 'keine',
      })
      if (art !== 'zaehlt' || !p) continue
      if (p.anwesenheit) q[p.anwesenheit]++
      else q.offen++
    }
    q.basis = q.da + q.fehlend
    const z = quoteAusZahlen(q.da, q.fehlend)
    q.prozent = z.prozent
    q.erreicht = z.erreicht
    return q
  })
  return { jahr, termine, personen }
}
