// Ziele und Takte der Organisation. Responda gibt keine Zahlen vor (Owner, F13): Alles ist leer, bis Leitung oder
// ärztliche Leitung es einträgt. Ein Entwurf ändert nichts; erst „Bestätigen“ macht die Zahlen gültig, mit Name und
// Zeit. Führung sieht die Zahlen nur an.
import { useState } from 'react'
import { FELDER, wertePruefen, fehlend, auffaellig } from '../../lib/sanitaet/einstellungen'
import { STUFEN } from '../../lib/sanitaet/stufen'
import { LAENGEN, type SanWerte } from '../../lib/sanitaet/typen'
import { Abschnitt, Feld, Hinweis, Leiste, Seite } from '../benutzer/bausteine'
import { KopfMeta, PlusWeg } from '../einsaetze/tiefe'
import { zeitText, zieleAbweichung, zieleForm, zieleFuerServer, type EinstellungenAntwort, type Uebersicht, type ZieleForm } from './einrichten'
import { san } from './api'
import { Laedt, Stoerung, Sym, useLaden, type SdProps } from './teile'

export function Ziele(p: SdProps) {
  const { orgName, zurueck } = p
  const { d, fehler, laden } = useLaden<EinstellungenAntwort>('einstellungen')
  const u = useLaden<Uebersicht>('uebersicht')
  const f = fehler || u.fehler
  if (!d || !u.d) return <Seite titel="Ziele und Takte" unter={orgName} zurueck={zurueck}>{f ? <Stoerung f={f} nochmal={() => { void laden(); void u.laden() }} /> : <Laedt />}</Seite>
  return <ZieleFormular {...p} start={d} darf={u.d.person.darf_ziele} />
}

const WEITERE: { pfad: string; name: string; text: string }[] = [
  { pfad: 'erst', name: 'Ersteinschätzung binnen', text: 'Nach der Aufnahme, solange noch keine Stufe gesetzt ist' },
  { pfad: 'behandlung', name: 'In Behandlung: nachsehen alle', text: 'Solange jemand in Behandlung ist' },
  { pfad: 'beobachtung', name: 'Beobachtung: nachsehen alle', text: 'Solange jemand zur Beobachtung da ist' },
]

