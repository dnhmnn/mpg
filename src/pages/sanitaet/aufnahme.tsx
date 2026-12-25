// Patient aufnehmen. Pflicht ist nichts: „Nur Nummer“ legt sofort an, alles andere geht später am Patienten. Die Stufe
// hat keine Vorwahl. Ist viel los (Zahl der Organisation), fragt die Seite nur Kennzeichen und Platz.
import { useEffect, useMemo, useRef, useState } from 'react'
import { newId } from '../../lib/ids'
import type { Aehnlich } from '../../lib/sanitaet/aehnlich'
import type { Tafel } from '../../lib/sanitaet/anzeige'
import { LAENGEN, type StufeId } from '../../lib/sanitaet/typen'
import { Abschnitt, Feld, Hinweis, Leiste, SchalterZeile, Seite } from '../benutzer/bausteine'
import { san } from './api'
import {
  aehnlichFragen, aehnlichText, angabenBody, feldZuGrund, freiePlaetze, LEERE_ANGABEN, serverZeit, tafelInitialen, werText, type Angaben, type FallVoll, type TafelAntwort,
} from './patient'
import { StufenWahl } from './patientTeile'
import { TafelAlt, useTafel } from './tafel'
import { Laedt, Stoerung, type SdProps } from './teile'

/** Freie Plätze als Knöpfe je Bereich; ohne: der Wartebereich */
export function PlatzWahl({ t, wert, onChange, ohne }: { t: Tafel; wert: string | null; onChange: (id: string) => void; ohne: string }) {
  const frei = freiePlaetze(t)
  return (
    <div className="sd-wahl" role="group" aria-label="Platz">
      <div className="bv-segmente"><button type="button" className="bv-seg" aria-pressed={wert === ''} onClick={() => onChange('')}>{ohne}</button></div>
      {frei.map(b => (
        <div key={b.bereich}>
          <p>{b.bereich}</p>
          <div className="bv-segmente">{b.plaetze.map(x => <button key={x.id} type="button" className="bv-seg" aria-pressed={wert === x.id} onClick={() => onChange(x.id)}>{x.name}</button>)}</div>
        </div>
      ))}
      {!frei.length && t.zahlen.plaetze > 0 && <p>Gerade ist kein Platz frei.</p>}
    </div>
  )
}

