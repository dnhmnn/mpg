import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { EinfuehrungAutomatisch } from '../components/Einfuehrung'
import NeuInResponda from '../components/NeuInResponda'
import { pb } from '../lib/pocketbase'
import LernAssistent from '../components/LernAssistent'
import EkgTrainer from '../components/EkgTrainer'
import WissenBibliothek from '../components/WissenBibliothek'
import Zwischenschirm from '../components/Zwischenschirm'
import { pbFehlerText } from '../lib/pbFehler'
// Rechenkern der Ausbildungen (Prüffälle in src/lib/__tests__/ausbildungen*.test.ts)
import { parseDate, datumText, terminPhase, zeitMs, type TerminPhase } from '../lib/ausbildungen/zeit'
import { htmlBereinigen, sichereAdresse } from '../lib/ausbildungen/html'
import { quizFragenLesen, quizLesen, quizRichtig, type QuizAnzeige } from '../lib/ausbildungen/quiz'
import { zusageSetzen } from '../lib/ausbildungen/rueckmeldung'
import { RAHMEN_SANDBOX, videoEinbettung, videoErkennen } from '../lib/ausbildungen/video'
import { googleKalenderLink, icsHerunterladen, type KalenderTermin } from '../lib/ausbildungen/kalender'

function fmtDate(str: string | null | undefined): string {
  const d = parseDate(str)
  if (isNaN(d.getTime())) return '–'
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
}
function fmtTime(str: string | null | undefined): string {
  const d = parseDate(str)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleString('de-DE', { hour: '2-digit', minute: '2-digit' })
}
const EDITABLE_EXTS = ['docx', 'doc', 'odt', 'rtf', 'txt', 'xlsx', 'xls', 'ods', 'csv', 'pptx', 'ppt', 'odp', 'pdf']

/** Adresse für den Video-Rahmen: nur YouTube und Vimeo, aus der Kennung neu gebaut (video.ts); sonst null */
const getVideoEmbed = videoEinbettung

/** Andere Videos (nicht YouTube oder Vimeo) nur als Link, nur http(s) */
function videoLink(url: string | null | undefined): string | null {
  const v = videoErkennen(url)
  return v && v.art === 'link' ? v.adresse : null
}

/** Dateien eines Felds als Liste (PocketBase liefert bei einer Datei auch einen Text) */
function dateiListe(roh: string | string[] | null | undefined): string[] {
  return Array.isArray(roh) ? roh.filter(Boolean) : (roh ? [roh] : [])
}

/** JSON-Feld lesen; nicht lesbar → leer */
function jsonLesen<T>(roh: unknown, leer: T): T {
  if (roh === null || roh === undefined || roh === '') return leer
  if (typeof roh !== 'string') return (Array.isArray(leer) ? (Array.isArray(roh) ? roh : leer) : (typeof roh === 'object' ? roh : leer)) as T
  try {
    const w = JSON.parse(roh)
    if (Array.isArray(leer)) return (Array.isArray(w) ? w : leer) as T
    return (w && typeof w === 'object' && !Array.isArray(w) ? w : leer) as T
  } catch { return leer }
}

/** Gespeichertes Bild eines Buch-Blocks: Dateiname (neu), Platz im Feld (älter) oder frühere Adresse (nur http/https) */
function bildAdresse(b: { collectionId: string; id: string }, bildArr: string[], blk: { bildDatei?: unknown; bildIdx?: unknown; bildExistingUrl?: unknown }): string | null {
  if (typeof blk.bildDatei === 'string' && bildArr.includes(blk.bildDatei)) return pb.files.getURL(b, blk.bildDatei)
  if (typeof blk.bildIdx === 'number' && bildArr[blk.bildIdx]) return pb.files.getURL(b, bildArr[blk.bildIdx])
  return sichereAdresse(blk.bildExistingUrl)
}

// Was die Teilnehmenden sehen (Durchsicht 03.12.2026): Infos für Teilnehmer und Dateien „Für Teilnehmer“
// (anhang, anhang_links). Nie lernkonzept oder dateien (Dozenten-Info), die Felder werden gar nicht geladen.
interface Termin {
  id: string; collectionId: string; collectionName?: string; name: string; description: string
  start_datetime: string; end_datetime: string; location: string
  dozent: string; status: string
  teilnehmer_info?: string
  anhang?: string | string[]
  anhang_links?: string
  anhang_names?: string
}
const TERMIN_FELDER = 'id,collectionId,collectionName,name,description,start_datetime,end_datetime,location,dozent,status,teilnehmer_info,anhang,anhang_links,anhang_names'
interface TerminDokument {
  id: string; collectionId: string; termin_id: string; name: string
  typ: 'dozent' | 'teilnehmer'; datei?: string; beschreibung?: string; created: string
}
interface TerminUser {
  id: string; termin_id: string; teilnehmer_id: string; status: string; status_am?: string
}
interface Modul {
  id: string; name: string; beschreibung: string
  inhalte: { typ: string; titel: string; inhalt: string; reihenfolge: number }[]
  dauer_minuten: number; min_pass_percent?: number
}
interface ModulProgress {
  id: string; modul_id: string; teilnehmer_id: string
  fortschritt_prozent: number; abgeschlossen_am?: string
}
interface Lernbeitrag {
  id: string; collectionId: string; typ: 'bild' | 'text' | 'video' | 'quiz'
  titel: string; inhalt: string; bild?: string | string[]; video_url?: string
  dateien?: string | string[]
  tags: string[] | string; organisation_id: string; erstellt_von_name: string
  gepinnt: boolean; quiz_daten?: string | { frage: string; antworten: string[]; richtige: number }
  created: string
}

function CalendarButtons({ termin }: { termin: Termin }) {
  // Kalendereintrag mit UID und DTSTAMP, ohne Ende 2 Stunden (kalender.ts)
  const kt: KalenderTermin = { id: termin.id, name: termin.name, beginn: termin.start_datetime, ende: termin.end_datetime, ort: termin.location, beschreibung: termin.description }
  const googleUrl = googleKalenderLink(kt)
  if (!googleUrl) return null
  function downloadICS() { icsHerunterladen(kt) }
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
      <a href={googleUrl} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--lbf-border)', background: 'var(--lbf-card)', color: 'var(--lbf-text)', fontWeight: 600, fontSize: 12, textDecoration: 'none', fontFamily: 'inherit' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
        Google
      </a>
      <button onClick={downloadICS} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--lbf-border)', background: 'var(--lbf-card)', color: 'var(--lbf-text)', fontWeight: 600, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        Apple / iCal
      </button>
    </div>
  )
}

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  zugesagt:   { label: 'Zugesagt',   bg: 'var(--lbf-ok-grund-2)', color: 'var(--lbf-ok-text)' },
  abgesagt:   { label: 'Abgesagt',   bg: 'var(--lbf-fehler-grund-2)', color: 'var(--lbf-fehler-text)' },
  eingeladen: { label: 'Eingeladen', bg: 'rgba(var(--lbf-rot-rgb),0.06)', color: 'var(--warm-gray)' },
  da:         { label: 'Anwesend',   bg: 'var(--lbf-info-grund-2)', color: 'var(--lbf-info-text-2)' },
  fehlend:    { label: 'Gefehlt',    bg: 'var(--lbf-warn-grund-2)', color: 'var(--lbf-warn-text)' },
}

function parseInhalt(raw: any): Record<string, any> {
  if (raw === null || raw === undefined) return {}
  if (typeof raw === 'object') return raw
  try { return JSON.parse(raw) } catch { return {} }
}

function getPatternBg(pattern: string | null): { backgroundImage: string; backgroundSize?: string } | null {
  if (!pattern) return null
  const a = 'rgba(255,255,255,0.18)', b = 'rgba(255,255,255,0.09)'
  switch (pattern) {
    case 'diamante':   return { backgroundImage: `repeating-linear-gradient(45deg,${a} 0,${a} 1px,transparent 0,transparent 12px),repeating-linear-gradient(-45deg,${a} 0,${a} 1px,transparent 0,transparent 12px)` }
    case 'venezia':    return { backgroundImage: `radial-gradient(circle,${a} 1.5px,transparent 1.5px)`, backgroundSize: '10px 10px' }
    case 'marmo':      return { backgroundImage: `repeating-linear-gradient(67deg,transparent 0,transparent 8px,${b} 8px,${b} 10px,transparent 10px,transparent 20px,${a} 20px,${a} 21px,transparent 21px,transparent 32px)` }
    case 'trama':      return { backgroundImage: `repeating-linear-gradient(0deg,${a} 0,${a} 1px,transparent 0,transparent 7px),repeating-linear-gradient(90deg,${a} 0,${a} 1px,transparent 0,transparent 7px)` }
    case 'fiorentino': return { backgroundImage: `repeating-linear-gradient(60deg,${a} 0,${a} 1px,transparent 0,transparent 10px),repeating-linear-gradient(-60deg,${a} 0,${a} 1px,transparent 0,transparent 10px)` }
    case 'capitone':   return { backgroundImage: `radial-gradient(circle,${a} 2px,transparent 2px),repeating-linear-gradient(45deg,${b} 0,${b} 1px,transparent 0,transparent 16px),repeating-linear-gradient(-45deg,${b} 0,${b} 1px,transparent 0,transparent 16px)`, backgroundSize: '16px 16px,auto,auto' }
    default: return null
  }
}

