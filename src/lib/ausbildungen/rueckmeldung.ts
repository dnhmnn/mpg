// Zu- und Absagen und Anwesenheit je Person an einem Termin, aus dem Eintrag am Termin
// (ausbildungen_termine_user) und den Rückmeldungen über den Einladungslink (ausbildungen_einladungen).
//
// Fehler der Durchsicht vom 03.12.2026, die das hier behebt:
// - „Wirksamer Status vergleicht mit ‚updated‘: Anwesenheit eintragen kippt die Rückmeldung“. Jetzt zählt
//   nur der Zeitpunkt der Rückmeldung selbst: status_am am Eintrag (setzt der Server mit Serverzeit, sobald
//   eine Anfrage status schickt: Verwaltung, Lernbar; pb_hooks/einladung.pb.js) und status_am an der
//   Link-Antwort (setzt der Hook bei jeder neuen oder geänderten Antwort; ältere Antworten ohne das Feld:
//   created). Anwesenheit, Zuordnung oder Notizen ändern nichts daran. Bei gleichem Zeitpunkt gilt der Eintrag.
//   Übergang (Durchsicht 04.12.2026): Solange das Feld am Server fehlt (scripts/ausbildungen-regeln.py legt es
//   an) oder ein Eintrag vor dem Feld gespeichert wurde, hat er kein status_am. Ein solcher Eintrag mit einer
//   Rückmeldung (status nicht „eingeladen“) zählt dann mit updated wie bisher, damit eine Zusage der Verwaltung
//   oder aus der Lernbar nicht von jeder Link-Antwort überdeckt wird. Ohne Rückmeldung verliert er.
// - „Knöpfe rechnen mit einem anderen Wert, als sie anzeigen“: Die Knöpfe setzen einen Zielwert, der vom
//   angezeigten Wert ausgeht (zusageZiel, zusageSetzen mit status_am); die Anwesenheit geht vom gespeicherten
//   Wert aus (gespeicherteAnwesenheit), nie vom abgeleiteten.
// - „Abgeleiteter Wert lässt sich nicht aufheben, gesetzter geht beim Zuordnen verloren“: Reihenfolge der
//   Anwesenheit: eigener Wert am Eintrag, dann der Wert der zugeordneten Link-Antwort, erst danach die
//   Ableitung aus einer Absage („entschuldigt“, nur blass anzeigen). Beim Zuordnen zieht der Wert der
//   Link-Antwort an den Eintrag um (zuordnenPlan).
// - „Neuere Link-Antwort verliert gegen eine ältere, von Hand zugeordnete“ und „nach neuem Link erscheint
//   eine zugeordnete Person zusätzlich als Link-Person“: Alle Antworten einer Person werden gesammelt (über
//   die Zuordnung, über einen Namen, den die Verwaltung am selben Termin schon einmal dieser Person zugeordnet
//   hat, oder über den gleichen Namen wie genau eine eingetragene Person), die neueste zählt; je Termin, nicht
//   je Link.
// - „Rückmeldungen über den Link nur für den zuletzt geöffneten Termin“: rueckmeldungenNachTermin rechnet alle
//   Termine auf einmal (Karten, Jahresplan).
//
// Prüffälle: src/lib/__tests__/ausbildungenRueckmeldung.test.ts

import { alsPbZeit, zeitMs } from './zeit'

export type Zusage = 'eingeladen' | 'zugesagt' | 'abgesagt' | 'entschuldigt'
export type Anwesenheit = 'da' | 'krank' | 'entschuldigt' | 'fehlend'
export const ANWESENHEITEN: readonly Anwesenheit[] = ['da', 'krank', 'entschuldigt', 'fehlend']