/** Name, Alter, Beschwerde, Ankunft; gemeinsam für die Aufnahme und „Angaben ändern“. ohneName: noch nicht angesehen */
export function AngabenFelder({ a, setze, fehler, anders = {}, ohneName, nachAlter }: {
  a: Angaben; setze: (x: Partial<Angaben>) => void; fehler: { feld: string; text: string } | null; anders?: Partial<Record<keyof Angaben, string>>; ohneName?: React.ReactNode; nachAlter?: React.ReactNode
}) {
  const fe = (feld: string) => (fehler?.feld === feld ? fehler.text : undefined)
  const neu = (...k: (keyof Angaben)[]) => { const t = k.map(x => anders[x]).filter(Boolean); return t.length ? <span className="sd-anders">Inzwischen gespeichert: {t.join(', ')}</span> : null }
  const mitName = !!(a.vorname.trim() || a.name.trim())
  return (
    <>
      {ohneName ?? <>
        <div className="sd-zwei" style={{ marginTop: 16 }}>
          <Feld label="Vorname" fehler={fe('vorname')}><input className="bv-eingabe" value={a.vorname} maxLength={LAENGEN.NAME} autoComplete="off" autoCapitalize="words" onChange={e => setze({ vorname: e.target.value, unbekannt: false })} /></Feld>
          <Feld label="Nachname" fehler={fe('name')}><input className="bv-eingabe" value={a.name} maxLength={LAENGEN.NAME} autoComplete="off" autoCapitalize="words" onChange={e => setze({ name: e.target.value, unbekannt: false })} /></Feld>
        </div>
        {!mitName && !a.unbekannt && <Feld label="Oder nur Initialen"><input className="bv-eingabe" style={{ maxWidth: 160 }} value={a.initialen} maxLength={8} autoComplete="off" autoCapitalize="characters" placeholder="z. B. LM" onChange={e => setze({ initialen: e.target.value })} /></Feld>}
        <div className="bv-flaeche" style={{ marginTop: 14 }}><SchalterZeile titel="Name unbekannt" unter={mitName ? 'Es ist ein Name eingetragen' : 'Nicht ansprechbar, keine Papiere'} an={a.unbekannt && !mitName} disabled={mitName} onChange={an => setze({ unbekannt: an, initialen: '' })} /></div>
        <Hinweis>{tafelInitialen(a) ? <>Auf der Tafel steht <b>{tafelInitialen(a)}</b>, nie der Name.</> : 'Auf der Tafel stehen nur Initialen, nie der Name.'}</Hinweis>
      </>}
      {/* gruppe: mehrere Bedienelemente, die Beschriftung gehört zu keinem allein */}
      <Feld label="Alter" gruppe fehler={fe('alter')}>
        <div className="sd-paar">
          <input className="bv-eingabe" inputMode="numeric" maxLength={3} autoComplete="off" aria-label={a.alter_einheit === 'monate' ? 'Alter in Monaten' : 'Alter in Jahren'} value={a.alter_wert} onChange={e => setze({ alter_wert: e.target.value.replace(/\D/g, '') })} />
          <div className="bv-segmente" role="group" aria-label="Einheit">
            {(['jahre', 'monate'] as const).map(x => <button key={x} type="button" className="bv-seg" aria-pressed={a.alter_einheit === x} onClick={() => setze({ alter_einheit: x })}>{x === 'jahre' ? 'Jahre' : 'Monate'}</button>)}
          </div>
        </div>
      </Feld>
      {a.alter_wert !== '' && <div className="bv-flaeche" style={{ marginTop: 10 }}><SchalterZeile titel="Alter geschätzt" an={a.alter_geschaetzt} onChange={an => setze({ alter_geschaetzt: an })} /></div>}
      {neu('alter_wert', 'alter_einheit')}
      {nachAlter}
      <Feld label="Kurze Beschwerde" zusatz={`${a.beschwerde.length} / ${LAENGEN.BESCHWERDE}`} hinweis="Steht auf der Tafel. Bitte keine Namen." fehler={fe('beschwerde')}>
        <input className="bv-eingabe" value={a.beschwerde} maxLength={LAENGEN.BESCHWERDE} autoComplete="off" placeholder="z. B. Schnittwunde Hand" onChange={e => setze({ beschwerde: e.target.value })} />
      </Feld>
      {neu('beschwerde')}
    </>
  )
}

export function AufnahmeSeite(p: SdProps & { stelleId: string; platzId: string }) {
  const { stelleId, orgName, zurueck, oeffne } = p
  const { d, fehler, laden } = useTafel(stelleId)
  const [runde, setRunde] = useState(0)
  if (!d) return <Seite titel="Patient aufnehmen" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  if (!d.zugang.arbeiten || !d.stelle.offen) {
    return (
      <Seite titel="Patient aufnehmen" unter={d.stelle.name} zurueck={zurueck}>
        <div className="bv-notiz"><b>Hier geht das gerade nicht</b><p>{d.stelle.offen ? 'Aufnehmen kann, wer in der Dienstliste steht.' : 'Der Dienst dieser Behandlungsstelle ist zu Ende. Verlängern geht unter „Ende und Plätze“.'}</p>
          <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => oeffne(d.stelle.offen ? 'dienst' : 'stelle', d.stelle.offen ? { id: d.einsatz.id } : { id: d.einsatz.id, s: stelleId })}>{d.stelle.offen ? 'Dienstliste' : 'Ende und Plätze'}</button></p></div>
      </Seite>
    )
  }
  return <Aufnahme key={runde} {...p} platzId={runde ? '' : p.platzId} d={d} alt={fehler} laden={laden} weiter={() => { setRunde(n => n + 1); window.scrollTo(0, 0) }} />
}

