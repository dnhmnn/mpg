// Plätze eines Standorts oder einer Behandlungsstelle bearbeiten: mehrere auf einmal anlegen, einzelne umbenennen,
// sperren, entfernen. Gerechnet wird in einrichten.ts, geprüft in lib/sanitaet/plaetze.ts (gleich am Server).
import { useState } from 'react'
import { PLATZ_ARTEN, LAENGEN, type Platz, type PlatzArt } from '../../lib/sanitaet/typen'
import { platzArtName } from '../../lib/sanitaet/plaetze'
import { Feld, Icon } from '../benutzer/bausteine'
import { PlusWeg } from '../einsaetze/tiefe'
import { bereicheVon, bereichVorschlag, nochPlaetze, plaetzeDazu } from './einrichten'

const AUF_EINMAL = 20

export function PlaetzeFeld({ plaetze, onChange, nurLesen }: { plaetze: Platz[]; onChange?: (p: Platz[]) => void; nurLesen?: boolean }) {
  const [offen, setOffen] = useState('')
  const [bereich, setBereich] = useState<string | null>(null)
  const [art, setArt] = useState<PlatzArt>('liege')
  const [anzahl, setAnzahl] = useState(1)
  // Gibt es schon Plätze (Vorlage, laufende Stelle), steht das Anlegen erst nach einem Tipp da
  const [dazu, setDazu] = useState(false)
  const noch = Math.min(AUF_EINMAL, nochPlaetze(plaetze))
  const n = Math.min(anzahl, Math.max(1, noch))
  const b = bereich ?? bereichVorschlag(plaetze)
  const aendern = (id: string, neu: Partial<Platz>) => onChange?.(plaetze.map(p => (p.id === id ? { ...p, ...neu } : p)))
  const auf = nurLesen ? undefined : plaetze.find(p => p.id === offen)
  return (
    <>
      {bereicheVon(plaetze).map(g => (
        <section key={g.bereich} aria-label={g.bereich}>
          <div className="sd-bereich"><b>{g.bereich}</b><em>{g.plaetze.length} {g.plaetze.length === 1 ? 'Platz' : 'Plätze'}</em></div>
          <div className="sd-plaetze">
            {g.plaetze.map(p => {
              const artName = platzArtName(p.art)
              const text = <><b>{p.name || 'Ohne Namen'}</b>{(p.gesperrt || !p.name.startsWith(artName)) && <small>{p.gesperrt ? 'gesperrt' : artName}</small>}</>
              return nurLesen
                ? <div key={p.id} className={`sd-platz${p.gesperrt ? ' zu' : ''}`}>{text}</div>
                : <button key={p.id} type="button" className={`sd-platz${p.gesperrt ? ' zu' : ''}`} aria-expanded={offen === p.id} onClick={() => setOffen(offen === p.id ? '' : p.id)}>{text}</button>
            })}
            {auf && g.plaetze.includes(auf) && (
              <div className="sd-platz-auf">
                <div className="sd-zwei">
                  <Feld label="Name"><input className="bv-eingabe" value={auf.name} maxLength={LAENGEN.PLATZ} onChange={e => aendern(auf.id, { name: e.target.value })} /></Feld>
                  <Feld label="Bereich"><input className="bv-eingabe" defaultValue={auf.bereich} key={auf.id} maxLength={LAENGEN.BEREICH} onBlur={e => { const x = e.target.value.trim(); if (x && x !== auf.bereich) aendern(auf.id, { bereich: x }) }} /></Feld>
                </div>
                <Feld label="Art" gruppe><ArtWahl wert={auf.art} onChange={x => aendern(auf.id, { art: x })} /></Feld>
                <div className="sd-knoepfe">
                  <button type="button" className="bv-knopf" onClick={() => aendern(auf.id, { gesperrt: !auf.gesperrt })}>{auf.gesperrt ? 'Freigeben' : 'Sperren'}</button>
                  <button type="button" className="bv-knopf" onClick={() => { onChange?.(plaetze.filter(x => x.id !== auf.id)); setOffen('') }}>Entfernen</button>
                  <button type="button" className="bv-knopf" onClick={() => setOffen('')}>Fertig</button>
                </div>
              </div>
            )}
          </div>
        </section>
      ))}
      {!nurLesen && plaetze.length > 0 && !dazu && noch > 0 && <PlusWeg sym={<Icon n="plus" />} text="Weitere Plätze" onClick={() => setDazu(true)} />}
      {!nurLesen && (dazu || !plaetze.length || noch <= 0) && (noch > 0 ? (
        <div className="sd-dazu" role="group" aria-label="Plätze anlegen">
          <div className="sd-zwei">
            <Feld label="Bereich" hinweis="Etwa ein Zelt oder ein Raum">
              <input className="bv-eingabe" value={b} maxLength={LAENGEN.BEREICH} onChange={e => setBereich(e.target.value)} list="sd-bereiche" />
              <datalist id="sd-bereiche">{bereicheVon(plaetze).map(x => <option key={x.bereich} value={x.bereich} />)}</datalist>
            </Feld>
            <Feld label="Anzahl" gruppe>
              <div className="sd-anzahl">
                <button type="button" aria-label="Einer weniger" disabled={n <= 1} onClick={() => setAnzahl(n - 1)}>−</button>
                <output aria-live="polite">{n}</output>
                <button type="button" aria-label="Einer mehr" disabled={n >= noch} onClick={() => setAnzahl(n + 1)}>+</button>
              </div>
            </Feld>
          </div>
          <Feld label="Art" gruppe><ArtWahl wert={art} onChange={setArt} /></Feld>
          <div className="sd-knoepfe"><button type="button" className="eza-klein voll" disabled={!b.trim()} onClick={() => { onChange?.(plaetzeDazu(plaetze, { bereich: b, art, anzahl: n })); setOffen(''); setBereich(b); setDazu(true) }}>{n === 1 ? 'Platz anlegen' : `${n} Plätze anlegen`}</button></div>
        </div>
      ) : <p className="bv-hinweis">Die Höchstzahl der Plätze ist erreicht.</p>)}
    </>
  )
}

function ArtWahl({ wert, onChange }: { wert: PlatzArt; onChange: (a: PlatzArt) => void }) {
  return (
    <div className="bv-segmente" role="group" aria-label="Art" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(104px, 1fr))' }}>
      {PLATZ_ARTEN.map(a => <button key={a.id} type="button" className="bv-seg" aria-pressed={wert === a.id} onClick={() => onChange(a.id)}>{a.name}</button>)}
    </div>
  )
}
