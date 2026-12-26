// Nachbereitung im Sanitätsdienst (Plan 7.8; Owner, 26.12.2026): Auswertung eines Dienstes und alle Dienste eines Jahres,
// dazu die Karte „Nachbereitung“ am Dienst. Anonyme Auswertung ohne Namen, Patientennummern und Bezug zu einzelnen Einsatzkräften.
// Sehen kann das nur, wer Einsätze verwaltet, die ärztliche Leitung und die Leitung (der Server prüft es).
import { useState } from 'react'
import { herunterladen } from '../../lib/csv'
import { csvAus } from '../../lib/einsatzdoku/stunden'
import { berlinTeile, zeitMs } from '../../lib/einsatzdoku/zeit'
import { ausgangName, dienste, jahrSumme, type AuswertungSatz, type AuswertungZahlen } from '../../lib/sanitaet/auswertung'
import { Icon, Seite } from '../benutzer/bausteine'
import { tagTeile } from '../einsaetze/start'
import { AbKopf, Buendel, BuendelZeile, EndeWege, KopfZahlen, TagFeld, ZeilenIcon } from '../einsaetze/tiefe'
import {
  ausserdem, dienstUnter, fehltText, jahrTabelle, nachText, NUR_GESAMT, protokollBis, protokolleTitel, protokollWer, saeulenBild, wartezeitText, zeitraum,
  type AuswertungAntwort, type JahrAntwort, type Nachbereitung,
} from './nachbereitung'
import { Marke } from './patientTeile'
import { Laedt, Stoerung, Sym, useLaden, Veraltet, type SdProps, type SymName } from './teile'

/** Eine Zeile mit Balken: Die Zahl steht immer daneben, der Balken zeigt nur das Verhältnis. */
function Balken({ name, n, max, unter }: { name: React.ReactNode; n: number; max: number; unter?: string }) {
  return (
    <li>
      <span className="z"><span>{name}</span><b>{n}</b></span>
      <span className="bk" aria-hidden="true" style={{ width: `${Math.max(1.5, n / Math.max(1, max) * 100)}%` }} />
      {unter && <small>{unter}</small>}
    </li>
  )
}

function Saeulen({ z }: { z: AuswertungZahlen }) {
  const b = saeulenBild(z), spalten = { gridTemplateColumns: `repeat(${b.l.length}, minmax(0, 1fr))` }
  return (
    <>
      <AbKopf titel="Patientenaufkommen" zahl={b.titel} erst />
      <div className="eza-liste">
        <div role="img" aria-label={b.label}>
          <div className="nb-st" style={spalten}>{b.l.map((s, i) => <span key={i} style={{ height: s.hoehe }}>{s.n > 0 && <b>{s.n}</b>}</span>)}</div>
          <div className="nb-ax" style={spalten}>{b.l.map((s, i) => <i key={i}><span>{s.uhr.replace(' Uhr', '')}{s.uhr.endsWith(' Uhr') && <span className="uhr"> Uhr</span>}</span>{s.tag && <em>{s.tag}</em>}</i>)}</div>
        </div>
      </div>
    </>
  )
}

function Zahlen({ z }: { z: AuswertungZahlen }) {
  if (z.nur_gesamt) return <div className="bv-notiz"><b>{z.patienten ? 'Nur die Gesamtzahl' : 'Keine Patienten'}</b><p>{z.patienten ? NUR_GESAMT : 'An dieser Behandlungsstelle wurden keine Patienten aufgenommen.'}</p></div>
  const maxStufe = Math.max(...z.stufen.map(s => s.n)), maxAus = Math.max(...z.verbleib.map(v => v.n)), mehr = ausserdem(z)
  const SYM: Record<'draussen' | 'voll' | 'alter', SymName> = { draussen: 'ort', voll: 'liege', alter: 'person' }
  return (
    <>
      <Saeulen z={z} />
      <AbKopf titel="Dringlichkeitsstufen" zahl="zuletzt dokumentiert" />
      <div className="eza-liste"><ul className="nb-l">{z.stufen.map(s => <Balken key={s.stufe || 'ohne'} name={<Marke stufe={s.stufe} />} n={s.n} max={maxStufe} unter={wartezeitText(s)} />)}</ul></div>
      <AbKopf titel="Verbleib" />
      <div className="eza-liste"><ul className="nb-l">{z.verbleib.map(v => <Balken key={v.id} name={ausgangName(v.id)} n={v.n} max={maxAus} />)}</ul></div>
      {mehr.length > 0 && <>
        <AbKopf titel="Weitere Kennzahlen" />
        <Buendel className="umbruch">{mehr.map(x => <BuendelZeile key={x.art} vorn={<ZeilenIcon><Sym n={SYM[x.art]} /></ZeilenIcon>} titel={x.titel} unter={x.unter} />)}</Buendel>
      </>}
    </>
  )
}

