// Mängel an Fahrzeugen (Sammlung fahrzeug_maengel). Melden darf jede Einsatzkraft mit Zugang, bearbeiten nur, wer
// Fahrzeuge verwaltet. Bewusst kein mpg_defects: Ein Mangel sperrt nichts, „nicht einsatzbereit“ ist nur Anzeige.
// Mängel werden nie gelöscht; Beschreibung, Fahrzeug, Fahrt und Meldende bleiben, wie gemeldet. Die Schwere ändert
// die Verwaltung nur mit Eintrag im Verlauf (setzt der Server).
//
// Zwilling (neuMangel, aenderungMangel, mangelLoeschen): pb_hooks/einsatzdoku-regeln.js.
// Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import type { Anfrage } from '../mpg/schreiben'
import { einzeilig, hat, kennungOk, mehrzeilig, txt } from './text'
import {
  GRENZEN, LAENGEN, MANGEL_SCHWERE, MANGEL_STATUS,
  type EdFahrt, type EdFahrzeug, type EdMangel, type MangelSchwere, type MangelStatus, type MangelVerlauf, type Setzen,
} from './typen'
import { pbZeit } from './zeit'

const SCHWERE_IDS: string[] = MANGEL_SCHWERE.map(s => s.id)
const STATUS_IDS: string[] = MANGEL_STATUS.map(s => s.id)
type Werte = Record<string, unknown>
const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })

/** Erledigt (behoben oder kein Mangel): zählt nicht mehr als offener Mangel */
export function mangelErledigt(status: unknown): boolean {
  return txt(status) === 'behoben' || txt(status) === 'kein_mangel'
}

export interface MangelSetzen {
  fahrzeug_id: string
  fahrzeug_name: string
  fahrt_id: string
  beschreibung: string
  schwere: MangelSchwere
  status: MangelStatus
  gemeldet_von: string
  gemeldet_von_name: string
  bearbeitet_von: string
  bearbeitet_von_name: string
  erledigt_am: string
  notiz: string
  verlauf: MangelVerlauf[]
}

export interface MangelWer { id: string; name?: string; verwalten: boolean }

function verlaufLesen(x: unknown): MangelVerlauf[] {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return [] }
  }
  return Array.isArray(v) ? v.filter(y => !!y && typeof y === 'object') as MangelVerlauf[] : []
}

const personName = (x: unknown) => einzeilig(x).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt'

/**
 * Einen Mangel melden: Fahrzeug der eigenen Organisation, nicht archiviert (lädt der Hook; null: gibt es nicht);
 * eine Fahrt, wenn angegeben, aus der Organisation mit demselben Fahrzeug; Beschreibung 3 bis 1000 Zeichen;
 * Schwere aus der Liste; Status immer „offen“. Wer meldet und der Name des Fahrzeugs setzt der Server.
 */
export function neuMangel(eingabe: unknown, k: { fahrzeug: Partial<EdFahrzeug> | null; fahrt?: Partial<EdFahrt> | null; jetzt: number; wer: MangelWer }): Setzen<MangelSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const fz = k.fahrzeug
  if (!fz || !txt(fz.id)) return nein('fahrzeug', 'Dieses Fahrzeug gibt es nicht.')
  if (txt(fz.archiviert)) return nein('fahrzeug_archiviert', 'Dieses Fahrzeug ist archiviert.')
  const fahrtId = einzeilig(e.fahrt_id)
  if (fahrtId) {
    if (!kennungOk(fahrtId) || !k.fahrt || txt(k.fahrt.id) !== fahrtId || txt(k.fahrt.fahrzeug_id) !== txt(fz.id)) {
      return nein('fahrt', 'Die Fahrt zu diesem Mangel wurde nicht gefunden.')
    }
  }
  const beschreibung = mehrzeilig(e.beschreibung)
  if (beschreibung.length < LAENGEN.MANGEL_MIN) return nein('beschreibung', 'Bitte den Mangel kurz beschreiben.')
  if (beschreibung.length > LAENGEN.MANGEL_MAX) return nein('beschreibung_lang', `Die Beschreibung ist zu lang (höchstens ${LAENGEN.MANGEL_MAX} Zeichen).`)
  const schwere = txt(e.schwere)
  if (SCHWERE_IDS.indexOf(schwere) < 0) return nein('schwere', 'Bitte angeben, wie schwer der Mangel ist.')
  if (hat(e, 'status') && txt(e.status) !== 'offen') return nein('status', 'Ein neuer Mangel ist offen.')
  const am = pbZeit(k.jetzt)
  const wer = personName(k.wer.name)
  return {
    ok: true,
    setzen: {
      fahrzeug_id: txt(fz.id),
      fahrzeug_name: einzeilig(fz.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(),
      fahrt_id: fahrtId,
      beschreibung,
      schwere: schwere as MangelSchwere,
      status: 'offen',
      gemeldet_von: k.wer.id,
      gemeldet_von_name: wer,
      bearbeitet_von: '',
      bearbeitet_von_name: '',
      erledigt_am: '',
      notiz: '',
      verlauf: [{ am, wer_id: k.wer.id, wer_name: wer, status: 'offen', schwere: schwere as MangelSchwere }],
    },
  }
}

