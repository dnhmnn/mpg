// Der Einsatz, wie ihn die Einsatzdokumentation braucht: Beginn zum Kopieren, die Kurzfassung für
// Einsatzkräfte (Route GET /api/responda/einsatzdoku/einsaetze), das Zeitfenster der Route, Herkunft und die
// Sperre beim Löschen.
//
// Einsatzkräfte lesen einsaetze nie direkt (Owner 05.12.2026): Die Route liefert nur Kennung, Nummer, ein
// gesäubertes Stichwort (stichwortKurz), Beginn, Ende und Status. Nie Adresse, Bericht, interne Vermerke,
// Karte, Organisationen, Verknüpfungen oder die Kennung von Alamos.
//
// Owner, 10.12.2026: Ein Einsatz trägt seine Fahrzeuge (einsatz_fahrzeuge: aus FE2, Probealarm, Anwesenheit oder von
// Hand; nicht zugeordnete als Text) und die Merker herausgenommener automatischer Fahrten (fahrt_merker, nur der
// Server). Ein Probealarm (Herkunft „probe“) zählt in keiner Statistik und lässt sich samt Einträgen löschen.
//
// Zwilling: genauText, beginnText, einsatzKurz, routeTage, imFenster, herkunftGueltig, einsatzLoeschen, nenntEinsatzPfad,
// istProbe, einsatzFahrzeugeLesen, einsatzFahrzeugeKurz, merkerLesen und einsatzEingabe in
// pb_hooks/einsatzdoku-regeln.js. Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import { stichwortKurz } from './alarmtext'
import { einzeilig, hat, namensSchluessel, nummerSauber, txt } from './text'
import { FAHRZEUG_QUELLEN, GRENZEN, HERKUNFT, KENNUNG, LAENGEN, type EdEinsatz, type EdEinsatzKurz, type EinsatzFahrzeug, type FahrzeugQuelle, type Setzen } from './typen'
import { einsatzBeginn, pbZeit, TAG, zeitMs } from './zeit'

/** Zeitfenster der Route in Tagen: Vorgabe, kleinster und größter Wert */
export const ROUTE_TAGE = { VORGABE: 30, MIN: 1, MAX: 90 } as const
/** Höchstens so viele Einsätze liefert die Route (neueste zuerst) */
export const ROUTE_MAX = 200

/**
 * Beginn des Einsatzes zum Kopieren (einsatz_beginn in der Anwesenheit, beginn in der Route): die Alarmzeit,
 * sonst das Datum; ein reiner Tag „JJJJ-MM-TT“ als 12:00 UTC (wie die Dokumentation ihn schreibt). Nicht lesbar: ''.
 */
export function beginnText(einsatz: Partial<EdEinsatz> | null | undefined): string {
  const a = zeitMs(einsatz && einsatz.alarm_am)
  if (a !== null) return genauText(a)
  const roh = txt(einsatz && einsatz.datum).trim()
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(roh)) return zeitMs(roh) === null ? '' : roh + ' 12:00:00.000Z'
  const b = einsatzBeginn({ datum: roh })
  if (b.ms === null) return ''
  if (b.nurTag) return pbZeit(zeitMs(roh) as number)
  return genauText(b.ms)
}

/**
 * Ein genauer Zeitpunkt, der zufällig auf 12:00:00.000 UTC fällt (Alarm um 13:00 deutscher Winterzeit), bekäme in der
 * Kopie die Bedeutung „nur der Tag bekannt“ (so schreibt die Dokumentation ein Datum ohne Uhrzeit). Er bekommt eine
 * Millisekunde dazu und bleibt so ein genauer Zeitpunkt (Durchsicht 10.12.2026).
 */
export function genauText(ms: number): string {
  const x = new Date(ms)
  const mittag = x.getUTCHours() === 12 && x.getUTCMinutes() === 0 && x.getUTCSeconds() === 0 && x.getUTCMilliseconds() === 0
  return pbZeit(mittag ? ms + 1 : ms)
}

/**
 * Was eine Einsatzkraft vom Einsatz sieht. Nummer und Stichwort gesäubert, Zeiten im PocketBase-Format, ob es ein
 * Probealarm ist, und die zugeordneten Fahrzeuge (Kennung, Name, Funkrufname; nicht zugeordnete Texte nicht).
 */
