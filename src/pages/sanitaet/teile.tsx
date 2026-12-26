// Gemeinsames der Seiten des Sanitätsdienstes (P6): Laden mit Wiederholung, Störungen, Symbole, Stile „sd-“.
// Rahmen und Bausteine wie bei den Einsätzen (Seite, tiefe.tsx, EZA_CSS unter der Klasse .eza).
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { newId } from '../../lib/ids'
import { Hinweis } from '../benutzer/bausteine'
import { san, type Antwort, type Fehler } from './api'
import { SCHRITT_MS, type Geraet } from './geraet'
import { OHNE_NETZ } from './ohneNetz'
import type { FallVoll } from './patient'

export interface SdProps {
  /** Was dieses Gerät behält und nachreicht (Arbeiten ohne Netz) */
  g: Geraet
  wer: { id: string; name: string }
  orgName: string
  oeffne: (seite: string, p?: Record<string, string>) => void
  ersetze: (seite: string, p?: Record<string, string>) => void
  zurueck: () => void
  zurHub: () => void
  geheZu: (pfad: string) => void
  /** App „Einsätze“ gebucht */
  einsatzFrei: boolean
  melden: (text: string, fehler?: boolean) => void
}

/** So oft fragt eine offene Seite nach (Dienstliste, Anfragen); im Hintergrund gar nicht. */
export const TAKT_MS = 30000

/**
 * Lesen über eine Route: beim Öffnen, beim Zurückkommen aus dem Hintergrund und im Takt. Ohne Netz bleibt der letzte
 * Stand stehen (fehler sagt es dazu); lehnt der Server ab, verschwindet er. Eine überholte Antwort zählt nicht.
 * pfad leer: gerade nichts zu laden. bei: jede geltende Antwort, um sie auf dem Gerät zu behalten oder zu vergessen.
 */
export function useLaden<T>(pfad: string, taktMs = 0, bei?: (r: Antwort<T>) => void): { d: T | null; fehler: Fehler | null; laden: () => Promise<void> } {
  const merken = useRef(bei)
  merken.current = bei
  const [stand, setStand] = useState<{ pfad: string; d: T | null; fehler: Fehler | null }>({ pfad, d: null, fehler: null })
  const nr = useRef(0), gilt = useRef(0), da = useRef(true)
  const laden = useCallback(async () => {
    if (!pfad) return
    const n = ++nr.current
    const r = await san<T>('GET', pfad)
    if (!da.current || n < gilt.current) return
    gilt.current = n
    merken.current?.(r)
    setStand(vorher => {
      const alt = vorher.pfad === pfad ? vorher.d : null
      if (r.ok === true) return { pfad, d: r.d, fehler: null }
      return { pfad, d: r.grund === 'netz' ? alt : null, fehler: r }
    })
  }, [pfad])
  useEffect(() => {
    da.current = true
    void laden()
    const sicht = () => { if (document.visibilityState === 'visible') void laden() }
    document.addEventListener('visibilitychange', sicht)
    const uhr = taktMs ? setInterval(sicht, taktMs) : null
    return () => { da.current = false; document.removeEventListener('visibilitychange', sicht); if (uhr) clearInterval(uhr) }
  }, [laden, taktMs])
  return stand.pfad === pfad ? { d: stand.d, fehler: stand.fehler, laden } : { d: null, fehler: null, laden }
}

/**
 * Etwas am Server tun, ein Schritt nach dem anderen (laeuft sperrt die Knöpfe). Ohne Antwort ist offen, ob es
 * angekommen ist: Das sagt die Meldung, und die Seite lädt danach neu.
 */
export function useTun(melden: SdProps['melden'], danach?: () => void | Promise<void>, ohneNetz?: { ms: number; geht: (was: string) => boolean }) {
  const ohne = useRef(ohneNetz)
  ohne.current = ohneNetz
  const [laeuft, setLaeuft] = useState('')
  const frei = useRef(true)
  const tun = useCallback(async <T,>(was: string, pfad: string, body: Record<string, unknown>, ok?: string): Promise<Antwort<T> | null> => {
    if (!frei.current) return null
    frei.current = false
    setLaeuft(was)
    try {
      // Geht der Schritt auch ohne Netz, wartet niemand lange auf eine Antwort, und die Meldung kommt danach
      const kann = !!ohne.current?.geht(was)
      const r = await san<T>('POST', pfad, body, kann ? ohne.current!.ms : undefined)
      if (r.ok === true) { if (ok) melden(ok) }
      else if (kann && r.grund === 'netz') return r
      else melden(r.grund === 'netz' ? 'Keine Verbindung. Bitte ansehen, ob es angekommen ist, und sonst noch einmal versuchen.' : r.text, true)
      await danach?.()
      return r
    } finally {
      frei.current = true
      setLaeuft('')
    }
  }, [melden, danach])
  return { tun, laeuft }
}

