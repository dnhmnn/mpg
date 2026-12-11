// Einstellungen der Einsätze (?seite=einstellungen), nur Leitung (role admin) und Supervisor (Owner, 10.12.2026):
// - Wer trägt die Anwesenheit ein: jede Person selbst oder der Gruppenführer die Besatzung seines Fahrzeugs.
// - Standortprüfung beim eigenen Eintrag: Standorte mit Name, Breite, Länge und Radius, „Aktuellen Standort
//   übernehmen“, oder aus. Ehrlich: Das Telefon meldet seinen Standort selbst, eine Hürde, kein Beweis.
// - FE2-Anbindung (Fe2Anbindung, auch auf der Seite Probealarm des Supervisors): Schlüssel erzeugen, erneuern,
//   abschalten; Adresse mit Platzhaltern zum Kopieren, kurze Anleitung, letzte Meldung (Zeit, Ergebnis, ohne Inhalte).
// Gespeichert wird über die Route des Servers (daten.ts, ED_API); der Server prüft Recht und Grenzen.
import React, { useEffect, useState } from 'react'
import { pb } from '../../lib/pocketbase'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, SchalterZeile, Seite } from '../benutzer/bausteine'
import {
  einstellungenLaden, einstellungenSpeichern, fe2SchluesselSetzen, geraeteStandort, ablehnungText,
} from './daten'
import {
  darfEinstellen, fe2ErgebnisText, fe2Url, FE2_PARAMETER, geoFehlerText, geoFormAus, GENAUIGKEIT_UEBERNEHMEN_M, GEO, MODI, standortePruefen,
  type AnwModus, type EdEinstellungen, type Fe2Stand, type GeoFeld, type GeoForm,
} from './einstellung'
import { zeitpunktText } from './rechnung'
import type { EzProps } from './teile'

export function EinstellungenSeite(p: EzProps) {
  const { user, orgName, zurueck } = p
  const [stand, setStand] = useState<'laedt' | 'ok' | 'fehlt' | 'fehler'>('laedt')
  const [werte, setWerte] = useState<EdEinstellungen | null>(null)
  const [nr, setNr] = useState(0)
  useEffect(() => {
    let aus = false
    setStand('laedt')
    void einstellungenLaden().then(r => {
      if (aus) return
      if (r.stand === 'ok') { setWerte(r.e); setStand('ok') } else setStand(r.stand)
    })
    return () => { aus = true }
  }, [nr])

  if (!darfEinstellen(user)) {
    return <Seite titel="Einstellungen" unter={orgName} zurueck={zurueck}><Hinweis oben>Die Einstellungen der Einsätze ändert die Leitung.</Hinweis></Seite>
  }
  if (stand !== 'ok' || !werte) {
    return (
      <Seite titel="Einstellungen" unter={orgName} zurueck={zurueck}>
        {stand === 'laedt' ? <Hinweis oben>Wird geladen …</Hinweis>
          : stand === 'fehlt' ? <div className="bv-notiz" style={{ marginTop: 4 }}><b>Noch nicht eingerichtet</b><p>Die Einstellungen werden am Server gerade eingerichtet. Sobald sie bereit sind, erscheinen sie hier von selbst.</p></div>
            : <div className="bv-notiz"><b>Keine Verbindung</b><p>Die Einstellungen konnten nicht geladen werden.</p><p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => setNr(n => n + 1)}>Erneut laden</button></p></div>}
      </Seite>
    )
  }
  return <EinstellungenForm key={nr} {...p} werte={werte} neu={(e) => { setWerte(e); p.d.setEinstellungen(e) }} />
}