/** Eintrag einer Person am Termin (ausbildungen_termine_user) */
export interface EintragDaten {
  id: string
  termin_id: string
  teilnehmer_id: string
  status?: string | null
  /** Zeitpunkt der letzten Rückmeldung (setzt der Server; fehlt bei älteren Einträgen und ohne das Feld) */
  status_am?: string | null
  /** Letzte Änderung des Eintrags (nur Rückfall, solange status_am fehlt) */
  updated?: string | null
  anwesenheit_status?: string | null
  /** Altes Feld: true ohne anwesenheit_status gilt als „da“ */
  anwesend?: boolean | null
}

/** Rückmeldung über den Einladungslink (ausbildungen_einladungen) */
export interface LinkDaten {
  id: string
  termin_id: string
  name?: string | null
  /** 'zusagen' | 'absagen' */
  status?: string | null
  /** Von der Verwaltung zugeordnete Person */
  teilnehmer_id?: string | null
  anwesenheit_status?: string | null
  /** Zeitpunkt der Antwort (setzt der Hook); ältere Antworten: created */
  status_am?: string | null
  created?: string | null
}

export type ZusageQuelle = 'eintrag' | 'link'
export type AnwesenheitQuelle = 'eintrag' | 'link' | 'abgeleitet' | 'keine'

export interface PersonRueckmeldung {
  personId: string
  eintrag: EintragDaten | null
  /** Alle Link-Antworten dieser Person an diesem Termin, neueste zuerst */
  links: LinkDaten[]
  /** Die maßgebliche (neueste) Link-Antwort */
  link: LinkDaten | null
  zusage: Zusage
  zusageQuelle: ZusageQuelle
  /** Wirksame Anwesenheit (auch abgeleitet) */
  anwesenheit: Anwesenheit | ''
  anwesenheitQuelle: AnwesenheitQuelle
  /** Gespeicherter Wert (Eintrag, sonst Link-Antwort), nie abgeleitet: davon gehen die Knöpfe aus */
  gespeicherteAnwesenheit: Anwesenheit | ''
}

/** Antworten über den Link, die keiner Person gehören (je Name die neueste) */
export interface LinkRueckmeldung {
  /** Name aus der neuesten Antwort */
  name: string
  links: LinkDaten[]
  link: LinkDaten
  zusage: 'zugesagt' | 'abgesagt'
  anwesenheit: Anwesenheit | ''
  anwesenheitQuelle: AnwesenheitQuelle
  gespeicherteAnwesenheit: Anwesenheit | ''
}

export interface Zaehler {
  /** Zeilen: eingetragene oder zugeordnete Personen plus Link-Personen */
  eingeladen: number
  /** Eingetragene oder zugeordnete Personen (für „x / max TN“) */
  personen: number
  nurLink: number
  zugesagt: number
  abgesagt: number
  /** Personen ohne Rückmeldung */
  offen: number
  da: number
  krank: number
  entschuldigt: number
  fehlend: number
  /** Personen bzw. Namen mit mindestens einer Antwort über den Link */
  linkAntworten: number
}

export interface TerminRueckmeldungen {
  terminId: string
  personen: PersonRueckmeldung[]
  nurLink: LinkRueckmeldung[]
  zaehler: Zaehler
}

export type Sammlung = 'ausbildungen_termine_user' | 'ausbildungen_einladungen'
export interface Schreibschritt {
  sammlung: Sammlung
  id: string
  daten: Record<string, unknown>
}

// ── Kleinteile ───────────────────────────────────────────────────────────────────────────────────

