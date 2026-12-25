// Der Abschluss: prüfen, Absender bestätigen, absenden.
//
// Was fehlt, steht hier, mit dem Grund, den die Regel nennt, und einem
// Griff, der zu dem Zettel springt, auf dem es steht. Ein Knopf, der nur
// "unvollständig" sagt, schickt einen suchen.
//
// Abgesendet wird über die Route des Servers (Bauplan v2, 4.2, 4.4): er prüft
// den Absender (Passwort, Anmeldung oder Name frei) und setzt Frist und
// Besatzung selbst. Ohne Netz, bei zu vielen Anfragen oder einer Störung
// liegt das Protokoll in der Warteschlange des Geräts, ohne Passwort.
// Ein schon abgesendetes Protokoll wird weiter direkt geändert; der Server
// schützt dabei Absender, Frist, Druckname und Besatzung. Ohne Netz geht das
// nicht: die Eingaben bleiben dann in der Maske.

import { useState } from 'react'
import { mitFassung, NEUE_FASSUNG } from '../../../lib/protokoll'
import { kleineHilfeNachziehen } from '../../../katalog/dienst'
import { standVon, type AbsenderEintrag } from '../../../lib/formular/absender'
import { aktuelleTokenId, direktAendern, neueKennung, type Stand } from '../../../lib/formular/api'
import { ablegenMitMeldung, sendenOderAblegen } from '../../../lib/formular/versand'
import type { NeuerEintrag } from '../../../lib/formular/warteschlange'
import type { Werte } from './DokuFeld'
import { aenderbar, fristRestText, protokollnummer, pruefen, titel } from './absenden'

export { aenderbar } from './absenden'
import { zettelVon } from './zettel'
import PflichtListe from './PflichtListe'
import AbsenderFeld, { Textknopf, absenderAngabe, sendeKnopfText, vorDemSenden } from '../absender/AbsenderFeld'
import { warteschlangeMelden } from '../absender/Warteschlange'
import { ABSENDER_TEXTE as T, modusAusStand } from '../absender/texte'

const ROT = 'var(--lbf-akzent)'
/** Der Akzent als gefüllte Fläche mit heller Schrift darauf. */
const ROT_GRUND = 'var(--lbf-akzent-grund)'
const TEXT = 'var(--lbf-text)'
const GRAU = 'var(--warm-gray)'
const LINIE = 'rgba(var(--lbf-rot-rgb),0.14)'

/** Was nach dem Absenden auf dem Schirm steht. */
export type Gesendet = {
  /** Protokollnummer, leer, wenn es auf dem Gerät liegt. */
  nummer: string
  offline: boolean
  /** Meldung der Ablage („Ohne Netz gespeichert …“). */
  meldung?: string
  /** Der gespeicherte Absender (Route), null beim alten Weg. */
  absender?: AbsenderEintrag | null
  /** Ein abgesendetes Protokoll wurde geändert. */
  geaendert?: boolean
  /** Auf dem alten Weg gesendet (Server ohne Formular-Hooks): die Besatzung ist dann nicht verknüpft. */
  alterWeg?: boolean
}

