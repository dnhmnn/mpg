// Verbleib beim Beenden. Die Werte „verstorben“, „an Sorgeberechtigte“, „an die Polizei“ und „abgelehnt“ sind
// beschlossen (F5); den genauen Wortlaut stimmt der Owner noch mit der ärztlichen Leitung ab.

import { einzeilig, mehrzeilig } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { LAENGEN, type SanFall } from './typen'

export interface VerbleibInfo {
  id: string
  name: string
  /** Frage nach der Person oder Stelle: immer, nur bei Minderjährigen, freiwillig */
  anWen: 'pflicht' | 'minderjaehrig' | 'frei'
  frage: string
  /** Freitext nötig (Aufklärung, Umstände) */
  text: boolean
}

export const VERBLEIB: VerbleibInfo[] = [
  { id: 'entlassen', name: 'Entlassen', anWen: 'minderjaehrig', frage: 'Übergeben an', text: false },
  { id: 'rettungsdienst', name: 'An den Rettungsdienst übergeben', anWen: 'frei', frage: 'Fahrzeug, Ziel', text: false },
  { id: 'arzt', name: 'Selbstständig zum Arzt oder ins Krankenhaus', anWen: 'minderjaehrig', frage: 'Begleitperson', text: false },
  { id: 'andere_stelle', name: 'An eine andere Behandlungsstelle', anWen: 'pflicht', frage: 'Name der Behandlungsstelle', text: false },
  { id: 'sorgeberechtigte', name: 'An Sorgeberechtigte übergeben', anWen: 'pflicht', frage: 'Übergeben an', text: false },
  { id: 'polizei', name: 'An die Polizei übergeben', anWen: 'frei', frage: 'Dienststelle, Fahrzeug', text: false },
  { id: 'abgelehnt', name: 'Behandlung oder Transport abgelehnt', anWen: 'minderjaehrig', frage: 'Entscheidung durch', text: true },
  { id: 'gegangen', name: 'Behandlungsstelle ohne Abmeldung verlassen', anWen: 'frei', frage: '', text: false },
  { id: 'verstorben', name: 'Verstorben', anWen: 'frei', frage: '', text: true },
  { id: 'sonstiges', name: 'Sonstiges', anWen: 'frei', frage: '', text: true },
]

export function verbleibInfo(id: unknown): VerbleibInfo | null {
  return VERBLEIB.find(v => v.id === id) || null
}

/** Unter 18 nach dem angegebenen Alter; unbekannt → null (die Seite fragt dann nach, erzwingt aber nichts). */
export function minderjaehrig(f: Partial<SanFall>): boolean | null {
  const t = einzeilig(f.alter_wert)
  if (!/^[0-9]{1,3}$/.test(t)) return null
  return f.alter_einheit === 'monate' ? true : Number(t) < 18
}

/** Muss „an wen?“ beantwortet werden? */
export function anWenPflicht(v: VerbleibInfo, f: Partial<SanFall>): boolean {
  return v.anWen === 'pflicht' || (v.anWen === 'minderjaehrig' && minderjaehrig(f) === true)
}

export function verbleibPruefen(body: Record<string, unknown>, f: Partial<SanFall>): Setzen<{ verbleib: string; verbleib_an: string; verbleib_text: string }> {
  const v = verbleibInfo(body.verbleib)
  if (!v) return { ok: false, grund: 'verbleib', fehler: 'Bitte den Verbleib wählen.' }
  const an = einzeilig(body.verbleib_an), text = mehrzeilig(body.verbleib_text)
  if (an.length > LAENGEN.AN_WEN) return { ok: false, grund: 'verbleib_an', fehler: `Höchstens ${LAENGEN.AN_WEN} Zeichen bei „${v.frage || 'Übergeben an'}“.` }
  if (text.length > LAENGEN.NOTIZ) return { ok: false, grund: 'verbleib_text', fehler: `Die Bemerkung hat höchstens ${LAENGEN.NOTIZ} Zeichen.` }
  if (!an && anWenPflicht(v, f)) return { ok: false, grund: 'verbleib_an', fehler: v.anWen === 'pflicht' ? `${v.name}: ${v.frage}` : `Unter 18 Jahren: ${v.frage}` }
  if (!text && v.text) {
    return { ok: false, grund: 'verbleib_text', fehler: v.id === 'abgelehnt' ? 'Bitte die Aufklärung und die abgelehnten Maßnahmen dokumentieren.' : 'Bitte kurz beschreiben.' }
  }
  return { ok: true, setzen: { verbleib: v.id, verbleib_an: an, verbleib_text: text } }
}
