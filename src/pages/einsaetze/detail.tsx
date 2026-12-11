// Ein Einsatz für die Führung (?seite=einsatz&id=…&teil=…), Reiter im Kopf (Wechsel mit replace, damit Zurück zur
// Liste führt): Überblick (Status, Alarm und Ende, Organisationen, Protokolle, Produktausgaben, CIRS, Löschen),
// Anwesenheit (Stärke, Einträge je Fahrzeug, bestätigen, „Laut Protokoll dabei“), Fahrzeuge (Fahrten des
// Einsatzes) und Bericht (Einsatzort, Zeiten, Lage, Maßnahmen, Karte auf Tippen).
// Owner 22.11.2026 (Einsätze) und 05.12.2026 (Einsatzdokumentation). Owner 10.12.2026: Herkunft FE2 und Probe im
// Kopf, Fahrzeuge am Einsatz mit Funkrufnamen, automatische Einsatzfahrten als Entwurf, „Besatzung eintragen“ im
// Gruppenführer-Modus, Probealarm löschen (Leitung, Supervisor) samt Einträgen und automatischen Fahrten.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { appFrei } from '../../lib/freigabe'
import { pb } from '../../lib/pocketbase'
import { pbOptionen } from '../../lib/mpg/schreiben'
import { planePruefung, staerke, vorschlaege, zustand } from '../../lib/einsatzdoku/anwesenheit'
import { tausender } from '../../lib/einsatzdoku/text'
import type { EdAnwesenheit } from '../../lib/einsatzdoku/typen'
import type { WirksameFahrt } from '../../lib/einsatzdoku/kilometer'
import { funktionName } from '../../lib/einsatzdoku/anwesenheit'
import { Abschnitt, Auswahl, Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { besatzungLesen, POSTEN } from '../public/doku/besatzung'
import type { Werte } from '../public/doku/DokuFeld'
import {
  ROLLEN_IM_EINSATZ, STATUS_TEXT, darfCirs, darfPatientennamen, datumText, loesen, organisationDazu, organisationVorschlaege, organisationWeg,
  organisationenLesen, titel, verknuepfen, verknuepfungenLesen, zugeordnet, type Einsatz, type EinsatzStatus, type VerknuepfungArt,
} from './logik'
import { eintraegeDesEinsatzes, fahrtenZum, nichtEingerichtet, type Mitglied, type Stand } from './daten'
import {
  darfProbeLoeschen, einsatzFahrzeuge, fahrzeugAnzeige, fuehrerEintrag, herkunftMarke, istProbe, jeFahrzeug, loeschenPruefen, zeitpunktText, zeitraumText,
} from './rechnung'
import { istEntwurf } from '../fahrzeuge/rechnung'
import { BerichtTeil } from './bericht'
import { EintragMarke, FahrzeugeAmEinsatz, KeineVerbindung, NichtEingerichtet, ProbeBand, Strich, type EzProps } from './teile'

interface EinsatzPerson { id: string; einsatz_id: string; user_id: string; rolle?: string; expand?: { user_id?: { id: string; name: string } } }
interface Dok { id: string; title?: string; status: string; payload?: unknown; created: string }
interface Cirs { id: string; title?: string; status?: string; created: string; einsatz_id?: string }

export type Teil = 'ueberblick' | 'anwesenheit' | 'fahrzeuge' | 'bericht'
export const TEILE: { id: Teil; name: string }[] = [
  { id: 'ueberblick', name: 'Überblick' },
  { id: 'anwesenheit', name: 'Anwesenheit' },
  { id: 'fahrzeuge', name: 'Fahrzeuge' },
  { id: 'bericht', name: 'Bericht' },
]

function payload(x: unknown): Record<string, unknown> {
  if (x && typeof x === 'object') return x as Record<string, unknown>
  if (typeof x === 'string') { try { const v = JSON.parse(x); return v && typeof v === 'object' ? v : {} } catch { return {} } }
  return {}
}
const tag = (s: string) => new Date(s.replace(' ', 'T')).toLocaleDateString('de-DE')

export function Detail(p: EzProps & { einsatz: Einsatz; teil: Teil; geloescht: () => void }) {
  const { d, user, orgName, einsatz, teil, zurueck, oeffne, ersetze } = p
  const org = user?.organization_id || ''
  const cirsSicht = darfCirs(user)

  // Daten des Einsatzes (für Überblick und Anwesenheit)
  const [personen, setPersonen] = useState<EinsatzPerson[]>([])
  const [protokolle, setProtokolle] = useState<Dok[]>([])
  const [ausgaben, setAusgaben] = useState<Dok[]>([])
  const [cirs, setCirs] = useState<Cirs[]>([])
  const [cirsFrei, setCirsFrei] = useState<Cirs[]>([])
  const [eintraege, setEintraege] = useState<EdAnwesenheit[]>([])
  const [anwStand, setAnwStand] = useState<Stand>('laedt')

  const ladeDetails = useCallback(async () => {
    const r = await Promise.allSettled([
      pb.collection('einsatz_personen').getFullList<EinsatzPerson>({ filter: pb.filter('einsatz_id = {:id}', { id: einsatz.id }), expand: 'user_id', fields: 'id,einsatz_id,user_id,rolle,expand.user_id.id,expand.user_id.name', requestKey: null }),
      pb.collection('patients').getFullList<Dok>({ filter: pb.filter('organization_id = {:o}', { o: org }), sort: '-created', requestKey: null }),
      pb.collection('product_outputs').getFullList<Dok>({ filter: pb.filter('organization_id = {:o}', { o: org }), sort: '-created', requestKey: null }),
      cirsSicht ? pb.collection('cirs_reports').getFullList<Cirs>({ filter: pb.filter('organization_id = {:o}', { o: org }), sort: '-created', fields: 'id,title,status,created,einsatz_id', requestKey: null }) : Promise.resolve([] as Cirs[]),
    ])
    if (r[0].status === 'fulfilled') setPersonen(r[0].value)
    if (r[1].status === 'fulfilled') setProtokolle(r[1].value)
    if (r[2].status === 'fulfilled') setAusgaben(r[2].value)
    if (r[3].status === 'fulfilled') {
      setCirs(r[3].value.filter((c) => c.einsatz_id === einsatz.id))
      setCirsFrei(r[3].value.filter((c) => !c.einsatz_id).slice(0, 30))
    }
  }, [einsatz.id, org, cirsSicht])
  useEffect(() => { void ladeDetails() }, [ladeDetails])

  const ladeEintraege = useCallback(async () => {
    try {
      setEintraege(await eintraegeDesEinsatzes(org, einsatz.id))
      setAnwStand('ok')
    } catch (e) { setAnwStand(nichtEingerichtet(e) ? 'fehlt' : 'fehler') }
  }, [org, einsatz.id])
  useEffect(() => { void ladeEintraege() }, [ladeEintraege, d.version])

  const offen = eintraege.filter(e => zustand(e) === 'offen').length
  const marke = herkunftMarke(einsatz as unknown as Record<string, unknown>)
  const reiter = (
    <>
      <div className="ez-kopfzeile">
        {marke && <span className={`ez-pille${marke === 'Probe' ? ' probe' : ''}`}>{marke === 'FE2' ? 'Aus FE2' : 'Probe'}</span>}
        <span className="ez-pille">{STATUS_TEXT[einsatz.status] || einsatz.status}</span>
        {datumText(einsatz.alarm_am || einsatz.datum, !!einsatz.alarm_am) && <span className="ez-pille">{datumText(einsatz.alarm_am || einsatz.datum, !!einsatz.alarm_am)}</span>}
        {zeitpunktText(einsatz.ende_am) && <span className="ez-pille">Ende {zeitpunktText(einsatz.ende_am)}</span>}
      </div>
      <nav className="bv-reiter" role="tablist" aria-label="Einsatz">
        {TEILE.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={teil === t.id} onClick={() => ersetze('einsatz', { id: einsatz.id, ...(t.id !== 'ueberblick' ? { teil: t.id } : {}) })}>
            {t.name}{t.id === 'anwesenheit' && offen > 0 ? <em>{offen}</em> : null}
          </button>
        ))}
      </nav>
    </>
  )

  return (
    <Seite titel={titel(einsatz)} unter={[einsatz.keyword && einsatz.unit ? `Nr. ${einsatz.unit}` : '', orgName].filter(Boolean).join(' · ')} zurueck={zurueck} zurueckLabel="Zurück zu den Einsätzen"
      rechts={<button type="button" className="bv-rund" aria-label="Einsatz bearbeiten" title="Bearbeiten" onClick={() => oeffne('bearbeiten', { id: einsatz.id })}><svg className="bv-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg></button>}
      reiter={reiter}>
      {marke === 'Probe' && <ProbeBand text="Probealarm: zählt in keiner Stunden-Übersicht, Bescheinigung oder Statistik. Leitung und Supervisor löschen ihn samt Einträgen und automatischen Fahrten." />}
      {teil === 'ueberblick' && <Ueberblick {...p} protokolle={protokolle} ausgaben={ausgaben} cirs={cirs} cirsFrei={cirsFrei} ladeDetails={ladeDetails} anwesenheit={anwStand === 'ok' ? eintraege.length : 0} />}
      {teil === 'anwesenheit' && <AnwesenheitTeil {...p} eintraege={eintraege} stand={anwStand} neu={ladeEintraege} personen={personen} protokolle={protokolle} ladeDetails={ladeDetails} />}
      {teil === 'fahrzeuge' && <FahrzeugeTeil {...p} eintraege={anwStand === 'ok' ? eintraege : []} />}
      {teil === 'bericht' && <BerichtTeil {...p} einsatz={einsatz} />}
    </Seite>
  )
}