/**
 * Ein Schritt am Patienten. Jeder trägt eine Kennung: Ging nur die Antwort verloren und jemand tippt noch einmal
 * dasselbe, zählt es am Server trotzdem einmal. Ohne Netz bleiben Einschätzen, Nachsehen, Notiz, Angaben und Beenden auf
 * dem Gerät und gehen später raus (geraet.ts); alles andere sagt, dass es Netz braucht.
 */
const OHNE = { ms: SCHRITT_MS, geht: (was: string) => OHNE_NETZ.includes(was) }
export function useSchritt(melden: SdProps['melden'], g: Geraet, danach?: () => void | Promise<void>) {
  const { tun, laeuft } = useTun(melden, danach, OHNE)
  const offen = useRef<{ was: string; vorgang: string } | null>(null)
  const schritt = useCallback(async <T,>(fallId: string, name: string, body: Record<string, unknown>, ok?: string): Promise<Antwort<T> | null> => {
    const was = JSON.stringify([fallId, name, { ...body, version: 0 }])
    if (offen.current?.was !== was) offen.current = { was, vorgang: newId() }
    const vorgang = offen.current.vorgang
    const sichern = (): Antwort<T> => {
      const s = g.schrittSichern(fallId, name, vorgang, body)
      if (s.ok === false) { melden(s.text, true); return { ok: false, status: 0, grund: s.grund, text: s.text, d: {} } }
      offen.current = null
      melden('Auf dem Gerät gesichert. Wird übertragen, sobald wieder Netz verfügbar ist.')
      return { ok: true, d: {} as T }
    }
    const kann = OHNE_NETZ.includes(name)
    // Liegt zu diesem Patienten schon etwas, reiht sich alles Weitere dahinter ein
    if (kann && (g.leitungWeg || g.wartetZu(fallId) || g.nochNichtDa(fallId))) { const r = sichern(); void g.uebertrage(); return r }
    if (!kann && !(await g.vorher(fallId))) {
      const text = 'Das geht nur mit Netz: Zuerst müssen deine wartenden Eingaben zu diesem Patienten übertragen sein.'
      melden(text, true)
      return { ok: false, status: 0, grund: 'netz', text, d: {} }
    }
    const r = await tun<T>(name, `faelle/${encodeURIComponent(fallId)}/${name}`, { ...body, vorgang }, ok)
    if (r?.ok === false && r.grund === 'netz' && kann) return sichern()
    if (r && (r.ok === true || r.grund !== 'netz')) offen.current = null
    const neu = r?.ok ? (r.d as { fall?: FallVoll } | null)?.fall : undefined
    if (neu) g.fallMerken(neu)
    return r
  }, [tun, g, melden])
  return { schritt, laeuft }
}

/** Nach dieser Zeit ohne Antwort zeigt die Seite, was das Gerät weiß */
export function useLangsam(laedt: boolean, ms = 3000): boolean {
  const [lang, setLang] = useState(false)
  useEffect(() => {
    if (!laedt) { setLang(false); return }
    const uhr = setTimeout(() => setLang(true), ms)
    return () => clearTimeout(uhr)
  }, [laedt, ms])
  return laedt && lang
}

/** Neu laden, sobald Wartendes am Server angekommen ist */
export function useNachUebertragen(g: Geraet, laden: () => Promise<void>) {
  const n = g.uebertragen, vorher = useRef(n)
  useEffect(() => { if (n !== vorher.current) { vorher.current = n; void laden() } }, [n, laden])
}

/** Statt des Inhalts: noch nicht eingerichtet, nicht freigeschaltet, kein Zugang, keine Verbindung. */
export function Stoerung({ f, nochmal }: { f: Fehler; nochmal: () => void }) {
  // Ohne den Hook am Server kennt PocketBase den Weg nicht (404 ohne Grund)
  const fehlt = f.grund === 'nicht_eingerichtet' || (f.status === 404 && !f.grund)
  const titel = fehlt ? 'Noch nicht eingerichtet' : f.grund === 'netz' ? 'Keine Verbindung' : f.grund === 'modul' ? 'Nicht freigeschaltet' : 'Kein Zugang'
  const text = fehlt ? 'Der Sanitätsdienst wird am Server gerade eingerichtet. Sobald er bereit ist, erscheint er hier von selbst.'
    : f.grund === 'netz' ? 'Die Angaben konnten nicht geladen werden.' : f.text
  return (
    <div className="bv-notiz" role="alert">
      <b>{titel}</b>
      <p>{text}</p>
      {(f.grund === 'netz' || fehlt) && <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={nochmal}>Erneut laden</button></p>}
    </div>
  )
}

