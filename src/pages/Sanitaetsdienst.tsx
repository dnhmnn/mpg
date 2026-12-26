// Sanitätsdienst (/sanitaetsdienst): Dienste mit Behandlungsstellen und Dienstliste, Einrichten mit Standorten und
// „Zielzeiten und Intervalle“ (P6), Tafel, Aufnahme und Patient (P7). Plan: docs/entwuerfe/sanitaetsdienst/plan.md. Nur mit dem Modul
// „Sanitätsdienst“, das ausdrücklich gebucht sein muss (src/lib/freigabe.ts).
// - Alle Daten kommen über /api/responda/sanitaet/* (sanitaet/api.ts), nie über die Sammlungen. Der Server entscheidet
//   bei jeder Anfrage selbst, was jemand darf; die Seiten zeigen nur, was er dazu sagt.
// - Die Stufe setzt immer ein Mensch, Zielzeiten gibt Responda nicht vor, Responda alarmiert nie.
// Seiten in der Adresse: ?seite=dienst&id=<Einsatz>, eintragen&id, eintrag&id&e=<Eintrag>, eroeffnen&id,
// stelle&id&s=<Stelle>, standorte, standort&id, standort-neu, ziele; tafel&s, platz&s&p=<Platz>, aufnahme&s(&p), draussen&s (Außeneinsatz),
// auswertung&id(&s), jahr&jahr (Nachbereitung, auswertung.tsx), nachtrag&s (vom Papier), papier&s, wartet (noch auf dem Gerät, geraet.ts), bildschirme&s, fall&f=<Fall>, angaben&f, beenden&f(&v=<Verbleib>). Protokoll eines Falls: /sanitaetsdienst/protokoll/:id; der große
// Bildschirm (gekoppeltes Gerät, ohne Anmeldung): /sanitaetsdienst/bildschirm.
import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useStatusleiste } from '../hooks/useStatusleiste'
import { appFrei } from '../lib/freigabe'
import Zwischenschirm from '../components/Zwischenschirm'
import { Toast } from './benutzer/bausteine'
import { BV_CSS } from './benutzer/stil'
import { EZA_CSS } from './einsaetze/stil'
import { berlinTeile } from '../lib/einsatzdoku/zeit'
import { AufnahmeSeite } from './sanitaet/aufnahme'
import { AuswertungSeite, JahrSeite, NB_CSS } from './sanitaet/auswertung'
import { BildschirmeSeite } from './sanitaet/bildschirme'
import { DienstSeite, Eintragen, EintragSeite } from './sanitaet/dienst'
import { BeginnenSeite, DR_CSS } from './sanitaet/draussen'
import { AngabenSeite, BeendenSeite, FallSeite } from './sanitaet/fall'
import { NETZ_CSS, WartetSeite } from './sanitaet/netz'
import { PapierSeite } from './sanitaet/papier'
import { PT_CSS } from './sanitaet/patientTeile'
import { StandortForm, Standorte, StandortSeite } from './sanitaet/standorte'
import { Start } from './sanitaet/start'
import { Eroeffnen, StelleSeite } from './sanitaet/stelle'
import { PlatzSeite, TafelSeite } from './sanitaet/tafel'
import { SD_CSS, type SdProps } from './sanitaet/teile'
import { useGeraet } from './sanitaet/useGeraet'
import { Ziele } from './sanitaet/ziele'

const STIL = BV_CSS + EZA_CSS + SD_CSS + PT_CSS + DR_CSS + NETZ_CSS + NB_CSS
const MIT_LEISTE = ['eintragen', 'eroeffnen', 'standort', 'standort-neu', 'ziele', 'aufnahme', 'nachtrag', 'angaben', 'beenden']
const scrollOben = () => { window.scrollTo(0, 0); document.body.scrollTop = 0; document.documentElement.scrollTop = 0 }

/** Jahr aus der Adresse; sonst das laufende */
function jahrAus(roh: string | null): number {
  const heute = berlinTeile(Date.now()).jahr, j = Number(roh)
  return Number.isInteger(j) && j >= 2020 && j <= heute + 1 ? j : heute
}

