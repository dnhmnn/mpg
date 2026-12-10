// Einsatzbericht (Sammlung einsatz_berichte): Adresse, Lage, Maßnahmen, getrennt lesbar. Lesen und schreiben nur,
// wer Einsätze verwaltet (Leitung, Recht „Einsätze verwalten“, Supervisor; Owner 05.12.2026). Einer je Einsatz.
// Die Karte entsteht nur aus dem Bericht und nur auf Tippen (ortsText). Nie Namen oder Adressen in Logs oder
// Fehlertexten: Die Meldungen hier nennen nie einen Wert.
//
// Zwilling (pruefeBericht): pb_hooks/einsatzdoku-regeln.js. Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import type { Anfrage } from '../mpg/schreiben'
import { einzeilig, hat, kennungOk, mehrzeilig, txt, zahl } from './text'
import { GRENZEN, LAENGEN, type EdBericht, type Setzen } from './typen'
import { MINUTE, pbZeit, zeitMs } from './zeit'

type Werte = Record<string, unknown>
const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })

/** Einzeilige Felder des Berichts mit ihrer Länge und ihrem Namen in den Meldungen */
export const BERICHT_ZEILEN: [string, number, string][] = [
  ['strasse', LAENGEN.STRASSE, 'Die Straße'],
  ['hausnummer', LAENGEN.HAUSNUMMER, 'Die Hausnummer'],
  ['plz', LAENGEN.PLZ, 'Die Postleitzahl'],
  ['ort', LAENGEN.ORT, 'Der Ort'],
  ['ortsteil', LAENGEN.ORTSTEIL, 'Der Ortsteil'],
  ['objekt', LAENGEN.OBJEKT, 'Das Objekt'],
  ['ort_zusatz', LAENGEN.ORT_ZUSATZ, 'Der Zusatz zum Ort'],
]
/** Mehrzeilige Felder */
export const BERICHT_TEXTE: [string, number, string][] = [
  ['lage', LAENGEN.LAGE, 'Die Lage'],
  ['massnahmen', LAENGEN.MASSNAHMEN, 'Die Maßnahmen'],
]
/** Zeiten (optional, vorbereitet für die eMS) */
export const BERICHT_ZEITEN = ['ausgerueckt_am', 'eingetroffen_am', 'einsatzbereit_am'] as const

export interface BerichtSetzen {
  einsatz_id: string
  strasse: string
  hausnummer: string
  plz: string
  ort: string
  ortsteil: string
  objekt: string
  ort_zusatz: string
  adresse_alt: string
  breite: number
  laenge: number
  ausgerueckt_am: string
  eingetroffen_am: string
  einsatzbereit_am: string
  lage: string
  massnahmen: string
  bearbeitet_von: string
  bearbeitet_von_name: string
}

export interface BerichtKontext {
  /** Beim Ändern: der Bericht, wie er war; neu: null */
  alt?: Partial<EdBericht> | null
  /** Der Einsatz gehört zur eigenen Organisation (prüft der Hook in der Datenbank) */
  einsatzDa: boolean
  /** Zu diesem Einsatz gibt es schon einen (anderen) Bericht */
  schonEiner: boolean
  jetzt: number
  wer: { id: string; name?: string }
}

/**
 * Anlegen oder Ändern eines Berichts: Einsatz der eigenen Organisation, unveränderlich, nur ein Bericht je Einsatz;
 * Längen, Leerraum gesäubert; Koordinaten beide oder keine (0 = leer), in den Grenzen; Zeiten lesbar und höchstens
 * 10 Minuten in der Zukunft. adresse_alt (freier Text aus Alamos und dem Umzug) lässt sich nur leeren, nie
 * setzen. Wer bearbeitet hat, setzt der Server.
 */