function EinstellungenForm({ d, orgName, zurueck, werte, neu }: EzProps & { werte: EdEinstellungen; neu: (e: EdEinstellungen) => void }) {
  const [modus, setModus] = useState<AnwModus>(werte.modus)
  const [geoAn, setGeoAn] = useState(werte.geofence.an)
  const [orte, setOrte] = useState<GeoForm[]>(() => werte.geofence.standorte.map(geoFormAus))
  const [fehler, setFehler] = useState<{ index: number; feld: GeoFeld; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [ortung, setOrtung] = useState<{ index: number; text: string; fehler?: boolean } | null>(null)
  const ohneKoordinaten = werte.geofence.standorte.length > 0 && !werte.mitKoordinaten

  const setzeOrt = (i: number, feld: keyof GeoForm, wert: string) => {
    setOrte(l => l.map((o, j) => (j === i ? { ...o, [feld]: wert } : o)))
    setFehler(null)
  }
  function dazu() {
    if (orte.length >= GEO.STANDORTE_MAX) return
    setOrte(l => [...l, { name: l.length ? '' : 'Gerätehaus', radius: String(GEO.RADIUS_VORGABE), lat: '', lng: '' }])
    setFehler(null)
  }
  function weg(i: number) {
    setOrte(l => l.filter((_, j) => j !== i))
    setFehler(null)
    setOrtung(null)
  }
  async function hier(i: number) {
    setOrtung({ index: i, text: 'Standort wird bestimmt …' })
    const r = await geraeteStandort()
    if ('fehler' in r) { setOrtung({ index: i, text: geoFehlerText(r.fehler), fehler: true }); return }
    if (r.pos.genauigkeit > GENAUIGKEIT_UEBERNEHMEN_M) { setOrtung({ index: i, text: geoFehlerText('ungenau'), fehler: true }); return }
    setOrte(l => l.map((o, j) => (j === i ? { ...o, lat: String(Math.round(r.pos.lat * 1e6) / 1e6), lng: String(Math.round(r.pos.lng * 1e6) / 1e6) } : o)))
    setOrtung({ index: i, text: `Übernommen, auf etwa ${r.pos.genauigkeit} m genau.` })
    setFehler(null)
  }

  async function speichern() {
    if (laeuft) return
    const g = standortePruefen(geoAn, orte)
    if ('fehler' in g) {
      setFehler({ index: g.index, feld: g.feld, text: g.fehler })
      d.melden(g.fehler, true)
      return
    }
    setLaeuft(true)
    try {
      const e = await einstellungenSpeichern({ modus, geofence: { an: geoAn && g.standorte.length > 0, standorte: g.standorte } })
      neu({ ...e, fe2: e.fe2 || werte.fe2 })
      d.melden('Einstellungen gespeichert.')
      zurueck()
    } catch (e) {
      d.melden(ablehnungText(e), true)
    } finally { setLaeuft(false) }
  }

  const fe = (i: number, feld: GeoFeld) => (fehler && fehler.index === i && fehler.feld === feld ? fehler.text : undefined)
  return (
    <Seite titel="Einstellungen" unter={orgName} zurueck={zurueck}
      leiste={<Leiste titel="Einsätze" unter={`${MODI.find(m => m.id === modus)?.name}${geoAn ? ', mit Standortprüfung' : ''}`} knopf="Speichern" onClick={() => { void speichern() }} laeuft={laeuft} />}>
      <Abschnitt titel="Wer trägt die Anwesenheit ein" erst />
      <div className="bv-flaeche" role="radiogroup" aria-label="Wer trägt die Anwesenheit ein">
        {MODI.map(m => (
          <button key={m.id} type="button" className="bv-z bv-wahl" role="radio" aria-checked={modus === m.id} onClick={() => setModus(m.id)}>
            <span className="bv-radio" aria-hidden="true" />
            <span className="bv-tx"><b>{m.name}</b><small>{m.text}</small></span>
          </button>
        ))}
      </div>
      <Hinweis>In beiden Fällen korrigiert, wer Einsätze verwaltet, jeden Eintrag. Wer ein Fahrzeug führt, trägt sich zuerst selbst ein (Funktion zum Beispiel Gruppenführer oder Fahrzeugführer, mit dem Fahrzeug).</Hinweis>

      <Abschnitt titel="Standortprüfung" />
      <div className="bv-flaeche">
        <SchalterZeile titel="Nur in der Nähe eintragen" unter="Gilt für den eigenen Eintrag „Ich war dabei“: Das Telefon schickt seinen Standort mit, der Server prüft die Entfernung." an={geoAn}
          onChange={an => { setGeoAn(an); setFehler(null); if (an && !orte.length) dazu() }} />
      </div>
      {ohneKoordinaten && <Hinweis>Die Koordinaten der Standorte kamen nicht mit. Bitte neu laden, bevor du speicherst.</Hinweis>}
      {geoAn && (
        <>
          {orte.map((o, i) => (
            <div key={i} className="bv-flaeche ez-standort">
              <div className="ez-standort-kopf">
                <b>{o.name.trim() || `Standort ${i + 1}`}</b>
                <button type="button" className="ez-weg" aria-label={`${o.name.trim() || `Standort ${i + 1}`} entfernen`} onClick={() => weg(i)}><Icon n="kreuz" /></button>
              </div>
              <div className="ez-standort-felder">
                <Feld label="Name" erst fehler={fe(i, 'name')}>
                  <input className="bv-eingabe" value={o.name} maxLength={GEO.NAME_MAX} onChange={e => setzeOrt(i, 'name', e.target.value)} placeholder="z. B. Gerätehaus" />
                </Feld>
                <div className="ez-zwei">
                  <Feld label="Breite" fehler={fe(i, 'lat')}>
                    <input className="bv-eingabe" inputMode="decimal" autoComplete="off" value={o.lat} onChange={e => setzeOrt(i, 'lat', e.target.value)} placeholder="49,3762" />
                  </Feld>
                  <Feld label="Länge" fehler={fe(i, 'lng')}>
                    <input className="bv-eingabe" inputMode="decimal" autoComplete="off" value={o.lng} onChange={e => setzeOrt(i, 'lng', e.target.value)} placeholder="10,1784" />
                  </Feld>
                </div>
                <Feld label="Radius" zusatz="Meter" fehler={fe(i, 'radius')} hinweis={`${GEO.RADIUS_MIN} bis ${GEO.RADIUS_MAX} m. Die Ungenauigkeit des Telefons rechnet der Server dazu.`}>
                  <input className="bv-eingabe" inputMode="numeric" autoComplete="off" value={o.radius} onChange={e => setzeOrt(i, 'radius', e.target.value)} />
                </Feld>
                <div className="ez-knoepfe">
                  <button type="button" className="bv-knopf" disabled={ortung?.index === i && ortung.text.endsWith('…')} onClick={() => { void hier(i) }}>Aktuellen Standort übernehmen</button>
                </div>
                {ortung && ortung.index === i && <p className={ortung.fehler ? 'bv-fehltext' : 'bv-hinweis'} role={ortung.fehler ? 'alert' : 'status'}>{ortung.text}</p>}
              </div>
            </div>
          ))}
          {fehler && fehler.feld === 'liste' && <p className="bv-fehltext" role="alert">{fehler.text}</p>}
          {orte.length < GEO.STANDORTE_MAX && (
            <div className="bv-flaeche" style={{ marginTop: 12 }}>
              <button type="button" className="bv-z neu" onClick={dazu}><Icon n="plus" /><span className="bv-tx"><b>Standort hinzufügen</b><small>Etwa eine zweite Wache</small></span></button>
            </div>
          )}
        </>
      )}
      <Hinweis>Das Telefon meldet seinen Standort selbst. Das ist eine Hürde, kein Beweis: Wer es darauf anlegt, kann ihn fälschen. Gespeichert wird nur, dass jemand im Bereich war, und der Name des Standorts, nie die Position. Mitglieder sehen die Namen und Radien, nicht die Koordinaten.</Hinweis>

      <Abschnitt titel="FE2-Anbindung" />
      <Fe2Anbindung stand={werte.fe2} melden={d.melden} neu={fe2 => neu({ ...werte, fe2 })} />
    </Seite>
  )
}

// ── FE2-Anbindung (auch auf der Seite Probealarm) ────────────────────────────────────────────────

async function kopieren(text: string, melden: (t: string, f?: boolean) => void) {
  try { await navigator.clipboard.writeText(text); melden('Adresse kopiert.') } catch { melden('Kopieren ging nicht. Bitte die Adresse markieren und kopieren.', true) }
}

/**
 * Schlüssel erzeugen, erneuern, abschalten; die Adresse mit Platzhaltern zum Kopieren (mit Schlüssel nur direkt nach dem
 * Erzeugen: Er steht am Server nur als Prüfsumme), Anleitung für den FE2-Admin, letzte Meldung ohne Inhalte.
 * orgId: nur der Supervisor für eine andere Organisation.
 */
export function Fe2Anbindung({ stand, orgId, melden, neu }: {
  stand: Fe2Stand | null; orgId?: string; melden: (t: string, fehler?: boolean) => void; neu?: (s: Fe2Stand) => void
}) {
  const [schluessel, setSchluessel] = useState('')
  const [an, setAn] = useState(!!stand?.an)
  const [laeuft, setLaeuft] = useState(false)
  // Ein frisch erzeugter Schlüssel bleibt stehen, bis die Organisation wechselt oder die Seite geht
  useEffect(() => { setSchluessel('') }, [orgId])
  useEffect(() => { setAn(!!stand?.an) }, [stand?.an])
  const url = fe2Url(pb.baseURL || 'https://api.responda.systems', schluessel)

  async function setzen(aktion: 'erzeugen' | 'aus') {
    if (laeuft) return
    if (aktion === 'erzeugen' && an && !confirm('Neuen Schlüssel erzeugen? Die bisherige Adresse in FE2 gilt dann nicht mehr und muss dort ersetzt werden.')) return
    if (aktion === 'aus' && !confirm('Den FE2-Eingang abschalten? Meldungen von FE2 werden dann abgelehnt, bis ein neuer Schlüssel erzeugt ist.')) return
    setLaeuft(true)
    try {
      const r = await fe2SchluesselSetzen(aktion, orgId)
      setAn(r.an)
      setSchluessel(r.schluessel)
      if (aktion === 'erzeugen' && !r.schluessel) melden('Der Server hat keinen Schlüssel geschickt. Bitte erneut versuchen.', true)
      else melden(aktion === 'erzeugen' ? 'Schlüssel erzeugt. Die Adresse jetzt in FE2 eintragen.' : 'FE2-Eingang abgeschaltet.')
      neu?.({ an: r.an, letzteAm: stand?.letzteAm || '', letzteErgebnis: stand?.letzteErgebnis || '' })
    } catch (e) {
      const s = (e as { status?: number } | null)?.status
      melden(s === 404 ? 'Der FE2-Eingang ist am Server noch nicht eingerichtet.' : ablehnungText(e), true)
    } finally { setLaeuft(false) }
  }

  return (
    <>
      <div className="bv-notiz">
        <b>{an ? 'Eingang eingeschaltet' : 'Eingang aus'}</b>
        <p>{stand?.letzteAm ? `Letzte Meldung von FE2: ${zeitpunktText(stand.letzteAm)} Uhr, ${fe2ErgebnisText(stand.letzteErgebnis)}.` : 'Noch keine Meldung von FE2.'}</p>
        {stand?.letzteAm && /^(bremse|fehler|nicht_eingerichtet)$/.test(stand.letzteErgebnis || '') && (
          <p className="bv-fehltext" role="alert">Die letzte Meldung wurde nicht übernommen. Fehlt ein Einsatz, bitte unter „Alarm einfügen“ von Hand nachtragen.</p>
        )}
        <div className="ez-knoepfe">
          <button type="button" className="bv-knopf" disabled={laeuft} onClick={() => { void setzen('erzeugen') }}>{an ? 'Schlüssel erneuern' : 'Schlüssel erzeugen'}</button>
          {an && <button type="button" className="bv-knopf" disabled={laeuft} onClick={() => { void setzen('aus') }}>Abschalten</button>}
        </div>
      </div>
      <div className="bv-flaeche ez-url" style={{ marginTop: 12 }}>
        <code>{url}</code>
        <div className="ez-knoepfe" style={{ padding: '0 14px 14px' }}>
          <button type="button" className="bv-knopf" onClick={() => { void kopieren(url, melden) }}>Adresse kopieren</button>
        </div>
      </div>
      {schluessel
        ? <Hinweis>Der Schlüssel steht nur jetzt in der Adresse. Responda speichert ihn nur als Prüfsumme und kann ihn nicht wieder anzeigen; geht er verloren, einen neuen erzeugen.</Hinweis>
        : <Hinweis>Statt SCHLÜSSEL gehört der Schlüssel in die Adresse. Er erscheint nur direkt nach dem Erzeugen.</Hinweis>}
      <div className="bv-notiz ez-anleitung" style={{ marginTop: 12 }}>
        <b>So trägt der FE2-Admin es ein</b>
        <ol>
          <li>In FE2 bei der Einheit, die eure Alarme bekommt, das Plugin „URL öffnen“ hinzufügen.</li>
          <li>Die Adresse oben mit dem Schlüssel einfügen, Methode GET. FE2 setzt die Platzhalter beim Alarm ein.</li>
          <li>Keine Adresse des Einsatzorts in die Adresse schreiben: Sie landete in Protokollen. Responda braucht sie nicht.</li>
          <li>In Responda bei den Fahrzeugen die Funkrufnamen so eintragen, wie FE2 sie meldet, etwa „Florian Musterstadt 40/1“.</li>
        </ol>
        <dl className="ez-angabe ez-parameter">
          {FE2_PARAMETER.map(x => <React.Fragment key={x.name}><dt>{x.name}</dt><dd><code>{x.platzhalter}</code> {x.text}</dd></React.Fragment>)}
        </dl>
      </div>
      <Hinweis>Responda alarmiert nicht: Der Eingang legt nur den Einsatz an (gleiche Nummer, gleicher Einsatz; Fahrzeuge kommen dazu). Niemand wird benachrichtigt.</Hinweis>
    </>
  )
}
