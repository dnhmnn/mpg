// Das Protokoll zu einem Fall im Sanitätsdienst (/sanitaetsdienst/protokoll/:fallId).
//
// Dieselbe Maske wie jede Patientendokumentation, nur schreiben hier mehrere am selben Protokoll: gespeichert wird
// laufend am Server, zusammengeführt, was gleichzeitig entstand, und am Ende einmal abgeschlossen. Erst dann entsteht das
// Protokoll in Patienten; von da an gilt alles wie bei jedem anderen (24 Stunden ändern, Freigabe, Nachbearbeitung), nur dass bis zur Freigabe
// auch nachträgt, wer mitgeschrieben hat (Owner, 25.12.2026).
// Wer darf, entscheidet der Server (pb_hooks/sanitaet-server.js).

import { lazy, Suspense, useCallback, useMemo, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useOrganisation } from '../../hooks/useOrganisation'
import Zwischenschirm from '../../components/Zwischenschirm'
import { OrgKontext } from '../public/OrgPublicLayout'
import { KLEINE_HILFE_FELD, kleineHilfe } from '../../katalog/dienst'
import type { Werte } from '../public/doku/DokuFeld'
import { verlorenText } from './anzeige'
import { FallAbschluss, KNOPF_LEISE, KNOPF_VOLL, KleineHilfe, Konflikte } from './karten'
import type { Zustand } from './schreiber'
import { useFallSchreiber } from './useFallSchreiber'
import { useGeraet } from './useGeraet'

const Doku = lazy(() => import('../public/doku/Doku'))

/** Eine einzelne Nachricht statt der Maske: abgeschlossen, geschlossen, nicht zu öffnen. */
function Nachricht({ titel, children, knoepfe }: { titel: string; children?: ReactNode; knoepfe: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'var(--warm-bg)', boxSizing: 'border-box' }}>
      <div role="status" style={{ background: 'var(--lbf-card)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.07)', borderLeft: '3px solid var(--lbf-akzent)', padding: '20px 18px 18px', maxWidth: 440, width: '100%', boxSizing: 'border-box' }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, fontStyle: 'italic', color: 'var(--lbf-text)', lineHeight: 1.3 }}>{titel}</h1>
        {children}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>{knoepfe}</div>
      </div>
    </div>
  )
}

function OhneNetz({ text }: { text: string }) {
  return <p role="status" style={{ margin: '0 0 14px', padding: '12px 14px', borderRadius: 12, background: 'var(--lbf-card)', borderLeft: '3px solid var(--lbf-akzent)', boxShadow: '0 1px 4px rgba(0,0,0,0.07)', color: 'var(--lbf-text)', fontSize: 14, lineHeight: 1.45 }}><b>Ohne Netz begonnen.</b> {text}</p>
}

const ABSATZ = { margin: '10px 0 0', fontSize: 14, color: 'var(--lbf-text)', lineHeight: 1.5 }

/** Was nicht mehr ins Protokoll kam, mit Wert: So kann es nachgetragen oder weitergesagt werden. */
function Verloren({ zustand }: { zustand: Zustand }) {
  const liste = verlorenText(zustand.verloren, zustand.werte, zustand.konflikte)
  if (liste.length === 0) return null
  return (
    <div style={{ marginTop: 14, padding: '10px 12px', background: 'var(--lbf-warn-grund)', border: '0.5px solid #fde047', borderRadius: 10, color: 'var(--lbf-warn-text)', fontSize: 13, lineHeight: 1.45 }}>
      <b>Nicht mehr übernommen wurde von dir:</b>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18, maxHeight: '40vh', overflowY: 'auto' }}>
        {liste.map((e, i) => <li key={i} style={{ overflowWrap: 'anywhere' }}>{e.name}: {e.wert}</li>)}
      </ul>
      <p style={{ margin: '8px 0 0' }}>
        {zustand.protokollOffen ? 'Du kannst es im Protokoll selbst nachtragen, bis es freigegeben ist, höchstens 24 Stunden lang.'
          : 'Bitte gib es weiter an die Person, die abgeschlossen hat.'}
      </p>
    </div>
  )
}

/** Stand des Speicherns in Worten; das Ruhige bleibt kurz. */
function speicherText(z: Zustand): { text: string; warnt: boolean } {
  if (z.sync === 'netz') return { text: z.sichertNicht ? 'Ohne Netz, noch nicht gesichert' : 'Ohne Netz, auf dem Gerät gesichert', warnt: true }
  if (z.sync === 'fehler') return { text: `Nicht gespeichert: ${z.syncText}`, warnt: true }
  if (z.sync === 'offen' || z.sync === 'speichert') return { text: 'speichert …', warnt: false }
  return { text: z.gespeichertAm ? 'gespeichert' : '', warnt: false }
}

