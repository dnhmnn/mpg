// Ein Dienst (Einsatz mit Behandlungsstellen): der eigene Stand, die Stellen, wartende Anfragen und die Dienstliste.
// Nur die Dienstliste gibt Zugang zu den Patienten. Bestätigen und eintragen: Führung, Leitung oder die Leitung der
// Stelle; zur Leitung der Stelle ernennen und Zugang entziehen nur Führung und Leitung. Der Server prüft alles selbst.
import { useMemo, useState } from 'react'
import { eingabeAlsPb } from '../../lib/einsatzdoku/zeit'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, SchalterZeile, Seite } from '../benutzer/bausteine'
import { AbKopf, Aufmacher, Buendel, BuendelZeile, EndeWege, Gruppe, KopfMeta, PersonEintrag, PlusWeg, ZeilenIcon } from '../einsaetze/tiefe'
import {
  bestaetigtText, dienstGruppen, dienstTitel, eigenerStand, plaetzeText, rolleName, STATUS_NAME, stelleZeit, zeitText, type DienstEintrag, type EinsatzAntwort,
} from './einrichten'
import { san } from './api'
import { LOESCH_TEXT, NachbereitungKarte } from './auswertung'
import type { Nachbereitung } from './nachbereitung'
import { Laedt, Stoerung, Sym, TAKT_MS, useLaden, useTun, Veraltet, type SdProps } from './teile'