/**
 * Einen Mangel bearbeiten (nur wer Fahrzeuge verwaltet): Status frei (auch zurück auf offen), Schwere ändern,
 * Notiz bis 1000 Zeichen. Unveränderlich: Organisation, Fahrzeug, Fahrt, Beschreibung, wer gemeldet hat. Jeder
 * Wechsel von Status oder Schwere kommt in den Verlauf (höchstens 50, die neuesten bleiben). erledigt_am setzt der
 * Server beim Wechsel auf behoben oder kein Mangel und leert es beim Wechsel zurück.
 */
export function aenderungMangel(alt: Partial<EdMangel>, eingabe: unknown, k: { jetzt: number; wer: MangelWer }): Setzen<MangelSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const a = alt as Werte
  if (!k.wer.verwalten) return nein('recht', 'Mängel bearbeitet, wer Fahrzeuge verwaltet.')
  for (const f of ['organization_id', 'fahrzeug_id', 'fahrt_id', 'gemeldet_von', 'gemeldet_von_name', 'fahrzeug_name']) {
    if (hat(e, f) && txt(e[f]) !== txt(a[f])) return nein('unveraenderlich', 'Fahrzeug, Fahrt und Meldung eines Mangels lassen sich nicht ändern.')
  }
  if (hat(e, 'beschreibung') && mehrzeilig(e.beschreibung) !== mehrzeilig(a.beschreibung)) {
    return nein('unveraenderlich', 'Die Beschreibung eines Mangels bleibt, wie sie gemeldet wurde. Ergänzungen bitte in die Notiz.')
  }
  const statusAlt = STATUS_IDS.indexOf(txt(a.status)) >= 0 ? txt(a.status) : 'offen'
  const schwereAlt = SCHWERE_IDS.indexOf(txt(a.schwere)) >= 0 ? txt(a.schwere) : 'gering'
  const status = hat(e, 'status') ? txt(e.status) : statusAlt
  if (STATUS_IDS.indexOf(status) < 0) return nein('status', 'Unbekannter Status.')
  const schwere = hat(e, 'schwere') ? txt(e.schwere) : schwereAlt
  if (SCHWERE_IDS.indexOf(schwere) < 0) return nein('schwere', 'Bitte angeben, wie schwer der Mangel ist.')
  const notiz = hat(e, 'notiz') ? mehrzeilig(e.notiz) : mehrzeilig(a.notiz)
  if (notiz.length > LAENGEN.MANGEL_NOTIZ) return nein('notiz', `Die Notiz ist zu lang (höchstens ${LAENGEN.MANGEL_NOTIZ} Zeichen).`)

  const am = pbZeit(k.jetzt)
  const wer = personName(k.wer.name)
  const verlaufAlt = verlaufLesen(a.verlauf)
  const geaendert = status !== statusAlt || schwere !== schwereAlt
  const bisher: MangelSetzen = {
    fahrzeug_id: txt(a.fahrzeug_id), fahrzeug_name: txt(a.fahrzeug_name), fahrt_id: txt(a.fahrt_id), beschreibung: txt(a.beschreibung),
    schwere: schwereAlt as MangelSchwere, status: statusAlt as MangelStatus,
    gemeldet_von: txt(a.gemeldet_von), gemeldet_von_name: txt(a.gemeldet_von_name),
    bearbeitet_von: txt(a.bearbeitet_von), bearbeitet_von_name: txt(a.bearbeitet_von_name),
    erledigt_am: txt(a.erledigt_am), notiz: mehrzeilig(a.notiz), verlauf: verlaufAlt,
  }
  if (!geaendert && notiz === mehrzeilig(a.notiz)) return { ok: true, setzen: bisher }
  const eintrag: MangelVerlauf = { am, wer_id: k.wer.id, wer_name: wer, status: status as MangelStatus }
  if (schwere !== schwereAlt) {
    eintrag.schwere = schwere as MangelSchwere
    eintrag.schwere_vorher = schwereAlt as MangelSchwere
  }
  const erledigtAm = mangelErledigt(status) ? (mangelErledigt(statusAlt) && txt(a.erledigt_am) ? txt(a.erledigt_am) : am) : ''
  return {
    ok: true,
    setzen: {
      ...bisher,
      schwere: schwere as MangelSchwere,
      status: status as MangelStatus,
      notiz,
      bearbeitet_von: k.wer.id,
      bearbeitet_von_name: wer,
      erledigt_am: erledigtAm,
      verlauf: geaendert ? verlaufAlt.concat([eintrag]).slice(-GRENZEN.VERLAUF_MAX) : verlaufAlt,
    },
  }
}

