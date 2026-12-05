import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import PocketBase from 'pocketbase'
import {
  alteSpeicherSchluessel, antwortAusServer, grundVon, meldungAusFehler, merkerAusText, merkerMit, merkerOhne,
  organisationAmLink, routeFehlt, schluesselZumLink, schluesselZumTermin, SPEICHER_SCHLUESSEL, terminAusAltemLink,
  terminAusServer, TEXTE,
  type AlterLink, type EinladungAntwort, type EinladungTermin, type Merker, type Rueckmeldung,
} from '../../lib/ausbildungen/einladung'
import { googleKalenderLink, icsHerunterladen, kalenderZeitMs } from '../../lib/ausbildungen/kalender'

// Öffentliche Einladung zu einem Ausbildungstermin. Alles über die Routen des Hooks pb_hooks/einladung.pb.js
// (lesen und antworten); die Sammlungen geben ohne Anmeldung nichts heraus. Termindaten kommen frisch aus dem
// Termin, die eigene Antwort zeigt der Server (der Browser kennt nur den geheimen Bearbeitungsschlüssel).
// Rechnung und Merker: src/lib/ausbildungen/einladung.ts, Kalender: src/lib/ausbildungen/kalender.ts.

const pb = new PocketBase('https://api.responda.systems')

function parseDate(str: string | null | undefined): Date {
  return new Date(kalenderZeitMs(str) ?? NaN)
}

function fmtDate(str: string | null | undefined): string {
  const d = parseDate(str)
  if (isNaN(d.getTime())) return '–'
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
}

function fmtTime(str: string | null | undefined): string {
  const d = parseDate(str)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

// ── Merker im Browser (nur Bearbeitungsschlüssel je Termin, nie Name oder Antwort) ──────────────

function merkerLaden(): Merker {
  try { return merkerAusText(localStorage.getItem(SPEICHER_SCHLUESSEL)) } catch { return merkerAusText(null) }
}

function merkerSpeichern(m: Merker) {
  try { localStorage.setItem(SPEICHER_SCHLUESSEL, JSON.stringify(m)) } catch { /* privates Fenster: ohne Merker */ }
}

function alteEintraegeEntfernen(token: string) {
  try { for (const k of alteSpeicherSchluessel(token)) localStorage.removeItem(k) } catch { /* ohne Speicher */ }
}

interface ServerAntwort { termin?: unknown; antwort?: unknown; schluessel?: unknown; success?: unknown; id?: unknown }

function CalendarButtons({ termin }: { termin: EinladungTermin }) {
  const kalender = { id: termin.id, name: termin.name, beginn: termin.beginn, ende: termin.ende, ort: termin.ort, beschreibung: termin.beschreibung }
  const googleUrl = googleKalenderLink(kalender)
  if (!googleUrl) return null

  const btn: React.CSSProperties = {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    padding: '9px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13,
    cursor: 'pointer', fontFamily: 'inherit', flex: 1,
    background: 'var(--lbf-card)', border: '1px solid var(--lbf-border)',
    color: 'var(--lbf-text)',
  }

  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>
        Zum Kalender hinzufügen
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <a href={googleUrl} target="_blank" rel="noreferrer" style={{ ...btn, textDecoration: 'none' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66 2.84-.62-.7z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          Google
        </a>
        <button onClick={() => icsHerunterladen(kalender)} style={btn}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          Apple / iCal
        </button>
      </div>
    </div>
  )
}

function Logo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 28 }}>
      <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--lbf-akzent-grund)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <img src="/logo.svg" alt="Responda" style={{ width: 26, height: 26, objectFit: 'contain' }} />
      </div>
      <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--lbf-text)', letterSpacing: '-0.01em' }}>Responda</span>
    </div>
  )
}

function InfoRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
      <span style={{ color: 'rgba(253,232,216,0.6)', flexShrink: 0 }}>{icon}</span>
      <span style={{ color: 'rgba(253,232,216,0.85)', fontStyle: 'italic' }}>{text}</span>
    </div>
  )
}

