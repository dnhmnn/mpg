// Daten der App Einsätze (Einsatzdokumentation, Owner 05.12.2026).
// - Führung (Leitung, „Einsätze verwalten“, Supervisor): alle Einsätze der Organisation, offene Einsatzzeiten
//   („Zu prüfen“), der Einsatzort aus den Berichten (nur für die Suche).
// - Einsatzkraft (Grundrecht dashboard): Einsätze nur über die Route GET /api/responda/einsatzdoku/einsaetze
//   (Nummer, Stichwort, Beginn, Ende, Status; nie Adresse oder Bericht), dazu die eigenen Einträge.
// - Alle mit Zugang: die Fahrzeuge der Organisation (für „Ich war dabei“).
// Fehlt eine Sammlung am Server oder ist sie noch gesperrt (Regeln nicht gesetzt), steht ein ruhiger Hinweis
// „noch nicht eingerichtet“ statt eines Fehlers. Geschrieben wird einzeln (keine Sammelbuchung: PocketBase
// 0.23.4 ersetzt dort die deutschen Meldungen des Hooks), mit Kennung vom Gerät: erneut senden legt nichts doppelt an.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { pb } from '../../lib/pocketbase'
import { appFrei } from '../../lib/freigabe'
import { pbFehlerText } from '../../lib/pbFehler'
import { pbOptionen, pbSchreiber, schreibeZusammen, SchreibFehler, type Anfrage, type Server } from '../../lib/mpg/schreiben'
import { einsatzKurz } from '../../lib/einsatzdoku/einsatz'
import { planeEintrag, type EintragWerte } from '../../lib/einsatzdoku/anwesenheit'
import { fahrzeugListe } from '../../lib/einsatzdoku/fahrzeuge'
import { wirksameFahrten, type WirksameFahrt } from '../../lib/einsatzdoku/kilometer'
import type { EdRechte } from '../../lib/einsatzdoku/rechte'
import type { EdAnwesenheit, EdBericht, EdEinsatz, EdEinsatzKurz, EdFahrt, EdFahrzeug, VerlaufEintrag } from '../../lib/einsatzdoku/typen'
import type { User } from '../../types'
import { san } from '../sanitaet/api'
import type { MeineZeit } from '../sanitaet/nachbereitung'
import type { Einsatz } from './logik'
import { berichtSuchtext, istProbe, kurzAlsEinsatz, kurzAusEintrag } from './rechnung'
import { EINSTELLUNGEN_VORGABE, einstellungenLesen, geoFehlerAusCode, type AnwModus, type EdEinstellungen, type GeoFehler } from './einstellung'

// ── Namen der Routen und Felder des Servers (Paket vom 10.12.2026) an einer Stelle ──────────────────
// Gruppenführer-Modus, Standortprüfung, FE2-Eingang und Probealarm. Ändert der Server einen Namen, nur hier anpassen.
export const ED_API = {
  /** GET: Einstellungen der eigenen Organisation (Mitglieder ohne Koordinaten); POST: speichern (Leitung, Supervisor) */
  einstellungen: '/api/responda/einsatzdoku/einstellungen',
  /** POST { aktion: 'erzeugen' | 'aus' }: FE2-Schlüssel erzeugen oder erneuern (Klartext nur in dieser Antwort), abschalten */
  fe2Schluessel: '/api/responda/alarm/schluessel',
  /** Eingang für FE2 (GET und POST), hier nur zum Anzeigen der Adresse */
  fe2Eingang: '/api/responda/alarm/',
  /** Feld im Body beim eigenen Eintrag „Ich war dabei“: Standort des Geräts { lat, lng, genauigkeit } (nie gespeichert) */
  standortFeld: 'geo',
  /** Feld mit der Kennung der Organisation, wenn der Supervisor für eine andere Organisation einstellt */
  orgFeld: 'organization_id',
  /**
   * Feld im Body „Besatzung eintragen“ (Modus „gruppenfuehrer“): Der Führer eines Fahrzeugs trägt eine andere Person auf
   * SEINEM Fahrzeug ein; der Server prüft das und setzt Quelle „gruppenfuehrer“ und „bestätigt“.
   */
  besatzungFeld: 'besatzung',
} as const

