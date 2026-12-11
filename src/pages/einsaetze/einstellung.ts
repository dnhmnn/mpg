// Einstellungen der Einsatzdokumentation je Organisation aus Sicht der App (Owner, 10.12.2026), ohne PocketBase:
// - Wer trägt die Anwesenheit ein: jede Person selbst („selbst“, wie bisher) oder der Gruppenführer die Besatzung
//   seines Fahrzeugs („gruppenfuehrer“).
// - Standortprüfung beim eigenen Eintrag (Geofence): Standorte mit Name, Breite, Länge und Radius (50 bis 5000 m,
//   Vorgabe 300), oder aus. Geprüft wird am Server; die App schickt nur den Standort des Geräts mit. Das Gerät meldet
//   seinen Standort selbst: eine Hürde, kein Beweis. Gespeichert wird nie die Position.
// - FE2-Anbindung (Alamos FE2, Plugin „URL öffnen“): die Adresse mit Platzhaltern zum Eintragen in FE2.
// Einstellen dürfen nur Leitung (role admin) und Supervisor; Mitglieder bekommen die Standorte ohne Koordinaten.
// Prüffälle: src/lib/__tests__/einsatzAlarmSeiten.test.ts.
import { einzeilig, txt, wahr } from '../../lib/einsatzdoku/text'
import type { User } from '../../types'

export type AnwModus = 'selbst' | 'gruppenfuehrer'
export const MODI: { id: AnwModus; name: string; text: string }[] = [
  { id: 'selbst', name: 'Jede Person selbst', text: 'Jede Einsatzkraft trägt sich mit „Ich war dabei“ ein; wer Einsätze verwaltet, bestätigt.' },
  { id: 'gruppenfuehrer', name: 'Gruppenführer trägt ein', text: 'Wer ein Fahrzeug führt, trägt sich ein und danach die Besatzung seines Fahrzeugs. Diese Einträge gelten sofort als bestätigt.' },
]

/** Grenzen der Standortprüfung (der Server prüft dieselben). */
export const GEO = {
  RADIUS_MIN: 50,
  RADIUS_MAX: 5000,
  RADIUS_VORGABE: 300,
  STANDORTE_MAX: 10,
  NAME_MAX: 60,
} as const

/** Ein Standort; Mitglieder bekommen ihn ohne Koordinaten (lat und lng sind dann null). */
export interface GeoOrt { name: string; radius: number; lat: number | null; lng: number | null }

export interface Fe2Stand {
  /** Eingang eingeschaltet (es gibt einen gültigen Schlüssel) */
  an: boolean
  /** Letzte Meldung von FE2: Zeitpunkt und Ergebnis (ohne Inhalte) */
  letzteAm: string
  letzteErgebnis: string
}

export interface EdEinstellungen {
  modus: AnwModus
  geofence: { an: boolean; standorte: GeoOrt[] }
  /** Nur für Leitung und Supervisor */
  fe2: Fe2Stand | null
  /** Hat der Server Koordinaten mitgeschickt (Leitung, Supervisor)? */
  mitKoordinaten: boolean
}

export const EINSTELLUNGEN_VORGABE: EdEinstellungen = {
  modus: 'selbst', geofence: { an: false, standorte: [] }, fe2: null, mitKoordinaten: false,
}

function objekt(x: unknown): Record<string, unknown> {
  let v = x
  if (typeof v === 'string') { try { v = JSON.parse(v) } catch { return {} } }
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
}
function liste(x: unknown): unknown[] {
  let v = x
  if (typeof v === 'string') { try { v = JSON.parse(v) } catch { return [] } }
  return Array.isArray(v) ? v : []
}
function koordinate(x: unknown, grenze: number): number | null {
  if (x === null || x === undefined || x === '') return null
  const n = typeof x === 'number' ? x : Number(txt(x).replace(',', '.'))
  return Number.isFinite(n) && Math.abs(n) <= grenze ? n : null
}

/**
 * Antwort des Servers lesen, gleich in welcher Form (Objekt oder Text, Felder flach oder geschachtelt). Unbekanntes
 * fällt auf die Vorgabe zurück: Modus „selbst“, Standortprüfung aus.
 */
