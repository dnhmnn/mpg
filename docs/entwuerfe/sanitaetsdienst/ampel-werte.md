# Vitalwert-Ampel nach Alter: Vorgabewerte (Entwurf für P3)

Stand 19.12.2026. Status: **Entwurf, nicht ärztlich freigegeben.** Grundlage ist die Entscheidung des Owners vom
17.12.2026 (siehe `plan.md`, „Entscheidungen"): Die Ampel bleibt, richtet sich nach dem Alter (Rot bis Grün),
Responda bringt Vorgabewerte aus veröffentlichten Quellen mit, die ärztliche Leitung kann sie später anpassen
(„Ziele und Takte", P6). Zugesagt: ohne bekanntes Alter keine Farbe; Farbe immer mit Wort, nie allein; kein Einfluss
auf Stufe, Reihenfolge oder Sortierung der Tafel.

Alle Quellen wurden am 19.12.2026 abgerufen. Zahlen sind als Fakten übernommen; Texte und Tabellen der Quellen sind
nicht wörtlich wiedergegeben, sondern in eigene Tabellen übertragen. Geschützte Score-Bögen (z. B. NEWS2, PEWS-Bögen)
sind weder nachgebaut noch als Grundlage benutzt.

**Kurzfassung**

- 17 Altersgruppen, lückenlos, ohne Überlappung: Tag der Geburt, 1 Tag bis unter 1 Monat, dann Monats- und
  Jahresbänder nach Fleming 2011 (dort, wo eine Leitlinie eine andere Altersgrenze zieht, zusätzlich geteilt: 5 Jahre),
  ab 18 Jahren Erwachsene (Abschnitt 3).
- Regel: Grün ohne Wort; Gelb „niedrig" bzw. „hoch"; Rot „deutlich niedrig" bzw. „deutlich hoch". Bei Kindern für
  Herz- und Atemfrequenz nach Perzentilen gesunder Kinder (P10–P90 grün, P1–P10 und P90–P99 gelb, unter P1 und über
  P99 rot); sonst nach Schwellen aus Leitlinien (Abschnitt 2). **Grün nur innerhalb eines belegten Normal- oder
  Zielbereichs**; wo eine Seite nicht belegt ist, bleibt sie ohne Farbe.
- Am Original geprüft: 187 als Grenze verwendete Zahlen aus 15 Quellen (Abschnitt 1.3); nicht am Original prüfbar
  und nur verwendet, weil zwei unabhängige Quellen übereinstimmen: 2 Zahlen (Blutdruck 140/90 bei Kindern ab
  1 Jahr).
- Ohne Farbe bleiben unter anderem: Blutdruck unter 1 Monat; Grün beim Blutdruck aller Kinder; diastolischer
  Blutdruck nach unten; SpO₂ am Tag der Geburt; etCO₂ bei Kindern; Temperatur nach oben ab 6 Monaten und Grün bei
  der Temperatur ab 1 Monat; BZ unter 1 Monat; GCS unter 2 Jahren (Abschnitt 4.10).
- Wichtigste offene Punkte für die ärztliche Leitung: Anteil Gelb bei gesunden Kindern (18 %), Sprung an der
  Grenze 18 Jahre, Temperatur nach oben, rote Stufe nach unten bei Erwachsenen (HF, AF), SpO₂-Rot bei Erwachsenen
  (unter 85 statt heute unter 90), GCS bei Kleinkindern (Abschnitt 7).

---

Umgesetzt am 25.12.2026 in `src/lib/vitalAmpel.ts`. Der Test `src/lib/__tests__/vitalAmpel.test.ts` liest die Tabellen
4.1 bis 4.3 und 6.2 bis 6.4 aus dieser Datei: Eine Zahl ändert man an beiden Stellen, sonst schlägt er an. Offene Fragen
der Liste 7.4 sind so umgesetzt, wie die Spalte „Vorschlag dieses Entwurfs“ es sagt.

## 1. Was am Original geprüft wurde

### 1.1 Quellen und Zugriff

| Kürzel | Quelle (Kurzform) | Was daraus verwendet wird | Zugriff am 19.12.2026 | Status |
|---|---|---|---|---|
| F1 | Fleming et al. 2011, Web-Anhang | HF (Web Table 5) und AF (Web Table 4), P1/P10/P90/P99, 13 Altersbänder | Autorenfassung des Web-Anhangs im Oxford Research Archive (ORA), PDF, 17 S., Tabellen auf S. 12; zusätzlich als Bild der Seite 12 gegengelesen | am Original geprüft (Autorenfassung) |
| F2 | Fleming et al. 2011, Hauptartikel | Methode (wach/schlafend, Messart, Bildung der Altersbänder) | Autorenfassung im ORA | am Original geprüft (Autorenfassung) |
| W1 | Wiedergabe von F1 in Paediatr Anaesth 2022 (PMC9355312), Tab. 1 | nur Gegenprobe: P50 und P10 der HF für 10 Altersbänder | PMC-Volltext | Gegenprobe, stimmt in allen 20 Zahlen mit F1 überein |
| R1 | Resuscitation Council UK (RCUK), Paediatric Life Support Guidelines 2025 (veröffentlicht 27.10.2025; nennt ERC 2025 PLS als Grundlage) | Tab. 1 (P5/P10 systolisch; Normalbereich HF/AF mit 18 Jahren), Tab. 2 (SpO₂ 90–93 % und unter 90 %), SpO₂-Ziel 94–98 %, Erwärmen unter 35 °C | HTML-Seite und PDF-Fassung derselben Seite (beide gelesen, Tab. 1 in beiden gleich) | am Original geprüft (RCUK-Fassung); das ERC-Original selbst war nicht abrufbar |
| R2 | RCUK, Newborn resuscitation and support of transition 2025 (nennt ERC 2025 NLS) | Temperatur 36,5–37,5 °C; SpO₂-Zielwerte je Minute nach der Geburt; HF unter 100 und unter 60 (nur Gegenprobe) | HTML | am Original geprüft (RCUK-Fassung) |
| R3 | RCUK, First Aid Guidelines 2025 (nennt ERC 2025 First Aid) | BZ unter 70 mg/dl (4,0 mmol/l) behandeln; SpO₂ 94–98 % | HTML | am Original geprüft |
| R4 | RCUK, Post-resuscitation care 2025 (nennt ERC-ESICM 2025) | Normokapnie 4,7–6,0 kPa (35–45 mmHg) | HTML | am Original geprüft |
| R5 | RCUK, Special circumstances 2025 (nennt ERC 2025) | Hypothermie Stadium I 35–32 °C | HTML | am Original geprüft |
| R6 | RCUK, Adult advanced life support 2025 | Hypotonie z. B. systolisch unter 90 mmHg als Schockzeichen | HTML | am Original geprüft |
| N1 | NICE NG143 Fever in under 5s (2019, aktualisiert 26.11.2021) | unter 3 Monaten ≥ 38 °C hohes Risiko; 3 bis 6 Monate ≥ 39 °C mindestens mittleres Risiko; ab 6 Monaten Temperaturhöhe allein nicht werten | HTML | am Original geprüft |
| N2 | NICE NG254 Suspected sepsis in under 16s (19.11.2025) | unter 36 °C (unter 5 J hohes, ab 5 J mittleres bis hohes Risiko); SpO₂ unter 90 % hohes Risiko; HF/AF-Schwellen nur zum Vergleich | HTML, Tab. 1–3 | am Original geprüft |
| N3 | NICE NG253 Suspected sepsis in people aged 16 or over (19.11.2025, aktualisiert 23.09.2026), Tab. 1 (außerhalb des Krankenhauses) | Erwachsene: HF 91–130 / über 130; AF 21–24 / ab 25; RR sys 91–100 / bis 90; Temperatur unter 36 °C | HTML | am Original geprüft |
| N4 | NICE NG136 Hypertension in adults (2019, aktualisiert 26.02.2026) | 140/90 mmHg (Hypertonie in der Praxis); 180/120 mmHg (schwere Hypertonie) | HTML | am Original geprüft |
| N5 | NICE NG232 Head injury (18.05.2023) | GCS 15 normal, unter 15 eingeschränkt, 8 oder weniger Koma; pädiatrische GCS bei präverbalen Kindern | HTML | am Original geprüft |
| D1 | ADA Standards of Care in Diabetes 2026, Abschnitt 6 (Diabetes Care 2026;49 Suppl 1:S132) | Hypoglykämie Stufe 1 unter 70, Stufe 2 unter 54 mg/dl | PMC-Volltext, Tab. 6.4 | am Original geprüft |
| D2 | ADA Standards of Care in Diabetes 2026, Abschnitt 2 (Diabetes Care 2026;49 Suppl 1:S27) | 2-h-Wert 140–199 mg/dl (gestörte Glukosetoleranz); Gelegenheitswert ≥ 200 mg/dl mit Symptomen; gilt auch für Kinder | PMC-Volltext, Tab. 2.1 und 2.2 | am Original geprüft |
| B1 | BTS-Leitlinie Sauerstoff bei Erwachsenen 2017, Zusammenfassung (BMJ Open Respir Res 2017;4:e000170) | Zielbereich 94–98 %; 88–92 % bei Risiko für Hyperkapnie; unter 85 % Reservoirmaske und dringliche Beurteilung | PMC-Volltext | am Original geprüft |
| A1, A2 | AAP 2017 Blutdruck bei Kindern, wiedergegeben in Pediatrics 2019 (PMC6564054, Tab. 1) und J Clin Hypertens 2018 (PMC8031116, Tab. 1) | Stufe-2-Hypertonie ≥ 140/90 mmHg ab 1 Jahr (unabhängig vom Perzentil), ab 13 Jahren feste Grenzen 130/80 und 140/90 | PMC-Volltexte | **nicht am Original prüfbar** (AAP-Seite gesperrt); zwei unabhängige Quellen übereinstimmend |

### 1.2 Nicht erreichbar oder bewusst nicht verwendet

- **Verlagsfassungen** von F1 (Lancet, PMC, Europe PMC): hinter Bot-Schutz (Rechenaufgabe bzw. Captcha), nicht
  umgangen. Geprüft wurde die Autorenfassung im ORA (`Fleming2011_Lancet_Webappendix.pdf`, vom ORA als „Accepted
  manuscript" geführt). Die unabhängige Wiedergabe W1 stimmt in 20 von 20 verglichenen Zahlen überein.
- **ERC 2025 im Original** (Resuscitation 2025;215 Suppl 1; resuscitationjournal.com, cprguidelines.eu → erc.edu):
  gesperrt bzw. Bot-Schutz. Verwendet sind die RCUK-Fassungen, die die ERC-Leitlinien 2025 als Grundlage nennen. Ob
  jede Zahl mit dem ERC-Text übereinstimmt, ist **nicht** geprüft (Abschnitt 7).
- **AAP 2017 im Original** (publications.aap.org): Bot-Schutz. Nur über A1 und A2 verwendet.
- **ESH 2016** (Kinder-Blutdruck, Europa), **ACC/AHA/HRS 2018** (Bradykardie unter 50/min), **AAP 2021**
  (Fieber ≥ 38,0 °C bei Säuglingen): im erlaubten Netz nicht am Original abrufbar; nicht verwendet. Für
  ACC/AHA/HRS 2018 fand sich nur eine Wiedergabe (C1, „häufig verwendete einfache Schwelle unter 50/min" für eine
  Sinusknotenerkrankung) – eine zweite unabhängige Quelle fehlt, daher keine Grenze.
- **Normale Körpertemperatur Erwachsener nach Messort** (G1, systematische Übersicht 2019): über ein Abrufwerkzeug am
  PMC-Volltext gelesen (Zahlen wörtlich zitiert), nur als Option in 7.1 Nr. 7, nicht verwendet (gilt nur für
  Erwachsene und verlangt den Messort).
- **Fleming, Zeile „Birth"** (HF: 90/107/148/164): in F1 vorhanden und geprüft, aber nicht verwendet; „Birth" ist
  laut F1 die unmittelbare Neugeborenenzeit, kein abgegrenztes Altersintervall (Begründung in 7.3).
- **Normalbereiche HF/AF der ERC/RCUK-Tabelle 1 für Kinder** (z. B. HF 110–180 mit 1 Monat): nicht verwendet; für
  Kinder gilt nur Fleming („Fleming und ERC nicht mischen"). Die Spalte „18 Jahre" dient nur für Erwachsene.
- **NICE-Schwellen für HF und AF bei Kindern** (NG143, NG254): nicht als Ampelgrenze verwendet, weil sie Risiken bei
  Fieber bzw. Sepsisverdacht beschreiben, keine Normalbereiche. Sie stehen zum Vergleich in 4.1 und 4.2.
- **NEWS2** (Royal College of Physicians): geschützter Bogen, nicht nachgebaut; NG253 verweist im Krankenhaus darauf,
  verwendet ist ausschließlich Tab. 1 von NG253 (außerhalb des Krankenhauses), die eigene Zahlen nennt.

### 1.3 Zahl der am Original geprüften Zahlen

Gezählt sind Zahlen, die in Abschnitt 4 als Grenze oder Bereichsende eingehen.

| Quelle | verwendete Zahlen | Anzahl |
|---|---|---|
| F1 Web Table 5 (HF) | P1, P10, P90, P99 × 13 Zeilen | 52 |
| F1 Web Table 4 (AF) | P1, P10, P90, P99 × 13 Zeilen | 52 |
| R1 Tab. 1 | P5 und P10 systolisch × 6 Altersstützstellen; HF 60/100 und AF 12/20 (18 Jahre) | 16 |
| R1 Text und Tab. 2 | SpO₂ 94, 98, 90, 93; 35 °C | 5 |
| R2 | 36,5 und 37,5 °C; SpO₂ 70, 75, 80, 85, 85, 95 % und 3/5/10 min (nur Begründung „keine Farbe am Tag 0") | 11 |
| R3 | 70 mg/dl, 4,0 mmol/l; SpO₂ 94–98 % | 4 |
| R4 | 35, 45 mmHg; 4,7, 6,0 kPa | 4 |
| R5 | 35 °C (Stadium I 35–32 °C) | 2 |
| R6 | 90 mmHg | 1 |
| N1 | 38 °C (unter 3 Mo), 39 °C (3–6 Mo), 6 Monate | 3 |
| N2 | 36 °C; SpO₂ 90 % (Tab. 1 und 2) | 3 |
| N3 | 91, 130 (HF); 21, 24, 25 (AF); 90, 91, 100 (RR sys); 36 °C | 9 |
| N4 | 140, 90; 180, 120 mmHg | 4 |
| N5 | 15; 8; 9–12; 13–15; unter 1 Jahr pädiatrische GCS | 6 |
| D1 | 70 mg/dl (3,9 mmol/l), 54 mg/dl (3,0 mmol/l) | 4 |
| D2 | 140, 199 mg/dl (7,8, 11,0 mmol/l); 200 mg/dl (11,1 mmol/l) | 6 |
| B1 | 94, 98, 88, 92, 85 % | 5 |
| **Summe** | | **187** |

Nicht mitgezählt sind Zahlen, die am Original gelesen wurden, aber nur zum Vergleich oder als Gegenprobe dienen
(F1 Zeile „Birth", R1 MAD und Normalbereiche HF/AF für Kinder, R2 HF 100 und 60/min, NICE-Vergleichswerte für HF,
AF und SpO₂ in 4.1, 4.2, 4.5, W1). Nicht am Original prüfbar und verwendet: **2** (140 und 90 mmHg bei Kindern ab
1 Jahr, A1/A2).

### 1.4 Zweite Prüfung (Gutachterblick, 19.12.2026)

Nach dem ersten vollständigen Vorschlag wurde jede Messgröße erneut gegen das Original gelesen; Ergebnis und
Korrekturen:

- **HF/AF (F1):** Beide Tabellen maschinell aus dem PDF-Text gelesen und zusätzlich mit dem Bild von S. 12
  verglichen; je Messgröße mehr als drei Zellen einzeln nachgelesen (HF 0–3 Mo 107/123/164/181, HF 3–4 J P90 123,
  HF 12–15 J P25 69, AF 4–6 J 17/20/27/29, AF 15–18 J 11/13/19/22). Das Vorwissen aus dem verlorenen Lauf
  (HF 0–3 Mo 107/123/133/143/154/164/181) ist bestätigt; alle Tabellen dieses Entwurfs sind aus dem Original-Text
  erzeugt, nicht aus dem Gedächtnis. W1 bestätigt 20 Zahlen unabhängig. Ein Prüfskript hat alle 32 Tabellenzeilen
  in 4.1/4.2 und alle 26 Prüffallzeilen in 6.2/6.3 gegen die aus dem PDF gelesenen Werte verglichen: 0 Abweichungen.
- **Blutdruck (R1):** Tab. 1 in HTML und PDF gelesen, gleich (P5: 50/70/73/75/80/90; P10: 55/75/77/80/85/105).
  Zellen 1 Monat, 10 Jahre, 18 Jahre einzeln nachgelesen. Einheit mmHg; Perzentil für die 50. Größenperzentile.
- **SpO₂ (R1, N2, B1):** 90–93 %/unter 90 % (R1 Tab. 2, „unter Raumluft"), 94–98 % (R1 Text), unter 90 % (N2 Tab. 1
  und 2), unter 85 % (B1) nachgelesen. Einheit %.
- **etCO₂ (R4):** 4,7–6,0 kPa = 35–45 mmHg nachgelesen; Umrechnung 1 kPa = 7,50 mmHg bestätigt (4,7 × 7,5 = 35,3;
  6,0 × 7,5 = 45). Die Quelle meint den **arteriellen** CO₂-Partialdruck (Abschnitt 7).
- **Temperatur (R1, R2, R5, N1, N2, N3):** 36,5–37,5 °C (R2), unter 36 °C (N2 Tab. 1–3, N3 Tab. 1, tympanal bei
  N2 Tab. 2/3 und N3), 35 °C (R1, R5), 38 °C/39 °C (N1 1.2.12/1.2.13, N2 Tab. 1) nachgelesen. Einheit °C.
- **BZ (D1, D2, R3):** 70/54 mg/dl mit 3,9/3,0 mmol/l (D1 Tab. 6.4), 140–199 mg/dl mit 7,8–11,0 mmol/l (D2
  Tab. 2.2), 200 mg/dl mit 11,1 mmol/l (D2 Tab. 2.1), 70 mg/dl mit 4,0 mmol/l (R3) nachgelesen. Responda speichert
  mg/dl; R3 setzt 4,0 mmol/l mit 70 mg/dl gleich (genau wären 72 mg/dl), D1 70 mg/dl mit 3,9 mmol/l; verwendet ist
  70 mg/dl.
- **GCS (N5):** 15, unter 15, 8 oder weniger, 9–12, 13–15, pädiatrische GCS bei präverbalen Kindern und unter
  1 Jahr nachgelesen.
- **Erwachsene (N3, N4, R1 18 J, B1):** Grenzen einzeln nachgelesen. NG253 Tab. 1 gilt ab 16 Jahren in Gemeinde
  und Gewahrsam; für Krankenhaus, akute Psychiatrie und Rettungsdienst verweist NG253 auf NEWS2 (nicht verwendet).
  Der Sanitätsdienst liegt dazwischen (7.1 Nr. 15).
- **Altersgrenzen:** Liste in 3.1 maschinell auf Lücken und Überlappungen geprüft (jede Gruppe beginnt, wo die
  vorige endet; halboffene Intervalle). **Korrigiert:** Die Fleming-Zeile 4–6 J wurde in 4 bis unter 5 und 5 bis
  unter 6 Jahre geteilt, weil NICE (N2) bei der Temperatur an der Grenze 5 Jahre wechselt. **Korrigiert:** Die
  Neugeborenengruppe endet bei 1 Monat (nicht bei 28 Tagen), weil die Blutdrucktabelle R1 bei 1 Monat beginnt und
  das Formular Monate kennt; die AELRD-Angaben „1–7 Tg" und „8–28 Tg" liegen vollständig darin.
- **Sprünge zwischen Nachbargruppen:** in 7.2 aufgelistet (größter Sprung an der Grenze 18 Jahre).
- **Verworfen** nach der zweiten Prüfung: Hagedoorn 2019 (PALS-Grenze unter 90 mmHg ab etwa 10–12 Jahren) – nicht
  am Original geprüft und durch R1 Tab. 1 abgedeckt; ein grüner Bereich für den Blutdruck von Kindern bis 139 mmHg –
  würde bei Kleinkindern eine Stufe-2-Hypertonie grün zeigen (Begründung 4.3); NICE-Sepsis-Schwellen als
  HF/AF-Grenzen für Kinder (7.3); Fieber ≥ 38,0 °C als Gelb ab 6 Monaten – im erlaubten Netz keine Leitlinie mit
  dieser Zahl am Original gefunden (7.1, Entscheidung).

---

## 2. Die Regel

### 2.1 Drei Stufen, vier Wörter

| Stufe | Farbe | Wort (immer angezeigt) | Bedeutung |
|---|---|---|---|
| unauffällig | Grün | – (kein Wort) | im belegten Normal- oder Zielbereich für dieses Alter |
| auffällig | Gelb | „niedrig" bzw. „hoch" | außerhalb des Normalbereichs, aber nicht jenseits der „deutlich"-Grenze |
| deutlich auffällig | Rot | „deutlich niedrig" bzw. „deutlich hoch" | jenseits der äußeren Grenze (seltener Wert bei Gesunden bzw. Leitlinie: hohes Risiko, schwer, sofort handeln) |
| keine Aussage | keine | – (ggf. Hinweis, z. B. „Alter fehlt") | Alter unbekannt, Alter zu ungenau, oder für diesen Messwert und dieses Alter keine belastbare Grenze |

Grundsätze:

1. **Ohne bekanntes Alter keine Farbe** (zugesagt). Es bleibt die heutige Eingabeprüfung (Grenzen `min`/`max` im
   Katalog, Hinweis „ungewöhnlich, bitte prüfen").
2. **Farbe nie allein** (zugesagt): Gelb und Rot immer mit Wort; Grün ohne Wort (Grün ist der Normalfall).
3. **Kein Einfluss** auf Ersteinschätzung, Stufe, Reihenfolge, Sortierung oder Erinnerungen (zugesagt; `plan.md`
   Abschnitt 5). Die Ampel ist eine Lesehilfe am Messwert, keine Bewertung des Patienten.
4. **Grün nur in einem belegten Bereich.** Grün braucht eine belegte Grenze auf beiden Seiten. Ist nur eine Seite
   belegt, bekommen Werte auf der belegten Seite Gelb/Rot, alle anderen keine Farbe. Begründung: Ein grüner Wert wird
   als „in Ordnung" gelesen; ohne Beleg wäre das eine Aussage, die Responda nicht machen kann.
5. **Keine Mischung von Quellen in einer Grenze.** Jede einzelne Zahl stammt aus genau einer Quelle; verschiedene
   Quellen nur für verschiedene Stufen oder Seiten, und dann ausdrücklich so vermerkt.

### 2.2 Art A: Perzentilen gesunder Kinder (HF, Puls, AF; 0 bis unter 18 Jahre)

| Bereich | Stufe |
|---|---|
| Wert unter P1 | Rot „deutlich niedrig" |
| P1 ≤ Wert < P10 | Gelb „niedrig" |
| P10 ≤ Wert ≤ P90 | Grün |
| P90 < Wert ≤ P99 | Gelb „hoch" |
| Wert über P99 | Rot „deutlich hoch" |

Begründung: Fleming 2011 (F1, F2) ist die einzige gefundene systematische Übersicht mit Perzentilen gesunder Kinder
von der Geburt bis 18 Jahre, und sie gibt genau P1, P10, P25, P50, P75, P90, P99 in 13 Altersbändern an. Die Autoren
empfehlen ausdrücklich, aus diesen Perzentilen Grenzen passend zum Einsatzbereich zu wählen (F2, Diskussion). Mit
P10/P90 und P1/P99 werden die angebotenen Randperzentilen ohne eigene Rechnung genutzt. Folge, die die ärztliche
Leitung kennen muss: Bei gesunden, ruhigen Kindern sind rechnerisch 80 % grün, 18 % gelb und 2 % rot (7.1).

### 2.3 Art B: Schwellen aus Leitlinien (alle übrigen Messwerte; Erwachsene)

- Grün: belegter Normal- oder Zielbereich (z. B. Normothermie beim Neugeborenen, SpO₂-Ziel 94–98 %, GCS 15).
- Gelb: die Leitlinie nennt den Wert auffällig, leicht, mittleres Risiko oder unter dem Zielbereich.
- Rot: die Leitlinie nennt den Wert schwer, hohes Risiko oder verlangt sofortiges Handeln.

### 2.4 Blutdruck bei Kindern (1 Monat bis unter 18 Jahre)

- Rot „deutlich niedrig": systolisch unter P5 für das Alter. Beleg R1: P5 ist das Mindestziel bei der
  Kreislauftherapie; R1 setzt Hypotonie mit „unter P5 für das Alter" gleich (z. B. Herzdruckmassage bei plötzlicher
  Hypotonie unter P5 im OP).
- Gelb „niedrig": P5 bis unter P10. Beleg R1: nach Wiederbelebung systolisch und mittlerer Druck über P10.
- P10 und darüber: keine Farbe (kein Grün), weil die obere Normgrenze von der Körpergröße abhängt und Responda die
  Größe nicht kennt; Ausnahme: ab 1 Jahr ≥ 140 mmHg Gelb „hoch" (A1/A2).
- Hypotonie ist bei Kindern ein spätes Zeichen; R1 betont, dass kein einzelner Wert Kreislaufversagen anzeigt. Das
  gehört als fester Hinweis zur Anzeige (7.1).

### 2.5 Exakte Grenzen

- Intervalle sind so geschrieben, wie sie gemeint sind: „unter X" heißt < X, „ab X" heißt ≥ X, „X–Y" heißt X ≤ Wert ≤ Y.
- HF, Puls, AF, Blutdruck, SpO₂, etCO₂, BZ, GCS sind ganze Zahlen; Temperatur hat eine Nachkommastelle. Eine
  Eingabe mit Komma wird wie heute in `bewerten()` gelesen (`,` → `.`). Bei der Temperatur sind die Bereiche mit
  einer Nachkommastelle geschrieben, gemeint sind lückenlose Grenzen: Grün 36,5–37,5 heißt 36,5 ≤ T ≤ 37,5, Gelb
  37,6–37,9 heißt 37,5 < T < 38,0, Rot „ab 38,0" heißt T ≥ 38,0; ebenso unten (Gelb 36,0–36,4 heißt 36,0 ≤ T < 36,5).
  Ein Wert wie 37,55 fällt so eindeutig in Gelb, ohne Rundung.
- Blutdruck-Perzentilen werden linear im Alter (in Jahren, Tage/365,25) zwischen den Stützstellen 1 Monat (1/12),
  1, 2, 5, 10 und 18 Jahre interpoliert (R1: „Zwischenwerte verwenden") und auf ganze mmHg gerundet (ab ,5 auf).
- Ein Wert außerhalb der heutigen Eingabeprüfung (`min`/`max`) bekommt keine Farbe, nur den Prüfhinweis.

---

## 3. Altersgruppen

### 3.1 Gruppen

Halboffene Intervalle: „von" gehört dazu, „bis unter" nicht. Monate und Jahre sind Kalendermonate bzw. -jahre ab
dem Geburtsdatum (vollendete Monate/Jahre).

| ID | Gruppe | von (inkl.) | bis unter | Fleming-Zeile (HF/AF) | Besonderheit |
|---|---|---|---|---|---|
| N0 | Tag der Geburt | 0 Tage | 1 Tag | 0–3 Mo | SpO₂ ohne Farbe; sonst wie N1 |
| N1 | Neugeborene | 1 Tag | 1 Monat | 0–3 Mo | Temperatur nach Neugeborenen-Bereich; BZ ohne Farbe; Blutdruck ohne Farbe |
| S1 | Säuglinge | 1 Monat | 3 Monate | 0–3 Mo | Temperatur ≥ 38 °C rot |
| S2 | Säuglinge | 3 Monate | 6 Monate | 3–6 Mo | Temperatur ≥ 39 °C gelb |
| S3 | Säuglinge | 6 Monate | 9 Monate | 6–9 Mo | |
| S4 | Säuglinge | 9 Monate | 12 Monate | 9–12 Mo | |
| K1 | Kleinkinder | 12 Monate | 18 Monate | 12–18 Mo | Blutdruck 140/90 ab hier |
| K2 | Kleinkinder | 18 Monate | 24 Monate | 18–24 Mo | |
| K3 | Kinder | 2 Jahre | 3 Jahre | 2–3 J | GCS mit Farbe ab hier |
| K4 | Kinder | 3 Jahre | 4 Jahre | 3–4 J | |
| K5 | Kinder | 4 Jahre | 5 Jahre | 4–6 J | Temperatur unter 36 °C rot |
| K6 | Kinder | 5 Jahre | 6 Jahre | 4–6 J | Temperatur unter 36 °C gelb, unter 35 °C rot |
| K7 | Kinder | 6 Jahre | 8 Jahre | 6–8 J | |
| K8 | Kinder | 8 Jahre | 12 Jahre | 8–12 J | |
| J1 | Jugendliche | 12 Jahre | 15 Jahre | 12–15 J | |
| J2 | Jugendliche | 15 Jahre | 18 Jahre | 15–18 J | |
| E | Erwachsene | 18 Jahre | – | – | eigene Werte (Abschnitt 5) |

Prüfung auf Lücken und Überlappung: Jede Zeile beginnt genau dort, wo die vorige endet (0 Tage → 1 Tag → 1 Monat → 3
→ 6 → 9 → 12 → 18 → 24 Monate = 2 Jahre → 3 → 4 → 5 → 6 → 8 → 12 → 15 → 18 Jahre → offen). Die Fleming-Bänder
sind in F1 als „0–3m", „3–6m" usw. ohne Angabe angegeben, ob die Grenze dazugehört; hier gilt einheitlich „von bis
unter".

### 3.2 Alter bestimmen

In dieser Reihenfolge:

1. **Geburtsdatum** (`gebdatum`) und Zeitpunkt der Messung (Erstbefund-, Übergabe- bzw. Verlaufszeit; ersatzweise
   Einsatzdatum) → genaues Alter in Tagen, vollendeten Monaten und Jahren → genau eine Gruppe.
2. **Alter mit Einheit** (`alter_wert` und `alter_einheit`) → eine **Spanne**:
   - DIVI „Tage" n → n bis unter n+1 Tage; „Monate" n → n bis unter n+1 Monate; „Jahre" n → n bis unter n+1 Jahre.
   - AELRD „1–7 Tg" → 0 bis unter 7 Tage (erster bis siebter Lebenstag); „8–28 Tg" → 7 bis unter 28 Tage; „Jahre" n
     wie oben.
   - Sanitätsdienst-Fall (P2/P5): Alter in Jahren oder Monaten wie oben.
3. Nichts davon → **unbekannt** → keine Farbe.

„Geburtsdatum geschätzt" bzw. „Alter geschätzt" zählt als bekannt; die Anzeige trägt dann den Zusatz „Alter
geschätzt". Ob das so bleiben soll, entscheidet die ärztliche Leitung (7.4).

### 3.3 Altersspanne (wenn das Alter nur ungefähr bekannt ist)

Liegt die Spanne in mehreren Gruppen (Beispiele: AELRD „0 Jahre" = 0 bis unter 12 Monate, also N0 bis S4; „1 Jahr"
= K1 und K2; „1–7 Tg" = N0 und N1), wird der Wert in **jeder** berührten Gruppe bewertet. Stimmen alle Ergebnisse
überein (gleiche Stufe und gleiches Wort), wird es angezeigt; sonst keine Farbe mit dem Hinweis „Alter genauer
angeben (Monate oder Geburtsdatum)". Beim Blutdruck (stetige Grenzen) werden Anfang und Ende der Spanne bewertet.

Beispiele: HF 70 bei „0 Jahre" ist in N0 bis S4 überall unter P1 → Rot „deutlich niedrig". HF 115 bei „0 Jahre" ist in
N0–S1 Gelb, in S2 Gelb, in S3 Grün → keine Farbe.

### 3.4 Unbekanntes oder unmögliches Alter

Kein Geburtsdatum und kein Alter, Geburtsdatum nach dem Messzeitpunkt, oder Alter außerhalb 0–130 Jahre → keine
Farbe für alle Messwerte, Hinweis „Alter fehlt – keine Ampel".

---

## 4. Werte je Messwert

### 4.0 Felder

Die Rechnung gilt für alle Stellen, an denen der Messwert vorkommt (eine Funktion, `plan.md` P3):

| Messwert | AELRD | DIVI | Übergabe | Verlauf (`verlaufswerte.ts`) |
|---|---|---|---|---|
| HF | `hf` | `hf` | `ub_hf` | `hf` |
| Puls | `puls` | nur Verlaufszeile `puls` | `ub_puls` | `puls` |
| AF | `af` | `af` | `ub_af` | `af` |
| RR systolisch | `nibp_sys` | `rr_sys` | `ub_nibp_sys`, `ub_rr_sys` | `rr_sys` |
| RR diastolisch | `nibp_dia` | `rr_dia` | `ub_nibp_dia`, `ub_rr_dia` | `rr_dia` |
| SpO₂ | `spo2` | `spo2` | `ub_spo2` | `spo2` |
| etCO₂ (mmHg) | `etco2` | `etco2` | `ub_etco2` | `etco2` |
| Temperatur (°C) | `temp` | `temp` | `ub_temp` | – |
| BZ (mg/dl) | `bz` | `bz` | `ub_bz` | – |
| GCS-Summe | `gcs_summe` | `gcs_summe` | `ub_gcs_summe`, DIVI `ub_gcs` | – |

Invasiver Druck (`ibp_sys`, `ibp_dia`) ist heute nicht in `GRENZEN`; Vorschlag: wie RR behandeln (Entscheidung).

### 4.1 HF und Puls

**Kinder (N0 bis J2), Quelle je Zahl: F1, Web Table 5, Zeile laut Spalte 2 (S. 12 der Autorenfassung).** Puls (getastet)
gleich HF. F1 weist darauf hin, dass getastete oder abgehörte Frequenzen bei Säuglingen um 15–20/min zu niedrig
ausfallen können (Web Annex 2).

| Gruppe | Fleming-Zeile | rot „deutlich niedrig" | gelb „niedrig" | grün | gelb „hoch" | rot „deutlich hoch" |
|---|---|---|---|---|---|---|
| N0 | 0–3 Mo | unter 107 | 107–122 | 123–164 | 165–181 | über 181 |
| N1 | 0–3 Mo | unter 107 | 107–122 | 123–164 | 165–181 | über 181 |
| S1 | 0–3 Mo | unter 107 | 107–122 | 123–164 | 165–181 | über 181 |
| S2 | 3–6 Mo | unter 104 | 104–119 | 120–159 | 160–175 | über 175 |
| S3 | 6–9 Mo | unter 98 | 98–113 | 114–152 | 153–168 | über 168 |
| S4 | 9–12 Mo | unter 93 | 93–108 | 109–145 | 146–161 | über 161 |
| K1 | 12–18 Mo | unter 88 | 88–102 | 103–140 | 141–156 | über 156 |
| K2 | 18–24 Mo | unter 82 | 82–97 | 98–135 | 136–149 | über 149 |
| K3 | 2–3 J | unter 76 | 76–91 | 92–128 | 129–142 | über 142 |
| K4 | 3–4 J | unter 70 | 70–85 | 86–123 | 124–136 | über 136 |
| K5 | 4–6 J | unter 65 | 65–80 | 81–117 | 118–131 | über 131 |
| K6 | 4–6 J | unter 65 | 65–80 | 81–117 | 118–131 | über 131 |
| K7 | 6–8 J | unter 59 | 59–73 | 74–111 | 112–123 | über 123 |
| K8 | 8–12 J | unter 52 | 52–66 | 67–103 | 104–115 | über 115 |
| J1 | 12–15 J | unter 47 | 47–61 | 62–96 | 97–108 | über 108 |
| J2 | 15–18 J | unter 43 | 43–57 | 58–92 | 93–104 | über 104 |

Zum Vergleich (nicht verwendet, N2 Tab. 1–3, Sepsisverdacht): unter 1 Jahr ab 160/min hohes Risiko, 150–159 mittel
bis hoch; 1–2 J ab 150 bzw. 140–149; 3–4 J ab 140 bzw. 130–139; 5 J ab 130; 6–7 J ab 120; 8–11 J ab 115; unter 5
und 5–11 J unter 60/min hohes Risiko. Die NICE-Grenzen liegen bei Säuglingen deutlich unter P99 von Fleming (z. B.
160 gegenüber 181 bei 0–3 Mo): Sie beschreiben das Risiko bei Infektverdacht, nicht den Normalbereich (7.3).

Neugeborene, Gegenprobe mit R2: Nach der Geburt ist eine HF unter 100/min Anlass zur Beatmung, unter 60/min zur
Herzdruckmassage. Beide liegen unter P1 der Zeile 0–3 Mo (107) und sind damit Rot „deutlich niedrig" – kein
Widerspruch.

**Erwachsene (E):**

| Bereich | Stufe | Quelle |
|---|---|---|
| unter 60 | Gelb „niedrig" | R1 Tab. 1, 18 Jahre: untere Grenze des Normalbereichs 60 |
| 60–100 | Grün | R1 Tab. 1, 18 Jahre: Normalbereich 60–100 |
| 101–130 | Gelb „hoch" | N3 Tab. 1: 91–130 mittleres Risiko (oberer Teil; 91–100 bleibt nach R1 grün, 7.1) |
| über 130 | Rot „deutlich hoch" | N3 Tab. 1: über 130 hohes Risiko |
| rote Stufe nach unten | keine | keine am Original prüfbare Grenze gefunden (heute: unter 50 rot; 7.1) |

### 4.2 AF

**Kinder (N0 bis J2), Quelle je Zahl: F1, Web Table 4, Zeile laut Spalte 2 (S. 12).** F1 hat für die AF keine Zeile
„Birth"; 0–3 Mo gilt ab Geburt.

| Gruppe | Fleming-Zeile | rot „deutlich niedrig" | gelb „niedrig" | grün | gelb „hoch" | rot „deutlich hoch" |
|---|---|---|---|---|---|---|
| N0 | 0–3 Mo | unter 25 | 25–33 | 34–57 | 58–66 | über 66 |
| N1 | 0–3 Mo | unter 25 | 25–33 | 34–57 | 58–66 | über 66 |
| S1 | 0–3 Mo | unter 25 | 25–33 | 34–57 | 58–66 | über 66 |
| S2 | 3–6 Mo | unter 24 | 24–32 | 33–55 | 56–64 | über 64 |
| S3 | 6–9 Mo | unter 23 | 23–30 | 31–52 | 53–61 | über 61 |
| S4 | 9–12 Mo | unter 22 | 22–29 | 30–50 | 51–58 | über 58 |
| K1 | 12–18 Mo | unter 21 | 21–27 | 28–46 | 47–53 | über 53 |
| K2 | 18–24 Mo | unter 19 | 19–24 | 25–40 | 41–46 | über 46 |
| K3 | 2–3 J | unter 18 | 18–21 | 22–34 | 35–38 | über 38 |
| K4 | 3–4 J | unter 17 | 17–20 | 21–29 | 30–33 | über 33 |
| K5 | 4–6 J | unter 17 | 17–19 | 20–27 | 28–29 | über 29 |
| K6 | 4–6 J | unter 17 | 17–19 | 20–27 | 28–29 | über 29 |
| K7 | 6–8 J | unter 16 | 16–17 | 18–24 | 25–27 | über 27 |
| K8 | 8–12 J | unter 14 | 14–15 | 16–22 | 23–25 | über 25 |
| J1 | 12–15 J | unter 12 | 12–14 | 15–21 | 22–23 | über 23 |
| J2 | 15–18 J | unter 11 | 11–12 | 13–19 | 20–22 | über 22 |

Zum Vergleich (nicht verwendet): N1 Tab. 2 (fiebernde Kinder unter 5 Jahren) nennt über 60/min hohes Risiko sowie
über 50/min (6–12 Mo) bzw. über 40/min (über 12 Mo) mittleres Risiko; N2 Tab. 1–3 unter 1 J ab 60
(hohes Risiko) bzw. 50–59, 1–2 J ab 50 bzw. 40–49, 3–4 J ab 40 bzw. 35–39, 5 J ab 29 bzw. 24–28, 6–7 J ab 27 bzw.
24–26, 8–11 J ab 25 bzw. 22–24, 12–15 J ab 25 bzw. 21–24.

**Erwachsene (E):**

| Bereich | Stufe | Quelle |
|---|---|---|
| unter 12 | Gelb „niedrig" | R1 Tab. 1, 18 Jahre: untere Grenze des Normalbereichs 12 |
| 12–20 | Grün | R1 Tab. 1, 18 Jahre: Normalbereich 12–20 |
| 21–24 | Gelb „hoch" | N3 Tab. 1: 21–24 mittleres Risiko |
| ab 25 | Rot „deutlich hoch" | N3 Tab. 1: 25 oder mehr hohes Risiko |
| rote Stufe nach unten | keine | keine am Original prüfbare Grenze gefunden (heute: unter 10 rot; 7.1) |

### 4.3 RR systolisch

**N0, N1 (unter 1 Monat):** keine Farbe. R1 Tab. 1 beginnt bei 1 Monat; Extrapolation ist nicht belegt.

**S1 bis J2 (1 Monat bis unter 18 Jahre):** P5 und P10 nach R1 Tab. 1, linear im Alter interpoliert (2.5).

| Stützstelle (R1 Tab. 1) | 1 Monat | 1 Jahr | 2 Jahre | 5 Jahre | 10 Jahre | 18 Jahre |
|---|---|---|---|---|---|---|
| P5 systolisch (mmHg) | 50 | 70 | 73 | 75 | 80 | 90 |
| P10 systolisch (mmHg) | 55 | 75 | 77 | 80 | 85 | 105 |

| Bereich | Stufe | Quelle |
|---|---|---|
| unter P5(Alter) | Rot „deutlich niedrig" | R1 Tab. 1 und Text (Mindestziel P5; Hypotonie unter P5) |
| P5(Alter) bis unter P10(Alter) | Gelb „niedrig" | R1 Tab. 1 und Text (Ziel über P10 nach Wiederbelebung) |
| P10(Alter) bis 139 | keine Farbe | obere Normgrenze hängt von der Größe ab (R1: Perzentilen für die 50. Größenperzentile); kein Grün (2.1 Nr. 4) |
| ab 140, nur ab 1 Jahr (K1 bis J2) | Gelb „hoch" | A1, A2: AAP 2017, Stufe-2-Hypertonie ≥ 140/90 unabhängig vom Perzentil – **nicht am Original prüfbar**, zwei unabhängige Quellen übereinstimmend |
| ab 140, unter 1 Jahr (S1 bis S4) | keine Farbe | AAP 2017 gilt ab 1 Jahr |

Grenzen am Anfang und Ende jeder Gruppe (gerundet; für Prüffälle und zum Lesen, die Rechnung interpoliert):

| Gruppe | P5 von → bis | P10 von → bis |
|---|---|---|
| S1 (1–3 Mo) | 50 → 54 | 55 → 59 |
| S2 (3–6 Mo) | 54 → 59 | 59 → 64 |
| S3 (6–9 Mo) | 59 → 65 | 64 → 70 |
| S4 (9–12 Mo) | 65 → 70 | 70 → 75 |
| K1 (12–18 Mo) | 70 → 72 | 75 → 76 |
| K2 (18–24 Mo) | 72 → 73 | 76 → 77 |
| K3 (2–3 J) | 73 → 74 | 77 → 78 |
| K4 (3–4 J) | 74 → 74 | 78 → 79 |
| K5 (4–5 J) | 74 → 75 | 79 → 80 |
| K6 (5–6 J) | 75 → 76 | 80 → 81 |
| K7 (6–8 J) | 76 → 78 | 81 → 83 |
| K8 (8–12 J) | 78 → 83 | 83 → 90 |
| J1 (12–15 J) | 83 → 86 | 90 → 98 |
| J2 (15–18 J) | 86 → 90 | 98 → 105 |

Werte in ganzen Jahren (für Prüffälle; Alter genau am Geburtstag): 1 J 70/75, 2 J 73/77, 3 J 74/78, 4 J 74/79, 5 J
75/80, 6 J 76/81, 7 J 77/82, 8 J 78/83, 9 J 79/84, 10 J 80/85, 11 J 81/88, 12 J 83/90, 13 J 84/93, 14 J 85/95, 15 J
86/98, 16 J 88/100, 17 J 89/103 (P5/P10).

Den mittleren Druck (MAD) nennt R1 ebenfalls (P5 40/50/53/55/55/60, P10 45/55/58/60/60/65 mmHg); Responda hat kein
MAD-Feld, daher hier nicht verwendet (Option, 7.4).

**Erwachsene (E):**

| Bereich | Stufe | Quelle |
|---|---|---|
| bis 90 | Rot „deutlich niedrig" | N3 Tab. 1: 90 oder weniger hohes Risiko; R6: Hypotonie z. B. unter 90 als Schockzeichen |
| 91–100 | Gelb „niedrig" | N3 Tab. 1: 91–100 mittleres Risiko |
| 101–139 | Grün | zwischen N3 (bis 100) und N4 (ab 140) |
| 140–179 | Gelb „hoch" | N4: ab 140/90 Hypertonie (Messung in der Praxis) |
| ab 180 | Rot „deutlich hoch" | N4: ab 180/120 schwere Hypertonie |

### 4.4 RR diastolisch

| Gruppe | Bereich | Stufe | Quelle |
|---|---|---|---|
| N0 bis S4 (unter 1 Jahr) | alle | keine Farbe | keine Quelle |
| K1 bis J2 (1 bis unter 18 J) | ab 90 | Gelb „hoch" | A1, A2 (AAP 2017, Stufe 2) – nicht am Original prüfbar, zwei Quellen übereinstimmend |
| K1 bis J2 | unter 90 | keine Farbe | untere Grenze nicht belegt (R1 nennt MAD, nicht diastolisch) |
| E | unter 90 | keine Farbe | keine am Original prüfbare untere Grenze (heute 60 grün, 50–59 gelb) |
| E | 90–119 | Gelb „hoch" | N4: ab 140/90 |
| E | ab 120 | Rot „deutlich hoch" | N4: ab 180/120 |

### 4.5 SpO₂

| Gruppe | rot „deutlich niedrig" | gelb „niedrig" | grün | Quelle |
|---|---|---|---|---|
| N0 (Tag der Geburt) | – | – | – | **keine Farbe**: R2 nennt für die ersten 10 Minuten minutenabhängige Zielwerte (3 min 70–75 %, 5 min 80–85 %, 10 min 85–95 %); Responda kennt die Minuten seit der Geburt nicht |
| N1 bis J2 | unter 90 | 90–93 | 94–100 | Grün: R1 (bei zuvor gesunden Kindern 94–98 % anstreben); Gelb: R1 Tab. 2 (leichte bis mittlere Hypoxämie 90–93 % unter Raumluft); Rot: R1 Tab. 2 (schwere Hypoxämie unter 90 %), N2 Tab. 1/2 (unter 90 % hohes Risiko) |
| E | unter 85 | 85–93 | 94–100 | Grün: B1 und R3 (Ziel 94–98 %); Gelb: B1 (unter 94 % Abklärung); Rot: B1 (unter 85 % Reservoirmaske 15 l/min und dringliche Beurteilung) |

Nach oben keine Stufe (Werte bis 100 unter Raumluft sind normal). Die Grenzen beziehen sich auf Raumluft; unter
Sauerstoff (`spo2_mit_o2`) ist ein grüner Wert kein Zeichen ausreichender Atmung – Hinweis „unter O₂" zur Farbe
(7.4). Bei bekannter COPD bzw. Risiko für Hyperkapnie liegt das Ziel bei 88–92 % (B1); Responda kennt das nicht, die
Anzeige bleibt „niedrig" (sachlich richtig, aber gewollt).

Zum Vergleich (nicht verwendet): N1 Tab. 2 nennt bei fiebernden Kindern unter 5 Jahren SpO₂ 95 % oder weniger als
Warnzeichen; N2 Tab. 1/2 unter 92 % mittleres bis hohes Risiko.

### 4.6 etCO₂ (mmHg)

| Gruppe | gelb „niedrig" | grün | gelb „hoch" | rot | Quelle |
|---|---|---|---|---|---|
| N0 bis J2 | – | – | – | – | **keine Farbe**: R1 verlangt Normokapnie, nennt aber keine Zahl |
| E | unter 35 | 35–45 | über 45 | keine Stufe | R4: Normokapnie 4,7–6,0 kPa (35–45 mmHg) nach Wiederbelebung |

Einschränkung: R4 meint den arteriellen CO₂-Partialdruck; etCO₂ liegt bei gesunder Lunge meist einige mmHg darunter
(7.1). Eine rote Stufe ist nicht belegt (heute unter 30 und über 55 rot). R6 nennt während der Reanimation etCO₂
ab 3,3 kPa (25 mmHg) als Ziel – das ist eine andere Lage und keine Ampelgrenze.

### 4.7 Temperatur (°C)

| Gruppe | rot „deutlich niedrig" | gelb „niedrig" | grün | gelb „hoch" | rot „deutlich hoch" | Quelle |
|---|---|---|---|---|---|---|
| N0, N1 (unter 1 Monat) | unter 36,0 | 36,0–36,4 | 36,5–37,5 | 37,6–37,9 | ab 38,0 | Grün: R2 (36,5–37,5 °C halten); Rot unten: N2 Tab. 1 (unter 36 °C hohes Risiko, unter 5 J); Rot oben: N1 1.2.12 und N2 Tab. 1 (unter 3 Monaten ab 38 °C hohes Risiko) |
| S1 (1–3 Mo) | unter 36,0 | – | – | – | ab 38,0 | wie oben; dazwischen **keine Farbe** (R2 gilt nur für Neugeborene) |
| S2 (3–6 Mo) | unter 36,0 | – | – | ab 39,0 | – | N2 Tab. 1; Gelb oben: N1 1.2.13 und N2 Tab. 1 (ab 39 °C mindestens mittleres Risiko); dazwischen keine Farbe |
| S3 bis K5 (6 Mo bis unter 5 J) | unter 36,0 | – | – | – | – | N2 Tab. 1; nach oben **keine Farbe**: N1 1.2.11 (ab 6 Monaten Temperaturhöhe allein nicht werten) |
| K6 bis J2 und E (ab 5 J) | unter 35,0 | 35,0–35,9 | – | – | – | Gelb: N2 Tab. 2/3, N3 Tab. 1 (unter 36 °C, tympanal, mittleres Risiko); Rot: R5 und R1 (Hypothermie ab unter 35 °C; Stadium I 35–32 °C); ab 36,0 keine Farbe |

Messort (`temp_ort`): NICE misst bei Kindern unter 4 Wochen axillär, sonst axillär oder tympanal (N1 1.1.2/1.1.3);
R1 und R5 meinen die Kerntemperatur. Responda wertet unabhängig vom Messort (7.1).

### 4.8 BZ (mg/dl)

| Gruppe | rot „deutlich niedrig" | gelb „niedrig" | grün | gelb „hoch" | rot „deutlich hoch" | Quelle |
|---|---|---|---|---|---|---|
| N0, N1 (unter 1 Monat) | – | – | – | – | – | **keine Farbe**: Übergangswerte nach der Geburt; R2 nennt einen gebräuchlichen Schwellenwert „2,6 mmol kg⁻¹" (Einheit offensichtlich fehlerhaft, gemeint vermutlich mmol/l ≈ 47 mg/dl) – Entscheidung (7.4) |
| S1 bis J2 und E (ab 1 Monat) | unter 54 | 54–69 | 70–139 | 140–199 | ab 200 | Rot unten: D1 Tab. 6.4 (Stufe 2 unter 54 mg/dl / 3,0 mmol/l, sofort handeln); Gelb unten: D1 Tab. 6.4 (Stufe 1 unter 70 / 3,9 mmol/l), R3 (unter 70 mg/dl behandeln); Gelb oben: D2 Tab. 2.2 (140–199 mg/dl, 7,8–11,0 mmol/l, gestörte Glukosetoleranz); Rot oben: D2 Tab. 2.1 (Gelegenheitswert ab 200 mg/dl / 11,1 mmol/l mit Symptomen = Diabetes), D1 (Ketone messen über 200) |

D2 sagt ausdrücklich, dass die Kriterien der Tab. 2.1 und 2.2 auch für Kinder und Jugendliche gelten. Umrechnung:
mg/dl ÷ 18 = mmol/l (gerundet wie in D1/D2). Einheitenfehler: Ein in mmol/l eingegebener Wert (z. B. 5,5) erscheint
in mg/dl als Rot „deutlich niedrig" – Eingabeprüfung „Einheit mg/dl?" bei Werten mit Komma oder unter 30 (7.4).

### 4.9 GCS-Summe

| Gruppe | rot „deutlich niedrig" | gelb „niedrig" | grün | Quelle |
|---|---|---|---|---|
| N0 bis K2 (unter 2 Jahre) | – | – | – | **keine Farbe**, solange das Formular nicht festhält, dass die Kinder-GCS verwendet wurde: N5 verlangt bei präverbalen Kindern die pädiatrische GCS (unter 1 Jahr: pädiatrische GCS unter 15 auffällig); mit der Erwachsenen-GCS fällt die verbale Teilnote bei Säuglingen niedrig aus |
| K3 bis J2 und E (ab 2 Jahre) | 3–8 | 9–14 | 15 | N5: 15 normal; unter 15 eingeschränkt (leicht 13–15, mittel 9–12); 8 oder weniger Koma/schwer |

Vorbestehend niedrigere GCS (z. B. Demenz) kennt Responda nicht; N5 nennt dies ausdrücklich (7.1).

### 4.10 Übersicht: wo es keine Farbe gibt

| Messwert | ohne Farbe |
|---|---|
| alle | Alter unbekannt oder zu ungenau (3.3, 3.4); Wert außerhalb der Eingabeprüfung |
| HF, Puls, AF | – (Kinder vollständig; Erwachsene ohne rote Stufe nach unten) |
| RR systolisch | unter 1 Monat ganz; Kinder ab P10 bis 139 (kein Grün); unter 1 Jahr nach oben |
| RR diastolisch | unter 1 Jahr ganz; Kinder unter 90; Erwachsene unter 90 |
| SpO₂ | Tag der Geburt |
| etCO₂ | Kinder ganz; Erwachsene ohne rote Stufe |
| Temperatur | ab 1 Monat zwischen den Schwellen (kein Grün); nach oben ab 6 Monaten |
| BZ | unter 1 Monat |
| GCS | unter 2 Jahren |

---

## 5. Erwachsene heute und neu

Heute: `GRENZEN` in `src/pages/public/doku/DokuFeld.tsx` (gut = grün, warn = gelb, sonst rot), ohne Altersbezug,
ohne Wort.

| Messwert | heute: grün / gelb / rot | neu (ab 18 J): grün / gelb / rot | Änderung und Begründung |
|---|---|---|---|
| RR sys | 90–140 / 70–89, 141–180 / unter 70, über 180 | 101–139 / 91–100 „niedrig", 140–179 „hoch" / bis 90 „deutlich niedrig", ab 180 „deutlich hoch" | 90 und darunter rot statt grün/gelb (N3 hohes Risiko, R6); 91–100 gelb statt grün (N3 mittleres Risiko); 140 gelb statt grün (N4 ab 140); 180 rot statt gelb (N4 ab 180) |
| RR dia | 60–90 / 50–59, 91–110 / unter 50, über 110 | – / 90–119 „hoch" / ab 120 „deutlich hoch"; unter 90 keine Farbe | 90 gelb statt grün (N4 ab 90); 111–119 gelb statt rot, Rot erst ab 120 (N4 180/120); untere Seite ohne Farbe (keine belegte Grenze) |
| HF, Puls | 60–100 / 50–59, 101–120 / unter 50, über 120 | 60–100 / unter 60 „niedrig", 101–130 „hoch" / über 130 „deutlich hoch" | 121–130 gelb statt rot (N3: über 130 hohes Risiko); unter 50 gelb statt rot (keine Quelle für Rot, Entscheidung 7.1) |
| AF | 12–20 / 10–11, 21–29 / unter 10, über 29 | 12–20 / unter 12 „niedrig", 21–24 „hoch" / ab 25 „deutlich hoch" | 25–29 rot statt gelb (N3 ab 25 hohes Risiko); unter 10 gelb statt rot (keine Quelle für Rot, 7.1) |
| SpO₂ | 95–100 / 90–94 / unter 90 | 94–100 / 85–93 „niedrig" / unter 85 „deutlich niedrig" | 94 grün statt gelb (B1, R3: Ziel 94–98 %); 85–89 gelb statt rot (B1: unter 85 % dringlich) – Entscheidung, ob wie bei Kindern unter 90 rot (7.1) |
| etCO₂ | 35–45 / 30–34, 46–55 / unter 30, über 55 | 35–45 / unter 35 „niedrig", über 45 „hoch" / – | keine rote Stufe (keine Quelle); 35–45 nach R4 (arteriell, 7.1) |
| Temperatur | 36,0–37,5 / 35,0–35,9, 37,6–38,5 / unter 35, über 38,5 | – / 35,0–35,9 „niedrig" / unter 35,0 „deutlich niedrig"; ab 36,0 keine Farbe | unten gleich, jetzt belegt (N3 unter 36 °C; R5 unter 35 °C); Grün und obere Seite entfallen, weil keine Quelle mit Zahl am Original gefunden wurde (Entscheidung 7.1) |
| BZ | 70–140 / 50–69, 141–199 / unter 50, über 199 | 70–139 / 54–69 „niedrig", 140–199 „hoch" / unter 54 „deutlich niedrig", ab 200 „deutlich hoch" | 50–53 rot statt gelb (D1 Stufe 2 unter 54); 140 gelb statt grün (D2: 140–199) |
| GCS | 15 / 9–14 / 3–8 | 15 / 9–14 „niedrig" / 3–8 „deutlich niedrig" | Werte gleich, jetzt belegt (N5); neu: Wort |

Neu für alle Messwerte: Wort zu Gelb und Rot; Farbe nur mit bekanntem Alter (auch bei Erwachsenen).

---

## 6. Prüffälle für den späteren Einbau

Schreibweise: Gruppe, Alter für den Test, Wert → erwartete Stufe und Wort. „keine" = keine Farbe, kein Wort.

### 6.1 Pflichtfälle

| Nr. | Fall | erwartet |
|---|---|---|
| P1 | Säugling 4 Monate (S2), HF 70 | Rot „deutlich niedrig" (nicht grün) |
| P2 | Säugling, Alter „0 Jahre" (AELRD), HF 70 | Rot „deutlich niedrig" (in N0 bis S4 überall unter P1) |
| P3 | Säugling, Alter „0 Jahre", HF 115 | keine (Gruppen uneinig), Hinweis „Alter genauer angeben" |
| P4 | kein Geburtsdatum, kein Alter; HF 70, SpO₂ 80, RR 60/30 | keine für alle, Hinweis „Alter fehlt" |
| P5 | Geburtsdatum nach dem Messzeitpunkt | keine |
| P6 | Erwachsener 40 J, HF 70 | Grün ohne Wort |
| P7 | jeder Wert mit Gelb oder Rot | Wort vorhanden („niedrig", „hoch", „deutlich niedrig", „deutlich hoch") |
| P8 | gleicher Wert in `hf`, `ub_hf`, Verlauf `hf` | gleiche Stufe an allen Stellen |
| P9 | Ersteinschätzung, Reihenfolge der Tafel | unverändert, egal welche Farbe (kein Aufruf der Ampel in Sortierung oder Stufe) |

### 6.2 HF und Puls (Kinder), je Gruppe beide Seiten

| Gruppen | P1−1 | P1 | P10−1 | P10 | P90 | P90+1 | P99 | P99+1 |
|---|---|---|---|---|---|---|---|---|
| N0, N1, S1 | 106 rot | 107 gelb | 122 gelb | 123 grün | 164 grün | 165 gelb | 181 gelb | 182 rot |
| S2 | 103 rot | 104 gelb | 119 gelb | 120 grün | 159 grün | 160 gelb | 175 gelb | 176 rot |
| S3 | 97 rot | 98 gelb | 113 gelb | 114 grün | 152 grün | 153 gelb | 168 gelb | 169 rot |
| S4 | 92 rot | 93 gelb | 108 gelb | 109 grün | 145 grün | 146 gelb | 161 gelb | 162 rot |
| K1 | 87 rot | 88 gelb | 102 gelb | 103 grün | 140 grün | 141 gelb | 156 gelb | 157 rot |
| K2 | 81 rot | 82 gelb | 97 gelb | 98 grün | 135 grün | 136 gelb | 149 gelb | 150 rot |
| K3 | 75 rot | 76 gelb | 91 gelb | 92 grün | 128 grün | 129 gelb | 142 gelb | 143 rot |
| K4 | 69 rot | 70 gelb | 85 gelb | 86 grün | 123 grün | 124 gelb | 136 gelb | 137 rot |
| K5, K6 | 64 rot | 65 gelb | 80 gelb | 81 grün | 117 grün | 118 gelb | 131 gelb | 132 rot |
| K7 | 58 rot | 59 gelb | 73 gelb | 74 grün | 111 grün | 112 gelb | 123 gelb | 124 rot |
| K8 | 51 rot | 52 gelb | 66 gelb | 67 grün | 103 grün | 104 gelb | 115 gelb | 116 rot |
| J1 | 46 rot | 47 gelb | 61 gelb | 62 grün | 96 grün | 97 gelb | 108 gelb | 109 rot |
| J2 | 42 rot | 43 gelb | 57 gelb | 58 grün | 92 grün | 93 gelb | 104 gelb | 105 rot |

Gruppenwechsel: 2 Monate 29 Tage → S1, 3 Monate 0 Tage → S2 (HF 105: S1 rot, S2 gelb); 17 J 364 Tage → J2, 18 J → E
(HF 105: J2 rot, E gelb).

### 6.3 AF (Kinder)

| Gruppen | P1−1 | P1 | P10−1 | P10 | P90 | P90+1 | P99 | P99+1 |
|---|---|---|---|---|---|---|---|---|
| N0, N1, S1 | 24 rot | 25 gelb | 33 gelb | 34 grün | 57 grün | 58 gelb | 66 gelb | 67 rot |
| S2 | 23 rot | 24 gelb | 32 gelb | 33 grün | 55 grün | 56 gelb | 64 gelb | 65 rot |
| S3 | 22 rot | 23 gelb | 30 gelb | 31 grün | 52 grün | 53 gelb | 61 gelb | 62 rot |
| S4 | 21 rot | 22 gelb | 29 gelb | 30 grün | 50 grün | 51 gelb | 58 gelb | 59 rot |
| K1 | 20 rot | 21 gelb | 27 gelb | 28 grün | 46 grün | 47 gelb | 53 gelb | 54 rot |
| K2 | 18 rot | 19 gelb | 24 gelb | 25 grün | 40 grün | 41 gelb | 46 gelb | 47 rot |
| K3 | 17 rot | 18 gelb | 21 gelb | 22 grün | 34 grün | 35 gelb | 38 gelb | 39 rot |
| K4 | 16 rot | 17 gelb | 20 gelb | 21 grün | 29 grün | 30 gelb | 33 gelb | 34 rot |
| K5, K6 | 16 rot | 17 gelb | 19 gelb | 20 grün | 27 grün | 28 gelb | 29 gelb | 30 rot |
| K7 | 15 rot | 16 gelb | 17 gelb | 18 grün | 24 grün | 25 gelb | 27 gelb | 28 rot |
| K8 | 13 rot | 14 gelb | 15 gelb | 16 grün | 22 grün | 23 gelb | 25 gelb | 26 rot |
| J1 | 11 rot | 12 gelb | 14 gelb | 15 grün | 21 grün | 22 gelb | 23 gelb | 24 rot |
| J2 | 10 rot | 11 gelb | 12 gelb | 13 grün | 19 grün | 20 gelb | 22 gelb | 23 rot |

### 6.4 Erwachsene (E, Alter 40 J)

| Messwert | Grenzfälle → erwartet |
|---|---|
| HF | 59 gelb „niedrig"; 60 grün; 100 grün; 101 gelb „hoch"; 130 gelb; 131 rot „deutlich hoch"; 40 gelb „niedrig" |
| AF | 11 gelb „niedrig"; 12 grün; 20 grün; 21 gelb „hoch"; 24 gelb; 25 rot „deutlich hoch"; 6 gelb „niedrig" |
| RR sys | 90 rot „deutlich niedrig"; 91 gelb „niedrig"; 100 gelb; 101 grün; 139 grün; 140 gelb „hoch"; 179 gelb; 180 rot „deutlich hoch" |
| RR dia | 89 keine; 90 gelb „hoch"; 119 gelb; 120 rot „deutlich hoch"; 40 keine |
| SpO₂ | 84 rot „deutlich niedrig"; 85 gelb „niedrig"; 93 gelb; 94 grün; 100 grün |
| etCO₂ | 34 gelb „niedrig"; 35 grün; 45 grün; 46 gelb „hoch"; 20 gelb „niedrig" |
| Temperatur | 34,9 rot „deutlich niedrig"; 35,0 gelb „niedrig"; 35,9 gelb; 36,0 keine; 39,5 keine |
| BZ | 53 rot „deutlich niedrig"; 54 gelb „niedrig"; 69 gelb; 70 grün; 139 grün; 140 gelb „hoch"; 199 gelb; 200 rot „deutlich hoch" |
| GCS | 8 rot „deutlich niedrig"; 9 gelb „niedrig"; 14 gelb; 15 grün |

### 6.5 Blutdruck Kinder

| Alter | Wert | erwartet |
|---|---|---|
| 20 Tage (N1) | 40/20 | keine |
| genau 1 Monat (S1) | 49 | rot (P5 50) |
| genau 1 Monat | 50 | gelb „niedrig" |
| genau 1 Monat | 54 | gelb |
| genau 1 Monat | 55 | keine (ab P10) |
| genau 1 Jahr (K1) | 69 / 70 / 74 / 75 | rot / gelb / gelb / keine |
| genau 10 Jahre (K8) | 79 / 80 / 84 / 85 | rot / gelb / gelb / keine |
| genau 12 Jahre (J1) | 82 / 83 / 89 / 90 | rot / gelb / gelb / keine |
| genau 17 Jahre (J2) | 88 / 89 / 102 / 103 | rot / gelb / gelb / keine |
| 6 Monate (S3) | 150 | keine (unter 1 Jahr nach oben keine Farbe) |
| 2 Jahre (K3) | 139 / 140 | keine / gelb „hoch" |
| 2 Jahre, diastolisch | 89 / 90 | keine / gelb „hoch" |
| Alter „7 Jahre" (Spanne 7,0–8,0; P5 77→78) | 77 | keine (Anfang gelb, Ende rot), Hinweis Alter |
| Alter „7 Jahre" | 76 | rot (an beiden Enden unter P5) |

### 6.6 SpO₂, Temperatur, BZ, GCS bei Kindern

| Gruppe (Testalter) | Fälle → erwartet |
|---|---|
| N0 (0 Tage) | SpO₂ 80 → keine; SpO₂ 99 → keine; Temperatur 36,4 → gelb „niedrig"; 38,0 → rot „deutlich hoch" |
| AELRD „1–7 Tg" | SpO₂ 80 → keine (N0 keine, N1 rot: uneinig); HF 100 → rot (N0 und N1 gleich) |
| N1 (10 Tage) | SpO₂ 89 rot; 90 gelb; 93 gelb; 94 grün. Temperatur 35,9 rot; 36,0 gelb; 36,4 gelb; 36,5 grün; 37,5 grün; 37,6 gelb „hoch"; 37,9 gelb; 38,0 rot. BZ 30 → keine. GCS 10 → keine |
| S1 (2 Monate) | Temperatur 35,9 rot; 36,0 keine; 37,9 keine; 38,0 rot. BZ 53 rot; 54 gelb; 70 grün |
| S2 (4 Monate) | Temperatur 38,9 keine; 39,0 gelb „hoch"; 35,9 rot |
| S3 (8 Monate) | Temperatur 40,5 keine; 35,9 rot |
| K5 (4 J 11 Mo) | Temperatur 35,9 rot |
| K6 (5 J 0 Mo) | Temperatur 35,9 gelb „niedrig"; 34,9 rot |
| K2 (20 Monate) | GCS 9 → keine |
| K3 (2 J) | GCS 8 rot; 9 gelb; 14 gelb; 15 grün |
| J2 (17 J) | SpO₂ 89 rot; E (18 J): SpO₂ 89 gelb (Sprung, 7.2) |

---

## 7. Unsicherheiten und Entscheidungen für die ärztliche Leitung

### 7.1 Inhaltliche Unsicherheiten

1. **Anteil Gelb bei Kindern.** P10/P90 färbt rechnerisch 18 % gesunder, ruhiger Kinder gelb. Im Sanitätsdienst sind
   Kinder oft aufgeregt, weinen oder waren gerade aktiv; F1 betont, dass Fieber, Angst und Messen mit Geräten die
   HF erhöhen. Entscheidung: P10/P90 beibehalten oder Gelb erst ab P1/P99 (dann nur Grün/Rot) – F1 bietet keine
   P5/P95.
2. **Fleming-Bänder sind Mittelwerte über das Band** (F2, Methode). An Bandgrenzen springen die Grenzen (z. B. HF P1
   107 → 104 bei 3 Monaten). Keine Glättung, um nichts zu erfinden.
3. **Erwachsene HF/AF ohne rote Stufe nach unten.** Für Bradykardie (heute unter 50 rot) und Bradypnoe (heute unter
   10 rot) wurde keine am Original prüfbare Grenze gefunden; Werte darunter bleiben Gelb „niedrig". Option: unter
   50/min als „deutlich niedrig" (ACC/AHA/HRS 2018 nach C1; nicht am Original geprüft, nur eine Wiedergabe). Dagegen
   spricht: C1 gibt zugleich wieder, dass bei Sportlern eine Ruhe-HF bis 30/min normal sein kann (EHRA 2019).
4. **Erwachsene HF 91–100.** R1 (18 Jahre) nennt 60–100 normal, N3 nennt 91–130 mittleres Risiko bei Sepsisverdacht.
   Vorschlag: 91–100 grün (Normalbereich), Entscheidung.
5. **SpO₂ Erwachsene rot unter 85 statt unter 90.** B1 ist die einzige am Original geprüfte Quelle für Erwachsene
   (Reservoirmaske und dringliche Beurteilung unter 85 %). Kinder haben nach R1 Rot unter 90. Entscheidung: B1 folgen
   oder bei Erwachsenen wie bisher unter 90 rot (dann ohne geprüfte Erwachsenen-Quelle).
6. **etCO₂ ist nicht PaCO₂.** R4 nennt den arteriellen Normbereich; etCO₂ liegt meist darunter. Ein gesunder,
   beatmeter Erwachsener mit etCO₂ 33 mmHg erscheint „niedrig". Entscheidung: so lassen, Grün ab z. B. 30 (ohne Quelle)
   oder etCO₂ ohne Farbe.
7. **Temperatur nach oben.** Am Original gefunden: Neugeborene über 37,5 °C, unter 3 Monaten ab 38 °C, 3–6 Monate
   ab 39 °C. NICE rät ab 6 Monaten ausdrücklich davon ab, die Höhe allein zu werten, und definiert Fieber ohne Zahl.
   Folge: ab 6 Monaten keine Farbe nach oben und kein Grün. Optionen: (a) ab 38,0 °C Gelb „hoch" als verbreitete
   Fieberdefinition (Quelle mit Zahl noch zu benennen; G1 nennt 38,0 °C nur als historische Obergrenze nach
   Wunderlich 1868); (b) über 40 °C Rot „deutlich hoch" nach R1 (Hitzschlag: Kerntemperatur über 40 °C, ausdrücklich
   nicht durch Fieber) – passt nur bei Hitzeerkrankung; (c) für Erwachsene Normalbereiche nach Messort aus G1
   (Mittelwert ± 2 SD: rektal 36,32–37,76, tympanal 35,76–37,52, oral 35,73–37,41, axillär 35,01–36,93 °C; ab 60
   Jahren im Mittel 0,23 °C niedriger) – verlangt den Messort (`temp_ort`) und widerspricht unten teilweise N3
   (unter 36 °C tympanal mittleres Risiko).
8. **Temperatur-Messort.** Die Schwellen stammen aus axillären/tympanalen (NICE) bzw. Kerntemperatur-Messungen (R1,
   R5). Axilläre Werte liegen niedriger. Option: Messort anzeigen, Stirn-Messung ohne Farbe (N1 1.1.5: Stirn-Streifen
   unzuverlässig).
9. **Blutdruck Kinder ohne Grün.** Ohne Körpergröße ist die obere Normgrenze nicht bestimmbar; nur ≥ 140/90 ab 1 Jahr
   gilt immer als Stufe-2-Hypertonie (A1/A2, nicht am Original). Ab 13 Jahren nennt AAP 2017 feste Grenzen 130/80
   (Stufe 1); Option: J1 ab 13 J und J2 ab 130/80 Gelb „hoch", 120–129 grün.
10. **Hypotonie ist ein spätes Zeichen.** Ein Kind mit normalem Blutdruck kann im Schock sein (R1 Tab. 2:
    „normaler Blutdruck" beim kompensierten Kreislaufversagen). Fester Hinweis an der Anzeige beim Kind:
    „Normaler Blutdruck schließt Schock nicht aus."
11. **BZ bei Säuglingen** folgt ADA (Diabetes); für Säuglinge ohne Diabetes gibt es in den geprüften Quellen keine
    eigene Grenze. Neugeborene ohne Farbe.
12. **GCS:** vorbestehend niedrigere GCS (Demenz, Behinderung) erscheint gelb/rot; N5 verlangt, den Ausgangswert zu
    berücksichtigen.
13. **RCUK statt ERC.** Alle ERC-2025-Zahlen sind aus den RCUK-Fassungen; Abgleich mit dem ERC-Original vor
    Freigabe nötig (insbesondere Tab. 1 der PLS und der Neugeborenen-BZ-Wert).
14. **Fleming-Autorenfassung.** Geprüft ist die vom ORA bereitgestellte Autorenfassung; Abweichungen zur Lancet-Fassung
    des Web-Anhangs sind unwahrscheinlich (W1 bestätigt 20 Zahlen), aber nicht ausgeschlossen.
15. **Erwachsenen-Schwellen aus der Sepsis-Leitlinie.** N3 Tab. 1 stuft das Risiko bei Infektverdacht außerhalb des
    Krankenhauses ein; für Rettungsdienst und Krankenhaus verweist N3 auf NEWS2. Die Ampel übernimmt daraus nur die
    Zahlen für Gelb und Rot (HF, AF, RR sys, Temperatur), nicht die Risikoaussage. Entscheidung, ob diese Herkunft für
    den Sanitätsdienst passt.

### 7.2 Sprünge zwischen Nachbargruppen (geprüft)

| Grenze | Messwert | Sprung |
|---|---|---|
| 18 Jahre (J2 → E) | HF | Rot über 104 → Rot über 130; Gelb ab 93 → Gelb ab 101. HF 110 mit 17 J rot, mit 18 J gelb |
| 18 Jahre | AF | Rot über 22 → Rot ab 25; AF 12 mit 17 J gelb, mit 18 J grün |
| 18 Jahre | RR sys | P10 bei 18 J 105 → Erwachsene grün ab 101; 101–104 mit 17 J gelb, mit 18 J grün; P5 90 → Erwachsene rot bis 90 (90 mit 17 J gelb, mit 18 J rot) |
| 18 Jahre | SpO₂ | Rot unter 90 → Rot unter 85 |
| 18 Jahre | etCO₂ | ohne Farbe → mit Farbe |
| 3 Monate (S1 → S2) | Temperatur | ab 38,0 rot → erst ab 39,0 gelb |
| 1 Monat (N1 → S1) | Temperatur | Grün 36,5–37,5 → kein Grün |
| 5 Jahre (K5 → K6) | Temperatur | unter 36 rot → unter 36 gelb, unter 35 rot |
| 3 Monate, 6 Monate usw. | HF/AF | Bandgrenzen nach F1; Grenzen ändern sich je Bandwechsel um 3–8/min (HF) bzw. 0–8/min (AF; größter Sprung P99 46 → 38 bei 2 Jahren) |
| 2 Jahre (K2 → K3) | GCS | ohne Farbe → mit Farbe |

Die Sprünge an der Grenze 18 Jahre entstehen, weil für Kinder Normalbereiche gesunder Kinder (F1) und für Erwachsene
Risikoschwellen (N3) gelten. Optionen: (a) so lassen und an der Anzeige „Grenzen für Erwachsene" bzw. „für 15–17
Jahre" nennen; (b) für Erwachsene ebenfalls Normalbereiche verwenden (keine am Original geprüfte Quelle mit Perzentilen
gefunden).

### 7.3 Verworfen

- **Fleming-Zeile „Birth"** für N0: nicht als Altersintervall definiert („unmittelbare Neugeborenenzeit"); P1 90/min
  läge unter der Handlungsgrenze 100/min nach der Geburt (R2). Mit der Zeile 0–3 Mo (P1 107) ist eine HF unter 100
  ohne Mischung der Quellen Rot.
- **NICE-Sepsis-Schwellen als HF/AF-Grenzen bei Kindern:** beschreiben Risiko bei Infektverdacht, nicht Normalwerte;
  F1 und NICE ergeben stark unterschiedliche Grenzen (z. B. HF 160 vs. 181 bei 0–3 Mo).
- **ERC/RCUK-Normalbereiche HF/AF für Kinder:** Fleming und ERC nicht mischen; F1 zeigt, dass ältere
  Referenzbereiche (APLS, PALS, EPLS) oft außerhalb P1/P99 liegen (F1 Web Box 1, F2).
- **Grün für den Blutdruck von Kindern bis 139 mmHg:** zeigte bei Kleinkindern eine Stufe-2-Hypertonie
  (P95 + 12 mmHg liegt bei Kleinkindern deutlich unter 140) grün.
- **Hagedoorn 2019** (PALS-Grenze unter 90 mmHg ab etwa 10–12 Jahren): nicht am Original geprüft, durch R1 abgedeckt.
- **NEWS2-Bänder für Erwachsene:** geschützter Bogen.
- **Fieber ≥ 38,0 °C ab 6 Monaten:** keine Leitlinie mit dieser Zahl im erlaubten Netz am Original gefunden (7.1 Nr. 7).

### 7.4 Entscheidungen (Liste für die ärztliche Leitung)

| Nr. | Frage | Vorschlag dieses Entwurfs |
|---|---|---|
| E1 | Kinder HF/AF: Gelb ab P10/P90 oder erst ab P1/P99? | P10/P90 |
| E2 | Erwachsene: Rot nach unten bei HF und AF? | vorerst keine (keine Quelle) |
| E3 | Erwachsene HF 91–100 grün oder gelb? | grün |
| E4 | SpO₂ Erwachsene rot unter 85 (B1) oder unter 90? | unter 85 |
| E5 | etCO₂ wie in 4.6, anders oder ohne Farbe? | wie 4.6 |
| E6 | Temperatur nach oben ab 6 Monaten und Grün ab 1 Monat? | vorerst keine Farbe |
| E7 | Blutdruck Jugendliche ab 13 J: 130/80 statt 140/90? | 140/90 (einheitlich ab 1 J) |
| E8 | Neugeborene BZ: unter 47 mg/dl (2,6 mmol/l) rot, sobald ERC-Original geprüft? | vorerst keine Farbe |
| E9 | GCS unter 2 Jahren: Feld „Kinder-GCS verwendet" einführen und dann färben? | ja, bis dahin keine Farbe |
| E10 | Geschätztes Alter wie bekanntes Alter behandeln? | ja, mit Zusatz „Alter geschätzt" |
| E11 | Hinweise an der Anzeige: „unter O₂", „Normaler Blutdruck schließt Schock nicht aus", „Grenzen für Erwachsene" | ja |
| E12 | Eingabeprüfung BZ „Einheit mg/dl?" bei Komma oder unter 30 | ja |
| E13 | Invasiver Blutdruck (`ibp_*`) wie RR? MAD-Feld ergänzen und nach R1 färben? | ibp wie RR; MAD offen |
| E14 | Vor Freigabe: Abgleich mit ERC-2025-Originalen und der Lancet-Fassung von Fleming | erforderlich |

---

## 8. Quellennachweis

Alle Abrufe am 19.12.2026.

- **F1** Fleming S, Thompson M, Stevens R, Heneghan C, Plüddemann A, Maconochie I, Tarassenko L, Mant D. Normal
  ranges of heart rate and respiratory rate in children from birth to 18 years of age: a systematic review of
  observational studies. Lancet 2011;377(9770):1011–1018. DOI 10.1016/S0140-6736(10)62226-X. **Web-Anhang**, Web
  Table 4 (AF) und Web Table 5 (HF), S. 12; Web Annex 2 (Heterogenität), S. 13; Web Box 1 (ältere Referenzbereiche),
  S. 1. Autorenfassung: Oxford Research Archive,
  https://ora.ox.ac.uk/objects/uuid:d7afbf70-40f7-4027-bcbb-b729f59298ac (Datei
  `Fleming2011_Lancet_Webappendix.pdf`). Verlagsfassung des Web-Anhangs: PMC3789232
  (`NIHMS54714-supplement-Web_Appendix.pdf`), nicht abrufbar (Bot-Schutz).
- **F2** wie F1, Hauptartikel (Methode: Datenauswahl, Analyse, Bildung der 13 Altersbänder; Diskussion: Wahl der
  Perzentilen je Einsatzbereich). Autorenfassung im ORA (`Fleming2011_Lancet.pdf`); Volltext auch
  https://pmc.ncbi.nlm.nih.gov/articles/PMC3789232/.
- **W1** Down syndrome and the autonomic nervous system, an educational review for the anesthesiologist. Paediatr
  Anaesth 2022. DOI 10.1111/pan.14416. https://pmc.ncbi.nlm.nih.gov/articles/PMC9355312/, Tab. 1 (nach Fleming).
- **R1** Resuscitation Council UK. Paediatric life support guidelines 2025 (veröffentlicht 27.10.2025), Tab. 1 und 2,
  Abschnitte „Recognition", „Breathing", „Circulation", „Hyperthermia", „Drowning".
  https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/paediatric-basic-life-support-guidelines;
  PDF https://www.resus.org.uk/print/pdf/node/36439. Grundlage laut Seite: Djakow J et al. European Resuscitation
  Council Guidelines 2025 Paediatric Life Support. Resuscitation 2025;215 Suppl 1:110767.
  DOI 10.1016/j.resuscitation.2025.110767 (nicht abrufbar).
- **R2** Resuscitation Council UK. Newborn resuscitation and support of transition of infants at birth guidelines
  2025 (27.10.2025). https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/newborn-resuscitation-and-support-transition-infants-birth.
  Grundlage: ERC Guidelines 2025 Newborn Resuscitation and Support of Transition of Infants at Birth. Resuscitation
  2025;215 Suppl 1:110766. DOI 10.1016/j.resuscitation.2025.110766 (nicht abrufbar).
- **R3** Resuscitation Council UK. First aid guidelines 2025 (27.10.2025), Abschnitt Hypoglykämie, Sauerstoff.
  https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/first-aid-guidelines. Grundlage: ERC
  Guidelines 2025 First Aid. Resuscitation 2025;215 Suppl 1:110752. DOI 10.1016/j.resuscitation.2025.110752.
- **R4** Resuscitation Council UK. Post-resuscitation care guidelines 2025 (27.10.2025), Abschnitt Beatmung.
  https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/post-resuscitation-care-guidelines.
  Grundlage: ERC-ESICM Guidelines 2025 Post-Resuscitation Care. Resuscitation 2025;215 Suppl 1:110809.
  DOI 10.1016/j.resuscitation.2025.110809.
- **R5** Resuscitation Council UK. Special circumstances guidelines 2025 (27.10.2025), Abschnitt Accidental
  hypothermia. https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/special-circumstances-guidelines.
  Grundlage: ERC Guidelines 2025 Special Circumstances in Resuscitation. Resuscitation 2025;215 Suppl 1:110753.
  DOI 10.1016/j.resuscitation.2025.110753.
- **R6** Resuscitation Council UK. Adult advanced life support guidelines 2025 (27.10.2025), Abschnitt
  Peri-arrest/Schock. https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/adult-advanced-life-support-guidelines.
  Grundlage: ERC Guidelines 2025 Adult Advanced Life Support. Resuscitation 2025;215 Suppl 1:110769.
  DOI 10.1016/j.resuscitation.2025.110769.
- **N1** NICE. Fever in under 5s: assessment and initial management. NG143, 07.11.2019, aktualisiert 26.11.2021.
  Empfehlungen 1.1.2, 1.1.3, 1.1.5, 1.2.11–1.2.13, 1.2.15, Tab. 1 und 2.
  https://www.nice.org.uk/guidance/ng143/chapter/Recommendations.
- **N2** NICE. Suspected sepsis in under 16s: recognition, diagnosis and early management. NG254, 19.11.2025.
  Abschnitt 1.5, Tab. 1 (unter 5), Tab. 2 (5–11), Tab. 3 (12–15).
  https://www.nice.org.uk/guidance/ng254/chapter/Evaluating-risk-level.
- **N3** NICE. Suspected sepsis in people aged 16 or over: recognition, assessment and early management. NG253,
  19.11.2025, aktualisiert 23.09.2026. Abschnitt 1.5, Tab. 1 (Gemeinde und Gewahrsam).
  https://www.nice.org.uk/guidance/ng253/chapter/Evaluating-risk.
- **N4** NICE. Hypertension in adults: diagnosis and management. NG136, 28.08.2019, aktualisiert 26.02.2026.
  Empfehlungen 1.2.2 und 1.2.3 (140/90), 1.5.1 (180/120). https://www.nice.org.uk/guidance/ng136/chapter/Recommendations.
- **N5** NICE. Head injury: assessment and early management. NG232, 18.05.2023. Empfehlungen 1.3.1–1.3.5 (GCS,
  pädiatrische Fassung, Ausgangswert), 1.4.4 (unter 15), 1.4.6 (8 oder weniger), 1.5.10 (unter 1 Jahr pädiatrische
  GCS unter 15), 1.8.12 (pädiatrische Modifikation bei präverbalen Kindern) und „Terms used" (leicht 13–15, mittel
  9–12, schwer 8 oder weniger).
  https://www.nice.org.uk/guidance/ng232/chapter/Recommendations.
- **D1** American Diabetes Association Professional Practice Committee. 6. Glycemic Goals, Hypoglycemia, and
  Hyperglycemic Crises: Standards of Care in Diabetes—2026. Diabetes Care 2026;49(Suppl 1):S132. DOI
  10.2337/dc26-S006. Tab. 6.2 und 6.4. https://pmc.ncbi.nlm.nih.gov/articles/PMC12690178/.
- **D2** American Diabetes Association Professional Practice Committee. 2. Diagnosis and Classification of Diabetes:
  Standards of Care in Diabetes—2026. Diabetes Care 2026;49(Suppl 1):S27. DOI 10.2337/dc26-S002. Tab. 2.1 und 2.2.
  https://pmc.ncbi.nlm.nih.gov/articles/PMC12690183/.
- **B1** O'Driscoll BR, Howard LS, Earis J, Mak V. British Thoracic Society Guideline for oxygen use in adults in
  healthcare and emergency settings (Zusammenfassung). BMJ Open Respir Res 2017;4:e000170. DOI
  10.1136/bmjresp-2016-000170. Empfehlungen A2, A3, C3; Tab. 1–4.
  https://pmc.ncbi.nlm.nih.gov/articles/PMC5531304/.
- **A1** Research Gaps in Primary Pediatric Hypertension. Pediatrics 2019. DOI 10.1542/peds.2018-3517. Tab. 1
  (Definitionen nach AAP 2017). https://pmc.ncbi.nlm.nih.gov/articles/PMC6564054/.
- **A2** New guidelines for hypertension in children and adolescents. J Clin Hypertens 2018. DOI 10.1111/jch.13285.
  Tab. 1 und Text (AAP 2017). https://pmc.ncbi.nlm.nih.gov/articles/PMC8031116/.
- Nicht am Original geprüft (nur über A1/A2): Flynn JT et al. Clinical Practice Guideline for Screening and
  Management of High Blood Pressure in Children and Adolescents. Pediatrics 2017;140(3):e20171904.
- Nur für Optionen in Abschnitt 7, nicht als Grenze verwendet:
  - **C1** Evaluation and Management of Asymptomatic Bradyarrhythmias. Curr Cardiol Rev 2021;17(1):60–67. DOI
    10.2174/1573403X16666200721154143. https://pmc.ncbi.nlm.nih.gov/articles/PMC8142361/ (gibt ACC/AHA/HRS 2018 und
    EHRA 2019 wieder; über ein Abrufwerkzeug gelesen).
  - **G1** Geneva II, Cuzzo B, Fazili T, Javaid W. Normal Body Temperature: A Systematic Review. Open Forum Infect Dis
    2019;6(4):ofz032. DOI 10.1093/ofid/ofz032. https://pmc.ncbi.nlm.nih.gov/articles/PMC6456186/, Zusammenfassung und
    Tab. 3 (über ein Abrufwerkzeug gelesen, Bereiche wörtlich zitiert).
