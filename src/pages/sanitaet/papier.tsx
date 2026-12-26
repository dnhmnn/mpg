// Papier und Nachtragen (P8): leere Vorlagen zum Ausdrucken, am besten vor dem Dienst, und der Weg, ausgefüllte Bögen mit
// den Uhrzeiten von damals zu übertragen.
import { druckFensterOeffnen } from '../../lib/cirsDruck'
import { Hinweis, Icon, Seite } from '../benutzer/bausteine'
import { AbKopf, Buendel, BuendelZeile, PlusWeg, ZeilenIcon } from '../einsaetze/tiefe'
import { aufnahmebogenHtml, uebersichtslisteHtml, type PapierKopf } from './druck'
import { dienstTitel } from './einrichten'
import { useTafel } from './netz'
import { Laedt, Stoerung, Sym, type SdProps } from './teile'

export function PapierSeite(p: SdProps & { stelleId: string }) {
  return p.stelleId ? <MitStelle {...p} /> : <Vorlagen {...p} kopf={{ organisation: p.orgName, stelle: '', dienst: '' }} />
}

function MitStelle(p: SdProps & { stelleId: string }) {
  const { d, fehler, laden } = useTafel(p.stelleId, p.g)
  if (!d) return <Seite titel="Papier und Nachtragen" unter={p.orgName} zurueck={p.zurueck}>{fehler ? <Stoerung f={fehler} nochmal={() => { void laden() }} /> : <Laedt />}</Seite>
  return <Vorlagen {...p} kopf={{ organisation: p.orgName, stelle: d.stelle.name, dienst: dienstTitel(d.einsatz) }} nachtragen={d.zugang.arbeiten && d.stelle.offen} />
}

function Vorlagen({ orgName, zurueck, melden, oeffne, stelleId, kopf, nachtragen }: SdProps & { stelleId: string; kopf: PapierKopf; nachtragen?: boolean }) {
  const drucken = (html: string) => { if (!druckFensterOeffnen(html)) melden('Das Fenster zum Drucken wurde blockiert. Bitte Pop-ups für Responda erlauben.', true) }
  return (
    <Seite titel="Papier und Nachtragen" unter={kopf.stelle || orgName} zurueck={zurueck}>
      {nachtragen && <>
        <PlusWeg sym={<Icon n="personplus" />} text="Vom Papier übertragen" onClick={() => oeffne('nachtrag', { s: stelleId })} />
        <Hinweis>Ein Bogen nach dem anderen, mit den Uhrzeiten vom Papier. Das geht 24 Stunden lang.</Hinweis>
      </>}
      <AbKopf titel="Leere Vorlagen" />
      <Buendel className="umbruch">
        <BuendelZeile vorn={<ZeilenIcon><Sym n="protokoll" /></ZeilenIcon>} titel="Aufnahmebogen" unter="Ein Patient, eine Seite" wert="Drucken" onClick={() => drucken(aufnahmebogenHtml(kopf))} />
        <BuendelZeile vorn={<ZeilenIcon><Sym n="liste" /></ZeilenIcon>} titel="Übersichtsliste" unter="Statt der Tafel, 15 Patienten je Seite" wert="Drucken" onClick={() => drucken(uebersichtslisteHtml(kopf))} />
      </Buendel>
      <Hinweis>Am besten vor dem Dienst ausdrucken und in die Behandlungsstelle legen: Fällt nicht nur das Netz aus, sondern auch das Gerät, geht es auf Papier weiter.</Hinweis>
    </Seite>
  )
}
