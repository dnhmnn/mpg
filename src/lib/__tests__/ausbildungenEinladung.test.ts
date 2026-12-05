// Öffentliche Einladung: Antwort des Servers lesen, Merker im Browser, Fehler auf Deutsch, Rückweg ohne Hook
// (src/lib/ausbildungen/einladung.ts) und Kalendereintrag (src/lib/ausbildungen/kalender.ts).
import { describe, expect, it } from 'vitest'
import {
  alteSpeicherSchluessel, antwortAusServer, grundVon, leererMerker, MERKER_MAX, meldungAusFehler, merkerAusText,
  merkerMit, merkerOhne, organisationAmLink, routeFehlt, schluesselZumLink, schluesselZumTermin, terminAusAltemLink,
  terminAusServer, TEXTE, zustandAusStatus,
} from '../ausbildungen/einladung'
import { googleKalenderLink, icsDatei, icsDateiname, icsText, icsZeit, kalenderZeitMs, STANDARD_DAUER_MS, zeileFalten, zeitraum } from '../ausbildungen/kalender'

const SCHL = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4zAb7dEf0h'
const JETZT = Date.parse('2026-12-03T12:00:00.000Z')

describe('Einladung: Antwort des Servers', () => {
  it('liest den Termin und lässt Fremdes weg', () => {
    const t = terminAusServer({ id: 'ter000000000001', name: 'Erste Hilfe', beginn: '2026-12-10T17:00:00.000Z', ende: '', ort: 'Gerätehaus', beschreibung: 'Dienstkleidung', status: 'geplant', zustand: 'offen', lernkonzept: 'geheim' })
    expect(t).toEqual({ id: 'ter000000000001', name: 'Erste Hilfe', beginn: '2026-12-10T17:00:00.000Z', ende: '', ort: 'Gerätehaus', beschreibung: 'Dienstkleidung', status: 'geplant', zustand: 'offen' })
    expect(terminAusServer({ id: 'x', zustand: 'unbekannt' })?.zustand).toBe('offen')
    expect(terminAusServer({ id: 'x', zustand: 'abgesagt' })?.zustand).toBe('abgesagt')
    expect(terminAusServer(null)).toBeNull()
    expect(terminAusServer({ name: 'ohne Kennung' })).toBeNull()
    expect(terminAusServer([{ id: 'x' }])).toBeNull()
  })

  it('liest die eigene Antwort nur mit Zu- oder Absage', () => {
    expect(antwortAusServer({ name: 'Lena Berger', status: 'zusagen', geaendert: '2026-12-03T11:00:00.000Z' })).toEqual({ name: 'Lena Berger', status: 'zusagen', geaendert: '2026-12-03T11:00:00.000Z' })
    expect(antwortAusServer({ name: 'Lena Berger', status: 'zugesagt' })).toBeNull()
    expect(antwortAusServer(null)).toBeNull()
  })

  it('Rückweg ohne Hook: Kopie am alten Link, Organisation aus organizations_id', () => {
    const r = { id: 'tok1', token: 'abc', termin_id: 'ter1', termin_name: 'Funk', termin_datum: '2026-12-10 17:00:00.000Z', termin_ort: 'Wache', organizations_id: 'orgA' }
    expect(terminAusAltemLink(r)).toMatchObject({ id: 'ter1', name: 'Funk', beginn: '2026-12-10 17:00:00.000Z', ende: '', ort: 'Wache', zustand: 'offen' })
    expect(organisationAmLink(r)).toBe('orgA')
    expect(organisationAmLink({ ...r, organizations_id: '', organization_id: 'orgB' })).toBe('orgB')
    expect(organisationAmLink({ ...r, organizations_id: undefined })).toBe('')
    expect(zustandAusStatus('abgesagt')).toBe('abgesagt')
    expect(zustandAusStatus('abgeschlossen')).toBe('abgeschlossen')
    expect(zustandAusStatus('laufend')).toBe('offen')
  })
})