/** Kopf der Karte: Name, Datum, Uhrzeit, Ort; abgesagt deutlich markiert */
function TerminKopf({ termin }: { termin: EinladungTermin }) {
  const startTime = fmtTime(termin.beginn)
  const endTime = termin.ende ? fmtTime(termin.ende) : ''
  const abgesagt = termin.zustand === 'abgesagt'
  return (
    <div style={{ background: '#3d0408', padding: '28px 28px 24px' }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'rgba(253,232,216,0.45)', marginBottom: 10 }}>
        {abgesagt ? 'Abgesagt · Responda' : 'Einladung · Responda'}
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, fontStyle: 'italic', color: '#fde8d8', letterSpacing: '-0.02em', marginBottom: 14, textDecoration: abgesagt ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>{termin.name}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <InfoRow icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>} text={fmtDate(termin.beginn)} />
        {startTime && <InfoRow icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>} text={`${startTime}${endTime ? ` – ${endTime}` : ''} Uhr`} />}
        {termin.ort && <InfoRow icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>} text={termin.ort} />}
      </div>
    </div>
  )
}

/** Hinweis im Inhalt der Karte (abgesagt, vorbei, Fehler beim Senden) */
function Hinweis({ text, stark }: { text: string; stark?: boolean }) {
  return (
    <div role={stark ? 'alert' : 'status'} style={{
      borderLeft: `3px solid ${stark ? '#dc2626' : 'var(--lbf-akzent)'}`, background: 'var(--lbf-akzent-weich)',
      borderRadius: 8, padding: '10px 12px', fontSize: 14, fontStyle: 'italic', color: 'var(--lbf-text)', lineHeight: 1.5,
    }}>
      {text}
    </div>
  )
}

const ZUSTAND_TEXT: Record<string, string> = {
  abgesagt: 'Dieser Termin wurde abgesagt.',
  abgeschlossen: 'Dieser Termin ist abgeschlossen. Rückmeldungen sind nicht mehr möglich.',
  vorbei: 'Dieser Termin ist vorbei. Rückmeldungen sind nicht mehr möglich.',
}

