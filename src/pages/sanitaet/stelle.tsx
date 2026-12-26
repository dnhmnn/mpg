// Behandlungsstelle: eröffnen (aus der Vorlage eines Standorts oder frei) und verwalten (Ende, Plätze, Verlauf,
// beenden). Das Ende ist Pflicht und wird nie vorbelegt; ohne bestätigte Zielzeiten und Intervalle lässt sich keine eröffnen.
// Die Tafel mit den Patienten kommt mit dem nächsten Paket (P7).
import { useState } from 'react'
import { newId } from '../../lib/ids'
import { aufFuenfMinuten, eingabeAlsPb, fuerEingabe, pbZeit, STUNDE, zeitMs } from '../../lib/einsatzdoku/zeit'
import { LAENGEN, type Platz } from '../../lib/sanitaet/typen'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import { AbKopf, EndeWege, KopfMeta, PlusWeg } from '../einsaetze/tiefe'
import {
  dienstTitel, endePlus, plaetzeFuerServer, plaetzeGleich, plaetzeText, stelleZeit, verlaufText, zeitText,
  type EinsatzAntwort, type EinstellungenAntwort, type Standort, type StelleVoll, type VerlaufZeile,
} from './einrichten'
import { san } from './api'
import { PlaetzeFeld } from './plaetze'
import { Laedt, Stoerung, Sym, TAKT_MS, useLaden, useTun, Veraltet, type SdProps } from './teile'

export function Eroeffnen(p: SdProps & { id: string }) {
  const { id, orgName, zurueck, ersetze, oeffne } = p
  const e = useLaden<EinsatzAntwort>(`einsatz/${encodeURIComponent(id)}`)
  const s = useLaden<{ standorte: Standort[] }>('standorte')
  const z = useLaden<EinstellungenAntwort>('einstellungen')
  const fehler = e.fehler || s.fehler || z.fehler
  if (!e.d || !s.d || !z.d) {
    return <Seite titel="Stelle eröffnen" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void e.laden(); void s.laden(); void z.laden() }} /> : <Laedt />}</Seite>
  }
  if (!z.d.gueltig) {
    return (
      <Seite titel="Stelle eröffnen" unter={dienstTitel(e.d.einsatz)} zurueck={zurueck}>
        <div className="bv-notiz">
          <b>Zuerst Zielzeiten und Intervalle</b>
          <p>Die ärztliche Leitung oder die Leitung muss die Zahlen eintragen und bestätigen. Responda gibt keine vor.</p>
          <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => oeffne('ziele')}>Zielzeiten und Intervalle öffnen</button></p>
        </div>
      </Seite>
    )
  }
  return <EroeffnenForm {...p} einsatz={e.d} standorte={s.d.standorte.filter(x => !x.archiviert)} fertig={stelle => ersetze('stelle', { id, s: stelle })} />
}

const OHNE = 'ohne'

