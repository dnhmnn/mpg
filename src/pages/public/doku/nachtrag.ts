// Nachtragen im Sanitätsdienst (Owner, 25.12.2026): Ein abgeschlossenes Protokoll ändern dort mehrere, bis es freigegeben
// ist. Wer speichert, nennt die Fassung, die er geladen hat; war inzwischen jemand schneller, antwortet der Server 409,
// und beide Stände werden hier zusammengeführt, statt dass der letzte gewinnt. Normale Protokolle sind nicht betroffen.

import { nurMitgeschrieben } from '../../../lib/formular/absender'
import { VERWALTUNG } from '../../../lib/sanitaet/vorbelegung'
import type { Werte } from './DokuFeld'
import { zusammenfuehren, type Konflikt } from './zusammenfuehren'

/** Setzt nur der Server; die übrigen Angaben der Verwaltung ändert, wer abgeschlossen hat. */
const VOM_SERVER = VERWALTUNG.filter((k) => !['einsatz_nr', 'unterschrift', 'protokoll_version'].includes(k))

function ohneServer(w: Werte): Werte {
  const aus = { ...w }
  for (const k of VOM_SERVER) delete aus[k]
  return aus
}

/** Den neueren Stand des Servers einarbeiten; was nur er setzt, kommt immer von ihm. */
export function standUebernehmen(basis: Werte, meins: Werte, server: Werte): { werte: Werte; konflikte: Konflikt[] } {
  const r = zusammenfuehren(ohneServer(basis), ohneServer(meins), ohneServer(server))
  const werte = { ...r.werte }
  for (const k of VOM_SERVER) if (k in server) werte[k] = server[k]
  return { werte, konflikte: r.konflikte }
}

/** Ändern hier mehrere? Dann nennt die Maske beim Speichern ihre Fassung. */
export function mehrereSchreiben(p: Werte): boolean {
  const d = p.sanitaetsdienst
  return !!d && typeof d === 'object' && Array.isArray((d as { schreiber?: unknown }).schreiber)
}

/** Von wem ist die letzte Änderung? */
export function zuletztVon(p: Werte): string {
  const l = Array.isArray(p.aenderungen) ? p.aenderungen as { name?: unknown }[] : []
  return String(l[l.length - 1]?.name ?? '').trim()
}

/** Was für diese Person feststeht, mit seinem Text: Wer nur mitgeschrieben hat, ändert Einsatznummer, Besatzung und Name nicht. */
export function festFuer(p: Werte, userId: string): Record<string, string> {
  if (!nurMitgeschrieben(p, userId)) return {}
  const besatzung = ['mannschaft_tf', 'mannschaft_1', 'mannschaft_2', 'mannschaft_3'].map((f) => String(p[f] ?? '').trim()).filter(Boolean)
  return { einsatz_nr: String(p.einsatz_nr ?? ''), unterschrift: String(p.unterschrift ?? ''), besatzung: besatzung.join(', ') }
}