/**
 * Besatzung eintragen (Gruppenführer-Modus): ein neuer Eintrag für eine andere Person, gleich bestätigt (der Server
 * setzt Status, Quelle und Vermerk selbst und prüft, dass der Absender dieses Fahrzeug bei diesem Einsatz führt).
 */
export function planeBesatzung(o: { id: string; organization_id: string; einsatz_id: string; werte: Partial<EintragWerte> }): Anfrage[] {
  const [a] = planeEintrag({ id: o.id, neu: true, organization_id: o.organization_id, einsatz_id: o.einsatz_id, werte: o.werte, status: 'bestaetigt' })
  return [{ ...a, body: { ...a.body, [ED_API.besatzungFeld]: true } }]
}

export type Ausgang = 'ok' | 'unklar' | 'fehler' | 'belegt'
export type Stand = 'laedt' | 'ok' | 'fehlt' | 'fehler'

/** Fehlt die Sammlung (404) oder ist sie noch gesperrt (403: Regeln noch nicht gesetzt)? */
export function nichtEingerichtet(e: unknown): boolean {
  const s = (e as { status?: number } | null)?.status
  return s === 404 || s === 403
}

function jsonVon(x: unknown): unknown {
  if (typeof x !== 'string') return x
  try { return JSON.parse(x) } catch { return null }
}

/** JSON-Felder kommen je nach Server als Text: immer als Objekt bzw. Liste lesen. */
export function eintragLesen(e: EdAnwesenheit): EdAnwesenheit {
  const angabe = jsonVon(e.angabe)
  const verlauf = jsonVon(e.verlauf)
  return {
    ...e,
    atemschutz: e.atemschutz === true,
    atemschutz_minuten: Number(e.atemschutz_minuten) || 0,
    fahrzeug_id: e.fahrzeug_id || '',
    ohne_fahrzeug: e.ohne_fahrzeug || '',
    angabe: angabe && typeof angabe === 'object' && !Array.isArray(angabe) ? angabe as EdAnwesenheit['angabe'] : null,
    verlauf: Array.isArray(verlauf) ? (verlauf as VerlaufEintrag[]).filter(v => !!v && typeof v === 'object') : [],
  }
}

export interface Mitglied { id: string; name: string }

/**
 * Text einer Ablehnung: Der Hook antwortet auch bei 403 mit einem deutschen Satz (etwa „Du bist nicht in der Nähe eines
 * Standorts …“); pbFehlerText setzt für 403 einen allgemeinen Satz. Hier gilt der Satz des Hooks, wenn es einer ist.
 */
export function ablehnungText(e: unknown): string {
  const u = (e instanceof SchreibFehler ? e.ursache : e) as { status?: number; response?: { message?: string } } | null
  const satz = (u?.response?.message || '').trim()
  if (satz && (u?.status === 403 || u?.status === 400) && !/^(The |Only |You |Failed |Something |Missing |Not |Invalid |Bad )/i.test(satz)) return satz
  return e instanceof SchreibFehler ? e.message : pbFehlerText(e)
}

// ── Einstellungen, FE2-Schlüssel ─────────────────────────────────────────────────────────────────

/** Einstellungen laden; orgId nur für den Supervisor (andere Organisation). 'fehlt': Route am Server noch nicht da. */
export async function einstellungenLaden(orgId?: string): Promise<{ stand: 'ok'; e: EdEinstellungen } | { stand: 'fehlt' | 'fehler' }> {
  try {
    const a = await pb.send(ED_API.einstellungen, { method: 'GET', query: orgId ? { [ED_API.orgFeld]: orgId } : {}, ...pbOptionen() })
    return { stand: 'ok', e: einstellungenLesen(a) }
  } catch (e) {
    const s = (e as { status?: number } | null)?.status
    return { stand: s === 404 ? 'fehlt' : 'fehler' }
  }
}

/** Einstellungen speichern (Leitung, Supervisor). Wirft bei Ablehnung; der Text kommt über ablehnungText. */
export async function einstellungenSpeichern(o: {
  orgId?: string; modus: AnwModus; geofence: { an: boolean; standorte: { name: string; lat: number; lng: number; radius: number }[] }
}): Promise<EdEinstellungen> {
  const body: Record<string, unknown> = { modus: o.modus, geofence: o.geofence }
  if (o.orgId) body[ED_API.orgFeld] = o.orgId
  const a = await pb.send(ED_API.einstellungen, { method: 'POST', body, ...pbOptionen() })
  return einstellungenLesen(a)
}

