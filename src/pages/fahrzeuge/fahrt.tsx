// Eine Fahrt im Fahrtenbuch: eintragen (schnell am Telefon, in zwei Schritten „Fahrt beginnen“ und später „Fahrt
// beenden“), die eigene Fahrt im Fenster ändern, eine Korrektur eintragen (nach der Bestätigung oder 24 Stunden nach
// dem Abschluss), eine Fahrt aufheben, bestätigen (Verwaltung). Kilometer rückwärts gegenüber der Fahrt davor oder
// über die Fahrt danach hinaus nur mit Begründung; dann markiert der Server die Fahrt zur Prüfung. Ein Mangel zur
// Fahrt geht nach der Fahrt raus und sperrt nichts. Alle Prüfungen über src/lib/einsatzdoku/kilometer.ts (dieselben
// wie im Hook), einzeln gesendet, mit Kennung vom Gerät: erneut senden legt nichts doppelt an.
// Owner 10.12.2026: Automatische Einsatzfahrten (Entwurf, ohne Kilometer) füllt aus, wer auf dem Fahrzeug war oder
// Fahrzeuge oder Einsätze verwaltet („Kilometer nachtragen“; Fahrzeug, Art und Einsatz bleiben); damit wird es eine
// normale Fahrt. Solange unbestätigt, lässt sich ein Entwurf „herausnehmen“ (wirklich löschen, mit Rückfrage).
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { newId } from '../../lib/ids'
import type { Anfrage } from '../../lib/mpg/schreiben'
import {
  aenderungFahrt, bearbeitbar, darfKorrigieren, fahrtAbgeschlossen, ketteSperre, kmPruefen, letzterStand, neueFahrt, planeBestaetigung, planeFahrt,
  planeKorrektur, TEXT_VERWALTUNG, type KmHinweis,
} from '../../lib/einsatzdoku/kilometer'
import { neuMangel, planeMangel } from '../../lib/einsatzdoku/maengel'
import { tausender, txt, zahl } from '../../lib/einsatzdoku/text'
import { FAHRT_ARTEN, GRENZEN, istFehler, LAENGEN, MANGEL_SCHWERE, type EdEinsatzKurz, type EdFahrt, type MangelSchwere } from '../../lib/einsatzdoku/typen'
import { einsatzBeginn, fuerEingabe, MINUTE, pbZeit, zeitMs } from '../../lib/einsatzdoku/zeit'
import { Abschnitt, Auswahl, Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import {
  einsatzTitel, einsatzWahl, fahrtEingabe, fahrtFeldVonGrund, fahrtLage, fahrtMinuten, fahrtTitel, formAusFahrt, istEntwurf, istProbeFahrt, kette, kmAusFeld, kmText,
  vorgaengerIn, LAGE_MARKE, literText, minutenText, strecke, zeitraumText, zeitText, type FahrtFeld, type FahrtFormWerte,
} from './rechnung'
import { darfEntwurf, MangelZeile, NichtEingerichtet, Sym, type FzProps } from './teile'

/** Jetzt, auf die Minute abgerundet, als Wert für datetime-local (Beginn) */
const jetztFeld = () => fuerEingabe(pbZeit(Math.floor(Date.now() / MINUTE) * MINUTE))
/** Jetzt für das Ende: die nächste volle Minute, damit eine eben begonnene Fahrt nicht mit demselben Zeitpunkt endet */
const endeJetztFeld = () => fuerEingabe(pbZeit(Math.floor(Date.now() / MINUTE) * MINUTE + MINUTE))

// ── Eintragen, ändern, korrigieren ───────────────────────────────────────────────────────────────

export type FahrtModus = 'neu' | 'bearbeiten' | 'korrektur'

export interface FahrtFormProps {
  modus: FahrtModus
  /** bearbeiten, korrektur: eine Fahrt der Kette (es gilt das letzte Glied) */
  id?: string
  /** neu: Fahrzeug, Einsatz und Art aus der Adresse */
  fz?: string
  einsatz?: string
  art?: string
  /** Ende gleich auf jetzt setzen (laufende Fahrt beenden) */
  beenden?: boolean
  /** korrektur: die Fahrt aufheben */
  aufheben?: boolean
}

export function FahrtFormular(p: FzProps & FahrtFormProps) {
  const { d, orgName, zurueck, modus, id, wer } = p
  const [stand, setStand] = useState<'laedt' | 'ok' | 'weg' | 'fehler'>(modus === 'neu' ? 'ok' : 'laedt')
  const ketteLaden = d.ketteLaden
  useEffect(() => {
    if (modus === 'neu' || !id) return
    let aus = false
    void ketteLaden(id).then(r => { if (!aus) setStand(r) })
    return () => { aus = true }
  }, [modus, id, ketteLaden])
  const titel = modus === 'neu' ? 'Fahrt eintragen' : modus === 'bearbeiten' ? (p.beenden ? 'Fahrt beenden' : 'Fahrt bearbeiten') : p.aufheben ? 'Fahrt aufheben' : 'Korrektur'
  const nichts = (text: ReactNode) => <Seite titel={titel} unter={orgName} zurueck={zurueck}>{text}</Seite>
  if (d.fahrtenStand === 'fehlt' || d.fahrzeugeStand === 'fehlt') return nichts(<NichtEingerichtet was="Das Fahrtenbuch" oben />)
  if (d.fahrzeugeStand === 'laedt') return nichts(<Hinweis oben>Wird geladen …</Hinweis>)
  if (modus === 'neu') {
    if (!d.fahrzeuge.length) return nichts(<Hinweis oben>Es gibt noch kein Fahrzeug. Fahrzeuge legt an, wer „Fahrzeuge verwalten“ hat.</Hinweis>)
    return <FahrtFormInhalt key={`neu:${p.fz || ''}:${p.einsatz || ''}:${p.art || ''}`} {...p} ziel={null} />
  }
  const k = id ? kette(d.fahrtenListe, id) : null
  if (!k) return nichts(<Hinweis oben>{stand === 'laedt' ? 'Wird geladen …' : stand === 'fehler' ? 'Konnte nicht geladen werden. Bitte bei Verbindung erneut öffnen.' : 'Diese Fahrt gibt es nicht.'}</Hinweis>)
  const ziel = k.letzte
  if (k.aufgehoben) return nichts(<Hinweis oben>Diese Fahrt ist aufgehoben.</Hinweis>)
  const vg = vorgaengerIn(d.fahrtenListe, ziel)
  // Automatischer Entwurf: ausfüllen darf, wer auf dem Fahrzeug war oder Fahrzeuge oder Einsätze verwaltet; nie korrigieren
  if (istEntwurf(ziel)) {
    if (modus !== 'bearbeiten') return nichts(<Hinweis oben>Einen automatischen Eintrag bitte ausfüllen oder herausnehmen, nicht korrigieren.</Hinweis>)
    if (!darfEntwurf(p, ziel)) {
      return nichts(<Hinweis oben>{d.eigeneZeiten === null ? 'Wird geladen …' : 'Diesen automatischen Eintrag füllt aus, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet.'}</Hinweis>)
    }
    return <FahrtFormInhalt key={`entwurf:${ziel.id}`} {...p} ziel={ziel} />
  }
  const b = bearbeitbar(ziel, Date.now(), wer, vg)
  if (modus === 'bearbeiten' && b !== 'ja') {
    return nichts(<Hinweis oben>{b === 'korrektur' ? 'Diese Fahrt ist abgeschlossen. Änderungen bitte als Korrektur eintragen.'
      : ketteSperre(ziel, vg, wer) === 'verwaltung' ? TEXT_VERWALTUNG : 'Diese Fahrt kannst du nicht ändern.'}</Hinweis>)
  }
  const dk = darfKorrigieren(ziel, wer, vg)
  if (modus === 'korrektur' && dk !== 'ja') {
    return nichts(<Hinweis oben>{dk === 'bestaetigt' ? 'Diese Fahrt ist bestätigt. Korrigieren kann sie jetzt, wer Fahrzeuge verwaltet.'
      : dk === 'verwaltung' ? TEXT_VERWALTUNG : 'Diese Fahrt kannst du nicht korrigieren.'}</Hinweis>)
  }
  return <FahrtFormInhalt key={`${modus}:${ziel.id}:${p.beenden ? 1 : 0}:${p.aufheben ? 1 : 0}`} {...p} ziel={ziel} />
}

interface Gesendet { fahrt: Anfrage[]; fahrtFertig: boolean; mangel: Anfrage[] | null; fahrtId: string }

function FahrtFormInhalt(p: FzProps & FahrtFormProps & { ziel: EdFahrt | null }) {
  const { d, user, verwalten, wer, zurueck, ersetze, oeffne, modus, ziel } = p
  const org = user?.organization_id || ''
  const [kennung] = useState(() => newId())
  const [mangelKennung] = useState(() => newId())
  const startFz = (): string => {
    if (ziel) return ziel.fahrzeug_id
    if (p.fz && d.fahrzeuge.some(f => f.id === p.fz)) return p.fz
    return d.fahrzeuge.length === 1 ? d.fahrzeuge[0].id : ''
  }
  const entwurf = modus === 'bearbeiten' && istEntwurf(ziel)
  const [f, setF] = useState<FahrtFormWerte>(() => {
    if (ziel) {
      const w = formAusFahrt(ziel)
      if (p.beenden && !w.ende) w.ende = endeJetztFeld()
      // Entwurf: ohne Fahrer und Kilometer angelegt; wer ausfüllt, ist erst einmal selbst gefahren, der km-Stand folgt dem letzten
      if (istEntwurf(ziel)) {
        if (!w.fahrer_id) w.fahrer_id = wer.id
        const s = letzterStand(d.wirksame.filter(x => x.fahrzeug_id === ziel.fahrzeug_id && x.id !== ziel.id), ziel.fahrzeug_id, zeitMs(ziel.beginn) ?? undefined)
        if (!w.km_beginn || w.km_beginn === '0') w.km_beginn = s ? String(s.km) : ''
        if (w.km_ende === '0') w.km_ende = ''
      }
      return w
    }
    const fzId = startFz()
    const stand = fzId ? letzterStand(d.wirksame, fzId) : null
    const art = p.art === 'zaehlerstand' && verwalten ? 'zaehlerstand' : p.einsatz ? 'einsatz' : ''
    return {
      fahrzeug_id: fzId, art, einsatz_id: p.einsatz || '', zweck: '', fahrer_id: wer.id, beginn: jetztFeld(), ende: '',
      km_beginn: stand && art !== 'zaehlerstand' ? String(stand.km) : '', km_ende: '', pumpe_minuten: '', getankt_liter: '', adblue_liter: '', km_hinweis: '', bemerkung: '',
    }
  })
  /** Felder, die jemand selbst geändert hat (sie folgen dann nicht mehr Fahrzeug oder Einsatz) */
  const [beruehrt, setBeruehrt] = useState<Set<string>>(() => new Set())
  const [grund, setGrund] = useState('')
  const [nichtig, setNichtig] = useState(!!p.aufheben)
  const [mangelAn, setMangelAn] = useState(false)
  const [mangelText, setMangelText] = useState('')
  const [schwere, setSchwere] = useState<MangelSchwere | ''>('')
  const [fehler, setFehler] = useState<{ feld: FahrtFeld | 'mangel'; text: string } | null>(null)
  const [gesendet, setGesendet] = useState<Gesendet | null>(null)

  const { fahrzeugNachladen, einsaetzeLaden, mitgliederLaden } = d
  useEffect(() => { void mitgliederLaden() }, [mitgliederLaden])
  const zielEinsatz = ziel ? ziel.einsatz_id || '' : ''
  useEffect(() => { void einsaetzeLaden(p.einsatz || zielEinsatz || undefined) }, [einsaetzeLaden, p.einsatz, zielEinsatz])
  useEffect(() => { if (f.fahrzeug_id) void fahrzeugNachladen(f.fahrzeug_id) }, [f.fahrzeug_id, fahrzeugNachladen])

  const fz = d.fahrzeugVon(f.fahrzeug_id)
  const wirksameFz = useMemo(() => d.wirksame.filter(x => x.fahrzeug_id === f.fahrzeug_id), [d.wirksame, f.fahrzeug_id])
  const stand = fz && !fz.ohne_km ? letzterStand(wirksameFz, fz.id, modus === 'neu' ? undefined : zeitMs(ziel?.beginn) ?? undefined) : null

  // Neue Fahrt: der km-Stand folgt dem letzten Stand, solange niemand ihn selbst eingetragen hat (auch nachgeladen)
  useEffect(() => {
    if (modus !== 'neu' || beruehrt.has('km_beginn') || f.art === 'zaehlerstand') return
    const s = f.fahrzeug_id ? letzterStand(wirksameFz, f.fahrzeug_id) : null
    const soll = s ? String(s.km) : ''
    if (soll !== f.km_beginn) setF(x => ({ ...x, km_beginn: soll }))
  }, [modus, beruehrt, wirksameFz, f.fahrzeug_id, f.art, f.km_beginn])

  const setze = (feld: keyof FahrtFormWerte, wert: string) => {
    setF(x => ({ ...x, [feld]: wert }))
    setBeruehrt(b => (b.has(feld) ? b : new Set(b).add(feld)))
    if (fehler) setFehler(null)
  }

  const einsatzListe = einsatzWahl(d.einsaetze || [], f.einsatz_id ? { id: f.einsatz_id, nummer: ziel?.einsatz_nummer || '' } : null)
  function waehleEinsatz(k: EdEinsatzKurz) {
    setF(x => {
      const n = { ...x, einsatz_id: k.id }
      // Zeiten vom Einsatz übernehmen, solange niemand sie selbst geändert hat (nur bei einer neuen Fahrt)
      if (modus === 'neu') {
        const b = einsatzBeginn({ datum: k.beginn })
        if (!beruehrt.has('beginn') && b.ms !== null && !b.nurTag) n.beginn = fuerEingabe(pbZeit(b.ms))
        if (!beruehrt.has('ende') && k.ende) n.ende = fuerEingabe(k.ende)
      }
      return n
    })
    if (fehler) setFehler(null)
  }
  // Einsatz aus der Adresse: Zeiten übernehmen, sobald die Liste da ist
  const [einsatzUebernommen, setEinsatzUebernommen] = useState(false)
  useEffect(() => {
    if (einsatzUebernommen || modus !== 'neu' || !p.einsatz || !d.einsaetze) return
    const k = d.einsaetze.find(x => x.id === p.einsatz)
    setEinsatzUebernommen(true)
    if (k) waehleEinsatz(k)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const istZaehler = f.art === 'zaehlerstand'
  const mitKm = !!fz && !fz.ohne_km
  // Neue Einsatzfahrt, für die es schon einen automatischen Eintrag gibt: den ausfüllen (der Server lehnt eine zweite ab)
  const vorhanden = modus === 'neu' && f.art === 'einsatz' && f.einsatz_id && f.fahrzeug_id
    ? d.wirksame.find(x => istEntwurf(x) && x.einsatz_id === f.einsatz_id && x.fahrzeug_id === f.fahrzeug_id) || null
    : null
  const alt = modus === 'bearbeiten' ? ziel : null
  const eing = fahrtEingabe(f, alt)

  // Kilometer-Hinweise beim Tippen (mit einer Begründung als Platzhalter, damit nur die Hinweise kommen)
  const kmLive = (() => {
    if (!fz || !mitKm || istZaehler || nichtig || !eing.ok || !(zahl(kmAusFeld(f.km_beginn)) > 0)) return null
    const r = kmPruefen(wirksameFz, {
      ...eing.eingabe, id: modus === 'bearbeiten' && ziel ? ziel.id : kennung,
      korrektur_von: modus === 'korrektur' && ziel ? ziel.id : txt(ziel?.korrektur_von), km_hinweis: 'x',
    }, fz)
    return r.ok ? r : null
  })()
  const begruendungNoetig = !!kmLive?.begruendung
  const zeigeBegruendung = istZaehler || begruendungNoetig || !!f.km_hinweis.trim()

  // Zählerstand: nur beim Anlegen und nur, wer Fahrzeuge verwaltet (eine Korrektur bleibt bei ihrer Art)
  const arten = FAHRT_ARTEN.filter(a => a.id !== 'zaehlerstand' || (verwalten && modus === 'neu') || f.art === 'zaehlerstand')
  const fahrerWahl = useMemo(() => {
    const l = (d.mitglieder || []).filter(m => m.id !== wer.id)
    const aktuell = ziel && ziel.fahrer_id && ziel.fahrer_id !== wer.id && !l.some(m => m.id === ziel.fahrer_id) ? [{ id: ziel.fahrer_id, name: ziel.fahrer_name || 'Unbekannt' }] : []
    return [{ id: wer.id, name: `Ich${wer.name ? ` (${wer.name})` : ''}` }, ...aktuell, ...l]
  }, [d.mitglieder, wer.id, wer.name, ziel])

  const fest = !!gesendet || d.busy
  const fz0 = d.fahrzeuge.filter(x => !x.archiviert)
  const fahrzeugWahl = fz && fz.archiviert ? [fz, ...fz0] : fz0

  const zeige = (feld: FahrtFeld | 'mangel', text: string) => { setFehler({ feld, text }); d.melden(text, true) }
  const fehlerBei = (feld: FahrtFeld | 'mangel') => (fehler && fehler.feld === feld ? fehler.text : undefined)

  async function speichern() {
    if (!org) return
    let g = gesendet
    if (!g) {
      setFehler(null)
      if (vorhanden) { zeige('allgemein', 'Für dieses Fahrzeug gibt es zu diesem Einsatz schon einen automatischen Eintrag. Bitte diesen ausfüllen.'); return }
      if (istFehler(eing)) { zeige(fahrtFeldVonGrund(eing.grund), eing.fehler); return }
      const fzObj = d.fahrzeugVon(f.fahrzeug_id)
      const jetzt = Date.now()
      let fahrtId = kennung
      let plan: Anfrage[]
      if (modus === 'neu') {
        const x = neueFahrt(eing.eingabe, { fahrzeug: fzObj, jetzt, wer, wirksame: wirksameFz, ur: null })
        if (istFehler(x)) { zeige(fahrtFeldVonGrund(x.grund), x.fehler); return }
        plan = planeFahrt({ id: kennung, neu: true, organization_id: org, werte: x.setzen })
      } else if (entwurf && ziel) {
        // Ausfüllen eines Entwurfs: geprüft wie eine neue Fahrt (ohne den Entwurf selbst), gesendet als Änderung; was der
        // Server dazu setzt (eingetragen von, abgeschlossen), setzt er selbst
        const ohne = wirksameFz.filter(x => x.id !== ziel.id)
        const x = neueFahrt({ ...eing.eingabe, fahrzeug_id: ziel.fahrzeug_id, art: ziel.art, einsatz_id: ziel.einsatz_id }, { fahrzeug: fzObj, jetzt, wer, wirksame: ohne, ur: null, einsatzNummer: ziel.einsatz_nummer })
        if (istFehler(x)) { zeige(fahrtFeldVonGrund(x.grund), x.fehler); return }
        fahrtId = ziel.id
        plan = planeFahrt({ id: ziel.id, neu: false, organization_id: org, werte: { ...x.setzen, fahrzeug_id: ziel.fahrzeug_id, art: ziel.art, einsatz_id: ziel.einsatz_id } })
      } else if (modus === 'bearbeiten' && ziel) {
        const x = aenderungFahrt(ziel, eing.eingabe, { fahrzeug: fzObj, jetzt, wer, wirksame: wirksameFz, vorgaenger: vorgaengerIn(d.fahrtenListe, ziel) })
        if (istFehler(x)) { zeige(fahrtFeldVonGrund(x.grund), x.fehler); return }
        fahrtId = ziel.id
        plan = planeFahrt({ id: ziel.id, neu: false, organization_id: org, werte: x.setzen })
      } else if (ziel) {
        const eingabe = { ...eing.eingabe, korrektur_von: ziel.id, korrektur_grund: grund, nichtig }
        const x = neueFahrt(eingabe, { fahrzeug: fzObj, jetzt, wer, wirksame: wirksameFz, ur: ziel, urVorgaenger: vorgaengerIn(d.fahrtenListe, ziel) })
        if (istFehler(x)) { zeige(fahrtFeldVonGrund(x.grund), x.fehler); return }
        plan = planeKorrektur({ id: kennung, organization_id: org, von: ziel, werte: x.setzen, grund, nichtig })
      } else return
      let mangel: Anfrage[] | null = null
      if (mangelAn && modus !== 'korrektur' && !istZaehler) {
        const m = neuMangel({ fahrt_id: fahrtId, beschreibung: mangelText, schwere }, { fahrzeug: fzObj, fahrt: { id: fahrtId, fahrzeug_id: f.fahrzeug_id }, jetzt, wer })
        if (istFehler(m)) { zeige('mangel', m.fehler); return }
        mangel = planeMangel({ id: mangelKennung, organization_id: org, fahrzeug_id: f.fahrzeug_id, fahrt_id: fahrtId, beschreibung: mangelText, schwere: schwere as MangelSchwere })
      }
      g = { fahrt: plan, fahrtFertig: false, mangel, fahrtId }
    }
    const erfolg = modus === 'neu' ? (eing.ok && eing.eingabe.ende ? 'Fahrt eingetragen.' : istZaehler ? 'Zählerstand gesetzt.' : 'Fahrt begonnen.')
      : entwurf ? 'Nachgetragen. Die Fahrt steht jetzt im Fahrtenbuch.'
        : modus === 'bearbeiten' ? (p.beenden ? 'Fahrt beendet.' : 'Gespeichert.') : nichtig ? 'Fahrt aufgehoben.' : 'Korrektur eingetragen.'
    if (!g.fahrtFertig) {
      const r = await d.ausfuehren(g.fahrt, erfolg, !!g.mangel)
      if (r === 'unklar') { setGesendet(g); return }
      if (r !== 'ok') return
      g = { ...g, fahrtFertig: true }
    }
    if (g.mangel) {
      const r = await d.ausfuehren(g.mangel, `${erfolg.replace(/\.$/, '')}, Mangel gemeldet.`)
      if (r === 'unklar') { setGesendet(g); return }
      if (r !== 'ok') {
        d.melden('Die Fahrt ist gespeichert. Den Mangel bitte noch einmal melden.', true)
        ersetze('mangel-neu', { fz: f.fahrzeug_id, fahrt: g.fahrtId })
        return
      }
    }
    if (modus === 'bearbeiten' && !entwurf) zurueck()
    else ersetze('fahrt', { id: g.fahrtId })
  }

  const knopf = gesendet ? 'Erneut senden' : entwurf ? 'Nachtragen' : modus === 'neu' ? (istZaehler ? 'Zählerstand setzen' : f.ende ? 'Fahrt eintragen' : 'Fahrt beginnen')
    : modus === 'bearbeiten' ? (!ziel?.ende && f.ende ? 'Fahrt beenden' : 'Speichern') : nichtig ? 'Fahrt aufheben' : 'Korrektur speichern'
  const titel = entwurf ? 'Kilometer nachtragen' : modus === 'neu' ? (istZaehler ? 'Zählerstand setzen' : 'Fahrt eintragen') : modus === 'bearbeiten' ? (p.beenden ? 'Fahrt beenden' : 'Fahrt bearbeiten') : nichtig ? 'Fahrt aufheben' : 'Korrektur'
  const leisteUnter = gesendet ? 'Erneut senden legt nichts doppelt an' : [fahrtTitel({ art: f.art, zweck: f.zweck, einsatz_nummer: einsatzListe.find(e => e.id === f.einsatz_id)?.nummer }), mitKm && !istZaehler ? kmText({ km_beginn: zahl(kmAusFeld(f.km_beginn)), km_ende: zahl(kmAusFeld(f.km_ende)) }) : ''].filter(Boolean).join(' · ')

  return (
    <Seite titel={titel} unter={fz ? [fz.name, fz.funkrufname].filter(Boolean).join(' · ') : 'Fahrtenbuch'} zurueck={zurueck}
      leiste={<Leiste titel={gesendet ? 'Nicht sicher gespeichert' : fz ? fz.name : 'Fahrzeug wählen'} unter={leisteUnter}
        knopf={knopf} onClick={() => { void speichern() }} laeuft={d.busy} disabled={!f.fahrzeug_id || !f.art} />}>
      {entwurf && ziel && (
        <div className="bv-notiz" style={{ marginTop: 4, marginBottom: 4 }}>
          <b>Automatisch angelegt{istProbeFahrt(ziel) ? ' (Probe)' : ''}</b>
          <p>{fahrtTitel(ziel)}, {zeitraumText(ziel.beginn, ziel.ende)}. Fahrzeug, Art und Einsatz bleiben. Mit den Kilometern wird daraus eine normale Fahrt.</p>
        </div>
      )}
      {modus === 'korrektur' && ziel && (
        <div className="bv-notiz" style={{ marginTop: 4, marginBottom: 4 }}>
          <b>Korrektur zu „{fahrtTitel(ziel)}“</b>
          <p>{zeitraumText(ziel.beginn, ziel.ende)}{ziel.fahrer_name ? ` · ${ziel.fahrer_name}` : ''}. Die bisherige Fahrt bleibt als Nachweis erhalten; im Fahrtenbuch gilt die Korrektur.</p>
        </div>
      )}
      <fieldset disabled={fest} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {modus === 'korrektur' && <>
          <Feld label="Grund der Korrektur" erst fehler={fehlerBei('grund')} hinweis="Keine Namen, keine Angaben zu Patienten.">
            <input className="bv-eingabe" value={grund} maxLength={LAENGEN.KORREKTUR_GRUND} onChange={e => { setGrund(e.target.value); if (fehler) setFehler(null) }} placeholder={nichtig ? 'z. B. doppelt eingetragen' : 'z. B. Kilometerstand vertippt'} />
          </Feld>
          <div className="bv-flaeche" style={{ marginTop: 12 }}>
            <button type="button" className="bv-z bv-recht" role="switch" aria-checked={nichtig} onClick={() => setNichtig(!nichtig)}>
              <span className="bv-tx"><b>Fahrt aufheben</b><small>Die Fahrt hat so nicht stattgefunden; sie zählt im Fahrtenbuch nicht mehr</small></span>
              <span className="bv-schalter" aria-hidden="true" />
            </button>
          </div>
        </>}
        {!(modus === 'korrektur' && nichtig) && <>
          {!entwurf && <><Feld label="Fahrzeug" gruppe erst={modus !== 'korrektur'} fehler={fehlerBei('fahrzeug')}>
            <div className="bv-segmente fz-wahl" role="group" aria-label="Fahrzeug">
              {fahrzeugWahl.map(x => (
                <button key={x.id} type="button" className="bv-seg" aria-pressed={f.fahrzeug_id === x.id} onClick={() => setze('fahrzeug_id', x.id)}>
                  {x.name}{x.funkrufname && <small>{x.funkrufname}</small>}
                </button>
              ))}
            </div>
          </Feld>
          <Feld label="Art der Fahrt" gruppe fehler={fehlerBei('art')}>
            <div className="bv-segmente fz-wahl" role="group" aria-label="Art der Fahrt">
              {arten.map(a => <button key={a.id} type="button" className="bv-seg" aria-pressed={f.art === a.id} onClick={() => setze('art', a.id)}>{a.name}</button>)}
            </div>
          </Feld>
          {f.art === 'einsatz' && (
            <Feld label="Einsatz" gruppe fehler={fehlerBei('einsatz')} hinweis={d.einsaetzeStand === 'ok' ? 'Einsätze der letzten 30 Tage.' : undefined}>
              {d.einsaetze === null ? <Hinweis>Wird geladen …</Hinweis>
                : !einsatzListe.length ? <div className="bv-notiz"><p>{d.einsaetzeStand === 'fehlt' ? 'Die Einsätze lassen sich hier noch nicht wählen; die Einsatzdokumentation wird am Server eingerichtet.' : d.einsaetzeStand === 'fehler' ? 'Die Einsätze konnten nicht geladen werden.' : 'In den letzten 30 Tagen gibt es keinen Einsatz.'}</p></div>
                  : (
                    <div className="bv-flaeche" role="radiogroup" aria-label="Einsatz">
                      {einsatzListe.map(k => (
                        <button key={k.id} type="button" className="bv-z bv-wahl" role="radio" aria-checked={f.einsatz_id === k.id} onClick={() => waehleEinsatz(k)}>
                          <span className="bv-radio" aria-hidden="true" />
                          <span className="bv-tx"><b>{einsatzTitel(k)}</b><small>{[k.probe ? 'Probe' : '', k.stichwort && k.nummer ? `Nr. ${k.nummer}` : '', zeitText(k.beginn)].filter(Boolean).join(' · ') || 'Einsatz dieser Fahrt'}</small></span>
                        </button>
                      ))}
                    </div>
                  )}
            </Feld>
          )}
          </>}
          {!istZaehler && (
            <Feld label="Zweck" zusatz="optional" fehler={fehlerBei('zweck')} hinweis="Kein Ziel und keine Adresse, keine Namen.">
              <input className="bv-eingabe" value={f.zweck} maxLength={LAENGEN.ZWECK} onChange={e => setze('zweck', e.target.value)} placeholder={f.art === 'werkstatt' ? 'z. B. TÜV, Reifenwechsel' : f.art === 'uebung' ? 'z. B. Übung Gruppe 2' : 'z. B. Bewegungsfahrt, Tanken'} />
            </Feld>
          )}
          {!istZaehler && (
            <Feld label="Gefahren von" fehler={fehlerBei('fahrer')}>
              <Auswahl value={f.fahrer_id} onChange={v => setze('fahrer_id', v)} label="Gefahren von">
                {fahrerWahl.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </Auswahl>
            </Feld>
          )}
          <Feld label={istZaehler ? 'Zeitpunkt' : 'Beginn'} fehler={fehlerBei('beginn')}>
            <div className="fz-zeit-zeile">
              <input className="bv-eingabe" type="datetime-local" value={f.beginn} onChange={e => setze('beginn', e.target.value)} />
              <button type="button" className="bv-knopf" onClick={() => setze('beginn', jetztFeld())}>Jetzt</button>
            </div>
          </Feld>
          {!istZaehler && (
            <Feld label="Ende" zusatz={modus === 'neu' ? 'leer, solange die Fahrt läuft' : undefined} fehler={fehlerBei('ende')}>
              <div className="fz-zeit-zeile">
                <input className="bv-eingabe" type="datetime-local" value={f.ende} onChange={e => setze('ende', e.target.value)} />
                {f.ende ? <button type="button" className="bv-knopf" aria-label="Ende leeren" onClick={() => setze('ende', '')}><Icon n="kreuz" className="bv-klein" /></button>
                  : <button type="button" className="bv-knopf" onClick={() => setze('ende', endeJetztFeld())}>Jetzt</button>}
              </div>
            </Feld>
          )}
          {fz && fz.ohne_km && <Hinweis>{fz.name} führt keinen Kilometerstand.</Hinweis>}
          {mitKm && (
            <div className="fz-paar">
              <Feld label={istZaehler ? 'Neuer Zählerstand' : 'km Beginn'} fehler={fehlerBei('km')}>
                <input className="bv-eingabe" inputMode="numeric" autoComplete="off" value={f.km_beginn} onChange={e => setze('km_beginn', e.target.value)} placeholder="km" />
              </Feld>
              {!istZaehler && (
                <Feld label="km Ende" zusatz={f.ende ? undefined : 'später'}>
                  <input className="bv-eingabe" inputMode="numeric" autoComplete="off" value={f.km_ende} onChange={e => setze('km_ende', e.target.value)} placeholder="km" />
                </Feld>
              )}
            </div>
          )}
          {mitKm && stand && !istZaehler && <Hinweis>Letzter eingetragener Stand {tausender(stand.km)} km{stand.am ? ` (${zeitText(stand.am)})` : ''}.</Hinweis>}
          {kmLive && kmLive.hinweise.map((h, i) => <KmHinweisKasten key={i} h={h} />)}
          {zeigeBegruendung && mitKm && (
            <Feld label={istZaehler ? 'Grund' : 'Begründung'} zusatz={istZaehler || begruendungNoetig ? 'Pflicht' : 'optional'} hinweis={istZaehler ? 'Etwa Tachotausch. Fahrten danach rechnen ab diesem Stand.' : 'Die Fahrt wird zur Prüfung durch die Verwaltung markiert.'}>
              <input className="bv-eingabe" value={f.km_hinweis} maxLength={LAENGEN.KM_HINWEIS} onChange={e => setze('km_hinweis', e.target.value)} placeholder={istZaehler ? 'z. B. Tachotausch in der Werkstatt' : 'z. B. Nachtrag einer früheren Fahrt'} />
            </Feld>
          )}
          {fz && fz.pumpe && !istZaehler && (
            <Feld label="Pumpenlaufzeit" zusatz="Minuten" fehler={fehlerBei('pumpe')}>
              <input className="bv-eingabe" inputMode="numeric" autoComplete="off" value={f.pumpe_minuten} onChange={e => setze('pumpe_minuten', e.target.value)} placeholder="0" />
            </Feld>
          )}
          {!istZaehler && (
            <div className="fz-paar">
              <Feld label="Getankt" zusatz="Liter">
                <input className="bv-eingabe" inputMode="decimal" autoComplete="off" value={f.getankt_liter} onChange={e => setze('getankt_liter', e.target.value)} placeholder="0" />
              </Feld>
              <Feld label="AdBlue" zusatz="Liter">
                <input className="bv-eingabe" inputMode="decimal" autoComplete="off" value={f.adblue_liter} onChange={e => setze('adblue_liter', e.target.value)} placeholder="0" />
              </Feld>
            </div>
          )}
          {fehlerBei('tanken') && <p className="bv-fehltext" role="alert">{fehlerBei('tanken')}</p>}
          <Feld label="Bemerkung" zusatz="optional" fehler={fehlerBei('bemerkung')} hinweis="Keine Namen, keine Angaben zu Patienten.">
            <textarea className="bv-eingabe" rows={2} value={f.bemerkung} maxLength={LAENGEN.FAHRT_BEMERKUNG} onChange={e => setze('bemerkung', e.target.value)} placeholder="z. B. Reifendruck geprüft" />
          </Feld>
          {modus !== 'korrektur' && !istZaehler && <>
            <div className="bv-flaeche" style={{ marginTop: 16 }}>
              <button type="button" className="bv-z bv-recht" role="switch" aria-checked={mangelAn} onClick={() => setMangelAn(!mangelAn)}>
                <span className="bv-tx"><b>Mangel melden</b><small>Wird nach der Fahrt gemeldet; ein Mangel sperrt nichts</small></span>
                <span className="bv-schalter" aria-hidden="true" />
              </button>
            </div>
            {mangelAn && <>
              <Feld label="Was ist nicht in Ordnung?" fehler={fehlerBei('mangel')} hinweis="Keine Namen, keine Angaben zu Patienten.">
                <textarea className="bv-eingabe" rows={3} value={mangelText} maxLength={LAENGEN.MANGEL_MAX} onChange={e => { setMangelText(e.target.value); if (fehler) setFehler(null) }} placeholder="z. B. Blaulicht hinten links ohne Funktion" />
              </Feld>
              <Feld label="Wie schwer?" gruppe>
                <div className="bv-segmente fz-wahl" role="group" aria-label="Schwere des Mangels">
                  {MANGEL_SCHWERE.map(s => <button key={s.id} type="button" className="bv-seg" aria-pressed={schwere === s.id} onClick={() => { setSchwere(s.id); if (fehler) setFehler(null) }}>{s.name}</button>)}
                </div>
              </Feld>
            </>}
          </>}
        </>}
      </fieldset>
      {vorhanden && (
        <div className="bv-notiz" style={{ marginTop: 12 }}>
          <b>Schon automatisch angelegt</b>
          <p>Zu diesem Einsatz gibt es für {fz ? fz.name : 'dieses Fahrzeug'} schon einen automatischen Eintrag. Bitte dort die Kilometer nachtragen.</p>
          <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => ersetze(darfEntwurf(p, vorhanden) ? 'fahrt-bearbeiten' : 'fahrt', { id: vorhanden.id })}>Automatischen Eintrag öffnen</button></p>
        </div>
      )}
      {fehler && fehler.feld === 'allgemein' && <div className="fz-fehler-kasten" role="alert">{fehler.text}</div>}
      {gesendet && !d.busy && <Hinweis>Ob das gespeichert wurde, ist unklar. „Erneut senden“ schickt genau diesen Stand und legt nichts doppelt an.</Hinweis>}
      {modus === 'neu' && !f.ende && !istZaehler && <Hinweis>Ohne Ende läuft die Fahrt. Beenden über „Fahrzeuge“ oder die Seite der Fahrt, dann mit km am Ende.</Hinweis>}
      {modus === 'neu' && <Hinweis>Bis {GRENZEN.KORREKTUR_FENSTER_H} Stunden nach dem Abschluss änderst du die Fahrt selbst, danach nur als Korrektur.</Hinweis>}
      {modus !== 'neu' && verwalten && ziel && ziel.eingetragen_von !== wer.id && ziel.fahrer_id !== wer.id && (
        <p style={{ marginTop: 10 }}><button type="button" className="bv-knopf" onClick={() => oeffne('fahrt', { id: ziel.id })}>Zur Fahrt</button></p>
      )}
      <div className="fz-leiste-luft" />
    </Seite>
  )
}

function KmHinweisKasten({ h }: { h: KmHinweis }) {
  const text = h.code === 'rueckwaerts'
    ? `Der Stand liegt ${tausender(h.km)} km unter dem letzten eingetragenen Stand (${tausender(h.stand)} km). Bitte begründen; die Fahrt wird zur Prüfung markiert.`
    : h.code === 'vor_nachfolger'
      ? `Der Stand reicht ${tausender(h.km)} km über den Beginn der nächsten eingetragenen Fahrt (${tausender(h.stand)} km). Bitte begründen; die Fahrt wird zur Prüfung markiert.`
      : `Seit dem letzten eingetragenen Stand (${tausender(h.stand)} km) fehlen ${tausender(h.km)} km im Fahrtenbuch.`
  return <div className={h.code === 'luecke' ? 'fz-hinweis-kasten' : 'fz-fehler-kasten'} role={h.code === 'luecke' ? 'status' : 'alert'}>{text}</div>
}

// ── Eine Fahrt ansehen ───────────────────────────────────────────────────────────────────────────

export function FahrtSeite(p: FzProps & { id: string }) {
  const { d, orgName, verwalten, wer, oeffne, zurueck, id } = p
  const [stand, setStand] = useState<'laedt' | 'ok' | 'weg' | 'fehler'>('laedt')
  const ketteLaden = d.ketteLaden
  useEffect(() => {
    let aus = false
    setStand('laedt')
    void ketteLaden(id).then(r => { if (!aus) setStand(r) })
    return () => { aus = true }
  }, [id, ketteLaden])
  const k = kette(d.fahrtenListe, id)
  if (!k) {
    return (
      <Seite titel="Fahrt" unter={orgName} zurueck={zurueck}>
        {d.fahrtenStand === 'fehlt' ? <NichtEingerichtet was="Das Fahrtenbuch" oben />
          : <Hinweis oben>{stand === 'laedt' ? 'Wird geladen …' : stand === 'fehler' ? 'Konnte nicht geladen werden. Bitte bei Verbindung erneut öffnen.' : 'Diese Fahrt gibt es nicht.'}</Hinweis>}
      </Seite>
    )
  }
  const f = k.letzte
  const fz = d.fahrzeugVon(f.fahrzeug_id)
  const lage = fahrtLage(f, fz)
  const jetzt = Date.now()
  const vg = vorgaengerIn(d.fahrtenListe, f)
  // Automatischer Entwurf: ausfüllen oder herausnehmen (wer darf: darfEntwurf), nie korrigieren oder bestätigen
  const entwurf = !k.aufgehoben && istEntwurf(f)
  const entwurfRecht = entwurf && darfEntwurf(p, f)
  const probe = istProbeFahrt(f)
  const b = k.aufgehoben ? 'nein' : entwurf ? (entwurfRecht ? 'ja' : 'nein') : bearbeitbar(f, jetzt, wer, vg)
  const dk = entwurf ? 'fremd' : darfKorrigieren(f, wer, vg)
  const laeuft = lage === 'laeuft'
  // Auch das Aufheben bestätigt die Verwaltung (es steht dann unter „Zu prüfen“ nicht mehr offen)
  const kannBestaetigen = verwalten && !entwurf && !f.bestaetigt_am && (k.aufgehoben || fahrtAbgeschlossen(f, fz))
  const ids = new Set(k.glieder.map(x => x.id))
  const maengel = d.maengel.filter(m => m.fahrt_id && ids.has(m.fahrt_id))
  // Aufgehoben: die Angaben der Fahrt, die aufgehoben wurde
  const werte = k.aufgehoben ? (k.glieder.find(x => x.id === f.korrektur_von) || k.ur) : f
  const min = fahrtMinuten(werte)

  async function bestaetigen() {
    await d.ausfuehren(planeBestaetigung(f.id), 'Fahrt bestätigt.')
  }
  async function herausnehmen() {
    if (d.busy) return
    if (!confirm(`Den automatischen Eintrag für ${f.fahrzeug_name || 'dieses Fahrzeug'} herausnehmen?\n\nEr wird gelöscht und entsteht für diesen Einsatz nicht neu. Ist das Fahrzeug doch gefahren, die Fahrt danach von Hand eintragen.`)) return
    const r = await d.herausnehmen(f.id)
    if (r === 'ok') zurueck()
  }

  const lageText = entwurf
    ? `Automatisch angelegt, weil das Fahrzeug am Einsatz war. Die Kilometer fehlen noch${entwurfRecht ? '' : '; nachtragen kann, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet'}.`
    : k.aufgehoben
    ? `Aufgehoben am ${zeitText(f.created)}${f.eingetragen_von_name ? ` von ${f.eingetragen_von_name}` : ''}${f.korrektur_grund ? `: ${f.korrektur_grund}` : '.'}`
    : lage === 'laeuft' ? `Die Fahrt läuft seit ${zeitText(f.beginn)}.`
      : lage === 'bestaetigt' ? `Bestätigt am ${zeitText(f.bestaetigt_am)}${f.bestaetigt_von_name ? ` von ${f.bestaetigt_von_name}` : ''}. Änderungen nur noch als Korrektur durch die Verwaltung.`
        : lage === 'pruefen' ? `Die Kilometer sind zur Prüfung markiert${f.km_hinweis ? `. Begründung: ${f.km_hinweis}` : '.'}`
          : `Noch nicht bestätigt. Bis ${GRENZEN.KORREKTUR_FENSTER_H} Stunden nach dem Abschluss ändert sie, wer sie eingetragen hat oder gefahren ist; danach als Korrektur.`

  return (
    <Seite titel={fahrtTitel(werte)} unter={[f.fahrzeug_name, zeitText(werte.beginn)].filter(Boolean).join(' · ')} zurueck={zurueck}>
      <div className="bv-notiz" style={{ marginTop: 4 }}>
        <b className={`fz-marke ${lage}`} style={{ fontSize: 12 }}>{LAGE_MARKE[lage]}</b>{probe && <> <span className="fz-marke probe">Probe</span></>}
        <p>{lageText}</p>
        {probe && <p>Fahrt zu einem Probealarm: zählt in keiner Summe und geht mit dem Probealarm.</p>}
      </div>
      {entwurf && entwurfRecht && (
        <div className="fz-knoepfe" style={{ marginTop: 12 }}>
          <button type="button" className="fz-haupt" onClick={() => oeffne('fahrt-bearbeiten', { id: f.id })}><Sym n="stift" />Kilometer nachtragen</button>
          <button type="button" className="fz-neben" disabled={d.busy} onClick={() => { void herausnehmen() }}>Herausnehmen</button>
        </div>
      )}
      {!entwurf && (k.aufgehoben ? kannBestaetigen : (laeuft || kannBestaetigen || b !== 'nein')) && (
        <div className="fz-knoepfe" style={{ marginTop: 12 }}>
          {laeuft && b !== 'nein' && (
            <button type="button" className="fz-haupt" onClick={() => oeffne(b === 'ja' ? 'fahrt-bearbeiten' : 'fahrt-korrektur', { id: f.id, beenden: '1' })}><Sym n="stopp" />Fahrt beenden</button>
          )}
          {kannBestaetigen && <button type="button" className="fz-haupt" disabled={d.busy} onClick={() => { void bestaetigen() }}><Icon n="haken" />Bestätigen</button>}
          {b === 'ja' && <button type="button" className="fz-neben" onClick={() => oeffne('fahrt-bearbeiten', { id: f.id })}><Sym n="stift" />Bearbeiten</button>}
          {b === 'korrektur' && !laeuft && <button type="button" className="fz-neben" onClick={() => oeffne('fahrt-korrektur', { id: f.id })}><Sym n="stift" />Korrigieren</button>}
        </div>
      )}
      <Abschnitt titel="Fahrt" />
      <div className="bv-flaeche">
        <dl className="fz-angabe">
          <dt>Fahrzeug</dt><dd>{werte.fahrzeug_name || fz?.name || '–'}</dd>
          <dt>Art</dt><dd>{fahrtTitel({ art: werte.art, einsatz_nummer: werte.einsatz_nummer })}</dd>
          {werte.zweck && <><dt>Zweck</dt><dd>{werte.zweck}</dd></>}
          {werte.art !== 'zaehlerstand' && <><dt>Gefahren von</dt><dd>{werte.fahrer_name || (werte.fahrer_id ? 'Unbekannt' : 'nur für Führung und Verwaltung sichtbar')}</dd></>}
          <dt>{werte.art === 'zaehlerstand' ? 'Zeitpunkt' : 'Zeit'}</dt><dd className="zeit">{werte.art === 'zaehlerstand' ? zeitText(werte.beginn) : zeitraumText(werte.beginn, werte.ende)}</dd>
          {min > 0 && <><dt>Dauer</dt><dd>{minutenText(min)}</dd></>}
          {kmText(werte) && <><dt>Kilometer</dt><dd>{kmText(werte)}</dd></>}
          {werte.art !== 'zaehlerstand' && strecke(werte) === 0 && zahl(werte.km_beginn) > 0 && werte.ende && <><dt>Strecke</dt><dd>0 km</dd></>}
          {zahl(werte.pumpe_minuten) > 0 && <><dt>Pumpe</dt><dd>{minutenText(zahl(werte.pumpe_minuten))}</dd></>}
          {zahl(werte.getankt_liter) > 0 && <><dt>Getankt</dt><dd>{literText(zahl(werte.getankt_liter))}</dd></>}
          {zahl(werte.adblue_liter) > 0 && <><dt>AdBlue</dt><dd>{literText(zahl(werte.adblue_liter))}</dd></>}
          {werte.km_hinweis && <><dt>{werte.art === 'zaehlerstand' ? 'Grund' : 'Begründung km'}</dt><dd>{werte.km_hinweis}</dd></>}
          {werte.bemerkung && <><dt>Bemerkung</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{werte.bemerkung}</dd></>}
        </dl>
      </div>
      {(maengel.length > 0 || (!k.aufgehoben && fz && !fz.archiviert && d.maengelStand === 'ok')) && <>
        <Abschnitt titel="Mängel" rechts={maengel.length || undefined} />
        <div className="bv-flaeche">
          {maengel.map(m => <MangelZeile key={m.id} m={m} onClick={() => oeffne('mangel', { id: m.id })} />)}
          {!k.aufgehoben && fz && !fz.archiviert && d.maengelStand === 'ok' && (
            <button type="button" className="bv-z neu" onClick={() => oeffne('mangel-neu', { fz: f.fahrzeug_id, fahrt: f.id })}>
              <Icon n="plus" /><span className="bv-tx"><b>Mangel melden</b></span>
            </button>
          )}
        </div>
      </>}
      <Abschnitt titel="Verlauf" />
      <div className="bv-flaeche">
        {k.glieder.map((x, i) => (
          <div key={x.id} className="bv-z" style={{ alignItems: 'flex-start' }}>
            <span className={`fz-strich ${i === 0 ? 'offen' : x.nichtig ? 'aufgehoben' : 'pruefen'}`} aria-hidden="true" />
            <span className="bv-tx">
              <b>{i === 0 ? 'Eingetragen' : x.nichtig ? 'Aufgehoben' : 'Korrektur'}</b>
              <small className="fz-zeit">{zeitText(x.created)}{x.eingetragen_von_name ? ` · ${x.eingetragen_von_name}` : ''}</small>
              {i > 0 && x.korrektur_grund && <small>{x.korrektur_grund}</small>}
              {i > 0 && !x.nichtig && <small>{[zeitraumText(x.beginn, x.ende), kmText(x)].filter(Boolean).join(' · ')}</small>}
              {x.bestaetigt_am && x.id !== f.id && <small className="fz-zeit">Bestätigt {zeitText(x.bestaetigt_am)}{x.bestaetigt_von_name ? ` · ${x.bestaetigt_von_name}` : ''}</small>}
            </span>
          </div>
        ))}
        {f.bestaetigt_am && (
          <div className="bv-z">
            <span className="fz-strich bestaetigt" aria-hidden="true" />
            <span className="bv-tx"><b>Bestätigt</b><small className="fz-zeit">{zeitText(f.bestaetigt_am)}{f.bestaetigt_von_name ? ` · ${f.bestaetigt_von_name}` : ''}</small></span>
          </div>
        )}
      </div>
      {k.doppelt && <Hinweis>Diese Fahrt wurde mehrfach korrigiert; es gilt die neueste Korrektur.</Hinweis>}
      {!k.aufgehoben && !entwurf && dk === 'ja' && b !== 'nein' && (
        <div className="bv-flaeche" style={{ marginTop: 16 }}>
          <button type="button" className="bv-z gefahr" onClick={() => oeffne('fahrt-korrektur', { id: f.id, aufheben: '1' })}>
            <span className="bv-tx"><b>Fahrt aufheben</b><small style={{ fontWeight: 400 }}>Als Korrektur mit Grund; die Fahrt bleibt als Nachweis sichtbar</small></span>
          </button>
        </div>
      )}
      {b === 'nein' && !k.aufgehoben && !verwalten && !entwurf && (
        dk === 'verwaltung' ? <Hinweis>{TEXT_VERWALTUNG}</Hinweis>
          : <Hinweis>Ändern kann, wer die Fahrt eingetragen hat oder gefahren ist, bis {GRENZEN.KORREKTUR_FENSTER_H} Stunden nach dem Abschluss; danach und nach der Bestätigung, wer Fahrzeuge verwaltet.</Hinweis>
      )}
      {stand === 'fehler' && <Hinweis>Keine Verbindung: Es steht der zuletzt geladene Stand da.</Hinweis>}
      <Hinweis>{entwurf ? 'Nur automatische Einträge ohne Kilometer lassen sich herausnehmen. Ausgefüllte und bestätigte Fahrten werden nie gelöscht.' : 'Fahrten werden nie gelöscht. Was nicht stimmt, wird korrigiert; die bisherige Fahrt bleibt sichtbar.'}</Hinweis>
    </Seite>
  )
}
