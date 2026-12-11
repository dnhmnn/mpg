// Fahrtenbuch eines Fahrzeugs je Jahr (deutsche Zeit): nur wirksame Fahrten (Korrekturen ersetzen, aufgehobene fehlen),
// Summen je Art (fahrtenJahr), CSV und Druck. Das Jahr wird beim Öffnen samt Korrekturen nachgeladen.
// Automatische Entwürfe (Kilometer fehlen) und Fahrten von Probealarmen stehen in der Liste, zählen aber in keiner
// Summe, keiner CSV und keinem Druck (Owner 10.12.2026).
import { useEffect, useState } from 'react'
import { druckFensterOeffnen } from '../../lib/cirsDruck'
import { herunterladen } from '../../lib/csv'
import { fahrtenJahr } from '../../lib/einsatzdoku/kilometer'
import { tausender } from '../../lib/einsatzdoku/text'
import { FAHRT_ARTEN } from '../../lib/einsatzdoku/typen'
import { berlinTeile, datumBerlin } from '../../lib/einsatzdoku/zeit'
import { Abschnitt, Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { fahrtenbuchHtml } from './druck'
import { dateiName, fahrtenbuchCsv, fahrtenbuchZeilen, istEntwurf, istProbeFahrt, literText, minutenText, stundenText } from './rechnung'
import { FahrtZeile, NichtEingerichtet, Sym, type FzProps } from './teile'

export function Fahrtenbuch(p: FzProps & { fz: string; jahr: number }) {
  const { d, orgName, oeffne, ersetze, zurueck, fz: fzId, jahr } = p
  const [stand, setStand] = useState<'laedt' | 'ok' | 'fehler'>('laedt')
  const jahrLaden = d.jahrLaden
  useEffect(() => {
    let aus = false
    setStand('laedt')
    void jahrLaden(fzId, jahr).then(ok => { if (!aus) setStand(ok ? 'ok' : 'fehler') })
    return () => { aus = true }
  }, [fzId, jahr, jahrLaden])
  const fz = d.fahrzeugVon(fzId)
  const heute = berlinTeile(Date.now()).jahr
  const jahrWahl = (
    <div className="fz-jahr" role="group" aria-label="Jahr">
      <button type="button" aria-label="Jahr davor" disabled={jahr <= heute - 10} onClick={() => ersetze('fahrtenbuch', { fz: fzId, jahr: String(jahr - 1) })}><Icon n="zurueck" /></button>
      <b>{jahr}</b>
      <button type="button" aria-label="Jahr danach" disabled={jahr >= heute} onClick={() => ersetze('fahrtenbuch', { fz: fzId, jahr: String(jahr + 1) })}><Icon n="weiter" /></button>
    </div>
  )
  if (!fz) {
    return (
      <Seite titel="Fahrtenbuch" unter={orgName} zurueck={zurueck}>
        {d.fahrzeugeStand === 'fehlt' ? <NichtEingerichtet was="Das Fahrtenbuch" oben /> : <Hinweis oben>{d.fahrzeugeStand === 'laedt' ? 'Wird geladen …' : 'Dieses Fahrzeug gibt es nicht.'}</Hinweis>}
      </Seite>
    )
  }
  const j = fahrtenJahr(d.wirksame.filter(f => !istEntwurf(f) && !istProbeFahrt(f)), jahr, fz.id)
  // In der Liste auch Entwürfe und Proben (markiert); gezählt wird ohne sie
  const liste = fahrtenJahr(d.wirksame, jahr, fz.id).fahrten.slice().reverse()
  const ohneSumme = liste.length - j.fahrten.length
  const g = j.gesamt
  const summen = [
    { titel: 'Fahrten', wert: String(g.anzahl) },
    ...(fz.ohne_km ? [] : [{ titel: 'Kilometer', wert: `${tausender(g.km)} km` }]),
    { titel: 'Fahrzeit', wert: stundenText(g.minuten) },
    ...(fz.pumpe ? [{ titel: 'Pumpe', wert: stundenText(g.pumpeMinuten) }] : []),
    { titel: 'Getankt', wert: literText(g.liter) },
    ...(g.adblue > 0 ? [{ titel: 'AdBlue', wert: literText(g.adblue) }] : []),
  ]
  const arten = FAHRT_ARTEN.filter(a => j.jeArt[a.id])

  function csv() {
    if (!fz) return
    herunterladen(dateiName(fz.name, jahr), fahrtenbuchCsv(j.fahrten), 'text/csv;charset=utf-8')
  }
  function drucken() {
    if (!fz) return
    const ok = druckFensterOeffnen(fahrtenbuchHtml({
      organisation: orgName, fahrzeug: fz.name, unter: [fz.funkrufname, fz.kennzeichen].filter(Boolean).join(' · '), jahr,
      zeilen: fahrtenbuchZeilen(j.fahrten), summen, erstellt: datumBerlin(Date.now()),
    }))
    if (!ok) d.melden('Das Fenster zum Drucken wurde blockiert. Bitte Pop-ups für Responda erlauben.', true)
  }

  return (
    <Seite titel="Fahrtenbuch" unter={[fz.name, fz.funkrufname].filter(Boolean).join(' · ')} zurueck={zurueck} reiter={jahrWahl}>
      {d.fahrtenStand === 'fehlt' ? <NichtEingerichtet was="Das Fahrtenbuch" oben /> : <>
        <div className="fz-summen">
          {summen.map(s => <div key={s.titel} className="fz-summe"><small>{s.titel}</small><b>{stand === 'laedt' && !g.anzahl ? '–' : s.wert}</b></div>)}
        </div>
        {arten.length > 0 && <>
          <Abschnitt titel="Je Art" />
          <div className="bv-flaeche">
            {arten.map(a => {
              const s = j.jeArt[a.id]
              return (
                <div key={a.id} className="bv-z">
                  <span className="bv-tx"><b>{a.name}</b><small>{[s.anzahl === 1 ? '1 Fahrt' : `${s.anzahl} Fahrten`, fz.ohne_km ? '' : `${tausender(s.km)} km`, minutenText(s.minuten)].filter(Boolean).join(' · ')}</small></span>
                </div>
              )
            })}
          </div>
        </>}
        <div className="fz-knoepfe" style={{ marginTop: 14 }}>
          <button type="button" className="fz-neben" disabled={!j.fahrten.length} onClick={csv}><Sym n="datei" />CSV</button>
          <button type="button" className="fz-neben" onClick={drucken}><Sym n="druck" />Drucken</button>
        </div>
        <Abschnitt titel={`Fahrten ${jahr}`} rechts={liste.length || undefined} />
        <div className="bv-flaeche">
          {!liste.length ? <div className="fz-leer">{stand === 'laedt' ? 'Wird geladen …' : stand === 'fehler' ? 'Konnte nicht geladen werden.' : 'In diesem Jahr ist keine Fahrt eingetragen.'}</div>
            : liste.map(f => <FahrtZeile key={f.id} f={f as Parameters<typeof FahrtZeile>[0]['f']} fz={fz} onClick={() => oeffne('fahrt', { id: f.id || '' })} />)}
        </div>
        {stand === 'fehler' && liste.length > 0 && <Hinweis>Keine Verbindung: Es steht der zuletzt geladene Stand da.</Hinweis>}
        <Hinweis>Korrigierte Fahrten stehen mit ihren geltenden Angaben da, aufgehobene fehlen. Zählerstände stehen in der Liste, zählen aber in keiner Summe.{ohneSumme > 0 ? ' Automatische Einträge ohne Kilometer und Fahrten von Probealarmen zählen ebenfalls nicht.' : ''}</Hinweis>
      </>}
    </Seite>
  )
}
