// Sanitätsdienst in den Einsätzen (Plan 7.8 des Sanitätsdienstes; Owner, 26.12.2026): der Vorschlag „Aus der Dienstliste“
// für „Ich war dabei“, der Abschnitt im Überblick eines Einsatzes und das Prüfen der Zeiten gegen die Dienstliste.
// Die Dienstliste trägt niemanden ein und bestätigt nichts: Jeder gibt seine Zeit selbst an, die Führung bestätigt sie.
import { useCallback, useEffect, useRef, useState } from 'react'
import { newId } from '../../lib/ids'
import { funktionName, planeEintrag, planePruefung, pruefeEintrag } from '../../lib/einsatzdoku/anwesenheit'
import { istFehler, type EdAnwesenheit } from '../../lib/einsatzdoku/typen'
import { zeitMs } from '../../lib/einsatzdoku/zeit'
import { GLEICH_MIN, zeitenAbgleich, type Dienstzeit } from '../../lib/sanitaet/dienstzeiten'
import { Hinweis, Seite } from '../benutzer/bausteine'
import { san } from '../sanitaet/api'
import { fehltText, offeneZeiten, patientenText, stundenText, uhrBis, zeitraum, type MeineZeit, type Nachbereitung } from '../sanitaet/nachbereitung'
import { funktionGemerkt } from './anwesenheit'
import { eintraegeDesEinsatzes, nichtEingerichtet, type Stand } from './daten'
import { titel, type Einsatz } from './logik'
import { KeineVerbindung, NichtEingerichtet, Sym, type EzProps } from './teile'
import { AbKopf, Buendel, BuendelZeile, Gruppe, KopfMeta, PersonEintrag, ZeilenIcon } from './tiefe'
import { tagTeile } from './start'

/** So steht ein Eintrag aus dem Sanitätsdienst da, solange niemand etwas anderes wählt */
export const OHNE_FAHRZEUG_SAN = 'sonstiges'

/** Der oberste Vorschlag; ist zu dem Einsatz nichts bekannt, keiner. */
export function vorschlagVon(d: EzProps['d']): MeineZeit | null {
  if (d.anwesenheit !== 'ok') return null
  return offeneZeiten(d.dienstzeiten, d.eigene).find(z => !!d.einsatzFuer(z.einsatz_id)) ?? null
}

/** „Aus der Dienstliste“: eintragen mit einem Tipp, wenn die Funktion bekannt ist; sonst öffnet das ausgefüllte Formular. */
export function DienstVorschlag({ d, user, oeffne, z }: Pick<EzProps, 'd' | 'user' | 'oeffne'> & { z: MeineZeit }) {
  const uid = user?.id || ''
  // Dieselbe Kennung beim zweiten Versuch: Ging nur die Antwort verloren, zählt es trotzdem einmal
  const kennung = useRef(newId())
  const einsatz = d.einsatzFuer(z.einsatz_id)
  const funktion = funktionGemerkt(uid)
  const pr = einsatz && funktion && !(d.einstellungen.geofence.an && !d.fuehrung)
    ? pruefeEintrag({ id: kennung.current, einsatz_id: z.einsatz_id, user_id: uid, funktion, ohne_fahrzeug: OHNE_FAHRZEUG_SAN, von: z.von, bis: z.bis }, einsatz, Date.now(), { id: uid, fuehrung: d.fuehrung }, [])
    : null
  const werte = pr && !istFehler(pr) ? pr.werte : null
  const formular = () => oeffne('dabei', { id: z.einsatz_id })
  const stimmt = () => {
    if (!werte) return
    void d.ausfuehren(planeEintrag({ id: kennung.current, neu: true, organization_id: d.org, einsatz_id: z.einsatz_id, werte, status: 'offen' }), 'Eingetragen. Wer Einsätze verwaltet, bestätigt deine Zeit.')
  }
  const tag = tagTeile(zeitMs(z.von))
  return (
    <section className="eza-auf" aria-label="Einsatzzeit laut Dienstliste" style={{ marginBottom: 18 }}>
      <div className="eza-kicker">Einsatzzeit laut Dienstliste{tag && ` · ${tag.kurz}`}</div>
      <h2 className="eza-auf-titel">{z.stichwort || 'Sanitätsdienst'}</h2>
      <p className="nb-zeit">{uhrBis(z.von, z.bis)}</p>
      <p className="eza-auf-zeile">{stundenText((zeitMs(z.bis) ?? 0) - (zeitMs(z.von) ?? 0))} Sanitätsdienst{werte ? `, Funktion ${funktionName(funktion)}` : ''}. Bitte prüfe deine Einsatzzeit.</p>
      <div className="eza-auf-tun">
        {werte ? <>
          <button type="button" className="eza-vor" disabled={d.busy} onClick={stimmt}>{d.busy ? 'Wird eingetragen…' : 'Zeit übernehmen'}</button>
          <button type="button" className="eza-leise" onClick={formular}>Ändern</button>
        </> : <button type="button" className="eza-vor" onClick={formular}>Eintragen</button>}
      </div>
    </section>
  )
}

