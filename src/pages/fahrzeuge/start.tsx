// Seiten der App Fahrzeuge zum Ansehen: Start (Zahlen im Kopf, „Fahrt eintragen“, laufende Fahrten, Fahrzeuge,
// Verwaltung), ein Fahrzeug (Lage, Stand, offene Mängel, letzte Fahrten, Stammdaten) und „Zu prüfen“ für die
// Verwaltung (Kilometer prüfen, bestätigen, laufende Fahrten). Formulare in fahrt.tsx, maengel.tsx, stammdaten.tsx.
import { useEffect, useState, type ReactNode } from 'react'
import { fahrzeugLage, fahrzeugZahlen, planeFahrzeug } from '../../lib/einsatzdoku/fahrzeuge'
import { bearbeitbar, letzterStand, planeBestaetigung, type WirksameFahrt } from '../../lib/einsatzdoku/kilometer'
import { maengelSortiert } from '../../lib/einsatzdoku/maengel'
import { tausender } from '../../lib/einsatzdoku/text'
import type { EdFahrt, EdFahrzeug, EdMangel } from '../../lib/einsatzdoku/typen'
import { berlinTeile } from '../../lib/einsatzdoku/zeit'
import { Abschnitt, Hinweis, Icon, Seite } from '../benutzer/bausteine'
import {
  aufgehobenZuBestaetigen, entwuerfe, fahrtenVon, fahrzeugArtName, kette, kmZuPruefen, laufendeFahrten, offeneMaengel, vorgaengerIn, zeitText, zuBestaetigen,
} from './rechnung'
import { darfEntwurf, FahrtZeile, FahrzeugZeile, KeineVerbindung, LAGE_NAME, MangelZeile, NichtEingerichtet, Sym, ZeilenSym, type FzProps } from './teile'

/** Wohin „Beenden“ führt: die eigene Fahrt direkt ändern, sonst (Verwaltung) als Korrektur. alle: die geladenen Fahrten (Kette). */
export function beendenZiel(f: WirksameFahrt, wer: FzProps['wer'], alle: Partial<EdFahrt>[] = []): { seite: string; p: Record<string, string> } | null {
  const b = bearbeitbar(f, Date.now(), wer, vorgaengerIn(alle, f))
  if (b === 'ja') return { seite: 'fahrt-bearbeiten', p: { id: f.id, beenden: '1' } }
  if (b === 'korrektur') return { seite: 'fahrt-korrektur', p: { id: f.id, beenden: '1' } }
  return null
}

function LaufendeListe({ p, liste, mitFahrzeug }: { p: FzProps; liste: WirksameFahrt[]; mitFahrzeug?: boolean }) {
  const { d, wer, oeffne } = p
  return (
    <div className="bv-flaeche">
      {liste.map(f => {
        const ziel = beendenZiel(f, wer, d.fahrtenListe)
        return (
          <FahrtZeile key={f.id} f={f} fz={d.fahrzeugVon(f.fahrzeug_id)} mitFahrzeug={mitFahrzeug} onClick={() => oeffne('fahrt', { id: f.id })}
            knopf={ziel ? <button type="button" className="fz-mini voll" onClick={() => oeffne(ziel.seite, ziel.p)}>Beenden</button> : undefined} />
        )
      })}
    </div>
  )
}

// ── Start ────────────────────────────────────────────────────────────────────────────────────────

