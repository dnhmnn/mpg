// Fahrtenbuch (Sammlung fahrten): Kilometer, Korrekturen, wer was wann ändern darf.
//
// - Fahrten werden nie gelöscht. Nach der Bestätigung oder 24 Stunden nach dem Abschluss geht eine Änderung
//   nur noch als Korrektur-Eintrag (korrektur_von); „nichtig“ hebt eine Fahrt auf.
// - Wirksam ist je Kette das letzte Glied (die neueste Korrektur); zwei Korrekturen derselben Fahrt: die neueste
//   gilt (mit Hinweis), ein Kreis bricht ab.
// - Kilometer rückwärts gegenüber der Fahrt davor oder über den Beginn der Fahrt danach hinaus nur mit
//   Begründung; dann markiert der Server die Fahrt zur Prüfung (km_pruefen). Ein Zählerstand (Tachotausch, nur
//   „Fahrzeuge verwalten“) setzt die Basis neu. Fahrzeuge „ohne km“ (Anhänger, Boot) verlangen keine.
//
// - Owner, 10.12.2026: Hat ein Einsatz Fahrzeuge, legt der Server je Einsatz und Fahrzeug genau eine Einsatzfahrt als
//   Entwurf an (automatisch, entwurf: Beginn = Alarmzeit, Ende = Einsatzende, ohne Kilometer und Fahrer). Entwürfe
//   zählen in keiner Kilometer-Prüfung; wer sie ausfüllt, macht daraus eine normale Fahrt. Solange unbestätigt und
//   nicht ausgefüllt, lassen sie sich herausnehmen (wirklich löschen); danach entstehen sie für das Paar nicht neu.
//   Fahrten eines Probealarms (einsatz_probe) zählen ebenfalls nicht und gehen mit dem Probealarm.
//
// Zwilling der Prüfungen (wirksameFahrten, kmPruefen, ketteSperre, bearbeitbar, darfKorrigieren, fahrtAbgeschlossen,
// pruefeFahrt, neueFahrt, aenderungFahrt, fahrtLoeschen, istEntwurf, fahrtEntwurf, entwurfNachfuehren,
// herausnehmenPruefen, fahrtLoeschbar): pb_hooks/einsatzdoku-regeln.js. Nur hier: letzterStand, fahrtenJahr
// und die Pläne zum Schreiben. Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import type { Anfrage } from '../mpg/schreiben'
import { einzeilig, hat, mehrzeilig, nummerSauber, tausender, txt, wahr, zahl } from './text'
import { FAHRT_ARTEN, GRENZEN, istFehler, KENNUNG, LAENGEN, type EdEinsatz, type EdFahrt, type EdFahrzeug, type Setzen } from './typen'
import { istProbe } from './einsatz'
import { einsatzBeginn, jahrGrenzen, MINUTE, pbZeit, STUNDE, TAG, zeitMs } from './zeit'

const ART_IDS: string[] = FAHRT_ARTEN.map(a => a.id)

/** Eine wirksame Fahrt mit der Kennung der ursprünglichen Fahrt ihrer Korrekturkette */
export type WirksameFahrt = EdFahrt & { ur: string }

export interface KorrekturHinweis { code: 'doppelte_korrektur' | 'kreis'; id: string }

type Werte = Record<string, unknown>
const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })
const vergleich = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Die wirksamen Fahrten: je Korrekturkette das letzte Glied, ohne aufgehobene (nichtig). Verweist eine Korrektur
 * auf eine Fahrt, die nicht in der Liste steht, gilt sie selbst als Anfang. Sortiert nach Beginn, Anlegen, Kennung.
 */
export function wirksameFahrten(alle: Partial<EdFahrt>[] | null | undefined): { fahrten: WirksameFahrt[]; hinweise: KorrekturHinweis[] } {
  const nachId = new Map<string, EdFahrt>()
  for (const f of alle || []) {
    const id = txt(f && f.id)
    if (id && !nachId.has(id)) nachId.set(id, f as EdFahrt)
  }
  const kinder = new Map<string, EdFahrt[]>()
  const wurzeln: EdFahrt[] = []
  for (const f of nachId.values()) {
    const k = txt(f.korrektur_von)
    if (k && nachId.has(k)) {
      const l = kinder.get(k) || []
      l.push(f)
      kinder.set(k, l)
    } else {
      wurzeln.push(f)
    }
  }
  const neuesteZuerst = (a: EdFahrt, b: EdFahrt) => vergleich(txt(b.created), txt(a.created)) || vergleich(txt(b.id), txt(a.id))
  // Alles, was von einem Anfang aus erreichbar ist; der Rest hängt in einem Kreis
  const erreichbar = new Set<string>()
  const stapel = wurzeln.map(w => txt(w.id))
  while (stapel.length) {
    const id = stapel.pop()!
    if (erreichbar.has(id)) continue
    erreichbar.add(id)
    for (const c of kinder.get(id) || []) stapel.push(txt(c.id))
  }
  const fahrten: WirksameFahrt[] = []
  const hinweise: KorrekturHinweis[] = []
  for (const w of wurzeln) {
    let akt = w
    const gesehen = new Set<string>([txt(w.id)])
    for (;;) {
      const k = (kinder.get(txt(akt.id)) || []).slice().sort(neuesteZuerst)
      if (!k.length) break
      if (k.length > 1) hinweise.push({ code: 'doppelte_korrektur', id: txt(akt.id) })
      if (gesehen.has(txt(k[0].id))) {
        hinweise.push({ code: 'kreis', id: txt(k[0].id) })
        break
      }
      gesehen.add(txt(k[0].id))
      akt = k[0]
    }
    if (!wahr(akt.nichtig)) fahrten.push({ ...akt, ur: txt(w.id) })
  }
  const rest = [...nachId.keys()].filter(id => !erreichbar.has(id)).sort(vergleich)
  for (const id of rest) hinweise.push({ code: 'kreis', id })
  fahrten.sort((a, b) => {
    const x = zeitMs(a.beginn)
    const y = zeitMs(b.beginn)
    const xa = x === null ? Infinity : x
    const yb = y === null ? Infinity : y
    return (xa === yb ? 0 : xa < yb ? -1 : 1) || vergleich(txt(a.created), txt(b.created)) || vergleich(txt(a.id), txt(b.id))
  })
  return { fahrten, hinweise }
}

export interface KmHinweis {
  /** rueckwaerts: unter dem letzten Stand; vor_nachfolger: über den Beginn der nächsten Fahrt; luecke: nicht erfasste km */
  code: 'rueckwaerts' | 'vor_nachfolger' | 'luecke'
  km: number
  /** Der Stand, mit dem verglichen wurde */
  stand: number
}

export interface KmErgebnis {
  ok: boolean
  grund?: string
  fehler?: string
  hinweise: KmHinweis[]
  /** Eine Begründung (km_hinweis) ist nötig */
  begruendung: boolean
  /** Der Server markiert die Fahrt zur Prüfung (km_pruefen) */
  pruefen: boolean
}