export default function Sanitaetsdienst() {
  const { user, loading } = useAuth()
  useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })
  if (loading || !user) return <><style>{STIL}</style><Zwischenschirm /></>
  return <Seiten key={user.id} wer={{ id: user.id, name: user.name || '' }} orgName={user.organization_name || 'Responda'} org={user.organization} />
}

function Seiten({ wer, orgName, org }: { wer: SdProps['wer']; orgName: string; org: unknown }) {
  const g = useGeraet(wer)
  const navigate = useNavigate()
  const ort = useLocation()
  const [adr] = useSearchParams()
  const seite = adr.get('seite') || '', id = adr.get('id') || '', e = adr.get('e') || '', s = adr.get('s') || '', f = adr.get('f') || '', platz = adr.get('p') || ''
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean; nr: number } | null>(null)
  const melden = useCallback((text: string, fehler?: boolean) => setMeldung(m => ({ text, fehler, nr: (m?.nr ?? 0) + 1 })), [])
  useEffect(() => {
    if (!meldung) return
    const uhr = setTimeout(() => setMeldung(null), meldung.fehler ? 7000 : 3500)
    return () => clearTimeout(uhr)
  }, [meldung])
  const jahr = jahrAus(adr.get('jahr'))
  useLayoutEffect(() => { scrollOben() }, [seite, id, e, s, f, platz, jahr])

  const p: SdProps = {
    g, wer, orgName,
    oeffne: (z, q = {}) => navigate({ search: `?${new URLSearchParams({ seite: z, ...q })}` }, { state: { sdUnter: true } }),
    ersetze: (z, q = {}) => navigate({ search: z ? `?${new URLSearchParams({ seite: z, ...q })}` : '' }, { replace: true, state: ort.state }),
    zurueck: () => { if ((ort.state as { sdUnter?: boolean } | null)?.sdUnter) navigate(-1); else navigate({ search: '' }, { replace: true }) },
    zurHub: () => navigate('/hub'),
    // In eine andere App: „Zurück“ führt von dort wieder hierher
    geheZu: pfad => navigate(pfad, { state: { ezUnter: true } }),
    einsatzFrei: appFrei(org, 'einsaetze'),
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
    case 'tafel': inhalt = <TafelSeite key={s} {...p} stelleId={s} />; break
    case 'platz': inhalt = <PlatzSeite key={s + platz} {...p} stelleId={s} platzId={platz} />; break
    case 'aufnahme': inhalt = <AufnahmeSeite key={s + platz} {...p} stelleId={s} platzId={platz} />; break
    case 'draussen': inhalt = <BeginnenSeite key={s} {...p} stelleId={s} />; break
    case 'auswertung': inhalt = <AuswertungSeite key={id} {...p} id={id} stelleId={s} />; break
    case 'jahr': inhalt = <JahrSeite {...p} jahr={jahr} />; break
    case 'nachtrag': inhalt = <AufnahmeSeite key={'papier' + s} {...p} stelleId={s} platzId="" papier />; break
    case 'papier': inhalt = <PapierSeite key={s} {...p} stelleId={s} />; break
    case 'wartet': inhalt = <WartetSeite {...p} />; break
    case 'bildschirme': inhalt = <BildschirmeSeite key={s} {...p} stelleId={s} />; break
    case 'fall': inhalt = <FallSeite key={f} {...p} fallId={f} />; break
    case 'angaben': inhalt = <AngabenSeite key={f} {...p} fallId={f} />; break
    case 'beenden': inhalt = <BeendenSeite key={f} {...p} fallId={f} vorwahl={adr.get('v') || ''} />; break
    default: inhalt = <Start {...p} />
  }
  return (
    <>
      <style>{STIL}</style>
      <div className={seite === 'tafel' ? 'eza sd-breit' : 'eza'}>{inhalt}</div>
      {meldung && <Toast key={meldung.nr} text={meldung.text} fehler={meldung.fehler} hoch={MIT_LEISTE.includes(seite)} onClose={() => setMeldung(null)} />}
    </>
  )
}