/** Über dem Inhalt, wenn der gezeigte Stand nicht frisch ist */
export function Veraltet({ f }: { f: Fehler | null }) {
  return f ? <p className="sd-veraltet" role="status">Keine Verbindung. Du siehst den letzten geladenen Stand.</p> : null
}

export const Laedt = () => <Hinweis oben>Wird geladen …</Hinweis>

export type SymName = 'stelle' | 'ort' | 'uhr' | 'plus' | 'person' | 'liste' | 'protokoll' | 'verlauf' | 'einsatz' | 'schirm' | 'auge' | 'liege' | 'papier'
const SYM: Record<SymName, React.ReactNode> = {
  stelle: <><path d="M3 11l9-7 9 7" /><path d="M5 11v9h14v-9" /><path d="M10 20v-5h4v5" /></>,
  ort: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  uhr: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  person: <><circle cx="10" cy="8" r="4" /><path d="M3 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 4 1.5" /><path d="M19 14v8M15 18h8" /></>,
  liste: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></>,
  protokoll: <><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
  verlauf: <><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4h4" /><path d="M12 8v4l3 2" /></>,
  papier: <><path d="M7 8V3.5h10V8" /><path d="M7 17H4.5a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1H17" /><path d="M7 14h10v6.5H7z" /></>,
  schirm: <><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M9 20h6M12 16v4" /></>,
  auge: <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.6" /></>,
  liege: <><path d="M3 6v12M3 15h18v3" /><path d="M21 15v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.8" /></>,
  einsatz: <><path d="M8 4h8M9 4v3M15 4v3" /><rect x="5" y="7" width="14" height="13" rx="2" /><path d="M12 10.5v6M9 13.5h6" /></>,
}
export function Sym({ n }: { n: SymName }) {
  return <svg className="bv-i" viewBox="0 0 24 24" aria-hidden="true">{SYM[n]}</svg>
}

