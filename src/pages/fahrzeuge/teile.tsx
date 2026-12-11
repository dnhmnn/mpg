// Gemeinsame Teile der App Fahrzeuge: Eigenschaften der Seiten, Symbole, Zeilen für Fahrzeuge, Fahrten und Mängel,
// ruhige Hinweise „noch nicht eingerichtet“.
import React from 'react'
import { fahrzeugLage, type FahrzeugLage } from '../../lib/einsatzdoku/fahrzeuge'
import { letzterStand, type WirksameFahrt } from '../../lib/einsatzdoku/kilometer'
import { tausender, txt } from '../../lib/einsatzdoku/text'
import type { EdRechte } from '../../lib/einsatzdoku/rechte'
import type { EdFahrt, EdFahrzeug, EdMangel } from '../../lib/einsatzdoku/typen'
import type { User } from '../../types'
import { Icon } from '../benutzer/bausteine'
import type { FahrzeugDaten } from './daten'
import { entwurfDarf, fahrtLage, fahrtTitel, istEntwurf, istProbeFahrt, kmText, LAGE_MARKE, mangelKlasse, mangelStatusName, schwereName, zeitraumText, zeitText } from './rechnung'

export interface FzProps {
  d: FahrzeugDaten
  user: User | null
  r: EdRechte
  orgName: string
  /** Darf Fahrzeuge verwalten (Leitung, Recht fahrzeuge_verwalten, Supervisor) */
  verwalten: boolean
  /** Wer schreibt (für die Prüfungen vorab; durchgesetzt wird am Server) */
  wer: { id: string; name: string; verwalten: boolean }
  /** Unterseite öffnen (Zurück führt hierher zurück) */
  oeffne: (seite: string, p?: Record<string, string>) => void
  /** Aktuelle Unterseite ersetzen (nach dem Speichern) */
  ersetze: (seite: string, p?: Record<string, string>) => void
  zurueck: () => void
  zurHub: () => void
}

/**
 * Darf diese Person einen automatischen Entwurf ausfüllen oder herausnehmen? Wer Fahrzeuge oder Einsätze verwaltet, die
 * Leitung, oder wer bei diesem Einsatz auf diesem Fahrzeug eingetragen ist (eigene Einsatzzeiten). Der Server prüft dasselbe.
 */
export function darfEntwurf(p: Pick<FzProps, 'r' | 'user' | 'd'>, f: Partial<EdFahrt> | null | undefined): boolean {
  return entwurfDarf(f, { fahrzeugeVerwalten: p.r.fahrzeugeVerwalten, fuehrung: p.r.fuehrung, leitung: p.user?.role === 'admin' }, p.d.eigeneZeiten || [])
}

export const LAGE_NAME: Record<FahrzeugLage, string> = { einsatzbereit: 'Einsatzbereit', mangel: 'Mit Mangel', nicht_einsatzbereit: 'Nicht einsatzbereit' }

type SymName = 'fahrzeug' | 'fahrt' | 'mangel' | 'plus' | 'liste' | 'pruefen' | 'buch' | 'stift' | 'stopp' | 'druck' | 'datei'

/** Kleine Linien-Symbole der Fahrzeuge */
export function Sym({ n, gross }: { n: SymName; gross?: boolean }) {
  const p: Record<SymName, React.ReactNode> = {
    fahrzeug: <><path d="M3 16V8h11v8" /><path d="M14 11h4l3 3v2h-7" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></>,
    fahrt: <><path d="M4 19h16" /><path d="M12 4v3M12 10v3M12 16v2" /><path d="M6 19L9 5M18 19L15 5" /></>,
    mangel: <><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17h.01" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    liste: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
    pruefen: <><path d="M9 11l2 2 4-4" /><rect x="4" y="4" width="16" height="16" rx="3" /></>,
    buch: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /><path d="M9 8h6" /></>,
    stift: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></>,
    stopp: <><rect x="6" y="6" width="12" height="12" rx="2" /></>,
    druck: <><path d="M7 9V3h10v6" /><rect x="4" y="9" width="16" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
    datei: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><path d="M12 11v6M9 14l3 3 3-3" /></>,
  }
  const g = gross ? 24 : 22
  return <svg width={g} height={g} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[n]}</svg>
}

export function ZeilenSym({ n }: { n: SymName }) {
  return <span className="fz-z-icon"><Sym n={n} /></span>
}

/** Ruhiger Hinweis, solange die Sammlungen am Server fehlen oder noch gesperrt sind */
export function NichtEingerichtet({ was, oben }: { was: string; oben?: boolean }) {
  return (
    <div className="bv-notiz" style={{ marginTop: oben ? 4 : 0 }}>
      <b>{was} ist noch nicht eingerichtet</b>
      <p>Fahrzeuge und Fahrtenbuch werden am Server gerade eingerichtet. Sobald sie bereit sind, erscheint hier alles von selbst.</p>
    </div>
  )
}

export function KeineVerbindung({ nochmal }: { nochmal: () => void }) {
  return (
    <div className="bv-notiz">
      <b>Keine Verbindung</b>
      <p>Die Daten konnten nicht geladen werden.</p>
      <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={nochmal}>Erneut laden</button></p>
    </div>
  )
}

