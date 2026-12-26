// Außeneinsatz (Owner, 26.12.2026): Mit einem Tipp beginnt das Protokoll, bevor der Patient in der Behandlungsstelle
// ist. Danach je Schritt ein großer Knopf (Ankunft beim Patienten, Transportbeginn, Eingetroffen), dazu Ort, Trupp, freigehaltener Platz
// und eine andere Behandlungsstelle. Responda ruft niemanden; Funk und Telefon bleiben, wie sie sind.
import { useState } from 'react'
import { newId } from '../../lib/ids'
import { GRENZEN, LAENGEN } from '../../lib/sanitaet/typen'
import { platzName, type WegId } from '../../lib/sanitaet/weg'
import { Feld, Hinweis, Seite } from '../benutzer/bausteine'
import { AbKopf, Buendel, BuendelZeile, ZeilenIcon } from '../einsaetze/tiefe'
import { san } from './api'
import { PlatzWahl } from './aufnahme'
import { SCHRITT_MS, type Geraet } from './geraet'
import { TafelAlt, useTafel } from './netz'
import { ankunftPb, naechsterSchritt, serverZeit, wegZeilen, type AndereStelle, type FallAntwort, type FallVoll, type TafelAntwort, type VorOrt } from './patient'
import { Laedt, Stoerung, Sym, type SdProps } from './teile'

// ── Ort und Trupp wählen ─────────────────────────────────────────────────────────────────────────

/** Orte des Standorts zum Antippen, sonst eigener Text */
function OrtWahl({ orte, ort, genau, onChange }: { orte: string[]; ort: string; genau: string; onChange: (o: { ort: string; genau: string }) => void }) {
  const [anders, setAnders] = useState(ort !== '' && !orte.includes(ort))
  return (
    <>
      {orte.length > 0 && <div className="sd-wahl dr-eng"><div className="bv-segmente" role="group" aria-label="Ort">
        {orte.map(o => <button key={o} type="button" className="bv-seg" aria-pressed={!anders && ort === o} onClick={() => { onChange({ ort: !anders && ort === o ? '' : o, genau }); setAnders(false) }}>{o}</button>)}
        <button type="button" className="bv-seg" aria-pressed={anders} onClick={() => { onChange({ ort: '', genau }); setAnders(!anders) }}>Anderer Ort</button>
      </div></div>}
      {(anders || !orte.length) && <Feld label="Ort" zusatz="optional" erst={!orte.length}><input className="bv-eingabe" value={ort} maxLength={LAENGEN.ORT} autoComplete="off" placeholder="z. B. Bühne 2" onChange={e => onChange({ ort: e.target.value, genau })} /></Feld>}
      <Feld label="Nähere Angabe" zusatz="optional"><input className="bv-eingabe" value={genau} maxLength={LAENGEN.ORT_GENAU} autoComplete="off" placeholder="z. B. links neben dem Getränkestand" onChange={e => onChange({ ort, genau: e.target.value })} /></Feld>
    </>
  )
}

/** Wer geht: aus der Dienstliste, man selbst zuerst. bisher: steht im Trupp, auch wenn nicht mehr im Dienst */
function TruppWahl({ dienst, ich, wahl, bisher = [], onChange }: { dienst: VorOrt['dienst']; ich: string; wahl: string[]; bisher?: VorOrt['dienst']; onChange: (ids: string[]) => void }) {
  const alle = [...dienst, ...bisher.filter(b => !dienst.some(d => d.id === b.id))].sort((a, b) => Number(b.id === ich) - Number(a.id === ich) || a.name.localeCompare(b.name, 'de'))
  if (!alle.length) return <div className="bv-notiz"><p>Ohne Netz ist die Dienstliste nicht verfügbar. Der Trupp lässt sich später eintragen.</p></div>
  return (
    <div className="sd-wahl dr-eng"><div className="bv-segmente" role="group" aria-label="Trupp">
      {alle.map(x => {
        const an = wahl.includes(x.id)
        return <button key={x.id} type="button" className="bv-seg" aria-pressed={an} disabled={!an && wahl.length >= GRENZEN.TRUPP_MAX} onClick={() => onChange(an ? wahl.filter(i => i !== x.id) : [...wahl, x.id])}>{x.id === ich ? 'Ich' : x.name || 'Ohne Namen'}</button>
      })}
    </div></div>
  )
}

// ── Beginnen ────────────────────────────────────────────────────────────────────────────────