describe('Einladung: Fehler', () => {
  const fehler = (status: number, data: Record<string, unknown>) => ({ status, data, message: 'Something went wrong.' })

  it('erkennt einen Server ohne die Route (404 ohne grund und ohne success)', () => {
    expect(routeFehlt(fehler(404, { code: 404, message: "The requested resource wasn't found.", data: {} }))).toBe(true)
    expect(routeFehlt(fehler(404, { status: 404, grund: 'nicht_gefunden', message: 'Dieser Einladungslink ist ungültig.' }))).toBe(false)
    // der bisherige Hook kannte den Link nicht: kein Rückweg, sonst schriebe die Seite direkt in die Sammlung
    expect(routeFehlt(fehler(404, { success: false, error: 'Einladung nicht gefunden' }))).toBe(false)
    expect(routeFehlt(fehler(410, {}))).toBe(false)
    expect(routeFehlt(fehler(0, {}))).toBe(false)
    expect(routeFehlt(null)).toBe(false)
  })

  it('zeigt nur deutsche Texte, nie den englischen von PocketBase', () => {
    expect(meldungAusFehler(fehler(409, { grund: 'abgesagt', message: 'Dieser Termin wurde abgesagt.' }))).toBe('Dieser Termin wurde abgesagt.')
    expect(meldungAusFehler(fehler(400, { message: 'Something went wrong while processing your request.' }))).toBe(TEXTE.fehler)
    expect(meldungAusFehler(fehler(500, { success: false, error: 'constraint failed' }))).toBe(TEXTE.fehler)
    expect(meldungAusFehler(fehler(404, {}))).toBe(TEXTE.ungueltig)
    expect(meldungAusFehler(fehler(410, {}))).toBe(TEXTE.ersetzt)
    expect(meldungAusFehler(fehler(429, {}))).toBe(TEXTE.zu_viele)
    expect(meldungAusFehler({ status: 0, isAbort: false, data: {} })).toBe(TEXTE.verbindung)
    expect(meldungAusFehler(new TypeError('Failed to fetch'))).toBe(TEXTE.verbindung)
    expect(grundVon(fehler(410, { grund: 'ersetzt' }))).toBe('ersetzt')
    expect(grundVon(fehler(404, {}))).toBe('')
  })
})

describe('Einladung: Merker im Browser', () => {
  it('merkt sich nur Schlüssel je Termin und Termin je Link, nie Name oder Antwort', () => {
    let m = merkerMit(leererMerker(), 'linkA', 'ter1', SCHL)
    expect(schluesselZumLink(m, 'linkA')).toBe(SCHL)
    expect(schluesselZumTermin(m, 'ter1')).toBe(SCHL)
    // neuer Link zum selben Termin: Schlüssel gilt weiter
    m = merkerMit(m, 'linkNeu', 'ter1')
    expect(schluesselZumLink(m, 'linkNeu')).toBe(SCHL)
    const text = JSON.stringify(m)
    expect(merkerAusText(text)).toEqual(m)
    expect(text).not.toMatch(/zusagen|absagen|Lena/)
    m = merkerOhne(m, 'ter1')
    expect(schluesselZumLink(m, 'linkA')).toBe('')
  })

  it('verwirft Kaputtes und Fremdes', () => {
    expect(merkerAusText('kaputt{')).toEqual(leererMerker())
    expect(merkerAusText(null)).toEqual(leererMerker())
    expect(merkerAusText(JSON.stringify({ termine: { ter1: 'kurz', 'a b': SCHL, ter2: SCHL }, links: { x: 'ter2', 'y"': 'ter2', z: 5 } })))
      .toEqual({ termine: { ter2: SCHL }, links: { x: 'ter2' } })
    expect(merkerMit(leererMerker(), 'link', 'ter1', 'zu kurz')).toEqual({ termine: {}, links: { link: 'ter1' } })
  })

  it('hält höchstens 50 Termine, die ältesten fallen weg', () => {
    let m = leererMerker()
    for (let i = 0; i < MERKER_MAX + 5; i++) m = merkerMit(m, 'link' + i, 'ter' + i, SCHL)
    expect(Object.keys(m.termine).length).toBe(MERKER_MAX)
    expect(m.termine.ter0).toBeUndefined()
    expect(m.termine['ter' + (MERKER_MAX + 4)]).toBe(SCHL)
  })

  it('kennt die alten Einträge der bisherigen Seite (zum Löschen)', () => {
    expect(alteSpeicherSchluessel('abc')).toEqual(['einladung_abc', 'einladung_abc_name', 'einladung_abc_id'])
  })
})

