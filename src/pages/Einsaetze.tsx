// Einsätze (/einsaetze) im Dunkelrot-Design, Owner 22.11.2026, mit der Einsatzdokumentation (Owner 05.12.2026).
// - Führung (Leitung, „Einsätze verwalten“ = Recht einsaetze auch befristet, Supervisor): alle Einsätze, „Alarm
//   einfügen“, Neuer Einsatz (Alarm und Ende), je Einsatz die Reiter Überblick, Anwesenheit, Fahrzeuge und Bericht
//   (volle Adresse nur dort, Karte nur auf Tippen), Einsatzzeiten prüfen, Stunden-Übersicht mit CSV und Bescheinigung.
// - Einsatzkraft (Grundrecht dashboard): eigene Einsätze aus der Route des Servers, „Ich war dabei“ mit Fahrzeug,
//   Funktion und Zeiten, eigene Stunden. Keine Adresse, kein Bericht, keine fremden Einträge.
// - Responda alarmiert nicht, und nichts hier sperrt ein Fahrzeug.
// - Owner 10.12.2026: Einstellungen der Organisation (Leitung, Supervisor: wer trägt ein, Standortprüfung, FE2),
//   „Besatzung eintragen“ im Gruppenführer-Modus, Fahrzeuge am Einsatz mit Funkrufnamen, Herkunft FE2 und Probe.
// Seiten in der Adresse: ?seite=einsatz&id=…(&teil=anwesenheit|fahrzeuge|bericht), neu, bearbeiten&id, alarm,
// bericht&id, anwesenheit&id (Eintrag prüfen), dabei&id(&eintrag|&fuer=1&person&protokoll=1), besatzung&id, meine,
// stunden&jahr, uebersicht&jahr(&person), einstellungen, zeiten&id (Sanitätsdienst: Zeiten gegen die Dienstliste, sanitaet.tsx). Rechnung in src/lib/einsatzdoku/ und
// src/pages/einsaetze/rechnung.ts, Stile EZ_CSS.
// Entwurf A mit Tiefe (Owner, 11.12.2026: „A sehr deutlich“): Aufmacher, Reihen mit Karten, Tiefe Ton in Ton; nur unter
// der Klasse .eza an diesem Rahmen (display: contents), Stile EZA_CSS, Bausteine einsaetze/tiefe.tsx, Rechnung einsaetze/start.ts
// (Startseiten) und einsaetze/ansicht.ts (Einsatz mit Reitern und Unterseiten: Kopfzeile, Stärke, Fahrzeuge, Personen).
import React, { useLayoutEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useStatusleiste } from '../hooks/useStatusleiste'
import { rechteVon } from '../lib/einsatzdoku/rechte'
import { berlinTeile } from '../lib/einsatzdoku/zeit'
import { Hinweis, Seite, Toast } from './benutzer/bausteine'
import { BV_CSS } from './benutzer/stil'
import { EZ_CSS, EZA_CSS } from './einsaetze/stil'
import { useEinsatzDaten } from './einsaetze/daten'
import { AlarmSeite, Formular, Liste } from './einsaetze/fuehrung'
import { Detail, TEILE, type Teil } from './einsaetze/detail'
import { DabeiSeite, PruefSeite } from './einsaetze/anwesenheit'
import { BerichtSeite } from './einsaetze/bericht'
import { KraftEinsatz, KraftStart, Stunden } from './einsaetze/kraft'
import { Uebersicht } from './einsaetze/uebersicht'
import { BesatzungSeite } from './einsaetze/besatzung'
import { EinstellungenSeite } from './einsaetze/einstellungen'
import { EZ_SAN_CSS, ZeitenSeite } from './einsaetze/sanitaet'
import type { EzProps } from './einsaetze/teile'
import Zwischenschirm from '../components/Zwischenschirm'

const STIL = BV_CSS + EZ_CSS + EZA_CSS + EZ_SAN_CSS
const scrollOben = () => { window.scrollTo(0, 0); document.body.scrollTop = 0; document.documentElement.scrollTop = 0 }

function jahrAus(roh: string | null): number {
  const heute = berlinTeile(Date.now()).jahr
  const j = Number(roh)
  return Number.isInteger(j) && j >= heute - 10 && j <= heute ? j : heute
}

