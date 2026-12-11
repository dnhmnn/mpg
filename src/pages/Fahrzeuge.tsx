// Fahrzeuge (/fahrzeuge) im Dunkelrot-Design: Fahrtenbuch, Mängel und Stammdaten (Einsatzdokumentation, Pakete 4 und 6,
// Owner 05.12.2026).
// - Jede Einsatzkraft mit Zugang (Grundrecht dashboard): Fahrzeuge mit Lage und Stand sehen, Fahrten eintragen (schnell
//   am Telefon: „Fahrt beginnen“, später „Fahrt beenden“), die eigene Fahrt bis 24 Stunden nach dem Abschluss ändern,
//   danach als Korrektur; Mängel melden.
// - „Fahrzeuge verwalten“ (fahrzeuge_verwalten, auch befristet; Leitung und Supervisor immer): Stammdaten anlegen und
//   archivieren, Zählerstand setzen, Fahrten bestätigen, Kilometer prüfen, jede Fahrt korrigieren, Mängel bearbeiten.
// - Fahrten und Mängel werden nie gelöscht. Ein Mangel sperrt nichts; Responda alarmiert nicht.
// - Owner 10.12.2026: Je Einsatz und Fahrzeug legt der Server eine Einsatzfahrt als Entwurf an (automatisch, ohne
//   Kilometer). Kilometer nachtragen oder, solange unbestätigt, „herausnehmen“ (wirklich löschen; entsteht danach nicht
//   neu): wer Fahrzeuge oder Einsätze verwaltet, die Leitung oder wer bei dem Einsatz auf dem Fahrzeug eingetragen ist.
// Seiten in der Adresse: ?seite=fahrzeug&id, fahrt&id, fahrt-neu(&fz&einsatz&art), fahrt-bearbeiten&id(&beenden=1),
// fahrt-korrektur&id(&beenden=1|&aufheben=1), fahrtenbuch&fz&jahr, maengel(&fz), mangel&id, mangel-neu(&fz&fahrt),
// pruefen, fahrzeug-neu, fahrzeug-bearbeiten&id. Rechnung in src/lib/einsatzdoku/ und src/pages/fahrzeuge/rechnung.ts.
import React, { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useStatusleiste } from '../hooks/useStatusleiste'
import { rechteVon } from '../lib/einsatzdoku/rechte'
import { Hinweis, Seite, Toast } from './benutzer/bausteine'
import { BV_CSS } from './benutzer/stil'
import { FZ_CSS } from './fahrzeuge/stil'
import { useFahrzeugDaten } from './fahrzeuge/daten'
import { FahrzeugSeite, Pruefen, Start } from './fahrzeuge/start'
import { FahrtFormular, FahrtSeite } from './fahrzeuge/fahrt'
import { Fahrtenbuch } from './fahrzeuge/fahrtenbuch'
import { MaengelListe, MangelMelden, MangelSeite } from './fahrzeuge/maengel'
import { FahrzeugForm } from './fahrzeuge/stammdaten'
import { jahrAus } from './fahrzeuge/rechnung'
import type { FzProps } from './fahrzeuge/teile'
import Zwischenschirm from '../components/Zwischenschirm'

const STIL = BV_CSS + FZ_CSS
const scrollOben = () => { window.scrollTo(0, 0); document.body.scrollTop = 0; document.documentElement.scrollTop = 0 }