const ganzKm = (x: number) => Number.isInteger(x) && x >= 0 && x <= GRENZEN.KM_MAX
const kmFehler = (grund: string, fehler: string): KmErgebnis => ({ ok: false, grund, fehler, hinweise: [], begruendung: false, pruefen: false })

/** Stand nach einer Fahrt: km am Ende, bei laufender Fahrt der Beginn. */
function standNach(f: Partial<EdFahrt>): number {
  return zahl(f.km_ende) > 0 ? zahl(f.km_ende) : zahl(f.km_beginn)
}

/**
 * Kilometer einer neuen oder geänderten Fahrt prüfen: ganze Zahlen, Beginn Pflicht, Ende Pflicht sobald die Fahrt
 * endet und nicht kleiner als der Beginn, höchstens 2000 km. Gegen die wirksamen Fahrten desselben Fahrzeugs
 * (ohne die Fahrt selbst und die, die sie korrigiert): rückwärts gegenüber der Fahrt davor oder über den Beginn der
 * Fahrt danach hinaus nur mit Begründung (dann pruefen); mehr als der letzte Stand ist eine Lücke (nur Hinweis).
 * Ein Zählerstand vergleicht nicht (er setzt die Basis neu), eine Fahrt danach vergleicht mit ihm.
 */
export function kmPruefen(wirksame: Partial<WirksameFahrt>[] | null | undefined, neu: Partial<EdFahrt>, fahrzeug: Partial<EdFahrzeug> | null | undefined): KmErgebnis {
  const leer: KmErgebnis = { ok: true, hinweise: [], begruendung: false, pruefen: false }
  if (!fahrzeug || wahr(fahrzeug.ohne_km) || wahr(neu.nichtig)) return leer
  const kb = zahl(neu.km_beginn)
  const ke = zahl(neu.km_ende)
  if (!ganzKm(kb) || !ganzKm(ke)) return kmFehler('km_zahl', 'Bitte die Kilometerstände als ganze Zahl eintragen.')
  if (kb <= 0) return kmFehler('km_beginn', 'Bitte den Kilometerstand bei Beginn eintragen.')
  if (txt(neu.art) === 'zaehlerstand') return leer
  if (zeitMs(neu.ende) !== null && ke <= 0) return kmFehler('km_ende', 'Bitte den Kilometerstand am Ende eintragen.')
  if (ke > 0 && ke < kb) return kmFehler('km_reihenfolge', 'Der Kilometerstand am Ende ist kleiner als am Beginn.')
  if (ke > 0 && ke - kb > GRENZEN.MAX_KM_FAHRT) {
    return kmFehler('km_strecke', `Mehr als ${tausender(GRENZEN.MAX_KM_FAHRT)} km auf einer Fahrt. Bitte die Kilometerstände prüfen.`)
  }
  const b = zeitMs(neu.beginn)
  if (b === null) return leer
  const fid = txt(neu.fahrzeug_id)
  const id = txt(neu.id)
  const kv = txt(neu.korrektur_von)
  let vor: Partial<WirksameFahrt> | null = null
  let vorB = -Infinity
  let nach: Partial<WirksameFahrt> | null = null
  let nachB = Infinity
  for (const w of wirksame || []) {
    if (!w || txt(w.fahrzeug_id) !== fid) continue
    if (id && txt(w.id) === id) continue
    if (kv && (txt(w.id) === kv || txt(w.ur) === kv)) continue
    // Entwürfe und Fahrten eines Probealarms zählen nicht (Owner 10.12.2026)
    if (wahr(w.nichtig) || wahr(w.einsatz_probe) || istEntwurf(w) || !(zahl(w.km_beginn) > 0)) continue
    const wb = zeitMs(w.beginn)
    if (wb === null) continue
    if (wb <= b) {
      if (wb >= vorB) { vor = w; vorB = wb }
    } else if (wb < nachB) {
      nach = w
      nachB = wb
    }
  }
  const hinweise: KmHinweis[] = []
  let begruendung = false
  if (vor) {
    const stand = standNach(vor)
    if (kb < stand) {
      hinweise.push({ code: 'rueckwaerts', km: stand - kb, stand })
      begruendung = true
    } else if (kb > stand) {
      hinweise.push({ code: 'luecke', km: kb - stand, stand })
    }
  }
  if (nach && txt(nach.art) !== 'zaehlerstand') {
    const ende = ke > 0 ? ke : kb
    const s = zahl(nach.km_beginn)
    if (ende > s) {
      hinweise.push({ code: 'vor_nachfolger', km: ende - s, stand: s })
      begruendung = true
    }
  }
  if (begruendung && !einzeilig(neu.km_hinweis)) {
    let h = hinweise[0]
    for (const x of hinweise) if (x.code !== 'luecke') { h = x; break }
    const text = h.code === 'rueckwaerts'
      ? `Der Kilometerstand liegt ${tausender(h.km)} km unter dem letzten eingetragenen Stand (${tausender(h.stand)} km). Bitte eine Begründung eintragen.`
      : `Der Kilometerstand liegt ${tausender(h.km)} km über dem Beginn der nächsten eingetragenen Fahrt (${tausender(h.stand)} km). Bitte eine Begründung eintragen.`
    return { ok: false, grund: 'km_begruendung', fehler: text, hinweise, begruendung, pruefen: false }
  }
  return { ok: true, hinweise, begruendung, pruefen: begruendung }
}

/** Ist die Fahrt fertig (Ende und, wenn das Fahrzeug Kilometer führt, km am Ende)? Eine aufhebende Korrektur immer. */
export function fahrtAbgeschlossen(f: Partial<EdFahrt>, fahrzeug: Partial<EdFahrzeug> | null | undefined): boolean {
  if (wahr(f.nichtig)) return true
  if (zeitMs(f.ende) === null) return false
  return wahr(fahrzeug && fahrzeug.ohne_km) || zahl(f.km_ende) > 0
}

/** Wer eine Fahrt ändert oder korrigiert: Kennung, Name, darf Fahrzeuge verwalten */
export interface FahrtWer { id: string; name?: string; verwalten: boolean }

/**
 * Sperre aus der Korrekturkette für alle ohne „Fahrzeuge verwalten“ (Durchsicht 10.12.2026: über ein älteres Glied
 * ließ sich eine bestätigte Fahrt still ändern). vorgaenger: die Glieder vor der Fahrt, das direkt korrigierte zuerst,
 * bis zur ursprünglichen Fahrt. „bestaetigt“: die Fahrt oder ein Glied davor ist bestätigt. „verwaltung“: ein Glied
 * hat jemand eingetragen, der das Glied davor weder eingetragen hat noch gefahren ist (also die Verwaltung).
 */
export function ketteSperre(fahrt: Partial<EdFahrt> | null | undefined, vorgaenger: Partial<EdFahrt>[] | null | undefined, wer: { id: string; verwalten: boolean }): '' | 'bestaetigt' | 'verwaltung' {
  if (wer.verwalten) return ''
  const glieder: Partial<EdFahrt>[] = [fahrt || {}, ...(vorgaenger || []).map(g => g || {})]
  for (const g of glieder) if (txt(g.bestaetigt_am)) return 'bestaetigt'
  for (let i = 0; i + 1 < glieder.length; i++) {
    const von = txt(glieder[i].eingetragen_von)
    if (von !== txt(glieder[i + 1].eingetragen_von) && von !== txt(glieder[i + 1].fahrer_id)) return 'verwaltung'
  }
  return ''
}

