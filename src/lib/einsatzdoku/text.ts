// Kleine Helfer für Eingaben: Text säubern, Zahlen und Haken lesen, Namen vergleichen.
// Zwilling in pb_hooks/einsatzdoku-regeln.js (gleiche Namen, gleiche Ergebnisse). Regeln für Muster,
// damit sie in der JSVM von PocketBase gleich wirken: kein \s, kein \p{…}, kein /u, kein Lookbehind.

import { LAENGEN } from './typen'

/** Leerraum wie \s in JavaScript, als ausdrückliche Zeichenklasse. */
export const LEERRAUM = /[ \t\n\r\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g

/** Wert als Text: Text bleibt, Zahl und Haken werden Text, alles andere (Objekt, Liste, null) ist leer. */
export function txt(x: unknown): string {
  if (typeof x === 'string') return x
  if (typeof x === 'number') return Number.isFinite(x) ? String(x) : ''
  if (typeof x === 'boolean') return String(x)
  return ''
}

/** Eine Zeile: Leerraum zusammengezogen, Rand weg. */
export function einzeilig(x: unknown): string {
  return txt(x).replace(LEERRAUM, ' ').trim()
}

/** Mehrzeiliger Text: Zeilenenden vereinheitlicht, Rand weg. */
export function mehrzeilig(x: unknown): string {
  return txt(x).replace(/\r\n?/g, '\n').trim()
}

/**
 * Zahl aus einer Eingabe. Leer, null und nicht gesendet sind 0 (wie ein leeres Zahlenfeld in
 * PocketBase); „12,5“ ist 12.5; nicht lesbar → NaN.
 */
export function zahl(x: unknown): number {
  if (typeof x === 'number') return x
  if (x === null || x === undefined || x === false) return 0
  if (x === true) return NaN
  const s = txt(x).replace(LEERRAUM, '')
  if (s === '') return 0
  if (!/^[+-]?[0-9]+([.,][0-9]+)?$/.test(s)) return NaN
  return Number(s.replace(',', '.'))
}

/** Haken: true oder der Text „true“ (Formulardaten). */
export function wahr(x: unknown): boolean {
  return x === true || x === 'true'
}

/** Vergleichsschlüssel für Namen: klein, ohne Leerraum, Binde- und Schrägstriche („HLF 20“ = „hlf-20“). */
export function namensSchluessel(x: unknown): string {
  return txt(x).toLowerCase().replace(/[ \t\n\r\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF\-–—_/.]+/g, '')
}

/** Einsatznummer zum Anzeigen: Rand weg, Leerraum zusammengezogen, höchstens 60 Zeichen. */
export function nummerSauber(roh: unknown): string {
  return einzeilig(roh).slice(0, LAENGEN.NUMMER).trim()
}

/** Kennzeichen: Großbuchstaben, nur Buchstaben, Ziffern, Bindestrich und einfache Leerzeichen („m-ab  12“ → „M-AB 12“). */
export function kennzeichenSauber(roh: unknown): string {
  return txt(roh).toUpperCase().replace(/[^A-Z0-9ÄÖÜ\- ]+/g, ' ').replace(/ +/g, ' ').trim()
}

/** Gültige Kennung eines Datensatzes (oder leer, wenn leer erlaubt ist). */
export function kennungOk(x: unknown, leerErlaubt = false): boolean {
  const s = txt(x)
  return (leerErlaubt && s === '') || /^[a-z0-9]{15}$/.test(s)
}

/** Hat das Objekt dieses Feld gesendet (nicht undefined)? */
export function hat(o: unknown, feld: string): boolean {
  return !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, feld) && (o as Record<string, unknown>)[feld] !== undefined
}

/** Ganze Zahl mit Tausenderpunkten: 12500 → „12.500“ (der Server kennt kein Intl). */
export function tausender(n: number): string {
  const neg = n < 0
  let s = String(Math.floor(Math.abs(n)))
  let aus = ''
  while (s.length > 3) {
    aus = '.' + s.slice(-3) + aus
    s = s.slice(0, -3)
  }
  return (neg ? '-' : '') + s + aus
}
