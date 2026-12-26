// Ein Patient der Behandlungsstelle: nachsehen, neu einschätzen (ohne Vorwahl), Name auf Antippen, Platz, Stand,
// Übergabe, Protokoll, Notizen, Verlauf, beenden mit Verbleib. Jeder Schritt trägt die Fassung des Falls: Hat jemand
// anderes ihn inzwischen geändert, lehnt der Server ab, und die Seite zeigt den neuen Stand.
import { Fragment, useState } from 'react'
import { uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import { LAENGEN, type Stand, type StufeId } from '../../lib/sanitaet/typen'
import { VERBLEIB, verbleibInfo } from '../../lib/sanitaet/verbleib'
import { platzName } from '../../lib/sanitaet/weg'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import { AbKopf, Buendel, BuendelZeile, EndeWege, KopfZahlen, ZeilenIcon } from '../einsaetze/tiefe'
import { AngabenFelder } from './aufnahme'
import { OrtUndZiel, PlatzAuswahl, WarDraussen, WegKarte } from './draussen'
import { zeitText, type EinsatzAntwort } from './einrichten'
import {
  ankunftPb, angabenAus, angabenBody, angabenZusammen, fallTitel, fallVerlaufText, feldZuGrund, nummerText, serverZeit, sichtung, STAND_WAHL, stufeGesetzt, uebergabeListe, unveraendert, verbleibFelder,
  verbleibText, verlaufGruppen, wegZeilen, type Angaben, type FallAntwort, type FallVoll,
} from './patient'
import { Marke, nb, NameZeile, StufenWahl, useName } from './patientTeile'
import { useFall, WartetBand } from './netz'
import { Laedt, Stoerung, Sym, TAKT_MS, useLaden, useSchritt, type SdProps } from './teile'

const pfad = (id: string) => `faelle/${encodeURIComponent(id)}`

export function FallSeite(p: SdProps & { fallId: string }) {
  const { fallId, orgName, zurueck, melden, wer, oeffne, geheZu, g } = p
  const { d, fehler, laden, alt } = useFall(fallId, g, TAKT_MS)
  const { schritt, laeuft } = useSchritt(melden, g, laden)
  const [auf, setAuf] = useState<'' | 'stufe' | 'platz' | 'stand' | 'zustaendig'>('')
  const [stufe, setStufe] = useState<StufeId | ''>('')
  if (!d) return <Seite titel="Patient" unter={orgName} zurueck={zurueck}>{g.nochNichtDa(fallId) ? <NichtAngenommen oeffne={oeffne} /> : fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>

  const { fall: f, darf } = d
  const jetzt = serverZeit(d, Date.now())
  const da = f.stand !== 'beendet' && f.stand !== 'storniert', offen = f.stand !== 'storniert' && !f.ueberfuehrt_am
  const arbeiten = darf.arbeiten && da
  // Platz, Stand und Übergabe nur mit Netz: Zwei Geräte würden sonst Verschiedenes festlegen
  const mitNetz = arbeiten && !alt
  const weg = f.stand === 'draussen' ? f.weg : null, haltName = f.halt_belegt ? '' : platzName(f.halt_platz_id, d.stelle.plaetze, '')
  const s = sichtung(f, d.verlauf, wer.id, jetzt)
  const klappe = (x: typeof auf) => { setAuf(auf === x ? '' : x); setStufe('') }
  const tu = async (name: string, body: Record<string, unknown>, ok: string) => {
    const r = await schritt<{ fall: FallVoll }>(f.id, name, { ...body, version: f.version }, ok)
    // Bei „inzwischen geändert“ zu: erst den neuen Stand ansehen, dann neu wählen
    if (r && (r.ok === true || r.grund === 'version')) { setAuf(''); setStufe('') }
    return r
  }
  const protokoll = () => geheZu(`/sanitaetsdienst/protokoll/${f.id}`)
  return (
    <Seite titel="Patient" unter={`${d.stelle.name}${d.einsatz.nummer ? ` · Nr. ${d.einsatz.nummer}` : ''}`} zurueck={zurueck}
      reiter={<>
        <KopfZahlen zahlen={[{ wert: f.nummer ? String(f.nummer) : 'neu', name: f.nummer ? 'Nummer' : 'Ohne Nummer' }, { wert: f.kurz === 'unbekannt' ? '?' : f.kurz || '–', name: f.kurz === 'unbekannt' ? 'Unbekannt' : 'Initialen' }, { wert: f.alter ? f.alter.replace(' J.', '').replace(' Mon.', '') : '–', name: f.alter_einheit === 'monate' ? 'Monate' : 'Alter' }]} />
        <div className="sd-kopfmarke"><Marke stufe={f.stufe} gross /><span>{weg ? (weg.schritt === 'unterwegs' ? (weg.ort ? `Transport von ${weg.ort}` : 'Transport zur Stelle') : weg.ort || 'Ort noch offen') : da ? f.platz || (f.stand === 'wartet' ? 'Wartebereich' : 'Ohne Platz') : f.stand_name}</span></div>
        {weg ? <div className="sd-kopfzeile"><b>{weg.schritt === 'unterwegs' ? 'Transport' : 'Außeneinsatz'}</b>{[`seit ${weg.schritt === 'unterwegs' ? weg.seit : wegZeilen(f).find(x => x.um)?.um ?? '?'}`, weg.trupp].filter(Boolean).map(x => ` · ${x}`)}</div>
          : <div className="sd-kopfzeile"><b>{f.stand_name}</b>{f.seit && ` · Ankunft ${f.seit}`}{f.wartet && ` · ${f.stand === 'wartet' ? 'wartet' : 'gewartet'} ${f.wartet}`}{f.gleich && ` · ${f.gleich} anwesend`}</div>}
      </>}>
      <WartetBand g={g} oeffne={oeffne} fallId={f.id} />
      {fehler && <p className="sd-band" role="alert"><b>Keine Verbindung.</b> Angezeigt wird der Stand dieses Geräts. {weg ? 'Zeiten, Ort und Trupp, Ersteinschätzung' : 'Ersteinschätzung, Kontrolle'}, Notizen, Angaben, Protokoll und Beenden sind weiter möglich und werden später übertragen.</p>}

      {weg && arbeiten && <WegKarte d={d} alt={alt} g={g} tu={tu} laeuft={laeuft} jetzt={jetzt} melden={melden} beenden={v => oeffne('beenden', { f: f.id, v })} />}
      {weg && arbeiten && <>
        <AbKopf titel="Ersteinschätzung" />
        <Buendel className="umbruch">
          <BuendelZeile vorn={<ZeilenIcon><Icon n="haken" /></ZeilenIcon>} titel={f.wort} unter={f.stufe ? stufeGesetzt(f, d.verlauf, jetzt).replace(/^Jetzt .*?, gesetzt /, 'gesetzt ') : 'Auch erst in der Behandlungsstelle möglich'} wert={f.stufe ? 'Ändern' : 'Festlegen'} offen={auf === 'stufe'} onClick={() => klappe('stufe')} />
          {auf === 'stufe' && <div className="eza-zl-auf dr-auf">
            <p className="eza-auf-zeile" style={{ margin: '0 0 12px' }}>Die Dringlichkeitsstufe ist nicht vorausgewählt.</p>
            <StufenWahl wert={stufe} onChange={setStufe} jetzt={f.stufe} />
            <div className="sd-tun"><button type="button" className="eza-vor" disabled={!stufe || !!laeuft} onClick={() => { void tu('einschaetzen', { stufe }, 'Einschätzung gespeichert.') }}>{laeuft === 'einschaetzen' ? 'Speichert…' : 'Einschätzung speichern'}</button></div>
          </div>}
        </Buendel>
      </>}
      {arbeiten && !weg && (
        <section className="eza-auf" aria-label="Verlaufskontrolle">
          <div className="eza-kicker">{s.kicker}</div>
          <h2 className="eza-auf-titel klein">{nb(s.titel)}</h2>
          {s.zeile && <p className="eza-auf-zeile">{nb(s.zeile)}.</p>}
          {auf !== 'stufe' ? (
            <div className="sd-tun">
              {s.nachgesehen && <button type="button" className={s.faellig ? 'eza-vor' : 'eza-klein'} disabled={!!laeuft} onClick={() => { void tu('nachgesehen', {}, 'Kontrolliert, unverändert.') }}><Icon n="haken" />Kontrolliert, unverändert</button>}
              <button type="button" className={s.nachgesehen ? 'eza-klein' : 'eza-vor'} disabled={!!laeuft} onClick={() => klappe('stufe')}>{f.stufe ? 'Erneut einschätzen' : 'Ersteinschätzung durchführen'}</button>
              {s.zurueck && !alt && <button type="button" className="sd-verweis" style={{ minHeight: 40 }} disabled={!!laeuft} onClick={() => { void tu('nachgesehen-zurueck', {}, 'Zurückgenommen.') }}>Kontrolle zurücknehmen</button>}
            </div>
          ) : (
            <div style={{ marginTop: 18 }}>
              <p className="eza-auf-zeile" style={{ margin: '0 0 12px' }}>{stufeGesetzt(f, d.verlauf, jetzt) || 'Die Ersteinschätzung steht noch aus'}. Die Dringlichkeitsstufe ist nicht vorausgewählt.</p>
              <StufenWahl wert={stufe} onChange={setStufe} jetzt={f.stufe} />
              <div className="sd-tun">
                <button type="button" className="eza-vor" disabled={!stufe || !!laeuft} onClick={() => { void tu('einschaetzen', { stufe }, 'Einschätzung gespeichert.') }}>{laeuft === 'einschaetzen' ? 'Speichert…' : 'Einschätzung speichern'}</button>
                <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => klappe('')}>Abbrechen</button>
              </div>
            </div>
          )}
        </section>
      )}
      {!da && (
        <section className="eza-auf" aria-label="Beendet">
          <div className="eza-kicker">{f.stand === 'storniert' ? `Storniert ${zeitText(f.storniert_am, jetzt)}` : `Beendet ${zeitText(f.beendet_am, jetzt)}`}</div>
          <h2 className="eza-auf-titel klein">{f.stand === 'storniert' ? f.storno_grund || 'Storniert' : verbleibText(f) || 'Beendet'}</h2>
          {f.verbleib_text && <p className="eza-auf-zeile">{f.verbleib_text}</p>}
          {f.stand === 'beendet' && !f.ueberfuehrt_am && (
            <div className="sd-tun">
              {darf.dokumentieren && <button type="button" className="eza-vor" onClick={protokoll}>Protokoll vervollständigen</button>}
              {darf.arbeiten && !alt && <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => { if (confirm('Beenden zurücknehmen? Der Patient steht dann wieder auf der Tafel.')) void tu('beenden-zurueck', {}, 'Wieder auf der Tafel.') }}>Beenden zurücknehmen</button>}
            </div>
          )}
        </section>
      )}

      {(f.hat_name || offen) && <div className="sd-zwoelf"><NameZeile key={f.id} fallId={f.id} hatName={f.hat_name} unbekannt={f.unbekannt} melden={melden} lokal={g.aufnahme(f.id)} /></div>}

      {weg && arbeiten && <OrtUndZiel d={d} alt={alt} g={g} wer={wer.id} tu={tu} laeuft={!!laeuft} />}
      {da && !weg && <>
        <AbKopf titel="Platz und Status" />
        <Buendel>
          <BuendelZeile vorn={<ZeilenIcon><Sym n="liege" /></ZeilenIcon>} titel={f.platz || 'Ohne Platz'} unter="Platz" wert={mitNetz ? 'Verlegen' : undefined} offen={auf === 'platz'} onClick={mitNetz ? () => klappe('platz') : undefined} />
          {auf === 'platz' && mitNetz && <PlatzAuswahl g={g} f={f} laeuft={!!laeuft} wert={f.platz_id === '' ? '' : null} ohne="Ohne Platz" waehle={(id, name) => { if (id !== f.platz_id) void tu('platz', { platz_id: id }, name ? `Jetzt ${name}.` : 'Jetzt ohne Platz.') }} />}
          {haltName && !f.platz && <BuendelZeile vorn={<ZeilenIcon><Sym n="liege" /></ZeilenIcon>} titel={`${haltName} ist freigehalten`} unter="für diesen Patienten" wert={mitNetz ? 'Dorthin' : undefined} disabled={!!laeuft} onClick={mitNetz ? () => { void tu('platz', { platz_id: f.halt_platz_id }, `Jetzt ${haltName}.`) } : undefined} />}
          <BuendelZeile vorn={<ZeilenIcon><Sym n="uhr" /></ZeilenIcon>} titel={f.stand_name} unter="Status" wert={mitNetz ? 'Ändern' : undefined} offen={auf === 'stand'} onClick={mitNetz ? () => klappe('stand') : undefined} />
          {auf === 'stand' && mitNetz && (
            <div className="sd-wahl eza-zl-auf"><div className="bv-segmente" role="group" aria-label="Status">
              {STAND_WAHL.map(x => <button key={x.id} type="button" className="bv-seg" aria-pressed={f.stand === x.id} disabled={!!laeuft || f.stand === x.id} onClick={() => { void tu('stand', { stand: x.id as Stand }, `Status: ${x.name}.`) }}>{x.name}</button>)}
            </div></div>
          )}
          <BuendelZeile vorn={<ZeilenIcon><Sym n="person" /></ZeilenIcon>} titel={f.zustaendig || 'Keine zuständige Person'} unter="Zuständig" wert={mitNetz ? (f.zustaendig ? 'Übergeben' : 'Festlegen') : undefined} offen={auf === 'zustaendig'} onClick={mitNetz ? () => klappe('zustaendig') : undefined} />
          {auf === 'zustaendig' && mitNetz && <Uebergeben einsatzId={d.einsatz.id} fall={f} ich={wer.id} laeuft={!!laeuft} waehle={(id, name) => { void tu('zustaendig', { user_id: id }, id ? `Zuständig: ${name}.` : 'Keine zuständige Person.') }} />}
        </Buendel>
        {arbeiten && alt && <Hinweis>Verlegen, Statusänderung und Übergabe sind nur mit Netz möglich.</Hinweis>}
      </>}

      {f.stand !== 'storniert' && <>
        <AbKopf titel="Protokoll" />
        <Buendel className="umbruch">
          <BuendelZeile vorn={<ZeilenIcon><Sym n="protokoll" /></ZeilenIcon>} titel={f.ueberfuehrt_am ? 'Abgeschlossen' : d.doku.leer ? (f.von_draussen ? 'Begonnen, Zeiten ausgefüllt' : 'Noch nicht begonnen') : 'Protokoll'} akzent={!f.ueberfuehrt_am}
            unter={f.ueberfuehrt_am ? zeitText(f.ueberfuehrt_am, jetzt) : d.doku.bearbeitet_am ? `zuletzt ${zeitText(d.doku.bearbeitet_am, jetzt)}, ${d.doku.bearbeitet_von}` : 'Einsatzprotokoll, gemeinsam dokumentiert'} onClick={protokoll} />
          {offen && !alt && darf.uebernehmen && f.abschluss_durch !== wer.id && <BuendelZeile vorn={<ZeilenIcon><Icon n="haken" /></ZeilenIcon>} titel="Abschluss des Protokolls übernehmen" unter="Auch nach deinem Dienst möglich, bis 24 Stunden" disabled={!!laeuft} onClick={() => { void tu('uebernehmen', {}, 'Eingetragen: Du schließt das Protokoll ab.') }} />}
        </Buendel>
        {f.abschluss_durch === wer.id && offen && <Hinweis>Du hast übernommen, dieses Protokoll abzuschließen.</Hinweis>}
      </>}

      <AbKopf titel="Angaben" />
      <Buendel className="umbruch">
        <BuendelZeile titel={f.beschwerde || 'Keine Beschwerde eingetragen'} unter={[f.kennzeichen && `Kennzeichen ${f.kennzeichen}`, f.alter, f.seit && `gekommen ${f.seit}`].filter(Boolean).join(' · ')}
          wert={offen && darf.dokumentieren ? 'Ändern' : undefined} onClick={offen && darf.dokumentieren ? () => oeffne('angaben', { f: f.id }) : undefined} />
      </Buendel>

      {f.von_draussen && !weg && <WarDraussen d={d} tu={tu} laeuft={!!laeuft} melden={melden} darf={offen && darf.dokumentieren} />}

      <AbKopf titel="Verlauf" />
      {offen && darf.dokumentieren && <Notiz laeuft={laeuft} speichern={async text => !!(await schritt(f.id, 'notiz', { text }, 'Notiz gespeichert.'))?.ok} />}
      {alt && !!f.nummer && !d.verlauf.some(v => v.art === 'aufnahme' || v.art === 'beginn_draussen') && <Hinweis>Frühere Einträge sind auf diesem Gerät nicht gespeichert. Sie erscheinen, sobald wieder Netz verfügbar ist.</Hinweis>}
      {d.verlauf.length > 0 && <ul className="eza-liste sd-verlauf">
        {verlaufGruppen(f, d.verlauf).map(gr => <Fragment key={gr.titel}>
          {gr.titel && <li className="k">{gr.titel}</li>}
          {gr.zeilen.map(v => <li key={v.id}>{fallVerlaufText(v)}<small>{[zeitText(v.am, jetzt), v.wer, v.nachgetragen ? 'nachgetragen' : ''].filter(Boolean).join(', ')}</small></li>)}
        </Fragment>)}
      </ul>}
      {darf.zugriffe && <Zugriffe fallId={f.id} jetzt={jetzt} />}

      {offen && (da ? darf.dokumentieren || darf.stornieren : darf.stornieren) && (
        <EndeWege hinweis={weg ? 'Endet die Versorgung vor Ort, hier beenden. Das Protokoll lässt sich danach vervollständigen.' : da ? 'Beenden gibt den Platz frei. Das Protokoll lässt sich danach vervollständigen.' : undefined}>
          {da && darf.dokumentieren && <button type="button" onClick={() => oeffne('beenden', { f: f.id })}>Behandlung beenden</button>}
          {darf.stornieren && <Storno laeuft={!!laeuft} stornieren={async grund => { await tu('stornieren', { grund }, 'Storniert.') }} />}
        </EndeWege>
      )}
    </Seite>
  )
}

