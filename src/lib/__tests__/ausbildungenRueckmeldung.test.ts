// Prüffälle zu src/lib/ausbildungen/rueckmeldung.ts: wirksame Zu- und Absage und Anwesenheit je Person aus
// Eintrag am Termin und Rückmeldungen über den Einladungslink (Durchsicht 03.12.2026). Erfundene Namen.
import { describe, expect, it } from 'vitest'
import {
  anwesenheitSetzen, normName, personAmTermin, rueckmeldungenFuerTermin, rueckmeldungenNachTermin, wirksameZusage,
  zuordnenPlan, zusageSetzen, zusageZiel, type EintragDaten, type LinkDaten, type Schreibschritt,
} from '../ausbildungen/rueckmeldung'

const T = 'termin1'
const zeit = (h: number, min = 0) => `2026-12-0${h < 24 ? 1 : 2} ${String(h % 24).padStart(2, '0')}:${String(min).padStart(2, '0')}:00.000Z`
const NAMEN: Record<string, string> = {
  max: 'Max Mustermann', lena: 'Lena Berger', maxi: 'Maximilian Huber', anna1: 'Anna Berger', anna2: 'Anna Berger', erika: 'Erika Muster',
}
const nameVon = (id: string) => NAMEN[id]

const eintrag = (id: string, person: string, teil: Partial<EintragDaten> = {}): EintragDaten =>
  ({ id, termin_id: T, teilnehmer_id: person, status: 'eingeladen', ...teil })
const link = (id: string, name: string, status: 'zusagen' | 'absagen', teil: Partial<LinkDaten> = {}): LinkDaten =>
  ({ id, termin_id: T, name, status, created: zeit(8), ...teil })

/** Schreibschritte auf die Daten anwenden (wie die Seite es nach dem Speichern tut) */
function anwenden(schritte: Schreibschritt[], e: EintragDaten[], l: LinkDaten[]) {
  for (const s of schritte) {
    if (s.sammlung === 'ausbildungen_termine_user') {
      const i = e.findIndex(x => x.id === s.id)
      e[i] = { ...e[i], ...s.daten } as EintragDaten
    } else {
      const i = l.findIndex(x => x.id === s.id)
      l[i] = { ...l[i], ...s.daten } as LinkDaten
    }
  }
}

describe('wirksameZusage: ohne updated', () => {
  it('Eintrag ohne Zeitpunkt verliert gegen eine Link-Antwort', () => {
    expect(wirksameZusage(eintrag('e', 'max', { status: 'zugesagt' }), link('l', 'Max Mustermann', 'absagen'))).toEqual({ zusage: 'abgesagt', quelle: 'link' })
    expect(wirksameZusage(eintrag('e', 'max'), link('l', 'Max Mustermann', 'zusagen'))).toEqual({ zusage: 'zugesagt', quelle: 'link' })
  })
  it('sonst gilt der jüngere; gleich alt: der Eintrag', () => {
    const l = link('l', 'Max', 'absagen', { status_am: zeit(10) })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'zugesagt', status_am: zeit(9) }), l).zusage).toBe('abgesagt')
    expect(wirksameZusage(eintrag('e', 'max', { status: 'zugesagt', status_am: zeit(11) }), l).zusage).toBe('zugesagt')
    expect(wirksameZusage(eintrag('e', 'max', { status: 'zugesagt', status_am: zeit(10) }), l)).toEqual({ zusage: 'zugesagt', quelle: 'eintrag' })
  })
  it('Link-Antwort ohne status_am zählt mit created; ohne Link der Eintrag', () => {
    const l = link('l', 'Max', 'absagen', { created: zeit(10) })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'zugesagt', status_am: zeit(9) }), l).zusage).toBe('abgesagt')
    expect(wirksameZusage(eintrag('e', 'max', { status: 'entschuldigt' }), null)).toEqual({ zusage: 'entschuldigt', quelle: 'eintrag' })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'unsinn' }), null).zusage).toBe('eingeladen')
    expect(wirksameZusage(null, link('l', 'X', 'zusagen'))).toEqual({ zusage: 'zugesagt', quelle: 'link' })
  })
})