export default function Einsaetze() {
  const { user, loading: authLoading } = useAuth()
  useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })
  const navigate = useNavigate()
  const ort = useLocation()
  const [adr] = useSearchParams()
  const seite = adr.get('seite') || ''
  const id = adr.get('id') || ''
  const teilRoh = adr.get('teil') || ''
  const r = rechteVon(user)
  const d = useEinsatzDaten(user, r)
  useLayoutEffect(() => { scrollOben() }, [seite, id, adr.get('person'), adr.get('jahr')])

  function oeffne(s: string, p: Record<string, string> = {}) {
    navigate({ search: `?${new URLSearchParams({ seite: s, ...p })}` }, { state: { ezUnter: true } })
  }
  function ersetze(s: string, p: Record<string, string> = {}) {
    navigate({ search: s ? `?${new URLSearchParams({ seite: s, ...p })}` : '' }, { replace: true, state: ort.state })
  }
  function zurueck() {
    if ((ort.state as { ezUnter?: boolean } | null)?.ezUnter) navigate(-1)
    else navigate({ search: '' }, { replace: true })
  }

  const orgName = user?.organization_name || 'Responda'
  if (authLoading) return <><style>{STIL}</style><Zwischenschirm /></>
  if (!r.fuehrung && !r.zugang) {
    return (
      <><style>{STIL}</style>
        <div className="eza">
          <Seite titel="Einsätze" unter={orgName} zurueck={() => navigate('/hub')} zurueckLabel="Zurück zur Übersicht">
            <Hinweis oben>Für die Einsätze fehlt dir der Zugang. Die Leitung kann ihn in der Benutzerverwaltung geben.</Hinweis>
          </Seite>
        </div>
      </>
    )
  }

  const p: EzProps = { d, user, r, orgName, oeffne, ersetze, zurueck, zurHub: () => navigate('/hub'), 
    // In den Sanitätsdienst: „Zurück“ führt von dort wieder hierher
    geheZu: (pfad) => navigate(pfad, pfad.startsWith('/sanitaetsdienst') ? { state: { sdUnter: true } } : undefined) }
  const dabei = {
    einsatzId: id, eintragId: adr.get('eintrag') || '', fuer: adr.get('fuer') === '1', person: adr.get('person') || '',
    protokoll: adr.get('protokoll') === '1', funktion: adr.get('funktion') || '', atemschutz: adr.get('as') === '1',
  }
  const einsatz = r.fuehrung ? d.einsaetze.find((e) => e.id === id) || null : null
  const nichtDa = (t: string) => <Seite titel={t} unter={orgName} zurueck={zurueck}><Hinweis oben>{d.einsaetzeLaedt ? 'Wird geladen …' : 'Diesen Einsatz gibt es nicht mehr.'}</Hinweis></Seite>

  let inhalt: React.ReactNode
  if (r.fuehrung) {
    switch (seite) {
      case 'alarm': inhalt = <AlarmSeite {...p} />; break
      case 'neu': inhalt = <Formular key="neu" {...p} einsatz={null} gespeichert={(neu) => { if (neu) ersetze('einsatz', { id: neu }); else zurueck() }} />; break
      case 'bearbeiten':
        // Erst bearbeiten, wenn der Einsatz da ist: leere Felder würden beim Speichern die Nummer löschen (Durchsicht 22.11.2026)
        inhalt = einsatz ? <Formular key={einsatz.id} {...p} einsatz={einsatz} gespeichert={() => zurueck()} /> : nichtDa('Einsatz bearbeiten')
        break
      case 'einsatz': {
        const teil: Teil = TEILE.some(t => t.id === teilRoh) ? teilRoh as Teil : 'ueberblick'
        inhalt = einsatz
          ? <Detail {...p} einsatz={einsatz} teil={teil} geloescht={() => { d.setEinsaetze((l) => l.filter((x) => x.id !== einsatz.id)); zurueck(); d.melden('Einsatz gelöscht. Protokolle und Produktausgaben bleiben erhalten.') }} />
          : nichtDa('Einsatz')
        break
      }
      case 'bericht': inhalt = <BerichtSeite key={id} {...p} einsatz={einsatz} einsatzId={id} />; break
      case 'anwesenheit': inhalt = <PruefSeite key={id} {...p} eintragId={id} />; break
      case 'dabei': inhalt = <DabeiSeite {...p} a={dabei} />; break
      case 'zeiten': inhalt = einsatz ? <ZeitenSeite key={einsatz.id} {...p} einsatz={einsatz} /> : nichtDa('Einsatzzeiten'); break
      case 'besatzung': inhalt = <BesatzungSeite key={id} {...p} einsatzId={id} />; break
      case 'einstellungen': inhalt = <EinstellungenSeite {...p} />; break
      case 'meine': inhalt = <KraftStart {...p} eigeneSicht />; break
      case 'stunden': inhalt = <Stunden {...p} jahr={jahrAus(adr.get('jahr'))} />; break
      case 'uebersicht': inhalt = <Uebersicht {...p} jahr={jahrAus(adr.get('jahr'))} person={adr.get('person') || ''} />; break
      default: inhalt = <Liste {...p} />
    }
  } else {
    switch (seite) {
      case 'dabei': inhalt = <DabeiSeite {...p} a={dabei} />; break
      case 'besatzung': inhalt = <BesatzungSeite key={id} {...p} einsatzId={id} />; break
      case 'einsatz': inhalt = <KraftEinsatz {...p} id={id} />; break
      case 'stunden': inhalt = <Stunden {...p} jahr={jahrAus(adr.get('jahr'))} />; break
      default: inhalt = <KraftStart {...p} />
    }
  }

  const mitLeiste = ['neu', 'bearbeiten', 'alarm', 'bericht', 'anwesenheit', 'dabei', 'besatzung', 'einstellungen'].includes(seite)
  return (
    <>
      <style>{STIL}</style>
      <div className="eza">{inhalt}</div>
      {d.meldung && <Toast text={d.meldung.text} fehler={d.meldung.fehler} hoch={mitLeiste} onClose={() => d.setMeldung(null)} />}
    </>
  )
}