export function pruefeBericht(eingabe: unknown, k: BerichtKontext): Setzen<BerichtSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const alt = (k.alt || null) as Werte | null
  const wert = (f: string): unknown => (hat(e, f) ? e[f] : alt ? alt[f] : undefined)

  const einsatzId = alt ? txt(alt.einsatz_id) : einzeilig(e.einsatz_id)
  if (alt && hat(e, 'einsatz_id') && txt(e.einsatz_id) !== einsatzId) return nein('unveraenderlich', 'Ein Bericht bleibt bei seinem Einsatz.')
  if (!kennungOk(einsatzId) || !k.einsatzDa) return nein('einsatz', 'Der Einsatz wurde in deiner Organisation nicht gefunden.')
  if (k.schonEiner) return nein('schon_einer', 'Zu diesem Einsatz gibt es schon einen Bericht.')

  const aus: Record<string, unknown> = { einsatz_id: einsatzId }
  for (const [f, max, name] of BERICHT_ZEILEN) {
    const s = einzeilig(wert(f))
    if (s.length > max) return nein(f, `${name} ist zu lang (höchstens ${max} Zeichen).`)
    aus[f] = s
  }
  for (const [f, max, name] of BERICHT_TEXTE) {
    const s = mehrzeilig(wert(f))
    if (s.length > max) return nein(f, `${name} ist zu lang (höchstens ${max} Zeichen).`)
    aus[f] = s
  }

  const altText = alt ? mehrzeilig(alt.adresse_alt) : ''
  const adresseAlt = hat(e, 'adresse_alt') ? mehrzeilig(e.adresse_alt) : altText
  if (adresseAlt !== '' && adresseAlt !== altText) return nein('adresse_alt', 'Die frühere Adresse lässt sich nur leeren. Bitte den Einsatzort in die Felder eintragen.')
  aus.adresse_alt = adresseAlt

  const breite = zahl(wert('breite'))
  const laenge = zahl(wert('laenge'))
  if (!Number.isFinite(breite) || !Number.isFinite(laenge)) return nein('koordinaten', 'Die Koordinaten sind keine Zahlen.')
  if ((breite === 0) !== (laenge === 0)) return nein('koordinaten', 'Bitte beide Koordinaten eintragen oder beide leer lassen.')
  if (breite < -90 || breite > 90 || laenge < -180 || laenge > 180) return nein('koordinaten', 'Die Koordinaten liegen außerhalb der Grenzen.')
  aus.breite = breite
  aus.laenge = laenge

  for (const f of BERICHT_ZEITEN) {
    const roh = txt(wert(f)).trim()
    if (!roh) { aus[f] = ''; continue }
    const ms = zeitMs(roh)
    if (ms === null) return nein(f, 'Eine Zeit im Bericht ist kein gültiger Zeitpunkt.')
    if (ms > k.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein(f, 'Eine Zeit im Bericht liegt in der Zukunft.')
    aus[f] = pbZeit(ms)
  }

  aus.bearbeitet_von = k.wer.id
  aus.bearbeitet_von_name = einzeilig(k.wer.name).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt'
  return { ok: true, setzen: aus as unknown as BerichtSetzen }
}

// ── Nur in der App ───────────────────────────────────────────────────────────────────────────

/**
 * Einsatzort zum Anzeigen: „Musterweg 5, 86150 Musterstadt (Ortsteil)“, darunter Objekt und Zusatz; ohne
 * Felder die frühere Adresse (adresse_alt). Leer: ''.
 */
export function ortsText(b: Partial<EdBericht> | null | undefined): { zeile: string; zusatz: string } {
  if (!b) return { zeile: '', zusatz: '' }
  const strasse = [einzeilig(b.strasse), einzeilig(b.hausnummer)].filter(Boolean).join(' ')
  const ort = [einzeilig(b.plz), einzeilig(b.ort)].filter(Boolean).join(' ')
  let zeile = [strasse, ort].filter(Boolean).join(', ')
  if (zeile && einzeilig(b.ortsteil)) zeile += ` (${einzeilig(b.ortsteil)})`
  else if (!zeile) zeile = einzeilig(b.ortsteil)
  if (!zeile) zeile = einzeilig(b.adresse_alt)
  const zusatz = [einzeilig(b.objekt), einzeilig(b.ort_zusatz)].filter(Boolean).join(' · ')
  return { zeile, zusatz }
}

/**
 * Text für die Ortssuche der Karte (nur auf Tippen, nur für die Führung; Owner 05.12.2026): Straße, Hausnummer,
 * PLZ und Ort, sonst nichts (kein Objekt, kein Zusatz, keine Lage). Ohne Ort und ohne PLZ: '' (keine Suche).
 */
export function kartenSuche(b: Partial<EdBericht> | null | undefined): string {
  if (!b) return ''
  const ort = [einzeilig(b.plz), einzeilig(b.ort)].filter(Boolean).join(' ')
  if (!ort) return ''
  const strasse = [einzeilig(b.strasse), einzeilig(b.hausnummer)].filter(Boolean).join(' ')
  return [strasse, ort].filter(Boolean).join(', ')
}

/** Bericht anlegen oder ändern (einzeln senden). */
export function planeBericht(o: { id: string; neu: boolean; organization_id: string; einsatz_id: string; werte: Partial<BerichtSetzen> }): Anfrage[] {
  const body: Record<string, unknown> = {}
  const felder = [...BERICHT_ZEILEN.map(z => z[0]), ...BERICHT_TEXTE.map(z => z[0]), ...BERICHT_ZEITEN, 'breite', 'laenge', 'adresse_alt']
  for (const f of felder) {
    const v = (o.werte as Record<string, unknown>)[f]
    if (v !== undefined) body[f] = v
  }
  if (o.neu) {
    body.organization_id = o.organization_id
    body.einsatz_id = o.einsatz_id
  }
  return [{ collection: 'einsatz_berichte', aktion: o.neu ? 'create' : 'update', id: o.id, body }]
}
