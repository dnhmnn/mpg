// Sanitätsdienst, Startseite: die laufenden Dienste mit dem eigenen Stand, eigene offene Protokolle (Nachlauf), für
// Leitung und ärztliche Leitung alle offenen Protokolle (ohne Namen der Patienten), darunter das Einrichten.
import { useState } from 'react'
import { Icon, Seite } from '../benutzer/bausteine'
import { AbKopf, Aufmacher, Buendel, BuendelZeile, KopfZahlen, TagFeld, Werkzeug, Werkzeuge, ZeilenIcon, type Aktion } from '../einsaetze/tiefe'
import { tagTeile } from '../einsaetze/start'
import { zeitMs } from '../../lib/einsatzdoku/zeit'
import { dienstTitel, dienstZeile, eigenerStand, startAnsicht, stelleZeit, zeitText, type DienstKurz, type Uebersicht } from './einrichten'
import { dienstOffen, patientenText, type NachDienst } from './nachbereitung'
import { WartetBand } from './netz'
import { Laedt, Stoerung, Sym, TAKT_MS, useLaden, useLangsam, useTun, Veraltet, type SdProps } from './teile'

/** So viele Einsätze ohne Behandlungsstelle zeigt die Seite, bevor „N weitere“ kommt (bei der Feuerwehr laufen viele). */
const OHNE_KURZ = 3

function DienstZeileKarte({ d, jetzt, onClick }: { d: DienstKurz; jetzt: number; onClick: () => void }) {
  const t = tagTeile(zeitMs(d.einsatz.beginn))
  const st = eigenerStand(d.eintrag, jetzt)
  const wert = d.anfragen ? `${d.anfragen} ${d.anfragen === 1 ? 'Anfrage' : 'Anfragen'}` : d.eintrag ? st.marke : ''
  const zeit = d.stellen.length ? stelleZeit(d.stellen[0], jetzt) : ''
  return <BuendelZeile vorn={<TagFeld wochentag={t?.wochentag} tag={t?.tag} />} titel={dienstTitel(d.einsatz)} unter={[dienstZeile(d), zeit].filter(Boolean).join(' · ')} wert={wert} wertStill={!d.anfragen} onClick={onClick} />
}

