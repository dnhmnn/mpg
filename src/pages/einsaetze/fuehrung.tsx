// Einsätze für die Führung (Leitung, „Einsätze verwalten“, Supervisor): Liste mit „Zu prüfen“, Wege zu „Alarm
// einfügen“, „Neuer Einsatz“, „Ich war dabei“, Stunden-Übersicht und Fahrzeugen; Formular für einen Einsatz (Alarm
// und Ende, ohne Einsatzort: der steht im Bericht) und „Alarm einfügen“ (Entwurf 05.12.2026, 5.1).
import React, { useEffect, useMemo, useState } from 'react'
import { newId } from '../../lib/ids'
import { appFrei } from '../../lib/freigabe'
import { zuPruefen } from '../../lib/einsatzdoku/anwesenheit'
import { alarmtextLesen, ALARMTEXT_MAX } from '../../lib/einsatzdoku/alarmtext'
import { einsatzBeginn, berlinTeile, datumBerlin, fuerEingabe, pbZeit } from '../../lib/einsatzdoku/zeit'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import { datumText, gruppieren, nummerVergeben, neueNummer, organisationenLesen, passt, titel, type Einsatz } from './logik'
import { alarmEinsatz, alarmVorbelegung, beginnAnzeige, einsatzZeiten, istProbe, kurzTitel } from './rechnung'
import { darfEinstellen, MODI } from './einstellung'
import { HerkunftMarke, Sym, ZeilenSym, type EzProps } from './teile'

// ── Liste ────────────────────────────────────────────────────────────────────

