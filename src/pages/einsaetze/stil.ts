// Einsätze im Dunkelrot-Design (Owner, 22.11.2026). Rahmen, Zeilen, Felder aus BV_CSS; hier nur das Eigene. Klassen „ez-“.
// Einsatzdokumentation (05.12.2026): Striche und Marken der Einsatzzeiten (offen #600812, bestätigt #16a34a, abgelehnt
// #dc2626), Verlauf, Übersicht als Zeilen (Telefon) oder Tabelle (Rechner). Kopfzahlen, Pillen und Stärke sind seit dem
// Entwurf A mit Tiefe Bausteine aus EZA_CSS (KopfZahlen, KopfMeta, GrossAufmacher; auch die Supervisor-Seite Probealarm
// nutzt EZ_CSS, aber keine der entfernten Klassen).
export const EZ_CSS = `
.ez-suche{ margin-bottom: 4px; }
.ez-zeile-zahl{ font-size: 12px; color: var(--bv-text-2); white-space: nowrap; }
.ez-strich{ width: 3px; align-self: stretch; border-radius: 2px; background: var(--lbf-akzent); flex-shrink: 0; margin: 4px 0; }
.ez-strich.abgeschlossen{ background: #16a34a; }
.ez-strich.abgebrochen{ background: rgba(var(--lbf-grau-rgb), 0.4); }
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
/* Knopf in einer Zeile */
.bv .ez-mini{ min-height: 38px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--bv-feldrand); background: var(--lbf-card); color: var(--lbf-akzent);
  font-size: 13px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
.bv .ez-mini.voll{ background: var(--lbf-akzent-grund); border-color: var(--lbf-akzent-grund); color: #fff; }
.bv .ez-mini:disabled{ opacity: 0.45; }
.bv .bv-z.ez-mit-knopf{ padding-right: 10px; }
.bv .ez-zeile-knopf{ flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; align-self: stretch; text-align: left; color: inherit; padding: 0; border-radius: 10px; }
.bv .ez-zeile-knopf:active{ background: rgba(var(--lbf-grau-rgb), 0.08); }
.bv .ez-zeile-knopf:focus-visible{ outline: 2px solid var(--lbf-akzent); outline-offset: 2px; }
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
.ez-bericht .bv-notiz p, .ez-vermerke p{ margin: 0; white-space: pre-wrap; font-size: 14.5px; line-height: 1.5; color: var(--lbf-text); }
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
.ez-probe-band{ margin-bottom: 12px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4;
  background: rgba(var(--lbf-rot-rgb), 0.07); color: var(--lbf-akzent); border: 1px dashed rgba(var(--lbf-rot-rgb), 0.35); }
.ez-probe-band b{ text-transform: uppercase; letter-spacing: 0.12em; font-size: 11px; margin-right: 6px; }
.ez-wahl .bv-seg em{ display: block; font-style: italic; font-size: 10.5px; font-weight: 400; opacity: 0.85; }
.ez-geo{ margin-top: 12px; border-radius: 14px; padding: 10px 14px; font-size: 13.5px; line-height: 1.4; background: rgba(var(--lbf-grau-rgb), 0.1); color: var(--lbf-text); }
.ez-strich.entwurf{ background: rgba(var(--lbf-grau-rgb), 0.45); }
.ez-marke.entwurf{ color: var(--bv-text-2); font-style: italic; text-transform: none; letter-spacing: 0; font-size: 11px; font-weight: 700; }
`

// ── Entwurf A mit Tiefe (Owner, 11.12.2026: „A sehr deutlich“; Vorbild ARTE Mediathek) ──────────────────────────
// Aufmacher, Reihen mit Karten zum seitlichen Wischen, wenige Angaben je Karte; dazu Tiefe Ton in Ton: warme,
// mehrschichtige Schatten in drei Höhen, der Kopf wird nach unten ein tieferes Dunkelrot, das Blatt legt sich mit
// weichem Schatten über das Rot, Plakate mit Papiertiefe und feinem Korn, plastische Knöpfe, eingelassenes Suchfeld,
// alles Drückbare sinkt beim Druck. Keine fremden Farben, kein Glas, kein Blur, kein Glühen.
// Nur unter der Klasse .eza am Rahmen dieser App (Einsaetze.tsx; display: contents, ändert kein Layout); BV_CSS
// und andere Apps bleiben unberührt. Bausteine in tiefe.tsx, Rechnung in start.ts (Startseiten) und ansicht.ts (Einsatz,
// Unterseiten). Die Unterseiten nehmen dieselben Bausteine; Felder liegen eingelassen, Wahlknöpfe erhaben.
// Safari färbt die Statusleiste nach html/body und dem Kopf (CLAUDE.md): Die Oberkante des Kopfs bleibt genau
// var(--lbf-kopf), die Schattierung beginnt erst 20 px unter dem Rand (plus Statusleiste). .bv-blatt behält
// Mindesthöhe, Innenabstände an den Rändern und Verhalten aus BV_CSS; hier nur Fläche, Schatten, Abstand oben.

/** Hell: Werte aus dem Entwurf (Textfarben mit mindestens 4,5:1, WCAG AA) */
const EZA_HELL = `
  --eza-sf: 45, 10, 6;
  --eza-karte-oben: #ffffff; --eza-karte-unten: #fdfbf8;
  --eza-papier-hell: #f6f1ea; --eza-papier: #f1ebe4; --eza-papier-tief: #ebe2d7; --eza-auch-unten: #f4efe9;
  --eza-linie: rgba(var(--lbf-rot-rgb), 0.10);
  /* warm-gray hat auf Weiß nur 4,15:1, auf Papier 3,5:1: für kleine Zeilen derselbe Ton etwas dunkler */
  --eza-text-2: #746455; --eza-papier-text: #6b5c4d;
  /* Grün als Text dunkler als der Streifen (#16a34a bleibt für Streifen) */
  --eza-ok-text: #167a3a; --eza-ok-streifen: #16a34a; --eza-ok-streifen-oben: #1fb257; --eza-offen-streifen-oben: #7a0c1a;
  --eza-kante: 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.07);
  --eza-licht: inset 0 1px 0 rgba(255, 255, 255, 0.95);
  --eza-boden: inset 0 -1px 0 rgba(var(--lbf-rot-rgb), 0.05);
  --eza-saum: #ffffff;
  --eza-tiefe-1: 0 1px 2px rgba(var(--eza-sf), 0.07), 0 4px 10px -4px rgba(var(--eza-sf), 0.10);
  --eza-tiefe-2: 0 1px 2px rgba(var(--eza-sf), 0.08), 0 4px 10px -3px rgba(var(--eza-sf), 0.10), 0 16px 30px -12px rgba(var(--eza-sf), 0.20);
  --eza-tiefe-3: 0 1px 2px rgba(var(--eza-sf), 0.08), 0 8px 16px -6px rgba(var(--eza-sf), 0.14), 0 28px 52px -18px rgba(var(--eza-sf), 0.34);
  --eza-gehoben: 0 1px 2px rgba(var(--eza-sf), 0.09), 0 6px 12px -4px rgba(var(--eza-sf), 0.12), 0 20px 34px -14px rgba(var(--eza-sf), 0.26);
  --eza-gedrueckt: 0 0.5px 1px rgba(var(--eza-sf), 0.12), 0 2px 4px -2px rgba(var(--eza-sf), 0.10);
  /* Feines Papierkorn, warm getönt (Alpha höchstens 5 %), nur auf den Plakaten */
  --eza-korn: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.24 0 0 0 0 0.10 0 0 0 0 0.05 0.10 0 0 0 -0.02'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  --eza-plakat-licht: rgba(255, 255, 255, 0.6); --eza-plakat-saum: rgba(255, 255, 255, 0.45); --eza-vignette: rgba(96, 8, 18, 0.06);
  --eza-zahl-saum: rgba(255, 255, 255, 0.75); --eza-auf-hauch: rgba(241, 235, 228, 0.4);
  --eza-probe-oben: #fbf9f6; --eza-probe-unten: #f8f5f1; --eza-probe-papier-oben: #ede7df; --eza-probe-papier-unten: #f4f0ea;
  /* Kopf: dasselbe Rot, nach unten eine Stufe tiefer; Licht auf Höhe des Titels */
  --eza-kopf-mitte: #3a0307; --eza-kopf-unten: #310306; --eza-kopf-tief: #2a0205; --eza-kopf-hell: #4a070d; --eza-kopf-licht: rgba(253, 232, 216, 0.05);
  --eza-rund-oben: #5c141c; --eza-rund-unten: #470c12; --eza-rund-druck-oben: #440b11; --eza-rund-druck-unten: #4f0f16;
  --eza-rinne-oben: #430a10; --eza-reiter-oben: #fff3ea; --eza-reiter-unten: #fbe2cf;
  --eza-blatt-oben: #fdfcfa; --eza-blatt-licht: #ffffff; --eza-blatt-schatten: 8, 0, 1;
  /* Hauptknopf: Dunkelrot, oben ein Hauch heller, unten tiefer */
  --eza-vor-oben: #6e0b17; --eza-vor-unten: #5a0711; --eza-vor-rand: #4f060f; --eza-vor-druck-oben: #520610; --eza-vor-druck-unten: #5c0812; --eza-vor-sf: 61, 4, 8;
  --eza-klein-unten: #f8f3ee; --eza-klein-druck-oben: #f4eee8; --eza-klein-druck-unten: #fbf8f5;
  --eza-suche-oben: #f6f2ed;
  --eza-scheibe-licht: #ffffff; --eza-scheibe-unten: #f4eee7; --eza-scheibe-druck-oben: #f3ede6; --eza-scheibe-druck-unten: #fbf8f4;
`

