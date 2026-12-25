import { useState, useEffect, lazy, Suspense } from 'react'
import { useParams } from 'react-router-dom'
import { pb } from '../../lib/pocketbase'
import type { PatientPayload } from '../patienten/types'
import { PubWrap } from './pubStyles'
import ProtokollView from '../../components/ProtokollView'
import { istDivi } from '../../lib/protokoll'
import type { Organization } from './OrgPublicLayout'
import { zugangAnfragen, type ZugangAntwort, type ZugangDatensatz } from '../../lib/patientenzugang'
import { gepruefterPayload } from '../../lib/formular/absender'

const ProtokollInhaltFuerOrg = lazy(() =>
  import('../../components/ProtokollFenster').then((m) => ({ default: m.ProtokollInhaltFuerOrg })),
)

const SCHLOSS = <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
const UHR = <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
const KREUZ = <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></svg>

const pik = (ch: React.ReactNode, sz = 18) => (
  <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>{ch}</svg>
)

// Seit 29.11.2026 prüft der Server Code, Geburtsdatum, Fehlversuche und Ablauf (pb_hooks/patientenzugang.pb.js)
// und gibt das Protokoll erst danach heraus. Seit Punkt 2 (19.12.2026) gibt es keinen eigenen Weg der Seite mehr:
// keine Suche in patients, keine Zählung im Browser, kein Eintrag in access_logs (das schreibt der Server). Kennt
// der Server die Route nicht (404 ohne „grund“), steht „Keine Verbindung“ da, mit „Erneut versuchen“.

type Status = 'loading' | 'auth' | 'valid' | 'expired' | 'notfound' | 'error' | 'locked' | 'zuviele'
/** Fehlversuche bis zur Sperre (nur für den Text; zählen tut der Server, pb_hooks/patientenzugang-regeln.js MAX_FEHL) */
const MAX_ATTEMPTS = 5

