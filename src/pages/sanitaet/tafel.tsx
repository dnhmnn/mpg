// Tafel einer Behandlungsstelle: was jetzt fällig ist, der Wartebereich nach der gesetzten Stufe und Wartezeit, die
// Plätze frei und belegt, offene Protokolle. Sortieren und Fälligkeit rechnet der Server. Nie ein Name, kein Ton, kein
// Blinken, keine Nachricht. Freier Platz antippen: jemanden aus dem Wartebereich hinlegen oder neu aufnehmen.
import { Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { AbKopf, KopfZahlen, PlusWeg, Werkzeug, Werkzeuge } from '../einsaetze/tiefe'
import { uhrzeitBerlin } from '../../lib/einsatzdoku/zeit'
import type { TafelZeile } from '../../lib/sanitaet/anzeige'
import { dienstTitel } from './einrichten'
import { bereichText, fallTitel, ohnePlatzAlle, platzVon, serverZeit, wartende, type TafelAntwort } from './patient'
import { FallKachel, FallZeile, LeereKachel } from './patientTeile'
import { Laedt, Stoerung, Sym, useLaden, useSchritt, type SdProps } from './teile'

/** Mehrere arbeiten gleichzeitig: die Tafel fragt öfter nach als die übrigen Seiten */
export const TAFEL_TAKT_MS = 15000

export function useTafel(stelleId: string) {
  return useLaden<TafelAntwort>(`stellen/${encodeURIComponent(stelleId)}/tafel`, TAFEL_TAKT_MS)
}

/** Ohne Verbindung ist die Tafel ein alter Stand: deutlich, mit der Uhrzeit */
export function TafelAlt({ d, fehler }: { d: TafelAntwort; fehler: unknown }) {
  return fehler ? <p className="sd-band" role="alert"><b>Keine Verbindung.</b> Stand {uhrzeitBerlin(serverZeit(d, Date.now()))}. Plätze und Zeiten können sich geändert haben.</p> : null
}

export function TafelSeite(p: SdProps & { stelleId: string }) {
  const { stelleId, orgName, zurueck, oeffne } = p
  const { d, fehler, laden } = useTafel(stelleId)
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
        <KopfZahlen zahlen={[{ wert: String(t.zahlen.anwesend), name: 'Anwesend' }, { wert: String(t.zahlen.wartet), name: 'Wartet' }, { wert: t.zahlen.plaetze ? String(t.zahlen.frei) : '–', name: 'Plätze frei' }]} />
        <div className="sd-kopfzeile"><b>{stelle.status === 'offen' ? `Dienst bis ${t.stelle.bis}` : 'Beendet'}</b> · Stand {uhrzeitBerlin(serverZeit(d, Date.now()))} Uhr</div>
      </>}>
      <div className="sd-tafel">
        <section className="li" aria-label="Patienten">
          <TafelAlt d={d} fehler={fehler} />
          {t.hinweis && <p className="sd-band" role="status">{t.hinweis}</p>}
          {t.viele.ueber && <p className="sd-band" role="status"><b>Viele zugleich.</b> {t.viele.text}</p>}
          {!zugang.namen && <p className="sd-band">Du siehst die Tafel. Patienten öffnen kann, wer im Dienst ist. <button type="button" className="sd-verweis" onClick={() => oeffne('dienst', { id: einsatz.id })}>Dienstliste</button></p>}
          {aufnehmen && <button type="button" className="eza-vor sd-auf-knopf" onClick={() => oeffne('aufnahme', s)}><Icon n="personplus" />Patient aufnehmen</button>}
          {t.jetztFaellig.length > 0 && <><AbKopf titel="Jetzt fällig" zahl={t.jetztFaellig.length} />{zeilen(t.jetztFaellig, true)}</>}
          <AbKopf titel="Wartebereich" zahl={warten.length ? `${warten.length}, nach Stufe und Wartezeit` : undefined} />
          {warten.length ? zeilen(warten, false, z => z.platz) : <div className="bv-notiz"><p>Niemand wartet.</p></div>}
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
            {zugang.leiten && <Werkzeug sym={<Sym n="schirm" />} text="Bildschirme" onClick={() => oeffne('bildschirme', s)} />}
          </Werkzeuge>
          <p className="eza-fuss" style={{ marginTop: 24 }}>Die Stufe legt immer ein Mensch fest. Die Tafel erinnert, sie alarmiert nicht.</p>
        </section>
      </div>
    </Seite>
  )
}

/** Ein freier Platz: jemanden, der schon da ist, hierher legen oder einen neuen Patienten aufnehmen */
export function PlatzSeite(p: SdProps & { stelleId: string; platzId: string }) {
  const { stelleId, platzId, orgName, zurueck, ersetze, melden } = p
  const { d, fehler, laden } = useTafel(stelleId)
  const { schritt, laeuft } = useSchritt(melden, laden)
  if (!d) return <Seite titel="Platz" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  const platz = platzVon(d.tafel, platzId)
  const liste = ohnePlatzAlle(d.tafel)
  async function hinlegen(z: TafelZeile) {
    const r = await schritt(z.id, 'platz', { platz_id: platzId, version: z.version }, `${fallTitel(z)}: jetzt ${platz?.name}.`)
    if (r?.ok) zurueck()
  }
  return (
    <Seite titel={platz?.name || 'Platz'} unter={d.stelle.name} zurueck={zurueck}>
      <TafelAlt d={d} fehler={fehler} />
      {!platz ? <Hinweis oben>Diesen Platz gibt es nicht mehr.</Hinweis> : !platz.frei ? (
        <div className="bv-notiz"><b>{platz.gesperrt ? 'Gesperrt' : 'Inzwischen belegt'}</b><p>{platz.gesperrt ? 'Freigeben geht unter „Ende und Plätze“.' : `Hier ist jetzt ${platz.faelle.map(fallTitel).join(', ')}.`}</p></div>
      ) : <>
        <PlusWeg sym={<Icon n="personplus" />} text="Neuen Patienten hier aufnehmen" onClick={() => ersetze('aufnahme', { s: stelleId, p: platzId })} />
        <AbKopf titel="Wer schon da ist" zahl={liste.length || undefined} />
        {liste.length ? <div className="sd-reihe">{liste.map(z => <FallZeile key={z.id} z={z} rechts="Hierher" disabled={!!laeuft} onClick={() => { void hinlegen(z) }} />)}</div>
          : <div className="bv-notiz"><p>Alle, die da sind, haben schon einen Platz.</p></div>}
        <Hinweis>Der Stand ändert sich dadurch nicht: Wer wartet, wartet weiter, bis „In Behandlung“ gewählt ist.</Hinweis>
      </>}
    </Seite>
  )
}