/** Eine Zeile für ein Fahrzeug: Strich nach der Lage (nur Anzeige), Funkrufname, letzter Stand, Marke. */
export function FahrzeugZeile({ fz, d, onClick }: { fz: EdFahrzeug; d: FahrzeugDaten; onClick: () => void }) {
  const lage = fahrzeugLage(fz.id, d.maengel)
  const stand = fz.ohne_km ? null : letzterStand(d.wirksame, fz.id)
  const laeuft = d.wirksame.some(f => f.fahrzeug_id === fz.id && !f.ende && f.art !== 'zaehlerstand' && !istEntwurf(f))
  const unter = [fz.funkrufname, fz.kennzeichen].filter(Boolean).join(' · ')
  return (
    <button type="button" className="bv-z" onClick={onClick}>
      <span className={`fz-strich ${fz.archiviert ? 'archiviert' : lage.lage}`} aria-hidden="true" />
      <span className="bv-tx">
        <b>{fz.name}</b>
        {unter && <small>{unter}</small>}
        {stand && <small className="fz-zeit">Stand {tausender(stand.km)} km</small>}
      </span>
      <span className="fz-marken">
        {fz.archiviert ? <span className="fz-marke">Archiviert</span> : lage.lage !== 'einsatzbereit' && (
          <span className={`fz-marke ${lage.lage}`}>{lage.lage === 'nicht_einsatzbereit' ? 'Nicht einsatzbereit' : lage.offen === 1 ? '1 Mangel' : `${lage.offen} Mängel`}</span>
        )}
        {laeuft && !fz.archiviert && <span className="fz-marke laeuft">Fahrt läuft</span>}
      </span>
      <Icon n="weiter" className="bv-pfeil" />
    </button>
  )
}

/** Eine Zeile für eine Fahrt: Titel, Fahrzeug und Fahrer, Zeitraum, Kilometer; Marke nach dem Stand. */
export function FahrtZeile({ f, fz, mitFahrzeug, onClick, knopf }: {
  f: WirksameFahrt | EdFahrt; fz: Partial<EdFahrzeug> | null; mitFahrzeug?: boolean; onClick: () => void; knopf?: React.ReactNode
}) {
  const lage = fahrtLage(f, fz)
  const entwurf = lage === 'entwurf'
  const probe = istProbeFahrt(f)
  const wer = [mitFahrzeug ? f.fahrzeug_name : '', f.art === 'zaehlerstand' || entwurf ? '' : f.fahrer_name].filter(Boolean).join(' · ')
  const inhalt = (
    <>
      <span className={`fz-strich ${lage}`} aria-hidden="true" />
      <span className="bv-tx">
        <b>{fahrtTitel(f)}</b>
        {wer && <small>{wer}</small>}
        <small className="fz-zeit">{f.art === 'zaehlerstand' ? zeitText(f.beginn) : zeitraumText(f.beginn, f.ende)}</small>
        {entwurf ? <small className="fz-entwurf-text">Automatisch, Kilometer fehlen</small> : kmText(f) && <small>{kmText(f)}</small>}
      </span>
      {(probe || (lage !== 'offen' && !(knopf && (lage === 'laeuft' || entwurf)))) && (
        <span className="fz-marken">
          {probe && <span className="fz-marke probe">Probe</span>}
          {lage !== 'offen' && !(knopf && (lage === 'laeuft' || entwurf)) && <span className={`fz-marke ${lage}`}>{LAGE_MARKE[lage]}</span>}
        </span>
      )}
    </>
  )
  if (knopf) {
    return (
      <div className="bv-z fz-mit-knopf">
        <button type="button" className="fz-zeile-knopf" onClick={onClick}>{inhalt}</button>
        {knopf}
      </div>
    )
  }
  return (
    <button type="button" className="bv-z" onClick={onClick}>
      {inhalt}
      <Icon n="weiter" className="bv-pfeil" />
    </button>
  )
}

/** Eine Zeile für einen Mangel: Strich nach Schwere (erledigt grün), Fahrzeug, Beschreibung, gemeldet am, Status. */
export function MangelZeile({ m, mitFahrzeug, onClick }: { m: EdMangel; mitFahrzeug?: boolean; onClick: () => void }) {
  const k = mangelKlasse(m)
  const titel = [mitFahrzeug ? m.fahrzeug_name : '', schwereName(m.schwere)].filter(Boolean).join(' · ')
  return (
    <button type="button" className="bv-z" onClick={onClick}>
      <span className={`fz-strich ${k}`} aria-hidden="true" />
      <span className="bv-tx">
        <b>{titel || 'Mangel'}</b>
        <small className="fz-zwei">{m.beschreibung}</small>
        <small className="fz-zeit">Gemeldet {zeitText(m.created)}{m.gemeldet_von_name ? ` von ${m.gemeldet_von_name}` : ''}</small>
      </span>
      <span className="fz-marken"><span className={`fz-marke ${k === 'schwer' ? 'schwer' : txt(m.status)}`}>{mangelStatusName(m.status)}</span></span>
      <Icon n="weiter" className="bv-pfeil" />
    </button>
  )
}