/**
 * Was jemand mit einer Fahrt tun kann: ja (direkt ändern), korrektur (nur als Korrektur-Eintrag), nein.
 * Eigene Fahrten (eingetragen oder gefahren) bis 24 Stunden nach dem Abschluss direkt; danach als Korrektur,
 * nach der Bestätigung gar nicht mehr, ebenso, wenn ein Glied davor bestätigt ist oder von der Verwaltung stammt
 * (ketteSperre). Wer Fahrzeuge verwaltet, korrigiert jede Fahrt (fremde auch im Fenster nur als Korrektur). Eine
 * aufhebende Korrektur selbst: nein. vorgaenger wie bei ketteSperre (ohne sie zählt nur die Fahrt selbst).
 */
export function bearbeitbar(
  fahrt: Partial<EdFahrt>, jetzt: number, wer: { id: string; verwalten: boolean; fuehrung?: boolean; beteiligt?: boolean }, vorgaenger?: Partial<EdFahrt>[],
): 'ja' | 'korrektur' | 'nein' {
  if (!fahrt || wahr(fahrt.nichtig)) return 'nein'
  // Automatischer Entwurf: ausfüllen, wer auf dem Fahrzeug dabei war (beteiligt), Einsätze oder Fahrzeuge verwaltet
  if (istEntwurf(fahrt)) return wer.verwalten || wer.fuehrung === true || wer.beteiligt === true ? 'ja' : 'nein'
  const eigen = txt(fahrt.eingetragen_von) === wer.id || txt(fahrt.fahrer_id) === wer.id
  if (!eigen && !wer.verwalten) return 'nein'
  if (txt(fahrt.bestaetigt_am)) return wer.verwalten ? 'korrektur' : 'nein'
  if (ketteSperre(fahrt, vorgaenger, wer)) return 'nein'
  const ab = zeitMs(fahrt.abgeschlossen_am)
  if (ab !== null && jetzt - ab >= GRENZEN.KORREKTUR_FENSTER_H * STUNDE) return 'korrektur'
  return eigen ? 'ja' : 'korrektur'
}

/**
 * Darf jemand eine Korrektur zu dieser Fahrt (dem letzten Glied ihrer Kette) eintragen? Wer Fahrzeuge verwaltet
 * immer; wer sie eingetragen hat oder gefahren ist, solange kein Glied bestätigt ist und keines von der Verwaltung
 * stammt (ketteSperre).
 */
export function darfKorrigieren(ziel: Partial<EdFahrt>, wer: { id: string; verwalten: boolean }, vorgaenger?: Partial<EdFahrt>[]): 'ja' | 'bestaetigt' | 'verwaltung' | 'fremd' {
  if (wer.verwalten) return 'ja'
  const eigen = txt(ziel && ziel.eingetragen_von) === wer.id || txt(ziel && ziel.fahrer_id) === wer.id
  if (!eigen) return 'fremd'
  return ketteSperre(ziel, vorgaenger, wer) || 'ja'
}

/** Meldung: Eine ältere Fassung wird korrigiert oder geändert (es gibt schon eine Korrektur). */
export const TEXT_VERALTET = 'Diese Fahrt wurde schon korrigiert. Es gilt die neueste Fassung; bitte diese korrigieren.'
/** Meldung: Ein Glied der Kette stammt von der Verwaltung. */
export const TEXT_VERWALTUNG = 'Diese Fahrt hat die Fahrzeugverwaltung korrigiert. Ändern kann sie jetzt, wer Fahrzeuge verwaltet.'

/**
 * Felder einer Fahrt, die zeigen, wer gefahren ist oder eingetragen hat (samt freien Texten). Bei Einsatzfahrten
 * anderer blendet der Hook sie aus für alle ohne Führung oder „Fahrzeuge verwalten“ (Owner 05.12.2026: Einsatzkräfte
 * sehen nicht, wer sonst beim Einsatz war; Durchsicht 10.12.2026). Filter über diese Felder lehnt er dann ab.
 */
export const FAHRT_PERSON_FELDER = [
  'fahrer_id', 'fahrer_name', 'eingetragen_von', 'eingetragen_von_name', 'bestaetigt_von', 'bestaetigt_von_name',
  'bemerkung', 'km_hinweis', 'korrektur_grund',
] as const

/** Nennt ein Filter oder eine Sortierung eines dieser Felder? */
export function nenntFahrtPerson(text: unknown): boolean {
  if (typeof text !== 'string' || !text) return false
  const l = text.toLowerCase()
  for (const f of FAHRT_PERSON_FELDER) {
    let ab = l.indexOf(f)
    while (ab >= 0) {
      const vor = ab > 0 ? l.charAt(ab - 1) : ''
      const nach = l.charAt(ab + f.length)
      if (!/[a-z0-9_]/.test(vor) && !/[a-z0-9_]/.test(nach)) return true
      ab = l.indexOf(f, ab + 1)
    }
  }
  return false
}

/**
 * Bleibt bei dieser Fahrt verborgen, wer gefahren ist? Nur bei Einsatzfahrten und nur für Konten, die weder selbst
 * gefahren sind noch eingetragen haben und weder Einsätze noch Fahrzeuge verwalten. Ohne Konto: verborgen.
 */
export function fahrtPersonVerborgen(fahrt: Partial<EdFahrt> | null | undefined, konto: { id?: string; superuser?: boolean; rechte?: { fuehrung?: boolean; fahrzeugeVerwalten?: boolean } } | null | undefined): boolean {
  const f = fahrt || {}
  if (txt(f.art) !== 'einsatz' && !txt(f.einsatz_id)) return false
  if (!konto) return true
  if (konto.superuser === true) return false
  if (txt(konto.id) && (txt(konto.id) === txt(f.fahrer_id) || txt(konto.id) === txt(f.eingetragen_von))) return false
  const r = konto.rechte || {}
  return !(r.fuehrung === true || r.fahrzeugeVerwalten === true)
}

/** Was jemand an einer Fahrt einträgt */
export const FAHRT_FELDER = [
  'fahrzeug_id', 'art', 'einsatz_id', 'zweck', 'fahrer_id', 'beginn', 'ende', 'km_beginn', 'km_ende', 'pumpe_minuten',
  'getankt_liter', 'adblue_liter', 'km_hinweis', 'bemerkung', 'korrektur_grund', 'nichtig',
] as const

export interface FahrtWerte {
  fahrzeug_id: string
  art: string
  einsatz_id: string
  zweck: string
  fahrer_id: string
  beginn: string
  ende: string
  km_beginn: number
  km_ende: number
  pumpe_minuten: number
  getankt_liter: number
  adblue_liter: number
  km_hinweis: string
  km_pruefen: boolean
  bemerkung: string
  korrektur_von: string
  korrektur_grund: string
  nichtig: boolean
}