/** Was nach dem Dienst offen ist; null: kein Sanitätsdienst, nicht gebucht oder nicht zu sehen */
export function useNachbereitung(einsatzId: string, an: boolean, version: number): { n: Nachbereitung | null; stand: Stand; laden: () => Promise<void> } {
  const [s, setS] = useState<{ id: string; n: Nachbereitung | null; stand: Stand }>({ id: einsatzId, n: null, stand: 'laedt' })
  const nr = useRef(0)
  const laden = useCallback(async () => {
    if (!an || !einsatzId) return
    const x = ++nr.current
    const r = await san<Nachbereitung>('GET', `einsatz/${encodeURIComponent(einsatzId)}/nachbereitung`)
    if (x !== nr.current) return
    if (r.ok === true) setS({ id: einsatzId, n: r.d, stand: 'ok' })
    else setS(v => ({ id: einsatzId, n: r.grund === 'netz' && v.id === einsatzId ? v.n : null, stand: r.grund === 'netz' ? 'fehler' : 'fehlt' }))
  }, [einsatzId, an])
  useEffect(() => { void laden() }, [laden, version])
  useEffect(() => () => { nr.current++ }, [])
  return s.id === einsatzId ? { ...s, laden } : { n: null, stand: 'laedt', laden }
}

/** Abschnitt „Sanitätsdienst“ im Überblick eines Einsatzes */
export function SanitaetTeil({ n, einsatzId, geheZu }: { n: Nachbereitung; einsatzId: string; geheZu: EzProps['geheZu'] }) {
  if (!n.stellen.length) return null
  const weg = (seite: string) => () => geheZu(`/sanitaetsdienst?seite=${seite}&id=${encodeURIComponent(einsatzId)}`)
  const offen = n.protokolle.offen.length
  return (
    <>
      <AbKopf titel="Sanitätsdienst" />
      <Buendel className="umbruch">
        {n.stellen.map(s => (
          <BuendelZeile key={s.id} vorn={<ZeilenIcon><Sym n="stelle" /></ZeilenIcon>} titel={s.name} unter={`${s.status === 'beendet' ? uhrBis(s.von, s.bis) : 'läuft noch'}, ${patientenText(s.patienten)}`} wert="Dienst" onClick={weg('dienst')} />
        ))}
        {n.fertig && <BuendelZeile vorn={<ZeilenIcon><Sym n="liste" /></ZeilenIcon>} titel="Auswertung" unter={offen ? `anonym, ${offen === 1 ? '1 Protokoll' : `${offen} Protokolle`} noch offen` : 'anonym'} wert="Ansehen" onClick={weg('auswertung')} />}
      </Buendel>
    </>
  )
}

const zeitVon = (d: Dienstzeit) => `${uhrBis(d.von, d.bis)}${d.frueher ? ', vorzeitig ausgetragen' : ''}`

