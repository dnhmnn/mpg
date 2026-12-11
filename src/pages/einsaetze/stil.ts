// Einsätze im Dunkelrot-Design (Owner, 22.11.2026). Rahmen, Zeilen, Felder aus BV_CSS; hier nur das Eigene. Klassen „ez-“.
// Einsatzdokumentation (05.12.2026): Zahlen im Kopf, Kacheln, Striche und Marken der Einsatzzeiten (offen #600812,
// bestätigt #16a34a, abgelehnt #dc2626), Stärke, Verlauf, Übersicht als Zeilen (Telefon) oder Tabelle (Rechner).
export const EZ_CSS = `
.ez-suche{ margin-bottom: 4px; }
.ez-zeile-zahl{ font-size: 12px; color: var(--bv-text-2); white-space: nowrap; }
.ez-strich{ width: 3px; align-self: stretch; border-radius: 2px; background: var(--lbf-akzent); flex-shrink: 0; margin: 4px 0; }
.ez-strich.abgeschlossen{ background: #16a34a; }
.ez-strich.abgebrochen{ background: rgba(var(--lbf-grau-rgb), 0.4); }
.ez-kopfzeile{ display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
.ez-pille{ display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 12px; border-radius: 16px; font-size: 13px; font-weight: 700;
  background: var(--lbf-kopf-feld); color: var(--lbf-kopf-text); }
.ez-chips{ display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 14px; }
.bv .ez-chip{ display: inline-flex; align-items: center; gap: 4px; min-height: 36px; padding: 0 6px 0 12px; border-radius: 18px; font-size: 14px; font-weight: 700;
  background: rgba(var(--lbf-rot-rgb), 0.07); color: var(--lbf-akzent); }
.bv .ez-chip button{ width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; color: var(--lbf-akzent); }
.bv .ez-chip.vorschlag{ background: transparent; border: 1px dashed rgba(var(--lbf-rot-rgb), 0.3); padding: 0 12px; }
.bv .bv-z.neu .bv-tx small{ color: var(--bv-text-2); font-weight: 400; }
.ez-leer{ padding: 14px; font-size: 14px; color: var(--bv-text-2); font-style: italic; }
.ez-eingabe-zeile{ display: flex; gap: 8px; padding: 12px 14px; align-items: center; }
.ez-eingabe-zeile .bv-eingabe{ flex: 1; min-width: 0; }
.bv .ez-knopf{ min-height: 44px; padding: 0 16px; border-radius: 12px; background: var(--lbf-akzent-grund); color: #fff; font-weight: 700; font-size: 14px; flex-shrink: 0; }
.bv .ez-knopf:disabled{ opacity: 0.45; }
.ez-wie{ font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--bv-text-2); white-space: nowrap; }
.bv .ez-weg{ width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; color: var(--warm-gray); flex-shrink: 0; }
.bv .ez-weg:active{ background: rgba(var(--lbf-grau-rgb), 0.1); }
.ez-karte{ height: 320px; border-radius: 18px; overflow: hidden; box-shadow: var(--lbf-shadow); position: relative; }
.ez-karte > div{ width: 100%; height: 100%; }
/* Einsatzzeiten: Strich und Marke */
.ez-strich.offen{ background: var(--lbf-akzent); }
.ez-strich.bestaetigt, .ez-strich.korrigiert{ background: #16a34a; }
.ez-strich.abgelehnt{ background: #dc2626; }
.ez-marken{ display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
.ez-marke{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap; color: var(--bv-text-2); }
.ez-marke.offen{ color: var(--lbf-akzent); }
.ez-marke.bestaetigt, .ez-marke.korrigiert{ color: #16a34a; }
.ez-marke.abgelehnt{ color: var(--lbf-fehler-text-2); }
.ez-marke.selbst{ font-weight: 400; font-style: italic; text-transform: none; letter-spacing: 0; font-size: 11px; }
.ez-zeit{ font-style: italic; color: var(--warm-gray); }
/* Zahlen im Kopf (wie Hygiene und MPG, hier nur zum Lesen) */
.ez-zahlen{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
.ez-zahlen > div{ display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; min-height: 86px; padding: 12px 12px 10px;
  border-radius: 16px; background: var(--lbf-kopf-feld); color: var(--lbf-kopf-text); }
.ez-zahlen small{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-kopf-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.ez-zahlen b{ font-size: 32px; font-weight: 800; line-height: 1.05; }
.ez-zahlen span{ font-size: 12px; font-style: italic; color: var(--lbf-kopf-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
/* Kacheln der Führung */
.ez-kacheln{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 4px; }
@media (min-width: 760px){ .ez-kacheln{ grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.bv .ez-kachel{ position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 10px; min-height: 104px; padding: 14px;
  background: var(--lbf-card); border-radius: 18px; box-shadow: var(--lbf-shadow); color: inherit; text-align: left; }
.bv .ez-kachel:active{ background: rgba(var(--lbf-grau-rgb), 0.08); }
.bv .ez-kachel:focus-visible{ outline: 2px solid var(--lbf-akzent); outline-offset: 2px; }
.ez-kachel-icon, .ez-z-icon{ width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; background: rgba(var(--lbf-rot-rgb), 0.08); color: var(--lbf-akzent); flex-shrink: 0; }
.ez-z-icon{ width: 34px; height: 34px; border-radius: 10px; }
.ez-kachel b{ display: block; font-size: 16px; font-weight: 700; line-height: 1.2; color: var(--lbf-text); }
.ez-kachel small{ display: block; margin-top: 2px; font-size: 12px; font-style: italic; line-height: 1.3; color: var(--warm-gray); }
.ez-kachel-zahl{ position: absolute; top: 12px; right: 12px; min-width: 24px; height: 24px; padding: 0 7px; border-radius: 12px;
  background: var(--lbf-akzent-grund); color: #fff; font-size: 13px; font-weight: 700; display: grid; place-items: center; }
/* Knopf in einer Zeile */
.bv .ez-mini{ min-height: 38px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--bv-feldrand); background: var(--lbf-card); color: var(--lbf-akzent);
  font-size: 13px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
.bv .ez-mini.voll{ background: var(--lbf-akzent-grund); border-color: var(--lbf-akzent-grund); color: #fff; }
.bv .ez-mini:disabled{ opacity: 0.45; }
.bv .bv-z.ez-mit-knopf{ padding-right: 10px; }
.bv .ez-zeile-knopf{ flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; align-self: stretch; text-align: left; color: inherit; padding: 0; border-radius: 10px; }
.bv .ez-zeile-knopf:active{ background: rgba(var(--lbf-grau-rgb), 0.08); }
.bv .ez-zeile-knopf:focus-visible{ outline: 2px solid var(--lbf-akzent); outline-offset: 2px; }
/* Stärke */
.ez-staerke{ display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.ez-staerke b{ font-size: 32px; font-weight: 800; color: var(--lbf-akzent); line-height: 1.1; letter-spacing: 0.01em; margin: 0; display: inline; }
.ez-staerke span{ font-size: 12px; font-style: italic; color: var(--warm-gray); }
.ez-gruppe{ font-size: 12px; font-weight: 700; color: var(--bv-text-2); padding: 10px 14px 4px; text-transform: uppercase; letter-spacing: 0.08em; }
/* Formular „Ich war dabei“ */
.ez-wahl{ grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); }
.bv .ez-wahl .bv-seg{ padding: 6px 8px; white-space: normal; line-height: 1.2; min-height: 48px; }
.ez-wahl .bv-seg small{ display: block; font-size: 11px; font-weight: 400; opacity: 0.8; }
.ez-zeiten{ display: grid; grid-template-columns: 1fr; gap: 0 12px; }
@media (min-width: 620px){ .ez-zeiten{ grid-template-columns: 1fr 1fr; } .ez-zeiten > .bv-feld:nth-child(2){ margin-top: 0; } }
.ez-fehler-kasten{ margin-top: 12px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4; background: var(--lbf-fehler-grund); color: var(--lbf-fehler-text); }
/* Angabe und Verlauf */
.ez-angabe{ display: grid; grid-template-columns: max-content 1fr; gap: 4px 14px; padding: 12px 14px; font-size: 14px; }
.ez-angabe dt{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--warm-gray); padding-top: 3px; }
.ez-angabe dd{ margin: 0; min-width: 0; overflow-wrap: anywhere; }
.ez-angabe dd.anders{ color: var(--lbf-akzent); font-weight: 700; }
.ez-verlauf .bv-z{ align-items: flex-start; }
/* Alarm einfügen */
textarea.bv-eingabe.ez-alarmtext{ min-height: 168px; font-size: 15px; }
.ez-erkannt{ display: grid; grid-template-columns: 1fr; gap: 0; }
/* Bericht */
.ez-bericht p{ margin: 0; white-space: pre-wrap; font-size: 14.5px; line-height: 1.5; }
.ez-ort b{ font-size: 16px; }
/* Übersicht: Telefon als Zeilen, Rechner als Tabelle */
.ez-breit{ display: none; }
@media (min-width: 760px){ .ez-breit{ display: block; } .ez-schmal{ display: none; } }
.ez-tabelle{ width: 100%; border-collapse: collapse; font-size: 14px; }
.ez-tabelle th{ text-align: left; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--warm-gray); padding: 10px 12px 8px; border-bottom: 1px solid var(--bv-linie); white-space: nowrap; }
.ez-tabelle td{ padding: 10px 12px; border-bottom: 1px solid var(--bv-linie); vertical-align: top; }
.ez-tabelle tr:last-child td{ border-bottom: none; }
.ez-tabelle .zahl{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.bv .ez-tabelle button{ font: inherit; font-weight: 700; color: var(--lbf-text); text-align: left; padding: 0; min-height: 0; }
.bv .ez-tabelle button:focus-visible{ outline: 2px solid var(--lbf-akzent); outline-offset: 2px; }
.ez-jahr{ display: flex; align-items: center; gap: 6px; margin-top: 14px; }
.bv .ez-jahr button{ width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--lbf-kopf-feld); color: var(--lbf-kopf-text); }
.bv .ez-jahr button:disabled{ opacity: 0.35; }
.ez-jahr b{ min-width: 64px; text-align: center; font-size: 17px; color: var(--lbf-kopf-text); }
.ez-knoepfe{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
/* Paket 10.12.2026: Einstellungen (Standorte, FE2), Herkunft und Probe, Fahrzeuge am Einsatz, Besatzung, Entwürfe */
.ez-standort{ margin-top: 12px; }
.ez-standort-kopf{ display: flex; align-items: center; gap: 8px; padding: 6px 4px 0 14px; }
.ez-standort-kopf b{ flex: 1; min-width: 0; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ez-standort-felder{ padding: 0 14px 14px; }
.ez-standort-felder .bv-feld.erst{ margin-top: 4px; }
.ez-zwei{ display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px; }
.ez-zwei > .bv-feld{ min-width: 0; }
.ez-url code{ display: block; padding: 14px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; line-height: 1.5;
  overflow-wrap: anywhere; word-break: break-all; color: var(--lbf-text); }
.ez-anleitung ol{ margin: 6px 0 4px; padding-left: 20px; font-size: 14px; line-height: 1.45; }
.ez-anleitung li{ margin: 3px 0; }
.ez-parameter{ padding: 8px 0 0; font-size: 13px; }
.ez-parameter code{ font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; color: var(--lbf-akzent); }
.ez-marke.probe{ color: var(--lbf-akzent); border: 1px solid rgba(var(--lbf-rot-rgb), 0.35); border-radius: 6px; padding: 1px 6px; }
.ez-marke.fe2{ color: var(--bv-text-2); }
.ez-marke.gf{ font-weight: 400; font-style: italic; text-transform: none; letter-spacing: 0; font-size: 11px; color: var(--bv-text-2); white-space: normal; text-align: right; max-width: 132px; line-height: 1.25; }
.ez-pille.probe{ background: #fde8d8; color: #600812; }
.ez-probe-band{ margin-bottom: 12px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4;
  background: rgba(var(--lbf-rot-rgb), 0.07); color: var(--lbf-akzent); border: 1px dashed rgba(var(--lbf-rot-rgb), 0.35); }
.ez-probe-band b{ text-transform: uppercase; letter-spacing: 0.12em; font-size: 11px; margin-right: 6px; }
.ez-fahrzeug-am{ display: flex; flex-direction: column; gap: 2px; }
.ez-fahrzeug-am b{ font-size: 15px; }
.ez-wahl .bv-seg em{ display: block; font-style: italic; font-size: 10.5px; font-weight: 400; opacity: 0.85; }
.ez-besatzung-zeile{ display: grid; grid-template-columns: 1fr; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--bv-linie); }
.ez-besatzung-zeile:first-child{ border-top: none; }
.ez-besatzung-kopf{ display: flex; align-items: center; gap: 8px; }
.ez-besatzung-kopf b{ flex: 1; min-width: 0; font-size: 15px; }
.ez-besatzung-werte{ display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: center; }
.ez-besatzung-zeile .ez-fehler{ font-size: 13px; color: var(--lbf-fehler-text-2); }
.ez-geo{ margin-top: 12px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4; background: rgba(var(--lbf-grau-rgb), 0.1); color: var(--lbf-text); }
.ez-strich.entwurf{ background: rgba(var(--lbf-grau-rgb), 0.45); }
.ez-marke.entwurf{ color: var(--bv-text-2); font-style: italic; text-transform: none; letter-spacing: 0; font-size: 11px; font-weight: 700; }
`
