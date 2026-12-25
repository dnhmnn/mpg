// Sanitätsdienst (/sanitaetsdienst), Paket P6: Dienste mit Behandlungsstellen und Dienstliste, Einrichten mit
// Standorten und „Ziele und Takte“ (Plan: docs/entwuerfe/sanitaetsdienst/plan.md). Nur mit dem Modul
// „Sanitätsdienst“, das ausdrücklich gebucht sein muss (src/lib/freigabe.ts).
// - Alle Daten kommen über /api/responda/sanitaet/* (sanitaet/api.ts), nie über die Sammlungen. Der Server entscheidet
//   bei jeder Anfrage selbst, was jemand darf; die Seiten zeigen nur, was er dazu sagt.
// - Die Stufe setzt immer ein Mensch, Zielzeiten gibt Responda nicht vor, Responda alarmiert nie.
// Seiten in der Adresse: ?seite=dienst&id=<Einsatz>, eintragen&id, eintrag&id&e=<Eintrag>, eroeffnen&id,
// stelle&id&s=<Stelle>, standorte, standort&id, standort-neu, ziele. Das Protokoll eines Falls: /sanitaetsdienst/protokoll/:id.
import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useStatusleiste } from '../hooks/useStatusleiste'
import Zwischenschirm from '../components/Zwischenschirm'
import { Toast } from './benutzer/bausteine'
import { BV_CSS } from './benutzer/stil'
import { EZA_CSS } from './einsaetze/stil'
import { DienstSeite, Eintragen, EintragSeite } from './sanitaet/dienst'
import { StandortForm, Standorte, StandortSeite } from './sanitaet/standorte'
import { Start } from './sanitaet/start'
import { Eroeffnen, StelleSeite } from './sanitaet/stelle'
import { SD_CSS, type SdProps } from './sanitaet/teile'
import { Ziele } from './sanitaet/ziele'

const STIL = BV_CSS + EZA_CSS + SD_CSS
const MIT_LEISTE = ['eintragen', 'eroeffnen', 'standort', 'standort-neu', 'ziele']
const scrollOben = () => { window.scrollTo(0, 0); document.body.scrollTop = 0; document.documentElement.scrollTop = 0 }

export default function Sanitaetsdienst() {
  const { user, loading } = useAuth()
  useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })
  const navigate = useNavigate()
  const ort = useLocation()
  const [adr] = useSearchParams()
  const seite = adr.get('seite') || '', id = adr.get('id') || '', e = adr.get('e') || '', s = adr.get('s') || ''
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean; nr: number } | null>(null)
  const melden = useCallback((text: string, fehler?: boolean) => setMeldung(m => ({ text, fehler, nr: (m?.nr ?? 0) + 1 })), [])
  useEffect(() => {
    if (!meldung) return
    const uhr = setTimeout(() => setMeldung(null), meldung.fehler ? 7000 : 3500)
    return () => clearTimeout(uhr)
  }, [meldung])
  useLayoutEffect(() => { scrollOben() }, [seite, id, e, s])

  if (loading || !user) return <><style>{STIL}</style><Zwischenschirm /></>

  const p: SdProps = {
    wer: { id: user.id, name: user.name || '' },
    orgName: user.organization_name || 'Responda',
    oeffne: (z, q = {}) => navigate({ search: `?${new URLSearchParams({ seite: z, ...q })}` }, { state: { sdUnter: true } }),
    ersetze: (z, q = {}) => navigate({ search: z ? `?${new URLSearchParams({ seite: z, ...q })}` : '' }, { replace: true, state: ort.state }),
    zurueck: () => { if ((ort.state as { sdUnter?: boolean } | null)?.sdUnter) navigate(-1); else navigate({ search: '' }, { replace: true }) },
    zurHub: () => navigate('/hub'),
    geheZu: pfad => navigate(pfad),
    melden,
  }
  let inhalt: ReactNode
  switch (seite) {
    case 'dienst': inhalt = <DienstSeite key={id} {...p} id={id} />; break
    case 'eintragen': inhalt = <Eintragen key={id} {...p} id={id} />; break
    case 'eintrag': inhalt = <EintragSeite key={e} {...p} id={id} eintragId={e} />; break
    case 'eroeffnen': inhalt = <Eroeffnen key={id} {...p} id={id} />; break
    case 'stelle': inhalt = <StelleSeite key={s} {...p} id={id} stelleId={s} />; break
    case 'standorte': inhalt = <Standorte {...p} />; break
    case 'standort': inhalt = <StandortSeite key={id} {...p} id={id} />; break
    case 'standort-neu': inhalt = <StandortForm key="neu" {...p} s={null} />; break
    case 'ziele': inhalt = <Ziele {...p} />; break
    default: inhalt = <Start {...p} />
  }
  return (
    <>
      <style>{STIL}</style>
      <div className="eza">{inhalt}</div>
      {meldung && <Toast key={meldung.nr} text={meldung.text} fehler={meldung.fehler} hoch={MIT_LEISTE.includes(seite)} onClose={() => setMeldung(null)} />}
    </>
  )
}