export function DienstSeite(p: SdProps & { id: string }) {
  const { id, orgName, zurueck, oeffne, melden, wer } = p
  const { d, fehler, laden } = useLaden<EinsatzAntwort>(`einsatz/${encodeURIComponent(id)}`, TAKT_MS)
  const { tun, laeuft } = useTun(melden, laden)
  const [vorbeiAuf, setVorbeiAuf] = useState(false)
  // Alle Behandlungsstellen beendet: was noch offen ist, für Führung, ärztliche Leitung und Leitung
  const vorbei = !!d && d.stellen.length > 0 && d.stellen.every(s => s.status !== 'offen')
  const { d: nach } = useLaden<Nachbereitung>(vorbei && (d.zugang.verwalten || d.zugang.aufsicht) ? `einsatz/${encodeURIComponent(id)}/nachbereitung` : '', TAKT_MS)
  const jetzt = Date.now()
  if (!d) return <Seite titel="Sanitätsdienst" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>

  const { einsatz, zugang } = d
  const laeuftNoch = einsatz.status === 'aktiv'
  const eigen = d.dienstliste.find(e => e.user_id === wer.id) || null
  const st = eigenerStand(eigen, jetzt)
  const g = dienstGruppen(d.dienstliste, jetzt)
  const offen = d.stellen.filter(s => s.status === 'offen'), beendet = d.stellen.filter(s => s.status !== 'offen')
  const bestaetigen = d.darf_bestaetigen !== ''
  const eintragBody = (e: DienstEintrag, rolle: string) => ({ einsatz_id: id, user_id: e.user_id, rolle })

  const person = (e: DienstEintrag) => (
    <PersonEintrag key={e.id} ton={e.status === 'aktiv' ? (e.gilt ? 'ok' : 'still') : e.status === 'entzogen' ? 'aus' : 'still'} name={e.name || 'Ohne Namen'}
      unter={[e.rolle === 'leitung' ? 'Leitung der Stelle' : '', e.status === 'aktiv' && !e.gilt ? `ab ${zeitText(e.wirksam_ab, jetzt)}` : ''].filter(Boolean).join(', ') || undefined}
      marke={e.status === 'aktiv' ? undefined : STATUS_NAME[e.status]}
      onClick={bestaetigen || e.user_id === wer.id ? () => oeffne('eintrag', { id, e: e.id }) : undefined} label={`${e.name || 'Ohne Namen'}, ${rolleName(e.rolle)}, ansehen`} />
  )

  return (
    <Seite titel={dienstTitel(einsatz)} unter={orgName} zurueck={zurueck}
      reiter={<KopfMeta marken={[laeuftNoch ? 'Läuft' : 'Abgeschlossen', einsatz.nummer]} zeit={einsatz.beginn ? `Beginn ${zeitText(einsatz.beginn, jetzt)}` : undefined} />}>
      <Veraltet f={fehler} />
      {nach && <NachbereitungKarte n={nach} id={id} nummer={einsatz.nummer} laeuftNoch={laeuftNoch} einsatzFrei={p.einsatzFrei && zugang.verwalten} jetzt={jetzt} oeffne={oeffne} geheZu={p.geheZu} />}
      {laeuftNoch && !nach && (
        <Aufmacher kicker="Dein Zugang" zusatz={st.art === 'abgelehnt' || st.art === 'ausgetragen' || st.art === 'entzogen' ? st.marke : undefined} code="" label="Dein Zugang"
          rest={st.art === 'dienst' ? 'Im Dienst' : st.art === 'spaeter' ? 'Eingeplant' : st.art === 'angefragt' ? 'Anfrage wartet' : 'Nicht im Dienst'}
          zeile={!eigen && d.zugang.verwalten ? 'Du verwaltest den Dienst. Für die Arbeit am Patienten ist zusätzlich ein Eintrag in der Dienstliste erforderlich.' : st.art === 'dienst' && !zugang.arbeiten && zugang.text ? zugang.text : st.text}
          vor={st.anfragen
            ? d.zugang.verwalten
              ? { text: laeuft === 'selbst' ? 'Wird eingetragen…' : 'Mich eintragen', onClick: () => { void tun('selbst', 'dienstliste/eintragen', { einsatz_id: id, user_id: wer.id, rolle: 'helfer' }, 'Du stehst in der Dienstliste.') } }
              : { text: laeuft === 'anfrage' ? 'Wird gesendet…' : st.art === 'nicht' ? 'Zugang anfragen' : 'Erneut anfragen', onClick: () => { void tun('anfrage', 'dienstliste/anfragen', { einsatz_id: id }, 'Anfrage gesendet.') } }
            : undefined}
          leise={eigen && (st.art === 'dienst' || st.art === 'spaeter') ? { text: 'Mein Eintrag', onClick: () => oeffne('eintrag', { id, e: eigen.id }) } : undefined} />
      )}

      {bestaetigen && g.anfragen.length > 0 && <>
        <AbKopf titel="Wartet auf Bestätigung" zahl={g.anfragen.length} />
        <Buendel>
          {g.anfragen.map(e => (
            <div key={e.id} className="sd-anfrage">
              <b>{e.name || 'Ohne Namen'}</b>
              <div className="sd-knoepfe">
                <button type="button" className="eza-klein voll" disabled={!!laeuft} onClick={() => { void tun(e.id, 'dienstliste/eintragen', eintragBody(e, 'helfer'), `${e.name} ist im Dienst.`) }}>Bestätigen</button>
                {d.darf_bestaetigen !== 'leitung' && <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => { void tun(e.id, 'dienstliste/eintragen', eintragBody(e, 'leitung'), `${e.name} leitet die Stelle.`) }}>Als Leitung der Stelle</button>}
                <button type="button" className="eza-klein" disabled={!!laeuft} onClick={() => { void tun(e.id, 'dienstliste/ablehnen', { id: e.id }, 'Anfrage abgelehnt.') }}>Ablehnen</button>
              </div>
            </div>
          ))}
        </Buendel>
      </>}

      {!nach && <AbKopf titel={offen.length === 1 ? 'Behandlungsstelle' : 'Behandlungsstellen'} zahl={offen.length > 1 ? offen.length : undefined} />}
      {nach ? null : offen.length > 0 ? (
        <Buendel className="umbruch">
          {offen.map(s => (
            <BuendelZeile key={s.id} vorn={<ZeilenIcon><Sym n="stelle" /></ZeilenIcon>} titel={s.name} unter={[s.hinweis || stelleZeit(s, jetzt), plaetzeText(s.plaetze)].join(' · ')} akzent={!!s.hinweis}
              wert={zugang.tafel ? 'Tafel' : undefined} onClick={() => (zugang.tafel ? oeffne('tafel', { s: s.id }) : oeffne('stelle', { id, s: s.id }))} />
          ))}
        </Buendel>
      ) : (
        <div className="bv-notiz"><b>{beendet.length ? 'Alle beendet' : 'Noch keine eröffnet'}</b><p>{zugang.verwalten ? (laeuftNoch ? 'Die Dienstliste lässt sich bereits vorher anlegen.' : 'Der Einsatz ist abgeschlossen.') : 'Eröffnet wird sie von der Einsatzverwaltung oder der Leitung.'}</p></div>
      )}
      {zugang.verwalten && laeuftNoch && <PlusWeg sym={<Icon n="plus" />} text="Behandlungsstelle eröffnen" onClick={() => oeffne('eroeffnen', { id })} />}

      <AbKopf titel="Dienstliste" zahl={g.da.length ? (vorbei ? g.da.length : `${g.da.length} im Dienst`) : undefined} />
      {g.da.length > 0 ? <Gruppe label="Im Dienst">{g.da.map(person)}</Gruppe>
        : <div className="bv-notiz"><p>{bestaetigen ? 'Noch keine Einträge. Nur eingetragene Personen sehen die Patienten und können dokumentieren.' : 'Die Dienstliste sehen alle eingetragenen Personen.'}</p></div>}
      {bestaetigen && laeuftNoch && <PlusWeg sym={<Icon n="personplus" />} text="Personen eintragen" unter="Auch vorab, mit Beginn" onClick={() => oeffne('eintragen', { id })} />}
      {g.spaeter.length > 0 && <><AbKopf titel="Geplant" zahl={g.spaeter.length} /><Gruppe label="Geplant">{g.spaeter.map(person)}</Gruppe></>}
      {bestaetigen && g.vorbei.length > 0 && <>
        <button type="button" className="bv-aufklapp" aria-expanded={vorbeiAuf} onClick={() => setVorbeiAuf(!vorbeiAuf)}><Icon n={vorbeiAuf ? 'runter' : 'weiter'} className="bv-klein" />Nicht mehr im Dienst ({g.vorbei.length})</button>
        {vorbeiAuf && <Gruppe label="Nicht mehr im Dienst">{g.vorbei.map(person)}</Gruppe>}
      </>}

      {beendet.length > 0 && <>
        <AbKopf titel="Beendet" zahl={beendet.length} />
        <Buendel className="umbruch">{beendet.map(s => <BuendelZeile key={s.id} aus vorn={<ZeilenIcon><Sym n="stelle" /></ZeilenIcon>} titel={s.name} unter={stelleZeit(s, jetzt)} onClick={() => oeffne('stelle', { id, s: s.id })} />)}</Buendel>
      </>}
      {nach && <p className="eza-fuss">{LOESCH_TEXT}</p>}
    </Seite>
  )
}

