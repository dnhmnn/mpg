// Bildschirme einer Behandlungsstelle koppeln und trennen (Leitung der Stelle, Führung, Leitung). Der Code gilt einmal
// und 10 Minuten; das Gerät bekommt dafür einen eigenen Schlüssel und sieht nur die Tafel dieser Stelle. Dazu das Feld
// für die PIN vor dem Namen, das unter „Zielzeiten und Intervalle“ steht (gilt für die ganze Organisation).
import { useEffect, useState } from 'react'
import { zeitMs } from '../../lib/einsatzdoku/zeit'
import { GRENZEN, LAENGEN } from '../../lib/sanitaet/typen'
import { Abschnitt, Feld, Hinweis, Seite } from '../benutzer/bausteine'
import { AbKopf, Buendel } from '../einsaetze/tiefe'
import { san } from './api'
import { zeitText } from './einrichten'
import { herText, serverZeit, type Bildschirm } from './patient'
import { Laedt, Stoerung, TAKT_MS, useLaden, useTun, Veraltet, type SdProps } from './teile'

export const SCHIRM_PFAD = '/sanitaetsdienst/bildschirm'

interface Code { bildschirm: { id: string; name: string }; code: string; bis: string }

export function BildschirmeSeite(p: SdProps & { stelleId: string }) {
  const { stelleId, orgName, zurueck, melden } = p
  const [code, setCode] = useState<Code | null>(null)
  const [name, setName] = useState('')
  const pfad = `stellen/${encodeURIComponent(stelleId)}`
  // Solange ein Code zu sehen ist, öfter nachsehen, ob er eingelöst wurde
  const { d, fehler, laden } = useLaden<{ bildschirme: Bildschirm[]; jetzt: string }>(`${pfad}/bildschirme`, code ? 4000 : TAKT_MS)
  const { tun, laeuft } = useTun(melden, laden)
  const eingeloest = !!code && !!d?.bildschirme.some(b => b.id === code.bildschirm.id && b.status === 'gekoppelt')
  useEffect(() => { if (eingeloest) { setCode(null); setName(''); melden('Bildschirm gekoppelt.') } }, [eingeloest, melden])
  if (!d) return <Seite titel="Bildschirme" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  const jetzt = serverZeit(d, Date.now())
  const abgelaufen = !!code && (zeitMs(code.bis) ?? 0) < jetzt
  async function erzeugen() {
    const r = await tun<Code>('code', `${pfad}/bildschirm`, { name })
    if (r?.ok === true) setCode(r.d)
  }
  const trennen = (b: Bildschirm) => {
    if (b.status === 'gekoppelt' && !confirm(`„${b.name}“ trennen? Die Anzeige wird dann beendet.`)) return
    void tun(b.id, `${pfad}/bildschirm/trennen`, { bildschirm_id: b.id }, 'Bildschirm getrennt.')
    if (code?.bildschirm.id === b.id) setCode(null)
  }
  const da = d.bildschirme.filter(b => b.status === 'gekoppelt'), warten = d.bildschirme.filter(b => b.status === 'wartet' && b.id !== code?.bildschirm.id)
  return (
    <Seite titel="Bildschirme" unter={orgName} zurueck={zurueck}>
      <Veraltet f={fehler} />
      {code ? (
        <section className="eza-auf" aria-label="Code">
          <div className="eza-kicker">{abgelaufen ? 'Abgelaufen' : `Gilt einmal, bis ${zeitText(code.bis, jetzt)}`}</div>
          <span className="sd-code" style={abgelaufen ? { opacity: 0.4 } : undefined}>{code.code}</span>
          <p className="eza-auf-zeile" style={{ fontSize: 14 }}>Am Bildschirm diese Adresse öffnen und den Code eingeben:<br /><b style={{ fontStyle: 'normal', overflowWrap: 'anywhere' }}>{window.location.host}{SCHIRM_PFAD}</b></p>
          <div className="sd-knoepfe"><button type="button" className="eza-klein" onClick={() => setCode(null)}>{abgelaufen ? 'Neuen Code erzeugen' : 'Schließen'}</button></div>
        </section>
      ) : (
        <section className="eza-auf" aria-label="Bildschirm koppeln">
          <div className="eza-kicker">Bildschirm koppeln</div>
          <p className="eza-auf-zeile" style={{ marginTop: 8 }}>Ein Fernseher, Tablet oder Computer in der Behandlungsstelle zeigt die Tafel ohne Anmeldung.</p>
          <Feld label="Name des Bildschirms" zusatz="optional"><input className="bv-eingabe" value={name} maxLength={LAENGEN.STELLE} autoComplete="off" placeholder="z. B. Zelteingang" onChange={e => setName(e.target.value)} /></Feld>
          <div className="eza-auf-tun" style={{ marginTop: 14 }}><button type="button" className="eza-vor" disabled={!!laeuft} onClick={() => { void erzeugen() }}>{laeuft === 'code' ? 'Erzeugt…' : 'Code erzeugen'}</button></div>
        </section>
      )}

      <AbKopf titel="Gekoppelt" zahl={da.length || undefined} />
      {da.length + warten.length > 0 ? (
        <Buendel className="umbruch">
          {[...da, ...warten].map(b => (
            <div key={b.id} className="eza-zl info">
              <span className="tx"><b>{b.name}</b><small>{b.status === 'gekoppelt' ? `zuletzt ${herText(b.zuletzt_am, jetzt)} · gekoppelt von ${b.von}` : `Code offen bis ${zeitText(b.code_bis, jetzt)}`}</small></span>
              <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => trennen(b)}>Trennen</button>
            </div>
          ))}
        </Buendel>
      ) : <div className="bv-notiz"><p>Noch kein Bildschirm.</p></div>}
      <Hinweis>Höchstens {GRENZEN.BILDSCHIRME_MAX} je Behandlungsstelle. Angezeigt werden nur Initialen. Mit dem Ende der Behandlungsstelle werden alle Bildschirme beendet.</Hinweis>
      <Hinweis>Durch Antippen lässt sich ein Name für {GRENZEN.NAME_SICHTBAR_S} Sekunden anzeigen; das wird protokolliert. Eine PIN dafür legen Leitung und ärztliche Leitung unter „Zielzeiten und Intervalle“ fest.</Hinweis>
    </Seite>
  )
}

