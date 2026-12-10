// Fahrzeuge (Sammlung fahrzeuge): Stammdaten prüfen und säubern, Archivieren, Löschschutz, Zahlen für den Kopf.
// Recht „Fahrzeuge verwalten“ (fahrzeuge_verwalten; Leitung und Supervisor immer). Ein Mangel sperrt nichts:
// „nicht einsatzbereit“ ist nur Anzeige (Responda alarmiert nicht).
//
// Zwilling der Prüfungen (pruefeFahrzeug, fahrzeugLoeschen): pb_hooks/einsatzdoku-regeln.js.
// Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import type { Anfrage } from '../mpg/schreiben'
import { einzeilig, hat, kennzeichenSauber, kennungOk, mehrzeilig, namensSchluessel, txt, wahr, zahl } from './text'
import { FAHRZEUG_ARTEN, GRENZEN, LAENGEN, MANGEL_SCHWERE, type EdFahrzeug, type EdMangel, type Setzen } from './typen'
import { pbZeit } from './zeit'

const ART_IDS: string[] = FAHRZEUG_ARTEN.map(a => a.id)
type Werte = Record<string, unknown>
const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })

/** Was jemand an einem Fahrzeug einträgt */
export const FAHRZEUG_FELDER = [
  'name', 'funkrufname', 'kennzeichen', 'art', 'standort', 'ohne_km', 'pumpe', 'lager_ort_id', 'reihenfolge', 'bemerkung', 'archiviert',
] as const

export interface FahrzeugSetzen {
  name: string
  funkrufname: string
  kennzeichen: string
  art: string
  standort: string
  ohne_km: boolean
  pumpe: boolean
  lager_ort_id: string
  lager_ort_name: string
  reihenfolge: number
  bemerkung: string
  /** Zeitpunkt des Archivierens (setzt der Server), leer = in Gebrauch */
  archiviert: string
}

export interface FahrzeugKontext {
  /** Beim Ändern: das Fahrzeug, wie es war; neu: null */
  alt?: Partial<EdFahrzeug> | null
  jetzt: number
  /** Die übrigen Fahrzeuge der Organisation (für den eindeutigen Namen; archivierte zählen nicht) */
  andere?: Partial<EdFahrzeug>[] | null
  /**
   * Lager-Orte der eigenen Organisation (Kennung → Name), die man wählen kann. null: Die Sammlung fehlt auf diesem
   * Server, das Feld wird leer.
   */
  lagerOrte?: Record<string, string> | null
}

function karteHat(karte: Record<string, string> | null | undefined, id: string): boolean {
  return !!karte && typeof karte === 'object' && Object.prototype.hasOwnProperty.call(karte, id)
}

/**
 * Anlegen oder Ändern eines Fahrzeugs: Name 1 bis 40 Zeichen und eindeutig unter den nicht archivierten der
 * Organisation („HLF 20“ = „hlf-20“), Art aus der Liste, Kennzeichen gesäubert, Längen, Reihenfolge 0 bis 999,
 * Lager-Ort aus der eigenen Organisation (nur geprüft, wenn er neu ist oder sich ändert; der Name kommt vom Server),
 * Archivieren mit dem Zeitpunkt des Servers (ein schon archiviertes behält seinen). Beim Ändern bleiben nicht
 * gesendete Felder, wie sie sind.
 */