export interface FahrtKontext {
  /** Das Fahrzeug der Fahrt (der Hook lädt es aus der eigenen Organisation); null: gibt es nicht */
  fahrzeug: Partial<EdFahrzeug> | null
  jetzt: number
  wer: FahrtWer
  /** Wirksame Fahrten desselben Fahrzeugs (für die Kilometer) */
  wirksame?: Partial<WirksameFahrt>[]
  /** Beim Ändern: die Fahrt, wie sie war */
  alt?: Partial<EdFahrt> | null
  /** Bei einer Korrektur: die Fahrt, die korrigiert wird (ihr Fahrzeug darf inzwischen archiviert sein) */
  ur?: Partial<EdFahrt> | null
}

const liter = (x: number) => Math.round(x * 100) / 100

/**
 * Eine Fahrt prüfen und säubern: Fahrzeug (nicht archiviert, außer es bleibt das der Fahrt oder der korrigierten), Art (Zählerstand nur mit „Fahrzeuge verwalten“),
 * Einsatz nur und immer bei „Einsatz“, Zweck, Fahrer (ohne Angabe man selbst), Korrektur (Grund Pflicht, nur eine
 * Korrektur hebt auf), Zeiten (Beginn höchstens 10 Minuten in der Zukunft, Ende danach, höchstens 72 Stunden; ohne
 * „Fahrzeuge verwalten“ höchstens 30 Tage zurück, nicht bei Korrekturen und nicht, wenn der Beginn gleich bleibt),
 * Pumpe nur bei Fahrzeugen mit Pumpe, Tanken in den Grenzen, Kilometer (kmPruefen), Bemerkung.
 */