export default function FallProtokoll() {
  const { user } = useAuth()
  return user ? <MitGeraet key={user.id} wer={{ id: user.id, name: String(user.name ?? '') }} /> : <Zwischenschirm />
}

function MitGeraet({ wer }: { wer: { id: string; name: string } }) {
  const g = useGeraet(wer)
  const { fallId = '' } = useParams<{ fallId: string }>()
  const navigate = useNavigate()
  const { org, fehler } = useOrganisation()
  const { schreiber, zustand: z } = useFallSchreiber(fallId, org?.org_code ?? '', g)
  const name = wer.name

  /** Für Maske und Pflichtliste: was feststeht, dazu; am Server setzt es der Abschluss selbst. */
  const werte = useMemo<Werte>(() => (z ? {
    ...z.werte, einsatz_nr: z.kopf?.einsatz_nr ?? '', unterschrift: name, signature: z.signature,
    sanitaetsdienst: { verbleib_id: z.kopf?.verbleib ?? '' },
  } : {}), [z, name])
  const setWerte = useCallback((fn: (alt: Werte) => Werte) => schreiber?.aendern(fn), [schreiber])
  const zurueck = () => { if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1); else navigate('/sanitaetsdienst') }

  const knopfZurueck = <button type="button" onClick={zurueck} style={KNOPF_LEISE}>Zurück</button>
  if (fehler) return <Nachricht titel="Nicht möglich" knoepfe={knopfZurueck}><p style={ABSATZ}>{fehler}</p></Nachricht>
  if (!org || !schreiber || !z || z.phase === 'laedt') return <Zwischenschirm />
  if (z.phase === 'fehler') {
    return (
      <Nachricht titel="Protokoll nicht geöffnet" knoepfe={<><button type="button" onClick={() => { void schreiber.oeffnen() }} style={KNOPF_VOLL}>Noch einmal</button>{knopfZurueck}</>}>
        <p style={ABSATZ}>{z.text}</p>
      </Nachricht>
    )
  }
  if (z.phase === 'fertig' || z.phase === 'zu') {
    const oeffnen = z.protokollId ? <button type="button" onClick={() => navigate(`/protokoll/${z.protokollId}${z.protokollOffen ? '' : '?ansehen'}`)} style={KNOPF_VOLL}>Protokoll öffnen</button> : null
    return (
      <Nachricht titel={z.phase === 'fertig' ? `Protokoll Nr. ${z.kopf?.nummer} ist abgeschlossen` : `Protokoll Nr. ${z.kopf?.nummer ?? ''}`} knoepfe={<>{oeffnen}{knopfZurueck}</>}>
        <p style={ABSATZ}>
          {z.phase === 'fertig' ? 'Es steht jetzt in Unitas zur Verfügung: für dich, die eingetragene Besatzung und alle, die mitdokumentiert haben. Nachträge sind bis zur Freigabe möglich, höchstens 24 Stunden.' : z.text}
        </p>
        <Verloren zustand={z} />
      </Nachricht>
    )
  }

  const stand = speicherText(z)
  return (
    <OrgKontext org={org} orgCode={org.org_code}>
      <Suspense fallback={<Zwischenschirm />}>
        <Doku
          nurLesen={z.kopf?.dokumentieren === false}
          fall={{
            werte, setWerte, titel: z.kopf?.nummer ? `Protokoll Nr. ${z.kopf.nummer}` : 'Protokoll, noch ohne Nummer',
            zeile: stand.warnt ? stand.text : [z.kopf?.stelle, stand.text].filter(Boolean).join(' · '), warnt: stand.warnt,
            fest: { einsatz_nr: z.kopf?.einsatz_nr ?? '', unterschrift: name, ...(kleineHilfe(werte) ? { [KLEINE_HILFE_FELD]: String(werte[KLEINE_HILFE_FELD]) } : {}) },
            sichertNicht: z.sichertNicht, gesperrt: z.schliesst, onZurueck: zurueck,
            oben: (zettel, springen) => (
              <>
                {z.ohneStand && <OhneNetz text={g.nochNichtDa(fallId) ? 'Dieser Patient ist noch nicht übertragen. Das Protokoll bleibt so lange verschlüsselt auf diesem Gerät.' : 'Einträge anderer Personen in diesem Protokoll erscheinen erst wieder mit Netz. Dann werden alle Angaben zusammengeführt.'} />}
                <Konflikte konflikte={z.konflikte} werte={z.werte} wer={z.konfliktVon} ich={name} onKlaeren={(k, wahl) => schreiber.klaeren(k, wahl)} onSpringen={springen} />
                <KleineHilfe werte={werte} setWerte={setWerte} zettel={zettel} />
              </>
            ),
            abschluss: (springen) => <FallAbschluss zustand={z} werte={werte} name={name} onAbschliessen={() => { void schreiber.abschliessen() }} onSpringen={springen} />,
          }}
        />
      </Suspense>
    </OrgKontext>
  )
}