describe('Übergang ohne status_am am Server (Durchsicht 04.12.2026)', () => {
  it('Max sagt am 01.12. über den Link ab (zugeordnet), die Verwaltung setzt am 03.12. „zugesagt“: Zusage gilt', () => {
    // Ohne das Feld verwirft PocketBase status_am still; der Eintrag hat dann nur updated
    const e = [eintrag('e1', 'max', { status: 'zugesagt', updated: '2026-12-03 09:00:00.000Z' })]
    const l = [link('l1', 'Max Mustermann', 'absagen', { teilnehmer_id: 'max', created: '2026-12-01 18:00:00.000Z' })]
    const p = personAmTermin(rueckmeldungenFuerTermin(T, e, l, nameVon), 'max')!
    expect([p.zusage, p.zusageQuelle, p.anwesenheit, p.anwesenheitQuelle]).toEqual(['zugesagt', 'eintrag', '', 'keine'])
  })
  it('Rückfall auf updated nur mit einer Rückmeldung; „eingeladen“ ohne status_am verliert weiter', () => {
    const l = link('l', 'Max', 'zusagen', { created: zeit(10) })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'abgesagt', updated: zeit(11) }), l)).toEqual({ zusage: 'abgesagt', quelle: 'eintrag' })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'abgesagt', updated: zeit(9) }), l)).toEqual({ zusage: 'zugesagt', quelle: 'link' })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'eingeladen', updated: zeit(11) }), l)).toEqual({ zusage: 'zugesagt', quelle: 'link' })
  })
  it('status_am geht vor updated: Anwesenheit eintragen (neues updated) kippt die Rückmeldung nicht', () => {
    const l = link('l', 'Max', 'absagen', { status_am: zeit(10) })
    expect(wirksameZusage(eintrag('e', 'max', { status: 'zugesagt', status_am: zeit(9), updated: zeit(12) }), l).zusage).toBe('abgesagt')
  })
})

describe('Fehler „Anwesenheit eintragen kippt die Rückmeldung“', () => {
  it('Max sagt zu, dann über den Link ab; „Krank“ eintragen ändert die Absage nicht', () => {
    const e = [eintrag('e1', 'max', { status: 'zugesagt', status_am: zeit(9) })]
    const l = [link('l1', 'Max Mustermann', 'absagen', { status_am: zeit(10) })]
    let r = rueckmeldungenFuerTermin(T, e, l, nameVon)
    expect(r.personen[0]).toMatchObject({ zusage: 'abgesagt', anwesenheit: 'entschuldigt', anwesenheitQuelle: 'abgeleitet', gespeicherteAnwesenheit: '' })
    anwenden(anwesenheitSetzen(r.personen[0], 'krank'), e, l)
    expect(e[0]).toMatchObject({ anwesenheit_status: 'krank', anwesend: false, status: 'zugesagt', status_am: zeit(9) })
    r = rueckmeldungenFuerTermin(T, e, l, nameVon)
    expect(r.personen[0]).toMatchObject({ zusage: 'abgesagt', anwesenheit: 'krank', anwesenheitQuelle: 'eintrag' })
    expect(r.zaehler).toMatchObject({ zugesagt: 0, abgesagt: 1, krank: 1 })
  })
})