function ZieleFormular({ start, darf, orgName, zurueck, melden }: SdProps & { start: EinstellungenAntwort; darf: boolean }) {
  const [stand, setStand] = useState(start)
  const [f, setF] = useState<ZieleForm>(() => zieleForm(start.entwurf || start.gueltig?.werte || null))
  const [anders, setAnders] = useState<Record<string, string>>({})
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState('')
  const jetzt = Date.now()
  const g = stand.gueltig
  const geprueft = wertePruefen(zieleFuerServer(f))
  const werte: SanWerte | null = geprueft.ok === true ? geprueft.setzen : null
  const leer = werte ? fehlend(werte) : []
  const hinweise = auffaellig(werte)
  const wieGueltig = !!g && !Object.keys(zieleAbweichung(f, g.werte)).length

  const setze = (pfad: string) => (e: { target: { value: string } }) => { setF(v => ({ ...v, [pfad]: e.target.value })); setFehler(null) }
  async function speichern(bestaetigen: boolean) {
    if (laeuft) return
    if (geprueft.ok === false) { setFehler({ feld: geprueft.grund, text: geprueft.fehler }); melden(geprueft.fehler, true); return }
    if (bestaetigen && leer.length) { setFehler({ feld: 'leer', text: `Zum Bestätigen fehlt noch: ${leer.join(', ')}.` }); melden('Es fehlen noch Angaben.', true); return }
    if (bestaetigen && !confirm('Diese Zahlen bestätigen? Sie gelten ab sofort für alle Behandlungsstellen, mit deinem Namen.')) return
    setLaeuft(bestaetigen ? 'gueltig' : 'entwurf')
    const r = await san<EinstellungenAntwort>('POST', 'einstellungen', { werte: zieleFuerServer(f), bestaetigen, version: stand.version })
    setLaeuft('')
    if (r.ok === true) { setStand(r.d); setAnders({}); melden(bestaetigen ? 'Bestätigt. Die Zahlen gelten ab jetzt.' : 'Als Entwurf gespeichert.'); return }
    if (r.grund === 'version') {
      // Die eigenen Eingaben bleiben stehen; daneben steht, was inzwischen gespeichert ist
      const neu = r.d as unknown as EinstellungenAntwort
      setStand({ gueltig: neu.gueltig, entwurf: neu.entwurf, auffaellig: neu.auffaellig || [], pin: neu.pin, version: neu.version })
      setAnders(zieleAbweichung(f, neu.entwurf || neu.gueltig?.werte || null))
    }
    setFehler({ feld: r.grund, text: r.text })
    melden(r.text, true)
  }
  const feld = (pfad: string, label: string) => {
    const x = FELDER.find(y => y.pfad === pfad)!
    return <input className={`bv-eingabe${fehler?.feld === pfad ? ' fehler' : ''}`} inputMode="numeric" autoComplete="off" maxLength={4} aria-label={label} aria-invalid={fehler?.feld === pfad} disabled={!darf} value={f[pfad]} placeholder={darf ? `${x.min}–${x.max}` : '–'} onChange={setze(pfad)} />
  }
  const andersText = (...pfade: string[]) => {
    const t = pfade.filter(x => anders[x]).map(x => `${pfade.length > 1 ? (x.startsWith('ziel') ? 'Ziel ' : 'Takt ') : ''}${anders[x]}`)
    return t.length ? <span className="sd-anders">Inzwischen gespeichert: {t.join(', ')}</span> : null
  }
  return (
    <Seite titel="Ziele und Takte" unter={orgName} zurueck={zurueck}
      reiter={<KopfMeta marken={[g ? 'Bestätigt' : 'Noch nicht bestätigt', stand.entwurf ? 'Entwurf offen' : '']} zeit={g ? `von ${g.bestaetigt_name}, ${zeitText(g.bestaetigt_am, jetzt)}` : undefined} />}
      leiste={darf ? <Leiste titel={wieGueltig ? 'Gilt gerade' : leer.length || !werte ? 'Noch unvollständig' : 'Bereit zum Bestätigen'} unter={wieGueltig ? undefined : leer.length ? `${leer.length} ${leer.length === 1 ? 'Angabe fehlt' : 'Angaben fehlen'}` : 'Gilt erst nach dem Bestätigen'} knopf="Bestätigen" onClick={() => { void speichern(true) }} laeuft={laeuft === 'gueltig'} disabled={wieGueltig || !!laeuft} /> : undefined}>
      <Hinweis oben>{darf ? 'Responda gibt keine Zahlen vor. Trage ein, was bei euch gilt, am besten mit der ärztlichen Leitung. Alle Zeiten in Minuten.' : 'Eintragen und bestätigen können die Leitung und die ärztliche Leitung. Alle Zeiten in Minuten.'}</Hinweis>
      {fehler && <p className="bv-fehltext" role="alert">{fehler.text}</p>}
      <Abschnitt titel="Je Stufe" />
      <div className="bv-flaeche sd-ziele">
        <div className="sd-ziele-kopf" aria-hidden="true"><span /><span>Wartezeit höchstens</span><span>Nachsehen alle</span></div>
        {STUFEN.map(s => (
          <div key={s.id} className="sd-stufe">
            <b><span className="sd-farbe" style={{ background: s.farbe }} aria-hidden="true" />{s.wort}</b>
            {feld(`ziel.${s.id}`, `${s.wort}: Wartezeit höchstens, Minuten`)}
            {feld(`takt.${s.id}`, `${s.wort}: nachsehen alle, Minuten`)}
            {andersText(`ziel.${s.id}`, `takt.${s.id}`)}
          </div>
        ))}
      </div>
      {hinweise.length > 0 && <div className="bv-notiz" style={{ marginTop: 12 }}><b>Bitte noch einmal ansehen</b>{hinweise.map(h => <p key={h}>{h}</p>)}</div>}
      <Hinweis>Ist eine Zeit abgelaufen, steht das an der Tafel. Es gibt keinen Alarm und keine Nachricht.</Hinweis>

      <Abschnitt titel="Weitere Zeiten" />
      <div className="bv-flaeche sd-ziele">
        {WEITERE.map((w, i) => (
          <div key={w.pfad} className="sd-stufe" style={{ gridTemplateColumns: 'minmax(0, 1fr) 84px', ...(i ? {} : { borderTop: 0 }) }}>
            <span className="bv-tx"><b style={{ fontSize: 15 }}>{w.name}</b><small style={{ whiteSpace: 'normal' }}>{w.text}</small></span>
            {feld(w.pfad, `${w.name}, Minuten`)}
            {andersText(w.pfad)}
          </div>
        ))}
      </div>

      <Abschnitt titel="Viele zugleich" />
      <div className="bv-flaeche sd-ziele">
        <div className="sd-stufe" style={{ gridTemplateColumns: 'minmax(0, 1fr) 84px', borderTop: 0 }}>
          <span className="bv-tx"><b style={{ fontSize: 15 }}>Hinweis ab so vielen Patienten</b><small style={{ whiteSpace: 'normal' }}>Gleichzeitig an einer Behandlungsstelle</small></span>
          {feld('manv', 'Hinweis ab so vielen Patienten')}
          {andersText('manv')}
        </div>
      </div>
      <Feld label="Was dann bei euch gilt" zusatz="optional" hinweis="Steht dann an der Tafel. Responda ruft niemanden." fehler={fehler?.feld === 'manv_text' ? fehler.text : undefined}>
        <textarea className="bv-eingabe" value={f.manv_text} maxLength={LAENGEN.MANV_TEXT} disabled={!darf} onChange={setze('manv_text')} placeholder={darf ? 'z. B. Einsatzleitung verständigen, Aufnahme mit eigener Person besetzen' : ''} />
      </Feld>
      {andersText('manv_text')}
      {darf && <PlusWeg sym={<Sym n="protokoll" />} text={laeuft === 'entwurf' ? 'Speichert…' : 'Als Entwurf speichern'} unter={g ? 'Die bestätigten Zahlen gelten weiter.' : 'Zum Weiterausfüllen, gilt noch nicht.'} disabled={!!laeuft} onClick={() => { void speichern(false) }} />}
    </Seite>
  )
}
