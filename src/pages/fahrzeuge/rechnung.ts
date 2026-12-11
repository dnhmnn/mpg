// Kleine Rechnung der App Fahrzeuge (Einsatzdokumentation, Pakete 4 und 6, Owner 05.12.2026), ohne PocketBase:
// Anzeige von Fahrten und Mängeln, Korrekturketten, Listen für die Verwaltung, Formularwerte einer Fahrt (Zeiten über
// fuerEingabe/eingabeAlsPb, Kilometer ohne Tausenderpunkt), Vorgaben je Fahrzeugart, Fahrtenbuch als Tabelle (CSV
// und Druck). Die eigentlichen Prüfungen (Kilometer, Fenster, Rechte) stehen in src/lib/einsatzdoku/ und gelten
// gleich im Hook. Prüffälle: src/lib/__tests__/fahrzeugeSeiten.test.ts.
import { csvText } from '../../lib/csv'
import { fahrtAbgeschlossen, istEntwurf as istEntwurfKern, type WirksameFahrt } from '../../lib/einsatzdoku/kilometer'
import { mangelErledigt } from '../../lib/einsatzdoku/maengel'
import { einzeilig, tausender, txt, wahr, zahl } from '../../lib/einsatzdoku/text'
import {
  FAHRT_ARTEN, FAHRZEUG_ARTEN, MANGEL_SCHWERE, MANGEL_STATUS,
  type EdEinsatzKurz, type EdFahrt, type EdFahrzeug, type EdMangel,
} from '../../lib/einsatzdoku/typen'
import { berlinTeile, datumBerlin, eingabeAlsPb, fuerEingabe, MINUTE, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'

const namen = (l: { id: string; name: string }[]) => Object.fromEntries(l.map(x => [x.id, x.name])) as Record<string, string>
const FAHRT_ART_NAME = namen(FAHRT_ARTEN)
const FAHRZEUG_ART_NAME = namen(FAHRZEUG_ARTEN)
const SCHWERE_NAME = namen(MANGEL_SCHWERE)
const MANGEL_STATUS_NAME = namen(MANGEL_STATUS)

export const fahrtArtName = (id: unknown) => FAHRT_ART_NAME[txt(id)] || 'Fahrt'
export const fahrzeugArtName = (id: unknown) => FAHRZEUG_ART_NAME[txt(id)] || ''
export const schwereName = (id: unknown) => SCHWERE_NAME[txt(id)] || ''
export const mangelStatusName = (id: unknown) => MANGEL_STATUS_NAME[txt(id)] || ''

// ── Zeiten zum Lesen (deutsche Zeit) ─────────────────────────────────────────────────────────────

/** „05.12.2026, 14:03“; nicht lesbar: ''. */
export function zeitText(x: unknown): string {
  const t = zeitMs(x)
  return t === null ? '' : `${datumBerlin(t)}, ${uhrzeitBerlin(t)}`
}

/** „05.12.2026, 14:00 bis 16:30“, über Mitternacht mit beiden Daten, ohne Ende „ab 14:00“. */
export function zeitraumText(von: unknown, bis: unknown): string {
  const v = zeitMs(von)
  const b = zeitMs(bis)
  if (v === null) return ''
  if (b === null) return `${datumBerlin(v)}, ab ${uhrzeitBerlin(v)}`
  return datumBerlin(v) === datumBerlin(b)
    ? `${datumBerlin(v)}, ${uhrzeitBerlin(v)} bis ${uhrzeitBerlin(b)}`
    : `${datumBerlin(v)}, ${uhrzeitBerlin(v)} bis ${datumBerlin(b)}, ${uhrzeitBerlin(b)}`
}

/** Minuten zum Lesen: „45 Min.“, „2 Std. 5 Min.“ */
export function minutenText(min: number): string {
  const m = Math.max(0, Math.round(Number(min) || 0))
  const h = Math.floor(m / 60)
  if (!h) return `${m} Min.`
  return m % 60 ? `${h} Std. ${m % 60} Min.` : `${h} Std.`
}

/** Kurz für Summen: unter einer Stunde „45 Min.“, sonst Stunden mit einer Stelle „1,3 Std.“, „12 Std.“ */
export function stundenText(min: number): string {
  const m = Math.max(0, Math.round(Number(min) || 0))
  if (m < 60) return `${m} Min.`
  const h = Math.round((m / 60) * 10) / 10
  return `${String(h).replace('.', ',')} Std.`
}

/** Liter mit Komma: 52.5 → „52,5 l“ */
export function literText(l: number): string {
  const x = Math.round((Number(l) || 0) * 100) / 100
  return `${String(x).replace('.', ',')} l`
}

/** Jahr aus der Adresse: die letzten zehn Jahre bis heute (deutsche Zeit), sonst das laufende. */
export function jahrAus(roh: string | null | undefined, jetzt = Date.now()): number {
  const heute = berlinTeile(jetzt).jahr
  const j = Number(roh)
  return Number.isInteger(j) && j >= heute - 10 && j <= heute ? j : heute
}

// ── Eine Fahrt zum Lesen ─────────────────────────────────────────────────────────────────────────

/** Gefahrene km (nur wenn Beginn und Ende eingetragen sind), sonst 0. */
export function strecke(f: Partial<EdFahrt>): number {
  const a = zahl(f.km_beginn)
  const b = zahl(f.km_ende)
  return a > 0 && b > 0 && b >= a ? b - a : 0
}

/** „12.480 bis 12.530 km (50 km)“, laufend „ab 12.480 km“, ohne Kilometer ''. Zählerstand: „Stand 12.480 km“. */
export function kmText(f: Partial<EdFahrt>): string {
  const a = zahl(f.km_beginn)
  const b = zahl(f.km_ende)
  if (!(a > 0)) return ''
  if (txt(f.art) === 'zaehlerstand') return `Stand ${tausender(a)} km`
  if (!(b > 0)) return `ab ${tausender(a)} km`
  return `${tausender(a)} bis ${tausender(b)} km (${tausender(strecke(f))} km)`
}

/** Titel einer Fahrt: Art, bei „Einsatz“ mit Nummer; dazu der Zweck. „Einsatz 2612050017“, „Übung · Gruppe 2“. */
export function fahrtTitel(f: Partial<EdFahrt>): string {
  const art = txt(f.art)
  const nummer = einzeilig(f.einsatz_nummer)
  const kopf = art === 'einsatz' && nummer ? `Einsatz ${nummer}` : fahrtArtName(art)
  const zweck = einzeilig(f.zweck)
  return zweck ? `${kopf} · ${zweck}` : kopf
}

export type FahrtLage = 'laeuft' | 'offen' | 'pruefen' | 'bestaetigt' | 'aufgehoben' | 'entwurf'

/**
 * Stand einer Fahrt für Strich und Marke: aufgehoben (nichtig), bestätigt, automatischer Entwurf (ohne Kilometer),
 * läuft (ohne Ende oder km am Ende), km prüfen (markiert, nicht bestätigt), sonst offen (fertig, noch nicht bestätigt).
 */
export function fahrtLage(f: Partial<EdFahrt>, fz: Partial<EdFahrzeug> | null | undefined): FahrtLage {
  if (wahr(f.nichtig)) return 'aufgehoben'
  if (txt(f.bestaetigt_am)) return 'bestaetigt'
  if (istEntwurf(f)) return 'entwurf'
  if (!fahrtAbgeschlossen(f, fz)) return 'laeuft'
  if (wahr(f.km_pruefen)) return 'pruefen'
  return 'offen'
}

export const LAGE_MARKE: Record<FahrtLage, string> = {
  laeuft: 'Läuft', offen: 'Offen', pruefen: 'km prüfen', bestaetigt: 'Bestätigt', aufgehoben: 'Aufgehoben', entwurf: 'Automatisch',
}

// ── Automatische Einsatzfahrten (Owner, 10.12.2026) ─────────────────────────────────────────────
// Hat ein Einsatz Fahrzeuge (aus FE2, dem Probealarm oder aus einer Anwesenheit mit Fahrzeug), legt der Server je
// Einsatz und Fahrzeug genau eine Einsatzfahrt als Entwurf an: Herkunft automatisch, Beginn = Alarmzeit, Ende = Ende
// des Einsatzes, ohne Kilometer, ohne Fahrer, unbestätigt. Mit Kilometern wird daraus eine normale Fahrt. Solange
// unbestätigt, lässt sich ein Entwurf herausnehmen (wirklich löschen); danach entsteht er für dieses Paar nicht neu.

/** Vom Server automatisch angelegt (Feld automatisch, setzt nur der Server)? */
export function istAutoFahrt(f: Partial<EdFahrt> | null | undefined): boolean {
  const x = (f || {}) as Record<string, unknown>
  return wahr(x.automatisch)
}

/**
 * Ein automatischer Entwurf: dieselbe Rechnung wie am Server (istEntwurf im Rechenkern, Zwilling in
 * pb_hooks/einsatzdoku-regeln.js): automatisch und entwurf, nicht bestätigt, nicht aufgehoben. Wer ihn ausfüllt, macht
 * daraus eine normale Fahrt (entwurf false); automatisch bleibt als Herkunft.
 */
export function istEntwurf(f: Partial<EdFahrt> | null | undefined): boolean {
  return istEntwurfKern(f)
}

/** Fahrt eines Probealarms (einsatz_probe, setzt der Server): zählt in keiner Summe. */
export function istProbeFahrt(f: Partial<EdFahrt> | null | undefined): boolean {
  return !!f && wahr((f as Record<string, unknown>).einsatz_probe)
}

/**
 * Darf jemand einen Entwurf herausnehmen oder seine Kilometer nachtragen? Wer Fahrzeuge oder Einsätze verwaltet, die
 * Leitung, oder wer bei diesem Einsatz auf diesem Fahrzeug eingetragen ist (nicht abgelehnt). Der Server prüft dasselbe.
 */
export function entwurfDarf(
  f: Partial<EdFahrt> | null | undefined,
  wer: { fahrzeugeVerwalten?: boolean; fuehrung?: boolean; leitung?: boolean },
  eigeneZeiten: { einsatz_id?: string; fahrzeug_id?: string; status?: string }[] = [],
): boolean {
  if (!f || !istEntwurf(f)) return false
  if (wer.fahrzeugeVerwalten || wer.fuehrung || wer.leitung) return true
  const e = txt(f.einsatz_id)
  const fz = txt(f.fahrzeug_id)
  return !!e && !!fz && eigeneZeiten.some(z => txt(z.einsatz_id) === e && txt(z.fahrzeug_id) === fz && txt(z.status) !== 'abgelehnt')
}

// ── Korrekturketten ──────────────────────────────────────────────────────────────────────────────

export interface Kette {
  /** Die ursprüngliche Fahrt */
  ur: EdFahrt
  /** Die ursprüngliche Fahrt und alle Korrekturen, in der Reihenfolge des Anlegens */
  glieder: EdFahrt[]
  /** Das letzte Glied (wie wirksameFahrten: je Stufe die neueste Korrektur) */
  letzte: EdFahrt
  /** Das letzte Glied hebt die Fahrt auf */
  aufgehoben: boolean
  /** Dieselbe Fahrt wurde zweimal korrigiert (die neueste gilt) */
  doppelt: boolean
}

const vergleich = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Die Kette einer Fahrt: von einer beliebigen Kennung der Kette (ursprüngliche Fahrt oder eine Korrektur) zur
 * ursprünglichen Fahrt und allen Korrekturen. Ein Kreis bricht ab. Nicht in der Liste: null.
 */
export function kette(alle: Partial<EdFahrt>[], id: string): Kette | null {
  const nachId = new Map<string, EdFahrt>()
  for (const f of alle || []) if (f && txt(f.id) && !nachId.has(txt(f.id))) nachId.set(txt(f.id), f as EdFahrt)
  let akt = nachId.get(id)
  if (!akt) return null
  const oben = new Set<string>([akt.id])
  for (;;) {
    const v = txt(akt.korrektur_von)
    if (!v || !nachId.has(v) || oben.has(v)) break
    akt = nachId.get(v)!
    oben.add(akt.id)
  }
  const ur = akt
  const kinder = new Map<string, EdFahrt[]>()
  for (const f of nachId.values()) {
    const v = txt(f.korrektur_von)
    if (!v || f.id === ur.id) continue
    const l = kinder.get(v) || []
    l.push(f)
    kinder.set(v, l)
  }
  const nachAnlegen = (a: EdFahrt, b: EdFahrt) => vergleich(txt(a.created), txt(b.created)) || vergleich(a.id, b.id)
  const besucht = new Set<string>([ur.id])
  const rest: EdFahrt[] = []
  const stapel = [ur]
  while (stapel.length) {
    const f = stapel.pop()!
    for (const k of kinder.get(f.id) || []) {
      if (besucht.has(k.id)) continue
      besucht.add(k.id)
      rest.push(k)
      stapel.push(k)
    }
  }
  rest.sort(nachAnlegen)
  let letzte = ur
  let doppelt = false
  const weg = new Set<string>([ur.id])
  for (;;) {
    const k = (kinder.get(letzte.id) || []).slice().sort((a, b) => nachAnlegen(b, a))
    if (!k.length) break
    if (k.length > 1) doppelt = true
    if (weg.has(k[0].id)) break
    weg.add(k[0].id)
    letzte = k[0]
  }
  return { ur, glieder: [ur, ...rest], letzte, aufgehoben: wahr(letzte.nichtig), doppelt }
}

/**
 * Die Glieder vor einer Fahrt in ihrer Korrekturkette, aus den geladenen Fahrten: das direkt korrigierte zuerst, bis
 * zur ursprünglichen Fahrt (für ketteSperre, bearbeitbar und darfKorrigieren). Fehlt ein Glied, endet die Liste dort;
 * der Server prüft die ganze Kette.
 */
export function vorgaengerIn(alle: Partial<EdFahrt>[], fahrt: Partial<EdFahrt> | null | undefined): EdFahrt[] {
  const nachId = new Map<string, EdFahrt>()
  for (const f of alle || []) if (f && txt(f.id) && !nachId.has(txt(f.id))) nachId.set(txt(f.id), f as EdFahrt)
  const aus: EdFahrt[] = []
  const gesehen = new Set<string>([txt(fahrt && fahrt.id)])
  let kv = txt(fahrt && fahrt.korrektur_von)
  while (kv && !gesehen.has(kv) && nachId.has(kv) && aus.length < 50) {
    const g = nachId.get(kv)!
    aus.push(g)
    gesehen.add(kv)
    kv = txt(g.korrektur_von)
  }
  return aus
}

// ── Listen ───────────────────────────────────────────────────────────────────────────────────────

const neuesteZuerst = (a: Partial<EdFahrt>, b: Partial<EdFahrt>) =>
  (zeitMs(b.beginn) ?? 0) - (zeitMs(a.beginn) ?? 0) || vergleich(txt(b.created), txt(a.created)) || vergleich(txt(a.id), txt(b.id))

/** Laufende Fahrten (ohne Ende, kein Zählerstand), neueste zuerst; optional nur die einer Person (gefahren oder eingetragen). */
export function laufendeFahrten(wirksame: WirksameFahrt[], userId?: string): WirksameFahrt[] {
  return wirksame
    .filter(f => !wahr(f.nichtig) && txt(f.art) !== 'zaehlerstand' && zeitMs(f.ende) === null && !istEntwurf(f))
    .filter(f => !userId || txt(f.fahrer_id) === userId || txt(f.eingetragen_von) === userId)
    .sort(neuesteZuerst)
}

/** Automatische Entwürfe (Kilometer fehlen), neueste zuerst; optional nur eines Fahrzeugs. */
export function entwuerfe(wirksame: WirksameFahrt[], fahrzeugId?: string): WirksameFahrt[] {
  return wirksame.filter(f => istEntwurf(f) && (!fahrzeugId || txt(f.fahrzeug_id) === fahrzeugId)).sort(neuesteZuerst)
}

/** Fahrten mit Kilometern zur Prüfung (km_pruefen), noch nicht bestätigt; neueste zuerst. */
export function kmZuPruefen(wirksame: WirksameFahrt[]): WirksameFahrt[] {
  return wirksame.filter(f => !wahr(f.nichtig) && wahr(f.km_pruefen) && !txt(f.bestaetigt_am)).sort(neuesteZuerst)
}

/** Fertige Fahrten, die noch nicht bestätigt sind (ohne Zählerstände und ohne die zur km-Prüfung); neueste zuerst. */
export function zuBestaetigen(wirksame: WirksameFahrt[], fahrzeuge: Partial<EdFahrzeug>[]): WirksameFahrt[] {
  const fz = new Map(fahrzeuge.map(f => [txt(f.id), f]))
  return wirksame
    .filter(f => !wahr(f.nichtig) && !txt(f.bestaetigt_am) && !wahr(f.km_pruefen) && txt(f.art) !== 'zaehlerstand' && !istEntwurf(f))
    .filter(f => fahrtAbgeschlossen(f, fz.get(txt(f.fahrzeug_id)) || null))
    .sort(neuesteZuerst)
}

/**
 * Aufgehobene Fahrten, die noch niemand bestätigt hat: das letzte Glied einer Kette ist eine aufhebende Korrektur
 * (nichtig) ohne Bestätigung. Sie fehlen im Fahrtenbuch und in „Zu bestätigen“; so sieht die Verwaltung, wer eine
 * Fahrt aufgehoben hat, und bestätigt das (Durchsicht 10.12.2026). Aus allen geladenen Fahrten, neueste zuerst.
 */
export function aufgehobenZuBestaetigen(alle: Partial<EdFahrt>[]): EdFahrt[] {
  const korrigiert = new Set<string>()
  for (const f of alle || []) if (f && txt(f.korrektur_von)) korrigiert.add(txt(f.korrektur_von))
  return (alle || [])
    .filter((f): f is EdFahrt => !!f && wahr(f.nichtig) && !!txt(f.korrektur_von) && !txt(f.bestaetigt_am) && !korrigiert.has(txt(f.id)))
    .sort((a, b) => vergleich(txt(b.created), txt(a.created)) || vergleich(txt(a.id), txt(b.id)))
}

/** Die letzten Fahrten eines Fahrzeugs, neueste zuerst. */
export function fahrtenVon(wirksame: WirksameFahrt[], fahrzeugId: string, anzahl = 10): WirksameFahrt[] {
  return wirksame.filter(f => txt(f.fahrzeug_id) === fahrzeugId).sort(neuesteZuerst).slice(0, anzahl)
}

/** Offene Mängel (offen, in Arbeit) eines Fahrzeugs oder aller. */
export function offeneMaengel(maengel: Partial<EdMangel>[], fahrzeugId?: string): Partial<EdMangel>[] {
  return maengel.filter(m => !mangelErledigt(m.status) && (!fahrzeugId || txt(m.fahrzeug_id) === fahrzeugId))
}

/** Klasse für den Strich eines Mangels: erledigt, schwer (nicht einsatzbereit), mittel, leicht. */
export function mangelKlasse(m: Partial<EdMangel>): 'erledigt' | 'schwer' | 'mittel' | 'leicht' {
  if (mangelErledigt(m.status)) return 'erledigt'
  const s = txt(m.schwere)
  return s === 'nicht_einsatzbereit' ? 'schwer' : s === 'eingeschraenkt' ? 'mittel' : 'leicht'
}

/**
 * Einsätze zur Wahl (aus der Route): der Einsatz der Fahrt oder aus der Adresse steht immer darin, auch wenn er
 * älter ist als das Fenster der Route (dann mit der Nummer, die bekannt ist).
 */
export function einsatzWahl(liste: EdEinsatzKurz[], aktuell?: { id: string; nummer?: string } | null): EdEinsatzKurz[] {
  const l = (liste || []).filter(x => x && txt(x.id))
  if (aktuell && txt(aktuell.id) && !l.some(x => x.id === aktuell.id)) {
    return [{ id: aktuell.id, nummer: txt(aktuell.nummer), stichwort: '', beginn: '', ende: '', status: '', probe: false, fahrzeuge: [] }, ...l]
  }
  return l
}

/** Titel eines Einsatzes zur Wahl: Stichwort, sonst „Einsatz <Nummer>“. */
export function einsatzTitel(k: Partial<EdEinsatzKurz> | null | undefined): string {
  const s = einzeilig(k && k.stichwort)
  if (s) return s
  const n = einzeilig(k && k.nummer)
  return n ? `Einsatz ${n}` : 'Einsatz'
}

// ── Formular einer Fahrt ─────────────────────────────────────────────────────────────────────────

/** Werte des Formulars, wie sie in den Feldern stehen (Zeiten aus datetime-local, Zahlen als Text) */
export interface FahrtFormWerte {
  fahrzeug_id: string
  art: string
  einsatz_id: string
  zweck: string
  fahrer_id: string
  beginn: string
  ende: string
  km_beginn: string
  km_ende: string
  pumpe_minuten: string
  getankt_liter: string
  adblue_liter: string
  km_hinweis: string
  bemerkung: string
}

const zahlFeld = (n: unknown) => (zahl(n) > 0 ? String(zahl(n)).replace('.', ',') : '')

/** Formular aus einer gespeicherten Fahrt (bearbeiten, korrigieren). */
export function formAusFahrt(f: Partial<EdFahrt>): FahrtFormWerte {
  return {
    fahrzeug_id: txt(f.fahrzeug_id), art: txt(f.art), einsatz_id: txt(f.einsatz_id), zweck: txt(f.zweck), fahrer_id: txt(f.fahrer_id),
    beginn: fuerEingabe(txt(f.beginn)), ende: fuerEingabe(txt(f.ende)),
    km_beginn: zahl(f.km_beginn) > 0 ? String(zahl(f.km_beginn)) : '', km_ende: zahl(f.km_ende) > 0 ? String(zahl(f.km_ende)) : '',
    pumpe_minuten: zahl(f.pumpe_minuten) > 0 ? String(zahl(f.pumpe_minuten)) : '',
    getankt_liter: zahlFeld(f.getankt_liter), adblue_liter: zahlFeld(f.adblue_liter),
    km_hinweis: txt(f.km_hinweis), bemerkung: txt(f.bemerkung),
  }
}

/** Kilometer aus dem Feld: Tausenderpunkte und Leerzeichen weg („12.500“ ist 12500 km, nicht 12,5). */
export function kmAusFeld(x: string): string {
  return txt(x).replace(/[.\s  ]/g, '')
}

/**
 * Die Eingabe für die Prüfung (pruefeFahrt) aus dem Formular: Zeiten ins PocketBase-Format (unverändert gelassene
 * behalten ihren gespeicherten Zeitpunkt), Kilometer ohne Tausenderpunkte, Einsatz nur bei „Einsatz“. Ein nicht
 * lesbarer Zeitpunkt wird gemeldet statt still geleert.
 */
export function fahrtEingabe(f: FahrtFormWerte, alt?: Partial<EdFahrt> | null):
  { ok: true; eingabe: Record<string, unknown> } | { ok: false; grund: string; fehler: string } {
  const beginn = eingabeAlsPb(f.beginn, alt ? txt(alt.beginn) : null)
  if (beginn === null) return { ok: false, grund: 'beginn', fehler: 'Der Beginn ist kein gültiger Zeitpunkt.' }
  const ende = f.art === 'zaehlerstand' ? '' : eingabeAlsPb(f.ende, alt ? txt(alt.ende) : null)
  if (ende === null) return { ok: false, grund: 'ende', fehler: 'Das Ende ist kein gültiger Zeitpunkt.' }
  return {
    ok: true,
    eingabe: {
      fahrzeug_id: f.fahrzeug_id, art: f.art, einsatz_id: f.art === 'einsatz' ? f.einsatz_id : '', zweck: f.zweck,
      fahrer_id: f.fahrer_id, beginn, ende,
      km_beginn: kmAusFeld(f.km_beginn), km_ende: f.art === 'zaehlerstand' ? '' : kmAusFeld(f.km_ende),
      pumpe_minuten: txt(f.pumpe_minuten).trim(), getankt_liter: txt(f.getankt_liter).trim(), adblue_liter: txt(f.adblue_liter).trim(),
      km_hinweis: f.km_hinweis, bemerkung: f.bemerkung,
    },
  }
}

export type FahrtFeld = 'fahrzeug' | 'art' | 'einsatz' | 'zweck' | 'fahrer' | 'beginn' | 'ende' | 'km' | 'pumpe' | 'tanken' | 'bemerkung' | 'grund' | 'allgemein'

const FAHRT_FELD_VON_GRUND: Record<string, FahrtFeld> = {
  fahrzeug: 'fahrzeug', fahrzeug_archiviert: 'fahrzeug',
  art: 'art', zaehlerstand: 'art',
  einsatz: 'einsatz',
  zweck: 'zweck',
  fahrer: 'fahrer',
  beginn: 'beginn', zukunft: 'beginn', nachtrag: 'beginn',
  ende: 'ende', reihenfolge: 'ende', dauer: 'ende', zukunft_ende: 'ende',
  km_zahl: 'km', km_beginn: 'km', km_ende: 'km', km_reihenfolge: 'km', km_strecke: 'km', km_begruendung: 'km', km_hinweis: 'km', zaehlerstand_grund: 'km',
  pumpe: 'pumpe',
  tanken: 'tanken', adblue: 'tanken',
  bemerkung: 'bemerkung',
  korrektur_von: 'grund', korrektur_grund: 'grund', korrektur_grund_lang: 'grund', nichtig: 'grund', korrektur_recht: 'grund',
}

/** Wohin eine Meldung von pruefeFahrt/neueFahrt im Formular gehört. */
export function fahrtFeldVonGrund(grund: string): FahrtFeld {
  return FAHRT_FELD_VON_GRUND[grund] ?? 'allgemein'
}

/** Vorgaben für ein neues Fahrzeug je Art: Anhänger und Boot ohne Kilometer, Löschfahrzeuge mit Pumpe. */
export function vorgabenFuerArt(art: string): { ohne_km: boolean; pumpe: boolean } {
  return { ohne_km: art === 'anhaenger' || art === 'boot', pumpe: ['hlf', 'lf', 'tsf', 'tlf'].includes(art) }
}

// ── Fahrtenbuch als Tabelle (CSV und Druck) ──────────────────────────────────────────────────────

export const FAHRTENBUCH_KOPF = [
  'Beginn', 'Ende', 'Art', 'Einsatznummer', 'Zweck', 'Fahrer', 'km Beginn', 'km Ende', 'Strecke (km)',
  'Pumpe (Min.)', 'Getankt (l)', 'AdBlue (l)', 'Bemerkung', 'Begründung km', 'Korrektur', 'Bestätigt',
]

const zeitZelle = (x: unknown) => { const t = zeitMs(x); return t === null ? '' : `${datumBerlin(t)} ${uhrzeitBerlin(t)}` }
const literZelle = (x: unknown) => (zahl(x) > 0 ? String(Math.round(zahl(x) * 100) / 100).replace('.', ',') : '')

/** Zeilen des Fahrtenbuchs (ohne Kopf), nach Beginn aufsteigend; nur wirksame Fahrten. */
export function fahrtenbuchZeilen(fahrten: Partial<EdFahrt>[]): string[][] {
  return fahrten
    .filter(f => f && !wahr(f.nichtig))
    .slice()
    .sort((a, b) => -neuesteZuerst(a, b))
    .map(f => [
      zeitZelle(f.beginn), zeitZelle(f.ende), fahrtArtName(f.art), txt(f.art) === 'einsatz' ? einzeilig(f.einsatz_nummer) : '',
      einzeilig(f.zweck), txt(f.art) === 'zaehlerstand' ? '' : einzeilig(f.fahrer_name),
      zahl(f.km_beginn) > 0 ? String(zahl(f.km_beginn)) : '', zahl(f.km_ende) > 0 && txt(f.art) !== 'zaehlerstand' ? String(zahl(f.km_ende)) : '',
      strecke(f) && txt(f.art) !== 'zaehlerstand' ? String(strecke(f)) : '',
      zahl(f.pumpe_minuten) > 0 ? String(zahl(f.pumpe_minuten)) : '', literZelle(f.getankt_liter), literZelle(f.adblue_liter),
      txt(f.bemerkung), txt(f.km_hinweis), txt(f.korrektur_von) ? `korrigiert: ${einzeilig(f.korrektur_grund)}` : '',
      txt(f.bestaetigt_am) ? `${zeitZelle(f.bestaetigt_am)} ${einzeilig(f.bestaetigt_von_name)}`.trim() : '',
    ])
}

/** Das Fahrtenbuch als CSV (Semikolon, BOM, Formelschutz). */
export function fahrtenbuchCsv(fahrten: Partial<EdFahrt>[]): string {
  return csvText([FAHRTENBUCH_KOPF, ...fahrtenbuchZeilen(fahrten)])
}

/** Dateiname für CSV: „fahrtenbuch-hlf-20-2026.csv“ */
export function dateiName(fahrzeug: string, jahr: number): string {
  const s = txt(fahrzeug).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'fahrzeug'
  return `fahrtenbuch-${s}-${jahr}.csv`
}

/** Dauer einer Fahrt in Minuten (ohne Ende 0). */
export function fahrtMinuten(f: Partial<EdFahrt>): number {
  const b = zeitMs(f.beginn)
  const e = zeitMs(f.ende)
  return b !== null && e !== null && e > b ? Math.round((e - b) / MINUTE) : 0
}
