// „Ich war dabei“ (Sammlung einsatz_anwesenheit): Formular zum Eintragen (die Einsatzkraft für sich, die Führung
// auch für andere) und Prüfen durch die Führung (bestätigen, korrigieren, ablehnen, zurück auf offen).
// Owner 05.12.2026: Führungskräfte dürfen ihre eigene Einsatzzeit selbst bestätigen; der Eintrag trägt dann
// sichtbar „selbst bestätigt“ (setzt der Server). Rechnung: src/lib/einsatzdoku/anwesenheit.ts (Zwilling im Hook).
// Owner 10.12.2026: Im Modus „gruppenfuehrer“ trägt man sich ohne Führung selbst nur als Führer eines Fahrzeugs oder
// ohne Fahrzeug ein; danach geht es weiter zu „Besatzung eintragen“. Standortprüfung beim eigenen Eintrag: Die App
// fragt den Standort des Telefons einmal ab und schickt ihn mit (geraeteStandort, mitStandort); geprüft wird am
// Server, gespeichert wird nie die Position, nur „im Bereich“ und der Name des Standorts.
// Entwurf A mit Tiefe (Owner, 11.12.2026): im Kopf Stand und Zeit als Textzeile statt Pillen, Wege als Zeilen-Bündel,
// Zurückziehen, Ablehnen und Zurück auf offen als leise Wege am Ende; Felder eingelassen (EZA_CSS).
import React, { useEffect, useMemo, useState } from 'react'
import { pb } from '../../lib/pocketbase'
import { newId } from '../../lib/ids'
import { pbOptionen, type Anfrage } from '../../lib/mpg/schreiben'
import {
  funktionAusRolle, funktionName, planeEintrag, planePruefung, planeRueckzug, pruefeEintrag, selbstBestaetigt, werteGleich, zustand,
} from '../../lib/einsatzdoku/anwesenheit'
import { FUNKTIONEN, GRENZEN, istFehler, OHNE_FAHRZEUG, type AnwesenheitWerte, type EdAnwesenheit, type EdEinsatz, type EdFahrzeug } from '../../lib/einsatzdoku/typen'
import { datumBerlin, einsatzBeginn, eingabeAlsPb, fuerEingabe, vorbelegung, zeitMs, TAG } from '../../lib/einsatzdoku/zeit'
import { dauerText } from '../../lib/einsatzdoku/stunden'
import { beginnText } from '../../lib/einsatzdoku/einsatz'
import { Abschnitt, Auswahl, Feld, Hinweis, Leiste, SchalterZeile, Seite } from '../benutzer/bausteine'
import { eintraegeDesEinsatzes, eintragLesen, geraeteStandort, mitStandort, type Mitglied } from './daten'
import {
  beginnAnzeige, bereichVon, einsatzFahrzeuge, eintragIstProbe, fahrzeugeAmEinsatzZuerst, feldVonGrund, istFuehrerFunktion, istProbe, kurzAlsEinsatz,
  kurzAusEintrag, kurzTitel, vomGruppenfuehrer, zeitpunktText, zeitraumText, type FormFeld,
} from './rechnung'
import { geoFehlerText, standorteText } from './einstellung'
import { offeneZeiten } from '../sanitaet/nachbereitung'
import { NichtEingerichtet, ProbeBand, STATUS_NAME, type EzProps } from './teile'
import { beginnTeile } from './start'
import { zeitspanne } from './ansicht'
import { AbKopf, Buendel, BuendelZeile, EndeWege, KopfMeta } from './tiefe'

/** Der Satz des Servers im Modus „gruppenfuehrer“ (TEXT_MODUS_GF in pb_hooks/einsatzdoku-regeln.js) */
const TEXT_MODUS_GF = 'In deiner Organisation trägt der Führer eines Fahrzeugs die Besatzung ein. Selbst eintragen kannst du dich als Führer eines Fahrzeugs oder ohne Fahrzeug.'

// ── Werte eines Eintrags im Formular ─────────────────────────────────────────────────────────────

export interface WerteForm {
  fahrzeug_id: string
  ohne_fahrzeug: string
  funktion: string
  atemschutz: boolean
  minuten: string
  /** Felder <input type="datetime-local"> */
  von: string
  bis: string
  bemerkung: string
}

function formAus(e: Partial<EdAnwesenheit> | null | undefined, vor?: { von: string; bis: string }): WerteForm {
  return {
    fahrzeug_id: e?.fahrzeug_id || '',
    ohne_fahrzeug: e?.fahrzeug_id ? '' : e?.ohne_fahrzeug || '',
    funktion: e?.funktion || '',
    atemschutz: e?.atemschutz === true,
    minuten: e?.atemschutz && Number(e.atemschutz_minuten) ? String(e.atemschutz_minuten) : '',
    von: fuerEingabe(e?.von || vor?.von || ''),
    bis: fuerEingabe(e?.bis || vor?.bis || ''),
    bemerkung: e?.bemerkung || '',
  }
}