/** Eine Aufnahme, die der Server nicht genommen hat: Der Inhalt steht noch auf dem Gerät. */
function NichtAngenommen({ oeffne }: { oeffne: SdProps['oeffne'] }) {
  return <div className="bv-notiz" role="alert"><b>Noch nicht übertragen</b><p>Diese Aufnahme liegt noch auf diesem Gerät.</p><p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} onClick={() => oeffne('wartet')}>Ansehen</button></p></div>
}

function Uebergeben({ einsatzId, fall, ich, laeuft, waehle }: { einsatzId: string; fall: FallVoll; ich: string; laeuft: boolean; waehle: (id: string, name: string) => void }) {
  const { d, fehler, laden } = useLaden<EinsatzAntwort>(`einsatz/${encodeURIComponent(einsatzId)}`)
  if (!d) return <div className="sd-wahl eza-zl-auf">{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <p>Lädt die Dienstliste…</p>}</div>
  return (
    <div className="sd-wahl eza-zl-auf"><div className="bv-segmente" role="group" aria-label="Zuständig">
      {uebergabeListe(d.dienstliste, ich).map(x => <button key={x.id} type="button" className="bv-seg" aria-pressed={fall.zustaendig_id === x.id} disabled={laeuft || fall.zustaendig_id === x.id} onClick={() => waehle(x.id, x.name)}>{x.id === ich ? 'Ich' : x.name}</button>)}
      {fall.zustaendig_id && <button type="button" className="bv-seg" disabled={laeuft} onClick={() => waehle('', '')}>Keine Person</button>}
    </div></div>
  )
}