// ── Überblick ────────────────────────────────────────────────────────────────

function Ueberblick({ d, user, einsatz, geloescht, protokolle, ausgaben, cirs, cirsFrei, ladeDetails, anwesenheit }: EzProps & {
  einsatz: Einsatz; geloescht: () => void; protokolle: Dok[]; ausgaben: Dok[]; cirs: Cirs[]; cirsFrei: Cirs[]; ladeDetails: () => Promise<void>; anwesenheit: number
}) {
  const org = user?.organization_id || ''
  const probe = istProbe(einsatz as unknown as Record<string, unknown>)
  const amEinsatz = einsatzFahrzeuge(einsatz as unknown as Record<string, unknown>, d.fahrzeugeAlle)
  const cirsSicht = darfCirs(user)
  const namenSicht = darfPatientennamen(user)
  const [offen, setOffen] = useState<'' | 'protokoll' | 'produktausgabe' | 'cirs'>('')
  const [laeuft, setLaeuft] = useState(false)
  const orgs = organisationenLesen(einsatz.organisationen)
  const hand = verknuepfungenLesen(einsatz.verknuepfungen)
  const zuProtokolle = zugeordnet(einsatz, 'protokoll', protokolle)
  const zuAusgaben = zugeordnet(einsatz, 'produktausgabe', ausgaben)

  // Eins nach dem anderen: Organisationen und Verknüpfungen werden als ganze Liste geschrieben; ein zweiter
  // Tipp während des Speicherns rechnete sonst mit dem alten Stand (Durchsicht 22.11.2026)
  const beschaeftigt = useRef(false)
  async function einmal<T>(f: () => Promise<T>): Promise<T | undefined> {
    if (beschaeftigt.current) return undefined
    beschaeftigt.current = true
    setLaeuft(true)
    try { return await f() } finally { beschaeftigt.current = false; setLaeuft(false) }
  }
  async function aendern(daten: Record<string, unknown>, ok?: string) {
    return (await einmal(async () => {
      try {
        await pb.collection('einsaetze').update(einsatz.id, daten)
        await d.ladeEinsaetze()
        if (ok) d.melden(ok)
        return true
      } catch { d.melden('Speichern hat nicht geklappt.', true); return false }
    })) ?? false
  }

  const [neueOrg, setNeueOrg] = useState('')
  const vorschlaegeOrg = organisationVorschlaege(d.einsaetze, orgs)
  async function orgDazu(name: string) {
    const n = name.trim()
    if (!n) return
    if (await aendern({ organisationen: organisationDazu(orgs, n) })) setNeueOrg('')
  }

  async function dokDazu(art: VerknuepfungArt, dokId: string) { await aendern({ verknuepfungen: verknuepfen(hand, art, dokId) }) }
  async function dokWeg(art: VerknuepfungArt, dokId: string) { await aendern({ verknuepfungen: loesen(hand, art, dokId) }) }
  async function cirsSetzen(c: Cirs, an: boolean) {
    await einmal(async () => {
      try {
        await pb.collection('cirs_reports').update(c.id, { einsatz_id: an ? einsatz.id : '' })
        await ladeDetails()
      } catch { d.melden('CIRS-Meldung nicht verknüpft. Ist das Feld einsatz_id auf dem Server angelegt?', true) }
    })
  }

  async function zahl(sammlung: string): Promise<number> {
    try {
      const l = await pb.collection(sammlung).getList(1, 1, { filter: pb.filter('organization_id = {:o} && einsatz_id = {:e}', { o: org, e: einsatz.id }), fields: 'id', ...pbOptionen() })
      return l.totalItems
    } catch (e) {
      if (nichtEingerichtet(e)) return 0
      throw e
    }
  }
  /**
   * Wirksame Fahrten zu diesem Einsatz (aufgehobene, automatische Entwürfe und anderen Einsätzen zugeordnete zählen
   * nicht, wie am Server)
   */
  async function fahrtenZahl(): Promise<number> {
    try {
      return (await fahrtenZum(org, einsatz.id)).filter(f => !istEntwurf(f)).length
    } catch (e) {
      if (nichtEingerichtet(e)) return 0
      throw e
    }
  }
  async function loeschen() {
    await einmal(async () => {
      // Gesperrt, solange Einsatzzeiten oder wirksame Fahrten daran hängen (Owner 05.12.2026); der Server prüft dasselbe
      // Ein Probealarm geht samt Einträgen und automatischen Fahrten, mit Einträgen nur durch Leitung oder Supervisor
      let zahlen: { anwesenheit: number; fahrten: number }
      try { zahlen = { anwesenheit: await zahl('einsatz_anwesenheit'), fahrten: await fahrtenZahl() } } catch { d.melden('Keine Verbindung: Bitte erneut versuchen.', true); return }
      const sperre = loeschenPruefen({ ...zahlen, probe, darf: darfProbeLoeschen(user) })
      if ('fehler' in sperre) { d.melden(sperre.fehler, true); return }
      const frage = probe
        ? `Probealarm „${titel(einsatz)}“ löschen?${sperre.mitEintraegen ? `\n\nMit ihm gehen ${zahlen.anwesenheit === 1 ? 'ein Eintrag' : `${zahlen.anwesenheit} Einträge`} der Anwesenheit und seine automatischen Fahrten.` : ''}`
        : `„${titel(einsatz)}“ löschen?\n\nProtokolle, Produktausgaben und CIRS-Meldungen bleiben erhalten; nur der Einsatz, sein Bericht, seine Personen und Verknüpfungen verschwinden.`
      if (!confirm(frage)) return
      try { await pb.collection('einsaetze').delete(einsatz.id, pbOptionen(30_000)); geloescht() } catch (e) {
        const text = (e as { response?: { message?: string } })?.response?.message
        d.melden(text && /Nachweis|Einsatzzeiten|Fahrten|Probealarm/.test(text) ? text : 'Löschen hat nicht geklappt. Vielleicht fehlt das Recht.', true)
      }
    })
  }

  const protokollZeile = (dok: Dok) => {
    const pl = payload(dok.payload)
    const name = [pl.vorname, pl.name].map((x) => String(x ?? '').trim()).filter(Boolean).join(' ')
    const besatzung = [pl.mannschaft_tf, pl.mannschaft_1].map((x) => String(x ?? '').trim()).filter(Boolean).join(', ')
    return { b: namenSicht && name ? name : `Protokoll vom ${tag(dok.created)}`, small: [namenSicht && name ? tag(dok.created) : '', besatzung, dok.status].filter(Boolean).join(' · ') }
  }
  const ausgabeZeile = (dok: Dok) => {
    const pl = payload(dok.payload)
    const pos = Array.isArray(pl.positionen) ? (pl.positionen as { qty?: number; name?: string }[]) : []
    return { b: `Produktausgabe vom ${tag(dok.created)}`, small: [String(pl.user_name ?? ''), pos.slice(0, 3).map((x) => `${x.qty ?? ''}× ${x.name ?? ''}`).join(', ')].filter(Boolean).join(' · ') }
  }

  // Als Funktion, nicht als Bestandteil: sonst baute React die Liste bei jeder Änderung neu auf
  const dokListe = (art: VerknuepfungArt, liste: { dok: Dok; wie: 'nummer' | 'hand' }[], alleDoks: Dok[], zeile: (dok: Dok) => { b: string; small: string }) => {
    const frei = alleDoks.filter((x) => !liste.some((y) => y.dok.id === x.id)).slice(0, 20)
    return (
      <div className="bv-flaeche">
        {!liste.length && <div className="ez-leer">{art === 'protokoll' ? 'Kein Protokoll.' : 'Keine Produktausgabe.'}</div>}
        {liste.map(({ dok, wie }) => {
          const z = zeile(dok)
          return (
            <div key={dok.id} className="bv-z">
              <span className="bv-tx"><b>{z.b}</b><small>{z.small}</small></span>
              <span className="ez-wie">{wie === 'nummer' ? 'Über Nr.' : 'Von Hand'}</span>
              {wie === 'hand' && <button type="button" className="ez-weg" aria-label="Verknüpfung lösen" onClick={() => void dokWeg(art, dok.id)}><Icon n="kreuz" /></button>}
            </div>
          )
        })}
        <button type="button" className="bv-z neu" aria-expanded={offen === art} onClick={() => setOffen(offen === art ? '' : art)}>
          <Icon n="plus" /><span className="bv-tx"><b>{art === 'protokoll' ? 'Protokoll verknüpfen' : 'Produktausgabe verknüpfen'}</b></span>
        </button>
        {offen === art && (frei.length ? frei.map((x) => {
          const z = zeile(x)
          return (
            <button key={x.id} type="button" className="bv-z" onClick={() => { void dokDazu(art, x.id); setOffen('') }}>
              <span className="bv-tx"><b>{z.b}</b><small>{z.small}</small></span><Icon n="plus" className="bv-pfeil" />
            </button>
          )
        }) : <div className="ez-leer">Nichts weiter zum Verknüpfen.</div>)}
      </div>
    )
  }

  return (
    <>
      {einsatz.interne_vermerke && <div className="bv-notiz" style={{ marginBottom: 12 }}><b>Vermerke</b><p>{einsatz.interne_vermerke}</p></div>}
      <div className="bv-flaeche">
        {(['aktiv', 'abgeschlossen'] as EinsatzStatus[]).filter((s) => s !== einsatz.status).map((s) => (
          <button key={s} type="button" className="bv-z akzent" onClick={() => void aendern({ status: s }, s === 'aktiv' ? 'Einsatz läuft wieder.' : 'Einsatz abgeschlossen.')}>
            <span className="bv-tx"><b>{s === 'aktiv' ? 'Wieder öffnen' : 'Abschließen'}</b>{s === 'abgeschlossen' && !einsatz.ende_am && <small>Das Ende trägst du unter Bearbeiten ein.</small>}</span>
          </button>
        ))}
      </div>

      <Abschnitt titel="Fahrzeuge am Einsatz" rechts={amEinsatz.fahrzeuge.length + amEinsatz.unbekannt.length || undefined} />
      <FahrzeugeAmEinsatz fahrzeuge={amEinsatz.fahrzeuge} unbekannt={amEinsatz.unbekannt} leer="Noch kein Fahrzeug. Fahrzeuge kommen aus FE2 oder mit der Anwesenheit dazu." />
      {amEinsatz.unbekannt.length > 0 && <Hinweis>Nicht zugeordnet: In den Fahrzeugen den Funkrufnamen so eintragen, wie FE2 ihn meldet, dann ordnet Responda beim nächsten Alarm zu.</Hinweis>}

      <Abschnitt titel="Organisationen" rechts={orgs.length || undefined} />
      <div className="bv-flaeche">
        {orgs.length ? (
          <div className="ez-chips">
            {orgs.map((o) => (
              <span key={o} className="ez-chip">{o}<button type="button" aria-label={`${o} entfernen`} onClick={() => void aendern({ organisationen: organisationWeg(orgs, o) })}><Icon n="kreuz" /></button></span>
            ))}
          </div>
        ) : <div className="ez-leer">Keine weiteren Organisationen eingetragen.</div>}
        <div className="ez-eingabe-zeile">
          <input className="bv-eingabe" placeholder="z. B. Rettungsdienst, Polizei" value={neueOrg} maxLength={80} onChange={(e) => setNeueOrg(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void orgDazu(neueOrg) }} aria-label="Organisation hinzufügen" />
          <button type="button" className="ez-knopf" disabled={!neueOrg.trim()} onClick={() => void orgDazu(neueOrg)}>Dazu</button>
        </div>
        {!!vorschlaegeOrg.length && (
          <div className="ez-chips" style={{ paddingTop: 0 }}>
            {vorschlaegeOrg.map((v) => <button key={v} type="button" className="ez-chip vorschlag" onClick={() => void orgDazu(v)}>+ {v}</button>)}
          </div>
        )}
      </div>

      <Abschnitt titel="Protokolle" rechts={zuProtokolle.length || undefined} />
      {dokListe('protokoll', zuProtokolle, protokolle, protokollZeile)}

      <Abschnitt titel="Produktausgaben" rechts={zuAusgaben.length || undefined} />
      {dokListe('produktausgabe', zuAusgaben, ausgaben, ausgabeZeile)}

      {cirsSicht && (
        <>
          <Abschnitt titel="CIRS-Meldungen" rechts={cirs.length || undefined} />
          <Hinweis>Nur für dich und andere CIRS-Berechtigte sichtbar. Wer sonst den Einsatz öffnet, sieht hier nichts.</Hinweis>
          <div className="bv-flaeche">
            {!cirs.length && <div className="ez-leer">Keine CIRS-Meldung verknüpft.</div>}
            {cirs.map((c) => (
              <div key={c.id} className="bv-z">
                <span className="bv-tx"><b>CIRS-Meldung vom {tag(c.created)}</b>{c.status && <small>{c.status}</small>}</span>
                <button type="button" className="ez-weg" aria-label="Verknüpfung lösen" onClick={() => void cirsSetzen(c, false)}><Icon n="kreuz" /></button>
              </div>
            ))}
            <button type="button" className="bv-z neu" aria-expanded={offen === 'cirs'} onClick={() => setOffen(offen === 'cirs' ? '' : 'cirs')}>
              <Icon n="plus" /><span className="bv-tx"><b>CIRS-Meldung verknüpfen</b></span>
            </button>
            {offen === 'cirs' && (cirsFrei.length ? cirsFrei.map((c) => (
              <button key={c.id} type="button" className="bv-z" onClick={() => { void cirsSetzen(c, true); setOffen('') }}>
                <span className="bv-tx"><b>CIRS-Meldung vom {tag(c.created)}</b>{c.status && <small>{c.status}</small>}</span><Icon n="plus" className="bv-pfeil" />
              </button>
            )) : <div className="ez-leer">Keine offene Meldung ohne Einsatz.</div>)}
          </div>
        </>
      )}

      <div className="bv-flaeche" style={{ marginTop: 28 }}>
        <button type="button" className="bv-z gefahr" disabled={laeuft} onClick={() => void loeschen()}>
          <span className="bv-tx"><b>{probe ? 'Probealarm löschen' : 'Einsatz löschen'}</b>{probe
            ? <small>{darfProbeLoeschen(user) ? 'Samt Einträgen und automatischen Fahrten.' : anwesenheit > 0 ? 'Mit Einträgen löschen ihn Leitung oder Supervisor.' : 'Ohne Einträge.'}</small>
            : anwesenheit > 0 && <small>Gesperrt, solange Einsatzzeiten oder Fahrten daran hängen.</small>}</span>
        </button>
      </div>
    </>
  )
}

