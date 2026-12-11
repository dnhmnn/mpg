// Daten der App Fahrzeuge (Einsatzdokumentation, Pakete 4 und 6, Owner 05.12.2026): Fahrzeuge (auch archivierte),
// Mängel und Fahrten der eigenen Organisation, mit Echtzeit.
// - Fahrten: beim Öffnen die der letzten 400 Tage, alle laufenden und alle zur km-Prüfung, dazu die Korrekturen der
//   letzten 400 Tage. Je Fahrzeug (Seite des Fahrzeugs, neue Fahrt) die letzten 300 nachgeladen, fürs Fahrtenbuch
//   das gewählte Jahr, für eine Fahrt ihre ganze Korrekturkette. Gerechnet wird immer über wirksameFahrten.
// - Einsätze zur Wahl („Fahrt mit Art Einsatz“) über die Route GET /api/responda/einsatzdoku/einsaetze (Nummer,
//   Stichwort, Beginn; nie Adresse). Personen zur Wahl nur mit Kennung und Name, nie die E-Mail.
// Fehlt eine Sammlung am Server oder ist sie noch gesperrt (Regeln nicht gesetzt), steht ein ruhiger Hinweis statt
// eines Fehlers. Geschrieben wird einzeln (keine Sammelbuchung: PocketBase 0.23.4 ersetzt dort die deutschen
// Meldungen des Hooks), mit Kennung vom Gerät: erneut senden legt nichts doppelt an.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { pb } from '../../lib/pocketbase'
import { pbFehlerText } from '../../lib/pbFehler'
import { pbOptionen, pbSchreiber, schreibeZusammen, SchreibFehler, type Anfrage, type Server } from '../../lib/mpg/schreiben'
import { einsatzKurz } from '../../lib/einsatzdoku/einsatz'
import { fahrzeugListe } from '../../lib/einsatzdoku/fahrzeuge'
import { wirksameFahrten } from '../../lib/einsatzdoku/kilometer'
import type { EdRechte } from '../../lib/einsatzdoku/rechte'
import type { EdEinsatz, EdEinsatzKurz, EdFahrt, EdFahrzeug, EdMangel, MangelVerlauf } from '../../lib/einsatzdoku/typen'
import { jahrGrenzen, pbZeit, TAG } from '../../lib/einsatzdoku/zeit'
import type { User } from '../../types'

export type Ausgang = 'ok' | 'unklar' | 'fehler' | 'belegt'
export type Stand = 'laedt' | 'ok' | 'fehlt' | 'fehler'

/** Fehlt die Sammlung (404) oder ist sie noch gesperrt (403: Regeln noch nicht gesetzt)? */
export function nichtEingerichtet(e: unknown): boolean {
  const s = (e as { status?: number } | null)?.status
  return s === 404 || s === 403
}

/** Tage, die beim Öffnen geladen werden */
const FENSTER_TAGE = 400

function jsonListe(x: unknown): unknown[] {
  let v = x
  if (typeof v === 'string') { try { v = JSON.parse(v) } catch { return [] } }
  return Array.isArray(v) ? v : []
}

/** Zahlen und Haken kommen je nach Server als Text oder fehlen: einheitlich lesen. */
export function fahrtLesen(f: EdFahrt): EdFahrt {
  return {
    ...f,
    km_beginn: Number(f.km_beginn) || 0, km_ende: Number(f.km_ende) || 0, pumpe_minuten: Number(f.pumpe_minuten) || 0,
    getankt_liter: Number(f.getankt_liter) || 0, adblue_liter: Number(f.adblue_liter) || 0,
    km_pruefen: f.km_pruefen === true, nichtig: f.nichtig === true,
    ende: f.ende || '', korrektur_von: f.korrektur_von || '', bestaetigt_am: f.bestaetigt_am || '', abgeschlossen_am: f.abgeschlossen_am || '',
  }
}
export function mangelLesen(m: EdMangel): EdMangel {
  return { ...m, fahrt_id: m.fahrt_id || '', notiz: m.notiz || '', erledigt_am: m.erledigt_am || '', verlauf: jsonListe(m.verlauf).filter(v => !!v && typeof v === 'object') as MangelVerlauf[] }
}
export function fahrzeugLesen(f: EdFahrzeug): EdFahrzeug {
  return { ...f, ohne_km: f.ohne_km === true, pumpe: f.pumpe === true, reihenfolge: Number(f.reihenfolge) || 0, archiviert: f.archiviert || '', lager_ort_id: f.lager_ort_id || '' }
}