export function BeginnenSeite(p: SdProps & { stelleId: string }) {
  const { stelleId, orgName, zurueck, g } = p
  const { d, fehler, laden, alt } = useTafel(stelleId, g)
  if (!d) return <Seite titel="Außeneinsatz" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  if (!d.zugang.arbeiten || !d.stelle.offen) return <Seite titel="Außeneinsatz" unter={d.stelle.name} zurueck={zurueck}><div className="bv-notiz"><b>Derzeit nicht möglich</b><p>{d.stelle.offen ? 'Beginnen kann, wer in der Dienstliste steht.' : 'Der Dienst dieser Behandlungsstelle ist zu Ende.'}</p></div></Seite>
  return <Beginnen {...p} d={d} alt={alt} />
}

function Beginnen({ stelleId, wer, zurueck, ersetze, melden, g, d, alt }: SdProps & { stelleId: string; d: TafelAntwort; alt: boolean }) {
  // Dieselbe Kennung bei jedem Versuch: Ging nur die Antwort verloren, beginnt kein zweites Protokoll
  const [kennung] = useState(() => newId())
  const vor = d.vor_ort ?? { orte: [], dienst: [] }
  const [ort, setOrt] = useState({ ort: '', genau: '' })
  const [trupp, setTrupp] = useState<string[]>(() => (vor.dienst.some(x => x.id === wer.id) ? [wer.id] : []))
  const [laeuft, setLaeuft] = useState('')

  async function los(art: 'los' | 'patient') {
    if (laeuft) return
    const body = { draussen: art, ort: ort.ort, ort_genau: ort.genau, trupp }
    const weiter = () => ersetze('fall', { f: kennung })
    const sichern = (gesendet?: string) => {
      const s = g.aufnahmeSichern(stelleId, kennung, body, gesendet)
      if (s.ok === false) { melden(s.text, true); return }
      melden('Begonnen und auf dem Gerät gesichert. Die Nummer folgt, sobald wieder Netz verfügbar ist.')
      weiter()
    }
    if (g.leitungWeg) { sichern(); void g.uebertrage(); return }
    setLaeuft(art)
    const r = await san<{ fall: FallVoll }>('POST', `stellen/${encodeURIComponent(stelleId)}/faelle`, { id: kennung, ...body }, SCHRITT_MS)
    setLaeuft('')
    if (r.ok === true) { g.fallMerken(r.d.fall); melden(`Protokoll begonnen: Nr. ${r.d.fall.nummer}.`); weiter(); return }
    if (r.grund === 'netz') { sichern(JSON.stringify(body)); return }
    melden(r.text, true)
  }
  return (
    <Seite titel="Außeneinsatz" unter={d.stelle.name} zurueck={zurueck}>
      {alt && <TafelAlt d={d} alt={alt} g={g} />}
      <section className="eza-auf" aria-label="Beginnen">
        <div className="eza-kicker">Protokollbeginn mit Zeitstempel</div>
        <h2 className="eza-auf-titel klein">{alt ? 'Die Uhrzeit wird sofort erfasst, die Nummer folgt mit der Übertragung' : 'Nummer und Uhrzeit werden automatisch erfasst'}</h2>
        <div className="dr-lang">
          <button type="button" className="eza-vor dr-gross" disabled={!!laeuft} onClick={() => { void los('los') }}>{laeuft === 'los' ? 'Beginnt…' : 'Trupp rückt aus'}</button>
          <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => { void los('patient') }}>{laeuft === 'patient' ? 'Beginnt…' : 'Bereits beim Patienten'}</button>
        </div>
      </section>
      <AbKopf titel="Einsatzort" zahl="später ergänzbar" />
      <OrtWahl orte={vor.orte} ort={ort.ort} genau={ort.genau} onChange={setOrt} />
      <AbKopf titel="Trupp" zahl="später ergänzbar" />
      <TruppWahl dienst={vor.dienst} ich={wer.id} wahl={trupp} onChange={setTrupp} />
      <Hinweis>Der Außeneinsatz erscheint danach auf der Tafel. Responda alarmiert niemanden: Verstärkung und Rettungsdienst über Funk oder Telefon anfordern.</Hinweis>
    </Seite>
  )
}

// ── Am Patienten ─────────────────────────────────────────────────────────────────────────────

export type Tu = (name: string, body: Record<string, unknown>, ok: string) => Promise<{ ok: boolean; grund?: string } | null>