describe('Fehler „Knöpfe rechnen mit einem anderen Wert, als sie anzeigen“', () => {
  it('(a) Zusage über den Link lässt sich zurücknehmen', () => {
    const e = [eintrag('e1', 'lena')]
    const l = [link('l1', 'Lena Berger', 'zusagen', { status_am: zeit(8) })]
    let p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p.zusage).toBe('zugesagt')
    expect(zusageZiel(p.zusage)).toBe('eingeladen')
    anwenden([{ sammlung: 'ausbildungen_termine_user', id: 'e1', daten: zusageSetzen(zusageZiel(p.zusage), Date.parse('2026-12-01T09:00:00Z')) }], e, l)
    p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p).toMatchObject({ zusage: 'eingeladen', zusageQuelle: 'eintrag' })
    expect(zusageZiel(p.zusage)).toBe('zugesagt')
  })
  it('(b) zugesagt, später über den Link abgesagt: ein Tipp auf „Zusagen“ wirkt sofort', () => {
    const e = [eintrag('e1', 'max', { status: 'zugesagt', status_am: zeit(8) })]
    const l = [link('l1', 'Max Mustermann', 'absagen', { status_am: zeit(9) })]
    let p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p.zusage).toBe('abgesagt')
    const ziel = zusageZiel(p.zusage)
    expect(ziel).toBe('zugesagt')
    anwenden([{ sammlung: 'ausbildungen_termine_user', id: 'e1', daten: zusageSetzen(ziel, Date.parse('2026-12-01T10:00:00Z')) }], e, l)
    p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p.zusage).toBe('zugesagt')
  })
  it('zusageSetzen schreibt immer status_am im Format von PocketBase, nie Anwesenheit', () => {
    expect(zusageSetzen('zugesagt', Date.parse('2026-12-01T10:00:00Z'))).toEqual({ status: 'zugesagt', status_am: '2026-12-01 10:00:00.000Z' })
    expect(zusageSetzen('unsinn' as never, 0).status).toBe('eingeladen')
  })
})

