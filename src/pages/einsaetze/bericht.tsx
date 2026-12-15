// Einsatzbericht (Sammlung einsatz_berichte): Einsatzort, Zeiten, Lage, Maßnahmen. Lesen und schreiben nur, wer
// Einsätze verwaltet (Owner 05.12.2026). Die volle Adresse steht nur hier; die Karte entsteht nur aus dem Bericht
// und nur auf Tippen (kartenSuche: Straße, Hausnummer, PLZ, Ort; sonst nichts geht an OpenStreetMap).
// Bis zum Umzug der alten Adressen (Skript adressen-umziehen) steht das alte Feld einsaetze.adresse hier zum Lesen.
// Entwurf A mit Tiefe (Owner, 11.12.2026): Einsatzort als Aufmacher mit „Bearbeiten“, Zeiten als Zeilen-Bündel (am Tag
// des Alarms nur die Uhrzeit, berichtZeiten in ansicht.ts), Lage und Maßnahmen als Blätter, Karte auf Tippen.
import React, { useEffect, useRef, useState } from 'react'
import { newId } from '../../lib/ids'
import { kartenSuche, ortsText, planeBericht, pruefeBericht, BERICHT_ZEITEN } from '../../lib/einsatzdoku/bericht'
import { istFehler, LAENGEN, type EdBericht } from '../../lib/einsatzdoku/typen'
import { eingabeAlsPb, fuerEingabe } from '../../lib/einsatzdoku/zeit'
import { Abschnitt, Feld, Hinweis, Leiste, Seite } from '../benutzer/bausteine'
import { berichtZum, nichtEingerichtet, type Stand } from './daten'
import { titel, type Einsatz } from './logik'
import { berichtZeiten } from './ansicht'
import { KeineVerbindung, NichtEingerichtet, Sym, type EzProps } from './teile'
import { AbKopf, Buendel, BuendelZeile, GrossAufmacher, ZeilenIcon } from './tiefe'

const ZEIT_NAME: Record<string, string> = { ausgerueckt_am: 'Ausgerückt', eingetroffen_am: 'Eingetroffen', einsatzbereit_am: 'Einsatzbereit' }

/** Bericht eines Einsatzes laden (null: es gibt keinen). */
export function useBericht(org: string, einsatzId: string, version = 0): { bericht: EdBericht | null; stand: Stand; neu: () => void } {
  const [bericht, setBericht] = useState<EdBericht | null>(null)
  const [stand, setStand] = useState<Stand>('laedt')
  const [nr, setNr] = useState(0)
  useEffect(() => {
    let aus = false
    if (!org || !einsatzId) return
    berichtZum(org, einsatzId)
      .then(b => { if (!aus) { setBericht(b); setStand('ok') } })
      .catch(e => { if (!aus) setStand(nichtEingerichtet(e) ? 'fehlt' : 'fehler') })
    return () => { aus = true }
  }, [org, einsatzId, version, nr])
  return { bericht, stand, neu: () => setNr(n => n + 1) }
}

// ── Reiter Bericht ───────────────────────────────────────────────────────────

