// Patient aufnehmen. Pflicht ist nichts: „Nur Nummer“ legt sofort an, alles andere geht später am Patienten. Die Stufe
// hat keine Vorwahl. Ist viel los (Zahl der Organisation), fragt die Seite nur Kennzeichen und Platz.
import { useEffect, useMemo, useState } from 'react'
import { uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import { newId } from '../../lib/ids'
import type { Aehnlich } from '../../lib/sanitaet/aehnlich'
import type { Tafel } from '../../lib/sanitaet/anzeige'
import { LAENGEN, type StufeId } from '../../lib/sanitaet/typen'
import { Abschnitt, Feld, Hinweis, Leiste, SchalterZeile, Seite } from '../benutzer/bausteine'
import { san } from './api'
import {
  aehnlichFragen, aehnlichText, ankunftPb, angabenBody, feldZuGrund, freiePlaetze, LEERE_ANGABEN, tafelInitialen, werText, type Angaben, type FallVoll, type TafelAntwort,
} from './patient'
import { StufenWahl } from './patientTeile'
import { zeitText } from './einrichten'
import { SCHRITT_MS, type Geraet } from './geraet'
import { TafelAlt, useTafel } from './netz'
import { Laedt, Stoerung, type SdProps } from './teile'

/**
 * Freie Plätze als Knöpfe je Bereich; ohne: der Wartebereich. Ein freigehaltener lässt sich belegen, es steht aber dabei,
 * für wen. fuer: die eigene Nummer. halten: Ein Platz soll freigehalten werden, für andere freigehaltene fallen weg.
 */
export function PlatzWahl({ t, wert, onChange, ohne, fuer = 0, halten }: { t: Tafel; wert: string | null; onChange: (id: string) => void; ohne: string; fuer?: number; halten?: boolean }) {
  const frei = freiePlaetze(t).map(b => ({ ...b, plaetze: b.plaetze.filter(x => !halten || !x.halt || x.halt === fuer) })).filter(b => b.plaetze.length)
  return (
    <div className="sd-wahl" role="group" aria-label="Platz">
      <div className="bv-segmente"><button type="button" className="bv-seg" aria-pressed={wert === ''} onClick={() => onChange('')}>{ohne}</button></div>
      {frei.map(b => (
        <div key={b.bereich}>
          <p>{b.bereich}</p>
          <div className="bv-segmente">{b.plaetze.map(x => <button key={x.id} type="button" className="bv-seg" aria-pressed={wert === x.id} onClick={() => onChange(x.id)}>{x.name}{x.halt > 0 && !(halten && x.halt === fuer) && <small>{x.halt === fuer ? 'freigehalten' : `für Nr. ${x.halt} freigehalten`}</small>}</button>)}</div>
        </div>
      ))}
      {!frei.length && t.zahlen.plaetze > 0 && <p>Derzeit ist kein Platz frei.</p>}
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
      <Feld label="Leitbeschwerde" zusatz={`${a.beschwerde.length} / ${LAENGEN.BESCHWERDE}`} hinweis="Steht auf der Tafel. Bitte keine Namen." fehler={fe('beschwerde')}>
        <input className="bv-eingabe" value={a.beschwerde} maxLength={LAENGEN.BESCHWERDE} autoComplete="off" placeholder="z. B. Schnittwunde Hand" onChange={e => setze({ beschwerde: e.target.value })} />
      </Feld>
      {neu('beschwerde')}
    </>
  )
}

/** papier: vom Papierbogen übertragen, mit der Uhrzeit von damals (höchstens 24 Stunden zurück) */
export function AufnahmeSeite(p: SdProps & { stelleId: string; platzId: string; papier?: boolean }) {
  const { stelleId, orgName, zurueck, oeffne, g, papier } = p
  const { d, fehler, laden, alt } = useTafel(stelleId, g)
  const [runde, setRunde] = useState(0)
  if (!d) return <Seite titel="Patient aufnehmen" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  if (!d.zugang.arbeiten || !d.stelle.offen) {
    return (
      <Seite titel="Patient aufnehmen" unter={d.stelle.name} zurueck={zurueck}>
        <div className="bv-notiz"><b>Derzeit nicht möglich</b><p>{d.stelle.offen ? 'Aufnehmen kann, wer in der Dienstliste steht.' : 'Der Dienst dieser Behandlungsstelle ist zu Ende. Verlängern ist möglich unter „Ende und Plätze“.'}</p>
          <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => oeffne(d.stelle.offen ? 'dienst' : 'stelle', d.stelle.offen ? { id: d.einsatz.id } : { id: d.einsatz.id, s: stelleId })}>{d.stelle.offen ? 'Dienstliste' : 'Ende und Plätze'}</button></p></div>
      </Seite>
    )
  }
  return <Aufnahme key={runde} {...p} platzId={runde ? '' : p.platzId} d={d} alt={alt} laden={laden} papier={!!papier} weiter={() => { setRunde(n => n + 1); window.scrollTo(0, 0) }} />
}