/** Auswertung eines Dienstes; bei mehreren Behandlungsstellen je Stelle */
export function AuswertungSeite(p: SdProps & { id: string; stelleId: string }) {
  const { id, stelleId, orgName, zurueck, ersetze } = p
  const { d, fehler, laden } = useLaden<AuswertungAntwort>(`einsatz/${encodeURIComponent(id)}/auswertung`)
  if (!d) return <Seite titel="Auswertung" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  const s: AuswertungSatz | undefined = d.stellen.find(x => x.stelle_id === stelleId) || d.stellen[0]
  if (!s) {
    return (
      <Seite titel="Auswertung" unter={orgName} zurueck={zurueck}>
        <div className="bv-notiz"><b>Noch keine Auswertung</b><p>{d.offen ? 'Die Auswertung steht nach dem Ende der Behandlungsstelle zur Verfügung.' : 'Bei diesem Einsatz gab es keine Behandlungsstelle.'}</p></div>
      </Seite>
    )
  }
  const z = s.zahlen, tag = tagTeile(zeitMs(s.von))
  const kopf = <KopfZahlen zahlen={[{ wert: String(z.patienten), name: 'Patienten' }, { wert: z.nur_gesamt ? '–' : String(z.draussen), name: 'Außerhalb' }, { wert: z.nur_gesamt || !z.voll ? '–' : String(z.voll.n), name: 'Höchststand' }]} />
  return (
    <Seite titel="Auswertung" unter={[s.einsatz_titel || 'Sanitätsdienst', tag?.kurz].filter(Boolean).join(' · ')} zurueck={zurueck} reiter={kopf}>
      <Veraltet f={fehler} />
      {d.stellen.length > 1 && (
        <div className="bv-segmente nb-wahl" role="group" aria-label="Behandlungsstelle">
          {d.stellen.map(x => <button key={x.stelle_id} type="button" className="bv-seg" aria-pressed={x.stelle_id === s.stelle_id} onClick={() => ersetze('auswertung', { id, s: x.stelle_id })}>{x.stelle_name}</button>)}
        </div>
      )}
      <Zahlen z={z} />
      <p className="eza-fuss">
        {s.stelle_name}, {zeitraum(s.von, s.bis)}. Anonyme Auswertung ohne Namen, Patientennummern und Bezug zu einzelnen Einsatzkräften.
        {!z.nur_gesamt && z.stufen.some(x => x.ziel !== null) ? ' Zielzeiten nach Vorgabe der Organisation.' : ''}
        {d.offen > 0 ? ' Eine Behandlungsstelle ist noch in Betrieb, ihre Zahlen folgen nach dem Ende.' : ''}
      </p>
    </Seite>
  )
}

