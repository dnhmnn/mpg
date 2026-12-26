// Karten im Formular eines Falls: offene Konflikte, „Kleine Hilfeleistung“ und der Abschluss.
// Die Maske selbst ist dieselbe wie überall (public/doku/Doku.tsx).

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { KLEINE_HILFE, kleineHilfe, kleineHilfeGetan, kleineHilfeGetanSetzen, kleineHilfeHindernisse, kleineHilfeSetzen } from '../../katalog/dienst'
import { verbleibInfo } from '../../lib/sanitaet/verbleib'
import type { Werte } from '../public/doku/DokuFeld'
import { pruefen } from '../public/doku/absenden'
import PflichtListe from '../public/doku/PflichtListe'
import type { Konflikt } from '../public/doku/zusammenfuehren'
import { konfliktText } from './anzeige'
import { konfliktSchluessel, type Zustand } from './schreiber'

const ROT = 'var(--lbf-akzent)'
const ROT_GRUND = 'var(--lbf-akzent-grund)'
const TEXT = 'var(--lbf-text)'
const GRAU = 'var(--warm-gray)'
const LINIE = 'rgba(var(--lbf-rot-rgb),0.14)'

const KARTE: CSSProperties = { background: 'var(--lbf-card)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.07)', borderLeft: `3px solid ${ROT}`, overflow: 'clip', marginBottom: 10 }
const KNOPF: CSSProperties = { minHeight: 44, padding: '9px 14px', borderRadius: 10, fontFamily: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer' }
const LEISE: CSSProperties = { ...KNOPF, background: 'var(--lbf-card)', border: `0.5px solid ${LINIE}`, color: ROT }
const VOLL: CSSProperties = { ...KNOPF, background: ROT_GRUND, border: 'none', color: '#fff' }

function Karte({ titel, warn, children }: { titel: string; warn?: boolean; children: ReactNode }) {
  return (
    <section style={{ ...KARTE, ...(warn ? { borderLeftColor: 'var(--lbf-warn-text-2)' } : {}) }}>
      <div style={{ padding: '11px 12px', borderBottom: `0.5px solid ${LINIE}` }}>
        <h2 style={{ margin: 0, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: warn ? 'var(--lbf-warn-text-2)' : ROT }}>{titel}</h2>
      </div>
      <div style={{ padding: '10px 12px 12px' }}>{children}</div>
    </section>
  )
}

export function Hinweis({ children }: { children: ReactNode }) {
  return (
    <div role="status" style={{ padding: '8px 11px', marginBottom: 10, background: 'var(--lbf-warn-grund)', border: '0.5px solid #fde047', borderRadius: 8, fontSize: 13, color: 'var(--lbf-warn-text)', lineHeight: 1.45 }}>
      {children}
    </div>
  )
}

/** Zwei haben dieselbe Angabe verschieden eingetragen: Ein Mensch entscheidet, nie die App. */
export function Konflikte({ konflikte, werte, wer, ich, onKlaeren, onSpringen }: {
  konflikte: Konflikt[]; werte: Werte; wer: string; ich: string
  onKlaeren: (k: Konflikt, wahl: 'meins' | 'lassen') => void
  onSpringen: (zettelId: string) => void
}) {
  if (konflikte.length === 0) return null
  return (
    <Karte titel={konflikte.length === 1 ? 'Abweichende Angabe' : `${konflikte.length} abweichende Angaben`} warn>
      <p style={{ margin: '0 0 4px', fontSize: 13, color: TEXT, lineHeight: 1.45 }}>
        {wer && wer === ich ? 'Auf einem anderen Gerät hast du gleichzeitig' : `${wer || 'Eine andere Person'} hat gleichzeitig`} dokumentiert. Bitte die zutreffende Angabe wählen.
      </p>
      {konflikte.map((k) => {
        const t = konfliktText(k, werte)
        return (
          <div key={konfliktSchluessel(k)} style={{ borderTop: `0.5px solid ${LINIE}`, padding: '10px 0 4px', marginTop: 8 }}>
            <button type="button" onClick={() => t.zettel && onSpringen(t.zettel)} style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, color: TEXT, textAlign: 'left', cursor: 'pointer' }}>
              {t.titel}
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8, marginTop: 7 }}>
              <button type="button" onClick={() => onKlaeren(k, 'lassen')} style={{ ...LEISE, textAlign: 'left', color: TEXT, fontWeight: 400 }}>
                <span style={{ display: 'block', fontSize: 11, fontStyle: 'italic', color: GRAU }}>Steht im Protokoll</span>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, overflowWrap: 'anywhere' }}>{t.jetzt}</span>
                <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: ROT, marginTop: 3 }}>Beibehalten</span>
              </button>
              <button type="button" onClick={() => onKlaeren(k, 'meins')} style={{ ...LEISE, textAlign: 'left', color: TEXT, fontWeight: 400 }}>
                <span style={{ display: 'block', fontSize: 11, fontStyle: 'italic', color: GRAU }}>Deine Eingabe</span>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, overflowWrap: 'anywhere' }}>{t.meins}</span>
                <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: ROT, marginTop: 3 }}>Eigene Eingabe übernehmen</span>
              </button>
            </div>
          </div>
        )
      })}
    </Karte>
  )
}