export function einstellungenLesen(roh: unknown): EdEinstellungen {
  const o = objekt(roh)
  const quelle = Object.keys(objekt(o.einstellungen)).length ? objekt(o.einstellungen) : o
  const modus: AnwModus = txt(quelle.modus) === 'gruppenfuehrer' ? 'gruppenfuehrer' : 'selbst'
  const g = objekt(quelle.geofence)
  const roheOrte = liste(g.standorte ?? quelle.standorte)
  let mitKoordinaten = false
  const standorte: GeoOrt[] = []
  for (const r of roheOrte) {
    const s = objekt(r)
    const name = einzeilig(s.name).slice(0, GEO.NAME_MAX)
    const radius = Math.round(Number(s.radius))
    const lat = koordinate(s.lat ?? s.breite, 90)
    const lng = koordinate(s.lng ?? s.laenge, 180)
    if (lat !== null && lng !== null) mitKoordinaten = true
    standorte.push({
      name: name || 'Standort',
      radius: Number.isFinite(radius) && radius >= GEO.RADIUS_MIN && radius <= GEO.RADIUS_MAX ? radius : GEO.RADIUS_VORGABE,
      lat, lng,
    })
    if (standorte.length >= GEO.STANDORTE_MAX) break
  }
  const an = (g.an !== undefined ? wahr(g.an) : wahr(quelle.geofence_an)) && standorte.length > 0
  const f = objekt(o.fe2 ?? quelle.fe2)
  const letzte = objekt(f.letzte)
  const fe2: Fe2Stand | null = Object.keys(f).length
    ? {
      an: wahr(f.an),
      letzteAm: txt(letzte.am ?? f.letzte_am),
      letzteErgebnis: einzeilig(letzte.ergebnis ?? f.letzte_ergebnis).slice(0, 120),
    }
    : null
  return { modus, geofence: { an, standorte }, fe2, mitKoordinaten }
}

// ── Standorte im Formular ────────────────────────────────────────────────────────────────────────

/** Ein Standort im Formular (Felder als Text) */
export interface GeoForm { name: string; radius: string; lat: string; lng: string }

export function geoFormAus(o: GeoOrt): GeoForm {
  return { name: o.name, radius: String(o.radius), lat: o.lat === null ? '' : String(o.lat), lng: o.lng === null ? '' : String(o.lng) }
}

/** Koordinate aus dem Feld: Komma oder Punkt, höchstens sechs Stellen nach dem Komma (rund 10 cm). Nicht lesbar: null. */
export function koordinateAusFeld(x: string, grenze: number): number | null {
  const s = txt(x).trim().replace(',', '.')
  if (!/^-?[0-9]{1,3}(\.[0-9]+)?$/.test(s)) return null
  const n = Number(s)
  if (!Number.isFinite(n) || Math.abs(n) > grenze) return null
  return Math.round(n * 1e6) / 1e6
}

export type GeoFeld = 'name' | 'radius' | 'lat' | 'lng' | 'liste'

/**
 * Standorte prüfen, bevor sie zum Server gehen: Name 1 bis 60 Zeichen und eindeutig, Breite -90 bis 90, Länge -180 bis
 * 180, Radius ganze Meter 50 bis 5000; höchstens 10 Standorte; eingeschaltet nur mit mindestens einem Standort.
 */