function EroeffnenForm({ id, zurueck, melden, oeffne, einsatz, standorte, fertig }: SdProps & { id: string; einsatz: EinsatzAntwort; standorte: Standort[]; fertig: (stelleId: string) => void }) {
  // Dieselbe Kennung bei jedem Versuch: Ging nur die Antwort verloren, entsteht keine zweite Stelle
  const [kennung] = useState(() => newId())
  const [wahl, setWahl] = useState(standorte.length ? '' : OHNE)
  const [name, setName] = useState('')
  const [von, setVon] = useState(() => {
    const beginn = zeitMs(einsatz.einsatz.beginn), jetzt = aufFuenfMinuten(Date.now())
    return fuerEingabe(pbZeit(beginn !== null && beginn > jetzt ? beginn : jetzt))
  })
  const [bis, setBis] = useState('')
  const [plaetze, setPlaetze] = useState<Platz[]>([])
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const fe = (feld: string) => (fehler?.feld === feld ? fehler.text : undefined)

  function waehle(x: Standort | null) {
    const vorher = standorte.find(y => y.id === wahl)
    const unveraendert = !plaetze.length || (!!vorher && plaetzeGleich(plaetze, alsVorlage(vorher.plaetze)))
    if (!unveraendert && !confirm('Die Plätze wurden bereits angepasst. Durch die Plätze der neuen Vorlage ersetzen?')) return
    setWahl(x ? x.id : OHNE)
    if (!name.trim() || name === vorher?.name) setName(x ? x.name : '')
    setPlaetze(x ? alsVorlage(x.plaetze) : [])
    setFehler(null)
  }
  async function eroeffnen() {
    if (laeuft) return
    const nein = (feld: string, text: string) => { setFehler({ feld, text }); melden(text, true) }
    if (!name.trim()) return nein('name', 'Bitte der Behandlungsstelle einen Namen geben.')
    const vonPb = eingabeAlsPb(von), bisPb = eingabeAlsPb(bis)
    if (!vonPb) return nein('von', 'Bitte den Beginn des Dienstes angeben.')
    if (!bisPb) return nein('bis', 'Bitte das geplante Ende des Dienstes angeben.')
    setLaeuft(true)
    const r = await san<{ stelle: StelleVoll }>('POST', 'stellen', { id: kennung, einsatz_id: id, standort_id: wahl === OHNE ? '' : wahl, name, von: vonPb, bis: bisPb, plaetze: plaetzeFuerServer(plaetze) })
    setLaeuft(false)
    if (r.ok === true) { melden(`${r.d.stelle.name} ist eröffnet.`); fertig(r.d.stelle.id); return }
    if (r.grund === 'netz') { melden('Keine Verbindung. Bitte erneut versuchen: Es entsteht keine zweite Stelle.', true); return }
    nein(['name_doppelt', 'name'].includes(r.grund) ? 'name' : r.grund.startsWith('platz') || r.grund.startsWith('plaetze') || r.grund.startsWith('bereiche') ? 'plaetze' : r.grund, r.text)
  }
  const plus = (h: number) => { const a = zeitMs(eingabeAlsPb(von)) ?? Date.now(); setBis(fuerEingabe(pbZeit(a + h * STUNDE))); setFehler(null) }
  return (
    <Seite titel="Stelle eröffnen" unter={dienstTitel(einsatz.einsatz)} zurueck={zurueck}
      leiste={<Leiste titel={name.trim() || 'Behandlungsstelle'} unter={[plaetzeText(plaetze), bis && `bis ${zeitText(eingabeAlsPb(bis), Date.now())}`].filter(Boolean).join(', ')} knopf="Eröffnen" onClick={() => { void eroeffnen() }} laeuft={laeuft} laeuftText="Eröffnet…" />}>
      {standorte.length > 0 && <>
        <Abschnitt titel="Standort" erst />
        <div className="bv-flaeche" role="radiogroup" aria-label="Standort">
          {standorte.map(x => (
            <button key={x.id} type="button" className="bv-z bv-wahl" role="radio" aria-checked={wahl === x.id} onClick={() => waehle(x)}>
              <span className="bv-radio" aria-hidden="true" /><span className="bv-tx"><b>{x.name}</b><small>{plaetzeText(x.plaetze)}</small></span>
            </button>
          ))}
          <button type="button" className="bv-z bv-wahl" role="radio" aria-checked={wahl === OHNE} onClick={() => waehle(null)}>
            <span className="bv-radio" aria-hidden="true" /><span className="bv-tx"><b>Ohne Vorlage</b><small>Name und Plätze selbst eintragen</small></span>
          </button>
        </div>
      </>}
      <Abschnitt titel="Behandlungsstelle" erst={!standorte.length} />
      <Feld label="Name" erst fehler={fe('name')}><input className="bv-eingabe" value={name} maxLength={LAENGEN.STELLE} onChange={x => { setName(x.target.value); setFehler(null) }} placeholder="z. B. UHS Marktplatz" autoComplete="off" /></Feld>
      <div className="sd-zwei" style={{ marginTop: 16 }}>
        <Feld label="Von" fehler={fe('von')}><input className="bv-eingabe" type="datetime-local" value={von} onChange={x => { setVon(x.target.value); setFehler(null) }} /></Feld>
        <Feld label="Bis" fehler={fe('bis')}><input className="bv-eingabe" type="datetime-local" value={bis} onChange={x => { setBis(x.target.value); setFehler(null) }} /></Feld>
      </div>
      <div className="sd-knoepfe" role="group" aria-label="Dauer">{[4, 8, 12].map(h => <button key={h} type="button" className="eza-klein" onClick={() => plus(h)}>{h} Stunden</button>)}</div>
      <Hinweis>Eine Stunde nach dem Ende endet der Zugang der Helfer, solange niemand mehr anwesend ist. Eine Verlängerung ist jederzeit möglich.</Hinweis>
      <Abschnitt titel="Plätze" rechts={plaetze.length || undefined} />
      {fe('plaetze') && <p className="bv-fehltext" role="alert">{fe('plaetze')}</p>}
      <PlaetzeFeld plaetze={plaetze} onChange={x => { setPlaetze(x); setFehler(null) }} />
      <Hinweis>{wahl && wahl !== OHNE ? 'Änderungen gelten nur für diesen Dienst, die Vorlage bleibt.' : 'Für wiederkehrende Orte lohnt sich eine Vorlage unter „Standorte“.'}{!standorte.length && <> <button type="button" className="sd-verweis" onClick={() => oeffne('standorte')}>Standorte</button></>}</Hinweis>
    </Seite>
  )
}

