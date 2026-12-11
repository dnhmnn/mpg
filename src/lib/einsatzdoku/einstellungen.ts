// Einstellungen der Einsatzdokumentation je Organisation am Server (Owner, 10.12.2026), Sammlung
// einsatz_einstellungen (alle API-Regeln gesperrt, nur über die Routen des Hooks):
// - modus: wer die Anwesenheit einträgt, jede Person selbst („selbst“) oder der Führer eines Fahrzeugs die Besatzung
//   („gruppenfuehrer“).
// - Standortprüfung beim eigenen Eintrag (geofence_an, standorte: Name, Breite, Länge, Radius 50 bis 5000 m). Der
//   Server rechnet die Entfernung; gespeichert wird nie die Position, nur „im Bereich“ und der Name des Standorts.
//   Ehrlich: Das Gerät meldet seinen Standort selbst. Das ist eine Hürde, kein Beweis.
// - FE2-Anbindung: nur der Hash des Schlüssels (fe2_hash), an/aus, Zeitpunkt und Ergebnis der letzten Meldung.
// Mitglieder bekommen die Standorte ohne Koordinaten; einstellen dürfen nur Leitung und Supervisor.
//
// Zwilling: einstellungenAusDatensatz, einstellungenFuerAnsicht, einstellungenPruefen, entfernungM und
// geofencePruefen in pb_hooks/einsatzdoku-regeln.js. Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.
// Die Seite liest die Antwort der Route mit src/pages/einsaetze/einstellung.ts.

import { einzeilig, hat, txt, wahr, zahl } from './text'
import { GRENZEN, LAENGEN, MODI, type AnwModus, type Setzen } from './typen'
import { pbZeit, zeitMs } from './zeit'

export interface GeoStandort { name: string; lat: number; lng: number; radius: number }

/** Einstellungen, wie der Server sie aus dem Datensatz liest (ohne den Hash des Schlüssels). */
export interface EdEinstellungenServer {
  modus: AnwModus
  geofence: { an: boolean; standorte: GeoStandort[] }
  fe2: { an: boolean; erzeugt_am: string; letzte_am: string; letzte_ergebnis: string }
}

/** Antwort der Route GET /api/responda/einsatzdoku/einstellungen */
export interface EdEinstellungenAnsicht {
  modus: AnwModus
  geofence: { an: boolean; standorte: { name: string; radius: number; lat?: number; lng?: number }[] }
  fe2: { an: boolean; erzeugt_am: string; letzte: { am: string; ergebnis: string } } | null
  darf_einstellen: boolean
}

const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })
type Werte = Record<string, unknown>
const objekt = (x: unknown): Werte => (x && typeof x === 'object' ? x as Werte : {})

function listeRoh(x: unknown): unknown[] | null {
  let v = x
  if (typeof v === 'string') {
    if (!v.trim()) return []
    try { v = JSON.parse(v) } catch { return null }
  }
  if (v === null || v === undefined) return []
  return Array.isArray(v) ? v : null
}

/** Zahl als Koordinate (Zahl oder Text mit Punkt oder Komma) in den Grenzen; sonst null. Leer ist keine Koordinate. */
function koordinate(x: unknown, grenze: number): number | null {
  if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null
  const n = typeof x === 'number' ? x : zahl(x)
  return Number.isFinite(n) && Math.abs(n) <= grenze ? n : null
}

/**
 * Einstellungen aus dem Datensatz (einsatz_einstellungen) oder der Vorgabe (kein Datensatz: Modus „selbst“,
 * Standortprüfung aus, FE2 aus). Ungültige Standorte fallen weg; die Prüfung ist nur mit Standort an. Der Hash des
 * FE2-Schlüssels kommt nie heraus, nur ob der Eingang an ist.
 */
export function einstellungenAusDatensatz(rec: unknown): EdEinstellungenServer {
  const r = objekt(rec)
  const modus = ((MODI as string[]).indexOf(txt(r.modus)) >= 0 ? txt(r.modus) : 'selbst') as AnwModus
  const roh = listeRoh(r.standorte) || []
  const standorte: GeoStandort[] = []
  for (let i = 0; i < roh.length && standorte.length < GRENZEN.GEO_STANDORTE_MAX; i++) {
    const x = roh[i] as Werte | null
    if (!x || typeof x !== 'object' || Array.isArray(x)) continue
    const name = einzeilig(x.name).slice(0, LAENGEN.GEO_NAME).trim()
    const lat = koordinate(x.lat, 90)
    const lng = koordinate(x.lng, 180)
    const radius = zahl(x.radius)
    if (!name || lat === null || lng === null) continue
    if (!(Number.isInteger(radius) && radius >= GRENZEN.GEO_RADIUS_MIN && radius <= GRENZEN.GEO_RADIUS_MAX)) continue
    standorte.push({ name, lat, lng, radius })
  }
  const letzte = zeitMs(r.fe2_letzte_am)
  const erzeugt = zeitMs(r.fe2_erzeugt_am)
  return {
    modus,
    geofence: { an: wahr(r.geofence_an) && standorte.length > 0, standorte },
    fe2: {
      an: wahr(r.fe2_an) && /^[0-9a-f]{64}$/.test(txt(r.fe2_hash)),
      erzeugt_am: erzeugt === null ? '' : pbZeit(erzeugt),
      letzte_am: letzte === null ? '' : pbZeit(letzte),
      letzte_ergebnis: einzeilig(r.fe2_letzte_ergebnis).slice(0, 60).trim(),
    },
  }
}

