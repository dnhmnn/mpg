// Mängel an Fahrzeugen: Liste nach Stand, ein Mangel (Verwaltung: in Arbeit, behoben, kein Mangel, Schwere, Notiz),
// Mangel melden (jede Einsatzkraft mit Zugang). Ein Mangel sperrt nichts: „nicht einsatzbereit“ ist nur ein Hinweis
// (Responda alarmiert nicht). Mängel werden nie gelöscht. Prüfungen über src/lib/einsatzdoku/maengel.ts.
import { useState } from 'react'
import { newId } from '../../lib/ids'
import { aenderungMangel, maengelSortiert, mangelErledigt, neuMangel, planeMangel, planeMangelBearbeiten } from '../../lib/einsatzdoku/maengel'
import { istFehler, LAENGEN, MANGEL_SCHWERE, MANGEL_STATUS, type EdMangel, type MangelSchwere, type MangelStatus } from '../../lib/einsatzdoku/typen'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import { fahrtTitel, kette, mangelKlasse, mangelStatusName, schwereName, zeitraumText, zeitText } from './rechnung'
import { MangelZeile, NichtEingerichtet, type FzProps } from './teile'

// ── Liste ────────────────────────────────────────────────────────────────────────────────────────

export function MaengelListe(p: FzProps & { fz: string }) {
  const { d, orgName, verwalten, oeffne, zurueck, fz: fzId } = p
  const [erledigtAuf, setErledigtAuf] = useState(false)
  const fz = fzId ? d.fahrzeugVon(fzId) : null
  const alle = maengelSortiert(d.maengel.filter(m => !fzId || m.fahrzeug_id === fzId)) as EdMangel[]
  const offen = alle.filter(m => !mangelErledigt(m.status))
  const erledigt = alle.filter(m => mangelErledigt(m.status))
  const kannMelden = d.fahrzeuge.length > 0 && d.maengelStand === 'ok' && (!fz || !fz.archiviert)
  return (
    <Seite titel="Mängel" unter={fz ? fz.name : orgName} zurueck={zurueck}
      rechts={kannMelden ? <button type="button" className="bv-rund hell" aria-label="Mangel melden" title="Mangel melden" onClick={() => oeffne('mangel-neu', fzId ? { fz: fzId } : {})}><Icon n="plus" /></button> : undefined}>
      {d.maengelStand === 'fehlt' ? <NichtEingerichtet was="Die Mängelliste" oben /> : d.maengelStand === 'laedt' ? <Hinweis oben>Wird geladen …</Hinweis> : <>
        <Abschnitt titel="Offen und in Arbeit" erst rechts={offen.length || 'keine'} />
        {offen.length ? <div className="bv-flaeche">{offen.map(m => <MangelZeile key={m.id} m={m} mitFahrzeug={!fzId} onClick={() => oeffne('mangel', { id: m.id })} />)}</div>
          : <div className="bv-notiz"><p>{fz ? `Für ${fz.name} ist kein Mangel offen.` : 'Kein Mangel offen.'}</p></div>}
        {erledigt.length > 0 && <>
          <button type="button" className="bv-aufklapp" aria-expanded={erledigtAuf} onClick={() => setErledigtAuf(!erledigtAuf)}><Icon n={erledigtAuf ? 'runter' : 'weiter'} className="bv-klein" />Erledigt ({erledigt.length})</button>
          {erledigtAuf && <div className="bv-flaeche">{erledigt.map(m => <MangelZeile key={m.id} m={m} mitFahrzeug={!fzId} onClick={() => oeffne('mangel', { id: m.id })} />)}</div>}
        </>}
        {kannMelden && (
          <div className="fz-knoepfe" style={{ marginTop: 16 }}>
            <button type="button" className="fz-neben" onClick={() => oeffne('mangel-neu', fzId ? { fz: fzId } : {})}><Icon n="plus" />Mangel melden</button>
          </div>
        )}
        <Hinweis>{verwalten ? 'Ein Mangel sperrt kein Fahrzeug. In Arbeit nehmen, als behoben oder kein Mangel abschließen; gelöscht wird nichts.' : 'Ein Mangel sperrt kein Fahrzeug. Bearbeitet werden Mängel von der Verwaltung der Fahrzeuge.'}</Hinweis>
      </>}
    </Seite>
  )
}

