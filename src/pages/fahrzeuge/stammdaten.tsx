// Stammdaten eines Fahrzeugs anlegen und ändern (Recht „Fahrzeuge verwalten“, Leitung immer): Name (eindeutig unter den
// nicht archivierten), Funkrufname, Kennzeichen, Art, Standort, ohne Kilometer (Anhänger, Boot), Pumpe, Lager-Ort,
// Reihenfolge, Bemerkung. Archivieren auf der Seite des Fahrzeugs, gelöscht wird nie. Prüfung pruefeFahrzeug (wie im Hook).
import { useEffect, useState } from 'react'
import { newId } from '../../lib/ids'
import { planeFahrzeug, pruefeFahrzeug, type FahrzeugSetzen } from '../../lib/einsatzdoku/fahrzeuge'
import { FAHRZEUG_ARTEN, GRENZEN, istFehler, LAENGEN, type EdFahrzeug } from '../../lib/einsatzdoku/typen'
import { Auswahl, Feld, Hinweis, Leiste, Seite, SchalterZeile } from '../benutzer/bausteine'
import { fahrzeugArtName, vorgabenFuerArt } from './rechnung'
import { NichtEingerichtet, type FzProps } from './teile'

export function FahrzeugForm(p: FzProps & { id?: string }) {
  const { d, verwalten, orgName, zurueck, id } = p
  const titel = id ? 'Fahrzeug bearbeiten' : 'Fahrzeug anlegen'
  if (!verwalten) return <Seite titel={titel} unter={orgName} zurueck={zurueck}><Hinweis oben>Fahrzeuge richtet ein, wer „Fahrzeuge verwalten“ hat, sonst die Leitung.</Hinweis></Seite>
  if (d.fahrzeugeStand === 'fehlt') return <Seite titel={titel} unter={orgName} zurueck={zurueck}><NichtEingerichtet was="Die App Fahrzeuge" oben /></Seite>
  // Erst, wenn die Fahrzeuge geladen sind: sonst fiele ein gleicher Name nicht auf, und leere Felder überschrieben beim Speichern
  if (d.fahrzeugeStand !== 'ok') return <Seite titel={titel} unter={orgName} zurueck={zurueck}><Hinweis oben>{d.fahrzeugeStand === 'laedt' ? 'Wird geladen …' : 'Die Fahrzeuge konnten nicht geladen werden. Bitte bei Verbindung erneut öffnen.'}</Hinweis></Seite>
  const alt = id ? d.fahrzeugVon(id) : null
  if (id && !alt) return <Seite titel={titel} unter={orgName} zurueck={zurueck}><Hinweis oben>Dieses Fahrzeug gibt es nicht.</Hinweis></Seite>
  return <FahrzeugFormInhalt key={id || 'neu'} {...p} alt={alt} />
}

interface Werte { name: string; funkrufname: string; kennzeichen: string; art: string; standort: string; ohne_km: boolean; pumpe: boolean; lager_ort_id: string; reihenfolge: string; bemerkung: string }

