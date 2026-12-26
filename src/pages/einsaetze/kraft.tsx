// Einsätze für Einsatzkräfte (Grundrecht dashboard; Owner 05.12.2026): eigene Einsätze, „Ich war dabei“, eigene
// Stunden. Keine Adresse, kein Bericht, keine fremden Einträge: Einsätze kommen nur aus der Route
// GET /api/responda/einsatzdoku/einsaetze (Nummer, Stichwort, Beginn, Ende, Status), Einträge nur die eigenen.
// Die Führung sieht dieselbe Seite unter „Ich war dabei“ (?seite=meine) für sich selbst.
// Owner 10.12.2026: Probealarme stehen mit Marke „Probe“ da und zählen in keiner Stunde; am Einsatz die Fahrzeuge mit
// Funkrufnamen; im Gruppenführer-Modus „Besatzung eintragen“ für den, der ein Fahrzeug führt.
import React, { useMemo, useState } from 'react'
import { zumEintragen, zustand, selbstBestaetigt } from '../../lib/einsatzdoku/anwesenheit'
import { eigeneEinsaetze, stundenJeJahr, type EinsatzZeile } from '../../lib/einsatzdoku/stunden'
import { GRENZEN, type EdEinsatzKurz } from '../../lib/einsatzdoku/typen'
import { berlinTeile, einsatzBeginn, TAG, zeitMs } from '../../lib/einsatzdoku/zeit'
import { appFrei } from '../../lib/freigabe'
import { Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { STATUS_TEXT, type EinsatzStatus } from './logik'
import { einsatzFahrzeuge, fahrzeugAnzeige, fuehrerEintrag, istProbe, kurzAusEintrag, kurzTitel, ohneProbe, stundenKurz } from './rechnung'
import { DienstVorschlag, vorschlagVon } from './sanitaet'
import { FahrzeugeAmEinsatz, KeineVerbindung, NichtEingerichtet, ProbeBand, StandMarke, STATUS_NAME, Sym, type EzProps } from './teile'
import { aufmacherText, beginnTeile, deineZeile, eintragenBis, karteDeine, karteEintragen, kraftReihen, kraftStart, REIHE_MAX, seitText } from './start'
import { eigeneZeile, nachMonat, tagVon, zeitspanne } from './ansicht'
import {
  AbKopf, Aufmacher, AuchLaufend, Buendel, BuendelZeile, Gruppe, Karte, KopfMeta, KopfZahlen, PersonEintrag, PlusWeg, Reihe, TagFeld, ZeilenIcon, type Aktion,
} from './tiefe'

const heuteJahr = () => berlinTeile(Date.now()).jahr

/**
 * Einsätze mit eigener Zeit (Stunden, Übersicht einer Person) je Monat: Tag wie im Kalender, Zeit bestätigt und offen,
 * Atemschutz, Uhrzeit; Stand als Marke, abgelehnte grau. probe: Kennungen der Probealarme.
 */
export function EinsatzZeilen({ zeilen, oeffne, probe }: { zeilen: EinsatzZeile[]; oeffne: (id: string) => void; probe?: ReadonlySet<string> }) {
  return (
    <>
      {nachMonat(zeilen, z => z.beginn).map((m, i) => (
        <section key={m.schluessel} className="eza-monat-block" aria-label={m.titel}>
          <div className={`eza-monat${i === 0 ? ' erst' : ''}`}><span>{m.titel}</span><em>{m.eintraege.length}</em></div>
          <Buendel className="umbruch">
            {m.eintraege.map(z => {
              const x = deineZeile(z)
              const p = !!probe && (probe.has(z.einsatz_id) || z.eintraege.some(e => (e as { einsatz_probe?: unknown }).einsatz_probe === true))
              return (
                <BuendelZeile key={x.id} vorn={<TagFeld wochentag={x.wochentag} tag={x.tag} />} titel={x.titel} unter={x.unter} aus={x.status === 'abgelehnt'}
                  marke={<StandMarke status={x.status} selbst={x.selbst} probe={p} />} label={x.label} onClick={() => oeffne(z.einsatz_id)} />
              )
            })}
          </Buendel>
        </section>
      ))}
    </>
  )
}

// ── Start ────────────────────────────────────────────────────────────────────
// Entwurf A mit Tiefe (Owner, 11.12.2026; Vorbild ARTE Mediathek): oben groß der laufende Einsatz, in den man sich
// noch eintragen kann (Aufmacher, darunter „Auch laufend“), dann die Reihen „Zum Eintragen“ und „Deine Einsätze“ zum
// seitlichen Wischen, darunter „Stunden“. Was wo steht, rechnet start.ts (kraftStart, kraftReihen, Karten).

export function KraftStart({ d, user, orgName, oeffne, zurueck, zurHub, eigeneSicht }: EzProps & { eigeneSicht?: boolean }) {
  const uid = user?.id || ''
  const jahr = heuteJahr()
  const jetzt = Date.now()
  const [alleDeine, setAlleDeine] = useState(false)
  const [alleEintragen, setAlleEintragen] = useState(false)
  // Probealarme zählen in keiner Stunde und keiner Zahl
  const echte = useMemo(() => ohneProbe(d.eigene, d.probeIds), [d.eigene, d.probeIds])
  const s = useMemo(() => stundenJeJahr(echte, jahr), [echte, jahr])
  const offen = echte.filter(e => zustand(e) === 'offen').length
  // Der Vorschlag aus der Dienstliste steht oben für sich; sein Einsatz dann nicht noch einmal darunter
  const vorschlag = vorschlagVon(d)
  const kurz = useMemo(() => (vorschlag ? d.kurz.filter(k => k.id !== vorschlag.einsatz_id) : d.kurz), [d.kurz, vorschlag?.einsatz_id]) // eslint-disable-line react-hooks/exhaustive-deps
  const eintragen = useMemo(() => zumEintragen(kurz, d.eigene, jetzt, uid), [kurz, d.eigene, uid]) // eslint-disable-line react-hooks/exhaustive-deps
  const zeilen = useMemo(() => [...eigeneEinsaetze(d.eigene, jahr), ...eigeneEinsaetze(d.eigene, jahr - 1)].slice(0, 30), [d.eigene, jahr])
  const m = useMemo(() => kraftStart({ kurz, eigene: d.eigene, eintragen, uid, jetzt, probeIds: d.probeIds }), [kurz, d.eigene, eintragen, uid, d.probeIds]) // eslint-disable-line react-hooks/exhaustive-deps
  const geladen = d.anwesenheit === 'ok'
  const einsaetzeLaden = !geladen || (!d.fuehrung && d.routeStand === 'laedt') || (d.fuehrung && d.einsaetzeLaedt)
  const einsaetzeFehler = !d.fuehrung && d.routeStand === 'fehler'
  const z = (t: string) => (geladen ? t : '–')
  const istProbeK = (k: EdEinsatzKurz) => k.probe === true || d.probeIds.has(k.id)
  const istProbeZ = (zl: EinsatzZeile) => d.probeIds.has(zl.einsatz_id) || zl.eintraege.some(e => (e as { einsatz_probe?: unknown }).einsatz_probe === true)
  const zumEinsatz = (id: string) => oeffne('einsatz', { id, ...(d.fuehrung ? { teil: 'anwesenheit' } : {}) })
  const aufmacherZeigen = !einsaetzeLaden && !einsaetzeFehler && !!m.aufmacher
  const reihen = kraftReihen({ zumEintragen: m.zumEintragen.length, deine: zeilen.length, aufmacherOffen: !!vorschlag || (aufmacherZeigen && !m.eingetragen) })

  const kopf = (
    <KopfZahlen zahlen={[
      { wert: z(stundenKurz(s.bestaetigtMs)), name: 'Stunden' },
      { wert: z(String(offen)), name: 'Offen' },
      { wert: z(String(s.einsaetze)), name: 'Einsätze' },
    ]} />
  )
  const routeFehlt = !d.fuehrung && d.routeStand === 'fehlt'

  let aufmacher: React.ReactNode = null
  if (aufmacherZeigen && m.aufmacher) {
    const k = m.aufmacher
    const t = beginnTeile(k.beginn)
    const a = aufmacherText({ t, jetzt, stichwort: k.stichwort, nummer: k.nummer, mitTag: true, eingetragen: m.eingetragen })
    const name = kurzTitel(k)
    const dabei: Aktion = { text: m.eingetragen ? 'Weitere Zeit eintragen' : 'Ich war dabei', label: `${m.eingetragen ? 'Weitere Zeit eintragen' : 'Ich war dabei'}: ${name}`, onClick: () => oeffne('dabei', { id: k.id }) }
    const ansehen: Aktion = { text: 'Ansehen', label: `${name} ansehen`, onClick: () => zumEinsatz(k.id) }
    const auch = m.auch
    aufmacher = (
      <>
        <Aufmacher kicker={a.kicker} probe={istProbeK(k)} code={a.code} rest={a.rest} zeile={a.zeile} label={`Läuft: ${name}`}
          vor={m.eingetragen ? ansehen : dabei} leise={m.eingetragen ? dabei : ansehen} />
        {auch && <AuchLaufend titel={kurzTitel(auch)} seit={seitText(beginnTeile(auch.beginn), jetzt)} weitere={m.weitere} onClick={() => zumEinsatz(auch.id)} />}
      </>
    )
  }

  return (
    <Seite titel={eigeneSicht ? 'Ich war dabei' : 'Einsätze'} unter={`${orgName} · ${jahr}`} zurueck={eigeneSicht ? zurueck : zurHub} zurueckLabel={eigeneSicht ? 'Zurück' : 'Zurück zur Übersicht'} reiter={kopf}>
      {d.anwesenheit === 'fehlt' || routeFehlt ? <NichtEingerichtet was="„Ich war dabei“" oben /> : d.anwesenheit === 'fehler' && !d.eigene.length ? <KeineVerbindung nochmal={() => { void d.laden() }} /> : (
        <>
          {vorschlag && <DienstVorschlag key={vorschlag.einsatz_id} d={d} user={user} oeffne={oeffne} z={vorschlag} />}
          {aufmacher}

          {einsaetzeLaden ? <><AbKopf titel="Zum Eintragen" /><Hinweis>Wird geladen …</Hinweis></>
            : einsaetzeFehler ? <><AbKopf titel="Zum Eintragen" /><Hinweis>Keine Verbindung: Die Einsätze konnten nicht geladen werden.</Hinweis></>
              : reihen.eintragen === 'reihe' ? (
                <Reihe titel="Zum Eintragen" zahl={m.zumEintragen.length}
                  alle={{ n: m.zumEintragen.length, an: alleEintragen, setzen: setAlleEintragen, liste: () => m.zumEintragen.map(k => {
                    const x = karteEintragen(k, istProbeK(k))
                    const t = beginnTeile(k.beginn)
                    return (
                      <BuendelZeile key={k.id} vorn={<TagFeld wochentag={t?.wochentag} tag={t?.tag || '–'} />} titel={x.titel} unter={[t?.zeit ? `${t.zeit} Uhr` : '', x.zeile].filter(Boolean).join(' · ')}
                        marke={x.marke ? <span className={`ez-marke ${x.ton === 'probe' ? 'probe' : 'offen'}`}>{x.marke}</span> : undefined}
                        wert={eintragenBis(t) ? `bis ${eintragenBis(t)}` : undefined} wertStill label={x.label} onClick={() => oeffne('dabei', { id: k.id })} />
                    )
                  }) }}>
                  {m.zumEintragen.slice(0, REIHE_MAX).map(k => <Karte key={k.id} k={karteEintragen(k, istProbeK(k))} onClick={() => oeffne('dabei', { id: k.id })} />)}
                </Reihe>
              ) : reihen.eintragen === 'leer' ? (
                <><AbKopf titel="Zum Eintragen" /><p className="eza-leer">Nichts offen. Für alle Einsätze der letzten {GRENZEN.NACHTRAG_TAGE} Tage hast du schon einen Eintrag, oder es gab keine.</p></>
              ) : null}

          {!geladen ? <><AbKopf titel="Deine Einsätze" /><Hinweis>Wird geladen …</Hinweis></>
            : reihen.deine === 'leer' ? (
              <><AbKopf titel="Deine Einsätze" /><p className="eza-leer">Noch keine Einträge. Tipp bei einem Einsatz auf „Ich war dabei“. Wer Einsätze verwaltet, bestätigt deine Zeit.</p></>
            ) : (
              <Reihe titel="Deine Einsätze" zahl={zeilen.length}
                alle={{ n: zeilen.length, an: alleDeine, setzen: setAlleDeine, liste: () => zeilen.map(zl => {
                  const x = deineZeile(zl)
                  return (
                    <BuendelZeile key={x.id} vorn={<TagFeld wochentag={x.wochentag} tag={x.tag} />} titel={x.titel} unter={x.unter} aus={x.status === 'abgelehnt'}
                      marke={<StandMarke status={x.status} selbst={x.selbst} probe={istProbeZ(zl)} />} onClick={() => zumEinsatz(x.id)} />
                  )
                }) }}>
                {zeilen.slice(0, REIHE_MAX).map(zl => <Karte key={zl.einsatz_id} k={karteDeine(zl, istProbeZ(zl))} onClick={() => zumEinsatz(zl.einsatz_id)} />)}
              </Reihe>
            )}

          <AbKopf titel="Stunden" />
          <Buendel>
            <BuendelZeile vorn={<ZeilenIcon><Sym n="stunden" /></ZeilenIcon>} titel="Deine Stunden" unter="je Jahr, bestätigt und offen"
              wert={geladen ? stundenKurz(s.bestaetigtMs) : undefined} label={geladen ? `Deine Stunden: ${stundenKurz(s.bestaetigtMs)} Stunden ${jahr} bestätigt` : 'Deine Stunden'}
              onClick={() => oeffne('stunden', { jahr: String(jahr) })} />
          </Buendel>
          <p className="eza-fuss">Was du einträgst, sieht nur, wer Einsätze verwaltet.</p>
        </>
      )}
    </Seite>
  )
}

// ── Ein Einsatz (Einsatzkraft) ───────────────────────────────────────────────
// Entwurf A mit Tiefe: im Kopf Stand und Zeit als Textzeile, die eigenen Einträge als flache Zeilen mit Statusstrich
// (wie die Anwesenheit der Führung), Fahrzeuge am Einsatz und Wege als Zeilen-Bündel.

export function KraftEinsatz({ d, user, orgName, oeffne, zurueck, geheZu, id }: EzProps & { id: string }) {
  const eigene = d.eigene.filter(e => e.einsatz_id === id).sort((a, b) => (zeitMs(a.von) ?? 0) - (zeitMs(b.von) ?? 0))
  const k = d.route.find(x => x.id === id) || (eigene[0] ? kurzAusEintrag(eigene[0]) : null)
  if (!k) {
    const laedt = d.anwesenheit === 'laedt' || d.routeStand === 'laedt'
    return <Seite titel="Einsatz" unter={orgName} zurueck={zurueck}><Hinweis oben>{laedt ? 'Wird geladen …' : 'Diesen Einsatz gibt es nicht oder er liegt zu weit zurück.'}</Hinweis></Seite>
  }
  const b = einsatzBeginn({ datum: k.beginn }).ms
  const nochEintragen = b !== null && Date.now() - b <= GRENZEN.NACHTRAG_TAGE * TAG
  // „Ich bin gefahren“ (Paket 6): mit dem Fahrzeug aus dem eigenen Eintrag ins Fahrtenbuch, nur mit gebuchtem Modul
  // Fahrzeuge und solange sich die Fahrt selbst eintragen lässt (wie die Einsatzzeit 30 Tage)
  const mitFahrzeug = eigene.find(e => e.fahrzeug_id && zustand(e) !== 'abgelehnt')
  const gefahren = nochEintragen && !!mitFahrzeug && appFrei(user?.organization, 'fahrzeuge')
  const roh = d.einsatzRoh(id)
  const probe = istProbe(roh) || eigene.some(e => (e as { einsatz_probe?: unknown }).einsatz_probe === true)
  const amEinsatz = einsatzFahrzeuge(roh, d.fahrzeugeAlle)
  // Gruppenführer-Modus: wer hier ein Fahrzeug führt, trägt dessen Besatzung ein
  const fuehrer = d.einstellungen.modus === 'gruppenfuehrer' ? fuehrerEintrag(eigene, id, user?.id || '') : null
  const fuehrerFz = fuehrer ? d.fahrzeugeAlle.find(x => x.id === fuehrer.fahrzeug_id) : null
  const bezugTag = tagVon(b)
  const dabei = () => oeffne('dabei', { id })
  return (
    <Seite titel={kurzTitel(k)} unter={[k.nummer && k.stichwort ? `Nr. ${k.nummer}` : '', orgName].filter(Boolean).join(' · ')} zurueck={zurueck}
      reiter={<KopfMeta marken={[STATUS_TEXT[k.status as EinsatzStatus] || '']} probe={probe} zeit={zeitspanne(beginnTeile(k.beginn), k.ende)} />}>
      {probe && <ProbeBand />}
      <AbKopf titel={eigene.length > 1 ? 'Deine Einträge' : 'Dein Eintrag'} zahl={eigene.length > 1 ? eigene.length : undefined} erst={!probe} />
      {!eigene.length ? (
        <>
          <div className="bv-notiz"><b>Noch kein Eintrag</b><p>{nochEintragen ? 'Warst du dabei? Dann trag dich ein.' : `Selbst eintragen ging bis ${GRENZEN.NACHTRAG_TAGE} Tage nach dem Einsatz. Bitte wende dich an jemanden, der Einsätze verwaltet.`}</p></div>
          {nochEintragen && <div className="eza-tun-zeile"><button type="button" className="eza-vor" onClick={dabei}><Icon n="plus" />Ich war dabei</button></div>}
        </>
      ) : (
        <>
          <Gruppe>
            {eigene.map(e => {
              const z = zustand(e)
              const x = eigeneZeile(e, bezugTag)
              return (
                <PersonEintrag key={e.id} ton={z === 'offen' ? 'offen' : z === 'abgelehnt' ? 'aus' : 'ok'} name={x.titel} unter={x.unter}
                  notiz={z === 'abgelehnt' && e.pruef_grund ? `Grund: ${e.pruef_grund}` : undefined}
                  marke={STATUS_NAME[z]} zusatz={selbstBestaetigt(e) ? 'selbst bestätigt' : undefined}
                  label={`${x.titel}, ${x.unter}, ${STATUS_NAME[z]}. Öffnen`} onClick={() => oeffne('dabei', { id, eintrag: e.id })} />
              )
            })}
          </Gruppe>
          {nochEintragen && <PlusWeg sym={<Icon n="plus" />} text="Weitere Zeit eintragen" unter="Etwa eine zweite Schicht im selben Einsatz" onClick={dabei} />}
        </>
      )}
      {fuehrer && (
        <>
          <AbKopf titel="Besatzung" />
          <Buendel className="umbruch">
            <BuendelZeile akzent vorn={<ZeilenIcon><Sym n="person" /></ZeilenIcon>} titel="Besatzung eintragen" onClick={() => oeffne('besatzung', { id })}
              unter={`${fuehrerFz ? fahrzeugAnzeige(fuehrerFz) : (fuehrer.fahrzeug_name || 'Dein Fahrzeug')}: wen du einträgst, gilt sofort als bestätigt`} />
          </Buendel>
        </>
      )}
      {(amEinsatz.fahrzeuge.length > 0 || amEinsatz.unbekannt.length > 0) && (
        <>
          <AbKopf titel="Fahrzeuge am Einsatz" zahl={amEinsatz.fahrzeuge.length + amEinsatz.unbekannt.length} />
          <FahrzeugeAmEinsatz fahrzeuge={amEinsatz.fahrzeuge} unbekannt={amEinsatz.unbekannt} />
        </>
      )}
      {gefahren && mitFahrzeug && (
        <>
          <AbKopf titel="Fahrtenbuch" />
          <Buendel className="umbruch">
            <BuendelZeile vorn={<ZeilenIcon><Sym n="fahrzeug" /></ZeilenIcon>} titel="Ich bin gefahren" unter={`Die Fahrt mit ${mitFahrzeug.fahrzeug_name || 'dem Fahrzeug'} ins Fahrtenbuch eintragen`}
              onClick={() => geheZu(`/fahrzeuge?${new URLSearchParams({ seite: 'fahrt-neu', fz: mitFahrzeug.fahrzeug_id, einsatz: id })}`)} />
          </Buendel>
        </>
      )}
      <p className="eza-fuss">Offene Einträge kannst du ändern oder zurückziehen. Wer Einsätze verwaltet, bestätigt, korrigiert oder lehnt ab.</p>
    </Seite>
  )
}

// ── Eigene Stunden ───────────────────────────────────────────────────────────

export function Stunden({ d, orgName, oeffne, ersetze, zurueck, jahr }: EzProps & { jahr: number }) {
  // Probealarme zählen nicht (Owner 10.12.2026)
  const echte = useMemo(() => ohneProbe(d.eigene, d.probeIds), [d.eigene, d.probeIds])
  const s = useMemo(() => stundenJeJahr(echte, jahr), [echte, jahr])
  const zeilen = useMemo(() => eigeneEinsaetze(echte, jahr), [echte, jahr])
  const jahre = useMemo(() => {
    const m = new Set<number>([heuteJahr()])
    for (const e of d.eigene) { const v = zeitMs(e.von); if (v !== null) m.add(berlinTeile(v).jahr) }
    return [...m].sort((a, b) => a - b)
  }, [d.eigene])
  const geladen = d.anwesenheit === 'ok'
  const z = (t: string) => (geladen ? t : '–')
  const kopf = (
    <>
      <div className="ez-jahr">
        <button type="button" aria-label="Jahr davor" disabled={jahr <= jahre[0]} onClick={() => ersetze('stunden', { jahr: String(jahr - 1) })}><Icon n="zurueck" /></button>
        <b>{jahr}</b>
        <button type="button" aria-label="Jahr danach" disabled={jahr >= jahre[jahre.length - 1]} onClick={() => ersetze('stunden', { jahr: String(jahr + 1) })}><Icon n="weiter" /></button>
      </div>
      <KopfZahlen zahlen={[
        { wert: z(stundenKurz(s.bestaetigtMs)), name: 'Stunden' },
        { wert: z(stundenKurz(s.offenMs)), name: 'Offen' },
        { wert: z(String(s.einsaetze)), name: 'Einsätze' },
      ]} />
      {geladen && s.einsaetzeOffen > 0 && <KopfMeta marken={[]} zeit={`Dazu ${s.einsaetzeOffen === 1 ? 'ein Einsatz' : `${s.einsaetzeOffen} Einsätze`} mit offener Zeit`} />}
    </>
  )
  return (
    <Seite titel="Deine Stunden" unter={orgName} zurueck={zurueck} reiter={kopf}>
      {d.anwesenheit === 'fehlt' ? <NichtEingerichtet was="„Ich war dabei“" oben /> : (
        <>
          {(s.atemschutzEinsaetze > 0 || s.ueberschneidungen.length > 0) && (
            <div className="bv-notiz" style={{ marginBottom: 4 }}>
              {s.atemschutzEinsaetze > 0 && <p>Unter Atemschutz: {s.atemschutzEinsaetze === 1 ? 'ein Einsatz' : `${s.atemschutzEinsaetze} Einsätze`}{s.atemschutzMinuten ? `, ${s.atemschutzMinuten} Minuten` : ''}.</p>}
              {s.ueberschneidungen.length > 0 && <p>Einträge überschneiden sich zeitlich ({s.ueberschneidungen.length}). Die Zeit zählt nur einmal.</p>}
            </div>
          )}
          <AbKopf titel={`Einsätze ${jahr}`} zahl={zeilen.length || undefined} erst={!(s.atemschutzEinsaetze > 0 || s.ueberschneidungen.length > 0)} />
          {!geladen ? <Hinweis>Wird geladen …</Hinweis> : !zeilen.length
            ? <div className="bv-notiz"><b>Keine Einträge {jahr}</b><p>In diesem Jahr hast du keine Einsatzzeiten eingetragen.</p></div>
            : <EinsatzZeilen zeilen={zeilen} oeffne={id => oeffne('einsatz', { id, ...(d.fuehrung ? { teil: 'anwesenheit' } : {}) })} />}
          <p className="eza-fuss">Bestätigte und korrigierte Zeiten zählen, abgelehnte nicht. Gerechnet wird nach deutscher Zeit.</p>
        </>
      )}
    </Seite>
  )
}