// ── Ein Mangel ───────────────────────────────────────────────────────────────────────────────────

export function MangelSeite(p: FzProps & { id: string }) {
  const { d, orgName, zurueck } = p
  const m = d.maengel.find(x => x.id === p.id)
  if (!m) {
    return (
      <Seite titel="Mangel" unter={orgName} zurueck={zurueck}>
        {d.maengelStand === 'fehlt' ? <NichtEingerichtet was="Die Mängelliste" oben /> : <Hinweis oben>{d.maengelStand === 'laedt' ? 'Wird geladen …' : d.maengelStand === 'fehler' ? 'Konnte nicht geladen werden. Bitte bei Verbindung erneut öffnen.' : 'Diesen Mangel gibt es nicht.'}</Hinweis>}
      </Seite>
    )
  }
  return <MangelInhalt key={`${m.id}:${m.status}:${m.schwere}:${m.notiz}`} {...p} m={m} />
}

function MangelInhalt(p: FzProps & { m: EdMangel }) {
  const { d, verwalten, wer, oeffne, zurueck, m } = p
  const [status, setStatus] = useState<MangelStatus>((MANGEL_STATUS.some(s => s.id === m.status) ? m.status : 'offen') as MangelStatus)
  const [schwere, setSchwere] = useState<MangelSchwere>((MANGEL_SCHWERE.some(s => s.id === m.schwere) ? m.schwere : 'gering') as MangelSchwere)
  const [notiz, setNotiz] = useState(m.notiz || '')
  const [gesendet, setGesendet] = useState<ReturnType<typeof planeMangelBearbeiten> | null>(null)
  const geaendert = status !== m.status || schwere !== m.schwere || notiz.trim() !== (m.notiz || '').trim()
  const fahrt = m.fahrt_id ? kette(d.fahrtenListe, m.fahrt_id)?.letzte ?? null : null
  const k = mangelKlasse(m)

  async function speichern() {
    let plan = gesendet
    if (!plan) {
      const x = aenderungMangel(m, { status, schwere, notiz }, { jetzt: Date.now(), wer })
      if (istFehler(x)) { d.melden(x.fehler, true); return }
      plan = planeMangelBearbeiten({ id: m.id, status, schwere, notiz })
    }
    const r = await d.ausfuehren(plan, mangelErledigt(status) && !mangelErledigt(m.status) ? 'Mangel abgeschlossen.' : 'Gespeichert.')
    if (r === 'ok') { setGesendet(null); zurueck() } else if (r === 'unklar') setGesendet(plan)
  }

  const verlauf = (m.verlauf || []).slice().reverse()
  return (
    <Seite titel={m.fahrzeug_name || 'Mangel'} unter={schwereName(m.schwere)} zurueck={zurueck}
      leiste={verwalten ? <Leiste titel={gesendet ? 'Nicht sicher gespeichert' : mangelStatusName(status)} unter={gesendet ? 'Erneut senden legt nichts doppelt an' : schwereName(schwere)}
        knopf={gesendet ? 'Erneut senden' : 'Speichern'} onClick={() => { void speichern() }} laeuft={d.busy} disabled={!geaendert && !gesendet} /> : undefined}>
      <div className="bv-notiz" style={{ marginTop: 4 }}>
        <b className={`fz-marke ${k === 'schwer' ? 'schwer' : m.status}`} style={{ fontSize: 12 }}>{mangelStatusName(m.status)}{m.erledigt_am ? ` am ${zeitText(m.erledigt_am)}` : ''}</b>
        <p>Gemeldet am {zeitText(m.created)}{m.gemeldet_von_name ? ` von ${m.gemeldet_von_name}` : ''}.{m.schwere === 'nicht_einsatzbereit' && !mangelErledigt(m.status) ? ' Nur ein Hinweis: Das Fahrzeug wird nicht gesperrt.' : ''}</p>
      </div>
      <Abschnitt titel="Beschreibung" />
      <div className="bv-flaeche"><p className="fz-text">{m.beschreibung}</p></div>
      {fahrt && <>
        <Abschnitt titel="Zur Fahrt" />
        <div className="bv-flaeche">
          <button type="button" className="bv-z" onClick={() => oeffne('fahrt', { id: fahrt.id })}>
            <span className="bv-tx"><b>{fahrtTitel(fahrt)}</b><small className="fz-zeit">{zeitraumText(fahrt.beginn, fahrt.ende)}</small></span>
            <Icon n="weiter" className="bv-pfeil" />
          </button>
        </div>
      </>}
      {verwalten ? (
        <fieldset disabled={!!gesendet || d.busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <Feld label="Stand" gruppe>
            <div className="bv-segmente fz-wahl" role="group" aria-label="Stand des Mangels">
              {MANGEL_STATUS.map(s => <button key={s.id} type="button" className="bv-seg" aria-pressed={status === s.id} onClick={() => setStatus(s.id)}>{s.name}</button>)}
            </div>
          </Feld>
          <Feld label="Schwere" gruppe hinweis={schwere !== m.schwere ? 'Die Änderung der Schwere steht im Verlauf.' : undefined}>
            <div className="bv-segmente fz-wahl" role="group" aria-label="Schwere des Mangels">
              {MANGEL_SCHWERE.map(s => <button key={s.id} type="button" className="bv-seg" aria-pressed={schwere === s.id} onClick={() => setSchwere(s.id)}>{s.name}</button>)}
            </div>
          </Feld>
          <Feld label="Notiz" zusatz="optional" hinweis="Etwa, was gemacht wurde. Keine Namen, keine Angaben zu Patienten.">
            <textarea className="bv-eingabe" rows={3} value={notiz} maxLength={LAENGEN.MANGEL_NOTIZ} onChange={e => setNotiz(e.target.value)} placeholder="z. B. Leuchtmittel getauscht, Werkstatttermin am Montag" />
          </Feld>
        </fieldset>
      ) : (m.notiz ? <>
        <Abschnitt titel="Notiz der Verwaltung" />
        <div className="bv-flaeche"><p className="fz-text">{m.notiz}</p></div>
      </> : null)}
      {verlauf.length > 0 && <>
        <Abschnitt titel="Verlauf" />
        <div className="bv-flaeche">
          {verlauf.map((v, i) => (
            <div key={i} className="bv-z" style={{ alignItems: 'flex-start' }}>
              <span className={`fz-strich ${mangelErledigt(v.status) ? 'erledigt' : 'offen'}`} aria-hidden="true" />
              <span className="bv-tx">
                <b>{mangelStatusName(v.status) || 'Geändert'}{v.schwere_vorher ? ` · Schwere ${schwereName(v.schwere_vorher)} → ${schwereName(v.schwere)}` : ''}</b>
                <small className="fz-zeit">{zeitText(v.am)}{v.wer_name ? ` · ${v.wer_name}` : ''}</small>
              </span>
            </div>
          ))}
        </div>
      </>}
      {!verwalten && <Hinweis>Bearbeitet werden Mängel von der Verwaltung der Fahrzeuge. Ein Mangel sperrt kein Fahrzeug.</Hinweis>}
      {gesendet && !d.busy && <Hinweis>Ob das gespeichert wurde, ist unklar. „Erneut senden“ schickt genau diesen Stand.</Hinweis>}
      {verwalten && <div className="fz-leiste-luft" />}
    </Seite>
  )
}

// ── Mangel melden ────────────────────────────────────────────────────────────────────────────────

export function MangelMelden(p: FzProps & { fz: string; fahrt: string }) {
  const { d, user, wer, orgName, zurueck, ersetze } = p
  const org = user?.organization_id || ''
  const [kennung] = useState(() => newId())
  const waehlbar = d.fahrzeuge.filter(f => !f.archiviert)
  const [fzId, setFzId] = useState(() => (p.fz && waehlbar.some(f => f.id === p.fz) ? p.fz : waehlbar.length === 1 ? waehlbar[0].id : ''))
  const [text, setText] = useState('')
  const [schwere, setSchwere] = useState<MangelSchwere | ''>('')
  const [fehler, setFehler] = useState('')
  const [gesendet, setGesendet] = useState<ReturnType<typeof planeMangel> | null>(null)
  const fahrt = p.fahrt ? kette(d.fahrtenListe, p.fahrt)?.letzte ?? null : null
  const fahrtId = fahrt && fahrt.fahrzeug_id === fzId ? fahrt.id : ''

  if (d.maengelStand === 'fehlt' || d.fahrzeugeStand === 'fehlt') return <Seite titel="Mangel melden" unter={orgName} zurueck={zurueck}><NichtEingerichtet was="Die Mängelliste" oben /></Seite>
  if (d.fahrzeugeStand === 'laedt') return <Seite titel="Mangel melden" unter={orgName} zurueck={zurueck}><Hinweis oben>Wird geladen …</Hinweis></Seite>
  if (!waehlbar.length) return <Seite titel="Mangel melden" unter={orgName} zurueck={zurueck}><Hinweis oben>Es gibt noch kein Fahrzeug.</Hinweis></Seite>

  async function melden() {
    if (!org) return
    let plan = gesendet
    if (!plan) {
      const x = neuMangel({ fahrt_id: fahrtId, beschreibung: text, schwere }, { fahrzeug: d.fahrzeugVon(fzId), fahrt: fahrtId ? fahrt : null, jetzt: Date.now(), wer })
      if (istFehler(x)) { setFehler(x.fehler); d.melden(x.fehler, true); return }
      plan = planeMangel({ id: kennung, organization_id: org, fahrzeug_id: fzId, fahrt_id: fahrtId, beschreibung: text, schwere: schwere as MangelSchwere })
    }
    const r = await d.ausfuehren(plan, 'Mangel gemeldet.')
    if (r === 'ok') ersetze('mangel', { id: kennung })
    else if (r === 'unklar') setGesendet(plan)
  }

  const fz = d.fahrzeugVon(fzId)
  return (
    <Seite titel="Mangel melden" unter={fz ? fz.name : orgName} zurueck={zurueck}
      leiste={<Leiste titel={gesendet ? 'Nicht sicher gespeichert' : fz ? fz.name : 'Fahrzeug wählen'} unter={gesendet ? 'Erneut senden legt nichts doppelt an' : schwere ? schwereName(schwere) : 'Schwere wählen'}
        knopf={gesendet ? 'Erneut senden' : 'Melden'} onClick={() => { void melden() }} laeuft={d.busy} disabled={!fzId} />}>
      <fieldset disabled={!!gesendet || d.busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Feld label="Fahrzeug" gruppe erst>
          <div className="bv-segmente fz-wahl" role="group" aria-label="Fahrzeug">
            {waehlbar.map(x => (
              <button key={x.id} type="button" className="bv-seg" aria-pressed={fzId === x.id} onClick={() => { setFzId(x.id); setFehler('') }}>
                {x.name}{x.funkrufname && <small>{x.funkrufname}</small>}
              </button>
            ))}
          </div>
        </Feld>
        {fahrtId && fahrt && <Hinweis>Zur Fahrt „{fahrtTitel(fahrt)}“, {zeitraumText(fahrt.beginn, fahrt.ende)}.</Hinweis>}
        <Feld label="Was ist nicht in Ordnung?" fehler={fehler || undefined} hinweis="Keine Namen, keine Angaben zu Patienten.">
          <textarea className="bv-eingabe" rows={4} value={text} maxLength={LAENGEN.MANGEL_MAX} onChange={e => { setText(e.target.value); setFehler('') }} placeholder="z. B. Blaulicht hinten links ohne Funktion" />
        </Feld>
        <Feld label="Wie schwer?" gruppe>
          <div className="bv-segmente fz-wahl" role="group" aria-label="Schwere des Mangels">
            {MANGEL_SCHWERE.map(s => <button key={s.id} type="button" className="bv-seg" aria-pressed={schwere === s.id} onClick={() => { setSchwere(s.id); setFehler('') }}>{s.name}</button>)}
          </div>
        </Feld>
      </fieldset>
      <Hinweis>Ein Mangel sperrt kein Fahrzeug. „Nicht einsatzbereit“ ist ein Hinweis an alle; bearbeitet wird er von der Verwaltung der Fahrzeuge.</Hinweis>
      {gesendet && !d.busy && <Hinweis>Ob das gespeichert wurde, ist unklar. „Erneut senden“ schickt genau diesen Stand und legt nichts doppelt an.</Hinweis>}
      <div className="fz-leiste-luft" />
    </Seite>
  )
}