export const SD_CSS = `
.sd-veraltet{ margin: 0 2px 14px; padding: 10px 14px; border-radius: 12px; font-size: 13px; font-style: italic; color: var(--lbf-akzent); background: var(--eza-papier); }
/* Zwei Felder nebeneinander, am schmalen Telefon untereinander */
.sd-zwei{ display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px 12px; align-items: start; }
.eza .bv .sd-zwei > .bv-feld{ min-width: 0; margin-top: 0; }
.sd-zwei > .bv-feld .bv-eingabe{ width: 100%; min-width: 0; }
.sd-knoepfe{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.eza .bv .sd-verweis{ font: inherit; font-weight: 700; color: var(--lbf-akzent); text-decoration: underline; text-underline-offset: 2px; }

/* Zeile in einer Anfrage: Name, darunter die Knöpfe */
.sd-anfrage{ padding: 14px 0; border-bottom: 0.5px solid var(--eza-linie); }
.sd-anfrage:last-child{ border-bottom: 0; }
.sd-anfrage b{ display: block; font-size: 17px; font-style: italic; font-weight: 700; overflow-wrap: anywhere; }
.sd-anfrage .sd-knoepfe{ margin-top: 10px; }

/* Ankreuzen (Personen eintragen) */
.sd-kreuz{ width: 24px; height: 24px; border-radius: 7px; border: 2px solid var(--bv-feldrand); flex-shrink: 0; display: grid; place-items: center; color: transparent; background: var(--lbf-card); }
.sd-kreuz svg.bv-i{ width: 16px; height: 16px; }
[aria-checked="true"] > .sd-kreuz{ border-color: var(--lbf-akzent-grund); background: var(--lbf-akzent-grund); color: #fff; }

/* Plätze je Bereich */
.sd-bereich{ display: flex; align-items: baseline; gap: 8px; margin: 22px 2px 10px; }
.sd-bereich b{ font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.sd-bereich em{ font-size: 12px; color: var(--eza-text-2); }
.sd-plaetze{ display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
.eza .bv .sd-platz{ display: flex; flex-direction: column; justify-content: center; align-items: stretch; min-height: 54px; padding: 8px 10px; border-radius: 12px; text-align: left; border: 1px solid rgba(var(--lbf-rot-rgb), 0.16); color: var(--lbf-text); min-width: 0;
  background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-klein-unten) 100%); background-color: var(--lbf-card); box-shadow: var(--eza-licht), 0 1px 2px rgba(var(--eza-sf), 0.08); }
.sd-platz b{ display: block; font-size: 14px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sd-platz small{ display: block; margin-top: 1px; font-size: 11px; font-style: italic; color: var(--eza-text-2); }
.eza .bv .sd-platz[aria-expanded="true"]{ border-color: var(--lbf-akzent); box-shadow: inset 0 0 0 1px var(--lbf-akzent); }
.eza .bv .sd-platz.zu{ background: var(--eza-papier); border-style: dashed; box-shadow: none; }
.sd-platz.zu b{ text-decoration: line-through; text-decoration-thickness: 1px; }
.sd-platz-auf{ grid-column: 1 / -1; padding: 14px; border-radius: 14px; background: var(--eza-papier); box-shadow: inset 0 1px 3px rgba(var(--eza-sf), 0.10); }
.sd-platz-auf .bv-feld:first-child{ margin-top: 0; }
.sd-dazu{ margin-top: 14px; padding: 14px; border-radius: 16px; background: var(--eza-papier); box-shadow: inset 0 1px 3px rgba(var(--eza-sf), 0.10); }
.sd-dazu > .bv-feld:first-child{ margin-top: 0; }
.sd-anzahl{ display: flex; align-items: center; gap: 10px; }
.sd-anzahl output{ min-width: 34px; text-align: center; font-size: 22px; font-weight: 800; color: var(--lbf-akzent); }
.eza .bv .sd-anzahl button{ width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: var(--lbf-akzent); border: 1px solid rgba(var(--lbf-rot-rgb), 0.16); background: var(--lbf-card); font-size: 22px; font-weight: 700; line-height: 1; }
.eza .bv .sd-anzahl button:disabled{ opacity: 0.4; }

/* Zielzeiten und Intervalle: je Stufe eine Zeile, Wort vor der Farbe */
.sd-ziele{ padding: 4px 14px 14px; }
.sd-ziele-kopf, .sd-stufe{ display: grid; grid-template-columns: minmax(0, 1fr) 84px 84px; gap: 10px; align-items: center; }
.sd-ziele-kopf{ padding: 12px 0 8px; font-size: 11px; font-weight: 700; line-height: 1.25; color: var(--eza-text-2); text-align: center; }
.sd-stufe{ padding: 8px 0; border-top: 0.5px solid var(--eza-linie); }
.sd-stufe > b{ display: flex; align-items: center; gap: 10px; font-size: 15px; min-width: 0; line-height: 1.2; }
.sd-farbe{ width: 6px; align-self: stretch; min-height: 34px; border-radius: 3px; flex-shrink: 0; }
.sd-stufe .bv-eingabe{ width: 100%; min-width: 0; text-align: center; padding-left: 4px; padding-right: 4px; font-weight: 700; }
.sd-stufe .bv-eingabe::placeholder{ font-weight: 400; font-size: 13px; }
@media (max-width: 359px){ .sd-ziele-kopf, .sd-stufe{ grid-template-columns: minmax(0, 1fr) 66px 66px; gap: 8px; } .sd-stufe > b{ gap: 7px; } }
.sd-stufe.lang{ grid-template-columns: minmax(0, 1fr) 84px; }
.sd-stufe:first-child{ border-top: 0; }
.sd-lang b{ display: block; font-size: 15px; line-height: 1.25; }
.sd-lang small{ display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.35; font-style: italic; color: var(--eza-text-2); }
.sd-stufe .bv-eingabe:disabled, .sd-feste .bv-eingabe:disabled{ opacity: 1; color: var(--lbf-text); -webkit-text-fill-color: var(--lbf-text); box-shadow: none; background: transparent; border-color: transparent; }
.sd-anders{ grid-column: 1 / -1; font-size: 12px; font-style: italic; color: var(--lbf-akzent); }
.sd-kurz .bv-eingabe{ max-width: 130px; }
.sd-verlauf.sd-verlauf{ list-style: none; margin: 0; padding: 4px 14px; }
.sd-verlauf li{ padding: 10px 0; border-bottom: 0.5px solid var(--eza-linie); font-size: 14px; line-height: 1.35; overflow-wrap: anywhere; }
.sd-verlauf li:last-child{ border-bottom: 0; }
.sd-verlauf small{ display: block; margin-top: 2px; font-size: 12px; font-style: italic; color: var(--eza-text-2); }
`
