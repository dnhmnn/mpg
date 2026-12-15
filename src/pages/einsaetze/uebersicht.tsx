// Stunden-Übersicht für die Kommandantin oder den Kommandanten (nur wer Einsätze verwaltet; Entwurf 05.12.2026,
// Paket 7): je Person Einsätze, Stunden bestätigt und offen, Atemschutz, Überschneidungen; je Monat Einsätze und
// Personenstunden; Export als CSV; je Person die Bescheinigung für den Arbeitgeber zum Drucken (Datum, Zeiten,
// Nummer; ohne Stichwort und Ort). Rechnung: src/lib/einsatzdoku/stunden.ts. Am Rechner Tabelle, am Telefon Zeilen.
// Einträge von Probealarmen zählen nirgends (ohneProbe; Owner 10.12.2026).
// Entwurf A mit Tiefe (Owner, 11.12.2026): Zahlen als Zeile im Kopf, Personen, Monate und Export als Zeilen-Bündel.
import { useEffect, useMemo, useState } from 'react'
import { pb } from '../../lib/pocketbase'
import { herunterladen } from '../../lib/csv'
import { druckFensterOeffnen } from '../../lib/cirsDruck'
import { pbOptionen } from '../../lib/mpg/schreiben'
import { bescheinigung, csvAus, csvEintraege, csvZeilen, eigeneEinsaetze, stundenJeJahr, uebersicht, dauerText } from '../../lib/einsatzdoku/stunden'
import type { EdAnwesenheit } from '../../lib/einsatzdoku/typen'
import { berlinTeile, datumBerlin, jahrGrenzen, pbZeit } from '../../lib/einsatzdoku/zeit'
import { Feld, Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { eintragLesen, nichtEingerichtet, type Stand } from './daten'
import { bescheinigungHtml } from './druck'
import { EinsatzZeilen } from './kraft'
import { bescheinigungZeitraum, ohneProbe, stundenKurz } from './rechnung'
import { KeineVerbindung, NichtEingerichtet, Sym, type EzProps } from './teile'
import { AbKopf, Buendel, BuendelZeile, KopfMeta, KopfZahlen, ZeilenIcon } from './tiefe'

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const JAHRE_ZURUECK = 10

/** Einsatzzeiten der Organisation, die in das Jahr hineinreichen (nur die Führung darf alle lesen). */
function useJahr(org: string, jahr: number, version: number) {
  const [eintraege, setEintraege] = useState<EdAnwesenheit[]>([])
  const [stand, setStand] = useState<Stand>('laedt')
  const [nr, setNr] = useState(0)
  useEffect(() => {
    let aus = false
    if (!org) return
    setStand('laedt')
    const g = jahrGrenzen(jahr)
    pb.collection('einsatz_anwesenheit').getFullList<EdAnwesenheit>({
      filter: pb.filter('organization_id = {:o} && von < {:b} && bis > {:v}', { o: org, v: pbZeit(g.von), b: pbZeit(g.bis) }), sort: 'von', batch: 500, ...pbOptionen(30_000),
    })
      .then(l => { if (!aus) { setEintraege(l.map(eintragLesen)); setStand('ok') } })
      .catch(e => { if (!aus) setStand(nichtEingerichtet(e) ? 'fehlt' : 'fehler') })
    return () => { aus = true }
  }, [org, jahr, version, nr])
  return { eintraege, stand, neu: () => setNr(n => n + 1) }
}

function JahrWahl({ jahr, wechsel }: { jahr: number; wechsel: (j: number) => void }) {
  const heute = berlinTeile(Date.now()).jahr
  return (
    <div className="ez-jahr">
      <button type="button" aria-label="Jahr davor" disabled={jahr <= heute - JAHRE_ZURUECK} onClick={() => wechsel(jahr - 1)}><Icon n="zurueck" /></button>
      <b>{jahr}</b>
      <button type="button" aria-label="Jahr danach" disabled={jahr >= heute} onClick={() => wechsel(jahr + 1)}><Icon n="weiter" /></button>
    </div>
  )
}

export function Uebersicht(p: EzProps & { jahr: number; person: string }) {
  const { d, orgName, zurueck, ersetze, oeffne, jahr, person } = p
  const jahrDaten = useJahr(d.org, jahr, d.version)
  const { stand, neu } = jahrDaten
  // Probealarme zählen in keiner Stunden-Übersicht, CSV oder Bescheinigung (Owner 10.12.2026)
  const eintraege = useMemo(() => ohneProbe(jahrDaten.eintraege, d.probeIds), [jahrDaten.eintraege, d.probeIds])
  const [namen, setNamen] = useState<Record<string, string>>({})
  useEffect(() => { void d.mitgliederLaden().then(l => setNamen(Object.fromEntries(l.map(m => [m.id, m.name])))) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const u = useMemo(() => uebersicht(eintraege, jahr, namen), [eintraege, jahr, namen])
  if (person) return <PersonAnsicht {...p} eintraege={eintraege.filter(e => e.user_id === person)} stand={stand} neu={neu} name={u.personen.find(x => x.user_id === person)?.name || namen[person] || 'Person'} />

  const wechsel = (j: number) => ersetze('uebersicht', { jahr: String(j) })
  const geladen = stand === 'ok'
  const z = (t: string) => (geladen ? t : '–')
  const kopf = (
    <>
      <JahrWahl jahr={jahr} wechsel={wechsel} />
      <KopfZahlen zahlen={[
        { wert: z(String(u.summe.einsaetze)), name: 'Einsätze' },
        { wert: z(stundenKurz(u.summe.personenStunden * 3_600_000)), name: 'Stunden' },
        { wert: z(stundenKurz(u.summe.personenStundenOffen * 3_600_000)), name: 'Offen' },
      ]} />
      <KopfMeta marken={[]} zeit="Einsätze mit bestätigter Zeit; Personenstunden bestätigt und offen" />
    </>
  )
  function csv(art: 'uebersicht' | 'eintraege') {
    const zeilen = art === 'uebersicht' ? csvZeilen(u) : csvEintraege(eintraege, jahr, namen)
    herunterladen(art === 'uebersicht' ? `einsatzstunden-${jahr}.csv` : `einsatzzeiten-${jahr}.csv`, csvAus(zeilen), 'text/csv;charset=utf-8')
  }
  const monate = u.monate.filter(m => m.einsaetze || m.personenMs)

  return (
    <Seite titel="Stunden-Übersicht" unter={orgName} zurueck={zurueck} reiter={kopf}>
      {stand === 'fehlt' ? <NichtEingerichtet was="„Ich war dabei“" oben /> : stand === 'fehler' ? <KeineVerbindung nochmal={neu} /> : stand === 'laedt' ? <Hinweis oben>Wird geladen …</Hinweis> : (
        <>
          <AbKopf titel="Je Person" erst zahl={u.personen.length || undefined} />
          {!u.personen.length ? <div className="bv-notiz"><b>Keine Einsatzzeiten {jahr}</b><p>Sobald sich Einsatzkräfte bei „Ich war dabei“ eintragen, stehen ihre Stunden hier.</p></div> : (
            <>
              <Buendel className="ez-schmal umbruch">
                {u.personen.map(x => (
                  <BuendelZeile key={x.user_id} titel={x.name} onClick={() => oeffne('uebersicht', { jahr: String(jahr), person: x.user_id })}
                    unter={[`${x.einsaetze} ${x.einsaetze === 1 ? 'Einsatz' : 'Einsätze'}`, x.offenMs ? `${stundenKurz(x.offenMs)} Std. offen` : '', x.atemschutzEinsaetze ? `${x.atemschutzEinsaetze}× Atemschutz` : ''].filter(Boolean).join(' · ')}
                    marke={x.ueberschneidungen.length > 0 ? <span className="ez-marke offen">Überschneidung</span> : undefined}
                    wert={`${stundenKurz(x.bestaetigtMs)} Std.`} />
                ))}
              </Buendel>
              <div className="bv-flaeche ez-breit">
                <table className="ez-tabelle">
                  <thead><tr><th>Person</th><th className="zahl">Einsätze</th><th className="zahl">Std. bestätigt</th><th className="zahl">Std. offen</th><th className="zahl">Atemschutz</th><th className="zahl">Minuten AS</th><th className="zahl">Überschneidungen</th></tr></thead>
                  <tbody>
                    {u.personen.map(x => (
                      <tr key={x.user_id}>
                        <td><button type="button" onClick={() => oeffne('uebersicht', { jahr: String(jahr), person: x.user_id })}>{x.name}</button></td>
                        <td className="zahl">{x.einsaetze}{x.einsaetzeOffen ? ` (+${x.einsaetzeOffen})` : ''}</td>
                        <td className="zahl">{stundenKurz(x.bestaetigtMs)}</td>
                        <td className="zahl">{x.offenMs ? stundenKurz(x.offenMs) : '–'}</td>
                        <td className="zahl">{x.atemschutzEinsaetze || '–'}</td>
                        <td className="zahl">{x.atemschutzMinuten || '–'}</td>
                        <td className="zahl">{x.ueberschneidungen.length || '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {monate.length > 0 && <>
            <AbKopf titel="Je Monat" />
            <Buendel className="ez-schmal">
              {monate.map(m => (
                <BuendelZeile key={m.monat} titel={MONATE[m.monat - 1]} unter={`${m.einsaetze} ${m.einsaetze === 1 ? 'Einsatz' : 'Einsätze'}`} wert={`${stundenKurz(m.personenMs)} Std.`}
                  label={`${MONATE[m.monat - 1]}: ${m.einsaetze} ${m.einsaetze === 1 ? 'Einsatz' : 'Einsätze'}, ${stundenKurz(m.personenMs)} Personenstunden`} />
              ))}
            </Buendel>
            <div className="bv-flaeche ez-breit">
              <table className="ez-tabelle">
                <thead><tr><th>Monat</th><th className="zahl">Einsätze</th><th className="zahl">Personenstunden</th></tr></thead>
                <tbody>{monate.map(m => <tr key={m.monat}><td>{MONATE[m.monat - 1]}</td><td className="zahl">{m.einsaetze}</td><td className="zahl">{stundenKurz(m.personenMs)}</td></tr>)}</tbody>
              </table>
            </div>
          </>}

          <AbKopf titel="Export" />
          <Buendel className="umbruch">
            <BuendelZeile vorn={<ZeilenIcon><Sym n="datei" /></ZeilenIcon>} titel="Übersicht als CSV" unter="Je Person eine Zeile" onClick={() => csv('uebersicht')} disabled={!u.personen.length} />
            <BuendelZeile vorn={<ZeilenIcon><Sym n="datei" /></ZeilenIcon>} titel="Alle Einsatzzeiten als CSV" unter="Je Eintrag eine Zeile, auch offene und abgelehnte" onClick={() => csv('eintraege')} disabled={!eintraege.length} />
          </Buendel>
          <p className="eza-fuss">Es zählen bestätigte und korrigierte Zeiten, überschneidende Einträge einer Person einmal.</p>
        </>
      )}
    </Seite>
  )
}

// ── Eine Person ──────────────────────────────────────────────────────────────

function PersonAnsicht({ d, orgName, zurueck, ersetze, oeffne, jahr, person, eintraege, stand, neu, name }: EzProps & {
  jahr: number; person: string; eintraege: EdAnwesenheit[]; stand: Stand; neu: () => void; name: string
}) {
  const s = useMemo(() => stundenJeJahr(eintraege, jahr), [eintraege, jahr])
  const zeilen = useMemo(() => eigeneEinsaetze(eintraege, jahr), [eintraege, jahr])
  const [von, setVon] = useState(`${jahr}-01-01`)
  const [bis, setBis] = useState(`${jahr}-12-31`)
  const [fehler, setFehler] = useState('')
  useEffect(() => { setVon(`${jahr}-01-01`); setBis(`${jahr}-12-31`) }, [jahr])
  const geladen = stand === 'ok'
  const z = (t: string) => (geladen ? t : '–')

  function drucken() {
    setFehler('')
    const zr = bescheinigungZeitraum(von, bis, jahr)
    if (zr === 'ungueltig') { setFehler('Bitte einen gültigen Zeitraum wählen (bis nicht vor von).'); return }
    if (zr === 'jahr') { setFehler(`Bitte einen Zeitraum in ${jahr} wählen. Für ein anderes Jahr oben das Jahr wechseln.`); return }
    const b = bescheinigung(eintraege, zr.von, zr.bis)
    const html = bescheinigungHtml({
      organisation: orgName, person: name, zeitraum: `${datumBerlin(zr.von)} bis ${datumBerlin(zr.bis - 1)}`,
      zeilen: b.zeilen, summe: b.summe, erstellt: datumBerlin(Date.now()),
    })
    if (!druckFensterOeffnen(html)) d.melden('Das Fenster zum Drucken wurde blockiert. Bitte Pop-ups für Responda erlauben.', true)
  }

  const kopf = (
    <>
      <JahrWahl jahr={jahr} wechsel={j => ersetze('uebersicht', { jahr: String(j), person })} />
      <KopfZahlen zahlen={[
        { wert: z(stundenKurz(s.bestaetigtMs)), name: 'Stunden' },
        { wert: z(stundenKurz(s.offenMs)), name: 'Offen' },
        { wert: z(String(s.einsaetze)), name: 'Einsätze' },
      ]} />
      {geladen && s.einsaetzeOffen > 0 && <KopfMeta marken={[]} zeit={`Dazu ${s.einsaetzeOffen === 1 ? 'ein Einsatz' : `${s.einsaetzeOffen} Einsätze`} mit offener Zeit`} />}
    </>
  )
  const nachId = new Map(eintraege.map(e => [e.id, e]))
  return (
    <Seite titel={name} unter={`Einsatzstunden ${jahr}`} zurueck={zurueck} reiter={kopf}>
      {stand === 'fehlt' ? <NichtEingerichtet was="„Ich war dabei“" oben /> : stand === 'fehler' ? <KeineVerbindung nochmal={neu} /> : stand === 'laedt' ? <Hinweis oben>Wird geladen …</Hinweis> : (
        <>
          {(s.atemschutzEinsaetze > 0 || s.ueberschneidungen.length > 0) && (
            <div className="bv-notiz" style={{ marginBottom: 4 }}>
              {s.atemschutzEinsaetze > 0 && <p>Unter Atemschutz: {s.atemschutzEinsaetze === 1 ? 'ein Einsatz' : `${s.atemschutzEinsaetze} Einsätze`}{s.atemschutzMinuten ? `, ${s.atemschutzMinuten} Minuten` : ''}.</p>}
              {s.ueberschneidungen.map(u => {
                const a = nachId.get(u.a), b = nachId.get(u.b)
                return <p key={`${u.a}:${u.b}`}>Überschneidung von {dauerText(u.minuten * 60_000)}: {[a?.einsatz_nummer || a?.einsatz_stichwort, b?.einsatz_nummer || b?.einsatz_stichwort].filter(Boolean).join(' und ') || 'zwei Einträge'}{u.gleicherEinsatz ? ' (im selben Einsatz)' : ''}. Die Zeit zählt einmal.</p>
              })}
            </div>
          )}
          <AbKopf titel={`Einsätze ${jahr}`} zahl={zeilen.length || undefined} erst={!(s.atemschutzEinsaetze > 0 || s.ueberschneidungen.length > 0)} />
          {!zeilen.length ? <div className="bv-notiz"><b>Keine Einträge {jahr}</b><p>Für dieses Jahr gibt es keine Einsatzzeiten dieser Person.</p></div>
            : <EinsatzZeilen zeilen={zeilen} oeffne={id => oeffne('einsatz', { id, teil: 'anwesenheit' })} />}

          <AbKopf titel="Bescheinigung für den Arbeitgeber" />
          <div className="ez-zeiten">
            <Feld label="Von" erst><input className="bv-eingabe" type="date" value={von} min={`${jahr}-01-01`} max={`${jahr}-12-31`} onChange={e => setVon(e.target.value)} /></Feld>
            <Feld label="Bis"><input className="bv-eingabe" type="date" value={bis} min={`${jahr}-01-01`} max={`${jahr}-12-31`} onChange={e => setBis(e.target.value)} /></Feld>
          </div>
          {fehler && <p className="bv-fehltext" role="alert">{fehler}</p>}
          <Buendel className="umbruch eza-nach-feld">
            <BuendelZeile akzent vorn={<ZeilenIcon><Sym n="druck" /></ZeilenIcon>} titel="Bescheinigung drucken" unter="Datum, Zeiten, Dauer und Einsatznummer; ohne Stichwort und Ort" onClick={drucken} />
          </Buendel>
          <p className="eza-fuss">Auf die Bescheinigung kommen nur bestätigte und korrigierte Zeiten.</p>
        </>
      )}
    </Seite>
  )
}