describe('Fehler „Abgeleiteter Wert lässt sich nicht aufheben, gesetzter geht beim Zuordnen verloren“', () => {
  it('(a) abgeleitetes „Entschuldigt“: ein Tipp darauf speichert es ausdrücklich, ein zweiter hebt es wieder auf', () => {
    const e = [eintrag('e1', 'lena')]
    const l = [link('l1', 'Lena Berger', 'absagen')]
    let p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p).toMatchObject({ anwesenheit: 'entschuldigt', anwesenheitQuelle: 'abgeleitet', gespeicherteAnwesenheit: '' })
    const s1 = anwesenheitSetzen(p, 'entschuldigt')
    expect(s1).toEqual([{ sammlung: 'ausbildungen_termine_user', id: 'e1', daten: { anwesenheit_status: 'entschuldigt', anwesend: false } }])
    anwenden(s1, e, l)
    p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p).toMatchObject({ anwesenheit: 'entschuldigt', anwesenheitQuelle: 'eintrag', gespeicherteAnwesenheit: 'entschuldigt' })
    anwenden(anwesenheitSetzen(p, 'entschuldigt'), e, l)
    p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p).toMatchObject({ anwesenheit: 'entschuldigt', anwesenheitQuelle: 'abgeleitet' })
    // „Da“ geht vor der Ableitung
    anwenden(anwesenheitSetzen(p, 'da'), e, l)
    p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p).toMatchObject({ anwesenheit: 'da', anwesenheitQuelle: 'eintrag', zusage: 'abgesagt' })
    expect(e[0].anwesend).toBe(true)
  })

  it('(b) „Max Huber“ sagt ab, kommt aber; „Da“ an der Link-Zeile, dann Zuordnung zu Maximilian Huber: bleibt „Da“', () => {
    const e = [eintrag('e1', 'maxi')]
    const l = [link('l1', 'Max Huber', 'absagen', { status_am: zeit(8) })]
    let r = rueckmeldungenFuerTermin(T, e, l, nameVon)
    expect(r.nurLink).toHaveLength(1)
    expect(r.nurLink[0]).toMatchObject({ name: 'Max Huber', zusage: 'abgesagt', anwesenheit: 'entschuldigt', anwesenheitQuelle: 'abgeleitet' })
    anwenden(anwesenheitSetzen(r.nurLink[0], 'da'), e, l)
    r = rueckmeldungenFuerTermin(T, e, l, nameVon)
    expect(r.nurLink[0]).toMatchObject({ anwesenheit: 'da', anwesenheitQuelle: 'link' })
    expect(r.zaehler).toMatchObject({ da: 1, entschuldigt: 0, eingeladen: 2 })

    const plan = zuordnenPlan(l[0], 'maxi', e[0])
    expect(plan).toEqual([
      { sammlung: 'ausbildungen_einladungen', id: 'l1', daten: { teilnehmer_id: 'maxi' } },
      { sammlung: 'ausbildungen_termine_user', id: 'e1', daten: { anwesenheit_status: 'da', anwesend: true } },
      { sammlung: 'ausbildungen_einladungen', id: 'l1', daten: { anwesenheit_status: '' } },
    ])
    // Nach jedem Schritt stimmt die Anzeige (falls ein späterer scheitert)
    for (let n = 1; n <= plan.length; n++) {
      const e2 = e.map(x => ({ ...x })), l2 = l.map(x => ({ ...x }))
      anwenden(plan.slice(0, n), e2, l2)
      const r2 = rueckmeldungenFuerTermin(T, e2, l2, nameVon)
      expect(r2.nurLink).toHaveLength(0)
      expect(r2.personen[0]).toMatchObject({ personId: 'maxi', zusage: 'abgesagt', anwesenheit: 'da' })
      expect(r2.zaehler).toMatchObject({ da: 1, entschuldigt: 0, eingeladen: 1, abgesagt: 1 })
    }
  })

  it('Zuordnen ohne Anwesenheit oder mit eigener Anwesenheit am Eintrag: nur die Zuordnung', () => {
    const l = link('l1', 'Max Huber', 'zusagen', { anwesenheit_status: 'da' })
    expect(zuordnenPlan(link('l0', 'Max Huber', 'zusagen'), 'maxi', eintrag('e1', 'maxi'))).toHaveLength(1)
    expect(zuordnenPlan(l, 'maxi', eintrag('e1', 'maxi', { anwesenheit_status: 'fehlend' }))).toHaveLength(1)
    expect(zuordnenPlan(l, 'maxi', null)).toHaveLength(1)
    expect(zuordnenPlan(l, 'maxi', eintrag('e9', 'andere'))).toHaveLength(1)
  })

  it('Aufheben räumt auch Werte an Link-Antworten weg, sonst schienen sie durch', () => {
    const e = [eintrag('e1', 'maxi', { anwesenheit_status: 'da', anwesend: true })]
    const l = [link('l1', 'Max Huber', 'zusagen', { teilnehmer_id: 'maxi', anwesenheit_status: 'da' })]
    const p = rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]
    expect(p.gespeicherteAnwesenheit).toBe('da')
    const s = anwesenheitSetzen(p, 'da')
    expect(s).toEqual([
      { sammlung: 'ausbildungen_termine_user', id: 'e1', daten: { anwesenheit_status: '', anwesend: false } },
      { sammlung: 'ausbildungen_einladungen', id: 'l1', daten: { anwesenheit_status: '' } },
    ])
    anwenden(s, e, l)
    expect(rueckmeldungenFuerTermin(T, e, l, nameVon).personen[0]).toMatchObject({ anwesenheit: '', anwesenheitQuelle: 'keine' })
  })

  it('Person nur über eine zugeordnete Link-Antwort (ohne Eintrag): Anwesenheit an der neuesten Antwort', () => {
    const l = [
      link('l1', 'Erika M.', 'zusagen', { teilnehmer_id: 'erika', status_am: zeit(8) }),
      link('l2', 'Erika Muster', 'zusagen', { status_am: zeit(9) }),
    ]
    const r = rueckmeldungenFuerTermin(T, [], l, nameVon)
    expect(r.personen.map(p => p.personId)).toEqual(['erika'])
    expect(r.personen[0].eintrag).toBeNull()
    expect(r.personen[0].links.map(x => x.id)).toEqual(['l2', 'l1'])
    expect(anwesenheitSetzen(r.personen[0], 'fehlend')).toEqual([{ sammlung: 'ausbildungen_einladungen', id: 'l2', daten: { anwesenheit_status: 'fehlend' } }])
  })
})