export interface Mitglied { id: string; name: string }

/**
 * Text einer Ablehnung: Der Hook antwortet auch bei 403 mit einem deutschen Satz („Bestätigen kann, wer Fahrzeuge
 * verwaltet.“); pbFehlerText setzt für 403 einen allgemeinen Satz. Hier gilt der Satz des Hooks, wenn es einer ist.
 */
export function ablehnungText(e: unknown): string {
  const u = (e instanceof SchreibFehler ? e.ursache : e) as { status?: number; response?: { message?: string } } | null
  const satz = u?.response?.message || ''
  if (u?.status === 403 && satz && !/^(The |Only |You |Failed |Something |Missing |Not )/i.test(satz)) return satz
  return e instanceof SchreibFehler ? e.message : pbFehlerText(e)
}

export function useFahrzeugDaten(user: User | null, r: EdRechte) {
  const org = user?.organization_id || ''
  const uid = user?.id || ''
  const zugang = r.zugang

  const [fahrzeugeAlle, setFahrzeugeAlle] = useState<EdFahrzeug[]>([])
  const [fahrzeugeStand, setFahrzeugeStand] = useState<Stand>('laedt')
  const [maengel, setMaengel] = useState<EdMangel[]>([])
  const [maengelStand, setMaengelStand] = useState<Stand>('laedt')
  const [fahrtenRoh, setFahrtenRoh] = useState<Map<string, EdFahrt>>(() => new Map())
  const [fahrtenStand, setFahrtenStand] = useState<Stand>('laedt')
  const [einsaetze, setEinsaetze] = useState<EdEinsatzKurz[] | null>(null)
  const [einsaetzeStand, setEinsaetzeStand] = useState<Stand>('laedt')
  const [mitglieder, setMitglieder] = useState<Mitglied[] | null>(null)
  /** Lager-Orte der Organisation (Kennung → Name); null: nicht lesbar oder nicht da */
  const [lagerOrte, setLagerOrte] = useState<Record<string, string> | null | undefined>(undefined)

  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean } | null>(null)
  const zeit = useRef(0)
  const melden = useCallback((text: string, fehler = false) => {
    setMeldung({ text, fehler })
    window.clearTimeout(zeit.current)
    zeit.current = window.setTimeout(() => setMeldung(null), fehler ? 6000 : 3500)
  }, [])

  /** Eine Fahrt aus der Liste nehmen (herausgenommener Entwurf). */
  const fahrtWeg = useCallback((id: string) => {
    setFahrtenRoh(alt => {
      if (!alt.has(id)) return alt
      const m = new Map(alt)
      m.delete(id)
      return m
    })
  }, [])

  /** Fahrten übernehmen (neuere Stände ersetzen ältere derselben Kennung). */
  const fahrtenDazu = useCallback((liste: EdFahrt[]) => {
    if (!liste.length) return
    setFahrtenRoh(alt => {
      const m = new Map(alt)
      for (const f of liste) if (f && f.id) m.set(f.id, fahrtLesen(f))
      return m
    })
  }, [])

  const filterOrg = useCallback((rest: string, werte: Record<string, unknown> = {}) => pb.filter(`organization_id = {:o}${rest ? ` && (${rest})` : ''}`, { o: org, ...werte }), [org])

  const fzNr = useRef(0)
  const ladeFahrzeuge = useCallback(async () => {
    if (!org || !zugang) { setFahrzeugeStand('ok'); return }
    const nr = ++fzNr.current
    try {
      const l = await pb.collection('fahrzeuge').getFullList<EdFahrzeug>({ filter: filterOrg(''), sort: 'reihenfolge,name', ...pbOptionen() })
      if (nr !== fzNr.current) return
      setFahrzeugeAlle(l.map(fahrzeugLesen))
      setFahrzeugeStand('ok')
    } catch (e) {
      if (nr !== fzNr.current) return
      setFahrzeugeStand(s => (nichtEingerichtet(e) ? 'fehlt' : s === 'ok' ? 'ok' : 'fehler'))
    }
  }, [org, zugang, filterOrg])

  const mgNr = useRef(0)
  const ladeMaengel = useCallback(async () => {
    if (!org || !zugang) { setMaengelStand('ok'); return }
    const nr = ++mgNr.current
    try {
      const l = await pb.collection('fahrzeug_maengel').getFullList<EdMangel>({ filter: filterOrg(''), sort: '-created', batch: 500, ...pbOptionen() })
      if (nr !== mgNr.current) return
      setMaengel(l.map(mangelLesen))
      setMaengelStand('ok')
    } catch (e) {
      if (nr !== mgNr.current) return
      setMaengelStand(s => (nichtEingerichtet(e) ? 'fehlt' : s === 'ok' ? 'ok' : 'fehler'))
    }
  }, [org, zugang, filterOrg])

  const ftNr = useRef(0)
  const ladeFahrten = useCallback(async () => {
    if (!org || !zugang) { setFahrtenStand('ok'); return }
    const nr = ++ftNr.current
    const ab = pbZeit(Date.now() - FENSTER_TAGE * TAG)
    try {
      const [haupt, korr] = await Promise.all([
        pb.collection('fahrten').getFullList<EdFahrt>({
          filter: filterOrg('beginn >= {:ab} || ende = "" || (km_pruefen = true && bestaetigt_am = "")', { ab }), sort: '-beginn', batch: 500, ...pbOptionen(),
        }),
        pb.collection('fahrten').getFullList<EdFahrt>({ filter: filterOrg('korrektur_von != "" && created >= {:ab}', { ab }), batch: 500, ...pbOptionen() }),
      ])
      if (nr !== ftNr.current) return
      fahrtenDazu([...haupt, ...korr])
      setFahrtenStand('ok')
    } catch (e) {
      if (nr !== ftNr.current) return
      setFahrtenStand(s => (nichtEingerichtet(e) ? 'fehlt' : s === 'ok' ? 'ok' : 'fehler'))
    }
  }, [org, zugang, filterOrg, fahrtenDazu])

  const laden = useCallback(async () => {
    await Promise.all([ladeFahrzeuge(), ladeMaengel(), ladeFahrten()])
  }, [ladeFahrzeuge, ladeMaengel, ladeFahrten])

  useEffect(() => {
    if (!uid || !zugang) return
    void laden()
    // Echtzeit: einzelne Datensätze übernehmen statt alles neu zu laden. Abmelden nur der eigenen Hörer.
    const aus: (() => Promise<void> | void)[] = []
    let vorbei = false
    const hoeren = (sammlung: string, f: (rec: Record<string, unknown>) => void, weg?: (id: string) => void) => {
      pb.collection(sammlung).subscribe('*', (ev: { action: string; record: Record<string, unknown> }) => {
        if (!ev || !ev.record || ev.record.organization_id !== org) return
        if (ev.action === 'delete') { if (weg && typeof ev.record.id === 'string') weg(ev.record.id) } else f(ev.record)
      }).then(u => { if (vorbei) void u(); else aus.push(u) }).catch(() => { /* ohne Echtzeit oder noch nicht eingerichtet */ })
    }
    // Gelöscht werden nur herausgenommene automatische Entwürfe (Fahrten sonst nie)
    hoeren('fahrten', rec => fahrtenDazu([rec as unknown as EdFahrt]), fahrtWeg)
    hoeren('fahrzeug_maengel', rec => setMaengel(l => {
      const m = mangelLesen(rec as unknown as EdMangel)
      return l.some(x => x.id === m.id) ? l.map(x => (x.id === m.id ? m : x)) : [m, ...l]
    }))
    hoeren('fahrzeuge', rec => setFahrzeugeAlle(l => {
      const f = fahrzeugLesen(rec as unknown as EdFahrzeug)
      return l.some(x => x.id === f.id) ? l.map(x => (x.id === f.id ? f : x)) : [...l, f]
    }))
    return () => { vorbei = true; for (const u of aus) { try { void u() } catch { /* schon weg */ } } }
  }, [uid, zugang, org, laden, fahrtenDazu, fahrtWeg])

  /** Korrekturen zu diesen Fahrten nachladen (Stufe um Stufe, höchstens vier, je 40 Kennungen in einer Anfrage). */
  const korrekturenZu = useCallback(async (ids: string[]): Promise<EdFahrt[]> => {
    const alle: EdFahrt[] = []
    const gesehen = new Set(ids)
    let offen = ids
    for (let stufe = 0; stufe < 4 && offen.length; stufe++) {
      const neu: EdFahrt[] = []
      for (let i = 0; i < offen.length; i += 40) {
        const teil = offen.slice(i, i + 40)
        const filter = teil.map((_, j) => `korrektur_von = {:k${j}}`).join(' || ')
        const werte = Object.fromEntries(teil.map((id, j) => [`k${j}`, id]))
        neu.push(...await pb.collection('fahrten').getFullList<EdFahrt>({ filter: filterOrg(filter, werte), batch: 500, ...pbOptionen() }))
      }
      offen = neu.filter(f => !gesehen.has(f.id)).map(f => f.id)
      for (const f of neu) if (!gesehen.has(f.id)) { gesehen.add(f.id); alle.push(f) }
    }
    return alle
  }, [filterOrg])

  /** Die letzten 300 Fahrten eines Fahrzeugs (für Stand und Kilometer-Hinweise), samt Korrekturen. */
  const fahrzeugNachladen = useCallback(async (fahrzeugId: string) => {
    if (!org || !zugang || !fahrzeugId) return
    try {
      const l = await pb.collection('fahrten').getList<EdFahrt>(1, 300, { filter: filterOrg('fahrzeug_id = {:f}', { f: fahrzeugId }), sort: '-beginn', ...pbOptionen() })
      const korr = await korrekturenZu(l.items.map(f => f.id))
      fahrtenDazu([...l.items, ...korr])
    } catch { /* bleibt beim geladenen Stand */ }
  }, [org, zugang, filterOrg, korrekturenZu, fahrtenDazu])

  /** Ein Jahr eines Fahrzeugs (Beginn nach deutscher Zeit) samt Korrekturen, fürs Fahrtenbuch. */
  const jahrLaden = useCallback(async (fahrzeugId: string, jahr: number): Promise<boolean> => {
    if (!org || !zugang || !fahrzeugId) return false
    const g = jahrGrenzen(jahr)
    try {
      const l = await pb.collection('fahrten').getFullList<EdFahrt>({
        filter: filterOrg('fahrzeug_id = {:f} && beginn >= {:von} && beginn < {:bis}', { f: fahrzeugId, von: pbZeit(g.von), bis: pbZeit(g.bis) }), batch: 500, ...pbOptionen(),
      })
      const korr = await korrekturenZu(l.map(f => f.id))
      fahrtenDazu([...l, ...korr])
      return true
    } catch { return false }
  }, [org, zugang, filterOrg, korrekturenZu, fahrtenDazu])

  /** Eine Fahrt mit ihrer ganzen Kette (nach oben bis zur ursprünglichen Fahrt, nach unten alle Korrekturen). */
  const ketteLaden = useCallback(async (id: string): Promise<'ok' | 'weg' | 'fehler'> => {
    if (!org || !zugang || !id) return 'weg'
    try {
      const gefunden: EdFahrt[] = []
      let akt = await pb.collection('fahrten').getOne<EdFahrt>(id, pbOptionen())
      if (akt.organization_id !== org) return 'weg'
      gefunden.push(akt)
      const oben = new Set([akt.id])
      for (let i = 0; i < 10 && akt.korrektur_von && !oben.has(akt.korrektur_von); i++) {
        try { akt = await pb.collection('fahrten').getOne<EdFahrt>(akt.korrektur_von, pbOptionen()) } catch { break }
        oben.add(akt.id)
        gefunden.push(akt)
      }
      const korr = await korrekturenZu([akt.id])
      fahrtenDazu([...gefunden, ...korr])
      return 'ok'
    } catch (e) {
      return (e as { status?: number })?.status === 404 ? 'weg' : 'fehler'
    }
  }, [org, zugang, korrekturenZu, fahrtenDazu])

  /** Einsätze der letzten 30 Tage zur Wahl (Route). Ein Einsatz aus der Adresse, der älter ist, kommt für die Führung dazu. */
  const einsaetzeLaden = useCallback(async (dazu?: string) => {
    if (!org || !zugang) return
    let liste: EdEinsatzKurz[] = []
    try {
      const a = await pb.send<{ einsaetze?: EdEinsatzKurz[] }>('/api/responda/einsatzdoku/einsaetze', { method: 'GET', query: { tage: 30 }, ...pbOptionen() })
      liste = Array.isArray(a?.einsaetze) ? a.einsaetze.filter(x => x && typeof x.id === 'string') : []
      setEinsaetzeStand('ok')
    } catch (e) {
      setEinsaetzeStand((e as { status?: number })?.status === 404 ? 'fehlt' : 'fehler')
    }
    if (dazu && r.fuehrung && !liste.some(x => x.id === dazu)) {
      try {
        // Nur die Felder der Kurzfassung, nie die Adresse
        const e = await pb.collection('einsaetze').getOne<EdEinsatz>(dazu, { fields: 'id,organization_id,unit,keyword,alarm_am,datum,ende_am,status', ...pbOptionen() })
        if (e.organization_id === org) liste = [einsatzKurz(e), ...liste]
      } catch { /* dann nur mit der Kennung */ }
    }
    setEinsaetze(liste)
  }, [org, zugang, r.fuehrung])

  /** Mitglieder der Organisation zur Wahl als Fahrer (nur Kennung und Name, nie die E-Mail; keine Teilnehmenden). */
  const mitgliederLaden = useCallback(async (): Promise<Mitglied[]> => {
    if (mitglieder) return mitglieder
    if (!org) return []
    try {
      const l = await pb.collection('users').getFullList<Mitglied>({ filter: pb.filter('organization_id = {:o} && role != "teilnehmer" && disabled != true', { o: org }), fields: 'id,name', sort: 'name', ...pbOptionen() })
      const m = l.map(x => ({ id: x.id, name: (x.name || '').trim() || 'Ohne Namen' }))
      setMitglieder(m)
      return m
    } catch {
      setMitglieder([])
      return []
    }
  }, [mitglieder, org])

  /** Lager-Orte zur Wahl am Fahrzeug (nur nicht archivierte); nicht lesbar: null (das Feld bleibt dann, wie es ist). */
  const lagerOrteLaden = useCallback(async () => {
    if (!org || lagerOrte !== undefined) return
    try {
      const l = await pb.collection('inventory_locations').getFullList<{ id: string; name?: string; archiviert?: boolean }>({ filter: pb.filter('organization_id = {:o}', { o: org }), fields: 'id,name,archiviert', sort: 'name', ...pbOptionen() })
      setLagerOrte(Object.fromEntries(l.filter(o => o.archiviert !== true).map(o => [o.id, (o.name || '').trim() || 'Lager'])))
    } catch { setLagerOrte(null) }
  }, [org, lagerOrte])

  // Eine einzelne Anfrage ohne Sammelbuchung (siehe oben)
  const schreiber = useMemo<Server>(() => {
    const s = pbSchreiber(pb)
    return { sendeBatch: (a) => (a.length === 1 ? s.sende(a[0]) : s.sendeBatch(a)), sende: s.sende }
  }, [])
  const laeuft = useRef(false)
  const [busy, setBusy] = useState(false)

  /** Den gespeicherten Stand vom Server holen (abgeschlossen_am, km_pruefen, Namen setzt der Hook). */
  const nachSchreiben = useCallback(async (anfragen: Anfrage[]) => {
    for (const a of anfragen) {
      try {
        if (a.collection === 'fahrten') fahrtenDazu([await pb.collection('fahrten').getOne<EdFahrt>(a.id, pbOptionen())])
        else if (a.collection === 'fahrzeug_maengel') {
          const m = mangelLesen(await pb.collection('fahrzeug_maengel').getOne<EdMangel>(a.id, pbOptionen()))
          setMaengel(l => (l.some(x => x.id === m.id) ? l.map(x => (x.id === m.id ? m : x)) : [m, ...l]))
        } else if (a.collection === 'fahrzeuge') {
          const f = fahrzeugLesen(await pb.collection('fahrzeuge').getOne<EdFahrzeug>(a.id, pbOptionen()))
          setFahrzeugeAlle(l => (l.some(x => x.id === f.id) ? l.map(x => (x.id === f.id ? f : x)) : [...l, f]))
        }
      } catch { /* Echtzeit oder das nächste Laden bringt es */ }
    }
  }, [fahrtenDazu])

  /** Schreibt einen Plan (einzeln). 'unklar': keine Antwort, mit DERSELBEN Anfrage erneut senden. */
  const ausfuehren = useCallback(async (anfragen: Anfrage[], erfolg: string, still = false): Promise<Ausgang> => {
    if (laeuft.current) return 'belegt'
    laeuft.current = true
    setBusy(true)
    try {
      const r0 = await schreibeZusammen(schreiber, anfragen)
      if (!still) melden(r0 === 'schon' ? 'War bereits gespeichert.' : erfolg)
      await nachSchreiben(anfragen)
      return 'ok'
    } catch (e) {
      const unklar = e instanceof SchreibFehler && (e.art === 'netz' || e.teilweise)
      melden(unklar ? 'Keine Antwort vom Server: Ob es gespeichert wurde, ist offen. Bitte erneut senden.' : ablehnungText(e), true)
      return unklar ? 'unklar' : 'fehler'
    } finally {
      laeuft.current = false
      setBusy(false)
    }
  }, [schreiber, melden, nachSchreiben])

  /**
   * Einen automatischen Entwurf herausnehmen (wirklich löschen; Owner 10.12.2026). Nur unbestätigte Entwürfe ohne
   * Kilometer; der Server prüft, wer darf, und merkt sich das Paar Einsatz und Fahrzeug (es entsteht nicht neu).
   */
  const herausnehmen = useCallback(async (id: string): Promise<Ausgang> => {
    const r = await ausfuehren([{ collection: 'fahrten', aktion: 'delete', id, body: {} }], 'Herausgenommen. Der automatische Eintrag entsteht nicht neu.')
    if (r === 'ok') fahrtWeg(id)
    return r
  }, [ausfuehren, fahrtWeg])

  /** Eigene Einsatzzeiten (Einsatz, Fahrzeug, Stand): Wer auf dem Fahrzeug war, darf dessen Entwurf bearbeiten. */
  const [eigeneZeiten, setEigeneZeiten] = useState<{ einsatz_id: string; fahrzeug_id: string; status: string }[] | null>(null)
  const eigeneZeitenLaden = useCallback(async () => {
    if (!org || !uid || !zugang) return
    try {
      const l = await pb.collection('einsatz_anwesenheit').getFullList<{ einsatz_id: string; fahrzeug_id: string; status: string }>({
        filter: pb.filter('organization_id = {:o} && user_id = {:u} && fahrzeug_id != ""', { o: org, u: uid }), fields: 'einsatz_id,fahrzeug_id,status', batch: 500, ...pbOptionen(),
      })
      setEigeneZeiten(l)
    } catch { setEigeneZeiten([]) }
  }, [org, uid, zugang])

  const fahrzeuge = useMemo(() => fahrzeugListe(fahrzeugeAlle) as EdFahrzeug[], [fahrzeugeAlle])
  const fahrzeugeMitArchiv = useMemo(() => fahrzeugListe(fahrzeugeAlle, true) as EdFahrzeug[], [fahrzeugeAlle])
  const fahrtenListe = useMemo(() => [...fahrtenRoh.values()], [fahrtenRoh])
  const wirksam = useMemo(() => wirksameFahrten(fahrtenListe), [fahrtenListe])
  const fahrzeugVon = useCallback((id: string) => fahrzeugeAlle.find(f => f.id === id) || null, [fahrzeugeAlle])

  return {
    org, uid,
    fahrzeugeAlle, fahrzeuge, fahrzeugeMitArchiv, fahrzeugeStand, fahrzeugVon, ladeFahrzeuge,
    maengel, maengelStand, ladeMaengel,
    fahrtenListe, wirksame: wirksam.fahrten, korrekturHinweise: wirksam.hinweise, fahrtenStand, ladeFahrten,
    fahrzeugNachladen, jahrLaden, ketteLaden,
    einsaetze, einsaetzeStand, einsaetzeLaden,
    mitglieder, mitgliederLaden,
    lagerOrte, lagerOrteLaden,
    laden, ausfuehren, busy,
    herausnehmen, eigeneZeiten, eigeneZeitenLaden,
    meldung, setMeldung, melden,
  }
}

export type FahrzeugDaten = ReturnType<typeof useFahrzeugDaten>
