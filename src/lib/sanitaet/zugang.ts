// Wer in einem Sanitätsdienst was sieht und tut (Plan 3.2 bis 3.4). Zugang zu Patientendaten gibt nur die Dienstliste
// des Einsatzes. „Ich war dabei“ (einsatz_anwesenheit) und einsatz_personen zählen nie: Dort trägt sich jeder selbst
// ein, bzw. jedes Protokoll mit der Nummer trägt jemanden ein.
//
// Im Zweifel kein Zugang: eine unlesbare Zeit, ein unbekannter Status, eine fremde Organisation, ein Probealarm.
// Der Server prüft bei jeder Anfrage neu; die App blendet damit nur aus.

import { txt } from '../einsatzdoku/text'
import { istProbe } from '../einsatzdoku/einsatz'
import { MINUTE, STUNDE, zeitMs } from '../einsatzdoku/zeit'
import { istLaufend } from './fristen'
import type { Person } from './personen'
import { BESTAETIGT_ALS, GRENZEN, type BestaetigtAls, type ListenEintrag, type Rolle, type SanEinsatz, type SanFall, type SanStelle } from './typen'

/** Was der Zugang von einem Fall wissen muss */
export type FallKurz = Pick<SanFall, 'id' | 'stelle_id' | 'stand'> & Partial<SanFall>

export interface Lage {
  person: Person | null
  /** Modul ausdrücklich gebucht (modulGebucht) */
  modul: boolean
  einsatz: SanEinsatz | null
  /** Einträge dieser Person in der Dienstliste des Einsatzes */
  eintraege: ListenEintrag[]
  /** Alle Stellen des Einsatzes */
  stellen: SanStelle[]
  /** Alle Fälle des Einsatzes */
  faelle: FallKurz[]
  jetzt: number
}

export interface Zugang {
  /** Tafel (Initialen, Stufe, Platz, Stand) */
  tafel: boolean
  /** Name, Verlauf, Doku aller Fälle des Einsatzes */
  namen: boolean
  /** Aufnehmen, einschätzen, dokumentieren */
  arbeiten: boolean
  /** Leitung der Stelle: Plätze, Ende in Grenzen, Helfer, Bildschirm */
  leiten: boolean
  /** Führung oder Leitung: Stelle und Dienstliste ohne Grenzen der Leitung der Stelle, Leitung ernennen */
  verwalten: boolean
  /** Storno mit Doku, offene Fälle übernehmen (Leitung, ärztliche Leitung) */
  aufsicht: boolean
  /** Ein Protokoll abschließen (nie der Supervisor) */
  abschliessen: boolean
  /** Nur diese Fälle, bis der Nachlauf endet */
  nachlauf: string[]
  /** Zugeordnete Fälle über der Grenze des Nachlaufs (die Leitung übernimmt sie) */
  nachlaufMehr: number
  nachlaufBis: number | null
  /** Warum die Person nicht (mehr) im Dienst ist; '' mit Zugang */
  grund: '' | 'konto' | 'modul' | 'einsatz' | 'probe' | 'keine_stelle' | 'nicht_eingetragen' | 'angefragt' | 'abgelehnt' | 'ausgetragen' | 'noch_nicht' | 'beendet'
}

const KEINER: Zugang = {
  tafel: false, namen: false, arbeiten: false, leiten: false, verwalten: false, aufsicht: false, abschliessen: false,
  nachlauf: [], nachlaufMehr: 0, nachlaufBis: null, grund: 'konto',
}

/** Jemand ist noch hier oder draußen unterwegs: Dann braucht das Team seinen Zugang weiter. */
const anwesendAn = (stelleId: string, faelle: FallKurz[]) => faelle.some(f => f.stelle_id === stelleId && istLaufend(f))

