// Angaben des Protokolls in Worten: für Konflikte („du: 110, gespeichert: 90“) und für das, was nicht mehr ins Protokoll kam.

import { AELRD_FELDER, aelrdFeld } from '../../katalog/aelrd'
import { normOptionen } from '../../katalog/aelrdOptionen'
import { KLEINE_HILFE } from '../../katalog/dienst'
import { medikationText } from '../../lib/medikation'
import type { Werte } from '../public/doku/DokuFeld'
import { zeile, type Massnahme } from '../public/doku/massnahmen'
import { spaltentext, type Verlaufsspalte } from '../public/doku/verlauf'
import { zettelVon } from '../public/doku/zettel'
import type { Konflikt } from '../public/doku/zusammenfuehren'

const EIGENE_NAMEN: Record<string, string> = { massnahmen: 'Maßnahmen im Verlauf', verlauf: 'Verlauf der Messwerte', [KLEINE_HILFE]: 'Kleine Hilfeleistung' }

export function feldName(feld: string): string {
  return EIGENE_NAMEN[feld] ?? aelrdFeld(feld)?.label ?? ''
}

/** Wert eines Felds, wie er auf dem Bogen heißt; leer: „leer“. */
export function wertText(feld: string, w: unknown): string {
  if (w === undefined || w === null || w === '' || w === false || (Array.isArray(w) && w.length === 0)) return 'leer'
  if (w === true) return 'ja'
  if (feld === 'medikation') return medikationText(w).replace(/\n/g, ', ')
  if (feld === 'verlauf' && Array.isArray(w)) return w.map((s) => eintragText('verlauf', s)).join('; ')
  if (feld === 'massnahmen' && Array.isArray(w)) return w.map((s) => eintragText('massnahmen', s)).join('; ')
  const optionen = aelrdFeld(feld)?.optionen ?? normOptionen(feld) ?? []
  const wort = (x: unknown) => optionen.find((o) => o.wert === String(x))?.text ?? (x && typeof x === 'object' ? Object.entries(x).filter(([k, v]) => k !== 'id' && typeof v === 'string' && v).map(([, v]) => v).join(' ') : String(x))
  if (Array.isArray(w)) return w.map(wort).join(', ')
  if (typeof w === 'object') return wort(w)
  const einheit = aelrdFeld(feld)?.einheit
  return einheit && /^[\d.,]+$/.test(String(w)) ? `${wort(w)} ${einheit}` : wort(w)
}

export function eintragText(liste: 'massnahmen' | 'verlauf', e: unknown): string {
  if (!e) return 'gestrichen'
  const o = e as { zeit?: string }
  return liste === 'massnahmen' ? zeile(e as Massnahme) : [o.zeit, spaltentext(e as Verlaufsspalte)].filter(Boolean).join(' · ')
}

export type KonfliktText = { titel: string; meins: string; jetzt: string; zettel: string }

/** Ein Konflikt in Worten: der eigene Wert und der, der gerade im Protokoll steht. */
export function konfliktText(k: Konflikt, werte: Werte): KonfliktText {
  if (k.art === 'eintrag') {
    const liste = Array.isArray(werte[k.liste]) ? werte[k.liste] as { id?: string }[] : []
    return { titel: feldName(k.liste), meins: eintragText(k.liste, k.meins), jetzt: eintragText(k.liste, liste.find((e) => e?.id === k.id) ?? null), zettel: k.liste === 'verlauf' ? 'verlauf' : 'massnahmen' }
  }
  // Zusammengehöriges (GCS, Blutdruck …): nur nennen, was der Bogen auch zeigt
  const felder = k.felder.filter((f) => feldName(f))
  const alle = (w: Werte) => (felder.length <= 1 ? wertText(k.felder[0], w[k.felder[0]]) : felder.map((f) => `${feldName(f)}: ${wertText(f, w[f])}`).join(', '))
  return { titel: felder.length <= 1 ? feldName(k.felder[0]) || k.felder[0] : felder.map(feldName).join(', '), meins: alle(k.meins), jetzt: alle(werte), zettel: zettelVon(k.felder[0])?.id ?? '' }
}

/** Was nicht mehr ins Protokoll kam, zum Weitersagen: Angabe und eigener Wert, in der Reihenfolge des Bogens. */
export function verlorenText(felder: string[], werte: Werte, konflikte: Konflikt[] = []): { name: string; wert: string }[] {
  const reihe = AELRD_FELDER.map((f) => f.id)
  const aus = [...felder].sort((a, b) => reihe.indexOf(a) - reihe.indexOf(b)).flatMap((f) => {
    const eintraege = konflikte.filter((k) => k.art === 'eintrag' && k.liste === f)
    if (eintraege.length > 0) return eintraege.map((k) => ({ name: feldName(f), wert: konfliktText(k, werte).meins }))
    const k = konflikte.find((x) => x.art === 'felder' && x.felder.includes(f))
    return [{ name: feldName(f), wert: wertText(f, k && k.art === 'felder' ? k.meins[f] : werte[f]) }]
  })
  return aus.filter((e) => e.name)
}