/** Ein Eintrag der Dienstliste: Rolle ändern, austragen, Zugang entziehen */
export function EintragSeite(p: SdProps & { id: string; eintragId: string }) {
  const { id, eintragId, orgName, zurueck, melden, wer } = p
  const { d, fehler, laden } = useLaden<EinsatzAntwort>(`einsatz/${encodeURIComponent(id)}`)
  const { tun, laeuft } = useTun(melden, laden)
  const jetzt = Date.now()
  const e = d?.dienstliste.find(x => x.id === eintragId)
  if (!d || !e) {
    return <Seite titel="Dienstliste" unter={orgName} zurueck={zurueck}>{!d ? (fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />) : <Hinweis oben>Diesen Eintrag gibt es nicht mehr.</Hinweis>}</Seite>
  }
  const selbst = e.user_id === wer.id
  const darf = d.darf_bestaetigen, oben = darf === 'admin' || darf === 'fuehrung'
  const aktiv = e.status === 'aktiv', laeuftNoch = d.einsatz.status === 'aktiv'
  const name = e.name || 'Ohne Namen'
  const austragen = async () => {
    if (!confirm(selbst ? 'Dich aus der Dienstliste austragen? Eigene offene Protokolle kannst du danach noch vervollständigen.' : `${name} austragen? Der Zugang endet sofort, eigene offene Protokolle bleiben.`)) return
    const r = await tun('aus', 'dienstliste/austragen', { id: e.id, art: 'normal' }, selbst ? 'Du bist ausgetragen.' : `${name} ist ausgetragen.`)
    if (r?.ok) zurueck()
  }
  const entziehen = async () => {
    if (!confirm(`${name} den Zugang entziehen? Er endet sofort, auch für eigene offene Protokolle.`)) return
    const r = await tun<{ ohne_zustaendig: { nummer: number }[] }>('weg', 'dienstliste/austragen', { id: e.id, art: 'entzogen' })
    if (r?.ok === true) {
      const n = r.d.ohne_zustaendig || []
      melden(n.length ? `Zugang entzogen. Ohne zuständige Person: ${n.map(x => 'Nr. ' + x.nummer).join(', ')}.` : 'Zugang entzogen.', n.length > 0)
      zurueck()
    }
  }
  const eintragen = (rolle: string) => { void tun('ein', 'dienstliste/eintragen', { einsatz_id: id, user_id: e.user_id, rolle }, `${name} ist im Dienst.`) }
  const wiederEin = !aktiv && laeuftNoch && darf !== '' && (e.status !== 'entzogen' || oben)
  return (
    <Seite titel={name} unter={dienstTitel(d.einsatz)} zurueck={zurueck}
      reiter={<KopfMeta marken={[aktiv && !e.gilt ? 'Geplant' : STATUS_NAME[e.status]]} zeit={aktiv ? `${e.gilt ? 'seit' : 'ab'} ${zeitText(e.wirksam_ab, jetzt)}` : e.ausgetragen_am ? `seit ${zeitText(e.ausgetragen_am, jetzt)}` : undefined} />}>
      {aktiv && <>
        <Abschnitt titel="Aufgabe im Dienst" erst />
        {oben ? (
          <div className="bv-flaeche" role="radiogroup" aria-label="Aufgabe im Dienst">
            {(['helfer', 'leitung'] as const).map(r => (
              <button key={r} type="button" className="bv-z bv-wahl" role="radio" aria-checked={e.rolle === r} disabled={!!laeuft}
                onClick={() => { if (e.rolle !== r) void tun('rolle', 'dienstliste/rolle', { id: e.id, rolle: r }, `${name}: ${rolleName(r)}.`) }}>
                <span className="bv-radio" aria-hidden="true" />
                <span className="bv-tx"><b>{rolleName(r)}</b><small>{r === 'helfer' ? 'Sieht die Patienten und dokumentiert' : 'Dazu: Anfragen bestätigen, Plätze und Ende ändern, Behandlungsstelle beenden'}</small></span>
              </button>
            ))}
          </div>
        ) : <div className="bv-notiz"><b>{rolleName(e.rolle)}</b><p>Die Leitung der Stelle ernennen Führung oder Leitung.</p></div>}
      </>}
      {bestaetigtText(e, jetzt) && <Hinweis>{bestaetigtText(e, jetzt)}.</Hinweis>}
      {wiederEin && (
        <div className="sd-knoepfe">
          <button type="button" className="eza-vor" disabled={!!laeuft} onClick={() => eintragen('helfer')}>{e.status === 'angefragt' ? 'Bestätigen' : 'Eintragen'}</button>
          {oben && <button type="button" className="eza-leise" disabled={!!laeuft} onClick={() => eintragen('leitung')}>Als Leitung der Stelle</button>}
        </div>
      )}
      {aktiv && (selbst || darf !== '') && (
        <EndeWege hinweis={oben ? 'Austragen: Der Zugang endet, eigene offene Protokolle lassen sich noch vervollständigen. Entziehen beendet auch das.' : undefined}>
          <button type="button" disabled={!!laeuft} onClick={() => { void austragen() }}>{selbst ? 'Mich austragen' : 'Austragen'}</button>
          {oben && !selbst && <button type="button" className="gefahr" disabled={!!laeuft} onClick={() => { void entziehen() }}>Zugang entziehen</button>}
        </EndeWege>
      )}
      {oben && !selbst && (e.status === 'ausgetragen' || e.status === 'angefragt') && (
        <EndeWege><button type="button" className="gefahr" disabled={!!laeuft} onClick={() => { void entziehen() }}>Zugang entziehen</button></EndeWege>
      )}
    </Seite>
  )
}

