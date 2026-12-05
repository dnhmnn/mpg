// Quizfragen in Modulen und Lernbüchern (Durchsicht 03.12.2026: „Quiz: Die markierte richtige Antwort
// verrutscht, wenn ein Antwortfeld leer bleibt“).
//
// Bisher wurden leere Antwortfelder entfernt, der Index der richtigen Antwort blieb aber der Platz des
// Radioknopfs (0–3). Antworten „Blau“, leer, „Rot“ (richtig), „Grün“ ergaben [Blau, Rot, Grün] mit
// richtige = 2, also galt „Grün“ als richtig; stand die richtige im vierten Feld, lag der Index außerhalb
// der Liste und niemand bestand das Modul.
//
// - quizAusFeldern: aus den Feldern des Editors die gespeicherte Form; erst Paare (Text, richtig), dann leere
//   entfernen, der Index kommt aus der gekürzten Liste. Eine als richtig markierte leere Antwort wird
//   abgewiesen, ebenso eine leere Frage und weniger als zwei Antworten.
// - quizLesen: gespeicherte Fragen zum Anzeigen und Auswerten, auch ältere Lernbücher (vier Plätze mit leeren
//   Feldern, Index auf die Plätze). Passt der Index nicht, ist keine Antwort richtig (null), statt still eine
//   falsche zu werten.
// - quizInFelder: eine gespeicherte Frage zurück in die (vier) Felder des Editors.
//
// Prüffälle: src/lib/__tests__/ausbildungenQuiz.test.ts

/** So viele Antwortfelder hat der Editor */
export const ANTWORT_FELDER = 4
export const FRAGE_MAX = 500
export const ANTWORT_MAX = 300

export interface QuizFrage {
  frage: string
  antworten: string[]
  /** Index in antworten */
  richtige: number
}

export type QuizPruefung =
  | { ok: true; frage: string; antworten: string[]; richtige: number }
  | { ok: false; grund: 'frage_leer' | 'nicht_markiert' | 'markiert_leer' | 'zu_wenige' | 'zu_lang'; text: string }

const TEXTE = {
  frage_leer: 'Bitte eine Frage eingeben.',
  nicht_markiert: 'Bitte die richtige Antwort markieren.',
  markiert_leer: 'Die als richtig markierte Antwort ist leer. Bitte eine ausgefüllte Antwort markieren.',
  zu_wenige: 'Bitte mindestens zwei Antworten eingeben.',
  zu_lang: 'Frage oder Antwort ist zu lang.',
} as const

function nein(grund: keyof typeof TEXTE): QuizPruefung {
  return { ok: false, grund, text: TEXTE[grund] }
}

const text = (x: unknown): string => (typeof x === 'string' ? x : x === null || x === undefined ? '' : String(x)).trim()

function ganzzahl(x: unknown): number | null {
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN
  return Number.isInteger(n) ? n : null
}

/**
 * Aus den Feldern des Editors (Frage, Antwortfelder, Platz des markierten Felds) die Frage zum Speichern.
 * Leere Antwortfelder fallen weg; richtige zeigt danach auf dieselbe Antwort wie der markierte Platz.
 */
export function quizAusFeldern(frage: unknown, felder: readonly unknown[], markiert: unknown): QuizPruefung {
  const f = text(frage)
  if (!f) return nein('frage_leer')
  const paare = (Array.isArray(felder) ? felder : []).map((t, i) => ({ text: text(t), platz: i }))
  const m = ganzzahl(markiert)
  if (m === null || m < 0 || m >= paare.length) return nein('nicht_markiert')
  if (!paare[m].text) return nein('markiert_leer')
  const gefuellt = paare.filter(p => p.text)
  if (gefuellt.length < 2) return nein('zu_wenige')
  if (f.length > FRAGE_MAX || gefuellt.some(p => p.text.length > ANTWORT_MAX)) return nein('zu_lang')
  return { ok: true, frage: f, antworten: gefuellt.map(p => p.text), richtige: gefuellt.findIndex(p => p.platz === m) }
}

export interface QuizAnzeige {
  frage: string
  antworten: string[]
  /** Index in antworten; null, wenn die gespeicherte Markierung auf keine ausgefüllte Antwort zeigt */
  richtige: number | null
}

/**
 * Eine gespeicherte Frage zum Anzeigen und Auswerten. Nimmt { frage, antworten, richtige } (Module, Beiträge)
 * oder die Felder eines Lernbuch-Blocks { quizFrage, quizAntworten, quizRichtige }. Leere Antworten fallen
 * weg, der Index wird mitgeführt; zeigt er auf eine leere oder fehlende Antwort, ist richtige null.
 */
export function quizLesen(roh: unknown): QuizAnzeige {
  const o = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>
  const frage = text(o.frage ?? o.quizFrage)
  const liste = Array.isArray(o.antworten) ? o.antworten : Array.isArray(o.quizAntworten) ? o.quizAntworten : []
  const r = ganzzahl(o.richtige ?? o.quizRichtige)
  const antworten: string[] = []
  let richtige: number | null = null
  for (let i = 0; i < liste.length; i++) {
    const t = text(liste[i])
    if (!t) continue
    if (i === r) richtige = antworten.length
    antworten.push(t)
  }
  return { frage, antworten, richtige }
}

/** Ist die gewählte Antwort (Index in quizLesen(...).antworten) richtig? Ohne gültige Markierung nie. */
export function quizRichtig(q: QuizAnzeige, gewaehlt: number | null | undefined): boolean {
  return q.richtige !== null && gewaehlt === q.richtige
}

/**
 * Eine gespeicherte Frage zurück in die Felder des Editors: genau `anzahl` Felder (Rest leer), dazu der
 * markierte Platz. Mehr Antworten als Felder bleiben erhalten (die Liste wird dann länger).
 */
export function quizInFelder(roh: unknown, anzahl = ANTWORT_FELDER): { frage: string; felder: string[]; markiert: number } {
  const q = quizLesen(roh)
  const felder = [...q.antworten]
  while (felder.length < anzahl) felder.push('')
  return { frage: q.frage, felder, markiert: q.richtige ?? 0 }
}

/**
 * Alle Fragen eines Quiz-Blocks im Modul lesen (inhalt als JSON-Text oder Objekt: { fragen: [...] } oder eine
 * einzelne Frage). Nicht lesbar → keine Fragen.
 */
export function quizFragenLesen(inhalt: unknown): QuizAnzeige[] {
  let w: unknown = inhalt
  if (typeof w === 'string') {
    try { w = JSON.parse(w) } catch { return [] }
  }
  if (!w || typeof w !== 'object') return []
  const o = w as Record<string, unknown>
  if (Array.isArray(o.fragen)) return o.fragen.map(quizLesen).filter(q => q.frage && q.antworten.length > 0)
  const eine = quizLesen(o)
  return eine.frage && eine.antworten.length > 0 ? [eine] : []
}