/** Dunkel: Papier dunkel, Schatten zurückhaltend (Schwarz statt warmem Dunkel, wenig Deckkraft), kein Korn */
const EZA_DUNKEL = `
  --eza-sf: 0, 0, 0;
  --eza-karte-oben: #22160d; --eza-karte-unten: #1c1008;
  --eza-papier-hell: #2b1d13; --eza-papier: #261910; --eza-papier-tief: #21150d; --eza-auch-unten: #23170e;
  --eza-text-2: #ab9b89; --eza-papier-text: #b4a490;
  --eza-ok-text: #86efac; --eza-ok-streifen: #22c55e; --eza-ok-streifen-oben: #4ade80; --eza-offen-streifen-oben: var(--lbf-akzent);
  --eza-kante: 0 0 0 0.5px rgba(253, 200, 160, 0.09);
  --eza-licht: inset 0 1px 0 rgba(255, 236, 220, 0.06);
  --eza-boden: inset 0 -1px 0 rgba(0, 0, 0, 0.25);
  --eza-saum: rgba(255, 236, 220, 0.05);
  --eza-tiefe-1: 0 1px 2px rgba(0, 0, 0, 0.30), 0 0 0 0 transparent;
  --eza-tiefe-2: 0 1px 2px rgba(0, 0, 0, 0.32), 0 6px 14px -6px rgba(0, 0, 0, 0.45);
  --eza-tiefe-3: 0 1px 2px rgba(0, 0, 0, 0.35), 0 12px 26px -12px rgba(0, 0, 0, 0.6);
  --eza-gehoben: 0 1px 2px rgba(0, 0, 0, 0.35), 0 10px 22px -10px rgba(0, 0, 0, 0.55);
  --eza-gedrueckt: 0 0.5px 1px rgba(0, 0, 0, 0.4), 0 0 0 0 transparent;
  --eza-korn: linear-gradient(transparent, transparent);
  --eza-plakat-licht: rgba(255, 236, 220, 0.04); --eza-plakat-saum: rgba(255, 236, 220, 0.03); --eza-vignette: rgba(0, 0, 0, 0.22);
  --eza-zahl-saum: rgba(0, 0, 0, 0.45); --eza-auf-hauch: rgba(70, 46, 30, 0.22);
  --eza-probe-oben: #1a0f08; --eza-probe-unten: #180e07; --eza-probe-papier-oben: #1b120b; --eza-probe-papier-unten: #22170f;
  --eza-kopf-mitte: #2a0407; --eza-kopf-unten: #230306; --eza-kopf-tief: #1c0204; --eza-kopf-hell: #3e080e; --eza-kopf-licht: rgba(253, 232, 216, 0.035);
  --eza-rund-oben: #4c121a; --eza-rund-unten: #3a0b11; --eza-rund-druck-oben: #330910; --eza-rund-druck-unten: #3c0c13;
  --eza-rinne-oben: #360910; --eza-reiter-oben: #fde8d8; --eza-reiter-unten: #f0d0b9;
  --eza-blatt-oben: #15100b; --eza-blatt-licht: rgba(255, 236, 220, 0.05); --eza-blatt-schatten: 0, 0, 0;
  --eza-vor-oben: #97202e; --eza-vor-unten: #7d1824; --eza-vor-rand: #6a121d; --eza-vor-druck-oben: #6f1520; --eza-vor-druck-unten: #7c1823; --eza-vor-sf: 0, 0, 0;
  --eza-klein-unten: #1c1008; --eza-klein-druck-oben: #160c06; --eza-klein-druck-unten: #1e130b;
  --eza-suche-oben: #150d07;
  --eza-scheibe-licht: rgba(255, 236, 220, 0.06); --eza-scheibe-unten: #1f130b; --eza-scheibe-druck-oben: #170e07; --eza-scheibe-druck-unten: #22160d;
`