// ── Anwesenheit ──────────────────────────────────────────────────────────────

function AnwesenheitTeil({ d, r, user, einsatz, oeffne, eintraege, stand, neu, personen, protokolle, ladeDetails }: EzProps & {
  einsatz: Einsatz; eintraege: EdAnwesenheit[]; stand: Stand; neu: () => Promise<void>; personen: EinsatzPerson[]; protokolle: Dok[]; ladeDetails: () => Promise<void>
}) {
  const uid = user?.id || ''
  const gruppen = useMemo(() => jeFahrzeug(eintraege, d.fahrzeuge), [eintraege, d.fahrzeuge])
  // Gruppenführer-Modus: führt die Führungskraft selbst ein Fahrzeug, trägt sie dessen Besatzung ein (gleich bestätigt)
  const fuehrer = d.einstellungen.modus === 'gruppenfuehrer' ? fuehrerEintrag(eintraege.filter(e => e.user_id === uid), einsatz.id, uid) : null
  const fuehrerFz = fuehrer ? d.fahrzeugeAlle.find(x => x.id === fuehrer.fahrzeug_id) : null
  const st = useMemo(() => staerke(eintraege), [eintraege])
  const offene = eintraege.filter(e => zustand(e) === 'offen')
  const vorschlagListe = useMemo(() => vorschlaege(personen.map(p => ({ user_id: p.user_id, rolle: p.rolle, name: p.expand?.user_id?.name })), eintraege), [personen, eintraege])
  const zugeordnetProtokolle = zugeordnet(einsatz, 'protokoll', protokolle)

  // Besatzung aus älteren Protokollen, die noch nicht unter den Personen steht (Owner 22.11.2026). Neue Protokolle
  // trägt der Server selbst in einsatz_personen ein; von dort kommen die Vorschläge.
  const besatzungFehlt: { id: string; rolle: string }[] = []
  for (const { dok } of zugeordnetProtokolle) {
    const b = besatzungLesen(payload(dok.payload) as Werte)
    for (const po of POSTEN) {
      const x = b[po.pos]
      if (x?.id && !personen.some((q) => q.user_id === x.id) && !besatzungFehlt.some((q) => q.id === x.id)) besatzungFehlt.push({ id: x.id, rolle: po.pos === 'tf' ? 'Teamführer' : '' })
    }
  }
  const [laeuft, setLaeuft] = useState(false)
  async function besatzungUebernehmen() {
    if (laeuft) return
    setLaeuft(true)
    try {
      const org = await d.mitgliederLaden()
      let n = 0
      for (const p of besatzungFehlt) {
        if (!org.some((m) => m.id === p.id)) continue
        await pb.collection('einsatz_personen').create({ einsatz_id: einsatz.id, user_id: p.id, rolle: p.rolle })
        n++
      }
      await ladeDetails()
      d.melden(n ? (n === 1 ? 'Eine Person übernommen.' : `${n} Personen übernommen.`) : 'Niemand aus der Besatzung hat ein Konto in eurer Organisation.')
    } catch { d.melden('Besatzung nicht übernommen.', true) } finally { setLaeuft(false) }
  }

  async function bestaetigen(e: EdAnwesenheit) {
    const r = await d.ausfuehren(planePruefung({ id: e.id, user_id: e.user_id, status: 'bestaetigt' }), e.user_id === uid ? 'Bestätigt (selbst bestätigt).' : 'Bestätigt.')
    if (r === 'ok') void neu()
  }
  async function alleBestaetigen() {
    const eigen = offene.some(e => e.user_id === uid)
    if (!confirm(`${offene.length === 1 ? 'Den offenen Eintrag' : `Alle ${offene.length} offenen Einträge`} so bestätigen, wie sie eingetragen sind?${eigen ? '\n\nDein eigener Eintrag wird als „selbst bestätigt“ vermerkt.' : ''}`)) return
    let ok = 0
    for (const e of offene) {
      const r = await d.ausfuehren(planePruefung({ id: e.id, user_id: e.user_id, status: 'bestaetigt' }), '', true)
      if (r === 'ok') ok++
      else break
    }
    void neu()
    if (ok) d.melden(ok === offene.length ? (ok === 1 ? 'Bestätigt.' : `${ok} Einträge bestätigt.`) : `${ok} von ${offene.length} bestätigt.`, ok !== offene.length)
  }

  if (stand === 'laedt') return <Hinweis>Wird geladen …</Hinweis>
  if (stand === 'fehler') return <KeineVerbindung nochmal={() => { void neu() }} />
  if (stand === 'fehlt') {
    return (
      <>
        <NichtEingerichtet was="„Ich war dabei“" oben />
        <PersonenAlt d={d} einsatz={einsatz} personen={personen} ladeDetails={ladeDetails} besatzungFehlt={besatzungFehlt.length} besatzungUebernehmen={besatzungUebernehmen} laeuft={laeuft} />
      </>
    )
  }

  return (
    <>
      <div className="bv-notiz">
        <div className="ez-staerke"><b>{st.text}</b><span>Stärke: Verbandsführer / Zugführer / Unterführer / Mannschaft / gesamt</span></div>
        <p>{eintraege.length ? `${eintraege.length} ${eintraege.length === 1 ? 'Eintrag' : 'Einträge'}${offene.length ? `, ${offene.length} offen` : ''}. Abgelehnte zählen nicht.` : 'Noch niemand eingetragen.'}</p>
      </div>
      <div className="bv-flaeche" style={{ marginTop: 12 }}>
        {r.zugang && (
          <button type="button" className="bv-z neu" onClick={() => oeffne('dabei', { id: einsatz.id, fuer: '1' })}>
            <Icon n="personplus" /><span className="bv-tx"><b>Person eintragen</b><small>Auch dich selbst</small></span>
          </button>
        )}
        {fuehrer && (
          <button type="button" className="bv-z neu" onClick={() => oeffne('besatzung', { id: einsatz.id })}>
            <Icon n="personplus" /><span className="bv-tx"><b>Besatzung eintragen</b><small>{fuehrerFz ? fahrzeugAnzeige(fuehrerFz) : (fuehrer.fahrzeug_name || 'Dein Fahrzeug')}, gleich bestätigt</small></span>
          </button>
        )}
        {offene.length > 1 && (
          <button type="button" className="bv-z neu" disabled={d.busy} onClick={() => { void alleBestaetigen() }}>
            <Icon n="haken" /><span className="bv-tx"><b>Alle offenen bestätigen</b><small>{offene.length} Einträge, so wie eingetragen</small></span>
          </button>
        )}
      </div>

      {gruppen.map(g => (
        <section key={g.schluessel}>
          <Abschnitt titel={g.titel} rechts={g.eintraege.length} />
          <div className="bv-flaeche">
            {g.eintraege.map(e => (
              <div key={e.id} className="bv-z ez-mit-knopf">
                <button type="button" className="ez-zeile-knopf" onClick={() => oeffne('anwesenheit', { id: e.id || '' })}>
                  <Strich status={zustand(e)} />
                  <span className="bv-tx">
                    <b>{e.user_name || 'Unbekannt'}{e.user_id === uid ? ' (du)' : ''}</b>
                    <small>{[funktionName(e.funktion || ''), e.atemschutz ? `Atemschutz${Number(e.atemschutz_minuten) ? ` ${e.atemschutz_minuten} Min.` : ''}` : ''].filter(Boolean).join(' · ')}</small>
                    <small className="ez-zeit">{zeitraumText(e.von, e.bis)}</small>
                  </span>
                  <EintragMarke e={e} />
                </button>
                {zustand(e) === 'offen' && <button type="button" className="ez-mini" disabled={d.busy} onClick={() => { void bestaetigen(e as EdAnwesenheit) }} aria-label={`Eintrag von ${e.user_name || 'Unbekannt'} bestätigen`}>Bestätigen</button>}
              </div>
            ))}
          </div>
        </section>
      ))}

      {(vorschlagListe.length > 0 || besatzungFehlt.length > 0) && (
        <>
          <Abschnitt titel="Laut Protokoll dabei, noch nicht eingetragen" rechts={vorschlagListe.length || undefined} />
          <div className="bv-flaeche">
            {vorschlagListe.map(v => (
              <div key={v.user_id} className="bv-z ez-mit-knopf">
                <span className="bv-tx"><b>{v.name}</b><small>{[v.rolle, v.funktion && funktionName(v.funktion) !== v.rolle ? funktionName(v.funktion) : '', v.atemschutz ? 'Atemschutz' : ''].filter(Boolean).join(' · ') || 'Ohne Funktion'}</small></span>
                {r.zugang && <button type="button" className="ez-mini" onClick={() => oeffne('dabei', { id: einsatz.id, fuer: '1', person: v.user_id, protokoll: '1', ...(v.funktion ? { funktion: v.funktion } : {}), ...(v.atemschutz ? { as: '1' } : {}) })}>Übernehmen</button>}
              </div>
            ))}
            {besatzungFehlt.length > 0 && (
              <button type="button" className="bv-z neu" disabled={laeuft} onClick={() => { void besatzungUebernehmen() }}>
                <Icon n="personplus" /><span className="bv-tx"><b>Besatzung aus älteren Protokollen holen</b><small>{besatzungFehlt.length === 1 ? 'Eine Person' : `${besatzungFehlt.length} Personen`} mit Konto, danach hier übernehmen</small></span>
              </button>
            )}
          </div>
        </>
      )}
      <Hinweis>„Bestätigen“ übernimmt die Angabe der Person. Zum Korrigieren oder Ablehnen den Eintrag öffnen. Die eigene Zeit darfst du bestätigen; sie wird als „selbst bestätigt“ vermerkt.{d.einstellungen.modus === 'gruppenfuehrer' ? ' Einträge „vom Gruppenführer eingetragen“ gelten sofort als bestätigt; korrigieren kannst du sie wie alle.' : ''}</Hinweis>
    </>
  )
}