export default function Lernbar() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState<'bibliothek' | 'termine' | 'module' | 'assistent' | 'ekg'>('assistent')
  // „Neu in Responda“ erst nach der Einführung (Lernbar-Benutzer landen nach dem Login hier, nicht im Hub)
  const [einfuehrungOffen, setEinfuehrungOffen] = useState(false)

  const [termine, setTermine] = useState<Termin[]>([])
  const [terminDokumente, setTerminDokumente] = useState<TerminDokument[]>([])
  const [terminUser, setTerminUser] = useState<TerminUser[]>([])
  const [module, setModule] = useState<Modul[]>([])
  const [progress, setProgress] = useState<ModulProgress[]>([])
  const [beitraege, setBeitraege] = useState<Lernbeitrag[]>([])
  const [loading, setLoading] = useState(true)
  // Was beim Laden scheiterte (Durchsicht: Ladefehler sahen aus wie „keine Termine zugewiesen“)
  const [ladeFehler, setLadeFehler] = useState<{ termine?: string; module?: string; beitraege?: string }>({})
  const [laeuft, setLaeuft] = useState(false)
  // Kurzlebiger Schlüssel für Dateien (pb.files.getToken), nie das Anmelde-Token in einer Adresse
  const [dateiToken, setDateiToken] = useState('')
  const meldungTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [feedQuizState, setFeedQuizState] = useState<Record<string, { selected: number | null; submitted: boolean }>>({})
  const [detailTermin, setDetailTermin] = useState<Termin | null>(null)
  const [bibSearch, setBibSearch] = useState('')
  const [bibActiveTag, setBibActiveTag] = useState<string | null>(null)
  const [openBook, setOpenBook] = useState<Lernbeitrag | null>(null)
  const [bookPage, setBookPage] = useState(0)
  const [bookDir, setBookDir] = useState(1)
  const touchStartX = useRef(0)

  useEffect(() => { setBookPage(0); setBookDir(1) }, [openBook?.id])

  // Module player
  const [playerProgress, setPlayerProgress] = useState<ModulProgress | null>(null)
  const [playerStep, setPlayerStep] = useState<'intro' | number>('intro')
  const [quizSelected, setQuizSelected] = useState<number | null>(null)
  const [quizSubmitted, setQuizSubmitted] = useState(false)
  const [modulFailed, setModulFailed] = useState(false)
  const [quizFrageIdx, setQuizFrageIdx] = useState(0)
  const [quizResults, setQuizResults] = useState({ correct: 0, total: 0 })

  useEffect(() => { if (user) loadData() }, [user])
  useEffect(() => () => { if (meldungTimer.current) clearTimeout(meldungTimer.current) }, [])

  // Datei-Schlüssel holen, solange die Details eines Termins offen sind (Dateien „Für Teilnehmer“)
  useEffect(() => {
    if (!detailTermin) return
    let aus = false
    const holen = () => pb.files.getToken({ requestKey: null }).then(t => { if (!aus) setDateiToken(t) }).catch(() => { if (!aus) setDateiToken('') })
    holen()
    const takt = setInterval(holen, 90_000)
    return () => { aus = true; clearInterval(takt) }
  }, [detailTermin?.id])

  function showMsg(text: string, type: 'success' | 'error') {
    // Ein Timer: eine spätere Meldung wird nicht von der Uhr einer früheren weggenommen; Fehler stehen länger
    if (meldungTimer.current) clearTimeout(meldungTimer.current)
    setMessage({ text, type })
    meldungTimer.current = setTimeout(() => setMessage(null), type === 'error' ? 8000 : 3000)
  }

  /** Filter „feld = a || feld = b …“ mit Platzhaltern (pb.filter), nie Werte in den Text geklebt */
  function einerVon(feld: string, ids: string[]): string {
    const werte: Record<string, string> = {}
    ids.forEach((id, i) => { werte['v' + i] = id })
    return pb.filter(ids.map((_, i) => `${feld} = {:v${i}}`).join(' || '), werte)
  }

  /** Fehlt eine Sammlung am Server (404), ist sie leer; alles andere ist ein Ladefehler */
  const fehltSammlung = (e: unknown) => (e as { status?: number })?.status === 404

  async function loadData() {
    if (!user) return
    setLoading(true)
    const fehler: { termine?: string; module?: string; beitraege?: string } = {}
    const ich = user.id
    // Termine und Unterlagen
    try {
      const tuRecords = await pb.collection('ausbildungen_termine_user').getFullList<TerminUser>({
        filter: pb.filter('teilnehmer_id = {:ich}', { ich }), requestKey: null,
      })
      setTerminUser(tuRecords)
      const terminIds = [...new Set(tuRecords.map(r => r.termin_id).filter(Boolean))]
      if (terminIds.length > 0) {
        const tr = await pb.collection('ausbildungen_termine').getFullList<Termin>({
          filter: einerVon('id', terminIds), sort: 'start_datetime', fields: TERMIN_FELDER, requestKey: null,
        })
        setTermine(tr)
        try {
          const dr = await pb.collection('ausbildungen_dokumente').getFullList<TerminDokument>({
            filter: `typ = "teilnehmer" && (${einerVon('termin_id', terminIds)})`,
            requestKey: null,
          })
          setTerminDokumente(dr)
        } catch (e) { if (!fehltSammlung(e)) fehler.termine = 'Unterlagen: ' + pbFehlerText(e) }
      } else setTermine([])
    } catch (e) {
      if (!fehltSammlung(e)) fehler.termine = pbFehlerText(e)
    }
    // Module
    try {
      const pr = await pb.collection('ausbildungen_module_progress').getFullList<ModulProgress>({
        filter: pb.filter('teilnehmer_id = {:ich}', { ich }), requestKey: null,
      })
      setProgress(pr)
      const modulIds = [...new Set(pr.map(r => r.modul_id).filter(Boolean))]
      if (modulIds.length > 0) {
        const mr = await pb.collection('ausbildungen_module').getFullList<Modul>({ filter: einerVon('id', modulIds), requestKey: null })
        setModule(mr)
      } else setModule([])
    } catch (e) {
      if (!fehltSammlung(e)) fehler.module = pbFehlerText(e)
    }
    // Beiträge der eigenen Organisation
    try {
      if (user.organization_id) {
        const br = await pb.collection('lernbar_beitraege').getFullList<Lernbeitrag>({
          filter: pb.filter('organisation_id = {:org}', { org: user.organization_id }), sort: '-gepinnt,-created', requestKey: null,
        })
        setBeitraege(br)
      }
    } catch (e) {
      if (!fehltSammlung(e)) fehler.beitraege = pbFehlerText(e)
    }
    setLadeFehler(fehler)
    setLoading(false)
  }

  /** Zu- oder Absage: mit Zeitpunkt (status_am), damit sie gegen ältere Antworten über den Link gewinnt */
  async function updateTerminStatus(terminUserId: string, status: 'zugesagt' | 'abgesagt'): Promise<boolean> {
    if (laeuft) return false
    setLaeuft(true)
    try {
      const rec = await pb.collection('ausbildungen_termine_user').update<TerminUser>(terminUserId, zusageSetzen(status, Date.now()), { requestKey: null })
      setTerminUser(prev => prev.map(t => t.id === terminUserId ? { ...t, ...rec } : t))
      showMsg(status === 'zugesagt' ? 'Zugesagt' : 'Abgesagt', 'success')
      return true
    } catch (e) {
      showMsg('Nicht gespeichert: ' + pbFehlerText(e), 'error')
      return false
    } finally { setLaeuft(false) }
  }

  async function markModulDone(progressId: string) {
    try {
      const rec = await pb.collection('ausbildungen_module_progress').update<ModulProgress>(progressId, {
        abgeschlossen_am: new Date().toISOString(), fortschritt_prozent: 100
      }, { requestKey: null })
      setProgress(prev => prev.map(p => p.id === progressId ? { ...p, ...rec } : p))
      showMsg('Modul abgeschlossen', 'success')
    } catch (e) { showMsg('Nicht gespeichert: ' + pbFehlerText(e), 'error') }
  }

  // Nur Fortschritte, deren Modul geladen ist (sonst zählten fehlende Module mit)
  const sichtbarerFortschritt = progress.filter(p => module.some(m => m.id === p.modul_id))
  const doneMods = sichtbarerFortschritt.filter(p => p.abgeschlossen_am).length
  // Bevorstehend und laufend nach der Uhr, nicht nur nach dem Status (zeit.ts, terminPhase)
  const jetzt = Date.now()
  const phaseVon = (t: Termin): TerminPhase => terminPhase(t, jetzt)
  const offenePhase = (p: TerminPhase) => p === 'bevorstehend' || p === 'laufend'
  const upcomingTermine = termine.filter(t => offenePhase(phaseVon(t)))

  if (authLoading || loading) return <Zwischenschirm />

  // ── MODULE PLAYER (full screen) ──────────────────────────────────────────
  if (playerProgress) {
    const mod = module.find(m => m.id === playerProgress.modul_id)
    if (!mod) { setPlayerProgress(null); return null }
    const rawInhalte = mod.inhalte
    // Reihenfolge wie in der Verwaltung (reihenfolge, bei Gleichstand der Platz in der Liste)
    const blocks = jsonLesen<any[]>(rawInhalte, []).map((b, i) => ({ b, i })).sort((x, y) => (Number(x.b?.reihenfolge) - Number(y.b?.reihenfolge)) || (x.i - y.i)).map(x => x.b)
    const totalBlocks = blocks.length
    const isLast = typeof playerStep === 'number' && playerStep === totalBlocks - 1
    const passPercent = mod.min_pass_percent ?? 100
    const currentBlock = typeof playerStep === 'number' ? blocks[playerStep] : null

    function resetPlayer() {
      setPlayerProgress(null); setPlayerStep('intro'); setQuizSelected(null)
      setQuizSubmitted(false); setModulFailed(false); setQuizFrageIdx(0); setQuizResults({ correct: 0, total: 0 })
    }
    function advanceBlock() {
      setQuizSelected(null); setQuizSubmitted(false); setQuizFrageIdx(0)
      if (playerStep === 'intro') { setPlayerStep(0); return }
      if (typeof playerStep === 'number') {
        if (isLast) {
          const passed = quizResults.total === 0 || (quizResults.correct / quizResults.total * 100) >= passPercent
          if (passed) { markModulDone(playerProgress.id); resetPlayer() } else { setModulFailed(true) }
        } else { setPlayerStep(playerStep + 1) }
      }
    }

    return (
      <div style={{ minHeight: '100dvh', background: 'var(--warm-bg)', fontFamily: "'Atkinson Hyperlegible', Inter, -apple-system, sans-serif" }}>
        {/* Player Header */}
        <div style={{ position: 'sticky', top: 0, zIndex: 100, background: 'var(--lbf-card)', borderBottom: '1px solid var(--lbf-border)', padding: 'calc(env(safe-area-inset-top) + 12px) 16px 12px' }}>
          <div style={{ maxWidth: 600, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={resetPlayer} style={{ background: 'none', border: 'none', padding: '6px 8px 6px 0', cursor: 'pointer', color: 'var(--lbf-akzent)', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600, fontSize: 14, fontFamily: 'inherit' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
              Zurück
            </button>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--lbf-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mod.name}</div>
              {playerStep !== 'intro' && !modulFailed && (
                <div style={{ fontSize: 12, color: 'var(--warm-gray)', marginTop: 1 }}>Block {(playerStep as number) + 1} / {totalBlocks}</div>
              )}
            </div>
            {playerStep !== 'intro' && totalBlocks > 0 && !modulFailed && (
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--lbf-akzent)' }}>{Math.round(((playerStep as number) / totalBlocks) * 100)}%</div>
            )}
          </div>
          {playerStep !== 'intro' && totalBlocks > 0 && !modulFailed && (
            <div style={{ marginTop: 10, height: 3, background: 'var(--lbf-border)', borderRadius: 99 }}>
              <div style={{ height: 3, background: 'var(--lbf-akzent)', borderRadius: 99, width: `${Math.round(((playerStep as number) / totalBlocks) * 100)}%`, transition: 'width 0.3s' }} />
            </div>
          )}
        </div>

        <div style={{ maxWidth: 600, margin: '0 auto', padding: '24px 16px 40px' }}>
          {/* Intro */}
          {playerStep === 'intro' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 22, color: 'var(--lbf-text)', marginBottom: 8 }}>{mod.name}</div>
                {mod.beschreibung && <div style={{ fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.65 }}>{mod.beschreibung}</div>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[
                  { val: mod.dauer_minuten, label: 'Minuten' },
                  { val: totalBlocks, label: 'Blöcke' },
                  { val: blocks.filter((b: any) => b.typ === 'quiz').length, label: 'Quiz' },
                ].map(({ val, label }) => (
                  <div key={label} style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '14px 16px', textAlign: 'center', borderLeft: '3px solid var(--lbf-akzent)' }}>
                    <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--lbf-akzent)', fontStyle: 'italic' }}>{val}</div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.1em', marginTop: 4 }}>{label}</div>
                  </div>
                ))}
              </div>
              {blocks.filter((b: any) => b.typ === 'quiz').length > 0 && (
                <div style={{ background: 'var(--warm-bg)', border: '1px solid var(--lbf-border)', borderRadius: 10, padding: '12px 14px', fontSize: 13, color: 'var(--warm-gray)' }}>
                  Dieses Modul enthält Quiz-Fragen. Mindestens {passPercent}% müssen richtig beantwortet werden.
                </div>
              )}
              <button onClick={advanceBlock} style={{ width: '100%', padding: 16, borderRadius: 12, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', marginTop: 4 }}>
                Starten
              </button>
            </div>
          )}

          {/* Failed */}
          {modulFailed && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ background: 'var(--lbf-fehler-grund)', border: '1px solid #fecaca', borderRadius: 14, padding: '24px 20px', textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: 20, color: 'var(--lbf-fehler-text-2)', marginBottom: 8 }}>Nicht bestanden</div>
                <div style={{ fontSize: 14, color: 'var(--lbf-fehler-text)', lineHeight: 1.5 }}>
                  {quizResults.correct} von {quizResults.total} Fragen richtig ({quizResults.total > 0 ? Math.round(quizResults.correct / quizResults.total * 100) : 0}%). Mindestens {passPercent}% erforderlich.
                </div>
              </div>
              <button onClick={() => { setPlayerStep('intro'); setQuizSelected(null); setQuizSubmitted(false); setModulFailed(false); setQuizFrageIdx(0); setQuizResults({ correct: 0, total: 0 }) }}
                style={{ width: '100%', padding: 16, borderRadius: 12, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' }}>
                Neu starten
              </button>
            </div>
          )}

          {/* Text Block */}
          {!modulFailed && currentBlock?.typ === 'text' && (
            <div>
              {currentBlock.titel && <div style={{ fontWeight: 700, fontSize: 20, color: 'var(--lbf-text)', marginBottom: 14 }}>{currentBlock.titel}</div>}
              <div style={{ fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.75, whiteSpace: 'pre-wrap', marginBottom: 28 }}>{currentBlock.inhalt}</div>
              <button onClick={advanceBlock} style={{ width: '100%', padding: 16, borderRadius: 12, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' }}>
                {isLast ? 'Abschließen' : 'Weiter'}
              </button>
            </div>
          )}

          {/* Quiz Block */}
          {!modulFailed && currentBlock?.typ === 'quiz' && (() => {
            // Fragen über quiz.ts: leere Antworten fallen weg, die richtige verrutscht dabei nicht
            const fragen: QuizAnzeige[] = quizFragenLesen(currentBlock.inhalt)
            const currentFrage = fragen[quizFrageIdx]
            const isLastFrage = quizFrageIdx >= fragen.length - 1
            if (!currentFrage) return (
              <button onClick={advanceBlock} style={{ width: '100%', padding: 16, borderRadius: 12, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' }}>
                {isLast ? 'Abschließen' : 'Weiter'}
              </button>
            )
            const antworten: string[] = currentFrage.antworten
            // Ohne gültige Markierung ist keine Antwort richtig (null), statt still eine falsche zu werten
            const richtige = currentFrage.richtige ?? -1
            return (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                  Quiz{fragen.length > 1 ? ` · Frage ${quizFrageIdx + 1} / ${fragen.length}` : ''}
                </div>
                <div style={{ fontWeight: 600, fontSize: 17, color: 'var(--lbf-text)', marginBottom: 18, lineHeight: 1.5 }}>{currentFrage.frage}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                  {antworten.map((a, idx) => {
                    let bg = 'var(--lbf-card)', border = '1.5px solid var(--lbf-border)', color = 'var(--lbf-text)'
                    if (quizSubmitted) {
                      if (idx === richtige) { bg = 'var(--lbf-ok-grund)'; border = '2px solid #16a34a'; color = 'var(--lbf-ok-text)' }
                      else if (idx === quizSelected) { bg = 'var(--lbf-fehler-grund)'; border = '2px solid var(--lbf-akzent)'; color = 'var(--lbf-akzent)' }
                    } else if (idx === quizSelected) {
                      bg = 'var(--warm-bg)'; border = '2px solid var(--lbf-akzent)'; color = 'var(--lbf-akzent)'
                    }
                    return (
                      <button key={idx} disabled={quizSubmitted} onClick={() => setQuizSelected(idx)}
                        style={{ padding: '13px 16px', borderRadius: 12, border, background: bg, color, fontWeight: idx === quizSelected || (quizSubmitted && idx === richtige) ? 700 : 400, fontSize: 15, cursor: quizSubmitted ? 'default' : 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
                        {a}
                      </button>
                    )
                  })}
                </div>
                {!quizSubmitted ? (
                  <button disabled={quizSelected === null}
                    onClick={() => { setQuizResults(prev => ({ correct: prev.correct + (quizRichtig(currentFrage, quizSelected) ? 1 : 0), total: prev.total + 1 })); setQuizSubmitted(true) }}
                    style={{ width: '100%', padding: 16, borderRadius: 12, border: 'none', background: quizSelected === null ? 'var(--warm-bg)' : 'var(--lbf-akzent-grund)', color: quizSelected === null ? 'var(--warm-gray)' : '#fff', fontWeight: 700, fontSize: 16, cursor: quizSelected === null ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                    Antworten
                  </button>
                ) : (
                  <div>
                    <div style={{ borderRadius: 12, padding: '13px 16px', textAlign: 'center', marginBottom: 14, fontWeight: 700, background: quizSelected === richtige ? 'var(--lbf-ok-grund)' : 'var(--lbf-fehler-grund)', border: quizSelected === richtige ? '1px solid #bbf7d0' : '1px solid #fecaca', color: quizSelected === richtige ? 'var(--lbf-ok-text)' : 'var(--lbf-akzent)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {quizSelected === richtige
                          ? <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Richtig!</>
                          : <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Falsch</>}
                      </span>
                    </div>
                    <button onClick={() => {
                        if (isLastFrage) { advanceBlock() }
                        else { setQuizFrageIdx(quizFrageIdx + 1); setQuizSelected(null); setQuizSubmitted(false) }
                      }}
                      style={{ width: '100%', padding: 16, borderRadius: 12, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' }}>
                      {isLastFrage ? (isLast ? 'Abschließen' : 'Weiter') : 'Nächste Frage'}
                    </button>
                  </div>
                )}
              </div>
            )
          })()}
        </div>

        {/* Toast */}
        {message && (
          <div role={message.type === 'error' ? 'alert' : 'status'} style={{ position: 'fixed', bottom: 32, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, padding: '12px 20px', borderRadius: 12, fontSize: 14, fontWeight: 600, whiteSpace: 'normal', width: 'max-content', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box', background: message.type === 'success' ? 'var(--lbf-ok-grund)' : 'var(--lbf-fehler-grund)', border: `1px solid ${message.type === 'success' ? '#bbf7d0' : '#fecaca'}`, color: message.type === 'success' ? 'var(--lbf-ok-text)' : 'var(--lbf-fehler-text-2)', boxShadow: '0 4px 16px rgba(0,0,0,0.12)' }}>
            {message.text}
          </div>
        )}
      </div>
    )
  }

  // ── MAIN VIEW ────────────────────────────────────────────────────────────
  const parseTags = (raw: string[] | string): string[] => {
    if (Array.isArray(raw)) return raw
    try { const p = JSON.parse(raw as string); return Array.isArray(p) ? p : [] } catch { return [] }
  }
  const parseQuiz = (raw: any) => {
    if (!raw) return null
    if (typeof raw === 'object' && raw.frage) return raw
    try { const p = JSON.parse(raw); return p?.frage ? p : null } catch { return null }
  }

  const lernbarBadge = upcomingTermine.length + (sichtbarerFortschritt.length - doneMods)

  const allBibTags = [...new Set(beitraege.flatMap(b => parseTags(b.tags)))]
  const filteredBeitraege = beitraege.filter(b => {
    const tags = parseTags(b.tags)
    if (bibActiveTag && !tags.includes(bibActiveTag)) return false
    if (bibSearch.trim()) {
      const q = bibSearch.toLowerCase()
      const inhaltText = typeof b.inhalt === 'string' ? b.inhalt : JSON.stringify(b.inhalt || '')
      return b.titel.toLowerCase().includes(q) || inhaltText.toLowerCase().includes(q) || tags.some(t => t.toLowerCase().includes(q))
    }
    return true
  })

  const BOTTOM_TABS = [
    {
      id: 'assistent' as const, label: 'Assistent',
      badge: 0,
      icon: <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"/><path d="M19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14z"/></svg>
    },
    {
      id: 'bibliothek' as const, label: 'Bibliothek',
      badge: 0,
      icon: <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
    },
    {
      id: 'termine' as const, label: 'Termine',
      badge: upcomingTermine.length,
      icon: <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
    },
    {
      id: 'module' as const, label: 'Module',
      badge: sichtbarerFortschritt.length - doneMods,
      icon: <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
    },
    {
      id: 'ekg' as const, label: 'EKG',
      badge: 0,
      icon: <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>
    },
  ]

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--warm-bg)', fontFamily: "'Atkinson Hyperlegible', Inter, -apple-system, sans-serif" }}>
      {/* Wer nur die Lernbar hat, landet nach dem Login hier — die Einführung kommt dann hier */}
      <EinfuehrungAutomatisch user={user} verzoegerung={600} onSichtbar={setEinfuehrungOffen} />
      <NeuInResponda user={user} bereit={!!user && !einfuehrungOffen} />
      {/* Header — masthead */}
      <div style={{ background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', position: 'sticky', top: 0, zIndex: 100, paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'max(20px, env(safe-area-inset-left))', paddingRight: 'max(20px, env(safe-area-inset-right))' } as React.CSSProperties}>
        <div style={{ height: 60, display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/hub" aria-label="Zurück zur Übersicht" style={{ display: 'flex', color: 'var(--lbf-akzent)', textDecoration: 'none', flexShrink: 0 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          </Link>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: '-0.01em', color: 'var(--lbf-text)' }}>Lernbar</div>
            <div style={{ fontStyle: 'italic', fontSize: 11, color: 'var(--warm-gray)', marginTop: 1 }}>{user?.organization_name || 'Responda'}</div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: 600, margin: '0 auto', padding: (tab === 'assistent' || tab === 'ekg') ? 0 : tab === 'bibliothek' ? '14px 14px calc(84px + env(safe-area-inset-bottom))' : '20px 16px calc(84px + env(safe-area-inset-bottom))' }}>

        {/* ── KI-ASSISTENT ── */}
        {tab === 'assistent' && <LernAssistent />}

        {/* ── EKG-TRAINER ── */}
        {tab === 'ekg' && user && <EkgTrainer user={user as any} showMessage={showMsg} />}

        {/* ── BIBLIOTHEK ── */}
        {tab === 'bibliothek' && (() => {
          // Einband-Farben gehören zum Buchdeckel (dunkel mit heller Schrift) — bleiben hart
          const COVER: Record<string, { bg: string; spine: string; label: string }> = {
            text:  { bg: 'linear-gradient(165deg, #600812 0%, #3d0408 100%)', spine: 'rgba(0,0,0,0.3)', label: 'Text' },
            bild:  { bg: 'linear-gradient(165deg, #7c2d12 0%, #431407 100%)', spine: 'rgba(0,0,0,0.3)', label: 'Bild' },
            video: { bg: 'linear-gradient(165deg, #065f46 0%, #022c22 100%)', spine: 'rgba(0,0,0,0.3)', label: 'Video' },
            quiz:  { bg: 'linear-gradient(165deg, #1e3a8a 0%, #0f172a 100%)', spine: 'rgba(0,0,0,0.3)', label: 'Quiz' },
          }

          const renderBook = (b: Lernbeitrag) => {
            const tags = parseTags(b.tags)
            const bildArr2 = Array.isArray(b.bild) ? b.bild : (b.bild ? [b.bild] : [])
            const bInhalt = parseInhalt(b.inhalt)
            let bookColor: string | null = null
            let bookPattern: string | null = null
            if (bInhalt?.v === 2) { if (bInhalt.color) bookColor = bInhalt.color; if (bInhalt.pattern) bookPattern = bInhalt.pattern }
            // Resolve cover image: prefer cover_block_id, else first bild
            let bildUrl: string | null = null
            if (bInhalt?.v === 2 && bInhalt.cover_block_id && Array.isArray(bInhalt.pages)) {
              outer: for (const page of bInhalt.pages as any[]) {
                for (const blk of (page.blocks || []) as any[]) {
                  if (blk.id === bInhalt.cover_block_id && blk.type === 'bild') {
                    bildUrl = bildAdresse(b, bildArr2, blk)
                    break outer
                  }
                }
              }
            }
            if (!bildUrl) {
              const first = bildArr2[0]
              if (first) bildUrl = pb.files.getURL(b, first)
            }
            const cfg = bookColor
              ? (() => { const r = parseInt(bookColor.slice(1,3),16), g = parseInt(bookColor.slice(3,5),16), bv = parseInt(bookColor.slice(5,7),16); return { bg: `linear-gradient(165deg, ${bookColor} 0%, rgb(${Math.round(r*.55)},${Math.round(g*.55)},${Math.round(bv*.55)}) 100%)`, spine: 'rgba(0,0,0,0.3)', label: '' } })()
              : (COVER[b.typ] || COVER.text)
            return (
              <div key={b.id} onClick={() => setOpenBook(b)} style={{
                cursor: 'pointer', borderRadius: 10, overflow: 'hidden',
                aspectRatio: '3/4', position: 'relative',
                background: bildUrl ? '#1a0e08' : cfg.bg, // dunkler Einband hinter dem Titelbild, keine Schrift — bleibt hart
                boxShadow: '3px 5px 18px rgba(0,0,0,0.28), inset -3px 0 8px rgba(0,0,0,0.18)',
              }}>
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 7, background: cfg.spine, zIndex: 3 }} />
                {!bildUrl && bookPattern && (() => { const pp = getPatternBg(bookPattern); return pp ? <div style={{ position: 'absolute', inset: 0, backgroundImage: pp.backgroundImage, backgroundSize: pp.backgroundSize || 'auto', zIndex: 1, pointerEvents: 'none' }} /> : null })()}
                {bildUrl && <img src={bildUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
                <div style={{ position: 'absolute', inset: 0, background: bildUrl ? 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.05) 55%, transparent 100%)' : 'none', zIndex: 2 }} />
                {b.gepinnt && (
                  <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 4 }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="rgba(253,232,216,0.9)"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5v6h2v-6h5v-2l-2-2z"/></svg>
                  </div>
                )}
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '14px 12px 14px 20px', zIndex: 4 }}>
                  <div style={{ fontSize: 8, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.18em', color: 'rgba(255,255,255,0.5)', marginBottom: 5 }}>{cfg.label}</div>
                  <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 14, color: '#fff', lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as const } as React.CSSProperties}>{b.titel}</div>
                  {tags.length > 0 && (
                    <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', fontStyle: 'italic', marginTop: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tags.slice(0, 3).map(t => `#${t}`).join(' ')}
                    </div>
                  )}
                </div>
              </div>
            )
          }

          const pinned = filteredBeitraege.filter(b => b.gepinnt)
          const regular = filteredBeitraege.filter(b => !b.gepinnt)

          return (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {/* Search */}
              <div style={{ position: 'relative', marginBottom: 12 }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--warm-gray)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input type="search" placeholder="Titel, Inhalt oder Tag suchen…" value={bibSearch} onChange={e => setBibSearch(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px 10px 36px', border: '1.5px solid rgba(var(--lbf-rot-rgb),0.15)', borderRadius: 10, background: 'var(--lbf-card)', fontSize: 14, fontFamily: 'inherit', color: 'var(--lbf-text)', boxSizing: 'border-box', WebkitAppearance: 'none' }} />
              </div>

              {/* Tag chips */}
              {allBibTags.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
                  {allBibTags.map(tag => (
                    <button key={tag} onClick={() => setBibActiveTag(bibActiveTag === tag ? null : tag)}
                      style={{ fontSize: 11, fontWeight: 700, fontStyle: 'italic', color: bibActiveTag === tag ? '#fff' : 'var(--lbf-akzent)', background: bibActiveTag === tag ? 'var(--lbf-akzent-grund)' : 'rgba(var(--lbf-rot-rgb),0.07)', border: 'none', borderRadius: 99, padding: '4px 10px', cursor: 'pointer', fontFamily: 'inherit' }}>
                      #{tag}
                    </button>
                  ))}
                </div>
              )}

              {/* Nachschlagewerk-Regal (Wissensbasis) — über dieselbe Suche/Tags gefiltert */}
              <WissenBibliothek organizationId={user?.organization_id || ''} search={bibSearch} activeTag={bibActiveTag} />

              {ladeFehler.beitraege && (
                <div role="alert" style={{ background: 'var(--lbf-fehler-grund)', color: 'var(--lbf-fehler-text-2)', borderRadius: 12, padding: '12px 14px', fontSize: 14, marginBottom: 12 }}>
                  Beiträge nicht geladen: {ladeFehler.beitraege}{' '}
                  <button onClick={() => loadData()} style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>Erneut laden</button>
                </div>
              )}
              {!ladeFehler.beitraege && filteredBeitraege.length === 0 && (
                <div style={{ textAlign: 'center', color: 'var(--warm-gray)', padding: '64px 16px 24px', fontSize: 15, fontStyle: 'italic' }}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(var(--lbf-rot-rgb),0.2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 12px' }}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                  {bibSearch || bibActiveTag ? 'Keine Treffer' : 'Noch keine Beiträge'}
                </div>
              )}

              {pinned.length > 0 && (
                <>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>Angepinnt</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>{pinned.map(renderBook)}</div>
                </>
              )}
              {regular.length > 0 && (
                <>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>{pinned.length > 0 ? 'Alle Beiträge' : 'Lernbücher'}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>{regular.map(renderBook)}</div>
                </>
              )}
            </div>
          )
        })()}

        {/* ── TERMINE (Timeline) ── */}
        {tab === 'termine' && (
          <div>
            {ladeFehler.termine && (
              <div role="alert" style={{ background: 'var(--lbf-fehler-grund)', color: 'var(--lbf-fehler-text-2)', borderRadius: 12, padding: '12px 14px', fontSize: 14, marginBottom: 12 }}>
                Termine nicht vollständig geladen: {ladeFehler.termine}{' '}
                <button onClick={() => loadData()} style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>Erneut laden</button>
              </div>
            )}
            {!ladeFehler.termine && termine.length === 0 && (
              <div style={{ textAlign: 'center', color: 'var(--warm-gray)', padding: '64px 0 24px', fontSize: 15, fontStyle: 'italic' }}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(var(--lbf-rot-rgb),0.2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 12px' }}><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                Keine Termine zugewiesen
              </div>
            )}
            {termine.length > 0 && (() => {
              // Gruppen und Knöpfe aus derselben Rechnung wie der Zähler (terminPhase): abgesagte und vergangene
              // Termine stehen nie unter „Bevorstehend“ und haben keinen Zusagen-Knopf
              const start = (t: Termin) => zeitMs(t.start_datetime) ?? 0
              const upcoming = termine.filter(t => offenePhase(phaseVon(t))).sort((a, b) => start(a) - start(b))
              const past = termine.filter(t => phaseVon(t) === 'vorbei').sort((a, b) => start(b) - start(a))
              const abgesagt = termine.filter(t => phaseVon(t) === 'abgesagt').sort((a, b) => start(b) - start(a))

              const renderCard = (termin: Termin) => {
                const tu = terminUser.find(t => t.termin_id === termin.id)
                const phase = phaseVon(termin)
                const offen = offenePhase(phase)
                const cfg = phase === 'abgesagt'
                  ? { label: 'Termin abgesagt', bg: 'rgba(var(--lbf-grau-rgb),0.12)', color: 'var(--warm-gray)' }
                  : phase === 'laufend' ? { label: 'Läuft', bg: 'rgba(217,119,6,0.12)', color: '#b45309' }
                  : tu ? statusConfig[tu.status] : null
                const isPast = !offen
                const startTime = fmtTime(termin.start_datetime)
                const endTime = termin.end_datetime ? fmtTime(termin.end_datetime) : ''
                const d = parseDate(termin.start_datetime)
                const dayNum = isNaN(d.getTime()) ? '?' : d.getDate().toString()
                const monthName = isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '').toUpperCase()
                const weekday = isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '').toUpperCase()
                const stripColor = tu?.status === 'zugesagt' ? '#16a34a' : tu?.status === 'abgesagt' ? '#dc2626' : 'var(--lbf-akzent)'
                const hasActions = !!tu && offen && (tu.status === 'eingeladen' || tu.status === 'abgesagt' || tu.status === 'zugesagt' || !tu.status)

                return (
                  <div key={termin.id} onClick={() => setDetailTermin(termin)} style={{ background: 'var(--lbf-card)', borderRadius: 12, boxShadow: '0 1px 5px rgba(0,0,0,0.08)', overflow: 'hidden', cursor: 'pointer', opacity: isPast ? 0.6 : 1 }}>
                    {/* Status strip */}
                    {!isPast && <div style={{ height: 3, background: stripColor }} />}

                    <div style={{ display: 'flex' }}>
                      {/* Date column */}
                      <div style={{ width: 64, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '14px 0', borderRight: '0.5px solid rgba(var(--lbf-rot-rgb),0.1)', gap: 1 }}>
                        <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--warm-gray)' }}>{weekday}</span>
                        <span style={{ fontSize: 30, fontWeight: 800, color: isPast ? 'var(--warm-gray)' : 'var(--lbf-akzent)', fontStyle: 'italic', lineHeight: 1 }}>{dayNum}</span>
                        <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--warm-gray)' }}>{monthName}</span>
                      </div>

                      {/* Content */}
                      <div style={{ flex: 1, padding: '12px 14px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.3, textDecoration: phase === 'abgesagt' ? 'line-through' : 'none' }}>{termin.name}</div>
                          {cfg && (
                            <span style={{ flexShrink: 0, padding: '2px 8px', borderRadius: 99, background: cfg.bg, color: cfg.color, fontWeight: 700, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              {cfg.label}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {startTime && (
                            <span style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic' }}>
                              {startTime}{endTime ? ` – ${endTime}` : ''} Uhr
                            </span>
                          )}
                          {termin.location && (
                            <span style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic' }}>{termin.location}</span>
                          )}
                          {termin.dozent && (
                            <span style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic' }}>{termin.dozent}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action area */}
                    <div style={{ borderTop: '0.5px solid var(--lbf-border-light)', padding: '8px 12px', background: 'var(--lbf-fuss)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                      {hasActions && tu!.status !== 'zugesagt' && (
                        <button onClick={() => updateTerminStatus(tu!.id, 'zugesagt')} disabled={laeuft}
                          style={{ padding: '6px 14px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
                          Zusagen
                        </button>
                      )}
                      {hasActions && tu!.status !== 'abgesagt' && (
                        <button onClick={() => updateTerminStatus(tu!.id, 'abgesagt')} disabled={laeuft}
                          style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', background: 'transparent', color: 'var(--warm-gray)', fontWeight: 600, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
                          Absagen
                        </button>
                      )}
                      {tu?.status === 'zugesagt' && offen && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <CalendarButtons termin={termin} />
                        </div>
                      )}
                      <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--warm-gray)', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: 3 }} onClick={() => setDetailTermin(termin)}>
                        Details
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                      </span>
                    </div>
                  </div>
                )
              }

              const abschnitt = (titel: string, liste: Termin[], erster: boolean, akzent: boolean) => liste.length > 0 && (
                <>
                  <div style={{ fontSize: 10, fontWeight: 700, color: akzent ? 'var(--lbf-akzent)' : 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.14em', paddingLeft: 2, marginTop: erster ? 0 : 8, marginBottom: 2 }}>{titel}</div>
                  {liste.map(renderCard)}
                </>
              )
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {abschnitt('Bevorstehend', upcoming, true, true)}
                  {abschnitt('Vergangen', past, upcoming.length === 0, false)}
                  {abschnitt('Abgesagt', abgesagt, upcoming.length === 0 && past.length === 0, false)}
                </div>
              )
            })()}
          </div>
        )}

        {/* ── MODULE ── */}
        {tab === 'module' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {ladeFehler.module && (
              <div role="alert" style={{ background: 'var(--lbf-fehler-grund)', color: 'var(--lbf-fehler-text-2)', borderRadius: 12, padding: '12px 14px', fontSize: 14 }}>
                Module nicht geladen: {ladeFehler.module}{' '}
                <button onClick={() => loadData()} style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>Erneut laden</button>
              </div>
            )}
            {!ladeFehler.module && sichtbarerFortschritt.length === 0 && (
              <div style={{ textAlign: 'center', color: 'var(--warm-gray)', padding: '64px 0 24px', fontSize: 15, fontStyle: 'italic' }}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(var(--lbf-rot-rgb),0.2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', margin: '0 auto 12px' }}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                Noch keine Lernmodule zugewiesen
              </div>
            )}
            {sichtbarerFortschritt.length > 0 && (
              <div style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '16px 18px', boxShadow: 'var(--lbf-shadow)', marginBottom: 8 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>Gesamtfortschritt</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--lbf-text)' }}>{doneMods} von {sichtbarerFortschritt.length} abgeschlossen</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--lbf-akzent)', fontStyle: 'italic' }}>{Math.round((doneMods / sichtbarerFortschritt.length) * 100)}%</span>
                </div>
                <div style={{ background: 'var(--lbf-border-light)', borderRadius: 99, height: 4 }}>
                  <div style={{ background: 'var(--lbf-akzent)', borderRadius: 99, height: 4, width: `${Math.round((doneMods / sichtbarerFortschritt.length) * 100)}%`, transition: 'width 0.4s' }} />
                </div>
              </div>
            )}
            {progress.map(p => {
              const mod = module.find(m => m.id === p.modul_id)
              if (!mod) return null
              const isDone = !!p.abgeschlossen_am
              return (
                <div key={p.id} style={{ background: 'var(--lbf-card)', borderRadius: 12, borderLeft: `3px solid ${isDone ? '#16a34a' : 'var(--lbf-akzent)'}`, boxShadow: 'var(--lbf-shadow)', overflow: 'hidden' }}>
                  <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--lbf-text)' }}>{mod.name}</div>
                      {mod.beschreibung && <div style={{ fontSize: 12, color: 'var(--warm-gray)', marginTop: 2, fontStyle: 'italic' }}>{mod.beschreibung}</div>}
                      <div style={{ fontSize: 11, color: 'var(--warm-gray)', marginTop: 4, fontStyle: 'italic' }}>{mod.dauer_minuten} Min · {mod.inhalte?.length || 0} Blöcke</div>
                    </div>
                    {isDone ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: 'var(--lbf-ok-grund-2)', color: 'var(--lbf-ok-text-3)', flexShrink: 0 }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                        Fertig
                      </span>
                    ) : (
                      <button onClick={() => { setPlayerProgress(p); setPlayerStep('intro'); setQuizSelected(null); setQuizSubmitted(false); setModulFailed(false); setQuizFrageIdx(0); setQuizResults({ correct: 0, total: 0 }) }}
                        style={{ padding: '9px 16px', borderRadius: 8, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0 }}>
                        Starten
                      </button>
                    )}
                  </div>
                  {isDone && (
                    <div style={{ padding: '0 16px 12px', fontSize: 11, color: '#059669', fontStyle: 'italic' }}>
                      Abgeschlossen am {datumText(p.abgeschlossen_am)}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Bottom Tab Bar */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100, background: 'var(--lbf-card)', borderTop: '0.5px solid var(--lbf-border)', display: 'flex', alignItems: 'stretch', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {BOTTOM_TABS.map(t => {
          const active = tab === t.id
          return (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              flex: 1, border: 'none', background: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, cursor: 'pointer', fontFamily: 'inherit', position: 'relative',
              color: active ? 'var(--lbf-akzent)' : 'var(--warm-gray)',
              borderTop: active ? '2px solid var(--lbf-akzent)' : '2px solid transparent',
              paddingTop: 10, paddingBottom: 6
            }}>
              {React.cloneElement(t.icon, { width: 20, height: 20, stroke: 'currentColor' })}
              {t.badge > 0 && (
                <span style={{ position: 'absolute', top: 8, right: 'calc(50% - 16px)', background: 'var(--lbf-akzent-grund)', color: '#fff', borderRadius: 999, padding: '0 5px', fontSize: 9, fontWeight: 700, minWidth: 14, textAlign: 'center' }}>{t.badge}</span>
              )}
              <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', lineHeight: 1 }}>{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* Toast */}
      {message && (
        <div role={message.type === 'error' ? 'alert' : 'status'} style={{ position: 'fixed', bottom: 'calc(76px + env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, padding: '12px 20px', borderRadius: 12, fontSize: 14, fontWeight: 600, whiteSpace: 'normal', width: 'max-content', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box', background: message.type === 'success' ? 'var(--lbf-ok-grund)' : 'var(--lbf-fehler-grund)', border: `1px solid ${message.type === 'success' ? '#bbf7d0' : '#fecaca'}`, color: message.type === 'success' ? 'var(--lbf-ok-text)' : 'var(--lbf-fehler-text-2)', boxShadow: '0 4px 16px rgba(0,0,0,0.12)' }}>
          {message.text}
        </div>
      )}

      <style>{`details > summary::-webkit-details-marker { display: none; }
@keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }`}</style>

      {/* Book Reader */}
      {openBook && (() => {
        const b = openBook
        const tags = parseTags(b.tags)
        const bildFirst = dateiListe(b.bild)[0]
        const bildUrl = bildFirst ? pb.files.getURL(b, bildFirst) : null
        const qs = feedQuizState[b.id] || { selected: null, submitted: false }
        // Einzelne Quizfrage älterer Beiträge über quiz.ts (leere Antworten fallen weg, Markierung wandert mit)
        const quizRoh = parseQuiz(b.quiz_daten)
        const quiz = quizRoh ? quizLesen(quizRoh) : null
        const initials = (b.erstellt_von_name || 'R').split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
        // accent bleibt Hex: wird zusammengesetzt (`${accent}88`) und kann eine Nutzerfarbe des Buchs sein
        const ACCENT: Record<string, string> = { text: '#600812', bild: '#7c2d12', video: '#065f46', quiz: '#1e3a8a' }
        const typeLabel = b.typ === 'quiz' ? 'Quiz' : b.typ === 'video' ? 'Video' : b.typ === 'bild' ? 'Bild' : 'Text'

        // Detect v2 rich content format
        let richPages: { id: string; blocks: { id: string; type: string; text?: string; bildDatei?: string; bildIdx?: number; bildExistingUrl?: string; videoUrl?: string; quizFrage?: string; quizAntworten?: string[]; quizRichtige?: number }[] }[] | null = null
        let readerColor: string | null = null
        let readerPattern: string | null = null
        const rInhalt = parseInhalt(b.inhalt)
        if (rInhalt?.v === 2 && Array.isArray(rInhalt.pages)) { richPages = rInhalt.pages; readerColor = rInhalt.color || null; readerPattern = rInhalt.pattern || null }
        const accent = readerColor || ACCENT[b.typ] || '#600812'
        const bildArr = dateiListe(b.bild)
        const dateienArr = dateiListe(b.dateien)

        // Build page list
        type PID = 'title' | 'media' | 'content' | 'quiz' | 'tags' | 'dateien' | `rich-${number}`
        let pages: PID[]
        if (richPages) {
          pages = ['title', ...richPages.map((_, i) => `rich-${i}` as PID), ...(tags.length > 0 ? ['tags' as PID] : []), ...(dateienArr.length > 0 ? ['dateien' as PID] : [])]
        } else {
          pages = ['title']
          if ((b.typ === 'video' && b.video_url) || bildUrl) pages.push('media')
          if (b.inhalt && b.typ !== 'quiz') pages.push('content')
          if (b.typ === 'quiz' && quiz) pages.push('quiz')
          if (tags.length > 0) pages.push('tags')
          if (dateienArr.length > 0) pages.push('dateien')
        }
        const total = pages.length
        const pid = pages[bookPage] ?? 'title'
        const canPrev = bookPage > 0
        const canNext = bookPage < total - 1

        const go = (dir: 1 | -1) => {
          const next = bookPage + dir
          if (next < 0 || next >= total) return
          setBookDir(dir); setBookPage(next)
        }

        const renderPage = (id: PID) => {
          if (id === 'title') return (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '44px 32px', textAlign: 'center', position: 'relative' }}>
              <div style={{ width: 28, height: 3, borderRadius: 2, background: accent, marginBottom: 24 }} />
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.22em', color: accent, marginBottom: 18 }}>{typeLabel}</div>
              <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 22, color: 'var(--lbf-text)', lineHeight: 1.3, marginBottom: 28 }}>{b.titel}</div>
              <div style={{ width: 40, height: 0.5, background: 'rgba(var(--lbf-rot-rgb),0.25)', marginBottom: 24 }} />
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: accent, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, marginBottom: 10 }}>{initials}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--lbf-text)' }}>{b.erstellt_von_name || 'Responda'}</div>
              <div style={{ fontSize: 11, color: 'var(--warm-gray)', fontStyle: 'italic', marginTop: 3 }}>
                {(() => { const d = parseDate(b.created); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' }) })()}
              </div>
              {total > 1 && (
                <div style={{ position: 'absolute', bottom: 20, left: 0, right: 0, textAlign: 'center', fontSize: 11, color: 'var(--warm-gray)', fontStyle: 'italic', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  Weiter lesen
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                </div>
              )}
            </div>
          )

          if (id === 'media') return (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#000' }}>
              {b.typ === 'video' && getVideoEmbed(b.video_url) ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', padding: 16, background: '#0a0a0a' }}>
                  <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, width: '100%', overflow: 'hidden', borderRadius: 6 }}>
                    <iframe src={getVideoEmbed(b.video_url)!} sandbox={RAHMEN_SANDBOX} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }} allowFullScreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" />
                  </div>
                </div>
              ) : b.typ === 'video' && videoLink(b.video_url) ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: '#0a0a0a' }}>
                  <a href={videoLink(b.video_url)!} target="_blank" rel="noopener noreferrer" style={{ color: '#fde8d8', fontStyle: 'italic', fontSize: 15 }}>Video öffnen</a>
                </div>
              ) : bildUrl ? (
                <img src={bildUrl} alt={b.titel} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
              ) : null}
            </div>
          )

          if (id === 'content') return (
            <div style={{ flex: 1, overflowY: 'auto', padding: '28px 24px 16px' }}>
              <div style={{ fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.85, whiteSpace: 'pre-wrap', fontFamily: "Georgia, 'Times New Roman', serif" }}>{typeof b.inhalt === 'string' ? b.inhalt : ''}</div>
            </div>
          )

          if (id === 'quiz' && quiz && quiz.frage && quiz.antworten.length > 0) return (
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px 20px 16px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: accent, textTransform: 'uppercase' as const, letterSpacing: '0.14em', marginBottom: 14 }}>Frage</div>
              <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--lbf-text)', lineHeight: 1.55, marginBottom: 18 }}>{quiz.frage}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {quiz.antworten.map((a: string, i: number) => {
                  let bg = 'var(--warm-bg)', border = '1.5px solid var(--lbf-border)', col = 'var(--lbf-text)'
                  if (qs.submitted) {
                    if (quizRichtig(quiz, i)) { bg = 'var(--lbf-ok-grund)'; border = '2px solid #16a34a'; col = 'var(--lbf-ok-text)' }
                    else if (i === qs.selected) { bg = 'var(--lbf-fehler-grund)'; border = '2px solid var(--lbf-akzent)'; col = 'var(--lbf-akzent)' }
                  } else if (i === qs.selected) { bg = 'rgba(107,15,26,0.06)'; border = `2px solid ${accent}`; col = accent }
                  return (
                    <button key={i} disabled={qs.submitted}
                      onClick={() => setFeedQuizState(prev => ({ ...prev, [b.id]: { selected: i, submitted: false } }))}
                      style={{ padding: '12px 14px', borderRadius: 10, border, background: bg, color: col, fontWeight: i === qs.selected || (qs.submitted && quizRichtig(quiz, i)) ? 700 : 400, fontSize: 14, cursor: qs.submitted ? 'default' : 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
                      {a}
                    </button>
                  )
                })}
              </div>
              {!qs.submitted ? (
                <button disabled={qs.selected === null}
                  onClick={() => setFeedQuizState(prev => ({ ...prev, [b.id]: { ...prev[b.id], submitted: true } }))}
                  style={{ marginTop: 14, width: '100%', padding: 14, borderRadius: 10, border: 'none', background: qs.selected === null ? 'var(--warm-bg)' : accent, color: qs.selected === null ? 'var(--warm-gray)' : '#fff', fontWeight: 700, fontSize: 15, cursor: qs.selected === null ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                  Antworten
                </button>
              ) : (
                <div style={{ marginTop: 14, padding: '13px 16px', borderRadius: 10, textAlign: 'center', fontWeight: 700, fontSize: 14, background: quizRichtig(quiz, qs.selected) ? 'var(--lbf-ok-grund)' : 'var(--lbf-fehler-grund)', border: quizRichtig(quiz, qs.selected) ? '1px solid #bbf7d0' : '1px solid #fecaca', color: quizRichtig(quiz, qs.selected) ? 'var(--lbf-ok-text)' : 'var(--lbf-akzent)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {quizRichtig(quiz, qs.selected)
                      ? <><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Richtig!</>
                      : <><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Falsch — richtige Antwort ist markiert</>}
                  </span>
                </div>
              )}
            </div>
          )

          if (id === 'tags') return (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 28px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: accent, textTransform: 'uppercase' as const, letterSpacing: '0.2em', marginBottom: 20 }}>Themen</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {tags.map(t => (
                  <button key={t} onClick={() => { setBibActiveTag(bibActiveTag === t ? null : t); setOpenBook(null) }}
                    style={{ fontSize: 13, fontWeight: 700, fontStyle: 'italic', color: accent, background: 'rgba(var(--lbf-rot-rgb),0.07)', border: 'none', borderRadius: 99, padding: '7px 14px', cursor: 'pointer', fontFamily: 'inherit' }}>
                    #{t}
                  </button>
                ))}
              </div>
            </div>
          )

          if (id === 'dateien') return (
            <div style={{ flex: 1, overflowY: 'auto', padding: '28px 24px 16px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: accent, textTransform: 'uppercase' as const, letterSpacing: '0.14em', marginBottom: 16 }}>Dateien</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {dateienArr.map((file, i) => {
                  const fileUrl = pb.files.getURL(b, file)
                  const ext = file.split('.').pop()?.toLowerCase() ?? ''
                  const isPdf = ext === 'pdf'
                  return (
                    <a key={i} href={fileUrl} target="_blank" rel="noreferrer"
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--warm-bg)', border: '1px solid var(--lbf-border)', borderRadius: 12, textDecoration: 'none', color: 'var(--lbf-text)' }}>
                      <div style={{ width: 38, height: 38, borderRadius: 8, background: 'rgba(107,15,26,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {isPdf ? (
                          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ color: 'var(--lbf-akzent)' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/></svg>
                        ) : (
                          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ color: 'var(--lbf-akzent)' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file}</div>
                        {ext && <div style={{ fontSize: 11, color: 'var(--warm-gray)', textTransform: 'uppercase' as const, marginTop: 1 }}>{ext}</div>}
                      </div>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--warm-gray)" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    </a>
                  )
                })}
              </div>
            </div>
          )

          if (typeof id === 'string' && id.startsWith('rich-') && richPages) {
            const pageIdx = parseInt(id.slice(5))
            const richPage = richPages[pageIdx]
            if (!richPage) return null
            return (
              <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 12px 26px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                {richPage.blocks.map((block, bi) => (
                  <div key={block.id || bi}>
                    {block.type === 'text' && block.text && (
                      // Nur bereinigtes HTML (Erlaubnisliste ohne Attribute, html.ts): Textblöcke stammen von Menschen
                      <div dangerouslySetInnerHTML={{ __html: htmlBereinigen(block.text) }} style={{ fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.85, fontFamily: "Georgia, 'Times New Roman', serif" }} />
                    )}
                    {block.type === 'bild' && (() => {
                      const url = bildAdresse(b, bildArr, block)
                      return url ? <img src={url} alt="" style={{ width: '100%', borderRadius: 8, display: 'block', maxHeight: 260, objectFit: 'cover' }} /> : null
                    })()}
                    {block.type === 'video' && getVideoEmbed(block.videoUrl) && (
                      <div style={{ position: 'relative', paddingBottom: '56.25%', background: '#000', borderRadius: 8, overflow: 'hidden' }}>
                        <iframe src={getVideoEmbed(block.videoUrl)!} sandbox={RAHMEN_SANDBOX} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }} allowFullScreen />
                      </div>
                    )}
                    {block.type === 'video' && videoLink(block.videoUrl) && (
                      <a href={videoLink(block.videoUrl)!} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--lbf-akzent)', fontStyle: 'italic', fontSize: 14 }}>Video öffnen</a>
                    )}
                    {block.type === 'quiz' && block.quizFrage && (() => {
                      const blockQs = feedQuizState[`${b.id}-${block.id}`] || { selected: null, submitted: false }
                      // Leere Antworten fallen weg, die Markierung wandert mit (quiz.ts); ohne gültige ist keine richtig
                      const q = quizLesen(block)
                      const antworten = q.antworten
                      const richtige = q.richtige ?? -1
                      return (
                        <div>
                          <div style={{ fontSize: 10, fontWeight: 700, color: accent, textTransform: 'uppercase' as const, letterSpacing: '0.14em', marginBottom: 10 }}>Quiz</div>
                          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--lbf-text)', lineHeight: 1.5, marginBottom: 14 }}>{block.quizFrage}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {antworten.map((a: string, i: number) => {
                              let bg = 'var(--warm-bg)', border = '1.5px solid var(--lbf-border)', col = 'var(--lbf-text)'
                              if (blockQs.submitted) { if (i === richtige) { bg = 'var(--lbf-ok-grund)'; border = '2px solid #16a34a'; col = 'var(--lbf-ok-text)' } else if (i === blockQs.selected) { bg = 'var(--lbf-fehler-grund)'; border = '2px solid var(--lbf-akzent)'; col = 'var(--lbf-akzent)' } } else if (i === blockQs.selected) { bg = 'rgba(107,15,26,0.06)'; border = `2px solid ${accent}`; col = accent }
                              return <button key={i} disabled={blockQs.submitted} onClick={() => setFeedQuizState(prev => ({ ...prev, [`${b.id}-${block.id}`]: { selected: i, submitted: false } }))} style={{ padding: '10px 12px', borderRadius: 9, border, background: bg, color: col, fontWeight: i === blockQs.selected || (blockQs.submitted && i === richtige) ? 700 : 400, fontSize: 14, cursor: blockQs.submitted ? 'default' : 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>{a}</button>
                            })}
                          </div>
                          {!blockQs.submitted ? (
                            <button disabled={blockQs.selected === null} onClick={() => setFeedQuizState(prev => ({ ...prev, [`${b.id}-${block.id}`]: { ...prev[`${b.id}-${block.id}`], submitted: true } }))} style={{ marginTop: 12, width: '100%', padding: 12, borderRadius: 9, border: 'none', background: blockQs.selected === null ? 'var(--warm-bg)' : accent, color: blockQs.selected === null ? 'var(--warm-gray)' : '#fff', fontWeight: 700, fontSize: 14, cursor: blockQs.selected === null ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>Antworten</button>
                          ) : (
                            <div style={{ marginTop: 12, padding: '11px 14px', borderRadius: 9, textAlign: 'center', fontWeight: 700, fontSize: 13, background: blockQs.selected === richtige ? 'var(--lbf-ok-grund)' : 'var(--lbf-fehler-grund)', border: blockQs.selected === richtige ? '1px solid #bbf7d0' : '1px solid #fecaca', color: blockQs.selected === richtige ? 'var(--lbf-ok-text)' : 'var(--lbf-akzent)' }}>
                              {blockQs.selected === richtige ? 'Richtig!' : 'Falsch — richtige Antwort ist markiert'}
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                ))}
              </div>
            )
          }
          return null
        }

        return (
          <>
            <div onClick={() => setOpenBook(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(20,10,6,0.8)', zIndex: 200 }} />
            <div
              onTouchStart={e => { touchStartX.current = e.touches[0].clientX }}
              onTouchEnd={e => { const d = touchStartX.current - e.changedTouches[0].clientX; if (Math.abs(d) > 48) go(d > 0 ? 1 : -1) }}
              style={{
                position: 'fixed', left: '50%', top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 'min(calc(100vw - 32px), 420px)',
                height: 'min(88dvh, 660px)',
                zIndex: 201,
                background: 'var(--lbf-card)',
                borderRadius: 3,
                boxShadow: '0 30px 90px rgba(0,0,0,0.5), -6px 0 18px rgba(0,0,0,0.2)',
                display: 'flex', flexDirection: 'column',
                overflow: 'hidden',
                animation: 'bookOpen 0.32s cubic-bezier(0.22,1,0.36,1)',
              }}>

              {/* Spine */}
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 9, zIndex: 10, pointerEvents: 'none',
                background: `linear-gradient(to right, ${accent}, ${accent}88 60%, transparent)` }} />
              {readerPattern && (() => { const pp = getPatternBg(readerPattern); return pp ? <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 9, zIndex: 11, pointerEvents: 'none', backgroundImage: pp.backgroundImage, backgroundSize: pp.backgroundSize || 'auto' }} /> : null })()}
              {/* Spine inner shadow */}
              <div style={{ position: 'absolute', left: 9, top: 0, bottom: 0, width: 22, zIndex: 10, pointerEvents: 'none',
                background: 'linear-gradient(to right, rgba(0,0,0,0.09), transparent)' }} />
              {/* Right edge shadow */}
              <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 12, zIndex: 10, pointerEvents: 'none',
                background: 'linear-gradient(to left, rgba(0,0,0,0.06), transparent)' }} />

              {/* Close */}
              <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 20 }}>
                <button onClick={() => setOpenBook(null)} style={{ background: 'rgba(var(--lbf-rot-rgb),0.07)', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--warm-gray)' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>

              {/* Page content with slide animation */}
              <div key={`${b.id}-${bookPage}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', animation: `pageIn${bookDir >= 0 ? 'R' : 'L'} 0.2s ease-out` }}>
                {renderPage(pid)}
              </div>

              {/* Bottom nav */}
              <div style={{ flexShrink: 0, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 14px', borderTop: '0.5px solid var(--lbf-border-light)', background: 'var(--lbf-card)', zIndex: 5 }}>
                <button onClick={() => go(-1)} disabled={!canPrev}
                  style={{ width: 32, height: 32, borderRadius: '50%', border: 'none', background: canPrev ? 'rgba(var(--lbf-rot-rgb),0.07)' : 'transparent', color: canPrev ? accent : 'rgba(var(--lbf-rot-rgb),0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canPrev ? 'pointer' : 'default' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  {pages.map((_, i) => (
                    <div key={i} onClick={() => { setBookDir(i > bookPage ? 1 : -1); setBookPage(i) }}
                      style={{ width: i === bookPage ? 20 : 6, height: 6, borderRadius: 3, background: i === bookPage ? accent : 'rgba(var(--lbf-rot-rgb),0.14)', cursor: 'pointer', transition: 'width 0.22s, background 0.22s' }} />
                  ))}
                </div>
                <button onClick={() => go(1)} disabled={!canNext}
                  style={{ width: 32, height: 32, borderRadius: '50%', border: 'none', background: canNext ? 'rgba(var(--lbf-rot-rgb),0.07)' : 'transparent', color: canNext ? accent : 'rgba(var(--lbf-rot-rgb),0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canNext ? 'pointer' : 'default' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </div>
            </div>

            <style>{`
              @keyframes bookOpen {
                from { opacity: 0; transform: translate(-50%, -50%) scale(0.9) perspective(800px) rotateY(-6deg); }
                to   { opacity: 1; transform: translate(-50%, -50%) scale(1) perspective(800px) rotateY(0deg); }
              }
              @keyframes pageInR {
                from { opacity: 0; transform: translateX(28px); }
                to   { opacity: 1; transform: none; }
              }
              @keyframes pageInL {
                from { opacity: 0; transform: translateX(-28px); }
                to   { opacity: 1; transform: none; }
              }
            `}</style>
          </>
        )
      })()}

      {/* Termin Detail Sheet */}
      {detailTermin && (() => {
        const termin = detailTermin
        const tu = terminUser.find(t => t.termin_id === termin.id)
        const phase = phaseVon(termin)
        const offen = offenePhase(phase)
        const cfg = phase === 'abgesagt' ? { label: 'Termin abgesagt', bg: 'rgba(var(--lbf-grau-rgb),0.12)', color: 'var(--warm-gray)' } : tu ? statusConfig[tu.status] : null
        const startTime = fmtTime(termin.start_datetime)
        const endTime = termin.end_datetime ? fmtTime(termin.end_datetime) : ''
        // Nur Dateien „Für Teilnehmer“ (anhang, anhang_links), nie die der Dozenten; Adressen mit Datei-Schlüssel
        const anhangNamen = jsonLesen<Record<string, string>>(termin.anhang_names, {})
        const dateien = [
          ...dateiListe(termin.anhang).map(file => ({
            key: 'a-' + file, name: anhangNamen[file] || file, ext: (file.split('.').pop() || '').toLowerCase(),
            url: pb.files.getURL(termin, file, dateiToken ? { token: dateiToken } : undefined),
          })),
          ...jsonLesen<{ id: string; name: string; file: string }[]>(termin.anhang_links, []).filter(l => l && l.id && l.file).map(l => ({
            key: 'l-' + l.id, name: l.name || l.file, ext: (l.file.split('.').pop() || '').toLowerCase(),
            url: pb.files.getURL({ collectionName: 'files', id: l.id }, l.file, dateiToken ? { token: dateiToken } : undefined),
          })),
        ]
        return (
          <>
            {/* Backdrop */}
            <div onClick={() => setDetailTermin(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 200 }} />
            {/* Sheet */}
            <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 201, background: 'var(--lbf-card)', borderRadius: '20px 20px 0 0', maxHeight: '88dvh', display: 'flex', flexDirection: 'column', animation: 'slideUp 0.3s cubic-bezier(0.32,0.72,0,1)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
              {/* Drag handle */}
              <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0 4px' }}>
                <div style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(var(--lbf-rot-rgb),0.2)' }} />
              </div>
              {/* Header */}
              <div style={{ padding: '8px 20px 14px', borderBottom: '1px solid var(--lbf-border)', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 19, color: 'var(--lbf-text)', lineHeight: 1.25, marginBottom: 6 }}>{termin.name}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--warm-gray)' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                      {fmtDate(termin.start_datetime)}
                    </div>
                    {startTime && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--warm-gray)' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        {startTime}{endTime ? ` – ${endTime}` : ''} Uhr
                      </div>
                    )}
                    {termin.location && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--warm-gray)' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                        {termin.location}
                      </div>
                    )}
                    {termin.dozent && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--warm-gray)' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        {termin.dozent}
                      </div>
                    )}
                  </div>
                  {cfg && <span style={{ display: 'inline-block', marginTop: 8, padding: '4px 12px', borderRadius: 99, background: cfg.bg, color: cfg.color, fontWeight: 700, fontSize: 12 }}>{cfg.label}</span>}
                </div>
                <button onClick={() => setDetailTermin(null)} style={{ background: 'rgba(var(--lbf-rot-rgb),0.06)', border: 'none', borderRadius: '50%', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: 'var(--warm-gray)' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>

              {/* Scrollable content */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>

                {/* Actions */}
                {tu && offen && (
                  <div style={{ display: 'flex', gap: 10 }}>
                    {tu.status !== 'zugesagt' && (
                      <button disabled={laeuft} onClick={async () => { if (await updateTerminStatus(tu.id, 'zugesagt')) setDetailTermin(null) }}
                        style={{ flex: 1, padding: '12px 0', borderRadius: 12, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' }}>
                        Zusagen
                      </button>
                    )}
                    {tu.status !== 'abgesagt' && (
                      <button disabled={laeuft} onClick={async () => { if (await updateTerminStatus(tu.id, 'abgesagt')) setDetailTermin(null) }}
                        style={{ flex: 1, padding: '12px 0', borderRadius: 12, border: '1px solid var(--lbf-border)', background: 'var(--warm-bg)', color: 'var(--lbf-text)', fontWeight: 600, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' }}>
                        Absagen
                      </button>
                    )}
                  </div>
                )}
                {tu?.status === 'zugesagt' && offen && <CalendarButtons termin={termin} />}

                {/* Description */}
                {termin.description && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Beschreibung</div>
                    <div style={{ fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{termin.description}</div>
                  </div>
                )}

                {/* Infos für Teilnehmer (nie die Dozenten-Info) */}
                {termin.teilnehmer_info && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Infos zum Termin</div>
                    <div style={{ background: 'var(--warm-bg)', borderRadius: 12, padding: '14px 16px', fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.7, whiteSpace: 'pre-wrap', borderLeft: '3px solid var(--lbf-akzent)' }}>{termin.teilnehmer_info}</div>
                  </div>
                )}

                {/* Files */}
                {dateien.length > 0 && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Dateien</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {dateien.map(({ key, name, ext, url }) => {
                        return (
                          <a key={key} href={url} target="_blank" rel="noreferrer"
                            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--warm-bg)', border: '1px solid var(--lbf-border)', borderRadius: 12, textDecoration: 'none', color: 'var(--lbf-text)' }}>
                            <div style={{ width: 36, height: 36, borderRadius: 8, background: 'rgba(107,15,26,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--lbf-akzent)' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                              {ext && <div style={{ fontSize: 11, color: 'var(--warm-gray)', textTransform: 'uppercase', marginTop: 1 }}>{ext}</div>}
                            </div>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--warm-gray)" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                          </a>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Unterlagen */}
                {terminDokumente.filter(d => d.termin_id === termin.id).length > 0 && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Unterlagen</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {terminDokumente.filter(d => d.termin_id === termin.id).map(d => {
                        const ext = d.datei?.split('.').pop()?.toLowerCase() ?? ''
                        const downloadUrl = d.datei ? pb.files.getUrl(d, d.datei) : ''
                        return (
                          <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--warm-bg)', border: '1px solid var(--lbf-border)', borderRadius: 12, color: 'var(--lbf-text)' }}>
                            <div style={{ width: 36, height: 36, borderRadius: 8, background: 'rgba(107,15,26,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--lbf-akzent)' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>
                              {d.beschreibung && <div style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.beschreibung}</div>}
                            </div>
                            {d.datei && EDITABLE_EXTS.includes(ext) && (
                              <button onClick={() => navigate(`/office?open=${d.id}&collection=ausbildungen_dokumente&field=datei`)}
                                style={{ background: 'var(--lbf-akzent-grund)', border: 'none', borderRadius: 8, padding: '6px 10px', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                                Öffnen
                              </button>
                            )}
                            {downloadUrl && (
                              <a href={downloadUrl} target="_blank" rel="noreferrer" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', color: 'var(--warm-gray)' }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                              </a>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {!termin.description && !termin.teilnehmer_info && dateien.length === 0 && terminDokumente.filter(d => d.termin_id === termin.id).length === 0 && (
                  <div style={{ textAlign: 'center', color: 'var(--warm-gray)', padding: '20px 0', fontSize: 14 }}>
                    Keine weiteren Informationen hinterlegt
                  </div>
                )}
              </div>
            </div>
          </>
        )
      })()}
    </div>
  )
}