export function standortePruefen(an: boolean, formen: GeoForm[]):
  { ok: true; standorte: { name: string; lat: number; lng: number; radius: number }[] } | { ok: false; index: number; feld: GeoFeld; fehler: string } {
  if (formen.length > GEO.STANDORTE_MAX) return { ok: false, index: -1, feld: 'liste', fehler: `Höchstens ${GEO.STANDORTE_MAX} Standorte.` }
  if (an && !formen.length) return { ok: false, index: -1, feld: 'liste', fehler: 'Für die Standortprüfung bitte mindestens einen Standort eintragen, etwa das Gerätehaus.' }
  const aus: { name: string; lat: number; lng: number; radius: number }[] = []
  const namen = new Set<string>()
  for (let i = 0; i < formen.length; i++) {
    const f = formen[i]
    const name = einzeilig(f.name)
    if (!name) return { ok: false, index: i, feld: 'name', fehler: 'Bitte einen Namen eintragen, etwa „Gerätehaus“.' }
    if (name.length > GEO.NAME_MAX) return { ok: false, index: i, feld: 'name', fehler: `Der Name ist zu lang (höchstens ${GEO.NAME_MAX} Zeichen).` }
    if (namen.has(name.toLowerCase())) return { ok: false, index: i, feld: 'name', fehler: 'Diesen Namen gibt es schon.' }
    namen.add(name.toLowerCase())
    const lat = koordinateAusFeld(f.lat, 90)
    if (lat === null) return { ok: false, index: i, feld: 'lat', fehler: 'Bitte die Breite als Zahl eintragen, etwa 49,3762 (oder „Aktuellen Standort übernehmen“).' }
    const lng = koordinateAusFeld(f.lng, 180)
    if (lng === null) return { ok: false, index: i, feld: 'lng', fehler: 'Bitte die Länge als Zahl eintragen, etwa 10,1784.' }
    if (lat === 0 && lng === 0) return { ok: false, index: i, feld: 'lat', fehler: 'Breite und Länge 0 liegen im Meer. Bitte den Standort prüfen.' }
    const r = txt(f.radius).trim()
    const radius = /^[0-9]{1,5}$/.test(r) ? Number(r) : NaN
    if (!(radius >= GEO.RADIUS_MIN && radius <= GEO.RADIUS_MAX)) {
      return { ok: false, index: i, feld: 'radius', fehler: `Der Radius ist ${GEO.RADIUS_MIN} bis ${GEO.RADIUS_MAX} Meter.` }
    }
    aus.push({ name, lat, lng, radius })
  }
  return { ok: true, standorte: aus }
}

// ── Standort des Geräts ──────────────────────────────────────────────────────────────────────────

export type GeoFehler = 'kein_geraet' | 'verweigert' | 'nicht_verfuegbar' | 'zeit' | 'ungenau'

/** Genauer als so viele Meter muss der Standort sein, damit die App ihn als Standort übernimmt (Einstellungen). */
export const GENAUIGKEIT_UEBERNEHMEN_M = 150

/** Verständliche Hinweise, wenn das Gerät keinen Standort liefert. */
export function geoFehlerText(code: GeoFehler): string {
  switch (code) {
    case 'kein_geraet': return 'Dieses Gerät oder dieser Browser gibt keinen Standort heraus. Bitte am Telefon eintragen oder an jemanden wenden, der Einsätze verwaltet.'
    case 'verweigert': return 'Der Standort ist für Responda nicht freigegeben. Bitte in den Einstellungen des Telefons erlauben (iPhone: Einstellungen, Datenschutz, Ortungsdienste, Safari oder Responda) und erneut versuchen.'
    case 'nicht_verfuegbar': return 'Der Standort ist gerade nicht zu bestimmen. Bitte die Ortungsdienste einschalten oder kurz ins Freie gehen und erneut versuchen.'
    case 'zeit': return 'Der Standort kam nicht rechtzeitig. Bitte erneut versuchen.'
    case 'ungenau': return `Der Standort ist zu ungenau (mehr als ${GENAUIGKEIT_UEBERNEHMEN_M} m). Bitte draußen erneut versuchen oder die Zahlen von Hand eintragen.`
  }
}

/** Code der GeolocationPositionError (1 verweigert, 2 nicht verfügbar, 3 Zeit) als GeoFehler. */
export function geoFehlerAusCode(code: unknown): GeoFehler {
  return code === 1 ? 'verweigert' : code === 3 ? 'zeit' : 'nicht_verfuegbar'
}

/** Kurztext der Standorte für Mitglieder: „Gerätehaus (300 m), Wache Süd (500 m)“. */
export function standorteText(orte: GeoOrt[]): string {
  return orte.map(o => `${o.name} (${o.radius >= 1000 ? `${String(Math.round(o.radius / 100) / 10).replace('.', ',')} km` : `${o.radius} m`})`).join(', ')
}

// ── FE2 ──────────────────────────────────────────────────────────────────────────────────────────