function Aufnahme({ stelleId, platzId, melden, zurueck, ersetze, oeffne, d, alt, laden, weiter }: SdProps & { stelleId: string; platzId: string; d: TafelAntwort; alt: unknown; laden: () => Promise<void>; weiter: () => void }) {
  // Dieselbe Kennung bei jedem Versuch: Ging nur die Antwort verloren, entsteht kein zweiter Patient
  const [kennung] = useState(() => newId())
  const gesendet = useRef('')
  const [a, setA] = useState<Angaben>(LEERE_ANGABEN)
  const [stufe, setStufe] = useState<StufeId | ''>('')
  const [platz, setPlatz] = useState(platzId)
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState('')
  const [fertig, setFertig] = useState<FallVoll | null>(null)
  const [mehr, setMehr] = useState(false)
  const viele = d.tafel.viele.ueber
  const kurz = viele && !mehr
  const setze = (x: Partial<Angaben>) => { setA(v => ({ ...v, ...x })); setFehler(null) }
  const aehnlich = useAehnlich(stelleId, a, !fertig)

  async function anlegen(nur: boolean) {
    if (laeuft) return
    const b = nur ? { ok: true as const, body: {} } : angabenBody(a, serverZeit(d, Date.now()))
    if (b.ok === false) { setFehler(b); melden(b.text, true); return }
    const body = { ...b.body, ...(nur ? {} : { stufe }), platz_id: platz }
    const jetzt = JSON.stringify(body)
    setLaeuft(nur ? 'nur' : 'alles')
    const r = await san<{ fall: FallVoll; bereits: boolean }>('POST', `stellen/${encodeURIComponent(stelleId)}/faelle`, { id: kennung, ...body })
    setLaeuft('')
    if (r.ok === true) {
      const anders = r.d.bereits && gesendet.current !== '' && gesendet.current !== jetzt
      setFertig(r.d.fall)
      melden(`Aufgenommen: Nr. ${r.d.fall.nummer}.`)
      window.scrollTo(0, 0)
      if (anders) melden('Der erste Versuch war schon angekommen. Bitte die Angaben am Patienten ansehen.', true)
      void laden()
      return
    }
    if (r.grund === 'netz') { gesendet.current = gesendet.current || jetzt; melden('Keine Verbindung. Noch einmal versuchen: Es entsteht kein zweiter Patient.', true); return }
    setFehler({ feld: feldZuGrund(r.grund), text: r.text })
    melden(r.text, true)
    if (r.grund.startsWith('platz')) { setPlatz(''); void laden() }
  }

  if (fertig) {
    return (
      <Seite titel="Aufgenommen" unter={d.stelle.name} zurueck={zurueck}>
        <section className="eza-auf" aria-label="Aufgenommen" role="status">
          <div className="eza-kicker">Nummer für Bändchen oder Anhänger</div>
          <span className="sd-nummer">Nr. {fertig.nummer}</span>
          <p className="eza-auf-zeile" style={{ fontSize: 15 }}>{[werText(fertig), fertig.wort, fertig.platz || 'Wartebereich'].filter(Boolean).join(' · ')}</p>
          <div className="sd-tun">
            <button type="button" className="eza-vor" onClick={weiter}>Nächsten aufnehmen</button>
            <button type="button" className="eza-klein" onClick={() => ersetze('fall', { f: fertig.id })}>Patient öffnen</button>
            <button type="button" className="eza-klein" onClick={zurueck}>Fertig</button>
          </div>
        </section>
      </Seite>
    )
  }
  const hinweis = aehnlich.length > 0 && (
    <div className="sd-aehnlich" role="status">
      Schon da? Bitte vergleichen:
      <ul>{aehnlich.map(x => <li key={x.id}><button type="button" className="sd-verweis" onClick={() => oeffne('fall', { f: x.id })}>{aehnlichText(x)}</button></li>)}</ul>
    </div>
  )
  return (
    <Seite titel="Patient aufnehmen" unter={d.stelle.name} zurueck={zurueck}
      leiste={<Leiste titel={tafelInitialen(a) || a.kennzeichen.trim() || 'Neuer Patient'} unter={platz ? undefined : 'Wartebereich'} knopf="Aufnehmen" onClick={() => { void anlegen(false) }} laeuft={laeuft === 'alles'} laeuftText="Nimmt auf…" disabled={!!laeuft} />}>
      <TafelAlt d={d} fehler={alt} />
      {viele && <p className="sd-band" role="status"><b>Viele zugleich.</b> {d.tafel.viele.text}</p>}
      <section className="eza-auf" aria-label="Nur Nummer">
        <div className="eza-kicker">Keine Hand frei?</div>
        <p className="eza-auf-zeile" style={{ marginTop: 8 }}>Nur die Nummer vergeben. Alles andere geht später am Patienten.</p>
        <div className="eza-auf-tun" style={{ marginTop: 14 }}><button type="button" className="eza-vor" disabled={!!laeuft} onClick={() => { void anlegen(true) }}>{laeuft === 'nur' ? 'Nimmt auf…' : 'Nur Nummer'}</button></div>
      </section>

      <Abschnitt titel="Patient" rechts="alles freiwillig" />
      <Feld label="Kennzeichen" zusatz="Bändchen, Anhänger" erst fehler={fehler?.feld === 'kennzeichen' ? fehler.text : undefined}>
        <input className="bv-eingabe" value={a.kennzeichen} maxLength={LAENGEN.KENNZEICHEN} autoComplete="off" autoCapitalize="characters" onChange={e => setze({ kennzeichen: e.target.value })} />
      </Feld>
      {kurz ? hinweis : <AngabenFelder a={a} setze={setze} fehler={fehler} nachAlter={hinweis} />}
      {!kurz && <Feld label="Angekommen um" zusatz="leer: jetzt" fehler={fehler?.feld === 'ankunft' ? fehler.text : undefined}><input className="bv-eingabe" type="time" style={{ maxWidth: 160 }} value={a.ankunft} onChange={e => setze({ ankunft: e.target.value })} /></Feld>}

      {!kurz && <>
        <Abschnitt titel="Stufe" rechts={stufe ? undefined : 'noch nicht gewählt'} />
        <StufenWahl wert={stufe} onChange={s => { setStufe(s); setFehler(null) }} abwaehlbar />
        <Hinweis>Ohne Stufe steht der Patient als „Noch nicht eingeschätzt“ oben im Wartebereich.</Hinweis>
      </>}
      {kurz && <button type="button" className="bv-aufklapp" onClick={() => setMehr(true)}>Weitere Angaben und Stufe</button>}

      <Abschnitt titel="Platz" />
      {fehler?.feld === 'platz' && <p className="bv-fehltext" role="alert">{fehler.text}</p>}
      <PlatzWahl t={d.tafel} wert={platz} onChange={x => { setPlatz(x); setFehler(null) }} ohne="Wartebereich" />
    </Seite>
  )
}

/** Leiser Hinweis auf ähnliche Fälle, kurz nach dem Tippen; ohne Verbindung einfach nichts */
function useAehnlich(stelleId: string, a: Angaben, an: boolean): Aehnlich[] {
  const [liste, setListe] = useState<Aehnlich[]>([])
  const frage = useMemo(() => (an && aehnlichFragen(a) ? JSON.stringify({
    kennzeichen: a.kennzeichen, vorname: a.vorname, name: a.name, initialen: a.initialen, alter_wert: a.alter_wert, alter_einheit: a.alter_einheit, alter_geschaetzt: a.alter_geschaetzt,
  }) : ''), [a, an])
  useEffect(() => {
    if (!frage) { setListe([]); return }
    let gilt = true
    const uhr = setTimeout(() => {
      void san<{ aehnlich: Aehnlich[] }>('POST', `stellen/${encodeURIComponent(stelleId)}/aehnlich`, JSON.parse(frage)).then(r => { if (gilt) setListe(r.ok === true ? r.d.aehnlich : []) })
    }, 700)
    return () => { gilt = false; clearTimeout(uhr) }
  }, [frage, stelleId])
  return liste
}
