// Besatzung eintragen (?seite=besatzung&id=…), Modus „gruppenfuehrer“ der Organisation (Owner, 10.12.2026):
// Wer sich bei diesem Einsatz als Führer eines Fahrzeugs eingetragen hat (Funktion der Führungsebene, mit Fahrzeug),
// trägt danach die Besatzung DIESES Fahrzeugs ein: Person der Organisation, Funktion, Atemschutz, Zeiten (vorbelegt mit
// den eigenen). Diese Einträge gelten sofort als bestätigt; Quelle und Vermerk „vom Gruppenführer eingetragen“ setzt
// der Server, der auch prüft, dass der Absender dieses Fahrzeug führt, die Zeit in seiner eigenen liegt und die Person
// auf dem Fahrzeug noch nicht eingetragen ist (Durchsicht 11.12.2026). Wer Einsätze verwaltet, korrigiert weiter alles.
// Keine Standortprüfung für die Besatzung (nur für den eigenen Eintrag).
import { useEffect, useMemo, useState } from 'react'
import { newId } from '../../lib/ids'
import type { Anfrage } from '../../lib/mpg/schreiben'
import { fuehrerFenster, funktionName, imFuehrerFenster, pruefeEintrag, TEXT_BESATZUNG_ZEIT, zustand } from '../../lib/einsatzdoku/anwesenheit'
import { FUNKTIONEN, GRENZEN, istFehler, type EdAnwesenheit, type EdEinsatz } from '../../lib/einsatzdoku/typen'
import { eingabeAlsPb, fuerEingabe, zeitMs } from '../../lib/einsatzdoku/zeit'
import { dauerText } from '../../lib/einsatzdoku/stunden'
import { Abschnitt, Auswahl, Feld, Hinweis, Leiste, SchalterZeile, Seite } from '../benutzer/bausteine'
import { besatzungVon, nichtEingerichtet, planeBesatzung, type Mitglied } from './daten'
import { fahrzeugAnzeige, feldVonGrund, fuehrerEintrag, istProbe, kurzTitel, zeitraumText, type FormFeld } from './rechnung'
import { EintragMarke, KeineVerbindung, NichtEingerichtet, ProbeBand, Strich, type EzProps } from './teile'

interface Form { person: string; funktion: string; atemschutz: boolean; minuten: string; von: string; bis: string }

export function BesatzungSeite(p: EzProps & { einsatzId: string }) {
  const { d, user, orgName, zurueck, oeffne, einsatzId } = p
  const uid = user?.id || ''
  const einsatz = d.einsatzFuer(einsatzId)
  const fuehrer = fuehrerEintrag(d.eigene, einsatzId, uid)
  const laedt = d.anwesenheit === 'laedt' || d.einstellungenStand === 'laedt' || (d.fuehrung ? d.einsaetzeLaedt : d.routeStand === 'laedt')
  const seite = (inhalt: React.ReactNode) => <Seite titel="Besatzung eintragen" unter={einsatz ? kurzTitel({ nummer: einsatz.unit, stichwort: einsatz.keyword }) : orgName} zurueck={zurueck}>{inhalt}</Seite>

  if (d.anwesenheit === 'fehlt') return seite(<NichtEingerichtet was="„Ich war dabei“" oben />)
  if (!p.r.zugang) return seite(<Hinweis oben>Zum Eintragen fehlt dir das Grundrecht. Die Leitung kann es in der Benutzerverwaltung geben.</Hinweis>)
  if (!einsatz) return seite(<Hinweis oben>{laedt ? 'Wird geladen …' : 'Diesen Einsatz gibt es nicht oder er liegt zu weit zurück.'}</Hinweis>)
  if (d.einstellungen.modus !== 'gruppenfuehrer') {
    return seite(laedt ? <Hinweis oben>Wird geladen …</Hinweis> : (
      <div className="bv-notiz" style={{ marginTop: 4 }}>
        <b>Jede Person trägt sich selbst ein</b>
        <p>In deiner Organisation trägt sich jede Einsatzkraft mit „Ich war dabei“ selbst ein. Die Leitung kann das in den Einstellungen der Einsätze ändern.</p>
      </div>
    ))
  }
  if (!fuehrer || !fuehrer.fahrzeug_id) {
    return seite(laedt ? <Hinweis oben>Wird geladen …</Hinweis> : (
      <>
        <div className="bv-notiz" style={{ marginTop: 4 }}>
          <b>Zuerst dich selbst eintragen</b>
          <p>Die Besatzung trägt ein, wer sich bei diesem Einsatz als Führer eines Fahrzeugs eingetragen hat: Funktion zum Beispiel Gruppenführer oder Fahrzeugführer, mit dem Fahrzeug.</p>
        </div>
        <div className="bv-flaeche" style={{ marginTop: 12 }}>
          <button type="button" className="bv-z akzent" onClick={() => oeffne('dabei', { id: einsatzId, funktion: 'gruppenfuehrer' })}><span className="bv-tx"><b>Ich war dabei</b><small>Als Führer eines Fahrzeugs</small></span></button>
        </div>
      </>
    ))
  }
  return <BesatzungForm key={`${einsatzId}:${fuehrer.fahrzeug_id}`} {...p} einsatz={einsatz} fuehrer={fuehrer as EdAnwesenheit} />
}

