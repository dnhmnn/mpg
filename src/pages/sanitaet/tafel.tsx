// Tafel einer Behandlungsstelle: was jetzt fällig ist, der Wartebereich nach der gesetzten Stufe und Wartezeit, die
// Plätze frei und belegt, offene Protokolle. Sortieren und Fälligkeit rechnet der Server. Nie ein Name, kein Ton, kein
// Blinken, keine Nachricht. Freier Platz antippen: jemanden aus dem Wartebereich hinlegen oder neu aufnehmen.
import { Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { AbKopf, KopfZahlen, PlusWeg, Werkzeug, Werkzeuge } from '../einsaetze/tiefe'
import { uhrzeitBerlin } from '../../lib/einsatzdoku/zeit'
import type { TafelHalt, TafelZeile } from '../../lib/sanitaet/anzeige'
import { dienstTitel } from './einrichten'
import { bereichText, fallTitel, ohnePlatzAlle, platzVon, serverZeit, wartende, wegText } from './patient'
import { FallKachel, FallZeile, LeereKachel } from './patientTeile'
import { TafelAlt, useTafel, WartetBand } from './netz'
import { Laedt, Stoerung, Sym, useSchritt, type SdProps } from './teile'

export function TafelSeite(p: SdProps & { stelleId: string }) {
  const { stelleId, orgName, zurueck, oeffne, g } = p
  const { d, fehler, laden, alt } = useTafel(stelleId, g)
  if (!d) return <Seite titel="Tafel" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>

  const { tafel: t, zugang, stelle, einsatz } = d
  const s = { s: stelleId }
  const aufnehmen = zugang.arbeiten && stelle.offen
  const oeffnen = (z: TafelZeile) => (zugang.namen ? () => oeffne('fall', { f: z.id }) : undefined)
  const zeilen = (l: TafelZeile[], faellig = false, rechts?: (z: TafelZeile) => string) => <div className="sd-reihe">{l.map(z => <FallZeile key={z.id} z={z} faellig={faellig} rechts={rechts?.(z)} onClick={oeffnen(z)} />)}</div>
  const warten = wartende(t)
  return (
    <Seite titel={stelle.name} unter={`${dienstTitel(einsatz)}${einsatz.nummer ? ` · Nr. ${einsatz.nummer}` : ''}`} zurueck={zurueck}
      rechts={aufnehmen ? <button type="button" className="bv-rund hell" aria-label="Patient aufnehmen" onClick={() => oeffne('aufnahme', s)}><Icon n="personplus" /></button> : undefined}
      reiter={<>
        <KopfZahlen zahlen={[{ wert: String(t.zahlen.anwesend), name: 'Anwesend' }, { wert: String(t.zahlen.draussen), name: 'Außerhalb' }, { wert: t.zahlen.plaetze ? String(t.zahlen.frei) : '–', name: 'Plätze frei' }]} />
        <div className="sd-kopfzeile"><b>{stelle.status === 'offen' ? `Dienst bis ${t.stelle.bis}` : 'Beendet'}</b> · Stand {uhrzeitBerlin(serverZeit(d, Date.now()))} Uhr</div>
      </>}>
      <div className="sd-tafel">
        <section className="li" aria-label="Patienten">
          <WartetBand g={g} oeffne={oeffne} />
          <TafelAlt d={d} alt={alt} g={g} />
          {t.hinweis && <p className="sd-band" role="status">{t.hinweis}</p>}
          {t.viele.ueber && <p className="sd-band" role="status"><b>Hohes Patientenaufkommen.</b> {t.viele.text}</p>}
          {!zugang.namen && <p className="sd-band">Du siehst die Tafel. Patienten öffnen kann, wer im Dienst ist. <button type="button" className="sd-verweis" onClick={() => oeffne('dienst', { id: einsatz.id })}>Dienstliste</button></p>}
          {aufnehmen && <div className="dr-zwei">
            <button type="button" className="eza-vor" onClick={() => oeffne('aufnahme', s)}><Icon n="personplus" />Patient aufnehmen</button>
            <button type="button" className="eza-klein" onClick={() => oeffne('draussen', s)}><Sym n="ort" />Außeneinsatz</button>
          </div>}
          {t.jetztFaellig.length > 0 && <><AbKopf titel="Jetzt fällig" zahl={t.jetztFaellig.length} />{zeilen(t.jetztFaellig, true)}</>}
          {t.draussen.length > 0 && <><AbKopf titel="Außeneinsätze" zahl={`${t.draussen.length}, noch nicht eingetroffen`} />{zeilen(t.draussen)}</>}
          <AbKopf titel="Wartebereich" zahl={warten.length ? `${warten.length}, nach Dringlichkeit und Wartezeit` : undefined} />
          {warten.length ? zeilen(warten, false, z => z.platz) : <div className="bv-notiz"><p>Keine wartenden Patienten.</p></div>}
        </section>
        <section className="pl" aria-label="Plätze">
          {t.bereiche.map(b => (
            <div key={b.bereich}>
              <AbKopf titel={b.bereich} zahl={bereichText(b)} />
              <div className="sd-kacheln">
                {b.plaetze.map(x => (x.faelle.length
                  ? x.faelle.map(z => <FallKachel key={z.id} z={z} oben={x.name} onClick={oeffnen(z)} />)
                  : <LeereKachel key={x.id} p={x} onClick={aufnehmen ? () => oeffne('platz', { ...s, p: x.id }) : undefined} />))}
              </div>
            </div>
          ))}
          {!t.bereiche.length && <><AbKopf titel="Plätze" /><div className="bv-notiz"><p>Hier sind keine Plätze eingerichtet.</p></div></>}
          {t.ohnePlatz.length > 0 && <><AbKopf titel="Ohne Platz" zahl={t.ohnePlatz.length} />{zeilen(t.ohnePlatz, false, () => '')}</>}
        </section>
        <section className="li" aria-label="Weiteres">
          {t.protokollOffen.length > 0 && <>
            <AbKopf titel="Protokoll offen" zahl={t.protokollOffen.length} />
            {zeilen(t.protokollOffen, false, () => '')}
          </>}
          <Werkzeuge>
            <Werkzeug sym={<Sym n="liste" />} text="Dienstliste" onClick={() => oeffne('dienst', { id: einsatz.id })} />
            <Werkzeug sym={<Sym n="stelle" />} text="Ende und Plätze" onClick={() => oeffne('stelle', { id: einsatz.id, s: stelleId })} />
            {aufnehmen && <Werkzeug sym={<Sym n="papier" />} text="Papier und Nachtragen" onClick={() => oeffne('papier', s)} />}
            {zugang.leiten && <Werkzeug sym={<Sym n="schirm" />} text="Bildschirme" onClick={() => oeffne('bildschirme', s)} />}
          </Werkzeuge>
          <p className="eza-fuss" style={{ marginTop: 24 }}>Die Dringlichkeitsstufe legt immer das Personal fest. Die Tafel erinnert, sie alarmiert nicht.</p>
        </section>
      </div>
    </Seite>
  )
}

/** Ein freier Platz: jemanden, der schon da ist, hierher legen oder einen neuen Patienten aufnehmen */
export function PlatzSeite(p: SdProps & { stelleId: string; platzId: string }) {
  const { stelleId, platzId, orgName, zurueck, ersetze, melden, g } = p
  const { d, fehler, laden, alt } = useTafel(stelleId, g)
  const { schritt, laeuft } = useSchritt(melden, g, laden)
  if (!d) return <Seite titel="Platz" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  const platz = platzVon(d.tafel, platzId)
  const liste = ohnePlatzAlle(d.tafel)
  async function hinlegen(z: TafelZeile) {
    const r = await schritt(z.id, 'platz', { platz_id: platzId, version: z.version }, `${fallTitel(z)}: jetzt ${platz?.name}.`)
    if (r?.ok) zurueck()
  }
  // Freihalten nimmt niemandem etwas weg, deshalb ohne Rückfrage; mit Netz, damit es alle sehen
  const draussen = d.tafel.draussen.filter(z => z.id !== platz?.halt?.id)
  async function freihalten(z: TafelZeile) {
    const r = await schritt(z.id, 'freihalten', { platz_id: platzId }, `${platz?.name} ist für Nr. ${z.nummer} freigehalten.`)
    if (r?.ok) zurueck()
  }
  async function nichtMehr(h: TafelHalt) {
    const r = await schritt(h.id, 'freihalten', { platz_id: '' }, `${platz?.name} ist nicht mehr freigehalten.`)
    if (r?.ok) zurueck()
  }
  return (
    <Seite titel={platz?.name || 'Platz'} unter={d.stelle.name} zurueck={zurueck}>
      <TafelAlt d={d} alt={alt} g={g} />
      {!platz ? <Hinweis oben>Diesen Platz gibt es nicht mehr.</Hinweis> : !platz.frei ? (
        <div className="bv-notiz"><b>{platz.gesperrt ? 'Gesperrt' : 'Inzwischen belegt'}</b><p>{platz.gesperrt ? 'Freigeben ist möglich unter „Ende und Plätze“.' : `Hier ist jetzt ${platz.faelle.map(fallTitel).join(', ')}.`}</p></div>
      ) : <>
        {platz.halt && <div className="bv-notiz"><b>Freigehalten für Nr. {platz.halt.nummer}</b><p>{wegText(platz.halt)}. Belegen bleibt möglich.</p>
          {!alt && <p><button type="button" className="bv-knopf" style={{ marginTop: 6 }} disabled={!!laeuft} onClick={() => { void nichtMehr(platz.halt!) }}>Nicht mehr freihalten</button></p>}</div>}
        <PlusWeg sym={<Icon n="personplus" />} text="Neuen Patienten hier aufnehmen" onClick={() => ersetze('aufnahme', { s: stelleId, p: platzId })} />
        {alt || !draussen.length ? null : <>
          <AbKopf titel="Freihalten für" zahl="aus dem Außeneinsatz" />
          <div className="sd-reihe">{draussen.map(z => <FallZeile key={z.id} z={z} disabled={!!laeuft} onClick={() => { void freihalten(z) }} />)}</div>
        </>}
        <AbKopf titel="Anwesende Patienten" zahl={liste.length || undefined} />
        {liste.length ? <div className="sd-reihe">{liste.map(z => <FallZeile key={z.id} z={z} rechts={alt ? '' : 'Zuweisen'} disabled={!!laeuft || alt} onClick={() => { void hinlegen(z) }} />)}</div>
          : <div className="bv-notiz"><p>Alle anwesenden Patienten haben bereits einen Platz.</p></div>}
        {alt && liste.length > 0 && <Hinweis>Plätze lassen sich nur mit Netz zuweisen, um Doppelbelegungen zu vermeiden. Neuaufnahmen sind möglich.</Hinweis>}
        {!alt && draussen.length > 0 && <Hinweis>Freihalten ist ein Vermerk, keine Sperre: Bei höherer Dringlichkeit lässt sich der Platz trotzdem belegen.</Hinweis>}
        <Hinweis>Der Status ändert sich dadurch nicht. „In Behandlung“ wird am Patienten gewählt.</Hinweis>
      </>}
    </Seite>
  )
}
