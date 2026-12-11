// Fahrzeuge im Dunkelrot-Design (Einsatzdokumentation, Owner 05.12.2026). Rahmen, Zeilen, Felder aus BV_CSS; hier nur
// das Eigene. Klassen „fz-“. Striche nach CLAUDE.md: offen/läuft #600812, bestätigt/einsatzbereit #16a34a,
// archiviert rgba(139,113,90,0.4), nicht einsatzbereit #dc2626 (nur Anzeige, nichts wird gesperrt).
export const FZ_CSS = `
/* Zahlen im Kopf (wie Hygiene und MPG) */
.fz-zahlen{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
.bv .fz-zahlen > button, .fz-zahlen > div{ display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; min-height: 86px; padding: 12px 12px 10px;
  border-radius: 16px; background: var(--lbf-kopf-feld); color: var(--lbf-kopf-text); text-align: left; }
.bv .fz-zahlen > button:active{ opacity: 0.8; }
.bv .fz-zahlen > button:focus-visible{ outline: 2px solid var(--lbf-kopf-text); outline-offset: 2px; }
.bv .fz-zahlen > .warn{ box-shadow: inset 0 0 0 1.5px rgba(253, 232, 216, 0.6); }
.fz-zahlen small{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-kopf-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.fz-zahlen b{ font-size: 32px; font-weight: 800; line-height: 1.05; }
.fz-zahlen span{ font-size: 12px; font-style: italic; color: var(--lbf-kopf-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
/* Hauptknopf „Fahrt eintragen“ */
.fz-knoepfe{ display: flex; gap: 8px; flex-wrap: wrap; margin: 4px 0 0; }
.bv .fz-haupt{ flex: 2 1 200px; min-height: 54px; border-radius: 16px; background: var(--lbf-akzent-grund); color: #fff; font-size: 16px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center; gap: 10px; padding: 0 18px; box-shadow: var(--lbf-shadow); }
.bv .fz-haupt:active{ opacity: 0.85; }
.bv .fz-haupt:disabled{ opacity: 0.45; }
.bv .fz-neben{ flex: 1 1 140px; min-height: 54px; border-radius: 16px; background: var(--lbf-card); color: var(--lbf-akzent); font-size: 15px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 14px; border: 1px solid var(--bv-feldrand); }
.bv .fz-neben:disabled{ opacity: 0.45; }
/* Strich links an Zeilen */
.fz-strich{ width: 3px; align-self: stretch; border-radius: 2px; flex-shrink: 0; margin: 4px 0; background: var(--lbf-akzent); }
.fz-strich.einsatzbereit, .fz-strich.bestaetigt, .fz-strich.erledigt{ background: #16a34a; }
.fz-strich.mangel, .fz-strich.mittel, .fz-strich.laeuft, .fz-strich.offen, .fz-strich.pruefen{ background: var(--lbf-akzent); }
.fz-strich.leicht{ background: var(--lbf-akzent); opacity: 0.45; }
.fz-strich.nicht_einsatzbereit, .fz-strich.schwer{ background: #dc2626; }
.fz-strich.archiviert, .fz-strich.aufgehoben{ background: rgba(139, 113, 90, 0.4); }
/* Marke rechts */
.fz-marken{ display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
.fz-marke{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap; color: var(--bv-text-2); }
.fz-marke.laeuft, .fz-marke.offen, .fz-marke.pruefen, .fz-marke.mangel, .fz-marke.in_arbeit{ color: var(--lbf-akzent); }
.fz-marke.bestaetigt, .fz-marke.einsatzbereit, .fz-marke.behoben{ color: #16a34a; }
.fz-marke.nicht_einsatzbereit, .fz-marke.schwer{ color: var(--lbf-fehler-text-2); }
.fz-zeit{ font-style: italic; color: var(--warm-gray); }
.fz-z-icon{ width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; background: rgba(var(--lbf-rot-rgb), 0.07); color: var(--lbf-akzent); }
.fz-leer{ padding: 14px; font-size: 14px; color: var(--bv-text-2); font-style: italic; }
.fz-zwei{ display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
/* Knopf in einer Zeile */
.bv .fz-mini{ min-height: 38px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--bv-feldrand); background: var(--lbf-card); color: var(--lbf-akzent);
  font-size: 13px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
.bv .fz-mini.voll{ background: var(--lbf-akzent-grund); border-color: var(--lbf-akzent-grund); color: #fff; }
.bv .fz-mini:disabled{ opacity: 0.45; }
.bv .bv-z.fz-mit-knopf{ padding-right: 10px; }
.bv .fz-zeile-knopf{ flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; align-self: stretch; text-align: left; color: inherit; padding: 0; border-radius: 10px; }
.bv .fz-zeile-knopf:active{ background: rgba(var(--lbf-grau-rgb), 0.08); }
.bv .fz-zeile-knopf:focus-visible{ outline: 2px solid var(--lbf-akzent); outline-offset: 2px; }
/* Wahl als Knöpfe (Fahrzeug, Art, Schwere) */
.fz-wahl{ grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); }
.bv .fz-wahl .bv-seg{ padding: 6px 8px; white-space: normal; line-height: 1.2; min-height: 48px; }
.fz-wahl .bv-seg small{ display: block; font-size: 11px; font-weight: 400; opacity: 0.8; }
.fz-paar{ display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; }
.fz-paar > .bv-feld:nth-child(2){ margin-top: 16px; }
.fz-paar > .bv-feld.erst + .bv-feld{ margin-top: 0; }
.fz-zeit-zeile{ display: flex; gap: 8px; align-items: stretch; }
.fz-zeit-zeile .bv-eingabe{ flex: 1; min-width: 0; }
.fz-fehler-kasten{ margin-top: 12px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4; background: var(--lbf-fehler-grund); color: var(--lbf-fehler-text); }
.fz-hinweis-kasten{ margin-top: 8px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4; background: rgba(var(--lbf-rot-rgb), 0.06); color: var(--lbf-text); }
/* Angaben (Stammdaten, Fahrt) */
.fz-angabe{ display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; padding: 12px 14px; font-size: 14px; margin: 0; }
.fz-angabe dt{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--warm-gray); padding-top: 3px; }
.fz-angabe dd{ margin: 0; min-width: 0; overflow-wrap: anywhere; }
.fz-angabe dd.zeit{ font-style: italic; color: var(--warm-gray); }
.fz-text{ margin: 0; padding: 12px 14px; white-space: pre-wrap; font-size: 14.5px; line-height: 1.5; overflow-wrap: anywhere; }
/* Summen im Fahrtenbuch */
.fz-summen{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
@media (min-width: 620px){ .fz-summen{ grid-template-columns: repeat(6, minmax(0, 1fr)); } }
.fz-summe{ background: var(--lbf-card); border-radius: 16px; box-shadow: var(--lbf-shadow); padding: 10px 12px; min-width: 0; }
.fz-summe small{ display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-akzent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fz-summe b{ display: block; font-size: 22px; font-weight: 800; color: var(--lbf-akzent); line-height: 1.2; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fz-summe span{ display: block; font-size: 12px; font-style: italic; color: var(--warm-gray); }
/* Jahr im Kopf */
.fz-jahr{ display: flex; align-items: center; gap: 6px; margin-top: 14px; }
.bv .fz-jahr button{ width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--lbf-kopf-feld); color: var(--lbf-kopf-text); }
.bv .fz-jahr button:disabled{ opacity: 0.35; }
.fz-jahr b{ min-width: 64px; text-align: center; font-size: 17px; color: var(--lbf-kopf-text); }
.fz-leiste-luft{ height: 8px; }
.fz-strich.entwurf{ background: rgba(139, 113, 90, 0.45); }
/* Automatische Einsatzfahrten (Owner 10.12.2026): kursiv, ruhig; Probe deutlich */
.fz-marke.entwurf{ color: var(--bv-text-2); font-style: italic; text-transform: none; letter-spacing: 0; font-size: 11px; }
.fz-marke.probe{ color: var(--lbf-akzent); border: 1px solid rgba(var(--lbf-rot-rgb), 0.35); border-radius: 6px; padding: 1px 6px; }
.fz-entwurf-text{ font-style: italic; color: var(--bv-text-2); }
`