describe('Fehler „Neuere Link-Antwort verliert gegen eine ältere, von Hand zugeordnete“', () => {
  it('Max Musterman (Tippfehler, zugeordnet) sagt zu, später Max Mustermann ab: Absage gilt, keine Link-Person', () => {
    const e = [eintrag('e1', 'max')]
    const l = [
      link('l1', 'Max Musterman', 'zusagen', { teilnehmer_id: 'max', status_am: zeit(8) }),
      link('l2', 'Max Mustermann', 'absagen', { status_am: zeit(12) }),
    ]
    const r = rueckmeldungenFuerTermin(T, e, l, nameVon)
    expect(r.personen[0]).toMatchObject({ zusage: 'abgesagt', zusageQuelle: 'link' })
    expect(r.personen[0].link?.id).toBe('l2')
    expect(r.nurLink).toHaveLength(0)
    expect(r.zaehler).toMatchObject({ eingeladen: 1, abgesagt: 1, zugesagt: 0, linkAntworten: 1 })
  })
})

describe('Fehler „Nach neuem Link erscheint eine zugeordnete Person zusätzlich als Link-Person“', () => {
  it('Max Huber über den alten Link Maximilian zugeordnet; über den neuen Link mit demselben Namen abgesagt', () => {
    const e = [eintrag('e1', 'maxi')]
    const l = [
      link('l1', 'Max Huber', 'zusagen', { teilnehmer_id: 'maxi', status_am: zeit(8) }),
      link('l2', ' max  huber ', 'absagen', { status_am: zeit(13) }),
    ]
    const r = rueckmeldungenFuerTermin(T, e, l, nameVon)
    expect(r.nurLink).toHaveLength(0)
    expect(r.personen[0]).toMatchObject({ personId: 'maxi', zusage: 'abgesagt' })
    expect(r.zaehler.eingeladen).toBe(1)
  })
})

describe('Zuordnung über Namen', () => {
  it('gleicher Name (ohne Groß/klein, Leerraum) wie genau eine eingetragene Person', () => {
    const r = rueckmeldungenFuerTermin(T, [eintrag('e1', 'lena')], [link('l1', '  lena   BERGER ', 'zusagen')], nameVon)
    expect(r.personen[0]).toMatchObject({ zusage: 'zugesagt' })
    expect(r.nurLink).toHaveLength(0)
  })
  it('zwei Personen mit demselben Namen: die Antwort bleibt ohne Person', () => {
    const r = rueckmeldungenFuerTermin(T, [eintrag('e1', 'anna1'), eintrag('e2', 'anna2')], [link('l1', 'Anna Berger', 'zusagen')], nameVon)
    expect(r.personen.map(p => p.zusage)).toEqual(['eingeladen', 'eingeladen'])
    expect(r.nurLink).toHaveLength(1)
    expect(r.zaehler).toMatchObject({ eingeladen: 3, zugesagt: 1, offen: 2, nurLink: 1 })
  })
  it('Link-Personen je Name zusammengefasst, die neueste zählt', () => {
    const r = rueckmeldungenFuerTermin(T, [], [
      link('l1', 'Tom Fremd', 'zusagen', { status_am: zeit(8) }),
      link('l2', 'tom fremd', 'absagen', { status_am: zeit(9) }),
      link('l3', 'Ida Neu', 'zusagen', { status_am: zeit(7) }),
    ], nameVon)
    expect(r.nurLink.map(x => [x.name, x.zusage])).toEqual([['tom fremd', 'abgesagt'], ['Ida Neu', 'zugesagt']])
    expect(r.zaehler).toMatchObject({ eingeladen: 2, personen: 0, nurLink: 2, zugesagt: 1, abgesagt: 1, entschuldigt: 1, linkAntworten: 2 })
  })
  it('normName', () => {
    expect(normName('  Max   MUSTERMANN ')).toBe('max mustermann')
    expect(normName('Jose' + String.fromCharCode(0x301))).toBe(normName('José'))
    expect(normName(null)).toBe('')
  })
})