/**
 * Antwort der Route GET /api/responda/einsatzdoku/einstellungen: Mitglieder bekommen die Standorte ohne Koordinaten
 * (Name und Radius) und nichts über FE2; Leitung und Supervisor (voll) alles außer dem Schlüssel.
 */
export function einstellungenFuerAnsicht(einst: unknown, voll: boolean): EdEinstellungenAnsicht {
  const e = objekt(einst)
  const g = objekt(e.geofence)
  const f = objekt(e.fe2)
  const roh = Array.isArray(g.standorte) ? g.standorte : []
  const standorte: EdEinstellungenAnsicht['geofence']['standorte'] = []
  for (let i = 0; i < roh.length; i++) {
    const s = objekt(roh[i])
    standorte.push(voll === true ? { name: txt(s.name), radius: zahl(s.radius), lat: zahl(s.lat), lng: zahl(s.lng) } : { name: txt(s.name), radius: zahl(s.radius) })
  }
  const l = objekt(f)
  return {
    modus: ((MODI as string[]).indexOf(txt(e.modus)) >= 0 ? txt(e.modus) : 'selbst') as AnwModus,
    geofence: { an: wahr(g.an) && standorte.length > 0, standorte },
    fe2: voll === true ? { an: wahr(l.an), erzeugt_am: txt(l.erzeugt_am), letzte: { am: txt(l.letzte_am), ergebnis: txt(l.letzte_ergebnis) } } : null,
    darf_einstellen: voll === true,
  }
}

/**
 * Einstellungen speichern (Leitung, Supervisor): alt = einstellungenAusDatensatz, eingabe = { modus?, geofence?:
 * { an?, standorte? } }; nicht Gesendetes bleibt. Standorte: Name 1 bis 60 Zeichen, eindeutig (ohne Rücksicht auf
 * Groß/Klein), Breite −90 bis 90, Länge −180 bis 180 (nicht beide 0), Radius ganze Meter 50 bis 5000 (leer: 300),
 * höchstens 10; eingeschaltet nur mit mindestens einem Standort. Koordinaten auf sechs Stellen (rund 10 cm).
 */
export function einstellungenPruefen(alt: unknown, eingabe: unknown): Setzen<{ modus: AnwModus; geofence_an: boolean; standorte: GeoStandort[] }> {
  const e = objekt(eingabe)
  const a = objekt(alt)
  const ag = objekt(a.geofence)
  const modus = hat(e, 'modus') ? txt(e.modus) : ((MODI as string[]).indexOf(txt(a.modus)) >= 0 ? txt(a.modus) : 'selbst')
  if ((MODI as string[]).indexOf(modus) < 0) return nein('modus', 'Bitte wählen, wer die Anwesenheit einträgt.')
  if (hat(e, 'geofence') && (!e.geofence || typeof e.geofence !== 'object' || Array.isArray(e.geofence))) return nein('geofence', 'Die Standortprüfung ist nicht lesbar.')
  const g = hat(e, 'geofence') ? e.geofence as Werte : {}
  const an = hat(g, 'an') ? wahr(g.an) : wahr(ag.an)
  const roh = hat(g, 'standorte') ? listeRoh(g.standorte) : (Array.isArray(ag.standorte) ? ag.standorte : [])
  if (roh === null) return nein('standorte', 'Die Standorte sind keine Liste.')
  if (roh.length > GRENZEN.GEO_STANDORTE_MAX) return nein('standorte', `Höchstens ${GRENZEN.GEO_STANDORTE_MAX} Standorte.`)
  const standorte: GeoStandort[] = []
  const namen: string[] = []
  for (let i = 0; i < roh.length; i++) {
    const x = roh[i] as Werte | null
    if (!x || typeof x !== 'object' || Array.isArray(x)) return nein('standort', 'Ein Standort ist nicht lesbar.')
    const name = einzeilig(x.name)
    if (!name) return nein('standort_name', 'Bitte jedem Standort einen Namen geben, etwa „Gerätehaus“.')
    if (name.length > LAENGEN.GEO_NAME) return nein('standort_name', `Der Name eines Standorts ist zu lang (höchstens ${LAENGEN.GEO_NAME} Zeichen).`)
    if (namen.indexOf(name.toLowerCase()) >= 0) return nein('standort_name', 'Zwei Standorte haben denselben Namen.')
    namen.push(name.toLowerCase())
    const lat = koordinate(x.lat, 90)
    const lng = koordinate(x.lng, 180)
    if (lat === null) return nein('standort_lat', 'Die Breite eines Standorts ist keine Zahl von −90 bis 90.')
    if (lng === null) return nein('standort_lng', 'Die Länge eines Standorts ist keine Zahl von −180 bis 180.')
    if (lat === 0 && lng === 0) return nein('standort_lat', 'Breite und Länge 0 liegen im Meer. Bitte den Standort prüfen.')
    const r0 = x.radius === undefined || x.radius === null || txt(x.radius).trim() === '' ? GRENZEN.GEO_RADIUS_VORGABE : zahl(x.radius)
    if (!(Number.isInteger(r0) && r0 >= GRENZEN.GEO_RADIUS_MIN && r0 <= GRENZEN.GEO_RADIUS_MAX)) {
      return nein('standort_radius', `Der Radius ist eine ganze Zahl von ${GRENZEN.GEO_RADIUS_MIN} bis ${GRENZEN.GEO_RADIUS_MAX} Metern.`)
    }
    standorte.push({ name, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, radius: r0 })
  }
  if (an && !standorte.length) return nein('standorte', 'Für die Standortprüfung bitte mindestens einen Standort eintragen, etwa das Gerätehaus.')
  return { ok: true, setzen: { modus: modus as AnwModus, geofence_an: an, standorte } }
}