/** Personen am Einsatz (einsatz_personen), solange „Ich war dabei“ am Server noch nicht eingerichtet ist. */
function PersonenAlt({ d, einsatz, personen, ladeDetails, besatzungFehlt, besatzungUebernehmen, laeuft }: {
  d: EzProps['d']; einsatz: Einsatz; personen: EinsatzPerson[]; ladeDetails: () => Promise<void>; besatzungFehlt: number; besatzungUebernehmen: () => Promise<void>; laeuft: boolean
}) {
  const [auf, setAuf] = useState(false)
  const [mitglieder, setMitglieder] = useState<Mitglied[]>([])
  const [suche, setSuche] = useState('')
  const [rolle, setRolle] = useState('')
  useEffect(() => { if (auf) void d.mitgliederLaden().then(setMitglieder) }, [auf]) // eslint-disable-line react-hooks/exhaustive-deps
  const treffer = suche.trim() ? mitglieder.filter((m) => !personen.some((p) => p.user_id === m.id) && m.name.toLowerCase().includes(suche.trim().toLowerCase())).slice(0, 8) : []
  async function dazu(m: Mitglied) {
    try {
      await pb.collection('einsatz_personen').create({ einsatz_id: einsatz.id, user_id: m.id, rolle: rolle || '' })
      setSuche(''); setRolle('')
      await ladeDetails()
    } catch { d.melden('Person nicht hinzugefügt.', true) }
  }
  async function weg(p: EinsatzPerson) {
    try { await pb.collection('einsatz_personen').delete(p.id); await ladeDetails() } catch { d.melden('Nicht entfernt.', true) }
  }
  return (
    <>
      <Abschnitt titel="Personen" rechts={personen.length || undefined} />
      <div className="bv-flaeche">
        {!personen.length && <div className="ez-leer">Noch niemand eingetragen.</div>}
        {personen.map((p) => (
          <div key={p.id} className="bv-z">
            <span className="bv-tx"><b>{p.expand?.user_id?.name || 'Unbekannt'}</b>{p.rolle && <small>{p.rolle}</small>}</span>
            <button type="button" className="ez-weg" aria-label="Person entfernen" onClick={() => void weg(p)}><Icon n="kreuz" /></button>
          </div>
        ))}
        {besatzungFehlt > 0 && (
          <button type="button" className="bv-z neu" disabled={laeuft} onClick={() => { void besatzungUebernehmen() }}>
            <Icon n="personplus" /><span className="bv-tx"><b>Besatzung aus den Protokollen übernehmen</b><small>{besatzungFehlt === 1 ? 'Eine Person' : `${besatzungFehlt} Personen`} mit Konto, Teamführer mit Funktion</small></span>
          </button>
        )}
        <button type="button" className="bv-z neu" aria-expanded={auf} onClick={() => setAuf(!auf)}>
          <Icon n="personplus" /><span className="bv-tx"><b>Person hinzufügen</b></span>
        </button>
        {auf && (
          <>
            <div className="ez-eingabe-zeile">
              <input className="bv-eingabe" placeholder="Name suchen" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Person suchen" />
            </div>
            <div className="ez-eingabe-zeile" style={{ paddingTop: 0 }}>
              <Auswahl value={rolle} onChange={setRolle} label="Funktion im Einsatz">
                <option value="">Funktion (optional)</option>
                {ROLLEN_IM_EINSATZ.map((r) => <option key={r} value={r}>{r}</option>)}
              </Auswahl>
            </div>
            {treffer.map((m) => (
              <button key={m.id} type="button" className="bv-z" onClick={() => void dazu(m)}>
                <span className="bv-tx"><b>{m.name}</b></span><Icon n="plus" className="bv-pfeil" />
              </button>
            ))}
            {suche.trim() && !treffer.length && <div className="ez-leer">Niemand gefunden.</div>}
          </>
        )}
      </div>
    </>
  )
}