export function Liste({ d, user, r, orgName, oeffne, zurHub, geheZu }: EzProps) {
  const [suche, setSuche] = useState('')
  const gruppen = useMemo(() => gruppieren(d.einsaetze.filter(e => passt(e, suche, d.orte[e.id] || ''))), [d.einsaetze, d.orte, suche])
  const pruefen = useMemo(() => zuPruefen(d.offene), [d.offene])
  const jahr = berlinTeile(Date.now()).jahr
  // Probealarme zählen in keiner Statistik (Owner 10.12.2026)
  const echte = d.einsaetze.filter(e => !istProbe(e as unknown as Record<string, unknown>))
  const laufend = echte.filter(e => e.status === 'aktiv').length
  const imJahr = echte.filter(e => { const b = einsatzBeginn(e).ms; return b !== null && berlinTeile(b).jahr === jahr }).length
  const offenZahl = d.offene.filter(e => !d.probeIds.has(e.einsatz_id)).length
  const geladen = !d.einsaetzeLaedt
  const z = (n: number) => (geladen ? String(n) : '–')
  const zahlen = (
    <div className="ez-zahlen">
      <div><small>Laufend</small><b>{z(laufend)}</b><span>{laufend === 1 ? 'Einsatz' : 'Einsätze'}</span></div>
      <div><small>Zu prüfen</small><b>{d.anwesenheit === 'ok' ? String(offenZahl) : '–'}</b><span>{offenZahl === 1 ? 'Einsatzzeit' : 'Einsatzzeiten'}</span></div>
      <div><small>{jahr}</small><b>{z(imJahr)}</b><span>{imJahr === 1 ? 'Einsatz' : 'Einsätze'}</span></div>
    </div>
  )
  return (
    <Seite titel="Einsätze" unter={orgName} zurueck={zurHub} zurueckLabel="Zurück zur Übersicht" reiter={zahlen}
      rechts={<button type="button" className="bv-rund hell" aria-label="Neuer Einsatz" title="Neuer Einsatz" onClick={() => oeffne('neu')}><Icon n="plus" /></button>}>
      <div className="ez-kacheln">
        <button type="button" className="ez-kachel" onClick={() => oeffne('alarm')}>
          <span className="ez-kachel-icon"><Sym n="alarm" /></span><span><b>Alarm einfügen</b><small>Nummer, Stichwort und Zeit aus dem Alarmtext</small></span>
        </button>
        <button type="button" className="ez-kachel" onClick={() => oeffne('neu')}>
          <span className="ez-kachel-icon"><Sym n="plus" /></span><span><b>Neuer Einsatz</b><small>Von Hand anlegen</small></span>
        </button>
        {r.zugang && (
          <button type="button" className="ez-kachel" onClick={() => oeffne('meine')}>
            <span className="ez-kachel-icon"><Sym n="person" /></span><span><b>Ich war dabei</b><small>Deine Einsätze und Stunden</small></span>
          </button>
        )}
        <button type="button" className="ez-kachel" onClick={() => oeffne('uebersicht', { jahr: String(jahr) })}>
          <span className="ez-kachel-icon"><Sym n="stunden" /></span><span><b>Stunden</b><small>Übersicht je Person, CSV, Bescheinigung</small></span>
        </button>
      </div>

      {d.anwesenheit === 'ok' && pruefen.length > 0 && (
        <section>
          <Abschnitt titel="Zu prüfen" rechts={offenZahl} />
          <div className="bv-flaeche">
            {pruefen.map(g => (
              <button key={g.einsatz_id} type="button" className="bv-z" onClick={() => oeffne('einsatz', { id: g.einsatz_id, teil: 'anwesenheit' })}>
                <span className="ez-strich offen" aria-hidden="true" />
                <span className="bv-tx"><b>{kurzTitel(g)}</b><small><span className="ez-zeit">{beginnAnzeige(g.beginn)}</span>{g.nummer && g.stichwort ? ` · Nr. ${g.nummer}` : ''}</small></span>
                <span className="ez-marken">{d.probeIds.has(g.einsatz_id) && <span className="ez-marke probe">Probe</span>}<span className="ez-marke offen">{g.eintraege.length} offen</span></span>
                <Icon n="weiter" className="bv-pfeil" />
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="bv-suche ez-suche" style={{ marginTop: 18 }}>
        <Icon n="suche" />
        <input type="search" placeholder="Nummer, Stichwort, Ort, Organisation" aria-label="Einsätze suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />
        {suche && <button type="button" aria-label="Suche leeren" onClick={() => setSuche('')}><Icon n="kreuz" /></button>}
      </div>
      {d.einsaetzeLaedt ? <Hinweis>Wird geladen …</Hinweis> : !gruppen.length ? (
        <div className="bv-notiz" style={{ marginTop: 14 }}><b>{suche ? 'Nichts gefunden' : 'Noch keine Einsätze'}</b><p>{suche ? 'Anders suchen oder die Suche leeren.' : 'Ein Einsatz entsteht mit „Alarm einfügen“, von Hand oder von selbst, sobald ein Protokoll oder eine Produktausgabe mit Einsatznummer abgeschickt wird.'}</p></div>
      ) : gruppen.map((g) => (
        <section key={g.titel}>
          <Abschnitt titel={g.titel} rechts={g.einsaetze.length} />
          <div className="bv-flaeche">
            {g.einsaetze.map((e) => (
              <button key={e.id} type="button" className="bv-z" onClick={() => oeffne('einsatz', { id: e.id })}>
                <span className={`ez-strich ${e.status}`} aria-hidden="true" />
                <span className="bv-tx"><b>{titel(e)}</b><small>{[datumText(e.alarm_am || e.datum, !!e.alarm_am), e.keyword && e.unit ? `Nr. ${e.unit}` : '', ...organisationenLesen(e.organisationen).slice(0, 2)].filter(Boolean).join(' · ')}</small></span>
                <span className="ez-marken"><HerkunftMarke e={e as unknown as Record<string, unknown>} /></span>
                <Icon n="weiter" className="bv-pfeil" />
              </button>
            ))}
          </div>
        </section>
      ))}

      {(appFrei(user?.organization, 'fahrzeuge') || darfEinstellen(user)) && <>
        <Abschnitt titel="Weiteres" />
        <div className="bv-flaeche">
          {appFrei(user?.organization, 'fahrzeuge') && (
            <button type="button" className="bv-z" onClick={() => geheZu('/fahrzeuge')}>
              <ZeilenSym n="fahrzeug" />
              <span className="bv-tx"><b>Fahrzeuge und Fahrtenbuch</b><small>Fahrten, Kilometer, Mängel</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          )}
          {darfEinstellen(user) && (
            <button type="button" className="bv-z" onClick={() => oeffne('einstellungen')}>
              <ZeilenSym n="pruefen" />
              <span className="bv-tx"><b>Einstellungen</b><small>{d.einstellungenStand === 'fehlt' ? 'Wer einträgt, Standortprüfung, FE2-Anbindung' : `${MODI.find(m => m.id === d.einstellungen.modus)?.name}${d.einstellungen.geofence.an ? ', Standortprüfung an' : ''}${d.einstellungen.fe2?.an ? ', FE2 angebunden' : ''}`}</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          )}
        </div>
      </>}
      <Hinweis>Gleiche Einsatznummer, gleicher Einsatz: Protokolle und Produktausgaben mit der Nummer gehören von selbst dazu.</Hinweis>
    </Seite>
  )
}

// ── Neu und Bearbeiten ───────────────────────────────────────────────────────

export function Formular({ d, user, orgName, einsatz, zurueck, gespeichert }: EzProps & { einsatz: Einsatz | null; gespeichert: (id?: string) => void }) {
  const neu = !einsatz
  const [kennung] = useState(() => newId())
  const [f, setF] = useState(() => ({
    keyword: einsatz?.keyword || '',
    unit: einsatz?.unit || '',
    alarm: fuerEingabe(neu ? pbZeit(Date.now()) : alarmVorbelegung(einsatz)),
    ende: fuerEingabe(einsatz?.ende_am || ''),
    vermerke: einsatz?.interne_vermerke || '',
  }))
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const nurTag = !!einsatz && !einsatz.alarm_am && einsatzBeginn(einsatz).nurTag
  const tag = nurTag ? datumBerlin(einsatzBeginn(einsatz).ms as number) : ''

  async function speichern() {
    if (!user?.organization_id || d.busy) return
    setFehler(null)
    if (!f.keyword.trim() && !f.unit.trim()) { setFehler({ feld: 'keyword', text: 'Bitte ein Stichwort oder eine Einsatznummer eintragen.' }); return }
    if (!neu && !f.unit.trim()) { setFehler({ feld: 'unit', text: 'Die Einsatznummer darf nicht leer sein: Über sie gehören Protokolle und Produktausgaben dazu.' }); return }
    if (nummerVergeben(d.einsaetze, f.unit, einsatz?.id || '')) { setFehler({ feld: 'unit', text: 'Diese Einsatznummer hat schon ein anderer Einsatz.' }); return }
    const z = einsatzZeiten({ alarm: f.alarm, ende: f.ende }, einsatz ? { alarm_am: alarmVorbelegung(einsatz), ende_am: einsatz.ende_am } : null, Date.now(), neu)
    if ('fehler' in z) { setFehler({ feld: z.feld, text: z.fehler }); return }
    const daten: Record<string, unknown> = {
      keyword: f.keyword.trim(),
      unit: f.unit.trim() || neueNummer(new Date(), Math.random, d.einsaetze),
      interne_vermerke: f.vermerke.trim(),
      ende_am: z.ende,
    }
    // Ist die Alarmzeit gesetzt, gilt sie auch als Datum (Sortierung, Gruppen, Abgleich mit Protokollen)
    if (z.alarm) { daten.alarm_am = z.alarm; daten.datum = z.alarm } else if (einsatz?.alarm_am) daten.alarm_am = ''
    if (neu) {
      const r = await d.ausfuehren([{ collection: 'einsaetze', aktion: 'create', id: kennung, body: { ...daten, status: 'aktiv', herkunft: 'hand', organization_id: user.organization_id } }], 'Einsatz angelegt.')
      if (r === 'ok') {
        d.setEinsaetze(l => (l.some(x => x.id === kennung) ? l : [{ ...(daten as unknown as Einsatz), id: kennung, status: 'aktiv', organization_id: user.organization_id || '', created: pbZeit(Date.now()) }, ...l]))
        gespeichert(kennung)
      }
    } else {
      const r = await d.ausfuehren([{ collection: 'einsaetze', aktion: 'update', id: einsatz.id, body: daten }], 'Gespeichert.')
      if (r === 'ok') gespeichert()
    }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setF((x) => ({ ...x, [k]: e.target.value })); setFehler(null) }
  const fe = (feld: string) => (fehler?.feld === feld ? fehler.text : undefined)
  return (
    <Seite titel={neu ? 'Neuer Einsatz' : 'Einsatz bearbeiten'} unter={orgName} zurueck={zurueck}
      leiste={<Leiste titel={neu ? (f.keyword.trim() || 'Neuer Einsatz') : titel(einsatz)} knopf={neu ? 'Anlegen' : 'Speichern'} onClick={() => { void speichern() }} laeuft={d.busy} />}>
      <Feld label="Stichwort" erst fehler={fe('keyword')}><input className="bv-eingabe" value={f.keyword} onChange={set('keyword')} placeholder="z. B. B3 Wohnungsbrand" /></Feld>
      <Feld label="Einsatznummer" fehler={fe('unit')} hinweis={neu ? 'Leer lassen: Responda vergibt eine. Protokolle und Produktausgaben mit derselben Nummer gehören dann von selbst dazu.' : 'Protokolle und Produktausgaben mit derselben Nummer gehören von selbst dazu.'}>
        <input className="bv-eingabe" value={f.unit} onChange={set('unit')} placeholder="z. B. 2026-0417" autoCapitalize="none" />
      </Feld>
      <div className="ez-zeiten">
        <Feld label="Alarm" zusatz={neu ? undefined : 'optional'} fehler={fe('alarm')} hinweis={nurTag ? `Bekannt ist nur der Tag (${tag}). Trag die Alarmzeit ein, wenn du sie kennst.` : undefined}>
          <input className="bv-eingabe" type="datetime-local" value={f.alarm} onChange={set('alarm')} />
        </Feld>
        <Feld label="Ende" zusatz="optional" fehler={fe('ende')}><input className="bv-eingabe" type="datetime-local" value={f.ende} onChange={set('ende')} /></Feld>
      </div>
      <Feld label="Vermerke" zusatz="optional" hinweis="Keine Namen, keine Angaben zu Patienten. Den Einsatzort trägst du im Bericht ein."><textarea className="bv-eingabe" value={f.vermerke} onChange={set('vermerke')} /></Feld>
    </Seite>
  )
}

// ── Alarm einfügen ───────────────────────────────────────────────────────────
// Der eingefügte Text liegt nur im Zustand dieser Seite: nie gesendet, nie gemerkt; beim Verlassen ist er mit
// der Seite weg, nach dem Anlegen wird er geleert.
// Übernommen werden nur Nummer, Stichwort und Alarmzeit (alarmtextLesen); alles bleibt vor dem Anlegen änderbar.

export function AlarmSeite({ d, user, orgName, zurueck, ersetze }: EzProps) {
  const [text, setText] = useState('')
  const [kennung] = useState(() => newId())
  const gelesen = useMemo(() => alarmtextLesen(text, Date.now()), [text])
  const [f, setF] = useState({ nummer: '', stichwort: '', alarm: '' })
  const [angefasst, setAngefasst] = useState({ nummer: false, stichwort: false, alarm: false })
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)

  // Erkanntes übernehmen, solange das Feld nicht von Hand geändert ist
  useEffect(() => {
    setF(x => ({
      nummer: angefasst.nummer ? x.nummer : gelesen.nummer,
      stichwort: angefasst.stichwort ? x.stichwort : gelesen.stichwort,
      alarm: angefasst.alarm ? x.alarm : (gelesen.alarmMs !== null ? fuerEingabe(pbZeit(gelesen.alarmMs)) : ''),
    }))
  }, [gelesen]) // eslint-disable-line react-hooks/exhaustive-deps

  const vorhanden = f.nummer.trim() ? d.einsaetze.find(e => nummerVergeben([e], f.nummer)) : undefined

  async function anlegen() {
    if (!user?.organization_id || d.busy) return
    setFehler(null)
    const a = alarmEinsatz(f, d.einsaetze, Date.now())
    if ('fehler' in a) { setFehler({ feld: a.feld, text: a.fehler }); return }
    const r = await d.ausfuehren([{ collection: 'einsaetze', aktion: 'create', id: kennung, body: { ...a.daten, organization_id: user.organization_id } }], 'Einsatz angelegt.')
    if (r === 'ok') {
      setText('')
      d.setEinsaetze(l => (l.some(x => x.id === kennung) ? l : [{ ...a.daten, id: kennung, organization_id: user.organization_id || '', created: pbZeit(Date.now()) } as Einsatz, ...l]))
      ersetze('einsatz', { id: kennung })
    }
  }
  const setze = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value
    setF(x => ({ ...x, [k]: v }))
    setAngefasst(x => ({ ...x, [k]: true }))
    setFehler(null)
  }
  const fe = (feld: string) => (fehler?.feld === feld ? fehler.text : undefined)
  const hinweise = text.trim() ? gelesen.hinweise : []

  return (
    <Seite titel="Alarm einfügen" unter={orgName} zurueck={zurueck}
      leiste={<Leiste titel={f.stichwort.trim() || (f.nummer.trim() ? `Einsatz ${f.nummer.trim()}` : 'Neuer Einsatz')} unter={vorhanden ? 'Nummer gibt es schon' : 'Nur Nummer, Stichwort und Zeit'} knopf="Einsatz anlegen" onClick={() => { void anlegen() }} laeuft={d.busy} disabled={!!vorhanden} />}>
      <Hinweis oben>Responda alarmiert nicht. Hier legst du einen Einsatz aus einem Alarmtext an, den du schon hast.</Hinweis>
      <Feld label="Alarmtext einfügen" erst hinweis="Nur Nummer, Stichwort und Alarmzeit werden übernommen. Der Rest wird verworfen und nirgends gespeichert.">
        <textarea className="bv-eingabe ez-alarmtext" value={text} maxLength={ALARMTEXT_MAX + 1000} onChange={e => setText(e.target.value)}
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder="Text aus SMS, Pager oder E-Mail der Leitstelle" />
      </Feld>
      {text && <div className="ez-knoepfe"><button type="button" className="bv-knopf" onClick={() => setText('')}>Text leeren</button></div>}

      <Abschnitt titel="Erkannt" />
      {hinweise.length > 0 && (
        <div className="bv-notiz" style={{ marginBottom: 4 }}>{hinweise.map(h => <p key={h.code}>{h.text}</p>)}</div>
      )}
      <div className="ez-erkannt">
        <Feld label="Einsatznummer" fehler={fe('nummer')} hinweis={vorhanden ? undefined : 'Leer lassen: Responda vergibt eine.'}>
          <input className="bv-eingabe" value={f.nummer} onChange={setze('nummer')} autoCapitalize="none" autoComplete="off" />
        </Feld>
        {vorhanden && (
          <div className="bv-flaeche" style={{ marginTop: 8 }}>
            <button type="button" className="bv-z akzent" onClick={() => ersetze('einsatz', { id: vorhanden.id })}>
              <span className="bv-tx"><b>Zum Einsatz {titel(vorhanden)}</b><small>Diese Nummer gibt es schon, er wird nicht doppelt angelegt.</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          </div>
        )}
        <Feld label="Stichwort" fehler={fe('stichwort')}><input className="bv-eingabe" value={f.stichwort} onChange={setze('stichwort')} autoComplete="off" /></Feld>
        <Feld label="Alarmzeit" fehler={fe('alarm')}><input className="bv-eingabe" type="datetime-local" value={f.alarm} onChange={setze('alarm')} /></Feld>
      </div>
    </Seite>
  )
}
