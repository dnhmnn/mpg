import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Zwischenschirm from '../../components/Zwischenschirm'
// Der gemeinsame Client ohne automatisches Abbrechen (Durchsicht 03.12.2026: Ein eigener Client brach
// Uploads und Änderungen gegenseitig ab, „autocancelled“, und Änderungen gingen still verloren)
import { pb } from '../../lib/pocketbase'
import { hatRecht } from '../../lib/apps'
import { pbFehlerText } from '../../lib/pbFehler'
import { willkommenSenden } from '../../lib/willkommen'
// Rechenkern der Ausbildungen (Prüffälle in src/lib/__tests__/ausbildungen*.test.ts)
import { parseDate, fuerEingabe, ausEingabe, datumText, uhrzeitText, datumUhrzeitText } from '../../lib/ausbildungen/zeit'
import { htmlBereinigen, textAlsHtml, sichereAdresse } from '../../lib/ausbildungen/html'
import { quizAusFeldern, quizInFelder, quizLesen } from '../../lib/ausbildungen/quiz'
import { darfAusbildungenVerwalten, dozentenAuswahl } from '../../lib/ausbildungen/rechte'
import {
  anzeigeName, emailGueltig, entfernenArt, istTeilnehmerKonto, kontoAktiv, namensTeile, teilnahmenEntfernenFrage,
  teilnahmenEntfernenPlan, teilnehmerKontoAenderung, teilnehmerKontoNeu, waehlbarePersonen, type Konto, type TeilnehmerFormular,
  type WaehlbarePerson,
} from '../../lib/ausbildungen/teilnahme'
import {
  anwesenheitSetzen, personAmTermin, rueckmeldungenFuerTermin, rueckmeldungenNachTermin, zuordnenPlan, zusageSetzen, zusageText, zusageZiel,
  type Anwesenheit, type LinkDaten, type LinkRueckmeldung, type PersonRueckmeldung, type Schreibschritt,
  type TerminRueckmeldungen,
} from '../../lib/ausbildungen/rueckmeldung'
import { ERREICHT_AB, jahresQuote } from '../../lib/ausbildungen/quote'
import { RAHMEN_SANDBOX, videoAdresseSpeichern, videoErkennen } from '../../lib/ausbildungen/video'

const EDITABLE_EXTS = ['docx', 'doc', 'odt', 'rtf', 'txt', 'xlsx', 'xls', 'ods', 'csv', 'pptx', 'ppt', 'odp', 'pdf']
const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp']
const FILE_TYPE_STYLES: Record<string, { color: string; label: string }> = {
  pdf: { color: '#dc2626', label: 'PDF' },
  doc: { color: '#2563eb', label: 'DOC' },
  docx: { color: '#2563eb', label: 'DOC' },
  odt: { color: '#2563eb', label: 'ODT' },
  rtf: { color: '#2563eb', label: 'RTF' },
  txt: { color: 'var(--warm-gray)', label: 'TXT' },
  xls: { color: '#16a34a', label: 'XLS' },
  xlsx: { color: '#16a34a', label: 'XLS' },
  ods: { color: '#16a34a', label: 'ODS' },
  csv: { color: '#16a34a', label: 'CSV' },
  ppt: { color: '#ea580c', label: 'PPT' },
  pptx: { color: '#ea580c', label: 'PPT' },
  odp: { color: '#ea580c', label: 'ODP' },
}

function getFileDisplayName(file: string, names: Record<string, string>): string {
  return names[file] || file
}

/** Dateiendung aus dem gespeicherten Dateinamen (nie aus dem Anzeigenamen, der sich umbenennen lässt) */
function endung(datei: string | null | undefined): string {
  const teile = String(datei || '').split('.')
  return teile.length > 1 ? (teile.pop() || '').toLowerCase() : ''
}

/** Zwei Anfangsbuchstaben, auch bei einteiligem oder leerem Namen (nie „undefined“) */
function initialen(vorname: string | null | undefined, nachname: string | null | undefined): string {
  const z = `${(vorname || '').trim().charAt(0)}${(nachname || '').trim().charAt(0)}`
  return z ? z.toLocaleUpperCase('de-DE') : '?'
}

/** JSON-Feld eines Termins lesen (Text oder schon gelesen); nicht lesbar → leer */
function jsonLesen<T>(roh: unknown, leer: T): T {
  if (roh === null || roh === undefined || roh === '') return leer
  if (typeof roh !== 'string') return (Array.isArray(leer) ? (Array.isArray(roh) ? roh : leer) : (typeof roh === 'object' ? roh : leer)) as T
  try {
    const w = JSON.parse(roh)
    if (Array.isArray(leer)) return (Array.isArray(w) ? w : leer) as T
    return (w && typeof w === 'object' && !Array.isArray(w) ? w : leer) as T
  } catch { return leer }
}

// Zeit: PocketBase-Datum lesen und die Felder datetime-local füllen über src/lib/ausbildungen/zeit.ts
// (Durchsicht 03.12.2026: Jedes Speichern verschob einen Termin um 1–2 Stunden)
const fmtDate = datumText
const fmtDateTime = datumUhrzeitText
const fmtTime = uhrzeitText

function fmtDayMonth(str: string | null | undefined): string {
  const d = parseDate(str)
  if (isNaN(d.getTime())) return '–'
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
}

interface Termin {
  id: string
  name: string
  description: string
  start_datetime: string
  end_datetime: string
  location: string
  dozent: string
  dozent_id?: string
  max_teilnehmer: number
  status: 'geplant' | 'laufend' | 'abgeschlossen' | 'abgesagt'
  konzept_id?: string
  notizen?: string
  einladung_token?: string
  lernkonzept?: string
  teilnehmer_info?: string
  dateien?: string | string[]
  anhang?: string | string[]
  dozent_todos?: string
  co_dozenten?: string
  dozent_aufgaben?: string
  dateien_links?: string
  anhang_links?: string
  dateien_names?: string
  anhang_names?: string
  organization_id: string
  created: string
  updated: string
  collectionId: string
}

interface Teilnehmer {
  id: string
  vorname: string
  nachname: string
  email: string          // PocketBase Auth-Email (Platzhalter, nicht änderbar via API)
  contact_email: string  // Echte Email (normales Text-Feld, frei änderbar)
  telefon: string
  whatsapp: string
  notizen: string
  ausbildung_typ: string
  lernbar_zugang_aktiv: boolean
  organization_id: string
  created: string
  /** Mitglied (Einsatzkraft, Leitung …, behält die Rolle) oder eigenes Teilnehmer-Konto (Owner, 03.12.2026) */
  art: 'mitglied' | 'teilnehmer'
  /** Das Konto aus users (für teilnahme.ts) */
  konto: Konto
}

interface TerminTeilnehmer {
  id: string
  termin_id: string
  teilnehmer_id: string
  status: 'eingeladen' | 'zugesagt' | 'abgesagt' | 'entschuldigt'
  /** Zeitpunkt der letzten Zu- oder Absage (rueckmeldung.ts); fehlt bei älteren Einträgen */
  status_am?: string
  eingeladen_am: string
  eingeladen_via: 'email' | 'whatsapp' | 'persönlich' | 'telefon'
  anwesend: boolean
  anwesenheit_status?: 'da' | 'krank' | 'entschuldigt' | 'fehlend' | ''
  notizen: string
  organization_id: string
  updated?: string
  expand?: {
    teilnehmer_id?: Teilnehmer
  }
}

interface EditorBlock {
  id: string
  type: 'text' | 'bild' | 'video' | 'quiz'
  text: string
  imageFile: File | null
  imagePreview: string | null
  /** Schon gespeichertes Bild: Dateiname im Feld bild (nicht erneut hochladen) */
  bildDatei?: string
  /** Ältere Bücher: volle Adresse eines gespeicherten Bilds */
  bildAdresse?: string
  videoUrl: string
  quizFrage: string
  /** Antwortfelder des Editors (mindestens vier; gekürzte Listen bleiben erhalten, quiz.ts) */
  quizAntworten: string[]
  quizRichtige: number
}
interface EditorPage {
  id: string
  blocks: EditorBlock[]
}
interface Lernbeitrag {
  id: string
  collectionId: string
  typ: 'bild' | 'text' | 'video' | 'quiz'
  titel: string
  inhalt: string
  bild?: string | string[]
  video_url?: string
  dateien?: string | string[]
  tags: string[]
  organisation_id: string
  erstellt_von_name: string
  gepinnt: boolean
  quiz_daten?: { frage: string; antworten: string[]; richtige: number }
  created: string
}

interface Dokument {
  id: string
  termin_id: string
  name: string
  typ: 'dozent' | 'teilnehmer'
  datei?: string
  oder_dateien_id?: string
  beschreibung: string
  organization_id: string
  created: string
}

interface Modul {
  id: string
  name: string
  beschreibung: string
  inhalte: ModulInhalt[]
  dauer_minuten: number
  min_pass_percent: number
  organization_id: string
  created: string
}

interface ModulInhalt {
  typ: 'text' | 'quiz'
  titel: string
  inhalt: string
  reihenfolge: number
}

interface QuizFrage {
  frage: string
  antworten: string[]
  richtige: number
}

interface ModulTermin {
  id: string
  modul_id: string
  termin_id: string
  pflicht: boolean
  frist_datum: string
  organization_id: string
  expand?: {
    modul_id?: Modul
  }
}

interface ModulProgress {
  id: string
  modul_id: string
  teilnehmer_id: string
  termin_id?: string
  fortschritt_prozent: number
  gestartet_am?: string
  abgeschlossen_am?: string
  notizen: string
  organization_id: string
}

interface Ausbildungskonzept {
  id: string
  name: string
  beschreibung: string
  lernziele: string[]
  handlungen: string[]
  koennen: string[]
  wissensanhang_links: {titel: string, url: string}[]
  verknuepfte_module: string[]
  verknuepfte_termine: string[]
  organization_id: string
  created: string
}

interface PraesentationSlide {
  id: string
  layout: 'title' | 'content' | 'image' | 'blank'
  bg: string
  pattern?: string | null
  title?: string
  body?: string
  textColor?: string
  imageFile?: File | null
  imagePreview?: string | null
  imageExistingUrl?: string | null
  /** Schon gespeichertes Bild: Dateiname im Feld bilder (nicht erneut hochladen) */
  imageDatei?: string | null
}

interface Praesentation {
  id: string
  collectionId: string
  titel: string
  termin_id?: string
  inhalt: string
  bilder?: string | string[]
  organization_id: string
  created_by?: string
  created: string
}

interface TerminForm {
  id?: string
  name: string
  description: string
  start_datetime: string
  end_datetime: string
  location: string
  dozent: string
  dozent_id?: string
  /** Als Text, erst beim Speichern geprüft: leer = ohne Grenze (Durchsicht: leeres Feld speicherte NaN) */
  max_teilnehmer: string
  status: 'geplant' | 'laufend' | 'abgeschlossen' | 'abgesagt'
  konzept_id?: string
  notizen?: string
}

interface TeilnehmerForm {
  id?: string
  vorname: string
  nachname: string
  email: string         // contact_email (echte Email)
  telefon: string
  whatsapp: string
  ausbildung_typ: string
  notizen: string
  lernbar_zugang_aktiv: boolean
}

interface ModulForm {
  id?: string
  name: string
  beschreibung: string
  inhalte: ModulInhalt[]
  dauer_minuten: number
  min_pass_percent: number
}

interface KonzeptForm {
  id?: string
  name: string
  beschreibung: string
  lernziele: string[]
  handlungen: string[]
  koennen: string[]
  wissensanhang_links: {titel: string, url: string}[]
  verknuepfte_module: string[]
  verknuepfte_termine: string[]
}

// Nur im Buch-Editor (helle Papierseite #fffef9) genutzt — Farben bewusst hart
function TextBlockEditor({ initialText, onUpdate }: { initialText: string; onUpdate: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // Nie ungeprüftes HTML in die Seite (Durchsicht 03.12.2026: Stored XSS über Textblöcke)
  useEffect(() => { if (ref.current) ref.current.innerHTML = htmlBereinigen(initialText) }, [])
  const fmt = (cmd: string) => {
    ref.current?.focus()
    document.execCommand(cmd, false)
    if (ref.current) onUpdate(ref.current.innerHTML)
  }
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
        <div style={{ flex: 1, fontSize: 9, fontWeight: 700, color: '#600812', textTransform: 'uppercase' as const, letterSpacing: '0.18em' }}>Text</div>
        {[['B','bold'],['I','italic'],['U','underline']].map(([lbl, cmd]) => (
          <button key={cmd} type="button" onMouseDown={e => { e.preventDefault(); fmt(cmd) }}
            style={{ width: 22, height: 22, borderRadius: 4, border: '1px solid rgba(96,8,18,0.18)', background: 'rgba(96,8,18,0.03)', cursor: 'pointer', color: '#600812', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: lbl === 'B' ? 700 : 400, fontStyle: lbl === 'I' ? 'italic' : 'normal', textDecoration: lbl === 'U' ? 'underline' : 'none', flexShrink: 0 }}>
            {lbl}
          </button>
        ))}
      </div>
      <div ref={ref} contentEditable suppressContentEditableWarning
        onInput={() => { if (ref.current) onUpdate(ref.current.innerHTML) }}
        style={{ width: '100%', minHeight: 72, outline: 'none', border: 'none', borderBottom: '0.5px solid rgba(96,8,18,0.1)', background: 'transparent', fontSize: 15, color: '#1a0e08', lineHeight: 1.85, fontFamily: "Georgia, 'Times New Roman', serif", padding: '0 0 6px 0', boxSizing: 'border-box' as const, wordBreak: 'break-word' } as React.CSSProperties}
      />
    </>
  )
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

function PdfThumbnail({ url, typeColor }: { url: string; typeColor: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    const el = containerRef.current
    if (!el) return
    const observer = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) return
      observer.disconnect()
      ;(async () => {
        try {
          const pdfjs: any = await import('pdfjs-dist')
          pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
          const doc = await pdfjs.getDocument(url).promise
          const page = await doc.getPage(1)
          const baseViewport = page.getViewport({ scale: 1 })
          const targetWidth = (containerRef.current?.clientWidth || 160) * Math.min(window.devicePixelRatio || 1, 2)
          const viewport = page.getViewport({ scale: targetWidth / baseViewport.width })
          const canvas = canvasRef.current
          if (!canvas || cancelled) return
          canvas.width = viewport.width
          canvas.height = viewport.height
          const ctx = canvas.getContext('2d')
          if (!ctx) return
          await page.render({ canvasContext: ctx, viewport }).promise
          if (!cancelled) setLoaded(true)
        } catch {
          if (!cancelled) setError(true)
        }
      })()
    }, { rootMargin: '200px' })
    observer.observe(el)
    return () => { cancelled = true; observer.disconnect() }
  }, [url])

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0 }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: loaded ? 'block' : 'none' }} />
      {!loaded && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={typeColor} strokeWidth="1.6"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          {error && <span style={{ fontSize: 10, fontWeight: 700, color: typeColor, letterSpacing: '0.06em' }}>PDF</span>}
        </div>
      )}
    </div>
  )
}

function FileCard({ name, ext, url, accent, accentGrund, onSchreibstube, onVollbild, onRemove, onRename }: {
  name: string
  ext: string
  url: string
  accent: string
  accentGrund?: string
  onSchreibstube?: () => void
  onVollbild?: () => void
  onRemove?: () => void
  onRename?: (newName: string) => void
}) {
  const [showChoice, setShowChoice] = useState(false)
  const [showManage, setShowManage] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(name)
  const isImage = IMAGE_EXTS.includes(ext)
  const typeStyle = FILE_TYPE_STYLES[ext] || { color: 'var(--warm-gray)', label: ext ? ext.toUpperCase() : 'DATEI' }

  function openNormal() {
    if (ext === 'pdf' && onVollbild) onVollbild()
    else window.open(url, '_blank', 'noopener')
  }

  function handleClick(e: React.MouseEvent) {
    e.preventDefault()
    if (onSchreibstube) setShowChoice(true)
    else openNormal()
  }

  function openManage(e: React.MouseEvent) {
    e.preventDefault()
    setRenameValue(name)
    setRenaming(false)
    setShowManage(true)
  }

  return (
    <div style={{ background: 'var(--lbf-card)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.07)', overflow: 'hidden', display: 'flex', flexDirection: 'column', borderTop: `3px solid ${accent}`, position: 'relative' }}>
      {(onRemove || onRename) && (
        <button onClick={openManage} title="Optionen" style={{ position: 'absolute', top: 6, right: 6, zIndex: 1, width: 22, height: 22, borderRadius: '50%', background: 'rgba(26,14,8,0.5)', border: 'none', cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
        </button>
      )}
      <a href={url} onClick={handleClick} style={{ display: 'block', aspectRatio: '4 / 3', position: 'relative', textDecoration: 'none', cursor: 'pointer', background: isImage ? `center / cover no-repeat url("${url}")` : 'rgba(var(--lbf-rot-rgb),0.03)' }}>
        {ext === 'pdf' && <PdfThumbnail url={url} typeColor={typeStyle.color} />}
        {!isImage && ext !== 'pdf' && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" style={{ stroke: typeStyle.color }} strokeWidth="1.6"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span style={{ fontSize: 10, fontWeight: 700, color: typeStyle.color, letterSpacing: '0.06em' }}>{typeStyle.label}</span>
          </div>
        )}
      </a>
      <div style={{ padding: '8px 10px' }}>
        <div title={name} style={{ fontSize: 12, color: 'var(--lbf-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
      </div>
      {showChoice && (
        <>
          <div onClick={() => setShowChoice(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(26,14,8,0.45)', zIndex: 900 }} />
          <div style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', zIndex: 901, background: 'var(--lbf-card)', borderRadius: 14, padding: 18, width: 'min(300px, 86vw)', boxShadow: '0 8px 30px rgba(0,0,0,0.25)' }}>
            <div title={name} style={{ fontSize: 13, fontWeight: 700, fontStyle: 'italic', color: 'var(--lbf-text)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
            <div style={{ fontSize: 12, color: 'var(--warm-gray)', marginBottom: 16 }}>Wie möchtest du die Datei öffnen?</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button onClick={() => { setShowChoice(false); onSchreibstube?.() }} style={{ background: 'var(--lbf-akzent-grund)', border: 'none', borderRadius: 8, padding: '10px 0', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                In Schreibstube öffnen
              </button>
              <button onClick={() => { setShowChoice(false); openNormal() }} style={{ background: 'var(--lbf-card)', border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', borderRadius: 8, padding: '10px 0', color: 'var(--lbf-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Normal öffnen
              </button>
            </div>
          </div>
        </>
      )}
      {showManage && (
        <>
          <div onClick={() => setShowManage(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(26,14,8,0.45)', zIndex: 900 }} />
          <div style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', zIndex: 901, background: 'var(--lbf-card)', borderRadius: 14, padding: 18, width: 'min(300px, 86vw)', boxShadow: '0 8px 30px rgba(0,0,0,0.25)' }}>
            {renaming ? (
              <>
                <div style={{ fontSize: 12, color: 'var(--warm-gray)', marginBottom: 8 }}>Neuer Name</div>
                <input
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  autoFocus
                  style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', fontSize: 13, fontFamily: 'inherit', marginBottom: 14, color: 'var(--lbf-text)' }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button onClick={() => { const v = renameValue.trim(); if (v) onRename?.(v); setShowManage(false) }} style={{ background: accentGrund ?? accent, border: 'none', borderRadius: 8, padding: '10px 0', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                    Speichern
                  </button>
                  <button onClick={() => setRenaming(false)} style={{ background: 'var(--lbf-card)', border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', borderRadius: 8, padding: '10px 0', color: 'var(--lbf-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                    Zurück
                  </button>
                </div>
              </>
            ) : (
              <>
                <div title={name} style={{ fontSize: 13, fontWeight: 700, fontStyle: 'italic', color: 'var(--lbf-text)', marginBottom: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {onRename && (
                    <button onClick={() => setRenaming(true)} style={{ background: 'var(--lbf-card)', border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', borderRadius: 8, padding: '10px 0', color: 'var(--lbf-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                      Umbenennen
                    </button>
                  )}
                  {onRemove && (
                    <button onClick={() => { setShowManage(false); onRemove() }} style={{ background: 'var(--lbf-card)', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 8, padding: '10px 0', color: '#dc2626', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                      Löschen
                    </button>
                  )}
                  <button onClick={() => setShowManage(false)} style={{ background: 'transparent', border: 'none', borderRadius: 8, padding: '8px 0', color: 'var(--warm-gray)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
                    Abbrechen
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function AddFileCard({ accent, accentGrund, accentRgb, uploading, onUpload, onLibrary, accept }: {
  accent: string
  accentGrund?: string
  accentRgb: string
  uploading: boolean
  onUpload: (file: File) => void
  onLibrary: () => void
  accept?: string
}) {
  const [showChoice, setShowChoice] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <div style={{ position: 'relative' }}>
      <div onClick={() => !uploading && setShowChoice(true)} style={{ aspectRatio: '4 / 3', borderRadius: 12, border: `1.5px dashed rgba(${accentRgb},0.3)`, background: `rgba(${accentRgb},0.02)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: uploading ? 'default' : 'pointer' }}>
        {uploading ? (
          <span style={{ fontSize: 12, fontStyle: 'italic', color: 'var(--warm-gray)' }}>Lade hoch…</span>
        ) : (
          <>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ stroke: accent }} strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            <span style={{ fontSize: 12, fontWeight: 700, color: accent }}>Hinzufügen</span>
          </>
        )}
      </div>
      <input ref={fileInputRef} type="file" accept={accept} style={{ display: 'none' }} disabled={uploading}
        onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = '' }} />
      {showChoice && (
        <>
          <div onClick={() => setShowChoice(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(26,14,8,0.45)', zIndex: 900 }} />
          <div style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', zIndex: 901, background: 'var(--lbf-card)', borderRadius: 14, padding: 18, width: 'min(300px, 86vw)', boxShadow: '0 8px 30px rgba(0,0,0,0.25)' }}>
            <div style={{ fontSize: 13, fontWeight: 700, fontStyle: 'italic', color: 'var(--lbf-text)', marginBottom: 16 }}>Datei hinzufügen</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button onClick={() => { setShowChoice(false); fileInputRef.current?.click() }} style={{ background: accentGrund ?? accent, border: 'none', borderRadius: 8, padding: '10px 0', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                Hochladen
              </button>
              <button onClick={() => { setShowChoice(false); onLibrary() }} style={{ background: 'var(--lbf-card)', border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', borderRadius: 8, padding: '10px 0', color: 'var(--lbf-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Aus Bibliothek
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default function Ausbildungen() {
  const { user, loading: authLoading, logout } = useAuth()
  const navigate = useNavigate()

  const [termine, setTermine] = useState<Termin[]>([])
  const [terminTeilnehmer, setTerminTeilnehmer] = useState<TerminTeilnehmer[]>([])
  const [dokumente, setDokumente] = useState<Dokument[]>([])
  const [module, setModule] = useState<Modul[]>([])
  const [modulTermine, setModulTermine] = useState<ModulTermin[]>([])
  const [modulProgress, setModulProgress] = useState<ModulProgress[]>([])
  const [konzepte, setKonzepte] = useState<Ausbildungskonzept[]>([])
  // Rückmeldungen über den Einladungslink aller eigenen Termine (nicht nur des zuletzt geöffneten)
  const [einladungen, setEinladungen] = useState<LinkDaten[]>([])

  const [loading, setLoading] = useState(true)
  // Was beim Laden scheiterte (Durchsicht: Ladefehler sahen aus wie „keine Daten“)
  const [ladeFehler, setLadeFehler] = useState<{ teile: string[]; grund: string } | null>(null)
  const [message, setMessage] = useState<{text: string, type: 'success' | 'error'} | null>(null)
  const meldungTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Läuft gerade ein Speichern? Knöpfe sind dann gesperrt (keine doppelten Einträge oder Konten)
  const [laeuft, setLaeuft] = useState<string | null>(null)
  // Kurzlebiger Schlüssel für Dateien aus der Bibliothek (pb.files.getToken), nie das Anmelde-Token
  const [dateiToken, setDateiToken] = useState('')

  
  const [showAddTerminModal, setShowAddTerminModal] = useState(false)
  const [showTerminDetailModal, setShowTerminDetailModal] = useState(false)
  const [showAddTeilnehmerModal, setShowAddTeilnehmerModal] = useState(false)
  const [showTeilnehmerDetailModal, setShowTeilnehmerDetailModal] = useState(false)
  const [showAddModulModal, setShowAddModulModal] = useState(false)
  const [showUploadDokumentModal, setShowUploadDokumentModal] = useState(false)
  const [showAssignModulModal, setShowAssignModulModal] = useState(false)
  const [showAddKonzeptModal, setShowAddKonzeptModal] = useState(false)
  const [showKonzeptDetailModal, setShowKonzeptDetailModal] = useState(false)
  
  const [terminForm, setTerminForm] = useState<TerminForm>({
    name: '',
    description: '',
    start_datetime: '',
    end_datetime: '',
    location: '',
    dozent: '',
    dozent_id: '',
    max_teilnehmer: '20',
    status: 'geplant',
    konzept_id: '',
    notizen: ''
  })
  const [konzeptSuggestions, setKonzeptSuggestions] = useState<Ausbildungskonzept[]>([])
  
  const [teilnehmerForm, setTeilnehmerForm] = useState<TeilnehmerForm>({
    vorname: '',
    nachname: '',
    email: '',
    telefon: '',
    whatsapp: '',
    ausbildung_typ: '',
    notizen: '',
    lernbar_zugang_aktiv: false
  })
  
  const [modulForm, setModulForm] = useState<ModulForm>({
    name: '',
    beschreibung: '',
    inhalte: [],
    dauer_minuten: 60,
    min_pass_percent: 80
  })

  const [konzeptForm, setKonzeptForm] = useState<KonzeptForm>({
    name: '',
    beschreibung: '',
    lernziele: [],
    handlungen: [],
    koennen: [],
    wissensanhang_links: [],
    verknuepfte_module: [],
    verknuepfte_termine: []
  })
  
  const [selectedTermin, setSelectedTermin] = useState<Termin | null>(null)
  const [selectedTeilnehmer, setSelectedTeilnehmer] = useState<Teilnehmer | null>(null)
  const [selectedKonzept, setSelectedKonzept] = useState<Ausbildungskonzept | null>(null)
  const [selectedModul, setSelectedModul] = useState<Modul | null>(null)
  const [showModulDetailModal, setShowModulDetailModal] = useState(false)
  const [selectedModulTab, setSelectedModulTab] = useState<'inhalt' | 'teilnehmer'>('inhalt')
  const [currentTerminTab, setCurrentTerminTab] = useState<'uebersicht' | 'teilnehmer' | 'dokumente' | 'module'>('uebersicht')
  const [selectedTeilnehmerDetail, setSelectedTeilnehmerDetail] = useState<Teilnehmer | null>(null)
  const [selectedTeilnehmerTab, setSelectedTeilnehmerTab] = useState<'uebersicht' | 'lernmodule' | 'termine'>('uebersicht')
  const [addModulTeilnehmerId, setAddModulTeilnehmerId] = useState('')
  const [editingQuizBlock, setEditingQuizBlock] = useState<number | null>(null)
  const [newQuizFrage, setNewQuizFrage] = useState('')
  const [newQuizAntworten, setNewQuizAntworten] = useState(['', '', '', ''])
  const [newQuizRichtige, setNewQuizRichtige] = useState(0)

  // Lernfeed
  const [beitraege, setBeitraege] = useState<Lernbeitrag[]>([])
  const [beitraegeLoading, setBeitraegeLoading] = useState(false)
  const [beitraegeFehler, setBeitraegeFehler] = useState('')
  const [showBeitragModal, setShowBeitragModal] = useState(false)
  const [beitragForm, setBeitragForm] = useState<{ titel: string; tags: string; gepinnt: boolean; color: string; pattern: string | null; coverBlockId: string | null }>({ titel: '', tags: '', gepinnt: false, color: '#600812', pattern: null, coverBlockId: null })
  const [bookPages, setBookPages] = useState<EditorPage[]>([])
  const [bookPageIdx, setBookPageIdx] = useState(0)
  const [bookDir, setBookDir] = useState(1)
  const [showBlockPicker, setShowBlockPicker] = useState(false)
  const [savingBeitrag, setSavingBeitrag] = useState(false)
  const [editingBeitragId, setEditingBeitragId] = useState<string | null>(null)
  const [pdfFiles, setPdfFiles] = useState<File[]>([])
  const [generatingBook, setGeneratingBook] = useState(false)
  
const [viewMode, setViewMode] = useState<'termine' | 'teilnehmer' | 'module' | 'konzepte' | 'jahresuebersicht' | 'archiv' | 'lernfeed' | 'praesentationen'>('termine')
  const [terminDetailPage, setTerminDetailPage] = useState<Termin | null>(null)
  const [newTodoText, setNewTodoText] = useState('')
  const [newAufgabeText, setNewAufgabeText] = useState('')
  const [newAufgabeAssignee, setNewAufgabeAssignee] = useState('')
  const [uploadingDozentFile, setUploadingDozentFile] = useState(false)
  const [uploadingTNFile, setUploadingTNFile] = useState(false)
  const [showFilePicker, setShowFilePicker] = useState<'dozent' | 'tn' | false>(false)
  const [filePickerItems, setFilePickerItems] = useState<{id: string; name: string; file: string; file_type?: string}[]>([])
  const [filePickerLoading, setFilePickerLoading] = useState(false)
  const [filePickerSearch, setFilePickerSearch] = useState('')
  const [terminDetailTab, setTerminDetailTab] = useState<'info' | 'anwesenheit' | 'dateien' | 'dozenten'>('info')
  const [editingTNInfo, setEditingTNInfo] = useState(false)
  const [tnInfoText, setTNInfoText] = useState('')
  const [editingLernkonzept, setEditingLernkonzept] = useState(false)
  const [lernkonzeptText, setLernkonzeptText] = useState('')

  const [praesentationen, setPraesentationen] = useState<Praesentation[]>([])
  const [praesentationenLoading, setPraesentationenLoading] = useState(false)
  const [showPraesentationEditor, setShowPraesentationEditor] = useState(false)
  const [editingPraesentation, setEditingPraesentation] = useState<Praesentation | null>(null)
  const [praesentationTitel, setPraesentationTitel] = useState('')
  const [praesentationTerminId, setPraesentationTerminId] = useState('')
  const [praesentationSlides, setPraesentationSlides] = useState<PraesentationSlide[]>([])
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0)
  const [savingPraesentation, setSavingPraesentation] = useState(false)
  // Stand beim Öffnen bzw. letzten Speichern: Zurück fragt nur nach, wenn sich seitdem etwas geändert hat (Durchsicht F14)
  const [praesStand, setPraesStand] = useState('')
  const [showPresentationMode, setShowPresentationMode] = useState(false)
  const [presentationModeSlideIdx, setPresentationModeSlideIdx] = useState(0)
  // Titel aus dem Anzeigenamen, nie aus der Adresse (darin stand das Anmelde-Token)
  const [pdfViewer, setPdfViewer] = useState<{ url: string; titel: string } | null>(null)

  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadTyp, setUploadTyp] = useState<'dozent' | 'teilnehmer'>('teilnehmer')
  const [uploadBeschreibung, setUploadBeschreibung] = useState('')
  // Neuer Schlüssel baut das Dateifeld neu auf: keine früher gewählte, unsichtbare Datei (Durchsicht F7)
  const [uploadFeldKey, setUploadFeldKey] = useState(0)

  const [newLernziel, setNewLernziel] = useState('')
  const [newHandlung, setNewHandlung] = useState('')
  const [newKoennen, setNewKoennen] = useState('')
  const [newLinkTitel, setNewLinkTitel] = useState('')
  const [newLinkUrl, setNewLinkUrl] = useState('')

  const [allUsers, setAllUsers] = useState<any[]>([])
  const [existingUserDetected, setExistingUserDetected] = useState<any>(null)

  const darfVerwalten = darfAusbildungenVerwalten(user)

  useEffect(() => {
    // Erst mit Recht laden (Durchsicht 03.12.2026: Teilnehmende öffneten die Verwaltung über die Adresse)
    if (user?.organization_id && darfAusbildungenVerwalten(user)) {
      loadData()
      loadPraesentationen()
    }
  }, [user])

  useEffect(() => () => { if (meldungTimer.current) clearTimeout(meldungTimer.current) }, [])

  // ── Abgeleitet (einmal je Laden, nicht je Termin oder Zelle) ──────────────────────────────────

  /** Name einer Person aus den Konten der Organisation (nie ein Platzhalter) */
  const nameVon = useMemo(() => {
    const m = new Map<string, string>()
    for (const u of allUsers) if (u?.id) m.set(u.id, anzeigeName(u))
    return (id: string) => m.get(id) || 'Unbekannt'
  }, [allUsers])

  /**
   * Teilnehmerliste (Owner, 03.12.2026, Entscheidung 1): eigene Teilnehmer-Konten und Mitglieder mit mindestens
   * einer Teilnahme (Termin, Modul oder zugeordnete Rückmeldung über den Link). Mitglieder behalten ihre Rolle.
   */
  const teilnehmer = useMemo<Teilnehmer[]>(() => {
    const mitTeilnahme = new Set<string>([
      ...terminTeilnehmer.map(tt => tt.teilnehmer_id),
      ...modulProgress.map(p => p.teilnehmer_id),
      ...einladungen.map(e => e.teilnehmer_id || '').filter(Boolean),
    ])
    const org = user?.organization_id || ''
    return allUsers
      .filter(u => u?.id && u.organization_id === org && u.supervisor !== true && (istTeilnehmerKonto(u) || mitTeilnahme.has(u.id)))
      .map((u): Teilnehmer => {
        const name = anzeigeName(u)
        const teile = namensTeile(name === 'Unbekannt' ? '' : name)
        const kontakt = (u.contact_email || '').trim()
        return {
          id: u.id, vorname: teile.vorname, nachname: teile.nachname,
          email: kontakt || (typeof u.email === 'string' && !u.email.endsWith('@kein-email.intern') ? u.email : ''),
          contact_email: kontakt, telefon: u.phone || '', whatsapp: u.whatsapp || '', notizen: u.notizen || '',
          ausbildung_typ: u.ausbildung_typ || '', lernbar_zugang_aktiv: u.permissions?.lernbar === true,
          organization_id: u.organization_id, created: u.created,
          art: istTeilnehmerKonto(u) ? 'teilnehmer' : 'mitglied', konto: u as Konto,
        }
      })
      .sort((a, b) => `${a.vorname} ${a.nachname}`.localeCompare(`${b.vorname} ${b.nachname}`, 'de', { sensitivity: 'base' }))
  }, [allUsers, terminTeilnehmer, modulProgress, einladungen, user?.organization_id])

  /** Zu- und Absagen und Anwesenheit aller eigenen Termine (rueckmeldung.ts): Karten, Detail, Jahresplan */
  const rueckmeldungen = useMemo(
    () => rueckmeldungenNachTermin(terminTeilnehmer, einladungen, nameVon, termine.map(t => t.id)),
    [terminTeilnehmer, einladungen, nameVon, termine],
  )

  /** Detailseite: Listen am Termin, immer aus dem zuletzt vom Server übernommenen Stand */
  const dozentTodos = useMemo(() => jsonLesen<{id: string; text: string; done: boolean}[]>(terminDetailPage?.dozent_todos, []), [terminDetailPage?.dozent_todos])
  const dozentAufgaben = useMemo(() => jsonLesen<{id: string; text: string; assignee_id?: string; assignee_name?: string; done: boolean}[]>(terminDetailPage?.dozent_aufgaben, []), [terminDetailPage?.dozent_aufgaben])
  const coDozenten = useMemo(() => jsonLesen<{user_id: string; name: string}[]>(terminDetailPage?.co_dozenten, []), [terminDetailPage?.co_dozenten])
  const dateienLinks = useMemo(() => jsonLesen<{id: string; name: string; file: string}[]>(terminDetailPage?.dateien_links, []), [terminDetailPage?.dateien_links])
  const anhangLinks = useMemo(() => jsonLesen<{id: string; name: string; file: string}[]>(terminDetailPage?.anhang_links, []), [terminDetailPage?.anhang_links])
  const dateienNames = useMemo(() => jsonLesen<Record<string, string>>(terminDetailPage?.dateien_names, {}), [terminDetailPage?.dateien_names])
  const anhangNames = useMemo(() => jsonLesen<Record<string, string>>(terminDetailPage?.anhang_names, {}), [terminDetailPage?.anhang_names])

  // Dateien aus der Bibliothek: kurzlebigen Schlüssel holen, solange der Reiter Dateien offen ist
  const dateienReiterOffen = !!terminDetailPage && terminDetailTab === 'dateien'
  useEffect(() => {
    if (!dateienReiterOffen) return
    let aus = false
    const holen = () => pb.files.getToken({ requestKey: null }).then(t => { if (!aus) setDateiToken(t) }).catch(() => { if (!aus) setDateiToken('') })
    holen()
    const takt = setInterval(holen, 90_000)
    return () => { aus = true; clearInterval(takt) }
  }, [dateienReiterOffen])

  // Fullscreen when presentation mode opens/closes
  useEffect(() => {
    const el = document.documentElement as any
    if (showPresentationMode) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {})
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    } else {
      const doc = document as any
      if (doc.fullscreenElement && doc.exitFullscreen) doc.exitFullscreen().catch(() => {})
      else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) doc.webkitExitFullscreen()
    }
  }, [showPresentationMode])

  if (authLoading || !user) {
    // Ohne Anmeldung leitet useAuth selbst zur Anmeldung
    return <Zwischenschirm />
  }
  // Nur Leitung, Supervisor und „Ausbildungen verwalten“ (rechte.ts); alle anderen zur Lernbar bzw. zum Hub,
  // bevor irgendetwas geladen wird. Durchgesetzt wird es am Server (scripts/ausbildungen-regeln.py).
  if (!darfVerwalten) {
    return <Navigate to={hatRecht(user, 'lernbar') ? '/lernbar' : '/hub'} replace />
  }
  if (!user.organization_id) {
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--warm-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: "'Atkinson Hyperlegible', -apple-system, sans-serif" }}>
        <div style={{ maxWidth: 360, textAlign: 'center', color: 'var(--lbf-text)' }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Keine Organisation</div>
          <div style={{ fontStyle: 'italic', fontSize: 13, color: 'var(--warm-gray)', marginBottom: 16 }}>Die Ausbildungen gehören immer zu einer Organisation. Dieses Konto ist keiner zugeordnet.</div>
          <Link to="/hub" style={{ color: 'var(--lbf-akzent)', fontWeight: 700, fontSize: 13 }}>Zur Übersicht</Link>
        </div>
      </div>
    )
  }

  /** Teile, die beim Laden scheitern können, mit ihrem Namen für die Meldung */
  type LadeTeil = 'Termine' | 'Teilnahmen' | 'Rückmeldungen' | 'Personen' | 'Dokumente' | 'Module' | 'Modul-Zuordnungen' | 'Lernfortschritte' | 'Konzepte'

  async function loadData() {
    if (!user?.organization_id) return
    setLoading(true)
    const teile: [LadeTeil, () => Promise<void>][] = [
      ['Termine', loadTermine],
      ['Personen', loadAllUsers],
      ['Teilnahmen', loadTerminTeilnehmer],
      ['Rückmeldungen', loadEinladungen],
      ['Dokumente', loadDokumente],
      ['Module', loadModule],
      ['Modul-Zuordnungen', loadModulTermine],
      ['Lernfortschritte', loadModulProgress],
      ['Konzepte', loadKonzepte],
    ]
    try {
      const erg = await Promise.allSettled(teile.map(([, f]) => f()))
      const fehl = erg.map((r, i) => r.status === 'rejected' ? { teil: teile[i][0], grund: r.reason } : null).filter(Boolean) as { teil: LadeTeil; grund: unknown }[]
      if (fehl.length) {
        console.error('Ausbildungen laden:', fehl)
        setLadeFehler({ teile: fehl.map(f => f.teil), grund: pbFehlerText(fehl[0].grund) })
      } else setLadeFehler(null)
    } finally {
      setLoading(false)
    }
  }

  /** Ist dieser Teil beim letzten Laden gescheitert? Dann nie „keine Daten“ zeigen und nichts darauf aufbauen. */
  function nichtGeladen(...t: LadeTeil[]): boolean {
    return !!ladeFehler && t.some(x => ladeFehler.teile.includes(x))
  }

  /**
   * Liste nur der eigenen Organisation (Multi-Mandant, Owner 23.11.2026): erst mit Filter beim Server.
   * Kennt der Server das Feld im Filter nicht (400, ältere Sammlung), wie bisher alles holen und hier
   * auf die eigene Organisation beschränken, nie fremde Datensätze zeigen. Die eigentliche Sperre sind
   * die API-Regeln (scripts/ausbildungen-pruefen.py).
   */
  async function eigeneListe<T>(sammlung: string, filter: string, optionen: Record<string, unknown>,
    ersatz: () => Promise<(r: T) => boolean>, werte: Record<string, unknown> = {}): Promise<T[]> {
    try {
      return await pb.collection(sammlung).getFullList<T>({ ...optionen, filter: pb.filter(filter, { org: user?.organization_id || '', ...werte }) })
    } catch (e: any) {
      if (e?.status !== 400) throw e
      const passt = await ersatz()
      const alle = await pb.collection(sammlung).getFullList<T>({ ...optionen, requestKey: null })
      return alle.filter(passt)
    }
  }

  /** Kennungen der eigenen Termine bzw. Module (für den Ersatzweg in eigeneListe). */
  async function eigeneIds(sammlung: 'ausbildungen_termine' | 'ausbildungen_module'): Promise<Set<string>> {
    const l = await pb.collection(sammlung).getFullList<{ id: string }>({
      filter: pb.filter('organization_id = {:org}', { org: user?.organization_id || '' }), fields: 'id', requestKey: null,
    })
    return new Set(l.map((x) => x.id))
  }

  /** Fehlt eine Sammlung am Server (404), ist sie leer; jeder andere Fehler geht an loadData */
  function fehltSammlung(e: unknown): boolean {
    return (e as { status?: number })?.status === 404
  }

  async function loadTermine() {
    try {
      const records = await pb.collection('ausbildungen_termine').getFullList<Termin>({
        filter: pb.filter('organization_id = {:org}', { org: user?.organization_id || '' }),
        sort: '-start_datetime',
        requestKey: null,
      })
      setTermine(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setTermine([])
    }
  }

  async function loadTerminTeilnehmer() {
    if (!user?.organization_id) return
    try {
      // Nur die eigene Organisation (Multi-Mandant): vorher ohne Filter geladen
      const records = await eigeneListe<TerminTeilnehmer>('ausbildungen_termine_user', 'organization_id = {:org}',
        { sort: 'created', requestKey: null },
        async () => { const ids = await eigeneIds('ausbildungen_termine'); return (r) => ids.has((r as unknown as { termin_id: string }).termin_id) })
      setTerminTeilnehmer(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setTerminTeilnehmer([])
    }
  }

  /**
   * Rückmeldungen über den Einladungslink aller eigenen Termine (Durchsicht: nur die des zuletzt geöffneten
   * Termins waren geladen, Jahresplan und Karten rechneten ohne sie). Ältere Antworten ohne Organisation
   * (der alte Hook trug sie nicht ein) kommen über die eigenen Termine dazu, nie fremde.
   */
  async function loadEinladungen() {
    if (!user?.organization_id) return
    const org = user.organization_id
    try {
      const alle = await eigeneListe<LinkDaten & { organization_id?: string }>('ausbildungen_einladungen',
        'organization_id = {:org} || organization_id = ""', { sort: 'created', requestKey: null },
        async () => { const ids = await eigeneIds('ausbildungen_termine'); return (r) => ids.has(r.termin_id) })
      let ohneOrg: Set<string> | null = null
      if (alle.some(r => r.organization_id !== org)) ohneOrg = await eigeneIds('ausbildungen_termine')
      setEinladungen(alle.filter(r => r.organization_id === org || (!!ohneOrg && ohneOrg.has(r.termin_id))))
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setEinladungen([])
    }
  }

  /** Rückmeldungen eines Termins frisch holen (beim Öffnen), die übrigen bleiben stehen */
  async function loadEinladungenForTermin(terminId: string) {
    try {
      const res = await pb.collection('ausbildungen_einladungen').getFullList<LinkDaten>({
        filter: pb.filter('termin_id = {:id}', { id: terminId }),
        sort: 'created',
        requestKey: null,
      })
      setEinladungen(prev => [...prev.filter(e => e.termin_id !== terminId), ...res])
    } catch (e) {
      if (fehltSammlung(e)) return
      showMessage('Rückmeldungen über den Link nicht geladen: ' + pbFehlerText(e), 'error')
    }
  }

  async function loadDokumente() {
    try {
      const records = await pb.collection('ausbildungen_dokumente').getFullList<Dokument>({
        filter: pb.filter('organization_id = {:org}', { org: user?.organization_id || '' }),
        sort: '-created',
        requestKey: null,
      })
      setDokumente(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setDokumente([])
    }
  }

  async function loadModule() {
    try {
      const records = await pb.collection('ausbildungen_module').getFullList<Modul>({
        filter: pb.filter('organization_id = {:org}', { org: user?.organization_id || '' }),
        sort: 'name',
        requestKey: null,
      })
      setModule(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setModule([])
    }
  }

  async function loadModulTermine() {
    if (!user?.organization_id) return
    try {
      const records = await eigeneListe<ModulTermin>('ausbildungen_module_termine', 'modul_id.organization_id = {:org}',
        { expand: 'modul_id', sort: '-created', requestKey: null },
        async () => { const ids = await eigeneIds('ausbildungen_module'); return (r) => ids.has((r as unknown as { modul_id: string }).modul_id) })
      setModulTermine(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setModulTermine([])
    }
  }

  async function loadModulProgress() {
    if (!user?.organization_id) return
    try {
      const records = await eigeneListe<ModulProgress>('ausbildungen_module_progress', 'modul_id.organization_id = {:org}',
        { sort: 'created', requestKey: null },
        async () => { const ids = await eigeneIds('ausbildungen_module'); return (r) => ids.has((r as unknown as { modul_id: string }).modul_id) })
      setModulProgress(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setModulProgress([])
    }
  }

  async function loadKonzepte() {
    try {
      const records = await pb.collection('ausbildungen_konzepte').getFullList<Ausbildungskonzept>({
        filter: pb.filter('organization_id = {:org}', { org: user?.organization_id || '' }),
        sort: '-created',
        requestKey: null,
      })
      setKonzepte(records)
    } catch (e) {
      if (!fehltSammlung(e)) throw e
      setKonzepte([])
    }
  }

  async function loadBeitraege() {
    if (!user?.organization_id) return
    setBeitraegeLoading(true)
    try {
      // Nur die Beiträge der eigenen Organisation vom Server holen (vorher alle, hier erst gefiltert)
      const records = await eigeneListe<Record<string, unknown>>('lernbar_beitraege', 'organisation_id = {:org}',
        { requestKey: null },
        async () => (r) => r.organisation_id === user.organization_id || r.organization_id === user.organization_id)
      setBeitraege(records as any)
      setBeitraegeFehler('')
    } catch (e: any) {
      console.error('loadBeitraege Fehler:', e?.message, e?.data)
      setBeitraegeFehler(fehltSammlung(e) ? '' : pbFehlerText(e))
    }
    finally { setBeitraegeLoading(false) }
  }

  function openTerminDetailPage(t: Termin) {
    // Immer der aktuelle Stand aus der Liste (dort landet jede Antwort des Servers, terminUebernehmen)
    const aktuell = termine.find(x => x.id === t.id) || t
    setNewTodoText('')
    setNewAufgabeText('')
    setNewAufgabeAssignee('')
    setTNInfoText(aktuell.teilnehmer_info || '')
    setLernkonzeptText(aktuell.lernkonzept || '')
    setEditingTNInfo(false)
    setEditingLernkonzept(false)
    setTerminDetailTab('info')
    setTerminDetailPage(aktuell)
    loadEinladungenForTermin(aktuell.id)
  }

  /**
   * Die Antwort des Servers zu einem Termin überall übernehmen (Liste, Detailseite, altes Fenster).
   * Durchsicht 03.12.2026: Verknüpfte Dateien und Umbenennungen standen nur auf der Detailseite; nach erneutem
   * Öffnen fehlten sie und wurden beim nächsten Speichern überschrieben.
   */
  function terminUebernehmen(rec: Termin) {
    setTermine(prev => prev.map(t => t.id === rec.id ? { ...t, ...rec } : t))
    setTerminDetailPage(prev => prev && prev.id === rec.id ? { ...prev, ...rec } : prev)
    setSelectedTermin(prev => prev && prev.id === rec.id ? { ...prev, ...rec } : prev)
  }

  /** Felder eines Termins speichern; bei Erfolg die Antwort übernehmen, sonst Meldung und false */
  async function terminFeldSpeichern(terminId: string, felder: Record<string, unknown> | FormData): Promise<boolean> {
    try {
      const rec = await pb.collection('ausbildungen_termine').update<Termin>(terminId, felder, { requestKey: null })
      terminUebernehmen(rec)
      return true
    } catch (e) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
      return false
    }
  }

  /**
   * Eine Liste oder Zuordnung am Termin (JSON-Feld) ändern: erst den aktuellen Stand vom Server lesen, dann
   * ändern und schreiben. So überschreibt niemand, was ein anderer Dozent inzwischen eingetragen hat.
   */
  async function terminJsonAendern<T>(terminId: string, feld: keyof Termin, leer: T, aendern: (alt: T) => T): Promise<boolean> {
    try {
      const frisch = await pb.collection('ausbildungen_termine').getOne<Termin>(terminId, { requestKey: null })
      const neu = aendern(jsonLesen<T>((frisch as unknown as Record<string, unknown>)[feld as string], leer))
      const rec = await pb.collection('ausbildungen_termine').update<Termin>(terminId, { [feld]: JSON.stringify(neu) }, { requestKey: null })
      terminUebernehmen(rec)
      return true
    } catch (e) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
      return false
    }
  }

  type Todo = {id: string; text: string; done: boolean}
  type Aufgabe = {id: string; text: string; assignee_id?: string; assignee_name?: string; done: boolean}
  type CoDozent = {user_id: string; name: string}

  async function addTodo() {
    const text = newTodoText.trim()
    if (!text || !terminDetailPage || laeuft) return
    setLaeuft('todo')
    const ok = await terminJsonAendern<Todo[]>(terminDetailPage.id, 'dozent_todos', [], alt => [...alt, { id: Math.random().toString(36).slice(2, 9), text, done: false }])
    setLaeuft(null)
    if (ok) setNewTodoText('')
  }

  async function toggleTodo(id: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<Todo[]>(terminDetailPage.id, 'dozent_todos', [], alt => alt.map(t => t.id === id ? { ...t, done: !t.done } : t))
  }

  async function deleteTodo(id: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<Todo[]>(terminDetailPage.id, 'dozent_todos', [], alt => alt.filter(t => t.id !== id))
  }

  async function addDozentAufgabe() {
    const text = newAufgabeText.trim()
    if (!text || !terminDetailPage || laeuft) return
    const zustaendig = newAufgabeAssignee
    const assignee = allUsers.find(u => u.id === zustaendig)
    setLaeuft('aufgabe')
    const ok = await terminJsonAendern<Aufgabe[]>(terminDetailPage.id, 'dozent_aufgaben', [], alt => [...alt,
      { id: Math.random().toString(36).slice(2,9), text, assignee_id: zustaendig || undefined, assignee_name: assignee ? anzeigeName(assignee) : undefined, done: false }])
    setLaeuft(null)
    if (ok) { setNewAufgabeText(''); setNewAufgabeAssignee('') }
  }

  async function toggleDozentAufgabe(id: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<Aufgabe[]>(terminDetailPage.id, 'dozent_aufgaben', [], alt => alt.map(a => a.id === id ? { ...a, done: !a.done } : a))
  }

  async function deleteDozentAufgabe(id: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<Aufgabe[]>(terminDetailPage.id, 'dozent_aufgaben', [], alt => alt.filter(a => a.id !== id))
  }

  async function addCoDozent(userId: string, name: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<CoDozent[]>(terminDetailPage.id, 'co_dozenten', [], alt => alt.some(c => c.user_id === userId) ? alt : [...alt, { user_id: userId, name }])
  }

  async function removeCoDozent(userId: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<CoDozent[]>(terminDetailPage.id, 'co_dozenten', [], alt => alt.filter(c => c.user_id !== userId))
  }

  /** Einen Datensatz aus der Antwort des Servers in die geladene Liste übernehmen */
  function datensatzUebernehmen(sammlung: Schreibschritt['sammlung'], rec: Record<string, unknown>) {
    if (sammlung === 'ausbildungen_termine_user') {
      setTerminTeilnehmer(prev => prev.map(tt => tt.id === rec.id ? { ...tt, ...(rec as unknown as TerminTeilnehmer) } : tt))
    } else {
      setEinladungen(prev => prev.map(e => e.id === rec.id ? { ...e, ...(rec as unknown as LinkDaten) } : e))
    }
  }

  /**
   * Schritte aus dem Rechenkern (anwesenheitSetzen, zuordnenPlan) nacheinander schreiben und lokal übernehmen.
   * Scheitert einer, bleibt es bei den schon geschriebenen (jeder Teil für sich ergibt eine richtige Anzeige).
   */
  async function schritteSchreiben(schritte: Schreibschritt[]): Promise<boolean> {
    for (const s of schritte) {
      try {
        const rec = await pb.collection(s.sammlung).update(s.id, s.daten, { requestKey: null })
        datensatzUebernehmen(s.sammlung, rec)
      } catch (e) {
        showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
        return false
      }
    }
    return true
  }

  /** Knopf der Anwesenheit (Da, Krank, Entschuldigt, Fehlend): geht vom gespeicherten Wert aus, nie vom abgeleiteten */
  async function anwesenheitKnopf(r: PersonRueckmeldung | LinkRueckmeldung, wert: Anwesenheit) {
    const schluessel = 'anw-' + ('personId' in r ? r.personId : r.link.id)
    if (laeuft === schluessel) return
    setLaeuft(schluessel)
    try { await schritteSchreiben(anwesenheitSetzen(r, wert)) } finally { setLaeuft(null) }
  }

  // Link-Rückmeldung von Hand einer Person zuordnen (z. B. bei falsch geschriebenem Namen); eine gesetzte
  // Anwesenheit zieht an den Eintrag der Person um (zuordnenPlan)
  async function assignEinladung(r: LinkRueckmeldung, personId: string, termin: TerminRueckmeldungen | undefined) {
    const eintrag = personAmTermin(termin, personId)?.eintrag ?? null
    if (await schritteSchreiben(zuordnenPlan(r.link, personId, eintrag))) showMessage('Rückmeldung zugeordnet', 'success')
  }

  async function removeEinladung(r: LinkRueckmeldung) {
    const n = r.links.length
    if (!confirm(n > 1 ? `Alle ${n} Rückmeldungen von „${r.name}“ über den Link entfernen?` : `Rückmeldung von „${r.name}“ über den Link entfernen?`)) return
    for (const l of r.links) {
      try {
        await pb.collection('ausbildungen_einladungen').delete(l.id, { requestKey: null })
        setEinladungen(prev => prev.filter(e => e.id !== l.id))
      } catch (e) {
        showMessage('Nicht entfernt: ' + pbFehlerText(e), 'error')
        return
      }
    }
    showMessage('Rückmeldung entfernt', 'success')
  }

  /**
   * Knopf „Zusagen“ / „Zugesagt“: Ziel aus dem angezeigten Wert (zusageZiel), mit Zeitpunkt der Rückmeldung
   * (status_am), danach den Datensatz aus der Antwort übernehmen.
   */
  async function zusageKnopf(p: PersonRueckmeldung) {
    if (!p.eintrag) return
    const schluessel = 'zusage-' + p.eintrag.id
    if (laeuft === schluessel) return
    setLaeuft(schluessel)
    try {
      const rec = await pb.collection('ausbildungen_termine_user').update(p.eintrag.id, zusageSetzen(zusageZiel(p.zusage), Date.now()), { requestKey: null })
      datensatzUebernehmen('ausbildungen_termine_user', rec)
    } catch (e) { showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error') }
    finally { setLaeuft(null) }
  }

  /** Zu- oder Absage von Hand setzen (altes Fenster „Weitere Angaben“) */
  async function zusageSetzenKnopf(ttId: string, ziel: 'zugesagt' | 'abgesagt' | 'eingeladen') {
    try {
      const rec = await pb.collection('ausbildungen_termine_user').update(ttId, zusageSetzen(ziel, Date.now()), { requestKey: null })
      datensatzUebernehmen('ausbildungen_termine_user', rec)
    } catch (e) { showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error') }
  }


  type DateiLink = {id: string; name: string; file: string}

  async function uploadDozentFile(file: File) {
    if (!terminDetailPage) return
    setUploadingDozentFile(true)
    try {
      const fd = new FormData()
      fd.append('dateien+', file)
      if (await terminFeldSpeichern(terminDetailPage.id, fd)) showMessage('Datei hochgeladen', 'success')
    } finally { setUploadingDozentFile(false) }
  }

  async function uploadTNFile(file: File) {
    if (!terminDetailPage) return
    setUploadingTNFile(true)
    try {
      const fd = new FormData()
      fd.append('anhang+', file)
      if (await terminFeldSpeichern(terminDetailPage.id, fd)) showMessage('Datei hochgeladen', 'success')
    } finally { setUploadingTNFile(false) }
  }

  async function loadFilePicker() {
    if (!user?.organization_id) return
    setFilePickerLoading(true)
    setFilePickerSearch('')
    try {
      const items = await pb.collection('files').getFullList({
        filter: pb.filter('organization_id = {:org} && is_folder = false', { org: user.organization_id }),
        sort: 'name',
        requestKey: null,
      })
      setFilePickerItems(items as any[])
    } catch (e) {
      setFilePickerItems([])
      showMessage('Bibliothek nicht geladen: ' + pbFehlerText(e), 'error')
    } finally { setFilePickerLoading(false) }
  }

  async function linkDozentFile(item: DateiLink) {
    if (!terminDetailPage) return
    setShowFilePicker(false)
    await terminJsonAendern<DateiLink[]>(terminDetailPage.id, 'dateien_links', [], alt => alt.some(l => l.id === item.id) ? alt : [...alt, { id: item.id, name: item.name, file: item.file }])
  }

  async function unlinkDozentFile(id: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<DateiLink[]>(terminDetailPage.id, 'dateien_links', [], alt => alt.filter(l => l.id !== id))
  }

  async function linkTNFile(item: DateiLink) {
    if (!terminDetailPage) return
    setShowFilePicker(false)
    await terminJsonAendern<DateiLink[]>(terminDetailPage.id, 'anhang_links', [], alt => alt.some(l => l.id === item.id) ? alt : [...alt, { id: item.id, name: item.name, file: item.file }])
  }

  async function unlinkTNFile(id: string) {
    if (!terminDetailPage) return
    await terminJsonAendern<DateiLink[]>(terminDetailPage.id, 'anhang_links', [], alt => alt.filter(l => l.id !== id))
  }

  async function removeDozentFile(file: string) {
    if (!terminDetailPage) return
    const fd = new FormData()
    fd.append('dateien-', file)
    if (!(await terminFeldSpeichern(terminDetailPage.id, fd))) return
    if (dateienNames[file]) await terminJsonAendern<Record<string, string>>(terminDetailPage.id, 'dateien_names', {}, alt => { const n = { ...alt }; delete n[file]; return n })
    showMessage('Datei gelöscht', 'success')
  }

  async function removeTNFile(file: string) {
    if (!terminDetailPage) return
    const fd = new FormData()
    fd.append('anhang-', file)
    if (!(await terminFeldSpeichern(terminDetailPage.id, fd))) return
    if (anhangNames[file]) await terminJsonAendern<Record<string, string>>(terminDetailPage.id, 'anhang_names', {}, alt => { const n = { ...alt }; delete n[file]; return n })
    showMessage('Datei gelöscht', 'success')
  }

  async function renameDozentFile(file: string, newName: string) {
    if (!terminDetailPage) return
    if (await terminJsonAendern<Record<string, string>>(terminDetailPage.id, 'dateien_names', {}, alt => ({ ...alt, [file]: newName }))) showMessage('Datei umbenannt', 'success')
  }

  async function renameTNFile(file: string, newName: string) {
    if (!terminDetailPage) return
    if (await terminJsonAendern<Record<string, string>>(terminDetailPage.id, 'anhang_names', {}, alt => ({ ...alt, [file]: newName }))) showMessage('Datei umbenannt', 'success')
  }

  async function renameDozentLink(id: string, newName: string) {
    if (!terminDetailPage) return
    if (await terminJsonAendern<DateiLink[]>(terminDetailPage.id, 'dateien_links', [], alt => alt.map(l => l.id === id ? { ...l, name: newName } : l))) showMessage('Datei umbenannt', 'success')
  }

  async function renameTNLink(id: string, newName: string) {
    if (!terminDetailPage) return
    if (await terminJsonAendern<DateiLink[]>(terminDetailPage.id, 'anhang_links', [], alt => alt.map(l => l.id === id ? { ...l, name: newName } : l))) showMessage('Datei umbenannt', 'success')
  }

  /** Adresse einer Datei aus der Bibliothek (Sammlung files) mit kurzlebigem Datei-Schlüssel, nie dem Anmelde-Token */
  function bibliothekUrl(link: DateiLink): string {
    return pb.files.getURL({ collectionName: 'files', id: link.id }, link.file, dateiToken ? { token: dateiToken } : undefined)
  }


  async function loadPraesentationen() {
    if (!user?.organization_id) return
    setPraesentationenLoading(true)
    try {
      const records = await pb.collection('ausbildungen_praesentationen').getFullList({
        filter: pb.filter('organization_id = {:org}', { org: user.organization_id }),
        sort: '-created',
        requestKey: null,
      })
      setPraesentationen(records as any)
    } catch (e) {
      // Fehlt die Sammlung am Server, gibt es eben keine; jeder andere Fehler wird gemeldet
      if (!fehltSammlung(e)) showMessage('Präsentationen nicht geladen: ' + pbFehlerText(e), 'error')
    }
    finally { setPraesentationenLoading(false) }
  }

  function makePraesSlide(layout: PraesentationSlide['layout'] = 'title'): PraesentationSlide {
    return { id: Math.random().toString(36).slice(2,9), layout, bg: '#600812', pattern: null, title: '', body: '', textColor: '#ffffff', imageFile: null, imagePreview: null, imageExistingUrl: null, imageDatei: null }
  }

  /** Dateien eines Felds als Liste (PocketBase liefert bei einer Datei auch einen Text) */
  function dateiListe(roh: string | string[] | undefined | null): string[] {
    return Array.isArray(roh) ? roh : (roh ? [roh] : [])
  }

  /** Vergleichbarer Stand des Editors (ohne Datei-Objekte; ein neu gewähltes Bild zählt als Änderung) */
  function praesStandVon(titel: string, terminId: string, slides: PraesentationSlide[]): string {
    return JSON.stringify({ titel, terminId, slides: slides.map(s => ({ ...s, imageFile: s.imageFile ? `neu:${s.imageFile.name}:${s.imageFile.size}` : null, imagePreview: s.imageFile ? null : s.imagePreview })) })
  }

  function praesGeaendert(): boolean {
    return praesStandVon(praesentationTitel, praesentationTerminId, praesentationSlides) !== praesStand
  }

  function openNewPraesentation() {
    const erste = [makePraesSlide('title')]
    setPraesStand(praesStandVon('', '', erste))
    setPraesentationTitel('')
    setPraesentationTerminId('')
    setPraesentationSlides(erste)
    setCurrentSlideIdx(0)
    setEditingPraesentation(null)
    setShowPraesentationEditor(true)
  }

  function openEditPraesentation(p: Praesentation) {
    let slides: PraesentationSlide[] = []
    try {
      const parsed = JSON.parse(p.inhalt)
      if (Array.isArray(parsed?.slides)) {
        const bildArr = dateiListe(p.bilder)
        slides = parsed.slides.map((s: any) => {
          // Gespeichertes Bild: Dateiname (neu) oder Platz im Feld bilder (älter); sonst eine frühere Adresse
          const datei: string | null = typeof s.imageDatei === 'string' && bildArr.includes(s.imageDatei) ? s.imageDatei
            : (s.imageIdx !== undefined && bildArr[s.imageIdx] ? bildArr[s.imageIdx] : null)
          const imgUrl = datei ? pb.files.getURL(p, datei) : (sichereAdresse(s.imageExistingUrl) || null)
          return { ...s, imageIdx: undefined, imageFile: null, imagePreview: imgUrl, imageExistingUrl: datei ? null : imgUrl, imageDatei: datei }
        })
      }
    } catch {}
    if (slides.length === 0) slides = [makePraesSlide()]
    setPraesStand(praesStandVon(p.titel, p.termin_id || '', slides))
    setPraesentationTitel(p.titel)
    setPraesentationTerminId(p.termin_id || '')
    setPraesentationSlides(slides)
    setCurrentSlideIdx(0)
    setEditingPraesentation(p)
    setShowPraesentationEditor(true)
  }

  /**
   * Präsentation speichern. Durchsicht 03.12.2026: Beim Bearbeiten ersetzte ein neues Bild alle bisherigen
   * (Feld „bilder“ ohne „+“), und nach dem Speichern lud jedes weitere Speichern dieselben Bilder erneut hoch.
   * Jetzt: neue Bilder mit „bilder+“ anhängen, ihr Platz ist die Zahl der vorhandenen plus i; danach steht
   * an jeder Folie der Dateiname aus der Antwort des Servers.
   */
  async function savePraesentation() {
    if (!praesentationTitel.trim() || !user?.organization_id || savingPraesentation) return
    setSavingPraesentation(true)
    try {
      const vorhanden = editingPraesentation ? dateiListe(editingPraesentation.bilder).length : 0
      const imageFiles: File[] = []
      const neuAn = new Map<string, number>()
      const slidesData = praesentationSlides.map(s => {
        const basis = { id: s.id, layout: s.layout, bg: s.bg, pattern: s.pattern, title: s.title, body: s.body, textColor: s.textColor }
        if (s.imageFile) {
          neuAn.set(s.id, imageFiles.length)
          const idx = vorhanden + imageFiles.length
          imageFiles.push(s.imageFile)
          return { ...basis, imageIdx: idx }
        }
        if (s.imageDatei) return { ...basis, imageDatei: s.imageDatei }
        return { ...basis, imageExistingUrl: s.imageExistingUrl || undefined }
      })
      const fd = new FormData()
      fd.append('titel', praesentationTitel.trim())
      // Immer senden, auch leer: sonst ließ sich die Verknüpfung mit einem Termin nie lösen
      fd.append('termin_id', praesentationTerminId || '')
      fd.append('inhalt', JSON.stringify({ v: 1, slides: slidesData }))
      fd.append('organization_id', user.organization_id)
      imageFiles.forEach(f => fd.append(editingPraesentation ? 'bilder+' : 'bilder', f))
      let result: any
      if (editingPraesentation) {
        result = await pb.collection('ausbildungen_praesentationen').update(editingPraesentation.id, fd, { requestKey: null })
        setPraesentationen(prev => prev.map(p => p.id === editingPraesentation.id ? result : p))
      } else {
        // Der Ersteller nur beim Anlegen (Bearbeiten durch andere überschrieb ihn)
        if (user.id) fd.append('created_by', user.id)
        result = await pb.collection('ausbildungen_praesentationen').create(fd, { requestKey: null })
        setPraesentationen(prev => [result, ...prev])
      }
      // Hochgeladene Bilder nicht noch einmal hochladen: an der Folie steht jetzt der Dateiname
      const namen = dateiListe(result?.bilder)
      const gespeichert = praesentationSlides.map(s => {
        const k = neuAn.get(s.id)
        if (k === undefined || !s.imageFile) return s
        const datei = namen[vorhanden + k]
        return datei ? { ...s, imageFile: null, imageDatei: datei, imageExistingUrl: null } : s
      })
      setPraesentationSlides(gespeichert)
      setPraesStand(praesStandVon(praesentationTitel, praesentationTerminId, gespeichert))
      setEditingPraesentation(result)
      showMessage('Gespeichert', 'success')
    } catch(e) { showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error') }
    finally { setSavingPraesentation(false) }
  }

  async function deletePraesentation(id: string) {
    if (!confirm('Präsentation löschen?')) return
    try {
      await pb.collection('ausbildungen_praesentationen').delete(id)
      setPraesentationen(prev => prev.filter(p => p.id !== id))
      showMessage('Gelöscht', 'success')
    } catch(e: any) { showMessage('Fehler: ' + e.message, 'error') }
  }

  function updateSlideField(slideId: string, updates: Partial<PraesentationSlide>) {
    setPraesentationSlides(prev => prev.map(s => s.id === slideId ? { ...s, ...updates } : s))
  }

  function addPraesSlide() {
    const newSlide = makePraesSlide('content')
    setPraesentationSlides(prev => { const next = [...prev]; next.splice(currentSlideIdx + 1, 0, newSlide); return next })
    setCurrentSlideIdx(prev => prev + 1)
  }

  function deletePraesSlide(idx: number) {
    if (praesentationSlides.length <= 1) return
    setPraesentationSlides(prev => prev.filter((_, i) => i !== idx))
    setCurrentSlideIdx(prev => Math.min(prev, praesentationSlides.length - 2))
  }

  function uid() { return Math.random().toString(36).slice(2, 9) }
  function makeBlock(type: EditorBlock['type']): EditorBlock {
    return { id: uid(), type, text: '', imageFile: null, imagePreview: null, videoUrl: '', quizFrage: '', quizAntworten: ['', '', '', ''], quizRichtige: 0 }
  }
  function makePage(): EditorPage { return { id: uid(), blocks: [] } }

  // Buch komplett per KI entwerfen (Mistral, serverseitig über /ki/generate-buch)
  async function generateBookViaAi() {
    const thema = beitragForm.titel.trim()
    if (!thema) { showMessage('Bitte zuerst den Titel/das Thema eingeben', 'error'); return }
    const hasContent = bookPages.some(p => p.blocks.length > 0)
    if (hasContent && !confirm('Bestehende Seiten werden durch den KI-Entwurf ersetzt. Fortfahren?')) return
    setGeneratingBook(true)
    try {
      const res = await pb.send('/ki/generate-buch', {
        method: 'POST',
        body: { thema, seiten: 4 },
        requestKey: null,
      }) as { success?: boolean; error?: string; buch?: { titel: string; tags: string[]; seiten: { blocks: ({ type: 'text'; text: string } | { type: 'quiz'; frage: string; antworten: string[]; richtige: number })[] }[] } }
      if (!res?.success || !res.buch) { showMessage('KI-Entwurf fehlgeschlagen: ' + (res?.error || 'Unbekannt'), 'error'); return }
      const pages: EditorPage[] = (res.buch.seiten || []).map(s => ({
        id: uid(),
        blocks: (s.blocks || []).map(b => {
          // Absätze und Aufzählungen als HTML, Text maskiert (html.ts); Quiz in die Felder des Editors (quiz.ts)
          if (b.type === 'text') return { ...makeBlock('text'), text: textAlsHtml(b.text) }
          const q = quizInFelder({ frage: b.frage, antworten: b.antworten, richtige: b.richtige })
          return { ...makeBlock('quiz'), quizFrage: q.frage, quizAntworten: q.felder, quizRichtige: q.markiert }
        }),
      }))
      setBookPages(pages.length ? pages : [makePage()])
      setBookPageIdx(0)
      setBeitragForm(prev => ({
        ...prev,
        titel: res.buch!.titel || prev.titel,
        tags: Array.isArray(res.buch!.tags) && res.buch!.tags.length ? res.buch!.tags.join(', ') : prev.tags,
      }))
      showMessage('KI-Entwurf erstellt. Bitte fachlich prüfen und anpassen.', 'success')
    } catch (e: any) {
      showMessage('KI nicht erreichbar: ' + pbFehlerText(e), 'error')
    } finally {
      setGeneratingBook(false)
    }
  }

  function resetBeitragForm() {
    setEditingBeitragId(null)
    setShowBeitragModal(false)
    setBookPages([])
    setBookPageIdx(0)
    setBookDir(1)
    setShowBlockPicker(false)
    setBeitragForm({ titel: '', tags: '', gepinnt: false, color: '#600812', pattern: null, coverBlockId: null })
    setPdfFiles([])
  }

  /**
   * Lernbuch speichern. Durchsicht 03.12.2026:
   * - Text nur bereinigt speichern (htmlBereinigen, Erlaubnisliste ohne Attribute).
   * - Beim Bearbeiten neue Bilder und Dateien anhängen („bild+“, „dateien+“), sonst ersetzte PocketBase alle
   *   bisherigen. Ein neues Bild bekommt den Platz „vorhandene + i“; gespeicherte Bilder stehen mit ihrem
   *   Dateinamen im Inhalt und werden nie erneut hochgeladen.
   * - Quizfragen über quiz.ts: die markierte richtige Antwort verrutscht nicht mehr, wenn ein Feld leer bleibt.
   */
  async function saveBeitrag() {
    if (!beitragForm.titel.trim() || savingBeitrag) return
    const bisher = editingBeitragId ? beitraege.find(b => b.id === editingBeitragId) : null
    const vorhandeneBilder = bisher ? dateiListe(bisher.bild) : []
    const imageFiles: File[] = []
    let quizFehler = ''
    let videoFehler = ''
    const pagesData = bookPages.map((page, seite) => ({
      id: page.id,
      blocks: page.blocks.flatMap((block): Record<string, unknown>[] => {
        if (block.type === 'bild') {
          if (block.imageFile) {
            const idx = vorhandeneBilder.length + imageFiles.length
            imageFiles.push(block.imageFile)
            return [{ id: block.id, type: 'bild', bildIdx: idx }]
          }
          if (block.bildDatei) return [{ id: block.id, type: 'bild', bildDatei: block.bildDatei }]
          if (block.bildAdresse) return [{ id: block.id, type: 'bild', bildExistingUrl: block.bildAdresse }]
          return [{ id: block.id, type: 'bild' }]
        }
        if (block.type === 'text') return [{ id: block.id, type: 'text', text: htmlBereinigen(block.text) }]
        if (block.type === 'video') {
          // Nur YouTube, Vimeo oder http(s) (video.ts); nie javascript: o. ä.
          const v = videoAdresseSpeichern(block.videoUrl)
          if (v.ok === false) { if (!videoFehler) videoFehler = `${seite === 0 ? 'Titelseite' : `Seite ${seite + 1}`}: ${v.text}`; return [] }
          return [{ id: block.id, type: 'video', videoUrl: v.wert }]
        }
        if (block.type === 'quiz') {
          // Ein ganz leerer Quiz-Block fällt weg; ein angefangener muss stimmen
          if (!block.quizFrage.trim() && block.quizAntworten.every(a => !a.trim())) return []
          const q = quizAusFeldern(block.quizFrage, block.quizAntworten, block.quizRichtige)
          if (q.ok === false) { if (!quizFehler) quizFehler = `${seite === 0 ? 'Titelseite' : `Seite ${seite + 1}`}: ${q.text}`; return [] }
          return [{ id: block.id, type: 'quiz', quizFrage: q.frage, quizAntworten: q.antworten, quizRichtige: q.richtige }]
        }
        return [{ id: block.id, type: block.type }]
      }),
    }))
    if (quizFehler) { showMessage('Quiz: ' + quizFehler, 'error'); return }
    if (videoFehler) { showMessage('Video: ' + videoFehler, 'error'); return }
    setSavingBeitrag(true)
    try {
      const tags = beitragForm.tags.split(',').map(t => t.trim()).filter(Boolean)
      const fd = new FormData()
      fd.append('typ', 'text')
      fd.append('titel', beitragForm.titel.trim())
      fd.append('inhalt', JSON.stringify({ v: 2, color: beitragForm.color, pattern: beitragForm.pattern || undefined, cover_block_id: beitragForm.coverBlockId || undefined, pages: pagesData }))
      fd.append('gepinnt', String(beitragForm.gepinnt))
      fd.append('tags', JSON.stringify(tags))
      fd.append('video_url', '')
      if (!editingBeitragId) {
        fd.append('organisation_id', user?.organization_id || '')
        fd.append('erstellt_von_id', user?.id || '')
        fd.append('erstellt_von_name', user?.name || '')
      }
      // Beim Bearbeiten anhängen, nie ersetzen
      imageFiles.forEach(f => fd.append(editingBeitragId ? 'bild+' : 'bild', f))
      pdfFiles.forEach(f => fd.append(editingBeitragId ? 'dateien+' : 'dateien', f))
      if (editingBeitragId) {
        await pb.collection('lernbar_beitraege').update(editingBeitragId, fd, { requestKey: null })
        showMessage('Beitrag aktualisiert', 'success')
      } else {
        await pb.collection('lernbar_beitraege').create(fd, { requestKey: null })
        showMessage('Beitrag erstellt', 'success')
      }
      resetBeitragForm()
      await loadBeitraege()
    } catch(e: any) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
      console.error('saveBeitrag error', e?.status, e?.response)
    } finally { setSavingBeitrag(false) }
  }

  function openEditBeitrag(b: Lernbeitrag) {
    const tagsStr = Array.isArray(b.tags) ? b.tags.join(', ') : ''
    setEditingBeitragId(b.id)
    let pages: EditorPage[] = []
    let bookColor = '#600812'
    let bookPattern: string | null = null
    let coverBlockId: string | null = null
    try {
      const parsed = parseInhalt(b.inhalt)
      if (parsed?.v === 2 && Array.isArray(parsed.pages)) {
        if (parsed.color) bookColor = parsed.color
        if (parsed.pattern) bookPattern = parsed.pattern
        if (parsed.cover_block_id) coverBlockId = parsed.cover_block_id
        const bildArr = dateiListe(b.bild)
        pages = parsed.pages.map((p: any) => ({
          id: p.id || uid(),
          blocks: (p.blocks || []).map((blk: any): EditorBlock => {
            if (blk.type === 'bild') {
              // Gespeichertes Bild: über den Dateinamen (neu) oder den Platz (älter); nicht erneut hochladen
              const datei: string | null = typeof blk.bildDatei === 'string' && bildArr.includes(blk.bildDatei) ? blk.bildDatei
                : (blk.bildIdx !== undefined && bildArr[blk.bildIdx] ? bildArr[blk.bildIdx] : null)
              const adresse = datei ? null : sichereAdresse(blk.bildExistingUrl)
              return { ...makeBlock('bild'), id: blk.id || uid(), imagePreview: datei ? pb.files.getURL(b, datei) : adresse, bildDatei: datei || undefined, bildAdresse: adresse || undefined }
            }
            if (blk.type === 'video') return { ...makeBlock('video'), id: blk.id || uid(), videoUrl: blk.videoUrl || '' }
            if (blk.type === 'quiz') {
              // Gekürzte Antwortlisten bleiben erhalten (quizInFelder statt „genau vier, sonst leer“)
              const q = quizInFelder(blk)
              return { ...makeBlock('quiz'), id: blk.id || uid(), quizFrage: q.frage, quizAntworten: q.felder, quizRichtige: q.markiert }
            }
            return { ...makeBlock('text'), id: blk.id || uid(), text: htmlBereinigen(blk.text || '') }
          })
        }))
      }
    } catch {}
    if (pages.length === 0) {
      const block = makeBlock(b.typ)
      if (b.typ === 'text') block.text = textAlsHtml(b.inhalt || '')
      if (b.typ === 'bild') { const bf = dateiListe(b.bild)[0]; if (bf) { block.imagePreview = pb.files.getURL(b, bf); block.bildDatei = bf } }
      if (b.typ === 'video') block.videoUrl = b.video_url || ''
      if (b.typ === 'quiz') { const q = quizInFelder(b.quiz_daten); block.quizFrage = q.frage; block.quizAntworten = q.felder; block.quizRichtige = q.markiert }
      pages = [{ id: uid(), blocks: [block] }]
    }
    setBeitragForm({ titel: b.titel, tags: tagsStr, gepinnt: b.gepinnt, color: bookColor, pattern: bookPattern, coverBlockId })
    setBookPages(pages)
    setBookPageIdx(0)
    setBookDir(1)
    setShowBlockPicker(false)
    setPdfFiles([])
    setShowBeitragModal(true)
  }

  async function deleteBeitrag(id: string) {
    if (!confirm('Beitrag wirklich löschen?')) return
    try {
      await pb.collection('lernbar_beitraege').delete(id, { requestKey: null })
      setBeitraege(prev => prev.filter(b => b.id !== id))
      showMessage('Beitrag gelöscht', 'success')
    } catch(e) {
      showMessage('Nicht gelöscht: ' + pbFehlerText(e), 'error')
    }
  }

  async function loadAllUsers() {
    if (!user?.organization_id) return
    // Wirft bei einem Fehler: loadData meldet ihn (die Teilnehmerliste hängt daran)
    const users = await pb.collection('users').getFullList({
      filter: pb.filter('organization_id = {:org}', { org: user.organization_id }),
      sort: 'name',
      requestKey: null,
    })
    setAllUsers(users)
  }

  /**
   * Gibt es zu dieser E-Mail schon ein Konto der Organisation? Gesucht beim Verlassen des Felds (nicht bei jedem
   * Tastendruck), im Kontakt-Feld der geladenen Konten und beim Server über die Anmeldeadresse (sieht nur, wer
   * die Benutzerverwaltung hat; sonst ist sie verborgen). Filter immer mit pb.filter.
   */
  async function vorhandenesKonto(email: string): Promise<any | null> {
    const e = email.trim().toLocaleLowerCase('de-DE')
    if (!e || !e.includes('@')) return null
    const lokal = allUsers.find(u => (u.contact_email || '').trim().toLocaleLowerCase('de-DE') === e || (typeof u.email === 'string' && u.email.toLocaleLowerCase('de-DE') === e))
    if (lokal) return lokal
    try {
      const gefunden = await pb.collection('users').getFullList({
        filter: pb.filter('organization_id = {:org} && (email = {:e} || contact_email = {:e})', { org: user?.organization_id || '', e: email.trim() }),
        requestKey: null,
      })
      return gefunden[0] ?? null
    } catch { return null }
  }

  async function checkExistingUser(email: string) {
    if (teilnehmerForm.id) return
    setExistingUserDetected(await vorhandenesKonto(email))
  }

  function showMessage(text: string, type: 'success' | 'error') {
    // Ein Timer: eine spätere Meldung wird nicht von der Uhr einer früheren weggenommen.
    // Fehler bleiben stehen, bis man sie schließt.
    if (meldungTimer.current) { clearTimeout(meldungTimer.current); meldungTimer.current = null }
    setMessage({ text, type })
    if (type === 'success') meldungTimer.current = setTimeout(() => setMessage(null), 3500)
  }


  // Aktive Termine (nicht abgeschlossen) im Hauptbereich, abgeschlossene ins Archiv
  const filteredTermine = termine.filter(t => t.status !== 'abgeschlossen')
  const archivTermine = termine.filter(t => t.status === 'abgeschlossen')
  const filteredTeilnehmer = teilnehmer
  const filteredModule = module
  const filteredKonzepte = konzepte

  // TERMIN FUNCTIONS
  function openAddTermin() {
    setTerminForm({
      name: '', description: '', start_datetime: '', end_datetime: '',
      location: '', dozent: '', dozent_id: '', max_teilnehmer: '20', status: 'geplant',
      konzept_id: '', notizen: ''
    })
    setKonzeptSuggestions([])
    setShowAddTerminModal(true)
  }

  function openEditTermin(termin: Termin) {
    setTerminForm({
      id: termin.id,
      name: termin.name,
      description: termin.description,
      // Ortszeit des Geräts, nicht UTC (zeit.ts): Speichern ohne Änderung verschiebt nichts mehr
      start_datetime: fuerEingabe(termin.start_datetime),
      end_datetime: fuerEingabe(termin.end_datetime),
      location: termin.location,
      dozent: termin.dozent,
      dozent_id: termin.dozent_id || '',
      max_teilnehmer: termin.max_teilnehmer > 0 ? String(termin.max_teilnehmer) : '',
      status: termin.status,
      konzept_id: termin.konzept_id || '',
      notizen: termin.notizen || ''
    })
    setKonzeptSuggestions([])
    setShowAddTerminModal(true)
  }

  function handleTerminNameChange(name: string) {
    setTerminForm(prev => ({ ...prev, name }))
    // Auto-Matching: suche passende Konzepte anhand des Namens
    if (name.length < 2) { setKonzeptSuggestions([]); return }
    const lower = name.toLowerCase()
    const matches = konzepte.filter(k =>
      k.name.toLowerCase().includes(lower) ||
      lower.includes(k.name.toLowerCase()) ||
      k.beschreibung?.toLowerCase().includes(lower)
    )
    setKonzeptSuggestions(matches.slice(0, 4))
  }

  async function saveTermin() {
    if (laeuft === 'termin') return
    if (!terminForm.name.trim() || !terminForm.start_datetime) {
      showMessage('Bitte Name und Beginn eingeben.', 'error')
      return
    }
    const alt = terminForm.id ? termine.find(t => t.id === terminForm.id) : undefined
    // Ortszeit → UTC; steht noch der gespeicherte Wert im Feld, bleibt der Zeitpunkt (ausEingabe)
    const beginn = ausEingabe(terminForm.start_datetime, alt?.start_datetime)
    const ende = ausEingabe(terminForm.end_datetime, alt?.end_datetime)
    if (beginn === null || beginn === '' || ende === null) { showMessage('Datum ungültig. Bitte Beginn und Ende prüfen.', 'error'); return }
    if (ende && Date.parse(ende) <= Date.parse(beginn)) { showMessage('Das Ende liegt vor dem Beginn.', 'error'); return }
    // Leer heißt ohne Grenze (0); sonst eine ganze Zahl ab 1 (nie NaN)
    const maxText = terminForm.max_teilnehmer.trim()
    const max = maxText === '' ? 0 : Number(maxText)
    if (!Number.isInteger(max) || max < 0 || max > 10000) { showMessage('Max. Teilnehmer: bitte eine ganze Zahl eingeben oder leer lassen.', 'error'); return }

    const { id: _id, ...rest } = terminForm
    const data = {
      ...rest,
      name: terminForm.name.trim(),
      start_datetime: beginn,
      end_datetime: ende,
      max_teilnehmer: max,
      organization_id: user?.organization_id
    }
    setLaeuft('termin')
    try {
      if (terminForm.id) {
        const rec = await pb.collection('ausbildungen_termine').update<Termin>(terminForm.id, data, { requestKey: null })
        terminUebernehmen(rec)
        showMessage('Termin aktualisiert', 'success')
      } else {
        const rec = await pb.collection('ausbildungen_termine').create<Termin>(data, { requestKey: null })
        setTermine(prev => [rec, ...prev])
        showMessage('Termin erstellt', 'success')
      }
      setShowAddTerminModal(false)
    } catch(e) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
    } finally { setLaeuft(null) }
  }

  async function saveTerminField(terminId: string, fields: Partial<Termin>) {
    await terminFeldSpeichern(terminId, fields as Record<string, unknown>)
  }

  function generateEinladungsText(termin: Termin): string {
    const datum = fmtDateTime(termin.start_datetime)
    const lines = [
      `Einladung: ${termin.name}`,
      `Wann: ${datum} Uhr`,
      termin.location ? `Wo: ${termin.location}` : '',
      termin.dozent ? `Dozent: ${termin.dozent}` : '',
      termin.description ? `\n${termin.description}` : '',
    ].filter(Boolean)
    return lines.join('\n')
  }

  async function generateEinladungsToken(termin: Termin): Promise<string | null> {
    if (laeuft === 'einladung') return null
    setLaeuft('einladung')
    try {
      // Nicht zu erraten: Wer den Schlüssel kennt, sieht die Einladung ohne Anmeldung (scripts/ausbildungen-regeln.py)
      const zufall = new Uint8Array(18)
      crypto.getRandomValues(zufall)
      const token = Array.from(zufall, (b) => b.toString(16).padStart(2, '0')).join('')
      await pb.collection('ausbildungen_einladungs_tokens').create({
        token,
        termin_id: termin.id,
        termin_name: termin.name,
        termin_datum: termin.start_datetime,
        termin_end_datum: termin.end_datetime || '',
        termin_ort: termin.location || '',
        termin_beschreibung: termin.description || '',
        // Das Feld heißt in PocketBase organizations_id; organization_id verwarf es still (Owner, 23.11.2026)
        organizations_id: termin.organization_id,
      }, { requestKey: null })
      // Gültig ist nur der Schlüssel am Termin (pb_hooks/einladung.pb.js): Damit gilt der alte Link nicht mehr
      if (!(await terminFeldSpeichern(termin.id, { einladung_token: token }))) return null
      showMessage('Einladungslink erstellt', 'success')
      return token
    } catch (e) {
      showMessage('Einladungslink nicht erstellt: ' + pbFehlerText(e), 'error')
      return null
    } finally { setLaeuft(null) }
  }

  /** Link in die Zwischenablage; „kopiert“ nur, wenn es geklappt hat */
  async function linkKopieren(text: string, was = 'Link') {
    try {
      await navigator.clipboard.writeText(text)
      showMessage(`${was} kopiert`, 'success')
    } catch {
      showMessage(`${was} ließ sich nicht kopieren. Bitte von Hand markieren und kopieren.`, 'error')
    }
  }

  async function deleteTermin(id: string, name: string) {
    if (!confirm(`Termin "${name}" wirklich löschen?`)) return
    try {
      await pb.collection('ausbildungen_termine').delete(id, { requestKey: null })
      showMessage('Termin gelöscht', 'success')
      if (terminDetailPage?.id === id) setTerminDetailPage(null)
      await loadData()
    } catch(e) {
      showMessage('Nicht gelöscht: ' + pbFehlerText(e), 'error')
    }
  }

  /** Das alte Fenster mit Dokumenten, Modulen, Konzept, Notizen und Einladung (bis zum neuen Design) */
  function viewTerminDetail(termin: Termin) {
    setSelectedTermin(termine.find(t => t.id === termin.id) || termin)
    setCurrentTerminTab('uebersicht')
    setShowTerminDetailModal(true)
    loadEinladungenForTermin(termin.id)
  }

  function viewTeilnehmerDetail(t: Teilnehmer) {
    setSelectedTeilnehmerDetail(t)
    setSelectedTeilnehmerTab('uebersicht')
    setShowTeilnehmerDetailModal(true)
  }

  // TEILNEHMER FUNCTIONS
  // Owner, 03.12.2026 (Entscheidung 1): Mitglieder behalten ihre Rolle und werden nur als Teilnahme eingetragen;
  // ein Teilnehmer-Konto entsteht nur für Personen ohne Konto. role, permissions und zusatzrollen eines
  // Mitgliedskontos ändern die Ausbildungen nie (teilnahme.ts).

  const darfBenutzerVerwalten = hatRecht(user, 'unitarii')

  function openAddTeilnehmer() {
    setTeilnehmerForm({
      vorname: '',
      nachname: '',
      email: '',
      telefon: '',
      whatsapp: '',
      ausbildung_typ: '',
      notizen: '',
      lernbar_zugang_aktiv: false
    })
    setExistingUserDetected(null)
    setShowAddTeilnehmerModal(true)
  }

  function openEditTeilnehmer(teilnehmer: Teilnehmer) {
    if (teilnehmer.art === 'mitglied') {
      showMessage(`${teilnehmer.vorname} ${teilnehmer.nachname} ist Mitglied der Organisation. Name, Kontakt und Zugang pflegt die Benutzerverwaltung.`, 'error')
      return
    }
    setTeilnehmerForm({
      id: teilnehmer.id,
      vorname: teilnehmer.vorname,
      nachname: teilnehmer.nachname,
      email: teilnehmer.contact_email || teilnehmer.email,
      telefon: teilnehmer.telefon,
      whatsapp: teilnehmer.whatsapp,
      ausbildung_typ: teilnehmer.ausbildung_typ,
      notizen: teilnehmer.notizen,
      lernbar_zugang_aktiv: teilnehmer.lernbar_zugang_aktiv
    })
    setExistingUserDetected(null)
    setShowAddTeilnehmerModal(true)
  }

  const OHNE_EMAIL_LERNBAR = 'Für den Lernbar-Zugang bitte eine E-Mail-Adresse eintragen: Darüber legt die Person ihr Passwort selbst fest.'

  /**
   * Ein bestehendes Teilnehmer-Konto ändern (auch nur den Lernbar-Zugang). Nie bei Mitgliedern. Gibt die
   * Meldung zurück oder null bei einem Fehler (dann ist die Meldung schon gezeigt).
   */
  async function teilnehmerKontoSpeichern(konto: Konto, form: TeilnehmerFormular): Promise<string | null> {
    const plan = teilnehmerKontoAenderung(konto, form)
    if (plan.ok === false) { showMessage(plan.text, 'error'); return null }
    // Die Anmeldeadresse sieht nur, wer die Benutzerverwaltung hat (sonst verborgen)
    const anmeldungBekannt = typeof konto.email === 'string' && konto.email !== ''
    const lernbarNeu = form.lernbar_zugang_aktiv && konto.permissions?.lernbar !== true
    if (form.lernbar_zugang_aktiv && !emailGueltig(form.email) && (!anmeldungBekannt || konto.email!.endsWith('@kein-email.intern'))) {
      showMessage(OHNE_EMAIL_LERNBAR, 'error'); return null
    }
    const daten: Record<string, unknown> = { ...plan.daten }
    // Wie die Benutzerverwaltung: Bisher ohne eigene Adresse, jetzt eine echte → als Anmeldeadresse nachtragen
    // (nur mit Benutzerverwaltung) und die Willkommens-E-Mail mit „Passwort festlegen“ schicken
    const nachtragen = plan.anmeldeAdresseNachtragen && anmeldungBekannt && darfBenutzerVerwalten
    if (nachtragen) daten.email = form.email.trim()
    try {
      await pb.collection('users').update(konto.id, daten, { requestKey: null })
    } catch (e) {
      const t = pbFehlerText(e, { email: 'Die E-Mail-Adresse', contact_email: 'Die E-Mail-Adresse', name: 'Der Name' })
      showMessage('Nicht gespeichert: ' + (/not_unique/.test(JSON.stringify((e as any)?.response?.data?.email ?? '')) ? 'Diese E-Mail-Adresse hat schon ein Konto, eventuell in einer anderen Organisation.' : t), 'error')
      return null
    }
    if (nachtragen) {
      const w = await willkommenSenden(konto.id)
      return w.ok ? `Gespeichert. ${w.text}` : `Gespeichert, aber die Willkommens-E-Mail ging nicht raus: ${w.text}`
    }
    if (lernbarNeu && plan.anmeldeAdresseNachtragen) {
      return anmeldungBekannt
        ? 'Gespeichert. Lernbar ist frei, aber die Person meldet sich noch ohne eigene E-Mail an: Die Leitung trägt die E-Mail in der Benutzerverwaltung als Anmeldeadresse nach, dann kommt der Link zum Passwort.'
        : 'Gespeichert. Lernbar ist frei. Ob die Person schon eine Anmeldeadresse und ein Passwort hat, sieht die Leitung in der Benutzerverwaltung.'
    }
    if (lernbarNeu) return 'Gespeichert. Lernbar ist frei.'
    if (konto.permissions?.lernbar === true && !form.lernbar_zugang_aktiv) return 'Gespeichert. Lernbar ist gesperrt.'
    return 'Teilnehmer gespeichert'
  }

  async function saveTeilnehmer() {
    if (laeuft === 'teilnehmer') return
    const form: TeilnehmerFormular = {
      ...teilnehmerForm,
      vorname: teilnehmerForm.vorname.trim(),
      nachname: teilnehmerForm.nachname.trim(),
      email: teilnehmerForm.email.trim(),
    }
    if (!form.vorname && !form.nachname) { showMessage('Bitte Vor- oder Nachnamen eingeben.', 'error'); return }
    if (form.email && !emailGueltig(form.email)) { showMessage('Die E-Mail-Adresse ist ungültig.', 'error'); return }
    setLaeuft('teilnehmer')
    try {
      if (teilnehmerForm.id) {
        const konto = allUsers.find(u => u.id === teilnehmerForm.id) as Konto | undefined
        if (!konto) { showMessage('Das Konto ist nicht geladen. Bitte die Seite neu laden.', 'error'); return }
        const text = await teilnehmerKontoSpeichern(konto, form)
        if (text === null) return
        showMessage(text, text.includes('ging nicht raus') ? 'error' : 'success')
      } else {
        if (form.lernbar_zugang_aktiv && !form.email) { showMessage(OHNE_EMAIL_LERNBAR, 'error'); return }
        // Gibt es die Person schon (frisch gesucht)? Mitglieder nie umstellen, Teilnehmer-Konten nicht doppelt anlegen
        const vorhanden = form.email ? await vorhandenesKonto(form.email) : null
        if (vorhanden) {
          setExistingUserDetected(vorhanden)
          showMessage(istTeilnehmerKonto(vorhanden)
            ? `${anzeigeName(vorhanden)} hat schon ein Teilnehmer-Konto. Bitte dort bearbeiten.`
            : `${anzeigeName(vorhanden)} ist Mitglied der Organisation und braucht kein eigenes Konto: direkt zu Terminen und Modulen hinzufügen.`, 'error')
          return
        }
        const plan = teilnehmerKontoNeu(form, user!.organization_id!)
        if (plan.ok === false) { showMessage(plan.text, 'error'); return }
        try {
          await pb.collection('users').create(plan.daten, { requestKey: null })
        } catch (e) {
          const emailVergeben = /not_unique/.test(JSON.stringify((e as any)?.response?.data?.email ?? ''))
          showMessage(emailVergeben
            ? 'Diese E-Mail-Adresse hat schon ein Konto, eventuell in einer anderen Organisation. Ist die Person Mitglied, direkt zu Terminen hinzufügen.'
            : 'Nicht angelegt: ' + pbFehlerText(e, { email: 'Die E-Mail-Adresse', contact_email: 'Die E-Mail-Adresse', name: 'Der Name' }), 'error')
          return
        }
        // Mit echter Anmeldeadresse schickt der Server (pb_hooks/willkommen.pb.js) die Willkommens-E-Mail
        // mit „Passwort festlegen“; die App sieht nicht, ob sie ankommt
        showMessage(plan.anmeldeAdresseEcht
          ? `Teilnehmer angelegt. Der Server schickt die Willkommens-E-Mail mit „Passwort festlegen“ an ${form.email}. Kommt sie nicht an, liegt sie vielleicht im Spam-Ordner; sonst auf der Anmeldeseite „Passwort vergessen“ nutzen.`
          : 'Teilnehmer angelegt', 'success')
      }
      setShowAddTeilnehmerModal(false)
      setExistingUserDetected(null)
      await loadAllUsers().catch(e => showMessage('Liste nicht neu geladen: ' + pbFehlerText(e), 'error'))
    } finally { setLaeuft(null) }
  }

  /** Link zum Passwort-Festlegen an die Anmeldeadresse (wie die Benutzerverwaltung); nur wenn sie bekannt und echt ist */
  async function passwortLinkSenden(t: Teilnehmer) {
    const adresse = typeof t.konto.email === 'string' ? t.konto.email : ''
    if (!adresse || adresse.endsWith('@kein-email.intern')) return
    if (laeuft === 'link') return
    setLaeuft('link')
    try {
      await pb.collection('users').requestPasswordReset(adresse, { requestKey: null })
      showMessage(`Link an ${adresse} gesendet`, 'success')
    } catch (e) { showMessage('Nicht gesendet: ' + pbFehlerText(e), 'error') }
    finally { setLaeuft(null) }
  }

  /**
   * „Entfernen“ in der Teilnehmerliste (teilnahme.ts, entfernenArt): ein eigenes Teilnehmer-Konto löschen, bei
   * Mitgliedern nur die Teilnahmen (Einträge an Terminen und Lernfortschritte), nie das Konto.
   */
  async function deleteTeilnehmer(t: Teilnehmer) {
    const name = `${t.vorname} ${t.nachname}`.trim() || 'Diese Person'
    if (entfernenArt(t.konto) === 'konto_loeschen') {
      if (!confirm(`Teilnehmer-Konto „${name}“ wirklich löschen?`)) return
      try {
        await pb.collection('users').delete(t.id, { requestKey: null })
        showMessage('Teilnehmer gelöscht', 'success')
        await loadData()
      } catch(e) {
        showMessage('Nicht gelöscht: ' + pbFehlerText(e), 'error')
      }
      return
    }
    if (laeuft === 'entfernen') return
    setLaeuft('entfernen')
    try {
      // Frisch vom Server, nicht aus der geladenen Liste
      const eintraege = await eigeneListe<{ id: string; teilnehmer_id?: string }>('ausbildungen_termine_user', 'organization_id = {:org} && teilnehmer_id = {:id}',
        { fields: 'id,termin_id,teilnehmer_id', requestKey: null },
        async () => { const ids = await eigeneIds('ausbildungen_termine'); return (r) => ids.has((r as unknown as { termin_id: string }).termin_id) && (r as unknown as { teilnehmer_id: string }).teilnehmer_id === t.id },
        { id: t.id })
      const fortschritte = await eigeneListe<{ id: string; teilnehmer_id?: string }>('ausbildungen_module_progress', 'modul_id.organization_id = {:org} && teilnehmer_id = {:id}',
        { fields: 'id,modul_id,teilnehmer_id', requestKey: null },
        async () => { const ids = await eigeneIds('ausbildungen_module'); return (r) => ids.has((r as unknown as { modul_id: string }).modul_id) && (r as unknown as { teilnehmer_id: string }).teilnehmer_id === t.id },
        { id: t.id })
      // Von Hand zugeordnete Rückmeldungen über den Link: sonst stünde die Person weiter am Termin, in der Liste und im
      // Jahresplan. Die Antworten bleiben (ohne Person), nur die Zuordnung geht weg.
      let zugeordnet: { id: string; teilnehmer_id?: string }[] = []
      try {
        zugeordnet = await eigeneListe<{ id: string; teilnehmer_id?: string }>('ausbildungen_einladungen', 'organization_id = {:org} && teilnehmer_id = {:id}',
          { fields: 'id,termin_id,teilnehmer_id', requestKey: null },
          async () => { const ids = await eigeneIds('ausbildungen_termine'); return (r) => ids.has((r as unknown as { termin_id: string }).termin_id) && (r as unknown as { teilnehmer_id: string }).teilnehmer_id === t.id },
          { id: t.id })
      } catch (e) { if (!fehltSammlung(e)) throw e }
      const plan = teilnahmenEntfernenPlan(t.id, eintraege, fortschritte, zugeordnet)
      if (!confirm(teilnahmenEntfernenFrage(name, plan))) return
      let fehler: unknown = null
      for (const schritt of plan) {
        try {
          if (schritt.art === 'loeschen') await pb.collection(schritt.sammlung).delete(schritt.id, { requestKey: null })
          else await pb.collection(schritt.sammlung).update(schritt.id, schritt.daten, { requestKey: null })
        } catch (x) { fehler = fehler ?? x }
      }
      if (fehler) showMessage('Nicht alles entfernt: ' + pbFehlerText(fehler), 'error')
      else showMessage('Teilnahmen entfernt, das Konto bleibt', 'success')
      await loadData()
    } catch (e) {
      showMessage('Nicht entfernt: ' + pbFehlerText(e), 'error')
    } finally { setLaeuft(null) }
  }

  async function toggleLernbarZugang(t: Teilnehmer) {
    if (t.art !== 'teilnehmer') {
      showMessage('Den Zugang von Mitgliedern regelt die Benutzerverwaltung.', 'error')
      return
    }
    if (laeuft === 'teilnehmer') return
    setLaeuft('teilnehmer')
    try {
      const form: TeilnehmerFormular = {
        vorname: t.vorname, nachname: t.nachname, email: t.contact_email || t.email, telefon: t.telefon, whatsapp: t.whatsapp,
        ausbildung_typ: t.ausbildung_typ, notizen: t.notizen, lernbar_zugang_aktiv: !t.lernbar_zugang_aktiv,
      }
      const text = await teilnehmerKontoSpeichern(t.konto, form)
      if (text === null) return
      showMessage(text, text.includes('ging nicht raus') ? 'error' : 'success')
      await loadAllUsers().catch(e => showMessage('Liste nicht neu geladen: ' + pbFehlerText(e), 'error'))
    } finally { setLaeuft(null) }
  }


  // TERMIN-TEILNEHMER FUNCTIONS
  /** Personen, die sich zu einem Termin bzw. Modul hinzufügen lassen: Mitglieder und Teilnehmer-Konten (teilnahme.ts) */
  function waehlbarFuer(schonDa: Iterable<string>): WaehlbarePerson[] {
    return waehlbarePersonen(allUsers as Konto[], { organisationId: user?.organization_id || '', ohne: schonDa })
  }

  function teilnahmeDaten(terminId: string, teilnehmerId: string) {
    return {
      termin_id: terminId,
      teilnehmer_id: teilnehmerId,
      status: 'eingeladen',
      eingeladen_am: new Date().toISOString(),
      eingeladen_via: 'email',
      anwesend: false,
      notizen: '',
      organization_id: user?.organization_id,
    }
  }

  /** Wer ist am Termin schon eingetragen? Frisch vom Server, damit nichts doppelt entsteht */
  async function eingetrageneAmTermin(terminId: string): Promise<Set<string>> {
    const l = await pb.collection('ausbildungen_termine_user').getFullList<{ teilnehmer_id: string }>({
      filter: pb.filter('termin_id = {:id}', { id: terminId }), fields: 'id,teilnehmer_id', requestKey: null,
    })
    return new Set(l.map(x => x.teilnehmer_id))
  }

  async function addTeilnehmerToTermin(terminId: string, teilnehmerId: string) {
    if (!teilnehmerId || laeuft === 'zuweisen') return
    setLaeuft('zuweisen')
    try {
      if ((await eingetrageneAmTermin(terminId)).has(teilnehmerId)) {
        showMessage(`${nameVon(teilnehmerId)} ist schon eingetragen`, 'success')
      } else {
        const rec = await pb.collection('ausbildungen_termine_user').create<TerminTeilnehmer>(teilnahmeDaten(terminId, teilnehmerId), { requestKey: null })
        setTerminTeilnehmer(prev => [...prev, rec])
        showMessage(`${nameVon(teilnehmerId)} hinzugefügt`, 'success')
      }
    } catch(e) {
      showMessage('Nicht hinzugefügt: ' + pbFehlerText(e), 'error')
    } finally {
      setLaeuft(null)
      await loadTerminTeilnehmer().catch(() => { /* Anzeige bleibt beim letzten Stand */ })
    }
  }

  /**
   * „Alle hinzufügen“: alle aktiven Teilnehmer-Konten, die noch fehlen (wie bisher; Mitglieder einzeln, damit
   * nicht die ganze Organisation eingetragen wird). Vorher frisch prüfen, wer schon eingetragen ist; der Knopf ist
   * während des Laufs gesperrt (Durchsicht: nach Teilfehler oder Doppeltipp entstanden Doppelte).
   */
  async function addAlleTeilnehmerToTermin(terminId: string) {
    if (laeuft === 'zuweisen') return
    if (nichtGeladen('Teilnahmen', 'Personen')) { showMessage('Erst neu laden: Die Liste der Eingetragenen fehlt.', 'error'); return }
    setLaeuft('zuweisen')
    let neu = 0
    try {
      const schon = await eingetrageneAmTermin(terminId)
      const fehlende = waehlbarFuer(schon).filter(p => p.art === 'teilnehmer')
      if (fehlende.length === 0) { showMessage('Alle sind schon eingetragen', 'success'); return }
      for (const p of fehlende) {
        await pb.collection('ausbildungen_termine_user').create(teilnahmeDaten(terminId, p.id), { requestKey: null })
        neu++
      }
      showMessage(`${neu} hinzugefügt`, 'success')
    } catch(e) {
      showMessage(`${neu ? `${neu} hinzugefügt, dann ` : ''}abgebrochen: ` + pbFehlerText(e), 'error')
    } finally {
      setLaeuft(null)
      await loadTerminTeilnehmer().catch(() => { /* Anzeige bleibt beim letzten Stand */ })
    }
  }

  async function removeTeilnehmerFromTermin(terminTeilnehmerId: string, name?: string) {
    if (!confirm(`${name ? `„${name}“` : 'Diese Person'} wirklich vom Termin entfernen? Zu- oder Absage und Anwesenheit gehen dabei verloren.`)) return
    try {
      await pb.collection('ausbildungen_termine_user').delete(terminTeilnehmerId, { requestKey: null })
      setTerminTeilnehmer(prev => prev.filter(tt => tt.id !== terminTeilnehmerId))
      showMessage('Vom Termin entfernt', 'success')
    } catch(e) {
      showMessage('Nicht entfernt: ' + pbFehlerText(e), 'error')
    }
  }

  // DOKUMENT FUNCTIONS
  /** Fenster „Dokument hochladen“ öffnen oder schließen: immer mit leerem Formular (Durchsicht F7) */
  function uploadFensterOeffnen(offen: boolean) {
    setUploadFile(null)
    setUploadBeschreibung('')
    setUploadTyp('teilnehmer')
    setUploadFeldKey(k => k + 1)
    setShowUploadDokumentModal(offen)
  }

  async function uploadDokument() {
    if (!selectedTermin || !uploadFile) {
      showMessage('Bitte eine Datei auswählen.', 'error')
      return
    }
    if (laeuft === 'dokument') return
    setLaeuft('dokument')
    try {
      const formData = new FormData()
      formData.append('termin_id', selectedTermin.id)
      formData.append('name', uploadFile.name)
      formData.append('typ', uploadTyp)
      formData.append('datei', uploadFile)
      formData.append('beschreibung', uploadBeschreibung)
      formData.append('organization_id', user?.organization_id || '')

      const rec = await pb.collection('ausbildungen_dokumente').create<Dokument>(formData, { requestKey: null })
      setDokumente(prev => [rec, ...prev])
      showMessage('Dokument hochgeladen', 'success')
      uploadFensterOeffnen(false)
    } catch(e) {
      showMessage('Nicht hochgeladen: ' + pbFehlerText(e), 'error')
    } finally { setLaeuft(null) }
  }

  async function deleteDokument(id: string, name: string) {
    if (!confirm(`Dokument "${name}" wirklich löschen?`)) return
    try {
      await pb.collection('ausbildungen_dokumente').delete(id, { requestKey: null })
      setDokumente(prev => prev.filter(d => d.id !== id))
      showMessage('Dokument gelöscht', 'success')
    } catch(e) {
      showMessage('Nicht gelöscht: ' + pbFehlerText(e), 'error')
    }
  }


  // MODUL FUNCTIONS
  /** Entwurf im Fragen-Editor leeren (sonst landete er beim nächsten Modul in dessen Quiz, Durchsicht F18) */
  function quizEntwurfLeeren() {
    setEditingQuizBlock(null)
    setNewQuizFrage('')
    setNewQuizAntworten(['', '', '', ''])
    setNewQuizRichtige(0)
  }

  function openAddModul() {
    quizEntwurfLeeren()
    setModulForm({
      name: '',
      beschreibung: '',
      inhalte: [],
      dauer_minuten: 60,
      min_pass_percent: 80
    })
    setShowAddModulModal(true)
  }

  /** Blöcke nach ihrer Reihenfolge, wie die Lernbar sie abspielt */
  function bloeckeGeordnet(inhalte: ModulInhalt[] | null | undefined): ModulInhalt[] {
    const l = Array.isArray(inhalte) ? inhalte : jsonLesen<ModulInhalt[]>(inhalte, [])
    return l.map((b, i) => ({ b, i })).sort((x, y) => (Number(x.b.reihenfolge) - Number(y.b.reihenfolge)) || (x.i - y.i)).map(x => x.b)
  }

  async function saveModul() {
    if (!modulForm.name.trim()) {
      showMessage('Bitte einen Namen eingeben.', 'error')
      return
    }
    if (laeuft === 'modul') return
    setLaeuft('modul')
    try {
      const data = {
        ...modulForm,
        name: modulForm.name.trim(),
        // Reihenfolge = Platz in der Liste (Durchsicht F5: Verwaltung und Lernbar zeigten eine andere Reihenfolge)
        inhalte: modulForm.inhalte.map((b, i) => ({ ...b, reihenfolge: i })),
        organization_id: user?.organization_id
      }
      if (modulForm.id) {
        const rec = await pb.collection('ausbildungen_module').update<Modul>(modulForm.id, data, { requestKey: null })
        setModule(prev => prev.map(m => m.id === rec.id ? rec : m))
        setSelectedModul(prev => prev && prev.id === rec.id ? rec : prev)
        showMessage('Modul aktualisiert', 'success')
      } else {
        const rec = await pb.collection('ausbildungen_module').create<Modul>(data, { requestKey: null })
        setModule(prev => [...prev, rec])
        showMessage('Modul erstellt', 'success')
      }
      quizEntwurfLeeren()
      setShowAddModulModal(false)
    } catch(e) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
    } finally { setLaeuft(null) }
  }

  function openEditModul(m: Modul) {
    quizEntwurfLeeren()
    setModulForm({
      id: m.id,
      name: m.name,
      beschreibung: m.beschreibung,
      inhalte: bloeckeGeordnet(m.inhalte),
      dauer_minuten: m.dauer_minuten,
      min_pass_percent: m.min_pass_percent ?? 80
    })
    setShowAddModulModal(true)
  }

  async function deleteModul(id: string, name: string) {
    if (!confirm(`Modul "${name}" wirklich löschen?`)) return
    try {
      await pb.collection('ausbildungen_module').delete(id, { requestKey: null })
      setModule(prev => prev.filter(m => m.id !== id))
      showMessage('Modul gelöscht', 'success')
    } catch(e) {
      showMessage('Nicht gelöscht: ' + pbFehlerText(e), 'error')
    }
  }

  function openModulDetail(m: Modul) {
    setSelectedModul(m)
    setSelectedModulTab('inhalt')
    setAddModulTeilnehmerId('')
    setShowModulDetailModal(true)
  }

  function fortschrittDaten(modulId: string, teilnehmerId: string) {
    return { modul_id: modulId, teilnehmer_id: teilnehmerId, fortschritt_prozent: 0, notizen: '', organization_id: user?.organization_id }
  }

  /** Wem ist das Modul schon zugewiesen? Frisch vom Server, damit nichts doppelt entsteht */
  async function zugewieseneImModul(modulId: string): Promise<Set<string>> {
    const l = await pb.collection('ausbildungen_module_progress').getFullList<{ teilnehmer_id: string }>({
      filter: pb.filter('modul_id = {:id}', { id: modulId }), fields: 'id,teilnehmer_id', requestKey: null,
    })
    return new Set(l.map(x => x.teilnehmer_id))
  }

  async function assignTeilnehmerToModul(modulId: string, teilnehmerId: string) {
    if (!teilnehmerId || laeuft === 'modul-zuweisen') return
    setLaeuft('modul-zuweisen')
    try {
      if ((await zugewieseneImModul(modulId)).has(teilnehmerId)) { showMessage('Schon zugewiesen', 'success'); return }
      const rec = await pb.collection('ausbildungen_module_progress').create<ModulProgress>(fortschrittDaten(modulId, teilnehmerId), { requestKey: null })
      setModulProgress(prev => [...prev, rec])
      showMessage(`${nameVon(teilnehmerId)} hinzugefügt`, 'success')
    } catch(e) {
      showMessage('Nicht hinzugefügt: ' + pbFehlerText(e), 'error')
    } finally { setLaeuft(null) }
  }

  async function assignAllTeilnehmerToModul(modulId: string) {
    if (laeuft === 'modul-zuweisen') return
    if (nichtGeladen('Lernfortschritte', 'Personen')) { showMessage('Erst neu laden: Die Liste der Zugewiesenen fehlt.', 'error'); return }
    setLaeuft('modul-zuweisen')
    let neu = 0
    try {
      const schon = await zugewieseneImModul(modulId)
      // Wie beim Termin: alle aktiven Teilnehmer-Konten, Mitglieder einzeln
      const fehlende = waehlbarFuer(schon).filter(p => p.art === 'teilnehmer')
      if (fehlende.length === 0) { showMessage('Alle sind schon zugewiesen', 'success'); return }
      for (const p of fehlende) {
        await pb.collection('ausbildungen_module_progress').create(fortschrittDaten(modulId, p.id), { requestKey: null })
        neu++
      }
      showMessage(`${neu} hinzugefügt`, 'success')
    } catch(e) {
      showMessage(`${neu ? `${neu} hinzugefügt, dann ` : ''}abgebrochen: ` + pbFehlerText(e), 'error')
    } finally {
      setLaeuft(null)
      await loadModulProgress().catch(() => { /* Anzeige bleibt beim letzten Stand */ })
    }
  }

  async function removeModulTeilnehmer(p: ModulProgress) {
    const name = nameVon(p.teilnehmer_id)
    if (!confirm(`„${name}“ aus dem Modul entfernen? Der Lernfortschritt${p.abgeschlossen_am ? ' und der Abschluss' : ''} gehen dabei verloren.`)) return
    try {
      await pb.collection('ausbildungen_module_progress').delete(p.id, { requestKey: null })
      setModulProgress(prev => prev.filter(x => x.id !== p.id))
    } catch(e) {
      showMessage('Nicht entfernt: ' + pbFehlerText(e), 'error')
    }
  }

  async function toggleModulAbgeschlossen(progressId: string, currentlyDone: boolean) {
    try {
      const rec = await pb.collection('ausbildungen_module_progress').update<ModulProgress>(progressId, {
        abgeschlossen_am: currentlyDone ? null : new Date().toISOString(),
        fortschritt_prozent: currentlyDone ? 0 : 100
      }, { requestKey: null })
      setModulProgress(prev => prev.map(p => p.id === rec.id ? rec : p))
    } catch(e) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
    }
  }

  function addInhaltBlock(typ: 'text' | 'quiz') {
    setModulForm(prev => ({
      ...prev,
      inhalte: [...prev.inhalte, {
        typ,
        titel: '',
        inhalt: typ === 'quiz' ? JSON.stringify({ fragen: [] }) : '',
        reihenfolge: prev.inhalte.length
      }]
    }))
  }

  function removeInhaltBlock(idx: number) {
    setModulForm(prev => ({ ...prev, inhalte: prev.inhalte.filter((_, i) => i !== idx) }))
  }

  function updateInhaltBlock(idx: number, field: 'titel' | 'inhalt', value: string) {
    setModulForm(prev => {
      const inhalte = [...prev.inhalte]
      inhalte[idx] = { ...inhalte[idx], [field]: value }
      return { ...prev, inhalte }
    })
  }

  /**
   * Fragen eines Quiz-Blocks, gelesen wie in der Lernbar (quiz.ts): leere Antworten fallen weg, die Markierung
   * wandert mit; zeigt sie auf keine ausgefüllte Antwort, ist keine markiert (-1), und das sieht man hier.
   */
  function parseQuizInhalt(raw: any): { fragen: QuizFrage[] } {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      if (parsed && Array.isArray(parsed.fragen)) {
        return { fragen: parsed.fragen.map((f: unknown) => { const q = quizLesen(f); return { frage: q.frage, antworten: q.antworten, richtige: q.richtige ?? -1 } }) }
      }
    } catch {}
    return { fragen: [] }
  }

  /** Quizfrage aus den Feldern übernehmen (quiz.ts): die markierte Antwort verrutscht nicht, wenn ein Feld leer bleibt */
  function addQuizFrage(inhaltIdx: number) {
    const q = quizAusFeldern(newQuizFrage, newQuizAntworten, newQuizRichtige)
    if (q.ok === false) { showMessage(q.text, 'error'); return }
    setModulForm(prev => {
      const inhalte = [...prev.inhalte]
      const block = inhalte[inhaltIdx]
      const quizData = parseQuizInhalt(block.inhalt)
      quizData.fragen = [...quizData.fragen, { frage: q.frage, antworten: q.antworten, richtige: q.richtige }]
      inhalte[inhaltIdx] = { ...block, inhalt: JSON.stringify(quizData) }
      return { ...prev, inhalte }
    })
    quizEntwurfLeeren()
  }

  function removeQuizFrage(inhaltIdx: number, frageIdx: number) {
    setModulForm(prev => {
      const inhalte = [...prev.inhalte]
      const block = inhalte[inhaltIdx]
      const quizData = parseQuizInhalt(block.inhalt)
      quizData.fragen = quizData.fragen.filter((_, i) => i !== frageIdx)
      inhalte[inhaltIdx] = { ...block, inhalt: JSON.stringify(quizData) }
      return { ...prev, inhalte }
    })
  }

  async function assignModulToTermin(modulId: string, terminId: string, pflicht: boolean, frist: string) {
    try {
      const rec = await pb.collection('ausbildungen_module_termine').create<ModulTermin>({
        modul_id: modulId,
        termin_id: terminId,
        pflicht: pflicht,
        frist_datum: frist,
        organization_id: user?.organization_id
      }, { requestKey: null })
      setModulTermine(prev => [rec, ...prev])
      showMessage('Modul zugewiesen', 'success')
    } catch(e) {
      showMessage('Nicht zugewiesen: ' + pbFehlerText(e), 'error')
    }
  }

  async function removeModulVomTermin(mt: ModulTermin, name: string) {
    if (!confirm(`„${name}“ vom Termin entfernen?`)) return
    try {
      await pb.collection('ausbildungen_module_termine').delete(mt.id, { requestKey: null })
      setModulTermine(prev => prev.filter(x => x.id !== mt.id))
      showMessage('Modul vom Termin entfernt', 'success')
    } catch (e) {
      showMessage('Nicht entfernt: ' + pbFehlerText(e), 'error')
    }
  }

  // KONZEPT FUNCTIONS
  /** Eingabefelder für Lernziele, Handlungen, Können und Links leeren (Durchsicht F10) */
  function konzeptEingabenLeeren() {
    setNewLernziel(''); setNewHandlung(''); setNewKoennen(''); setNewLinkTitel(''); setNewLinkUrl('')
  }

  function openAddKonzept() {
    konzeptEingabenLeeren()
    setKonzeptForm({
      name: '',
      beschreibung: '',
      lernziele: [],
      handlungen: [],
      koennen: [],
      wissensanhang_links: [],
      verknuepfte_module: [],
      verknuepfte_termine: []
    })
    setShowAddKonzeptModal(true)
  }

  function openEditKonzept(konzept: Ausbildungskonzept) {
    konzeptEingabenLeeren()
    setKonzeptForm({
      id: konzept.id,
      name: konzept.name,
      beschreibung: konzept.beschreibung,
      lernziele: konzept.lernziele || [],
      handlungen: konzept.handlungen || [],
      koennen: konzept.koennen || [],
      wissensanhang_links: konzept.wissensanhang_links || [],
      verknuepfte_module: konzept.verknuepfte_module || [],
      verknuepfte_termine: konzept.verknuepfte_termine || []
    })
    setShowAddKonzeptModal(true)
  }

  async function saveKonzept() {
    if (!konzeptForm.name.trim()) {
      showMessage('Bitte einen Namen eingeben.', 'error')
      return
    }
    // Noch nicht mit „+“ übernommene Eingaben mitnehmen, statt sie still zu verlieren
    const mit = (liste: string[], neu: string) => neu.trim() ? [...liste, neu.trim()] : liste
    let links = konzeptForm.wissensanhang_links
    if (newLinkTitel.trim() || newLinkUrl.trim()) {
      const url = sichereAdresse(newLinkUrl)
      if (!newLinkTitel.trim() || !url) { showMessage('Der Link im Wissensanhang ist unvollständig oder keine gültige Adresse (nur http/https).', 'error'); return }
      links = [...links, { titel: newLinkTitel.trim(), url }]
    }
    if (laeuft === 'konzept') return
    setLaeuft('konzept')
    try {
      const data = {
        ...konzeptForm,
        name: konzeptForm.name.trim(),
        lernziele: mit(konzeptForm.lernziele, newLernziel),
        handlungen: mit(konzeptForm.handlungen, newHandlung),
        koennen: mit(konzeptForm.koennen, newKoennen),
        wissensanhang_links: links,
        organization_id: user?.organization_id
      }
      if (konzeptForm.id) {
        const rec = await pb.collection('ausbildungen_konzepte').update<Ausbildungskonzept>(konzeptForm.id, data, { requestKey: null })
        setKonzepte(prev => prev.map(k => k.id === rec.id ? rec : k))
        setSelectedKonzept(prev => prev && prev.id === rec.id ? rec : prev)
        showMessage('Konzept aktualisiert', 'success')
      } else {
        const rec = await pb.collection('ausbildungen_konzepte').create<Ausbildungskonzept>(data, { requestKey: null })
        setKonzepte(prev => [rec, ...prev])
        showMessage('Konzept erstellt', 'success')
      }
      konzeptEingabenLeeren()
      setShowAddKonzeptModal(false)
    } catch(e) {
      showMessage('Nicht gespeichert: ' + pbFehlerText(e), 'error')
    } finally { setLaeuft(null) }
  }

  async function deleteKonzept(id: string, name: string) {
    if (!confirm(`Konzept "${name}" wirklich löschen?`)) return
    try {
      await pb.collection('ausbildungen_konzepte').delete(id, { requestKey: null })
      setKonzepte(prev => prev.filter(k => k.id !== id))
      showMessage('Konzept gelöscht', 'success')
    } catch(e) {
      showMessage('Nicht gelöscht: ' + pbFehlerText(e), 'error')
    }
  }

  function viewKonzeptDetail(konzept: Ausbildungskonzept) {
    setSelectedKonzept(konzept)
    setShowKonzeptDetailModal(true)
  }

  function addKonzeptItem(field: 'lernziele' | 'handlungen' | 'koennen') {
    let value = ''
    if (field === 'lernziele') value = newLernziel
    if (field === 'handlungen') value = newHandlung
    if (field === 'koennen') value = newKoennen
    
    if (!value.trim()) return
    
    setKonzeptForm({
      ...konzeptForm,
      [field]: [...konzeptForm[field], value.trim()]
    })
    
    if (field === 'lernziele') setNewLernziel('')
    if (field === 'handlungen') setNewHandlung('')
    if (field === 'koennen') setNewKoennen('')
  }

  function removeKonzeptItem(field: 'lernziele' | 'handlungen' | 'koennen', index: number) {
    const updated = konzeptForm[field].filter((_, i) => i !== index)
    setKonzeptForm({ ...konzeptForm, [field]: updated })
  }

  /** Link für den Wissensanhang: nur http(s), fehlendes Schema wird https:// (html.ts, sichereAdresse) */
  function addWissensLink() {
    if (!newLinkTitel.trim() || !newLinkUrl.trim()) return
    const url = sichereAdresse(newLinkUrl)
    if (!url) { showMessage('Keine gültige Adresse. Erlaubt sind Links mit http:// oder https://.', 'error'); return }
    setKonzeptForm({
      ...konzeptForm,
      wissensanhang_links: [...konzeptForm.wissensanhang_links, {titel: newLinkTitel.trim(), url}]
    })
    setNewLinkTitel('')
    setNewLinkUrl('')
  }

  function removeWissensLink(index: number) {
    const updated = konzeptForm.wissensanhang_links.filter((_, i) => i !== index)
    setKonzeptForm({ ...konzeptForm, wissensanhang_links: updated })
  }


  // HELPER FUNCTIONS
  /** Eingetragene oder zugeordnete Personen am Termin (für „x / max TN“), aus rueckmeldung.ts */
  function getTerminTeilnehmerCount(terminId: string): number {
    return rueckmeldungen.get(terminId)?.zaehler.personen ?? 0
  }

  /** „x / max TN“; ohne Grenze (0) nur die Zahl */
  function tnText(terminId: string, max: number): string {
    const n = getTerminTeilnehmerCount(terminId)
    return max > 0 ? `${n} / ${max}` : String(n)
  }

  function getTeilnehmerName(teilnehmerId: string): string {
    return nameVon(teilnehmerId)
  }

  function getTerminDokumenteCount(terminId: string): number {
    return dokumente.filter(d => d.termin_id === terminId).length
  }

  function getTerminModuleCount(terminId: string): number {
    return modulTermine.filter(mt => mt.termin_id === terminId).length
  }

  // Jahresplan (Owner, 03.12.2026, Entscheidung 2; quote.ts): gezählt werden nur begonnene, nicht abgesagte
  // Termine, zu denen die Person eingetragen ist; krank und entschuldigt fallen heraus, nur „fehlend“ senkt die Quote
  const aktuellesJahr = new Date().getFullYear()
  const jahr = jahresQuote({ termine, eintraege: terminTeilnehmer, links: einladungen, nameVon, jetzt: Date.now(), jahr: aktuellesJahr, rueckmeldungen })
  const jahresTermine = jahr.termine as Termin[]


  const anwesenheitsfarben: {[k: string]: {bg: string, label: string, color: string}} = {
    da:           {bg: 'var(--lbf-ok-grund-2)', label: 'Da', color: 'var(--lbf-ok-text)'},
    krank:        {bg: 'var(--lbf-warn-grund-4)', label: 'Kr', color: 'var(--lbf-warn-text)'},
    entschuldigt: {bg: 'var(--lbf-info-grund-2)', label: 'En', color: 'var(--lbf-info-text-2)'},
    fehlend:      {bg: 'var(--lbf-fehler-grund-2)', label: 'Fe', color: 'var(--lbf-fehler-text)'},
  }

  // LBF helpers
  const addBtnStyle: React.CSSProperties = {
    width: 32, height: 32, borderRadius: 8, border: 'none',
    background: 'rgba(var(--lbf-rot-rgb),0.07)', color: 'var(--lbf-akzent)', fontSize: 20,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0
  }

  function terminStatusColor(status: string): string {
    if (status === 'geplant') return 'var(--lbf-akzent)'
    if (status === 'laufend') return '#d97706'
    if (status === 'abgeschlossen') return '#16a34a'
    if (status === 'abgesagt') return 'rgba(var(--lbf-grau-rgb),0.4)'
    return 'var(--lbf-akzent)'
  }

  function terminStatusGrund(status: string): string {
    if (status === 'laufend' || status === 'abgeschlossen' || status === 'abgesagt') return terminStatusColor(status)
    return 'var(--lbf-akzent-grund)'
  }

  function terminStatusBg(status: string): string {
    if (status === 'geplant') return 'rgba(var(--lbf-rot-rgb),0.07)'
    if (status === 'laufend') return 'rgba(217,119,6,0.12)'
    if (status === 'abgeschlossen') return 'rgba(22,163,74,0.1)'
    if (status === 'abgesagt') return 'rgba(var(--lbf-grau-rgb),0.1)'
    return 'rgba(var(--lbf-rot-rgb),0.07)'
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--warm-bg)', fontFamily: "'Atkinson Hyperlegible', -apple-system, sans-serif" }}>

      {/* ── MASTHEAD HEADER ── */}
      <div style={{ background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', position: 'sticky', top: 0, zIndex: 100, paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'max(20px, env(safe-area-inset-left))', paddingRight: 'max(20px, env(safe-area-inset-right))' }}>
        <div style={{ height: 60, display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/hub" aria-label="Zurück zur Übersicht" style={{ display: 'flex', color: 'var(--lbf-akzent)', textDecoration: 'none', flexShrink: 0 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          </Link>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: '-0.01em', color: 'var(--lbf-text)' }}>Ausbildungen</div>
            <div style={{ fontStyle: 'italic', fontSize: 11, color: 'var(--warm-gray)', marginTop: 1 }}>{user?.organization_name || 'Responda'}</div>
          </div>
          {viewMode === 'termine' && (
            <button onClick={openAddTermin} style={addBtnStyle} title="Termin hinzufügen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
          )}
          {viewMode === 'teilnehmer' && (
            <button onClick={openAddTeilnehmer} style={addBtnStyle} title="Teilnehmer hinzufügen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
          )}
          {viewMode === 'module' && (
            <button onClick={openAddModul} style={addBtnStyle} title="Modul hinzufügen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
          )}
          {viewMode === 'konzepte' && (
            <button onClick={openAddKonzept} style={addBtnStyle} title="Konzept hinzufügen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
          )}
          {viewMode === 'lernfeed' && (
            <button onClick={() => { setBookPages([{ id: Math.random().toString(36).slice(2,9), blocks: [] }]); setBookPageIdx(0); setBookDir(1); setShowBlockPicker(false); setBeitragForm({ titel: '', tags: '', gepinnt: false, color: '#600812', pattern: null, coverBlockId: null }); setEditingBeitragId(null); setShowBeitragModal(true) }} style={addBtnStyle} title="Beitrag erstellen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
          )}
          {viewMode === 'praesentationen' && (
            <button onClick={openNewPraesentation} style={addBtnStyle} title="Neue Präsentation">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
          )}
        </div>
      </div>

      {/* ── VIEW NAVIGATION BAR ── */}
      <div style={{ background: 'var(--lbf-card)', borderBottom: '0.5px solid rgba(var(--lbf-rot-rgb),0.1)', position: 'sticky', top: 'calc(env(safe-area-inset-top) + 60px)', zIndex: 99, overflowX: 'auto', WebkitOverflowScrolling: 'touch' as any }}>
        <div style={{ display: 'flex', paddingLeft: 'max(8px, env(safe-area-inset-left))', paddingRight: 'max(8px, env(safe-area-inset-right))', minWidth: 'max-content' }}>
          {([
            { key: 'termine' as const, label: 'Termine', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>, count: undefined },
            { key: 'teilnehmer' as const, label: 'Teilnehmer', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0-3-3.85"/></svg>, count: undefined },
            { key: 'module' as const, label: 'Module', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>, count: undefined },
            { key: 'konzepte' as const, label: 'Konzepte', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>, count: undefined },
            { key: 'jahresuebersicht' as const, label: 'Jahresplan', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>, count: undefined },
            { key: 'archiv' as const, label: 'Archiv', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="21,8 21,21 3,21 3,8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>, count: archivTermine.length },
            { key: 'lernfeed' as const, label: 'Lernfeed', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1" fill="currentColor" stroke="none"/></svg>, count: undefined },
            { key: 'praesentationen' as const, label: 'Folien', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>, count: undefined },
          ]).map(tab => (
            <button
              key={tab.key}
              onClick={() => {
                setViewMode(tab.key)
                if (tab.key === 'lernfeed') loadBeitraege()
                if (tab.key === 'praesentationen') loadPraesentationen()
              }}
              className="ausb-nav-btn"
              style={{
                color: viewMode === tab.key ? 'var(--lbf-akzent)' : 'var(--warm-gray)',
                borderBottomWidth: 2,
                borderBottomStyle: 'solid',
                borderBottomColor: viewMode === tab.key ? 'var(--lbf-akzent)' : 'transparent',
                background: 'none', border: 'none', borderBottom: viewMode === tab.key ? '2px solid var(--lbf-akzent)' : '2px solid transparent',
                padding: '6px 12px 0', height: 50, cursor: 'pointer', whiteSpace: 'nowrap',
                fontFamily: 'inherit', position: 'relative',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
              }}
            >
              {tab.icon}
              <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{tab.label}</span>
              {tab.count != null && tab.count > 0 && (
                <span style={{ position: 'absolute', top: 4, right: 6, background: 'var(--lbf-akzent-grund)', color: '#fff', borderRadius: 8, padding: '1px 4px', fontSize: 9, fontWeight: 700 }}>
                  {tab.count > 9 ? '9+' : tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── TOAST ── Fehler bleiben stehen, bis man sie schließt; lange Meldungen brechen um */}
      {message && (
        <div role={message.type === 'error' ? 'alert' : 'status'} style={{
          position: 'fixed', bottom: 'calc(env(safe-area-inset-bottom) + 24px)', left: '50%', transform: 'translateX(-50%)',
          width: 'max-content', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box',
          padding: '12px 14px 12px 20px', borderRadius: 12, fontWeight: 600, fontSize: 14, lineHeight: 1.4,
          boxShadow: '0 4px 20px rgba(0,0,0,0.12)', whiteSpace: 'normal', zIndex: 9999,
          display: 'flex', alignItems: 'flex-start', gap: 10,
          ...(message.type === 'success'
            ? { background: 'var(--lbf-ok-grund)', border: '1px solid #bbf7d0', color: 'var(--lbf-ok-text)' }
            : { background: 'var(--lbf-fehler-grund-3)', border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', color: 'var(--lbf-akzent)' })
        }}>
          <span style={{ flex: 1 }}>{message.text}</span>
          <button onClick={() => setMessage(null)} aria-label="Meldung schließen"
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, lineHeight: 0, flexShrink: 0, marginTop: 2 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      )}

      {/* ── LADEFEHLER ── nie „keine Daten“ zeigen, wenn das Laden scheiterte */}
      {ladeFehler && !loading && (
        <div role="alert" style={{ maxWidth: 900, margin: '12px auto 0', padding: '0 max(16px, env(safe-area-inset-left))' }}>
          <div style={{ background: 'var(--lbf-fehler-grund-3)', border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', color: 'var(--lbf-akzent)', borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5 }}>
            <b>Nicht alles geladen:</b> {ladeFehler.teile.join(', ')}. {ladeFehler.grund}{' '}
            <button onClick={() => loadData()} style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>Erneut laden</button>
          </div>
        </div>
      )}

      {(viewMode === 'termine' || viewMode === 'teilnehmer' || viewMode === 'module' || viewMode === 'konzepte') && (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px max(16px, env(safe-area-inset-left)) calc(env(safe-area-inset-bottom) + 40px)' }}>


        {/* TERMINE VIEW */}
        {viewMode === 'termine' && (
          loading ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Lade Termine...</div>
          ) : nichtGeladen('Termine') ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Termine nicht geladen.</div>
          ) : filteredTermine.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--lbf-text)', fontStyle: 'normal' }}>Keine Termine</div>
              <div>Erstelle deinen ersten Ausbildungstermin</div>
            </div>
          ) : (() => {
            // Chronologische Agenda statt Kachel-Raster: nach Monat gruppiert
            const sortedTermine = [...filteredTermine].sort((a, b) => parseDate(a.start_datetime).getTime() - parseDate(b.start_datetime).getTime())
            const monthGroups: { key: string; label: string; items: Termin[] }[] = []
            sortedTermine.forEach(termin => {
              const gd = parseDate(termin.start_datetime)
              const key = isNaN(gd.getTime()) ? 'ohne' : `${gd.getFullYear()}-${gd.getMonth()}`
              const label = isNaN(gd.getTime()) ? 'Ohne Datum' : gd.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }).toUpperCase()
              let grp = monthGroups.find(x => x.key === key)
              if (!grp) { grp = { key, label, items: [] }; monthGroups.push(grp) }
              grp.items.push(termin)
            })
            const now = Date.now()
            const nextTerminId = sortedTermine.find(termin => {
              const td = parseDate(termin.start_datetime).getTime()
              return !isNaN(td) && td >= now && termin.status !== 'abgesagt'
            })?.id
            const renderTerminCard = (termin: Termin) => {
                const teilnehmerCount = getTerminTeilnehmerCount(termin.id)
                const dokumenteCount = getTerminDokumenteCount(termin.id)
                const moduleCount = getTerminModuleCount(termin.id)
                const d = parseDate(termin.start_datetime)
                const weekday = isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { weekday: 'short' }).toUpperCase()
                const dayNum = isNaN(d.getTime()) ? '–' : d.getDate()
                const month = isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { month: 'short' }).toUpperCase()
                const statusColor = terminStatusColor(termin.status)
                const statusBg = terminStatusBg(termin.status)
                const statusLabel = termin.status === 'geplant' ? 'Geplant' : termin.status === 'laufend' ? 'Laufend' : termin.status === 'abgeschlossen' ? 'Abgeschlossen' : 'Abgesagt'
                const isNext = termin.id === nextTerminId
                const fillRatio = termin.max_teilnehmer > 0 ? teilnehmerCount / termin.max_teilnehmer : 0
                const tnColor = fillRatio >= 1 ? '#16a34a' : fillRatio >= 0.5 ? '#d97706' : 'var(--warm-gray)'
                const circleColor = termin.status === 'abgesagt' ? 'var(--lbf-grau-grund)' : terminStatusGrund(termin.status)
                return (
                  <div
                    key={termin.id}
                    onClick={() => openTerminDetailPage(termin)}
                    style={{ background: 'var(--lbf-card)', borderRadius: 12, boxShadow: 'var(--lbf-shadow)', borderLeft: `3px solid ${statusColor}`, cursor: 'pointer', position: 'relative', overflow: 'hidden' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'stretch', padding: '12px 14px 10px' }}>
                      {/* Left date column */}
                      <div style={{ minWidth: 52, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', marginRight: 12, gap: 4 }}>
                        <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warm-gray)' }}>{weekday}</div>
                        <div style={{ width: 38, height: 38, borderRadius: '50%', background: circleColor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontStyle: 'italic', fontWeight: 800, fontSize: 16, color: '#fde8d8', flexShrink: 0 }}>{dayNum}</div>
                        <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warm-gray)' }}>{month}</div>
                      </div>
                      {/* Right content */}
                      <div style={{ flex: 1, minWidth: 0, paddingRight: 28 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4, gap: 8 }}>
                          <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 15, color: 'var(--lbf-text)', lineHeight: 1.3 }}>{termin.name}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                            {isNext && (
                              <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#fde8d8', background: 'var(--lbf-akzent-grund)', padding: '2px 8px', borderRadius: 99 }}>Nächster</span>
                            )}
                            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: statusColor, background: statusBg, padding: '2px 8px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              {termin.status === 'laufend' && <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, animation: 'pulseDot 1.4s ease-in-out infinite' }} />}
                              {statusLabel}
                            </span>
                          </div>
                        </div>
                        {termin.location && <div style={{ fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)' }}>{termin.location}</div>}
                        {termin.dozent && <div style={{ fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)' }}>{termin.dozent}</div>}
                      </div>
                    </div>
                    {/* Bottom stats strip */}
                    <div style={{ borderTop: '0.5px solid rgba(138,122,104,0.15)', background: 'rgba(138,122,104,0.06)', padding: '8px 14px', display: 'flex', gap: 14, fontSize: 12, fontWeight: 600 }}>
                      <span style={{ color: tnColor }}>{tnText(termin.id, termin.max_teilnehmer)} TN</span>
                      {dokumenteCount > 0 && <span style={{ color: 'var(--warm-gray)' }}>{dokumenteCount} Dok.</span>}
                      {moduleCount > 0 && <span style={{ color: 'var(--warm-gray)' }}>{moduleCount} Mod.</span>}
                    </div>
                    {/* 3-dot menu */}
                    <button
                      style={{ position: 'absolute', top: 14, right: 10, background: 'var(--lbf-card)', border: '0.5px solid var(--lbf-border)', borderRadius: 8, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--warm-gray)' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        const menuId = `menu-${termin.id}`
                        const menu = document.getElementById(menuId)
                        document.querySelectorAll('.card-menu-dropdown').forEach(m => { if (m.id !== menuId) m.classList.remove('show') })
                        menu?.classList.toggle('show')
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></svg>
                    </button>
                    <div id={`menu-${termin.id}`} className="card-menu-dropdown" style={{ top: 46, right: 10 }}>
                      <button className="menu-item" onClick={(e) => { e.stopPropagation(); openEditTermin(termin) }}>Bearbeiten</button>
                      <button className="menu-item danger" onClick={(e) => { e.stopPropagation(); deleteTermin(termin.id, termin.name) }}>Löschen</button>
                    </div>
                  </div>
                )
            }
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                {monthGroups.map(group => (
                  <div key={group.key}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>{group.label}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {group.items.map(renderTerminCard)}
                    </div>
                  </div>
                ))}
              </div>
            )
          })()
        )}

        {/* TEILNEHMER VIEW */}
        {viewMode === 'teilnehmer' && (
          loading ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Lade Teilnehmer...</div>
          ) : nichtGeladen('Personen') ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Teilnehmer nicht geladen.</div>
          ) : filteredTeilnehmer.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--lbf-text)', fontStyle: 'normal' }}>Keine Teilnehmer</div>
              <div>Füge Teilnehmer hinzu oder weise sie einem Termin zu</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
              {filteredTeilnehmer.map(t => (
                <div
                  key={t.id}
                  onClick={() => viewTeilnehmerDetail(t)}
                  style={{ background: 'var(--lbf-card)', borderRadius: 12, borderLeft: '3px solid var(--lbf-akzent)', boxShadow: 'var(--lbf-shadow)', padding: '14px 14px 10px', cursor: 'pointer', position: 'relative' }}
                >
                  {/* 3-dot menu */}
                  <button
                    style={{ position: 'absolute', top: 10, right: 10, background: 'var(--lbf-card)', border: '0.5px solid var(--lbf-border)', borderRadius: 8, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--warm-gray)' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      const menuId = `menu-${t.id}`
                      const menu = document.getElementById(menuId)
                      document.querySelectorAll('.card-menu-dropdown').forEach(m => { if (m.id !== menuId) m.classList.remove('show') })
                      menu?.classList.toggle('show')
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></svg>
                  </button>
                  <div id={`menu-${t.id}`} className="card-menu-dropdown" style={{ top: 42, right: 10 }}>
                    {/* Mitglieder: Name, Kontakt und Zugang pflegt die Benutzerverwaltung; hier nur die Teilnahme (Entscheidung 1) */}
                    {t.art === 'teilnehmer' && <button className="menu-item" onClick={(e) => { e.stopPropagation(); openEditTeilnehmer(t) }}>Bearbeiten</button>}
                    {t.art === 'teilnehmer' && <button className="menu-item" disabled={laeuft === 'teilnehmer'} onClick={(e) => { e.stopPropagation(); toggleLernbarZugang(t) }}>{t.lernbar_zugang_aktiv ? 'Lernbar deaktivieren' : 'Lernbar aktivieren'}</button>}
                    <button className="menu-item danger" onClick={(e) => { e.stopPropagation(); deleteTeilnehmer(t) }}>{t.art === 'teilnehmer' ? 'Löschen' : 'Teilnahmen entfernen'}</button>
                  </div>

                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4 }}>{t.art === 'mitglied' ? 'Mitglied' : (t.ausbildung_typ || 'Teilnehmer')}</div>
                  <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)', marginBottom: 4, paddingRight: 32 }}>{t.vorname} {t.nachname}</div>
                  <div style={{ fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginBottom: 8 }}>
                    {t.email && <div>{t.email}</div>}
                    {t.telefon && <div>{t.telefon}</div>}
                  </div>

                  {t.art === 'teilnehmer' && t.lernbar_zugang_aktiv && (
                    <div style={{ marginTop: 8 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.08em', background: 'rgba(var(--lbf-rot-rgb),0.07)', borderRadius: 5, padding: '3px 8px' }}>
                        Lernbar aktiv
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {/* MODULE VIEW */}
        {viewMode === 'module' && (
          loading ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Lade Module...</div>
          ) : nichtGeladen('Module') ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Module nicht geladen.</div>
          ) : filteredModule.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--lbf-text)', fontStyle: 'normal' }}>Keine Module</div>
              <div>Erstelle dein erstes Lernmodul</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
              {filteredModule.map(m => {
                const assigned = modulProgress.filter(p => p.modul_id === m.id)
                const done = assigned.filter(p => p.abgeschlossen_am)
                return (
                  <div key={m.id} onClick={() => openModulDetail(m)} style={{ background: 'var(--lbf-card)', borderRadius: 12, borderLeft: '3px solid var(--lbf-akzent)', boxShadow: 'var(--lbf-shadow)', padding: '14px 14px 10px', cursor: 'pointer', position: 'relative' }}>
                    {/* 3-dot menu */}
                    <button
                      style={{ position: 'absolute', top: 10, right: 10, background: 'var(--lbf-card)', border: '0.5px solid var(--lbf-border)', borderRadius: 8, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--warm-gray)' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        const menuId = `menu-m-${m.id}`
                        const menu = document.getElementById(menuId)
                        document.querySelectorAll('.card-menu-dropdown').forEach(el => { if (el.id !== menuId) el.classList.remove('show') })
                        menu?.classList.toggle('show')
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></svg>
                    </button>
                    <div id={`menu-m-${m.id}`} className="card-menu-dropdown" style={{ top: 42, right: 10 }}>
                      <button className="menu-item" onClick={(e) => { e.stopPropagation(); openEditModul(m) }}>Bearbeiten</button>
                      <button className="menu-item danger" onClick={(e) => { e.stopPropagation(); deleteModul(m.id, m.name) }}>Löschen</button>
                    </div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4 }}>{m.dauer_minuten} Min.</div>
                    <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)', marginBottom: 4, paddingRight: 32 }}>{m.name}</div>
                    <div style={{ fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginBottom: 10 }}>{m.beschreibung && <div>{m.beschreibung}</div>}</div>
                    <div style={{ borderTop: '0.5px solid var(--lbf-border-light)', background: 'var(--lbf-fuss)', margin: '0 -14px', padding: '8px 14px', display: 'flex', gap: 14, fontSize: 12, color: 'var(--warm-gray)', fontWeight: 600 }}>
                      <span>{m.inhalte?.length || 0} Blöcke</span>
                      <span>{done.length}/{assigned.length} abgeschl.</span>
                    </div>
                    {assigned.length > 0 && (
                      <div style={{height: '3px', background: 'rgba(var(--lbf-rot-rgb),0.06)', borderRadius: '0 0 12px 12px', overflow: 'hidden', margin: '0 -14px'}}>
                        <div style={{height: '100%', background: '#16a34a', width: `${Math.round((done.length / assigned.length) * 100)}%`, transition: 'width 0.3s'}} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        )}

        {/* KONZEPTE VIEW */}
        {viewMode === 'konzepte' && (
          loading ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Lade Konzepte...</div>
          ) : nichtGeladen('Konzepte') ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Konzepte nicht geladen.</div>
          ) : filteredKonzepte.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--lbf-text)', fontStyle: 'normal' }}>Keine Konzepte</div>
              <div>Erstelle dein erstes Ausbildungskonzept</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
              {filteredKonzepte.map(k => (
                <div
                  key={k.id}
                  onClick={() => viewKonzeptDetail(k)}
                  style={{ background: 'var(--lbf-card)', borderRadius: 12, borderLeft: '3px solid var(--lbf-akzent)', boxShadow: 'var(--lbf-shadow)', padding: '14px 14px 10px', cursor: 'pointer', position: 'relative' }}
                >
                  {/* 3-dot menu */}
                  <button
                    style={{ position: 'absolute', top: 10, right: 10, background: 'var(--lbf-card)', border: '0.5px solid var(--lbf-border)', borderRadius: 8, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--warm-gray)' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      const menuId = `menu-${k.id}`
                      const menu = document.getElementById(menuId)
                      document.querySelectorAll('.card-menu-dropdown').forEach(m => { if (m.id !== menuId) m.classList.remove('show') })
                      menu?.classList.toggle('show')
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></svg>
                  </button>
                  <div id={`menu-${k.id}`} className="card-menu-dropdown" style={{ top: 42, right: 10 }}>
                    <button className="menu-item" onClick={(e) => { e.stopPropagation(); openEditKonzept(k) }}>Bearbeiten</button>
                    <button className="menu-item danger" onClick={(e) => { e.stopPropagation(); deleteKonzept(k.id, k.name) }}>Löschen</button>
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4 }}>Konzept</div>
                  <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)', marginBottom: 4, paddingRight: 32 }}>{k.name}</div>
                  <div style={{ fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginBottom: 10 }}>
                    {k.beschreibung && <div>{k.beschreibung}</div>}
                  </div>
                  <div style={{ borderTop: '0.5px solid var(--lbf-border-light)', background: 'var(--lbf-fuss)', margin: '0 -14px', padding: '8px 14px', display: 'flex', gap: 14, fontSize: 12, color: 'var(--warm-gray)', fontWeight: 600 }}>
                    <span>{k.lernziele?.length || 0} Lernziele</span>
                    <span>{k.handlungen?.length || 0} Handlungen</span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
      )}

      {/* JAHRESÜBERSICHT VIEW */}
      {viewMode === 'jahresuebersicht' && (
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px max(16px, env(safe-area-inset-left)) calc(env(safe-area-inset-bottom) + 40px)' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Jahresplan</div>
          <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)', marginBottom: 4 }}>Jahresübersicht {aktuellesJahr}</div>
          <p style={{color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: '12px', marginBottom: '24px'}}>
            Gezählt werden begonnene, nicht abgesagte Termine im Jahr {aktuellesJahr}, zu denen die Person eingetragen ist.
            Krank und entschuldigt zählen nicht mit, nur „Fehlend“ senkt die Quote. Erreicht ab {ERREICHT_AB} %.
          </p>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Lade…</div>
          ) : nichtGeladen('Termine', 'Teilnahmen', 'Rückmeldungen', 'Personen') ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Nicht vollständig geladen, daher keine Auswertung.</div>
          ) : jahr.personen.length === 0 || jahresTermine.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Keine Daten vorhanden</div>
          ) : (() => {
            const personInfo = (id: string) => {
              const tn = teilnehmer.find(x => x.id === id)
              return { name: nameVon(id), typ: tn ? (tn.art === 'mitglied' ? 'Mitglied' : tn.ausbildung_typ) : '' }
            }
            return (
            <div>
              <div>
                {/* Matrix-Tabelle */}
                <div style={{overflowX: 'auto', marginBottom: '32px'}}>
                  <table style={{borderCollapse: 'collapse', width: '100%', fontSize: '13px'}}>
                    <thead>
                      <tr>
                        <th style={{textAlign: 'left', padding: '10px 12px', background: 'var(--warm-bg)', borderBottom: '2px solid rgba(var(--lbf-rot-rgb),0.1)', position: 'sticky', left: 0, zIndex: 1, minWidth: '160px', color: 'var(--lbf-text)'}}>
                          Teilnehmer
                        </th>
                        {jahresTermine.map(t => (
                          <th key={t.id} style={{padding: '10px 8px', background: 'var(--warm-bg)', borderBottom: '2px solid rgba(var(--lbf-rot-rgb),0.1)', textAlign: 'center', minWidth: '80px', fontWeight: 600, color: 'var(--lbf-text)'}}>
                            <div>{fmtDayMonth(t.start_datetime)}</div>
                            <div style={{fontWeight: 400, color: 'var(--warm-gray)', fontSize: '11px', maxWidth: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{t.status === 'abgesagt' ? 'Abgesagt' : t.name}</div>
                          </th>
                        ))}
                        <th style={{padding: '10px 12px', background: 'var(--warm-bg)', borderBottom: '2px solid rgba(var(--lbf-rot-rgb),0.1)', textAlign: 'center', minWidth: '80px', color: 'var(--lbf-text)'}}>
                          Gesamt
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {jahr.personen.map((q, idx) => {
                        const info = personInfo(q.personId)
                        return (
                          <tr key={q.personId} style={{background: idx % 2 === 0 ? 'var(--lbf-card)' : 'var(--warm-bg)'}}>
                            <td style={{padding: '10px 12px', fontWeight: 600, borderBottom: '1px solid rgba(var(--lbf-rot-rgb),0.06)', position: 'sticky', left: 0, background: idx % 2 === 0 ? 'var(--lbf-card)' : 'var(--warm-bg)', zIndex: 1, color: 'var(--lbf-text)'}}>
                              {info.name}
                              {info.typ && <div style={{fontSize: '11px', color: 'var(--warm-gray)', fontWeight: 400}}>{info.typ}</div>}
                            </td>
                            {q.zellen.map(z => {
                              const cfg = z.art === 'zaehlt' && z.anwesenheit ? anwesenheitsfarben[z.anwesenheit] : null
                              const blass = z.anwesenheitQuelle === 'abgeleitet'
                              const titel = z.art === 'nicht_eingetragen' ? 'Nicht eingetragen'
                                : z.art === 'abgesagt' ? 'Termin abgesagt, zählt nicht'
                                : z.art === 'noch_nicht' ? 'Termin hat noch nicht begonnen'
                                : !z.anwesenheit ? 'Keine Anwesenheit eingetragen, zählt nicht'
                                : blass ? 'Aus der Absage abgeleitet' : undefined
                              return (
                                <td key={z.terminId} title={titel} style={{padding: '10px 8px', textAlign: 'center', borderBottom: '1px solid rgba(var(--lbf-rot-rgb),0.06)'}}>
                                  {cfg ? (
                                    <span style={{display: 'inline-block', padding: '2px 8px', borderRadius: '4px', background: blass ? 'transparent' : cfg.bg, border: blass ? `1px dashed ${cfg.color}` : '1px solid transparent', color: cfg.color, fontWeight: 700, fontSize: '11px', opacity: blass ? 0.75 : 1}}>
                                      {cfg.label}
                                    </span>
                                  ) : (
                                    z.eingetragen ? <span style={{color: 'var(--warm-gray)', fontSize: '11px'}}>–</span>
                                       : <span style={{color: 'var(--lbf-input-border)', fontSize: '11px'}}>·</span>
                                  )}
                                </td>
                              )
                            })}
                            <td style={{padding: '10px 12px', textAlign: 'center', borderBottom: '1px solid rgba(var(--lbf-rot-rgb),0.06)', fontWeight: 700}}>
                              <span style={{color: q.erreicht ? '#16a34a' : 'var(--warm-gray)'}}>
                                {q.basis > 0 ? `${q.da}/${q.basis}` : '–'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Gesamtauswertung */}
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 12 }}>Gesamtauswertung</div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px'}}>
                  {jahr.personen.map(q => {
                    const info = personInfo(q.personId)
                    const prozent = q.prozent
                    const erreicht = q.erreicht
                    return (
                      <div key={q.personId} style={{background: 'var(--lbf-card)', border: `1.5px solid ${erreicht ? '#16a34a' : 'rgba(var(--lbf-rot-rgb),0.1)'}`, borderRadius: '12px', padding: '16px', boxShadow: 'var(--lbf-shadow)'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: 8}}>
                          <div>
                            <div style={{fontStyle: 'italic', fontWeight: 700, fontSize: 15, color: 'var(--lbf-text)'}}>{info.name}</div>
                            {info.typ && <div style={{fontStyle: 'italic', fontSize: '12px', color: 'var(--warm-gray)'}}>{info.typ}</div>}
                          </div>
                          <span style={{padding: '4px 10px', borderRadius: '6px', background: prozent === null ? 'rgba(var(--lbf-grau-rgb),0.1)' : erreicht ? 'var(--lbf-ok-grund-2)' : 'var(--lbf-fehler-grund)', color: prozent === null ? 'var(--warm-gray)' : erreicht ? 'var(--lbf-ok-text)' : 'var(--lbf-fehler-text)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', flexShrink: 0}}>
                            {prozent === null ? 'Noch offen' : erreicht ? 'Erreicht' : 'Nicht erreicht'}
                          </span>
                        </div>
                        <div style={{background: 'rgba(var(--lbf-rot-rgb),0.06)', borderRadius: '6px', height: '6px', marginBottom: '8px'}}>
                          <div style={{background: erreicht ? '#16a34a' : (prozent ?? 0) >= 50 ? '#d97706' : 'var(--lbf-akzent)', borderRadius: '6px', height: '6px', width: `${Math.min(prozent ?? 0, 100)}%`, transition: 'width 0.3s'}} />
                        </div>
                        <div style={{fontStyle: 'italic', fontSize: '12px', color: 'var(--warm-gray)', display: 'flex', gap: '12px', flexWrap: 'wrap'}}>
                          <span style={{color: '#16a34a'}}><b>{q.da}</b> Da</span>
                          <span style={{color: '#d97706'}}><b>{q.krank}</b> Krank</span>
                          <span style={{color: '#2563eb'}}><b>{q.entschuldigt}</b> Entsch.</span>
                          <span style={{color: '#dc2626'}}><b>{q.fehlend}</b> Fehlend</span>
                          {q.offen > 0 && <span><b>{q.offen}</b> ohne Eintrag</span>}
                          <span style={{marginLeft: 'auto', fontWeight: 700, color: 'var(--lbf-akzent)'}}>{prozent === null ? '–' : `${prozent} %`}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
            )
          })()}
        </div>
      )}

      {/* ARCHIV VIEW */}
      {viewMode === 'archiv' && (
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px max(16px, env(safe-area-inset-left)) calc(env(safe-area-inset-bottom) + 40px)' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4 }}>Archiv</div>
          <p style={{fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: '12px', marginBottom: '24px'}}>
            Abgeschlossene Termine — nach Jahr sortiert
          </p>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Lade…</div>
          ) : nichtGeladen('Termine') ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Termine nicht geladen.</div>
          ) : archivTermine.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>Noch keine abgeschlossenen Termine</div>
          ) : (() => {
            const Jahre = ([...new Set(
              archivTermine.map(t => parseDate(t.start_datetime).getFullYear())
            )] as number[]).sort((a, b) => b - a)
            return (
              <div style={{display: 'flex', flexDirection: 'column', gap: '32px'}}>
                {Jahre.map(jahr => {
                  const jahrTermine = archivTermine
                    .filter(t => parseDate(t.start_datetime).getFullYear() === jahr)
                    .sort((a, b) => parseDate(b.start_datetime).getTime() - parseDate(a.start_datetime).getTime())
                  return (
                    <div key={jahr}>
                      <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px'}}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em' }}>{jahr}</div>
                        <span style={{fontStyle: 'italic', fontSize: '12px', color: 'var(--warm-gray)'}}>{jahrTermine.length} Termine</span>
                      </div>
                      <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                        {jahrTermine.map(termin => {
                          const d = parseDate(termin.start_datetime)
                          const weekday = d.toLocaleDateString('de-DE', { weekday: 'short' }).toUpperCase()
                          const dayNum = d.getDate()
                          const month = d.toLocaleDateString('de-DE', { month: 'short' }).toUpperCase()
                          return (
                            <div
                              key={termin.id}
                              onClick={() => openTerminDetailPage(termin)}
                              style={{
                                background: 'var(--lbf-card)', borderRadius: 12, boxShadow: 'var(--lbf-shadow)',
                                borderLeft: '3px solid rgba(var(--lbf-grau-rgb),0.4)', overflow: 'hidden',
                                cursor: 'pointer', display: 'flex', alignItems: 'stretch'
                              }}
                            >
                              <div style={{ minWidth: 56, padding: '12px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRight: '0.5px solid rgba(var(--lbf-rot-rgb),0.1)', gap: 2 }}>
                                <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warm-gray)' }}>{weekday}</div>
                                <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 24, lineHeight: 1, color: 'rgba(var(--lbf-grau-rgb),0.6)' }}>{dayNum}</div>
                                <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warm-gray)' }}>{month}</div>
                              </div>
                              <div style={{ flex: 1, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                                <div>
                                  <div style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 15, color: 'var(--lbf-text)' }}>{termin.name}</div>
                                  <div style={{ fontStyle: 'italic', fontSize: '12px', color: 'var(--warm-gray)', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {termin.location && <span>{termin.location}</span>}
                                    {termin.dozent && <span>{termin.dozent}</span>}
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                  <div style={{ fontStyle: 'italic', fontSize: '11px', color: 'var(--warm-gray)' }}>
                                    {fmtTime(termin.start_datetime)} Uhr
                                  </div>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
        </div>
      )}

      {/* LERNFEED VIEW */}
      {viewMode === 'lernfeed' && (
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px max(16px, env(safe-area-inset-left)) calc(env(safe-area-inset-bottom) + 40px)' }}>
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4 }}>Lernfeed</div>
            <p style={{ fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: 12, margin: 0 }}>
              Lernbeiträge für den Unitas-Feed — erscheinen in der Lernbar deiner Teilnehmer
            </p>
          </div>

          {beitraegeLoading ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--warm-gray)', fontStyle: 'italic' }}>Lade...</div>
          ) : beitraegeFehler ? (
            <div role="alert" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--lbf-akzent)', fontSize: 14 }}>
              Beiträge nicht geladen: {beitraegeFehler}{' '}
              <button onClick={() => loadBeitraege()} style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>Erneut laden</button>
            </div>
          ) : beitraege.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 15 }}>
              <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--lbf-text)' }}>Noch keine Lernbeiträge</div>
              <div>Erstelle deinen ersten Beitrag mit dem + Button oben</div>
            </div>
          ) : (() => {
            const COVER_COLORS: Record<string, { bg: string; spine: string }> = {
              text:  { bg: 'linear-gradient(165deg, #600812 0%, #3d0408 100%)', spine: 'rgba(0,0,0,0.3)' },
              bild:  { bg: 'linear-gradient(165deg, #7c2d12 0%, #431407 100%)', spine: 'rgba(0,0,0,0.3)' },
              video: { bg: 'linear-gradient(165deg, #065f46 0%, #022c22 100%)', spine: 'rgba(0,0,0,0.3)' },
              quiz:  { bg: 'linear-gradient(165deg, #1e3a8a 0%, #0f172a 100%)', spine: 'rgba(0,0,0,0.3)' },
            }
            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
                {beitraege.map(b => {
                  const bildArrC = Array.isArray(b.bild) ? b.bild : (b.bild ? [b.bild] : [])
                  const bInhaltC = parseInhalt(b.inhalt)
                  let bookColorC: string | null = null
                  let bookPatternC: string | null = null
                  if (bInhaltC?.v === 2) { if (bInhaltC.color) bookColorC = bInhaltC.color; if (bInhaltC.pattern) bookPatternC = bInhaltC.pattern }
                  const cfgC = bookColorC
                    ? (() => { const r = parseInt(bookColorC!.slice(1,3),16), g = parseInt(bookColorC!.slice(3,5),16), bv = parseInt(bookColorC!.slice(5,7),16); return { bg: `linear-gradient(165deg, ${bookColorC} 0%, rgb(${Math.round(r*.55)},${Math.round(g*.55)},${Math.round(bv*.55)}) 100%)`, spine: 'rgba(0,0,0,0.3)' } })()
                    : (COVER_COLORS[b.typ] || COVER_COLORS.text)
                  // Resolve cover image (same logic as Lernbar)
                  let bildUrlC: string | null = null
                  if (bInhaltC?.v === 2 && bInhaltC.cover_block_id && Array.isArray(bInhaltC.pages)) {
                    outer: for (const page of bInhaltC.pages as any[]) {
                      for (const blk of (page.blocks || []) as any[]) {
                        if (blk.id === bInhaltC.cover_block_id && blk.type === 'bild') {
                          // Gespeichertes Bild über den Dateinamen (neu) oder den Platz (älter)
                          if (typeof blk.bildDatei === 'string' && bildArrC.includes(blk.bildDatei)) bildUrlC = pb.files.getURL(b, blk.bildDatei)
                          else if (blk.bildIdx !== undefined && bildArrC[blk.bildIdx]) bildUrlC = pb.files.getURL(b, bildArrC[blk.bildIdx])
                          else if (blk.bildExistingUrl) bildUrlC = sichereAdresse(blk.bildExistingUrl)
                          break outer
                        }
                      }
                    }
                  }
                  if (!bildUrlC && bildArrC[0]) bildUrlC = pb.files.getURL(b, bildArrC[0])
                  const tags: string[] = (() => { try { const t = b.tags; return Array.isArray(t) ? t : JSON.parse(t as any) } catch { return [] } })()
                  return (
                    <div key={b.id}>
                      {/* Book cover — Deckelfarben gehoeren dem Inhalt, bleiben hart */}
                      <div style={{ cursor: 'pointer', borderRadius: 10, overflow: 'hidden', aspectRatio: '3/4', position: 'relative', background: bildUrlC ? '#1a0e08' : cfgC.bg, boxShadow: '3px 5px 18px rgba(0,0,0,0.28), inset -3px 0 8px rgba(0,0,0,0.18)', marginBottom: 8 }}
                        onClick={() => openEditBeitrag(b)}>
                        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 7, background: cfgC.spine, zIndex: 3 }} />
                        {!bildUrlC && bookPatternC && (() => { const pp = getPatternBg(bookPatternC); return pp ? <div style={{ position: 'absolute', inset: 0, backgroundImage: pp.backgroundImage, backgroundSize: pp.backgroundSize || 'auto', zIndex: 1, pointerEvents: 'none' }} /> : null })()}
                        {bildUrlC && <img src={bildUrlC} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
                        <div style={{ position: 'absolute', inset: 0, background: bildUrlC ? 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.05) 55%, transparent 100%)' : 'none', zIndex: 2 }} />
                        {b.gepinnt && (
                          <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 4 }}>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="rgba(253,232,216,0.9)"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5v6h2v-6h5v-2l-2-2z"/></svg>
                          </div>
                        )}
                        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '10px 10px 10px 16px', zIndex: 4 }}>
                          <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 12, color: '#fff', lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as const } as React.CSSProperties}>{b.titel}</div>
                          {tags.length > 0 && (
                            <div style={{ fontSize: 8, color: 'rgba(255,255,255,0.4)', fontStyle: 'italic', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {tags.slice(0, 2).map(t => `#${t}`).join(' ')}
                            </div>
                          )}
                        </div>
                      </div>
                      {/* Actions */}
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button onClick={() => openEditBeitrag(b)} style={{ flex: 1, padding: '5px 0', borderRadius: 7, border: '1px solid rgba(var(--lbf-rot-rgb),0.18)', background: 'rgba(var(--lbf-rot-rgb),0.04)', color: 'var(--lbf-akzent)', fontWeight: 600, fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
                          Bearbeiten
                        </button>
                        <button onClick={() => deleteBeitrag(b.id)} style={{ padding: '5px 8px', borderRadius: 7, border: '1px solid var(--lbf-border)', background: 'none', color: 'var(--warm-gray)', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center' }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
        </div>
      )}

      {/* PRAESENTATIONEN LIST VIEW */}
      {viewMode === 'praesentationen' && (
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px max(16px, env(safe-area-inset-left)) calc(env(safe-area-inset-bottom) + 40px)' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 14 }}>Präsentationen</div>
          {praesentationenLoading ? (
            <div style={{ color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 13 }}>Lade…</div>
          ) : praesentationen.length === 0 ? (
            <div style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '28px 20px', textAlign: 'center', color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 14 }}>
              Noch keine Präsentationen — klicke auf + um eine zu erstellen.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
              {praesentationen.map(p => {
                const parsed = parseInhalt(p.inhalt)
                const firstSlide = parsed?.slides?.[0]
                const slideCount = parsed?.slides?.length || 0
                const bildArr: string[] = Array.isArray(p.bilder) ? p.bilder as string[] : (p.bilder ? [p.bilder as string] : [])
                let coverImg: string | null = null
                if (typeof firstSlide?.imageDatei === 'string' && bildArr.includes(firstSlide.imageDatei)) coverImg = pb.files.getURL(p, firstSlide.imageDatei)
                else if (firstSlide?.imageIdx !== undefined && bildArr[firstSlide.imageIdx]) coverImg = pb.files.getURL(p, bildArr[firstSlide.imageIdx])
                else if (firstSlide?.imageExistingUrl) coverImg = sichereAdresse(firstSlide.imageExistingUrl)
                const patBg = firstSlide?.pattern ? getPatternBg(firstSlide.pattern) : null
                return (
                  <div key={p.id} style={{ borderRadius: 12, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', background: 'var(--lbf-card)' }}>
                    <div style={{ aspectRatio: '16/9', background: firstSlide?.bg || '#600812', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {coverImg && <img src={coverImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
                      {patBg && <div style={{ position: 'absolute', inset: 0, backgroundImage: patBg.backgroundImage, backgroundSize: patBg.backgroundSize || 'auto', zIndex: 1 }} />}
                      {coverImg && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top,rgba(0,0,0,0.7) 0%,rgba(0,0,0,0.1) 60%,transparent 100%)', zIndex: 2 }} />}
                      {firstSlide?.title && (
                        <div style={{ color: firstSlide.textColor || '#fff', fontSize: 13, fontWeight: 700, fontStyle: 'italic', textAlign: 'center', padding: '0 14px', zIndex: 3, position: 'relative', lineHeight: 1.3 }}>{firstSlide.title}</div>
                      )}
                      <div style={{ position: 'absolute', top: 6, right: 8, fontSize: 9, color: 'rgba(255,255,255,0.55)', fontWeight: 600, zIndex: 3 }}>{slideCount} Folie{slideCount !== 1 ? 'n' : ''}</div>
                    </div>
                    <div style={{ padding: '10px 12px 12px' }}>
                      <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 14, color: 'var(--lbf-text)', marginBottom: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.titel}</div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => openEditPraesentation(p)} style={{ flex: 1, padding: '6px 0', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', background: 'transparent', color: 'var(--lbf-akzent)', fontWeight: 700, fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>Bearbeiten</button>
                        <button onClick={() => { openEditPraesentation(p); setTimeout(() => { setShowPresentationMode(true); setPresentationModeSlideIdx(0) }, 50) }} style={{ flex: 1, padding: '6px 0', borderRadius: 8, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>Präsentieren</button>
                        <button onClick={() => deletePraesentation(p.id)} style={{ width: 30, padding: '6px 0', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'transparent', color: 'var(--warm-gray)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>×</button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TERMIN DETAIL PAGE */}
      {terminDetailPage && (() => {
        const t = terminDetailPage
        const COVER_DS: Record<string, { bg: string; spine: string }> = {
          text: { bg: 'linear-gradient(165deg,#600812 0%,#3d0408 100%)', spine: 'rgba(0,0,0,0.3)' },
          bild: { bg: 'linear-gradient(165deg,#7c2d12 0%,#431407 100%)', spine: 'rgba(0,0,0,0.3)' },
          video: { bg: 'linear-gradient(165deg,#065f46 0%,#022c22 100%)', spine: 'rgba(0,0,0,0.3)' },
          quiz: { bg: 'linear-gradient(165deg,#1e3a8a 0%,#0f172a 100%)', spine: 'rgba(0,0,0,0.3)' },
        }
        const dozentDateien: string[] = dateiListe(t.dateien)
        const tnDateien: string[] = dateiListe(t.anhang)
        // Zu- und Absagen, Anwesenheit und Rückmeldungen über den Link aus einer Rechnung (rueckmeldung.ts):
        // Kacheln, Liste und Knöpfe zeigen dasselbe
        const r = rueckmeldungen.get(t.id) ?? rueckmeldungenFuerTermin(t.id, terminTeilnehmer, einladungen, nameVon)
        const personenAmTermin = r.personen
        const nurLink = r.nurLink
        const zaehler = r.zaehler
        const dozentTeam = [
          ...(t.dozent ? [{ user_id: t.dozent_id || '', name: t.dozent, isHaupt: true }] : []),
          ...coDozenten.map(cd => ({ ...cd, isHaupt: false }))
        ]
        // Co-Dozent: nur aktive Konten der Organisation, die die Ausbildungen verwalten dürfen (rechte.ts)
        const availableUsersForCoDozent = dozentenAuswahl(allUsers, user?.organization_id).filter(u =>
          u.id !== t.dozent_id && !coDozenten.some(cd => cd.user_id === u.id)
        )
        /** Adresse einer Datei am Termin; mit kurzlebigem Datei-Schlüssel, nie dem Anmelde-Token */
        const terminDateiUrl = (file: string) => pb.files.getURL(t, file, dateiToken ? { token: dateiToken } : undefined)

        const dDetail = parseDate(t.start_datetime)
        const detailWeekday = isNaN(dDetail.getTime()) ? '' : dDetail.toLocaleDateString('de-DE', { weekday: 'short' }).toUpperCase()
        const detailDayNum = isNaN(dDetail.getTime()) ? '–' : dDetail.getDate()
        const detailMonth = isNaN(dDetail.getTime()) ? '' : dDetail.toLocaleDateString('de-DE', { month: 'short' }).toUpperCase()
        const detailStatusColor = terminStatusColor(t.status)
        const detailStatusBg = terminStatusBg(t.status)
        const detailStatusLabel = t.status === 'geplant' ? 'Geplant' : t.status === 'laufend' ? 'Laufend' : t.status === 'abgeschlossen' ? 'Abgeschlossen' : 'Abgesagt'
        const detailCircleColor = t.status === 'abgesagt' ? 'var(--lbf-grau-grund)' : terminStatusGrund(t.status)

        const TABS = [
          { key: 'info', label: 'Info', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg> },
          { key: 'anwesenheit', label: 'Anwesenheit', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg> },
          { key: 'dateien', label: 'Dateien', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg> },
          { key: 'dozenten', label: 'Dozenten', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg> },
        ] as const

        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 350, background: 'var(--warm-bg)', display: 'flex', flexDirection: 'column', overscrollBehavior: 'none' }}>
            {/* Header */}
            <div style={{ background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', paddingTop: 'calc(env(safe-area-inset-top) + 8px)', paddingBottom: 14, paddingLeft: 'max(16px, env(safe-area-inset-left))', paddingRight: 'max(16px, env(safe-area-inset-right))', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
                <button onClick={() => setTerminDetailPage(null)} aria-label="Zurück" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px 2px', color: 'var(--lbf-akzent)', marginLeft: -2, flexShrink: 0 }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                {/* Bis zum neuen Design: Dokumente, Module, Konzept, Notizen im bisherigen Fenster (auch im Archiv) */}
                <button onClick={() => openEditTermin(t)} style={{ marginLeft: 8, background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px', color: 'var(--lbf-akzent)', fontSize: 12, fontWeight: 700, fontFamily: 'inherit' }}>Bearbeiten</button>
                <button onClick={() => viewTerminDetail(t)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px', color: 'var(--lbf-akzent)', fontSize: 12, fontWeight: 700, fontFamily: 'inherit' }}>Weitere Angaben</button>
                <span style={{ marginLeft: 'auto', padding: '3px 9px', borderRadius: 99, background: detailStatusBg, color: detailStatusColor, fontWeight: 700, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  {t.status === 'laufend' && <span style={{ width: 6, height: 6, borderRadius: '50%', background: detailStatusColor, animation: 'pulseDot 1.4s ease-in-out infinite' }} />}
                  {detailStatusLabel}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                  <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warm-gray)' }}>{detailWeekday}</div>
                  <div style={{ width: 46, height: 46, borderRadius: '50%', background: detailCircleColor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fde8d8' }}>{detailDayNum}</div>
                  <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warm-gray)' }}>{detailMonth}</div>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 18, color: 'var(--lbf-text)', lineHeight: 1.25 }}>{t.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic', marginTop: 3 }}>
                    {t.start_datetime ? `${fmtTime(t.start_datetime)}${t.end_datetime ? `–${fmtTime(t.end_datetime)} Uhr` : ' Uhr'}` : ''}
                    {t.location ? ` · ${t.location}` : ''}
                  </div>
                  {t.dozent && <div style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic', marginTop: 1 }}>{t.dozent}</div>}
                </div>
              </div>
            </div>

            {/* Scrollable content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px max(16px,env(safe-area-inset-left)) 20px' }}>

              {/* ── TAB: INFO ── */}
              {terminDetailTab === 'info' && (
                <div>
                  {/* Teilnehmer & Einladung */}
                  {(() => {
                    const einladungsText = generateEinladungsText(t)
                    // Rückmeldungen aus derselben Rechnung wie die Anwesenheit (neueste Angabe zählt, Link eingerechnet)
                    const zusagen: string[] = [], absagen: string[] = [], ausstehend: string[] = []
                    for (const p of personenAmTermin) {
                      const n = nameVon(p.personId)
                      if (p.zusage === 'zugesagt') zusagen.push(n)
                      else if (p.zusage === 'abgesagt' || p.zusage === 'entschuldigt') absagen.push(n)
                      else ausstehend.push(n)
                    }
                    for (const l of nurLink) (l.zusage === 'zugesagt' ? zusagen : absagen).push(l.name || 'Ohne Namen')
                    const rueckmeldungenGesamt = zusagen.length + absagen.length + ausstehend.length
                    return (
                      <div style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '14px 16px', marginBottom: 14, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', borderLeft: '3px solid var(--lbf-akzent)' }}>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Teilnehmer &amp; Einladung</div>
                        <div style={{ fontSize: 14, color: 'var(--lbf-text)', marginBottom: 14 }}>
                          <span style={{ fontWeight: 700 }}>{tnText(t.id, t.max_teilnehmer)}</span> Teilnehmer
                        </div>

                        {/* Einladungslink */}
                        {t.einladung_token ? (() => {
                          const invUrl = `${window.location.origin}/einladung/${t.einladung_token}`
                          const invText = `${einladungsText}\n\nHier zusagen oder absagen: ${invUrl}`
                          return (
                            <div style={{ marginBottom: 14 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Einladungslink</div>
                                <button
                                  disabled={laeuft === 'einladung'}
                                  onClick={() => { if (confirm('Neuen Link erzeugen? Der bisherige Link gilt dann nicht mehr.')) generateEinladungsToken(t) }}
                                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--warm-gray)', fontFamily: 'inherit', padding: 0, textDecoration: 'underline' }}
                                >Neu erzeugen</button>
                              </div>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'var(--warm-bg)', border: '1px solid var(--lbf-border)', borderRadius: 8, padding: '8px 12px' }}>
                                <span style={{ flex: 1, fontSize: 12, color: 'var(--lbf-text)', wordBreak: 'break-all' }}>{invUrl}</span>
                                <button
                                  onClick={() => linkKopieren(invUrl)}
                                  style={{ flexShrink: 0, padding: '4px 10px', borderRadius: 6, background: 'var(--lbf-akzent-grund)', border: 'none', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
                                >Kopieren</button>
                              </div>
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                                <a href={`https://wa.me/?text=${encodeURIComponent(invText)}`} target="_blank" rel="noreferrer"
                                  style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, background: '#25d366', color: '#fff', fontWeight: 700, fontSize: 12, textDecoration: 'none' }}>
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.118 1.528 5.85L0 24l6.335-1.508A11.955 11.955 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 0 1-5.006-1.371l-.359-.213-3.721.886.9-3.62-.234-.372A9.818 9.818 0 1 1 12 21.818z"/></svg>
                                  WhatsApp
                                </a>
                                <a href={`mailto:?subject=${encodeURIComponent('Einladung: '+t.name)}&body=${encodeURIComponent(invText)}`}
                                  style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 12, textDecoration: 'none' }}>
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                                  E-Mail
                                </a>
                              </div>
                            </div>
                          )
                        })() : (
                          <button
                            disabled={laeuft === 'einladung'}
                            onClick={() => generateEinladungsToken(t)}
                            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, background: 'var(--lbf-akzent-grund)', border: 'none', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', marginBottom: rueckmeldungenGesamt > 0 ? 14 : 0, opacity: laeuft === 'einladung' ? 0.6 : 1 }}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                            {laeuft === 'einladung' ? 'Wird erstellt…' : 'Einladungslink erstellen'}
                          </button>
                        )}

                        {/* Rückmeldungen — kombiniert aus Einladungslink + Unitas */}
                        {rueckmeldungenGesamt > 0 && (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Rückmeldungen</div>
                              <div style={{ fontSize: 12, color: 'var(--warm-gray)', fontStyle: 'italic' }}>{rueckmeldungenGesamt} gesamt</div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {zusagen.length > 0 && (
                                <div>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Zugesagt ({zusagen.length})</div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {zusagen.map((name, i) => (
                                      <span key={i} style={{ padding: '4px 10px', borderRadius: 20, background: 'var(--lbf-ok-grund-2)', color: 'var(--lbf-ok-text)', fontSize: 13, fontWeight: 500, fontStyle: 'italic' }}>{name}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {absagen.length > 0 && (
                                <div>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Abgesagt ({absagen.length})</div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {absagen.map((name, i) => (
                                      <span key={i} style={{ padding: '4px 10px', borderRadius: 20, background: 'var(--lbf-fehler-grund-2)', color: 'var(--lbf-fehler-text)', fontSize: 13, fontWeight: 500, fontStyle: 'italic' }}>{name}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {ausstehend.length > 0 && (
                                <div>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Ausstehend ({ausstehend.length})</div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {ausstehend.map((name, i) => (
                                      <span key={i} style={{ padding: '4px 10px', borderRadius: 20, background: 'rgba(var(--lbf-grau-rgb),0.08)', color: 'var(--warm-gray)', fontSize: 13, fontWeight: 500, fontStyle: 'italic' }}>{name}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {/* Termin-Infos */}
                  {t.description && (
                    <div style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '14px 16px', marginBottom: 14, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', borderLeft: '3px solid rgba(var(--lbf-rot-rgb),0.15)' }}>
                      <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6 }}>Beschreibung</div>
                      <div style={{ fontSize: 14, color: 'var(--lbf-text)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{t.description}</div>
                    </div>
                  )}

                  {/* Infos für Teilnehmer */}
                  <div style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '14px 16px', marginBottom: 14, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', borderLeft: '3px solid #16a34a' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.14em' }}>Infos für Teilnehmer</div>
                        <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--warm-gray)', marginTop: 2 }}>Sehen die Teilnehmenden in der Lernbar.</div>
                      </div>
                      <button onClick={() => { setEditingTNInfo(!editingTNInfo); setTNInfoText(t.teilnehmer_info || '') }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-gray)', fontSize: 11, fontWeight: 600, padding: '2px 4px', fontFamily: 'inherit' }}>
                        {editingTNInfo ? 'Abbrechen' : 'Bearbeiten'}
                      </button>
                    </div>
                    {editingTNInfo ? (
                      <>
                        <textarea value={tnInfoText} onChange={e => setTNInfoText(e.target.value)} rows={4}
                          style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--warm-bg)', fontSize: 14, color: 'var(--lbf-text)', outline: 'none', fontFamily: 'inherit', lineHeight: 1.65, resize: 'vertical', boxSizing: 'border-box' }} />
                        {/* „Gespeichert“ nur nach Erfolg; die Antwort des Servers gilt (terminFeldSpeichern) */}
                        <button disabled={laeuft === 'tninfo'} onClick={async () => {
                          if (laeuft) return
                          setLaeuft('tninfo')
                          const ok = await terminFeldSpeichern(t.id, { teilnehmer_info: tnInfoText })
                          setLaeuft(null)
                          if (ok) { setEditingTNInfo(false); showMessage('Gespeichert', 'success') }
                        }} style={{ marginTop: 8, padding: '8px 20px', borderRadius: 8, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', opacity: laeuft === 'tninfo' ? 0.6 : 1 }}>
                          {laeuft === 'tninfo' ? 'Wird gespeichert…' : 'Speichern'}
                        </button>
                      </>
                    ) : (
                      t.teilnehmer_info
                        ? <div style={{ fontSize: 14, color: 'var(--lbf-text)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{t.teilnehmer_info}</div>
                        : <div style={{ fontSize: 13, color: 'var(--warm-gray)', fontStyle: 'italic' }}>Noch keine Infos für Teilnehmer hinterlegt.</div>
                    )}
                  </div>

                  {/* Lernkonzept / Infos für Dozenten */}
                  <div style={{ background: 'var(--lbf-card)', borderRadius: 12, padding: '14px 16px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', borderLeft: '3px solid var(--lbf-akzent)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em' }}>Lernkonzept / Dozenten-Info</div>
                        <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--warm-gray)', marginTop: 2 }}>Für Dozenten, erscheint nicht in der Lernbar.</div>
                      </div>
                      <button onClick={() => { setEditingLernkonzept(!editingLernkonzept); setLernkonzeptText(t.lernkonzept || '') }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-gray)', fontSize: 11, fontWeight: 600, padding: '2px 4px', fontFamily: 'inherit' }}>
                        {editingLernkonzept ? 'Abbrechen' : 'Bearbeiten'}
                      </button>
                    </div>
                    {editingLernkonzept ? (
                      <>
                        <textarea value={lernkonzeptText} onChange={e => setLernkonzeptText(e.target.value)} rows={5}
                          style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--warm-bg)', fontSize: 14, color: 'var(--lbf-text)', outline: 'none', fontFamily: 'inherit', lineHeight: 1.65, resize: 'vertical', boxSizing: 'border-box' }} />
                        <button disabled={laeuft === 'lernkonzept'} onClick={async () => {
                          if (laeuft) return
                          setLaeuft('lernkonzept')
                          const ok = await terminFeldSpeichern(t.id, { lernkonzept: lernkonzeptText })
                          setLaeuft(null)
                          if (ok) { setEditingLernkonzept(false); showMessage('Gespeichert', 'success') }
                        }} style={{ marginTop: 8, padding: '8px 20px', borderRadius: 8, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', opacity: laeuft === 'lernkonzept' ? 0.6 : 1 }}>
                          {laeuft === 'lernkonzept' ? 'Wird gespeichert…' : 'Speichern'}
                        </button>
                      </>
                    ) : (
                      t.lernkonzept
                        ? <div style={{ fontSize: 14, color: 'var(--lbf-text)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{t.lernkonzept}</div>
                        : <div style={{ fontSize: 13, color: 'var(--warm-gray)', fontStyle: 'italic' }}>Noch kein Konzept hinterlegt.</div>
                    )}
                  </div>
                </div>
              )}

              {/* ── TAB: ANWESENHEIT ── */}
              {terminDetailTab === 'anwesenheit' && (() => {
                const anwOptions: { value: Anwesenheit, label: string, color: string, bg: string }[] = [
                  { value: 'da', label: 'Da', color: '#16a34a', bg: 'rgba(22,163,74,0.1)' },
                  { value: 'krank', label: 'Krank', color: '#d97706', bg: 'rgba(217,119,6,0.1)' },
                  { value: 'entschuldigt', label: 'Entschuldigt', color: 'var(--warm-gray)', bg: 'rgba(var(--lbf-grau-rgb),0.1)' },
                  { value: 'fehlend', label: 'Fehlend', color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
                ]
                // Knöpfe der Anwesenheit: gesetzt kräftig, abgeleitet (aus einer Absage) blass; ein Tipp geht immer
                // vom gespeicherten Wert aus (rueckmeldung.ts, anwesenheitSetzen)
                const anwKnoepfe = (row: PersonRueckmeldung | LinkRueckmeldung, schluessel: string) => (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {anwOptions.map(opt => {
                      const an = row.anwesenheit === opt.value
                      const blass = an && row.anwesenheitQuelle === 'abgeleitet'
                      return (
                        <button key={opt.value} disabled={laeuft === schluessel} onClick={() => anwesenheitKnopf(row, opt.value)}
                          title={blass ? 'Abgeleitet aus der Absage, nicht eingetragen' : undefined}
                          style={{ padding: '5px 12px', borderRadius: 8, border: `1px ${blass ? 'dashed' : 'solid'} ${an ? opt.color : 'rgba(var(--lbf-rot-rgb),0.15)'}`, background: an && !blass ? opt.bg : 'var(--lbf-card)', color: an ? opt.color : 'var(--warm-gray)', opacity: blass ? 0.7 : 1, fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                )
                const eingetragen = personenAmTermin.filter(p => p.eintrag).map(p => p.personId)
                const auswahl = waehlbarFuer(eingetragen)
                const listeFehlt = nichtGeladen('Teilnahmen', 'Personen', 'Rückmeldungen')
                const zuordnenAuswahl = waehlbarFuer([])
                return (
                <div>
                  {listeFehlt && (
                    <div style={{ background: 'var(--lbf-fehler-grund-3)', color: 'var(--lbf-akzent)', borderRadius: 10, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
                      Teilnahmen oder Rückmeldungen sind nicht geladen. Die Zahlen können fehlen.{' '}
                      <button onClick={() => loadData()} style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>Erneut laden</button>
                    </div>
                  )}
                  {/* Stats */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 20 }}>
                    {[
                      { label: 'Eingeladen', val: zaehler.eingeladen, color: 'var(--lbf-akzent)' },
                      { label: 'Zugesagt', val: zaehler.zugesagt, color: '#d97706' },
                      { label: 'Anwesend', val: zaehler.da, color: '#16a34a' },
                      { label: 'Krank', val: zaehler.krank, color: '#d97706' },
                      { label: 'Entschuldigt', val: zaehler.entschuldigt, color: 'var(--warm-gray)' },
                      { label: 'Fehlend', val: zaehler.fehlend, color: '#dc2626' },
                    ].map(s => (
                      <div key={s.label} style={{ background: 'var(--lbf-card)', borderRadius: 10, padding: '12px 10px', textAlign: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
                        <div style={{ fontSize: 28, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.val}</div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.1em', marginTop: 4 }}>{s.label}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: 11, marginBottom: 14, textAlign: 'center' }}>
                    {zaehler.linkAntworten} {zaehler.linkAntworten === 1 ? 'Rückmeldung' : 'Rückmeldungen'} über den Einladungslink
                    {nurLink.length > 0 && ` · ${nurLink.length} noch keiner Person zugeordnet`}
                  </div>

                  {/* Personen hinzufügen: Teilnehmer-Konten und Mitglieder (behalten ihre Rolle, teilnahme.ts) */}
                  <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                    <select
                      value=""
                      disabled={laeuft === 'zuweisen' || listeFehlt}
                      onChange={e => { if (e.target.value) addTeilnehmerToTermin(t.id, e.target.value) }}
                      style={{ flex: 1, minWidth: 180, padding: '9px 10px', borderRadius: 10, border: '0.5px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--lbf-input-bg)', color: 'var(--lbf-text)', fontSize: 13, fontFamily: 'inherit' }}
                    >
                      <option value="">Person hinzufügen…</option>
                      {auswahl.some(p => p.art === 'teilnehmer') && (
                        <optgroup label="Teilnehmer">
                          {auswahl.filter(p => p.art === 'teilnehmer').map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </optgroup>
                      )}
                      {auswahl.some(p => p.art === 'mitglied') && (
                        <optgroup label="Mitglieder der Organisation">
                          {auswahl.filter(p => p.art === 'mitglied').map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </optgroup>
                      )}
                    </select>
                    <button onClick={() => addAlleTeilnehmerToTermin(t.id)} disabled={laeuft === 'zuweisen' || listeFehlt}
                      title="Alle Teilnehmer-Konten, die noch fehlen (Mitglieder einzeln hinzufügen)"
                      style={{ padding: '9px 14px', borderRadius: 10, border: 'none', background: 'var(--lbf-akzent-grund)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, opacity: laeuft === 'zuweisen' || listeFehlt ? 0.6 : 1 }}>
                      {laeuft === 'zuweisen' ? 'Wird eingetragen…' : 'Alle hinzufügen'}
                    </button>
                  </div>

                  {personenAmTermin.length === 0 && nurLink.length === 0 ? (
                    <div style={{ fontStyle: 'italic', color: 'var(--warm-gray)', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>{listeFehlt ? 'Nicht geladen.' : 'Niemand eingetragen.'}</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {personenAmTermin.map(p => {
                        const name = nameVon(p.personId)
                        const teile = namensTeile(name)
                        const s = p.zusage
                        const statusColor = s === 'zugesagt' ? '#16a34a' : (s === 'abgesagt' || s === 'entschuldigt') ? '#dc2626' : 'var(--warm-gray)'
                        const zusageSchluessel = p.eintrag ? 'zusage-' + p.eintrag.id : ''
                        return (
                          <div key={p.personId} style={{ background: 'var(--lbf-card)', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(var(--lbf-rot-rgb),0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--lbf-akzent)', fontStyle: 'italic' }}>{initialen(teile.vorname, teile.nachname)}</span>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 14, color: 'var(--lbf-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                                <div style={{ fontSize: 10, color: statusColor, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 1 }}>
                                  {zusageText(s)}{p.zusageQuelle === 'link' ? ' · per Einladungslink' : ''}{!p.eintrag ? ' · nicht eingetragen' : ''}
                                </div>
                              </div>
                              {p.eintrag ? (<>
                                {/* Zusage: Ziel aus dem angezeigten Wert (zusageZiel) */}
                                <button onClick={() => zusageKnopf(p)} disabled={laeuft === zusageSchluessel}
                                  style={{ padding: '5px 12px', borderRadius: 8, border: `1px solid ${s === 'zugesagt' ? '#16a34a' : 'rgba(var(--lbf-rot-rgb),0.15)'}`, background: s === 'zugesagt' ? 'rgba(22,163,74,0.08)' : 'var(--lbf-card)', color: s === 'zugesagt' ? '#16a34a' : 'var(--warm-gray)', fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0 }}>
                                  {s === 'zugesagt' ? 'Zugesagt' : 'Zusagen'}
                                </button>
                                <button onClick={() => removeTeilnehmerFromTermin(p.eintrag!.id, name)} title="Vom Termin entfernen" aria-label={`${name} vom Termin entfernen`}
                                  style={{ background: 'none', border: 'none', color: 'var(--warm-gray)', cursor: 'pointer', padding: 4, flexShrink: 0, lineHeight: 0 }}>
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                </button>
                              </>) : (
                                <button onClick={() => addTeilnehmerToTermin(t.id, p.personId)} disabled={laeuft === 'zuweisen'}
                                  title="Nur über den Link zugeordnet: am Termin eintragen"
                                  style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--lbf-card)', color: 'var(--lbf-akzent)', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0 }}>
                                  Eintragen
                                </button>
                              )}
                            </div>
                            {anwKnoepfe(p, 'anw-' + p.personId)}
                          </div>
                        )
                      })}
                      {nurLink.map(l => {
                        const statusColor = l.zusage === 'zugesagt' ? '#16a34a' : '#dc2626'
                        const teile = namensTeile(l.name)
                        const amTermin = zuordnenAuswahl.filter(x => personenAmTermin.some(p => p.personId === x.id))
                        const weitere = zuordnenAuswahl.filter(x => !personenAmTermin.some(p => p.personId === x.id))
                        return (
                          <div key={l.link.id} style={{ background: 'var(--lbf-card)', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(var(--lbf-rot-rgb),0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--lbf-akzent)', fontStyle: 'italic' }}>{initialen(teile.vorname, teile.nachname)}</span>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 14, color: 'var(--lbf-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name || 'Ohne Namen'}</div>
                                <div style={{ fontSize: 10, color: statusColor, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 1 }}>
                                  {zusageText(l.zusage)} · per Einladungslink{l.links.length > 1 ? ` · ${l.links.length} Antworten` : ''}
                                </div>
                              </div>
                              {/* Rückmeldung einer Person zuordnen (bei anders geschriebenem Namen) */}
                              <select value="" onChange={ev => { if (ev.target.value) assignEinladung(l, ev.target.value, r) }}
                                title="Diese Rückmeldung einer Person zuordnen"
                                style={{ maxWidth: 120, padding: '5px 6px', borderRadius: 8, border: '0.5px solid rgba(var(--lbf-rot-rgb),0.2)', background: 'var(--lbf-input-bg)', color: 'var(--lbf-akzent)', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', flexShrink: 0 }}>
                                <option value="">Zuordnen…</option>
                                {amTermin.length > 0 && <optgroup label="Am Termin">{amTermin.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
                                {weitere.length > 0 && <optgroup label="Weitere Personen">{weitere.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
                              </select>
                              <button onClick={() => removeEinladung(l)} title="Rückmeldung entfernen" aria-label={`Rückmeldung von ${l.name || 'Ohne Namen'} entfernen`}
                                style={{ background: 'none', border: 'none', color: 'var(--warm-gray)', cursor: 'pointer', padding: 4, flexShrink: 0, lineHeight: 0 }}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                              </button>
                            </div>
                            {anwKnoepfe(l, 'anw-' + l.link.id)}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
                )
              })()}

              {/* ── TAB: DATEIEN ── */}
              {terminDetailTab === 'dateien' && (
                <div>
                  {/* Für Teilnehmer */}
                  <div style={{ marginBottom: 24 }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--warm-gray)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Für Teilnehmer</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                      {tnDateien.map((file, i) => {
                        const ext = endung(file)
                        const url = terminDateiUrl(file)
                        const anzeige = getFileDisplayName(file, anhangNames)
                        return (
                          <FileCard key={`tn-${i}`} name={anzeige} ext={ext} url={url} accent="var(--warm-gray)"
                            onSchreibstube={EDITABLE_EXTS.includes(ext) ? () => navigate(`/office?open=${t.id}&collection=ausbildungen_termine&field=anhang&index=${i}`) : undefined}
                            onVollbild={ext === 'pdf' ? () => setPdfViewer({ url, titel: anzeige }) : undefined}
                            onRemove={() => removeTNFile(file)}
                            onRename={newName => renameTNFile(file, newName)}
                          />
                        )
                      })}
                      {anhangLinks.map(link => {
                        // Dateityp aus dem gespeicherten Dateinamen, nie aus dem (umbenennbaren) Anzeigenamen
                        const ext = endung(link.file)
                        const url = bibliothekUrl(link)
                        return (
                          <FileCard key={link.id} name={link.name} ext={ext} url={url} accent="var(--warm-gray)"
                            onSchreibstube={EDITABLE_EXTS.includes(ext) ? () => navigate(`/office?open=${link.id}`) : undefined}
                            onVollbild={ext === 'pdf' ? () => setPdfViewer({ url, titel: link.name }) : undefined}
                            onRemove={() => unlinkTNFile(link.id)}
                            onRename={newName => renameTNLink(link.id, newName)}
                          />
                        )
                      })}
                      <AddFileCard accent="var(--warm-gray)" accentRgb="138,122,104" uploading={uploadingTNFile}
                        onUpload={uploadTNFile} onLibrary={() => { setShowFilePicker('tn'); loadFilePicker() }} />
                    </div>
                  </div>

                  {/* Für Dozenten */}
                  <div>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8 }}>Für Dozenten</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                      {dozentDateien.map((file, i) => {
                        const ext = endung(file)
                        const url = terminDateiUrl(file)
                        const anzeige = getFileDisplayName(file, dateienNames)
                        return (
                          <FileCard key={`dz-${i}`} name={anzeige} ext={ext} url={url} accent="var(--lbf-akzent)" accentGrund="var(--lbf-akzent-grund)"
                            onSchreibstube={EDITABLE_EXTS.includes(ext) ? () => navigate(`/office?open=${t.id}&collection=ausbildungen_termine&field=dateien&index=${i}`) : undefined}
                            onVollbild={ext === 'pdf' ? () => setPdfViewer({ url, titel: anzeige }) : undefined}
                            onRemove={() => removeDozentFile(file)}
                            onRename={newName => renameDozentFile(file, newName)}
                          />
                        )
                      })}
                      {dateienLinks.map(link => {
                        const ext = endung(link.file)
                        const url = bibliothekUrl(link)
                        return (
                          <FileCard key={link.id} name={link.name} ext={ext} url={url} accent="var(--lbf-akzent)" accentGrund="var(--lbf-akzent-grund)"
                            onSchreibstube={EDITABLE_EXTS.includes(ext) ? () => navigate(`/office?open=${link.id}`) : undefined}
                            onVollbild={ext === 'pdf' ? () => setPdfViewer({ url, titel: link.name }) : undefined}
                            onRemove={() => unlinkDozentFile(link.id)}
                            onRename={newName => renameDozentLink(link.id, newName)}
                          />
                        )
                      })}
                      <AddFileCard accent="var(--lbf-akzent)" accentGrund="var(--lbf-akzent-grund)" accentRgb="var(--lbf-rot-rgb)" uploading={uploadingDozentFile}
                        accept=".pdf,.ppt,.pptx,.doc,.docx,.key,.pages"
                        onUpload={uploadDozentFile} onLibrary={() => { setShowFilePicker('dozent'); loadFilePicker() }} />
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB: DOZENTEN ── */}
              {terminDetailTab === 'dozenten' && (
                <div>
                  {/* Dozenten-Team */}
                  <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>Dozenten-Team</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                      {dozentTeam.map((d, i) => (
                        <div key={d.user_id || i} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--lbf-card)', borderRadius: 10, padding: '11px 14px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', borderLeft: `3px solid ${d.isHaupt ? 'var(--lbf-akzent)' : 'rgba(var(--lbf-rot-rgb),0.2)'}` }}>
                          <div style={{ width: 34, height: 34, borderRadius: '50%', background: d.isHaupt ? 'rgba(var(--lbf-rot-rgb),0.1)' : 'rgba(var(--lbf-grau-rgb),0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: d.isHaupt ? 'var(--lbf-akzent)' : 'var(--warm-gray)', fontStyle: 'italic' }}>{d.name?.charAt(0) || '?'}</span>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: 14, color: 'var(--lbf-text)' }}>{d.name}</div>
                            <div style={{ fontSize: 10, color: d.isHaupt ? 'var(--lbf-akzent)' : 'var(--warm-gray)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{d.isHaupt ? 'Hauptdozent' : 'Co-Dozent'}</div>
                          </div>
                          {!d.isHaupt && (
                            <button onClick={() => removeCoDozent(d.user_id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-gray)', padding: 4 }}>
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {/* Invite Co-Dozent */}
                    {availableUsersForCoDozent.length > 0 && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <select defaultValue="" onChange={e => { if (e.target.value) { const u = availableUsersForCoDozent.find(x => x.id === e.target.value); if (u) addCoDozent(u.id, anzeigeName(u)); e.target.value = '' } }}
                          style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--lbf-input-bg)', fontSize: 13, color: 'var(--lbf-text)', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                          <option value="">+ Co-Dozent einladen …</option>
                          {availableUsersForCoDozent.map(u => <option key={u.id} value={u.id}>{anzeigeName(u)}</option>)}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Aufgaben aufteilen */}
                  <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>Aufgaben aufteilen</div>
                    {dozentAufgaben.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                        {dozentAufgaben.map(a => (
                          <div key={a.id} style={{ background: 'var(--lbf-card)', borderRadius: 10, padding: '11px 14px', display: 'flex', alignItems: 'flex-start', gap: 10, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                            <button onClick={() => toggleDozentAufgabe(a.id)} style={{ width: 20, height: 20, borderRadius: 6, border: `2px solid ${a.done ? '#16a34a' : 'rgba(var(--lbf-rot-rgb),0.25)'}`, background: a.done ? '#16a34a' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flexShrink: 0, marginTop: 2 }}>
                              {a.done && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}
                            </button>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 14, color: a.done ? 'var(--warm-gray)' : 'var(--lbf-text)', textDecoration: a.done ? 'line-through' : 'none', lineHeight: 1.4 }}>{a.text}</div>
                              {a.assignee_name && (
                                <div style={{ fontSize: 10, color: 'var(--lbf-akzent)', fontWeight: 700, marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                  {a.assignee_name}
                                </div>
                              )}
                            </div>
                            <button onClick={() => deleteDozentAufgabe(a.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-gray)', padding: 2, flexShrink: 0 }}>
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <input value={newAufgabeText} onChange={e => setNewAufgabeText(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDozentAufgabe() } }}
                        placeholder="Neue Aufgabe beschreiben …"
                        style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--lbf-input-bg)', fontSize: 14, color: 'var(--lbf-text)', outline: 'none', fontFamily: 'inherit' }} />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <select value={newAufgabeAssignee} onChange={e => setNewAufgabeAssignee(e.target.value)}
                          style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--lbf-input-bg)', fontSize: 13, color: 'var(--lbf-text)', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                          <option value="">Zuständig: Kein</option>
                          {dozentTeam.map((d, i) => <option key={d.user_id || i} value={d.user_id}>{d.name}</option>)}
                        </select>
                        <button onClick={addDozentAufgabe} disabled={!newAufgabeText.trim()}
                          style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: newAufgabeText.trim() ? 'var(--lbf-akzent-grund)' : 'rgba(var(--lbf-rot-rgb),0.1)', color: newAufgabeText.trim() ? '#fff' : 'var(--warm-gray)', fontWeight: 700, fontSize: 13, cursor: newAufgabeText.trim() ? 'pointer' : 'default', fontFamily: 'inherit' }}>
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Persönliche Checkliste */}
                  <div>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 2 }}>Checkliste des Termins</div>
                    <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--warm-gray)', marginBottom: 10 }}>Sehen und ändern alle, die die Ausbildungen verwalten.</div>
                    {dozentTodos.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
                        {dozentTodos.map(td => (
                          <div key={td.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--lbf-card)', borderRadius: 10, boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                            <button onClick={() => toggleTodo(td.id)} style={{ width: 20, height: 20, borderRadius: 6, border: `2px solid ${td.done ? '#16a34a' : 'rgba(var(--lbf-rot-rgb),0.25)'}`, background: td.done ? '#16a34a' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flexShrink: 0 }}>
                              {td.done && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}
                            </button>
                            <span style={{ flex: 1, fontSize: 14, color: td.done ? 'var(--warm-gray)' : 'var(--lbf-text)', textDecoration: td.done ? 'line-through' : 'none' }}>{td.text}</span>
                            <button onClick={() => deleteTodo(td.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-gray)', padding: 2 }}>
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input value={newTodoText} onChange={e => setNewTodoText(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTodo() } }}
                        placeholder="Punkt für die Checkliste …"
                        style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', background: 'var(--lbf-input-bg)', fontSize: 14, color: 'var(--lbf-text)', outline: 'none', fontFamily: 'inherit' }} />
                      <button onClick={addTodo} disabled={!newTodoText.trim()}
                        style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: newTodoText.trim() ? 'var(--lbf-akzent-grund)' : 'rgba(var(--lbf-rot-rgb),0.1)', color: newTodoText.trim() ? '#fff' : 'var(--warm-gray)', fontWeight: 700, fontSize: 13, cursor: newTodoText.trim() ? 'pointer' : 'default', fontFamily: 'inherit' }}>
                        +
                      </button>
                    </div>
                  </div>

                </div>
              )}

            </div>

            {/* Bottom tab bar */}
            <div style={{ background: 'var(--lbf-card)', borderTop: '0.5px solid var(--lbf-border)', display: 'flex', paddingBottom: 'env(safe-area-inset-bottom)', flexShrink: 0 }}>
              {TABS.map(tab => {
                const active = terminDetailTab === tab.key
                return (
                  <button key={tab.key} onClick={() => setTerminDetailTab(tab.key as any)}
                    style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '10px 4px 8px', border: 'none', background: 'none', cursor: 'pointer', borderTop: active ? '2px solid var(--lbf-akzent)' : '2px solid transparent', color: active ? 'var(--lbf-akzent)' : 'var(--warm-gray)', fontFamily: 'inherit' }}>
                    {tab.icon}
                    <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })()}

      {/* BEITRAG BUCH-EDITOR — Buchseite bleibt papierhell (#fffef9), Farben darin bewusst hart */}
      {showBeitragModal && (() => {
        const TOTAL_PAGES = bookPages.length + 1
        const isTagsPage = bookPageIdx === bookPages.length
        const isFirstPage = bookPageIdx === 0
        const canPrev = bookPageIdx > 0
        const canNext = bookPageIdx < TOTAL_PAGES - 1
        const currentPage = isTagsPage ? null : bookPages[bookPageIdx]
        const pageLabel = isTagsPage ? 'Tags' : bookPageIdx === 0 ? 'Titelseite' : `Seite ${bookPageIdx + 1}`

        const goPage = (dir: 1 | -1) => {
          const next = bookPageIdx + dir
          if (next < 0 || next >= TOTAL_PAGES) return
          setBookDir(dir); setBookPageIdx(next); setShowBlockPicker(false)
        }

        const addBlock = (type: EditorBlock['type']) => {
          setShowBlockPicker(false)
          const newBlock: EditorBlock = { id: Math.random().toString(36).slice(2,9), type, text: '', imageFile: null, imagePreview: null, videoUrl: '', quizFrage: '', quizAntworten: ['', '', '', ''], quizRichtige: 0 }
          setBookPages(prev => {
            const pages = [...prev]
            const idx = Math.min(bookPageIdx, pages.length - 1)
            if (idx < 0) return [{ id: Math.random().toString(36).slice(2,9), blocks: [newBlock] }]
            pages[idx] = { ...pages[idx], blocks: [...pages[idx].blocks, newBlock] }
            return pages
          })
        }

        const removeBlock = (blockId: string) => {
          setBookPages(prev => prev.map(p => ({ ...p, blocks: p.blocks.filter(b => b.id !== blockId) })))
        }

        const updateBlock = (blockId: string, updates: Partial<EditorBlock>) => {
          setBookPages(prev => prev.map(p => ({ ...p, blocks: p.blocks.map(b => b.id === blockId ? { ...b, ...updates } : b) })))
        }

        const addPage = () => {
          const newPage: EditorPage = { id: Math.random().toString(36).slice(2,9), blocks: [] }
          setBookPages(prev => { const pages = [...prev]; pages.splice(bookPageIdx + 1, 0, newPage); return pages })
          setBookDir(1); setBookPageIdx(bookPageIdx + 1)
        }

        const removePage = (idx: number) => {
          if (bookPages.length <= 1) return
          setBookPages(prev => prev.filter((_, i) => i !== idx))
          setBookPageIdx(prev => Math.max(0, Math.min(prev, bookPages.length - 2)))
        }

        const renderBlock = (block: EditorBlock) => {
          return (
            <div key={block.id} style={{ marginBottom: 14, position: 'relative' }}>
              <button onClick={() => removeBlock(block.id)}
                style={{ position: 'absolute', top: 0, right: 0, zIndex: 5, width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'rgba(96,8,18,0.08)', color: '#8a7a68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, lineHeight: 1 }}>×</button>

              {block.type === 'text' && (
                <TextBlockEditor key={block.id} initialText={block.text} onUpdate={html => updateBlock(block.id, { text: html })} />
              )}

              {block.type === 'bild' && <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#7c2d12', textTransform: 'uppercase' as const, letterSpacing: '0.18em' }}>Bild</div>
                  {block.imagePreview && (
                    <button onClick={() => setBeitragForm(prev => ({ ...prev, coverBlockId: prev.coverBlockId === block.id ? null : block.id }))}
                      style={{ marginLeft: 'auto', marginRight: 26, display: 'flex', alignItems: 'center', gap: 4, background: beitragForm.coverBlockId === block.id ? beitragForm.color : 'rgba(96,8,18,0.06)', border: 'none', borderRadius: 99, padding: '3px 9px', cursor: 'pointer', fontFamily: 'inherit' }}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill={beitragForm.coverBlockId === block.id ? '#fff' : '#600812'} stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                      <span style={{ fontSize: 10, fontWeight: 700, color: beitragForm.coverBlockId === block.id ? '#fff' : '#600812' }}>Titelbild</span>
                    </button>
                  )}
                </div>
                {block.imagePreview ? (
                  <div style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', marginRight: 26 }}>
                    <img src={block.imagePreview} alt="" style={{ width: '100%', maxHeight: 180, objectFit: 'cover', display: 'block' }} />
                    <button type="button" onClick={() => updateBlock(block.id, { imageFile: null, imagePreview: null, bildDatei: undefined, bildAdresse: undefined })}
                      style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.6)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, zIndex: 3 }}>×</button>
                  </div>
                ) : (
                  <div style={{ marginRight: 26 }}>
                    <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 72, border: '1.5px dashed rgba(96,8,18,0.18)', borderRadius: 8, cursor: 'pointer', gap: 5, background: 'rgba(96,8,18,0.02)' }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(96,8,18,0.3)" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                      <span style={{ fontSize: 11, color: '#8a7a68', fontStyle: 'italic' }}>Bild hochladen</span>
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) updateBlock(block.id, { imageFile: f, imagePreview: URL.createObjectURL(f), bildDatei: undefined, bildAdresse: undefined }) }} />
                    </label>
                  </div>
                )}
              </div>}

              {block.type === 'video' && <div style={{ marginRight: 26 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#065f46', textTransform: 'uppercase' as const, letterSpacing: '0.18em', marginBottom: 6 }}>Video</div>
                <input value={block.videoUrl} onChange={e => updateBlock(block.id, { videoUrl: e.target.value })} placeholder="YouTube-URL…"
                  style={{ width: '100%', border: 'none', borderBottom: '1px solid rgba(96,8,18,0.15)', outline: 'none', background: 'transparent', fontSize: 14, color: '#1a0e08', fontFamily: 'inherit', padding: '3px 0', marginBottom: 8, boxSizing: 'border-box' as const }} />
                {block.videoUrl.trim() && (() => {
                  // Eingebettet nur YouTube und Vimeo mit neu gebauter Adresse (video.ts), nie die Eingabe selbst
                  const v = videoErkennen(block.videoUrl)
                  if (v && v.art !== 'link') return (
                    <div style={{ position: 'relative', paddingBottom: '50%', background: '#000', borderRadius: 6, overflow: 'hidden' }}>
                      <iframe src={v.einbettung} sandbox={RAHMEN_SANDBOX} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }} allowFullScreen />
                    </div>
                  )
                  return (
                    <div style={{ fontSize: 12, fontStyle: 'italic', color: v ? '#8a7a68' : '#dc2626' }}>
                      {v ? 'Kein YouTube- oder Vimeo-Video: erscheint in der Lernbar als Link.' : 'Adresse ungültig: nur YouTube, Vimeo oder eine Adresse mit https://'}
                    </div>
                  )
                })()}
              </div>}

              {block.type === 'quiz' && <div style={{ marginRight: 26 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#1e3a8a', textTransform: 'uppercase' as const, letterSpacing: '0.18em', marginBottom: 6 }}>Quiz</div>
                <textarea value={block.quizFrage} onChange={e => updateBlock(block.id, { quizFrage: e.target.value })} placeholder="Frage…" rows={2}
                  style={{ width: '100%', resize: 'none', border: 'none', borderBottom: '0.5px solid rgba(96,8,18,0.12)', outline: 'none', background: 'transparent', fontSize: 15, fontWeight: 600, color: '#1a0e08', lineHeight: 1.4, fontFamily: 'inherit', padding: '0 0 5px', boxSizing: 'border-box' as const, marginBottom: 8 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {block.quizAntworten.map((a, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <button onClick={() => updateBlock(block.id, { quizRichtige: idx })}
                        style={{ width: 17, height: 17, borderRadius: '50%', border: `2px solid ${block.quizRichtige === idx ? '#16a34a' : 'rgba(96,8,18,0.2)'}`, background: block.quizRichtige === idx ? '#16a34a' : 'transparent', flexShrink: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {block.quizRichtige === idx && <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#fff' }} />}
                      </button>
                      <input value={a} onChange={e => { const arr = [...block.quizAntworten] as [string,string,string,string]; arr[idx] = e.target.value; updateBlock(block.id, { quizAntworten: arr }) }} placeholder={`Antwort ${idx + 1}…`}
                        style={{ flex: 1, border: 'none', borderBottom: '0.5px solid rgba(96,8,18,0.08)', outline: 'none', background: 'transparent', fontSize: 13, color: '#1a0e08', fontFamily: 'inherit', padding: '3px 0' }} />
                    </div>
                  ))}
                </div>
              </div>}
            </div>
          )
        }

        const renderPageContent = () => {
          if (isTagsPage) return (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '12px 20px 12px 26px', overflowY: 'auto' }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: '#600812', textTransform: 'uppercase' as const, letterSpacing: '0.2em', marginBottom: 10 }}>
                Tags <span style={{ fontWeight: 400, color: '#8a7a68', textTransform: 'none' as const, letterSpacing: 0, fontSize: 10 }}>(kommagetrennt)</span>
              </div>
              <input value={beitragForm.tags} onChange={e => setBeitragForm(prev => ({ ...prev, tags: e.target.value }))} placeholder="Reanimation, XABCDE, Beatmung…"
                style={{ border: 'none', borderBottom: '1px solid rgba(96,8,18,0.15)', outline: 'none', background: 'transparent', fontSize: 14, color: '#1a0e08', fontFamily: 'inherit', padding: '4px 0', width: '100%', marginBottom: 14 }} />
              {beitragForm.tags.split(',').map(t => t.trim()).filter(Boolean).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {beitragForm.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => (
                    <span key={t} style={{ fontSize: 12, fontStyle: 'italic', fontWeight: 700, color: '#600812', background: 'rgba(96,8,18,0.07)', borderRadius: 99, padding: '3px 10px' }}>#{t}</span>
                  ))}
                </div>
              )}
              {/* File attachments */}
              <div style={{ borderTop: '0.5px solid rgba(96,8,18,0.1)', paddingTop: 14 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#600812', textTransform: 'uppercase' as const, letterSpacing: '0.2em', marginBottom: 10 }}>
                  Dateien <span style={{ fontWeight: 400, color: '#8a7a68', textTransform: 'none' as const, letterSpacing: 0, fontSize: 10 }}>(PDF, Dokumente)</span>
                </div>
                {/* Existing files when editing */}
                {editingBeitragId && (() => { const rawD = beitraege.find(b => b.id === editingBeitragId)?.dateien; const existing: string[] = Array.isArray(rawD) ? rawD : (rawD ? [rawD as string] : []); return existing.length > 0 ? (
                  <div style={{ marginBottom: 8 }}>
                    {existing.map((f, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 0', fontSize: 12, color: '#8a7a68' }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{f}</span>
                        <span style={{ flexShrink: 0, fontSize: 10, color: 'rgba(139,113,90,0.6)' }}>vorhanden</span>
                      </div>
                    ))}
                  </div>
                ) : null })()}
                {/* Newly added files */}
                {pdfFiles.map((f, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#600812" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <span style={{ flex: 1, fontSize: 13, color: '#1a0e08', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{f.name}</span>
                    <button onClick={() => setPdfFiles(prev => prev.filter((_, j) => j !== i))}
                      style={{ flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer', color: '#8a7a68', padding: 2, display: 'flex', alignItems: 'center' }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                  </div>
                ))}
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', padding: '6px 0', marginTop: 4 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#600812" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#600812', fontFamily: 'inherit' }}>Datei hinzufügen</span>
                  <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.png,.jpg,.jpeg" multiple style={{ display: 'none' }}
                    onChange={e => { const files = Array.from(e.target.files || []); if (files.length) setPdfFiles(prev => [...prev, ...files]); e.target.value = '' }} />
                </label>
              </div>
            </div>
          )
          return (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {isFirstPage && (
                <div style={{ padding: '10px 20px 0 26px', flexShrink: 0 }}>
                  <textarea autoFocus value={beitragForm.titel} onChange={e => setBeitragForm(prev => ({ ...prev, titel: e.target.value }))} placeholder="Titel des Beitrags…" rows={2}
                    style={{ width: '100%', resize: 'none', border: 'none', borderBottom: '0.5px solid rgba(96,8,18,0.12)', outline: 'none', background: 'transparent', fontStyle: 'italic', fontWeight: 700, fontSize: 19, color: '#1a0e08', lineHeight: 1.3, fontFamily: "'Atkinson Hyperlegible', Inter, sans-serif", padding: '0 0 8px', boxSizing: 'border-box' as const }} />
                  <div style={{ paddingBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <button onClick={() => setBeitragForm(prev => ({ ...prev, gepinnt: !prev.gepinnt }))}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>
                      <div style={{ width: 15, height: 15, borderRadius: 3, border: `1.5px solid ${beitragForm.gepinnt ? beitragForm.color : 'rgba(96,8,18,0.2)'}`, background: beitragForm.gepinnt ? beitragForm.color : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {beitragForm.gepinnt && <svg width="8" height="8" viewBox="0 0 24 24" fill="white"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5v6h2v-6h5v-2l-2-2z"/></svg>}
                      </div>
                      <span style={{ fontSize: 11, color: beitragForm.gepinnt ? '#1a0e08' : '#8a7a68' }}>{beitragForm.gepinnt ? 'Angepinnt' : 'Anpinnen'}</span>
                    </button>
                    <button onClick={generateBookViaAi} disabled={generatingBook || !beitragForm.titel.trim()}
                      title="Erstellt aus dem Titel einen kompletten Buch-Entwurf (Seiten + Quiz) — danach fachlich prüfen"
                      style={{ display: 'flex', alignItems: 'center', gap: 6, border: '1.5px solid rgba(96,8,18,0.18)', background: 'rgba(96,8,18,0.03)', color: '#600812', borderRadius: 8, padding: '6px 10px', fontSize: 11, fontWeight: 700, cursor: generatingBook || !beitragForm.titel.trim() ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: !beitragForm.titel.trim() ? 0.5 : 1 }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"/></svg>
                      {generatingBook ? 'KI schreibt…' : 'Buch mit KI erstellen'}
                    </button>
                  </div>
                  {/* Farbauswahl */}
                  <div style={{ display: 'flex', gap: 7, paddingBottom: 8, flexWrap: 'wrap' as const }}>
                    {[['#600812','#3d0408'],['#1a0e08','#0a0503'],['#1e3a8a','#0f1e4a'],['#065f46','#033422'],['#7c2d12','#4a1a0a'],['#4a044e','#280229'],['#134e4a','#082b28'],['#713f12','#3d2209']].map(([c]) => (
                      <button key={c} onClick={() => setBeitragForm(prev => ({ ...prev, color: c }))}
                        style={{ width: 20, height: 20, borderRadius: '50%', border: 'none', background: c, cursor: 'pointer', flexShrink: 0, boxShadow: beitragForm.color === c ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : '0 1px 3px rgba(0,0,0,0.2)' }} />
                    ))}
                  </div>
                  {/* Musterauswahl */}
                  <div style={{ display: 'flex', gap: 6, paddingBottom: 4, flexWrap: 'wrap' as const }}>
                    {([null, 'diamante', 'venezia', 'marmo', 'trama', 'fiorentino', 'capitone'] as const).map(p => {
                      const pat = getPatternBg(p)
                      const sel = beitragForm.pattern === p
                      return (
                        <button key={String(p)} onClick={() => setBeitragForm(prev => ({ ...prev, pattern: p }))}
                          title={p || 'Kein Muster'}
                          style={{ width: 22, height: 28, borderRadius: 3, border: 'none', background: beitragForm.color, cursor: 'pointer', flexShrink: 0, position: 'relative' as const, overflow: 'hidden', boxShadow: sel ? `0 0 0 2px #fff, 0 0 0 4px ${beitragForm.color}` : '0 1px 3px rgba(0,0,0,0.2)' }}>
                          {pat && <div style={{ position: 'absolute' as const, inset: 0, backgroundImage: pat.backgroundImage, backgroundSize: pat.backgroundSize || 'auto', pointerEvents: 'none' }} />}
                          {!p && <div style={{ position: 'absolute' as const, inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 9, fontWeight: 700 }}>—</span></div>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              <div style={{ flex: 1, overflowY: 'auto', padding: '8px 20px 4px 26px' }}>
                {currentPage && currentPage.blocks.map(block => renderBlock(block))}
                {!showBlockPicker ? (
                  <button onClick={() => setShowBlockPicker(true)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0 10px', color: '#8a7a68', fontFamily: 'inherit', fontSize: 12 }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                    Block hinzufügen
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 5, paddingBottom: 10, flexWrap: 'wrap' as const }}>
                    {(['text', 'bild', 'video', 'quiz'] as const).map(t => (
                      <button key={t} onClick={() => addBlock(t)}
                        style={{ padding: '5px 11px', borderRadius: 20, border: '1.5px solid rgba(96,8,18,0.18)', background: 'rgba(96,8,18,0.04)', color: '#600812', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', textTransform: 'uppercase' as const, letterSpacing: '0.06em' }}>
                        {t === 'bild' ? 'Bild' : t === 'quiz' ? 'Quiz' : t === 'video' ? 'Video' : 'Text'}
                      </button>
                    ))}
                    <button onClick={() => setShowBlockPicker(false)}
                      style={{ padding: '5px 11px', borderRadius: 20, border: '1.5px solid rgba(96,8,18,0.1)', background: 'transparent', color: '#8a7a68', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>✕</button>
                  </div>
                )}
              </div>
            </div>
          )
        }

        return (
          <>
            <div onClick={resetBeitragForm} style={{ position: 'fixed', inset: 0, background: 'rgba(20,10,6,0.8)', zIndex: 500 }} />
            <div style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: 'min(calc(100vw - 32px), 420px)', height: 'min(88dvh, 620px)', zIndex: 501, background: '#fffef9', borderRadius: 3, boxShadow: '0 30px 90px rgba(0,0,0,0.5), -6px 0 18px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden', animation: 'bookOpen 0.32s cubic-bezier(0.22,1,0.36,1)' }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 9, zIndex: 10, pointerEvents: 'none', background: `linear-gradient(to right, ${beitragForm.color}, ${beitragForm.color}88 60%, transparent)` }} />
              {beitragForm.pattern && (() => { const pp = getPatternBg(beitragForm.pattern); return pp ? <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 9, zIndex: 11, pointerEvents: 'none', backgroundImage: pp.backgroundImage, backgroundSize: pp.backgroundSize || 'auto' }} /> : null })()}
              <div style={{ position: 'absolute', left: 9, top: 0, bottom: 0, width: 22, zIndex: 10, pointerEvents: 'none', background: 'linear-gradient(to right, rgba(0,0,0,0.09), transparent)' }} />
              <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 12, zIndex: 10, pointerEvents: 'none', background: 'linear-gradient(to left, rgba(0,0,0,0.06), transparent)' }} />
              <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 20 }}>
                <button onClick={resetBeitragForm} style={{ background: 'rgba(96,8,18,0.07)', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#8a7a68' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
              <div style={{ paddingLeft: 26, paddingRight: 40, paddingTop: 12, paddingBottom: 4, flexShrink: 0, zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 9, color: '#8a7a68', fontStyle: 'italic' }}>{pageLabel}</div>
                {!isFirstPage && !isTagsPage && bookPages.length > 1 && (
                  <button onClick={() => removePage(bookPageIdx)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 20px 0 0', color: 'rgba(96,8,18,0.3)', display: 'flex', alignItems: 'center' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>
                  </button>
                )}
              </div>
              <div key={`ep-${bookPageIdx}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', animation: `pageIn${bookDir >= 0 ? 'R' : 'L'} 0.2s ease-out` }}>
                {renderPageContent()}
              </div>
              <div style={{ flexShrink: 0, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', borderTop: '0.5px solid rgba(96,8,18,0.08)', background: '#fffef9', zIndex: 5 }}>
                <button onClick={() => goPage(-1)} disabled={!canPrev}
                  style={{ width: 32, height: 32, borderRadius: '50%', border: 'none', background: canPrev ? 'rgba(96,8,18,0.07)' : 'transparent', color: canPrev ? '#600812' : 'rgba(96,8,18,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canPrev ? 'pointer' : 'default' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  {Array.from({ length: TOTAL_PAGES }).map((_, i) => (
                    <div key={i} onClick={() => { setBookDir(i > bookPageIdx ? 1 : -1); setBookPageIdx(i); setShowBlockPicker(false) }}
                      style={{ width: i === bookPageIdx ? 20 : 6, height: 6, borderRadius: 3, background: i === bookPageIdx ? '#600812' : 'rgba(96,8,18,0.14)', cursor: 'pointer', transition: 'width 0.22s, background 0.22s' }} />
                  ))}
                  {!isTagsPage && (
                    <button onClick={addPage}
                      style={{ width: 22, height: 22, borderRadius: '50%', border: '1.5px solid rgba(96,8,18,0.2)', background: 'transparent', color: '#600812', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', marginLeft: 2 }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    </button>
                  )}
                </div>
                {canNext ? (
                  <button onClick={() => goPage(1)}
                    style={{ width: 32, height: 32, borderRadius: '50%', border: 'none', background: 'rgba(96,8,18,0.07)', color: '#600812', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                  </button>
                ) : (
                  <button onClick={saveBeitrag} disabled={savingBeitrag || !beitragForm.titel.trim()}
                    style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: savingBeitrag || !beitragForm.titel.trim() ? 'rgba(96,8,18,0.12)' : '#600812', color: '#fff', fontWeight: 700, fontSize: 13, cursor: savingBeitrag || !beitragForm.titel.trim() ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: !beitragForm.titel.trim() ? 0.6 : 1 }}>
                    {savingBeitrag ? 'Speichert…' : editingBeitragId ? 'Speichern' : 'Veröffentlichen'}
                  </button>
                )}
              </div>
            </div>
            <style>{`@keyframes bookOpen{from{opacity:0;transform:translate(-50%,-50%) scale(0.9) perspective(800px) rotateY(-6deg)}to{opacity:1;transform:translate(-50%,-50%) scale(1) perspective(800px) rotateY(0)}}@keyframes pageInR{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}@keyframes pageInL{from{opacity:0;transform:translateX(-28px)}to{opacity:1;transform:none}}`}</style>
          </>
        )
      })()}

      {/* ADD/EDIT TERMIN MODAL */}
      {showAddTerminModal && (
        <div className="modal show" onClick={() => setShowAddTerminModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>{terminForm.id ? 'Termin bearbeiten' : 'Termin hinzufügen'}</h3>
            
            <div className="field">
              <label>Name *</label>
              <input
                type="text"
                value={terminForm.name}
                onChange={(e) => handleTerminNameChange(e.target.value)}
                placeholder="z.B. Sanitätsausbildung Gruppe A"
                autoFocus
              />
              {konzeptSuggestions.length > 0 && (
                <div style={{marginTop: '6px', background: 'var(--lbf-info-grund-3)', border: '1px solid var(--lbf-info-rand-3)', borderRadius: '8px', padding: '8px'}}>
                  <div style={{fontSize: '12px', color: 'var(--lbf-info-text-4)', fontWeight: 600, marginBottom: '6px'}}>
                    Passende Konzepte gefunden:
                  </div>
                  {konzeptSuggestions.map(k => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => { setTerminForm(prev => ({ ...prev, konzept_id: k.id })); setKonzeptSuggestions([]) }}
                      style={{display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', marginBottom: '4px', background: terminForm.konzept_id === k.id ? '#0ea5e9' : 'var(--bg-card)', color: terminForm.konzept_id === k.id ? 'var(--btn-dark-text)' : 'var(--text)', border: '1px solid var(--border)', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontFamily: 'inherit'}}
                    >
                      {terminForm.konzept_id === k.id ? '✓ ' : ''}{k.name}
                      {k.beschreibung && <span style={{color: terminForm.konzept_id === k.id ? 'rgba(255,255,255,0.8)' : 'var(--text-secondary)', marginLeft: '6px'}}>— {k.beschreibung.slice(0, 60)}{k.beschreibung.length > 60 ? '…' : ''}</span>}
                    </button>
                  ))}
                </div>
              )}
              {terminForm.konzept_id && (
                <div style={{marginTop: '6px', fontSize: '12px', color: '#16a34a', display: 'flex', alignItems: 'center', gap: '4px'}}>
                  ✓ Konzept verknüpft: <strong>{konzepte.find(k => k.id === terminForm.konzept_id)?.name}</strong>
                  <button type="button" onClick={() => setTerminForm(prev => ({ ...prev, konzept_id: '' }))} style={{background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', marginLeft: '4px'}}>✕</button>
                </div>
              )}
            </div>
            
            <div className="field">
              <label>Beschreibung</label>
              <textarea
                value={terminForm.description}
                onChange={(e) => setTerminForm({ ...terminForm, description: e.target.value })}
                rows={3}
                placeholder="Optional"
              />
            </div>
            
            <div className="field">
              <label>Startdatum *</label>
              <input
                type="datetime-local"
                value={terminForm.start_datetime}
                onChange={(e) => setTerminForm({ ...terminForm, start_datetime: e.target.value })}
              />
            </div>
            
            <div className="field">
              <label>Enddatum</label>
              <input
                type="datetime-local"
                value={terminForm.end_datetime}
                onChange={(e) => setTerminForm({ ...terminForm, end_datetime: e.target.value })}
              />
            </div>
            
            <div className="field">
              <label>Ort</label>
              <input
                type="text"
                value={terminForm.location}
                onChange={(e) => setTerminForm({ ...terminForm, location: e.target.value })}
                placeholder="z.B. Schulungsraum 1"
              />
            </div>
            
            <div className="field">
              <label>Dozent</label>
              <select
                value={terminForm.dozent_id || ''}
                onChange={e => {
                  const uid = e.target.value
                  const u = allUsers.find((u: any) => u.id === uid)
                  setTerminForm({ ...terminForm, dozent_id: uid, dozent: u ? anzeigeName(u) : '' })
                }}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', background: 'var(--lbf-card)', color: 'var(--lbf-text)', fontFamily: 'inherit', fontSize: 14 }}
              >
                <option value="">— Kein Dozent —</option>
                {/* Nur aktive Konten, die die Ausbildungen verwalten dürfen (rechte.ts); der bisherige bleibt sichtbar */}
                {(() => {
                  const wahl = dozentenAuswahl(allUsers, user?.organization_id)
                  const bisher = terminForm.dozent_id && !wahl.some(u => u.id === terminForm.dozent_id) ? allUsers.find((u: any) => u.id === terminForm.dozent_id) : null
                  return [...(bisher ? [bisher] : []), ...wahl].map((u: any) => <option key={u.id} value={u.id}>{anzeigeName(u)}</option>)
                })()}
              </select>
              {terminForm.dozent && (
                <div style={{ fontSize: 12, color: 'var(--warm-gray)', marginTop: 4, fontStyle: 'italic' }}>{terminForm.dozent}</div>
              )}
            </div>
            
            <div className="field">
              <label>Max. Teilnehmer</label>
              {/* Als Text geführt: leer heißt ohne Grenze, geprüft wird beim Speichern (nie NaN) */}
              <input
                type="number"
                inputMode="numeric"
                value={terminForm.max_teilnehmer}
                onChange={(e) => setTerminForm({ ...terminForm, max_teilnehmer: e.target.value })}
                min="0"
                placeholder="Ohne Grenze"
              />
            </div>
            
            <div className="field">
              <label>Status</label>
              <select 
                value={terminForm.status}
                onChange={(e) => setTerminForm({ ...terminForm, status: e.target.value as any })}
              >
                <option value="geplant">Geplant</option>
                <option value="laufend">Laufend</option>
                <option value="abgeschlossen">Abgeschlossen</option>
                <option value="abgesagt">Abgesagt</option>
              </select>
            </div>
            
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowAddTerminModal(false)}>
                Abbrechen
              </button>
              <button className="btn primary" onClick={saveTermin} disabled={laeuft === 'termin'}>
                {laeuft === 'termin' ? 'Wird gespeichert…' : terminForm.id ? 'Speichern' : 'Erstellen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TEILNEHMER DETAIL MODAL */}
      {showTeilnehmerDetailModal && selectedTeilnehmerDetail && (() => {
        const t = selectedTeilnehmerDetail
        const aktuellesJahrDetail = new Date().getFullYear()
        const alleJahre = [...new Set(
          terminTeilnehmer
            .filter(tt => tt.teilnehmer_id === t.id)
            .map(tt => {
              const termin = termine.find(tr => tr.id === tt.termin_id)
              return termin ? parseDate(termin.start_datetime).getFullYear() : null
            })
            .filter(Boolean) as number[]
        )].sort((a, b) => b - a)
        if (!alleJahre.includes(aktuellesJahrDetail)) alleJahre.unshift(aktuellesJahrDetail)

        const renderJahrBlock = (jahr: number, isArchiv: boolean) => {
          const jahresTermineFiltered = termine
            .filter(tr => parseDate(tr.start_datetime).getFullYear() === jahr)
            .sort((a, b) => parseDate(a.start_datetime).getTime() - parseDate(b.start_datetime).getTime())
          const statusConfig: {[k:string]: {label:string, bg:string, color:string}} = {
            da:           {label: 'Da',           bg: 'var(--lbf-ok-grund-2)', color: 'var(--lbf-ok-text)'},
            krank:        {label: 'Krank',         bg: 'var(--lbf-warn-grund-4)', color: 'var(--lbf-warn-text)'},
            entschuldigt: {label: 'Entschuldigt',  bg: 'var(--lbf-info-grund-2)', color: 'var(--lbf-info-text-2)'},
            fehlend:      {label: 'Fehlend',       bg: 'var(--lbf-fehler-grund-2)', color: 'var(--lbf-fehler-text)'},
            zugesagt:     {label: 'Zugesagt',      bg: 'var(--lbf-ok-grund-3)', color: 'var(--lbf-ok-text-3)'},
            abgesagt:     {label: 'Abgesagt',      bg: 'var(--lbf-rosa-grund)', color: 'var(--lbf-rosa-text)'},
            eingeladen:   {label: 'Eingeladen',    bg: 'var(--bg-subtle)', color: 'var(--text-secondary)'},
          }

          return (
            <div key={jahr} style={{marginBottom: isArchiv ? '24px' : '0'}}>
              {/* Jahr-Header */}
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '14px'}}>
                <div style={{fontWeight: 700, fontSize: '15px'}}>{jahr}</div>
              </div>

              {/* Termin-Liste */}
              {jahresTermineFiltered.length === 0 ? (
                <div style={{color: 'var(--text-secondary)', fontSize: '13px'}}>Keine Termine in diesem Jahr</div>
              ) : (
                <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                  {jahresTermineFiltered.map(termin => {
                    // Anwesenheit vor Zu- oder Absage, aus derselben Rechnung wie Detailseite und Jahresplan
                    const pr = personAmTermin(rueckmeldungen.get(termin.id), t.id)
                    const st = pr ? (pr.anwesenheit || pr.zusage) : undefined
                    const cfg = st ? statusConfig[st] : null
                    return (
                      <div key={termin.id} style={{display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', background: 'var(--bg-subtle)', borderRadius: '8px', border: '1px solid var(--border)'}}>
                        <div style={{fontSize: '12px', color: 'var(--text-secondary)', minWidth: '40px', fontWeight: 600}}>
                          {fmtDayMonth(termin.start_datetime)}
                        </div>
                        <div style={{flex: 1, fontSize: '14px'}}>{termin.name}</div>
                        {cfg ? (
                          <span style={{padding: '3px 10px', borderRadius: '6px', background: cfg.bg, color: cfg.color, fontWeight: 700, fontSize: '12px'}}>{cfg.label}</span>
                        ) : (
                          <span style={{padding: '3px 10px', borderRadius: '6px', background: 'var(--bg-subtle)', color: 'var(--text-secondary)', fontSize: '12px'}}>–</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        }

        const archivJahre = alleJahre.filter(j => j !== aktuellesJahrDetail)
        const myProgress = modulProgress.filter(p => p.teilnehmer_id === t.id)
        const myDone = myProgress.filter(p => p.abgeschlossen_am)
        const myTerminCount = terminTeilnehmer.filter(tt => tt.teilnehmer_id === t.id).length

        const tabs = [
          { key: 'uebersicht' as const, label: 'Übersicht' },
          { key: 'lernmodule' as const, label: `Lernmodule (${myProgress.length})` },
          { key: 'termine' as const, label: `Termine (${myTerminCount})` },
        ]

        return (
          <div className="modal show" onClick={() => setShowTeilnehmerDetailModal(false)}>
            <div className="modal-content large" onClick={e => e.stopPropagation()} style={{padding: 0, overflow: 'hidden'}}>
              {/* LBF header */}
              <div style={{background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', padding: '20px 24px 16px', position: 'relative', display: 'flex', alignItems: 'center', gap: 14}}>
                <div style={{width: 44, height: 44, borderRadius: '50%', background: 'var(--lbf-border-light)', border: '1.5px solid var(--lbf-akzent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontStyle: 'italic', fontWeight: 700, fontSize: 16, color: 'var(--lbf-akzent)', flexShrink: 0}}>
                  {initialen(t.vorname, t.nachname)}
                </div>
                <div style={{flex: 1, minWidth: 0, paddingRight: 80}}>
                  {(t.art === 'mitglied' || t.ausbildung_typ) && <div style={{fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--lbf-akzent)', marginBottom: 4}}>{t.art === 'mitglied' ? 'Mitglied' : t.ausbildung_typ}</div>}
                  <div style={{fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)'}}>{t.vorname} {t.nachname}</div>
                  {t.email && <div style={{fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginTop: 2}}>{t.email}</div>}
                </div>
                <div style={{position: 'absolute', top: 14, right: 14, display: 'flex', gap: 8}}>
                  {t.art === 'teilnehmer' && <button onClick={() => { setShowTeilnehmerDetailModal(false); openEditTeilnehmer(t) }} style={{background: 'rgba(var(--lbf-rot-rgb),0.06)', border: '0.5px solid rgba(var(--lbf-rot-rgb),0.15)', borderRadius: 8, padding: '6px 12px', color: 'var(--lbf-akzent)', cursor: 'pointer', fontWeight: 700, fontSize: 12, fontFamily: 'inherit'}}>Bearbeiten</button>}
                  <button onClick={() => setShowTeilnehmerDetailModal(false)} style={{background: 'rgba(var(--lbf-rot-rgb),0.06)', border: '0.5px solid var(--lbf-border)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', color: 'var(--warm-gray)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                </div>
              </div>

              {/* Tabs */}
              <div style={{display: 'flex', borderBottom: '0.5px solid rgba(var(--lbf-rot-rgb),0.1)', padding: '0 24px', background: 'var(--lbf-card)', overflowX: 'auto'}}>
                {tabs.map(tab => (
                  <button key={tab.key} onClick={() => setSelectedTeilnehmerTab(tab.key)} style={{
                    padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer',
                    fontSize: 12, fontWeight: 700, fontFamily: 'inherit', textTransform: 'uppercase' as const, letterSpacing: '0.06em',
                    color: selectedTeilnehmerTab === tab.key ? 'var(--lbf-akzent)' : 'var(--warm-gray)',
                    borderBottom: selectedTeilnehmerTab === tab.key ? '2px solid var(--lbf-akzent)' : '2px solid transparent',
                    marginBottom: '-0.5px', whiteSpace: 'nowrap' as const
                  }}>{tab.label}</button>
                ))}
              </div>

              {/* Tab body */}
              <div style={{overflowY: 'auto', maxHeight: '60vh', padding: '20px 28px'}}>

                {/* ÜBERSICHT */}
                {selectedTeilnehmerTab === 'uebersicht' && (
                  <div style={{display: 'flex', flexDirection: 'column', gap: '16px'}}>
                    <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px'}}>
                      {t.email && (
                        <div style={{background: 'var(--bg-subtle)', borderRadius: '8px', padding: '10px 14px'}}>
                          <div style={{fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '3px'}}>Email</div>
                          <div style={{fontSize: '13px'}}>{t.email}</div>
                        </div>
                      )}
                      {t.telefon && (
                        <div style={{background: 'var(--bg-subtle)', borderRadius: '8px', padding: '10px 14px'}}>
                          <div style={{fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '3px'}}>Telefon</div>
                          <div style={{fontSize: '13px'}}>{t.telefon}</div>
                        </div>
                      )}
                      {t.whatsapp && (
                        <div style={{background: 'var(--bg-subtle)', borderRadius: '8px', padding: '10px 14px'}}>
                          <div style={{fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '3px'}}>WhatsApp</div>
                          <div style={{fontSize: '13px'}}>{t.whatsapp}</div>
                        </div>
                      )}
                      <div style={{background: 'var(--bg-subtle)', borderRadius: '8px', padding: '10px 14px'}}>
                        <div style={{fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '3px'}}>Lernbar</div>
                        {t.art === 'mitglied'
                          ? <div style={{fontSize: '13px', color: 'var(--text-secondary)'}}>Mitglied: Zugang regelt die Benutzerverwaltung</div>
                          : <div style={{fontSize: '13px', color: t.lernbar_zugang_aktiv ? '#059669' : 'var(--text-secondary)', fontWeight: 600}}>{t.lernbar_zugang_aktiv ? 'Aktiv' : 'Inaktiv'}</div>}
                      </div>
                    </div>
                    {/* Link zum Passwort-Festlegen: nur Teilnehmer-Konten mit Lernbar und bekannter, echter Anmeldeadresse */}
                    {t.art === 'teilnehmer' && t.lernbar_zugang_aktiv && typeof t.konto.email === 'string' && emailGueltig(t.konto.email) && (
                      <div>
                        <button className="btn" disabled={laeuft === 'link'} onClick={() => passwortLinkSenden(t)}>
                          {laeuft === 'link' ? 'Wird gesendet…' : 'Passwort-Link senden'}
                        </button>
                        <div style={{fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px'}}>An {t.konto.email}: Damit legt die Person ihr Passwort selbst fest.</div>
                      </div>
                    )}
                    {t.notizen && (
                      <div style={{background: 'var(--lbf-warn-grund)', border: '1px solid #fde68a', borderRadius: '8px', padding: '12px 14px', fontSize: '13px', color: 'var(--lbf-warn-text)'}}>
                        {t.notizen}
                      </div>
                    )}
                  </div>
                )}

                {/* LERNMODULE */}
                {selectedTeilnehmerTab === 'lernmodule' && (
                  <div>
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px'}}>
                      <div style={{fontSize: '13px', fontWeight: 700, color: 'var(--text)'}}>Fortschritt</div>
                      <div style={{fontSize: '12px', color: 'var(--text-secondary)'}}>{myDone.length}/{myProgress.length} abgeschlossen</div>
                    </div>
                    {myProgress.length > 0 && (
                      <div style={{background: 'var(--border)', borderRadius: '6px', height: '8px', marginBottom: '16px'}}>
                        <div style={{background: 'var(--btn-dark)', borderRadius: '6px', height: '8px', width: `${myProgress.length > 0 ? Math.round((myDone.length/myProgress.length)*100) : 0}%`, transition: 'width 0.3s'}} />
                      </div>
                    )}
                    {myProgress.length === 0 ? (
                      <div style={{color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'center', padding: '24px 0'}}>Noch keinem Modul zugewiesen.</div>
                    ) : (
                      <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                        {myProgress.map(p => {
                          const mod = module.find(m => m.id === p.modul_id)
                          const isDone = !!p.abgeschlossen_am
                          return (
                            <div key={p.id} style={{display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '8px', background: isDone ? 'var(--lbf-ok-grund)' : '#f8fafc', border: `1px solid ${isDone ? '#bbf7d0' : '#e2e8f0'}`}}>
                              <div style={{width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0, background: isDone ? '#10b981' : '#cbd5e1'}} />
                              <div style={{flex: 1}}>
                                <div style={{fontSize: '13px', fontWeight: 600}}>{mod?.name || 'Unbekanntes Modul'}</div>
                                {isDone && p.abgeschlossen_am && (
                                  <div style={{fontSize: '11px', color: '#059669', marginTop: '1px'}}>Abgeschlossen am {fmtDate(p.abgeschlossen_am)}</div>
                                )}
                              </div>
                              <span style={{fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '4px', background: isDone ? 'var(--lbf-ok-grund-2)' : 'rgba(var(--lbf-rot-rgb),0.06)', color: isDone ? 'var(--lbf-ok-text-3)' : 'var(--warm-gray)'}}>
                                {isDone ? 'Fertig' : 'Offen'}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TERMINE */}
                {selectedTeilnehmerTab === 'termine' && (
                  <div>
                    {renderJahrBlock(aktuellesJahrDetail, false)}
                    {archivJahre.length > 0 && (
                      <details style={{marginTop: '24px'}}>
                        <summary style={{cursor: 'pointer', fontWeight: 700, fontSize: '14px', color: 'var(--text-secondary)', padding: '10px 0', borderTop: '1px solid var(--border)', listStyle: 'none', display: 'flex', alignItems: 'center', gap: '6px'}}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
                          Archiv ({archivJahre.length} {archivJahre.length === 1 ? 'Jahr' : 'Jahre'})
                        </summary>
                        <div style={{marginTop: '16px'}}>
                          {archivJahre.map(j => renderJahrBlock(j, true))}
                        </div>
                      </details>
                    )}
                  </div>
                )}
              </div>

              <div style={{padding: '14px 28px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end'}}>
                <button className="btn" onClick={() => setShowTeilnehmerDetailModal(false)}>Schließen</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ADD/EDIT TEILNEHMER MODAL */}
      {showAddTeilnehmerModal && (
        <div className="modal show" onClick={() => setShowAddTeilnehmerModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>{teilnehmerForm.id ? 'Teilnehmer bearbeiten' : 'Teilnehmer hinzufügen'}</h3>
            
            <div className="field">
              <label>Vorname *</label>
              <input
                type="text"
                value={teilnehmerForm.vorname}
                onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, vorname: e.target.value })}
                autoFocus
              />
            </div>
            
            <div className="field">
              <label>Nachname *</label>
              <input
                type="text"
                value={teilnehmerForm.nachname}
                onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, nachname: e.target.value })}
              />
            </div>
            
            <div className="field">
              <label>Email {teilnehmerForm.lernbar_zugang_aktiv && '*'}</label>
              <input
                type="email"
                value={teilnehmerForm.email}
                onChange={(e) => {
                  setTeilnehmerForm({ ...teilnehmerForm, email: e.target.value })
                  if (existingUserDetected) setExistingUserDetected(null)
                }}
                // Gesucht wird beim Verlassen des Felds, nicht bei jedem Tastendruck (pb.filter, nie in den Filter geklebt)
                onBlur={(e) => { if (!teilnehmerForm.id) checkExistingUser(e.target.value) }}
                placeholder={teilnehmerForm.lernbar_zugang_aktiv ? 'Erforderlich für Lernbar' : 'Optional'}
                style={{
                  borderColor: existingUserDetected ? '#22c55e' : undefined,
                  borderWidth: existingUserDetected ? '2px' : undefined
                }}
              />
              {existingUserDetected && !teilnehmerForm.id && (
                <div style={{
                  background: 'var(--lbf-ok-grund)',
                  border: '1px solid #86efac',
                  borderRadius: '6px',
                  padding: '10px',
                  marginTop: '8px',
                  fontSize: '13px',
                  color: 'var(--lbf-ok-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  <div>
                    <strong>Konto gefunden: {anzeigeName(existingUserDetected)}</strong><br/>
                    {istTeilnehmerKonto(existingUserDetected)
                      ? 'Hat schon ein Teilnehmer-Konto. Bitte dort bearbeiten, es wird kein zweites angelegt.'
                      : 'Mitglied der Organisation. Kein eigenes Konto nötig: direkt bei Termin oder Modul hinzufügen, die Rolle bleibt.'}
                  </div>
                </div>
              )}
            </div>
            
            <div className="field">
              <label>Telefon</label>
              <input
                type="tel"
                value={teilnehmerForm.telefon}
                onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, telefon: e.target.value })}
              />
            </div>
            
            <div className="field">
              <label>WhatsApp</label>
              <input
                type="tel"
                value={teilnehmerForm.whatsapp}
                onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, whatsapp: e.target.value })}
              />
            </div>
            
            <div className="field">
              <label>Ausbildungstyp</label>
              <select 
                value={teilnehmerForm.ausbildung_typ}
                onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, ausbildung_typ: e.target.value })}
              >
                <option value="">Bitte wählen</option>
                <option value="SAN A/B">SAN A/B</option>
                <option value="Rettungssanitäter">Rettungssanitäter</option>
                <option value="Notfallsanitäter">Notfallsanitäter</option>
                <option value="GuKP">GuKP</option>
                <option value="Kommandant">Kommandant</option>
                <option value="Gerätewart">Gerätewart</option>
                <option value="Erste-Hilfe">Erste-Hilfe</option>
                <option value="Sonstiges">Sonstiges</option>
              </select>
            </div>
            
            <div className="field">
              <label>Notizen</label>
              <textarea
                value={teilnehmerForm.notizen}
                onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, notizen: e.target.value })}
                rows={3}
              />
            </div>
            
            <div className="field">
              <label style={{display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer'}}>
                <input
                  type="checkbox"
                  checked={teilnehmerForm.lernbar_zugang_aktiv}
                  onChange={(e) => setTeilnehmerForm({ ...teilnehmerForm, lernbar_zugang_aktiv: e.target.checked })}
                  style={{width: 'auto'}}
                />
                Lernbar-Zugang aktivieren
              </label>
              <div style={{fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px'}}>
                {teilnehmerForm.id
                  ? 'Gibt die Lernbar frei oder sperrt sie. Ein Passwort vergibt hier niemand.'
                  : 'Braucht eine E-Mail-Adresse: Sie wird die Anmeldeadresse, und der Server schickt dorthin die Willkommens-E-Mail mit „Passwort festlegen“. Ein Passwort vergibt hier niemand.'}
              </div>
            </div>
            
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowAddTeilnehmerModal(false)}>
                Abbrechen
              </button>
              <button className="btn primary" onClick={saveTeilnehmer} disabled={laeuft === 'teilnehmer'}>
                {laeuft === 'teilnehmer' ? 'Wird gespeichert…' : teilnehmerForm.id ? 'Speichern' : 'Erstellen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TERMIN DETAIL MODAL */}
      {showTerminDetailModal && selectedTermin && (
        <div className="modal show" onClick={() => setShowTerminDetailModal(false)}>
          <div className="modal-content large" onClick={(e) => e.stopPropagation()} style={{padding: 0, overflow: 'hidden'}}>

            {/* Header */}
            {(() => {
              const startD = parseDate(selectedTermin.start_datetime)
              const endD = parseDate(selectedTermin.end_datetime)
              const statusLabels: Record<string, string> = {geplant: 'Geplant', laufend: 'Laufend', abgeschlossen: 'Abgeschlossen', abgesagt: 'Abgesagt'}
              const statusColors: Record<string, string> = {geplant: '#3b82f6', laufend: '#10b981', abgeschlossen: '#6366f1', abgesagt: '#ef4444'}
              const sc = statusColors[selectedTermin.status] || '#64748b'
              return (
                <div style={{background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', padding: '20px 24px 16px', position: 'relative'}}>
                  <div style={{height: 3, background: sc, position: 'absolute', top: 0, left: 0, right: 0}} />
                  <div style={{fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: sc, marginBottom: 6, marginTop: 4}}>
                    {statusLabels[selectedTermin.status]}
                    {selectedTermin.dozent && <span style={{color: 'var(--warm-gray)', fontWeight: 400, marginLeft: 10, textTransform: 'none', letterSpacing: 0}}>{selectedTermin.dozent}</span>}
                  </div>
                  <div style={{fontStyle: 'italic', fontWeight: 700, fontSize: 20, color: 'var(--lbf-text)', lineHeight: 1.25, marginBottom: 6, paddingRight: 80}}>
                    {selectedTermin.name}
                  </div>
                  <div style={{fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', display: 'flex', gap: 12, flexWrap: 'wrap' as const}}>
                    {!isNaN(startD.getTime()) && (
                      <span>
                        {fmtDateTime(selectedTermin.start_datetime)}
                        {!isNaN(endD.getTime()) && ` – ${fmtTime(selectedTermin.end_datetime)}`}
                      </span>
                    )}
                    {selectedTermin.location && <span>{selectedTermin.location}</span>}
                    <span>{tnText(selectedTermin.id, selectedTermin.max_teilnehmer)} Teilnehmer</span>
                  </div>
                  {selectedTermin.description && (
                    <div style={{fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginTop: 4}}>{selectedTermin.description}</div>
                  )}
                  <div style={{position: 'absolute', top: 14, right: 14, display: 'flex', gap: 8}}>
                    <button
                      onClick={() => { setShowTerminDetailModal(false); openEditTermin(selectedTermin) }}
                      style={{background: 'rgba(var(--lbf-rot-rgb),0.06)', border: '0.5px solid rgba(var(--lbf-rot-rgb),0.15)', borderRadius: 8, padding: '6px 12px', color: 'var(--lbf-akzent)', cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit'}}
                    >
                      Bearbeiten
                    </button>
                    <button onClick={() => setShowTerminDetailModal(false)} style={{
                      background: 'rgba(var(--lbf-rot-rgb),0.06)', border: '0.5px solid var(--lbf-border)', borderRadius: 8,
                      width: 30, height: 30, cursor: 'pointer', color: 'var(--warm-gray)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>
                </div>
              )
            })()}

            {/* Tabs */}
            <div style={{display: 'flex', borderBottom: '0.5px solid rgba(var(--lbf-rot-rgb),0.1)', padding: '0 24px', background: 'var(--lbf-card)', overflowX: 'auto'}}>
              {([
                {key: 'uebersicht', label: 'Übersicht'},
                {key: 'dokumente', label: `Dokumente (${getTerminDokumenteCount(selectedTermin.id)})`},
                {key: 'module', label: `Module (${getTerminModuleCount(selectedTermin.id)})`},
              ] as const).map(tab => (
                <button key={tab.key} onClick={() => setCurrentTerminTab(tab.key)} style={{
                  padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: 12, fontWeight: 700, fontFamily: 'inherit', textTransform: 'uppercase' as const, letterSpacing: '0.06em',
                  color: currentTerminTab === tab.key ? 'var(--lbf-akzent)' : 'var(--warm-gray)',
                  borderBottom: currentTerminTab === tab.key ? '2px solid var(--lbf-akzent)' : '2px solid transparent',
                  marginBottom: '-0.5px', whiteSpace: 'nowrap' as const
                }}>
                  {tab.label}
                </button>
              ))}
            </div>

            <div style={{overflowY: 'auto', maxHeight: '60vh', padding: '20px 28px'}}>
              {/* ÜBERSICHT TAB */}
              {currentTerminTab === 'uebersicht' && (() => {
                const einladungsText = generateEinladungsText(selectedTermin)
                const linkedKonzept = selectedTermin.konzept_id ? konzepte.find(k => k.id === selectedTermin.konzept_id) : null
                return (
                  <div style={{display: 'flex', flexDirection: 'column', gap: '20px'}}>

                    {/* Termin-Infos */}
                    <div style={{display: 'grid', gap: '8px', fontSize: '14px'}}>
                      <div style={{display: 'flex', gap: '8px', flexWrap: 'wrap'}}>
                        <span className={`status-badge ${selectedTermin.status}`}>
                          {selectedTermin.status === 'geplant' ? 'Geplant' : selectedTermin.status === 'laufend' ? 'Laufend' : selectedTermin.status === 'abgeschlossen' ? 'Abgeschlossen' : 'Abgesagt'}
                        </span>
                        <span style={{color: 'var(--text-secondary)'}}>{tnText(selectedTermin.id, selectedTermin.max_teilnehmer)} Teilnehmer</span>
                        {selectedTermin.dozent && <span style={{color: 'var(--text-secondary)'}}>Dozent: {selectedTermin.dozent}</span>}
                      </div>
                      {selectedTermin.description && <div style={{color: 'var(--text)'}}>{selectedTermin.description}</div>}
                      {selectedTermin.end_datetime && (
                        <div style={{color: 'var(--text-secondary)'}}>bis {fmtDateTime(selectedTermin.end_datetime)}</div>
                      )}
                    </div>

                    {/* Einladungslinks */}
                    <div style={{background: 'var(--bg-subtle)', borderRadius: '10px', padding: '14px'}}>
                      <div style={{fontWeight: 700, fontSize: '13px', marginBottom: '10px', color: 'var(--text)'}}>Einladung versenden</div>

                      {/* Einladungslink */}
                      {selectedTermin.einladung_token ? (() => {
                        const invUrl = `${window.location.origin}/einladung/${selectedTermin.einladung_token}`
                        const invText = `${einladungsText}\n\nHier zusagen oder absagen: ${invUrl}`
                        return (
                          <div style={{marginBottom: '12px'}}>
                            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px'}}>
                              <div style={{fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em'}}>Einladungslink</div>
                              <button
                                disabled={laeuft === 'einladung'}
                                onClick={() => { if (confirm('Neuen Link erzeugen? Der bisherige Link gilt dann nicht mehr.')) generateEinladungsToken(selectedTermin) }}
                                style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'inherit', padding: '0'}}
                              >Neu erzeugen</button>
                            </div>
                            <div style={{display: 'flex', gap: '8px', alignItems: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '8px', padding: '8px 12px'}}>
                              <span style={{flex: 1, fontSize: '12px', color: 'var(--text)', wordBreak: 'break-all'}}>{invUrl}</span>
                              <button
                                onClick={() => linkKopieren(invUrl)}
                                style={{flexShrink: 0, padding: '4px 10px', borderRadius: '6px', background: 'var(--btn-dark)', border: 'none', color: '#fff', fontWeight: 600, fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit'}}
                              >Kopieren</button>
                            </div>
                            <div style={{display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px'}}>
                              <a
                                href={`https://wa.me/?text=${encodeURIComponent(invText)}`}
                                target="_blank" rel="noreferrer"
                                style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', background: '#25d366', color: '#fff', fontWeight: 600, fontSize: '12px', textDecoration: 'none'}}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.118 1.528 5.85L0 24l6.335-1.508A11.955 11.955 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 0 1-5.006-1.371l-.359-.213-3.721.886.9-3.62-.234-.372A9.818 9.818 0 1 1 12 21.818z"/></svg>
                                WhatsApp
                              </a>
                              <a
                                href={`mailto:?subject=${encodeURIComponent('Einladung: '+selectedTermin.name)}&body=${encodeURIComponent(invText)}`}
                                style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', background: '#6366f1', color: '#fff', fontWeight: 600, fontSize: '12px', textDecoration: 'none'}}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                                E-Mail
                              </a>
                            </div>
                          </div>
                        )
                      })() : (
                        <button
                          disabled={laeuft === 'einladung'}
                          onClick={() => generateEinladungsToken(selectedTermin)}
                          style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: 'var(--btn-dark)', border: 'none', color: '#fff', fontWeight: 600, fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit', marginBottom: '12px'}}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                          Einladungslink erstellen
                        </button>
                      )}

                      {/* Text-Einladung */}
                      <div style={{fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px'}}>Text versenden</div>
                      <div style={{display: 'flex', gap: '8px', flexWrap: 'wrap'}}>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(einladungsText)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: '#25d366', color: '#fff', fontWeight: 600, fontSize: '13px', textDecoration: 'none'}}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.118 1.528 5.85L0 24l6.335-1.508A11.955 11.955 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 0 1-5.006-1.371l-.359-.213-3.721.886.9-3.62-.234-.372A9.818 9.818 0 1 1 12 21.818z"/></svg>
                          WhatsApp
                        </a>
                        <a
                          href={`sms:?body=${encodeURIComponent(einladungsText)}`}
                          style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: '#3b82f6', color: '#fff', fontWeight: 600, fontSize: '13px', textDecoration: 'none'}}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                          SMS
                        </a>
                        <a
                          href={`mailto:?subject=${encodeURIComponent('Einladung: ' + selectedTermin.name)}&body=${encodeURIComponent(einladungsText)}`}
                          style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: '#6366f1', color: '#fff', fontWeight: 600, fontSize: '13px', textDecoration: 'none'}}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                          E-Mail
                        </a>
                        <button
                          onClick={() => linkKopieren(einladungsText, 'Text')}
                          style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text)', fontWeight: 600, fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit'}}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                          Kopieren
                        </button>
                      </div>
                    </div>

                    {/* Ausbildungskonzept */}
                    <div style={{borderRadius: '10px', border: '1px solid var(--border)', overflow: 'hidden'}}>
                      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--bg-subtle)', borderBottom: linkedKonzept ? '1px solid #e2e8f0' : 'none'}}>
                        <div style={{fontWeight: 700, fontSize: '13px', color: 'var(--text)'}}>Ausbildungskonzept</div>
                        {linkedKonzept && (
                          <button
                            onClick={() => saveTerminField(selectedTermin.id, { konzept_id: '' })}
                            style={{background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '16px', lineHeight: 1, padding: '0 2px'}}
                            title="Konzept entfernen"
                          >✕</button>
                        )}
                      </div>

                      {linkedKonzept ? (
                        <div style={{padding: '16px'}}>
                          <div style={{fontWeight: 700, fontSize: '15px', marginBottom: '4px'}}>{linkedKonzept.name}</div>
                          {linkedKonzept.beschreibung && (
                            <div style={{fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px'}}>{linkedKonzept.beschreibung}</div>
                          )}

                          {linkedKonzept.lernziele?.length > 0 && (
                            <div style={{marginBottom: '16px'}}>
                              <div style={{fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                                Lernziele
                              </div>
                              <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                                {linkedKonzept.lernziele.map((lz, i) => (
                                  <div key={i} style={{display: 'flex', gap: '10px', padding: '8px 12px', background: 'var(--lbf-info-grund)', borderRadius: '8px', borderLeft: '3px solid #3b82f6', fontSize: '13px', color: 'var(--text)'}}>
                                    <span style={{color: '#3b82f6', fontWeight: 700, fontSize: '11px', minWidth: '16px'}}>{i + 1}</span>
                                    {lz}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {linkedKonzept.handlungen?.length > 0 && (
                            <div style={{marginBottom: '16px'}}>
                              <div style={{fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                                Handlungen
                              </div>
                              <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                                {linkedKonzept.handlungen.map((h, i) => (
                                  <div key={i} style={{display: 'flex', gap: '10px', padding: '8px 12px', background: 'var(--lbf-ok-grund)', borderRadius: '8px', borderLeft: '3px solid #10b981', fontSize: '13px', color: 'var(--text)'}}>
                                    <span style={{color: '#10b981', fontWeight: 700, fontSize: '11px', minWidth: '16px'}}>{i + 1}</span>
                                    {h}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {linkedKonzept.koennen?.length > 0 && (
                            <div style={{marginBottom: '16px'}}>
                              <div style={{fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/></svg>
                                Das Können
                              </div>
                              <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px'}}>
                                {linkedKonzept.koennen.map((k, i) => (
                                  <span key={i} style={{padding: '4px 12px', background: 'var(--lbf-info-grund-4)', border: '1px solid var(--lbf-info-rand-4)', borderRadius: '20px', fontSize: '12px', color: 'var(--lbf-info-text-5)', fontWeight: 500}}>
                                    {k}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {linkedKonzept.wissensanhang_links?.length > 0 && (
                            <div>
                              <div style={{fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                                Wissensanhang
                              </div>
                              <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                                {linkedKonzept.wissensanhang_links.map((link, i) => (
                                  <a key={i} href={sichereAdresse(link.url) ?? undefined} target="_blank" rel="noopener noreferrer" style={{display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'var(--bg-subtle)', borderRadius: '8px', border: '1px solid var(--border)', textDecoration: 'none'}}>
                                    <div style={{width: '28px', height: '28px', borderRadius: '6px', background: 'var(--lbf-info-grund-5)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
                                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                                    </div>
                                    <div style={{flex: 1, minWidth: 0}}>
                                      <div style={{fontWeight: 600, fontSize: '13px', color: 'var(--text)'}}>{link.titel}</div>
                                      <div style={{fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{link.url}</div>
                                    </div>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{padding: '12px 16px'}}>
                          <select
                            value=""
                            onChange={(e) => { if (e.target.value) saveTerminField(selectedTermin.id, { konzept_id: e.target.value }) }}
                            style={{width: '100%', padding: '9px 12px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit', background: 'var(--bg-card)'}}
                          >
                            <option value="">Konzept auswählen...</option>
                            {konzepte.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Individuelle Notizen */}
                    <div style={{background: 'var(--bg-subtle)', borderRadius: '10px', padding: '14px'}}>
                      <div style={{fontWeight: 700, fontSize: '13px', marginBottom: '10px', color: 'var(--text)'}}>Notizen</div>
                      <textarea
                        defaultValue={selectedTermin.notizen || ''}
                        onBlur={(e) => {
                          if (e.target.value !== (selectedTermin.notizen || '')) {
                            saveTerminField(selectedTermin.id, { notizen: e.target.value })
                          }
                        }}
                        placeholder="Individuelle Notizen zum Termin..."
                        rows={4}
                        style={{width: '100%', padding: '10px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box', background: 'var(--bg-card)'}}
                      />
                      <div style={{fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px'}}>Wird automatisch gespeichert wenn du das Feld verlässt</div>
                    </div>

                    {/* Zu- und Absagen von Hand (z. B. telefonisch), aus derselben Rechnung wie die Detailseite */}
                    {(() => {
                      const r = rueckmeldungen.get(selectedTermin.id)
                      const liste = (r?.personen ?? []).filter(p => p.eintrag)
                      if (liste.length === 0) return null
                      const zahl = (f: (p: PersonRueckmeldung) => boolean) => liste.filter(f).length
                      return (
                        <div style={{background: 'var(--bg-subtle)', borderRadius: '10px', padding: '14px'}}>
                          <div style={{fontWeight: 700, fontSize: '13px', marginBottom: '10px', color: 'var(--text)'}}>
                            Zu-/Absagen
                            <span style={{marginLeft: '8px', fontWeight: 400, color: 'var(--text-secondary)', fontSize: '12px'}}>
                              {zahl(p => p.zusage === 'zugesagt')} zugesagt · {zahl(p => p.zusage === 'abgesagt' || p.zusage === 'entschuldigt')} abgesagt · {zahl(p => p.zusage === 'eingeladen')} ausstehend
                            </span>
                          </div>
                          <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                            {liste.map(p => {
                              const s = p.zusage
                              const ab = s === 'abgesagt' || s === 'entschuldigt'
                              return (
                                <div key={p.personId} style={{display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', background: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border)', flexWrap: 'wrap'}}>
                                  <div style={{flex: 1, fontSize: '14px', fontWeight: 500, minWidth: 120}}>{nameVon(p.personId)}</div>
                                  <div style={{display: 'flex', gap: '4px'}}>
                                    <button
                                      onClick={() => zusageSetzenKnopf(p.eintrag!.id, s === 'zugesagt' ? 'eingeladen' : 'zugesagt')}
                                      style={{padding: '4px 10px', borderRadius: '6px', border: '1px solid', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', background: s === 'zugesagt' ? 'var(--lbf-ok-grund-2)' : 'var(--lbf-card)', color: s === 'zugesagt' ? 'var(--lbf-ok-text)' : '#64748b', borderColor: s === 'zugesagt' ? '#22c55e' : '#e2e8f0'}}
                                    >Zugesagt</button>
                                    <button
                                      onClick={() => zusageSetzenKnopf(p.eintrag!.id, ab ? 'eingeladen' : 'abgesagt')}
                                      style={{padding: '4px 10px', borderRadius: '6px', border: '1px solid', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', background: ab ? 'var(--lbf-fehler-grund-2)' : 'var(--lbf-card)', color: ab ? 'var(--lbf-fehler-text)' : '#64748b', borderColor: ab ? '#ef4444' : '#e2e8f0'}}
                                    >Abgesagt</button>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })()}

                  </div>
                )
              })()}
              
              {/* DOKUMENTE TAB */}
              {currentTerminTab === 'dokumente' && (
                <div>
                  <div style={{marginBottom: '16px'}}>
                    <button className="btn primary" onClick={() => uploadFensterOeffnen(true)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                        <polyline points="17 8 12 3 7 8"/>
                        <line x1="12" y1="3" x2="12" y2="15"/>
                      </svg>
                      Dokument hochladen
                    </button>
                  </div>
                  
                  {dokumente.filter(d => d.termin_id === selectedTermin.id).length === 0 ? (
                    <div className="empty-state">Noch keine Dokumente hochgeladen</div>
                  ) : (
                    <>
                      {/* Dozenten-Dokumente */}
                      {dokumente.filter(d => d.termin_id === selectedTermin.id && d.typ === 'dozent').length > 0 && (
                        <div style={{marginBottom: '24px'}}>
                          <h4 style={{fontSize: '14px', fontWeight: 700, marginBottom: '12px', color: 'var(--lbf-fehler-text-2)'}}>
                            Dozenten-Unterlagen
                          </h4>
                          <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                            {dokumente
                              .filter(d => d.termin_id === selectedTermin.id && d.typ === 'dozent')
                              .map(d => (
                                <div key={d.id} className="dokument-item">
                                  <div style={{flex: 1}}>
                                    <div style={{fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px'}}>
                                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                        <polyline points="14 2 14 8 20 8"/>
                                      </svg>
                                      {d.name}
                                    </div>
                                    {d.beschreibung && (
                                      <div style={{fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px'}}>
                                        {d.beschreibung}
                                      </div>
                                    )}
                                    <div style={{fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px'}}>
                                      {fmtDate(d.created)}
                                    </div>
                                  </div>
                                  <div style={{display: 'flex', gap: '8px'}}>
                                    {d.datei && EDITABLE_EXTS.includes(d.datei.split('.').pop()?.toLowerCase() || '') && (
                                      <button
                                        className="btn-small"
                                        onClick={() => navigate(`/office?open=${d.id}&collection=ausbildungen_dokumente&field=datei`)}
                                      >
                                        In Schreibstube öffnen
                                      </button>
                                    )}
                                    {d.datei && (
                                      <a
                                        href={pb.files.getUrl(d, d.datei)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn-small"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        Download
                                      </a>
                                    )}
                                    <button
                                      className="btn-small danger"
                                      onClick={() => deleteDokument(d.id, d.name)}
                                    >
                                      Löschen
                                    </button>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Teilnehmer-Dokumente */}
                      {dokumente.filter(d => d.termin_id === selectedTermin.id && d.typ === 'teilnehmer').length > 0 && (
                        <div>
                          <h4 style={{fontSize: '14px', fontWeight: 700, marginBottom: '12px', color: '#059669'}}>
                            Teilnehmer-Unterlagen
                          </h4>
                          <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                            {dokumente
                              .filter(d => d.termin_id === selectedTermin.id && d.typ === 'teilnehmer')
                              .map(d => (
                                <div key={d.id} className="dokument-item">
                                  <div style={{flex: 1}}>
                                    <div style={{fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px'}}>
                                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                        <polyline points="14 2 14 8 20 8"/>
                                      </svg>
                                      {d.name}
                                    </div>
                                    {d.beschreibung && (
                                      <div style={{fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px'}}>
                                        {d.beschreibung}
                                      </div>
                                    )}
                                    <div style={{fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px'}}>
                                      {fmtDate(d.created)}
                                    </div>
                                  </div>
                                  <div style={{display: 'flex', gap: '8px'}}>
                                    {d.datei && EDITABLE_EXTS.includes(d.datei.split('.').pop()?.toLowerCase() || '') && (
                                      <button
                                        className="btn-small"
                                        onClick={() => navigate(`/office?open=${d.id}&collection=ausbildungen_dokumente&field=datei`)}
                                      >
                                        In Schreibstube öffnen
                                      </button>
                                    )}
                                    {d.datei && (
                                      <a
                                        href={pb.files.getUrl(d, d.datei)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn-small"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        Download
                                      </a>
                                    )}
                                    <button
                                      className="btn-small danger"
                                      onClick={() => deleteDokument(d.id, d.name)}
                                    >
                                      Löschen
                                    </button>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              
              {/* MODULE TAB */}
              {currentTerminTab === 'module' && (
                <div>
                  <div style={{marginBottom: '16px'}}>
                    <select 
                      onChange={(e) => {
                        if (e.target.value) {
                          const frist = new Date()
                          frist.setDate(frist.getDate() + 14)
                          assignModulToTermin(e.target.value, selectedTermin.id, false, frist.toISOString())
                          e.target.value = ''
                        }
                      }}
                      style={{
                        padding: '10px',
                        border: '1px solid rgba(0, 0, 0, 0.15)',
                        borderRadius: '8px',
                        fontSize: '14px',
                        fontFamily: 'inherit',
                        width: '100%'
                      }}
                    >
                      <option value="">Modul zuweisen...</option>
                      {module
                        .filter(m => !modulTermine.some(mt => 
                          mt.termin_id === selectedTermin.id && mt.modul_id === m.id
                        ))
                        .map(m => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.dauer_minuten} Min.)
                          </option>
                        ))
                      }
                    </select>
                  </div>
                  
                  <div style={{fontSize: 12, fontStyle: 'italic', color: 'var(--warm-gray)', marginBottom: 12}}>
                    Merkhilfe für die Dozenten. In der Lernbar sehen die Teilnehmenden ein Modul erst, wenn es ihnen im Modul selbst zugewiesen ist.
                  </div>
                  {modulTermine.filter(mt => mt.termin_id === selectedTermin.id).length === 0 ? (
                    <div className="empty-state">Noch keine Module zugewiesen</div>
                  ) : (
                    <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                      {modulTermine
                        .filter(mt => mt.termin_id === selectedTermin.id)
                        .map(mt => {
                          const m = module.find(mod => mod.id === mt.modul_id)
                          if (!m) return null
                          return (
                            <div key={mt.id} className="modul-item">
                              <div style={{flex: 1}}>
                                <div style={{fontWeight: 600}}>{m.name}</div>
                                <div style={{fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px'}}>
                                  {mt.pflicht ? 'Pflicht' : 'Optional'} · Frist: {fmtDate(mt.frist_datum)} · Dauer: {m.dauer_minuten} Min.
                                </div>
                              </div>
                              <button className="btn-small danger" onClick={() => removeModulVomTermin(mt, m.name)}>Entfernen</button>
                            </div>
                          )
                        })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}


      {/* ADD/EDIT MODUL MODAL */}
      {showAddModulModal && (
        <div className="modal show" onClick={() => setShowAddModulModal(false)}>
          <div className="modal-content large" onClick={(e) => e.stopPropagation()} style={{maxHeight: '90vh', overflowY: 'auto'}}>
            <h3>{modulForm.id ? 'Modul bearbeiten' : 'Modul erstellen'}</h3>

            <div className="field">
              <label>Name *</label>
              <input type="text" value={modulForm.name} autoFocus
                onChange={(e) => setModulForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="z.B. Grundlagen Erste Hilfe" />
            </div>

            <div className="field">
              <label>Beschreibung</label>
              <textarea rows={2} value={modulForm.beschreibung}
                onChange={(e) => setModulForm(prev => ({ ...prev, beschreibung: e.target.value }))}
                placeholder="Kurze Beschreibung des Moduls" />
            </div>

            <div className="field">
              <label>Dauer (Minuten)</label>
              <input type="number" min={1} value={modulForm.dauer_minuten}
                onChange={(e) => setModulForm(prev => ({ ...prev, dauer_minuten: parseInt(e.target.value) || 60 }))} />
            </div>

            <div className="field">
              <label>Mindest-Quizprozent (%)</label>
              <input type="number" min={0} max={100} value={modulForm.min_pass_percent}
                onChange={(e) => setModulForm(prev => ({ ...prev, min_pass_percent: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)) }))}
                placeholder="z.B. 80" />
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Wie viel Prozent der Quiz-Fragen müssen richtig beantwortet werden (0–100).
              </div>
            </div>

            {/* Content blocks */}
            <div style={{marginTop: '24px', marginBottom: '12px'}}>
              <div style={{fontWeight: 700, fontSize: '14px', marginBottom: '12px'}}>Inhalte</div>

              {modulForm.inhalte.length === 0 && (
                <div style={{color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '12px'}}>Noch keine Inhaltsblöcke hinzugefügt.</div>
              )}

              {modulForm.inhalte.map((block, idx) => (
                <div key={idx} style={{
                  border: '1px solid var(--border)', borderRadius: '10px',
                  padding: '16px', marginBottom: '12px', background: '#fafafa'
                }}>
                  <div style={{display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px'}}>
                    <span style={{
                      fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em',
                      textTransform: 'uppercase', color: block.typ === 'quiz' ? '#7c3aed' : '#2563eb',
                      background: block.typ === 'quiz' ? '#f5f3ff' : '#eff6ff',
                      padding: '3px 8px', borderRadius: '4px'
                    }}>
                      {block.typ === 'quiz' ? 'Quiz' : 'Text'}
                    </span>
                    <input
                      type="text"
                      value={block.titel}
                      onChange={(e) => updateInhaltBlock(idx, 'titel', e.target.value)}
                      placeholder="Titel des Blocks"
                      style={{flex: 1, padding: '6px 10px', border: '1px solid var(--border)', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit'}}
                    />
                    <button onClick={() => removeInhaltBlock(idx)} style={{
                      background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '4px'
                    }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>

                  {block.typ === 'text' && (
                    <textarea
                      rows={5}
                      value={block.inhalt}
                      onChange={(e) => updateInhaltBlock(idx, 'inhalt', e.target.value)}
                      placeholder="Inhalt hier eingeben..."
                      style={{width: '100%', padding: '10px', border: '1px solid var(--border)', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box'}}
                    />
                  )}

                  {block.typ === 'quiz' && (() => {
                    const quizData = parseQuizInhalt(block.inhalt)
                    return (
                      <div>
                        {quizData.fragen.map((f, fi) => (
                          <div key={fi} style={{
                            background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '8px',
                            padding: '12px', marginBottom: '8px', fontSize: '13px'
                          }}>
                            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
                              <div style={{fontWeight: 600, flex: 1}}>{f.frage}</div>
                              <button onClick={() => removeQuizFrage(idx, fi)} style={{background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '2px'}}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                                </svg>
                              </button>
                            </div>
                            <div style={{marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px'}}>
                              {f.antworten.map((a, ai) => (
                                <div key={ai} style={{
                                  display: 'flex', alignItems: 'center', gap: '6px',
                                  color: ai === f.richtige ? '#059669' : 'var(--text-secondary)'
                                }}>
                                  <span style={{fontSize: '11px', fontWeight: ai === f.richtige ? 700 : 400}}>
                                    {ai === f.richtige ? '✓' : '○'}
                                  </span>
                                  {a}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}

                        {editingQuizBlock === idx ? (
                          <div style={{background: 'var(--bg-card)', border: '1px solid var(--lbf-info-rand-4)', borderRadius: '8px', padding: '12px', marginTop: '8px'}}>
                            <div className="field" style={{marginBottom: '8px'}}>
                              <label style={{fontSize: '12px'}}>Frage</label>
                              <input type="text" value={newQuizFrage}
                                onChange={(e) => setNewQuizFrage(e.target.value)}
                                placeholder="Frage eingeben..."
                                style={{padding: '8px', border: '1px solid var(--border)', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box'}} />
                            </div>
                            <div style={{display: 'grid', gap: '6px', marginBottom: '10px'}}>
                              {[0,1,2,3].map(i => (
                                <div key={i} style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                                  <input type="radio" name={`richtig-${idx}`} checked={newQuizRichtige === i}
                                    onChange={() => setNewQuizRichtige(i)} title="Richtige Antwort" />
                                  <input type="text" value={newQuizAntworten[i]}
                                    onChange={(e) => {
                                      const a = [...newQuizAntworten]; a[i] = e.target.value; setNewQuizAntworten(a)
                                    }}
                                    placeholder={`Antwort ${i + 1}${i < 2 ? ' *' : ''}`}
                                    style={{flex: 1, padding: '7px', border: '1px solid var(--border)', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit'}} />
                                </div>
                              ))}
                            </div>
                            <div style={{fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '8px'}}>Radio = richtige Antwort</div>
                            <div style={{display: 'flex', gap: '8px'}}>
                              <button className="btn primary" style={{fontSize: '12px', padding: '6px 14px'}} onClick={() => addQuizFrage(idx)}>Hinzufügen</button>
                              <button className="btn secondary" style={{fontSize: '12px', padding: '6px 14px'}} onClick={() => setEditingQuizBlock(null)}>Abbrechen</button>
                            </div>
                          </div>
                        ) : (
                          <button className="btn secondary" style={{fontSize: '12px', padding: '6px 14px', marginTop: '8px'}}
                            onClick={() => { setEditingQuizBlock(idx); setNewQuizFrage(''); setNewQuizAntworten(['','','','']); setNewQuizRichtige(0) }}>
                            + Frage hinzufügen
                          </button>
                        )}
                      </div>
                    )
                  })()}
                </div>
              ))}

              <div style={{display: 'flex', gap: '8px', marginTop: '8px'}}>
                <button className="btn secondary" style={{fontSize: '13px'}} onClick={() => addInhaltBlock('text')}>
                  + Textblock
                </button>
                <button className="btn secondary" style={{fontSize: '13px'}} onClick={() => addInhaltBlock('quiz')}>
                  + Quizblock
                </button>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn" onClick={() => setShowAddModulModal(false)}>Abbrechen</button>
              <button className="btn primary" onClick={saveModul}>
                {modulForm.id ? 'Speichern' : 'Erstellen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODUL DETAIL MODAL */}
      {showModulDetailModal && selectedModul && (
        <div className="modal show" onClick={() => setShowModulDetailModal(false)}>
          <div className="modal-content large" onClick={(e) => e.stopPropagation()} style={{padding: 0, overflow: 'hidden'}}>
            {/* Header */}
            <div style={{background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', padding: '20px 24px 16px', position: 'relative'}}>
              <div style={{fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--lbf-akzent)', marginBottom: 6}}>
                Lernmodul · {selectedModul.dauer_minuten} Min.
              </div>
              <div style={{fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)', lineHeight: 1.25, paddingRight: 50}}>{selectedModul.name}</div>
              {selectedModul.beschreibung && (
                <div style={{fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginTop: 4}}>{selectedModul.beschreibung}</div>
              )}
              <button onClick={() => setShowModulDetailModal(false)} style={{
                position: 'absolute', top: 14, right: 14, background: 'rgba(var(--lbf-rot-rgb),0.06)',
                border: '0.5px solid var(--lbf-border)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer',
                color: 'var(--warm-gray)', display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Tabs */}
            <div style={{display: 'flex', borderBottom: '0.5px solid rgba(var(--lbf-rot-rgb),0.1)', padding: '0 24px', background: 'var(--lbf-card)'}}>
              {(['inhalt', 'teilnehmer'] as const).map(tab => (
                <button key={tab} onClick={() => setSelectedModulTab(tab)} style={{
                  padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: 12, fontWeight: 700, fontFamily: 'inherit', textTransform: 'uppercase' as const, letterSpacing: '0.06em',
                  color: selectedModulTab === tab ? 'var(--lbf-akzent)' : 'var(--warm-gray)',
                  borderBottom: selectedModulTab === tab ? '2px solid var(--lbf-akzent)' : '2px solid transparent',
                  marginBottom: '-0.5px', whiteSpace: 'nowrap' as const
                }}>
                  {tab === 'inhalt' ? 'Inhalt' : `Teilnehmer (${modulProgress.filter(p => p.modul_id === selectedModul.id).length})`}
                </button>
              ))}
            </div>

            {/* Body */}
            <div style={{padding: '24px 28px', overflowY: 'auto', maxHeight: '55vh'}}>

              {/* INHALT TAB */}
              {selectedModulTab === 'inhalt' && (
                <div>
                  {(!selectedModul.inhalte || selectedModul.inhalte.length === 0) ? (
                    <div style={{color: 'var(--text-secondary)', fontSize: '14px', textAlign: 'center', padding: '24px 0'}}>
                      Noch keine Inhalte. Modul bearbeiten, um Blöcke hinzuzufügen.
                    </div>
                  ) : (
                    selectedModul.inhalte.map((block, idx) => (
                      <div key={idx} style={{marginBottom: '20px'}}>
                        <div style={{display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px'}}>
                          <span style={{
                            fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
                            color: block.typ === 'quiz' ? '#7c3aed' : '#2563eb',
                            background: block.typ === 'quiz' ? '#f5f3ff' : '#eff6ff',
                            padding: '2px 8px', borderRadius: '4px'
                          }}>{block.typ === 'quiz' ? 'Quiz' : 'Text'}</span>
                          {block.titel && <span style={{fontWeight: 600, fontSize: '14px'}}>{block.titel}</span>}
                        </div>

                        {block.typ === 'text' && (
                          <div style={{
                            background: 'var(--bg-subtle)', borderRadius: '10px', padding: '16px',
                            fontSize: '14px', lineHeight: 1.7, color: '#334155', whiteSpace: 'pre-wrap'
                          }}>
                            {block.inhalt || <span style={{color: 'var(--text-secondary)'}}>Kein Inhalt.</span>}
                          </div>
                        )}

                        {block.typ === 'quiz' && (() => {
                          const quizData = parseQuizInhalt(block.inhalt)
                          return (
                            <div style={{display: 'flex', flexDirection: 'column', gap: '10px'}}>
                              {quizData.fragen.length === 0 && (
                                <div style={{color: 'var(--text-secondary)', fontSize: '13px'}}>Noch keine Fragen.</div>
                              )}
                              {quizData.fragen.map((f, fi) => (
                                <div key={fi} style={{background: 'var(--lbf-info-grund-6)', borderRadius: '10px', padding: '14px', border: '1px solid var(--lbf-info-rand-5)'}}>
                                  <div style={{fontWeight: 600, fontSize: '14px', marginBottom: '8px'}}>{fi + 1}. {f.frage}</div>
                                  <div style={{display: 'flex', flexDirection: 'column', gap: '5px'}}>
                                    {f.antworten.map((a, ai) => (
                                      <div key={ai} style={{
                                        display: 'flex', alignItems: 'center', gap: '8px',
                                        padding: '6px 10px', borderRadius: '6px',
                                        background: ai === f.richtige ? 'var(--lbf-ok-grund-3)' : 'var(--lbf-card)',
                                        border: `1px solid ${ai === f.richtige ? '#6ee7b7' : 'var(--lbf-border)'}`,
                                        fontSize: '13px', color: ai === f.richtige ? 'var(--lbf-ok-text-3)' : 'var(--lbf-text)'
                                      }}>
                                        <span style={{fontWeight: ai === f.richtige ? 700 : 400, minWidth: '14px'}}>
                                          {ai === f.richtige ? '✓' : String.fromCharCode(65 + ai)}
                                        </span>
                                        {a}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )
                        })()}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TEILNEHMER TAB */}
              {selectedModulTab === 'teilnehmer' && (() => {
                const assigned = modulProgress.filter(p => p.modul_id === selectedModul.id)
                const done = assigned.filter(p => p.abgeschlossen_am)
                // Teilnehmer-Konten und Mitglieder (behalten ihre Rolle, teilnahme.ts)
                const unassignedTeilnehmer = waehlbarFuer(assigned.map(p => p.teilnehmer_id))
                const sperre = laeuft === 'modul-zuweisen' || nichtGeladen('Lernfortschritte', 'Personen')
                return (
                  <div>
                    {/* Summary bar */}
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '16px',
                      background: 'var(--bg-subtle)', borderRadius: '10px', padding: '14px 16px', marginBottom: '20px'
                    }}>
                      <div style={{flex: 1}}>
                        <div style={{fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '4px'}}>
                          {done.length} von {assigned.length} abgeschlossen
                        </div>
                        <div style={{height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden'}}>
                          <div style={{
                            height: '100%', background: '#10b981', borderRadius: '3px',
                            width: assigned.length > 0 ? `${Math.round((done.length / assigned.length) * 100)}%` : '0%',
                            transition: 'width 0.3s'
                          }} />
                        </div>
                      </div>
                      <button className="btn primary" style={{fontSize: '12px', padding: '7px 14px', whiteSpace: 'nowrap'}}
                        disabled={sperre} title="Alle Teilnehmer-Konten, die noch fehlen (Mitglieder einzeln hinzufügen)"
                        onClick={() => assignAllTeilnehmerToModul(selectedModul.id)}>
                        {laeuft === 'modul-zuweisen' ? 'Wird eingetragen…' : 'Alle hinzufügen'}
                      </button>
                    </div>

                    {/* Add individual */}
                    {unassignedTeilnehmer.length > 0 && (
                      <div style={{display: 'flex', gap: '8px', marginBottom: '16px'}}>
                        <select value={addModulTeilnehmerId} onChange={(e) => setAddModulTeilnehmerId(e.target.value)}
                          style={{flex: 1, padding: '9px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '13px', fontFamily: 'inherit'}}>
                          <option value="">Person einzeln hinzufügen...</option>
                          {unassignedTeilnehmer.some(t => t.art === 'teilnehmer') && (
                            <optgroup label="Teilnehmer">
                              {unassignedTeilnehmer.filter(t => t.art === 'teilnehmer').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </optgroup>
                          )}
                          {unassignedTeilnehmer.some(t => t.art === 'mitglied') && (
                            <optgroup label="Mitglieder der Organisation">
                              {unassignedTeilnehmer.filter(t => t.art === 'mitglied').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </optgroup>
                          )}
                        </select>
                        <button className="btn primary" style={{fontSize: '13px', padding: '8px 16px'}} disabled={sperre || !addModulTeilnehmerId}
                          onClick={async () => { await assignTeilnehmerToModul(selectedModul.id, addModulTeilnehmerId); setAddModulTeilnehmerId('') }}>
                          Hinzufügen
                        </button>
                      </div>
                    )}

                    {/* Participant list */}
                    {assigned.length === 0 ? (
                      <div style={{color: 'var(--text-secondary)', fontSize: '14px', textAlign: 'center', padding: '20px 0'}}>
                        Noch keine Teilnehmer zugewiesen.
                      </div>
                    ) : (
                      <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                        {assigned.map(p => {
                          const pName = nameVon(p.teilnehmer_id)
                          const pTeile = namensTeile(pName)
                          const isDone = !!p.abgeschlossen_am
                          return (
                            <div key={p.id} style={{
                              display: 'flex', alignItems: 'center', gap: '12px',
                              padding: '12px 14px', borderRadius: '10px',
                              background: isDone ? 'var(--lbf-ok-grund)' : '#fafafa',
                              border: `1px solid ${isDone ? '#bbf7d0' : '#e2e8f0'}`
                            }}>
                              <div style={{
                                width: '32px', height: '32px', borderRadius: '50%',
                                background: isDone ? '#10b981' : '#e2e8f0',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                flexShrink: 0, color: isDone ? '#fff' : '#94a3b8', fontSize: '13px', fontWeight: 700
                              }}>
                                {initialen(pTeile.vorname, pTeile.nachname)}
                              </div>
                              <div style={{flex: 1}}>
                                <div style={{fontWeight: 600, fontSize: '14px'}}>
                                  {pName}
                                </div>
                                {isDone && p.abgeschlossen_am && (
                                  <div style={{fontSize: '11px', color: '#059669', marginTop: '2px'}}>
                                    Abgeschlossen am {fmtDate(p.abgeschlossen_am)}
                                  </div>
                                )}
                              </div>
                              <button
                                onClick={() => toggleModulAbgeschlossen(p.id, isDone)}
                                style={{
                                  padding: '5px 12px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 600, fontFamily: 'inherit',
                                  background: isDone ? 'var(--lbf-ok-grund-2)' : 'rgba(var(--lbf-rot-rgb),0.06)',
                                  color: isDone ? 'var(--lbf-ok-text-3)' : 'var(--warm-gray)'
                                }}
                              >
                                {isDone ? 'Abgeschlossen' : 'Offen'}
                              </button>
                              <button onClick={() => removeModulTeilnehmer(p)} style={{background: 'none', border: 'none', cursor: 'pointer', color: '#cbd5e1', padding: '4px'}}
                                title="Entfernen">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                                </svg>
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            {/* Footer */}
            <div style={{padding: '14px 28px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '10px'}}>
              <button className="btn secondary" onClick={() => { setShowModulDetailModal(false); openEditModul(selectedModul) }}>
                Bearbeiten
              </button>
              <button className="btn" onClick={() => setShowModulDetailModal(false)}>Schließen</button>
            </div>
          </div>
        </div>
      )}

      {/* UPLOAD DOKUMENT MODAL */}
      {showUploadDokumentModal && (
        <div className="modal show" onClick={() => uploadFensterOeffnen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Dokument hochladen</h3>
            
            <div className="field">
              <label>Datei *</label>
              {/* Neuer Schlüssel bei jedem Öffnen: nie eine früher gewählte, unsichtbare Datei (Durchsicht F7) */}
              <input
                key={uploadFeldKey}
                type="file"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              />
              {uploadFile && <div style={{ fontSize: 12, fontStyle: 'italic', color: 'var(--warm-gray)', marginTop: 4 }}>Gewählt: {uploadFile.name}</div>}
            </div>
            
            <div className="field">
              <label>Typ *</label>
              <select 
                value={uploadTyp}
                onChange={(e) => setUploadTyp(e.target.value as any)}
              >
                <option value="dozent">Dozent</option>
                <option value="teilnehmer">Teilnehmer</option>
              </select>
            </div>
            
            <div className="field">
              <label>Beschreibung</label>
              <textarea
                value={uploadBeschreibung}
                onChange={(e) => setUploadBeschreibung(e.target.value)}
                rows={3}
                placeholder="Optional"
              />
            </div>
            
            <div className="modal-actions">
              <button className="btn" onClick={() => uploadFensterOeffnen(false)}>
                Abbrechen
              </button>
              <button className="btn primary" onClick={uploadDokument} disabled={laeuft === 'dokument' || !uploadFile}>
                {laeuft === 'dokument' ? 'Wird hochgeladen…' : 'Hochladen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD/EDIT KONZEPT MODAL */}
      {showAddKonzeptModal && (
        <div className="modal show" onClick={() => setShowAddKonzeptModal(false)}>
          <div className="modal-content large" onClick={(e) => e.stopPropagation()}>
            <h3>{konzeptForm.id ? 'Konzept bearbeiten' : 'Konzept erstellen'}</h3>
            
            <div className="field">
              <label>Name *</label>
              <input
                type="text"
                value={konzeptForm.name}
                onChange={(e) => setKonzeptForm({ ...konzeptForm, name: e.target.value })}
                placeholder="z.B. San A - Modul 1"
                autoFocus
              />
            </div>
            
            <div className="field">
              <label>Beschreibung</label>
              <textarea
                value={konzeptForm.beschreibung}
                onChange={(e) => setKonzeptForm({ ...konzeptForm, beschreibung: e.target.value })}
                rows={2}
                placeholder="Kurze Beschreibung des Konzepts"
              />
            </div>

            <div style={{marginTop: '24px'}}>
              <h4 style={{marginBottom: '12px', fontSize: '16px'}}>Lernziele</h4>
              <div className="list-editor">
                {konzeptForm.lernziele.map((lz, idx) => (
                  <div key={idx} className="list-item">
                    <span>{lz}</span>
                    <button className="btn-icon danger" onClick={() => removeKonzeptItem('lernziele', idx)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>
                ))}
                <div className="add-item">
                  <input
                    type="text"
                    value={newLernziel}
                    onChange={(e) => setNewLernziel(e.target.value)}
                    placeholder="Neues Lernziel hinzufügen..."
                    onKeyPress={(e) => e.key === 'Enter' && addKonzeptItem('lernziele')}
                  />
                  <button className="btn-small primary" onClick={() => addKonzeptItem('lernziele')}>+</button>
                </div>
              </div>
            </div>

            <div style={{marginTop: '24px'}}>
              <h4 style={{marginBottom: '12px', fontSize: '16px'}}>Handlungen</h4>
              <div className="list-editor">
                {konzeptForm.handlungen.map((h, idx) => (
                  <div key={idx} className="list-item">
                    <span>{h}</span>
                    <button className="btn-icon danger" onClick={() => removeKonzeptItem('handlungen', idx)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>
                ))}
                <div className="add-item">
                  <input
                    type="text"
                    value={newHandlung}
                    onChange={(e) => setNewHandlung(e.target.value)}
                    placeholder="Neue Handlung hinzufügen..."
                    onKeyPress={(e) => e.key === 'Enter' && addKonzeptItem('handlungen')}
                  />
                  <button className="btn-small primary" onClick={() => addKonzeptItem('handlungen')}>+</button>
                </div>
              </div>
            </div>

            <div style={{marginTop: '24px'}}>
              <h4 style={{marginBottom: '12px', fontSize: '16px'}}>Das Können</h4>
              <div className="list-editor">
                {konzeptForm.koennen.map((k, idx) => (
                  <div key={idx} className="list-item">
                    <span>{k}</span>
                    <button className="btn-icon danger" onClick={() => removeKonzeptItem('koennen', idx)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>
                ))}
                <div className="add-item">
                  <input
                    type="text"
                    value={newKoennen}
                    onChange={(e) => setNewKoennen(e.target.value)}
                    placeholder="Neue Kompetenz hinzufügen..."
                    onKeyPress={(e) => e.key === 'Enter' && addKonzeptItem('koennen')}
                  />
                  <button className="btn-small primary" onClick={() => addKonzeptItem('koennen')}>+</button>
                </div>
              </div>
            </div>

            <div style={{marginTop: '24px'}}>
              <h4 style={{marginBottom: '12px', fontSize: '16px'}}>Wissensanhang (Links)</h4>
              <div className="list-editor">
                {konzeptForm.wissensanhang_links.map((link, idx) => (
                  <div key={idx} className="list-item">
                    <div>
                      <div style={{fontWeight: 600}}>{link.titel}</div>
                      <div style={{fontSize: '12px', color: 'var(--text-secondary)'}}>{link.url}</div>
                    </div>
                    <button className="btn-icon danger" onClick={() => removeWissensLink(idx)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>
                ))}
                <div className="add-link">
                  <input
                    type="text"
                    value={newLinkTitel}
                    onChange={(e) => setNewLinkTitel(e.target.value)}
                    placeholder="Titel"
                    style={{flex: 1}}
                  />
                  <input
                    type="url"
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="URL"
                    style={{flex: 2}}
                  />
                  <button className="btn-small primary" onClick={addWissensLink}>+</button>
                </div>
              </div>
            </div>
            
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowAddKonzeptModal(false)}>
                Abbrechen
              </button>
              <button className="btn primary" onClick={saveKonzept}>
                {konzeptForm.id ? 'Speichern' : 'Erstellen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KONZEPT DETAIL MODAL */}
      {showKonzeptDetailModal && selectedKonzept && (
        <div className="modal show" onClick={() => setShowKonzeptDetailModal(false)}>
          <div className="modal-content large" onClick={(e) => e.stopPropagation()} style={{padding: 0, overflow: 'hidden'}}>
            {/* Header */}
            <div style={{
              background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)',
              padding: '20px 24px 16px', position: 'relative'
            }}>
              <div style={{fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--lbf-akzent)', marginBottom: 6}}>
                Ausbildungskonzept
              </div>
              <div style={{fontStyle: 'italic', fontWeight: 700, fontSize: 17, color: 'var(--lbf-text)', lineHeight: 1.25, paddingRight: 50}}>
                {selectedKonzept.name}
              </div>
              {selectedKonzept.beschreibung && (
                <div style={{fontStyle: 'italic', fontSize: 12, color: 'var(--warm-gray)', marginTop: 4, lineHeight: 1.6}}>
                  {selectedKonzept.beschreibung}
                </div>
              )}
              <button
                onClick={() => setShowKonzeptDetailModal(false)}
                style={{
                  position: 'absolute', top: 14, right: 14,
                  background: 'rgba(var(--lbf-rot-rgb),0.06)', border: '0.5px solid var(--lbf-border)', borderRadius: 8,
                  width: 30, height: 30, cursor: 'pointer', color: 'var(--warm-gray)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Body */}
            <div style={{padding: '28px 32px', overflowY: 'auto', maxHeight: '60vh'}}>

              {selectedKonzept.lernziele && selectedKonzept.lernziele.length > 0 && (
                <div style={{marginBottom: '28px'}}>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em',
                    textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '14px'
                  }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                      <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                    Lernziele
                  </div>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                    {selectedKonzept.lernziele.map((lz, idx) => (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'flex-start', gap: '12px',
                        padding: '12px 14px', background: 'var(--bg-subtle)',
                        borderRadius: '10px', borderLeft: '3px solid #3b82f6',
                        fontSize: '14px', lineHeight: 1.5, color: 'var(--text)'
                      }}>
                        <span style={{color: '#3b82f6', fontWeight: 700, fontSize: '12px', minWidth: '20px', paddingTop: '1px'}}>{idx + 1}</span>
                        {lz}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedKonzept.handlungen && selectedKonzept.handlungen.length > 0 && (
                <div style={{marginBottom: '28px'}}>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em',
                    textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '14px'
                  }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
                    </svg>
                    Handlungen
                  </div>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                    {selectedKonzept.handlungen.map((h, idx) => (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'flex-start', gap: '12px',
                        padding: '12px 14px', background: 'var(--bg-subtle)',
                        borderRadius: '10px', borderLeft: '3px solid #10b981',
                        fontSize: '14px', lineHeight: 1.5, color: 'var(--text)'
                      }}>
                        <span style={{color: '#10b981', fontWeight: 700, fontSize: '12px', minWidth: '20px', paddingTop: '1px'}}>{idx + 1}</span>
                        {h}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedKonzept.koennen && selectedKonzept.koennen.length > 0 && (
                <div style={{marginBottom: '28px'}}>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em',
                    textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '14px'
                  }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/>
                    </svg>
                    Das Können
                  </div>
                  <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px'}}>
                    {selectedKonzept.koennen.map((k, idx) => (
                      <span key={idx} style={{
                        padding: '6px 14px', background: 'var(--lbf-info-grund-4)',
                        border: '1px solid var(--lbf-info-rand-4)', borderRadius: '20px',
                        fontSize: '13px', color: 'var(--lbf-info-text-5)', fontWeight: 500
                      }}>
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedKonzept.wissensanhang_links && selectedKonzept.wissensanhang_links.length > 0 && (
                <div style={{marginBottom: '8px'}}>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em',
                    textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '14px'
                  }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                    </svg>
                    Wissensanhang
                  </div>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                    {selectedKonzept.wissensanhang_links.map((link, idx) => (
                      <a
                        key={idx}
                        href={sichereAdresse(link.url) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'flex', alignItems: 'center', gap: '14px',
                          padding: '14px 16px', background: 'var(--bg-subtle)',
                          borderRadius: '10px', textDecoration: 'none',
                          border: '1px solid var(--border)', transition: 'border-color 0.15s'
                        }}
                      >
                        <div style={{
                          width: '36px', height: '36px', borderRadius: '8px',
                          background: 'var(--lbf-info-grund-5)', display: 'flex', alignItems: 'center',
                          justifyContent: 'center', flexShrink: 0
                        }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                          </svg>
                        </div>
                        <div style={{flex: 1, minWidth: 0}}>
                          <div style={{fontWeight: 600, fontSize: '14px', color: 'var(--text)'}}>{link.titel}</div>
                          <div style={{fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{link.url}</div>
                        </div>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                          <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                        </svg>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty state */}
              {(!selectedKonzept.lernziele || selectedKonzept.lernziele.length === 0) &&
               (!selectedKonzept.handlungen || selectedKonzept.handlungen.length === 0) &&
               (!selectedKonzept.koennen || selectedKonzept.koennen.length === 0) &&
               (!selectedKonzept.wissensanhang_links || selectedKonzept.wissensanhang_links.length === 0) && (
                <div style={{textAlign: 'center', padding: '32px 0', color: 'var(--text-secondary)', fontSize: '14px'}}>
                  Keine weiteren Inhalte vorhanden.
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{padding: '16px 32px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '10px'}}>
              <button className="btn secondary" onClick={() => { setShowKonzeptDetailModal(false); openEditKonzept(selectedKonzept) }}>
                Bearbeiten
              </button>
              <button className="btn" onClick={() => setShowKonzeptDetailModal(false)}>
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FILE PICKER SHEET */}
      {showFilePicker && (() => {
        const isTN = showFilePicker === 'tn'
        const currentLinks = isTN ? anhangLinks : dateienLinks
        const accentColor = isTN ? 'var(--warm-gray)' : 'var(--lbf-akzent)'
        const query = filePickerSearch.toLowerCase()
        const filtered = filePickerItems.filter(f => f.name.toLowerCase().includes(query))
        return (
          <>
            <div onClick={() => setShowFilePicker(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 700 }} />
            <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 701, background: 'var(--warm-bg)', borderRadius: '20px 20px 0 0', maxHeight: '80dvh', display: 'flex', flexDirection: 'column', paddingBottom: 'env(safe-area-inset-bottom)' }}>
              <div style={{ flexShrink: 0, padding: '14px 16px 10px', borderBottom: '0.5px solid var(--lbf-border-light)' }}>
                <div style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(var(--lbf-rot-rgb),0.15)', margin: '0 auto 12px' }} />
                <div style={{ fontSize: 10, fontWeight: 700, color: accentColor, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>
                  Aus Bibliothek — {isTN ? 'Für Teilnehmer' : 'Für Dozenten'}
                </div>
                <input value={filePickerSearch} onChange={e => setFilePickerSearch(e.target.value)}
                  placeholder="Suchen …" autoFocus
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: `1px solid rgba(${isTN ? '138,122,104' : '96,8,18'},0.15)`, background: 'var(--lbf-input-bg)', fontSize: 13, outline: 'none', fontFamily: 'inherit', color: 'var(--lbf-text)', boxSizing: 'border-box' }} />
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 16px' }}>
                {filePickerLoading ? (
                  <div style={{ color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>Lade…</div>
                ) : filtered.length === 0 ? (
                  <div style={{ color: 'var(--warm-gray)', fontStyle: 'italic', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>Keine Dateien gefunden</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {filtered.map(item => {
                      const ext = item.name.split('.').pop()?.toLowerCase() ?? ''
                      const alreadyLinked = currentLinks.some(l => l.id === item.id)
                      return (
                        <button key={item.id} onClick={() => isTN ? linkTNFile(item) : linkDozentFile(item)} disabled={alreadyLinked}
                          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 13px', background: alreadyLinked ? `rgba(${isTN ? '138,122,104' : '96,8,18'},0.04)` : 'var(--lbf-card)', border: `1px solid rgba(${isTN ? '138,122,104' : '96,8,18'},${alreadyLinked ? '0.2' : '0.1'})`, borderRadius: 10, cursor: alreadyLinked ? 'default' : 'pointer', textAlign: 'left', fontFamily: 'inherit', width: '100%' }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ stroke: alreadyLinked ? '#16a34a' : accentColor }} strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                          <span style={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--lbf-text)' }}>{item.name}</span>
                          <span style={{ fontSize: 10, color: 'var(--warm-gray)', textTransform: 'uppercase', flexShrink: 0 }}>{ext}</span>
                          {alreadyLinked && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )
      })()}

      {/* PDF VIEWER */}
      {pdfViewer && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 600, background: '#111', display: 'flex', flexDirection: 'column' }}>
          {/* Betrachter bleibt dunkel: #1a0e08 ist hier Flaeche, nicht Schrift */}
          <div style={{ flexShrink: 0, height: 52, background: '#1a0e08', borderBottom: '0.5px solid rgba(253,232,216,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px' }}>
            {/* Titel aus dem Anzeigenamen, nie aus der Adresse */}
            <div style={{ fontStyle: 'italic', fontSize: 13, color: '#fde8d8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' }}>{pdfViewer.titel}</div>
            <button onClick={() => setPdfViewer(null)} style={{ background: 'rgba(253,232,216,0.1)', border: 'none', borderRadius: 8, padding: '6px 14px', color: '#fde8d8', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Schließen</button>
          </div>
          <iframe src={pdfViewer.url} style={{ flex: 1, border: 'none' }} title={pdfViewer.titel || 'PDF'} />
        </div>
      )}

      {/* PRAESENTATION EDITOR */}
      {showPraesentationEditor && (() => {
        const slide = praesentationSlides[currentSlideIdx]
        if (!slide) return null
        const patBg = slide.pattern ? getPatternBg(slide.pattern) : null
        const COLORS = ['#600812','#3d0408','#1e3a8a','#065f46','#713f12','#1a1a2e','#0f0a07','#374151']
        const PATTERNS_P = ['diamante','venezia','marmo','trama','fiorentino','capitone'] as const
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'var(--warm-bg)', display: 'flex', flexDirection: 'column', fontFamily: 'inherit' }}>
            {/* Editor header */}
            <div style={{ flexShrink: 0, height: 54, background: 'var(--lbf-card)', borderBottom: '0.5px solid var(--lbf-border)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px' }}>
              <button onClick={() => { if (praesGeaendert() && !confirm('Ungespeicherte Änderungen verwerfen?')) return; setShowPraesentationEditor(false) }} aria-label="Zurück" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-gray)', padding: 4, flexShrink: 0 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg>
              </button>
              <input value={praesentationTitel} onChange={e => setPraesentationTitel(e.target.value)} placeholder="Titel der Präsentation …"
                style={{ flex: 1, background: 'var(--warm-bg)', border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', borderRadius: 8, padding: '6px 12px', color: 'var(--lbf-text)', fontSize: 14, fontStyle: 'italic', outline: 'none', fontFamily: 'inherit' }} />
              <button onClick={() => { setShowPresentationMode(true); setPresentationModeSlideIdx(0) }}
                style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid rgba(var(--lbf-rot-rgb),0.2)', background: 'transparent', color: 'var(--lbf-akzent)', fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3" fill="currentColor" stroke="none"/></svg>
                Präsentieren
              </button>
              <button onClick={savePraesentation} disabled={savingPraesentation || !praesentationTitel.trim()}
                style={{ padding: '7px 16px', borderRadius: 8, border: 'none', background: praesentationTitel.trim() ? 'var(--lbf-akzent-grund)' : 'rgba(var(--lbf-rot-rgb),0.3)', color: '#fff', fontWeight: 700, fontSize: 12, cursor: praesentationTitel.trim() ? 'pointer' : 'default', fontFamily: 'inherit', flexShrink: 0 }}>
                {savingPraesentation ? 'Speichert…' : 'Speichern'}
              </button>
            </div>

            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* Left: slide thumbnails */}
              <div style={{ width: 130, background: 'var(--lbf-card)', borderRight: '0.5px solid var(--lbf-border-light)', overflowY: 'auto', padding: '10px 8px', display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                {praesentationSlides.map((s, i) => {
                  const sPat = s.pattern ? getPatternBg(s.pattern) : null
                  return (
                    <div key={s.id} onClick={() => setCurrentSlideIdx(i)} style={{ position: 'relative', cursor: 'pointer' }}>
                      <div style={{ aspectRatio: '16/9', background: s.bg, borderRadius: 5, border: i === currentSlideIdx ? '2px solid var(--lbf-akzent)' : '2px solid var(--lbf-border)', overflow: 'hidden', position: 'relative' }}>
                        {s.imagePreview && <img src={s.imagePreview} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
                        {sPat && <div style={{ position: 'absolute', inset: 0, backgroundImage: sPat.backgroundImage, backgroundSize: sPat.backgroundSize || 'auto', zIndex: 1 }} />}
                        {s.title && <div style={{ position: 'absolute', bottom: 3, left: 4, right: 4, fontSize: 5.5, color: s.textColor || '#fff', fontStyle: 'italic', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', zIndex: 2 }}>{s.title}</div>}
                        <div style={{ position: 'absolute', top: 2, left: 3, fontSize: 5.5, color: 'rgba(255,255,255,0.55)', zIndex: 2 }}>{i + 1}</div>
                      </div>
                      {i === currentSlideIdx && (
                        <button onClick={e => { e.stopPropagation(); deletePraesSlide(i) }} style={{ position: 'absolute', top: 2, right: 2, width: 14, height: 14, borderRadius: 3, background: 'rgba(220,38,38,0.85)', border: 'none', color: '#fff', fontSize: 9, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, zIndex: 3 }}>×</button>
                      )}
                    </div>
                  )
                })}
                <button onClick={addPraesSlide} style={{ width: '100%', padding: '6px 0', borderRadius: 6, border: '1px dashed rgba(var(--lbf-rot-rgb),0.25)', background: 'transparent', color: 'var(--lbf-akzent)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>+ Folie</button>
              </div>

              {/* Center: slide canvas */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, overflow: 'auto', background: 'var(--warm-bg)' }}>
                <div style={{ width: '100%', maxWidth: 760, aspectRatio: '16/9', background: slide.bg, borderRadius: 10, position: 'relative', overflow: 'hidden', boxShadow: '0 4px 24px rgba(0,0,0,0.18)' }}>
                  {slide.imagePreview && <img src={slide.imagePreview} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }} />}
                  {patBg && <div style={{ position: 'absolute', inset: 0, backgroundImage: patBg.backgroundImage, backgroundSize: patBg.backgroundSize || 'auto', zIndex: 1 }} />}
                  {slide.imagePreview && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top,rgba(0,0,0,0.75) 0%,rgba(0,0,0,0.15) 60%,transparent 100%)', zIndex: 2 }} />}
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: slide.layout === 'blank' ? 'flex-start' : 'center', justifyContent: slide.layout === 'content' ? 'flex-end' : 'center', padding: slide.layout === 'content' ? '10% 8% 8%' : '8%', zIndex: 3, gap: 12 }}>
                    {slide.layout !== 'blank' && (
                      <input value={slide.title || ''} onChange={e => updateSlideField(slide.id, { title: e.target.value })}
                        placeholder={slide.layout === 'title' ? 'Titel eingeben …' : 'Überschrift …'}
                        style={{ background: 'transparent', border: 'none', outline: 'none', color: slide.textColor || '#fff', fontFamily: "'Atkinson Hyperlegible', sans-serif", fontSize: slide.layout === 'title' ? 'clamp(20px, 4.5vw, 52px)' : 'clamp(15px, 3vw, 34px)', fontWeight: 800, fontStyle: 'italic', textAlign: 'center', width: '100%', caretColor: slide.textColor || '#fff', textShadow: slide.imagePreview ? '0 2px 8px rgba(0,0,0,0.5)' : 'none' } as React.CSSProperties} />
                    )}
                    {(slide.layout === 'content' || slide.layout === 'blank') && (
                      <textarea value={slide.body || ''} onChange={e => updateSlideField(slide.id, { body: e.target.value })}
                        placeholder="Text eingeben …" rows={3}
                        style={{ background: 'transparent', border: 'none', outline: 'none', color: slide.textColor || '#fff', fontFamily: "'Atkinson Hyperlegible', sans-serif", fontSize: 'clamp(12px, 1.8vw, 20px)', textAlign: 'center', width: '100%', resize: 'none', caretColor: slide.textColor || '#fff', lineHeight: 1.65, opacity: 0.85, textShadow: slide.imagePreview ? '0 2px 6px rgba(0,0,0,0.5)' : 'none' } as React.CSSProperties} />
                    )}
                  </div>
                </div>
              </div>

              {/* Right: properties */}
              <div style={{ width: 190, background: 'var(--lbf-card)', borderLeft: '0.5px solid var(--lbf-border-light)', overflowY: 'auto', padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 16, flexShrink: 0 }}>
                <div>
                  <div style={{ fontSize: 8, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Hintergrund</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                    {COLORS.map(c => (
                      <button key={c} onClick={() => updateSlideField(slide.id, { bg: c })}
                        style={{ width: '100%', aspectRatio: '1', borderRadius: 6, border: `2px solid ${slide.bg === c ? 'var(--lbf-akzent)' : 'var(--lbf-border)'}`, background: c, cursor: 'pointer', padding: 0 }} />
                    ))}
                  </div>
                  <input type="color" value={slide.bg} onChange={e => updateSlideField(slide.id, { bg: e.target.value })}
                    style={{ width: '100%', height: 28, borderRadius: 6, border: '1px solid rgba(var(--lbf-rot-rgb),0.15)', marginTop: 6, cursor: 'pointer', background: 'transparent' }} />
                </div>
                <div>
                  <div style={{ fontSize: 8, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Muster</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                    <button onClick={() => updateSlideField(slide.id, { pattern: null })}
                      style={{ aspectRatio: '1', borderRadius: 5, border: `2px solid ${!slide.pattern ? 'var(--lbf-akzent)' : 'var(--lbf-border)'}`, background: 'var(--warm-bg)', cursor: 'pointer', fontSize: 7, color: 'var(--warm-gray)' }}>Kein</button>
                    {PATTERNS_P.map(pat => {
                      const pp = getPatternBg(pat)
                      return pp ? (
                        <button key={pat} onClick={() => updateSlideField(slide.id, { pattern: pat })}
                          style={{ aspectRatio: '1', borderRadius: 5, border: `2px solid ${slide.pattern === pat ? 'var(--lbf-akzent)' : 'var(--lbf-border)'}`, background: slide.bg, backgroundImage: pp.backgroundImage, backgroundSize: pp.backgroundSize || 'auto', cursor: 'pointer' }} />
                      ) : null
                    })}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 8, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Textfarbe</div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {['#ffffff','#fde8d8','#1a0e08','#600812'].map(c => (
                      <button key={c} onClick={() => updateSlideField(slide.id, { textColor: c })}
                        style={{ flex: 1, height: 26, borderRadius: 6, border: `2px solid ${slide.textColor === c ? 'var(--lbf-akzent)' : 'var(--lbf-border)'}`, background: c, cursor: 'pointer', padding: 0 }} />
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 8, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Layout</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {(['title','content','image','blank'] as const).map(l => (
                      <button key={l} onClick={() => updateSlideField(slide.id, { layout: l })}
                        style={{ padding: '5px 8px', borderRadius: 6, border: `1px solid ${slide.layout === l ? 'var(--lbf-akzent)' : 'var(--lbf-border)'}`, background: slide.layout === l ? 'rgba(var(--lbf-rot-rgb),0.07)' : 'transparent', color: slide.layout === l ? 'var(--lbf-akzent)' : 'var(--warm-gray)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', fontWeight: slide.layout === l ? 700 : 400 }}>
                        {l === 'title' ? 'Titel' : l === 'content' ? 'Inhalt' : l === 'image' ? 'Bild' : 'Leer'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 8, fontWeight: 700, color: 'var(--lbf-akzent)', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Bild</div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', border: '1px dashed rgba(var(--lbf-rot-rgb),0.25)', borderRadius: 8, cursor: 'pointer', color: 'var(--lbf-akzent)', fontSize: 11 }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                    Bild hochladen
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      const preview = URL.createObjectURL(f)
                      updateSlideField(slide.id, { imageFile: f, imagePreview: preview, imageExistingUrl: null })
                      e.target.value = ''
                    }} />
                  </label>
                  {slide.imagePreview && (
                    <button onClick={() => updateSlideField(slide.id, { imageFile: null, imagePreview: null, imageExistingUrl: null })}
                      style={{ marginTop: 5, width: '100%', padding: '4px 0', borderRadius: 6, border: '1px solid rgba(220,38,38,0.3)', background: 'transparent', color: '#dc2626', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit' }}>
                      Bild entfernen
                    </button>
                  )}
                </div>
                {praesentationSlides.length > 1 && (
                  <button onClick={() => deletePraesSlide(currentSlideIdx)}
                    style={{ padding: '6px 0', borderRadius: 8, border: '1px solid rgba(220,38,38,0.25)', background: 'transparent', color: 'rgba(220,38,38,0.65)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', marginTop: 'auto' }}>
                    Folie löschen
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {/* PRESENTATION FULLSCREEN */}
      {showPresentationMode && (() => {
        const slide = praesentationSlides[presentationModeSlideIdx]
        const total = praesentationSlides.length
        if (!slide) return null
        const pat = slide.pattern ? getPatternBg(slide.pattern) : null
        const goSlide = (dir: 1 | -1) => setPresentationModeSlideIdx(p => Math.max(0, Math.min(total - 1, p + dir)))
        let touchStartX = 0
        return (
          <div tabIndex={0} ref={el => el?.focus()} onKeyDown={e => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') goSlide(1)
            if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') goSlide(-1)
            if (e.key === 'Escape') setShowPresentationMode(false)
          }} onTouchStart={e => { touchStartX = e.touches[0].clientX }}
          onTouchEnd={e => { const dx = e.changedTouches[0].clientX - touchStartX; if (Math.abs(dx) > 50) goSlide(dx < 0 ? 1 : -1) }}
          style={{ position: 'fixed', inset: 0, zIndex: 9000, background: '#000', outline: 'none', cursor: 'none' }}>
            {/* Slide */}
            <div style={{ width: '100%', height: '100%', background: slide.bg, position: 'relative', overflow: 'hidden' }}>
              {slide.imagePreview && <img src={slide.imagePreview} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }} />}
              {pat && <div style={{ position: 'absolute', inset: 0, backgroundImage: pat.backgroundImage, backgroundSize: pat.backgroundSize || 'auto', zIndex: 1 }} />}
              {slide.imagePreview && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top,rgba(0,0,0,0.8) 0%,rgba(0,0,0,0.1) 55%,transparent 100%)', zIndex: 2 }} />}
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: slide.layout === 'content' ? 'flex-end' : 'center', padding: slide.layout === 'content' ? '6vw 8vw 10vw' : '6vw 8vw', zIndex: 3, gap: '2vh' }}>
                {slide.layout !== 'blank' && slide.title && (
                  <div style={{ color: slide.textColor || '#fff', fontSize: 'clamp(28px, 5.5vw, 80px)', fontWeight: 800, fontStyle: 'italic', textAlign: 'center', lineHeight: 1.1, textShadow: slide.imagePreview ? '0 3px 16px rgba(0,0,0,0.6)' : 'none' }}>{slide.title}</div>
                )}
                {(slide.layout === 'content' || slide.layout === 'blank') && slide.body && (
                  <div style={{ color: slide.textColor || '#fff', fontSize: 'clamp(16px, 2.2vw, 32px)', textAlign: 'center', lineHeight: 1.7, opacity: 0.88, maxWidth: '80vw', textShadow: slide.imagePreview ? '0 2px 10px rgba(0,0,0,0.5)' : 'none' }}>{slide.body}</div>
                )}
              </div>
            </div>
            {/* Controls overlay (visible on hover) */}
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 70, background: 'linear-gradient(to top,rgba(0,0,0,0.7),transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, zIndex: 10, cursor: 'auto' }}>
              <button onClick={() => goSlide(-1)} disabled={presentationModeSlideIdx === 0}
                style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', background: presentationModeSlideIdx > 0 ? 'rgba(255,255,255,0.15)' : 'transparent', color: presentationModeSlideIdx > 0 ? '#fff' : 'rgba(255,255,255,0.2)', cursor: presentationModeSlideIdx > 0 ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
              </button>
              <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                {praesentationSlides.map((_, i) => (
                  <div key={i} onClick={() => setPresentationModeSlideIdx(i)}
                    style={{ width: i === presentationModeSlideIdx ? 22 : 6, height: 6, borderRadius: 3, background: i === presentationModeSlideIdx ? '#fff' : 'rgba(255,255,255,0.3)', cursor: 'pointer', transition: 'width 0.2s' }} />
                ))}
              </div>
              <button onClick={() => goSlide(1)} disabled={presentationModeSlideIdx >= total - 1}
                style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', background: presentationModeSlideIdx < total - 1 ? 'rgba(255,255,255,0.15)' : 'transparent', color: presentationModeSlideIdx < total - 1 ? '#fff' : 'rgba(255,255,255,0.2)', cursor: presentationModeSlideIdx < total - 1 ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
              <button onClick={() => setShowPresentationMode(false)} style={{ padding: '6px 14px', borderRadius: 8, border: 'none', background: 'rgba(255,255,255,0.15)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Beenden</button>
            </div>
          </div>
        )
      })()}

      <style>{`
        .content {
          max-width: 1100px;
          margin: 0 auto;
          padding: 1rem 1.25rem;
          padding-top: 130px;
          padding-bottom: 100px;
        }

        @keyframes slideInRight {
          from { transform: translateX(120%); opacity: 0; }
          to   { transform: translateX(0);   opacity: 1; }
        }

        @keyframes pulseDot {
          0%, 100% { opacity: 1; }
          50%      { opacity: 0.35; }
        }

        .toast {
          position: fixed;
          bottom: 32px;
          right: 24px;
          z-index: 9999;
          padding: 14px 20px;
          border-radius: 14px;
          font-weight: 600;
          font-size: 14px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.14);
          animation: slideInRight 0.25s cubic-bezier(0.34, 1.56, 0.64, 1) both;
          max-width: 320px;
        }

        .toast-success { background: var(--lbf-ok-grund); border: 1px solid #bbf7d0; color: var(--lbf-ok-text); }
        .toast-error   { background: var(--lbf-fehler-grund); border: 1px solid #fecaca; color: var(--lbf-fehler-text-2); }

        .action-toolbar {
          background: var(--bg-card);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border-bottom: 0.5px solid var(--border);
          padding: 0.5rem 1rem;
          display: flex;
          gap: 0.3rem;
          align-items: center;
          position: sticky;
          top: 60px;
          z-index: 99;
        }

        .action-btn {
          border: none;
          background: transparent;
          color: var(--text-secondary);
          padding: 0.45rem 0.75rem;
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.15s;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-family: inherit;
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
        }

        .action-btn:hover {
          background: var(--bg-hover);
          color: var(--text);
        }

        .action-btn.active {
          background: var(--accent);
          color: #fff;
        }

        .action-btn.primary {
          background: var(--accent);
          color: #fff;
          margin-left: auto;
        }

        .action-btn.primary:hover { opacity: 0.85; }

        .btn-label { font-size: 13px; }

        .cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 14px;
        }

        .card {
          background: var(--bg-card);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border-radius: 16px;
          padding: 18px 18px 14px 18px;
          border: 0.5px solid var(--border);
          border-left: 4px solid transparent;
          box-shadow: 0 2px 12px rgba(0,0,0,0.06);
          position: relative;
          transition: all 0.2s;
          cursor: pointer;
        }

        .card.status-geplant     { border-left-color: #3b82f6; }
        .card.status-laufend     { border-left-color: #f59e0b; }
        .card.status-abgeschlossen { border-left-color: #22c55e; }
        .card.status-abgesagt    { border-left-color: #ef4444; }

        .card:hover {
          transform: translateY(-3px);
          box-shadow: 0 8px 24px rgba(0,0,0,0.1);
          border-color: var(--border-medium);
        }
        .card.status-geplant:hover     { border-left-color: #3b82f6; }
        .card.status-laufend:hover     { border-left-color: #f59e0b; }
        .card.status-abgeschlossen:hover { border-left-color: #22c55e; }
        .card.status-abgesagt:hover    { border-left-color: #ef4444; }

        .card-menu-container {
          position: absolute;
          top: 14px;
          right: 14px;
        }

        .menu-dots {
          background: var(--bg-subtle);
          border: 0.5px solid var(--border-medium);
          border-radius: 8px;
          width: 30px;
          height: 30px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: var(--text-secondary);
          transition: all 0.15s;
        }

        .menu-dots:hover {
          background: var(--bg-hover);
          color: var(--accent);
        }

        .card-menu-dropdown {
          position: absolute;
          top: 36px;
          right: 0;
          background: var(--bg-card);
          backdrop-filter: blur(20px);
          border: 0.5px solid var(--border-medium);
          border-radius: 12px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.15);
          min-width: 160px;
          overflow: hidden;
          display: none;
          flex-direction: column;
          z-index: 100;
        }

        .card-menu-dropdown.show {
          display: flex;
        }

        .menu-item {
          background: none;
          border: none;
          cursor: pointer;
          padding: 11px 16px;
          font-size: 14px;
          transition: background 0.15s;
          font-weight: 600;
          text-align: left;
          white-space: nowrap;
          color: var(--text);
          font-family: inherit;
        }

        .menu-item:hover { background: var(--bg-hover); }
        .menu-item.danger { color: #dc2626; }
        .menu-item.danger:hover { background: var(--lbf-fehler-grund); }

        .card-type {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.07em;
          margin-bottom: 5px;
        }

        .card-name {
          font-weight: 700;
          font-size: 17px;
          margin-bottom: 6px;
          color: var(--text);
          line-height: 1.3;
          padding-right: 32px;
        }

        .card-meta {
          font-size: 13px;
          color: var(--text-secondary);
          margin-bottom: 10px;
          line-height: 1.5;
        }

        .card-status-info { margin: 8px 0 10px; }

        .status-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.02em;
        }

        .status-badge.geplant      { background: #eff6ff; color: #1d4ed8; }
        .status-badge.laufend      { background: var(--lbf-warn-grund); color: var(--lbf-warn-text-2); }
        .status-badge.abgeschlossen { background: var(--lbf-ok-grund); color: var(--lbf-ok-text-2); }
        .status-badge.abgesagt     { background: var(--lbf-fehler-grund); color: var(--lbf-fehler-text-2); }
        .status-badge.lernbar      { background: #eff6ff; color: #1d4ed8; }

        .card-stats {
          display: flex;
          gap: 14px;
          font-size: 12px;
          font-weight: 600;
          color: var(--text-secondary);
          border-top: 0.5px solid var(--border);
          padding-top: 10px;
          margin-top: 4px;
        }

        .stat-item {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .empty-state {
          text-align: center;
          padding: 64px 20px;
          color: var(--text-secondary);
          font-size: 15px;
        }

        .modal {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.5);
          display: none;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 20px;
        }

        .modal.show { display: flex; }

        .modal-content {
          background: var(--bg-card);
          backdrop-filter: blur(40px);
          -webkit-backdrop-filter: blur(40px);
          border-radius: 18px;
          max-width: 520px;
          width: 100%;
          max-height: 90vh;
          overflow-y: auto;
          padding: 24px;
          box-shadow: 0 12px 40px rgba(0,0,0,0.2);
          border: 0.5px solid var(--border);
        }

        .modal-content.large { max-width: 700px; }

        .modal-content h3 {
          margin: 0 0 16px 0;
          color: var(--accent);
          font-weight: 800;
        }

        .modal-content h4 {
          margin: 0 0 12px 0;
          color: var(--text);
          font-weight: 700;
        }

        .field { margin-bottom: 16px; }

        .field label {
          font-weight: 700;
          font-size: 12px;
          color: var(--text-secondary);
          display: block;
          margin-bottom: 6px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .field input,
        .field select,
        .field textarea {
          padding: 10px 12px;
          border: 0.5px solid var(--border-medium);
          border-radius: 10px;
          background: var(--bg);
          font-size: 15px;
          font-family: inherit;
          width: 100%;
          color: var(--text);
          transition: border-color 0.15s;
        }

        .field input:focus,
        .field select:focus,
        .field textarea:focus {
          outline: none;
          border-color: var(--accent);
          box-shadow: 0 0 0 3px rgba(185,28,28,0.1);
        }

        .modal-actions {
          display: flex;
          gap: 8px;
          justify-content: flex-end;
          margin-top: 24px;
        }

        .btn {
          background: var(--bg-subtle);
          color: var(--text);
          padding: 10px 20px;
          border-radius: 10px;
          cursor: pointer;
          font-weight: 700;
          transition: all 0.15s;
          font-family: inherit;
          border: 0.5px solid var(--border-medium);
          font-size: 14px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .btn:hover { background: var(--bg-hover); }
        .btn.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
        .btn.primary:hover { opacity: 0.85; }

        .btn-small {
          background: var(--bg-subtle);
          color: var(--text);
          padding: 6px 12px;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 600;
          transition: all 0.15s;
          font-family: inherit;
          border: 0.5px solid var(--border-medium);
          font-size: 12px;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        .btn-small:hover { background: var(--bg-hover); }
        .btn-small.danger { color: #dc2626; }
        .btn-small.danger:hover { background: var(--lbf-fehler-grund); }
        .btn-small.primary { background: var(--accent); color: #fff; border-color: var(--accent); }

        .btn-icon {
          background: none;
          border: none;
          cursor: pointer;
          padding: 4px;
          color: var(--text-secondary);
          transition: all 0.15s;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 6px;
        }

        .btn-icon:hover { background: var(--bg-hover); color: var(--text); }
        .btn-icon.danger:hover { background: var(--lbf-fehler-grund); color: #dc2626; }

        .tabs {
          display: flex;
          gap: 2px;
          border-bottom: 1px solid var(--border);
          margin-bottom: 20px;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
        }

        .tab {
          background: none;
          border: none;
          padding: 10px 16px;
          cursor: pointer;
          font-weight: 600;
          font-size: 13px;
          color: var(--text-secondary);
          transition: all 0.15s;
          border-bottom: 2px solid transparent;
          margin-bottom: -1px;
          white-space: nowrap;
          flex-shrink: 0;
          font-family: inherit;
        }

        .tab:hover { color: var(--text); }
        .tab.active { color: var(--accent); border-bottom-color: var(--accent); }
        .tab-content { min-height: 200px; }

        .list-editor {
          background: var(--bg-subtle);
          border: 0.5px solid var(--border);
          border-radius: 10px;
          padding: 12px;
        }

        .list-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: var(--bg-card);
          padding: 10px 12px;
          border-radius: 8px;
          margin-bottom: 8px;
          gap: 12px;
          border: 0.5px solid var(--border);
        }

        .list-item:last-of-type { margin-bottom: 12px; }
        .add-item, .add-link { display: flex; gap: 8px; }

        .add-item input, .add-link input {
          flex: 1;
          padding: 8px 12px;
          border: 0.5px solid var(--border-medium);
          border-radius: 8px;
          font-size: 14px;
          font-family: inherit;
          background: var(--bg);
          color: var(--text);
        }

        .teilnehmer-list {
          border: 0.5px solid var(--border);
          border-radius: 10px;
          padding: 12px;
          background: var(--bg-subtle);
        }

        .dokument-item {
          background: var(--bg-subtle);
          padding: 12px;
          border-radius: 10px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          border: 0.5px solid var(--border);
        }

        .modul-item {
          background: var(--bg-subtle);
          padding: 12px;
          border-radius: 10px;
          border: 0.5px solid var(--border);
        }

        .anwesend-btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }

        @media (max-width: 768px) {
          .action-toolbar {
            flex-wrap: nowrap;
            overflow-x: auto;
            overflow-y: hidden;
            -webkit-overflow-scrolling: touch;
            justify-content: flex-start;
            gap: 0.25rem;
            padding: 0.35rem 0.75rem;
            max-width: 100vw;
            box-sizing: border-box;
          }
          .action-toolbar::-webkit-scrollbar { display: none; }

          .action-btn { flex-shrink: 0; padding: 0.4rem 0.6rem; gap: 4px; }
          .action-btn svg { width: 15px; height: 15px; }
          .btn-label { display: none; }

          /* Content */
          .content {
            padding-top: 110px;
            padding-left: 12px;
            padding-right: 12px;
            padding-bottom: 72px;
            overflow-x: hidden;
          }

          .toast { bottom: 68px; right: 10px; left: 10px; max-width: none; }

          .cards-grid { grid-template-columns: 1fr; gap: 10px; }
          .card { padding: 14px 14px 12px 14px; }

          .modal { align-items: flex-end; padding: 0; }
          .modal-content {
            border-radius: 20px 20px 0 0;
            max-width: 100%;
            width: 100%;
            max-height: 85vh;
            padding: 16px 14px 0;
            box-sizing: border-box;
            overflow-x: hidden;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            display: flex;
            flex-direction: column;
          }
          .modal-content.large { max-width: 100%; }
          .modal-content h3 { font-size: 1rem; margin-bottom: 0.6rem; flex-shrink: 0; }
          .modal-content h4 { font-size: 0.9rem; }

          .field { margin-bottom: 10px; }
          .field label { font-size: 11px; margin-bottom: 4px; }
          .field input, .field select, .field textarea { padding: 8px 10px; font-size: 14px; }

          .modal-actions {
            position: sticky;
            bottom: 0;
            background: var(--bg-card);
            padding: 10px 0 calc(14px + env(safe-area-inset-bottom));
            margin-top: 8px;
            flex-shrink: 0;
          }
        }
      `}</style>

    </div>
  )
}