/** Alle Dienste eines Jahres */
export function JahrSeite(p: SdProps & { jahr: number }) {
  const { jahr, orgName, zurueck, oeffne, ersetze } = p
  const { d, fehler, laden } = useLaden<JahrAntwort>(`auswertungen/${jahr}`)
  const l = d ? dienste(d.stellen) : [], s = jahrSumme(l), w = (n: number) => (d ? String(n) : '–')
  const heute = berlinTeile(Date.now()).jahr, erstes = d?.erstes ?? jahr, letztes = Math.max(d?.letztes ?? heute, heute)
  const wechsel = (j: number) => ersetze('jahr', { jahr: String(j) })
  const kopf = (
    <>
      <div className="ez-jahr">
        <button type="button" aria-label="Vorheriges Jahr" disabled={jahr <= erstes} onClick={() => wechsel(jahr - 1)}><Icon n="zurueck" /></button>
        <b>{jahr}</b>
        <button type="button" aria-label="Nächstes Jahr" disabled={jahr >= letztes} onClick={() => wechsel(jahr + 1)}><Icon n="weiter" /></button>
      </div>
      <KopfZahlen zahlen={[{ wert: w(s.dienste), name: 'Dienste' }, { wert: w(s.patienten), name: 'Patienten' }, { wert: w(s.uebergeben), name: 'Übergeben' }]} />
    </>
  )
  return (
    <Seite titel="Auswertung" unter={orgName} zurueck={zurueck} reiter={kopf}>
      {!d ? (fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />) : (
        <>
          <Veraltet f={fehler} />
          {!l.length ? <div className="bv-notiz"><b>Keine Dienste {jahr}</b><p>Dienste erscheinen hier nach dem Ende ihrer Behandlungsstelle.</p></div> : <>
            <AbKopf titel="Dienste" zahl={l.length} erst />
            <Buendel className="umbruch">
              {l.map(x => {
                const t = tagTeile(zeitMs(x.von)), [a, b] = dienstUnter(x)
                return <BuendelZeile key={x.einsatz_id} vorn={<TagFeld wochentag={t?.monat} tag={t?.tag} />} titel={x.titel || 'Sanitätsdienst'} unter={<>{a}<br />{b}</>} onClick={() => oeffne('auswertung', { id: x.einsatz_id })} />
              })}
            </Buendel>
            <EndeWege hinweis={`${s.ohne ? 'Bei Diensten mit unter 5 Patienten wird nur die Gesamtzahl ausgewiesen, Übergaben sind dort nicht enthalten. ' : ''}Einsehbar für die Einsatzverwaltung, die ärztliche Leitung und die Leitung.`}>
              <button type="button" onClick={() => herunterladen(`sanitaetsdienste-${jahr}.csv`, csvAus(jahrTabelle(l)), 'text/csv;charset=utf-8')}>Als Tabelle exportieren</button>
            </EndeWege>
          </>}
        </>
      )}
    </Seite>
  )
}

/** Am Dienst, wenn alle Behandlungsstellen beendet sind: was noch offen ist, darunter Auswertung und Einsatz */
export function NachbereitungKarte({ n, id, nummer, laeuftNoch, einsatzFrei, jetzt, oeffne, geheZu }: {
  n: Nachbereitung; id: string; nummer: string; laeuftNoch: boolean; einsatzFrei: boolean; jetzt: number; oeffne: SdProps['oeffne']; geheZu: SdProps['geheZu']
}) {
  const [auf, setAuf] = useState(false)
  const t = nachText(n), p = n.protokolle, patienten = p.gesamt, eins = p.offen.length === 1 ? p.offen[0] : null
  const protokoll = (fallId: string) => () => geheZu(`/sanitaetsdienst/protokoll/${fallId}`)
  return (
    <>
      <section className="eza-auf" aria-label="Nachbereitung">
        <div className="eza-kicker">Nachbereitung</div>
        <h2 className="eza-auf-titel klein">{t.titel}</h2>
        <p className="eza-auf-zeile">{t.zeile}</p>
      </section>
      {(p.gesamt > 0 || n.zeiten) && (
        <div className="nb-mehr"><Buendel className="umbruch">
          {p.gesamt > 0 && (
            <BuendelZeile vorn={<ZeilenIcon><Sym n="protokoll" /></ZeilenIcon>} titel={protokolleTitel(p)} akzent={p.offen.length > 0}
              unter={eins ? [protokollWer(eins), protokollBis(eins, jetzt)].filter(Boolean).join(', ') : p.offen.length ? `${p.offen.length} noch offen` : undefined} offen={p.offen.length > 1 ? auf : undefined}
              wert={eins && n.darf_protokolle ? 'Ansehen' : undefined} onClick={p.offen.length > 1 ? () => setAuf(!auf) : eins && n.darf_protokolle ? protokoll(eins.fall_id) : undefined} />
          )}
          {auf && p.offen.length > 1 && (
            <div className="eza-zl-auf">
              {p.offen.map(o => {
                const tx = <span className="bv-tx"><b>{protokollWer(o)}</b><small>{protokollBis(o, jetzt)}</small></span>
                return n.darf_protokolle
                  ? <button key={o.fall_id} type="button" className="bv-z" onClick={protokoll(o.fall_id)}>{tx}<Icon n="weiter" className="bv-pfeil" /></button>
                  : <div key={o.fall_id} className="bv-z">{tx}</div>
              })}
            </div>
          )}
          {n.zeiten && (
            <BuendelZeile vorn={<ZeilenIcon><Sym n="uhr" /></ZeilenIcon>} titel={n.zeiten.offen ? `${n.zeiten.offen} ${n.zeiten.offen === 1 ? 'Einsatzzeit' : 'Einsatzzeiten'} zu prüfen` : 'Einsatzzeiten'} akzent={n.zeiten.offen > 0}
              unter={fehltText(n.zeiten.fehlt)} wert={einsatzFrei ? (n.zeiten.offen ? 'Prüfen' : 'Ansehen') : undefined} onClick={einsatzFrei ? () => geheZu(`/einsaetze?seite=zeiten&id=${encodeURIComponent(id)}`) : undefined} />
          )}
        </Buendel></div>
      )}
      <AbKopf titel="Unterlagen" />
      <Buendel className="umbruch">
        <BuendelZeile vorn={<ZeilenIcon><Sym n="liste" /></ZeilenIcon>} titel="Auswertung" unter={`${patienten === 1 ? 'Ein Patient' : patienten ? `${patienten} Patienten` : 'Keine Patienten'}, anonym`} wert="Ansehen" onClick={() => oeffne('auswertung', { id })} />
        {einsatzFrei && <BuendelZeile vorn={<ZeilenIcon><Sym n="einsatz" /></ZeilenIcon>} titel={nummer ? `Einsatz ${nummer}` : 'Einsatz'} unter={laeuftNoch ? 'Noch nicht abgeschlossen' : 'Bericht, Fahrzeuge, Material'} akzent={laeuftNoch} wert="Öffnen" onClick={() => geheZu(`/einsaetze?seite=einsatz&id=${encodeURIComponent(id)}`)} />}
      </Buendel>
    </>
  )
}