export default function Absenden({
  werte, orgId, orgCode, protokollId, angelegt = '', stand, alterServer, anderer, onAnderer,
  kennung, onKennung, onGesendet, onSpringen, basis, ungeklaert = 0, onVeraltet,
}: {
  werte: Werte
  orgId: string
  orgCode: string
  /** Gesetzt, wenn ein schon abgesendetes Protokoll geändert wird. */
  protokollId?: string
  /** `created` des geladenen Protokolls (Frist älterer Sätze). */
  angelegt?: string
  stand: Stand | null
  alterServer: boolean
  /** „Anderer Absender“: ohne Token senden, obwohl jemand angemeldet ist. */
  anderer: boolean
  onAnderer: (v: boolean) => void
  /** Kennung des neuen Satzes; entsteht beim ersten Versuch und bleibt in der Maske. */
  kennung: string
  onKennung: (id: string) => void
  onGesendet: (g: Gesendet) => void
  onSpringen: (zettelId: string) => void
  /** Sanitätsdienst: der geladene Stand, wenn mehrere nachtragen (nachtrag.ts). Sonst undefined. */
  basis?: Werte
  /** Noch nicht geklärte Angaben aus dem Zusammenführen */
  ungeklaert?: number
  /** Jemand war schneller: neu laden und zusammenführen; null, wenn das nicht ging. */
  onVeraltet?: () => Promise<{ werte: Werte; basis: Werte; konflikte: number } | null>
}) {
  const [sendet, setSendet] = useState(false)
  const [meldung, setMeldung] = useState('')
  const [passwort, setPasswort] = useState('')
  /** Nach „gesperrt“: dieser Eintrag lässt sich auf dem Gerät ablegen, bis zum Ende der Sperre. */
  const [ablage, setAblage] = useState<{ e: NeuerEintrag; mitAnmeldung: boolean; sekunden?: number; text: string } | null>(null)
  const { haelt, fehlt } = pruefen(werte)

  const aendert = Boolean(protokollId)
  const zustand = aendert ? aenderbar(werte, angelegt) : 'ja'
  const inFrist = zustand === 'ja'
  const gesperrt = haelt.length > 0 || !inFrist || ungeklaert > 0
  const modus = modusAusStand(stand, 'patienten')
  const unterschrift = String(werte.unterschrift ?? '')

  async function aendern() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setMeldung(T.aendernOhneNetz); return }
    setSendet(true)
    setMeldung('')
    try {
      // Mit Token, wenn dieses Gerät eine gültige Sitzung hat (Unitas über „Bearbeiten“)
      let w = werte, b = basis
      for (let versuch = 0; ; versuch++) {
        // Sanitätsdienst: Passt die kleine Hilfeleistung nicht mehr zu den Angaben, geht auch ihr Satz
        if (b) w = kleineHilfeNachziehen(w)
        const r = await direktAendern('patients', protokollId!, { title: titel(w), payload: w, ...(b ? { stand: standVon(b) } : {}) }, { mitAnmeldung: aktuelleTokenId() !== '' })
        if (r.ok === true) break
        if (r.grund !== 'geaendert' || !onVeraltet || versuch >= 3) {
          setMeldung(r.grund === 'netz' ? T.aendernOhneNetz : (r.text || T.aendernFehler))
          return
        }
        const neu = await onVeraltet()
        if (!neu) { setMeldung(T.aendernFehler); return }
        // Verschieden eingetragen: Ein Mensch entscheidet. Fehlt danach etwas, steht es in der Liste.
        if (neu.konflikte > 0) { setMeldung(T.aendernKlaeren); return }
        if (pruefen(neu.werte).haelt.length > 0) { setMeldung(T.aendernNeu); return }
        w = neu.werte
        b = neu.basis
      }
      onGesendet({ nummer: protokollnummer(protokollId!), offline: false, geaendert: true })
    } finally {
      setSendet(false)
    }
  }

  async function absenden() {
    if (gesperrt || sendet) return
    setAblage(null)
    if (aendert) { await aendern(); return }

    const online = typeof navigator === 'undefined' || navigator.onLine !== false
    const vorher = vorDemSenden({ stand, alterServer, formular: 'patienten', anderer, name: unterschrift, passwort, online })
    if (vorher) { setMeldung(vorher); return }

    setSendet(true)
    setMeldung('')
    const id = kennung || neueKennung()
    if (!kennung) onKennung(id)
    const angabe = absenderAngabe({ stand, formular: 'patienten', anderer, name: unterschrift, passwort })
    // Das Passwort lebt nur in diesem Aufruf; das Feld ist danach leer
    setPasswort('')
    const e: NeuerEintrag = {
      id, formular: 'patienten', maske: 'doku', orgCode, orgId,
      absenderName: angabe.mitAnmeldung ? (stand?.angemeldet?.name ?? '') : unterschrift.trim(),
      angemeldetId: '',
      daten: { title: titel(werte), payload: mitFassung(werte, NEUE_FASSUNG) },
    }
    try {
      const r = await sendenOderAblegen(e, angabe, { modus })
      if (r.art === 'gesendet') {
        onGesendet({ nummer: protokollnummer(r.id), offline: false, absender: r.absender, alterWeg: r.alterWeg })
      } else if (r.art === 'abgelegt') {
        warteschlangeMelden()
        onGesendet({ nummer: '', offline: true, meldung: r.meldung })
      } else if (r.art === 'nicht_abgelegt') {
        setMeldung(r.meldung)
      } else {
        setMeldung(r.meldung)
        if (r.ablegenAnbieten) setAblage({ e, mitAnmeldung: angabe.mitAnmeldung, sekunden: r.sekunden, text: r.meldung })
      }
    } finally {
      setSendet(false)
    }
  }

  function aufGeraetAblegen() {
    if (!ablage) return
    const r = ablegenMitMeldung(ablage.e, { modus, mitAnmeldung: ablage.mitAnmeldung, anlass: 'gesperrt', sekunden: ablage.sekunden, text: ablage.text })
    setAblage(null)
    if (!r.gespeichert) { setMeldung(r.meldung); return }
    warteschlangeMelden()
    onGesendet({ nummer: '', offline: true, meldung: r.meldung })
  }

  /**
   * Modus Passwort, kein Passwort zur Hand: ohne Passwort auf dem Gerät ablegen (Befund
   * Client-Abläufe 5). Die Karte der Warteschlange fragt weiter nach dem Passwort und
   * bietet bei eindeutigem Namen „Ohne Passwort senden“ (PO-Entscheidung 1).
   */
  function ohnePasswortAblegen() {
    if (haelt.length > 0 || !inFrist || sendet || aendert) return
    if (!unterschrift.trim()) { setMeldung('Bitte einen Namen eintragen.'); return }
    setAblage(null)
    setPasswort('')
    const id = kennung || neueKennung()
    if (!kennung) onKennung(id)
    const e: NeuerEintrag = {
      id, formular: 'patienten', maske: 'doku', orgCode, orgId,
      absenderName: unterschrift.trim(), angemeldetId: '',
      daten: { title: titel(werte), payload: mitFassung(werte, NEUE_FASSUNG) },
    }
    const r = ablegenMitMeldung(e, { modus, mitAnmeldung: false, anlass: 'ohne_passwort' })
    if (!r.gespeichert) { setMeldung(r.meldung); return }
    warteschlangeMelden()
    onGesendet({ nummer: '', offline: true, meldung: r.meldung })
  }

  const knopf = sendet ? 'Sendet …'
    : haelt.length > 0 ? 'Noch nicht vollständig'
    : zustand === 'ausstehend' ? 'Wartet auf Unterschrift'
    : !inFrist ? 'Frist abgelaufen'
    : ungeklaert > 0 ? 'Erst klären'
    : aendert ? 'Änderungen übernehmen'
    : sendeKnopfText({ stand, anderer }, 'Protokoll absenden')

  return (
    <section
      style={{ background: 'var(--lbf-card)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.07)', borderLeft: `3px solid ${ROT}`, overflow: 'clip', marginBottom: 10 }}
    >
      <div style={{ padding: '11px 12px', borderBottom: `0.5px solid ${LINIE}` }}>
        <h2 style={{ margin: 0, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: ROT }}>
          Absenden
        </h2>
      </div>
      <div style={{ padding: '10px 12px 12px' }}>
        <PflichtListe haelt={haelt} fehlt={fehlt} onSpringen={onSpringen} />

        {/* Wer abgibt: nur beim neuen Protokoll. Beim Ändern bleibt der Absender, wie er ist. */}
        {!aendert ? (
          <AbsenderFeld
            orgCode={orgCode} formular="patienten" stand={stand} alterServer={alterServer}
            name={unterschrift} passwort={passwort} onPasswort={setPasswort}
            anderer={anderer} onAnderer={onAnderer} nameHerkunft="Unterschrift"
            onSenden={() => { void absenden() }}
            onAblegen={gesperrt ? undefined : ohnePasswortAblegen}
            onZumNamen={() => { const z = zettelVon('unterschrift'); if (z) onSpringen(z.id) }}
          />
        ) : null}

        {zustand === 'ausstehend' ? (
          <Warnung>{T.aendernAusstehend}</Warnung>
        ) : null}

        {ungeklaert > 0 ? <Warnung>{T.aendernKlaeren}</Warnung> : meldung ? <Warnung>{meldung}</Warnung> : null}
        {ablage ? (
          <div style={{ marginBottom: 10 }}>
            <Textknopf onClick={aufGeraetAblegen}>{T.ablegen}</Textknopf>
          </div>
        ) : null}

        <button
          type="button" onClick={() => { void absenden() }} disabled={gesperrt || sendet}
          style={{
            width: '100%', padding: '13px 12px', border: 'none', borderRadius: 12,
            background: gesperrt ? 'rgba(var(--lbf-rot-rgb),0.15)' : ROT_GRUND, color: '#fff',
            fontFamily: 'inherit', fontSize: 12, fontWeight: 700,
            textTransform: 'uppercase', letterSpacing: '0.06em',
            cursor: gesperrt || sendet ? 'default' : 'pointer',
          }}
        >
          {knopf}
        </button>
        <div style={{ fontSize: 11, fontStyle: 'italic', color: GRAU, marginTop: 6, lineHeight: 1.45 }}>
          {aendert
            ? inFrist
              ? `Änderungsfrist ${fristRestText(werte, angelegt)}. Danach ist das Protokoll eingereicht.`
              : zustand === 'ausstehend' ? '' : 'Die Frist ist abgelaufen. Das Protokoll ist eingereicht.'
            : T.dokuHinweis}
        </div>
      </div>
    </section>
  )
}

function Warnung({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: '8px 11px', marginBottom: 10, background: 'var(--lbf-warn-grund)', border: '0.5px solid #fde047', borderRadius: 8, fontSize: 12, fontStyle: 'italic', color: 'var(--lbf-warn-text)', lineHeight: 1.45 }}>
      {children}
    </div>
  )
}