function Aufnahme({ stelleId, platzId, melden, zurueck, ersetze, oeffne, g, d, alt, laden, papier, weiter }: SdProps & { stelleId: string; platzId: string; d: TafelAntwort; alt: boolean; laden: () => Promise<void>; papier: boolean; weiter: () => void }) {
  // Dieselbe Kennung bei jedem Versuch: Ging nur die Antwort verloren, entsteht kein zweiter Patient
  const [kennung] = useState(() => newId())
  const [a, setA] = useState<Angaben>(LEERE_ANGABEN)
  const [stufe, setStufe] = useState<StufeId | ''>('')
  const [platz, setPlatz] = useState(platzId)
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState('')
  const [fertig, setFertig] = useState<FallVoll | 'geraet' | null>(null)
  const [mehr, setMehr] = useState(false)
  const viele = d.tafel.viele.ueber && !papier
  const kurz = viele && !mehr
  const papierZeit = papier ? zeitText(ankunftPb(a.ankunft, g.serverJetzt()) || '', g.serverJetzt()) : ''
  const gestern = /[^\d:]/.test(papierZeit) ? papierZeit : ''
  const setze = (x: Partial<Angaben>) => { setA(v => ({ ...v, ...x })); setFehler(null) }
  const aehnlich = useAehnlich(g, stelleId, a, !fertig)

  async function anlegen(nur: boolean) {
    if (laeuft) return
    // Vom Papier gilt die Uhrzeit dort als Zeitpunkt der Aufnahme
    const damals = papier ? zeitMs(ankunftPb(a.ankunft, g.serverJetzt())) : null
    const b = nur ? { ok: true as const, body: {} } : angabenBody(a, damals ?? g.serverJetzt())
    if (b.ok === false) { setFehler(b); melden(b.text, true); return }
    const body: Record<string, unknown> = { ...b.body, ...(nur ? {} : { stufe }), platz_id: papier ? '' : platz }
    if (papier) {
      if (!body.ankunft_angegeben) { setFehler({ feld: 'ankunft', text: 'Bitte die Uhrzeit vom Papier eintragen.' }); melden('Bitte die Uhrzeit vom Papier eintragen.', true); return }
      body.am = body.ankunft_angegeben
    }
    setFehler(null)
    // Ohne Netz bleibt die Aufnahme auf dem Gerät. gesendet: Ein Versuch ging schon raus, ohne dass eine Antwort kam.
    const sichern = (gesendet?: string) => {
      const s = g.aufnahmeSichern(stelleId, kennung, body, gesendet)
      if (s.ok === false) { setFehler({ feld: feldZuGrund(s.grund), text: s.text }); melden(s.text, true); return }
      setFertig('geraet')
      window.scrollTo(0, 0)
    }
    if (g.leitungWeg) { sichern(); void g.uebertrage(); return }
    setLaeuft(nur ? 'nur' : 'alles')
    const r = await san<{ fall: FallVoll }>('POST', `stellen/${encodeURIComponent(stelleId)}/faelle`, { id: kennung, ...body }, SCHRITT_MS)
    setLaeuft('')
    if (r.ok === true) {
      g.fallMerken(r.d.fall)
      setFertig(r.d.fall)
      melden(`Aufgenommen: Nr. ${r.d.fall.nummer}.`)
      window.scrollTo(0, 0)
      void laden()
      return
    }
    if (r.grund === 'netz') { const { am: _am, ...ohne } = body; sichern(JSON.stringify(ohne)); return }
    setFehler({ feld: feldZuGrund(r.grund), text: r.text })
    melden(r.text, true)
    if (r.grund.startsWith('platz')) { setPlatz(''); void laden() }
  }

  if (fertig === 'geraet') return <OhneNummer {...{ g, kennung, d, zurueck, ersetze, weiter, oeffne }} papier={papier} />
  if (fertig) {
    return (
      <Seite titel="Aufgenommen" unter={d.stelle.name} zurueck={zurueck}>
        <section className="eza-auf" aria-label="Aufgenommen" role="status">
          <div className="eza-kicker">{papier ? 'Nummer für den Papierbogen' : 'Nummer für Patientenband oder Anhänger'}</div>
          <span className="sd-nummer">Nr. {fertig.nummer}</span>
          <p className="eza-auf-zeile" style={{ fontSize: 15 }}>{[werText(fertig), fertig.wort, fertig.platz || 'Wartebereich'].filter(Boolean).join(' · ')}</p>
          <div className="sd-tun">
            <button type="button" className="eza-vor" onClick={weiter}>{papier ? 'Nächster Bogen' : 'Nächsten aufnehmen'}</button>
            {papier && <button type="button" className="eza-klein" onClick={() => oeffne('beenden', { f: fertig.id })}>Bereits beendet</button>}
            <button type="button" className="eza-klein" onClick={() => ersetze('fall', { f: fertig.id })}>Patient öffnen</button>
            <button type="button" className="eza-klein" onClick={zurueck}>Fertig</button>
          </div>
        </section>
      </Seite>
    )
  }
  const hinweis = aehnlich.length > 0 && (
    <div className="sd-aehnlich" role="status">
      Mögliche Doppelaufnahme, bitte vergleichen:
      <ul>{aehnlich.map(x => <li key={x.id}><button type="button" className="sd-verweis" onClick={() => oeffne('fall', { f: x.id })}>{aehnlichText(x)}</button></li>)}</ul>
    </div>
  )
  return (
    <Seite titel={papier ? 'Vom Papier übertragen' : 'Patient aufnehmen'} unter={d.stelle.name} zurueck={zurueck}
      leiste={<Leiste titel={tafelInitialen(a) || a.kennzeichen.trim() || 'Neuer Patient'} unter={papier ? 'Danach: beenden oder Protokoll' : platz ? undefined : 'Wartebereich'} knopf="Aufnehmen" onClick={() => { void anlegen(false) }} laeuft={laeuft === 'alles'} laeuftText="Wird aufgenommen…" disabled={!!laeuft} />}>
      <TafelAlt d={d} alt={alt} g={g} />
      {viele && <p className="sd-band" role="status"><b>Hohes Patientenaufkommen.</b> {d.tafel.viele.text}</p>}
      {papier && <Hinweis oben>Ein Bogen nach dem anderen, mit den Uhrzeiten vom Papier. Möglich bis 24 Stunden danach. Anschließend das Protokoll am Patienten schreiben.</Hinweis>}
      {!papier && <section className="eza-auf" aria-label="Nur Nummer">
        <div className="eza-kicker">Schnellaufnahme</div>
        <p className="eza-auf-zeile" style={{ marginTop: 8 }}>{alt ? 'Ohne Angaben aufnehmen. Die Nummer folgt, sobald wieder Netz verfügbar ist.' : 'Es wird nur die Nummer vergeben. Alle Angaben lassen sich später ergänzen.'}</p>
        <div className="eza-auf-tun" style={{ marginTop: 14 }}><button type="button" className="eza-vor" disabled={!!laeuft} onClick={() => { void anlegen(true) }}>{laeuft === 'nur' ? 'Wird aufgenommen…' : alt ? 'Ohne Angaben' : 'Nur Nummer'}</button></div>
      </section>}

      <Abschnitt titel="Patient" rechts="alle Angaben freiwillig" />
      <Feld label="Kennzeichen" zusatz="Patientenband, Anhänger" erst fehler={fehler?.feld === 'kennzeichen' ? fehler.text : undefined}>
        <input className="bv-eingabe" value={a.kennzeichen} maxLength={LAENGEN.KENNZEICHEN} autoComplete="off" autoCapitalize="characters" onChange={e => setze({ kennzeichen: e.target.value })} />
      </Feld>
      {kurz ? hinweis : <AngabenFelder a={a} setze={setze} fehler={fehler} nachAlter={hinweis} />}
      {!kurz && <Feld label="Ankunft um" zusatz={papier ? 'vom Papier, Pflicht' : 'leer: jetzt'} fehler={fehler?.feld === 'ankunft' ? fehler.text : undefined}><input className="bv-eingabe" type="time" style={{ maxWidth: 160 }} value={a.ankunft} onChange={e => setze({ ankunft: e.target.value })} /></Feld>}
      {papier && gestern && <Hinweis>Gemeint ist {gestern} Uhr.</Hinweis>}

      {!kurz && <>
        <Abschnitt titel="Ersteinschätzung" rechts={stufe ? undefined : papier ? 'laut Papierbogen' : 'Dringlichkeitsstufe offen'} />
        <StufenWahl wert={stufe} onChange={s => { setStufe(s); setFehler(null) }} abwaehlbar />
        <Hinweis>Ohne Dringlichkeitsstufe steht der Patient als „Ersteinschätzung offen“ oben im Wartebereich.</Hinweis>
      </>}
      {kurz && <button type="button" className="bv-aufklapp" onClick={() => setMehr(true)}>Weitere Angaben und Dringlichkeitsstufe</button>}

      {!papier && <>
        <Abschnitt titel="Platz" />
        {fehler?.feld === 'platz' && <p className="bv-fehltext" role="alert">{fehler.text}</p>}
        <PlatzWahl t={d.tafel} wert={platz} onChange={x => { setPlatz(x); setFehler(null) }} ohne="Wartebereich" />
        {alt && <Hinweis>Ohne Netz kann ein Platz inzwischen belegt sein. Der Patient wird dann dem Wartebereich zugeordnet.</Hinweis>}
      </>}
    </Seite>
  )
}