export function pruefeFahrzeug(eingabe: unknown, k: FahrzeugKontext): Setzen<FahrzeugSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const alt = (k.alt || null) as Werte | null
  const wert = (f: string): unknown => (hat(e, f) ? e[f] : alt ? alt[f] : undefined)

  const name = einzeilig(wert('name'))
  if (!name) return nein('name', 'Bitte den Namen des Fahrzeugs eintragen, etwa „HLF 20“.')
  if (name.length > LAENGEN.FAHRZEUG_NAME) return nein('name_lang', `Der Name ist zu lang (höchstens ${LAENGEN.FAHRZEUG_NAME} Zeichen).`)
  const art = txt(wert('art'))
  if (ART_IDS.indexOf(art) < 0) return nein('art', 'Bitte die Art des Fahrzeugs wählen.')
  const funkrufname = einzeilig(wert('funkrufname'))
  if (funkrufname.length > LAENGEN.FUNKRUFNAME) return nein('funkrufname', `Der Funkrufname ist zu lang (höchstens ${LAENGEN.FUNKRUFNAME} Zeichen).`)
  const kennzeichen = kennzeichenSauber(wert('kennzeichen'))
  if (kennzeichen.length > LAENGEN.KENNZEICHEN) return nein('kennzeichen', `Das Kennzeichen ist zu lang (höchstens ${LAENGEN.KENNZEICHEN} Zeichen).`)
  const standort = einzeilig(wert('standort'))
  if (standort.length > LAENGEN.STANDORT) return nein('standort', `Der Standort ist zu lang (höchstens ${LAENGEN.STANDORT} Zeichen).`)
  const bemerkung = mehrzeilig(wert('bemerkung'))
  if (bemerkung.length > LAENGEN.FAHRZEUG_BEMERKUNG) return nein('bemerkung', `Die Bemerkung ist zu lang (höchstens ${LAENGEN.FAHRZEUG_BEMERKUNG} Zeichen).`)
  const reihenfolge = zahl(wert('reihenfolge'))
  if (!Number.isInteger(reihenfolge) || reihenfolge < 0 || reihenfolge > GRENZEN.REIHENFOLGE_MAX) {
    return nein('reihenfolge', `Die Reihenfolge ist eine ganze Zahl von 0 bis ${GRENZEN.REIHENFOLGE_MAX}.`)
  }

  // Lager-Ort: nur prüfen, wenn er neu ist oder sich ändert (ein später archivierter Ort blockiert nichts).
  // Fehlt die Sammlung auf diesem Server (lagerOrte null), bleibt das Feld leer.
  let ortId = einzeilig(wert('lager_ort_id'))
  let ortName = ''
  if (ortId && (k.lagerOrte === null || k.lagerOrte === undefined)) {
    ortId = ''
  } else if (ortId) {
    const bleibt = !!alt && ortId === txt(alt.lager_ort_id)
    if (kennungOk(ortId) && karteHat(k.lagerOrte, ortId)) ortName = einzeilig(k.lagerOrte![ortId]).slice(0, LAENGEN.STANDORT).trim()
    else if (bleibt) ortName = txt(alt!.lager_ort_name)
    else return nein('lager_ort', 'Der Lager-Ort wurde in deiner Organisation nicht gefunden.')
  }

  // Archivieren: Zeitpunkt setzt der Server; ein schon archiviertes Fahrzeug behält seinen
  const archivWunsch = hat(e, 'archiviert') ? !!txt(e.archiviert) && txt(e.archiviert) !== 'false' : !!(alt && txt(alt.archiviert))
  const vorher = alt ? txt(alt.archiviert) : ''
  const archiviert = archivWunsch ? (vorher || pbZeit(k.jetzt)) : ''

  if (!archiviert) {
    const s = namensSchluessel(name)
    // Beim Anlegen die gesendete Kennung: Ein erneutes Senden nach verlorener Antwort trifft sonst sich selbst
    const eigeneId = alt ? txt(alt.id) : einzeilig(e.id)
    for (const x of k.andere || []) {
      if (!x || (eigeneId && txt(x.id) === eigeneId) || txt(x.archiviert)) continue
      if (namensSchluessel(x.name) === s) return nein('name_doppelt', 'Ein Fahrzeug mit diesem Namen gibt es schon.')
    }
  }

  return {
    ok: true,
    setzen: {
      name, funkrufname, kennzeichen, art, standort,
      ohne_km: wahr(wert('ohne_km')), pumpe: wahr(wert('pumpe')),
      lager_ort_id: ortId, lager_ort_name: ortName, reihenfolge, bemerkung, archiviert,
    },
  }
}

/**
 * Ein Fahrzeug löschen (nur Superuser; die API-Regel ist gesperrt): nie, solange Fahrten, Einsatzzeiten oder
 * Mängel darauf verweisen. Sonst archivieren.
 */