export function pruefeFahrt(eingabe: unknown, k: FahrtKontext): { ok: true; werte: FahrtWerte; hinweise: KmHinweis[] } | { ok: false; grund: string; fehler: string } {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const fz = k.fahrzeug
  const alt = k.alt || null
  if (!fz || !txt(fz.id)) return nein('fahrzeug', 'Dieses Fahrzeug gibt es nicht.')
  const bisherigesFahrzeug = (!!alt && txt(alt.fahrzeug_id) === txt(fz.id)) || (!!k.ur && txt(k.ur.fahrzeug_id) === txt(fz.id))
  if (txt(fz.archiviert) && !bisherigesFahrzeug) return nein('fahrzeug_archiviert', 'Dieses Fahrzeug ist archiviert.')
  const art = txt(e.art)
  if (ART_IDS.indexOf(art) < 0) return nein('art', 'Bitte die Art der Fahrt wählen.')
  if (art === 'zaehlerstand' && !k.wer.verwalten) return nein('zaehlerstand', 'Den Zählerstand setzt, wer Fahrzeuge verwaltet.')
  const einsatzId = art === 'einsatz' ? einzeilig(e.einsatz_id) : ''
  if (art === 'einsatz' && !KENNUNG.test(einsatzId)) return nein('einsatz', 'Bitte den Einsatz wählen.')
  const zweck = einzeilig(e.zweck)
  if (zweck.length > LAENGEN.ZWECK) return nein('zweck', `Der Zweck ist zu lang (höchstens ${LAENGEN.ZWECK} Zeichen).`)
  const fahrer = einzeilig(e.fahrer_id) || k.wer.id
  if (!KENNUNG.test(fahrer)) return nein('fahrer', 'Bitte die Person wählen, die gefahren ist.')
  const korrekturVon = einzeilig(e.korrektur_von)
  if (korrekturVon && !KENNUNG.test(korrekturVon)) return nein('korrektur_von', 'Die zu korrigierende Fahrt gibt es nicht.')
  const nichtig = wahr(e.nichtig)
  if (nichtig && !korrekturVon) return nein('nichtig', 'Nur eine Korrektur kann eine Fahrt aufheben.')
  const korrekturGrund = korrekturVon ? mehrzeilig(e.korrektur_grund) : ''
  if (korrekturVon && korrekturGrund.length < 3) return nein('korrektur_grund', 'Bitte den Grund der Korrektur eintragen.')
  if (korrekturGrund.length > LAENGEN.KORREKTUR_GRUND) return nein('korrektur_grund_lang', `Der Grund ist zu lang (höchstens ${LAENGEN.KORREKTUR_GRUND} Zeichen).`)
  const bemerkung = mehrzeilig(e.bemerkung)
  if (bemerkung.length > LAENGEN.FAHRT_BEMERKUNG) return nein('bemerkung', `Die Bemerkung ist zu lang (höchstens ${LAENGEN.FAHRT_BEMERKUNG} Zeichen).`)
  const kmHinweis = einzeilig(e.km_hinweis)
  if (kmHinweis.length > LAENGEN.KM_HINWEIS) return nein('km_hinweis', `Die Begründung ist zu lang (höchstens ${LAENGEN.KM_HINWEIS} Zeichen).`)

  const b = zeitMs(e.beginn)
  const endeRoh = txt(e.ende).trim()
  let en = endeRoh ? zeitMs(endeRoh) : null
  const werte: FahrtWerte = {
    fahrzeug_id: txt(fz.id), art, einsatz_id: einsatzId, zweck, fahrer_id: fahrer,
    beginn: b === null ? '' : pbZeit(b), ende: en === null ? '' : pbZeit(en),
    km_beginn: 0, km_ende: 0, pumpe_minuten: 0, getankt_liter: 0, adblue_liter: 0,
    km_hinweis: '', km_pruefen: false, bemerkung, korrektur_von: korrekturVon, korrektur_grund: korrekturGrund, nichtig,
  }
  if (nichtig) return { ok: true, werte, hinweise: [] }

  if (b === null) return nein('beginn', 'Bitte den Beginn der Fahrt eintragen.')
  if (b > k.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein('zukunft', 'Der Beginn liegt in der Zukunft.')
  if (art === 'zaehlerstand') {
    en = b
    werte.ende = pbZeit(b)
  } else if (endeRoh) {
    if (en === null) return nein('ende', 'Das Ende ist kein gültiger Zeitpunkt.')
    if (en <= b) return nein('reihenfolge', 'Das Ende muss nach dem Beginn liegen.')
    if (en - b > GRENZEN.FAHRT_MAX_H * STUNDE) return nein('dauer', `Eine Fahrt dauert höchstens ${GRENZEN.FAHRT_MAX_H} Stunden.`)
    if (en > k.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein('zukunft_ende', 'Das Ende liegt in der Zukunft.')
  }
  const beginnNeu = alt ? zeitMs(alt.beginn) !== b : !korrekturVon
  if (!k.wer.verwalten && beginnNeu && k.jetzt - b > GRENZEN.FAHRT_NACHTRAG_TAGE * TAG) {
    return nein('nachtrag', `Fahrten lassen sich bis ${GRENZEN.FAHRT_NACHTRAG_TAGE} Tage zurück eintragen. Ältere trägt ein, wer Fahrzeuge verwaltet.`)
  }

  if (wahr(fz.pumpe)) {
    const p = zahl(e.pumpe_minuten)
    if (!Number.isInteger(p) || p < 0 || p > GRENZEN.PUMPE_MAX_MIN) return nein('pumpe', `Bitte die Pumpenlaufzeit in ganzen Minuten eintragen (0 bis ${GRENZEN.PUMPE_MAX_MIN}).`)
    werte.pumpe_minuten = p
  }
  const tank = zahl(e.getankt_liter)
  if (!(tank >= 0 && tank <= GRENZEN.TANK_MAX_L)) return nein('tanken', `Bitte die getankte Menge in Litern eintragen (0 bis ${GRENZEN.TANK_MAX_L}).`)
  const ad = zahl(e.adblue_liter)
  if (!(ad >= 0 && ad <= GRENZEN.ADBLUE_MAX_L)) return nein('adblue', `Bitte die Menge AdBlue in Litern eintragen (0 bis ${GRENZEN.ADBLUE_MAX_L}).`)
  werte.getankt_liter = liter(tank)
  werte.adblue_liter = liter(ad)

  if (wahr(fz.ohne_km)) return { ok: true, werte, hinweise: [] }
  werte.km_beginn = zahl(e.km_beginn)
  werte.km_ende = art === 'zaehlerstand' ? werte.km_beginn : zahl(e.km_ende)
  werte.km_hinweis = kmHinweis
  if (art === 'zaehlerstand' && !kmHinweis) {
    const km = kmPruefen([], werte, fz)
    if (!km.ok) return nein(km.grund!, km.fehler!)
    return nein('zaehlerstand_grund', 'Bitte den Grund für den neuen Zählerstand eintragen, etwa Tachotausch.')
  }
  const km = kmPruefen(k.wirksame || [], { ...werte, id: txt(e.id) || txt(alt && alt.id) }, fz)
  if (!km.ok) return nein(km.grund!, km.fehler!)
  werte.km_pruefen = km.pruefen
  return { ok: true, werte, hinweise: km.hinweise }
}

export interface NeueFahrtKontext extends FahrtKontext {
  /** Die Fahrt, die korrigiert wird (der Hook lädt sie aus der eigenen Organisation), sonst null */
  ur?: Partial<EdFahrt> | null
  /** Die Glieder vor ihr in der Korrekturkette (das direkt korrigierte zuerst) */
  urVorgaenger?: Partial<EdFahrt>[]
  /** Sie hat schon eine Korrektur (dann ist sie nicht mehr die neueste Fassung) */
  urKorrigiert?: boolean
  /** Nummer des Einsatzes bei Art „Einsatz“ (der Hook liest sie aus einsaetze) */
  einsatzNummer?: string
  /** Name der Person, die gefahren ist (aus users, nie die E-Mail) */
  fahrerName?: string
  /** Der Einsatz der Fahrt ist ein Probealarm */
  einsatzProbe?: boolean
  /** Zu diesem Einsatz und Fahrzeug gibt es einen automatischen Entwurf (dann diesen ausfüllen) */
  entwurfDa?: boolean
}

export interface FahrtSetzen extends FahrtWerte {
  fahrzeug_name: string
  fahrer_name: string
  einsatz_nummer: string
  eingetragen_von: string
  eingetragen_von_name: string
  abgeschlossen_am: string
  bestaetigt_am: string
  bestaetigt_von: string
  bestaetigt_von_name: string
  automatisch: boolean
  entwurf: boolean
  einsatz_probe: boolean
}

/** Anlegen (auch eine Korrektur): prüft und liefert alles, was der Server setzt. */
export function neueFahrt(eingabe: unknown, k: NeueFahrtKontext): Setzen<FahrtSetzen> {
  const p = pruefeFahrt(eingabe, { ...k, alt: null, ur: k.ur || null })
  if (istFehler(p)) return p
  const w = p.werte
  if (w.korrektur_von) {
    if (!k.ur || txt(k.ur.id) !== w.korrektur_von) return nein('korrektur_von', 'Die zu korrigierende Fahrt gibt es nicht.')
    if (istEntwurf(k.ur)) return nein('entwurf', 'Einen automatischen Eintrag bitte ausfüllen oder herausnehmen, nicht korrigieren.')
    // Nur das letzte Glied einer Kette lässt sich korrigieren (auch für die Verwaltung), sonst entstünden Zweige
    if (k.urKorrigiert) return nein('veraltet', TEXT_VERALTET)
    const d = darfKorrigieren(k.ur, k.wer, k.urVorgaenger)
    if (d === 'bestaetigt') return nein('korrektur_recht', 'Diese Fahrt ist bestätigt. Korrigieren kann sie jetzt, wer Fahrzeuge verwaltet.')
    if (d === 'verwaltung') return nein('korrektur_recht', TEXT_VERWALTUNG)
    if (d === 'fremd') return nein('korrektur_recht', 'Diese Fahrt kannst du nicht korrigieren.')
  } else if (w.art === 'einsatz' && k.entwurfDa === true) {
    return nein('entwurf_da', 'Für dieses Fahrzeug gibt es zu diesem Einsatz schon einen automatischen Eintrag. Bitte diesen ausfüllen.')
  }
  const werName = einzeilig(k.wer.name).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt'
  return {
    ok: true,
    setzen: {
      ...w,
      fahrzeug_name: einzeilig(k.fahrzeug && k.fahrzeug.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(),
      fahrer_name: einzeilig(k.fahrerName).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt',
      einsatz_nummer: w.art === 'einsatz' ? nummerSauber(k.einsatzNummer) : '',
      eingetragen_von: k.wer.id,
      eingetragen_von_name: werName,
      abgeschlossen_am: fahrtAbgeschlossen(w, k.fahrzeug) ? pbZeit(k.jetzt) : '',
      bestaetigt_am: '',
      bestaetigt_von: '',
      bestaetigt_von_name: '',
      automatisch: false,
      entwurf: false,
      einsatz_probe: w.art === 'einsatz' && k.einsatzProbe === true,
    },
  }
}

const ZEIT_FELDER = ['beginn', 'ende']
const ZAHL_FELDER = ['km_beginn', 'km_ende', 'pumpe_minuten', 'getankt_liter', 'adblue_liter']
const HAKEN_FELDER = ['nichtig']

/** Gleicher Wert eines Feldes (Zeiten als Zeitpunkt, Zahlen als Zahl, Haken, Text ohne Rand) */
function gleichFeld(f: string, x: unknown, y: unknown): boolean {
  if (ZEIT_FELDER.indexOf(f) >= 0) return zeitMs(x) === zeitMs(y)
  if (ZAHL_FELDER.indexOf(f) >= 0) return zahl(x) === zahl(y)
  if (HAKEN_FELDER.indexOf(f) >= 0) return wahr(x) === wahr(y)
  return mehrzeilig(x) === mehrzeilig(y)
}

export interface AenderungFahrtKontext extends FahrtKontext {
  einsatzNummer?: string
  fahrerName?: string
  /** Die Glieder vor der Fahrt in ihrer Korrekturkette (das direkt korrigierte zuerst) */
  vorgaenger?: Partial<EdFahrt>[]
  /** Sie hat schon eine Korrektur (dann gilt die neueste Fassung, auch zum Bestätigen) */
  korrigiert?: boolean
  /** Der Einsatz (bei geändertem Einsatz der neue) ist ein Probealarm; ohne Angabe bleibt es, wie es war */
  einsatzProbe?: boolean
  /** Bei einem automatischen Entwurf: die Person darf ihn ausfüllen (dabei gewesen, Einsätze oder Fahrzeuge verwalten) */
  entwurfDarf?: boolean
}

/**
 * Ändern einer Fahrt:
 * - bestätigt: nie (nur Korrektur); Organisation und korrektur_von bleiben. Schon korrigiert: nie (es gilt die
 *   neueste Fassung, auch zum Bestätigen).
 * - „bestaetigen: true“: nur wer Fahrzeuge verwaltet, nur eine fertige Fahrt, alle Angaben bleiben gleich.
 * - sonst: wer sie eingetragen hat oder gefahren ist, bis 24 Stunden nach dem Abschluss, mit denselben Prüfungen
 *   (nicht, wenn ein Glied davor bestätigt ist oder von der Verwaltung stammt, ketteSperre);
 *   Verwaltende ändern fremde Fahrten nur als Korrektur (auch eine laufende beenden).
 */
export function aenderungFahrt(alt: Partial<EdFahrt>, eingabe: unknown, k: AenderungFahrtKontext): Setzen<FahrtSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const a = alt as Werte
  if (txt(a.bestaetigt_am)) return nein('abgeschlossen', 'Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.')
  if (k.korrigiert) return nein('veraltet', TEXT_VERALTET)
  for (const f of ['organization_id', 'korrektur_von']) {
    if (hat(e, f) && txt(e[f]) !== txt(a[f])) return nein('unveraenderlich', 'Diese Angabe lässt sich nicht ändern.')
  }
  const werName = einzeilig(k.wer.name).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt'
  const probeNeu = (art: string, eid: string): boolean => {
    if (art !== 'einsatz') return false
    if (eid === txt(a.einsatz_id) || k.einsatzProbe === undefined) return wahr(a.einsatz_probe)
    return k.einsatzProbe === true
  }
  if (istEntwurf(a)) {
    if (wahr(e.bestaetigen)) return nein('entwurf', 'Ein automatischer Eintrag lässt sich erst bestätigen, wenn er ausgefüllt ist.')
    if (k.entwurfDarf !== true) {
      return nein('nicht_eigen', 'Diesen automatischen Eintrag füllt aus, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet.')
    }
    const bleibt = ['fahrzeug_id', 'art', 'einsatz_id']
    for (const f of bleibt) {
      if (hat(e, f) && txt(e[f]) !== txt(a[f])) {
        return nein('unveraenderlich', 'Fahrzeug und Einsatz eines automatischen Eintrags bleiben. Für ein anderes Fahrzeug bitte herausnehmen und neu eintragen.')
      }
    }
    const m0: Werte = { id: a.id, korrektur_von: '' }
    for (const f of FAHRT_FELDER) m0[f] = hat(e, f) && bleibt.indexOf(f) < 0 ? e[f] : a[f]
    const p0 = pruefeFahrt(m0, { ...k, alt })
    if (istFehler(p0)) return p0
    const w0 = p0.werte
    const fahrerName0 = k.fahrerName !== undefined
      ? einzeilig(k.fahrerName).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt'
      : (w0.fahrer_id === k.wer.id ? werName : 'Unbekannt')
    return {
      ok: true,
      setzen: {
        ...w0,
        korrektur_von: '',
        eingetragen_von: k.wer.id,
        eingetragen_von_name: werName,
        fahrzeug_name: einzeilig(k.fahrzeug && k.fahrzeug.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim() || txt(a.fahrzeug_name),
        fahrer_name: fahrerName0,
        einsatz_nummer: txt(a.einsatz_nummer),
        abgeschlossen_am: fahrtAbgeschlossen(w0, k.fahrzeug) ? pbZeit(k.jetzt) : '',
        bestaetigt_am: '',
        bestaetigt_von: '',
        bestaetigt_von_name: '',
        automatisch: true,
        entwurf: false,
        einsatz_probe: wahr(a.einsatz_probe),
      },
    }
  }
  const fest = {
    korrektur_von: txt(a.korrektur_von),
    eingetragen_von: txt(a.eingetragen_von),
    eingetragen_von_name: txt(a.eingetragen_von_name),
    automatisch: wahr(a.automatisch),
    entwurf: false,
  }
  if (wahr(e.bestaetigen)) {
    if (!k.wer.verwalten) return nein('bestaetigen_recht', 'Bestätigen kann, wer Fahrzeuge verwaltet.')
    if (!fahrtAbgeschlossen(alt, k.fahrzeug)) return nein('laeuft', 'Eine laufende Fahrt lässt sich nicht bestätigen.')
    for (const f of FAHRT_FELDER) {
      if (hat(e, f) && !gleichFeld(f, e[f], a[f])) {
        return nein('nur_bestaetigen', 'Beim Bestätigen bleiben die Angaben, wie sie sind. Änderungen bitte als Korrektur eintragen.')
      }
    }
    const bisher: FahrtSetzen = {
      fahrzeug_id: txt(a.fahrzeug_id), art: txt(a.art), einsatz_id: txt(a.einsatz_id), zweck: txt(a.zweck), fahrer_id: txt(a.fahrer_id),
      beginn: txt(a.beginn), ende: txt(a.ende), km_beginn: zahl(a.km_beginn), km_ende: zahl(a.km_ende), pumpe_minuten: zahl(a.pumpe_minuten),
      getankt_liter: zahl(a.getankt_liter), adblue_liter: zahl(a.adblue_liter), km_hinweis: txt(a.km_hinweis), km_pruefen: wahr(a.km_pruefen),
      bemerkung: txt(a.bemerkung), korrektur_grund: txt(a.korrektur_grund), nichtig: wahr(a.nichtig),
      fahrzeug_name: txt(a.fahrzeug_name), fahrer_name: txt(a.fahrer_name), einsatz_nummer: txt(a.einsatz_nummer),
      abgeschlossen_am: txt(a.abgeschlossen_am), einsatz_probe: wahr(a.einsatz_probe), ...fest,
      bestaetigt_am: pbZeit(k.jetzt), bestaetigt_von: k.wer.id, bestaetigt_von_name: werName,
    }
    return { ok: true, setzen: bisher }
  }
  const ab = zeitMs(a.abgeschlossen_am)
  if (ab !== null && k.jetzt - ab >= GRENZEN.KORREKTUR_FENSTER_H * STUNDE) return nein('abgeschlossen', 'Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.')
  const eigen = txt(a.eingetragen_von) === k.wer.id || txt(a.fahrer_id) === k.wer.id
  if (!eigen) {
    return k.wer.verwalten
      ? nein('nur_korrektur', 'Änderungen an Fahrten anderer bitte als Korrektur eintragen.')
      : nein('nicht_eigen', 'Diese Fahrt kannst du nicht ändern.')
  }
  const sperre = ketteSperre(alt, k.vorgaenger, k.wer)
  if (sperre === 'bestaetigt') return nein('abgeschlossen', 'Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.')
  if (sperre === 'verwaltung') return nein('nicht_eigen', TEXT_VERWALTUNG)
  const m: Werte = { id: a.id, korrektur_von: a.korrektur_von }
  for (const f of FAHRT_FELDER) m[f] = hat(e, f) ? e[f] : a[f]
  const p = pruefeFahrt(m, { ...k, alt })
  if (istFehler(p)) return p
  const w = p.werte
  const fahrerName = k.fahrerName !== undefined
    ? einzeilig(k.fahrerName).slice(0, LAENGEN.PERSON_NAME).trim() || 'Unbekannt'
    : (w.fahrer_id === txt(a.fahrer_id) ? txt(a.fahrer_name) : 'Unbekannt')
  const nummer = w.art !== 'einsatz' ? '' : k.einsatzNummer !== undefined ? nummerSauber(k.einsatzNummer) : (w.einsatz_id === txt(a.einsatz_id) ? txt(a.einsatz_nummer) : '')
  return {
    ok: true,
    setzen: {
      ...w, ...fest,
      fahrzeug_name: einzeilig(k.fahrzeug && k.fahrzeug.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(),
      fahrer_name: fahrerName,
      einsatz_nummer: nummer,
      einsatz_probe: probeNeu(w.art, w.einsatz_id),
      abgeschlossen_am: txt(a.abgeschlossen_am) || (fahrtAbgeschlossen(w, k.fahrzeug) ? pbZeit(k.jetzt) : ''),
      bestaetigt_am: '',
      bestaetigt_von: '',
      bestaetigt_von_name: '',
    },
  }
}

/** Fahrten werden nie gelöscht (auch nicht von der Verwaltung oder in der Admin-Oberfläche). */
export function fahrtLoeschen(): Setzen<Record<string, never>> {
  return nein('nachweis', 'Fahrten sind Nachweise. Bitte als nichtig korrigieren.')
}

// ── Automatische Einsatzfahrten (Owner 10.12.2026) ─────────────────────────────────────────────

/**
 * Ein automatischer Entwurf: vom Server angelegt (automatisch, entwurf), noch von niemandem ausgefüllt, nicht
 * bestätigt, nicht aufgehoben. Entwürfe zählen in keiner Kilometer-Prüfung und halten keinen Einsatz. Wer ihn ausfüllt,
 * macht daraus eine normale Fahrt (entwurf false, eingetragen_von gesetzt); automatisch bleibt als Herkunft.
 */
export function istEntwurf(f: Partial<EdFahrt> | null | undefined): boolean {
  const x = (f && typeof f === 'object' ? f : {}) as Werte
  return wahr(x.automatisch) && wahr(x.entwurf) && !txt(x.bestaetigt_am) && !wahr(x.nichtig)
}

/**
 * Die automatische Einsatzfahrt zu einem Einsatz und einem Fahrzeug: Art Einsatz, Beginn = Alarmzeit (sonst Beginn des
 * Einsatzes, höchstens jetzt), Ende = Einsatzende, falls bekannt und passend (nach dem Beginn, höchstens 72 Stunden,
 * nicht in der Zukunft), ohne Kilometer und ohne Fahrer, unbestätigt. Archivierte Fahrzeuge bekommen keine.
 */
export function fahrtEntwurf(einsatz: Partial<EdEinsatz> | null | undefined, fahrzeug: Partial<EdFahrzeug> | null | undefined, jetzt: number): Setzen<FahrtSetzen> {
  const ein = (einsatz && typeof einsatz === 'object' ? einsatz : {}) as Partial<EdEinsatz>
  const fz = (fahrzeug && typeof fahrzeug === 'object' ? fahrzeug : {}) as Partial<EdFahrzeug>
  const eid = txt(ein.id)
  const fid = txt(fz.id)
  if (!KENNUNG.test(eid) || !KENNUNG.test(fid)) return nein('fehlt', 'Einsatz oder Fahrzeug fehlt.')
  if (txt(fz.archiviert)) return nein('fahrzeug_archiviert', 'Dieses Fahrzeug ist archiviert.')
  const b0 = einsatzBeginn(ein).ms
  let b = b0 === null ? jetzt : b0
  if (b > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) b = jetzt
  const en = zeitMs(ein.ende_am)
  const ende = en !== null && en > b && en - b <= GRENZEN.FAHRT_MAX_H * STUNDE && en <= jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE ? pbZeit(en) : ''
  return {
    ok: true,
    setzen: {
      fahrzeug_id: fid, fahrzeug_name: einzeilig(fz.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), art: 'einsatz', einsatz_id: eid,
      einsatz_nummer: nummerSauber(ein.unit), zweck: '', fahrer_id: '', fahrer_name: '', beginn: pbZeit(b), ende,
      km_beginn: 0, km_ende: 0, pumpe_minuten: 0, getankt_liter: 0, adblue_liter: 0, km_hinweis: '', km_pruefen: false, bemerkung: '',
      korrektur_von: '', korrektur_grund: '', nichtig: false, eingetragen_von: '', eingetragen_von_name: '', abgeschlossen_am: '',
      bestaetigt_am: '', bestaetigt_von: '', bestaetigt_von_name: '', automatisch: true, entwurf: true, einsatz_probe: istProbe(ein),
    },
  }
}

/** Ändert sich der Einsatz (Alarmzeit, Ende, Nummer), zieht ein Entwurf nach: nur die geänderten Felder; sonst leer. */
export function entwurfNachfuehren(fahrt: Partial<EdFahrt> | null | undefined, einsatz: Partial<EdEinsatz> | null | undefined, jetzt: number): Setzen<Partial<FahrtSetzen>> {
  const f = (fahrt && typeof fahrt === 'object' ? fahrt : {}) as Partial<EdFahrt>
  if (!istEntwurf(f)) return { ok: true, setzen: {} }
  const x = fahrtEntwurf(einsatz, { id: f.fahrzeug_id, name: f.fahrzeug_name }, jetzt)
  if (istFehler(x)) return { ok: true, setzen: {} }
  const aus: Partial<FahrtSetzen> = {}
  if (zeitMs(x.setzen.beginn) !== zeitMs(f.beginn)) aus.beginn = x.setzen.beginn
  if (zeitMs(x.setzen.ende) !== zeitMs(f.ende)) aus.ende = x.setzen.ende
  if (x.setzen.einsatz_nummer !== txt(f.einsatz_nummer)) aus.einsatz_nummer = x.setzen.einsatz_nummer
  if (x.setzen.einsatz_probe !== wahr(f.einsatz_probe)) aus.einsatz_probe = x.setzen.einsatz_probe
  return { ok: true, setzen: aus }
}

/**
 * Einen automatischen Entwurf herausnehmen (wirklich löschen; danach entsteht er für dieses Paar nicht von selbst neu):
 * nur Entwürfe ohne Korrektur; durch Einsätze verwalten, Fahrzeuge verwalten (Leitung ist beides) oder wer bei diesem
 * Einsatz auf diesem Fahrzeug eingetragen ist (beteiligt).
 */
export function herausnehmenPruefen(
  fahrt: Partial<EdFahrt> | null | undefined,
  k: { wer?: { fuehrung?: boolean; verwalten?: boolean }; beteiligt?: boolean; korrigiert?: boolean } | null | undefined,
): Setzen<Record<string, never>> {
  const f = (fahrt && typeof fahrt === 'object' ? fahrt : {}) as Partial<EdFahrt>
  const kk = (k && typeof k === 'object' ? k : {}) as { wer?: { fuehrung?: boolean; verwalten?: boolean }; beteiligt?: boolean; korrigiert?: boolean }
  const wer = (kk.wer && typeof kk.wer === 'object' ? kk.wer : {}) as { fuehrung?: boolean; verwalten?: boolean }
  if (!wahr(f.automatisch)) return nein('nicht_automatisch', 'Nur automatische Einträge lassen sich herausnehmen. Andere Fahrten bitte als nichtig korrigieren.')
  if (txt(f.bestaetigt_am)) return nein('bestaetigt', 'Diese Fahrt ist bestätigt und bleibt ein Nachweis.')
  if (!istEntwurf(f)) return nein('ausgefuellt', 'Dieser Eintrag ist schon ausgefüllt und bleibt im Fahrtenbuch. Bitte als nichtig korrigieren.')
  if (kk.korrigiert === true) return nein('korrigiert', 'Zu diesem Eintrag gibt es eine Korrektur; er bleibt im Fahrtenbuch.')
  if (!(wer.fuehrung === true || wer.verwalten === true || kk.beteiligt === true)) {
    return nein('recht', 'Herausnehmen kann, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet.')
  }
  return { ok: true, setzen: {} }
}

/** Darf diese Fahrt gelöscht werden (Herausnehmen, Löschen eines Probealarms)? Nur Entwürfe und Fahrten eines Probealarms. */
export function fahrtLoeschbar(f: Partial<EdFahrt> | null | undefined): boolean {
  return istEntwurf(f) || (!!f && typeof f === 'object' && wahr(f.einsatz_probe))
}

// ── Nur in der App ───────────────────────────────────────────────────────────────────────────

/** Letzter bekannter Kilometerstand eines Fahrzeugs (zum Vorbelegen), optional nur vor einem Zeitpunkt. */
export function letzterStand(wirksame: Partial<WirksameFahrt>[], fahrzeugId: string, vor?: number): { km: number; fahrtId: string; am: string } | null {
  let best: Partial<WirksameFahrt> | null = null
  let bestB = -Infinity
  for (const w of wirksame) {
    if (!w || txt(w.fahrzeug_id) !== fahrzeugId || wahr(w.nichtig) || !(zahl(w.km_beginn) > 0)) continue
    const b = zeitMs(w.beginn)
    if (b === null || (vor !== undefined && b >= vor)) continue
    if (b >= bestB) { best = w; bestB = b }
  }
  if (!best) return null
  return { km: standNach(best), fahrtId: txt(best.id), am: txt(best.ende) || txt(best.beginn) }
}

export interface ArtSumme { anzahl: number; km: number; minuten: number }

/**
 * Fahrten eines Jahres (Beginn nach deutscher Zeit) mit Summen je Art und gesamt; optional nur ein Fahrzeug.
 * Zählerstände stehen in der Liste, zählen aber in keiner Summe.
 */
export function fahrtenJahr(wirksame: Partial<WirksameFahrt>[], jahr: number, fahrzeugId?: string): {
  fahrten: Partial<WirksameFahrt>[]
  jeArt: Record<string, ArtSumme>
  gesamt: { anzahl: number; km: number; minuten: number; pumpeMinuten: number; liter: number; adblue: number }
} {
  const g = jahrGrenzen(jahr)
  const fahrten = wirksame.filter(w => {
    if (!w || wahr(w.nichtig)) return false
    if (fahrzeugId && txt(w.fahrzeug_id) !== fahrzeugId) return false
    const b = zeitMs(w.beginn)
    return b !== null && b >= g.von && b < g.bis
  })
  const jeArt: Record<string, ArtSumme> = {}
  const gesamt = { anzahl: 0, km: 0, minuten: 0, pumpeMinuten: 0, liter: 0, adblue: 0 }
  for (const f of fahrten) {
    if (txt(f.art) === 'zaehlerstand') continue
    const km = zahl(f.km_ende) > 0 && zahl(f.km_beginn) > 0 ? zahl(f.km_ende) - zahl(f.km_beginn) : 0
    const b = zeitMs(f.beginn)
    const en = zeitMs(f.ende)
    const minuten = b !== null && en !== null && en > b ? Math.round((en - b) / MINUTE) : 0
    const s = jeArt[txt(f.art)] || (jeArt[txt(f.art)] = { anzahl: 0, km: 0, minuten: 0 })
    s.anzahl++
    s.km += km
    s.minuten += minuten
    gesamt.anzahl++
    gesamt.km += km
    gesamt.minuten += minuten
    gesamt.pumpeMinuten += zahl(f.pumpe_minuten) || 0
    gesamt.liter = liter(gesamt.liter + (zahl(f.getankt_liter) || 0))
    gesamt.adblue = liter(gesamt.adblue + (zahl(f.adblue_liter) || 0))
  }
  return { fahrten, jeArt, gesamt }
}

/** Fahrt anlegen oder (eigene, im Fenster) ändern. Einzeln senden; ein Mangel dazu erst nach der Fahrt. */
export function planeFahrt(o: { id: string; neu: boolean; organization_id: string; werte: Partial<FahrtWerte> }): Anfrage[] {
  const body: Record<string, unknown> = {}
  for (const f of FAHRT_FELDER) if (o.werte[f as keyof FahrtWerte] !== undefined) body[f] = o.werte[f as keyof FahrtWerte]
  if (o.neu) {
    body.organization_id = o.organization_id
    if (o.werte.korrektur_von) body.korrektur_von = o.werte.korrektur_von
  }
  return [{ collection: 'fahrten', aktion: o.neu ? 'create' : 'update', id: o.id, body }]
}

/** Korrektur einer Fahrt (neue Fahrt mit korrektur_von und Grund); nichtig hebt die Fahrt auf. */
export function planeKorrektur(o: { id: string; organization_id: string; von: Partial<EdFahrt>; werte: Partial<FahrtWerte>; grund: string; nichtig?: boolean }): Anfrage[] {
  const basis: Partial<FahrtWerte> = {}
  for (const f of FAHRT_FELDER) {
    const v = (o.von as Record<string, unknown>)[f]
    if (v !== undefined && f !== 'korrektur_grund' && f !== 'nichtig') (basis as Record<string, unknown>)[f] = v
  }
  return planeFahrt({
    id: o.id, neu: true, organization_id: o.organization_id,
    werte: { ...basis, ...o.werte, korrektur_von: txt(o.von.id), korrektur_grund: mehrzeilig(o.grund), nichtig: o.nichtig === true },
  })
}

/** Bestätigen (nur „Fahrzeuge verwalten“, nur eine fertige Fahrt). */
export function planeBestaetigung(id: string): Anfrage[] {
  return [{ collection: 'fahrten', aktion: 'update', id, body: { bestaetigen: true } }]
}
