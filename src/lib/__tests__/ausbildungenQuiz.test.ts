// Prüffälle zu src/lib/ausbildungen/quiz.ts (Durchsicht 03.12.2026: „Quiz: Die markierte richtige Antwort
// verrutscht, wenn ein Antwortfeld leer bleibt“).
import { describe, expect, it } from 'vitest'
import { quizAusFeldern, quizFragenLesen, quizInFelder, quizLesen, quizRichtig } from '../ausbildungen/quiz'

describe('quizAusFeldern: speichern', () => {
  it('Fall der Durchsicht: Blau, leer, Rot (richtig), Grün → Rot bleibt richtig', () => {
    const q = quizAusFeldern('Welche Farbe hat die Rettungsdecke innen?', ['Blau', '', 'Rot', 'Grün'], 2)
    expect(q).toEqual({ ok: true, frage: 'Welche Farbe hat die Rettungsdecke innen?', antworten: ['Blau', 'Rot', 'Grün'], richtige: 1 })
  })
  it('richtige im vierten Feld, ein anderes leer: Index bleibt in der Liste', () => {
    const q = quizAusFeldern('Frage', ['A', '', 'C', 'D'], 3)
    expect(q).toEqual({ ok: true, frage: 'Frage', antworten: ['A', 'C', 'D'], richtige: 2 })
  })
  it('alle Felder gefüllt: unverändert', () => {
    expect(quizAusFeldern(' Frage ', [' a ', 'b', 'c', 'd'], 0)).toEqual({ ok: true, frage: 'Frage', antworten: ['a', 'b', 'c', 'd'], richtige: 0 })
  })
  it('markierte leere Antwort wird abgewiesen', () => {
    const q = quizAusFeldern('Frage', ['A', '', 'C', ''], 1)
    expect(q.ok).toBe(false)
    if (q.ok === false) { expect(q.grund).toBe('markiert_leer'); expect(q.text).toMatch(/leer/) }
    expect(quizAusFeldern('Frage', ['A', 'B', 'C', '   '], 3)).toMatchObject({ ok: false, grund: 'markiert_leer' })
  })
  it('leere Frage, zu wenige Antworten, keine Markierung', () => {
    expect(quizAusFeldern('  ', ['A', 'B'], 0)).toMatchObject({ ok: false, grund: 'frage_leer' })
    expect(quizAusFeldern(null, ['A', 'B'], 0)).toMatchObject({ ok: false, grund: 'frage_leer' })
    expect(quizAusFeldern('Frage', ['A', '', '', ''], 0)).toMatchObject({ ok: false, grund: 'zu_wenige' })
    expect(quizAusFeldern('Frage', ['A', 'B'], -1)).toMatchObject({ ok: false, grund: 'nicht_markiert' })
    expect(quizAusFeldern('Frage', ['A', 'B'], 2)).toMatchObject({ ok: false, grund: 'nicht_markiert' })
    expect(quizAusFeldern('Frage', ['A', 'B'], 1.5)).toMatchObject({ ok: false, grund: 'nicht_markiert' })
    expect(quizAusFeldern('Frage', ['A', 'B'], undefined)).toMatchObject({ ok: false, grund: 'nicht_markiert' })
    expect(quizAusFeldern('Frage', ['A', 'B'], '1')).toMatchObject({ ok: true, richtige: 1 })
  })
  it('zu lang', () => {
    expect(quizAusFeldern('x'.repeat(501), ['A', 'B'], 0)).toMatchObject({ ok: false, grund: 'zu_lang' })
    expect(quizAusFeldern('Frage', ['A', 'x'.repeat(301)], 0)).toMatchObject({ ok: false, grund: 'zu_lang' })
  })
})