/** Offen und noch im Zeitfenster: 60 min nach `bis`, mit anwesenden Fällen höchstens 12 h nach `bis`. */
export function stelleOffen(s: SanStelle, faelle: FallKurz[], jetzt: number): boolean {
  const bis = zeitMs(s.bis)
  if (s.status !== 'offen' || bis === null) return false
  if (jetzt <= bis + GRENZEN.NACH_ENDE_MIN * MINUTE) return true
  return jetzt <= bis + GRENZEN.UEBERZIEHEN_H * STUNDE && anwesendAn(s.id, faelle)
}

/**
 * Wann der Zugang über diese Stelle endete oder enden wird. Mit anwesenden Fällen 12 h nach `bis`; sind sie fort, als
 * der letzte ging, frühestens 60 min nach `bis`; bei einer beendeten Stelle spätestens mit dem Beenden.
 */
export function stelleEnde(s: SanStelle, faelle: FallKurz[]): number | null {
  const bis = zeitMs(s.bis)
  if (bis === null) return null
  const frueh = bis + GRENZEN.NACH_ENDE_MIN * MINUTE, spaet = bis + GRENZEN.UEBERZIEHEN_H * STUNDE
  let ende = frueh
  if (anwesendAn(s.id, faelle)) ende = spaet
  else {
    for (const f of faelle) {
      if (f.stelle_id !== s.id) continue
      const t = zeitMs(f.beendet_am) ?? zeitMs(f.storniert_am)
      if (t !== null) ende = Math.max(ende, Math.min(t, spaet))
    }
  }
  if (s.status !== 'offen') {
    const zu = zeitMs(s.beendet_am)
    if (zu !== null) ende = Math.min(ende, zu)
  }
  return ende
}

/** Bestätigt von jemandem, der das durfte? Die Eigenschaft steht fest seit dem Bestätigen (bestaetigt_als). */
export function bestaetigt(e: ListenEintrag): boolean {
  return txt(e.bestaetigt_von) !== '' && BESTAETIGT_ALS.indexOf(e.bestaetigt_als as BestaetigtAls) >= 0
}

/** Wirksame Rolle: Leitung der Stelle nur, wenn Führung oder Leitung sie ernannt hat, sonst Helfer. */
export function rolleVon(e: ListenEintrag): Rolle {
  return e.rolle === 'leitung' && (e.bestaetigt_als === 'fuehrung' || e.bestaetigt_als === 'admin') ? 'leitung' : 'helfer'
}

function wirksam(e: ListenEintrag, jetzt: number): boolean {
  const ab = txt(e.wirksam_ab) === '' ? null : zeitMs(e.wirksam_ab)
  if (txt(e.wirksam_ab) !== '' && ab === null) return false
  return ab === null || ab <= jetzt
}

/** Der Eintrag gilt jetzt: aktiv, bestätigt, wirksam. */
export function eintragGilt(e: ListenEintrag, jetzt: number): boolean {
  return e.status === 'aktiv' && bestaetigt(e) && wirksam(e, jetzt)
}

/** Die Fälle, für die jemand ausdrücklich zuständig ist oder die er abschließt und deren Protokoll noch fehlt. */
export function offeneZugeordnete(personId: string, faelle: FallKurz[]): FallKurz[] {
  return faelle
    .filter(f => (f.zustaendig === personId || f.abschluss_durch === personId) && f.stand !== 'storniert' && !txt(f.ueberfuehrt_am))
    .sort((a, b) => (zeitMs(a.erfasst_am) ?? 0) - (zeitMs(b.erfasst_am) ?? 0) || (a.id < b.id ? -1 : 1))
}

function warum(l: Lage, eigene: ListenEintrag[], offen: boolean): Zugang['grund'] {
  if (!eigene.length) return 'nicht_eingetragen'
  if (eigene.some(e => e.status === 'aktiv' && bestaetigt(e))) {
    if (!eigene.some(e => eintragGilt(e, l.jetzt))) return 'noch_nicht'
    return offen ? '' : l.stellen.length ? 'beendet' : 'keine_stelle'
  }
  if (eigene.some(e => e.status === 'ausgetragen' || e.status === 'entzogen')) return 'ausgetragen'
  return eigene.some(e => e.status === 'angefragt' || e.status === 'aktiv') ? 'angefragt' : 'abgelehnt'
}

