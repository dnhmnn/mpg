// Der große Bildschirm einer Behandlungsstelle (/sanitaetsdienst/bildschirm): ein gekoppeltes Gerät, keine Anmeldung.
// Es löst einen Code ein und bekommt einen eigenen Schlüssel; damit fragt es nur die Tafel seiner Stelle ab. Feste
// Seite (rollt nur innen), damit Zahlen und Uhr immer zu sehen sind. Ein Name erscheint nur nach dem Antippen (mit PIN,
// wenn die Organisation eine festgelegt hat), 30 Sekunden lang, und der Server protokolliert es. Kein Ton, kein Blinken.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { uhrzeitBerlin } from '../../lib/einsatzdoku/zeit'
import type { TafelZeile } from '../../lib/sanitaet/anzeige'
import { codeSauber } from '../../lib/sanitaet/bildschirm'
import { useStatusleiste } from '../../hooks/useStatusleiste'
import { Feld, Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { BV_CSS } from '../benutzer/stil'
import { KopfZahlen } from '../einsaetze/tiefe'
import { EZA_CSS } from '../einsaetze/stil'
import { san } from './api'
import { SCHIRM_ALT_MS, SCHIRM_TAKT_MS, serverZeit, spalten, type SchirmAntwort } from './patient'
import { FallKachel, FallZeile, LeereKachel, PT_CSS } from './patientTeile'
import { SD_CSS } from './teile'

const SPEICHER = 'responda_sanitaet_schirm'
function lesen(): string {
  try { return localStorage.getItem(SPEICHER) || '' } catch { return '' }
}
function merken(token: string) {
  try { if (token) localStorage.setItem(SPEICHER, token); else localStorage.removeItem(SPEICHER) } catch { /* ohne Speicher gilt der Schlüssel, bis die Seite neu lädt */ }
}

const STIL = BV_CSS + EZA_CSS + SD_CSS + PT_CSS + `
.sdb .bv-kopf-innen{ max-width: none; }
.sdb .bv.statisch > .bv-blatt > .bv-innen{ max-width: none; }
.sdb-uhr{ text-align: right; flex-shrink: 0; color: var(--lbf-kopf-text); }
.sdb-uhr b{ display: block; font-size: 32px; line-height: 1; font-weight: 800; font-variant-numeric: tabular-nums; }
.sdb-uhr small{ display: block; margin-top: 6px; font-size: 12px; font-style: italic; color: var(--lbf-kopf-text-2); white-space: nowrap; }
.sdb .eza-zahlen{ margin-left: 0; }
@media (min-width: 900px){
  .sdb .bv-kopf-innen{ display: grid; grid-template-columns: minmax(200px, auto) minmax(0, 1fr) auto; align-items: center; column-gap: 32px; }
  .sdb .bv-kopf-innen > .bv-zeile1{ display: contents; }
  .sdb .bv-titel{ grid-column: 1; grid-row: 1; }
  .sdb .bv-titel b{ font-size: 24px; }
  .sdb .eza-zahlen{ grid-column: 2; grid-row: 1; margin-top: 0; max-width: 640px; }
  .sdb .sdb-uhr{ grid-column: 3; grid-row: 1; }
  .sdb-uhr b{ font-size: 40px; }
}
.sdb-rolle{ flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; margin: 0 -8px; padding: 0 8px 12px; -webkit-overflow-scrolling: touch; }
.sdb-flaeche{ display: grid; gap: 26px 22px; align-items: start; }
.sdb-orte{ display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 26px 22px; align-items: start; min-width: 0; }
@media (max-width: 759px){ .sdb-flaeche{ grid-template-columns: minmax(0, 1fr) !important; } }
/* Wer noch im Außeneinsatz ist: oben über die ganze Breite, damit in der Stelle alle sehen, wer gleich kommt */
.sdb-kommt{ zoom: var(--gross, 1); display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 14px; margin: 0 0 24px; padding: 16px; border-radius: 18px; background: var(--eza-papier); box-shadow: inset 0 1px 3px rgba(var(--eza-sf), 0.10); }
.sdb-kommt h2{ grid-column: 1 / -1; margin: 0 2px; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--lbf-akzent); }
.sdb-kommt h2 i{ margin-left: 8px; font-size: 13px; font-weight: 400; letter-spacing: 0; text-transform: none; color: var(--eza-text-2); }
.sdb-kommt .sd-fz{ height: 100%; }
.sdb .bv-pfeil{ display: none; }
.sdb .dicht .sdb-kommt{ gap: 8px; padding: 10px; margin-bottom: 14px; }
@media (min-width: 760px){ .sdb .dicht .sdb-kommt .tx{ display: flex; flex-flow: row wrap; align-items: center; gap: 4px 12px; } }
@media (max-width: 759px){ .sdb .eza-zahlen > div{ padding-left: 9px; } .sdb .eza-zahlen > div:first-child{ padding-left: 0; } .sdb .eza-zahlen small{ font-size: 9px; letter-spacing: 0.01em; } }
.sdb-spalte{ min-width: 0; }
.sdb-spalte > h2{ margin: 0 2px 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--lbf-akzent); overflow-wrap: anywhere; }
.sdb-spalte > h2 i{ margin-left: 8px; font-size: 13px; font-weight: 400; letter-spacing: 0; text-transform: none; color: var(--eza-text-2); }
.sdb-stapel{ display: grid; gap: 10px; }
.eza.sdb .bv .sd-ka{ min-height: 0; }
.eza.sdb .bv .sd-ka.leer{ min-height: 74px; }
.sdb .sd-ka .wer{ font-size: 20px; }
.sdb .sd-ka .be{ font-size: 15px; }
.sdb .sd-ka .fa, .sdb .sd-ka .fu{ font-size: 14px; }
.sdb .sd-marke{ font-size: 12px; }
.sdb-flaeche{ zoom: var(--gross, 1); }
.sdb .dicht .sd-ka{ gap: 3px; padding-top: 7px; padding-bottom: 7px; }
.sdb .dicht .sd-ka .wer{ font-size: 17px; }
.sdb .dicht .sd-ka .be{ font-size: 13.5px; }
.sdb .dicht .sd-ka .fa, .sdb .dicht .sd-ka .fu{ font-size: 13px; }
.eza.sdb .bv .dicht .sd-ka.leer{ min-height: 52px; }
.sdb .dicht .sdb-stapel{ gap: 7px; }
.eza.sdb .bv .sd-ka.auf{ box-shadow: 0 0 0 2px var(--lbf-text), var(--eza-tiefe-2); }
.sd-ka.auf .name{ font-size: 24px; line-height: 1.15; font-weight: 700; font-style: italic; overflow-wrap: anywhere; }
.sd-ka.auf small{ font-size: 12.5px; font-style: italic; color: var(--eza-text-2); }
.sdb-fuss{ flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; padding: 8px 2px 0; font-size: 12px; font-style: italic; color: var(--eza-text-2); }
.sdb-fuss > span{ flex: 1 1 260px; }
.eza .bv .sdb-fuss button{ min-height: 36px; font-size: 13px; font-weight: 700; font-style: normal; color: var(--lbf-akzent); }
.sdb-mehr{ align-self: center; flex: none; margin: 6px 0 0; padding: 7px 16px; border-radius: 18px; font-size: 14px; font-weight: 700; color: #fff; background: var(--lbf-akzent-grund); }
.sdb-pin{ position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: 16px; background: rgba(20, 4, 6, 0.6); }
.sdb-pin > form{ width: min(340px, 100%); max-height: 100%; overflow-y: auto; }
.sdb-ziffern{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px; }
.eza .bv .sdb-ziffern button{ min-height: 52px; justify-content: center; font-size: 20px; }
.sdb-punkte{ min-height: 34px; margin-top: 12px; text-align: center; font-size: 30px; line-height: 34px; letter-spacing: 0.2em; color: var(--lbf-akzent); }
`

export default function BildschirmApp() {
  const [token, setToken] = useState(lesen)
  const [grund, setGrund] = useState('')
  const weg = useCallback((text: string) => { merken(''); setGrund(text); setToken('') }, [])
  return (
    <>
      <style>{STIL}</style>
      <div className="eza sdb">{token ? <Schirm key={token} token={token} weg={weg} /> : <Koppeln grund={grund} fertig={t => { merken(t); setGrund(''); setToken(t) }} />}</div>
    </>
  )
}

function Koppeln({ grund, fertig }: { grund: string; fertig: (token: string) => void }) {
  useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })
  const [code, setCode] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  async function koppeln(e: React.FormEvent) {
    e.preventDefault()
    if (laeuft) return
    const c = codeSauber(code)
    if (!c) { setFehler('Der Code hat 8 Zeichen, zum Beispiel ABCD-EF23.'); return }
    setLaeuft(true)
    const r = await san<{ token: string }>('POST', 'bildschirm/koppeln', { code: c })
    setLaeuft(false)
    if (r.ok === true) fertig(r.d.token)
    else setFehler(r.grund === 'netz' ? 'Keine Verbindung. Gilt der Code danach nicht mehr, bitte einen neuen erzeugen.' : r.text)
  }
  return (
    <Seite titel="Bildschirm koppeln" unter="Sanitätsdienst">
      {grund && <p className="sd-band" role="status">{grund}</p>}
      <form className="eza-auf" onSubmit={koppeln}>
        <div className="eza-kicker">Code eingeben</div>
        <p className="eza-auf-zeile" style={{ marginTop: 8 }}>Die Leitung der Stelle erzeugt ihn in Responda: Sanitätsdienst, Tafel, Bildschirme.</p>
        <Feld label="Code" fehler={fehler}><input className="bv-eingabe" style={{ fontSize: 26, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', minHeight: 60 }} value={code} maxLength={11} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoFocus onChange={e => { setCode(e.target.value); setFehler('') }} /></Feld>
        <div className="eza-auf-tun"><button type="submit" className="eza-vor" disabled={laeuft || !code.trim()}>{laeuft ? 'Koppelt…' : 'Koppeln'}</button></div>
      </form>
      <Hinweis>Dieses Gerät zeigt danach die Tafel einer Behandlungsstelle mit Initialen. Stelle es so auf, dass Besucher sie nicht lesen können.</Hinweis>
    </Seite>
  )
}

/** Bildschirm wach halten, solange er zu sehen ist (wo der Browser es kann) */
function useWach() {
  useEffect(() => {
    type Sperre = { release: () => Promise<void> }
    const wl = (navigator as unknown as { wakeLock?: { request: (art: 'screen') => Promise<Sperre> } }).wakeLock
    if (!wl) return
    let da = true, sperre: Sperre | null = null
    const holen = () => { if (document.visibilityState === 'visible') wl.request('screen').then(s => { if (da) sperre = s; else void s.release() }).catch(() => { /* Akku schwach oder nicht erlaubt */ }) }
    holen()
    document.addEventListener('visibilitychange', holen)
    return () => { da = false; document.removeEventListener('visibilitychange', holen); void sperre?.release().catch(() => { /* schon frei */ }) }
  }, [])
}

/** Uhr nach der Zeit des Servers; das Gerät darf falsch gehen */
function Uhr({ versatz, unten }: { versatz: number; unten: string }) {
  const [, neu] = useState(0)
  useEffect(() => { const u = setInterval(() => neu(n => n + 1), 1000); return () => clearInterval(u) }, [])
  return <div className="sdb-uhr"><b>{uhrzeitBerlin(Date.now() + versatz)}</b><small>{unten}</small></div>
}

function Schirm({ token, weg }: { token: string; weg: (text: string) => void }) {
  useStatusleiste('--lbf-kopf', { statisch: true })
  useWach()
  const [stand, setStand] = useState<{ d: SchirmAntwort; um: number; versatz: number } | null>(null)
  const [halt, setHalt] = useState<{ titel: string; text: string } | null>(null)
  const [alt, setAlt] = useState(false)
  const letzte = useRef(0)

  useEffect(() => {
    let da = true, nr = 0, gilt = 0
    const holen = async () => {
      const n = ++nr
      const r = await san<SchirmAntwort>('POST', 'bildschirm/tafel', { token })
      // Langsames Netz: jede Antwort zählt, außer eine neuere ist schon da
      if (!da || n < gilt) return
      gilt = n
      if (r.ok === true) { const um = Date.now(); letzte.current = um; setHalt(null); setAlt(false); setStand({ d: r.d, um, versatz: serverZeit(r.d, um) - um }); return }
      if (r.grund === 'netz') { if (!letzte.current) setHalt({ titel: 'Keine Verbindung', text: 'Der Bildschirm versucht es weiter.' }); return }
      // Nichts mehr zeigen, sobald der Server Nein sagt
      setStand(null); letzte.current = 0
      if (r.grund === 'getrennt') weg('Dieser Bildschirm wurde getrennt. Für die weitere Nutzung bitte neu koppeln.')
      else setHalt({ titel: r.grund === 'beendet' ? 'Der Dienst ist beendet' : 'Keine Anzeige', text: r.grund === 'beendet' ? 'Nach einer Verlängerung erscheint die Tafel automatisch wieder.' : r.text })
    }
    void holen()
    const uhr = setInterval(() => { void holen() }, SCHIRM_TAKT_MS)
    const pruefen = setInterval(() => setAlt(letzte.current > 0 && Date.now() - letzte.current > SCHIRM_ALT_MS), 2000)
    const sicht = () => { if (document.visibilityState === 'visible') void holen() }
    document.addEventListener('visibilitychange', sicht)
    window.addEventListener('online', sicht)
    return () => { da = false; clearInterval(uhr); clearInterval(pruefen); document.removeEventListener('visibilitychange', sicht); window.removeEventListener('online', sicht) }
  }, [token, weg])

  const neuKoppeln = () => { if (confirm('Diesen Bildschirm beenden? Für die weitere Nutzung ist ein neuer Code erforderlich.')) weg('') }
  if (!stand) {
    return (
      <Seite titel="Bildschirm der Stelle" unter="Sanitätsdienst" statisch>
        <div className="sdb-rolle">{halt ? <div className="bv-notiz" role="status"><b>{halt.titel}</b><p>{halt.text}</p><p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={neuKoppeln}>Neu koppeln</button></p></div> : <Hinweis>Wird geladen …</Hinweis>}</div>
      </Seite>
    )
  }
  return <Tafelbild token={token} d={stand.d} versatz={stand.versatz} um={stand.um} alt={alt} neuKoppeln={neuKoppeln} />
}

interface Offen { id: string; name: string; bis: number }

function Tafelbild({ token, d, versatz, um, alt, neuKoppeln }: { token: string; d: SchirmAntwort; versatz: number; um: number; alt: boolean; neuKoppeln: () => void }) {
  const t = d.tafel
  const [offen, setOffen] = useState<Offen | null>(null)
  const [pinFuer, setPinFuer] = useState<TafelZeile | null>(null)
  const [meldung, setMeldung] = useState('')
  const [, tick] = useState(0)
  const rolle = useRef<HTMLDivElement>(null)
  const [weiter, setWeiter] = useState(0)

  useEffect(() => {
    if (!offen) return
    const u = setInterval(() => { if (Date.now() >= offen.bis) setOffen(null); else tick(n => n + 1) }, 500)
    const wegGehen = () => { if (document.visibilityState !== 'visible') setOffen(null) }
    document.addEventListener('visibilitychange', wegGehen)
    return () => { clearInterval(u); document.removeEventListener('visibilitychange', wegGehen) }
  }, [offen])
  useEffect(() => { if (!meldung) return; const u = setTimeout(() => setMeldung(''), 5000); return () => clearTimeout(u) }, [meldung])

  // Am Fernseher größer, wenn alles passt; passt es nicht, enger; reicht auch das nicht, sagt eine Zeile, wie viele
  // Patienten weiter unten stehen
  const zaehlen = useCallback(() => {
    const r = rolle.current
    if (!r) return
    const unten = r.getBoundingClientRect().bottom - 24
    setWeiter(Array.from(r.querySelectorAll('[data-patient]')).filter(x => x.getBoundingClientRect().top > unten).length)
  }, [])
  useLayoutEffect(() => {
    const r = rolle.current
    if (!r) return
    const passt = () => r.scrollHeight <= r.clientHeight + 1
    const messen = () => {
      const zoom = (z: number) => r.style.setProperty('--gross', String(z))
      r.classList.remove('dicht')
      const stufe = r.clientWidth >= 1500 ? [1.4, 1.3, 1.2, 1.1].find(z => { zoom(z); return passt() }) : undefined
      if (!stufe) {
        zoom(1)
        if (!passt()) {
          r.classList.add('dicht')
          // Enger, aber am Fernseher trotzdem so groß wie möglich
          if (r.clientWidth < 1500 || ![1.3, 1.2, 1.1].some(z => { zoom(z); return passt() })) zoom(1)
        }
      }
      zaehlen()
    }
    messen()
    window.addEventListener('resize', messen)
    return () => window.removeEventListener('resize', messen)
  }, [d, zaehlen])

  async function aufdecken(z: TafelZeile, pin: string): Promise<string> {
    const r = await san<{ name: string; sekunden: number }>('POST', 'bildschirm/name', { token, fall_id: z.id, pin })
    if (r.ok === true) { setOffen({ id: z.id, name: r.d.name, bis: Date.now() + r.d.sekunden * 1000 }); setPinFuer(null); return '' }
    if (r.grund === 'pin_noetig' && !pin) { setPinFuer(z); return '' }
    return r.text
  }
  const antippen = (z: TafelZeile) => {
    if (offen?.id === z.id) { setOffen(null); return }
    setOffen(null)
    if (d.pin) setPinFuer(z)
    else void aufdecken(z, '').then(f => { if (f) setMeldung(f) })
  }
  const kachel = (z: TafelZeile, oben: string) => (offen?.id === z.id
    ? <div key={z.id} data-patient><button type="button" className="sd-ka auf" onClick={() => setOffen(null)}><span className="ob"><span>{oben}</span><b>Nr. {z.nummer}</b></span><span className="name">{offen.name}</span><small>schließt in {Math.max(1, Math.ceil((offen.bis - Date.now()) / 1000))} s, Aufdecken wird protokolliert</small></button></div>
    : <div key={z.id} data-patient><FallKachel z={z} oben={oben} onClick={() => antippen(z)} /></div>)
  const sp = spalten(t), warten = sp[0], orte = sp.slice(1)
  const vollbild = typeof document !== 'undefined' && document.fullscreenEnabled
  const seit = uhrzeitBerlin(um + versatz)
  return (
    <Seite titel={t.stelle.name} unter={d.name === 'Bildschirm' ? 'Bildschirm der Stelle' : d.name} statisch
      rechts={<Uhr versatz={versatz} unten={`Stand ${seit}, Dienst bis ${t.stelle.bis}`} />}
      reiter={<KopfZahlen zahlen={[{ wert: String(t.zahlen.anwesend), name: 'Anwesend' }, { wert: String(t.zahlen.wartet), name: 'Wartet' }, { wert: t.zahlen.plaetze ? String(t.zahlen.frei) : '–', name: 'Plätze frei' }, { wert: String(t.jetztFaellig.length), name: 'Fällig' }, { wert: String(t.zahlen.draussen), name: 'Außerhalb' }]} />}>
      {alt && <p className="sd-band" role="alert" style={{ flex: 'none' }}><b>Keine Verbindung seit {seit}.</b> Das ist ein alter Stand. Bitte direkt am Patienten kontrollieren.</p>}
      {t.hinweis && <p className="sd-band" style={{ flex: 'none' }}>{t.hinweis}</p>}
      {t.viele.ueber && <p className="sd-band" style={{ flex: 'none' }}><b>Hohes Patientenaufkommen.</b> {t.viele.text}</p>}
      {meldung && <p className="sd-band" role="alert" style={{ flex: 'none' }}>{meldung}</p>}
      <div className="sdb-rolle" ref={rolle} onScroll={zaehlen}>
        {t.draussen.length > 0 && (
          <section className="sdb-kommt" aria-label="Außeneinsätze">
            <h2>Außeneinsätze<i>{t.draussen.length}, noch nicht eingetroffen</i></h2>
            {t.draussen.map(z => <div key={z.id} className="sd-reihe" data-patient><FallZeile z={z} /></div>)}
          </section>
        )}
        <div className="sdb-flaeche" style={{ gridTemplateColumns: `minmax(250px, 1.15fr) minmax(0, ${Math.max(1, Math.min(4, orte.length))}fr)` }}>
          <section className="sdb-spalte" aria-label="Wartebereich">
            <h2>{warten.titel}<i>{warten.zusatz}</i></h2>
            <div className="sdb-stapel">{warten.wartend!.map(z => kachel(z, z.kennzeichen || 'Wartet'))}</div>
          </section>
          <div className="sdb-orte">
            {orte.map(s => (
              <section key={s.id} className="sdb-spalte" aria-label={s.titel}>
                <h2>{s.titel}<i>{s.zusatz}</i></h2>
                <div className="sdb-stapel">
                  {s.wartend?.map(z => kachel(z, z.kennzeichen || 'Ohne Platz'))}
                  {s.plaetze?.map(x => (x.faelle.length ? x.faelle.map(z => kachel(z, x.name)) : <LeereKachel key={x.id} p={x} />))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
      {weiter > 0 && <p className="sdb-mehr" role="status">Weiter unten: {weiter} {weiter === 1 ? 'Patient' : 'Patienten'}</p>}
      <div className="sdb-fuss">
        <span>Antippen zeigt den Namen für 30 Sekunden und wird protokolliert. Keine Töne, keine Alarmierung.</span>
        {vollbild && <button type="button" onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { /* nicht erlaubt */ }) }}>Vollbild</button>}
        <button type="button" onClick={neuKoppeln}>Bildschirm beenden</button>
      </div>
      {pinFuer && <PinEingabe z={pinFuer} zu={() => setPinFuer(null)} pruefen={pin => aufdecken(pinFuer, pin)} />}
    </Seite>
  )
}

function PinEingabe({ z, zu, pruefen }: { z: TafelZeile; zu: () => void; pruefen: (pin: string) => Promise<string> }) {
  const [pin, setPin] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const rahmen = useRef<HTMLFormElement>(null)
  useEffect(() => { rahmen.current?.focus(); const u = setTimeout(zu, 60000); return () => clearTimeout(u) }, [zu])
  const dazu = (x: string) => { setPin(v => (v + x).slice(0, 8)); setFehler('') }
  async function weiter(e: React.FormEvent) {
    e.preventDefault()
    if (laeuft || pin.length < 4) return
    setLaeuft(true)
    const f = await pruefen(pin)
    if (f) { setLaeuft(false); setPin(''); setFehler(f) }
  }
  return (
    <div className="sdb-pin" onClick={e => { if (e.target === e.currentTarget) zu() }}>
      <form ref={rahmen} tabIndex={-1} className="eza-auf" role="dialog" aria-modal="true" aria-label={`PIN für den Namen von Nr. ${z.nummer}`} onSubmit={weiter}
        onKeyDown={e => { if (/^\d$/.test(e.key)) dazu(e.key); else if (e.key === 'Backspace') setPin(v => v.slice(0, -1)); else if (e.key === 'Escape') zu() }}>
        <div className="eza-kicker">PIN für den Namen von Nr. {z.nummer}</div>
        <div className="sdb-punkte" aria-label={`${pin.length} Ziffern eingegeben`}>{'•'.repeat(pin.length)}</div>
        {fehler && <p className="bv-fehltext" role="alert">{fehler}</p>}
        <div className="sdb-ziffern">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(x => <button key={x} type="button" className="eza-klein" onClick={() => dazu(x)}>{x}</button>)}
          <button type="button" className="eza-klein" aria-label="Schließen" onClick={zu}><Icon n="kreuz" /></button>
          <button type="button" className="eza-klein" onClick={() => dazu('0')}>0</button>
          <button type="submit" className="eza-klein voll" aria-label="Name zeigen" disabled={laeuft || pin.length < 4}><Icon n="haken" /></button>
        </div>
      </form>
    </div>
  )
}