export default function Einladung() {
  const { token = '' } = useParams<{ token: string }>()
  const [termin, setTermin] = useState<EinladungTermin | null>(null)
  const [antwort, setAntwort] = useState<EinladungAntwort | null>(null)
  /** server: neuer Hook; alt: Server kennt /einladung/lesen noch nicht (Übergang) */
  const [modus, setModus] = useState<'server' | 'alt'>('server')
  const [loading, setLoading] = useState(true)
  const [fehler, setFehler] = useState<{ text: string; grund: string } | null>(null)
  const [hinweis, setHinweis] = useState('')
  const [name, setName] = useState('')
  const [bearbeiten, setBearbeiten] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const altLink = useRef<AlterLink | null>(null)
  /** Rückweg ohne jeden Hook: nur die in dieser Sitzung angelegte Antwort ändern, nie eine fremde */
  const altId = useRef('')

  const lesen = useCallback(async (schluessel: string) => {
    return await pb.send('/einladung/lesen', {
      method: 'POST', body: schluessel ? { token, schluessel } : { token }, requestKey: null,
    }) as ServerAntwort
  }, [token])

  /** Übergang: Server ohne neuen Hook, die Kopie am Link lesen wie bisher (nur mit Schlüssel als Parameter) */
  const altLaden = useCallback(async () => {
    try {
      const r = await pb.collection('ausbildungen_einladungs_tokens').getFirstListItem(
        pb.filter('token = {:t}', { t: token }), { query: { token }, requestKey: null })
      altLink.current = r as unknown as AlterLink
      setTermin(terminAusAltemLink(altLink.current))
      setModus('alt')
    } catch (err) {
      setFehler({ text: meldungAusFehler(err) === TEXTE.verbindung ? TEXTE.verbindung : TEXTE.ungueltig, grund: '' })
    }
  }, [token])

  const laden = useCallback(async () => {
    if (!token) { setFehler({ text: TEXTE.ungueltig, grund: 'nicht_gefunden' }); setLoading(false); return }
    // Antwort und Name der bisherigen Seite nicht mehr im Browser lassen (geteilte Geräte)
    alteEintraegeEntfernen(token)
    let m = merkerLaden()
    try {
      const schl = schluesselZumLink(m, token)
      let res = await lesen(schl)
      const t = terminAusServer(res.termin)
      if (!t) throw Object.assign(new Error('Termin fehlt'), { status: 503, data: {} })
      m = merkerMit(m, token, t.id)
      // Neuer Link zu einem Termin, auf den dieser Browser schon geantwortet hat: mit dem Schlüssel noch einmal
      const schlTermin = schluesselZumTermin(m, t.id)
      if (schlTermin && schlTermin !== schl) res = await lesen(schlTermin)
      const a = antwortAusServer(res.antwort)
      // Schlüssel ohne Antwort am Server (die Verwaltung hat sie entfernt): vergessen
      if (!a && schlTermin) m = merkerOhne(m, t.id)
      merkerSpeichern(m)
      setTermin(terminAusServer(res.termin) ?? t)
      setAntwort(a)
      setName(a?.name ?? '')
      setModus('server')
    } catch (err) {
      if (routeFehlt(err)) await altLaden()
      else setFehler({ text: meldungAusFehler(err), grund: grundVon(err) })
    } finally {
      setLoading(false)
    }
  }, [token, lesen, altLaden])

  useEffect(() => { laden() }, [laden])

  /** Rückweg ohne jeden Hook (Server kennt /einladung/respond nicht): direkt in die Sammlung, wie bisher erlaubt */
  async function ohneHook(n: string, status: Rueckmeldung): Promise<void> {
    const r = altLink.current
    if (!r) throw Object.assign(new Error('ohne Link'), { status: 404, data: {} })
    const payload = { token, termin_id: r.termin_id, name: n, status, organization_id: organisationAmLink(r) }
    if (altId.current) {
      try { await pb.collection('ausbildungen_einladungen').update(altId.current, payload, { requestKey: null }); return } catch { /* neu anlegen */ }
    }
    const neu = await pb.collection('ausbildungen_einladungen').create(payload, { requestKey: null })
    altId.current = neu.id
  }

  async function respond(status: Rueckmeldung) {
    const n = name.replace(/\s+/g, ' ').trim()
    if (n.length < 2) { setHinweis(TEXTE.name); return }
    if (!termin || !token || submitting) return
    setSubmitting(true)
    setHinweis('')
    try {
      if (modus === 'alt') {
        // Bisheriger Hook: nimmt Antworten an, kennt aber keinen Bearbeitungsschlüssel
        try {
          const res = await pb.send('/einladung/respond', { method: 'POST', body: { token, name: n, status }, requestKey: null }) as ServerAntwort
          if (res?.success !== true) throw Object.assign(new Error('nicht gespeichert'), { status: 503, data: {} })
        } catch (err) {
          if (!routeFehlt(err)) throw err
          await ohneHook(n, status)
        }
        setAntwort({ name: n, status, geaendert: '' })
        setBearbeiten(false)
        return
      }
      const m = merkerLaden()
      const schl = schluesselZumTermin(m, termin.id)
      const res = await pb.send('/einladung/respond', {
        method: 'POST', body: schl ? { token, name: n, status, schluessel: schl } : { token, name: n, status }, requestKey: null,
      }) as ServerAntwort
      const t = terminAusServer(res.termin) ?? termin
      const neuSchl = typeof res.schluessel === 'string' ? res.schluessel : schl
      merkerSpeichern(merkerMit(m, token, t.id, neuSchl))
      setTermin(t)
      setAntwort(antwortAusServer(res.antwort) ?? { name: n, status, geaendert: '' })
      setBearbeiten(false)
    } catch (err) {
      const grund = grundVon(err)
      const daten = (err as { data?: { termin?: unknown } })?.data
      const t = terminAusServer(daten?.termin)
      if (t) setTermin(t)
      if (grund === 'ersetzt' || grund === 'nicht_gefunden') setFehler({ text: meldungAusFehler(err), grund })
      else setHinweis(meldungAusFehler(err))
    } finally {
      setSubmitting(false)
    }
  }

  /** Auf einem geteilten Gerät: eine weitere Person antwortet, ohne die erste Antwort zu ändern */
  function fuerAndere() {
    if (termin && modus === 'server') merkerSpeichern(merkerOhne(merkerLaden(), termin.id))
    altId.current = ''
    setAntwort(null)
    setName('')
    setHinweis('')
    setBearbeiten(false)
  }

  const page: React.CSSProperties = {
    minHeight: '100dvh', background: 'var(--warm-bg)',
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', padding: '32px 20px',
    fontFamily: "'Atkinson Hyperlegible', Georgia, serif",
  }
  const karte: React.CSSProperties = { background: 'var(--lbf-card)', borderRadius: 16, maxWidth: 440, width: '100%', overflow: 'hidden', boxShadow: 'var(--lbf-shadow)' }

  if (loading) {
    return (
      <div style={page}>
        <div style={{ fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: 15 }}>Laden…</div>
      </div>
    )
  }

  if (fehler || !termin) {
    return (
      <div style={page}>
        <Logo />
        <div style={{ background: 'var(--lbf-card)', borderRadius: 16, padding: '32px 28px', maxWidth: 400, width: '100%', textAlign: 'center', boxShadow: 'var(--lbf-shadow)', borderLeft: '3px solid rgba(var(--lbf-rot-rgb),0.25)' }}>
          <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 8, color: 'var(--lbf-text)' }}>
            {fehler?.grund === 'ersetzt' ? 'Link nicht mehr gültig' : fehler?.grund === 'nicht_gefunden' || !fehler ? 'Link nicht gefunden' : 'Einladung nicht geladen'}
          </div>
          <div style={{ fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: 14 }}>{fehler?.text ?? TEXTE.ungueltig}</div>
        </div>
      </div>
    )
  }

  const offen = termin.zustand === 'offen'
  const zeigeAntwort = !!antwort && (!bearbeiten || !offen)

  // Termin abgesagt, abgeschlossen oder vorbei: kein Formular, keine Kalendereinträge
  if (!offen) {
    return (
      <div style={page}>
        <Logo />
        <div style={karte}>
          <TerminKopf termin={termin} />
          <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Hinweis text={ZUSTAND_TEXT[termin.zustand] ?? ZUSTAND_TEXT.vorbei} stark={termin.zustand === 'abgesagt'} />
            {antwort && termin.zustand !== 'abgesagt' && (
              <div style={{ fontSize: 13, fontStyle: 'italic', color: 'var(--warm-gray)' }}>
                Deine Rückmeldung: {antwort.status === 'zusagen' ? 'zugesagt' : 'abgesagt'} ({antwort.name})
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (zeigeAntwort && antwort) {
    const zusage = antwort.status === 'zusagen'
    return (
      <div style={page}>
        <Logo />
        <div style={karte}>
          <TerminKopf termin={termin} />

          <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 56, height: 56, borderRadius: '50%', margin: '0 auto 14px',
                background: zusage ? 'rgba(22,163,74,0.1)' : 'rgba(220,38,38,0.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: `1.5px solid ${zusage ? '#16a34a' : '#dc2626'}`,
              }}>
                {zusage
                  ? <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                  : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                }
              </div>
              <div style={{ fontWeight: 800, fontSize: 20, fontStyle: 'italic', color: 'var(--lbf-text)', marginBottom: 4 }}>
                {zusage ? 'Zugesagt' : 'Abgesagt'}
              </div>
              <div style={{ fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: 13, overflowWrap: 'anywhere' }}>
                {antwort.name ? `als ${antwort.name}. ` : ''}{zusage ? 'Wir freuen uns auf dich.' : 'Schade, vielleicht beim nächsten Mal.'}
              </div>
            </div>
            {zusage && <CalendarButtons termin={termin} />}
            <button
              onClick={() => { setName(antwort.name); setHinweis(''); setBearbeiten(true) }}
              style={{
                width: '100%', padding: '12px', borderRadius: 12,
                border: '1px solid var(--lbf-border)', background: 'transparent',
                color: 'var(--warm-gray)', fontWeight: 700, fontSize: 14,
                cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              Antwort ändern
            </button>
            <div style={{ textAlign: 'center', fontSize: 12, fontStyle: 'italic', color: 'var(--warm-gray)', marginTop: -10 }}>
              Du kannst deine Rückmeldung bis zum Termin anpassen.{' '}
              <button onClick={fuerAndere} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--lbf-akzent)', textDecoration: 'underline', cursor: 'pointer' }}>
                Für eine andere Person antworten
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const gesperrt = submitting || name.trim().length < 2
  return (
    <div style={page}>
      <Logo />
      <div style={karte}>

        <TerminKopf termin={termin} />

        <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {termin.beschreibung && (
            <div style={{ borderTop: '0.5px solid var(--lbf-border-light)', paddingTop: 18 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Details</div>
              <p style={{ fontSize: 14, color: 'var(--lbf-text)', lineHeight: 1.65, margin: 0, opacity: 0.85, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{termin.beschreibung}</p>
            </div>
          )}

          <div>
            <label htmlFor="einladung-name" style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Dein Name</label>
            <input
              id="einladung-name"
              type="text"
              value={name}
              maxLength={80}
              autoComplete="name"
              onChange={e => setName(e.target.value)}
              placeholder="Vor- und Nachname"
              style={{
                width: '100%', padding: '10px 14px', borderRadius: 10,
                border: '1px solid var(--lbf-input-border)',
                background: 'var(--lbf-input-bg)',
                fontSize: 15, fontFamily: 'inherit', color: 'var(--lbf-text)',
                outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => respond('zusagen')}
              disabled={gesperrt}
              style={{
                flex: 1, padding: '13px', borderRadius: 12, border: 'none',
                background: gesperrt ? 'rgba(var(--lbf-rot-rgb),0.4)' : 'var(--lbf-akzent-grund)',
                color: '#fff', fontWeight: 700, fontSize: 15,
                cursor: gesperrt ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit', fontStyle: 'italic',
              }}
            >
              Zusagen
            </button>
            <button
              onClick={() => respond('absagen')}
              disabled={gesperrt}
              style={{
                flex: 1, padding: '13px', borderRadius: 12,
                border: '1px solid var(--lbf-border)',
                background: 'transparent',
                color: 'var(--warm-gray)', fontWeight: 700, fontSize: 15,
                cursor: gesperrt ? 'not-allowed' : 'pointer',
                opacity: gesperrt ? 0.5 : 1,
                fontFamily: 'inherit',
              }}
            >
              Absagen
            </button>
          </div>
          {hinweis && <Hinweis text={hinweis} stark />}
          {bearbeiten && antwort && (
            <button onClick={() => { setBearbeiten(false); setHinweis('') }} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 13, fontStyle: 'italic', color: 'var(--warm-gray)', textDecoration: 'underline', cursor: 'pointer', alignSelf: 'center' }}>
              Abbrechen
            </button>
          )}
        </div>
      </div>

      <div style={{ marginTop: 24, fontSize: 11, fontStyle: 'italic', color: 'var(--warm-gray)' }}>
        responda.systems
      </div>
    </div>
  )
}
