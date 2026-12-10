// Fahrtenbuch eines Fahrzeugs zum Drucken (ein Jahr, nur wirksame Fahrten, Korrekturen gekennzeichnet). Als Text, damit
// ein Prüffall es lesen kann (src/lib/__tests__/fahrzeugeSeiten.test.ts). Geöffnet mit druckFensterOeffnen
// (src/lib/cirsDruck.ts). Alle Werte maskiert.
import { escapeHtml } from '../../lib/aelrdDruck'
import { FAHRTENBUCH_KOPF } from './rechnung'

const STIL = `
  *{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:'Atkinson Hyperlegible','Helvetica Neue',Arial,sans-serif;color:#1a0e08;padding:32px;background:#fff;line-height:1.4}
  .org{font-size:10px;font-weight:700;color:#600812;text-transform:uppercase;letter-spacing:0.14em;margin-bottom:6px}
  h1{font-size:22px;color:#600812;font-style:italic;margin-bottom:4px}
  .unter{font-size:12px;font-style:italic;color:#8a7a68;margin-bottom:18px}
  .summen{display:flex;flex-wrap:wrap;gap:18px;margin-bottom:18px;font-size:12px}
  .summen b{display:block;font-size:20px;color:#600812}
  table{width:100%;border-collapse:collapse;font-size:10.5px}
  th{text-align:left;font-size:9px;font-weight:700;color:#8a7a68;text-transform:uppercase;letter-spacing:0.06em;padding:4px;border-bottom:0.5px solid rgba(96,8,18,0.3);vertical-align:bottom}
  td{padding:4px;border-bottom:0.5px solid rgba(96,8,18,0.1);vertical-align:top}
  td.zahl,th.zahl{text-align:right;white-space:nowrap}
  .leer{font-style:italic;color:#8a7a68;font-size:13px;padding:10px 0}
  .fuss{margin-top:28px;font-size:10px;font-style:italic;color:#8a7a68}
  .knopf{position:fixed;bottom:24px;right:24px;background:#600812;color:#fff;border:none;padding:12px 22px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;text-transform:uppercase;letter-spacing:0.06em}
  tr{page-break-inside:avoid}
  @page{size:A4 landscape;margin:12mm}
  @media print{.knopf{display:none}body{padding:0}}
`

/** Spalten mit Zahlen (rechtsbündig) */
const ZAHL = new Set(['km Beginn', 'km Ende', 'Strecke (km)', 'Pumpe (Min.)', 'Getankt (l)', 'AdBlue (l)'])

export interface FahrtenbuchDruck {
  organisation: string
  fahrzeug: string
  /** Funkrufname und Kennzeichen */
  unter: string
  jahr: number
  /** Zeilen aus fahrtenbuchZeilen (ohne Kopf) */
  zeilen: string[][]
  summen: { titel: string; wert: string }[]
  /** „05.12.2026“ */
  erstellt: string
}

/** Die Seite des Fahrtenbuchs als HTML. */
export function fahrtenbuchHtml(d: FahrtenbuchDruck): string {
  const kopf = FAHRTENBUCH_KOPF.map(k => `<th${ZAHL.has(k) ? ' class="zahl"' : ''}>${escapeHtml(k)}</th>`).join('')
  const zeilen = d.zeilen.map(z => `<tr>${z.map((w, i) => `<td${ZAHL.has(FAHRTENBUCH_KOPF[i]) ? ' class="zahl"' : ''}>${escapeHtml(w)}</td>`).join('')}</tr>`).join('')
  const summen = d.summen.map(s => `<div>${escapeHtml(s.titel)}<b>${escapeHtml(s.wert)}</b></div>`).join('')
  const tabelle = d.zeilen.length
    ? `<table><thead><tr>${kopf}</tr></thead><tbody>${zeilen}</tbody></table>`
    : '<p class="leer">In diesem Jahr ist keine Fahrt eingetragen.</p>'
  return `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Fahrtenbuch ${escapeHtml(d.fahrzeug)} ${d.jahr}</title><style>${STIL}</style></head>
<body>
<div class="org">${escapeHtml(d.organisation)}</div>
<h1>Fahrtenbuch ${escapeHtml(d.fahrzeug)} · ${d.jahr}</h1>
<div class="unter">${escapeHtml(d.unter)}</div>
<div class="summen">${summen}</div>
${tabelle}
<div class="fuss">Erstellt am ${escapeHtml(d.erstellt)} mit Responda. Korrigierte Fahrten stehen mit ihren geltenden Angaben da, aufgehobene fehlen.</div>
<button class="knopf" onclick="window.print()">Drucken / PDF</button>
</body></html>`
}
