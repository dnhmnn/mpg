// Dienstliste eines Einsatzes (Owner, F1): Nur sie gibt Zugang. Anfragen kann jede aktive Einsatzkraft der
// Organisation; bestätigen und eintragen Führung, Leitung oder wer gerade selbst als Leitung der Stelle im Dienst
// steht. Die Eigenschaft beim Bestätigen wird festgeschrieben (bestaetigt_als); wird diese Leitung später ausgetragen,
// bleiben ihre Bestätigungen gültig. Zur Leitung der Stelle ernennen nur Führung oder Leitung.

import { einzeilig, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { pbZeit, TAG, zeitMs } from '../einsatzdoku/zeit'
import { istDraussen, istLaufend } from './fristen'
import type { Person } from './personen'
import { GRENZEN, LAENGEN, ROLLEN, type BestaetigtAls, type ListenEintrag, type Rolle } from './typen'
import { truppLesen } from './weg'
import { eintragGilt, rolleVon, type FallKurz, type Zugang } from './zugang'

const nein = (grund: string, fehler: string) => ({ ok: false as const, grund, fehler })
type Felder = Partial<Omit<ListenEintrag, 'id'>>

/** Als was diese Person bestätigt; null: darf nicht. `leiten` ohne `verwalten` heißt: Leitung der Stelle im Dienst. */
export function bestaetigtAls(p: Person | null, z: Zugang): BestaetigtAls | null {
  if (!p) return null
  if (p.leitung) return 'admin'
  if (p.fuehrung) return 'fuehrung'
  return z.leiten && z.arbeiten ? 'leitung' : null
}

function abPruefen(roh: unknown, jetzt: number): Setzen<{ wirksam_ab: string }> {
  if (txt(roh).trim() === '') return { ok: true, setzen: { wirksam_ab: pbZeit(jetzt) } }
  const t = zeitMs(roh)
  if (t === null) return nein('wirksam_ab', 'Der Beginn ist nicht lesbar.')
  if (t > jetzt + GRENZEN.DIENSTLISTE_VORAUS_TAGE * TAG) return nein('wirksam_ab', `Höchstens ${GRENZEN.DIENSTLISTE_VORAUS_TAGE} Tage im Voraus.`)
  return { ok: true, setzen: { wirksam_ab: pbZeit(t) } }
}

/** Selbst anfragen. Gibt noch keinen Zugang. */
export function anfragen(p: Person | null, bisher: ListenEintrag | null): Setzen<Felder> {
  if (!p) return nein('konto', 'Dieses Konto kann nicht in die Dienstliste.')
  if (bisher && bisher.status === 'aktiv') return nein('schon', 'Du bist bereits in der Dienstliste eingetragen.')
  if (bisher && bisher.status === 'angefragt') return nein('schon', 'Deine Anfrage wartet bereits auf Bestätigung.')
  if (bisher && bisher.status === 'entzogen') return nein('entzogen', 'Der Zugang wurde entzogen. Eintragen kann dich nur Führung oder Leitung.')
  return { ok: true, setzen: { user_id: p.id, rolle: 'helfer', status: 'angefragt', wirksam_ab: '', bestaetigt_von: '', bestaetigt_als: '', bestaetigt_am: '', ausgetragen_am: '' } }
}

/** Eintragen oder eine Anfrage bestätigen, auch vorab (wirksam_ab). `ziel` ist das geprüfte Konto (personAus). */
export function eintragen(o: {
  body: Record<string, unknown>; ziel: Person | null; zielName: string; bisher: ListenEintrag | null
  person: Person | null; zugang: Zugang; jetzt: number
}): Setzen<Felder> {
  const als = bestaetigtAls(o.person, o.zugang)
  if (!als) return nein('recht', 'Eintragen und bestätigen dürfen Führung, Leitung oder die Leitung der Stelle.')
  if (!o.ziel || o.ziel.organization_id !== o.person.organization_id) return nein('ziel', 'Dieses Konto kann nicht in die Dienstliste.')
  if (o.bisher && o.bisher.status === 'aktiv') return nein('schon', 'Diese Person ist bereits in der Dienstliste eingetragen.')
  if (o.bisher && o.bisher.status === 'entzogen' && als === 'leitung') return nein('entzogen', 'Der Zugang wurde entzogen. Neu eintragen nur durch Führung oder Leitung.')
  const rolle = txt(o.body.rolle) === '' ? 'helfer' : o.body.rolle as Rolle
  if (ROLLEN.indexOf(rolle) < 0) return nein('rolle', 'Bitte Helfer oder Leitung der Stelle wählen.')
  if (rolle === 'leitung' && als === 'leitung') return nein('rolle_recht', 'Die Leitung der Stelle ernennen nur Führung oder Leitung.')
  const ab = abPruefen(o.body.wirksam_ab, o.jetzt)
  if (ab.ok === false) return ab
  return {
    ok: true,
    setzen: {
      user_id: o.ziel.id, name: einzeilig(o.zielName).slice(0, LAENGEN.PERSON_NAME), rolle, status: 'aktiv', wirksam_ab: ab.setzen.wirksam_ab,
      bestaetigt_von: o.person.id, bestaetigt_als: als, bestaetigt_am: pbZeit(o.jetzt), ausgetragen_am: '',
    },
  }
}

export function ablehnen(e: ListenEintrag, p: Person | null, z: Zugang): Setzen<Felder> {
  if (!bestaetigtAls(p, z)) return nein('recht', 'Ablehnen dürfen Führung, Leitung oder die Leitung der Stelle.')
  if (e.status !== 'angefragt') return nein('status', 'Es liegt keine Anfrage vor.')
  return { ok: true, setzen: { status: 'abgelehnt' } }
}

/** Gibt es außer diesem Eintrag noch eine wirksame Leitung der Stelle? */
function andereLeitung(e: ListenEintrag, liste: ListenEintrag[], jetzt: number): boolean {
  return liste.some(x => x.id !== e.id && x.user_id !== e.user_id && eintragGilt(x, jetzt) && rolleVon(x) === 'leitung')
}

/** Zur Leitung der Stelle machen oder zurück zum Helfer. */
export function rolleAendern(o: { eintrag: ListenEintrag; rolle: unknown; liste: ListenEintrag[]; stelleOffen: boolean; person: Person | null; zugang: Zugang; jetzt: number }): Setzen<Felder> {
  const als = bestaetigtAls(o.person, o.zugang)
  if (als !== 'admin' && als !== 'fuehrung') return nein('rolle_recht', 'Die Leitung der Stelle ernennen nur Führung oder Leitung.')
  if (o.eintrag.status !== 'aktiv') return nein('status', 'Diese Person steht nicht in der Dienstliste.')
  const rolle = o.rolle as Rolle
  if (ROLLEN.indexOf(rolle) < 0) return nein('rolle', 'Bitte Helfer oder Leitung der Stelle wählen.')
  if (rolle === rolleVon(o.eintrag)) return nein('schon', 'Keine Änderung gegenüber dem bisherigen Stand.')
  if (rolle === 'helfer' && o.stelleOffen && !andereLeitung(o.eintrag, o.liste, o.jetzt)) return nein('letzte_leitung', 'Zuerst eine andere Leitung der Stelle ernennen.')
  return { ok: true, setzen: { rolle, bestaetigt_von: o.person.id, bestaetigt_als: als, bestaetigt_am: pbZeit(o.jetzt) } }
}

/**
 * Austragen. `normal` (selbst, Leitung der Stelle, Führung, Leitung): der Zugang endet sofort, der Nachlauf für eigene
 * offene Protokolle bleibt; anwesende Patienten müssen vorher übergeben sein, und wer mit einem Trupp draußen ist, bleibt. `entzogen` (nur Führung, Leitung) wirkt
 * immer sofort und beendet auch den Nachlauf; `ohneZustaendig` nennt die Fälle, die danach jemand übernehmen muss.
 */
export function austragen(o: {
  eintrag: ListenEintrag; art: 'normal' | 'entzogen'; liste: ListenEintrag[]; faelle: FallKurz[]; stelleOffen: boolean
  person: Person | null; zugang: Zugang; jetzt: number
}): Setzen<{ eintrag: Felder; ohneZustaendig: string[] }> {
  const { eintrag: e, person: p, jetzt } = o
  if (!p) return nein('konto', 'Dieses Konto hat keinen Zugang.')
  if (e.status !== 'aktiv' && !(o.art === 'entzogen' && (e.status === 'ausgetragen' || e.status === 'angefragt'))) return nein('status', 'Diese Person steht nicht in der Dienstliste.')
  const als = bestaetigtAls(p, o.zugang)
  const zugeordnet = o.faelle.filter(f => f.zustaendig === e.user_id && istLaufend(f))
  if (o.art === 'entzogen') {
    if (als !== 'admin' && als !== 'fuehrung') return nein('recht', 'Den Zugang entziehen nur Führung oder Leitung.')
    return { ok: true, setzen: { eintrag: { status: 'entzogen', ausgetragen_am: e.status === 'ausgetragen' ? e.ausgetragen_am : pbZeit(jetzt) }, ohneZustaendig: zugeordnet.map(f => f.id) } }
  }
  if (e.user_id !== p.id && !als) return nein('recht', 'Andere austragen dürfen Führung, Leitung oder die Leitung der Stelle.')
  if (e.user_id !== p.id && als === 'leitung' && rolleVon(e) === 'leitung') return nein('rolle_recht', 'Eine Leitung der Stelle tragen nur Führung oder Leitung aus.')
  if (zugeordnet.length) return nein('uebergabe', `Zuerst übergeben: ${zugeordnet.map(f => 'Nr. ' + f.nummer).join(', ')}.`)
  const draussen = o.faelle.filter(f => istDraussen(f) && truppLesen(f.trupp).some(p => p.id === e.user_id))
  if (draussen.length) return nein('uebergabe', `Noch im Außeneinsatz: ${draussen.map(f => 'Nr. ' + f.nummer).join(', ')}. Zuerst „Eingetroffen“ eintragen oder den Trupp ändern.`)
  if (o.stelleOffen && rolleVon(e) === 'leitung' && !andereLeitung(e, o.liste, jetzt)) return nein('letzte_leitung', 'Zuerst eine andere Leitung der Stelle ernennen.')
  return { ok: true, setzen: { eintrag: { status: 'ausgetragen', ausgetragen_am: pbZeit(jetzt) }, ohneZustaendig: [] } }
}
