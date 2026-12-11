// Einsätze für Einsatzkräfte (Grundrecht dashboard; Owner 05.12.2026): eigene Einsätze, „Ich war dabei“, eigene
// Stunden. Keine Adresse, kein Bericht, keine fremden Einträge: Einsätze kommen nur aus der Route
// GET /api/responda/einsatzdoku/einsaetze (Nummer, Stichwort, Beginn, Ende, Status), Einträge nur die eigenen.
// Die Führung sieht dieselbe Seite unter „Ich war dabei“ (?seite=meine) für sich selbst.
// Owner 10.12.2026: Probealarme stehen mit Marke „Probe“ da und zählen in keiner Stunde; am Einsatz die Fahrzeuge mit
// Funkrufnamen; im Gruppenführer-Modus „Besatzung eintragen“ für den, der ein Fahrzeug führt.
import React, { useMemo } from 'react'
import { funktionName, zumEintragen, zustand, selbstBestaetigt } from '../../lib/einsatzdoku/anwesenheit'
import { eigeneEinsaetze, stundenJeJahr, dauerText, type EinsatzZeile } from '../../lib/einsatzdoku/stunden'
import { GRENZEN, OHNE_FAHRZEUG, type EdAnwesenheit } from '../../lib/einsatzdoku/typen'
import { berlinTeile, einsatzBeginn, TAG, zeitMs } from '../../lib/einsatzdoku/zeit'
import { appFrei } from '../../lib/freigabe'
import { Abschnitt, Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { STATUS_TEXT, type EinsatzStatus } from './logik'
import { beginnAnzeige, einsatzFahrzeuge, fahrzeugAnzeige, fuehrerEintrag, gesamtStand, istProbe, kurzAusEintrag, kurzTitel, ohneProbe, stundenKurz, zeitpunktText, zeitraumText } from './rechnung'
import { FahrzeugeAmEinsatz, KeineVerbindung, NichtEingerichtet, ProbeBand, StandMarke, Strich, ZeilenSym, type EzProps } from './teile'

const heuteJahr = () => berlinTeile(Date.now()).jahr

export function EinsatzZeilen({ zeilen, oeffne, probe }: { zeilen: EinsatzZeile[]; oeffne: (id: string) => void; probe?: ReadonlySet<string> }) {
  return (
    <div className="bv-flaeche">
      {zeilen.map(z => {
        const g = gesamtStand(z.eintraege)
        const dauer = [z.bestaetigtMs ? dauerText(z.bestaetigtMs) : '', z.offenMs ? `${dauerText(z.offenMs)} offen` : ''].filter(Boolean).join(', ')
        return (
          <button key={z.einsatz_id} type="button" className="bv-z" onClick={() => oeffne(z.einsatz_id)}>
            <Strich status={g.status} />
            <span className="bv-tx">
              <b>{kurzTitel(z)}</b>
              <small><span className="ez-zeit">{beginnAnzeige(z.beginn)}</span>{[z.nummer && z.stichwort ? `Nr. ${z.nummer}` : '', dauer, z.atemschutz ? 'Atemschutz' : ''].filter(Boolean).map(x => ` · ${x}`).join('')}</small>
            </span>
            <StandMarke status={g.status} selbst={g.selbst} probe={!!probe && (probe.has(z.einsatz_id) || z.eintraege.some(e => (e as { einsatz_probe?: unknown }).einsatz_probe === true))} />
            <Icon n="weiter" className="bv-pfeil" />
          </button>
        )
      })}
    </div>
  )
}

// ── Start ────────────────────────────────────────────────────────────────────

export function KraftStart({ d, user, orgName, oeffne, zurueck, zurHub, eigeneSicht }: EzProps & { eigeneSicht?: boolean }) {
  const uid = user?.id || ''
  const jahr = heuteJahr()
  // Probealarme zählen in keiner Stunde und keiner Zahl
  const echte = useMemo(() => ohneProbe(d.eigene, d.probeIds), [d.eigene, d.probeIds])
  const s = useMemo(() => stundenJeJahr(echte, jahr), [echte, jahr])
  const offen = echte.filter(e => zustand(e) === 'offen').length
  const eintragen = useMemo(() => zumEintragen(d.kurz, d.eigene, Date.now(), uid), [d.kurz, d.eigene, uid])
  const zeilen = useMemo(() => [...eigeneEinsaetze(d.eigene, jahr), ...eigeneEinsaetze(d.eigene, jahr - 1)].slice(0, 30), [d.eigene, jahr])
  const geladen = d.anwesenheit === 'ok'
  const z = (t: string) => (geladen ? t : '–')
  const zahlen = (
    <div className="ez-zahlen">
      {/* Das Jahr unten: oben passte „Stunden 2026“ am Telefon nicht in die Kachel (Bild 390 px, 10.12.2026) */}
      <div><small>Stunden</small><b>{z(stundenKurz(s.bestaetigtMs))}</b><span>{jahr} bestätigt</span></div>
      <div><small>Offen</small><b>{z(String(offen))}</b><span>{offen === 1 ? 'Eintrag' : 'Einträge'}</span></div>
      <div><small>Einsätze</small><b>{z(String(s.einsaetze))}</b><span>{s.atemschutzEinsaetze ? `${s.atemschutzEinsaetze} mit Atemschutz` : `${jahr} bestätigt`}</span></div>
    </div>
  )
  const routeFehlt = !d.fuehrung && d.routeStand === 'fehlt'
  return (
    <Seite titel={eigeneSicht ? 'Ich war dabei' : 'Einsätze'} unter={orgName} zurueck={eigeneSicht ? zurueck : zurHub} zurueckLabel={eigeneSicht ? 'Zurück' : 'Zurück zur Übersicht'} reiter={zahlen}>
      {d.anwesenheit === 'fehlt' || routeFehlt ? <NichtEingerichtet was="„Ich war dabei“" oben /> : d.anwesenheit === 'fehler' && !d.eigene.length ? <KeineVerbindung nochmal={() => { void d.laden() }} /> : (
        <>
          <Abschnitt titel="Zum Eintragen" erst rechts={geladen && d.routeStand !== 'laedt' ? eintragen.length || undefined : undefined} />
          {!geladen || (!d.fuehrung && d.routeStand === 'laedt') || (d.fuehrung && d.einsaetzeLaedt) ? <Hinweis>Wird geladen …</Hinweis>
            : !d.fuehrung && d.routeStand === 'fehler' ? <Hinweis>Keine Verbindung: Die Einsätze konnten nicht geladen werden.</Hinweis>
              : !eintragen.length ? <div className="bv-notiz"><b>Nichts offen</b><p>Für alle Einsätze der letzten {GRENZEN.NACHTRAG_TAGE} Tage hast du schon einen Eintrag, oder es gab keine.</p></div>
                : (
                  <div className="bv-flaeche">
                    {eintragen.map(k => (
                      <div key={k.id} className="bv-z ez-mit-knopf">
                        <span className={`ez-strich ${k.status}`} aria-hidden="true" />
                        <span className="bv-tx"><b>{kurzTitel(k)}</b><small><span className="ez-zeit">{beginnAnzeige(k.beginn)}</span>{k.nummer && k.stichwort ? ` · Nr. ${k.nummer}` : ''}</small></span>
                        {d.probeIds.has(k.id) && <span className="ez-marke probe">Probe</span>}
                        <button type="button" className="ez-mini voll" onClick={() => oeffne('dabei', { id: k.id })}>Ich war dabei</button>
                      </div>
                    ))}
                  </div>
                )}

          <Abschnitt titel="Deine Einsätze" rechts={zeilen.length || undefined} />
          {!geladen ? <Hinweis>Wird geladen …</Hinweis> : !zeilen.length
            ? <div className="bv-notiz"><b>Noch keine Einträge</b><p>Tipp bei einem Einsatz auf „Ich war dabei“. Wer Einsätze verwaltet, bestätigt deine Zeit.</p></div>
            : <EinsatzZeilen zeilen={zeilen} probe={d.probeIds} oeffne={id => oeffne('einsatz', { id, ...(d.fuehrung ? { teil: 'anwesenheit' } : {}) })} />}

          <Abschnitt titel="Stunden" />
          <div className="bv-flaeche">
            <button type="button" className="bv-z" onClick={() => oeffne('stunden', { jahr: String(jahr) })}>
              <ZeilenSym n="stunden" />
              <span className="bv-tx"><b>Deine Stunden</b><small>Je Jahr: bestätigt und offen, Einsätze, Atemschutz</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          </div>
          <Hinweis>Selbst eintragen geht bis {GRENZEN.NACHTRAG_TAGE} Tage nach dem Einsatz. Was du einträgst, sieht nur, wer Einsätze verwaltet.</Hinweis>
        </>
      )}
    </Seite>
  )
}

// ── Ein Einsatz (Einsatzkraft) ───────────────────────────────────────────────

function eintragZeile(e: EdAnwesenheit): string {
  const fz = e.fahrzeug_id ? (e.fahrzeug_name || 'Fahrzeug') : (OHNE_FAHRZEUG.find(o => o.id === e.ohne_fahrzeug)?.name ?? '')
  const v = zeitMs(e.von), b = zeitMs(e.bis)
  return [zeitraumText(e.von, e.bis), fz, v !== null && b !== null && b > v ? dauerText(b - v) : ''].filter(Boolean).join(' · ')
}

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
  return (
    <Seite titel={kurzTitel(k)} unter={[k.nummer && k.stichwort ? `Nr. ${k.nummer}` : '', orgName].filter(Boolean).join(' · ')} zurueck={zurueck}
      reiter={<div className="ez-kopfzeile">
        {k.status && <span className="ez-pille">{STATUS_TEXT[k.status as EinsatzStatus] || k.status}</span>}
        {beginnAnzeige(k.beginn) && <span className="ez-pille">{beginnAnzeige(k.beginn)}</span>}
        {zeitpunktText(k.ende) && <span className="ez-pille">Ende {zeitpunktText(k.ende)}</span>}
        {probe && <span className="ez-pille probe">Probe</span>}
      </div>}>
      {probe && <ProbeBand />}
      <Abschnitt titel={eigene.length > 1 ? 'Deine Einträge' : 'Dein Eintrag'} erst={!probe} rechts={eigene.length || undefined} />
      {!eigene.length ? <div className="bv-notiz"><b>Noch kein Eintrag</b><p>{nochEintragen ? 'Warst du dabei? Dann trag dich ein.' : `Selbst eintragen ging bis ${GRENZEN.NACHTRAG_TAGE} Tage nach dem Einsatz. Bitte wende dich an jemanden, der Einsätze verwaltet.`}</p></div> : (
        <div className="bv-flaeche">
          {eigene.map(e => (
            <button key={e.id} type="button" className="bv-z" onClick={() => oeffne('dabei', { id, eintrag: e.id })}>
              <Strich status={zustand(e)} />
              <span className="bv-tx">
                <b>{funktionName(e.funktion)}{e.atemschutz ? ', unter Atemschutz' : ''}</b>
                <small>{eintragZeile(e)}</small>
                {zustand(e) === 'abgelehnt' && e.pruef_grund && <small>Grund: {e.pruef_grund}</small>}
              </span>
              <StandMarke status={zustand(e)} selbst={selbstBestaetigt(e)} />
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          ))}
        </div>
      )}
      {nochEintragen && (
        <div className="bv-flaeche" style={{ marginTop: 12 }}>
          <button type="button" className="bv-z neu" onClick={() => oeffne('dabei', { id })}>
            <Icon n="plus" /><span className="bv-tx"><b>{eigene.length ? 'Weitere Zeit eintragen' : 'Ich war dabei'}</b>{eigene.length > 0 && <small>Etwa eine zweite Schicht im selben Einsatz</small>}</span>
          </button>
        </div>
      )}
      {fuehrer && (
        <>
          <Abschnitt titel="Besatzung" />
          <div className="bv-flaeche">
            <button type="button" className="bv-z akzent" onClick={() => oeffne('besatzung', { id })}>
              <ZeilenSym n="person" />
              <span className="bv-tx"><b>Besatzung eintragen</b><small>{fuehrerFz ? fahrzeugAnzeige(fuehrerFz) : (fuehrer.fahrzeug_name || 'Dein Fahrzeug')}: wen du einträgst, gilt sofort als bestätigt</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          </div>
        </>
      )}
      {(amEinsatz.fahrzeuge.length > 0 || amEinsatz.unbekannt.length > 0) && (
        <>
          <Abschnitt titel="Fahrzeuge am Einsatz" rechts={amEinsatz.fahrzeuge.length + amEinsatz.unbekannt.length} />
          <FahrzeugeAmEinsatz fahrzeuge={amEinsatz.fahrzeuge} unbekannt={amEinsatz.unbekannt} />
        </>
      )}
      {gefahren && mitFahrzeug && (
        <>
          <Abschnitt titel="Fahrtenbuch" />
          <div className="bv-flaeche">
            <button type="button" className="bv-z" onClick={() => geheZu(`/fahrzeuge?${new URLSearchParams({ seite: 'fahrt-neu', fz: mitFahrzeug.fahrzeug_id, einsatz: id })}`)}>
              <ZeilenSym n="fahrzeug" />
              <span className="bv-tx"><b>Ich bin gefahren</b><small>Die Fahrt mit {mitFahrzeug.fahrzeug_name || 'dem Fahrzeug'} ins Fahrtenbuch eintragen</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          </div>
        </>
      )}
      <Hinweis>Offene Einträge kannst du ändern oder zurückziehen. Wer Einsätze verwaltet, bestätigt, korrigiert oder lehnt ab.</Hinweis>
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
      <div className="ez-zahlen">
        <div><small>Bestätigt</small><b>{z(stundenKurz(s.bestaetigtMs))}</b><span>Stunden</span></div>
        <div><small>Offen</small><b>{z(stundenKurz(s.offenMs))}</b><span>Stunden</span></div>
        <div><small>Einsätze</small><b>{z(String(s.einsaetze))}</b><span>{s.einsaetzeOffen ? `dazu ${s.einsaetzeOffen} offen` : 'bestätigt'}</span></div>
      </div>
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
          <Abschnitt titel={`Einsätze ${jahr}`} rechts={zeilen.length || undefined} erst={!(s.atemschutzEinsaetze > 0 || s.ueberschneidungen.length > 0)} />
          {!geladen ? <Hinweis>Wird geladen …</Hinweis> : !zeilen.length
            ? <div className="bv-notiz"><b>Keine Einträge {jahr}</b><p>In diesem Jahr hast du keine Einsatzzeiten eingetragen.</p></div>
            : <EinsatzZeilen zeilen={zeilen} oeffne={id => oeffne('einsatz', { id, ...(d.fuehrung ? { teil: 'anwesenheit' } : {}) })} />}
          <Hinweis>Bestätigte und korrigierte Zeiten zählen, abgelehnte nicht. Gerechnet wird nach deutscher Zeit.</Hinweis>
        </>
      )}
    </Seite>
  )
}
