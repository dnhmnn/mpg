// Behandlungsstelle: eröffnen, verlängern, beenden (Plan 1 und 3.4). Der Dienst ist ein Einsatz; an einem Probealarm
// gibt es keine Stelle. Ohne bestätigte Zielzeiten und Intervalle lässt sich keine eröffnen, und das Ende ist Pflicht.

import { einzeilig } from '../einsatzdoku/text'
import { istProbe } from '../einsatzdoku/einsatz'
import type { Setzen } from '../einsatzdoku/typen'
import { MINUTE, pbZeit, STUNDE, TAG, uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import type { SanEinstellungen } from './einstellungen'
import { istAnwesend, istDraussen } from './fristen'
import { darfStandorte, type Person } from './personen'
import { plaetzePruefen } from './plaetze'
import { GRENZEN, LAENGEN, type SanEinsatz, type SanFall, type SanStelle } from './typen'
import type { Zugang } from './zugang'

const nein = (grund: string, fehler: string) => ({ ok: false as const, grund, fehler })

export function stelleEroeffnen(o: {
  body: Record<string, unknown>
  person: Person | null
  einsatz: SanEinsatz | null
  einstellungen: SanEinstellungen
  neueId: () => string
  jetzt: number
}): Setzen<Omit<SanStelle, 'id'>> {
  const { body, person, einsatz, jetzt } = o
  if (!darfStandorte(person)) return nein('recht', 'Eine Behandlungsstelle eröffnen Leitung und Führung („Einsätze verwalten“).')
  if (!einsatz || einsatz.organization_id !== person.organization_id) return nein('einsatz', 'Diesen Einsatz gibt es nicht.')
  if (istProbe(einsatz)) return nein('probe', 'An einem Probealarm gibt es keine Behandlungsstelle.')
  if (einsatz.status !== 'aktiv') return nein('einsatz_beendet', 'Der Einsatz ist bereits abgeschlossen.')
  if (!o.einstellungen.gueltig) return nein('ziele', 'Zuerst muss die ärztliche Leitung die Zielzeiten und Intervalle eintragen und bestätigen.')
  const name = einzeilig(body.name)
  if (!name) return nein('name', 'Bitte der Behandlungsstelle einen Namen geben.')
  if (name.length > LAENGEN.STELLE) return nein('name', `Der Name hat höchstens ${LAENGEN.STELLE} Zeichen.`)
  const von = einzeilig(body.von) === '' ? jetzt : zeitMs(body.von)
  const bis = zeitMs(body.bis)
  if (von === null) return nein('von', 'Der Beginn ist nicht lesbar.')
  if (bis === null) return nein('bis', 'Bitte das geplante Ende des Dienstes angeben.')
  if (bis <= von) return nein('bis', 'Das Ende muss nach dem Beginn liegen.')
  if (bis <= jetzt) return nein('bis', 'Das Ende liegt in der Vergangenheit.')
  if (bis > von + GRENZEN.STELLE_MAX_TAGE * TAG) return nein('bis', `Eine Behandlungsstelle läuft höchstens ${GRENZEN.STELLE_MAX_TAGE} Tage.`)
  const p = plaetzePruefen(body.plaetze, o.neueId)
  if (p.ok === false) return p
  return { ok: true, setzen: { organization_id: einsatz.organization_id, einsatz_id: einsatz.id, name, status: 'offen', von: pbZeit(von), bis: pbZeit(bis), beendet_am: '', plaetze: p.setzen } }
}

/**
 * Neues Ende. Die Leitung der Stelle verlängert je Schritt höchstens 4 h ab dem bisherigen Ende (ist es vorbei, ab
 * jetzt) und höchstens bis 24 h nach Beginn; Führung und Leitung bis 7 Tage nach Beginn. Früher enden geht immer,
 * aber nie in der Vergangenheit.
 */
export function endeAendern(s: SanStelle, neu: unknown, z: Zugang, jetzt: number): Setzen<{ bis: string }> {
  if (!z.leiten) return nein('recht', 'Das Ende ändert die Leitung der Stelle, die Führung oder die Leitung.')
  if (s.status !== 'offen') return nein('beendet', 'Diese Behandlungsstelle ist bereits beendet.')
  const von = zeitMs(s.von), alt = zeitMs(s.bis), t = zeitMs(neu)
  if (t === null) return nein('bis', 'Bitte das geplante Ende des Dienstes angeben.')
  if (von === null || alt === null) return nein('zeit', 'Beginn oder Ende der Stelle sind nicht lesbar.')
  if (t <= jetzt || t <= von) return nein('bis', 'Das neue Ende muss in der Zukunft liegen.')
  if (t > von + GRENZEN.STELLE_MAX_TAGE * TAG) return nein('bis_grenze', `Eine Behandlungsstelle läuft höchstens ${GRENZEN.STELLE_MAX_TAGE} Tage.`)
  if (!z.verwalten && t > alt) {
    if (t > von + GRENZEN.VERLAENGERN_MAX_H * STUNDE) return nein('bis_grenze', `Über ${GRENZEN.VERLAENGERN_MAX_H} Stunden ab Beginn verlängern nur Führung oder Leitung.`)
    if (t > Math.max(alt, jetzt) + GRENZEN.VERLAENGERN_SCHRITT_H * STUNDE) return nein('bis_schritt', `Je Schritt höchstens ${GRENZEN.VERLAENGERN_SCHRITT_H} Stunden.`)
  }
  return { ok: true, setzen: { bis: pbZeit(t) } }
}

/** Beenden erst, wenn niemand mehr da ist. Offene Protokolle bleiben im Nachlauf. */
export function stelleBeenden(s: SanStelle, faelle: Partial<SanFall>[], z: Zugang, jetzt: number): Setzen<{ status: 'beendet'; beendet_am: string }> {
  if (!z.leiten) return nein('recht', 'Beenden dürfen die Leitung der Stelle, die Führung oder die Leitung.')
  if (s.status !== 'offen') return nein('beendet', 'Diese Behandlungsstelle ist bereits beendet.')
  const da = faelle.filter(f => f.stelle_id === s.id && istAnwesend(f)).length, weg = faelle.filter(f => f.stelle_id === s.id && istDraussen(f)).length
  if (!da && weg) return nein('anwesend', `${weg === 1 ? 'Ein Außeneinsatz ist' : weg + ' Außeneinsätze sind'} noch nicht beendet. Zuerst „Eingetroffen“ oder den Verbleib eintragen.`)
  if (da) return nein('anwesend', `${da === 1 ? 'Ein Patient ist' : da + ' Patienten sind'} noch anwesend. Zuerst den Verbleib eintragen.`)
  return { ok: true, setzen: { status: 'beendet', beendet_am: pbZeit(jetzt) } }
}

/** Ruhiger Hinweis zum Ende: ab 30 min vorher und danach. Leer: nichts anzuzeigen. */
export function endeHinweis(s: SanStelle, faelle: Partial<SanFall>[], jetzt: number): string {
  const bis = zeitMs(s.bis)
  if (s.status !== 'offen' || bis === null || jetzt < bis - GRENZEN.HINWEIS_ENDE_MIN * MINUTE) return ''
  if (jetzt < bis) return `Dienst endet um ${uhrzeitBerlin(bis)}, verlängern?`
  const da = faelle.filter(f => f.stelle_id === s.id && istAnwesend(f)).length, weg = faelle.filter(f => f.stelle_id === s.id && istDraussen(f)).length
  if (weg) return `Dienst überzogen: ${[da ? `${da === 1 ? '1 Patient' : da + ' Patienten'} anwesend` : '', `${weg} im Außeneinsatz`].filter(Boolean).join(', ')}. Verlängern oder Verbleib eintragen.`
  if (!da) return `Dienst endete um ${uhrzeitBerlin(bis)}. Verlängern oder beenden.`
  return `Dienst überzogen: ${da === 1 ? '1 Patient' : da + ' Patienten'} anwesend. Verlängern oder Verbleib eintragen.`
}