export function Start(p: FzProps) {
  const { d, orgName, verwalten, wer, oeffne, zurHub } = p
  const [archivAuf, setArchivAuf] = useState(false)
  const geladen = d.fahrzeugeStand === 'ok' && d.maengelStand !== 'laedt'
  const z = fahrzeugZahlen(d.fahrzeuge, d.maengel)
  const zahl = (n: number) => (geladen ? String(n) : '–')
  const zahlen = (
    <div className="fz-zahlen">
      <div><small>Bereit</small><b>{zahl(z.einsatzbereit)}</b><span>von {geladen ? d.fahrzeuge.length : '–'}</span></div>
      <button type="button" onClick={() => oeffne('maengel')}><small>Mit Mangel</small><b>{zahl(z.mangel)}</b><span>eingeschränkt</span></button>
      <button type="button" className={z.nicht_einsatzbereit ? 'warn' : ''} onClick={() => oeffne('maengel')}><small>Nicht bereit</small><b>{zahl(z.nicht_einsatzbereit)}</b><span>laut Mangel</span></button>
    </div>
  )
  const eigeneLaufend = laufendeFahrten(d.wirksame, wer.id)
  // Automatische Einsatzfahrten, die diese Person ausfüllen darf (Kilometer fehlen)
  const offeneEntwuerfe = entwuerfe(d.wirksame).filter(f => darfEntwurf(p, f))
  const offen = offeneMaengel(d.maengel)
  const zuPruefen = verwalten ? kmZuPruefen(d.wirksame).length + zuBestaetigen(d.wirksame, d.fahrzeugeAlle).length + aufgehobenZuBestaetigen(d.fahrtenListe).length : 0
  const archiv = d.fahrzeugeMitArchiv.filter(f => f.archiviert)
  const fahrtNeu = () => oeffne('fahrt-neu', d.fahrzeuge.length === 1 ? { fz: d.fahrzeuge[0].id } : {})

  let inhalt: ReactNode
  if (d.fahrzeugeStand === 'fehlt') inhalt = <NichtEingerichtet was="Die App Fahrzeuge" oben />
  else if (d.fahrzeugeStand === 'fehler' && !d.fahrzeugeAlle.length) inhalt = <KeineVerbindung nochmal={() => { void d.laden() }} />
  else if (d.fahrzeugeStand === 'laedt') inhalt = <Hinweis oben>Wird geladen …</Hinweis>
  else {
    inhalt = (
      <>
        <div className="fz-knoepfe">
          <button type="button" className="fz-haupt" disabled={!d.fahrzeuge.length || d.fahrtenStand === 'fehlt'} onClick={fahrtNeu}><Sym n="fahrt" gross />Fahrt eintragen</button>
          <button type="button" className="fz-neben" disabled={!d.fahrzeuge.length || d.maengelStand === 'fehlt'} onClick={() => oeffne('mangel-neu')}><Sym n="mangel" />Mangel melden</button>
        </div>
        {d.fahrtenStand === 'fehlt' && <Hinweis>Das Fahrtenbuch ist am Server noch nicht eingerichtet. Fahrten lassen sich eintragen, sobald es bereit ist.</Hinweis>}
        {eigeneLaufend.length > 0 && <>
          <Abschnitt titel={eigeneLaufend.length === 1 ? 'Deine laufende Fahrt' : 'Deine laufenden Fahrten'} rechts={eigeneLaufend.length > 1 ? eigeneLaufend.length : undefined} />
          <LaufendeListe p={p} liste={eigeneLaufend} mitFahrzeug />
        </>}
        {offeneEntwuerfe.length > 0 && <>
          <Abschnitt titel="Einsatzfahrten ohne Kilometer" rechts={offeneEntwuerfe.length} />
          <div className="bv-flaeche">
            {offeneEntwuerfe.slice(0, 10).map(f => (
              <FahrtZeile key={f.id} f={f} fz={d.fahrzeugVon(f.fahrzeug_id)} mitFahrzeug onClick={() => oeffne('fahrt', { id: f.id })}
                knopf={<button type="button" className="fz-mini voll" onClick={() => oeffne('fahrt-bearbeiten', { id: f.id })}>Nachtragen</button>} />
            ))}
          </div>
          <Hinweis>Automatisch angelegt, weil das Fahrzeug am Einsatz war. Kilometer nachtragen, oder auf der Fahrt „Herausnehmen“, wenn es nicht gefahren ist.</Hinweis>
        </>}
        <Abschnitt titel="Fahrzeuge" rechts={d.fahrzeuge.length || undefined} />
        {d.fahrzeuge.length === 0 ? (
          <div className="bv-notiz">
            <b>Noch keine Fahrzeuge</b>
            <p>{verwalten ? 'Lege die Fahrzeuge eurer Organisation an, etwa „HLF 20“ mit Funkrufname und Kennzeichen.' : 'Fahrzeuge legt an, wer „Fahrzeuge verwalten“ hat, sonst die Leitung.'}</p>
            {verwalten && <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => oeffne('fahrzeug-neu')}>Fahrzeug anlegen</button></p>}
          </div>
        ) : (
          <div className="bv-flaeche">{d.fahrzeuge.map(fz => <FahrzeugZeile key={fz.id} fz={fz} d={d} onClick={() => oeffne('fahrzeug', { id: fz.id })} />)}</div>
        )}
        <Abschnitt titel="Mängel" rechts={d.maengelStand === 'ok' ? (offen.length ? `${offen.length} offen` : 'keine offen') : undefined} />
        <div className="bv-flaeche">
          <button type="button" className="bv-z" onClick={() => oeffne('maengel')}>
            <ZeilenSym n="mangel" />
            <span className="bv-tx"><b>Alle Mängel</b><small>{verwalten ? 'In Arbeit nehmen, als behoben oder kein Mangel abschließen' : 'Gemeldete Mängel und ihr Stand'}</small></span>
            <Icon n="weiter" className="bv-pfeil" />
          </button>
        </div>
        {verwalten && <>
          <Abschnitt titel="Verwalten" />
          <div className="bv-flaeche">
            <button type="button" className="bv-z" onClick={() => oeffne('pruefen')}>
              <ZeilenSym n="pruefen" />
              <span className="bv-tx"><b>Zu prüfen</b><small>Fahrten bestätigen, Kilometer prüfen, laufende Fahrten</small></span>
              {zuPruefen > 0 && <span className="fz-marken"><span className="fz-marke offen">{zuPruefen}</span></span>}
              <Icon n="weiter" className="bv-pfeil" />
            </button>
            <button type="button" className="bv-z" onClick={() => oeffne('fahrzeug-neu')}>
              <ZeilenSym n="plus" />
              <span className="bv-tx"><b>Fahrzeug anlegen</b><small>Name, Funkrufname, Kennzeichen, Art</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          </div>
        </>}
        {archiv.length > 0 && <>
          <button type="button" className="bv-aufklapp" aria-expanded={archivAuf} onClick={() => setArchivAuf(!archivAuf)}><Icon n={archivAuf ? 'runter' : 'weiter'} className="bv-klein" />Archiviert ({archiv.length})</button>
          {archivAuf && <div className="bv-flaeche">{archiv.map(fz => <FahrzeugZeile key={fz.id} fz={fz} d={d} onClick={() => oeffne('fahrzeug', { id: fz.id })} />)}</div>}
        </>}
        <Hinweis>Ein Mangel sperrt kein Fahrzeug: „Nicht einsatzbereit“ ist nur ein Hinweis. Responda alarmiert nicht.</Hinweis>
      </>
    )
  }
  return <Seite titel="Fahrzeuge" unter={orgName} zurueck={zurHub} zurueckLabel="Zurück zur Übersicht" reiter={zahlen}>{inhalt}</Seite>
}