/** Mängel werden nie gelöscht. */
export function mangelLoeschen(): Setzen<Record<string, never>> {
  return nein('nachweis', 'Mängel lassen sich nicht löschen. Bitte als „kein Mangel“ oder „behoben“ abschließen.')
}

// ── Nur in der App ───────────────────────────────────────────────────────────────────────────

/** Mängel nach Status: offen und in Arbeit oben (schwerste zuerst), dann erledigte; je Gruppe neueste zuerst. */
export function maengelSortiert(maengel: Partial<EdMangel>[]): Partial<EdMangel>[] {
  const rang = (m: Partial<EdMangel>) => (mangelErledigt(m.status) ? 1 : 0)
  const schwer = (m: Partial<EdMangel>) => SCHWERE_IDS.indexOf(txt(m.schwere))
  return (maengel || []).filter(Boolean).slice().sort((a, b) =>
    rang(a) - rang(b) || (rang(a) ? 0 : schwer(b) - schwer(a)) || txt(b.created).localeCompare(txt(a.created)) || txt(a.id).localeCompare(txt(b.id)))
}

/** Einen Mangel melden (einzeln senden; zu einer Fahrt erst, wenn die Fahrt gespeichert ist). */
export function planeMangel(o: { id: string; organization_id: string; fahrzeug_id: string; fahrt_id?: string; beschreibung: string; schwere: MangelSchwere }): Anfrage[] {
  return [{
    collection: 'fahrzeug_maengel', aktion: 'create', id: o.id,
    body: {
      organization_id: o.organization_id, fahrzeug_id: o.fahrzeug_id, fahrt_id: o.fahrt_id || '',
      beschreibung: mehrzeilig(o.beschreibung), schwere: o.schwere, status: 'offen',
    },
  }]
}

/** Mangel bearbeiten (Verwaltung): Status, Schwere, Notiz. */
export function planeMangelBearbeiten(o: { id: string; status?: MangelStatus; schwere?: MangelSchwere; notiz?: string }): Anfrage[] {
  const body: Record<string, unknown> = {}
  if (o.status !== undefined) body.status = o.status
  if (o.schwere !== undefined) body.schwere = o.schwere
  if (o.notiz !== undefined) body.notiz = mehrzeilig(o.notiz)
  return [{ collection: 'fahrzeug_maengel', aktion: 'update', id: o.id, body }]
}