/** Kopie mit vorläufigen Kennungen: Der Server gibt der Stelle eigene */
function alsVorlage(plaetze: Platz[]): Platz[] {
  return plaetze.map((p, i) => ({ ...p, id: `neu${i + 1}` }))
}

export function StelleSeite(p: SdProps & { id: string; stelleId: string }) {
  const { id, stelleId, orgName, zurueck, melden } = p
  const { d, fehler, laden } = useLaden<EinsatzAntwort>(`einsatz/${encodeURIComponent(id)}`, TAKT_MS)
  const s = d?.stellen.find(x => x.id === stelleId)
  if (!d || !s) {
    return <Seite titel="Behandlungsstelle" unter={orgName} zurueck={zurueck}>{!d ? (fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />) : <Hinweis oben>Diese Behandlungsstelle gibt es nicht.</Hinweis>}</Seite>
  }
  const jetzt = Date.now(), offen = s.status === 'offen'
  return (
    <Seite titel={s.name} unter={dienstTitel(d.einsatz)} zurueck={zurueck}
      reiter={<KopfMeta marken={[offen ? (s.offen ? 'Offen' : 'Ende vorbei') : 'Beendet']} zeit={`${zeitText(s.von, jetzt)} bis ${zeitText(offen ? s.bis : s.beendet_am || s.bis, jetzt)}`} />}>
      <Veraltet f={fehler} />
      {s.hinweis && <p className="sd-veraltet" role="status">{s.hinweis}</p>}
      {d.zugang.tafel && <PlusWeg sym={<Sym n="liege" />} text="Zur Tafel" unter={offen ? 'Wartebereich, Plätze und Patienten' : 'Beendete Patienten und offene Protokolle'} onClick={() => p.oeffne('tafel', { s: s.id })} />}
      {offen && d.zugang.leiten ? <StelleVerwalten key={s.id} s={s} laden={laden} melden={melden} /> : <>
        <AbKopf titel="Plätze" zahl={s.plaetze.length || undefined} />
        {s.plaetze.length ? <PlaetzeFeld plaetze={s.plaetze} nurLesen /> : <div className="bv-notiz"><p>Ohne feste Plätze.</p></div>}
        {offen && <Hinweis>Ende und Plätze ändert die Leitung der Stelle, die Führung oder die Leitung.</Hinweis>}
      </>}
      {(d.zugang.leiten || d.zugang.aufsicht) && <Verlauf stelleId={s.id} />}
      <p className="eza-fuss" style={{ marginTop: 30 }}>{[s.eroeffnet_von && `Eröffnet von ${s.eroeffnet_von}`, s.standort_name && `Vorlage ${s.standort_name}`, stelleZeit(s, jetzt)].filter(Boolean).join(', ')}.</p>
    </Seite>
  )
}