/** Nachlauf: 24 h nach dem Ende des eigenen Zugangs, nur zugeordnete Fälle; nach „entzogen“ keiner. */
function nachlaufVon(l: Lage, person: Person, eigene: ListenEintrag[]): Pick<Zugang, 'nachlauf' | 'nachlaufMehr' | 'nachlaufBis'> {
  const keiner = { nachlauf: [], nachlaufMehr: 0, nachlaufBis: null }
  // Entzogen beendet auch den Nachlauf, außer jemand hat die Person danach neu eingetragen
  if (!eigene.length || (eigene.some(e => e.status === 'entzogen') && !eigene.some(e => e.status === 'aktiv' && bestaetigt(e)))) return keiner
  let stellenEnde: number | null = null
  for (const s of l.stellen) {
    const t = stelleEnde(s, l.faelle)
    if (t !== null && (stellenEnde === null || t > stellenEnde)) stellenEnde = t
  }
  let ende: number | null = null
  for (const e of eigene) {
    if (!bestaetigt(e)) continue
    let t: number | null = null
    if (e.status === 'aktiv') t = stellenEnde
    else if (e.status === 'ausgetragen') {
      const aus = zeitMs(e.ausgetragen_am)
      t = aus === null || stellenEnde === null ? null : Math.min(aus, stellenEnde)
    }
    if (t === null) continue
    t = Math.min(t, l.jetzt)
    // Wer bis dahin nie wirksam eingetragen war, hatte keinen Zugang und hat deshalb auch keinen Nachlauf
    if (wirksam(e, t) && (ende === null || t > ende)) ende = t
  }
  if (ende === null) return keiner
  const bis = ende + GRENZEN.NACHLAUF_H * STUNDE
  if (l.jetzt > bis) return keiner
  const alle = offeneZugeordnete(person.id, l.faelle)
  if (!alle.length) return keiner
  return { nachlauf: alle.slice(0, GRENZEN.NACHLAUF_FAELLE).map(f => f.id), nachlaufMehr: Math.max(0, alle.length - GRENZEN.NACHLAUF_FAELLE), nachlaufBis: bis }
}

export function zugangVon(l: Lage): Zugang {
  const p = l.person
  if (!p) return { ...KEINER }
  if (!l.modul) return { ...KEINER, grund: 'modul' }
  const e = l.einsatz
  if (!e || !e.id || e.organization_id !== p.organization_id) return { ...KEINER, grund: 'einsatz' }
  if (istProbe(e)) return { ...KEINER, grund: 'probe' }

  const stellen = l.stellen.filter(s => s.organization_id === p.organization_id && s.einsatz_id === e.id)
  const faelle = l.faelle.filter(f => stellen.some(s => s.id === f.stelle_id))
  const eigene = l.eintraege.filter(x => x.user_id === p.id && x.organization_id === p.organization_id && x.einsatz_id === e.id)
  const lage: Lage = { ...l, stellen, faelle }

  const offen = e.status === 'aktiv' && stellen.some(s => stelleOffen(s, faelle, l.jetzt))
  const gueltig = eigene.filter(x => eintragGilt(x, l.jetzt))
  const imDienst = offen && gueltig.length > 0
  const aufsicht = p.leitung || p.aerztlich
  const nach = imDienst ? { nachlauf: [], nachlaufMehr: 0, nachlaufBis: null } : nachlaufVon(lage, p, eigene)

  return {
    // Führung sieht die Tafel laufender Dienste, solange eine Stelle offen ist (auch nach den 12 h, damit jemand aufräumen kann)
    tafel: imDienst || aufsicht || (p.fuehrung && stellen.some(s => s.status === 'offen')),
    namen: imDienst || aufsicht,
    arbeiten: imDienst,
    leiten: (imDienst && gueltig.some(x => rolleVon(x) === 'leitung')) || p.leitung || p.fuehrung,
    verwalten: p.leitung || p.fuehrung,
    aufsicht,
    abschliessen: !p.supervisor && (imDienst || nach.nachlauf.length > 0 || aufsicht),
    ...nach,
    grund: imDienst ? '' : warum(lage, eigene, offen),
  }
}