/** FE2-Schlüssel erzeugen oder erneuern (der Klartext steht nur in dieser Antwort) oder den Eingang abschalten. */
export async function fe2SchluesselSetzen(aktion: 'erzeugen' | 'aus', orgId?: string): Promise<{ schluessel: string; an: boolean }> {
  const body: Record<string, unknown> = { aktion }
  if (orgId) body[ED_API.orgFeld] = orgId
  const a = await pb.send<{ schluessel?: unknown; an?: unknown }>(ED_API.fe2Schluessel, { method: 'POST', body, ...pbOptionen() })
  const schluessel = typeof a?.schluessel === 'string' ? a.schluessel : ''
  return { schluessel, an: aktion === 'erzeugen' ? (a?.an === undefined ? !!schluessel : a.an === true) : false }
}

// ── Standort des Geräts (Standortprüfung beim eigenen Eintrag) ───────────────────────────────────

export interface GeraeteStandort { lat: number; lng: number; genauigkeit: number }

/**
 * Den Standort des Geräts einmal abfragen (genau, höchstens 20 Sekunden, ein Wert bis 30 Sekunden alt gilt). Nie
 * gespeichert, nie gemerkt: Er geht nur im Body des Eintrags an den Server, der die Entfernung prüft.
 */
export function geraeteStandort(): Promise<{ ok: true; pos: GeraeteStandort } | { ok: false; fehler: GeoFehler }> {
  return new Promise(res => {
    const g = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
    if (!g || typeof g.getCurrentPosition !== 'function') { res({ ok: false, fehler: 'kein_geraet' }); return }
    let fertig = false
    const ende = (x: { ok: true; pos: GeraeteStandort } | { ok: false; fehler: GeoFehler }) => { if (!fertig) { fertig = true; res(x) } }
    // Manche Browser rufen bei verweigerter Abfrage gar nichts auf: nach 25 Sekunden selbst aufgeben
    const uhr = window.setTimeout(() => ende({ ok: false, fehler: 'zeit' }), 25_000)
    try {
      g.getCurrentPosition(
        p => {
          window.clearTimeout(uhr)
          const lat = Number(p.coords.latitude), lng = Number(p.coords.longitude), acc = Number(p.coords.accuracy)
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) ende({ ok: false, fehler: 'nicht_verfuegbar' })
          else ende({ ok: true, pos: { lat, lng, genauigkeit: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : 9999 } })
        },
        err => { window.clearTimeout(uhr); ende({ ok: false, fehler: geoFehlerAusCode(err && err.code) }) },
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
      )
    } catch {
      window.clearTimeout(uhr)
      ende({ ok: false, fehler: 'kein_geraet' })
    }
  })
}

/** Den Standort des Geräts an die (erste) Anfrage hängen; die Position wird am Server nie gespeichert. */
export function mitStandort(plan: Anfrage[], pos: GeraeteStandort | null): Anfrage[] {
  if (!pos || !plan.length) return plan
  const [erste, ...rest] = plan
  return [{ ...erste, body: { ...erste.body, [ED_API.standortFeld]: { lat: pos.lat, lng: pos.lng, genauigkeit: pos.genauigkeit } } }, ...rest]
}

// ── Gruppenführer: die von ihm eingetragene Besatzung ────────────────────────────────────────────

/**
 * Einträge, die jemand für andere an diesem Einsatz gemacht hat (Gruppenführer-Modus). Was die Regel nicht freigibt,
 * fehlt einfach in der Liste (PocketBase filtert Listen still).
 */
export async function besatzungVon(org: string, einsatzId: string, uid: string): Promise<EdAnwesenheit[]> {
  const l = await pb.collection('einsatz_anwesenheit').getFullList<EdAnwesenheit>({
    filter: pb.filter('organization_id = {:o} && einsatz_id = {:e} && quelle = "gruppenfuehrer" && eingetragen_von = {:u} && user_id != {:u}', { o: org, e: einsatzId, u: uid }),
    sort: 'von', batch: 500, ...pbOptionen(),
  })
  return l.map(eintragLesen)
}

