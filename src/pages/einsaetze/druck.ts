// Bescheinigung über Einsatzzeiten zum Drucken (Owner 05.12.2026, Frage 14): Datum, von, bis, Dauer und
// Einsatznummer, ohne Stichwort und ohne Ort. Nur bestätigte und korrigierte Einträge (bescheinigung in
// src/lib/einsatzdoku/stunden.ts). Als Text, damit ein Prüffall sie lesen kann
// (src/lib/__tests__/einsaetzeSeiten.test.ts). Geöffnet mit druckFensterOeffnen (src/lib/cirsDruck.ts).
import { escapeHtml } from '../../lib/aelrdDruck'
import type { BescheinigungZeile } from '../../lib/einsatzdoku/stunden'

const STIL = `
  *{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:'Atkinson Hyperlegible','Helvetica Neue',Arial,sans-serif;color:#1a0e08;padding:40px;background:#fff;line-height:1.5;max-width:820px;margin:0 auto}
  .org{font-size:10px;font-weight:700;color:#600812;text-transform:uppercase;letter-spacing:0.14em;margin-bottom:6px}
  h1{font-size:22px;color:#600812;font-style:italic;margin-bottom:4px}
  .unter{font-size:12px;font-style:italic;color:#8a7a68;margin-bottom:22px}
  p.satz{font-size:14px;margin-bottom:18px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th{text-align:left;font-size:10px;font-weight:700;color:#8a7a68;text-transform:uppercase;letter-spacing:0.08em;padding:5px 6px;border-bottom:0.5px solid rgba(96,8,18,0.3)}
  td{padding:6px;border-bottom:0.5px solid rgba(96,8,18,0.1);vertical-align:top}
  td.zahl,th.zahl{text-align:right;white-space:nowrap}
  tfoot td{font-weight:700;border-bottom:none;border-top:0.5px solid rgba(96,8,18,0.3)}
  .leer{font-style:italic;color:#8a7a68;font-size:13px;padding:10px 0}
  .unterschrift{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:64px;font-size:11px;color:#8a7a68}
  .unterschrift div{border-top:0.5px solid #1a0e08;padding-top:4px}
  .fuss{margin-top:40px;font-size:10px;font-style:italic;color:#8a7a68}
  .knopf{position:fixed;bottom:24px;right:24px;background:#600812;color:#fff;border:none;padding:12px 22px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;text-transform:uppercase;letter-spacing:0.06em}
  tr{page-break-inside:avoid}
  @media print{.knopf{display:none}body{padding:0}}
`

export interface BescheinigungDaten {
  organisation: string
  person: string
  /** „01.01.2026 bis 31.12.2026“ */
  zeitraum: string
  zeilen: BescheinigungZeile[]
  summe: string
  /** „05.12.2026“ */
  erstellt: string
}

/** Die Seite der Bescheinigung als HTML (alle Werte maskiert). */
export function bescheinigungHtml(d: BescheinigungDaten): string {
  const zeilen = d.zeilen.map(z => `<tr><td>${escapeHtml(z.datum)}</td><td>${escapeHtml(z.von)}</td><td>${escapeHtml(z.bis)}</td><td class="zahl">${escapeHtml(z.dauer)}</td><td>${escapeHtml(z.nummer || '–')}</td></tr>`).join('')
  const tabelle = d.zeilen.length
    ? `<table><thead><tr><th>Datum</th><th>Von</th><th>Bis</th><th class="zahl">Dauer</th><th>Einsatznummer</th></tr></thead><tbody>${zeilen}</tbody>`
      + `<tfoot><tr><td colspan="3">Summe${d.zeilen.length > 1 ? ' (überschneidende Zeiten einmal gezählt)' : ''}</td><td class="zahl">${escapeHtml(d.summe)}</td><td></td></tr></tfoot></table>`
    : '<p class="leer">In diesem Zeitraum gibt es keine bestätigten Einsatzzeiten.</p>'
  return `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Bescheinigung über Einsatzzeiten</title><style>${STIL}</style></head>
<body>
<div class="org">${escapeHtml(d.organisation)}</div>
<h1>Bescheinigung über Einsatzzeiten</h1>
<div class="unter">Zeitraum ${escapeHtml(d.zeitraum)}</div>
<p class="satz">${escapeHtml(d.person)} war zu den folgenden Zeiten für ${escapeHtml(d.organisation)} im Einsatz.</p>
${tabelle}
<div class="unterschrift"><div>Ort, Datum</div><div>Unterschrift, Stempel</div></div>
<div class="fuss">Erstellt am ${escapeHtml(d.erstellt)} mit Responda. Grundlage sind die bestätigten Einsatzzeiten.</div>
<button class="knopf" onclick="window.print()">Drucken / PDF</button>
</body></html>`
}
