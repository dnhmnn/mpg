// Standorte: Vorlagen mit Name und Plätzen für wiederkehrende Behandlungsstellen. Beim Eröffnen werden die Plätze
// kopiert, eine spätere Änderung hier ändert keine laufende Stelle. Archivieren statt löschen.
import { useState } from 'react'
import { LAENGEN, type Platz } from '../../lib/sanitaet/typen'
import { Abschnitt, Feld, Hinweis, Icon, Leiste, Seite } from '../benutzer/bausteine'
import { Buendel, BuendelZeile, EndeWege, PlusWeg, ZeilenIcon } from '../einsaetze/tiefe'
import { plaetzeFuerServer, plaetzeText, type Standort } from './einrichten'
import { orteAusText } from './patient'
import { san } from './api'
import { PlaetzeFeld } from './plaetze'
import { Laedt, Stoerung, Sym, useLaden, useTun, Veraltet, type SdProps } from './teile'

export function Standorte(p: SdProps) {
  const { orgName, zurueck, oeffne } = p
  const { d, fehler, laden } = useLaden<{ standorte: Standort[] }>('standorte')
  const [archivAuf, setArchivAuf] = useState(false)
  const da = d?.standorte.filter(s => !s.archiviert) ?? [], archiv = d?.standorte.filter(s => s.archiviert) ?? []
  const zeile = (s: Standort) => <BuendelZeile key={s.id} aus={s.archiviert} vorn={<ZeilenIcon><Sym n="ort" /></ZeilenIcon>} titel={s.name} unter={plaetzeText(s.plaetze)} onClick={() => oeffne('standort', { id: s.id })} />
  return (
    <Seite titel="Standorte" unter={orgName} zurueck={zurueck} rechts={d ? <button type="button" className="bv-rund hell" aria-label="Standort anlegen" onClick={() => oeffne('standort-neu')}><Icon n="plus" /></button> : undefined}>
      {!d ? (fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />) : <>
        <Veraltet f={fehler} />
        {da.length ? <Buendel className="umbruch">{da.map(zeile)}</Buendel>
          : <div className="bv-notiz"><b>Noch keine Standorte</b><p>Lege Orte an, an denen ihr öfter eine Behandlungsstelle habt, mit ihren Liegen und Stühlen. Beim Eröffnen wählst du dann nur noch den Ort.</p></div>}
        <PlusWeg sym={<Icon n="plus" />} text="Standort anlegen" onClick={() => oeffne('standort-neu')} />
        {archiv.length > 0 && <>
          <button type="button" className="bv-aufklapp" aria-expanded={archivAuf} onClick={() => setArchivAuf(!archivAuf)}><Icon n={archivAuf ? 'runter' : 'weiter'} className="bv-klein" />Archiviert ({archiv.length})</button>
          {archivAuf && <Buendel className="umbruch">{archiv.map(zeile)}</Buendel>}
        </>}
      </>}
    </Seite>
  )
}

export function StandortSeite(p: SdProps & { id: string }) {
  const { id, orgName, zurueck } = p
  const { d, fehler, laden } = useLaden<{ standorte: Standort[] }>('standorte')
  const s = d?.standorte.find(x => x.id === id)
  if (!s) return <Seite titel="Standort" unter={orgName} zurueck={zurueck}>{!d ? (fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />) : <Hinweis oben>Diesen Standort gibt es nicht.</Hinweis>}</Seite>
  return <StandortForm key={`${s.id}:${s.version}`} {...p} s={s} neuLaden={laden} />
}