function Notiz({ laeuft, speichern }: { laeuft: string; speichern: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('')
  return (
    <div style={{ marginBottom: 14 }}>
      <Feld label="Notiz" zusatz={text ? `${text.length} / ${LAENGEN.NOTIZ}` : 'wird ins Protokoll übernommen'} erst><textarea className="bv-eingabe" style={{ minHeight: 72 }} value={text} maxLength={LAENGEN.NOTIZ} onChange={e => setText(e.target.value)} placeholder="z. B. wieder blasser, klagt über Schwindel" /></Feld>
      {text.trim() !== '' && <div className="sd-knoepfe"><button type="button" className="eza-klein voll" disabled={!!laeuft} onClick={() => { void speichern(text).then(ok => { if (ok) setText('') }) }}>{laeuft === 'notiz' ? 'Speichert…' : 'Notiz speichern'}</button></div>}
    </div>
  )
}

const ZUGRIFF: Record<string, string> = { fall: 'Patient geöffnet', name: 'Name aufgedeckt', doku: 'Protokoll geöffnet' }

/** Für Leitung und ärztliche Leitung: wer den Patienten geöffnet oder den Namen aufgedeckt hat */
function Zugriffe({ fallId, jetzt }: { fallId: string; jetzt: number }) {
  const [auf, setAuf] = useState(false)
  return (
    <>
      <button type="button" className="bv-aufklapp" aria-expanded={auf} onClick={() => setAuf(!auf)}><Icon n={auf ? 'runter' : 'weiter'} className="bv-klein" />Zugriffsprotokoll</button>
      {auf && <ZugriffListe fallId={fallId} jetzt={jetzt} />}
    </>
  )
}
function ZugriffListe({ fallId, jetzt }: { fallId: string; jetzt: number }) {
  const { d, fehler, laden } = useLaden<{ zugriffe: { art: string; am: string; wer: string }[] }>(`${pfad(fallId)}/zugriffe`)
  if (!d) return fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />
  return <ul className="eza-liste sd-verlauf">{d.zugriffe.map((z, i) => <li key={i}>{ZUGRIFF[z.art] || z.art}<small>{zeitText(z.am, jetzt)}, {z.wer}</small></li>)}</ul>
}

function Storno({ laeuft, stornieren }: { laeuft: boolean; stornieren: (grund: string) => Promise<void> }) {
  const [auf, setAuf] = useState(false)
  const [grund, setGrund] = useState('')
  if (!auf) return <button type="button" className="gefahr" onClick={() => setAuf(true)}>Stornieren</button>
  return (
    <div style={{ width: '100%' }}>
      <Feld label="Grund der Stornierung" zusatz="nur versehentlich oder doppelt angelegt" erst><input className="bv-eingabe" value={grund} maxLength={LAENGEN.GRUND} onChange={e => setGrund(e.target.value)} placeholder="z. B. doppelt angelegt, siehe Nr. 12" /></Feld>
      <div className="sd-knoepfe"><button type="button" className="eza-klein voll" disabled={laeuft || !grund.trim()} onClick={() => { void stornieren(grund) }}>Stornieren</button><button type="button" className="eza-klein" disabled={laeuft} onClick={() => setAuf(false)}>Abbrechen</button></div>
    </div>
  )
}

/**
 * Behandlung beenden: zuerst sehen, ob es der richtige Patient ist, dann den Verbleib wählen. vorwahl: nur, wer draußen
 * „Vor Ort versorgt“ oder „Rettungsdienst übernimmt hier“ getippt hat; sonst ist nichts vorgewählt.
 */
export function BeendenSeite(p: SdProps & { fallId: string; vorwahl?: string }) {
  const { fallId, orgName, zurueck, melden, g } = p
  const { d, fehler, laden } = useFall(fallId, g)
  const { schritt, laeuft } = useSchritt(melden, g, laden)
  const [zeit, setZeit] = useState('')
  const [v, setV] = useState(verbleibInfo(p.vorwahl)?.id ?? '')
  const [an, setAn] = useState('')
  const [text, setText] = useState('')
  const [feldFehler, setFeldFehler] = useState<{ feld: string; text: string } | null>(null)
  if (!d) return <Seite titel="Beenden" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  const { fall: f } = d
  if (f.stand === 'beendet' || f.stand === 'storniert') {
    return <Seite titel="Beenden" unter={d.stelle.name} zurueck={zurueck}><div className="bv-notiz"><b>{f.stand_name}</b><p>{fallTitel(f)} ist schon {f.stand === 'beendet' ? `beendet: ${verbleibText(f)}` : 'storniert'}.</p></div></Seite>
  }
  const felder = verbleibFelder(v, { alter_wert: f.alter_wert, alter_einheit: f.alter_einheit })
  async function beenden() {
    const am = ankunftPb(zeit, g.serverJetzt()), gekommen = f.von_draussen ? f.angekommen_am || f.unterwegs_am || f.patient_am || f.los_am : f.ankunft_angegeben || f.erfasst_am
    if (am === null) { setFeldFehler({ feld: 'am', text: 'Die Uhrzeit ist nicht lesbar.' }); return }
    // Eine Uhrzeit, die heute noch kommt, meint gestern: Vor der Ankunft kann niemand gegangen sein
    if (am && (zeitMs(am) ?? 0) < Math.floor((zeitMs(gekommen) ?? 0) / 60000) * 60000) { setFeldFehler({ feld: 'am', text: `Das liegt vor ${f.von_draussen && !f.angekommen_am ? 'dem letzten Schritt' : 'der Ankunft'} (${zeitText(gekommen, g.serverJetzt())}).` }); return }
    const r = await schritt(f.id, 'beenden', { verbleib: v, verbleib_an: felder.an ? an : '', verbleib_text: felder.text ? text : '', version: f.version, ...(am ? { am } : {}) }, `${nummerText(f.nummer)} beendet.`)
    if (r?.ok) zurueck()
    else if (r?.ok === false && r.grund !== 'netz') setFeldFehler({ feld: r.grund, text: r.text })
  }
  return (
    <Seite titel="Behandlung beenden" unter={d.stelle.name} zurueck={zurueck}
      leiste={<Leiste titel={fallTitel(f)} unter={verbleibInfo(v)?.name || 'Verbleib wählen'} knopf="Beenden" onClick={() => { void beenden() }} laeuft={laeuft === 'beenden'} laeuftText="Beendet…" disabled={!v || !!laeuft} />}>
      <section className="eza-auf" aria-label="Identität prüfen">
        <div className="eza-kicker">Identität prüfen</div>
        <h2 className="eza-auf-titel klein">{fallTitel(f)}</h2>
        <p className="eza-auf-zeile">{[f.stand === 'draussen' ? ['Außeneinsatz', f.ort].filter(Boolean).join(', ') : f.platz || 'Ohne Platz', f.beschwerde, f.kennzeichen && `Kennzeichen ${f.kennzeichen}`].filter(Boolean).join(' · ')}</p>
      </section>
      <Abschnitt titel="Verbleib" />
      <div className="bv-flaeche" role="radiogroup" aria-label="Verbleib">
        {VERBLEIB.map(x => (
          <button key={x.id} type="button" className="bv-z bv-wahl" role="radio" aria-checked={v === x.id} onClick={() => { setV(x.id); setFeldFehler(null) }}>
            <span className="bv-radio" aria-hidden="true" /><span className="bv-tx"><b>{x.name}</b></span>
          </button>
        ))}
      </div>
      {felder.an && <Feld label={felder.an.frage} zusatz={felder.an.pflicht ? undefined : 'optional'} fehler={feldFehler?.feld === 'verbleib_an' ? feldFehler.text : undefined}><input className="bv-eingabe" value={an} maxLength={LAENGEN.AN_WEN} autoComplete="off" onChange={e => { setAn(e.target.value); setFeldFehler(null) }} /></Feld>}
      {felder.text && <Feld label={felder.text.frage} zusatz={felder.text.pflicht ? undefined : 'optional'} fehler={feldFehler?.feld === 'verbleib_text' ? feldFehler.text : undefined}><textarea className="bv-eingabe" value={text} maxLength={LAENGEN.NOTIZ} onChange={e => { setText(e.target.value); setFeldFehler(null) }} /></Feld>}
      {v && <Feld label="Beendet um" zusatz="leer: jetzt" fehler={feldFehler && feldFehler.feld.startsWith('am') ? feldFehler.text : undefined}><input className="bv-eingabe" type="time" style={{ maxWidth: 160 }} value={zeit} onChange={e => { setZeit(e.target.value); setFeldFehler(null) }} /></Feld>}
      {v && <Hinweis>{f.stand === 'draussen' ? 'Der Patient steht danach nicht mehr auf der Tafel.' : 'Der Platz ist danach frei.'} Das Protokoll bleibt bis zum Abschluss offen.</Hinweis>}
    </Seite>
  )
}

/** Angaben nachtragen oder berichtigen; ein eingetragener Name ist verdeckt, bis man ihn aufdeckt */
export function AngabenSeite(p: SdProps & { fallId: string }) {
  const { fallId, orgName, zurueck, g } = p
  const { d, fehler, laden } = useFall(fallId, g)
  if (!d) return <Seite titel="Angaben" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  return <AngabenForm {...p} d={d} />
}

function AngabenForm({ zurueck, melden, d, g }: SdProps & { d: FallAntwort }) {
  const { schritt, laeuft } = useSchritt(melden, g)
  const lokal = g.aufnahme(d.fall.id)
  const [basis, setBasis] = useState<Angaben>(() => angabenAus(d.fall))
  const [version, setVersion] = useState(d.fall.version)
  const [a, setA] = useState<Angaben>(basis)
  const [anders, setAnders] = useState<Partial<Record<keyof Angaben, string>>>({})
  const [nameOffen, setNameOffen] = useState(!d.fall.hat_name)
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const { laeuft: nameLaeuft, zeigen } = useName(d.fall.id, melden, lokal)
  const f = d.fall, jetzt = serverZeit(d, Date.now())
  const setze = (x: Partial<Angaben>) => { setA(v => ({ ...v, ...x })); setFehler(null) }
  const erfasst = zeitMs(f.erfasst_am)
  async function speichern() {
    const b = angabenBody(a, erfasst ?? jetzt, unveraendert(a, basis, nameOffen))
    if (b.ok === false) { setFehler(b); melden(b.text, true); return }
    const r = await schritt<{ fall: FallVoll }>(f.id, 'angaben', { ...b.body, version }, 'Angaben gespeichert.')
    if (!r) return
    if (r.ok === true) { zurueck(); return }
    if (r.grund === 'gleich') { zurueck(); return }
    if (r.grund === 'netz') return
    const neu = r.grund === 'version' ? (r.d.fall as FallVoll | undefined) : undefined
    if (neu) {
      // Der Name bleibt außen vor: Er kommt hier nie mit. Angefasst und offen gilt die eigene Eingabe.
      const n = { ...angabenAus(neu), vorname: basis.vorname, name: basis.name }
      const z = angabenZusammen(a, basis, n)
      setA(z.form); setAnders(z.anders); setBasis(n); setVersion(neu.version)
    }
    setFehler({ feld: feldZuGrund(r.grund), text: r.text })
  }
  async function aufdecken() {
    const n = await zeigen()
    if (!n) return
    setBasis(v => ({ ...v, vorname: n.vorname, name: n.name }))
    setA(v => ({ ...v, vorname: n.vorname, name: n.name }))
    setNameOffen(true)
  }
  return (
    <Seite titel="Angaben" unter={fallTitel(f)} zurueck={zurueck} leiste={<Leiste titel={fallTitel(f)} unter="Auf der Tafel stehen nur Initialen" knopf="Speichern" onClick={() => { void speichern() }} laeuft={laeuft === 'angaben'} />}>
      {fehler?.feld === 'version' && <p className="sd-band" role="alert">Eine andere Person hat die Angaben inzwischen geändert. Deine Eingaben sind erhalten. Bitte prüfen und erneut speichern.</p>}
      <Feld label="Kennzeichen" zusatz="Patientenband, Anhänger" erst fehler={fehler?.feld === 'kennzeichen' ? fehler.text : undefined}><input className="bv-eingabe" value={a.kennzeichen} maxLength={LAENGEN.KENNZEICHEN} autoComplete="off" onChange={e => setze({ kennzeichen: e.target.value })} /></Feld>
      {anders.kennzeichen && <span className="sd-anders">Inzwischen gespeichert: {anders.kennzeichen}</span>}
      <AngabenFelder a={a} setze={setze} fehler={fehler} anders={anders} ohneName={nameOffen ? undefined : (
        <div className="sd-name" style={{ marginTop: 16 }}><Sym n="auge" /><span className="tx"><b aria-label="Name verdeckt">•••• ••••</b><small>{lokal ? 'Noch nicht übertragen' : 'Aufdecken wird protokolliert'}</small></span><button type="button" className="eza-klein" disabled={nameLaeuft} onClick={() => { void aufdecken() }}>Name ändern</button></div>
      )} />
      {!f.von_draussen && <Feld label="Ankunft um" zusatz={erfasst === null ? undefined : `aufgenommen ${uhrzeitBerlin(erfasst)}`} fehler={fehler?.feld === 'ankunft' ? fehler.text : undefined}><input className="bv-eingabe" type="time" style={{ maxWidth: 160 }} value={a.ankunft} onChange={e => setze({ ankunft: e.target.value })} /></Feld>}
      {anders.ankunft && <span className="sd-anders">Inzwischen gespeichert: {anders.ankunft}</span>}
    </Seite>
  )
}
