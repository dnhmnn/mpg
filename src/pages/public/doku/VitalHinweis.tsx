// Farbe und Wort an einem Messwert: überall gleich, im Formular, im Verlauf und im alten Formular.
//
// Gelb und Rot stehen nie ohne Wort (Zusage an den Owner, 17.12.2026); was als Grenze gilt und warum, steht in
// src/lib/vitalAmpel.ts. Hier wird nur gezeichnet.

import {
  SCHOCK_HINWEIS, ampelSatz, istKind, messwertVon, pruefhinweis, vitalAmpel, zahlLesen, type Alter, type Stufe,
} from '../../../lib/vitalAmpel'

type Farbe = { rand: string; grund: string; schrift: string }

export const AMPEL_FARBE: Record<Stufe, Farbe> = {
  gruen: { rand: '#86efac', grund: 'var(--lbf-ok-grund)', schrift: 'var(--lbf-ok-text)' },
  gelb: { rand: '#fde047', grund: 'var(--lbf-warn-grund)', schrift: 'var(--lbf-warn-text)' },
  rot: { rand: '#fca5a5', grund: 'var(--lbf-fehler-grund)', schrift: 'var(--lbf-fehler-text)' },
}

/** Farbe des Eingabefelds, null ohne Farbe. */
export function feldFarbe(feldId: string, wert: unknown, alter: Alter | null, partner?: unknown): Farbe | null {
  const { stufe } = vitalAmpel(feldId, wert, alter, partner)
  return stufe ? AMPEL_FARBE[stufe] : null
}

/**
 * Das Wort unter einem Messwert, dahinter Hinweise zur Eingabe. Die Zeile hält ihren Platz, damit beim Tippen nichts
 * springt. Bei anderen Feldern steht nichts.
 */
export function VitalWort({ feldId, wert, alter, partner, unterO2 }: {
  feldId: string; wert: unknown; alter: Alter | null; partner?: unknown
  /** SpO₂ unter Sauerstoffgabe gemessen: ein guter Wert sagt dann weniger. */
  unterO2?: boolean
}) {
  if (!messwertVon(feldId)) return null
  const { stufe, wort, uneinig } = vitalAmpel(feldId, wert, alter, partner)
  const hinweise = [
    pruefhinweis(feldId, wert, partner),
    uneinig ? 'Alter genauer angeben' : null,
    unterO2 && stufe ? 'unter O₂' : null,
  ].filter(Boolean)
  return (
    <span style={{ display: 'block', minHeight: 15, marginTop: 2, fontSize: 11, lineHeight: '15px', fontStyle: 'italic', fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: 'var(--warm-gray)' }}>
      {wort && stufe ? <b style={{ fontWeight: 700, color: AMPEL_FARBE[stufe].schrift }}>{wort}</b> : null}
      {wort && hinweise.length > 0 ? ', ' : null}
      {hinweise.join(', ')}
    </span>
  )
}

/** Über den Messwerten: für welches Alter die Farben gelten. Beim Blutdruck von Kindern dazu der Schock-Hinweis. */
export function VitalKopf({ alter, blutdruck }: {
  alter: Alter | null
  /** Eingetragene systolische Werte dieses Blocks */
  blutdruck?: unknown[]
}) {
  const schock = istKind(alter) && (blutdruck ?? []).some((w) => zahlLesen(w) !== null)
  return (
    <p style={{ margin: '0 0 8px', fontSize: 12, lineHeight: 1.45, fontStyle: 'italic', color: 'var(--warm-gray)' }}>
      {ampelSatz(alter)}
      {schock ? <> {SCHOCK_HINWEIS}</> : null}
    </p>
  )
}