export function StandortForm({ s, orgName, zurueck, melden, neuLaden }: SdProps & { s: Standort | null; neuLaden?: () => Promise<void> }) {
  const [name, setName] = useState(s?.name ?? '')
  const [plaetze, setPlaetze] = useState<Platz[]>(s?.plaetze ?? [])
  const [orte, setOrte] = useState((s?.orte ?? []).join('\n'))
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const { tun, laeuft: amArchiv } = useTun(melden)

  async function speichern() {
    if (laeuft) return
    if (!name.trim()) { setFehler({ feld: 'name', text: 'Bitte dem Standort einen Namen geben.' }); melden('Bitte dem Standort einen Namen geben.', true); return }
    setLaeuft(true)
    const r = await san<{ standort: Standort }>('POST', 'standorte', { ...(s ? { id: s.id, version: s.version } : {}), name, plaetze: plaetzeFuerServer(plaetze), orte: orteAusText(orte) })
    setLaeuft(false)
    if (r.ok === true) { melden(s ? 'Standort gespeichert.' : 'Standort angelegt.'); zurueck(); return }
    if (r.grund === 'netz') { melden('Keine Verbindung. Bitte ansehen, ob es angekommen ist, und sonst noch einmal versuchen.', true); return }
    setFehler({ feld: r.grund === 'version' ? 'version' : r.grund.startsWith('name') ? 'name' : r.grund === 'orte' ? 'orte' : 'plaetze', text: r.text })
    melden(r.text, true)
  }
  async function archivieren() {
    if (!s) return
    if (!s.archiviert && !confirm(`${s.name} archivieren? Beim Eröffnen steht der Standort dann nicht mehr zur Wahl. Laufende Stellen bleiben.`)) return
    const r = await tun('archiv', 'standorte/archivieren', { id: s.id, archiviert: !s.archiviert }, s.archiviert ? 'Wieder zur Wahl.' : 'Archiviert.')
    if (r?.ok) zurueck()
  }
  return (
    <Seite titel={s ? s.name : 'Standort anlegen'} unter={orgName} zurueck={zurueck}
      leiste={<Leiste titel={name.trim() || 'Standort'} unter={plaetzeText(plaetze)} knopf={s ? 'Speichern' : 'Anlegen'} onClick={() => { void speichern() }} laeuft={laeuft} />}>
      {fehler?.feld === 'version' && <p className="sd-veraltet" role="alert">{fehler.text} <button type="button" className="sd-verweis" onClick={() => { void neuLaden?.() }}>Neu laden</button></p>}
      {s?.archiviert && <p className="sd-veraltet">Archiviert: steht beim Eröffnen nicht zur Wahl.</p>}
      <Feld label="Name" erst fehler={fehler?.feld === 'name' ? fehler.text : undefined}><input className="bv-eingabe" value={name} maxLength={LAENGEN.STELLE} onChange={e => { setName(e.target.value); setFehler(null) }} placeholder="z. B. Marktplatz" autoComplete="off" /></Feld>
      <Abschnitt titel="Plätze" rechts={plaetze.length || undefined} />
      {fehler?.feld === 'plaetze' && <p className="bv-fehltext" role="alert">{fehler.text}</p>}
      <PlaetzeFeld plaetze={plaetze} onChange={x => { setPlaetze(x); setFehler(null) }} />
      <Hinweis>Die Plätze werden beim Eröffnen kopiert. Änderungen hier gelten ab der nächsten Behandlungsstelle.</Hinweis>
      <Abschnitt titel="Orte draußen" rechts={orteAusText(orte).length || undefined} />
      <Feld label="Ein Ort je Zeile" zusatz="optional" erst fehler={fehler?.feld === 'orte' ? fehler.text : undefined}><textarea className="bv-eingabe" style={{ minHeight: 120 }} value={orte} onChange={e => { setOrte(e.target.value); setFehler(null) }} placeholder={'Bühne 1\nBühne 2\nEingang Nord'} /></Feld>
      <Hinweis>Stehen bei „Notfall draußen“ zum Antippen bereit, auch in einer schon laufenden Behandlungsstelle. Ein anderer Ort lässt sich dort immer eintippen.</Hinweis>
      {s && <EndeWege><button type="button" className={s.archiviert ? undefined : 'aus'} disabled={!!amArchiv} onClick={() => { void archivieren() }}>{s.archiviert ? 'Wieder zur Wahl stellen' : 'Archivieren'}</button></EndeWege>}
    </Seite>
  )
}