export function einsatzKurz(e: Partial<EdEinsatz> | null | undefined): EdEinsatzKurz {
  const ende = zeitMs(e && e.ende_am)
  return {
    id: txt(e && e.id),
    nummer: nummerSauber(e && e.unit),
    stichwort: stichwortKurz(e && e.keyword),
    beginn: beginnText(e),
    ende: ende === null ? '' : pbZeit(ende),
    status: txt(e && e.status),
    probe: istProbe(e),
    fahrzeuge: einsatzFahrzeugeKurz(e && e.einsatz_fahrzeuge),
  }
}

/** Ein Probealarm (Herkunft „probe“, nur der Server setzt sie): überall markiert, zählt in keiner Statistik. */
export function istProbe(e: { herkunft?: unknown } | null | undefined): boolean {
  return !!e && typeof e === 'object' && txt(e.herkunft) === 'probe'
}

/** Liste aus JSON (Text oder Liste); leer oder nicht gesetzt: []; kein Array: null. */
function listeRoh(x: unknown): unknown[] | null {
  let v = x
  if (typeof v === 'string') {
    if (!v.trim()) return []
    try { v = JSON.parse(v) } catch { return null }
  }
  if (v === null || v === undefined) return []
  return Array.isArray(v) ? v : null
}

/**
 * Fahrzeuge am Einsatz (einsaetze.einsatz_fahrzeuge) lesen: zugeordnete als { id, name, funkrufname, quelle },
 * nicht zugeordnete aus dem Alarm als { id: '', text, quelle }; jede Kennung und jeder Text einmal, höchstens 30.
 */
export function einsatzFahrzeugeLesen(x: unknown): EinsatzFahrzeug[] {
  const roh = listeRoh(x) || []
  const aus: EinsatzFahrzeug[] = []
  const ids: string[] = []
  const texte: string[] = []
  for (let i = 0; i < roh.length && aus.length < GRENZEN.ALARM_FAHRZEUGE_MAX; i++) {
    const f = roh[i] as Record<string, unknown> | null
    if (!f || typeof f !== 'object' || Array.isArray(f)) continue
    const quelle = ((FAHRZEUG_QUELLEN as string[]).indexOf(txt(f.quelle)) >= 0 ? txt(f.quelle) : 'hand') as FahrzeugQuelle
    const id = einzeilig(f.id)
    if (id) {
      if (!KENNUNG.test(id) || ids.indexOf(id) >= 0) continue
      ids.push(id)
      aus.push({ id, name: einzeilig(f.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), funkrufname: einzeilig(f.funkrufname).slice(0, LAENGEN.FUNKRUFNAME).trim(), quelle })
    } else {
      const t = einzeilig(f.text).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
      const k = namensSchluessel(t)
      if (!t || !k || texte.indexOf(k) >= 0) continue
      texte.push(k)
      aus.push({ id: '', text: t, quelle })
    }
  }
  return aus
}

/** Die zugeordneten Fahrzeuge eines Einsatzes für Einsatzkräfte: Kennung, Name, Funkrufname. */
export function einsatzFahrzeugeKurz(x: unknown): { id: string; name: string; funkrufname: string }[] {
  return einsatzFahrzeugeLesen(x).filter(f => !!f.id).map(f => ({ id: f.id, name: txt(f.name), funkrufname: txt(f.funkrufname) }))
}

/** Merker der herausgenommenen automatischen Fahrten eines Einsatzes (Kennungen der Fahrzeuge), je einmal, höchstens 100. */
export function merkerLesen(x: unknown): string[] {
  const roh = listeRoh(x) || []
  const aus: string[] = []
  for (let i = 0; i < roh.length && aus.length < GRENZEN.MERKER_MAX; i++) {
    const id = txt(roh[i])
    if (KENNUNG.test(id) && aus.indexOf(id) < 0) aus.push(id)
  }
  return aus
}

export interface EinsatzEingabeKontext {
  neu: boolean
  /** Fahrzeuge der Organisation, die gesendet wurden: Kennung → { name, funkrufname, archiviert } */
  fahrzeuge?: Record<string, { name?: string; funkrufname?: string; archiviert?: string }> | null
}