/** Aufgenommen, aber nur auf diesem Gerät: Uhrzeit aufs Bändchen, die Nummer kommt, sobald sie da ist. */
function OhneNummer({ g, kennung, d, zurueck, ersetze, oeffne, weiter, papier }: Pick<SdProps, 'g' | 'zurueck' | 'ersetze' | 'oeffne'> & { kennung: string; d: TafelAntwort; weiter: () => void; papier: boolean }) {
  const e = g.liste().find(x => x.id === kennung), f = g.fall(kennung)?.fall
  const nummer = e?.nummer || f?.nummer || 0
  // Gesehen: Der Merkzettel auf der Seite „Noch auf dem Gerät“ ist damit erledigt
  const los = (tun: () => void) => () => { if (e?.lage === 'nummer') g.verwerfen(kennung); tun() }
  const um = e ? uhrzeitBerlin(zeitMs(e.am) ?? g.serverJetzt()) : ''
  return (
    <Seite titel="Aufgenommen" unter={d.stelle.name} zurueck={los(zurueck)}>
      <section className="eza-auf" aria-label="Aufgenommen" role="status">
        <div className="eza-kicker">{nummer ? (papier ? 'Nummer für den Papierbogen' : 'Nummer für Patientenband oder Anhänger') : 'Auf dem Gerät gesichert, noch ohne Nummer'}</div>
        <span className="sd-nummer">{nummer ? `Nr. ${nummer}` : um}</span>
        <p className="eza-auf-zeile" style={{ fontSize: 15 }}>{f ? [werText(f), f.wort, f.platz || 'Wartebereich'].filter(Boolean).join(' · ') : ''}</p>
        {!nummer && !papier && <p className="eza-auf-zeile">Bitte {um}{f && (f.kennzeichen || werText(f)) ? '' : ' und ein Merkmal'} auf das Patientenband schreiben. Die Nummer folgt, sobald wieder Netz verfügbar ist, und steht dann hier und auf der Tafel.</p>}
        {e?.text && <p className="eza-auf-zeile">{e.text}</p>}
        <div className="sd-tun">
          <button type="button" className="eza-vor" onClick={los(weiter)}>{papier ? 'Nächster Bogen' : 'Nächsten aufnehmen'}</button>
          {papier && <button type="button" className="eza-klein" onClick={los(() => oeffne('beenden', { f: kennung }))}>Bereits beendet</button>}
          <button type="button" className="eza-klein" onClick={los(() => ersetze('fall', { f: kennung }))}>Patient öffnen</button>
          <button type="button" className="eza-klein" onClick={los(zurueck)}>Fertig</button>
        </div>
      </section>
    </Seite>
  )
}