/**
 * Stand die Person zu diesem Zeitpunkt im Dienst dieser Stelle? Nur für ohne Netz Erfasstes, das erst nach dem Ende ihres
 * Zugangs ankommt (P8): Sonst ginge ein Patient verloren, weil das Netz erst nach dem Dienst wieder da war. Es gibt
 * nichts zu lesen, nur nachzutragen. Nach „entzogen“ nie; nach dem Beenden der Stelle nur, was davor war.
 */
export function arbeiteteDamals(l: Lage, stelleId: string, am: number): boolean {
  const p = l.person, e = l.einsatz
  if (!p || !l.modul || !e || !e.id || e.organization_id !== p.organization_id || istProbe(e) || am > l.jetzt) return false
  const s = l.stellen.find(x => x.id === stelleId && x.organization_id === p.organization_id && x.einsatz_id === e.id)
  const ende = s ? stelleEnde(s, l.faelle) : null
  if (!s || ende === null || am > ende || (s.status !== 'offen' && zeitMs(s.beendet_am) === null)) return false
  const eigene = l.eintraege.filter(x => x.user_id === p.id && x.organization_id === p.organization_id && x.einsatz_id === e.id)
  if (eigene.some(x => x.status === 'entzogen')) return false
  return eigene.some(x => {
    if (!bestaetigt(x) || !wirksam(x, am)) return false
    const aus = zeitMs(x.ausgetragen_am)
    return x.status === 'aktiv' || (x.status === 'ausgetragen' && aus !== null && am <= aus)
  })
}

/** Darf die Person diesen einen Fall öffnen (Name, Verlauf, Doku)? */
export function darfFall(z: Zugang, fallId: string): boolean {
  return z.namen || z.nachlauf.indexOf(fallId) >= 0
}

/**
 * Darf die Person das Protokoll dieses Falls abschließen? Im Dienst jeden, im Nachlauf die zugeordneten; Leitung und
 * ärztliche Leitung ohne Eintrag erst, wenn sie den Fall übernommen haben (abschluss_durch, steht im Verlauf).
 */
export function darfAbschliessen(z: Zugang, personId: string, f: FallKurz): boolean {
  return z.abschliessen && (z.arbeiten || z.nachlauf.indexOf(f.id) >= 0 || (z.aufsicht && f.abschluss_durch === personId))
}

export const GRUND_TEXTE: Record<Exclude<Zugang['grund'], ''>, string> = {
  konto: 'Dieses Konto hat keinen Zugang zum Sanitätsdienst.',
  modul: 'Der Sanitätsdienst ist für diese Organisation nicht freigeschaltet.',
  einsatz: 'Diesen Einsatz gibt es nicht.',
  probe: 'An einem Probealarm gibt es keine Behandlungsstelle.',
  keine_stelle: 'Für diesen Dienst ist noch keine Behandlungsstelle eröffnet.',
  nicht_eingetragen: 'Du stehst nicht in der Dienstliste. Frage den Zugang an oder lass dich eintragen.',
  angefragt: 'Deine Anfrage wartet auf die Bestätigung.',
  abgelehnt: 'Deine Anfrage wurde abgelehnt.',
  ausgetragen: 'Du bist aus der Dienstliste ausgetragen.',
  noch_nicht: 'Dein Eintrag in der Dienstliste gilt noch nicht.',
  beendet: 'Der Dienst ist beendet.',
}