function StelleVerwalten({ s, laden, melden }: { s: StelleVoll; laden: () => Promise<void>; melden: SdProps['melden'] }) {
  const { tun, laeuft } = useTun(melden, laden)
  const [bis, setBis] = useState('')
  const [bisFehler, setBisFehler] = useState('')
  const [entwurf, setEntwurf] = useState<{ plaetze: Platz[]; version: number } | null>(null)
  const [platzFehler, setPlatzFehler] = useState('')
  const plaetze = entwurf ? entwurf.plaetze : s.plaetze
  const geaendert = !!entwurf && !plaetzeGleich(entwurf.plaetze, s.plaetze)
  const ueberholt = !!entwurf && entwurf.version !== s.version

  async function endeSpeichern() {
    const neu = eingabeAlsPb(bis)
    if (!neu) { setBisFehler('Bitte das geplante Ende des Dienstes angeben.'); return }
    const r = await tun('ende', `stellen/${s.id}/ende`, { bis: neu }, 'Ende geändert.')
    if (r?.ok) { setBis(''); setBisFehler('') } else if (r?.ok === false && r.grund !== 'netz') setBisFehler(r.text)
  }
  async function plaetzeSpeichern() {
    if (!entwurf) return
    const r = await tun('plaetze', `stellen/${s.id}/plaetze`, { plaetze: plaetzeFuerServer(entwurf.plaetze), version: entwurf.version }, 'Plätze gespeichert.')
    if (r?.ok) { setEntwurf(null); setPlatzFehler('') } else if (r?.ok === false && r.grund !== 'netz') setPlatzFehler(r.text)
  }
  async function beenden() {
    if (!confirm(`${s.name} beenden? Danach lässt sich hier niemand mehr aufnehmen.`)) return
    const r = await tun<{ offene_protokolle: number }>('beenden', `stellen/${s.id}/beenden`, {})
    if (r?.ok === true) melden(r.d.offene_protokolle ? `Beendet. Noch offene Protokolle: ${r.d.offene_protokolle}.` : 'Behandlungsstelle beendet.')
  }
  return (
    <>
      <AbKopf titel="Ende" zahl={zeitText(s.bis, Date.now())} />
      <Feld label="Neues Ende" erst fehler={bisFehler}><input className="bv-eingabe" type="datetime-local" value={bis} onChange={e => { setBis(e.target.value); setBisFehler('') }} /></Feld>
      <div className="sd-knoepfe">
        {[1, 2, 4].map(h => <button key={h} type="button" className="eza-klein" onClick={() => { setBis(fuerEingabe(endePlus(s.bis, h, Date.now()))); setBisFehler('') }}>+ {h} {h === 1 ? 'Stunde' : 'Stunden'}</button>)}
        {bis && <button type="button" className="eza-klein voll" disabled={!!laeuft} onClick={() => { void endeSpeichern() }}>{laeuft === 'ende' ? 'Speichert…' : 'Ende speichern'}</button>}
      </div>

      <AbKopf titel="Plätze" zahl={plaetze.length || undefined} />
      {ueberholt && <p className="sd-veraltet" role="status">Inzwischen hat jemand anderes die Plätze geändert. <button type="button" className="sd-verweis" onClick={() => { setEntwurf(null); setPlatzFehler('') }}>Neuen Stand ansehen</button></p>}
      {platzFehler && !ueberholt && <p className="bv-fehltext" role="alert">{platzFehler}</p>}
      <PlaetzeFeld plaetze={plaetze} onChange={x => { setEntwurf(v => ({ plaetze: x, version: v ? v.version : s.version })); setPlatzFehler('') }} />
      {geaendert && (
        <div className="sd-knoepfe">
          <button type="button" className="eza-klein voll" disabled={!!laeuft || ueberholt} onClick={() => { void plaetzeSpeichern() }}>{laeuft === 'plaetze' ? 'Speichert…' : 'Plätze speichern'}</button>
          <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => { setEntwurf(null); setPlatzFehler('') }}>Verwerfen</button>
        </div>
      )}
      <EndeWege hinweis="Beenden ist erst möglich, wenn für jeden Patienten der Verbleib eingetragen ist. Offene Protokolle lassen sich danach noch 24 Stunden abschließen.">
        <button type="button" className="gefahr" disabled={!!laeuft} onClick={() => { void beenden() }}>Behandlungsstelle beenden</button>
      </EndeWege>
    </>
  )
}

function Verlauf({ stelleId }: { stelleId: string }) {
  const [auf, setAuf] = useState(false)
  return (
    <>
      <button type="button" className="bv-aufklapp" aria-expanded={auf} onClick={() => setAuf(!auf)}><Icon n={auf ? 'runter' : 'weiter'} className="bv-klein" />Verlauf</button>
      {auf && <VerlaufListe stelleId={stelleId} />}
    </>
  )
}

function VerlaufListe({ stelleId }: { stelleId: string }) {
  const { d, fehler, laden } = useLaden<{ verlauf: VerlaufZeile[] }>(`stellen/${encodeURIComponent(stelleId)}/verlauf`)
  if (!d) return fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />
  const jetzt = Date.now()
  return (
    <ul className="eza-liste sd-verlauf">
      {d.verlauf.map((v, i) => <li key={i}>{verlaufText(v, jetzt)}<small>{[zeitText(v.am, jetzt), v.wer].filter(Boolean).join(', ')}</small></li>)}
    </ul>
  )
}