// ── Ein Fahrzeug ─────────────────────────────────────────────────────────────────────────────────

export function FahrzeugSeite(p: FzProps & { id: string }) {
  const { d, orgName, verwalten, oeffne, zurueck, id, user } = p
  const nachladen = d.fahrzeugNachladen
  useEffect(() => { void nachladen(id) }, [id, nachladen])
  const fz = d.fahrzeugVon(id)
  if (!fz) {
    return (
      <Seite titel="Fahrzeug" unter={orgName} zurueck={zurueck}>
        {d.fahrzeugeStand === 'fehlt' ? <NichtEingerichtet was="Die App Fahrzeuge" oben /> : <Hinweis oben>{d.fahrzeugeStand === 'laedt' ? 'Wird geladen …' : d.fahrzeugeStand === 'fehler' ? 'Konnte nicht geladen werden. Bitte bei Verbindung erneut öffnen.' : 'Dieses Fahrzeug gibt es nicht.'}</Hinweis>}
      </Seite>
    )
  }
  const lage = fahrzeugLage(fz.id, d.maengel)
  const stand = fz.ohne_km ? null : letzterStand(d.wirksame, fz.id)
  const laufend = laufendeFahrten(d.wirksame).filter(f => f.fahrzeug_id === fz.id)
  const letzte = fahrtenVon(d.wirksame, fz.id, 8).filter(f => !laufend.some(l => l.id === f.id))
  const maengel = maengelSortiert(offeneMaengel(d.maengel, fz.id)) as EdMangel[]
  const jahr = berlinTeile(Date.now()).jahr

  async function archiv() {
    if (!fz || !user?.organization_id) return
    if (!fz.archiviert && !confirm(`„${fz.name}“ archivieren? Es steht dann nicht mehr zur Wahl. Fahrten, Einsatzzeiten und Mängel bleiben erhalten.`)) return
    await d.ausfuehren(planeFahrzeug({ id: fz.id, neu: false, organization_id: user.organization_id, werte: {}, archivieren: fz.archiviert ? '' : new Date().toISOString().replace('T', ' ') }),
      fz.archiviert ? 'Wieder in Gebrauch.' : 'Archiviert.')
  }

  return (
    <Seite titel={fz.name} unter={[fz.funkrufname, fahrzeugArtName(fz.art)].filter(Boolean).join(' · ')} zurueck={zurueck}
      rechts={verwalten ? <button type="button" className="bv-rund hell" aria-label="Stammdaten bearbeiten" title="Stammdaten bearbeiten" onClick={() => oeffne('fahrzeug-bearbeiten', { id: fz.id })}><Sym n="stift" /></button> : undefined}>
      {fz.archiviert ? (
        <div className="bv-notiz" style={{ marginTop: 4 }}><b>Archiviert</b><p>Seit {zeitText(fz.archiviert)}. Es steht nicht mehr zur Wahl; Fahrten, Einsatzzeiten und Mängel bleiben.</p></div>
      ) : (
        <div className="bv-notiz" style={{ marginTop: 4 }}>
          <b className={`fz-marke ${lage.lage}`} style={{ fontSize: 12 }}>{LAGE_NAME[lage.lage]}</b>
          <p>{lage.offen ? `${lage.offen === 1 ? 'Ein offener Mangel' : `${lage.offen} offene Mängel`}. Nur ein Hinweis, das Fahrzeug wird nicht gesperrt.` : 'Kein offener Mangel gemeldet.'}</p>
          {stand && <p>Letzter Stand {tausender(stand.km)} km{stand.am ? ` (${zeitText(stand.am)})` : ''}.</p>}
        </div>
      )}
      {!fz.archiviert && (
        <div className="fz-knoepfe" style={{ marginTop: 12 }}>
          <button type="button" className="fz-haupt" disabled={d.fahrtenStand === 'fehlt'} onClick={() => oeffne('fahrt-neu', { fz: fz.id })}><Sym n="fahrt" gross />Fahrt eintragen</button>
          <button type="button" className="fz-neben" disabled={d.maengelStand === 'fehlt'} onClick={() => oeffne('mangel-neu', { fz: fz.id })}><Sym n="mangel" />Mangel melden</button>
        </div>
      )}
      {laufend.length > 0 && <>
        <Abschnitt titel={laufend.length === 1 ? 'Laufende Fahrt' : 'Laufende Fahrten'} />
        <LaufendeListe p={p} liste={laufend} />
      </>}
      {maengel.length > 0 && <>
        <Abschnitt titel="Offene Mängel" rechts={maengel.length} />
        <div className="bv-flaeche">{maengel.map(m => <MangelZeile key={m.id} m={m} onClick={() => oeffne('mangel', { id: m.id })} />)}</div>
      </>}
      <Abschnitt titel="Letzte Fahrten" />
      <div className="bv-flaeche">
        {d.fahrtenStand === 'fehlt' ? <div className="fz-leer">Das Fahrtenbuch ist noch nicht eingerichtet.</div>
          : !letzte.length ? <div className="fz-leer">{d.fahrtenStand === 'laedt' ? 'Wird geladen …' : 'Noch keine Fahrt eingetragen.'}</div>
            : letzte.map(f => <FahrtZeile key={f.id} f={f} fz={fz} onClick={() => oeffne('fahrt', { id: f.id })} />)}
        <button type="button" className="bv-z" onClick={() => oeffne('fahrtenbuch', { fz: fz.id, jahr: String(jahr) })}>
          <ZeilenSym n="buch" />
          <span className="bv-tx"><b>Fahrtenbuch</b><small>Alle Fahrten je Jahr, Summen, CSV und Druck</small></span>
          <Icon n="weiter" className="bv-pfeil" />
        </button>
        <button type="button" className="bv-z" onClick={() => oeffne('maengel', { fz: fz.id })}>
          <ZeilenSym n="liste" />
          <span className="bv-tx"><b>Alle Mängel dieses Fahrzeugs</b><small>Auch erledigte</small></span>
          <Icon n="weiter" className="bv-pfeil" />
        </button>
      </div>
      <Abschnitt titel="Stammdaten" />
      <div className="bv-flaeche">
        <dl className="fz-angabe">
          <dt>Art</dt><dd>{fahrzeugArtName(fz.art) || '–'}</dd>
          {fz.funkrufname && <><dt>Funkrufname</dt><dd>{fz.funkrufname}</dd></>}
          {fz.kennzeichen && <><dt>Kennzeichen</dt><dd>{fz.kennzeichen}</dd></>}
          {fz.standort && <><dt>Standort</dt><dd>{fz.standort}</dd></>}
          {fz.lager_ort_name && <><dt>Lager-Ort</dt><dd>{fz.lager_ort_name}</dd></>}
          <dt>Kilometer</dt><dd>{fz.ohne_km ? 'Ohne Kilometerstand' : 'Im Fahrtenbuch geführt'}</dd>
          <dt>Pumpe</dt><dd>{fz.pumpe ? 'Pumpenlaufzeit wird abgefragt' : 'Ohne Pumpenlaufzeit'}</dd>
          {fz.bemerkung && <><dt>Bemerkung</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{fz.bemerkung}</dd></>}
        </dl>
      </div>
      {verwalten && <>
        <Abschnitt titel="Verwalten" />
        <div className="bv-flaeche">
          <button type="button" className="bv-z" onClick={() => oeffne('fahrzeug-bearbeiten', { id: fz.id })}>
            <ZeilenSym n="stift" />
            <span className="bv-tx"><b>Stammdaten bearbeiten</b></span>
            <Icon n="weiter" className="bv-pfeil" />
          </button>
          {!fz.ohne_km && !fz.archiviert && (
            <button type="button" className="bv-z" onClick={() => oeffne('fahrt-neu', { fz: fz.id, art: 'zaehlerstand' })}>
              <ZeilenSym n="fahrt" />
              <span className="bv-tx"><b>Zählerstand setzen</b><small>Etwa nach einem Tachotausch; Fahrten danach rechnen ab diesem Stand</small></span>
              <Icon n="weiter" className="bv-pfeil" />
            </button>
          )}
          <button type="button" className={`bv-z${fz.archiviert ? ' akzent' : ' gefahr'}`} disabled={d.busy} onClick={() => { void archiv() }}>
            <span className="bv-tx"><b>{fz.archiviert ? 'Wieder in Gebrauch nehmen' : 'Archivieren'}</b><small style={{ fontWeight: 400 }}>{fz.archiviert ? 'Steht dann wieder zur Wahl' : 'Statt löschen: Nachweise bleiben erhalten'}</small></span>
          </button>
        </div>
      </>}
    </Seite>
  )
}