function Frage({ label, beispiel, wert, onWert }: { label: string; beispiel: string; wert: string; onWert: (t: string) => void }) {
  return (
    <label style={{ display: 'block', marginBottom: 10 }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: TEXT, marginBottom: 4 }}>{label}</span>
      <textarea
        value={wert} rows={2} placeholder={beispiel} onChange={(e) => onWert(e.target.value)}
        style={{ width: '100%', padding: '9px 10px', background: 'var(--lbf-input-bg)', border: `0.5px solid ${LINIE}`, borderRadius: 8, fontFamily: 'inherit', fontSize: 16, color: TEXT, boxSizing: 'border-box', resize: 'vertical' }}
      />
    </label>
  )
}

/** Bagatelle mit kleiner Pflichtkarte (Owner, F10; Regeln in src/katalog/dienst.ts). Steht auf dem ersten und dem letzten Zettel. */
export function KleineHilfe({ werte, setWerte, zettel }: { werte: Werte; setWerte: (fn: (alt: Werte) => Werte) => void; zettel: string }) {
  const an = kleineHilfe(werte)
  const hindernisse = kleineHilfeHindernisse(werte)
  const war = useRef(an)
  const [ausgegangen, setAusgegangen] = useState('')
  useEffect(() => {
    if (war.current && !an && hindernisse.length > 0) setAusgegangen(hindernisse.join(', '))
    // Wieder leer (Wert gelöscht): Der Hinweis stimmt nicht mehr, die kleine Karte steht wieder zur Wahl
    if (an || hindernisse.length === 0) setAusgegangen('')
    war.current = an
  }, [an, hindernisse])
  const hier = zettel === 'patient' || zettel === 'abschluss'
  if (an && hier) {
    return (
      <Karte titel="Kleine Hilfeleistung">
        <Frage label="Anlass" beispiel="z. B. neue Schuhe, seit zwei Stunden Schmerzen" wert={String(werte.notfallgeschehen ?? '')} onWert={(t) => setWerte((v) => ({ ...v, notfallgeschehen: t }))} />
        <Frage label="Befund" beispiel="z. B. Blase an der Ferse, geschlossen" wert={String(werte.diagnosetext ?? '')} onWert={(t) => setWerte((v) => ({ ...v, diagnosetext: t }))} />
        <Frage label="Maßnahme" beispiel="z. B. Blasenpflaster" wert={kleineHilfeGetan(werte)} onWert={(t) => setWerte((v) => kleineHilfeGetanSetzen(v, t))} />
        <p style={{ margin: '0 0 8px', fontSize: 12, fontStyle: 'italic', color: GRAU, lineHeight: 1.45 }}>
          Im Protokoll steht: Befund und Vitalwerte nicht erhoben. Sobald du einen Messwert, einen Befund oder eine erweiterte Maßnahme einträgst, gilt wieder das volle Protokoll.
        </p>
        <button type="button" onClick={() => setWerte((v) => kleineHilfeSetzen(v, false))} style={LEISE}>Volles Protokoll</button>
      </Karte>
    )
  }
  if (ausgegangen) {
    return (
      <Hinweis>
        Jetzt gilt das volle Protokoll ({ausgegangen}).{' '}
        <button type="button" onClick={() => setAusgegangen('')} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Verstanden</button>
      </Hinweis>
    )
  }
  if (!hier || hindernisse.length > 0 || werte[KLEINE_HILFE] === true) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 12px', marginBottom: 10, background: 'var(--lbf-card)', border: `0.5px solid ${LINIE}`, borderRadius: 12 }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontStyle: 'italic', color: GRAU, lineHeight: 1.4 }}>Versorgung ohne Messwerte, zum Beispiel Pflaster oder Kühlung</span>
      <button type="button" onClick={() => setWerte((v) => kleineHilfeSetzen(v, true))} style={{ ...LEISE, flexShrink: 0 }}>Kleine Hilfeleistung</button>
    </div>
  )
}