/** Die vier Zeiten untereinander. Antippen berichtigt oder trägt nach; im Verlauf steht beides. */
export function Zeiten({ f, jetzt, tu, laeuft, darf, melden }: { f: FallVoll; jetzt: number; tu: Tu; laeuft: boolean; darf: boolean; melden: SdProps['melden'] }) {
  const [auf, setAuf] = useState<WegId | ''>('')
  const [um, setUm] = useState('')
  const zeilen = wegZeilen(f), z = zeilen.find(x => x.id === auf)
  // „Eingetroffen“ gibt es erst nach dem Tipp: Er macht aus draußen „hier“
  const geht = (x: { id: WegId; um: string }) => darf && (x.id !== 'angekommen' || !!x.um)
  const speichern = async (neu: string) => {
    const t = neu ? ankunftPb(neu, jetzt) : ''
    if (t === null) { melden('Die Uhrzeit ist nicht lesbar.', true); return }
    const r = await tu('zeit-berichtigen', { zeit: auf, um: t }, neu ? `${z?.name}: ${neu}.` : `${z?.name}: Uhrzeit entfernt.`)
    if (r && (r.ok || r.grund === 'version' || r.grund === 'gleich')) setAuf('')
  }
  return (
    <>
      <ol className="dr-zeiten">
        {zeilen.map(x => {
          const drin = <>{x.name}{x.um ? <time>{x.um}</time> : <small>noch offen</small>}</>
          return <li key={x.id} className={x.um ? 'ja' : undefined}>{geht(x)
            ? <button type="button" aria-expanded={auf === x.id} aria-label={`${x.name}, ${x.um || 'noch offen'}, ${x.um ? 'berichtigen' : 'nachtragen'}`} onClick={() => { setAuf(auf === x.id ? '' : x.id); setUm(x.um) }}>{drin}</button> : drin}</li>
        })}
      </ol>
      {z && geht(z) && (
        <form className="dr-zeit" onSubmit={e => { e.preventDefault(); if (um && um !== z.um) void speichern(um) }}>
          <Feld label={`${z.name} um`} erst><input className="bv-eingabe" type="time" style={{ maxWidth: 160 }} value={um} onChange={e => setUm(e.target.value)} /></Feld>
          <div className="sd-knoepfe">
            <button type="submit" className="eza-klein voll" disabled={laeuft || !um || um === z.um}>{z.um ? 'Berichtigen' : 'Nachtragen'}</button>
            {z.um && <button type="button" className="eza-klein" disabled={laeuft} onClick={() => { if (z.id !== 'angekommen' || confirm('„Eingetroffen“ entfernen? Der Patient steht dann wieder im Außeneinsatz.')) void speichern('') }}>{z.id === 'angekommen' ? 'Ankunft zurücknehmen' : 'Entfernen'}</button>}
            <button type="button" className="eza-klein" onClick={() => setAuf('')}>Schließen</button>
          </div>
        </form>
      )}
    </>
  )
}