/** Parameter der Adresse für FE2 mit den Platzhaltern von FE2 (Plugin „URL öffnen“). */
export const FE2_PARAMETER: { name: string; platzhalter: string; text: string }[] = [
  { name: 'nummer', platzhalter: '&EXTERNE_ID&', text: 'Einsatznummer der Leitstelle' },
  { name: 'stichwort', platzhalter: '&STICHW&', text: 'Stichwort' },
  { name: 'fahrzeuge', platzhalter: '&EINSATZMITTEL_EIGENE&', text: 'Eigene Einsatzmittel (Funkrufnamen), getrennt durch Komma, Semikolon oder Zeilenumbruch' },
  { name: 'datum', platzhalter: '&D&', text: 'Datum der Alarmierung, TT.MM.JJJJ' },
  { name: 'zeit', platzhalter: '&U&', text: 'Uhrzeit der Alarmierung, HH:MM, deutsche Zeit' },
]

/** Platzhalter für den Schlüssel, solange er nicht frisch erzeugt ist (er steht nur als Hash am Server). */
export const SCHLUESSEL_PLATZHALTER = 'SCHLÜSSEL'

/**
 * Adresse zum Eintragen in FE2: Server, Route mit Schlüssel (oder Platzhalter) und die Parameter mit den Platzhaltern
 * von FE2. Nie eine Adresse des Einsatzorts in der Adresse (sie landete in Logs).
 */
export function fe2Url(basis: string, schluessel?: string): string {
  const b = txt(basis).trim().replace(/\/+$/, '')
  const s = txt(schluessel).trim()
  const teil = /^[A-Za-z0-9_-]{8,128}$/.test(s) ? s : SCHLUESSEL_PLATZHALTER
  const q = FE2_PARAMETER.map(p => `${p.name}=${p.platzhalter}`).join('&')
  return `${b}/api/responda/alarm/${teil}?${q}`
}

/**
 * Codes, die der Server als Ergebnis der letzten Meldung von FE2 speichert (routeAlarm in pb_hooks/einsatzdoku-server.js:
 * Ergebnis von alarmVerarbeiten, alarmLesen und alarmPlan, dazu bremse und fehler), mit dem Text zum Lesen.
 */
export const FE2_ERGEBNISSE: Record<string, string> = {
  neu: 'Einsatz angelegt',
  ergaenzt: 'Einsatz ergänzt',
  unveraendert: 'Schon bekannt, nichts geändert',
  leer: 'Ohne Nummer, Stichwort und Fahrzeuge (Platzhalter nicht ersetzt?)',
  zu_alt: 'Älter als 30 Tage, nicht übernommen',
  zeit: 'Alarmzeit nicht lesbar',
  herkunft: 'Fehler beim Anlegen',
  nicht_eingerichtet: 'Einsätze am Server nicht eingerichtet',
  bremse: 'Zu viele Meldungen in kurzer Zeit, gebremst; fehlende Einsätze bitte von Hand nachtragen',
  fehler: 'Fehler beim Anlegen',
}

/** Ergebnis der letzten Meldung von FE2 zum Lesen (der Server liefert einen kurzen Code, nie Inhalte). */
export function fe2ErgebnisText(code: string): string {
  const c = txt(code).trim()
  // Kam die Meldung per GET mit einer Adresse, hat der Server sie nicht übernommen (sie stünde sonst im Log)
  const ignoriert = c.endsWith('_adresse_ignoriert')
  const grund = ignoriert ? c.slice(0, -'_adresse_ignoriert'.length) : c
  const t = Object.prototype.hasOwnProperty.call(FE2_ERGEBNISSE, grund) ? FE2_ERGEBNISSE[grund] : (grund || '–')
  return ignoriert ? `${t}; Adresse in der Adresszeile nicht übernommen, bitte in FE2 POST nutzen` : t
}

/** Einstellen dürfen nur Leitung (role admin) und Supervisor (der Server prüft dasselbe). */
export function darfEinstellen(user: Partial<User> | null | undefined): boolean {
  return !!user && user.disabled !== true && (user.supervisor === true || user.role === 'admin')
}