// ── Zu prüfen (Verwaltung) ───────────────────────────────────────────────────────────────────────

export function Pruefen(p: FzProps) {
  const { d, orgName, verwalten, oeffne, zurueck } = p
  const [laeuft, setLaeuft] = useState(false)
  if (!verwalten) return <Seite titel="Zu prüfen" unter={orgName} zurueck={zurueck}><Hinweis oben>Fahrten bestätigt, wer „Fahrzeuge verwalten“ hat, sonst die Leitung.</Hinweis></Seite>
  const km = kmZuPruefen(d.wirksame)
  const best = zuBestaetigen(d.wirksame, d.fahrzeugeAlle)
  const aufgehoben = aufgehobenZuBestaetigen(d.fahrtenListe)
  const laufend = laufendeFahrten(d.wirksame)
  const fz = (id: string): Partial<EdFahrzeug> | null => d.fahrzeugVon(id)

  async function bestaetigen(id: string) {
    await d.ausfuehren(planeBestaetigung(id), 'Fahrt bestätigt.')
  }
  async function alleBestaetigen() {
    if (!best.length || !confirm(`${best.length === 1 ? 'Eine Fahrt' : `${best.length} Fahrten`} bestätigen? Danach lassen sie sich nur noch als Korrektur ändern.`)) return
    setLaeuft(true)
    let n = 0
    for (const f of best) {
      const r = await d.ausfuehren(planeBestaetigung(f.id), '', true)
      if (r !== 'ok') break
      n++
    }
    setLaeuft(false)
    if (n) d.melden(n === 1 ? 'Eine Fahrt bestätigt.' : `${n} Fahrten bestätigt.`)
  }

  return (
    <Seite titel="Zu prüfen" unter={orgName} zurueck={zurueck}>
      {d.fahrtenStand === 'fehlt' ? <NichtEingerichtet was="Das Fahrtenbuch" oben /> : d.fahrtenStand === 'laedt' ? <Hinweis oben>Wird geladen …</Hinweis> : <>
        <Abschnitt titel="Kilometer prüfen" erst rechts={km.length || 'nichts'} />
        {km.length ? (
          <div className="bv-flaeche">
            {km.map(f => (
              <FahrtZeile key={f.id} f={f} fz={fz(f.fahrzeug_id)} mitFahrzeug onClick={() => oeffne('fahrt', { id: f.id })}
                knopf={<button type="button" className="fz-mini" disabled={d.busy || laeuft} onClick={() => oeffne('fahrt', { id: f.id })}>Ansehen</button>} />
            ))}
          </div>
        ) : <div className="bv-notiz"><p>Keine Fahrt mit auffälligen Kilometern.</p></div>}
        {km.length > 0 && <Hinweis>Kilometer unter dem letzten Stand oder über die nächste Fahrt hinaus sind mit Begründung eingetragen. Stimmen sie, bestätigen; sonst korrigieren.</Hinweis>}

        <Abschnitt titel="Zu bestätigen" rechts={best.length || 'nichts'} />
        {best.length ? (
          <div className="bv-flaeche">
            {best.map(f => (
              <FahrtZeile key={f.id} f={f} fz={fz(f.fahrzeug_id)} mitFahrzeug onClick={() => oeffne('fahrt', { id: f.id })}
                knopf={<button type="button" className="fz-mini voll" disabled={d.busy || laeuft} onClick={() => { void bestaetigen(f.id) }}>Bestätigen</button>} />
            ))}
          </div>
        ) : <div className="bv-notiz"><p>Alle fertigen Fahrten sind bestätigt.</p></div>}
        {best.length > 1 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="bv-knopf" disabled={d.busy || laeuft} onClick={() => { void alleBestaetigen() }}>{laeuft ? 'Bestätigt …' : `Alle ${best.length} bestätigen`}</button>
          </div>
        )}

        {aufgehoben.length > 0 && <>
          <Abschnitt titel="Aufgehoben" rechts={aufgehoben.length} />
          <div className="bv-flaeche">
            {aufgehoben.map(a => {
              const k = kette(d.fahrtenListe, a.id)
              const werte = (k && k.glieder.find(x => x.id === a.korrektur_von)) || a
              return (
                <div key={a.id} className="bv-z fz-mit-knopf">
                  <button type="button" className="fz-zeile-knopf" onClick={() => oeffne('fahrt', { id: a.id })}>
                    <span className="fz-strich aufgehoben" aria-hidden="true" />
                    <span className="bv-tx">
                      <b>{[a.fahrzeug_name || werte.fahrzeug_name, werte.beginn ? zeitText(werte.beginn) : ''].filter(Boolean).join(' · ') || 'Fahrt'}</b>
                      <small>Aufgehoben{a.eingetragen_von_name ? ` von ${a.eingetragen_von_name}` : ''}{a.korrektur_grund ? `: ${a.korrektur_grund}` : ''}</small>
                      <small className="fz-zeit">{zeitText(a.created)}</small>
                    </span>
                  </button>
                  <button type="button" className="fz-mini voll" disabled={d.busy || laeuft} onClick={() => { void bestaetigen(a.id) }}>Bestätigen</button>
                </div>
              )
            })}
          </div>
          <Hinweis>Aufgehobene Fahrten fehlen im Fahrtenbuch. Stimmt das Aufheben, bestätigen; sonst die Fahrt wieder eintragen.</Hinweis>
        </>}

        <Abschnitt titel="Laufende Fahrten" rechts={laufend.length || 'keine'} />
        {laufend.length ? <LaufendeListe p={p} liste={laufend} mitFahrzeug /> : <div className="bv-notiz"><p>Gerade läuft keine Fahrt.</p></div>}

        {d.korrekturHinweise.length > 0 && <>
          <Abschnitt titel="Korrekturen ansehen" rechts={d.korrekturHinweise.length} />
          <div className="bv-flaeche">
            {d.korrekturHinweise.map(h => (
              <button key={`${h.code}:${h.id}`} type="button" className="bv-z" onClick={() => oeffne('fahrt', { id: h.id })}>
                <span className="fz-strich pruefen" aria-hidden="true" />
                <span className="bv-tx"><b>{h.code === 'kreis' ? 'Korrekturen im Kreis' : 'Zweimal korrigiert'}</b>
                  <small>{h.code === 'kreis' ? 'Eine Korrektur verweist auf sich selbst zurück; sie zählt nicht.' : 'Dieselbe Fassung wurde zweimal korrigiert; es gilt die neueste. Bitte prüfen, ob das stimmt.'}</small></span>
              </button>
            ))}
          </div>
        </>}
        <Hinweis>Bestätigte Fahrten lassen sich nur noch als Korrektur ändern. Eine Fahrt anderer beendet die Verwaltung als Korrektur.</Hinweis>
      </>}
    </Seite>
  )
}