/** Führung: Einsatzzeiten eines Sanitätsdienstes prüfen, daneben die Dienstliste (?seite=zeiten&id=…) */
export function ZeitenSeite(p: EzProps & { einsatz: Einsatz }) {
  const { d, einsatz, zurueck, oeffne } = p
  const { n, stand } = useNachbereitung(einsatz.id, true, d.version)
  const [eintraege, setEintraege] = useState<EdAnwesenheit[]>([])
  const [anw, setAnw] = useState<Stand>('laedt')
  const [laeuft, setLaeuft] = useState(false)
  const lade = useCallback(async () => {
    try { setEintraege(await eintraegeDesEinsatzes(d.org, einsatz.id)); setAnw('ok') } catch (e) { setAnw(nichtEingerichtet(e) ? 'fehlt' : 'fehler') }
  }, [d.org, einsatz.id])
  useEffect(() => { void lade() }, [lade, d.version])

  const liste = n?.zeiten?.liste ?? []
  const a = zeitenAbgleich(eintraege, liste)
  // Die eigene Zeit bestätigt niemand nebenbei mit: Sie würde als „selbst bestätigt“ vermerkt
  const fuerAlle = a.gleich.filter(x => x.e.user_id !== d.uid)
  const zum = (e: EdAnwesenheit) => () => oeffne('anwesenheit', { id: e.id })
  async function alle() {
    if (laeuft) return
    setLaeuft(true)
    let ok = 0
    try {
      for (const x of fuerAlle) {
        if (await d.ausfuehren(planePruefung({ id: x.e.id, user_id: x.e.user_id, status: 'bestaetigt' }), '', true) !== 'ok') break
        ok++
      }
    } finally { setLaeuft(false) }
    void lade()
    if (ok) d.melden(ok === fuerAlle.length ? (ok === 1 ? 'Bestätigt.' : `${ok} Zeiten bestätigt.`) : `${ok} von ${fuerAlle.length} bestätigt.`, ok !== fuerAlle.length)
  }
  const laedt = anw === 'laedt' || (stand === 'laedt' && !n)
  const nochmal = () => { d.melden('Wird geladen …'); void lade(); void d.laden() }

  return (
    <Seite titel={titel(einsatz)} unter={['Einsatzzeiten', einsatz.unit].filter(Boolean).join(' · ')} zurueck={zurueck}
      reiter={<KopfMeta marken={[einsatz.status === 'abgeschlossen' ? 'Abgeschlossen' : 'Läuft']} zeit={n?.stellen.length ? zeitraum(n.stellen.reduce((x, s) => (s.von < x ? s.von : x), n.stellen[0].von), n.stellen.reduce((x, s) => (s.bis > x ? s.bis : x), n.stellen[0].bis)) : undefined} />}>
      {laedt ? <Hinweis oben>Wird geladen …</Hinweis>
        : anw === 'fehlt' ? <NichtEingerichtet was="„Ich war dabei“" oben />
          : anw === 'fehler' || (stand === 'fehler' && !n) ? <KeineVerbindung nochmal={nochmal} />
            : !n?.zeiten || !n.fertig ? <div className="bv-notiz"><b>{n && n.stellen.length ? 'Der Dienst läuft noch' : 'Keine Dienstliste'}</b><p>{n && n.stellen.length ? 'Die Zeiten lassen sich vergleichen, sobald alle Behandlungsstellen beendet sind.' : 'Zu diesem Einsatz gibt es keinen Sanitätsdienst. Die Einsatzzeiten stehen im Einsatz unter Anwesenheit.'}</p></div> : (
              <>
                {!a.gleich.length && !a.anders.length && (
                  <div className="bv-notiz"><b>{a.fertig ? 'Alles geprüft' : 'Noch keine Zeiten'}</b><p>{a.fertig ? `${a.fertig === 1 ? 'Eine Einsatzzeit ist' : `${a.fertig} Einsatzzeiten sind`} geprüft. ${fehltText(a.fehlt.length)}.` : 'Eingetragene Zeiten erscheinen hier zur Prüfung.'}</p></div>
                )}
                {a.gleich.length > 0 && <>
                  <AbKopf titel="Übereinstimmend" zahl={a.gleich.length} erst />
                  <Gruppe label="Übereinstimmend">
                    {a.gleich.map(({ e, d: x }) => (
                      <PersonEintrag key={e.id} ton="offen" name={e.user_name || x.name || 'Ohne Namen'} unter={`${uhrBis(e.von, e.bis)}${x.frueher ? ', vorzeitig ausgetragen' : ''}`} marke={e.user_id === d.uid ? 'Du' : undefined}
                        notiz={e.bemerkung ? `„${e.bemerkung}“` : undefined} label={`${e.user_name || x.name}, ${uhrBis(e.von, e.bis)}, öffnen zum Prüfen`} onClick={zum(e)} />
                    ))}
                  </Gruppe>
                  {fuerAlle.length > 0 && <button type="button" className="eza-vor nb-breit" disabled={d.busy || laeuft} onClick={() => { void alle() }}>{laeuft ? 'Wird bestätigt…' : fuerAlle.length === 1 ? 'Diese Zeit bestätigen' : `Alle ${fuerAlle.length} bestätigen`}</button>}
                  {fuerAlle.length < a.gleich.length && <p className="eza-fuss" style={{ marginTop: 12 }}>Deine eigene Zeit bestätigst du einzeln, sie wird als „selbst bestätigt“ vermerkt.</p>}
                </>}
                {a.anders.length > 0 && <>
                  <AbKopf titel="Abweichend" zahl={a.anders.length} erst={!a.gleich.length} />
                  <Gruppe label="Abweichend">
                    {a.anders.map(({ e, d: x }) => (
                      <PersonEintrag key={e.id} ton="offen" name={e.user_name || x?.name || 'Ohne Namen'} unter={<>{uhrBis(e.von, e.bis)}<br />{x ? `Dienstliste: ${zeitVon(x)}` : 'nicht in der Dienstliste'}</>} notiz={e.bemerkung ? `„${e.bemerkung}“` : undefined}
                        knopf={<button type="button" className="eza-klein" onClick={zum(e)} aria-label={`Zeit von ${e.user_name || 'Unbekannt'} prüfen`}>Prüfen</button>} onClick={zum(e)} />
                    ))}
                  </Gruppe>
                </>}
                {a.fehlt.length > 0 && <>
                  <AbKopf titel="Ausstehend" zahl={a.fehlt.length} />
                  <Gruppe label="Ausstehend">{a.fehlt.map(x => <PersonEintrag key={x.user_id} ton="still" name={x.name || 'Ohne Namen'} unter={`Dienstliste: ${zeitVon(x)}`} />)}</Gruppe>
                </>}
                {(a.gleich.length > 0 || a.anders.length > 0) && a.fertig > 0 && <p className="eza-fuss">{a.fertig === 1 ? 'Eine Zeit ist bereits geprüft und steht' : `${a.fertig} Zeiten sind bereits geprüft und stehen`} im Einsatz unter Anwesenheit.</p>}
                <p className="eza-fuss">Als übereinstimmend gilt eine Abweichung bis {GLEICH_MIN} Minuten. Einsatzzeiten werden nicht automatisch eingetragen: Die Dienstliste regelt den Zugang zu Patientendaten, die Einsatzzeit gibt jede Person selbst an.</p>
              </>
            )}
    </Seite>
  )
}

export const EZ_SAN_CSS = `
.eza-auf .nb-zeit{ margin: 6px 0 0; font-size: 34px; line-height: 1.1; font-weight: 800; font-style: italic; color: var(--lbf-akzent); font-variant-numeric: tabular-nums; }
.eza .bv .nb-breit{ width: 100%; justify-content: center; min-height: 52px; margin-top: 12px; }
`