describe('Sonstiges', () => {
  it('andere Termine, ungültige Antworten und doppelte Einträge zählen nicht', () => {
    const r = rueckmeldungenFuerTermin(T, [
      eintrag('e1', 'lena'), eintrag('e2', 'lena', { status: 'zugesagt' }), { ...eintrag('e3', 'max'), termin_id: 'anderer' },
    ], [
      link('l1', 'Lena Berger', 'zusagen', { termin_id: 'anderer' }), { ...link('l2', 'Lena Berger', 'zusagen'), status: 'vielleicht' },
    ], nameVon)
    expect(r.personen).toHaveLength(1)
    expect(r.personen[0]).toMatchObject({ zusage: 'eingeladen', links: [] })
    expect(r.nurLink).toHaveLength(0)
  })
  it('altes Feld anwesend = true gilt als „da“', () => {
    const r = rueckmeldungenFuerTermin(T, [eintrag('e1', 'lena', { anwesend: true })], [], nameVon)
    expect(r.personen[0]).toMatchObject({ anwesenheit: 'da', gespeicherteAnwesenheit: 'da' })
    expect(anwesenheitSetzen(r.personen[0], 'da')).toEqual([{ sammlung: 'ausbildungen_termine_user', id: 'e1', daten: { anwesenheit_status: '', anwesend: false } }])
  })
  it('Zähler eines Termins', () => {
    const r = rueckmeldungenFuerTermin(T, [
      eintrag('e1', 'lena', { status: 'zugesagt', status_am: zeit(8), anwesenheit_status: 'da' }),
      eintrag('e2', 'max', { anwesenheit_status: 'fehlend' }),
      eintrag('e3', 'erika', { status: 'entschuldigt', status_am: zeit(8) }),
      eintrag('e4', 'maxi', { status: 'zugesagt', status_am: zeit(8), anwesenheit_status: 'krank' }),
    ], [link('l1', 'Gast Person', 'zusagen', { anwesenheit_status: 'da' })], nameVon)
    expect(r.zaehler).toEqual({
      eingeladen: 5, personen: 4, nurLink: 1, zugesagt: 3, abgesagt: 1, offen: 1, da: 2, krank: 1, entschuldigt: 1, fehlend: 1, linkAntworten: 1,
    })
  })
  it('alle Termine auf einmal (nicht nur der zuletzt geöffnete)', () => {
    const e = [eintrag('e1', 'lena'), { ...eintrag('e2', 'lena'), termin_id: 'B' }]
    const l = [link('l1', 'Lena Berger', 'absagen'), { ...link('l2', 'Lena Berger', 'absagen'), termin_id: 'B' }, { ...link('l3', 'Nur Link', 'zusagen'), termin_id: 'C' }]
    const alle = rueckmeldungenNachTermin(e, l, nameVon)
    expect([...alle.keys()].sort()).toEqual(['B', 'C', T])
    expect(personAmTermin(alle.get(T), 'lena')?.anwesenheit).toBe('entschuldigt')
    expect(personAmTermin(alle.get('B'), 'lena')?.anwesenheit).toBe('entschuldigt')
    expect(alle.get('C')?.zaehler.zugesagt).toBe(1)
    expect(personAmTermin(alle.get('C'), 'lena')).toBeNull()
    expect(personAmTermin(undefined, 'lena')).toBeNull()
    const nur = rueckmeldungenNachTermin(e, l, nameVon, ['B', 'leer'])
    expect([...nur.keys()]).toEqual(['B', 'leer'])
    expect(nur.get('leer')?.zaehler.eingeladen).toBe(0)
  })
})
