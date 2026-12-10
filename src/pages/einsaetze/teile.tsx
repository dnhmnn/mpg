// Gemeinsame Teile der App Einsätze: Eigenschaften der Seiten, Symbole, Marken und Striche für Einsatzzeiten,
// ruhige Hinweise „noch nicht eingerichtet“.
import React from 'react'
import { selbstBestaetigt, zustand } from '../../lib/einsatzdoku/anwesenheit'
import type { EdRechte } from '../../lib/einsatzdoku/rechte'
import type { AnwesenheitStatus, EdAnwesenheit } from '../../lib/einsatzdoku/typen'
import type { User } from '../../types'
import type { EinsatzDaten } from './daten'

export interface EzProps {
  d: EinsatzDaten
  user: User | null
  r: EdRechte
  orgName: string
  /** Unterseite öffnen (Zurück führt hierher zurück) */
  oeffne: (seite: string, p?: Record<string, string>) => void
  /** Aktuelle Unterseite ersetzen (nach dem Speichern, Reiter) */
  ersetze: (seite: string, p?: Record<string, string>) => void
  zurueck: () => void
  zurHub: () => void
  /** Zu einer anderen App (Fahrzeuge) */
  geheZu: (pfad: string) => void
}

export const STATUS_NAME: Record<AnwesenheitStatus, string> = { offen: 'Offen', bestaetigt: 'Bestätigt', korrigiert: 'Korrigiert', abgelehnt: 'Abgelehnt' }

/** Strich links an einer Zeile nach dem Stand der Einsatzzeit */
export function Strich({ status }: { status: AnwesenheitStatus | string }) {
  return <span className={`ez-strich ${status}`} aria-hidden="true" />
}

/** Marke rechts: Stand, dazu „selbst bestätigt“, wenn die Führungskraft ihre eigene Zeit bestätigt hat */
export function StandMarke({ status, selbst }: { status: AnwesenheitStatus; selbst?: boolean }) {
  return (
    <span className="ez-marken">
      <span className={`ez-marke ${status}`}>{STATUS_NAME[status]}</span>
      {selbst && <span className="ez-marke selbst">selbst bestätigt</span>}
    </span>
  )
}

export function EintragMarke({ e }: { e: Partial<EdAnwesenheit> }) {
  return <StandMarke status={zustand(e)} selbst={selbstBestaetigt(e)} />
}

/** Ruhiger Hinweis, solange die Einsatzdokumentation am Server fehlt oder noch gesperrt ist */
export function NichtEingerichtet({ was, oben }: { was: string; oben?: boolean }) {
  return (
    <div className="bv-notiz" style={{ marginTop: oben ? 4 : 0 }}>
      <b>{was} ist noch nicht eingerichtet</b>
      <p>Die Einsatzdokumentation wird am Server gerade eingerichtet. Sobald sie bereit ist, erscheint hier alles von selbst.</p>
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

type SymName = 'alarm' | 'plus' | 'person' | 'stunden' | 'fahrzeug' | 'pruefen' | 'liste' | 'bericht' | 'karte' | 'druck' | 'datei'

/** Kleine Linien-Symbole der Einsätze */
export function Sym({ n }: { n: SymName }) {
  const p: Record<SymName, React.ReactNode> = {
    alarm: <><path d="M8 4h8M9 4v3M15 4v3" /><rect x="5" y="7" width="14" height="13" rx="2" /><path d="M9 12h6M9 16h4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    person: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v1" /></>,
    stunden: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    fahrzeug: <><path d="M3 16V8h11v8" /><path d="M14 11h4l3 3v2h-7" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></>,
    pruefen: <><path d="M9 11l2 2 4-4" /><rect x="4" y="4" width="16" height="16" rx="3" /></>,
    liste: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
    bericht: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><path d="M10 12h5M10 16h5" /></>,
    karte: <><path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z" /><circle cx="12" cy="11" r="2" /></>,
    druck: <><path d="M7 9V3h10v6" /><rect x="4" y="9" width="16" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
    datei: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><path d="M12 11v6M9 14l3 3 3-3" /></>,
  }
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[n]}</svg>
}

/** Zeilen-Symbol (Weg zu einer Unterseite) */
export function ZeilenSym({ n }: { n: SymName }) {
  return <span className="ez-z-icon"><Sym n={n} /></span>
}