/** Retro: flach in den Farben der Darstellung, ohne Schatten und Verläufe */
const EZA_RETRO = `
  --eza-sf: 0, 0, 0;
  --eza-karte-oben: var(--lbf-card); --eza-karte-unten: var(--lbf-card);
  --eza-papier-hell: var(--lbf-card); --eza-papier: var(--lbf-card); --eza-papier-tief: var(--lbf-card); --eza-auch-unten: var(--lbf-card);
  --eza-text-2: var(--warm-gray); --eza-papier-text: var(--warm-gray);
  --eza-ok-text: var(--lbf-ok-text); --eza-ok-streifen: var(--lbf-ok-text); --eza-ok-streifen-oben: var(--lbf-ok-text); --eza-offen-streifen-oben: var(--lbf-akzent);
  --eza-kante: 0 0 0 1px rgba(var(--lbf-rot-rgb), 0.25);
  --eza-licht: 0 0 0 0 transparent; --eza-boden: 0 0 0 0 transparent; --eza-saum: transparent;
  --eza-tiefe-1: 0 0 0 0 transparent; --eza-tiefe-2: 0 0 0 0 transparent; --eza-tiefe-3: 0 0 0 0 transparent;
  --eza-gehoben: 0 0 0 0 transparent; --eza-gedrueckt: 0 0 0 0 transparent;
  --eza-korn: linear-gradient(transparent, transparent);
  --eza-plakat-licht: transparent; --eza-plakat-saum: transparent; --eza-vignette: transparent; --eza-zahl-saum: transparent; --eza-auf-hauch: transparent;
  --eza-probe-oben: var(--lbf-card); --eza-probe-unten: var(--lbf-card); --eza-probe-papier-oben: var(--lbf-card); --eza-probe-papier-unten: var(--lbf-card);
  --eza-kopf-mitte: var(--lbf-kopf); --eza-kopf-unten: var(--lbf-kopf); --eza-kopf-tief: var(--lbf-kopf); --eza-kopf-hell: var(--lbf-kopf); --eza-kopf-licht: transparent;
  --eza-rund-oben: var(--lbf-kopf-feld); --eza-rund-unten: var(--lbf-kopf-feld); --eza-rund-druck-oben: var(--lbf-kopf-feld); --eza-rund-druck-unten: var(--lbf-kopf-feld);
  --eza-rinne-oben: var(--lbf-kopf-feld); --eza-reiter-oben: var(--lbf-kopf-text); --eza-reiter-unten: var(--lbf-kopf-text);
  --eza-blatt-oben: var(--warm-bg); --eza-blatt-licht: transparent; --eza-blatt-schatten: 0, 0, 0;
  --eza-vor-oben: var(--lbf-akzent-grund); --eza-vor-unten: var(--lbf-akzent-grund); --eza-vor-rand: var(--lbf-akzent-grund);
  --eza-vor-druck-oben: var(--lbf-akzent-grund); --eza-vor-druck-unten: var(--lbf-akzent-grund); --eza-vor-sf: 0, 0, 0;
  --eza-klein-unten: var(--lbf-card); --eza-klein-druck-oben: var(--lbf-card); --eza-klein-druck-unten: var(--lbf-card);
  --eza-suche-oben: var(--lbf-card);
  --eza-scheibe-licht: transparent; --eza-scheibe-unten: var(--lbf-card); --eza-scheibe-druck-oben: var(--lbf-card); --eza-scheibe-druck-unten: var(--lbf-card);
`