/** Abschluss am Ende des letzten Zettels: Was fehlt, wer unterschreibt, was danach gilt. */
export function FallAbschluss({ zustand, werte, name, onAbschliessen, onSpringen }: {
  zustand: Zustand; werte: Werte; name: string; onAbschliessen: () => void; onSpringen: (zettelId: string) => void
}) {
  const k = zustand.kopf
  const { haelt, fehlt } = pruefen(werte)
  const ohneVerbleib = k?.stand !== 'beendet'
  const gesperrt = haelt.length > 0 || ohneVerbleib || zustand.konflikte.length > 0
  const andere = zustand.geschrieben.map((g) => g.name).filter((n, i, a) => n && n !== name && a.indexOf(n) === i)
  if (k && !k.abschliessen) {
    return (
      <Karte titel="Abschluss">
        <p style={{ margin: 0, fontSize: 13, color: TEXT, lineHeight: 1.5 }}>Abschließen kann, wer hier im Dienst steht oder den Abschluss übernommen hat.</p>
      </Karte>
    )
  }
  return (
    <Karte titel="Abschluss">
      {ohneVerbleib ? <Hinweis>Der Verbleib fehlt noch. Der Abschluss ist möglich, sobald der Fall beendet ist.</Hinweis> : (
        <p style={{ margin: '0 0 10px', fontSize: 13, color: TEXT, lineHeight: 1.45 }}>Verbleib: <b>{verbleibInfo(k?.verbleib)?.name}</b></p>
      )}
      <PflichtListe haelt={haelt} fehlt={fehlt} onSpringen={onSpringen} />
      {zustand.konflikte.length > 0 ? <Hinweis>Oben stehen noch abweichende Angaben. Bitte zuerst klären.</Hinweis> : null}
      {zustand.meldung ? <Hinweis>{zustand.meldung}</Hinweis> : null}
      <button
        type="button" disabled={gesperrt || zustand.schliesst} onClick={onAbschliessen}
        style={{ ...VOLL, width: '100%', minHeight: 48, borderRadius: 12, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', background: gesperrt ? 'rgba(var(--lbf-rot-rgb),0.15)' : ROT_GRUND, cursor: gesperrt || zustand.schliesst ? 'default' : 'pointer' }}
      >
        {zustand.schliesst ? 'Wird abgeschlossen …' : haelt.length > 0 ? 'Noch nicht vollständig' : ohneVerbleib ? 'Verbleib fehlt' : zustand.konflikte.length > 0 ? 'Abweichungen klären' : 'Protokoll abschließen'}
      </button>
      <p style={{ margin: '7px 0 0', fontSize: 12, fontStyle: 'italic', color: GRAU, lineHeight: 1.5 }}>
        Du schließt als {name} ab. Danach können du und alle, die mitgeschrieben haben{andere.length > 0 ? ` (${andere.join(', ')})` : ''}, bis zur Freigabe nachtragen, höchstens 24 Stunden lang.
      </p>
    </Karte>
  )
}

export const KNOPF_LEISE = LEISE
export const KNOPF_VOLL = VOLL
