// Papiervorlagen für den Ausfall (P8): Aufnahmebogen (ein Patient, eine Seite) und Übersichtsliste statt der Tafel, leer zum
// Ausdrucken vor dem Dienst. Als Text, damit ein Prüffall sie lesen kann (sanitaetGeraet.test.ts). Geöffnet mit
// druckFensterOeffnen (src/lib/cirsDruck.ts). Alle Werte maskiert. Keine Zielzeiten und keine Grenzwerte: Die gibt
// Responda auch auf Papier nicht vor.
import { escapeHtml as h } from '../../lib/aelrdDruck'
import { STUFEN } from '../../lib/sanitaet/stufen'
import { VERBLEIB } from '../../lib/sanitaet/verbleib'

export interface PapierKopf { organisation: string; stelle: string; dienst: string }

const STIL = `
  *{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:'Atkinson Hyperlegible','Helvetica Neue',Arial,sans-serif;color:#1a0e08;padding:24px;background:#fff;line-height:1.3;font-size:12px}
  .org{font-size:10px;font-weight:700;color:#600812;text-transform:uppercase;letter-spacing:0.14em}
  h1{font-size:21px;color:#600812;font-style:italic;margin:2px 0}
  .unter{font-size:11px;font-style:italic;color:#6b5c4c;margin-bottom:10px;min-height:15px}
  h2{font-size:10px;font-weight:700;color:#600812;text-transform:uppercase;letter-spacing:0.14em;margin:12px 0 5px}
  .felder{display:flex;flex-wrap:wrap;gap:8px}
  .f{flex:1 1 0;min-width:0;border:1px solid #8a7a68;border-radius:5px;padding:3px 6px;height:40px;font-size:9px;color:#6b5c4c}
  .f.b2{flex-grow:2}.f.b3{flex-grow:3}.f.hoch{height:92px}
  .wahl{display:flex;flex-wrap:wrap;gap:5px 14px}
  .w{display:flex;align-items:center;gap:6px;font-weight:700}
  .w i{font-weight:400;color:#6b5c4c}
  .k{width:14px;height:14px;border:1.5px solid #1a0e08;border-radius:3px;flex:none}
  .p{width:10px;height:22px;border:0.5px solid #1a0e08;flex:none}
  table{width:100%;border-collapse:collapse}
  th{font-size:9px;font-weight:700;color:#6b5c4c;text-align:left;padding:3px 4px;border:0.5px solid #8a7a68;vertical-align:bottom}
  td{border:0.5px solid #8a7a68;height:23px;padding:2px 4px}
  .liste td{height:30px}
  .fuss{margin-top:10px;font-size:9.5px;font-style:italic;color:#6b5c4c}
  .knopf{position:fixed;bottom:24px;right:24px;background:#600812;color:#fff;border:none;padding:12px 22px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;text-transform:uppercase;letter-spacing:0.06em}
  @media print{.knopf{display:none}body{padding:0}}
`
const seite = (titel: string, format: string, inhalt: string) => `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>${h(titel)}</title><style>${STIL}@page{size:A4 ${format};margin:10mm}</style></head>
<body>
${inhalt}
<button class="knopf" onclick="window.print()">Drucken / PDF</button>
</body></html>`

const kopf = (k: PapierKopf, titel: string) => `<div class="org">${h(k.organisation)}</div>
<h1>${h(titel)}</h1>
<div class="unter">${[k.stelle, k.dienst].filter(Boolean).map(h).join(' · ')}</div>`
const feld = (name: string, art = '') => `<div class="f${art ? ` ${art}` : ''}">${h(name)}</div>`
const reihe = (...f: string[]) => `<div class="felder" style="margin-bottom:8px">${f.join('')}</div>`
const kreuz = (name: string) => `<span class="w"><span class="k"></span>${h(name)}</span>`
const tabelle = (spalten: string[], zeilen: number, klasse = '') =>
  `<table${klasse ? ` class="${klasse}"` : ''}><thead><tr>${spalten.map(x => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${`<tr>${'<td></td>'.repeat(spalten.length)}</tr>`.repeat(zeilen)}</tbody></table>`

/** Ein Patient auf einer Seite, in der Reihenfolge, in der Responda danach fragt */
export function aufnahmebogenHtml(k: PapierKopf): string {
  return seite('Aufnahmebogen', 'portrait', `${kopf(k, 'Aufnahmebogen')}
${reihe(feld('Patientenband oder Anhänger'), feld('Datum'), feld('Ankunft um'), feld('Platz'))}
${reihe(feld('Nachname', 'b2'), feld('Vorname', 'b2'), feld('Alter oder Geburtsdatum'))}
${reihe(feld('Beschwerde und Hergang', 'b3'), feld('Allergien, Medikamente, Vorerkrankungen', 'b3'))}
<h2>Ersteinschätzung, Dringlichkeitsstufe durch das Personal festgelegt</h2>
<div class="wahl">${STUFEN.map(s => `<span class="w"><span class="k"></span><span class="p" style="background:${s.farbe}"></span>${h(s.wort)} <i>${h(s.farbname)}</i></span>`).join('')}</div>
<div class="felder" style="margin-top:8px">${feld('Ersteinschätzung um')}${feld('Ersteinschätzung durch', 'b2')}</div>
<h2>Nachgesehen und neu eingeschätzt</h2>
${tabelle(['Uhrzeit', 'Stufe', 'Von', 'Uhrzeit', 'Stufe', 'Von'], 3)}
<h2>Werte</h2>
${tabelle(['Uhrzeit', 'Atmung /min', 'SpO₂ %', 'Puls /min', 'Blutdruck', 'Temperatur', 'Blutzucker', 'GCS', 'Schmerz 0 bis 10'], 5)}
<h2>Maßnahmen, Medikamente mit Dosis und Uhrzeit, Verlauf</h2>
<div class="felder">${feld('', 'hoch')}</div>
<h2>Verbleib</h2>
<div class="wahl">${VERBLEIB.map(v => kreuz(v.name)).join('')}</div>
<div class="felder" style="margin-top:8px">${feld('Beendet um')}${feld('Übergeben an, Ziel', 'b2')}${feld('Name und Unterschrift', 'b2')}</div>
<h2>In Responda übertragen</h2>
<div class="felder">${feld('Nummer in Responda')}${feld('Übertragen um')}${feld('Übertragen von', 'b2')}</div>
<p class="fuss">Ersatz, wenn Responda nicht erreichbar ist. Übertragen geht 24 Stunden lang: Tafel, „Papier und Nachtragen“. Der Bogen enthält Patientendaten: nicht offen liegen lassen und nach den Regeln eurer Organisation aufbewahren oder vernichten.</p>`)
}

/** Statt der Tafel: alle Patienten einer Behandlungsstelle auf einen Blick */
export function uebersichtslisteHtml(k: PapierKopf): string {
  return seite('Übersichtsliste', 'landscape', `${kopf(k, 'Übersichtsliste')}
${tabelle(['Patientenband', 'Ankunft', 'Initialen, Alter', 'Beschwerde', 'Stufe', 'Platz', 'Zuständig', 'Verlaufskontrollen (Uhrzeiten)', 'Beendet um', 'Verbleib', 'Übertragen, Nr.'], 15, 'liste')}
<p class="fuss">Nur Initialen, keine Namen. Dringlichkeitsstufen: ${STUFEN.map(s => `${h(s.wort)} (${h(s.farbname)})`).join(', ')}. Die Dringlichkeitsstufe legt immer das Personal fest.</p>`)
}