export function fahrzeugLoeschen(zahlen: { fahrten?: number; anwesenheit?: number; maengel?: number } | null | undefined): Setzen<Record<string, never>> {
  const n = (Number(zahlen && zahlen.fahrten) || 0) + (Number(zahlen && zahlen.anwesenheit) || 0) + (Number(zahlen && zahlen.maengel) || 0)
  if (n > 0) return nein('nachweise', 'Auf dieses Fahrzeug verweisen Fahrten, Einsatzzeiten oder Mängel. Bitte archivieren statt löschen.')
  return { ok: true, setzen: {} }
}

// ── Nur in der App ───────────────────────────────────────────────────────────────────────────

/** Fahrzeuge in Gebrauch, nach Reihenfolge und Name; archivierte nur auf Wunsch (hinten). */
export function fahrzeugListe(alle: Partial<EdFahrzeug>[], mitArchiv = false): Partial<EdFahrzeug>[] {
  return (alle || [])
    .filter(f => f && (mitArchiv || !txt(f.archiviert)))
    .sort((a, b) => (txt(a.archiviert) ? 1 : 0) - (txt(b.archiviert) ? 1 : 0) ||
      (zahl(a.reihenfolge) || 0) - (zahl(b.reihenfolge) || 0) ||
      einzeilig(a.name).localeCompare(einzeilig(b.name), 'de', { numeric: true }) || txt(a.id).localeCompare(txt(b.id)))
}

export type FahrzeugLage = 'einsatzbereit' | 'mangel' | 'nicht_einsatzbereit'

const SCHWERE_RANG: Record<string, number> = Object.fromEntries(MANGEL_SCHWERE.map((s, i) => [s.id, i]))

/**
 * Lage eines Fahrzeugs nach seinen offenen Mängeln (offen, in Arbeit): keiner → einsatzbereit, ein Mangel
 * „nicht einsatzbereit“ → nicht_einsatzbereit, sonst mangel. Nur Anzeige, nichts wird gesperrt.
 */
export function fahrzeugLage(fahrzeugId: string, maengel: Partial<EdMangel>[]): { lage: FahrzeugLage; offen: number; schwerste: string } {
  let offen = 0
  let schwerste = ''
  for (const m of maengel || []) {
    if (!m || txt(m.fahrzeug_id) !== fahrzeugId) continue
    const st = txt(m.status)
    if (st !== 'offen' && st !== 'in_arbeit') continue
    offen++
    const s = txt(m.schwere)
    if (!schwerste || (SCHWERE_RANG[s] ?? -1) > (SCHWERE_RANG[schwerste] ?? -1)) schwerste = s
  }
  const lage: FahrzeugLage = !offen ? 'einsatzbereit' : schwerste === 'nicht_einsatzbereit' ? 'nicht_einsatzbereit' : 'mangel'
  return { lage, offen, schwerste }
}

/** Zahlen für den Kopf der App Fahrzeuge (nur Fahrzeuge in Gebrauch). */
export function fahrzeugZahlen(fahrzeuge: Partial<EdFahrzeug>[], maengel: Partial<EdMangel>[]): { einsatzbereit: number; mangel: number; nicht_einsatzbereit: number } {
  const z = { einsatzbereit: 0, mangel: 0, nicht_einsatzbereit: 0 }
  for (const f of fahrzeugListe(fahrzeuge)) z[fahrzeugLage(txt(f.id), maengel).lage]++
  return z
}

/**
 * Fahrzeug anlegen oder ändern (einzeln senden). archivieren: Zeitpunkt (PocketBase-Format) archiviert, '' holt
 * zurück; den gespeicherten Zeitpunkt setzt der Server.
 */
export function planeFahrzeug(o: { id: string; neu: boolean; organization_id: string; werte: Partial<FahrzeugSetzen>; archivieren?: string }): Anfrage[] {
  const body: Record<string, unknown> = {}
  for (const f of FAHRZEUG_FELDER) {
    if (f === 'archiviert') continue
    const v = (o.werte as Record<string, unknown>)[f]
    if (v !== undefined) body[f] = v
  }
  if (o.archivieren !== undefined) body.archiviert = o.archivieren
  if (o.neu) body.organization_id = o.organization_id
  return [{ collection: 'fahrzeuge', aktion: o.neu ? 'create' : 'update', id: o.id, body }]
}