export const EZA_CSS = `
.eza{ display: contents; }
.eza .bv{ ${EZA_HELL} }
[data-theme="dark"] .eza .bv{ ${EZA_DUNKEL} }
@media (prefers-color-scheme: dark){ :root:not([data-theme]) .eza .bv{ ${EZA_DUNKEL} } }
[data-theme="retro"] .eza .bv{ ${EZA_RETRO} }

/* ── Rahmen: Kopf, Knöpfe im Kopf, Reiter, Blatt ── */
/* Kopf: Licht von oben auf Höhe des Titels, nach unten ein tieferes Dunkelrot. Die ersten 20 px unter dem Rand
   (plus Statusleiste) bleiben genau --lbf-kopf. Das Licht ist an seiner eigenen Oberkante schon ganz durchsichtig
   (Mitte bei 42 % der Höhe, Radius 60 %, endet bei 70 % davon: 42 / 60 = 0,7), sonst stünde dort eine feine Kante. */
.eza .bv-kopf{
  background:
    radial-gradient(110% 60% at 28% 42%, var(--eza-kopf-licht) 0%, transparent 70%) 0 calc(env(safe-area-inset-top) + 20px) / 100% 100% no-repeat,
    linear-gradient(180deg, var(--lbf-kopf) 0, var(--lbf-kopf) calc(env(safe-area-inset-top) + 20px), var(--eza-kopf-mitte) 62%, var(--eza-kopf-unten) 100%);
  background-color: var(--lbf-kopf);
}
.eza .bv-titel b{ text-shadow: 0 1px 1px rgba(0, 0, 0, 0.3); }
.eza .bv .bv-rund{ background: linear-gradient(180deg, var(--eza-rund-oben) 0%, var(--eza-rund-unten) 100%);
  box-shadow: inset 0 1px 0 rgba(253, 232, 216, 0.13), inset 0 -1px 0 rgba(0, 0, 0, 0.22), 0 1px 2px rgba(0, 0, 0, 0.32), 0 6px 12px -6px rgba(0, 0, 0, 0.5);
  transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza .bv .bv-rund:active:not(:disabled){ transform: translateY(1px); background: linear-gradient(180deg, var(--eza-rund-druck-oben) 0%, var(--eza-rund-druck-unten) 100%);
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.38), 0 0.5px 0 rgba(253, 232, 216, 0.06); }
.eza .bv .bv-rund.hell{ color: var(--lbf-kopf); background: linear-gradient(180deg, var(--eza-reiter-oben) 0%, var(--eza-reiter-unten) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 1px rgba(0, 0, 0, 0.3), 0 5px 12px -4px rgba(0, 0, 0, 0.55); }
/* Reiter: eine eingelassene Rinne, der gewählte Reiter liegt erhaben darin */
.eza .bv .bv-reiter{ background: linear-gradient(180deg, var(--eza-rinne-oben) 0%, var(--lbf-kopf-feld) 100%);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.45), inset 0 -0.5px 0 rgba(253, 232, 216, 0.08), 0 0.5px 0 rgba(253, 232, 216, 0.06); }
.eza .bv .bv-reiter button[aria-selected="true"]{ color: var(--lbf-kopf); background: linear-gradient(180deg, var(--eza-reiter-oben) 0%, var(--eza-reiter-unten) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 1px rgba(0, 0, 0, 0.3), 0 5px 12px -4px rgba(0, 0, 0, 0.55); }
.eza .bv .bv-reiter button:not([aria-selected="true"]):active{ background: rgba(0, 0, 0, 0.14); }
/* Blatt: legt sich mit weichem Schatten über den Kopf (der Schatten fällt nach oben auf das Rot), oben ein feiner
   Lichtrand, Elfenbein wird nach unten zum Seitenton (unten also genau wie html/body) */
.eza .bv-blatt{ background: linear-gradient(180deg, var(--eza-blatt-oben) 0px, var(--warm-bg) 260px); background-color: var(--warm-bg);
  box-shadow: inset 0 1px 0 var(--eza-blatt-licht), 0 -1px 3px rgba(var(--eza-blatt-schatten), 0.45), 0 -12px 26px -6px rgba(var(--eza-blatt-schatten), 0.85);
  padding-top: 24px; }

/* ── Kopf: eine Zeile Zahlen, Trennlinien wie eingraviert; Zeile unter dem Titel (Stand, Herkunft, Zeit) ── */
.eza-zahlen{ display: flex; margin: 18px 0 0 56px; }
.eza-zahlen > div{ flex: 1 1 0; min-width: 0; padding: 0 0 0 14px;
  background:
    linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.32) 18%, rgba(0, 0, 0, 0.32) 82%, rgba(0, 0, 0, 0)) 0 0 / 1px 100% no-repeat,
    linear-gradient(180deg, rgba(253, 232, 216, 0), rgba(253, 232, 216, 0.16) 18%, rgba(253, 232, 216, 0.16) 82%, rgba(253, 232, 216, 0)) 1px 0 / 1px 100% no-repeat; }
.eza-zahlen > div:first-child{ padding-left: 0; background: none; }
.eza-zahlen b{ display: block; font-size: 30px; font-weight: 800; line-height: 1; letter-spacing: -0.01em; color: var(--lbf-kopf-text); text-shadow: 0 1px 1px rgba(0, 0, 0, 0.35); }
.eza-zahlen small{ display: block; margin-top: 6px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-kopf-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 359px){ .eza-zahlen{ margin-left: 0; } .eza-zahlen b{ font-size: 26px; } }
.eza-meta{ margin: 10px 0 0 56px; font-size: 13px; line-height: 1.35; color: var(--lbf-kopf-text-2); }
.eza-meta b{ font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--lbf-kopf-text); }
.eza-meta i{ font-style: italic; }
.eza-meta .p{ margin: 0 6px; opacity: 0.6; }

/* ── Abschnitte: rotes Section-Label, Anzahl daneben, Aktion rechts ── */
.eza-ab{ display: flex; align-items: baseline; gap: 8px; margin: 40px 2px 14px; }
.eza-ab.erst, .eza .bv-innen > .eza-ab:first-child, .eza .bv-innen > .eza-sektion:first-child > .eza-ab{ margin-top: 8px; }
.eza-ab h2{ margin: 0; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-akzent); }
.eza-ab em{ font-size: 12px; color: var(--eza-text-2); }
.eza-ab-rechts{ margin-left: auto; display: inline-flex; align-items: center; gap: 4px; align-self: center; }
.eza .eza-ab-tun{ font-size: 13px; font-weight: 700; color: var(--lbf-akzent); white-space: nowrap; padding: 12px 2px; margin: -12px 0; }
.eza .eza-ab-tun:active{ opacity: 0.7; }
/* Pfeile zum Blättern nur mit Maus (am Telefon wischt man) */
.eza-blaettern{ display: none; }
@media (hover: hover) and (pointer: fine){
  /* Negativer Rand: Die Pfeile machen den Abschnittskopf nicht höher als am Telefon */
  .eza-blaettern{ display: inline-flex; gap: 6px; margin: -10px 0 -10px 10px; }
  .eza .eza-blaettern button{ width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; color: var(--lbf-akzent);
    border: 1px solid rgba(var(--lbf-rot-rgb), 0.16); background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-klein-unten) 100%);
    box-shadow: var(--eza-licht), 0 1px 2px rgba(var(--eza-sf), 0.10), 0 4px 10px -5px rgba(var(--eza-sf), 0.22); }
  .eza .eza-blaettern button:disabled{ opacity: 0.35; box-shadow: none; }
  .eza .eza-blaettern svg.bv-i{ width: 18px; height: 18px; }
}
/* Abschnitte der Unterseiten (Abschnitt aus bausteine.tsx) im selben Stil */
.eza .bv-ab{ justify-content: flex-start; gap: 8px; margin: 32px 2px 12px; }
.eza .bv-ab.erst{ margin-top: 6px; }
.eza .bv-ab h2{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-akzent); }
.eza .bv-ab span{ font-size: 12px; font-style: italic; color: var(--eza-text-2); }

/* ── Aufmacher: die höchste Ebene der Seite ── */
.eza-auf{ position: relative; z-index: 1; border-radius: 20px; padding: 22px 20px 20px; overflow: hidden;
  background: radial-gradient(90% 120% at 100% 0%, var(--eza-auf-hauch) 0%, transparent 60%), linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%);
  background-color: var(--lbf-card);
  box-shadow: var(--eza-licht), var(--eza-boden), var(--eza-kante), var(--eza-tiefe-3); }
.eza-kicker{ font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-akzent); }
.eza-kicker .g{ color: var(--eza-text-2); }
/* Probe: eingelassen und gestrichelt, wie das Plakat einer Probe */
.eza-probe-marke{ display: inline-block; margin-left: 8px; padding: 1px 6px; border-radius: 6px; border: 1px dashed rgba(var(--lbf-rot-rgb), 0.45);
  background: var(--eza-papier); box-shadow: inset 0 1px 2px rgba(var(--eza-sf), 0.12); color: var(--lbf-akzent); vertical-align: 1px; }
.eza-auf-titel{ margin: 10px 0 0; font-size: 34px; line-height: 1.04; font-style: italic; font-weight: 700; letter-spacing: -0.015em; color: var(--lbf-text); overflow-wrap: anywhere; }
.eza-auf-titel .code{ color: var(--lbf-akzent); }
/* Einsatzort im Bericht: lange Adressen, also kleiner als ein Stichwort */
.eza-auf-titel.klein{ font-size: 24px; line-height: 1.15; letter-spacing: -0.005em; }
.eza-auf-zeile{ margin: 10px 0 0; font-size: 13px; font-style: italic; color: var(--eza-text-2); }
.eza-auf-tun{ display: flex; align-items: center; flex-wrap: wrap; gap: 8px 18px; margin-top: 20px; }
/* Große Zahl im Aufmacher (Stärke), eingeprägter Strich, Folgezeile mit kleinem Knopf */
.eza-gross{ display: block; margin-top: 8px; font-size: 48px; font-weight: 800; line-height: 1; letter-spacing: 0.01em; color: var(--lbf-akzent); }
.eza-unter{ display: block; margin-top: 8px; font-size: 12px; font-style: italic; color: var(--eza-text-2); }
.eza-strich{ height: 0; border-top: 0.5px solid rgba(var(--lbf-rot-rgb), 0.12); box-shadow: 0 1px 0 var(--eza-saum); margin: 18px 0 0; }
.eza-folge{ display: flex; align-items: center; gap: 12px; margin-top: 14px; }
.eza-folge > span{ flex: 1; min-width: 0; font-size: 15px; }
.eza-folge > span b{ color: var(--lbf-akzent); }
.eza-folge > span i{ display: block; font-size: 12px; color: var(--eza-text-2); margin-top: 2px; }
.eza-folge.umbruch{ flex-wrap: wrap; row-gap: 14px; }
.eza-folge.umbruch > span{ flex: 1 1 180px; }

/* „Auch laufend“: ein zweites Blatt, das unter dem Aufmacher hervorschaut */
.eza .eza-auch{ position: relative; z-index: 0; display: flex; align-items: center; gap: 10px; width: calc(100% - 24px); margin: -14px 12px 0; padding: 25px 16px 12px;
  border-radius: 0 0 16px 16px; font-size: 13px; color: var(--eza-text-2); text-align: left;
  background: linear-gradient(180deg, var(--eza-papier-tief) 0%, var(--eza-papier) 40%, var(--eza-auch-unten) 100%);
  box-shadow: var(--eza-kante), var(--eza-tiefe-1); transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza-auch > span{ flex: 1; min-width: 0; }
.eza-auch b{ color: var(--lbf-text); }
.eza-auch i{ color: var(--eza-papier-text); }
/* Zeit und „+2“ bleiben zusammen: Wird es eng, bricht die Zeile vor der Zeit um, nie mitten darin */
.eza-auch .n{ white-space: nowrap; }
.eza .eza-auch svg.bv-i{ margin-left: auto; width: 18px; height: 18px; color: var(--eza-papier-text); }
/* Leiser Weg unter dem Aufmacher („Person eintragen“) */
.eza .eza-plus{ display: flex; align-items: center; gap: 10px; min-height: 48px; margin: 14px 4px 0; font-size: 15px; font-weight: 700; color: var(--lbf-akzent); text-align: left; }
.eza .eza-plus:active{ opacity: 0.7; }
.eza .eza-plus:disabled{ opacity: 0.45; }
.eza .eza-plus + .eza-plus{ margin-top: 2px; }
.eza-plus > span{ min-width: 0; }
.eza-plus small{ display: block; margin-top: 1px; font-size: 12px; font-weight: 400; font-style: italic; color: var(--eza-text-2); }

/* ── Knöpfe: plastisch, sinken beim Druck ── */
.eza .eza-vor, .eza .bv .bv-vor, .eza .bv .ez-knopf{ color: #fff; background: linear-gradient(180deg, var(--eza-vor-oben) 0%, var(--eza-vor-unten) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 rgba(0, 0, 0, 0.22), 0 1px 2px rgba(var(--eza-vor-sf), 0.30), 0 6px 14px -5px rgba(var(--eza-vor-sf), 0.45);
  transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza .eza-vor{ min-height: 46px; padding: 0 20px; border-radius: 13px; font-size: 15px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.eza .eza-leise{ min-height: 46px; font-size: 15px; font-weight: 700; color: var(--lbf-akzent); display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.eza .eza-leise:active{ opacity: 0.7; }
.eza .eza-leise svg{ width: 18px; height: 18px; }
/* Kleiner Knopf: weiß und erhaben (auch die Knöpfe der Unterseiten); voll: wie der Hauptknopf */
.eza .eza-klein, .eza .bv .bv-knopf, .eza .bv .ez-mini{ color: var(--lbf-akzent); border: 1px solid rgba(var(--lbf-rot-rgb), 0.16);
  background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-klein-unten) 100%);
  box-shadow: var(--eza-licht), 0 1px 2px rgba(var(--eza-sf), 0.10), 0 4px 10px -5px rgba(var(--eza-sf), 0.22);
  transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza .eza-klein{ min-height: 40px; padding: 0 14px; border-radius: 11px; font-size: 14px; font-weight: 700; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; }
.eza .eza-klein svg{ width: 18px; height: 18px; }
.eza .eza-klein.voll, .eza .bv .ez-mini.voll{ color: #fff; border-color: var(--eza-vor-rand);
  background: linear-gradient(180deg, var(--eza-vor-oben) 0%, var(--eza-vor-unten) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 1px 2px rgba(var(--eza-vor-sf), 0.30), 0 6px 14px -5px rgba(var(--eza-vor-sf), 0.45); }
.eza .eza-vor:active:not(:disabled), .eza .eza-klein.voll:active:not(:disabled), .eza .bv .bv-vor:active:not(:disabled),
.eza .bv .ez-knopf:active:not(:disabled), .eza .bv .ez-mini.voll:active:not(:disabled){ transform: translateY(1px);
  background: linear-gradient(180deg, var(--eza-vor-druck-oben) 0%, var(--eza-vor-druck-unten) 100%);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.38), 0 0.5px 1px rgba(var(--eza-vor-sf), 0.25); }
.eza .eza-klein:not(.voll):active:not(:disabled), .eza .bv .bv-knopf:active:not(:disabled), .eza .bv .ez-mini:not(.voll):active:not(:disabled){ transform: translateY(1px);
  background: linear-gradient(180deg, var(--eza-klein-druck-oben) 0%, var(--eza-klein-druck-unten) 100%);
  box-shadow: inset 0 1px 2.5px rgba(var(--eza-sf), 0.14), 0 0.5px 0 var(--eza-saum); }
.eza .bv .bv-knopf:disabled, .eza .bv .ez-mini:disabled, .eza .eza-klein:disabled, .eza .eza-vor:disabled{ box-shadow: none; }
/* Leiste unten: die höchste Ebene, wie der Aufmacher */
.eza .bv-unten{ border-color: transparent; background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%); background-color: var(--lbf-card);
  box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-3); }

/* ── Suchfeld: eingelassen (Schatten innen oben), damit es sich von den erhabenen Karten unterscheidet ── */
.eza .bv-suche{ background: linear-gradient(180deg, var(--eza-suche-oben) 0%, var(--lbf-card) 55%); background-color: var(--lbf-card);
  border-color: rgba(var(--lbf-grau-rgb), 0.34); box-shadow: inset 0 1.5px 3px rgba(var(--eza-sf), 0.09), 0 1px 0 var(--eza-saum); }
.eza .bv .bv-suche:focus-within{ border-color: var(--lbf-akzent); }
/* Nur der eigene Knopf „Suche leeren“: das Kreuz des Browsers (Chrome blau, Safari grau) fällt weg */
.eza .bv-suche input::-webkit-search-cancel-button, .eza .bv-suche input::-webkit-search-decoration{ -webkit-appearance: none; appearance: none; }

/* ── Reihen mit Karten (seitlich wischen) ──
   Eine Reihe rollt seitlich und schneidet ab, was über sie hinausragt. Sie bekommt deshalb oben und unten so viel
   Luft, wie der weite Schatten reicht (Versatz + Unschärfe − Spreizung, 16 + 30 − 12 = 34 px), und gibt sie mit
   negativem Rand wieder ab; seitlich reicht sie bis an den Rand des Bildschirms. */
.eza .eza-reihe{ --rl: max(16px, env(safe-area-inset-left)); --rr: max(16px, env(safe-area-inset-right));
  display: flex; gap: 12px; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scroll-snap-type: x mandatory;
  scroll-padding: 0 var(--rr) 0 var(--rl); margin: -6px calc(-1 * var(--rr)) -36px calc(-1 * var(--rl)); padding: 6px var(--rr) 36px var(--rl);
  scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.eza .eza-reihe::-webkit-scrollbar{ display: none; }
.eza-leer{ margin: 0 2px; font-size: 13px; font-style: italic; color: var(--eza-text-2); line-height: 1.4; }

/* Karte: weißes Passepartout, das sich vom Elfenbein abhebt; das Plakat liegt darin */
/* Als Knopf: Inhalt von oben (Knöpfe zentrieren ihn sonst senkrecht, die Plakate stünden je nach Titel verschieden hoch) */
.eza .eza-karte{ flex: 0 0 160px; min-width: 0; scroll-snap-align: start; display: flex; flex-direction: column; justify-content: flex-start; align-items: stretch; border-radius: 16px; padding: 4px 4px 13px; text-align: left; color: var(--lbf-text);
  background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%); background-color: var(--lbf-card);
  box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-2); transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza .eza-karte > :not(.eza-plakat){ padding-left: 4px; padding-right: 4px; }
/* Plakat: warmes Papier mit Tiefe. Licht von oben links, zum Rand hin ein Ton tiefer (Vignette), ein feiner Schatten
   innen an der Oberkante wie unter einem Passepartout, dazu feines Korn. */
.eza-plakat{ position: relative; flex: none; height: 106px; border-radius: 12px; padding: 10px 11px 11px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
  background: var(--eza-korn), radial-gradient(130% 95% at 25% 0%, var(--eza-plakat-licht) 0%, transparent 58%),
    radial-gradient(140% 120% at 50% 40%, transparent 55%, var(--eza-vignette) 100%), linear-gradient(180deg, var(--eza-papier-hell) 0%, var(--eza-papier-tief) 100%);
  background-color: var(--eza-papier);
  box-shadow: inset 0 1px 2.5px rgba(var(--eza-sf), 0.12), inset 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.07), inset 0 -1px 0 var(--eza-plakat-saum); }
.eza-plakat .o{ font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--eza-papier-text); display: flex; justify-content: space-between; gap: 6px; white-space: nowrap; }
.eza-plakat .o .r{ color: var(--lbf-akzent); overflow: hidden; text-overflow: ellipsis; }
.eza-plakat .m{ display: block; }
/* Zahl wie in Papier gedrückt: ein Lichtsaum darunter */
.eza-plakat .z{ display: block; font-size: 40px; font-weight: 700; font-style: italic; line-height: 0.9; letter-spacing: -0.02em; color: var(--lbf-akzent); text-shadow: 0 1px 0 var(--eza-zahl-saum); white-space: nowrap; }
.eza-plakat .z.lang{ font-size: 30px; }
.eza-plakat .z small{ font-size: 12px; font-weight: 700; font-style: normal; letter-spacing: 0.12em; text-transform: uppercase; margin-left: 6px; color: var(--eza-papier-text); text-shadow: none; }
.eza-plakat .u{ display: block; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--eza-papier-text); margin-top: 6px; white-space: nowrap; }
/* Läuft: dasselbe Rot wie der Kopf, oben links Licht, unten rechts tiefer */
.eza-plakat.dunkel{ background: radial-gradient(120% 90% at 20% 0%, rgba(253, 232, 216, 0.09) 0%, transparent 60%), linear-gradient(165deg, var(--eza-kopf-hell) 0%, var(--lbf-kopf) 50%, var(--eza-kopf-tief) 100%);
  background-color: var(--lbf-kopf);
  box-shadow: inset 0 1px 0 rgba(253, 232, 216, 0.12), inset 0 -12px 22px -12px rgba(0, 0, 0, 0.45), inset 0 0 0 0.5px rgba(0, 0, 0, 0.3); }
.eza-plakat.dunkel .z{ color: var(--lbf-kopf-text); text-shadow: 0 1px 1px rgba(0, 0, 0, 0.4); }
.eza-plakat.dunkel .o, .eza-plakat.dunkel .u, .eza-plakat.dunkel .z small{ color: var(--lbf-kopf-text-2); }
.eza-plakat.dunkel .o .r{ color: var(--lbf-kopf-text); }
/* Probe: nicht erhaben, sondern ins Papier eingelassen; die Karte liegt flacher */
.eza .eza-karte.probe{ background: linear-gradient(180deg, var(--eza-probe-oben) 0%, var(--eza-probe-unten) 100%); box-shadow: var(--eza-kante), var(--eza-tiefe-1); }
.eza-plakat.probe{ background: linear-gradient(180deg, var(--eza-probe-papier-oben) 0%, var(--eza-probe-papier-unten) 100%); border: 1px dashed rgba(var(--lbf-rot-rgb), 0.38);
  box-shadow: inset 0 2px 5px rgba(var(--eza-sf), 0.12); }
.eza-plakat.ok .z{ color: var(--lbf-text); }
/* Abgelehnt: die eingetragene Zeit grau, nicht in Rot (läse sich wie „0 Stunden dabei“) */
.eza-plakat.grau .z{ color: var(--eza-papier-text); }
.eza-k-titel{ display: block; margin-top: 10px; font-size: 15px; font-weight: 700; line-height: 1.2; color: var(--lbf-text);
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.eza-k-zeile{ display: block; margin-top: 3px; font-size: 12px; font-style: italic; color: var(--eza-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.eza-k-tun{ display: block; margin-top: 6px; font-size: 12px; font-weight: 700; color: var(--lbf-akzent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.eza-k-tun.ok{ color: var(--eza-ok-text); }
.eza-k-tun.nein{ color: var(--lbf-fehler-text-2); }
.eza-k-tun.still{ color: var(--eza-text-2); font-style: italic; font-weight: 400; }

/* ── Werkzeuge der Führung: erhabene Scheiben ── */
.eza-werkzeuge{ display: grid; grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr)); gap: 4px; margin-top: 30px; }
.eza .bv-innen > .eza-werkzeuge:first-child{ margin-top: 4px; }
.eza .eza-wz{ width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 4px 0; font-size: 12px; font-weight: 700; line-height: 1.2; text-align: center; color: var(--lbf-text); }
.eza-wz > span{ max-width: 76px; }
.eza-wz i{ width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; color: var(--lbf-akzent); font-style: normal;
  background: radial-gradient(80% 60% at 50% 15%, var(--eza-scheibe-licht) 0%, transparent 70%), linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-scheibe-unten) 100%);
  background-color: var(--lbf-card);
  box-shadow: var(--eza-licht), inset 0 -1px 0 rgba(var(--lbf-rot-rgb), 0.06), 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.10), 0 1px 2px rgba(var(--eza-sf), 0.10), 0 8px 16px -7px rgba(var(--eza-sf), 0.28);
  transition: transform 90ms ease-out, box-shadow 90ms ease-out; }

/* ── Zeilen in Bündeln (Archiv, Weiteres, Stunden; auch die Flächen der Unterseiten) ──
   Eine weiße Karte, die wenig über dem Blatt liegt (flacher als Aufmacher und Reihenkarten). */
.eza-liste, .eza .bv-flaeche, .eza .bv-notiz{ border-radius: 16px; background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%);
  background-color: var(--lbf-card); box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-1); }
.eza-liste{ padding: 0 14px; }
.eza-liste + .eza-liste{ margin-top: 22px; }
.eza .eza-zl{ width: 100%; display: flex; align-items: center; gap: 14px; min-height: 56px; padding: 10px 0; border-bottom: 0.5px solid var(--eza-linie); position: relative; text-align: left; color: var(--lbf-text); }
.eza .eza-zl:last-child{ border-bottom: 0; }
.eza .eza-zl:focus-visible{ outline-offset: -2px; border-radius: 10px; }
.eza button.eza-zl:active:not(:disabled)::after{ content: ''; position: absolute; inset: 0 -14px; background: rgba(var(--lbf-grau-rgb), 0.08); box-shadow: inset 0 1px 2px rgba(var(--eza-sf), 0.06); pointer-events: none; }
.eza-liste > .eza-zl:first-child:active::after{ border-radius: 16px 16px 0 0; }
.eza-liste > .eza-zl:last-child:active::after{ border-radius: 0 0 16px 16px; }
.eza-liste > .eza-zl:only-child:active::after{ border-radius: 16px; }
.eza .eza-zl:disabled{ opacity: 0.45; cursor: not-allowed; }
/* Zeile zum Lesen (Zeiten im Bericht, Monate der Übersicht): ohne Pfeil, rechts der Wert */
.eza-zl.info .wert{ margin-left: auto; }
/* Bündel mit längeren Zeilen (Fahrten, Karte): Titel und kleine Zeile brechen um statt abgeschnitten zu werden */
.eza-liste.umbruch .eza-zl .tx b, .eza-liste.umbruch .eza-zl .tx small{ white-space: normal; overflow-wrap: anywhere; }
/* Kurze Teile der kleinen Zeile („Nr. 2026-0431“, „17:00 Uhr“) bleiben ganz; umgebrochen wird an „ · “ */
.eza-liste.umbruch .eza-zl .tx small .nw{ white-space: nowrap; }
/* Grün als Text dunkler als der Streifen (AA) */
.eza .ez-marke.bestaetigt, .eza .ez-marke.korrigiert{ color: var(--eza-ok-text); }
/* Aufgeklappt unter einer Zeile (Dazu gehört): die Zeilen und Felder von früher, bündig im Bündel */
.eza-zl-auf{ padding: 0 0 12px; border-bottom: 0.5px solid var(--eza-linie); }
.eza-zl-auf:last-child{ border-bottom: 0; }
.eza .eza-zl-auf .bv-z{ padding-left: 0; padding-right: 0; }
.eza .eza-zl-auf .bv-z + .bv-z::before{ left: 0; }
.eza .eza-zl-auf .ez-chips, .eza .eza-zl-auf .ez-eingabe-zeile{ padding-left: 0; padding-right: 0; }
.eza .eza-zl-auf .ez-leer{ padding: 10px 0; }
.eza-zl-auf > .bv-hinweis:first-child{ margin-top: 0; }
.eza-zl .tx{ flex: 1; min-width: 0; }
.eza-zl .tx b{ display: block; font-size: 15px; font-weight: 700; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.eza-zl.akzent .tx b{ color: var(--lbf-akzent); }
.eza-zl .tx small{ display: block; margin-top: 2px; font-size: 12px; font-style: italic; color: var(--eza-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.eza-zl .wert{ font-size: 15px; font-weight: 700; color: var(--lbf-akzent); white-space: nowrap; }
.eza-zl .wert.still{ color: var(--eza-text-2); font-weight: 400; font-style: italic; font-size: 13px; }
.eza .eza-zl > svg.pf{ width: 18px; height: 18px; color: var(--eza-text-2); transition: transform 120ms ease-out; }
.eza .eza-zl > svg.pf.auf{ transform: rotate(180deg); }
.eza-zl > .ic{ color: var(--lbf-akzent); display: grid; place-items: center; }
.eza-zl .ez-marke{ flex-shrink: 0; }
.eza-tag{ width: 34px; flex-shrink: 0; text-align: center; }
.eza-tag small{ display: block; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--eza-text-2); }
.eza-tag b{ display: block; font-size: 22px; font-style: italic; font-weight: 700; line-height: 1.05; color: var(--lbf-akzent); }
.eza-zl.aus .eza-tag b{ color: var(--eza-text-2); }
.eza .eza-monat{ display: flex; align-items: baseline; gap: 8px; width: 100%; margin: 22px 0 10px; padding: 0 2px; font-size: 15px; font-weight: 700; color: var(--lbf-text); text-align: left; }
.eza .eza-monat em{ font-size: 12px; font-weight: 400; color: var(--eza-text-2); }
.eza .eza-monat.erst{ margin-top: 4px; }
.eza-nach-feld{ margin-top: 16px; }
/* Übersicht: Telefon Bündel, Rechner Tabelle (ez-schmal/ez-breit aus EZ_CSS gelten auch für Bündel) */
@media (min-width: 760px){ .eza .eza-liste.ez-schmal{ display: none; } }
.eza .eza-monat svg.bv-i{ align-self: center; margin-left: auto; width: 18px; height: 18px; color: var(--eza-text-2); transform: rotate(180deg); }
.eza-suche{ margin-bottom: 4px; }
/* Archiv: zugeklappte Monate als ein Bündel, Abstand zum Monat davor bzw. zur Suche */
.eza-monate, .eza-monat-block + .eza-liste{ margin-top: 22px; }
.eza .eza-leer-suche{ margin-top: 14px; }
.eza .eza-monat > span{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.eza-fuss{ margin: 18px 2px 0; font-size: 12px; font-style: italic; color: var(--eza-text-2); line-height: 1.4; }

/* ── Anwesenheit: je Fahrzeug ein Bündel, Status als Streifen links ── */
.eza-gruppe{ border-radius: 16px; padding: 0 14px 0 0; overflow: hidden; background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-karte-unten) 100%);
  background-color: var(--lbf-card); box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-tiefe-2); }
.eza .eza-person{ display: flex; align-items: center; gap: 12px; position: relative; color: var(--lbf-text); }
.eza-person + .eza-person{ background: linear-gradient(var(--eza-linie), var(--eza-linie)) 24px 0 / calc(100% - 24px) 1px no-repeat; }
.eza-person::before{ content: ''; width: 3px; align-self: stretch; margin: 12px 0; border-radius: 0 2px 2px 0; flex-shrink: 0; background: linear-gradient(180deg, var(--eza-offen-streifen-oben) 0%, var(--lbf-akzent) 100%); }
.eza-person.ok::before{ background: linear-gradient(180deg, var(--eza-ok-streifen-oben) 0%, var(--eza-ok-streifen) 100%); }
.eza-person.aus::before{ background: var(--lbf-fehler-text-2); }
.eza-person.still::before{ background: rgba(var(--lbf-grau-rgb), 0.4); }
/* Die Zeile selbst ist der Knopf zum Eintrag; „Bestätigen“ steht daneben, nicht darin */
.eza .eza-person-tun{ flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 12px 0 12px 9px; text-align: left; color: inherit; }
.eza .eza-person-tun:focus-visible{ outline-offset: -2px; border-radius: 10px; }
.eza .eza-person:has(> button.eza-person-tun:active){ background-color: rgba(var(--lbf-grau-rgb), 0.07); }
.eza-person .tx{ flex: 1; min-width: 0; }
.eza-person .tx b{ display: block; font-size: 17px; font-style: italic; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
.eza-person .tx small{ display: block; margin-top: 3px; font-size: 12px; font-style: italic; color: var(--eza-text-2); line-height: 1.35; }
.eza-person .tx small .as{ color: var(--lbf-akzent); font-style: normal; font-weight: 700; }
.eza-person > .eza-klein{ margin: 12px 0; }
.eza-marke{ text-align: right; flex-shrink: 0; max-width: 46%; }
.eza-marke b{ display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: var(--eza-ok-text); }
.eza-marke.aus b{ color: var(--lbf-fehler-text-2); }
.eza-marke.offen b{ color: var(--lbf-akzent); }
.eza-marke.still b{ color: var(--eza-text-2); }
.eza-person .tx small.notiz{ font-style: normal; color: var(--lbf-text); }
/* Hauptknopf allein in einer Zeile (etwa „Ich war dabei“ unter „Noch kein Eintrag“) */
.eza-tun-zeile{ display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; margin-top: 16px; }
.eza-marke i{ display: block; margin-top: 2px; font-size: 11px; color: var(--eza-text-2); }
.eza-gruppe + .eza-fuss, .eza-gruppe + .eza-plus{ margin-top: 18px; }
.eza-gruppe-kopf{ display: flex; align-items: baseline; gap: 8px; margin: 36px 2px 12px; }
.eza-gruppe-kopf h2{ margin: 0; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--lbf-akzent); }
.eza-gruppe-kopf em{ margin-left: auto; font-size: 12px; color: var(--eza-text-2); }

/* ── Am Ende: leise Wege ── */
.eza-ende{ margin-top: 36px; display: flex; flex-wrap: wrap; gap: 6px 24px; align-items: baseline; padding: 0 2px; }
.eza .eza-ende button{ min-height: 44px; font-size: 14px; font-weight: 700; color: var(--lbf-akzent); }
.eza .eza-ende button.aus{ color: var(--eza-text-2); }
.eza .eza-ende button.gefahr{ color: var(--lbf-fehler-text-2); }
.eza .eza-ende button:active:not(:disabled){ opacity: 0.7; }
.eza .eza-ende button:disabled{ opacity: 0.45; }
.eza-ende i{ flex-basis: 100%; margin-top: -8px; font-size: 12px; color: var(--eza-text-2); }

/* ── Unterseiten: Felder eingelassen wie die Suche, Wahlknöpfe erhaben (gewählt: eingedrückt), Chips, Jahr im Kopf ── */
.eza .bv-eingabe{ background: linear-gradient(180deg, var(--eza-suche-oben) 0, var(--lbf-card) 26px); background-color: var(--lbf-card);
  border-color: rgba(var(--lbf-grau-rgb), 0.34); box-shadow: inset 0 1.5px 3px rgba(var(--eza-sf), 0.08), 0 1px 0 var(--eza-saum); }
.eza .bv-eingabe:focus{ border-color: var(--lbf-akzent); box-shadow: inset 0 1.5px 3px rgba(var(--eza-sf), 0.08), 0 0 0 1px var(--lbf-akzent); }
.eza .bv-eingabe.fehler{ border-color: var(--lbf-fehler-text-2); }
.eza .bv .bv-seg{ border-color: rgba(var(--lbf-rot-rgb), 0.16); background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-klein-unten) 100%); background-color: var(--lbf-card);
  box-shadow: var(--eza-licht), 0 1px 2px rgba(var(--eza-sf), 0.08), 0 3px 8px -5px rgba(var(--eza-sf), 0.2); transition: transform 90ms ease-out, box-shadow 90ms ease-out; }
.eza .bv .bv-seg[aria-pressed="true"]{ color: #fff; border-color: var(--eza-vor-rand); background: linear-gradient(180deg, var(--eza-vor-druck-oben) 0%, var(--eza-vor-unten) 100%);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35), 0 0.5px 0 var(--eza-saum); }
.eza .bv .bv-seg:active:not(:disabled){ transform: translateY(1px); }
.eza .bv .ez-chip{ border: 1px solid rgba(var(--lbf-rot-rgb), 0.16); background: linear-gradient(180deg, var(--eza-karte-oben) 0%, var(--eza-klein-unten) 100%); background-color: var(--lbf-card);
  box-shadow: var(--eza-licht), 0 1px 2px rgba(var(--eza-sf), 0.08); }
.eza .bv .ez-chip.vorschlag{ background: var(--eza-papier); border: 1px dashed rgba(var(--lbf-rot-rgb), 0.3); box-shadow: inset 0 1px 2px rgba(var(--eza-sf), 0.10); }
.eza .ez-jahr{ margin: 14px 0 0 56px; }
.eza .bv .ez-jahr button{ width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(180deg, var(--eza-rund-oben) 0%, var(--eza-rund-unten) 100%);
  box-shadow: inset 0 1px 0 rgba(253, 232, 216, 0.13), inset 0 -1px 0 rgba(0, 0, 0, 0.22), 0 1px 2px rgba(0, 0, 0, 0.32), 0 4px 10px -6px rgba(0, 0, 0, 0.5); }
.eza .bv .ez-jahr button:active:not(:disabled){ transform: translateY(1px); box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.38); }
.eza .bv .ez-jahr button:disabled{ box-shadow: none; }
.eza .ez-jahr + .eza-zahlen{ margin-top: 14px; }
@media (max-width: 359px){ .eza .ez-jahr{ margin-left: 0; } }
/* Wahlzeilen (Einstellungen „Wer trägt die Anwesenheit ein“): die Erklärung ganz lesen statt nach zwei Zeilen gekürzt */
.eza .bv .bv-wahl small{ display: block; -webkit-line-clamp: unset; line-clamp: none; overflow: visible; }
/* Probealarm: ins Papier eingelassen und gestrichelt wie das Plakat einer Probe */
.eza .ez-probe-band{ border: 1px dashed rgba(var(--lbf-rot-rgb), 0.38); background: linear-gradient(180deg, var(--eza-probe-papier-oben) 0%, var(--eza-probe-papier-unten) 100%);
  background-color: var(--eza-papier); box-shadow: inset 0 2px 5px rgba(var(--eza-sf), 0.12); margin-bottom: 18px; }
.eza .ez-geo{ background: var(--eza-papier); box-shadow: inset 0 1px 2px rgba(var(--eza-sf), 0.08); }
/* Probe-Marke im roten Kopf */
.eza-meta .eza-probe-marke{ margin-left: 0; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
.eza-meta b + .eza-probe-marke{ margin-left: 10px; }

/* ── Druckzustand: alles, was man drückt, sinkt ──
   1 px nach unten, der weite Schatten fällt weg, der enge bleibt. */
.eza button.eza-karte:active{ transform: translateY(1px); box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-gedrueckt); }
.eza button.eza-karte:active .eza-plakat{ filter: brightness(0.985); }
.eza .eza-auch:active{ transform: translateY(1px); box-shadow: var(--eza-kante), var(--eza-gedrueckt); }
.eza .eza-wz:active i{ transform: translateY(1px); background: linear-gradient(180deg, var(--eza-scheibe-druck-oben) 0%, var(--eza-scheibe-druck-unten) 100%);
  box-shadow: inset 0 1.5px 3px rgba(var(--eza-sf), 0.14), 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.10), 0 1px 0 var(--eza-saum); }

/* Mit Maus: Karten heben sich beim Überfahren etwas (nur Geräte mit echtem Zeiger) */
@media (hover: hover) and (pointer: fine){
  .eza button.eza-karte:hover:not(:active){ box-shadow: var(--eza-licht), var(--eza-kante), var(--eza-gehoben); }
  .eza button.eza-karte.probe:hover:not(:active){ box-shadow: var(--eza-kante), var(--eza-tiefe-2); }
  .eza .eza-wz:hover:not(:active) i{ box-shadow: var(--eza-licht), 0 0 0 0.5px rgba(var(--lbf-rot-rgb), 0.12), 0 1px 2px rgba(var(--eza-sf), 0.12), 0 12px 22px -8px rgba(var(--eza-sf), 0.32); }
  .eza button.eza-zl:hover:not(:disabled)::after{ content: ''; position: absolute; inset: 0 -14px; background: rgba(var(--lbf-grau-rgb), 0.05); pointer-events: none; }
}

/* Bewegung reduzieren: kein Versatz, nur die Schatten ändern sich */
@media (prefers-reduced-motion: reduce){
  .eza .bv *{ transition: none !important; }
  .eza .bv *:active, .eza .bv *:active > i{ transform: none !important; }
}

/* Mehr Kontrast gewünscht: Kanten statt weicher Schatten, Papier flach */
@media (prefers-contrast: more){
  .eza .eza-auf, .eza .eza-karte, .eza .eza-karte.probe, .eza .eza-liste, .eza .eza-gruppe, .eza .bv-flaeche, .eza .bv-notiz, .eza .eza-auch, .eza .bv .bv-seg, .eza .bv .ez-chip{
    box-shadow: none !important; border: 1px solid rgba(var(--lbf-rot-rgb), 0.35); }
  .eza .eza-plakat{ background: var(--eza-papier); }
  .eza .eza-plakat.dunkel{ background: var(--lbf-kopf); }
  .eza .bv{ --eza-text-2: var(--bv-text-2); --eza-papier-text: var(--bv-text-2); }
}

/* ── Rechner ── */
@media (min-width: 760px){
  .eza .bv-blatt{ padding-top: 32px; }
  .eza-zahlen{ margin-top: 20px; max-width: 560px; }
  .eza-zahlen b{ font-size: 34px; }
  .eza-auf{ padding: 28px 28px 26px; display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 24px; align-items: end; }
  .eza-auf > *{ grid-column: 1; }
  .eza-auf .eza-auf-tun{ grid-column: 2; grid-row: 1 / span 3; margin: 0; flex-wrap: nowrap; }
  .eza-auf-titel{ font-size: 44px; }
  .eza-auf-titel.klein{ font-size: 30px; }
  .eza-auf.zahl{ display: block; }
  .eza .eza-auch{ width: calc(100% - 32px); margin: -14px 16px 0; padding-left: 20px; padding-right: 20px; }
  /* Schweben: 20 + 34 − 14 = 40 px. Seitlich so viel Luft, wie das Blatt Rand hat (16 px): Der weite Schatten reicht
     18 px (30 − 12), bis auf 2 px also nicht gekappt. Ab 830 px Breite (auch mit Rollbalken) liegt neben der Spalte
     genug Platz für die vollen 18 px. */
  .eza .eza-reihe{ margin: -6px -16px -42px; padding: 6px 16px 42px; gap: 16px; scroll-padding: 0 16px; }
  .eza .eza-karte{ flex-basis: 184px; padding: 5px 5px 14px; }
  .eza-plakat{ height: 124px; }
  .eza-werkzeuge{ display: flex; flex-wrap: wrap; gap: 10px 34px; margin-top: 34px; padding: 0 4px; }
  .eza .eza-wz{ width: auto; flex-direction: row; gap: 12px; font-size: 14px; text-align: left; }
  .eza-wz > span{ max-width: none; }
  .eza-wz i{ width: 44px; height: 44px; }
  .eza-liste{ padding: 0 18px; }
  .eza .eza-zl:active::after, .eza .eza-zl:hover::after{ inset: 0 -18px; }
}
@media (min-width: 830px){
  .eza .eza-reihe{ margin-left: -18px; margin-right: -18px; padding-left: 18px; padding-right: 18px; scroll-padding: 0 18px; }
}
`