/**
 * Anlegen oder Ändern eines Einsatzes durch die Führung (nicht der Superuser): Was nur der Server setzt, bleibt.
 * - herkunft: neu nur „hand“ oder „alarmtext“ (leer: „hand“); geändert nur zwischen diesen beiden. „probe“, „fe2“,
 *   „alamos“ und „doku“ setzen die Hooks; ein echter Einsatz wird nie zur Probe (die Löschsperre gilt für Proben nicht).
 * - fahrt_merker: setzt nur der Server.
 * - einsatz_fahrzeuge: Fahrzeuge der Organisation (Name und Funkrufname vom Server), nicht zugeordnete Texte bleiben;
 *   Herkunft eines Eintrags bleibt, neue sind „hand“. Ein archiviertes Fahrzeug bleibt nur, wenn es schon dastand.
 */
export function einsatzEingabe(alt: Partial<EdEinsatz> | null | undefined, eingabe: unknown, k: EinsatzEingabeKontext):
  Setzen<{ herkunft: string; fahrt_merker: string[]; einsatz_fahrzeuge: EinsatzFahrzeug[] }> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Record<string, unknown>
  const a = (alt && typeof alt === 'object' ? alt : {}) as Record<string, unknown>
  const kk = (k && typeof k === 'object' ? k : {}) as Partial<EinsatzEingabeKontext>
  const neu = kk.neu === true
  const frei = ['', 'hand', 'alarmtext']
  const herkunftAlt = neu ? '' : txt(a.herkunft)
  let herkunft = hat(e, 'herkunft') ? txt(e.herkunft) : herkunftAlt
  if (neu) {
    if (herkunft === '') herkunft = 'hand'
    if (herkunft !== 'hand' && herkunft !== 'alarmtext') return { ok: false, grund: 'herkunft', fehler: 'Diese Herkunft setzt nur der Server.' }
  } else if (herkunft !== herkunftAlt) {
    if (frei.indexOf(herkunftAlt) < 0 || herkunft === '' || frei.indexOf(herkunft) < 0) return { ok: false, grund: 'herkunft', fehler: 'Die Herkunft eines Einsatzes lässt sich nicht ändern.' }
  }
  const merker = neu ? [] : merkerLesen(a.fahrt_merker)
  if (hat(e, 'fahrt_merker') && JSON.stringify(merkerLesen(e.fahrt_merker)) !== JSON.stringify(merker)) {
    return { ok: false, grund: 'unveraenderlich', fehler: 'Diese Angabe setzt nur der Server.' }
  }
  const bisher = neu ? [] : einsatzFahrzeugeLesen(a.einsatz_fahrzeuge)
  let liste = bisher
  if (hat(e, 'einsatz_fahrzeuge')) {
    const roh = listeRoh(e.einsatz_fahrzeuge)
    if (roh === null) return { ok: false, grund: 'fahrzeuge', fehler: 'Die Fahrzeuge sind keine Liste.' }
    if (roh.length > GRENZEN.ALARM_FAHRZEUGE_MAX) return { ok: false, grund: 'fahrzeuge', fehler: `Höchstens ${GRENZEN.ALARM_FAHRZEUGE_MAX} Fahrzeuge je Einsatz.` }
    const karte = (kk.fahrzeuge && typeof kk.fahrzeuge === 'object' ? kk.fahrzeuge : {}) as Record<string, unknown>
    const aus: EinsatzFahrzeug[] = []
    for (let i = 0; i < roh.length; i++) {
      const x = (roh[i] && typeof roh[i] === 'object' ? roh[i] : {}) as Record<string, unknown>
      const id = einzeilig(x.id)
      if (id) {
        if (!KENNUNG.test(id)) return { ok: false, grund: 'fahrzeug', fehler: 'Dieses Fahrzeug gibt es in deiner Organisation nicht.' }
        let vorher: EinsatzFahrzeug | null = null
        for (const b of bisher) if (b.id === id) vorher = b
        const f = Object.prototype.hasOwnProperty.call(karte, id) ? ((karte[id] && typeof karte[id] === 'object' ? karte[id] : {}) as Record<string, unknown>) : null
        if (f && (!txt(f.archiviert) || vorher)) {
          aus.push({ id, name: einzeilig(f.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), funkrufname: einzeilig(f.funkrufname).slice(0, LAENGEN.FUNKRUFNAME).trim(), quelle: vorher ? vorher.quelle : 'hand' })
        } else if (vorher) {
          aus.push(vorher)
        } else {
          return { ok: false, grund: 'fahrzeug', fehler: 'Dieses Fahrzeug gibt es in deiner Organisation nicht.' }
        }
      } else {
        const t = einzeilig(x.text).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
        if (!t) continue
        let q: FahrzeugQuelle = 'hand'
        for (const b of bisher) if (!b.id && namensSchluessel(b.text) === namensSchluessel(t)) q = b.quelle
        aus.push({ id: '', text: t, quelle: q })
      }
    }
    liste = einsatzFahrzeugeLesen(aus)
  }
  return { ok: true, setzen: { herkunft, fahrt_merker: merker, einsatz_fahrzeuge: liste } }
}

