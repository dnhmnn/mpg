// Bausteine am Patienten (P7): Marke der Stufe, Zeile und Kachel der Tafel, Wahl der Stufe, Name auf Antippen.
// Die linke Kante trägt nur die Stufe, das Wort steht immer dabei; noch nicht eingeschätzt ist gestrichelt und ohne
// Farbe. Auf Zeile und Kachel steht nie ein Name.
import React, { useEffect, useRef, useState } from 'react'
import { OHNE_STUFE, STUFEN } from '../../lib/sanitaet/stufen'
import type { TafelPlatz, TafelZeile } from '../../lib/sanitaet/anzeige'
import type { StufeId } from '../../lib/sanitaet/typen'
import { Icon } from '../benutzer/bausteine'
import { san } from './api'
import { helferKurz, standZeile, stufeMarke, vorlesen, wegText, werText, type NameAntwort } from './patient'
import type { Eintrag } from './ohneNetz'
import { Sym, type SdProps } from './teile'

export function Marke({ stufe, gross }: { stufe: StufeId | ''; gross?: boolean }) {
  const s = stufeMarke(stufe)
  const klasse = `sd-marke${gross ? ' gross' : ''}`
  if (!s) return <span className={`${klasse} ohne`}>{OHNE_STUFE}</span>
  return <span className={klasse} style={{ background: s.farbe, color: s.schrift }}>{s.wort} <i>{s.farbname}</i></span>
}

/** Zahl und Einheit bleiben in einer Zeile („25 min“, „30 J.“) */
export const nb = (t: string) => t.replace(/(\d) (?=(min|h|J\.|Mon\.)( |,|$))/g, '$1\u00a0')

const kante = (stufe: StufeId | '') => ({ ['--kante' as string]: stufeMarke(stufe)?.farbe ?? 'transparent' }) as React.CSSProperties
const kantenKlasse = (z: { stufe: StufeId | '' }) => (z.stufe ? '' : ' ohne')

/** Zeile in „Jetzt fällig“, „Draußen“, Wartebereich, „Ohne Platz“ und „Protokoll offen“ */
export function FallZeile({ z, onClick, faellig, rechts, disabled }: { z: TafelZeile; onClick?: () => void; faellig?: boolean; rechts?: string; disabled?: boolean }) {
  const ort = rechts ?? (z.weg ? z.weg.ort : z.platz || (z.stand === 'wartet' ? 'Wartebereich' : 'Ohne Platz'))
  const inhalt = (
    <>
      <span className="nr">{z.nummer ? <><small>Nr.</small><b>{z.nummer}</b></> : <b className="neu">neu</b>}</span>
      <span className="tx">
        <span className="wer">{werText(z) ? <><b>{z.kurz}</b>{z.kurz && z.alter ? ', ' : ''}{nb(z.alter)}</> : <i>ohne Angaben</i>}{z.gleich && <em className="gleich">{z.gleich}</em>}</span>
        {z.beschwerde && <span className="be">{z.beschwerde}</span>}
        <span className="un"><Marke stufe={z.stufe} />{!faellig && !z.weg && <span>{nb(standZeile(z))}</span>}</span>
        {z.weg && <span className="dr-weg">{wegText(z.weg)}</span>}
        {faellig && z.faellig.map(t => <span key={t} className="fa">{nb(t)}</span>)}
      </span>
      {(ort || z.kennzeichen || z.zustaendig || z.weg?.trupp) && <span className="re">{ort}{z.weg?.trupp && <small>{z.weg.trupp}</small>}{z.kennzeichen && <small>{z.kennzeichen}</small>}{z.zustaendig && <small>{helferKurz(z.zustaendig)}</small>}</span>}
      {onClick && <Icon n="weiter" className="bv-pfeil" />}
    </>
  )
  const klasse = `sd-fz${kantenKlasse(z)}`
  return onClick
    ? <button type="button" className={klasse} style={kante(z.stufe)} onClick={onClick} disabled={disabled} aria-label={`${vorlesen(z)}, öffnen`}>{inhalt}</button>
    : <div className={klasse} style={kante(z.stufe)}>{inhalt}</div>
}