/** PIN vor dem Namen am Bildschirm, für die ganze Organisation; gespeichert nur als Prüfwert */
export function PinFeld({ an, darf, melden, geaendert }: { an: boolean; darf: boolean; melden: SdProps['melden']; geaendert: (an: boolean) => void }) {
  const [pin, setPin] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  async function setzen(neu: string) {
    if (laeuft) return
    if (neu !== '' && !/^\d{4,8}$/.test(neu)) { setFehler('Die PIN hat 4 bis 8 Ziffern.'); return }
    if (neu === '' && !confirm('PIN abschalten? Dann lässt sich ein Name an jedem Bildschirm ohne PIN aufdecken.')) return
    setLaeuft(true)
    const r = await san<{ pin: boolean }>('POST', 'einstellungen/pin', { pin: neu })
    setLaeuft(false)
    if (r.ok === true) { setPin(''); setFehler(''); geaendert(r.d.pin); melden(r.d.pin ? 'PIN gespeichert. Sie gilt ab sofort.' : 'PIN abgeschaltet.') }
    else { setFehler(r.text); melden(r.text, true) }
  }
  return (
    <>
      <Abschnitt titel="Name am Bildschirm" rechts={an ? 'mit PIN' : 'ohne PIN'} />
      {darf ? <>
        <Feld label={an ? 'Neue PIN' : 'PIN vor dem Namen'} zusatz="4 bis 8 Ziffern" erst fehler={fehler}>
          <input className="bv-eingabe" style={{ maxWidth: 200 }} inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setFehler('') }} />
        </Feld>
        <div className="sd-knoepfe">
          <button type="button" className="eza-klein voll" disabled={laeuft || !pin} onClick={() => { void setzen(pin) }}>{laeuft ? 'Speichert…' : 'PIN speichern'}</button>
          {an && <button type="button" className="eza-klein" disabled={laeuft} onClick={() => { void setzen('') }}>PIN abschalten</button>}
        </div>
      </> : null}
      <Hinweis>{an ? 'Am Bildschirm einer Behandlungsstelle erscheint ein Name erst nach der PIN.' : 'Am Bildschirm einer Behandlungsstelle erscheint ein Name nach dem Antippen, ohne PIN.'} Jedes Aufdecken wird protokolliert.</Hinweis>
    </>
  )
}