/** Solange der Patient draußen ist: Zeiten, der nächste Schritt als großer Knopf, dazu die Wege, die draußen enden */
export function WegKarte({ d, alt, g, tu, laeuft, jetzt, melden, beenden }: { d: FallAntwort; alt: boolean; g: Geraet; tu: Tu; laeuft: string; jetzt: number; melden: SdProps['melden']; beenden: (verbleib: string) => void }) {
  const f = d.fall, weiter = naechsterSchritt(f)
  const [waehlt, setWaehlt] = useState(false)
  const gehalten = platzName(f.halt_platz_id, d.stelle.plaetze, ''), halt = alt || f.halt_belegt ? '' : gehalten
  const zu = !!laeuft, zeit = laeuft === 'weg' || laeuft === 'angekommen'
  async function da(platz_id: string, name: string) {
    const r = await tu('angekommen', platz_id ? { platz_id } : {}, name ? `Eingetroffen, ${name}.` : 'Eingetroffen, im Wartebereich.')
    if (r?.ok) setWaehlt(false)
    // Der freigehaltene Platz ist inzwischen belegt: gleich einen anderen anbieten
    else if (r?.grund?.startsWith('platz')) setWaehlt(true)
  }
  const mitPlaetzen = !alt && d.stelle.plaetze.length > 0
  return (
    <section className="eza-auf" aria-label="Weg">
      <div className="eza-kicker">{weiter === 'angekommen' ? 'Transport zur Behandlungsstelle' : 'Zeiten'}</div>
      <Zeiten f={f} jetzt={jetzt} tu={tu} laeuft={zu} darf melden={melden} />
      {weiter !== 'angekommen' && <p className="eza-auf-zeile">Zum Berichtigen eine Uhrzeit antippen. Der Verlauf dokumentiert beide Werte.</p>}
      <div className="dr-lang">
        {weiter === 'patient' && <button type="button" className="eza-vor dr-gross" disabled={zu} onClick={() => { void tu('weg', { zeit: 'patient' }, 'Ankunft beim Patienten eingetragen.') }}>{zeit ? 'Speichert…' : 'Ankunft beim Patienten'}</button>}
        {weiter === 'unterwegs' && <button type="button" className="eza-vor dr-gross" disabled={zu} onClick={() => { void tu('weg', { zeit: 'unterwegs' }, 'Transportbeginn eingetragen.') }}>{zeit ? 'Speichert…' : 'Transportbeginn'}</button>}
        {weiter === 'angekommen' && <button type="button" className="eza-vor dr-gross" disabled={zu} onClick={() => { void da(halt ? f.halt_platz_id : '', halt) }}>{zeit ? 'Speichert…' : halt ? `Eingetroffen, auf ${halt}` : 'Eingetroffen'}</button>}
        {weiter !== 'patient' && (
          <div className={weiter === 'angekommen' && !mitPlaetzen ? undefined : 'dr-paar'}>
            {weiter === 'unterwegs' ? <button type="button" className="eza-klein" disabled={zu} onClick={() => beenden('entlassen')}>Vor Ort versorgt</button>
              : mitPlaetzen && <button type="button" className="eza-klein" aria-expanded={waehlt} disabled={zu} onClick={() => setWaehlt(!waehlt)}>{halt ? 'Eingetroffen, anderer Platz' : 'Eingetroffen, auf einen Platz'}</button>}
            <button type="button" className="eza-klein" disabled={zu} onClick={() => beenden('rettungsdienst')}>Übergabe an Rettungsdienst</button>
          </div>
        )}
      </div>
      {weiter !== 'angekommen' && <button type="button" className="sd-verweis dr-schon" disabled={zu} onClick={() => { void da(halt ? f.halt_platz_id : '', halt) }}>Bereits in der Behandlungsstelle? {halt ? `Eingetroffen, auf ${halt}` : 'Eingetroffen'}</button>}
      {waehlt && mitPlaetzen && <PlatzAuswahl g={g} f={f} laeuft={zu} wert={null} ohne="Wartebereich" waehle={(id, name) => { void da(id, name) }} />}
      {f.halt_belegt && gehalten && <p className="eza-auf-zeile" role="status"><b>{gehalten} ist inzwischen belegt.</b> {mitPlaetzen ? 'Unten einen anderen Platz freihalten oder bei der Ankunft wählen.' : 'Bei der Ankunft einen anderen Platz wählen.'}</p>}
      {weiter === 'angekommen' && alt && f.halt_platz_id && !f.halt_belegt && <p className="eza-auf-zeile">Ohne Netz wird der Patient zunächst dem Wartebereich zugeordnet. Der freigehaltene Platz bleibt für ihn vermerkt.</p>}
    </section>
  )
}

/** Plätze der Behandlungsstelle, zum Verlegen, Ankommen und Freihalten */
export function PlatzAuswahl({ g, f, laeuft, wert, ohne, halten, waehle }: { g: Geraet; f: FallVoll; laeuft: boolean; wert: string | null; ohne: string; halten?: boolean; waehle: (id: string, name: string) => void }) {
  const { d, fehler, laden } = useTafel(f.stelle_id, g)
  if (!d) return <div className="sd-wahl eza-zl-auf">{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <p>Lädt die freien Plätze…</p>}</div>
  return <div className="eza-zl-auf" style={laeuft ? { opacity: 0.5, pointerEvents: 'none' } : undefined}><PlatzWahl t={d.tafel} wert={wert} ohne={ohne} fuer={f.nummer} halten={halten} onChange={id => waehle(id, platzName(id, d.stelle.plaetze, ''))} /></div>
}