/** Entfernung zweier Punkte in Metern (Haversine, mittlerer Erdradius), auf 0,1 m. */
export function entfernungM(a: unknown, b: unknown): number {
  const x = objekt(a)
  const y = objekt(b)
  const rad = Math.PI / 180
  const f1 = zahl(x.lat) * rad
  const f2 = zahl(y.lat) * rad
  const df = (zahl(y.lat) - zahl(x.lat)) * rad
  const dl = (zahl(y.lng) - zahl(x.lng)) * rad
  const h = Math.sin(df / 2) * Math.sin(df / 2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2)
  const d = 2 * 6371008.8 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)))
  return Math.round(d * 10) / 10
}

const TEXT_STANDORT_FEHLT = 'In deiner Organisation trägt man sich nur am Standort ein (etwa im Gerätehaus). Dafür braucht Responda einmal den Standort deines Geräts. Bitte die Standortfreigabe erlauben und erneut versuchen.'

/**
 * Standortprüfung beim eigenen Eintrag (Owner 10.12.2026): einst = einstellungenAusDatensatz, standort = { lat, lng,
 * genauigkeit } vom Gerät (aus dem Body, auch als JSON-Text). Aus: { ok, im_bereich: false, standort: '' }. An: im
 * Bereich, wenn die Entfernung zu einem Standort höchstens Radius plus Genauigkeit ist (Genauigkeit höchstens 100 m;
 * fehlt sie, zählt 0); dann der Name des nächsten Standorts. Die Position selbst gibt die Prüfung nie zurück. Das
 * Gerät meldet seinen Standort selbst: eine Hürde, kein Beweis.
 */
export function geofencePruefen(einst: unknown, standort: unknown):
  { ok: true; im_bereich: boolean; standort: string } | { ok: false; grund: string; fehler: string } {
  const g = objekt(objekt(einst).geofence)
  const orte = Array.isArray(g.standorte) ? g.standorte : []
  if (!wahr(g.an) || !orte.length) return { ok: true, im_bereich: false, standort: '' }
  let s = standort
  if (typeof s === 'string') {
    try { s = JSON.parse(s) } catch { s = null }
  }
  if (!s || typeof s !== 'object' || Array.isArray(s)) return nein('standort_fehlt', TEXT_STANDORT_FEHLT)
  const so = s as Werte
  const lat = koordinate(so.lat, 90)
  const lng = koordinate(so.lng, 180)
  if (lat === null || lng === null || (lat === 0 && lng === 0)) return nein('standort_fehlt', TEXT_STANDORT_FEHLT)
  let gen = so.genauigkeit === undefined || so.genauigkeit === null || so.genauigkeit === '' ? 0 : zahl(so.genauigkeit)
  if (!Number.isFinite(gen) || gen < 0) gen = 0
  const zugabe = Math.min(gen, GRENZEN.GEO_GENAUIGKEIT_MAX)
  let bester: Werte | null = null
  let besterAbstand = Infinity
  let knapp = false
  for (let i = 0; i < orte.length; i++) {
    const o = objekt(orte[i])
    const d = entfernungM({ lat, lng }, o)
    const r = zahl(o.radius)
    if (d <= r + zugabe) {
      if (d - r < besterAbstand) { bester = o; besterAbstand = d - r }
    } else if (gen > GRENZEN.GEO_GENAUIGKEIT_MAX && d <= r + gen) {
      knapp = true
    }
  }
  if (bester) return { ok: true, im_bereich: true, standort: einzeilig(bester.name).slice(0, LAENGEN.GEO_NAME).trim() }
  if (knapp) return nein('standort_ungenau', 'Der Standort deines Geräts ist zu ungenau. Bitte die genaue Ortung einschalten oder kurz ins Freie gehen und erneut versuchen.')
  return nein('standort_aussen', 'Du bist nicht am Standort deiner Organisation. Selbst eintragen geht in deiner Organisation nur dort (etwa im Gerätehaus). Bitte dort erneut versuchen oder an jemanden wenden, der Einsätze verwaltet.')
}