export const LOESCH_TEXT = 'Verlaufsdaten der Patienten werden 30 Tage nach dem Abschluss des Protokolls gelöscht. Protokolle und Auswertung bleiben erhalten.'

export const NB_CSS = `
/* Nachbereitung: Balken in einer Farbe, dünn, am Ende gerundet; die Zahl steht immer daneben */
.nb-l.nb-l{ list-style: none; margin: 0; padding: 0 14px; }
.nb-l li{ padding: 12px 0; border-bottom: 0.5px solid var(--eza-linie); }
.nb-l li:last-child{ border-bottom: 0; }
.nb-l .z{ display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 16px; line-height: 1.25; }
.nb-l .z > span{ min-width: 0; overflow-wrap: anywhere; }
.nb-l .z b{ font-size: 20px; font-weight: 800; font-style: italic; font-variant-numeric: tabular-nums; }
.nb-l .bk{ display: block; height: 8px; margin-top: 9px; border-radius: 0 4px 4px 0; background: var(--lbf-akzent-grund); }
.nb-l small{ display: block; margin-top: 7px; white-space: pre-line; font-size: 13px; line-height: 1.35; font-style: italic; color: var(--eza-text-2); }
/* Säulen je Stunde */
.nb-st{ display: grid; gap: 2px; align-items: end; height: 142px; margin: 0 14px; border-bottom: 1px solid var(--bv-feldrand); }
.nb-st > span{ position: relative; display: block; width: min(22px, 100%); margin: 0 auto; border-radius: 4px 4px 0 0; background: var(--lbf-akzent-grund); }
.nb-st > span b{ position: absolute; left: 50%; bottom: 100%; transform: translate(-50%, -3px); font-size: 13px; font-weight: 700; color: var(--lbf-text); }
.nb-ax{ display: grid; gap: 2px; margin: 6px 14px 0; padding-bottom: 14px; font-size: 12px; line-height: 1.3; font-style: italic; color: var(--eza-text-2); text-align: center; }
.nb-ax i{ white-space: nowrap; display: flex; flex-direction: column; align-items: center; min-width: 0; }
.nb-ax .uhr{ white-space: pre; }
@media (max-width: 379px){ .nb-ax .uhr{ display: none; } }
.nb-ax em{ font-size: 11px; font-weight: 700; color: var(--lbf-text); }
.nb-mehr{ margin-top: 12px; }
.nb-wahl{ margin-bottom: 18px; }
/* Jahr im roten Kopf (die Form der Knöpfe kommt aus EZA_CSS) */
.ez-jahr{ display: flex; align-items: center; gap: 6px; }
.bv .ez-jahr button{ display: grid; place-items: center; color: var(--lbf-kopf-text); }
.bv .ez-jahr button:disabled{ opacity: 0.35; }
.ez-jahr b{ min-width: 64px; text-align: center; font-size: 17px; color: var(--lbf-kopf-text); }
@media (forced-colors: active){ .nb-l .bk, .nb-st > span{ forced-color-adjust: none; background: CanvasText; } }
`