/** Ort, Trupp, freigehaltener Platz und Behandlungsstelle, solange der Patient draußen ist */
export function OrtUndZiel({ d, alt, g, wer, tu, laeuft }: { d: FallAntwort; alt: boolean; g: Geraet; wer: string; tu: Tu; laeuft: boolean }) {
  const f = d.fall, vor = d.vor_ort ?? { orte: [], dienst: [] }, andere = d.andere_stellen ?? []
  const [auf, setAuf] = useState<'' | 'ort' | 'trupp' | 'platz' | 'stelle'>('')
  const [ort, setOrt] = useState({ ort: f.ort, genau: f.ort_genau })
  const [trupp, setTrupp] = useState<string[]>([])
  const klappe = (x: typeof auf) => { setAuf(auf === x ? '' : x); setOrt({ ort: f.ort, genau: f.ort_genau }); setTrupp(f.trupp.map(p => p.id)) }
  const tun: Tu = async (...x) => { const r = await tu(...x); if (r && (r.ok || r.grund === 'version' || r.grund === 'gleich')) setAuf(''); return r }
  const halt = platzName(f.halt_platz_id, d.stelle.plaetze, '')
  const speichern = (body: Record<string, unknown>, ok: string) => <div className="sd-knoepfe dr-speichern"><button type="button" className="eza-klein voll" disabled={laeuft} onClick={() => { void tun('ort-trupp', body, ok) }}>Speichern</button><button type="button" className="eza-klein" disabled={laeuft} onClick={() => setAuf('')}>Abbrechen</button></div>
  const icon = (n: 'ort' | 'person' | 'liege' | 'stelle') => <ZeilenIcon><Sym n={n} /></ZeilenIcon>
  return (
    <>
      <AbKopf titel="Ort und Trupp" />
      <Buendel className="umbruch">
        <BuendelZeile vorn={icon('ort')} titel={f.ort || (f.ort_genau ? 'Ort' : 'Ort noch offen')} unter={f.ort_genau || 'Ort'} wert={f.ort || f.ort_genau ? 'Ändern' : 'Eintragen'} offen={auf === 'ort'} onClick={() => klappe('ort')} />
        {auf === 'ort' && <div className="eza-zl-auf dr-auf"><OrtWahl orte={vor.orte} ort={ort.ort} genau={ort.genau} onChange={setOrt} />{speichern({ ort: ort.ort, ort_genau: ort.genau }, 'Ort gespeichert.')}</div>}
        <BuendelZeile vorn={icon('person')} titel={f.weg?.trupp || 'Trupp noch offen'} unter="Trupp" wert={f.trupp.length ? 'Ändern' : 'Eintragen'} offen={auf === 'trupp'} onClick={() => klappe('trupp')} />
        {auf === 'trupp' && <div className="eza-zl-auf dr-auf"><TruppWahl dienst={vor.dienst} bisher={f.trupp} ich={wer} wahl={trupp} onChange={setTrupp} />{speichern({ trupp }, 'Trupp gespeichert.')}</div>}
      </Buendel>
      <AbKopf titel="Platz und Ziel" />
      <Buendel className="umbruch">
        {d.stelle.plaetze.length > 0 && <BuendelZeile vorn={icon('liege')} titel={halt || 'Kein Platz freigehalten'} unter={halt ? (f.halt_belegt ? 'inzwischen belegt' : 'freigehalten') : 'Auch über die Tafel möglich'} wert={alt ? undefined : halt ? 'Ändern' : 'Freihalten'} offen={auf === 'platz'} onClick={alt ? undefined : () => klappe('platz')} />}
        {auf === 'platz' && !alt && <PlatzAuswahl g={g} f={f} laeuft={laeuft} halten wert={f.halt_platz_id} ohne="Keinen freihalten" waehle={(id, name) => { if (id !== f.halt_platz_id) void tun('freihalten', { platz_id: id }, name ? `${name} ist freigehalten.` : 'Kein Platz mehr freigehalten.') }} />}
        <BuendelZeile vorn={icon('stelle')} titel={d.stelle.name} unter="Behandlungsstelle" wert={andere.length && !alt ? 'Andere' : undefined} offen={auf === 'stelle'} onClick={andere.length && !alt ? () => klappe('stelle') : undefined} />
        {auf === 'stelle' && !alt && (
          <div className="sd-wahl eza-zl-auf"><div className="bv-segmente" role="group" aria-label="Andere Behandlungsstelle">
            {andere.map(x => <button key={x.id} type="button" className="bv-seg" disabled={laeuft} onClick={() => { void tun('stelle', { stelle_id: x.id }, `Neue Behandlungsstelle: ${x.name}.`) }}>{x.name}<small>{freiText(x)}</small></button>)}
          </div><p>Nummer, Protokoll und Verlauf gehen mit. Dort erscheint der Patient sofort unter „Außeneinsätze“.</p></div>
        )}
      </Buendel>
      {alt && <Hinweis>Freihalten und Wechsel der Behandlungsstelle sind nur mit Netz möglich.</Hinweis>}
    </>
  )
}
const freiText = (x: AndereStelle) => (!x.plaetze ? 'ohne Plätze' : x.frei ? `${x.frei} ${x.frei === 1 ? 'Platz' : 'Plätze'} frei` : 'voll belegt')

