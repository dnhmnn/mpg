// Arbeiten ohne Netz auf den Seiten (P8): Tafel und Patient mit dem Stand des Geräts, die Bänder darüber und die Seite
// „Wartet auf das Netz“. Gerechnet wird in ohneNetz.ts, gespeichert und übertragen in geraet.ts.
import { useRef, useState } from 'react'
import { uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import { Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { AbKopf } from '../einsaetze/tiefe'
import { zeitText } from './einrichten'
import type { Geraet } from './geraet'
import { bandText, fuerWen, inhalt, wartetAufAufnahme, wasText, type Eintrag } from './ohneNetz'
import { nummerText, type FallAntwort, type TafelAntwort } from './patient'
import { useLaden, useLangsam, useNachUebertragen, type SdProps } from './teile'

/** Mehrere arbeiten gleichzeitig: die Tafel fragt öfter nach als die übrigen Seiten */
export const TAFEL_TAKT_MS = 15000

/**
 * Tafel vom Server, darauf die eigenen Eingaben, die noch warten, mit der Uhr von jetzt. Ohne Antwort nach drei Sekunden
 * zeigt sie, was das Gerät weiß. alt: Der Stand ist nicht frisch, d.jetzt sagt, von wann.
 */
export function useTafel(stelleId: string, g: Geraet) {
  const r = useLaden<TafelAntwort>(`stellen/${encodeURIComponent(stelleId)}/tafel`, TAFEL_TAKT_MS, x => {
    if (x.ok === true) g.tafelMerken(stelleId, x.d)
    else if (x.status === 403 || x.status === 404) g.tafelWeg(stelleId)
  })
  useNachUebertragen(g, r.laden)
  const langsam = useLangsam(!r.d && !r.fehler), weg = r.fehler?.grund === 'netz'
  const d = r.d && !r.d.geraet ? r.d : r.d || weg || langsam ? g.tafel(stelleId) : null
  return { d, fehler: r.fehler, laden: r.laden, alt: weg || !r.d }
}

/** Ein Patient, ebenso. Noch nicht übertragene gibt es nur auf diesem Gerät; nach ihnen fragt niemand den Server. */
export function useFall(fallId: string, g: Geraet, taktMs = 0) {
  const neu = g.nochNichtDa(fallId)
  const r = useLaden<FallAntwort>(neu ? '' : `faelle/${encodeURIComponent(fallId)}`, taktMs, x => {
    if (x.ok === true) g.fallMerken(x.d.fall, x.d)
    else if (x.status === 403 || x.status === 404) g.fallWeg(fallId)
  })
  useNachUebertragen(g, r.laden)
  const langsam = useLangsam(!neu && !r.d && !r.fehler), weg = r.fehler?.grund === 'netz'
  // Einmal vom Gerät gezeigt, bleibt er stehen, bis die Antwort da ist (gerade erst übertragen)
  const gezeigt = useRef(false)
  const eigen = neu || weg || langsam || g.wartetZu(fallId) || (!r.d && !r.fehler && gezeigt.current) ? g.fall(fallId) : null
  if (eigen) gezeigt.current = true
  return { d: eigen ?? r.d, fehler: r.fehler, laden: r.laden, alt: neu || weg || !r.d }
}

/** Ohne Verbindung ist die Tafel ein alter Stand: deutlich, mit der Uhrzeit */
export function TafelAlt({ d, alt, g }: { d: TafelAntwort; alt: boolean; g: Geraet }) {
  if (!alt) return null
  const t = zeitMs(d.jetzt)
  return (
    <p className="sd-band" role="alert">
      <b>Keine Verbindung.</b> Stand {t === null ? 'unbekannt' : zeitText(d.jetzt, g.serverJetzt())}. Plätze und was andere eintragen, können sich geändert haben.
      {d.geraet ? ' Aufnahme, Außeneinsatz, Ersteinschätzung, Kontrolle, Notizen und Beenden sind weiter möglich.' : ''}
    </p>
  )
}

/** Was auf diesem Gerät wartet oder einen Menschen braucht; auf Start, Tafel und Patient */
export function WartetBand({ g, oeffne, fallId }: { g: Geraet; oeffne: SdProps['oeffne']; fallId?: string }) {
  const t = bandText(fallId ? g.liste().filter(e => e.fall_id === fallId) : g.liste(), { laeuft: g.laeuft, anmelden: g.anmelden, protokolle: fallId ? 0 : g.protokolle.length })
  if (!t) return null
  return <p className="sd-band" role={t.braucht ? 'alert' : 'status'}><b>{t.fett}</b>{t.rest && ` ${t.rest}`} <button type="button" className="sd-verweis" onClick={() => oeffne('wartet')}>Ansehen</button></p>
}

/** Alles, was dieses Gerät noch nicht losgeworden ist */
export function WartetSeite({ g, orgName, zurueck, oeffne, geheZu }: SdProps) {
  const l = g.liste(), jetzt = g.serverJetzt()
  const offene = l.filter(e => e.lage === 'braucht' || e.lage === 'abgelehnt' || e.lage === 'abgelaufen'), nummern = l.filter(e => e.lage === 'nummer'), warten = l.filter(e => e.lage === 'wartet')
  const zeile = (e: Eintrag) => <Zeile key={e.id} e={e} g={g} l={l} jetzt={jetzt} oeffne={oeffne} />
  return (
    <Seite titel="Noch auf dem Gerät" unter={orgName} zurueck={zurueck}>
      {g.anmelden && <p className="sd-band" role="alert"><b>Bitte neu anmelden.</b> Deine Anmeldung ist abgelaufen. Die Eingaben bleiben gespeichert und werden danach übertragen.</p>}
      {!l.length && !g.protokolle.length && <div className="bv-notiz"><b>Alles übertragen</b><p>Keine ausstehenden Eingaben auf diesem Gerät.</p></div>}
      {(offene.length > 0 || g.protokolle.length > 0) && <><AbKopf titel="Rückmeldung erforderlich" zahl={offene.length + g.protokolle.length} /><div className="sd-reihe sd-warte">
        {offene.map(zeile)}
        {g.protokolle.map(x => (
          <div key={x.fall_id} className="sd-wz"><b>Protokoll {nummerText(x.nummer)}</b><p>{x.text}</p>
            <div className="sd-knoepfe"><button type="button" className="eza-klein voll" onClick={() => geheZu(`/sanitaetsdienst/protokoll/${x.fall_id}`)}>Protokoll öffnen</button></div></div>
        ))}
      </div></>}
      {nummern.length > 0 && <><AbKopf titel="Nummern für das Patientenband" zahl={nummern.length} /><div className="sd-reihe sd-warte">{nummern.map(zeile)}</div></>}
      {warten.length > 0 && <>
        <AbKopf titel="Wartet auf das Netz" zahl={warten.length} />
        <button type="button" className="eza-vor" style={{ marginBottom: 14 }} disabled={g.laeuft} onClick={() => g.jetzt()}>{g.laeuft ? 'Überträgt…' : 'Jetzt übertragen'}</button>
        <div className="sd-reihe sd-warte">{warten.map(zeile)}</div>
        <Hinweis>Die Eingaben liegen nur auf diesem Gerät und werden automatisch übertragen, sobald Netz verfügbar ist. Nach 24 Stunden löscht das Gerät sie. Bitte so lange angemeldet bleiben.</Hinweis>
      </>}
    </Seite>
  )
}

const TROTZDEM: Partial<Record<Eintrag['art'], string>> = { beenden: 'Trotzdem beenden', angaben: 'Trotzdem ändern', 'zeit-berichtigen': 'Trotzdem berichtigen', 'ort-trupp': 'Trotzdem ändern' }

function Zeile({ e, g, l, jetzt, oeffne }: { e: Eintrag; g: Geraet; l: Eintrag[]; jetzt: number; oeffne: SdProps['oeffne'] }) {
  const [auf, setAuf] = useState(false)
  const drin = inhalt(e)
  const verwerfen = () => {
    const mit = e.art === 'aufnehmen' ? l.filter(x => x.fall_id === e.fall_id).length - 1 : 0
    if (e.lage === 'abgelaufen' || confirm(`${wasText(e)}: wirklich verwerfen? ${mit ? `Auch ${mit === 1 ? 'die weitere Eingabe' : `die ${mit} weiteren Eingaben`} zu diesem Patienten ${mit === 1 ? 'geht' : 'gehen'} dabei verloren.` : 'Die Eingabe geht verloren.'}`)) g.verwerfen(e.id)
  }
  if (e.lage === 'nummer') {
    return (
      <div className="sd-wz">
        <b className="gross">{nummerText(e.nummer)}</b><p>{e.body.draussen ? 'Außeneinsatz begonnen' : 'Aufgenommen'} um {uhrzeitBerlin(zeitMs(e.am) ?? jetzt)}{e.wem && ` (${e.wem})`}. Bitte auf das Patientenband schreiben.</p>
        {e.text && <p>{e.text}</p>}
        <div className="sd-knoepfe"><button type="button" className="eza-klein voll" onClick={() => g.verwerfen(e.id)}><Icon n="haken" />Erledigt</button><button type="button" className="eza-klein" onClick={() => oeffne('fall', { f: e.fall_id })}>Patient öffnen</button></div>
      </div>
    )
  }
  const text = e.lage === 'wartet' && wartetAufAufnahme(l, e) ? 'Wird übertragen, sobald die Aufnahme übertragen ist.' : e.text
  return (
    <div className="sd-wz">
      <b>{wasText(e)}</b><p>{zeitText(e.am, jetzt)} · {fuerWen(e, l, jetzt)} · {e.stelle}</p>
      {text && <p className={e.lage === 'wartet' ? undefined : 'warnt'}>{text}{e.jetzt && ` Jetzt am Server: ${e.jetzt.text}.`}</p>}
      {auf && <dl>{drin.map(x => <div key={x.name}><dt>{x.name}</dt><dd>{x.wert}</dd></div>)}</dl>}
      <div className="sd-knoepfe">
        {e.lage === 'braucht' && <button type="button" className="eza-klein voll" onClick={() => g.trotzdem(e.id)}>{TROTZDEM[e.art] ?? 'Trotzdem übertragen'}</button>}
        {e.lage === 'abgelehnt' && <button type="button" className="eza-klein voll" onClick={() => g.nochmal(e.id)}>Noch einmal</button>}
        {e.lage === 'braucht' && <button type="button" className="eza-klein" onClick={() => oeffne('fall', { f: e.fall_id })}>Patient öffnen</button>}
        {drin.length > 0 && <button type="button" className="eza-klein" aria-expanded={auf} onClick={() => setAuf(!auf)}>{auf ? 'Zuklappen' : 'Inhalt zeigen'}</button>}
        <button type="button" className="eza-klein" onClick={verwerfen}>{e.lage === 'abgelaufen' ? 'Zur Kenntnis genommen' : 'Verwerfen'}</button>
      </div>
    </div>
  )
}

export const NETZ_CSS = `
.sd-warte{ padding: 0 16px; }
.sd-wz{ padding: 14px 0; }
.sd-wz + .sd-wz{ border-top: 0.5px solid var(--eza-linie); }
.sd-wz b{ font-size: 16px; font-weight: 700; overflow-wrap: anywhere; }
.sd-wz b.gross{ font-size: 28px; font-style: italic; font-weight: 800; line-height: 1.1; color: var(--lbf-akzent); }
.sd-wz p{ margin: 3px 0 0; font-size: 13px; font-style: italic; color: var(--eza-text-2); overflow-wrap: anywhere; }
.sd-wz p.warnt{ color: var(--lbf-akzent); font-style: normal; }
.sd-wz dl{ margin: 10px 0 0; padding: 10px 12px; border-radius: 12px; background: var(--eza-papier); font-size: 14px; }
.sd-wz dl > div{ display: flex; gap: 10px; padding: 3px 0; }
.sd-wz dt{ flex: 0 0 96px; color: var(--eza-text-2); }
.sd-wz dd{ margin: 0; min-width: 0; overflow-wrap: anywhere; }
.sd-fz .nr b.neu, .sd-ka .ob b.neu{ font-size: 15px; }
`