// ── Fahrzeuge (Fahrten des Einsatzes) ────────────────────────────────────────

function FahrzeugeTeil({ d, user, einsatz, geheZu, eintraege }: EzProps & { einsatz: Einsatz; eintraege: EdAnwesenheit[] }) {
  // Ohne gebuchtes Modul Fahrzeuge: Fahrten nur zeigen, nicht in die App Fahrzeuge springen
  const fahrzeugeFrei = appFrei(user?.organization, 'fahrzeuge')
  const [fahrten, setFahrten] = useState<WirksameFahrt[]>([])
  const [stand, setStand] = useState<Stand>('laedt')
  const [nr, setNr] = useState(0)
  useEffect(() => {
    let aus = false
    fahrtenZum(d.org, einsatz.id)
      .then(l => { if (!aus) { setFahrten(l); setStand('ok') } })
      .catch(e => { if (!aus) setStand(nichtEingerichtet(e) ? 'fehlt' : 'fehler') })
    return () => { aus = true }
  }, [d.org, einsatz.id, nr])
  // Besatzung je Fahrzeug aus der Anwesenheit (ohne Abgelehnte)
  const besatzung = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of eintraege) if (e.fahrzeug_id && zustand(e) !== 'abgelehnt') m.set(e.fahrzeug_id, (m.get(e.fahrzeug_id) || 0) + 1)
    return m
  }, [eintraege])
  const km = (f: WirksameFahrt) => {
    const a = Number(f.km_beginn), b = Number(f.km_ende)
    if (!a && !b) return ''
    return b ? `${tausender(a)} bis ${tausender(b)} km (${tausender(b - a)} km)` : `ab ${tausender(a)} km`
  }
  if (stand === 'laedt') return <Hinweis>Wird geladen …</Hinweis>
  if (stand === 'fehler') return <KeineVerbindung nochmal={() => setNr(n => n + 1)} />
  return (
    <>
      {stand === 'fehlt' ? <NichtEingerichtet was="Das Fahrtenbuch" oben /> : (
        <>
          <Abschnitt titel="Fahrten" erst rechts={fahrten.length || undefined} />
          <div className="bv-flaeche">
            {!fahrten.length && <div className="ez-leer">Noch keine Fahrt zu diesem Einsatz.</div>}
            {fahrten.map(f => {
              const entwurf = istEntwurf(f)
              const stamm = d.fahrzeugeAlle.find(x => x.id === f.fahrzeug_id)
              const inhalt = (
                <>
                  <span className={`ez-strich ${entwurf ? 'entwurf' : f.ende ? 'bestaetigt' : 'offen'}`} aria-hidden="true" />
                  <span className="bv-tx">
                    <b>{stamm ? fahrzeugAnzeige(stamm) : (f.fahrzeug_name || 'Fahrzeug')}{besatzung.get(f.fahrzeug_id) ? ` · ${besatzung.get(f.fahrzeug_id)} Personen` : ''}</b>
                    <small>{entwurf ? 'Automatisch angelegt, Kilometer fehlen' : [f.fahrer_name ? `Fahrer ${f.fahrer_name}` : '', km(f)].filter(Boolean).join(' · ')}</small>
                    <small className="ez-zeit">{zeitraumText(f.beginn, f.ende)}</small>
                  </span>
                  {entwurf ? <span className="ez-marke entwurf">automatisch</span> : !f.ende && <span className="ez-marke offen">läuft</span>}
                </>
              )
              return fahrzeugeFrei
                ? <button key={f.id} type="button" className="bv-z" onClick={() => geheZu(`/fahrzeuge?seite=fahrt&id=${encodeURIComponent(f.ur || f.id)}`)}>{inhalt}<Icon n="weiter" className="bv-pfeil" /></button>
                : <div key={f.id} className="bv-z">{inhalt}</div>
            })}
            {fahrzeugeFrei && (
              <button type="button" className="bv-z neu" onClick={() => geheZu(`/fahrzeuge?seite=fahrt-neu&einsatz=${encodeURIComponent(einsatz.id)}`)}>
                <Icon n="plus" /><span className="bv-tx"><b>Fahrt eintragen</b><small>Im Fahrtenbuch, mit diesem Einsatz</small></span>
              </button>
            )}
          </div>
        </>
      )}
      {besatzung.size > 0 && stand === 'fehlt' && (
        <Hinweis>Laut Anwesenheit waren {besatzung.size === 1 ? 'ein Fahrzeug' : `${besatzung.size} Fahrzeuge`} im Einsatz.</Hinweis>
      )}
      {stand === 'ok' && fahrten.some(f => istEntwurf(f)) && <Hinweis>Automatische Einträge legt Responda je Fahrzeug am Einsatz an. Im Fahrtenbuch die Kilometer nachtragen oder den Eintrag herausnehmen, wenn das Fahrzeug nicht gefahren ist.</Hinweis>}
      <Hinweis>Ein Mangel am Fahrzeug sperrt nichts; er steht im Fahrtenbuch zur Anzeige.</Hinweis>
    </>
  )
}
