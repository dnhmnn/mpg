// Probealarm (/supervisor/probealarm), nur für den Supervisor (Owner, 10.12.2026), im Dunkelrot-Rahmen:
// Organisation wählen, Stichwort, Nummer (leer: „PROBE-…“), Fahrzeuge der Organisation zum Anhaken (mit
// Funkrufnamen), Zeit (jetzt), „Probealarm senden“. Die Supervisor-Route nimmt DENSELBEN Weg wie der FE2-Eingang, nur
// ohne Schlüssel, Herkunft „probe“. Probe-Einsätze sind überall als Probe markiert, zählen in keiner Statistik und
// lassen sich samt Einträgen und automatischen Fahrten löschen. Responda alarmiert nie: kein Push, niemand wird
// benachrichtigt. Dazu die FE2-Anbindung der gewählten Organisation (Adresse mit Platzhaltern; mit Schlüssel nur direkt
// nach dem Erzeugen). Rechnung: probealarm.ts, Daten und Namen der Routen: probealarmDaten.ts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useStatusleiste } from '../../hooks/useStatusleiste'
import { fuerEingabe, MINUTE, pbZeit } from '../../lib/einsatzdoku/zeit'
import Zwischenschirm from '../../components/Zwischenschirm'
import { Abschnitt, Auswahl, Feld, Hinweis, Icon, Leiste, Seite, Toast } from '../benutzer/bausteine'
import { BV_CSS } from '../benutzer/stil'
import { EZ_CSS } from '../einsaetze/stil'
import { einstellungenLaden } from '../einsaetze/daten'
import { Fe2Anbindung } from '../einsaetze/einstellungen'
import type { Fe2Stand } from '../einsaetze/einstellung'
import { fahrzeugAnzeige, zeitpunktText } from '../einsaetze/rechnung'
import { probeEingabe, type ProbeEinsatz, type ProbeFahrzeug, type ProbeFeld } from './probealarm'
import { organisationenLaden, probeFehlerText, probeListe, probeLoeschen, probeSenden, type OrgKurz, type ProbeAntwort } from './probealarmDaten'

const STIL = BV_CSS + EZ_CSS
const jetztFeld = () => fuerEingabe(pbZeit(Math.floor(Date.now() / MINUTE) * MINUTE))

export default function ProbealarmSeite() {
  const { user, loading } = useAuth()
  useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })
  const navigate = useNavigate()
  const zurueck = () => navigate('/supervisor')
  // Vom Supervisor kommend (dieselbe App, also kein Rücksprung durch ObenBeginnen): oben beginnen
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])
  if (loading) return <><style>{STIL}</style><Zwischenschirm /></>
  if (!user?.supervisor) {
    return (
      <><style>{STIL}</style>
        <Seite titel="Probealarm" unter="Supervisor" zurueck={() => navigate('/hub')} zurueckLabel="Zurück zur Übersicht">
          <Hinweis oben>Den Probealarm sendet nur der Supervisor.</Hinweis>
        </Seite>
      </>
    )
  }
  return <><style>{STIL}</style><Inhalt zurueck={zurueck} /></>
}