function FahrzeugFormInhalt({ d, user, orgName, zurueck, ersetze, alt }: FzProps & { alt: EdFahrzeug | null }) {
  const org = user?.organization_id || ''
  const [kennung] = useState(() => newId())
  const [f, setF] = useState<Werte>(() => alt ? {
    name: alt.name || '', funkrufname: alt.funkrufname || '', kennzeichen: alt.kennzeichen || '', art: alt.art || '', standort: alt.standort || '',
    ohne_km: !!alt.ohne_km, pumpe: !!alt.pumpe, lager_ort_id: alt.lager_ort_id || '', reihenfolge: String(alt.reihenfolge || 0), bemerkung: alt.bemerkung || '',
  } : { name: '', funkrufname: '', kennzeichen: '', art: '', standort: '', ohne_km: false, pumpe: false, lager_ort_id: '', reihenfolge: String(d.fahrzeuge.length * 10), bemerkung: '' })
  /** Haken selbst gesetzt? Dann folgen sie nicht mehr der Art (nur beim Anlegen) */
  const [hakenBeruehrt, setHakenBeruehrt] = useState(!!alt)
  const [fehler, setFehler] = useState('')
  const [gesendet, setGesendet] = useState<ReturnType<typeof planeFahrzeug> | null>(null)
  const { lagerOrteLaden } = d
  useEffect(() => { void lagerOrteLaden() }, [lagerOrteLaden])
  const neu = !alt
  const lagerDa = !!d.lagerOrte
  const lagerWahl = d.lagerOrte ? Object.entries(d.lagerOrte).sort((a, b) => a[1].localeCompare(b[1], 'de')) : []
  const altOrtWeg = !!alt && !!alt.lager_ort_id && !!d.lagerOrte && !d.lagerOrte[alt.lager_ort_id]

  const setze = <K extends keyof Werte>(k: K, v: Werte[K]) => { setF(x => ({ ...x, [k]: v })); setFehler('') }
  function setzeArt(art: string) {
    setF(x => (neu && !hakenBeruehrt ? { ...x, art, ...vorgabenFuerArt(art) } : { ...x, art }))
    setFehler('')
  }

  async function speichern() {
    if (!org) return
    let plan = gesendet
    if (!plan) {
      // Lager-Orte nicht lesbar: das Feld bleibt, wie es ist (nicht mitsenden)
      const eingabe: Record<string, unknown> = { ...f }
      if (!lagerDa) delete eingabe.lager_ort_id
      const x = pruefeFahrzeug(eingabe, { alt, jetzt: Date.now(), andere: d.fahrzeugeAlle, lagerOrte: lagerDa ? d.lagerOrte : (alt ? { [alt.lager_ort_id || '']: alt.lager_ort_name || '' } : {}) })
      if (istFehler(x)) { setFehler(x.fehler); d.melden(x.fehler, true); return }
      const werte: Partial<FahrzeugSetzen> = { ...x.setzen }
      delete werte.archiviert
      if (!lagerDa) delete werte.lager_ort_id
      plan = planeFahrzeug({ id: alt ? alt.id : kennung, neu, organization_id: org, werte })
    }
    const r = await d.ausfuehren(plan, neu ? 'Fahrzeug angelegt.' : 'Gespeichert.')
    if (r === 'ok') { if (neu) ersetze('fahrzeug', { id: kennung }); else zurueck() }
    else if (r === 'unklar') setGesendet(plan)
  }

  return (
    <Seite titel={neu ? 'Fahrzeug anlegen' : 'Fahrzeug bearbeiten'} unter={neu ? orgName : alt!.name} zurueck={zurueck}
      leiste={<Leiste titel={gesendet ? 'Nicht sicher gespeichert' : f.name.trim() || (neu ? 'Neues Fahrzeug' : '')} unter={gesendet ? 'Erneut senden legt nichts doppelt an' : fahrzeugArtName(f.art) || 'Art wählen'}
        knopf={gesendet ? 'Erneut senden' : neu ? 'Anlegen' : 'Speichern'} onClick={() => { void speichern() }} laeuft={d.busy} disabled={!f.name.trim() || !f.art} />}>
      <fieldset disabled={!!gesendet || d.busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Feld label="Name" erst hinweis="Kurz, wie ihr es nennt. Je Organisation nur einmal.">
          <input className="bv-eingabe" value={f.name} maxLength={LAENGEN.FAHRZEUG_NAME} onChange={e => setze('name', e.target.value)} placeholder="z. B. HLF 20" />
        </Feld>
        <Feld label="Art">
          <Auswahl value={f.art} onChange={setzeArt} label="Art des Fahrzeugs">
            <option value="">Bitte wählen</option>
            {FAHRZEUG_ARTEN.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Auswahl>
        </Feld>
        <Feld label="Funkrufname" zusatz="optional">
          <input className="bv-eingabe" value={f.funkrufname} maxLength={LAENGEN.FUNKRUFNAME} onChange={e => setze('funkrufname', e.target.value)} placeholder="z. B. Florian Musterstadt 40/1" />
        </Feld>
        <div className="fz-paar">
          <Feld label="Kennzeichen" zusatz="optional">
            <input className="bv-eingabe" value={f.kennzeichen} maxLength={LAENGEN.KENNZEICHEN} autoCapitalize="characters" onChange={e => setze('kennzeichen', e.target.value)} placeholder="z. B. MU-F 401" />
          </Feld>
          <Feld label="Reihenfolge" zusatz={`0 bis ${GRENZEN.REIHENFOLGE_MAX}`}>
            <input className="bv-eingabe" inputMode="numeric" value={f.reihenfolge} onChange={e => setze('reihenfolge', e.target.value)} />
          </Feld>
        </div>
        <Feld label="Standort" zusatz="optional">
          <input className="bv-eingabe" value={f.standort} maxLength={LAENGEN.STANDORT} onChange={e => setze('standort', e.target.value)} placeholder="z. B. Gerätehaus Mitte" />
        </Feld>
        <div className="bv-flaeche" style={{ marginTop: 16 }}>
          <SchalterZeile titel="Ohne Kilometerstand" unter="Etwa Anhänger oder Boot: Fahrten ohne km" an={f.ohne_km} onChange={an => { setze('ohne_km', an); setHakenBeruehrt(true) }} />
          <SchalterZeile titel="Pumpe" unter="Pumpenlaufzeit im Fahrtenbuch abfragen" an={f.pumpe} onChange={an => { setze('pumpe', an); setHakenBeruehrt(true) }} />
        </div>
        {lagerDa && (
          <Feld label="Lager-Ort" zusatz="optional" hinweis={altOrtWeg ? 'Der bisherige Lager-Ort ist archiviert oder nicht mehr da; er bleibt, bis du einen anderen wählst.' : 'Wo das Material dieses Fahrzeugs im Lager geführt wird.'}>
            <Auswahl value={f.lager_ort_id} onChange={v => setze('lager_ort_id', v)} label="Lager-Ort">
              <option value="">Keiner</option>
              {altOrtWeg && alt && <option value={alt.lager_ort_id}>{alt.lager_ort_name || 'Bisheriger Ort'}</option>}
              {lagerWahl.map(([oid, name]) => <option key={oid} value={oid}>{name}</option>)}
            </Auswahl>
          </Feld>
        )}
        <Feld label="Bemerkung" zusatz="optional" hinweis="Keine Namen, keine Angaben zu Patienten.">
          <textarea className="bv-eingabe" rows={2} value={f.bemerkung} maxLength={LAENGEN.FAHRZEUG_BEMERKUNG} onChange={e => setze('bemerkung', e.target.value)} />
        </Feld>
      </fieldset>
      {fehler && <div className="fz-fehler-kasten" role="alert">{fehler}</div>}
      {gesendet && !d.busy && <Hinweis>Ob das gespeichert wurde, ist unklar. „Erneut senden“ schickt genau diesen Stand und legt nichts doppelt an.</Hinweis>}
      <Hinweis>Archivieren statt löschen: auf der Seite des Fahrzeugs. Fahrten, Einsatzzeiten und Mängel bleiben erhalten.</Hinweis>
      <div className="fz-leiste-luft" />
    </Seite>
  )
}