/** Inhalt einer belegten Kachel; auch auf dem Bildschirm der Stelle */
export function KachelInhalt({ z, oben, rechts }: { z: TafelZeile; oben: string; rechts?: string }) {
  return (
    <>
      <span className="ob"><span>{oben}</span><b className={z.nummer ? undefined : 'neu'}>{rechts ?? (z.nummer ? `Nr. ${z.nummer}` : 'neu')}</b></span>
      <span className="wer">{werText(z) ? <><b>{z.kurz}</b>{z.kurz && z.alter ? ', ' : ''}<span>{nb(z.alter)}</span></> : <b>{z.nummer ? `Nr. ${z.nummer}` : 'Neu aufgenommen'}</b>}{z.gleich && <em className="gleich">{z.gleich}</em>}</span>
      <Marke stufe={z.stufe} />
      {z.beschwerde && <span className="be">{z.beschwerde}</span>}
      {z.faellig.length ? z.faellig.map(t => <span key={t} className="fa">{nb(t)}</span>) : null}
      <span className="fu"><span>{nb(standZeile(z))}</span>{z.zustaendig && <small>{helferKurz(z.zustaendig)}</small>}</span>
    </>
  )
}

/** Belegte Kachel mit Kante; ohne onClick nur zum Lesen */
export function FallKachel({ z, oben, rechts, onClick, children }: { z: TafelZeile; oben: string; rechts?: string; onClick?: () => void; children?: React.ReactNode }) {
  const klasse = `sd-ka${kantenKlasse(z)}`
  const inhalt = children ?? <KachelInhalt z={z} oben={oben} rechts={rechts} />
  return onClick
    ? <button type="button" className={klasse} style={kante(z.stufe)} onClick={onClick} aria-label={vorlesen(z)}>{inhalt}</button>
    : <div className={klasse} style={kante(z.stufe)}>{inhalt}</div>
}

export function LeereKachel({ p, onClick }: { p: TafelPlatz; onClick?: () => void }) {
  const halt = p.gesperrt ? null : p.halt
  const inhalt = <><span className="ob"><span>{p.name}</span>{halt && <b>Nr. {halt.nummer}</b>}</span><i>{p.gesperrt ? 'gesperrt' : halt ? 'freigehalten' : 'frei'}</i>{halt && <small>{wegText(halt)}</small>}</>
  const klasse = `sd-ka leer${p.gesperrt ? ' zu' : ''}${halt ? ' halt' : ''}`
  return onClick && p.frei
    ? <button type="button" className={klasse} onClick={onClick} aria-label={halt ? `${p.name}, freigehalten für Nummer ${halt.nummer}, ${wegText(halt)}` : `${p.name}, frei, belegen`}>{inhalt}</button>
    : <div className={klasse}>{inhalt}</div>
}

/**
 * Stufe wählen, untereinander, ohne Vorwahl. jetzt: die geltende Stufe steht als Wort dabei, ist aber nicht gewählt.
 * abwaehlbar (Aufnahme): noch einmal antippen nimmt die Wahl zurück.
 */