/** Personen aus der Organisation eintragen, mehrere auf einmal, auch vorab */
export function Eintragen(p: SdProps & { id: string }) {
  const { id, orgName, zurueck, melden } = p
  const e = useLaden<EinsatzAntwort>(`einsatz/${encodeURIComponent(id)}`)
  const l = useLaden<{ personen: { id: string; name: string; status: string }[] }>(`einsatz/${encodeURIComponent(id)}/personen`)
  const [suche, setSuche] = useState('')
  const [wahl, setWahl] = useState<string[]>([])
  const [rolle, setRolle] = useState<'helfer' | 'leitung'>('helfer')
  const [spaeter, setSpaeter] = useState(false)
  const [ab, setAb] = useState('')
  const [abFehler, setAbFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const oben = e.d?.darf_bestaetigen === 'admin' || e.d?.darf_bestaetigen === 'fuehrung'
  // Wer schon im Dienst ist, steht nicht zur Wahl; entzogen darf nur Führung oder Leitung wieder eintragen
  const frei = useMemo(() => (l.d?.personen ?? []).filter(x => x.status !== 'aktiv' && (x.status !== 'entzogen' || oben)), [l.d, oben])
  const gezeigt = frei.filter(x => x.name.toLowerCase().includes(suche.trim().toLowerCase()))
  const fehler = l.fehler || e.fehler
  if (!l.d || !e.d) return <Seite titel="Personen eintragen" unter={orgName} zurueck={zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void l.laden(); void e.laden() }} /> : <Laedt />}</Seite>

  async function speichern() {
    if (laeuft || !wahl.length) return
    const wirksam = spaeter ? eingabeAlsPb(ab) : ''
    if (spaeter && !wirksam) { setAbFehler('Bitte angeben, ab wann.'); melden('Bitte angeben, ab wann.', true); return }
    setLaeuft(true)
    const fehlt: string[] = []
    let grund = ''
    for (const uid of wahl) {
      const r = await san('POST', 'dienstliste/eintragen', { einsatz_id: id, user_id: uid, rolle, wirksam_ab: wirksam })
      // „schon“: Inzwischen hat jemand anderes die Person eingetragen, dann ist nichts zu tun
      if (r.ok === false && r.grund !== 'schon') { fehlt.push(uid); grund = r.text }
    }
    setLaeuft(false)
    if (!fehlt.length) { melden(wahl.length === 1 ? 'Eingetragen.' : `${wahl.length} Personen eingetragen.`); zurueck(); return }
    setWahl(fehlt)
    void l.laden()
    melden(`${fehlt.length === wahl.length ? 'Nicht eingetragen' : `${fehlt.length} nicht eingetragen`}: ${grund}`, true)
  }
  return (
    <Seite titel="Personen eintragen" unter={dienstTitel(e.d.einsatz)} zurueck={zurueck}
      leiste={<Leiste titel={wahl.length ? `${wahl.length} gewählt` : 'Keine Auswahl'} unter={`${rolleName(rolle)}${spaeter && ab ? `, ab ${zeitText(eingabeAlsPb(ab), Date.now())}` : ''}`} knopf="Eintragen" onClick={() => { void speichern() }} laeuft={laeuft} laeuftText="Wird eingetragen…" disabled={!wahl.length} />}>
      {oben && <>
        <Abschnitt titel="Als" erst />
        <div className="bv-segmente" role="group" aria-label="Aufgabe im Dienst" style={{ gridTemplateColumns: '1fr 1fr' }}>
          {(['helfer', 'leitung'] as const).map(r => <button key={r} type="button" className="bv-seg" aria-pressed={rolle === r} onClick={() => setRolle(r)}>{rolleName(r)}</button>)}
        </div>
      </>}
      <Abschnitt titel="Beginn" erst={!oben} />
      <div className="bv-flaeche"><SchalterZeile titel="Späterer Beginn" unter="Sonst gilt der Eintrag ab sofort." an={spaeter} onChange={an => { setSpaeter(an); setAbFehler('') }} /></div>
      {spaeter && <Feld label="Ab" fehler={abFehler}><input className="bv-eingabe" type="datetime-local" value={ab} onChange={x => { setAb(x.target.value); setAbFehler('') }} /></Feld>}
      <Abschnitt titel="Wer" rechts={frei.length || undefined} />
      {frei.length > 7 && (
        <div className="bv-suche" style={{ marginBottom: 12 }}><Icon n="suche" /><input type="search" value={suche} onChange={x => setSuche(x.target.value)} placeholder="Name suchen" aria-label="Name suchen" autoComplete="off" /></div>
      )}
      {gezeigt.length > 0 ? (
        <div className="bv-flaeche">
          {gezeigt.map(x => (
            <button key={x.id} type="button" className="bv-z bv-wahl" role="checkbox" aria-checked={wahl.includes(x.id)} onClick={() => setWahl(w => (w.includes(x.id) ? w.filter(y => y !== x.id) : [...w, x.id]))}>
              <span className="sd-kreuz" aria-hidden="true"><Icon n="haken" /></span>
              <span className="bv-tx"><b>{x.name || 'Ohne Namen'}</b>{x.status && <small>{x.status === 'angefragt' ? 'hat den Zugang angefragt' : x.status === 'abgelehnt' ? 'Anfrage abgelehnt' : x.status === 'entzogen' ? 'Zugang entzogen' : 'war bereits eingetragen'}</small>}</span>
            </button>
          ))}
        </div>
      ) : <div className="bv-notiz"><p>{frei.length ? 'Keine Person mit diesem Namen gefunden.' : 'Alle aktiven Konten der Organisation sind bereits eingetragen.'}</p></div>}
      <Hinweis>Zur Auswahl stehen aktive Konten der Organisation, keine Teilnehmenden. Der Eintrag gilt nur für diesen Dienst.</Hinweis>
    </Seite>
  )
}