/** Leiser Hinweis auf ähnliche Fälle, kurz nach dem Tippen; ohne Verbindung nach dem Stand des Geräts */
function useAehnlich(g: Geraet, stelleId: string, a: Angaben, an: boolean): Aehnlich[] {
  const [liste, setListe] = useState<Aehnlich[]>([])
  const frage = useMemo(() => (an && aehnlichFragen(a) ? JSON.stringify({
    kennzeichen: a.kennzeichen, vorname: a.vorname, name: a.name, initialen: a.initialen, alter_wert: a.alter_wert, alter_einheit: a.alter_einheit, alter_geschaetzt: a.alter_geschaetzt,
  }) : ''), [a, an])
  useEffect(() => {
    if (!frage) { setListe([]); return }
    let gilt = true
    const uhr = setTimeout(() => {
      void san<{ aehnlich: Aehnlich[] }>('POST', `stellen/${encodeURIComponent(stelleId)}/aehnlich`, JSON.parse(frage)).then(r => { if (gilt) setListe(r.ok === true ? r.d.aehnlich : r.grund === 'netz' ? g.aehnlich(stelleId, JSON.parse(frage)) : []) })
    }, 700)
    return () => { gilt = false; clearTimeout(uhr) }
  }, [frage, stelleId, g])
  return liste
}
