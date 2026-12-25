// Protokolle aus dem Sanitätsdienst: was dort anders ist als im Einsatz (Plan docs/entwuerfe/sanitaetsdienst/plan.md).
//
// Der Bogen ist für den Rettungsdienst gemacht. An einer Behandlungsstelle gibt es keine Auftragsnummer der Leitstelle,
// keine Alarmzeit und meist keinen Transport. Ob ein Protokoll aus einem Dienst stammt, sagt der Schlüssel
// `sanitaetsdienst`: Im fertigen Protokoll setzt ihn der Server, während des Dienstes legt ihn die Maske dazu. So gelten
// dieselben Regeln auch, wenn jemand das Protokoll danach in seinen 24 Stunden ändert.
//
// „Kleine Hilfeleistung“ (Owner, F10): Bagatellen mit kleiner Pflichtkarte, nur ohne Messwert und ohne erweiterte
// Maßnahme. Dass nichts erhoben wurde, steht dann ausdrücklich im Protokoll. Kommt später doch ein Befund, ein Messwert
// oder eine Maßnahme dazu, gilt wieder das volle Protokoll, und der Satz verschwindet.

import { AELRD_ABSCHNITTE } from './aelrd'
import { artText } from './massnahmenArten'

type Werte = Record<string, unknown>

function gefuellt(w: unknown): boolean {
  if (w === undefined || w === null || w === false) return false
  if (typeof w === 'string') return w.trim() !== ''
  if (Array.isArray(w)) return w.length > 0
  if (typeof w === 'object') return Object.keys(w).length > 0
  return true
}

/** Angaben zum Dienst, oder null, wenn das Protokoll nicht aus einem Dienst stammt. */
export function ausDienst(p: Werte): { verbleib: string } | null {
  const s = p.sanitaetsdienst
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null
  return { verbleib: String((s as Werte).verbleib_id ?? '') }
}

/** Verbleib, bei dem jemand anderes weiterbehandelt: Dann gehört der Übergabe-Befund dazu. */
const MIT_UEBERGABE = ['rettungsdienst', 'andere_stelle']
export function uebergabeImDienst(p: Werte): boolean {
  return MIT_UEBERGABE.includes(ausDienst(p)?.verbleib ?? '')
}

// ── Kleine Hilfeleistung ────────────────────────────────────────────────────────────────────────

export const KLEINE_HILFE = 'kleine_hilfeleistung'
/**
 * Steht als erste Zeile in den Bemerkungen und damit auch auf dem Ausdruck; darunter, was getan wurde. („Besonderheiten“
 * ist in der Maske eine Auswahl nach DIVI, dort wäre der Text mit einem Tippen weg.)
 */
export const KLEINE_HILFE_FELD = 'bemerkungen'
export const KLEINE_HILFE_TEXT = 'Kleine Hilfeleistung: Befund nach xABCDE und Vitalwerte nicht erhoben.'

/** Abschnitte des Bogens, die bei einer kleinen Hilfeleistung leer sind, mit dem Wort für den Hinweis. */
const BLEIBT_LEER: { abschnitte: string[]; felder?: string[]; name: string }[] = [
  { abschnitte: ['erstbefund', 'neurologie', 'untersuchung'], name: 'Befund' },
  { abschnitte: ['messwerte'], felder: ['verlauf'], name: 'Messwerte' },
  { abschnitte: ['medikation'], name: 'Medikation' },
  { abschnitte: ['reanimation'], felder: ['rea_massnahme'], name: 'Reanimation' },
  { abschnitte: ['zugaenge', 'beatmung'], felder: ['blutentnahme', 'erweitertes_monitoring', 'medizintechnik', 'sonstige_massnahme'], name: 'erweiterte Maßnahme' },
  { abschnitte: ['uebergabe_befund', 'uebergabe_neuro'], name: 'Befund bei Übergabe' },
]

/** Hier wurde mehr getan oder entschieden als eine kleine Hilfe. */
const VERBLEIB_GROSS: Record<string, string> = {
  rettungsdienst: 'Übergabe an den Rettungsdienst',
  andere_stelle: 'Übergabe an eine andere Stelle',
  abgelehnt: 'Behandlung oder Transport abgelehnt',
  verstorben: 'verstorben',
}

/** „keine Medikation“, „keine Medizintechnik“, „kein erw. Monitoring“ sagen dasselbe wie leer. */
function nurVerneint(feld: string, w: unknown): boolean {
  if (feld === 'keine_medikation') return true
  return Array.isArray(w) && w.every((x) => /^kein/i.test(artText(feld, String(x))))
}

/** Was gegen die kleine Pflichtkarte spricht; leer: Sie ist möglich. */
export function kleineHilfeHindernisse(p: Werte): string[] {
  const aus: string[] = []
  for (const g of BLEIBT_LEER) {
    const felder = [...AELRD_ABSCHNITTE.filter((a) => g.abschnitte.includes(a.id)).flatMap((a) => a.felder), ...(g.felder ?? [])]
    if (felder.some((f) => gefuellt(p[f]) && !nurVerneint(f, p[f]))) aus.push(g.name)
  }
  const liste = Array.isArray(p.massnahmen) ? p.massnahmen as Werte[] : []
  if (liste.some((m) => m && typeof m === 'object' && gefuellt(m.grund) && m.grund !== 'basis') && !aus.includes('erweiterte Maßnahme')) aus.push('erweiterte Maßnahme')
  const v = VERBLEIB_GROSS[ausDienst(p)?.verbleib ?? '']
  if (v) aus.push(v)
  return aus
}

const zeilen = (p: Werte) => String(p[KLEINE_HILFE_FELD] ?? '').split('\n')
const istSatz = (z: string) => z.trim() === KLEINE_HILFE_TEXT

/** Gilt die kleine Pflichtkarte gerade? Nur im Dienst, nur mit dem Satz im Protokoll und wenn nichts dagegen spricht. */
export function kleineHilfe(p: Werte): boolean {
  return p[KLEINE_HILFE] === true && ausDienst(p) !== null && zeilen(p).some(istSatz) && kleineHilfeHindernisse(p).length === 0
}

/** Was getan wurde: der Text unter dem Satz. Ungekürzt, damit beim Tippen kein Leerzeichen verschwindet. */
export function kleineHilfeGetan(p: Werte): string {
  return zeilen(p).filter((z) => !istSatz(z)).join('\n')
}

export function kleineHilfeGetanSetzen(p: Werte, text: string): Werte {
  return { ...p, [KLEINE_HILFE_FELD]: text === '' ? KLEINE_HILFE_TEXT : `${KLEINE_HILFE_TEXT}\n${text}` }
}

export function kleineHilfeSetzen(p: Werte, an: boolean): Werte {
  const text = kleineHilfeGetan(p)
  if (an) return { ...kleineHilfeGetanSetzen(p, text), [KLEINE_HILFE]: true }
  const aus: Werte = { ...p, [KLEINE_HILFE_FELD]: text }
  delete aus[KLEINE_HILFE]
  return aus
}

/** Nach jeder Änderung: Spricht etwas dagegen, geht die kleine Karte aus, damit der Satz nie neben einem Befund steht. */
export function kleineHilfeNachziehen(p: Werte): Werte {
  return p[KLEINE_HILFE] === true && !kleineHilfe(p) ? kleineHilfeSetzen(p, false) : p
}