// ── Ein Einsatz (Führung) ───────────────────────────────────────────────────────────────────────

/** Alle Einsatzzeiten eines Einsatzes (die Regel lässt sie nur die Führung lesen; sonst nur die eigenen). */
export async function eintraegeDesEinsatzes(org: string, einsatzId: string): Promise<EdAnwesenheit[]> {
  const l = await pb.collection('einsatz_anwesenheit').getFullList<EdAnwesenheit>({
    filter: pb.filter('organization_id = {:o} && einsatz_id = {:e}', { o: org, e: einsatzId }), sort: 'von', batch: 500, ...pbOptionen(),
  })
  return l.map(eintragLesen)
}

/** Der Bericht eines Einsatzes oder null (einer je Einsatz). */
export async function berichtZum(org: string, einsatzId: string): Promise<EdBericht | null> {
  const l = await pb.collection('einsatz_berichte').getList<EdBericht>(1, 1, { filter: pb.filter('organization_id = {:o} && einsatz_id = {:e}', { o: org, e: einsatzId }), ...pbOptionen() })
  return l.items[0] ?? null
}

/**
 * Die wirksamen Fahrten eines Einsatzes: Fahrten mit dieser einsatz_id samt ihren Korrekturen (Kette über
 * korrektur_von, höchstens vier Stufen nachgeladen), dann wirksameFahrten; übrig bleibt, was auf den Einsatz zeigt.
 */
export async function fahrtenZum(org: string, einsatzId: string): Promise<WirksameFahrt[]> {
  const alle = new Map<string, EdFahrt>()
  let neu = await pb.collection('fahrten').getFullList<EdFahrt>({ filter: pb.filter('organization_id = {:o} && einsatz_id = {:e}', { o: org, e: einsatzId }), batch: 500, ...pbOptionen() })
  for (let stufe = 0; stufe < 4 && neu.length; stufe++) {
    const ids = neu.filter(f => !alle.has(f.id)).map(f => f.id)
    for (const f of neu) alle.set(f.id, f)
    if (!ids.length) break
    const teile: EdFahrt[] = []
    for (let i = 0; i < ids.length; i += 40) {
      const filter = ids.slice(i, i + 40).map((_, j) => `korrektur_von = {:k${j}}`).join(' || ')
      const werte = Object.fromEntries(ids.slice(i, i + 40).map((id, j) => [`k${j}`, id]))
      teile.push(...await pb.collection('fahrten').getFullList<EdFahrt>({ filter: pb.filter(`organization_id = {:o} && (${filter})`, { o: org, ...werte }), batch: 500, ...pbOptionen() }))
    }
    neu = teile.filter(f => !alle.has(f.id))
  }
  return wirksameFahrten([...alle.values()]).fahrten.filter(f => f.einsatz_id === einsatzId)
}