function BesatzungForm({ d, user, zurueck, einsatz, fuehrer }: EzProps & { einsatz: EdEinsatz; fuehrer: EdAnwesenheit }) {
  const uid = user?.id || ''
  const fzId = fuehrer.fahrzeug_id
  const fz = d.fahrzeugeAlle.find(x => x.id === fzId)
  const fzText = fz ? fahrzeugAnzeige(fz) : (fuehrer.fahrzeug_name || 'Fahrzeug')
  const probe = istProbe(d.einsatzRoh(einsatz.id))
  const leer = (): Form => ({ person: '', funktion: '', atemschutz: false, minuten: '', von: fuerEingabe(fuehrer.von || ''), bis: fuerEingabe(fuehrer.bis || '') })
  const [f, setF] = useState<Form>(leer)
  const [kennung, setKennung] = useState(() => newId())
  const [fehler, setFehler] = useState<{ feld: FormFeld; text: string } | null>(null)
  const [gesendet, setGesendet] = useState<Anfrage[] | null>(null)
  const [mitglieder, setMitglieder] = useState<Mitglied[]>([])
  const [liste, setListe] = useState<EdAnwesenheit[]>([])
  const [stand, setStand] = useState<'laedt' | 'ok' | 'fehlt' | 'fehler'>('laedt')
  const [nr, setNr] = useState(0)

  useEffect(() => { void d.mitgliederLaden().then(setMitglieder) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let aus = false
    besatzungVon(d.org, einsatz.id, uid)
      .then(l => { if (!aus) { setListe(l); setStand('ok') } })
      .catch(e => { if (!aus) setStand(nichtEingerichtet(e) ? 'fehlt' : 'fehler') })
    return () => { aus = true }
  }, [d.org, einsatz.id, uid, d.version, nr])

  const aufDiesem = useMemo(() => liste.filter(e => e.fahrzeug_id === fzId), [liste, fzId])
  const name = (id: string) => mitglieder.find(m => m.id === id)?.name || ''
  const wahl = mitglieder.filter(m => m.id !== uid)

  // Prüfen wie beim eigenen Eintrag (Funktion, Zeiten, 30 Tage, 24 Stunden, Überschneidung mit den Einträgen der Person
  // hier); die Person steht dafür an der eigenen Stelle, ob sie mitgenommen werden darf, prüft der Server
  const von = eingabeAlsPb(f.von)
  const bis = eingabeAlsPb(f.bis)
  const lesefehler = von === null ? 'Der Beginn ist kein gültiger Zeitpunkt.' : bis === null ? 'Das Ende ist kein gültiger Zeitpunkt.' : ''
  const eingabe = {
    id: kennung, einsatz_id: einsatz.id, user_id: uid, funktion: f.funktion, atemschutz: f.atemschutz, atemschutz_minuten: f.atemschutz ? f.minuten : 0,
    fahrzeug_id: fzId, ohne_fahrzeug: '', von: von || '', bis: bis || '', bemerkung: '',
  }
  const andere = liste.filter(e => e.user_id === f.person).map(e => ({ ...e, user_id: uid }))
  const pruefung = pruefeEintrag(eingabe, einsatz, Date.now(), { id: uid, fuehrung: false }, andere)
  // Nur innerhalb der eigenen Zeit auf diesem Fahrzeug (wie der Server)
  const fenster = fuehrerFenster(d.eigene.filter(e => e.einsatz_id === einsatz.id), fzId, uid)
  const ausserhalb = !istFehler(pruefung) && !imFuehrerFenster(fenster, pruefung.werte.von, pruefung.werte.bis)
  const zeitFehler = lesefehler || (f.von && f.bis && istFehler(pruefung) && feldVonGrund(pruefung.grund) === 'zeit' ? pruefung.fehler : '') || (f.von && f.bis && ausserhalb ? TEXT_BESATZUNG_ZEIT : '')
  const schonDa = !!f.person && aufDiesem.some(e => e.user_id === f.person && zustand(e) !== 'abgelehnt')
  const dauer = (() => { const v = zeitMs(von || ''), b = zeitMs(bis || ''); return v !== null && b !== null && b > v ? dauerText(b - v) : '' })()

  function setze(x: Partial<Form>) { setF(alt => ({ ...alt, ...x })); setFehler(null) }

  async function speichern() {
    if (d.busy) return
    let plan = gesendet
    if (!plan) {
      if (!f.person) { setFehler({ feld: 'person', text: 'Bitte eine Person wählen.' }); return }
      if (lesefehler) { setFehler({ feld: 'zeit', text: lesefehler }); return }
      if (istFehler(pruefung)) { setFehler({ feld: feldVonGrund(pruefung.grund), text: pruefung.fehler }); return }
      if (schonDa) { setFehler({ feld: 'person', text: 'Diese Person ist auf diesem Fahrzeug schon eingetragen. Ändern kann den Eintrag, wer Einsätze verwaltet.' }); return }
      if (ausserhalb) { setFehler({ feld: 'zeit', text: TEXT_BESATZUNG_ZEIT }); return }
      plan = planeBesatzung({ id: kennung, organization_id: d.org, einsatz_id: einsatz.id, werte: { ...pruefung.werte, user_id: f.person } })
    }
    const wer = name(f.person)
    const res = await d.ausfuehren(plan, `${wer || 'Person'} eingetragen und bestätigt.`)
    if (res === 'unklar') { setGesendet(plan); return }
    setGesendet(null)
    if (res === 'ok') {
      // Für die nächste Person: neue Kennung, Zeiten bleiben
      setKennung(newId())
      setF(alt => ({ ...leer(), von: alt.von, bis: alt.bis }))
      setNr(n => n + 1)
    }
  }

  const fe = (feld: FormFeld) => (fehler?.feld === feld ? fehler.text : undefined)
  return (
    <Seite titel="Besatzung eintragen" unter={fzText} zurueck={zurueck}
      leiste={<Leiste titel={f.person ? (name(f.person) || 'Person') : 'Person wählen'} unter={gesendet ? 'Erneut senden legt nichts doppelt an' : `${fzText}, gilt sofort als bestätigt`}
        knopf={gesendet ? 'Erneut senden' : 'Eintragen'} onClick={() => { void speichern() }} laeuft={d.busy} />}>
      {probe && <ProbeBand />}
      <div className="bv-notiz" style={{ marginTop: probe ? 0 : 4 }}>
        <b>{fzText}</b>
        <p>{kurzTitel({ nummer: einsatz.unit, stichwort: einsatz.keyword })}. Du führst dieses Fahrzeug ({funktionName(fuehrer.funktion)}{zustand(fuehrer) === 'offen' ? ', dein Eintrag ist noch offen' : ''}). Wen du einträgst, gilt sofort als bestätigt und ist als „vom Gruppenführer eingetragen“ vermerkt.</p>
      </div>

      <fieldset disabled={!!gesendet || d.busy} style={{ border: 0, padding: 0, margin: '16px 0 0', minWidth: 0 }}>
        <Feld label="Person" gruppe erst fehler={fe('person')}>
          <Auswahl value={f.person} onChange={v => setze({ person: v })} label="Person">
            <option value="">Bitte wählen</option>
            {wahl.map(m => <option key={m.id} value={m.id}>{m.name}{aufDiesem.some(e => e.user_id === m.id) ? ' (schon eingetragen)' : ''}</option>)}
          </Auswahl>
        </Feld>
        <Feld label="Funktion" gruppe fehler={fe('funktion')}>
          <Auswahl value={f.funktion} onChange={v => setze({ funktion: v })} label="Funktion">
            <option value="">Bitte wählen</option>
            {FUNKTIONEN.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Auswahl>
        </Feld>
        <div className="bv-feld">
          <div className="bv-flaeche">
            <SchalterZeile titel="Unter Atemschutz" unter="Als Atemschutzgeräteträger (Truppführer oder Truppmann)" an={f.atemschutz} onChange={an => setze({ atemschutz: an, minuten: an ? f.minuten : '' })} />
          </div>
        </div>
        {f.atemschutz && (
          <Feld label="Minuten unter Atemschutz" zusatz="optional" fehler={fe('atemschutz')}>
            <input className="bv-eingabe" type="number" inputMode="numeric" min={0} max={GRENZEN.ATEMSCHUTZ_MAX_MIN} step={1} value={f.minuten} onChange={e => setze({ minuten: e.target.value })} />
          </Feld>
        )}
        <div className="ez-zeiten">
          <Feld label="Von"><input className="bv-eingabe" type="datetime-local" value={f.von} onChange={e => setze({ von: e.target.value })} /></Feld>
          <Feld label="Bis" zusatz={dauer || undefined}><input className="bv-eingabe" type="datetime-local" value={f.bis} onChange={e => setze({ bis: e.target.value })} /></Feld>
        </div>
        {(zeitFehler || fe('zeit')) && <p className="bv-fehltext" role="alert">{zeitFehler || fe('zeit')}</p>}
        {fe('fahrzeug') && <p className="bv-fehltext" role="alert">{fe('fahrzeug')}</p>}
      </fieldset>
      <Hinweis>Die Zeiten sind mit deinen vorbelegt und liegen in deiner eigenen Zeit auf dem Fahrzeug. Wer später kam oder früher ging, bekommt eigene Zeiten; wer länger da war, den trägt die Führung ein.</Hinweis>

      <Abschnitt titel="Von dir eingetragen" rechts={aufDiesem.length || undefined} />
      {stand === 'laedt' ? <Hinweis>Wird geladen …</Hinweis>
        : stand === 'fehler' ? <KeineVerbindung nochmal={() => setNr(n => n + 1)} />
          : !aufDiesem.length ? <div className="bv-flaeche"><div className="ez-leer">Noch niemand von der Besatzung eingetragen.</div></div>
            : (
              <div className="bv-flaeche">
                {aufDiesem.map(e => (
                  <div key={e.id} className="bv-z">
                    <Strich status={zustand(e)} />
                    <span className="bv-tx">
                      <b>{e.user_name || name(e.user_id) || 'Unbekannt'}</b>
                      <small>{[funktionName(e.funktion || ''), e.atemschutz ? `Atemschutz${Number(e.atemschutz_minuten) ? ` ${e.atemschutz_minuten} Min.` : ''}` : ''].filter(Boolean).join(' · ')}</small>
                      <small className="ez-zeit">{zeitraumText(e.von, e.bis)}</small>
                    </span>
                    <EintragMarke e={e} />
                  </div>
                ))}
              </div>
            )}
      <Hinweis>Ändern oder ablehnen kann diese Einträge, wer Einsätze verwaltet. Die eigene Zeit trägst du unter „Ich war dabei“ ein.</Hinweis>
      <p style={{ marginTop: 10 }}><button type="button" className="bv-knopf" onClick={zurueck}>Fertig</button></p>
    </Seite>
  )
}