export function StufenWahl({ wert, onChange, jetzt, abwaehlbar }: { wert: StufeId | ''; onChange: (s: StufeId | '') => void; jetzt?: StufeId | ''; abwaehlbar?: boolean }) {
  return (
    <div className="sd-stufen" role="radiogroup" aria-label="Stufe">
      {STUFEN.map(s => {
        const an = wert === s.id
        return (
          <button key={s.id} type="button" role="radio" aria-checked={an} className="sd-sw" style={{ ['--kante' as string]: s.farbe, ...(an ? { background: s.farbe, color: s.schrift } : {}) }}
            onClick={() => onChange(an && abwaehlbar ? '' : s.id)}>
            <b>{s.wort}</b><i>{s.farbname}{jetzt === s.id ? ', aktuell gültig' : ''}</i><span className="kr" aria-hidden="true">{an && <Icon n="haken" />}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Name auf Antippen: 30 Sekunden, dann wieder zu; auch beim Verlassen der App. Der Server protokolliert jedes Aufdecken. */
export function NameZeile({ fallId, hatName, unbekannt, melden, lokal }: { fallId: string; hatName: boolean; unbekannt: boolean; melden: SdProps['melden']; lokal?: Eintrag | null }) {
  const { name, rest, laeuft, zeigen, zu } = useName(fallId, melden, lokal)
  const da = name !== null
  return (
    <div className="sd-name">
      <Sym n="auge" />
      <span className="tx" aria-live="polite">
        {da ? <b>{[name.vorname, name.name].filter(Boolean).join(' ') || 'Kein Name eingetragen'}</b> : hatName ? <b aria-label="Name verdeckt">•••• ••••</b> : <b className="kein">{unbekannt ? 'Name unbekannt' : 'Kein Name eingetragen'}</b>}
        <small>{da ? `schließt in ${rest} s` : hatName ? (lokal ? 'Noch nicht übertragen' : 'Aufdecken wird protokolliert') : 'Eintragen unter „Angaben“'}</small>
      </span>
      {(hatName || da) && <button type="button" className="eza-klein" disabled={laeuft} onClick={() => { if (da) zu(); else void zeigen() }}>{da ? 'Verdecken' : laeuft ? 'Lädt…' : 'Zeigen'}</button>}
    </div>
  )
}

/** lokal: Die eigene Aufnahme liegt noch auf diesem Gerät, der Server kennt den Namen nicht */
export function useName(fallId: string, melden: SdProps['melden'], lokal?: Eintrag | null) {
  const [name, setName] = useState<NameAntwort | null>(null)
  const [rest, setRest] = useState(0)
  const [laeuft, setLaeuft] = useState(false)
  const da = useRef(true)
  useEffect(() => { da.current = true; return () => { da.current = false } }, [])
  useEffect(() => {
    if (!name) return
    const bis = Date.now() + name.sekunden * 1000
    const uhr = setInterval(() => { const r = Math.ceil((bis - Date.now()) / 1000); if (r <= 0) setName(null); else setRest(r) }, 250)
    const weg = () => { if (document.visibilityState !== 'visible') setName(null) }
    document.addEventListener('visibilitychange', weg)
    return () => { clearInterval(uhr); document.removeEventListener('visibilitychange', weg) }
  }, [name])
  async function zeigen(): Promise<NameAntwort | null> {
    if (lokal) {
      const n = { vorname: String(lokal.body.vorname ?? ''), name: String(lokal.body.name ?? ''), sekunden: 30 } as NameAntwort
      setRest(n.sekunden); setName(n)
      return n
    }
    setLaeuft(true)
    const r = await san<NameAntwort>('POST', `faelle/${encodeURIComponent(fallId)}/name`, {})
    if (!da.current) return null
    setLaeuft(false)
    if (r.ok === true) { setRest(r.d.sekunden); setName(r.d); return r.d }
    melden(r.text, true)
    return null
  }
  return { name, rest, laeuft, zeigen, zu: () => setName(null) }
}

export const PT_CSS = `
/* Marke der Stufe: Wort zuerst, Farbname dahinter */
.sd-marke{ display: inline-block; max-width: 100%; padding: 3px 9px; border-radius: 7px; font-size: 11px; font-weight: 700; line-height: 1.35; letter-spacing: 0.05em; text-transform: uppercase; box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.18); }
.sd-marke i{ margin-left: 3px; font-weight: 400; text-transform: none; letter-spacing: 0; white-space: nowrap; }
.sd-marke.ohne{ background: transparent; color: var(--eza-text-2); border: 1px dashed currentColor; box-shadow: none; padding: 2px 8px; }
.bv-kopf .sd-marke.ohne{ color: var(--lbf-kopf-text); }
.sd-marke.gross{ font-size: 13px; padding: 5px 11px; border-radius: 9px; }

/* Kante der Stufe links an Zeilen und Kacheln */
.sd-fz::before, .sd-ka:not(.leer)::before, .sd-sw::before{ content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 6px; background: var(--kante); }
.sd-fz.ohne::before, .sd-ka.ohne::before{ background: repeating-linear-gradient(180deg, var(--eza-text-2) 0 5px, transparent 5px 10px); opacity: 0.75; }

/* Zeile der Tafel */
.sd-reihe{ border-radius: 16px; overflow: hidden; background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%); background-color: var(--lbf-card); box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-1); }
.eza .bv .sd-fz{ position: relative; width: 100%; display: flex; align-items: flex-start; gap: 12px; padding: 12px 12px 12px 18px; text-align: left; color: var(--lbf-text); }
.sd-fz + .sd-fz{ border-top: 0.5px solid var(--eza-linie); }
.eza .bv button.sd-fz:active:not(:disabled){ background: rgba(var(--lbf-grau-rgb), 0.08); }
.eza .bv button.sd-fz:focus-visible{ outline-offset: -3px; }
.sd-fz .nr{ flex: 0 0 34px; text-align: center; }
.sd-fz .nr small{ display: block; font-size: 9px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--eza-text-2); }
.sd-fz .nr b{ display: block; margin-top: 2px; font-size: 22px; line-height: 1; font-style: italic; font-weight: 800; color: var(--lbf-akzent); }
.sd-fz .tx{ flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.sd-fz .wer, .sd-ka .wer{ font-size: 16px; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
.sd-fz .wer b, .sd-ka .wer b{ font-style: italic; }
.sd-fz .wer i{ font-weight: 400; font-size: 14px; color: var(--eza-text-2); }
.gleich{ display: inline-block; margin-left: 8px; padding: 0 6px; border-radius: 6px; border: 1px solid rgba(var(--lbf-rot-rgb), 0.35); font-size: 11px; line-height: 1.6; font-style: normal; font-weight: 700; color: var(--lbf-akzent); white-space: nowrap; vertical-align: 1px; }
.sd-fz .be, .sd-ka .be{ font-size: 14px; line-height: 1.3; overflow-wrap: anywhere; }
.sd-fz .un{ display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 13px; font-style: italic; color: var(--eza-text-2); }
.sd-fz .un .sd-marke{ font-style: normal; }
.sd-fz .fa, .sd-ka .fa{ font-size: 13px; line-height: 1.3; font-weight: 700; color: var(--lbf-akzent); }
.sd-fz .re{ flex: 0 1 auto; max-width: 34%; text-align: right; font-size: 13px; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
.sd-fz .re small{ display: block; margin-top: 3px; font-size: 12px; font-weight: 400; font-style: italic; color: var(--eza-text-2); }
.eza .bv .sd-fz > svg.bv-pfeil{ align-self: center; flex-shrink: 0; margin-left: -4px; }

/* Kachel: Platz mit Patient, frei oder gesperrt */
.sd-kacheln{ display: grid; grid-template-columns: repeat(auto-fill, minmax(152px, 1fr)); gap: 10px; }
.eza .bv .sd-ka{ position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-start; gap: 5px; min-height: 96px; min-width: 0; width: 100%; padding: 10px 12px 10px 17px; border-radius: 14px; text-align: left; color: var(--lbf-text);
  background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%); background-color: var(--lbf-card); box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-2); }
.eza .bv button.sd-ka{ transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza .bv button.sd-ka:active{ transform: translateY(1px); box-shadow: var(--eza-kante), var(--eza-gedrueckt); }
.sd-ka .ob{ width: 100%; display: flex; justify-content: space-between; gap: 8px; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--eza-text-2); }
.sd-ka .ob > span{ min-width: 0; overflow-wrap: anywhere; }
.sd-ka .ob b{ color: var(--lbf-akzent); white-space: nowrap; }
.sd-ka .fu{ width: 100%; margin-top: auto; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 8px; font-size: 13px; font-weight: 700; }
.sd-ka .fu small{ font-size: 12px; font-weight: 400; font-style: italic; color: var(--eza-text-2); }
.eza .bv .sd-ka.leer{ padding: 10px 12px; justify-content: space-between; border: 1px dashed rgba(var(--lbf-grau-rgb), 0.5); background: linear-gradient(180deg, var(--eza-papier-tief) 0%, var(--eza-papier-hell) 100%); box-shadow: inset 0 1px 3px rgba(var(--eza-sf), 0.08); }
.sd-ka.leer i{ font-size: 17px; font-weight: 700; color: var(--eza-papier-text); }
.eza .bv .sd-ka.zu{ border-style: solid; border-color: rgba(var(--lbf-grau-rgb), 0.3); background: repeating-linear-gradient(135deg, var(--eza-papier-tief) 0 9px, var(--eza-papier-hell) 9px 18px); }
.sd-ka.zu i{ font-size: 14px; font-style: normal; }
/* Für jemanden von im Außeneinsatz freigehalten: ein Vermerk, belegen geht trotzdem */
.eza .bv .sd-ka.leer.halt{ border-color: var(--lbf-akzent); border-width: 1.5px; }
.sd-ka.leer.halt i{ margin-top: auto; color: var(--lbf-akzent); font-size: 16px; line-height: 1.2; }
.sd-ka.leer.halt small{ font-size: 12px; font-style: italic; color: var(--eza-papier-text); }
.sd-fz .dr-weg{ font-size: 14px; line-height: 1.3; font-weight: 700; color: var(--lbf-text); }

/* Stufe wählen */
.sd-stufen{ display: grid; gap: 8px; }
.eza .bv .sd-sw{ position: relative; overflow: hidden; display: flex; align-items: center; gap: 8px; width: 100%; min-height: 52px; padding: 8px 12px 8px 20px; border-radius: 13px; text-align: left; color: var(--lbf-text);
  background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-klein-unten) 100%); background-color: var(--lbf-card); box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-1); }
.eza .bv .sd-sw::before{ width: 10px; }
.sd-sw b{ font-size: 15px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; }
.sd-sw i{ font-size: 13px; }
.sd-sw .kr{ margin-left: auto; width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--bv-feldrand); display: grid; place-items: center; flex-shrink: 0; }
.sd-sw[aria-checked="true"] .kr{ border-color: currentColor; }
.sd-sw .kr svg.bv-i{ width: 15px; height: 15px; }
.eza .bv .sd-sw[aria-checked="true"]{ box-shadow: 0 0 0 2px var(--lbf-text), var(--eza-tiefe-1); }

/* Name auf Antippen */
.sd-name{ display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; background: linear-gradient(180deg, var(--eza-papier-hell) 0%, var(--eza-papier) 100%); box-shadow: inset 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.1); }
.eza .bv .sd-name > svg.bv-i{ color: var(--lbf-akzent); flex-shrink: 0; }
.sd-name .tx{ flex: 1; min-width: 0; }
.sd-name b{ display: block; font-size: 17px; font-style: italic; overflow-wrap: anywhere; }
.sd-name b.kein{ font-size: 15px; }
.sd-name small{ display: block; margin-top: 2px; font-size: 12px; font-style: italic; color: var(--eza-papier-text); }

/* Band „hohes Patientenaufkommen“ und Hinweis zum Ende: ruhig, ohne Bewegung */
.sd-band{ margin: 0 0 14px; padding: 12px 14px; border-radius: 14px; font-size: 14px; line-height: 1.4; color: var(--lbf-text); background: var(--eza-papier); box-shadow: inset 4px 0 0 var(--lbf-akzent-grund); }

/* Tafel */
.eza .bv .sd-auf-knopf{ width: 100%; justify-content: center; min-height: 54px; font-size: 16px; border-radius: 16px; }
.sd-tafel > section > .eza-ab:first-child{ margin-top: 26px; }
@media (min-width: 900px){
  .sd-breit .bv-kopf-innen, .sd-breit .bv-innen{ max-width: 1240px; }
  .sd-tafel{ display: grid; grid-template-columns: minmax(340px, 5fr) 8fr; grid-template-rows: auto 1fr; column-gap: 30px; align-items: start; }
  .sd-tafel > .li{ grid-column: 1; }
  .sd-tafel > .pl{ grid-column: 2; grid-row: 1 / span 2; }
  .sd-tafel > section.pl > .eza-ab:first-child{ margin-top: 8px; }
}
.sd-kopfzeile{ margin: 12px 0 0 56px; font-size: 12px; font-style: italic; color: var(--lbf-kopf-text-2); }
.sd-kopfzeile b{ font-style: normal; font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--lbf-kopf-text); }
@media (max-width: 359px){ .sd-kopfzeile{ margin-left: 0; } }

/* Patient */
.sd-kopfmarke{ margin: 14px 0 0 56px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; font-size: 15px; font-weight: 700; color: var(--lbf-kopf-text); }
@media (max-width: 359px){ .sd-kopfmarke{ margin-left: 0; } }
.sd-zwoelf{ margin-top: 12px; }
.sd-tun{ display: grid; gap: 10px; margin-top: 18px; }
.eza .bv .sd-tun > button{ width: 100%; justify-content: center; min-height: 50px; }
.sd-wahl{ padding: 4px 0 14px; }
.eza .bv .sd-wahl .bv-seg{ white-space: normal; line-height: 1.2; padding: 8px 6px; min-height: 48px; }
.sd-wahl .bv-segmente{ grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); }
.sd-wahl p{ margin: 14px 2px 6px; font-size: 12px; font-style: italic; color: var(--eza-text-2); }
.sd-paar{ display: flex; gap: 8px; align-items: stretch; }
.sd-paar > .bv-eingabe{ flex: 1; min-width: 0; }
.sd-paar > .bv-segmente{ flex: 1.6; grid-template-columns: 1fr 1fr; }
.sd-aehnlich{ margin-top: 14px; padding: 12px 14px; border-radius: 14px; font-size: 14px; line-height: 1.4; background: var(--eza-papier); box-shadow: inset 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.12); }
.sd-aehnlich ul{ list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 6px; }
.sd-verlauf li.k{ padding: 16px 0 4px; border-bottom: 0; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--lbf-akzent); }
.sd-nummer{ display: block; margin-top: 10px; font-size: 64px; line-height: 1; font-weight: 800; font-style: italic; color: var(--lbf-akzent); }
.sd-code{ display: block; margin: 10px 0 0; font-size: clamp(34px, 10vw, 52px); line-height: 1.1; font-weight: 800; letter-spacing: 0.06em; color: var(--lbf-akzent); }
`