export function useEinsatzDaten(user: User | null, r: EdRechte) {
  const org = user?.organization_id || ''
  const uid = user?.id || ''
  const fuehrung = r.fuehrung
  const zugang = r.zugang || r.fuehrung

  const [einsaetze, setEinsaetze] = useState<Einsatz[]>([])
  const [einsaetzeLaedt, setEinsaetzeLaedt] = useState(true)
  const [offene, setOffene] = useState<EdAnwesenheit[]>([])
  const [eigene, setEigene] = useState<EdAnwesenheit[]>([])
  const [anwesenheit, setAnwesenheit] = useState<Stand>('laedt')
  const [route, setRoute] = useState<EdEinsatzKurz[]>([])
  const [routeStand, setRouteStand] = useState<Stand>('laedt')
  const [fahrzeugeAlle, setFahrzeugeAlle] = useState<EdFahrzeug[]>([])
  const [fahrzeugeStand, setFahrzeugeStand] = useState<Stand>('laedt')
  const [orte, setOrte] = useState<Record<string, string>>({})
  const [berichte, setBerichte] = useState<Stand>('laedt')
  const [mitglieder, setMitglieder] = useState<Mitglied[] | null>(null)
  /** Zählt Änderungen an Einsatzzeiten (Echtzeit, eigenes Speichern): Seiten mit eigenen Daten laden dann neu */
  const [version, setVersion] = useState(0)
  /** Einstellungen der Organisation (wer trägt ein, Standortprüfung); bis zur Antwort und ohne Route die Vorgabe */
  const [einstellungen, setEinstellungen] = useState<EdEinstellungen>(EINSTELLUNGEN_VORGABE)
  const [einstellungenStand, setEinstellungenStand] = useState<Stand>('laedt')

  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean } | null>(null)
  const zeit = useRef(0)
  const melden = useCallback((text: string, fehler = false) => {
    setMeldung({ text, fehler })
    window.clearTimeout(zeit.current)
    zeit.current = window.setTimeout(() => setMeldung(null), fehler ? 6000 : 3500)
  }, [])

  const ladeEinsaetze = useCallback(async () => {
    if (!org || !fuehrung) { setEinsaetzeLaedt(false); return }
    try {
      const l = await pb.collection('einsaetze').getFullList<Einsatz>({ filter: pb.filter('organization_id = {:o}', { o: org }), sort: '-datum', requestKey: null })
      setEinsaetze(l)
    } catch { /* Liste bleibt, wie sie war */ }
    finally { setEinsaetzeLaedt(false) }
  }, [org, fuehrung])

  // Nur die zuletzt gestartete Anfrage zählt: Eine spät ankommende ältere Antwort überschreibt nie einen neueren Stand
  const anwNr = useRef(0)
  const ladeAnwesenheit = useCallback(async () => {
    if (!org || !uid || !zugang) { setAnwesenheit('ok'); return }
    const nr = ++anwNr.current
    try {
      const [eig, off] = await Promise.all([
        pb.collection('einsatz_anwesenheit').getFullList<EdAnwesenheit>({ filter: pb.filter('organization_id = {:o} && user_id = {:u}', { o: org, u: uid }), sort: '-von', batch: 500, ...pbOptionen() }),
        fuehrung
          ? pb.collection('einsatz_anwesenheit').getFullList<EdAnwesenheit>({ filter: pb.filter('organization_id = {:o} && status = "offen"', { o: org }), sort: '-von', batch: 500, ...pbOptionen() })
          : Promise.resolve([] as EdAnwesenheit[]),
      ])
      if (nr !== anwNr.current) return
      setEigene(eig.map(eintragLesen))
      setOffene(off.map(eintragLesen))
      setAnwesenheit('ok')
    } catch (e) {
      if (nr !== anwNr.current) return
      setAnwesenheit(nichtEingerichtet(e) ? 'fehlt' : 'fehler')
    }
  }, [org, uid, zugang, fuehrung])

  const ladeRoute = useCallback(async () => {
    // Die Führung liest einsaetze selbst; die Route ist für Einsatzkräfte
    if (!org || fuehrung || !zugang) { setRouteStand('ok'); return }
    try {
      const a = await pb.send<{ einsaetze?: EdEinsatzKurz[] }>('/api/responda/einsatzdoku/einsaetze', { method: 'GET', query: { tage: 90 }, ...pbOptionen() })
      setRoute(Array.isArray(a?.einsaetze) ? a.einsaetze.filter(x => x && typeof x.id === 'string') : [])
      setRouteStand('ok')
    } catch (e) {
      setRouteStand((e as { status?: number })?.status === 404 ? 'fehlt' : 'fehler')
    }
  }, [org, fuehrung, zugang])

  const ladeFahrzeuge = useCallback(async () => {
    if (!org || !zugang) { setFahrzeugeStand('ok'); return }
    try {
      const l = await pb.collection('fahrzeuge').getFullList<EdFahrzeug>({ filter: pb.filter('organization_id = {:o}', { o: org }), sort: 'reihenfolge,name', ...pbOptionen() })
      setFahrzeugeAlle(l)
      setFahrzeugeStand('ok')
    } catch (e) {
      setFahrzeugeStand(nichtEingerichtet(e) ? 'fehlt' : 'fehler')
    }
  }, [org, zugang])

  const ladeOrte = useCallback(async () => {
    if (!org || !fuehrung) { setBerichte('ok'); return }
    try {
      const l = await pb.collection('einsatz_berichte').getFullList<EdBericht>({
        filter: pb.filter('organization_id = {:o}', { o: org }), fields: 'id,einsatz_id,strasse,hausnummer,plz,ort,ortsteil,objekt,ort_zusatz,adresse_alt', batch: 500, ...pbOptionen(),
      })
      const m: Record<string, string> = {}
      for (const b of l) if (b.einsatz_id) m[b.einsatz_id] = berichtSuchtext(b)
      setOrte(m)
      setBerichte('ok')
    } catch (e) {
      setBerichte(nichtEingerichtet(e) ? 'fehlt' : 'fehler')
    }
  }, [org, fuehrung])

  const ladeEinstellungen = useCallback(async () => {
    if (!org || !zugang) { setEinstellungenStand('ok'); return }
    const r = await einstellungenLaden()
    if (r.stand === 'ok') { setEinstellungen(r.e); setEinstellungenStand('ok') }
    else setEinstellungenStand(s => (r.stand === 'fehlt' ? 'fehlt' : s === 'ok' ? 'ok' : 'fehler'))
  }, [org, zugang])

  // Eigene Zeiten aus der Dienstliste des Sanitätsdienstes: nur ein Vorschlag, eingetragen wird erst beim Tippen
  const mitSanitaet = appFrei(user?.organization, 'sanitaetsdienst')
  const [dienstzeiten, setDienstzeiten] = useState<MeineZeit[]>([])
  const ladeDienstzeiten = useCallback(async () => {
    if (!org || !zugang || !mitSanitaet) { setDienstzeiten([]); return }
    const r = await san<{ zeiten?: MeineZeit[] }>('GET', 'meine-zeiten')
    if (r.ok === true) setDienstzeiten(Array.isArray(r.d?.zeiten) ? r.d.zeiten : [])
  }, [org, zugang, mitSanitaet])

  const laden = useCallback(async () => {
    await Promise.all([ladeEinsaetze(), ladeAnwesenheit(), ladeRoute(), ladeFahrzeuge(), ladeOrte(), ladeEinstellungen(), ladeDienstzeiten()])
  }, [ladeEinsaetze, ladeAnwesenheit, ladeRoute, ladeFahrzeuge, ladeOrte, ladeEinstellungen, ladeDienstzeiten])

  useEffect(() => {
    if (!uid) return
    void laden()
    const anw = () => { void ladeAnwesenheit(); setVersion(v => v + 1) }
    if (fuehrung) pb.collection('einsaetze').subscribe('*', () => { void ladeEinsaetze() }).catch(() => { /* ohne Echtzeit: beim nächsten Öffnen */ })
    if (zugang) pb.collection('einsatz_anwesenheit').subscribe('*', anw).catch(() => { /* noch nicht eingerichtet oder ohne Echtzeit */ })
    return () => {
      if (fuehrung) pb.collection('einsaetze').unsubscribe('*').catch(() => {})
      if (zugang) pb.collection('einsatz_anwesenheit').unsubscribe('*').catch(() => {})
    }
  }, [uid, fuehrung, zugang, laden, ladeAnwesenheit, ladeEinsaetze])

  /** Mitglieder der Organisation zum Eintragen (nur Kennung und Name, nie die E-Mail; keine Teilnehmenden). */
  const mitgliederLaden = useCallback(async (): Promise<Mitglied[]> => {
    if (mitglieder) return mitglieder
    if (!org) return []
    try {
      const l = await pb.collection('users').getFullList<Mitglied>({ filter: pb.filter('organization_id = {:o} && role != "teilnehmer" && disabled != true', { o: org }), fields: 'id,name', sort: 'name', ...pbOptionen() })
      const m = l.map(x => ({ id: x.id, name: (x.name || '').trim() || 'Ohne Namen' }))
      setMitglieder(m)
      return m
    } catch { return [] }
  }, [mitglieder, org])

  // Eine einzelne Anfrage ohne Sammelbuchung (siehe oben)
  const schreiber = useMemo<Server>(() => {
    const s = pbSchreiber(pb)
    return { sendeBatch: (a) => (a.length === 1 ? s.sende(a[0]) : s.sendeBatch(a)), sende: s.sende }
  }, [])
  const laeuft = useRef(false)
  const [busy, setBusy] = useState(false)

  /** Schreibt einen Plan (eine Anfrage). 'unklar': keine Antwort, mit DERSELBEN Anfrage erneut senden. */
  const ausfuehren = useCallback(async (anfragen: Anfrage[], erfolg: string, still = false): Promise<Ausgang> => {
    if (laeuft.current) return 'belegt'
    laeuft.current = true
    setBusy(true)
    try {
      const r = await schreibeZusammen(schreiber, anfragen)
      if (!still) melden(r === 'schon' ? 'War bereits gespeichert.' : erfolg)
      if (anfragen.some(a => a.collection === 'einsatz_anwesenheit')) { void ladeAnwesenheit(); setVersion(v => v + 1) }
      if (anfragen.some(a => a.collection === 'einsatz_berichte')) void ladeOrte()
      if (anfragen.some(a => a.collection === 'einsaetze')) void ladeEinsaetze()
      return 'ok'
    } catch (e) {
      const unklar = e instanceof SchreibFehler && (e.art === 'netz' || e.teilweise)
      melden(unklar ? 'Keine Antwort vom Server: Ob es gespeichert wurde, ist offen. Bitte erneut senden.' : ablehnungText(e), true)
      if (unklar) void ladeAnwesenheit()
      return unklar ? 'unklar' : 'fehler'
    } finally {
      laeuft.current = false
      setBusy(false)
    }
  }, [schreiber, melden, ladeAnwesenheit, ladeOrte, ladeEinsaetze])

  const fahrzeuge = useMemo(() => fahrzeugListe(fahrzeugeAlle) as EdFahrzeug[], [fahrzeugeAlle])

  /** Einsätze, wie Einsatzkräfte sie sehen: für die Führung aus einsaetze, sonst aus der Route */
  const kurz = useMemo<EdEinsatzKurz[]>(() => (fuehrung ? einsaetze.map(e => einsatzKurz(e)) : route), [fuehrung, einsaetze, route])

  /** Der Einsatz für die Prüfungen eines Eintrags (Grenzen der Zeiten) */
  const einsatzFuer = useCallback((id: string): EdEinsatz | null => {
    if (!id) return null
    if (fuehrung) {
      const e = einsaetze.find(x => x.id === id)
      return e ? { id: e.id, unit: e.unit, keyword: e.keyword, alarm_am: e.alarm_am, datum: e.datum, ende_am: e.ende_am, status: e.status } : null
    }
    const k = route.find(x => x.id === id)
    if (k) return kurzAlsEinsatz(k)
    const eig = eigene.find(x => x.einsatz_id === id)
    return eig ? kurzAlsEinsatz(kurzAusEintrag(eig)) : null
  }, [fuehrung, einsaetze, route, eigene])

  /** Ein Einsatz mit allen Feldern, die die App sieht (Führung: einsaetze; Einsatzkraft: die Route), für Fahrzeuge und Herkunft */
  const einsatzRoh = useCallback((id: string): Record<string, unknown> | null => {
    if (!id) return null
    const e = fuehrung ? einsaetze.find(x => x.id === id) : route.find(x => x.id === id)
    return e ? (e as unknown as Record<string, unknown>) : null
  }, [fuehrung, einsaetze, route])

  /** Kennungen der Probe-Einsätze (zählen in keiner Übersicht, Bescheinigung oder Statistik) */
  const probeIds = useMemo(() => {
    const m = new Set<string>()
    for (const e of einsaetze) if (istProbe(e as unknown as Record<string, unknown>)) m.add(e.id)
    for (const k of route) if (istProbe(k as unknown as Record<string, unknown>)) m.add(k.id)
    return m as ReadonlySet<string>
  }, [einsaetze, route])

  return {
    org, uid, fuehrung, zugang,
    einstellungen, einstellungenStand, ladeEinstellungen, setEinstellungen,
    einsatzRoh, probeIds,
    einsaetze, setEinsaetze, einsaetzeLaedt, ladeEinsaetze,
    offene, eigene, anwesenheit, ladeAnwesenheit, version,
    route, routeStand, kurz, einsatzFuer, dienstzeiten,
    fahrzeuge, fahrzeugeAlle, fahrzeugeStand,
    orte, berichte, ladeOrte,
    mitglieder, mitgliederLaden,
    laden, ausfuehren, busy,
    meldung, setMeldung, melden,
  }
}

export type EinsatzDaten = ReturnType<typeof useEinsatzDaten>