export default function Fahrzeuge() {
  const { user, loading: authLoading } = useAuth()
  useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })
  const navigate = useNavigate()
  const ort = useLocation()
  const [adr] = useSearchParams()
  const seite = adr.get('seite') || ''
  const id = adr.get('id') || ''
  const r = rechteVon(user)
  const d = useFahrzeugDaten(user, r)
  useLayoutEffect(() => { scrollOben() }, [seite, id, adr.get('fz'), adr.get('jahr')])
  // Eigene Einsatzzeiten mit Fahrzeug: wer auf dem Fahrzeug war, füllt dessen automatischen Eintrag aus
  const { eigeneZeitenLaden } = d
  useEffect(() => { void eigeneZeitenLaden() }, [eigeneZeitenLaden, seite])

  function oeffne(s: string, p: Record<string, string> = {}) {
    navigate({ search: `?${new URLSearchParams({ seite: s, ...p })}` }, { state: { fzUnter: true } })
  }
  function ersetze(s: string, p: Record<string, string> = {}) {
    navigate({ search: s ? `?${new URLSearchParams({ seite: s, ...p })}` : '' }, { replace: true, state: ort.state })
  }
  function zurueck() {
    if ((ort.state as { fzUnter?: boolean } | null)?.fzUnter) navigate(-1)
    else navigate({ search: '' }, { replace: true })
  }

  const orgName = user?.organization_name || 'Responda'
  if (authLoading) return <><style>{STIL}</style><Zwischenschirm /></>
  if (!r.zugang) {
    return (
      <><style>{STIL}</style>
        <Seite titel="Fahrzeuge" unter={orgName} zurueck={() => navigate('/hub')} zurueckLabel="Zurück zur Übersicht">
          <Hinweis oben>Für die Fahrzeuge fehlt dir der Zugang. Die Leitung kann ihn in der Benutzerverwaltung geben.</Hinweis>
        </Seite>
      </>
    )
  }

  const verwalten = r.fahrzeugeVerwalten
  const p: FzProps = {
    d, user, r, orgName, verwalten, wer: { id: user?.id || '', name: user?.name || '', verwalten },
    oeffne, ersetze, zurueck, zurHub: () => navigate('/hub'),
  }
  const eins = (n: string) => adr.get(n) === '1'
  let inhalt: React.ReactNode
  switch (seite) {
    case 'fahrzeug': inhalt = <FahrzeugSeite {...p} id={id} />; break
    case 'fahrt': inhalt = <FahrtSeite key={id} {...p} id={id} />; break
    case 'fahrt-neu': inhalt = <FahrtFormular {...p} modus="neu" fz={adr.get('fz') || ''} einsatz={adr.get('einsatz') || ''} art={adr.get('art') || ''} />; break
    case 'fahrt-bearbeiten': inhalt = <FahrtFormular key={id} {...p} modus="bearbeiten" id={id} beenden={eins('beenden')} />; break
    case 'fahrt-korrektur': inhalt = <FahrtFormular key={id} {...p} modus="korrektur" id={id} beenden={eins('beenden')} aufheben={eins('aufheben')} />; break
    case 'fahrtenbuch': inhalt = <Fahrtenbuch {...p} fz={adr.get('fz') || ''} jahr={jahrAus(adr.get('jahr'))} />; break
    case 'maengel': inhalt = <MaengelListe {...p} fz={adr.get('fz') || ''} />; break
    case 'mangel': inhalt = <MangelSeite key={id} {...p} id={id} />; break
    case 'mangel-neu': inhalt = <MangelMelden key={`${adr.get('fz') || ''}:${adr.get('fahrt') || ''}`} {...p} fz={adr.get('fz') || ''} fahrt={adr.get('fahrt') || ''} />; break
    case 'pruefen': inhalt = <Pruefen {...p} />; break
    case 'fahrzeug-neu': inhalt = <FahrzeugForm key="neu" {...p} />; break
    case 'fahrzeug-bearbeiten': inhalt = <FahrzeugForm key={id} {...p} id={id} />; break
    default: inhalt = <Start {...p} />
  }
  const mitLeiste = ['fahrt-neu', 'fahrt-bearbeiten', 'fahrt-korrektur', 'mangel-neu', 'fahrzeug-neu', 'fahrzeug-bearbeiten'].includes(seite) || (seite === 'mangel' && verwalten)
  return (
    <>
      <style>{STIL}</style>
      {inhalt}
      {d.meldung && <Toast text={d.meldung.text} fehler={d.meldung.fehler} hoch={mitLeiste} onClose={() => d.setMeldung(null)} />}
    </>
  )
}