export function BerichtTeil({ d, einsatz, oeffne }: EzProps & { einsatz: Einsatz }) {
  const { bericht, stand, neu } = useBericht(d.org, einsatz.id)
  const [karte, setKarte] = useState(false)
  const alt = (einsatz.adresse || '').trim()
  if (stand === 'laedt') return <Hinweis>Wird geladen …</Hinweis>
  if (stand === 'fehler') return <KeineVerbindung nochmal={neu} />
  const ort = ortsText(bericht)
  const suche = kartenSuche(bericht)
  const koordinaten = bericht && Number(bericht.breite) && Number(bericht.laenge) ? { breite: Number(bericht.breite), laenge: Number(bericht.laenge) } : null
  const zeiten = berichtZeiten({ alarm: einsatz.alarm_am, ende: einsatz.ende_am, bericht })
  const bearbeiten = stand === 'ok'
    ? <button type="button" className="eza-klein voll" onClick={() => oeffne('bericht', { id: einsatz.id })}>{bericht ? 'Bearbeiten' : 'Bericht anlegen'}</button>
    : undefined

  return (
    <div className="ez-bericht">
      {stand === 'fehlt' && <NichtEingerichtet was="Der Einsatzbericht" oben />}
      <GrossAufmacher kicker="Einsatzort" klein label="Einsatzort"
        gross={ort.zeile || alt || 'Noch kein Einsatzort'}
        unter={ort.zeile ? (ort.zusatz || undefined) : alt ? 'Aus dem früheren Feld „Einsatzort“. Es zieht mit dem Umzug in den Bericht.' : undefined}
        folge={stand === 'ok' ? {
          text: bericht ? (bericht.bearbeitet_von_name ? `Zuletzt bearbeitet von ${bericht.bearbeitet_von_name}` : 'Bericht angelegt') : 'Noch kein Bericht',
          zeile: 'Einsatzort, Zeiten, Lage, Maßnahmen',
        } : undefined}
        knopf={bearbeiten}>
        {ort.zeile && alt && alt !== ort.zeile && <span className="eza-unter">Früher eingetragen: {alt}</span>}
      </GrossAufmacher>

      {zeiten.length > 0 && <>
        <AbKopf titel="Zeiten" />
        <Buendel>{zeiten.map(z => <BuendelZeile key={z.name} titel={z.name} wert={z.wert} />)}</Buendel>
      </>}

      {bericht?.lage && <><AbKopf titel="Lage" /><div className="bv-notiz"><p>{bericht.lage}</p></div></>}
      {bericht?.massnahmen && <><AbKopf titel="Maßnahmen" /><div className="bv-notiz"><p>{bericht.massnahmen}</p></div></>}

      <AbKopf titel="Karte" />
      {karte ? <Karte suche={suche} koordinaten={koordinaten} zeichnung={einsatz.karte_geojson} /> : (
        <Buendel className="umbruch">
          <BuendelZeile vorn={<ZeilenIcon><Sym n="karte" /></ZeilenIcon>} titel="Karte öffnen" onClick={() => setKarte(true)}
            unter={koordinaten ? 'Zeigt den Einsatzort aus dem Bericht' : suche ? 'Sucht Straße, Hausnummer, PLZ und Ort bei OpenStreetMap' : 'Ohne Ort im Bericht nur die Übersicht'} />
        </Buendel>
      )}
      <p className="eza-fuss">Den Bericht und den Einsatzort sieht nur, wer Einsätze verwaltet.</p>
    </div>
  )
}

// ── Bericht bearbeiten ───────────────────────────────────────────────────────

export function BerichtSeite(p: EzProps & { einsatz: Einsatz | null; einsatzId: string }) {
  const { d, orgName, zurueck, einsatz, einsatzId } = p
  const { bericht, stand, neu } = useBericht(d.org, einsatzId)
  if (!einsatz || stand !== 'ok') {
    return (
      <Seite titel="Bericht" unter={orgName} zurueck={zurueck}>
        {stand === 'fehlt' ? <NichtEingerichtet was="Der Einsatzbericht" oben />
          : stand === 'fehler' ? <KeineVerbindung nochmal={neu} />
            : <Hinweis oben>{stand === 'laedt' || d.einsaetzeLaedt ? 'Wird geladen …' : 'Diesen Einsatz gibt es nicht mehr.'}</Hinweis>}
      </Seite>
    )
  }
  return <BerichtForm key={bericht?.id || 'neu'} {...p} einsatz={einsatz} alt={bericht} />
}

type BerichtWerte = Record<'strasse' | 'hausnummer' | 'plz' | 'ort' | 'ortsteil' | 'objekt' | 'ort_zusatz' | 'lage' | 'massnahmen' | 'ausgerueckt_am' | 'eingetroffen_am' | 'einsatzbereit_am', string>