/** Formular → Eingabe für pruefeEintrag (Zeiten im PocketBase-Format; vorher: Speichern ohne Änderung verschiebt nichts). */
function eingabeVon(f: WerteForm, vorher?: { von?: string; bis?: string } | null): { eingabe: Record<string, unknown>; lesefehler: string } {
  const von = eingabeAlsPb(f.von, vorher?.von)
  const bis = eingabeAlsPb(f.bis, vorher?.bis)
  const lesefehler = von === null ? 'Der Beginn ist kein gültiger Zeitpunkt.' : bis === null ? 'Das Ende ist kein gültiger Zeitpunkt.' : ''
  return {
    eingabe: {
      funktion: f.funktion, atemschutz: f.atemschutz, atemschutz_minuten: f.atemschutz ? f.minuten : 0,
      fahrzeug_id: f.fahrzeug_id, ohne_fahrzeug: f.fahrzeug_id ? '' : f.ohne_fahrzeug,
      von: von || '', bis: bis || '', bemerkung: f.bemerkung,
    },
    lesefehler,
  }
}

type Fehler = { feld: FormFeld; text: string } | null

/** Fahrzeug, Funktion, Atemschutz, Zeiten und Bemerkung. Zeitfehler stehen sofort da, der Rest nach dem ersten Speichern. */
function WerteFelder({ f, setF, fahrzeuge, fahrzeugeFehlen, fehler, zeitFehler, altFahrzeug, mitBemerkung = true, amEinsatz = [] }: {
  f: WerteForm; setF: (f: WerteForm) => void; fahrzeuge: EdFahrzeug[]; fahrzeugeFehlen: boolean; fehler: Fehler; zeitFehler: string
  altFahrzeug?: { id: string; name: string } | null; mitBemerkung?: boolean
  /** Fahrzeuge am Einsatz (aus FE2, dem Probealarm oder der Anwesenheit): stehen vorn und sind markiert */
  amEinsatz?: string[]
}) {
  const liste = fahrzeugeAmEinsatzZuerst([...fahrzeuge], amEinsatz)
  if (altFahrzeug?.id && !liste.some(x => x.id === altFahrzeug.id)) liste.push({ id: altFahrzeug.id, name: altFahrzeug.name || 'Fahrzeug' })
  const fe = (feld: FormFeld) => (fehler?.feld === feld ? fehler.text : undefined)
  const dauer = (() => {
    const v = zeitMs(eingabeAlsPb(f.von) || ''), b = zeitMs(eingabeAlsPb(f.bis) || '')
    return v !== null && b !== null && b > v ? dauerText(b - v) : ''
  })()
  return (
    <>
      <Feld label="Fahrzeug" gruppe erst fehler={fe('fahrzeug')} hinweis={fahrzeugeFehlen ? 'Fahrzeuge sind noch nicht eingerichtet: bitte angeben, wie du dabei warst.' : undefined}>
        <div className="bv-segmente ez-wahl" role="group" aria-label="Fahrzeug">
          {liste.map(x => (
            <button key={x.id} type="button" className="bv-seg" aria-pressed={f.fahrzeug_id === x.id} onClick={() => setF({ ...f, fahrzeug_id: x.id, ohne_fahrzeug: '' })}>
              {x.name}{x.funkrufname && <small>{x.funkrufname}</small>}{amEinsatz.includes(x.id) && <em>am Einsatz</em>}
            </button>
          ))}
          {OHNE_FAHRZEUG.map(o => (
            <button key={o.id} type="button" className="bv-seg" aria-pressed={!f.fahrzeug_id && f.ohne_fahrzeug === o.id} onClick={() => setF({ ...f, fahrzeug_id: '', ohne_fahrzeug: o.id })}>{o.name}</button>
          ))}
        </div>
      </Feld>
      <Feld label="Funktion" gruppe fehler={fe('funktion')}>
        <Auswahl value={f.funktion} onChange={v => setF({ ...f, funktion: v })} label="Funktion">
          <option value="">Bitte wählen</option>
          {FUNKTIONEN.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Auswahl>
      </Feld>
      <div className="bv-feld">
        <div className="bv-flaeche">
          <SchalterZeile titel="Unter Atemschutz" unter="Als Atemschutzgeräteträger (Truppführer oder Truppmann)" an={f.atemschutz} onChange={an => setF({ ...f, atemschutz: an, minuten: an ? f.minuten : '' })} />
        </div>
      </div>
      {f.atemschutz && (
        <Feld label="Minuten unter Atemschutz" zusatz="optional" fehler={fe('atemschutz')}>
          <input className="bv-eingabe" type="number" inputMode="numeric" min={0} max={GRENZEN.ATEMSCHUTZ_MAX_MIN} step={1} value={f.minuten} onChange={e => setF({ ...f, minuten: e.target.value })} />
        </Feld>
      )}
      <div className="ez-zeiten">
        <Feld label="Von"><input className="bv-eingabe" type="datetime-local" value={f.von} onChange={e => setF({ ...f, von: e.target.value })} /></Feld>
        <Feld label="Bis" zusatz={dauer || undefined}><input className="bv-eingabe" type="datetime-local" value={f.bis} onChange={e => setF({ ...f, bis: e.target.value })} /></Feld>
      </div>
      {(zeitFehler || fe('zeit')) && <p className="bv-fehltext" role="alert">{zeitFehler || fe('zeit')}</p>}
      {mitBemerkung && (
        <Feld label="Bemerkung" zusatz="optional" fehler={fe('bemerkung')} hinweis="Keine Namen, keine Angaben zu Patienten.">
          <textarea className="bv-eingabe" value={f.bemerkung} maxLength={600} onChange={e => setF({ ...f, bemerkung: e.target.value })} />
        </Feld>
      )}
    </>
  )
}

/** Werte zum Lesen; vergleich: abweichende Werte hervorheben (Angabe gegen geltende Werte). */
export function WerteListe({ w, vergleich, bemerkung }: { w: Partial<AnwesenheitWerte> | null | undefined; vergleich?: Partial<AnwesenheitWerte> | null; bemerkung?: string }) {
  if (!w) return <div className="ez-leer">Keine Angabe gespeichert.</div>
  const fz = (x: Partial<AnwesenheitWerte> | null | undefined) => (x?.fahrzeug_id ? (x.fahrzeug_name || 'Fahrzeug') : (OHNE_FAHRZEUG.find(o => o.id === x?.ohne_fahrzeug)?.name ?? '–'))
  const as = (x: Partial<AnwesenheitWerte> | null | undefined) => (x?.atemschutz ? (Number(x.atemschutz_minuten) ? `Ja, ${x.atemschutz_minuten} Min.` : 'Ja') : 'Nein')
  const zeit = (x: Partial<AnwesenheitWerte> | null | undefined) => zeitraumText(x?.von, x?.bis)
  const dauer = (x: Partial<AnwesenheitWerte> | null | undefined) => { const v = zeitMs(x?.von), b = zeitMs(x?.bis); return v !== null && b !== null && b > v ? dauerText(b - v) : '–' }
  const anders = (f: (x: Partial<AnwesenheitWerte> | null | undefined) => string) => (vergleich ? f(w) !== f(vergleich) : false)
  const zeile = (titel: string, f: (x: Partial<AnwesenheitWerte> | null | undefined) => string) => (
    <React.Fragment key={titel}><dt>{titel}</dt><dd className={anders(f) ? 'anders' : undefined}>{f(w)}</dd></React.Fragment>
  )
  return (
    <dl className="ez-angabe">
      {zeile('Funktion', x => (x?.funktion ? funktionName(x.funktion) : '–'))}
      {zeile('Fahrzeug', fz)}
      {zeile('Atemschutz', as)}
      {zeile('Zeit', zeit)}
      {zeile('Dauer', dauer)}
      {bemerkung ? <><dt>Bemerkung</dt><dd>{bemerkung}</dd></> : null}
    </dl>
  )
}

const FUNKTION_MERKER = (uid: string) => `einsaetze_funktion:${uid}`
export function funktionGemerkt(uid: string): string {
  try { const v = localStorage.getItem(FUNKTION_MERKER(uid)) || ''; return FUNKTIONEN.some(f => f.id === v) ? v : '' } catch { return '' }
}
function funktionMerken(uid: string, f: string) {
  try { localStorage.setItem(FUNKTION_MERKER(uid), f) } catch { /* ohne Speicher: dann eben nicht */ }
}


// ── „Ich war dabei“ ──────────────────────────────────────────────────────────────────────────────

export interface DabeiParameter {
  einsatzId: string
  /** Eigenen Eintrag bearbeiten */
  eintragId: string
  /** Führung: für eine andere Person eintragen */
  fuer: boolean
  person: string
  /** Vorschlag aus dem Protokoll übernommen (einsatz_personen) */
  protokoll: boolean
  funktion: string
  atemschutz: boolean
}

export function DabeiSeite(p: EzProps & { a: DabeiParameter }) {
  const { d, orgName, zurueck, a } = p
  const einsatz = d.einsatzFuer(a.einsatzId)
  const alt = a.eintragId ? d.eigene.find(x => x.id === a.eintragId) || null : null
  const laedt = d.anwesenheit === 'laedt' || (d.fuehrung ? d.einsaetzeLaedt : d.routeStand === 'laedt')
  const titel = a.eintragId ? 'Dein Eintrag' : a.fuer ? 'Person eintragen' : 'Ich war dabei'
  if (d.anwesenheit === 'fehlt') return <Seite titel={titel} unter={orgName} zurueck={zurueck}><NichtEingerichtet was="„Ich war dabei“" oben /></Seite>
  // Eintragen braucht das Grundrecht (Regel Z am Server), auch für die Führung
  if (!p.r.zugang) return <Seite titel={titel} unter={orgName} zurueck={zurueck}><Hinweis oben>Zum Eintragen fehlt dir das Grundrecht. Die Leitung kann es in der Benutzerverwaltung geben.</Hinweis></Seite>
  if (!einsatz || (a.eintragId && !alt)) {
    return (
      <Seite titel={titel} unter={orgName} zurueck={zurueck}>
        <Hinweis oben>{laedt ? 'Wird geladen …' : !einsatz ? 'Diesen Einsatz gibt es nicht oder er liegt zu weit zurück.' : 'Diesen Eintrag gibt es nicht mehr.'}</Hinweis>
      </Seite>
    )
  }
  if (alt && zustand(alt) !== 'offen') return <EintragAnsicht {...p} e={alt} />
  return <DabeiForm key={`${a.einsatzId}:${alt?.id || ''}:${a.person}`} {...p} einsatz={einsatz} alt={alt} />
}

function DabeiForm({ d, user, r, orgName, zurueck, oeffne, ersetze, a, einsatz, alt }: EzProps & { a: DabeiParameter; einsatz: EdEinsatz; alt: EdAnwesenheit | null }) {
  const uid = user?.id || ''
  const [kennung] = useState(() => newId())
  const fuer = a.fuer && r.fuehrung && !alt
  const [person, setPerson] = useState(() => (fuer ? a.person : uid))
  const selbst = person === uid
  // Sanitätsdienst: Beginn und Ende wie in der Dienstliste, solange es zu diesem Einsatz noch keinen eigenen Eintrag gibt
  const ausListe = !alt && !fuer ? offeneZeiten(d.dienstzeiten, d.eigene).find(z => z.einsatz_id === einsatz.id) ?? null : null
  const [f, setF] = useState<WerteForm>(() => {
    const v = alt ? null : ausListe ?? vorbelegung(einsatz, Date.now())
    const basis = formAus(alt, v || undefined)
    if (ausListe) basis.ohne_fahrzeug = 'sonstiges'
    if (!alt) {
      basis.funktion = a.funktion && FUNKTIONEN.some(x => x.id === a.funktion) ? a.funktion : (fuer ? '' : funktionGemerkt(uid))
      basis.atemschutz = a.atemschutz
    }
    return basis
  })
  // Kommt die Dienstliste erst nach dem Öffnen an: nur, solange noch niemand etwas geändert hat
  const [angefasst, setAngefasst] = useState(!!ausListe)
  useEffect(() => {
    if (!ausListe || angefasst) return
    setAngefasst(true)
    setF(x => ({ ...x, von: fuerEingabe(ausListe.von), bis: fuerEingabe(ausListe.bis), ohne_fahrzeug: x.fahrzeug_id ? '' : 'sonstiges' }))
  }, [ausListe, angefasst])
  const [funktionAngefasst, setFunktionAngefasst] = useState(!!alt || !!a.funktion)
  const [bestaetigen, setBestaetigen] = useState(() => fuer && a.person !== uid)
  const [fehler, setFehler] = useState<Fehler>(null)
  const [versucht, setVersucht] = useState(false)
  const [gesendet, setGesendet] = useState<Anfrage[] | null>(null)
  const [andereFremd, setAndereFremd] = useState<EdAnwesenheit[]>([])
  const [mitglieder, setMitglieder] = useState<Mitglied[]>([])
  const [rollen, setRollen] = useState<{ user_id: string; rolle?: string }[]>([])
  /** Standortprüfung: Standort wird gerade bestimmt; Hinweis, wenn das Telefon keinen Standort gibt */
  const [ortet, setOrtet] = useState(false)
  const [geoHinweis, setGeoHinweis] = useState('')

  // Für andere: alle Einträge des Einsatzes (Überschneidung) und die Mitglieder
  useEffect(() => {
    if (!fuer || !d.org) return
    eintraegeDesEinsatzes(d.org, einsatz.id).then(setAndereFremd).catch(() => {})
    void d.mitgliederLaden().then(setMitglieder)
  }, [fuer, d.org, einsatz.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Vorschlag der Funktion aus dem Protokoll (einsatz_personen.rolle)
  useEffect(() => {
    if (alt) return
    const filter = fuer ? pb.filter('einsatz_id = {:e}', { e: einsatz.id }) : pb.filter('einsatz_id = {:e} && user_id = {:u}', { e: einsatz.id, u: uid })
    pb.collection('einsatz_personen').getFullList<{ user_id: string; rolle?: string }>({ filter, fields: 'user_id,rolle', ...pbOptionen() }).then(setRollen).catch(() => {})
  }, [alt, fuer, einsatz.id, uid])
  useEffect(() => {
    if (funktionAngefasst) return
    const v = funktionAusRolle(rollen.find(x => x.user_id === person)?.rolle)
    if (v) setF(x => ({ ...x, funktion: v.funktion, atemschutz: x.atemschutz || v.atemschutz }))
  }, [rollen, person, funktionAngefasst])

  const andere = fuer ? andereFremd : d.eigene.filter(x => x.einsatz_id === einsatz.id)
  const roh = d.einsatzRoh(einsatz.id)
  const probe = istProbe(roh) || (!!alt && eintragIstProbe(alt, d.probeIds))
  const amEinsatz = useMemo(() => einsatzFahrzeuge(roh, d.fahrzeugeAlle).fahrzeuge.map(x => x.id), [roh, d.fahrzeugeAlle])
  // Gruppenführer-Modus: ohne Führung selbst nur als Führer eines Fahrzeugs oder ohne Fahrzeug (der Server prüft dasselbe)
  const gfModus = d.einstellungen.modus === 'gruppenfuehrer'
  const gfSperre = gfModus && !r.fuehrung && selbst && !!f.fahrzeug_id && !!f.funktion && !istFuehrerFunktion(f.funktion)
  // Standortprüfung nur für den neuen eigenen Eintrag ohne Führung (wie am Server)
  const geo = d.einstellungen.geofence
  const geoNoetig = !alt && selbst && !r.fuehrung && geo.an
  const { eingabe, lesefehler } = eingabeVon(f, alt)
  const eingabeVoll = { ...eingabe, id: alt?.id || kennung, einsatz_id: einsatz.id, user_id: person }
  const wer = { id: uid, fuehrung: r.fuehrung }
  const pruefung = pruefeEintrag(eingabeVoll, einsatz, Date.now(), wer, andere)
  // Zeitfehler sofort, sobald beide Zeiten da sind; alles andere nach dem ersten Speichern
  const zeitFehler = lesefehler || (f.von && f.bis && istFehler(pruefung) && feldVonGrund(pruefung.grund) === 'zeit' ? pruefung.fehler : '')

  function setzeWerte(neu: WerteForm) {
    if (neu.funktion !== f.funktion) setFunktionAngefasst(true)
    setAngefasst(true)
    setF(neu)
    setFehler(null)
  }

  async function speichern() {
    if (d.busy) return
    let plan = gesendet
    if (!plan) {
      setVersucht(true)
      if (fuer && !person) { setFehler({ feld: 'person', text: 'Bitte eine Person wählen.' }); return }
      if (lesefehler) { setFehler({ feld: 'zeit', text: lesefehler }); return }
      const pr = pruefeEintrag(eingabeVoll, einsatz, Date.now(), wer, andere)
      if (istFehler(pr)) { setFehler({ feld: feldVonGrund(pr.grund), text: pr.fehler }); return }
      if (gfSperre) { setFehler({ feld: 'funktion', text: TEXT_MODUS_GF }); return }
      const status = !alt && r.fuehrung && bestaetigen ? 'bestaetigt' : 'offen'
      plan = planeEintrag({
        id: alt?.id || kennung, neu: !alt, organization_id: d.org, einsatz_id: einsatz.id, werte: pr.werte, status,
        ausProtokoll: a.protokoll && person === a.person,
      })
      if (geoNoetig) {
        // Einmal abfragen, nur mitschicken; nie speichern oder merken
        setGeoHinweis('')
        setOrtet(true)
        const g = await geraeteStandort()
        setOrtet(false)
        if ('fehler' in g) { setGeoHinweis(geoFehlerText(g.fehler)); d.melden(geoFehlerText(g.fehler), true); return }
        plan = mitStandort(plan, g.pos)
      }
    }
    const status = plan[0].body.status
    const text = alt ? 'Gespeichert.'
      : status === 'bestaetigt' ? (selbst ? 'Eingetragen und bestätigt (selbst bestätigt).' : 'Eingetragen und bestätigt.')
        : selbst ? 'Eingetragen. Wer Einsätze verwaltet, bestätigt deine Zeit.' : 'Eingetragen.'
    const res = await d.ausfuehren(plan, text)
    if (res === 'unklar') { setGesendet(plan); return }
    setGesendet(null)
    if (res === 'ok') {
      if (selbst && f.funktion) funktionMerken(uid, f.funktion)
      // Wer im Gruppenführer-Modus ein Fahrzeug führt, trägt gleich die Besatzung ein
      if (!alt && selbst && gfModus && f.fahrzeug_id && istFuehrerFunktion(f.funktion)) {
        ersetze('besatzung', { id: einsatz.id })
        d.melden('Eingetragen. Jetzt die Besatzung deines Fahrzeugs eintragen.')
      } else zurueck()
    } else if (res === 'fehler' && !alt && selbst) {
      // Abgelehnt (etwa außerhalb des Bereichs oder Einstellungen geändert): Einstellungen neu holen
      void d.ladeEinstellungen()
    }
  }

  async function zurueckziehen() {
    if (!alt || d.busy) return
    if (!confirm('Diesen Eintrag zurückziehen? Er wird gelöscht.')) return
    const res = await d.ausfuehren(planeRueckzug(alt.id), 'Eintrag zurückgezogen.')
    if (res === 'ok') zurueck()
  }

  const fehlerAnzeige = versucht ? fehler : null
  const personName = (id: string) => mitglieder.find(m => m.id === id)?.name || ''
  const unterTitel = [einsatz.unit && einsatz.keyword ? `Nr. ${einsatz.unit}` : '', beginnAnzeige(beginnText(einsatz))].filter(Boolean).join(' · ')
  const nachtragBis = (() => { const b = einsatzBeginn(einsatz).ms; return b === null ? '' : datumBerlin(b + GRENZEN.NACHTRAG_TAGE * TAG) })()

  return (
    <Seite titel={alt ? 'Dein Eintrag' : fuer ? 'Person eintragen' : 'Ich war dabei'} unter={kurzTitel({ nummer: einsatz.unit, stichwort: einsatz.keyword })} zurueck={zurueck}
      reiter={<KopfMeta marken={alt ? [STATUS_NAME[zustand(alt)]] : []} probe={probe} zeit={zeitspanne(beginnTeile(beginnText(einsatz)), einsatz.ende_am)} />}
      leiste={<Leiste titel={fuer ? (personName(person) || 'Person wählen') : kurzTitel({ nummer: einsatz.unit, stichwort: einsatz.keyword })} unter={unterTitel || orgName}
        knopf={gesendet ? 'Erneut senden' : alt ? 'Speichern' : 'Eintragen'} onClick={() => { void speichern() }} laeuft={d.busy || ortet}
        laeuftText={ortet ? 'Standort …' : undefined} />}>
      {probe && <ProbeBand />}
      {gfModus && !r.fuehrung && selbst && !alt && <Hinweis oben>{TEXT_MODUS_GF} Führst du ein Fahrzeug, trägst du danach seine Besatzung ein.</Hinweis>}
      {ausListe && <Hinweis oben>Beginn und Ende sind aus der Dienstliste des Sanitätsdienstes übernommen. Bitte prüfen und bei Bedarf ändern.</Hinweis>}
      <fieldset disabled={!!gesendet || d.busy || ortet} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {fuer && (
          <Feld label="Person" gruppe erst fehler={fehlerAnzeige?.feld === 'person' ? fehlerAnzeige.text : undefined}>
            <Auswahl value={person} onChange={v => { setPerson(v); setFehler(null); if (v === uid) setBestaetigen(false) }} label="Person">
              <option value="">Bitte wählen</option>
              {mitglieder.map(m => <option key={m.id} value={m.id}>{m.id === uid ? `${m.name} (du)` : m.name}</option>)}
              {a.person && !mitglieder.some(m => m.id === a.person) && <option value={a.person}>Person aus dem Protokoll</option>}
            </Auswahl>
          </Feld>
        )}
        <div style={fuer ? { marginTop: 16 } : undefined}>
          <WerteFelder f={f} setF={setzeWerte} fahrzeuge={d.fahrzeuge} fahrzeugeFehlen={d.fahrzeugeStand === 'fehlt'} fehler={fehlerAnzeige} zeitFehler={zeitFehler}
            altFahrzeug={alt?.fahrzeug_id ? { id: alt.fahrzeug_id, name: alt.fahrzeug_name || '' } : null} amEinsatz={amEinsatz} />
        </div>
        {gfSperre && fehlerAnzeige?.feld !== 'funktion' && <p className="bv-hinweis" role="status">Mit Fahrzeug trägst du dich als dessen Führer ein (etwa Gruppenführer oder Fahrzeugführer). Sonst trägt dich der Führer deines Fahrzeugs ein.</p>}
        {r.fuehrung && !alt && (
          <div className="bv-feld">
            <div className="bv-flaeche">
              <SchalterZeile titel="Gleich bestätigen" an={bestaetigen} onChange={setBestaetigen}
                unter={selbst ? 'Deine eigene Zeit: Sie wird als „selbst bestätigt“ vermerkt.' : 'Sonst bleibt der Eintrag offen bis zur Prüfung.'} />
            </div>
          </div>
        )}
      </fieldset>
      {geoNoetig && (
        <div className="ez-geo" role="note">
          <b>Standortprüfung.</b> Beim Eintragen fragt Responda einmal den Standort deines Telefons ab; eintragen geht nur in der Nähe von {standorteText(geo.standorte)}. Gespeichert wird nur, dass du im Bereich warst, nie die Position.
        </div>
      )}
      {geoHinweis && <p className="bv-fehltext" role="alert">{geoHinweis}</p>}
      {!r.fuehrung && !alt && nachtragBis && <Hinweis>Selbst eintragen geht bis {nachtragBis}. Danach hilft, wer Einsätze verwaltet.</Hinweis>}
      {r.fuehrung && alt && (
        <>
          <AbKopf titel="Prüfung" />
          <Buendel>
            <BuendelZeile akzent titel="Prüfen" unter="Bestätigen oder korrigieren" onClick={() => oeffne('anwesenheit', { id: alt.id })} />
          </Buendel>
        </>
      )}
      {alt && (
        <EndeWege hinweis="Solange der Eintrag offen ist, kannst du ihn ändern oder zurückziehen.">
          <button type="button" className="gefahr" disabled={d.busy || !!gesendet} onClick={() => { void zurueckziehen() }}>Eintrag zurückziehen</button>
        </EndeWege>
      )}
    </Seite>
  )
}

/** Ein geprüfter eigener Eintrag zum Lesen (die Einsatzkraft ändert ihn nicht mehr). */
function EintragAnsicht({ d, zurueck, oeffne, r, e }: EzProps & { e: EdAnwesenheit }) {
  const z = zustand(e)
  const k = kurzAusEintrag(e)
  return (
    <Seite titel="Dein Eintrag" unter={kurzTitel(k)} zurueck={zurueck}
      reiter={<KopfMeta marken={[STATUS_NAME[z]]} probe={eintragIstProbe(e, d.probeIds)} zeit={[selbstBestaetigt(e) ? 'selbst bestätigt' : '', zeitraumText(e.von, e.bis)].filter(Boolean).join(' · ')} />}>
      <Abschnitt titel={z === 'korrigiert' ? 'Gilt (korrigiert)' : 'Werte'} erst />
      <div className="bv-flaeche"><WerteListe w={e} vergleich={z === 'korrigiert' ? e.angabe : null} bemerkung={e.bemerkung} /></div>
      {z === 'korrigiert' && e.angabe && <>
        <Abschnitt titel="Deine Angabe" />
        <div className="bv-flaeche"><WerteListe w={e.angabe} /></div>
      </>}
      <Abschnitt titel="Prüfung" />
      <div className="bv-notiz">
        <b>{STATUS_NAME[z]}{e.geprueft_von_name ? ` von ${e.geprueft_von_name}` : ''}</b>
        {e.geprueft_am && <p>am {zeitpunktText(e.geprueft_am)} Uhr</p>}
        {z === 'abgelehnt' && e.pruef_grund && <p>Grund: {e.pruef_grund}</p>}
        {selbstBestaetigt(e) && <p>Selbst bestätigt: Die Führungskraft hat ihre eigene Zeit bestätigt.</p>}
        {vomGruppenfuehrer(e) && <p>Vom Gruppenführer eingetragen{e.eingetragen_von_name ? ` (${e.eingetragen_von_name})` : ''}; gilt sofort als bestätigt.</p>}
        {bereichVon(e as unknown as Record<string, unknown>) && <p>Beim Eintragen im Bereich {bereichVon(e as unknown as Record<string, unknown>)}.</p>}
      </div>
      {r.fuehrung && (
        <Buendel className="eza-nach-feld">
          <BuendelZeile akzent titel="Prüfung ansehen" onClick={() => oeffne('anwesenheit', { id: e.id })} />
        </Buendel>
      )}
      <p className="eza-fuss">Geprüfte Einsatzzeiten sind Nachweise und lassen sich nicht mehr ändern.</p>
    </Seite>
  )
}

// ── Prüfen (Führung) ─────────────────────────────────────────────────────────────────────────────

export function PruefSeite(p: EzProps & { eintragId: string }) {
  const { d, orgName, zurueck, eintragId } = p
  const [e, setE] = useState<EdAnwesenheit | null>(null)
  const [stand, setStand] = useState<'laedt' | 'ok' | 'weg' | 'fehlt' | 'fehler'>('laedt')
  const [andere, setAndere] = useState<EdAnwesenheit[]>([])
  useEffect(() => {
    let aus = false
    pb.collection('einsatz_anwesenheit').getOne<EdAnwesenheit>(eintragId, pbOptionen())
      .then(async x => {
        const l = eintragLesen(x)
        const a = await eintraegeDesEinsatzes(d.org, l.einsatz_id).catch(() => [] as EdAnwesenheit[])
        if (aus) return
        setE(l); setAndere(a); setStand('ok')
      })
      .catch(err => {
        if (aus) return
        const s = (err as { status?: number } | null)?.status
        setStand(s === 403 ? 'fehlt' : s === 404 ? (d.anwesenheit === 'fehlt' ? 'fehlt' : 'weg') : 'fehler')
      })
    return () => { aus = true }
  }, [eintragId, d.org, d.version])
  if (stand !== 'ok' || !e) {
    return (
      <Seite titel="Einsatzzeit prüfen" unter={orgName} zurueck={zurueck}>
        {stand === 'fehlt' ? <NichtEingerichtet was="„Ich war dabei“" oben /> : <Hinweis oben>{stand === 'laedt' ? 'Wird geladen …' : stand === 'weg' ? 'Diesen Eintrag gibt es nicht mehr.' : 'Keine Verbindung: Der Eintrag konnte nicht geladen werden.'}</Hinweis>}
      </Seite>
    )
  }
  return <PruefInhalt key={`${e.id}:${e.updated || ''}`} {...p} e={e} andere={andere} />
}

function PruefInhalt({ d, user, zurueck, e, andere }: EzProps & { e: EdAnwesenheit; andere: EdAnwesenheit[] }) {
  const uid = user?.id || ''
  const eigen = e.user_id === uid
  const z = zustand(e)
  const einsatz = d.einsatzFuer(e.einsatz_id) || kurzAlsEinsatz(kurzAusEintrag(e))
  const angabe = e.angabe || null
  const [f, setF] = useState<WerteForm>(() => formAus(e))
  const [grund, setGrund] = useState(e.pruef_grund || '')
  const [fehler, setFehler] = useState<Fehler>(null)
  const [grundFehler, setGrundFehler] = useState('')
  const { eingabe, lesefehler } = eingabeVon(f, e)
  const eingabeVoll = { ...eingabe, id: e.id, einsatz_id: e.einsatz_id, user_id: e.user_id }
  const pruefung = pruefeEintrag(eingabeVoll, einsatz, Date.now(), { id: uid, fuehrung: true }, andere)
  const zeitFehler = lesefehler || (istFehler(pruefung) && feldVonGrund(pruefung.grund) === 'zeit' ? pruefung.fehler : '')
  const gleich = !istFehler(pruefung) && angabe ? werteGleich(pruefung.werte, angabe) : true
  const unveraendert = !istFehler(pruefung) && werteGleich(pruefung.werte, e) && pruefung.werte.bemerkung === (e.bemerkung || '').trim()
  const verlauf = useMemo(() => [...(e.verlauf || [])].reverse(), [e.verlauf])

  async function senden(plan: Anfrage[], text: string) {
    const res = await d.ausfuehren(plan, text)
    if (res === 'ok') zurueck()
  }
  async function bestaetigen() {
    if (d.busy) return
    if (lesefehler) { setFehler({ feld: 'zeit', text: lesefehler }); return }
    if (istFehler(pruefung)) { setFehler({ feld: feldVonGrund(pruefung.grund), text: pruefung.fehler }); return }
    const g = grund.trim()
    if (g.length > 300) { setGrundFehler('Der Grund ist zu lang (höchstens 300 Zeichen).'); return }
    // Der Grund einer früheren Ablehnung geht nicht als Grund der Bestätigung mit
    const grundMit = g && !(z === 'abgelehnt' && g === (e.pruef_grund || '').trim()) ? g : undefined
    const plan = planePruefung({ id: e.id, user_id: e.user_id, status: 'bestaetigt', werte: unveraendert ? undefined : pruefung.werte, grund: grundMit })
    await senden(plan, gleich ? (eigen ? 'Bestätigt (selbst bestätigt).' : 'Bestätigt.') : 'Korrigiert gespeichert.')
  }
  async function ablehnen() {
    if (d.busy) return
    const g = grund.trim()
    if (g.length < 3) { setGrundFehler('Bitte einen Grund für die Ablehnung eintragen. Die Person sieht ihn.'); return }
    if (g.length > 300) { setGrundFehler('Der Grund ist zu lang (höchstens 300 Zeichen).'); return }
    if (!confirm('Diesen Eintrag ablehnen? Er zählt dann nicht zu den Stunden.')) return
    await senden(planePruefung({ id: e.id, user_id: e.user_id, status: 'abgelehnt', grund: g }), 'Abgelehnt.')
  }
  async function zurueckAufOffen() {
    if (d.busy) return
    const hinweis = e.quelle === 'selbst' && !eigen ? '\n\nDie Angabe der Person gilt dann wieder.' : ''
    if (!confirm(`Den Eintrag wieder auf offen setzen?${hinweis}`)) return
    await senden(planePruefung({ id: e.id, user_id: e.user_id, status: 'offen' }), 'Wieder offen.')
  }

  return (
    <Seite titel={e.user_name || 'Einsatzzeit'} unter={kurzTitel(kurzAusEintrag(e))} zurueck={zurueck}
      reiter={<KopfMeta marken={[STATUS_NAME[z]]} probe={eintragIstProbe(e, d.probeIds)} zeit={[e.einsatz_nummer ? `Nr. ${e.einsatz_nummer}` : '', selbstBestaetigt(e) ? 'selbst bestätigt' : '', zeitraumText(e.von, e.bis)].filter(Boolean).join(' · ')} />}
      leiste={<Leiste titel={e.user_name || 'Einsatzzeit'} unter={gleich ? 'Werte wie angegeben' : 'Werte geändert: wird „korrigiert“'} knopf={gleich ? 'Bestätigen' : 'Korrigiert speichern'} onClick={() => { void bestaetigen() }} laeuft={d.busy} />}>
      {eigen && <Hinweis oben>Das ist dein eigener Eintrag. Bestätigst du ihn, wird er sichtbar als „selbst bestätigt“ vermerkt.</Hinweis>}
      <Abschnitt titel={e.quelle === 'selbst' ? 'Angabe der Person' : 'Angabe beim Eintragen'} erst={!eigen} />
      <div className="bv-flaeche"><WerteListe w={angabe} bemerkung={e.bemerkung} /></div>
      {e.quelle !== 'selbst' && e.eingetragen_von_name && <Hinweis>{vomGruppenfuehrer(e) ? `Vom Gruppenführer eingetragen (${e.eingetragen_von_name}); der Eintrag galt sofort als bestätigt.` : `Eingetragen von ${e.eingetragen_von_name}${e.quelle === 'protokoll' ? ' (laut Protokoll dabei)' : ''}.`}</Hinweis>}
      {bereichVon(e as unknown as Record<string, unknown>) && <Hinweis>Beim Eintragen im Bereich {bereichVon(e as unknown as Record<string, unknown>)} (Standort des Telefons, eine Hürde, kein Beweis).</Hinweis>}

      <Abschnitt titel="Prüfen" />
      <fieldset disabled={d.busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <WerteFelder f={f} setF={x => { setF(x); setFehler(null) }} fahrzeuge={d.fahrzeuge} fahrzeugeFehlen={d.fahrzeugeStand === 'fehlt'} fehler={fehler} zeitFehler={zeitFehler}
          altFahrzeug={e.fahrzeug_id ? { id: e.fahrzeug_id, name: e.fahrzeug_name || '' } : null} />
        <Feld label="Grund" zusatz="beim Ablehnen Pflicht" fehler={grundFehler || undefined} hinweis="Die Person sieht den Grund. Keine Angaben zu Patienten.">
          <textarea className="bv-eingabe" value={grund} maxLength={400} onChange={x => { setGrund(x.target.value); setGrundFehler('') }} />
        </Feld>
      </fieldset>
      {/* Offen: Ablehnen; abgelehnt: Zurück auf offen (und Grund ändern); sonst beides */}
      <EndeWege hinweis={z !== 'abgelehnt' ? 'Ablehnen braucht einen Grund; die Person sieht ihn.' : undefined}>
        {z !== 'abgelehnt' && <button type="button" className="gefahr" disabled={d.busy} onClick={() => { void ablehnen() }}>Ablehnen</button>}
        {z === 'abgelehnt' && grund.trim() !== (e.pruef_grund || '').trim() && <button type="button" className="gefahr" disabled={d.busy} onClick={() => { void ablehnen() }}>Grund ändern</button>}
        {z !== 'offen' && <button type="button" disabled={d.busy} onClick={() => { void zurueckAufOffen() }}>Zurück auf offen</button>}
      </EndeWege>

      {verlauf.length > 0 && <>
        <Abschnitt titel="Verlauf" rechts={verlauf.length} />
        <div className="bv-flaeche ez-verlauf">
          {verlauf.map((v, i) => (
            <div key={`${v.am}:${i}`} className="bv-z">
              <span className={`ez-strich ${v.status}`} aria-hidden="true" />
              <span className="bv-tx">
                <b>{STATUS_NAME[v.status] ?? 'Geändert'}{v.selbst && (v.status === 'bestaetigt' || v.status === 'korrigiert') ? ', selbst bestätigt' : ''}</b>
                <small><span className="ez-zeit">{zeitpunktText(v.am)}</span>{v.wer_name ? ` · ${v.wer_name}` : ''}</small>
                {v.grund && <small>Grund: {v.grund}</small>}
              </span>
            </div>
          ))}
        </div>
      </>}
      <StandHinweis />
    </Seite>
  )
}

function StandHinweis() {
  return <Hinweis>Bestätigt zählt zu den Stunden, korrigiert mit den geänderten Werten; abgelehnt zählt nicht. Die eigene Angabe der Person bleibt erhalten.</Hinweis>
}