describe('quizLesen: anzeigen und auswerten', () => {
  it('ältere Lernbücher: vier Plätze mit leeren Feldern, Index auf die Plätze', () => {
    const q = quizLesen({ quizFrage: 'Frage', quizAntworten: ['Blau', '', 'Rot', 'Grün'], quizRichtige: 2 })
    expect(q).toEqual({ frage: 'Frage', antworten: ['Blau', 'Rot', 'Grün'], richtige: 1 })
    expect(quizRichtig(q, 1)).toBe(true)
    expect(quizRichtig(q, 2)).toBe(false)
  })
  it('gespeicherte Form (Module, Beiträge) bleibt', () => {
    const q = quizLesen({ frage: 'F', antworten: ['a', 'b', 'c'], richtige: 2 })
    expect(q).toEqual({ frage: 'F', antworten: ['a', 'b', 'c'], richtige: 2 })
  })
  it('Markierung auf einer leeren oder fehlenden Antwort: keine Antwort gilt als richtig', () => {
    expect(quizLesen({ quizFrage: 'F', quizAntworten: ['a', '', 'c', 'd'], quizRichtige: 1 }).richtige).toBeNull()
    // Altfehler: gekürzte Liste mit Index des Platzes 3
    const alt = quizLesen({ frage: 'F', antworten: ['a', 'c', 'd'], richtige: 3 })
    expect(alt.richtige).toBeNull()
    expect(quizRichtig(alt, 3)).toBe(false)
    expect(quizRichtig(alt, null)).toBe(false)
    expect(quizLesen({ frage: 'F', antworten: ['a', 'b'], richtige: 'x' }).richtige).toBeNull()
    expect(quizLesen({ frage: 'F', antworten: ['a', 'b'], richtige: '1' }).richtige).toBe(1)
  })
  it('kaputte Daten', () => {
    expect(quizLesen(null)).toEqual({ frage: '', antworten: [], richtige: null })
    expect(quizLesen({ frage: 'F', antworten: 'a,b' })).toEqual({ frage: 'F', antworten: [], richtige: null })
    expect(quizLesen({ frage: 'F', antworten: [null, 3, 'x'], richtige: 1 })).toEqual({ frage: 'F', antworten: ['3', 'x'], richtige: 0 })
  })
})

describe('quizInFelder: zurück in den Editor', () => {
  it('füllt auf vier Felder auf, markiert die richtige', () => {
    expect(quizInFelder({ frage: 'F', antworten: ['a', 'b', 'c'], richtige: 1 })).toEqual({ frage: 'F', felder: ['a', 'b', 'c', ''], markiert: 1 })
    expect(quizInFelder({ quizFrage: 'F', quizAntworten: ['a', '', 'c', 'd'], quizRichtige: 3 })).toEqual({ frage: 'F', felder: ['a', 'c', 'd', ''], markiert: 2 })
    expect(quizInFelder({ frage: 'F', antworten: ['a', 'b', 'c', 'd', 'e'], richtige: 4 })).toEqual({ frage: 'F', felder: ['a', 'b', 'c', 'd', 'e'], markiert: 4 })
  })
  it('hin und zurück bleibt gleich', () => {
    const q = quizAusFeldern('F', ['', 'b', '', 'd'], 3)
    expect(q.ok).toBe(true)
    if (!q.ok) return
    const f = quizInFelder(q)
    expect(quizAusFeldern(f.frage, f.felder, f.markiert)).toEqual(q)
  })
})

describe('quizFragenLesen: Quiz-Block im Modul', () => {
  it('liest JSON-Text, Objekt und eine einzelne Frage', () => {
    const inhalt = JSON.stringify({ fragen: [{ frage: 'A?', antworten: ['x', 'y'], richtige: 1 }, { frage: '', antworten: ['z'] }] })
    expect(quizFragenLesen(inhalt)).toEqual([{ frage: 'A?', antworten: ['x', 'y'], richtige: 1 }])
    expect(quizFragenLesen({ frage: 'B?', antworten: ['1', '2'], richtige: 0 })).toEqual([{ frage: 'B?', antworten: ['1', '2'], richtige: 0 }])
    expect(quizFragenLesen('kein json')).toEqual([])
    expect(quizFragenLesen(null)).toEqual([])
  })
})
