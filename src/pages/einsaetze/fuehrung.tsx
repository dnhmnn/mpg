// Einsätze für die Führung (Leitung, „Einsätze verwalten“, Supervisor): Liste mit „Zu prüfen“, Wege zu „Alarm
// einfügen“, „Neuer Einsatz“, „Ich war dabei“, Stunden-Übersicht und Fahrzeugen; Formular für einen Einsatz (Alarm
// und Ende, ohne Einsatzort: der steht im Bericht) und „Alarm einfügen“ (Entwurf 05.12.2026, 5.1).
import React, { useEffect, useMemo, useState } from 'react'
import { newId } from '../../lib/ids'
import { appFrei } from '../../lib/freigabe'
import { zuPruefen } from '../../lib/einsatzdoku/anwesenheit'
import { alarmtextLesen, ALARMTEXT_MAX } from '../../lib/einsatzdoku/alarmtext'
import { einsatzBeginn, berlinTeile, datumBerlin, fuerEingabe, pbZeit } from '../../lib/einsatzdoku/zeit'
import { Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import { nummerVergeben, neueNummer, titel, type Einsatz } from './logik'
import { alarmEinsatz, alarmVorbelegung, einsatzFahrzeuge, einsatzZeiten, herkunftMarke, istProbe } from './rechnung'
import { darfEinstellen } from './einstellung'
import { Sym, type EzProps } from './teile'
import {
  archivBloecke, archivZeile, aufmacherText, einsaetzeText, einsatzTeile, einstellungenKurz, fuehrungReihen, fuehrungStart, fuehrungSuche, karteMonat, kartePruefen,
  pruefenKopf, REIHE_MAX, seitText, weitereText, type MonatZustand,
} from './start'
import { AbKopf, Aufmacher, AuchLaufend, Buendel, BuendelZeile, Karte, KopfZahlen, Reihe, TagFeld, Werkzeug, Werkzeuge, ZeilenIcon } from './tiefe'

// ── Liste ────────────────────────────────────────────────────────────────────
// Entwurf A mit Tiefe (Owner, 11.12.2026; Vorbild ARTE Mediathek): oben groß der laufende Einsatz (Aufmacher, darunter
// „Auch laufend“), vier Werkzeuge, die Reihen „Zu prüfen“ und der neueste Monat zum seitlichen Wischen, darunter das
// Archiv mit Suche und Monaten (zugeklappt als Bündel), dann „Weiteres“. Was wo steht, rechnet start.ts.

/** Ein Einsatz als Zeile im Archiv: Tag wie im Kalender, Uhrzeit und Nummer, Herkunft und Stand als Marke. */
function ArchivEintrag({ e, onClick }: { e: Einsatz; onClick: () => void }) {
  const a = archivZeile(e)
  const marke = a.marke || a.laeuft || a.abgebrochen
    ? <span className="ez-marken">
        {a.laeuft && <span className="ez-marke offen">Läuft</span>}
        {a.abgebrochen && <span className="ez-marke">Abgebrochen</span>}
        {a.marke && <span className={`ez-marke ${a.marke === 'Probe' ? 'probe' : 'fe2'}`}>{a.marke}</span>}
      </span>
    : undefined
  return <BuendelZeile vorn={<TagFeld wochentag={a.wochentag} tag={a.tag} />} titel={a.titel} unter={a.unter} marke={marke} aus={a.abgebrochen} label={a.label} onClick={onClick} />
}

export function Liste({ d, user, r, orgName, oeffne, zurHub, geheZu }: EzProps) {
  const [suche, setSuche] = useState('')
  const [gewaehlt, setGewaehlt] = useState<Record<string, MonatZustand>>({})
  const [monatAlle, setMonatAlle] = useState(false)
  const [pruefenAlle, setPruefenAlle] = useState(false)
  const jetzt = Date.now()
  const m = useMemo(() => fuehrungStart(d.einsaetze), [d.einsaetze])
  const treffer = useMemo(() => (suche.trim() ? fuehrungSuche(d.einsaetze, suche, d.orte) : null), [d.einsaetze, d.orte, suche])
  const bloecke = useMemo(() => archivBloecke(treffer ?? m.archiv, gewaehlt, !!treffer), [treffer, m.archiv, gewaehlt])
  const pruefen = useMemo(() => zuPruefen(d.offene), [d.offene])
  // Titel und Nummer der Karten „Zu prüfen“ aus dem Einsatz selbst (die Kopie am Eintrag ist bei langen Stichwörtern leer)
  const einsatzVon = useMemo(() => new Map(d.einsaetze.map(e => [e.id, e])), [d.einsaetze])
  const jahr = berlinTeile(jetzt).jahr
  // Probealarme zählen in keiner Statistik (Owner 10.12.2026)
  const echte = d.einsaetze.filter(e => !istProbe(e as unknown as Record<string, unknown>))
  const laufend = echte.filter(e => e.status === 'aktiv').length
  const imJahr = echte.filter(e => { const b = einsatzBeginn(e).ms; return b !== null && berlinTeile(b).jahr === jahr }).length
  const offenZahl = d.offene.filter(e => !d.probeIds.has(e.einsatz_id)).length
  const pruefenZahl = pruefen.reduce((n, g) => n + g.eintraege.length, 0)
  const geladen = !d.einsaetzeLaedt
  const z = (n: number) => (geladen ? String(n) : '–')
  const reihen = fuehrungReihen({ pruefen: pruefen.length, anwesenheitGeladen: d.anwesenheit === 'ok', einsaetze: d.einsaetze.length, suche: !!suche.trim() })
  const setze = (schluessel: string, zu: MonatZustand) => setGewaehlt(g => ({ ...g, [schluessel]: zu }))
  const zumEinsatz = (id: string, teil?: string) => oeffne('einsatz', { id, ...(teil ? { teil } : {}) })
  const fahrzeugeFrei = appFrei(user?.organization, 'fahrzeuge')

  const kopf = (
    <KopfZahlen zahlen={[
      { wert: z(laufend), name: 'Laufend' },
      { wert: d.anwesenheit === 'ok' ? String(offenZahl) : '–', name: 'Zu prüfen' },
      { wert: z(imJahr), name: 'Einsätze' },
    ]} />
  )

  let aufmacher: React.ReactNode = null
  if (geladen && m.aufmacher) {
    const e = m.aufmacher
    const roh = e as unknown as Record<string, unknown>
    const fz = einsatzFahrzeuge(roh, d.fahrzeugeAlle)
    const a = aufmacherText({
      t: einsatzTeile(e), jetzt, stichwort: e.keyword, nummer: e.unit, fe2: herkunftMarke(roh) === 'FE2',
      fahrzeuge: [...fz.fahrzeuge.map(f => f.funkrufname || f.name), ...fz.unbekannt],
      offen: d.anwesenheit === 'ok' ? d.offene.filter(x => x.einsatz_id === e.id).length : 0,
    })
    const name = titel(e)
    const auch = m.auch
    aufmacher = (
      <>
        <Aufmacher kicker={a.kicker} zusatz={a.zusatz} probe={istProbe(roh)} code={a.code} rest={a.rest} zeile={a.zeile} label={`Läuft: ${name}`}
          vor={{ text: 'Öffnen', label: `${name} öffnen`, onClick: () => zumEinsatz(e.id) }}
          leise={{ text: 'Anwesenheit', label: `Anwesenheit bei ${name}`, onClick: () => zumEinsatz(e.id, 'anwesenheit') }} />
        {auch && <AuchLaufend titel={titel(auch)} seit={seitText(einsatzTeile(auch), jetzt)} weitere={m.weitere} onClick={() => zumEinsatz(auch.id)} />}
      </>
    )
  }

  return (
    <Seite titel="Einsätze" unter={`${orgName} · ${jahr}`} zurueck={zurHub} zurueckLabel="Zurück zur Übersicht" reiter={kopf}>
      {aufmacher}

      <Werkzeuge>
        <Werkzeug sym={<Sym n="alarm" />} text="Alarm einfügen" onClick={() => oeffne('alarm')} />
        <Werkzeug sym={<Sym n="plus" />} text="Neuer Einsatz" onClick={() => oeffne('neu')} />
        {r.zugang && <Werkzeug sym={<Sym n="person" />} text="Ich war dabei" onClick={() => oeffne('meine')} />}
        <Werkzeug sym={<Sym n="stunden" />} text="Stunden" onClick={() => oeffne('uebersicht', { jahr: String(jahr) })} />
      </Werkzeuge>

      {reihen.pruefen === 'reihe' && (
        <Reihe titel="Zu prüfen" zahl={`${pruefenZahl} ${pruefenZahl === 1 ? 'Einsatzzeit' : 'Einsatzzeiten'}`}
          alle={{ n: pruefen.length, an: pruefenAlle, setzen: setPruefenAlle, liste: () => pruefen.map(g => {
            const x = kartePruefen(g, d.probeIds.has(g.einsatz_id), einsatzVon.get(g.einsatz_id))
            const t = pruefenKopf(g, einsatzVon.get(g.einsatz_id)).t
            return (
              <BuendelZeile key={g.einsatz_id} vorn={<TagFeld wochentag={t?.wochentag} tag={t?.tag || '–'} />} titel={x.titel} unter={[t?.zeit ? `${t.zeit} Uhr` : '', x.zeile].filter(Boolean).join(' · ')}
                marke={x.ton === 'probe' ? <span className="ez-marke probe">Probe</span> : undefined} wert={`${x.zahl} offen`} label={x.label}
                onClick={() => zumEinsatz(g.einsatz_id, 'anwesenheit')} />
            )
          }) }}>
          {pruefen.slice(0, REIHE_MAX).map(g => <Karte key={g.einsatz_id} k={kartePruefen(g, d.probeIds.has(g.einsatz_id), einsatzVon.get(g.einsatz_id))} onClick={() => zumEinsatz(g.einsatz_id, 'anwesenheit')} />)}
        </Reihe>
      )}

      {!geladen ? <><AbKopf titel="Einsätze" /><Hinweis>Wird geladen …</Hinweis></>
        : reihen.monat === 'leer' ? (
          <><AbKopf titel="Einsätze" /><p className="eza-leer">Noch keine Einsätze. Ein Einsatz entsteht mit „Alarm einfügen“, von Hand oder von selbst, sobald ein Protokoll oder eine Produktausgabe mit Einsatznummer abgeschickt wird.</p></>
        ) : reihen.monat === 'reihe' && m.reihe ? (
          <Reihe titel={m.reihe.titel} zahl={m.reihe.einsaetze.length}
            alle={{ n: m.reihe.einsaetze.length, an: monatAlle, setzen: setMonatAlle, liste: () => m.reihe!.einsaetze.map(e => <ArchivEintrag key={e.id} e={e} onClick={() => zumEinsatz(e.id)} />) }}>
            {m.reihe.karten.map(e => <Karte key={e.id} k={karteMonat(e)} onClick={() => zumEinsatz(e.id)} />)}
          </Reihe>
        ) : null}

      {geladen && reihen.archiv && (
        <section className="eza-sektion" aria-labelledby="eza-archiv">
          <AbKopf id="eza-archiv" titel="Archiv" />
          <div className="bv-suche eza-suche">
            <Icon n="suche" />
            <input type="search" placeholder="Nummer, Stichwort, Ort" aria-label="Einsätze suchen (Nummer, Stichwort, Ort, Organisation)" value={suche} onChange={(e) => setSuche(e.target.value)} />
            {suche && <button type="button" aria-label="Suche leeren" onClick={() => setSuche('')}><Icon n="kreuz" /></button>}
          </div>
          {treffer && !treffer.length && <p className="eza-leer eza-leer-suche">Nichts gefunden. Anders suchen oder die Suche leeren.</p>}
          {bloecke.map(b => b.art === 'zu' ? (
            <Buendel key={`zu:${b.monate[0].schluessel}`} className="eza-monate">
              {b.monate.map(mo => (
                <BuendelZeile key={mo.schluessel} titel={mo.titel} wert={einsaetzeText(mo.einsaetze.length)} wertStill offen={false}
                  label={`${mo.titel}, ${einsaetzeText(mo.einsaetze.length)}, aufklappen`} onClick={() => setze(mo.schluessel, 'voll')} />
              ))}
            </Buendel>
          ) : (
            <section key={`auf:${b.monat.schluessel}`} className="eza-monat-block" aria-label={b.monat.titel}>
              {treffer
                ? <div className="eza-monat"><span>{b.monat.titel}</span><em>{b.monat.einsaetze.length}</em></div>
                : (
                  <button type="button" className="eza-monat" aria-expanded="true" aria-label={`${b.monat.titel}, ${einsaetzeText(b.monat.einsaetze.length)}, zuklappen`} onClick={() => setze(b.monat.schluessel, 'zu')}>
                    <span>{b.monat.titel}</span><em>{b.monat.einsaetze.length}</em><Icon n="runter" />
                  </button>
                )}
              <Buendel>
                {b.zeigen.map(e => <ArchivEintrag key={e.id} e={e} onClick={() => zumEinsatz(e.id)} />)}
                {b.weitere > 0 && <BuendelZeile akzent vorn={<TagFeld />} titel={weitereText(b.monat, b.weitere)} onClick={() => setze(b.monat.schluessel, 'voll')} />}
              </Buendel>
            </section>
          ))}
        </section>
      )}

      <AbKopf titel="Weiteres" />
      <Buendel className="umbruch">
        {fahrzeugeFrei && (
          <BuendelZeile vorn={<ZeilenIcon><Sym n="fahrzeug" /></ZeilenIcon>} titel="Fahrzeuge und Fahrtenbuch" onClick={() => geheZu('/fahrzeuge')} />
        )}
        <BuendelZeile vorn={<ZeilenIcon><Sym n="liste" /></ZeilenIcon>} titel="Übersicht und Bescheinigungen" unter="Stunden je Person, CSV" onClick={() => oeffne('uebersicht', { jahr: String(jahr) })} />
        {darfEinstellen(user) && (
          <BuendelZeile vorn={<ZeilenIcon><Sym n="pruefen" /></ZeilenIcon>} titel="Einstellungen"
            unter={einstellungenKurz(d.einstellungen, d.einstellungenStand === 'fehlt')}
            onClick={() => oeffne('einstellungen')} />
        )}
      </Buendel>
      <p className="eza-fuss">Protokolle und Produktausgaben mit derselben Einsatznummer gehören von selbst dazu.</p>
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

      <AbKopf titel="Erkannt" />
      {hinweise.length > 0 && (
        <div className="bv-notiz" style={{ marginBottom: 4 }}>{hinweise.map(h => <p key={h.code}>{h.text}</p>)}</div>
      )}
      <div className="ez-erkannt">
        <Feld label="Einsatznummer" fehler={fe('nummer')} hinweis={vorhanden ? undefined : 'Leer lassen: Responda vergibt eine.'}>
          <input className="bv-eingabe" value={f.nummer} onChange={setze('nummer')} autoCapitalize="none" autoComplete="off" />
        </Feld>
        {vorhanden && (
          <Buendel className="umbruch eza-nach-feld">
            <BuendelZeile akzent titel={`Zum Einsatz ${titel(vorhanden)}`} unter="Diese Nummer gibt es schon, er wird nicht doppelt angelegt." onClick={() => ersetze('einsatz', { id: vorhanden.id })} />
          </Buendel>
        )}
        <Feld label="Stichwort" fehler={fe('stichwort')}><input className="bv-eingabe" value={f.stichwort} onChange={setze('stichwort')} autoComplete="off" /></Feld>
        <Feld label="Alarmzeit" fehler={fe('alarm')}><input className="bv-eingabe" type="datetime-local" value={f.alarm} onChange={setze('alarm')} /></Feld>
      </div>
    </Seite>
  )
}