function Inhalt({ zurueck }: { zurueck: () => void }) {
  const [orgs, setOrgs] = useState<OrgKurz[] | null>(null)
  const [orgFehler, setOrgFehler] = useState(false)
  const [orgId, setOrgId] = useState('')
  const [fahrzeuge, setFahrzeuge] = useState<ProbeFahrzeug[] | null>(null)
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set())
  const [stichwort, setStichwort] = useState('Probealarm')
  const [nummer, setNummer] = useState('')
  const [alarm, setAlarm] = useState(jetztFeld)
  const [fehler, setFehler] = useState<{ feld: ProbeFeld | 'allgemein'; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [ergebnis, setErgebnis] = useState<ProbeAntwort | null>(null)
  const [proben, setProben] = useState<ProbeEinsatz[] | null>(null)
  const [probenStand, setProbenStand] = useState<'laedt' | 'ok' | 'fehler'>('laedt')
  const [fe2, setFe2] = useState<{ stand: 'laedt' | 'ok' | 'fehlt' | 'fehler'; fe2: Fe2Stand | null }>({ stand: 'laedt', fe2: null })

  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean } | null>(null)
  const uhr = useRef(0)
  const melden = useCallback((text: string, f = false) => {
    setMeldung({ text, fehler: f })
    window.clearTimeout(uhr.current)
    uhr.current = window.setTimeout(() => setMeldung(null), f ? 6000 : 3500)
  }, [])

  const ladeOrgs = useCallback(() => {
    setOrgFehler(false)
    organisationenLaden().then(setOrgs).catch(() => { setOrgs([]); setOrgFehler(true) })
  }, [])
  useEffect(() => { ladeOrgs() }, [ladeOrgs])

  // Je Organisation: Fahrzeuge und letzte Proben (eine Supervisor-Route, auch für fremde Organisationen), FE2-Stand
  const aktuell = useRef('')
  const ladeProben = useCallback(async (id: string, mitFahrzeugen: boolean) => {
    if (!id) return
    setProbenStand('laedt')
    try {
      const l = await probeListe(id)
      if (aktuell.current !== id) return
      setProben(l.einsaetze)
      setProbenStand('ok')
      if (mitFahrzeugen) setFahrzeuge(l.fahrzeuge)
    } catch {
      if (aktuell.current !== id) return
      setProben(null)
      setProbenStand('fehler')
      if (mitFahrzeugen) setFahrzeuge([])
    }
  }, [])
  useEffect(() => {
    let aus = false
    aktuell.current = orgId
    setFahrzeuge(null)
    setGewaehlt(new Set())
    setErgebnis(null)
    setProben(null)
    setFe2({ stand: 'laedt', fe2: null })
    if (!orgId) return
    void ladeProben(orgId, true)
    void einstellungenLaden(orgId).then(r => {
      if (aus) return
      setFe2(r.stand === 'ok' ? { stand: 'ok', fe2: r.e.fe2 } : { stand: r.stand, fe2: null })
    })
    return () => { aus = true }
  }, [orgId, ladeProben])

  const org = orgs?.find(o => o.id === orgId) || null
  function umschalten(id: string) {
    setGewaehlt(alt => { const n = new Set(alt); if (n.has(id)) n.delete(id); else n.add(id); return n })
    setFehler(null)
  }

  async function senden() {
    if (laeuft) return
    setFehler(null)
    const auswahl = (fahrzeuge || []).filter(f => gewaehlt.has(f.id))
    const p = probeEingabe({ orgId, stichwort, nummer, alarm, fahrzeuge: auswahl }, Date.now())
    if ('fehler' in p) { setFehler({ feld: p.feld, text: p.fehler }); melden(p.fehler, true); return }
    if (!confirm(`Probealarm für ${org?.name || 'die Organisation'} senden?\n\nNr. ${p.eingabe.nummer}, ${p.eingabe.stichwort}${auswahl.length ? `, ${auswahl.length === 1 ? 'ein Fahrzeug' : `${auswahl.length} Fahrzeuge`}` : ''}. Niemand wird benachrichtigt.`)) return
    setLaeuft(true)
    try {
      const a = await probeSenden(p.eingabe)
      if (!a.ok) { const t = a.grund ? `Nicht angenommen (${a.grund}).` : 'Nicht angenommen.'; setFehler({ feld: 'allgemein', text: t }); melden(t, true); return }
      setErgebnis(a)
      melden(a.neu === false ? 'Probealarm angenommen: Einsatz ergänzt.' : 'Probealarm angelegt.')
      setNummer('')
      setAlarm(jetztFeld())
      void ladeProben(orgId, false)
    } catch (e) {
      const t = probeFehlerText(e)
      setFehler({ feld: 'allgemein', text: t })
      melden(t, true)
    } finally { setLaeuft(false) }
  }

  async function loeschen(x: ProbeEinsatz) {
    if (laeuft) return
    const mit = [x.eintraege ? (x.eintraege === 1 ? 'ein Eintrag der Anwesenheit' : `${x.eintraege} Einträge der Anwesenheit`) : '', x.fahrten ? (x.fahrten === 1 ? 'eine Fahrt' : `${x.fahrten} Fahrten`) : ''].filter(Boolean)
    if (!confirm(`Probe „${x.stichwort || x.nummer}“ löschen?${mit.length ? `\n\nMit ihr gehen ${mit.join(' und ')}.` : ''}`)) return
    setLaeuft(true)
    try {
      await probeLoeschen(x.id)
      setProben(l => (l || []).filter(y => y.id !== x.id))
      if (ergebnis?.einsatzId === x.id) setErgebnis(null)
      melden('Probe gelöscht.')
    } catch (e) {
      melden(probeFehlerText(e), true)
    } finally { setLaeuft(false) }
  }

  const fe = (f: ProbeFeld) => (fehler && fehler.feld === f ? fehler.text : undefined)
  const anzahl = gewaehlt.size
  return (
    <>
      <Seite titel="Probealarm" unter={org ? org.name : 'Supervisor'} zurueck={zurueck} zurueckLabel="Zurück zum Supervisor"
        leiste={<Leiste titel={org ? org.name : 'Organisation wählen'} unter={`${stichwort.trim() || 'Stichwort fehlt'}${anzahl ? `, ${anzahl === 1 ? 'ein Fahrzeug' : `${anzahl} Fahrzeuge`}` : ''}`}
          knopf="Probealarm senden" onClick={() => { void senden() }} laeuft={laeuft} laeuftText="Sendet…" disabled={!orgId} />}>
        <div className="ez-probe-band" role="note" style={{ marginTop: 4 }}>
          <b>Probe</b>Läuft denselben Weg wie ein Alarm aus FE2, nur ohne Schlüssel. Überall als Probe markiert, zählt in keiner Statistik. Responda alarmiert nicht: niemand wird benachrichtigt.
        </div>

        <Feld label="Organisation" gruppe erst fehler={fe('organisation')}>
          {orgs === null ? <Hinweis>Wird geladen …</Hinweis> : (
            <Auswahl value={orgId} onChange={v => { setOrgId(v); setFehler(null) }} label="Organisation">
              <option value="">Bitte wählen</option>
              {orgs.map(o => <option key={o.id} value={o.id}>{o.name}{o.code ? ` (${o.code})` : ''}</option>)}
            </Auswahl>
          )}
        </Feld>
        {orgFehler && <p className="bv-fehltext" role="alert">Die Organisationen konnten nicht geladen werden. <button type="button" className="bv-knopf" onClick={ladeOrgs}>Erneut laden</button></p>}

        <Feld label="Stichwort" fehler={fe('stichwort')}>
          <input className="bv-eingabe" value={stichwort} maxLength={60} onChange={e => { setStichwort(e.target.value); setFehler(null) }} placeholder="z. B. Probe THL 1" />
        </Feld>
        <Feld label="Einsatznummer" zusatz="optional" fehler={fe('nummer')} hinweis="Beginnt immer mit „PROBE-“, damit kein echter Einsatz an die Probe gerät. Leer: Responda vergibt die Nummer mit Datum und Uhrzeit. Gleiche Nummer: derselbe Probe-Einsatz, Fahrzeuge kommen dazu.">
          <input className="bv-eingabe" value={nummer} maxLength={60} autoComplete="off" onChange={e => { setNummer(e.target.value); setFehler(null) }} placeholder="PROBE-…" />
        </Feld>
        <Feld label="Alarmzeit" fehler={fe('zeit')}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="bv-eingabe" type="datetime-local" value={alarm} onChange={e => { setAlarm(e.target.value); setFehler(null) }} />
            <button type="button" className="bv-knopf" onClick={() => setAlarm(jetztFeld())}>Jetzt</button>
          </div>
        </Feld>

        <Abschnitt titel="Fahrzeuge" rechts={orgId && fahrzeuge?.length ? (
          <button type="button" style={{ color: 'var(--lbf-akzent)', fontWeight: 700, fontSize: 13 }}
            onClick={() => setGewaehlt(anzahl === fahrzeuge.length ? new Set() : new Set(fahrzeuge.map(f => f.id)))}>{anzahl === fahrzeuge.length ? 'Keine' : 'Alle'}</button>
        ) : undefined} />
        {!orgId ? <div className="bv-flaeche"><div className="ez-leer">Erst die Organisation wählen.</div></div>
          : fahrzeuge === null ? <Hinweis>Wird geladen …</Hinweis>
            : !fahrzeuge.length ? <div className="bv-flaeche"><div className="ez-leer">Diese Organisation hat noch keine Fahrzeuge. Der Probealarm geht auch ohne.</div></div>
              : (
                <div className="bv-flaeche">
                  {fahrzeuge.map(f => (
                    <button key={f.id} type="button" className="bv-z" role="checkbox" aria-checked={gewaehlt.has(f.id)} onClick={() => umschalten(f.id)}>
                      <span className="bv-kasten" aria-hidden="true"><Icon n="haken" /></span>
                      <span className="bv-tx"><b>{f.funkrufname || f.name}</b>{f.funkrufname && <small>{f.name}</small>}</span>
                    </button>
                  ))}
                </div>
              )}
        <Hinweis>Gesendet werden die Funkrufnamen, wie FE2 sie meldet. Responda ordnet sie den Fahrzeugen zu und legt je Fahrzeug einen automatischen Eintrag im Fahrtenbuch an.</Hinweis>
        {fehler && fehler.feld === 'allgemein' && <p className="bv-fehltext" role="alert">{fehler.text}</p>}

        {ergebnis && (
          <div className="bv-notiz" style={{ marginTop: 14 }} role="status">
            <b>{ergebnis.neu === false ? 'Probe-Einsatz ergänzt' : 'Probe-Einsatz angelegt'}</b>
            <p>Nr. {ergebnis.nummer}. In der App Einsätze der Organisation steht er mit der Marke „Probe“.</p>
            {ergebnis.unbekannt.length > 0 && <p>Keinem Fahrzeug zugeordnet: {ergebnis.unbekannt.join(', ')}.</p>}
          </div>
        )}

        {orgId && <>
          <Abschnitt titel="Probe-Einsätze" rechts={proben?.length || undefined} />
          {probenStand === 'laedt' ? <Hinweis>Wird geladen …</Hinweis>
            : probenStand === 'fehler' ? <div className="bv-notiz"><b>Nicht geladen</b><p>Die Probe-Einsätze konnten nicht geladen werden. Vielleicht ist die Einsatzdokumentation am Server noch nicht eingerichtet.</p></div>
              : !proben?.length ? <div className="bv-flaeche"><div className="ez-leer">Keine Probe-Einsätze.</div></div>
                : (
                  <div className="bv-flaeche">
                    {proben.map(x => {
                      const namen = [...x.fahrzeuge.map(fahrzeugAnzeige), ...x.unbekannt]
                      const zahlen = [x.eintraege ? (x.eintraege === 1 ? 'ein Eintrag' : `${x.eintraege} Einträge`) : '', x.fahrten ? (x.fahrten === 1 ? 'eine Fahrt' : `${x.fahrten} Fahrten`) : ''].filter(Boolean)
                      return (
                        <div key={x.id} className="bv-z ez-mit-knopf">
                          <span className="ez-strich offen" aria-hidden="true" />
                          <span className="bv-tx">
                            <b>{x.stichwort || `Einsatz ${x.nummer}`}</b>
                            <small>{[x.nummer ? `Nr. ${x.nummer}` : '', zeitpunktText(x.alarm_am)].filter(Boolean).join(' · ')}</small>
                            {namen.length > 0 && <small>{namen.slice(0, 4).join(', ')}{namen.length > 4 ? ` und ${namen.length - 4} weitere` : ''}</small>}
                            {zahlen.length > 0 && <small>{zahlen.join(', ')}</small>}
                          </span>
                          <button type="button" className="ez-mini" disabled={laeuft} onClick={() => { void loeschen(x) }} aria-label={`Probe ${x.nummer || x.stichwort} löschen`}>Löschen</button>
                        </div>
                      )
                    })}
                  </div>
                )}

          <Abschnitt titel="FE2-Anbindung" />
          {fe2.stand === 'laedt' ? <Hinweis>Wird geladen …</Hinweis>
            : fe2.stand === 'fehlt' ? <div className="bv-notiz"><b>Noch nicht eingerichtet</b><p>Die Einstellungen der Einsätze werden am Server gerade eingerichtet. Sobald sie bereit sind, erscheint die Anbindung hier.</p></div>
              : fe2.stand === 'fehler' ? <div className="bv-notiz"><b>Nicht geladen</b><p>Die Einstellungen der Organisation konnten nicht geladen werden.</p></div>
                : <Fe2Anbindung key={orgId} stand={fe2.fe2} orgId={orgId} melden={melden} neu={s => setFe2({ stand: 'ok', fe2: s })} />}
        </>}
      </Seite>
      {meldung && <Toast text={meldung.text} fehler={meldung.fehler} hoch onClose={() => setMeldung(null)} />}
    </>
  )
}
