// Was im Protokoll noch fehlt: jede Angabe mit dem Grund ihrer Regel und dem Zettel, auf dem sie steht.
// Beim Absenden (Absenden.tsx) und beim Abschluss im Sanitätsdienst (FallAbschluss.tsx) dieselbe Liste.

import { aelrdFeld } from '../../../katalog/aelrd'
import type { Stand } from '../../../katalog/pflicht'
import { zettelVon } from './zettel'

const LINIE = 'rgba(var(--lbf-rot-rgb),0.14)'
const GRAU = 'var(--warm-gray)'

function Liste({ eintraege, farbe, onSpringen }: { eintraege: Stand[]; farbe: string; onSpringen: (zettelId: string) => void }) {
  return (
    <div style={{ border: `0.5px solid ${LINIE}`, borderRadius: 10, overflow: 'hidden', marginBottom: 10 }}>
      {eintraege.map((s, i) => {
        const z = zettelVon(s.feld)
        return (
          <button
            key={s.feld} type="button" onClick={() => z && onSpringen(z.id)}
            style={{
              display: 'flex', alignItems: 'baseline', gap: 8, width: '100%',
              padding: '8px 10px', background: 'var(--lbf-card)', border: 'none',
              borderBottom: i < eintraege.length - 1 ? '0.5px solid rgba(var(--lbf-rot-rgb),0.06)' : 'none',
              fontFamily: 'inherit', textAlign: 'left', cursor: z ? 'pointer' : 'default',
            }}
          >
            <span style={{ color: farbe, fontWeight: 800, flexShrink: 0 }}>*</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--lbf-text)' }}>
                {aelrdFeld(s.feld)?.label ?? s.feld}
              </span>
              <span style={{ display: 'block', fontSize: 11, fontStyle: 'italic', color: GRAU }}>
                {s.grund}
              </span>
            </span>
            {z ? <span style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--lbf-akzent)', flexShrink: 0 }}>{z.titel}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export default function PflichtListe({ haelt, fehlt, onSpringen }: { haelt: Stand[]; fehlt: Stand[]; onSpringen: (zettelId: string) => void }) {
  return (
    <>
      {haelt.length > 0 ? (
        <>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--lbf-fehler-text-2)', marginBottom: 5 }}>
            {haelt.length === 1 ? 'Eine Pflichtangabe fehlt' : `${haelt.length} Pflichtangaben fehlen`}
          </div>
          <Liste eintraege={haelt} farbe="var(--lbf-fehler-text-2)" onSpringen={onSpringen} />
        </>
      ) : null}
      {fehlt.length > 0 ? (
        <>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--lbf-warn-text-2)', marginBottom: 5 }}>
            {fehlt.length === 1 ? 'Eine Angabe wird erwartet' : `${fehlt.length} Angaben werden erwartet`}
            <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, fontStyle: 'italic', marginLeft: 5, color: GRAU }}>
              halten nicht auf
            </span>
          </div>
          <Liste eintraege={fehlt} farbe="var(--lbf-warn-text-2)" onSpringen={onSpringen} />
        </>
      ) : null}
    </>
  )
}