// ─── Component ────────────────────────────────────────────────────────────────
export default function PatientView() {
  const { code } = useParams<{ code: string }>()
  const [status, setStatus] = useState<Status>('loading')
  const [p, setP] = useState<PatientPayload | null>(null)
  const [expiry, setExpiry] = useState<Date | null>(null)
  const [recId, setRecId] = useState('')
  /** Die Organisation des Protokolls — die Maske zeigt ihren Namen im Kopf. */
  const [org, setOrg] = useState<Organization | null>(null)
  const [dobInput, setDobInput] = useState('')
  const [dobError, setDobError] = useState('')
  /** Verbleibende Versuche; null, solange der Server sie noch nicht genannt hat (erst nach einem Fehlversuch) */
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null)
  /** Der geöffnete Satz vom Server (die Maske lädt ihn dann nicht noch einmal ohne Anmeldung) */
  const [datensatz, setDatensatz] = useState<ZugangDatensatz | null>(null)
  const [pruefe, setPruefe] = useState(false)

  useEffect(() => {
    if (!code || !/^\d{4,12}$/.test(code)) { setStatus('notfound'); return }
    zugangAnfragen(code).then(r => verarbeiten(r))
  }, [code])

  function nochmal() {
    if (!code) return
    setStatus('loading')
    zugangAnfragen(code).then(r => verarbeiten(r))
  }

  /** Antwort des Servers umsetzen. ausFormular: nach dem Absenden des Geburtsdatums (dann bleibt das Formular bei Netz- und Bremsfehlern stehen) */
  function verarbeiten(r: ZugangAntwort, ausFormular = false) {
    setPruefe(false)
    if (ausFormular && r.art === 'zu_viele') { setDobError('Zu viele Anfragen. Bitte in einigen Minuten erneut versuchen.'); return }
    if (ausFormular && (r.art === 'fehler' || r.art === 'alter_server')) { setDobError('Keine Verbindung zum Server. Bitte erneut versuchen.'); return }
    switch (r.art) {
      // Server ohne die Route: kein eigener Weg mehr, nur erneut versuchen
      case 'alter_server': setStatus('error'); return
      case 'geburtsdatum':
        setStatus('auth'); return
      case 'falsch':
        setAttemptsLeft(r.versuche)
        setDobError(`Falsches Geburtsdatum. Noch ${r.versuche} Versuch${r.versuche === 1 ? '' : 'e'}.`)
        setStatus('auth'); return
      case 'ok': {
        const d = r.datensatz
        const payload = (gepruefterPayload(d as unknown as Record<string, unknown>) ?? d.payload) as PatientPayload
        setDatensatz(d); setP(payload); setRecId(d.id)
        setExpiry(r.gueltigBis ? new Date(r.gueltigBis) : null)
        const ersatz = { id: d.organization_id || '', org_code: '', org_name: '' } as Organization
        if (d.organization_id) pb.collection('organizations').getOne<Organization>(d.organization_id).then(setOrg).catch(() => setOrg(ersatz))
        else setOrg(ersatz)
        setStatus('valid'); return
      }
      case 'gesperrt': setStatus('locked'); return
      case 'abgelaufen': setStatus('expired'); return
      case 'nicht_gefunden': setStatus('notfound'); return
      case 'zu_viele': setStatus('zuviele'); return
      default: setStatus('error')
    }
  }

  async function verifyDob() {
    if (!code || !dobInput || pruefe) return
    setPruefe(true); setDobError('')
    verarbeiten(await zugangAnfragen(code, dobInput), true)
  }

  const centerCard = (children: React.ReactNode) => (
    <div style={{ minHeight: '100vh', background: 'var(--warm-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ background: 'var(--lbf-card)', borderRadius: 16, padding: 40, maxWidth: 420, width: '100%', textAlign: 'center', boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}>{children}</div>
    </div>
  )

  if (status === 'loading') return centerCard(<><div style={{ width: 40, height: 40, border: '3px solid rgba(var(--lbf-rot-rgb),0.12)', borderTopColor: '#c0392b', borderRadius: '50%', animation: 'spin 0.7s linear infinite', margin: '0 auto 16px' }} /><style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style><div style={{ color: 'var(--warm-gray)' }}>Lade Patientendaten…</div></>)

  if (status === 'auth') return centerCard(<>
    <div style={{ color: '#c0392b', marginBottom: 12, display: 'flex', justifyContent: 'center' }}>{SCHLOSS}</div>
    <h2 style={{ color: 'var(--lbf-text)', margin: '0 0 16px', fontSize: '1.2rem' }}>Zugang bestätigen</h2>
    <p style={{ color: 'var(--warm-gray)', margin: '0 0 16px', fontSize: 14, lineHeight: 1.5 }}>Geburtsdatum des Patienten eingeben um das Protokoll einzusehen.</p>
    <input type="date" value={dobInput} onChange={e => { setDobInput(e.target.value); setDobError('') }} onKeyDown={e => e.key === 'Enter' && verifyDob()} style={{ width: '100%', padding: '12px 14px', border: `1.5px solid ${dobError ? '#c0392b' : 'var(--lbf-input-border)'}`, borderRadius: 10, fontSize: 16, fontFamily: 'inherit', boxSizing: 'border-box', marginBottom: 8, outline: 'none' }} autoFocus />
    {dobError ? <div style={{ color: '#c0392b', fontSize: 13, marginBottom: 12, fontWeight: 600 }}>{dobError}</div> : <div style={{ color: 'var(--warm-gray)', fontSize: 12, marginBottom: 12 }}>{attemptsLeft === null ? `Nach ${MAX_ATTEMPTS} Fehlversuchen wird der Zugang gesperrt.` : `${attemptsLeft} von ${MAX_ATTEMPTS} Versuchen verbleibend`}</div>}
    <button onClick={verifyDob} disabled={!dobInput || pruefe} style={{ width: '100%', padding: '12px', background: dobInput && !pruefe ? '#c0392b' : 'rgba(var(--lbf-rot-rgb),0.08)', color: dobInput && !pruefe ? '#fff' : 'var(--warm-gray)', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 15, cursor: dobInput && !pruefe ? 'pointer' : 'not-allowed', fontFamily: 'inherit' }}>{pruefe ? 'Wird geprüft …' : 'Zugang öffnen'}</button>
  </>)

  const zeichen = (svg: React.ReactNode) => <div style={{ color: '#c0392b', marginBottom: 16, display: 'flex', justifyContent: 'center' }}>{svg}</div>
  if (status === 'locked') return centerCard(<>{zeichen(SCHLOSS)}<h2 style={{ color: '#c0392b', margin: '0 0 8px' }}>Zugang gesperrt</h2><p style={{ color: 'var(--warm-gray)', margin: 0, fontSize: 14 }}>Zu viele Fehleingaben. Bitte Einsatzkräfte der Organisation kontaktieren.</p></>)
  if (status === 'zuviele') return centerCard(<>{zeichen(UHR)}<h2 style={{ color: '#c0392b', margin: '0 0 8px' }}>Zu viele Anfragen</h2><p style={{ color: 'var(--warm-gray)', margin: '0 0 20px', fontSize: 14 }}>Bitte in einigen Minuten erneut versuchen.</p><button onClick={nochmal} style={{ padding: '10px 22px', background: '#c0392b', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>Erneut versuchen</button></>)
  if (status === 'expired') return centerCard(<>{zeichen(UHR)}<h2 style={{ color: '#c0392b', margin: '0 0 8px' }}>Zugang abgelaufen</h2><p style={{ color: 'var(--warm-gray)', margin: 0, fontSize: 14 }}>Der 24-Stunden-Zugang für dieses Protokoll ist abgelaufen.</p></>)
  if (status === 'error') return centerCard(<>{zeichen(KREUZ)}<h2 style={{ color: 'var(--lbf-text)', margin: '0 0 8px' }}>Keine Verbindung</h2><p style={{ color: 'var(--warm-gray)', margin: '0 0 20px', fontSize: 14 }}>Der Zugang ließ sich gerade nicht prüfen.</p><button onClick={nochmal} style={{ padding: '10px 22px', background: '#c0392b', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>Erneut versuchen</button></>)
  if (status === 'notfound') return centerCard(<>{zeichen(KREUZ)}<h2 style={{ color: 'var(--lbf-text)', margin: '0 0 8px' }}>Nicht gefunden</h2><p style={{ color: 'var(--warm-gray)', margin: 0, fontSize: 14 }}>Dieser Code ist ungültig oder das Protokoll existiert nicht.</p></>)
  if (!p) return null

  const changedFields = new Set<string>((p as any)._changed_fields || [])
  const tfChangedFields = new Set<string>((p as any)._tf_changed_fields || [])

  /*
   * Protokolle nach dem ÄLRD-Bogen zeigt dieselbe Maske, in der sie erfasst
   * wurden — nur fängt sie hier mit der Druckansicht an: wer den Code
   * bekommt, will den Bogen lesen, nicht durch Zettel blättern. Das Formular
   * dahinter steht über die Lupe oben rechts offen.
   *
   * Die älteren Protokolle tragen andere Feldnamen und bleiben bei ihrer
   * gewachsenen Ansicht.
   */
  if (istDivi(p)) {
    if (!org) return centerCard(<><div style={{ fontSize: 13, color: '#6b7280' }}>Protokoll wird geladen …</div></>)
    return (
      <Suspense fallback={null}>
        <ProtokollInhaltFuerOrg
          org={org} patientId={recId} payload={p} pdfZuerst datensatz={(datensatz ?? undefined) as unknown as Record<string, unknown> | undefined}
          hinweis={`Lese-Zugang${expiry ? ` · gültig bis ${expiry.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}`}
        />
      </Suspense>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>

      <header style={{ position: 'sticky', top: 0, background: 'var(--bg-status-bar)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', borderBottom: '0.5px solid var(--border)', zIndex: 10 }}>
        <div style={{ maxWidth: 800, margin: '0 auto', padding: '0 1rem', height: 54, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text)' }}>Patientendokumentation</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Code {code} · Gültig bis {expiry?.toLocaleString('de-DE')}</div>
          </div>
          <div style={{ background: '#c0392b', color: '#fff', borderRadius: 8, padding: '4px 10px', fontSize: 11, fontWeight: 700, letterSpacing: '.05em' }}>LESE-ZUGANG</div>
        </div>
      </header>

      <PubWrap>
        <ProtokollView payload={p} changedFields={changedFields} tfChangedFields={tfChangedFields} formConfig={org?.form_config} />

        <div style={{ background: 'var(--lbf-warn-grund-2)', border: '1px solid #fbbf24', borderRadius: 12, padding: 16, margin: '1.5rem 0', textAlign: 'center' }}>
          <div style={{ fontWeight: 700, color: 'var(--lbf-warn-text)', marginBottom: 4 }}>Zugang endet {expiry?.toLocaleString('de-DE')}</div>
          <div style={{ fontSize: 13, color: 'var(--lbf-warn-text)' }}>Nach Ablauf ist dieses Protokoll nicht mehr einsehbar.</div>
        </div>
      </PubWrap>
    </div>
  )
}