function BerichtForm({ d, user, zurueck, einsatz, alt }: EzProps & { einsatz: Einsatz; alt: EdBericht | null }) {
  const [kennung] = useState(() => newId())
  const [f, setF] = useState<BerichtWerte>(() => ({
    strasse: alt?.strasse || '', hausnummer: alt?.hausnummer || '', plz: alt?.plz || '', ort: alt?.ort || '', ortsteil: alt?.ortsteil || '',
    objekt: alt?.objekt || '', ort_zusatz: alt?.ort_zusatz || '', lage: alt?.lage || '', massnahmen: alt?.massnahmen || '',
    ausgerueckt_am: fuerEingabe(alt?.ausgerueckt_am || ''), eingetroffen_am: fuerEingabe(alt?.eingetroffen_am || ''), einsatzbereit_am: fuerEingabe(alt?.einsatzbereit_am || ''),
  }))
  const [altLeeren, setAltLeeren] = useState(false)
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [gesendet, setGesendet] = useState<ReturnType<typeof planeBericht> | null>(null)
  const altText = (alt?.adresse_alt || '').trim()
  const einsatzAdresse = (einsatz.adresse || '').trim()

  async function speichern() {
    if (d.busy || !user?.organization_id) return
    let plan = gesendet
    if (!plan) {
      setFehler(null)
      const eingabe: Record<string, unknown> = { ...f, einsatz_id: einsatz.id }
      for (const z of BERICHT_ZEITEN) {
        const w = eingabeAlsPb(f[z], alt?.[z])
        if (w === null) { setFehler({ feld: z, text: 'Kein gültiger Zeitpunkt.' }); return }
        eingabe[z] = w
      }
      if (altLeeren) eingabe.adresse_alt = ''
      const pr = pruefeBericht(eingabe, { alt, einsatzDa: true, schonEiner: false, jetzt: Date.now(), wer: { id: user.id, name: user.name } })
      if (istFehler(pr)) { setFehler({ feld: pr.grund, text: pr.fehler }); return }
      plan = planeBericht({ id: alt?.id || kennung, neu: !alt, organization_id: user.organization_id, einsatz_id: einsatz.id, werte: pr.setzen })
    }
    const r = await d.ausfuehren(plan, alt ? 'Bericht gespeichert.' : 'Bericht angelegt.')
    if (r === 'unklar') { setGesendet(plan); return }
    setGesendet(null)
    if (r === 'ok') zurueck()
  }
  const set = (k: keyof BerichtWerte) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setF(x => ({ ...x, [k]: e.target.value })); setFehler(null) }
  const fe = (k: string) => (fehler?.feld === k ? fehler.text : undefined)
  const zeile = (k: keyof BerichtWerte, label: string, max: number, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Feld label={label} zusatz="optional" fehler={fe(k)}><input className="bv-eingabe" value={f[k]} maxLength={max} onChange={set(k)} autoComplete="off" {...extra} /></Feld>
  )

  return (
    <Seite titel={alt ? 'Bericht bearbeiten' : 'Bericht anlegen'} unter={titel(einsatz)} zurueck={zurueck}
      leiste={<Leiste titel={titel(einsatz)} unter="Einsatzbericht" knopf={gesendet ? 'Erneut senden' : 'Speichern'} onClick={() => { void speichern() }} laeuft={d.busy} />}>
      <fieldset disabled={!!gesendet || d.busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Abschnitt titel="Einsatzort" erst />
        {(altText || einsatzAdresse) && (
          <div className="bv-notiz" style={{ marginBottom: 4 }}>
            <b>Früher eingetragen</b>
            <p>{altText || einsatzAdresse}</p>
            <p>Bitte in die Felder übernehmen.{altText ? ' Danach kann der frühere Text weg.' : ''}</p>
            {altText && <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} aria-pressed={altLeeren} onClick={() => setAltLeeren(x => !x)}>{altLeeren ? 'Wird beim Speichern geleert' : 'Früheren Text leeren'}</button></p>}
          </div>
        )}
        <div className="ez-zeiten">
          {zeile('strasse', 'Straße', LAENGEN.STRASSE)}
          {zeile('hausnummer', 'Hausnummer', LAENGEN.HAUSNUMMER)}
          {zeile('plz', 'PLZ', LAENGEN.PLZ, { inputMode: 'numeric' })}
          {zeile('ort', 'Ort', LAENGEN.ORT)}
          {zeile('ortsteil', 'Ortsteil', LAENGEN.ORTSTEIL)}
          {zeile('objekt', 'Objekt', LAENGEN.OBJEKT, { placeholder: 'z. B. Schule, Halle 3' })}
        </div>
        {zeile('ort_zusatz', 'Zusatz zum Ort', LAENGEN.ORT_ZUSATZ, { placeholder: 'z. B. Zufahrt über den Hof' })}

        <Abschnitt titel="Zeiten" />
        <div className="ez-zeiten">
          {BERICHT_ZEITEN.map(z => (
            <Feld key={z} label={ZEIT_NAME[z]} zusatz="optional" fehler={fe(z)}><input className="bv-eingabe" type="datetime-local" value={f[z]} onChange={set(z)} /></Feld>
          ))}
        </div>
        <Hinweis>Alarm und Ende stehen am Einsatz (Bearbeiten im Überblick).</Hinweis>

        <Abschnitt titel="Lage und Maßnahmen" />
        <Feld label="Lage" zusatz="optional" fehler={fe('lage')} hinweis="Keine Namen, keine Angaben zu Patienten.">
          <textarea className="bv-eingabe" value={f.lage} maxLength={LAENGEN.LAGE} onChange={set('lage')} />
        </Feld>
        <Feld label="Maßnahmen" zusatz="optional" fehler={fe('massnahmen')} hinweis="Keine Namen, keine Angaben zu Patienten.">
          <textarea className="bv-eingabe" value={f.massnahmen} maxLength={LAENGEN.MASSNAHMEN} onChange={set('massnahmen')} />
        </Feld>
        {fehler && !['strasse', 'hausnummer', 'plz', 'ort', 'ortsteil', 'objekt', 'ort_zusatz', 'lage', 'massnahmen', ...BERICHT_ZEITEN].includes(fehler.feld) && <p className="bv-fehltext" role="alert">{fehler.text}</p>}
      </fieldset>
      <Hinweis>Den Bericht sieht nur, wer Einsätze verwaltet.</Hinweis>
    </Seite>
  )
}