/** Nach der Ankunft oder dem Ende: wie es draußen war */
export function WarDraussen({ d, tu, laeuft, melden, darf }: { d: FallAntwort; tu: Tu; laeuft: boolean; melden: SdProps['melden']; darf: boolean }) {
  const f = d.fall
  return (
    <>
      <AbKopf titel="Außeneinsatz" zahl="bereits im Protokoll" />
      <div className="eza-liste dr-kasten">
        <Zeiten f={f} jetzt={serverZeit(d, Date.now())} tu={tu} laeuft={laeuft} darf={darf} melden={melden} />
        {(f.ort || f.ort_genau || f.trupp.length > 0) && <p>{[[f.ort, f.ort_genau].filter(Boolean).join(', '), f.trupp.map(x => x.name).filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p>}
      </div>
    </>
  )
}

export const DR_CSS = `
/* Außeneinsatz */
.dr-zwei{ display: grid; gap: 10px; }
.eza .bv .dr-zwei > button{ width: 100%; justify-content: center; min-height: 54px; font-size: 16px; border-radius: 16px; }
/* Zeiten: eine Leiste von oben nach unten, erledigte Schritte mit Uhrzeit */
.dr-zeiten{ list-style: none; margin: 14px 0 0; padding: 0; }
.dr-zeiten li{ position: relative; display: flex; align-items: center; gap: 14px; min-height: 44px; font-size: 16px; color: var(--eza-text-2); }
.dr-zeiten li::before{ content: ''; box-sizing: border-box; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--bv-feldrand); flex: none; background: var(--lbf-card); z-index: 1; margin-left: 3px; }
.dr-zeiten li + li::after{ content: ''; position: absolute; left: 9px; bottom: 50%; height: 100%; width: 2px; background: var(--eza-linie); }
.dr-zeiten li.ja{ color: var(--lbf-text); font-weight: 700; }
.dr-zeiten li.ja::before{ background: var(--lbf-akzent-grund); border-color: var(--lbf-akzent-grund); }
.dr-zeiten li.ja + li.ja::after{ background: var(--lbf-akzent-grund); }
.eza .bv .dr-zeiten li > button{ flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: 44px; text-align: left; font: inherit; color: inherit; border-radius: 10px; }
.dr-zeiten time{ margin-left: auto; font-size: 19px; font-style: italic; font-weight: 800; color: var(--lbf-akzent); font-variant-numeric: tabular-nums; }
.dr-zeiten small{ margin-left: auto; font-size: 13px; font-style: italic; font-weight: 400; }
.eza .bv .dr-zeiten li > button time, .eza .bv .dr-zeiten li > button small{ text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; text-decoration-color: rgba(var(--lbf-grau-rgb), 0.55); }
.dr-zeit{ margin: 10px 0 4px; padding: 14px; border-radius: 14px; background: var(--eza-papier); }
.eza .bv .dr-gross{ width: 100%; min-height: 76px; border-radius: 18px; font-size: 20px; line-height: 1.2; white-space: normal; justify-content: center; text-align: center; }
.dr-lang{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 18px; }
.eza .bv .dr-lang .eza-klein{ width: 100%; justify-content: center; min-height: 50px; }
.eza .bv .dr-schon{ min-height: 44px; margin-top: 8px; }
.dr-paar{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.eza .bv .dr-paar .eza-klein{ white-space: normal; line-height: 1.2; padding: 6px 10px; text-align: center; }
.sd-wahl.dr-eng{ padding-top: 0; }
.dr-auf{ padding: 4px 14px 16px; }
.dr-speichern{ margin-top: 14px; }
.eza .bv .sd-wahl .bv-seg small{ display: block; margin-top: 2px; font-size: 12px; font-style: italic; font-weight: 400; }
.dr-kasten{ padding: 0 16px 12px; }
.dr-kasten .dr-zeiten{ margin-top: 6px; }
.dr-kasten > p{ margin: 8px 0 2px; font-size: 13px; line-height: 1.4; font-style: italic; color: var(--eza-text-2); overflow-wrap: anywhere; }
/* Das Raster des Aufmachers am Rechner gilt hier nicht: Zeiten und Knöpfe brauchen die ganze Breite */
@media (min-width: 900px){ .eza-auf:has(.dr-lang){ display: block; } .dr-lang{ max-width: 520px; } }
`