/** Name zum Vergleichen: ohne Leerraum am Rand, mehrfacher Leerraum einfach, klein, Unicode NFC */
export function normName(s: string | null | undefined): string {
  return (s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE')
}

function zusageVonEintrag(s: unknown): Zusage {
  return s === 'zugesagt' || s === 'abgesagt' || s === 'entschuldigt' ? s : 'eingeladen'
}

function zusageVonLink(s: unknown): 'zugesagt' | 'abgesagt' | null {
  return s === 'zusagen' ? 'zugesagt' : s === 'absagen' ? 'abgesagt' : null
}

export function anwesenheitLesen(s: unknown): Anwesenheit | '' {
  return s === 'da' || s === 'krank' || s === 'entschuldigt' || s === 'fehlend' ? s : ''
}

/** Gespeicherte Anwesenheit am Eintrag (auch das alte Feld anwesend) */
function eintragAnwesenheit(e: EintragDaten | null): Anwesenheit | '' {
  if (!e) return ''
  const a = anwesenheitLesen(e.anwesenheit_status)
  if (a) return a
  return e.anwesend === true ? 'da' : ''
}

/** Zeitpunkt einer Link-Antwort: status_am, sonst created; nicht lesbar → null */
export function linkZeit(l: LinkDaten): number | null {
  return zeitMs(l.status_am) ?? zeitMs(l.created)
}

/** Neueste zuerst; ohne Zeitpunkt ans Ende; bei Gleichstand nach Kennung (fest) */
function neuesteZuerst(a: LinkDaten, b: LinkDaten): number {
  const ta = linkZeit(a), tb = linkZeit(b)
  if (ta !== tb) return (tb ?? -Infinity) - (ta ?? -Infinity)
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}

/** Gültige Link-Antwort (zusagen oder absagen)? Andere zählen nicht. */
function linkGueltig(l: LinkDaten): boolean {
  return zusageVonLink(l.status) !== null
}

/**
 * Zeitpunkt der Rückmeldung am Eintrag: status_am; fehlt es, bei einer Rückmeldung (status nicht „eingeladen“)
 * updated (Übergang, siehe oben); sonst null.
 */
export function eintragZeit(e: EintragDaten): number | null {
  const am = zeitMs(e.status_am)
  if (am !== null) return am
  return zusageVonEintrag(e.status) === 'eingeladen' ? null : zeitMs(e.updated)
}

/**
 * Wirksame Zu- oder Absage aus Eintrag und neuester Link-Antwort. Ohne Link: der Eintrag. Ohne Eintrag: der
 * Link. Beide: der jüngere nach eintragZeit bzw. Zeitpunkt der Link-Antwort; ein Eintrag ohne Zeitpunkt verliert.
 */
export function wirksameZusage(eintrag: EintragDaten | null, link: LinkDaten | null): { zusage: Zusage; quelle: ZusageQuelle } {
  const lz = link ? zusageVonLink(link.status) : null
  if (!lz) return { zusage: zusageVonEintrag(eintrag?.status), quelle: 'eintrag' }
  if (!eintrag) return { zusage: lz, quelle: 'link' }
  const te = eintragZeit(eintrag)
  if (te === null) return { zusage: lz, quelle: 'link' }
  const tl = linkZeit(link!)
  if (tl === null || te >= tl) return { zusage: zusageVonEintrag(eintrag.status), quelle: 'eintrag' }
  return { zusage: lz, quelle: 'link' }
}

/** Anwesenheit: Eintrag, dann Link-Antworten (neueste mit Wert), dann abgeleitet aus einer Absage */
function anwesenheitRechnen(eintrag: EintragDaten | null, links: LinkDaten[], zusage: Zusage):
  { anwesenheit: Anwesenheit | ''; quelle: AnwesenheitQuelle; gespeichert: Anwesenheit | '' } {
  const e = eintragAnwesenheit(eintrag)
  if (e) return { anwesenheit: e, quelle: 'eintrag', gespeichert: e }
  for (const l of links) {
    const a = anwesenheitLesen(l.anwesenheit_status)
    if (a) return { anwesenheit: a, quelle: 'link', gespeichert: a }
  }
  if (zusage === 'abgesagt' || zusage === 'entschuldigt') return { anwesenheit: 'entschuldigt', quelle: 'abgeleitet', gespeichert: '' }
  return { anwesenheit: '', quelle: 'keine', gespeichert: '' }
}

function leereZaehler(): Zaehler {
  return { eingeladen: 0, personen: 0, nurLink: 0, zugesagt: 0, abgesagt: 0, offen: 0, da: 0, krank: 0, entschuldigt: 0, fehlend: 0, linkAntworten: 0 }
}

// ── Ein Termin ───────────────────────────────────────────────────────────────────────────────────

/**
 * Rückmeldungen eines Termins. eintraege und links dürfen auch andere Termine enthalten (werden gefiltert).
 * nameVon liefert den Namen einer Person (Konto) für den Abgleich mit Namen aus dem Link.
 *
 * Zuordnung einer Link-Antwort zu einer Person, in dieser Reihenfolge:
 * 1. teilnehmer_id (von Hand zugeordnet),
 * 2. derselbe Name wie eine Antwort, die an diesem Termin von Hand genau einer Person zugeordnet ist,
 * 3. derselbe Name wie genau eine Person, die am Termin eingetragen oder zugeordnet ist.
 * Gibt es zwei Personen mit diesem Namen, bleibt die Antwort ohne Person („Zuordnen…“).
 */
export function rueckmeldungenFuerTermin(
  terminId: string,
  eintraege: readonly EintragDaten[],
  links: readonly LinkDaten[],
  nameVon: (personId: string) => string | null | undefined,
): TerminRueckmeldungen {
  const eigene = eintraege.filter(e => e && e.termin_id === terminId && e.teilnehmer_id)
  const antworten = links.filter(l => l && l.termin_id === terminId && linkGueltig(l)).slice().sort(neuesteZuerst)

  // Personen: Einträge (erster je Person zählt), dann von Hand zugeordnete ohne Eintrag
  const eintragVon = new Map<string, EintragDaten>()
  const reihenfolge: string[] = []
  for (const e of eigene) {
    if (eintragVon.has(e.teilnehmer_id)) continue
    eintragVon.set(e.teilnehmer_id, e)
    reihenfolge.push(e.teilnehmer_id)
  }
  for (const l of antworten) {
    const p = l.teilnehmer_id || ''
    if (p && !reihenfolge.includes(p)) reihenfolge.push(p)
  }

  // Namen, die die Verwaltung schon einer Person zugeordnet hat (je Termin)
  const zugeordnet = new Map<string, Set<string>>()
  for (const l of antworten) {
    if (!l.teilnehmer_id) continue
    const n = normName(l.name)
    if (!n) continue
    if (!zugeordnet.has(n)) zugeordnet.set(n, new Set())
    zugeordnet.get(n)!.add(l.teilnehmer_id)
  }
  // Namen der Personen am Termin
  const namen = new Map<string, Set<string>>()
  for (const p of reihenfolge) {
    const n = normName(nameVon(p))
    if (!n) continue
    if (!namen.has(n)) namen.set(n, new Set())
    namen.get(n)!.add(p)
  }
  const eindeutig = (m: Map<string, Set<string>>, n: string) => { const s = m.get(n); return s && s.size === 1 ? [...s][0] : '' }

  const linksVon = new Map<string, LinkDaten[]>()
  const ohnePerson = new Map<string, LinkDaten[]>()
  for (const l of antworten) {
    const n = normName(l.name)
    const person = l.teilnehmer_id || (n ? eindeutig(zugeordnet, n) || eindeutig(namen, n) : '')
    if (person) {
      if (!linksVon.has(person)) linksVon.set(person, [])
      linksVon.get(person)!.push(l)
    } else {
      const schluessel = n || `#${l.id}`
      if (!ohnePerson.has(schluessel)) ohnePerson.set(schluessel, [])
      ohnePerson.get(schluessel)!.push(l)
    }
  }

  const zaehler = leereZaehler()
  const personen: PersonRueckmeldung[] = reihenfolge.map(personId => {
    const eintrag = eintragVon.get(personId) ?? null
    const ls = linksVon.get(personId) ?? []
    const link = ls[0] ?? null
    const z = wirksameZusage(eintrag, link)
    const a = anwesenheitRechnen(eintrag, ls, z.zusage)
    return {
      personId, eintrag, links: ls, link, zusage: z.zusage, zusageQuelle: z.quelle,
      anwesenheit: a.anwesenheit, anwesenheitQuelle: a.quelle, gespeicherteAnwesenheit: a.gespeichert,
    }
  })
  const nurLink: LinkRueckmeldung[] = [...ohnePerson.values()].map(ls => {
    const link = ls[0]
    const zusage = zusageVonLink(link.status)!
    const a = anwesenheitRechnen(null, ls, zusage)
    return {
      name: (link.name || '').trim().replace(/\s+/g, ' '), links: ls, link, zusage,
      anwesenheit: a.anwesenheit, anwesenheitQuelle: a.quelle, gespeicherteAnwesenheit: a.gespeichert,
    }
  })

  for (const p of personen) {
    zaehler.personen++
    if (p.zusage === 'zugesagt') zaehler.zugesagt++
    else if (p.zusage === 'abgesagt' || p.zusage === 'entschuldigt') zaehler.abgesagt++
    else zaehler.offen++
    if (p.anwesenheit) zaehler[p.anwesenheit]++
    if (p.links.length) zaehler.linkAntworten++
  }
  for (const r of nurLink) {
    zaehler.nurLink++
    if (r.zusage === 'zugesagt') zaehler.zugesagt++
    else zaehler.abgesagt++
    if (r.anwesenheit) zaehler[r.anwesenheit]++
    zaehler.linkAntworten++
  }
  zaehler.eingeladen = zaehler.personen + zaehler.nurLink
  return { terminId, personen, nurLink, zaehler }
}

/**
 * Rückmeldungen aller Termine auf einmal (Termin-Karten, Jahresplan, Teilnehmer-Detail). Ohne terminIds:
 * jeder Termin, der in eintraege oder links vorkommt.
 */
export function rueckmeldungenNachTermin(
  eintraege: readonly EintragDaten[],
  links: readonly LinkDaten[],
  nameVon: (personId: string) => string | null | undefined,
  terminIds?: Iterable<string>,
): Map<string, TerminRueckmeldungen> {
  const eNach = new Map<string, EintragDaten[]>()
  const lNach = new Map<string, LinkDaten[]>()
  for (const e of eintraege) { if (!e?.termin_id) continue; (eNach.get(e.termin_id) ?? eNach.set(e.termin_id, []).get(e.termin_id)!).push(e) }
  for (const l of links) { if (!l?.termin_id) continue; (lNach.get(l.termin_id) ?? lNach.set(l.termin_id, []).get(l.termin_id)!).push(l) }
  const ids = terminIds ? [...terminIds] : [...new Set([...eNach.keys(), ...lNach.keys()])]
  const aus = new Map<string, TerminRueckmeldungen>()
  for (const id of ids) aus.set(id, rueckmeldungenFuerTermin(id, eNach.get(id) ?? [], lNach.get(id) ?? [], nameVon))
  return aus
}

/** Die Rückmeldung einer Person an einem Termin (oder null, wenn sie weder eingetragen noch zugeordnet ist) */
export function personAmTermin(r: TerminRueckmeldungen | undefined, personId: string): PersonRueckmeldung | null {
  return r?.personen.find(p => p.personId === personId) ?? null
}

// ── Knöpfe und Schreibwege ───────────────────────────────────────────────────────────────────────

/**
 * Knopf „Zusagen“ / „Zugesagt“: Ziel aus dem angezeigten Wert. Angezeigt „zugesagt“ → zurück auf
 * „eingeladen“, sonst → „zugesagt“.
 */
export function zusageZiel(angezeigt: Zusage): 'zugesagt' | 'eingeladen' {
  return angezeigt === 'zugesagt' ? 'eingeladen' : 'zugesagt'
}

/**
 * Daten für eine Änderung der Zu- oder Absage am Eintrag (Verwaltung, Lernbar): immer mit status_am, damit die
 * Änderung gegen ältere Link-Antworten gewinnt. Der Hook ersetzt den Wert durch die Serverzeit; ohne das Feld
 * verwirft PocketBase ihn still (dann zählt updated). Anwesenheit nie hier.
 */
export function zusageSetzen(ziel: Zusage, jetzt: number): { status: Zusage; status_am: string } {
  return { status: zusageVonEintrag(ziel), status_am: alsPbZeit(jetzt) }
}

function eintragAnwesenheitDaten(wert: Anwesenheit | ''): Record<string, unknown> {
  return { anwesenheit_status: wert, anwesend: wert === 'da' }
}

/**
 * Knopf der Anwesenheit (Da, Krank, Entschuldigt, Fehlend) für eine Person oder eine Link-Person.
 * Ausgang ist der gespeicherte Wert, nie der abgeleitete:
 * - Gewählt = gespeichert → aufheben: am Eintrag und an allen Link-Antworten der Person, die einen Wert haben.
 *   Danach gilt wieder die Ableitung (etwa „entschuldigt“ nach einer Absage, blass).
 * - Sonst setzen: am Eintrag, wenn es einen gibt, sonst an der neuesten Link-Antwort.
 */
export function anwesenheitSetzen(r: PersonRueckmeldung | LinkRueckmeldung, gewaehlt: Anwesenheit): Schreibschritt[] {
  const eintrag = 'eintrag' in r ? r.eintrag : null
  const schritte: Schreibschritt[] = []
  if (gewaehlt === r.gespeicherteAnwesenheit) {
    if (eintrag && eintragAnwesenheit(eintrag)) schritte.push({ sammlung: 'ausbildungen_termine_user', id: eintrag.id, daten: eintragAnwesenheitDaten('') })
    for (const l of r.links) {
      if (anwesenheitLesen(l.anwesenheit_status)) schritte.push({ sammlung: 'ausbildungen_einladungen', id: l.id, daten: { anwesenheit_status: '' } })
    }
    return schritte
  }
  if (eintrag) return [{ sammlung: 'ausbildungen_termine_user', id: eintrag.id, daten: eintragAnwesenheitDaten(gewaehlt) }]
  const ziel = r.link
  return ziel ? [{ sammlung: 'ausbildungen_einladungen', id: ziel.id, daten: { anwesenheit_status: gewaehlt } }] : []
}

/**
 * Eine Link-Antwort von Hand einer Person zuordnen. Erst die Zuordnung; hat die Antwort eine Anwesenheit und
 * der Eintrag der Person keine, zieht sie danach an den Eintrag um (setzen, dann an der Antwort leeren).
 * Jeder Teil der Schritte für sich ergibt eine richtige Anzeige, wenn ein späterer scheitert.
 */
export function zuordnenPlan(link: LinkDaten, personId: string, eintrag: EintragDaten | null): Schreibschritt[] {
  const schritte: Schreibschritt[] = [{ sammlung: 'ausbildungen_einladungen', id: link.id, daten: { teilnehmer_id: personId } }]
  const a = anwesenheitLesen(link.anwesenheit_status)
  if (a && eintrag && eintrag.teilnehmer_id === personId && !eintragAnwesenheit(eintrag)) {
    schritte.push({ sammlung: 'ausbildungen_termine_user', id: eintrag.id, daten: eintragAnwesenheitDaten(a) })
    schritte.push({ sammlung: 'ausbildungen_einladungen', id: link.id, daten: { anwesenheit_status: '' } })
  }
  return schritte
}

/** Text zur Zu- oder Absage */
export function zusageText(z: Zusage): string {
  return z === 'zugesagt' ? 'Zugesagt' : z === 'abgesagt' ? 'Abgesagt' : z === 'entschuldigt' ? 'Entschuldigt' : 'Eingeladen'
}

/** Text zur Anwesenheit */
export function anwesenheitText(a: Anwesenheit | ''): string {
  return a === 'da' ? 'Da' : a === 'krank' ? 'Krank' : a === 'entschuldigt' ? 'Entschuldigt' : a === 'fehlend' ? 'Fehlend' : ''
}