// ── Karte (BayernAtlas, eine gespeicherte Zeichnung, der Ort aus dem Bericht). Nur auf Tippen geöffnet; an
// OpenStreetMap geht höchstens Straße, Hausnummer, PLZ und Ort (kartenSuche), nie Objekt, Lage oder Namen. ──

function Karte({ suche, koordinaten, zeichnung }: { suche: string; koordinaten: { breite: number; laenge: number } | null; zeichnung?: string }) {
  const div = useRef<HTMLDivElement>(null)
  const karte = useRef<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  useEffect(() => {
    let aus = false
    const bauen = () => {
      if (aus || !div.current) return
      const L = (window as any).L // eslint-disable-line @typescript-eslint/no-explicit-any
      const map = L.map(div.current, { zoomControl: true }).setView([48.15, 11.57], 11)
      L.tileLayer.wms('https://geoservices.bayern.de/wms/v2/ogc_bay_dk.cgi', { layers: 'by_dk', format: 'image/png', transparent: false, attribution: '© Bayerische Vermessungsverwaltung' }).addTo(map)
      if (zeichnung) { try { L.geoJSON(JSON.parse(zeichnung)).addTo(map) } catch { /* keine Zeichnung */ } }
      if (koordinaten) {
        L.marker([koordinaten.breite, koordinaten.laenge]).addTo(map)
        map.setView([koordinaten.breite, koordinaten.laenge], 15)
      } else if (suche) {
        fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(suche + ', Deutschland')}&format=json&limit=1`)
          .then((r) => r.json()).then((res) => {
            if (aus || !res?.[0]) return
            const lat = parseFloat(res[0].lat), lon = parseFloat(res[0].lon)
            L.marker([lat, lon]).addTo(map)
            map.setView([lat, lon], 15)
          }).catch(() => {})
      }
      karte.current = map
    }
    if (!document.getElementById('leaflet-css')) {
      const l = document.createElement('link'); l.id = 'leaflet-css'; l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l)
    }
    if ((window as any).L) bauen() // eslint-disable-line @typescript-eslint/no-explicit-any
    else { const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = bauen; document.head.appendChild(s) }
    return () => { aus = true; if (karte.current) { karte.current.remove(); karte.current = null } }
  }, [suche, koordinaten?.breite, koordinaten?.laenge, zeichnung]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="ez-karte"><div ref={div} /></div>
}