describe('Kalendereintrag', () => {
  const termin = { id: 'ter000000000001', name: 'Erste Hilfe; Teil 1, Praxis', beginn: '2026-12-10T17:00:00.000Z', ende: '2026-12-10T20:30:00.000Z', ort: 'Gerätehaus Musterstadt, Halle 2', beschreibung: 'Bitte mitbringen:\nDienstkleidung\\Handschuhe' }

  it('liest ISO und PocketBase-Zeiten, ohne Zone als UTC', () => {
    expect(kalenderZeitMs('2026-12-10 17:00:00.000Z')).toBe(Date.parse('2026-12-10T17:00:00.000Z'))
    expect(kalenderZeitMs('2026-12-10T17:00:00')).toBe(Date.parse('2026-12-10T17:00:00.000Z'))
    expect(kalenderZeitMs('2026-12-10T18:00:00+01:00')).toBe(Date.parse('2026-12-10T17:00:00.000Z'))
    expect(kalenderZeitMs('')).toBeNull()
    expect(kalenderZeitMs('morgen')).toBeNull()
  })

  it('ohne Ende oder mit Ende vor dem Beginn dauert der Termin 2 Stunden', () => {
    const a = Date.parse('2026-12-10T17:00:00.000Z')
    expect(zeitraum({ beginn: '2026-12-10T17:00:00.000Z', ende: '' })).toEqual({ beginn: a, ende: a + STANDARD_DAUER_MS })
    expect(zeitraum({ beginn: '2026-12-10T17:00:00.000Z', ende: '2026-12-10T16:00:00.000Z' })).toEqual({ beginn: a, ende: a + STANDARD_DAUER_MS })
    expect(zeitraum({ beginn: '2026-12-10T17:00:00.000Z', ende: '2026-12-10T17:00:00.000Z' })).toEqual({ beginn: a, ende: a + STANDARD_DAUER_MS })
    expect(zeitraum({ beginn: '' })).toBeNull()
  })

  it('maskiert Text nach RFC 5545', () => {
    expect(icsText('a;b,c\\d\r\ne\nf')).toBe('a\\;b\\,c\\\\d\\ne\\nf')
  })

  it('faltet nach 75 Oktetten, ohne Umlaute zu zerteilen', () => {
    const lang = 'DESCRIPTION:' + 'ä'.repeat(100)
    const gefaltet = zeileFalten(lang)
    const teile = gefaltet.split('\r\n')
    expect(teile.length).toBeGreaterThan(1)
    for (const t of teile) expect(new TextEncoder().encode(t).length).toBeLessThanOrEqual(75)
    for (const t of teile.slice(1)) expect(t.startsWith(' ')).toBe(true)
    expect(teile.map((t, i) => (i ? t.slice(1) : t)).join('')).toBe(lang)
    expect(zeileFalten('kurz')).toBe('kurz')
  })

  it('.ics mit UID, DTSTAMP und echtem Ende, CRLF', () => {
    const ics = icsDatei(termin, JETZT)!
    expect(ics).toContain('UID:ter000000000001@responda.systems\r\n')
    expect(ics).toContain(`DTSTAMP:${icsZeit(JETZT)}\r\n`)
    expect(ics).toContain('DTSTART:20261210T170000Z\r\n')
    expect(ics).toContain('DTEND:20261210T203000Z\r\n')
    expect(ics).toContain('SUMMARY:Erste Hilfe\\; Teil 1\\, Praxis\r\n')
    expect(ics).toContain('LOCATION:Gerätehaus Musterstadt\\, Halle 2\r\n')
    expect(ics).toContain('DESCRIPTION:Bitte mitbringen:\\nDienstkleidung\\\\Handschuhe\r\n')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true)
    expect(ics.split('\r\n').every((z) => !z.includes('\n'))).toBe(true)
    const ohneEnde = icsDatei({ ...termin, ende: '', ort: '', beschreibung: '' }, JETZT)!
    expect(ohneEnde).toContain('DTEND:20261210T190000Z\r\n')
    expect(ohneEnde).not.toContain('LOCATION')
    expect(icsDatei({ ...termin, beginn: '' }, JETZT)).toBeNull()
  })

  it('Google-Link mit Beginn und Ende, Dateiname ohne Sonderzeichen', () => {
    const g = new URL(googleKalenderLink(termin)!)
    expect(g.searchParams.get('dates')).toBe('20261210T170000Z/20261210T203000Z')
    expect(g.searchParams.get('text')).toBe(termin.name)
    expect(g.searchParams.get('location')).toBe(termin.ort)
    expect(googleKalenderLink({ ...termin, beginn: 'kaputt' })).toBeNull()
    expect(icsDateiname('Übung: Brandschutz / Löschen')).toBe('Ubung_Brandschutz_Loschen.ics')
    expect(icsDateiname('')).toBe('Termin.ics')
  })
})
