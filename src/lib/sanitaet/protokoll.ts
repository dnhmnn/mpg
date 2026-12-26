// Vom Fall zum Protokoll in patients: genau eins je Fall. Was jemand im Formular geschrieben hat, bleibt, wie es ist;
// der Server ergänzt nur, was leer blieb und am Fall steht, setzt die Einsatznummer des Einsatzes und legt den Verlauf
// unter dem Schlüssel `sanitaetsdienst` dazu (wer geschrieben hat, Stufe, Verbleib, Notizen). Unterschrift und
// Zeichnung kommen nur mit dem Abschluss.

import { einzeilig, nummerSauber, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { NEUE_FASSUNG } from '../protokoll'
import { verlaufKurz } from './ansicht'
import { alterText } from './anzeige'
import { stufeLesen, stufeText } from './stufen'
import { GRENZEN, type ListenEintrag, type SanFall, type SanStelle, type VerlaufEintrag } from './typen'
import { verbleibInfo } from './verbleib'
import { FALL_ZEITEN, leererWert, VERWALTUNG, type FormularWerte } from './vorbelegung'
import { wegFuerProtokoll } from './weg'
import { bestaetigt } from './zugang'

/** Nimmt der Zwischenstand nie an: was der Server setzt, was zum Abschluss gehört und was gesperrt ist. */
export const GESPERRT = [...VERWALTUNG, 'signature']

/** Zwischenstand der Doku prüfen: ein Objekt, ohne gesperrte Schlüssel, nicht zu groß. */
export function dokuWertePruefen(roh: unknown): Setzen<FormularWerte> {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { ok: false, grund: 'werte', fehler: 'Die Angaben sind nicht lesbar.' }
  const w: FormularWerte = {}
  for (const k of Object.keys(roh)) {
    if (k === '__proto__' || GESPERRT.indexOf(k) >= 0) continue
    w[k] = (roh as FormularWerte)[k]
  }
  if (JSON.stringify(w).length > GRENZEN.DOKU_ZEICHEN) return { ok: false, grund: 'zu_gross', fehler: 'Das Protokoll ist zu groß zum Speichern.' }
  return { ok: true, setzen: w }
}

/** Zeichnung der Unterschrift: Bild als Text oder leer. */
export function signaturPruefen(roh: unknown): Setzen<{ signature: string }> {
  const s = txt(roh)
  if (s === '') return { ok: true, setzen: { signature: '' } }
  if (!/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(s) || s.length > GRENZEN.SIGNATUR_ZEICHEN) return { ok: false, grund: 'signatur', fehler: 'Die Unterschrift ist nicht lesbar. Bitte noch einmal unterschreiben.' }
  return { ok: true, setzen: { signature: s } }
}

/** Angaben, die nur zusammen einen Sinn ergeben: Ist eine davon im Formular gefüllt, ergänzt der Server keine. */
const ZUSAMMEN = [['name', 'vorname'], ['gebdatum', 'gebdatum_geschaetzt', 'alter_wert', 'alter_einheit', 'alter_geschaetzt'], ['einsatz_datum'], ...FALL_ZEITEN.map(k => [k])]

/** Leer Gebliebenes aus dem Fall ergänzen; nichts Geschriebenes überschreiben. */
export function werteErgaenzen(werte: FormularWerte, vorbelegt: FormularWerte): FormularWerte {
  const aus: FormularWerte = { ...werte }
  for (const gruppe of ZUSAMMEN) {
    if (gruppe.some(k => !leererWert(werte[k]))) continue
    for (const k of gruppe) if (!leererWert(vorbelegt[k])) aus[k] = vorbelegt[k]
  }
  return aus
}

/** Wie titel() im Formular, dazu die Nummer, wenn kein Name eingetragen ist. */
export function protokollTitel(w: FormularWerte, nummer: number): string {
  const name = [einzeilig(w.vorname), einzeilig(w.name)].filter(Boolean).join(' ')
  if (name) return `Patientendoku: ${name}`
  const nr = einzeilig(w.einsatz_nr)
  return `Patientendoku: ${nr ? 'Einsatz ' + nr + ', ' : ''}Nr. ${nummer}`
}

export interface Schreiber { id: string; name: string; am: string }

/** Wer am Zwischenstand geschrieben hat, jede Person einmal, mit dem letzten Mal. */
export function geschriebenDazu(bisher: unknown, wer: { id: string; name: string }, am: string): Schreiber[] {
  let l = bisher
  if (typeof l === 'string') {
    try { l = JSON.parse(l) } catch { l = [] }
  }
  const aus: Schreiber[] = []
  for (const x of Array.isArray(l) ? l : []) {
    if (x && typeof x === 'object' && txt(x.id) !== '' && txt(x.id) !== wer.id) aus.push({ id: txt(x.id), name: txt(x.name), am: txt(x.am) })
  }
  return [...aus, { id: wer.id, name: einzeilig(wer.name), am }]
}

/**
 * Wer nach dem Abschluss weiter liest und bis zur Freigabe ändert (Owner, 25.12.2026: „wie in der Notaufnahme“): alle, die
 * am Zwischenstand geschrieben haben. Wem der Zugang entzogen wurde, der nicht, außer jemand hat ihn neu eingetragen.
 */
export function mitschreibende(geschrieben: Schreiber[], dienst: ListenEintrag[]): string[] {
  return geschrieben.map(g => txt(g.id)).filter((id, i, alle) => {
    if (id === '' || alle.indexOf(id) !== i) return false
    const eigene = dienst.filter(e => e.user_id === id)
    return !eigene.some(e => e.status === 'entzogen') || eigene.some(e => e.status === 'aktiv' && bestaetigt(e))
  })
}

export interface AbschlussArt {
  /** person: jemand hat abgeschlossen; server: 24 h nach dem Ende des Dienstes übernommen */
  art: 'person' | 'server'
  am: string
  ohneVerbleib?: boolean
}

/** Der Server-Schlüssel `sanitaetsdienst` im Protokoll. Der Verlauf wird bei Überlänge vorn gekürzt (steht dabei). */
export function sanitaetSchluessel(o: { fall: SanFall; stelle: Pick<SanStelle, 'id' | 'name'>; verlauf: Partial<VerlaufEintrag>[]; geschrieben: Schreiber[]; dienst: ListenEintrag[]; abschluss: AbschlussArt }): Record<string, unknown> {
  const { fall: f } = o
  const v = verbleibInfo(f.verbleib)
  const verlauf: Record<string, unknown>[] = []
  let zeichen = 0
  for (let i = o.verlauf.length - 1; i >= 0; i--) {
    const x = verlaufKurz(o.verlauf[i])
    zeichen += JSON.stringify(x).length
    if (zeichen > GRENZEN.VERLAUF_ZEICHEN) break
    verlauf.unshift(x)
  }
  const aus: Record<string, unknown> = {
    fall_id: f.id, einsatz_id: f.einsatz_id, stelle_id: o.stelle.id, stelle: o.stelle.name, nummer: f.nummer, kennzeichen: txt(f.kennzeichen),
    alter: alterText(f), beschwerde: txt(f.beschwerde), stufe: stufeLesen(f.stufe), stufe_text: stufeText(f.stufe), erfasst_am: txt(f.erfasst_am), ankunft_angegeben: txt(f.ankunft_angegeben),
    behandlung_ab: txt(f.behandlung_ab), beendet_am: txt(f.beendet_am), verbleib_id: v ? v.id : '', verbleib: v ? v.name : '', verbleib_an: txt(f.verbleib_an), verbleib_text: txt(f.verbleib_text),
    abschluss: o.abschluss.art, abschluss_am: o.abschluss.am, geschrieben: o.geschrieben.map(g => ({ name: g.name, am: g.am })), schreiber: mitschreibende(o.geschrieben, o.dienst), verlauf,
  }
  if (o.abschluss.ohneVerbleib) aus.ohne_verbleib = true
  const draussen = wegFuerProtokoll(f)
  if (draussen) aus.draussen = draussen
  if (verlauf.length < o.verlauf.length) aus.verlauf_gekuerzt = o.verlauf.length - verlauf.length
  return aus
}

/** Inhalt des Protokolls vor dem Absender (den setzt patientenPayload in formular-regeln.js). */
export function protokollWerte(o: { werte: FormularWerte; vorbelegt: FormularWerte; einsatzNummer: string; signature?: string }): FormularWerte {
  const aus = werteErgaenzen(o.werte, o.vorbelegt)
  for (const k of GESPERRT) delete aus[k]
  aus.einsatz_nr = nummerSauber(o.einsatzNummer)
  aus.protokoll_version = NEUE_FASSUNG
  if (txt(o.signature) !== '') aus.signature = txt(o.signature)
  return aus
}

export const NICHT_ABGESCHLOSSEN = 'Nicht abgeschlossen. 24 Stunden nach dem Ende des Dienstes vom Server übernommen.'