export function Start(p: SdProps) {
  const { orgName, oeffne, zurHub, geheZu, melden, g } = p
  const { d: frisch, fehler, laden } = useLaden<Uebersicht>('uebersicht', TAKT_MS, r => { if (r.ok === true) g.startMerken(r.d); else if (r.status === 403) g.startWeg() })
  const langsam = useLangsam(!frisch && !fehler)
  // Ohne Antwort: was dieses Gerät zuletzt gesehen hat, damit der Weg zur Tafel offen bleibt
  const d = frisch ?? (fehler?.grund === 'netz' || langsam ? g.startStand() : null)
  const { tun, laeuft } = useTun(melden, laden)
  const [ohneAlle, setOhneAlle] = useState(false)
  const auswerten = !!d && (d.person.leitung || d.person.fuehrung || d.person.aerztlich)
  const { d: nach } = useLaden<{ dienste: NachDienst[] }>(auswerten ? 'nachbereitung' : '')
  const jetzt = Date.now()

  const offene = d ? (d.person.leitung || d.person.aerztlich ? d.offene_protokolle.length : d.nachlauf.length) : 0
  const bestaetigt = !!d && (d.person.darf_standorte || d.dienste.some(x => x.zugang.leiten))
  const zahl = (n: number) => (d ? String(n) : '–')
  const zahlen = [
    { wert: zahl(d ? d.dienste.reduce((s, x) => s + x.stellen.length, 0) : 0), name: 'Stellen' },
    ...(bestaetigt ? [{ wert: zahl(d!.dienste.reduce((s, x) => s + x.anfragen, 0)), name: 'Anfragen' }] : []),
    { wert: zahl(offene), name: 'Protokolle' },
  ]

  function inhalt() {
    if (!d) return fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />
    const { haupt, weitere, ohne } = startAnsicht(d.dienste)
    const zumDienst = (x: DienstKurz) => oeffne('dienst', { id: x.einsatz.id })
    let auf = null
    if (haupt) {
      const st = eigenerStand(haupt.eintrag, jetzt)
      const ansehen: Aktion = { text: 'Öffnen', label: `${dienstTitel(haupt.einsatz)} öffnen`, onClick: () => zumDienst(haupt) }
      const anfragen = st.anfragen && !haupt.zugang.verwalten
      // Eine Stelle: gleich zur Tafel. Mehrere stehen darunter, jede mit ihrer Tafel.
      const tafel: Aktion | null = haupt.zugang.tafel && haupt.stellen.length === 1 ? { text: 'Zur Tafel', label: `Tafel ${haupt.stellen[0].name}`, onClick: () => oeffne('tafel', { s: haupt.stellen[0].id }) } : null
      auf = (
        <Aufmacher kicker={stelleZeit(haupt.stellen[0], jetzt)} code="" rest={dienstTitel(haupt.einsatz)} label="Laufender Dienst"
          zusatz={haupt.anfragen ? `${haupt.anfragen} ${haupt.anfragen === 1 ? 'Anfrage' : 'Anfragen'}` : haupt.eintrag || !haupt.zugang.verwalten ? st.marke : undefined}
          zeile={dienstZeile(haupt)}
          vor={anfragen ? { text: laeuft ? 'Wird gesendet…' : 'Zugang anfragen', onClick: () => { void tun('anfrage', 'dienstliste/anfragen', { einsatz_id: haupt.einsatz.id }, 'Anfrage gesendet.') } } : tafel ?? ansehen}
          leise={anfragen ? { ...ansehen, text: 'Ansehen' } : tafel ? { ...ansehen, text: 'Dienst' } : undefined} />
      )
    }
    const ohneZeigen = ohneAlle ? ohne : ohne.slice(0, OHNE_KURZ)
    const einrichten = d.person.darf_standorte || d.person.darf_ziele
    return (
      <>
        <WartetBand g={g} oeffne={oeffne} />
        <Veraltet f={fehler} />
        {einrichten && !d.ziele.gueltig && (
          <section className="eza-auf" aria-label="Zuerst einrichten" style={{ marginBottom: haupt ? 18 : 0 }}>
            <div className="eza-kicker">Zuerst einrichten</div>
            <h2 className="eza-auf-titel klein">Zielzeiten und Intervalle</h2>
            <p className="eza-auf-zeile">{d.person.darf_ziele
              ? 'Responda gibt keine Werte vor. Eine Behandlungsstelle lässt sich erst eröffnen, wenn die Werte der Organisation eingetragen und bestätigt sind.'
              : 'Die ärztliche Leitung oder die Leitung muss sie noch eintragen und bestätigen. Vorher lässt sich keine Behandlungsstelle eröffnen.'}</p>
            <div className="eza-auf-tun"><button type="button" className="eza-vor" onClick={() => oeffne('ziele')}>{d.person.darf_ziele ? (d.ziele.entwurf ? 'Weiter ausfüllen' : 'Eintragen') : 'Ansehen'}</button></div>
          </section>
        )}
        {auf}
        {haupt && haupt.zugang.tafel && haupt.stellen.length > 1 && (
          <div style={{ marginTop: 12 }}><Buendel className="umbruch">{haupt.stellen.map(x => <BuendelZeile key={x.id} vorn={<ZeilenIcon><Sym n="stelle" /></ZeilenIcon>} titel={x.name} unter={stelleZeit(x, jetzt)} wert="Tafel" onClick={() => oeffne('tafel', { s: x.id })} />)}</Buendel></div>
        )}
        {!haupt && !(einrichten && !d.ziele.gueltig) && (
          <div className="bv-notiz">
            <b>Kein laufender Sanitätsdienst</b>
            <p>{d.person.darf_standorte ? 'Ein Dienst ist ein Einsatz: Lege ihn an oder wähle unten einen laufenden, und eröffne dort die Behandlungsstelle.' : 'Sobald eine Behandlungsstelle eröffnet ist, erscheint der Dienst hier, und du kannst den Zugang anfragen.'}</p>
          </div>
        )}
        {weitere.length > 0 && <>
          <AbKopf titel="Weitere Dienste" zahl={weitere.length} />
          <Buendel className="umbruch">{weitere.map(x => <DienstZeileKarte key={x.einsatz.id} d={x} jetzt={jetzt} onClick={() => zumDienst(x)} />)}</Buendel>
        </>}
        {d.nachlauf.length > 0 && <>
          <AbKopf titel="Deine offenen Protokolle" zahl={d.nachlauf.length} />
          <Buendel className="umbruch">
            {d.nachlauf.map(f => (
              <BuendelZeile key={f.fall_id} vorn={<ZeilenIcon><Sym n="protokoll" /></ZeilenIcon>} titel={`Patient Nr. ${f.nummer}`} unter={[f.stelle, f.einsatz_nummer && `Nr. ${f.einsatz_nummer}`].filter(Boolean).join(' · ')}
                wert={`bis ${zeitText(f.bis, jetzt)}`} wertStill onClick={() => geheZu(`/sanitaetsdienst/protokoll/${f.fall_id}`)} />
            ))}
          </Buendel>
          <p className="eza-fuss">Bis dahin kannst du sie vervollständigen und abschließen, auch nach dem Dienst.</p>
        </>}
        {d.offene_protokolle.length > 0 && <>
          <AbKopf titel="Noch nicht abgeschlossen" zahl={d.offene_protokolle.length} />
          <Buendel className="umbruch">
            {d.offene_protokolle.map(f => (
              <BuendelZeile key={f.fall_id} vorn={<ZeilenIcon><Sym n="protokoll" /></ZeilenIcon>} titel={`Patient Nr. ${f.nummer}`}
                unter={[f.stelle, f.zustaendig ? `zuständig: ${f.zustaendig}` : 'keine zuständige Person'].filter(Boolean).join(' · ')} wert={zeitText(f.beendet_am, jetzt)} wertStill
                onClick={() => geheZu(`/sanitaetsdienst/protokoll/${f.fall_id}`)} />
            ))}
          </Buendel>
          <p className="eza-fuss">Behandlung beendet, Protokoll noch offen. 24 Stunden nach dem Ende der Behandlungsstelle übernimmt der Server es als „nicht abgeschlossen“.</p>
        </>}
        {!!nach?.dienste.length && <>
          <AbKopf titel="Nachbereitung" zahl="letzte 30 Tage" />
          <Buendel className="umbruch">
            {nach.dienste.map(x => {
              const t = tagTeile(zeitMs(x.einsatz.beginn)), offen = dienstOffen(x)
              return <BuendelZeile key={x.einsatz.id} vorn={<TagFeld wochentag={t?.wochentag} tag={t?.tag} />} titel={dienstTitel(x.einsatz)} unter={offen || patientenText(x.patienten)} akzent={!!offen} wert={offen ? undefined : 'fertig'} wertStill onClick={() => oeffne('dienst', { id: x.einsatz.id })} />
            })}
          </Buendel>
        </>}
        {ohne.length > 0 && <>
          <AbKopf titel={d.person.darf_standorte ? 'Einsätze ohne Behandlungsstelle' : 'Du bist eingeplant'} zahl={ohne.length} />
          <Buendel className="umbruch">
            {ohneZeigen.map(x => <DienstZeileKarte key={x.einsatz.id} d={x} jetzt={jetzt} onClick={() => zumDienst(x)} />)}
            {ohne.length > ohneZeigen.length && <BuendelZeile vorn={<TagFeld />} titel={`${ohne.length - ohneZeigen.length} weitere`} offen={false} onClick={() => setOhneAlle(true)} />}
          </Buendel>
        </>}
        {einrichten && (
          <Werkzeuge>
            {d.person.darf_standorte && <Werkzeug sym={<Sym n="einsatz" />} text="Dienst anlegen" onClick={() => geheZu('/einsaetze?seite=neu')} />}
            {d.person.darf_standorte && <Werkzeug sym={<Sym n="ort" />} text="Standorte" onClick={() => oeffne('standorte')} />}
            <Werkzeug sym={<Sym n="uhr" />} text="Zielzeiten und Intervalle" onClick={() => oeffne('ziele')} />
            <Werkzeug sym={<Sym n="liste" />} text="Auswertung" onClick={() => oeffne('jahr')} />
            <Werkzeug sym={<Sym n="papier" />} text="Papiervorlagen" onClick={() => oeffne('papier')} />
          </Werkzeuge>
        )}
        <p className="eza-fuss" style={{ marginTop: 30 }}>Responda alarmiert nicht und ersetzt keine ärztliche Entscheidung. Die Dringlichkeitsstufe legt immer das Personal fest.</p>
      </>
    )
  }
  return (
    <Seite titel="Sanitätsdienst" unter={orgName} zurueck={zurHub} zurueckLabel="Zurück zur Übersicht" reiter={<KopfZahlen zahlen={zahlen} />}
      rechts={d?.person.darf_standorte ? <button type="button" className="bv-rund hell" aria-label="Dienst anlegen" onClick={() => geheZu('/einsaetze?seite=neu')}><Icon n="plus" /></button> : undefined}>
      {inhalt()}
    </Seite>
  )
}