/** Parameter „tage“ der Route: ganze Zahl von 1 bis 90, sonst 30. */
export function routeTage(roh: unknown): number {
  const s = txt(roh).trim()
  if (!/^[0-9]{1,3}$/.test(s)) return ROUTE_TAGE.VORGABE
  const n = Number(s)
  return n >= ROUTE_TAGE.MIN && n <= ROUTE_TAGE.MAX ? n : ROUTE_TAGE.VORGABE
}

/** Grenze für den Filter der Route (PocketBase-Format): Beginn ab hier. */
export function fensterAb(jetzt: number, tage: number): string {
  return pbZeit(jetzt - tage * TAG)
}

/**
 * Liegt der Beginn des Einsatzes im Fenster der letzten „tage“ Tage (und nicht mehr als einen Tag in der
 * Zukunft)? Kennt man nur den Tag, zählt der Tagesbeginn (deutsche Zeit).
 */
export function imFenster(e: Partial<EdEinsatz> | null | undefined, jetzt: number, tage: number): boolean {
  const b = einsatzBeginn(e)
  return b.ms !== null && b.ms >= jetzt - tage * TAG && b.ms <= jetzt + TAG
}

/** Herkunft eines Einsatzes, wie die App sie setzt (hand, alarmtext) oder ein Hook (doku, alamos, fe2, probe). */
export function herkunftGueltig(x: unknown): boolean {
  return (HERKUNFT as string[]).indexOf(txt(x)) >= 0
}

/**
 * Einen Einsatz löschen: gesperrt, solange Einsatzzeiten oder wirksame Fahrten (ohne automatische Entwürfe) daran
 * hängen (Owner 05.12.2026, Frage 7). Ein Probealarm nicht (Owner 10.12.2026): Er geht samt Einträgen und Fahrten,
 * mit Einträgen oder Fahrten aber nur durch Leitung oder Supervisor (darf). setzen.kinder: mitlöschen.
 * zahlen: wie viele Einträge in einsatz_anwesenheit und wirksame Fahrten diese einsatz_id tragen.
 */
export function einsatzLoeschen(zahlen: { anwesenheit?: number; fahrten?: number; probe?: boolean; darf?: boolean } | null | undefined): Setzen<{ kinder?: boolean }> {
  const a = Number(zahlen && zahlen.anwesenheit) || 0
  const f = Number(zahlen && zahlen.fahrten) || 0
  if (zahlen && zahlen.probe === true) {
    if (a + f > 0 && zahlen.darf !== true) return { ok: false, grund: 'probe_recht', fehler: 'Einen Probealarm mit Einträgen oder Fahrten löschen Leitung oder Supervisor.' }
    return { ok: true, setzen: { kinder: true } }
  }
  if (a > 0) {
    return { ok: false, grund: 'nachweise', fehler: 'Zu diesem Einsatz gibt es Einsatzzeiten, er bleibt als Nachweis. Offene Einträge vorher entfernen.' }
  }
  if (f > 0) {
    return { ok: false, grund: 'nachweise', fehler: 'Zu diesem Einsatz gibt es Fahrten im Fahrtenbuch, er bleibt als Nachweis. Die Fahrten vorher per Korrektur einem anderen Einsatz zuordnen oder aufheben.' }
  }
  return { ok: true, setzen: {} }
}

/**
 * Nennt ein Filter oder eine Sortierung einen Weg in einen Einsatz oder in einsatz_personen (einsatz_id.adresse,
 * einsatz_personen_via_user_id.…, einsaetze_via_…)? PocketBase 0.23.4 prüft dabei die Regeln der Zielsammlung nicht;
 * der Hook lässt solche Wege nur für die Führung und den Superuser zu (Durchsicht 10.12.2026). Die App braucht sie nicht.
 */
export function nenntEinsatzPfad(text: unknown): boolean {
  return typeof text === 'string' && /(einsatz_id *\.|einsaetze_via_|einsatz_personen_via_)/i.test(text)
}
