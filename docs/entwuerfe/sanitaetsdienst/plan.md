# Sanitätsdienst: Plan (wiederhergestellt am 19.12.2026)

Die Fassung 2 vom 14./15.12.2026 ging bei einem Rechnerwechsel verloren. Diese Fassung ist aus dem Gespräch
mit dem Owner wiederhergestellt: Entscheidungen, Kurzfassung, Zugang, Ersteinschätzung, Regulatorik, Pakete und
Fragen stehen wörtlich oder sinngemäß wie dort. Was hier fehlt, wird beim Bauen aus dem Code und diesen Grundsätzen
abgeleitet, nicht erfunden; Lücken als Frage an den Owner.

## Vorhaben (Owner, 14.12.2026)

„Für die Sanitätsdienste so ein System, wo man wie z. B. auch in der Notaufnahme die Patientenverwaltung vornehmen
kann, mit Triage-Management, Dokumentation wie in der Patientendoku mit dem gleichen Formular und ein
Übersichtsdashboard, wo man freie/belegte Betten sowie die wichtigsten Infos vom Patienten sieht.“

## Entscheidungen des Owners (fest)

14.12.2026:
- 5 Stufen wie in der Notaufnahme: Rot SOFORT, Orange SEHR DRINGEND, Gelb DRINGEND, Grün NORMAL, Blau NICHT
  DRINGEND. Je Stufe eine Ziel-Wartezeit, die die Organisation einstellt, dazu Erinnerung an die Nachsichtung. Die
  Stufe setzt **immer der Mensch**; Responda schlägt keine vor, rechnet keine aus, nutzt keine KI. Kein Nachbau
  geschützter Systeme, kein Name eines lizenzierten Systems.
- Plätze (Liegen, Stühle, Beobachtung) aus einer Vorlage je Standort (Sanitätswache, UHS), beim Dienst übernehmen und
  anpassen.
- Tafel: Initialen, Alter, Stufe (immer auch als Wort), kurze Beschwerde, Zeit seit Aufnahme, Platz, Stand. Der volle
  Name erst beim Antippen.
- Zugriff: wer beim Dienst eingetragen ist (präzisiert am 15.12.: Dienstliste, siehe F1).

15.12.2026:
- F1 eigene **Dienstliste**, bestätigt von Führung, Leitung oder Leitung der Stelle. „Ich war dabei“
  (`einsatz_anwesenheit`) und `einsatz_personen` geben nie Zugang (dort trägt sich jeder selbst ein bzw. jedes
  Protokoll mit der Nummer trägt jemanden ein).
- Entwürfe (Tafel, Bildschirm der Stelle, Aufnahme, Patient, Einrichten, Stelle eröffnen) so bauen.
- Alle übrigen Empfehlungen F2–F10, F12–F14 übernommen; Wortlaut der neuen Verbleib-Werte stimmt der Owner später mit
  der ärztlichen Leitung ab.

17.12.2026 (ersetzt F11 „Ampel überall abbauen“):
- „Die Ampel ist schon sinnvoll, vielleicht wäre es gut, wenn man das mit dem Alter verknüpft, also dass das dann von
  Rot bis Grün anzeigt.“ Auf Nachfrage: **Responda bringt Werte mit** (Vorgabewerte je Altersgruppe aus
  veröffentlichten Quellen; die ärztliche Leitung kann sie später anpassen, in „Ziele und Takte“, P6).
- Zugesagt: ohne bekanntes Alter keine Farbe (nur Eingabeprüfung „ungewöhnlich, bitte prüfen“ bei unmöglichen Werten
  oder Zahlendrehern); Farbe immer mit Wort, nie allein; im Sanitätsdienst kein Einfluss auf Stufe oder Reihenfolge der
  Tafel. MDR-Einordnung vor dem ersten echten Dienst fachkundig klären.

19.12.2026: Reihenfolge P1 → P3 → P2; Zwischenstände auf dem Arbeitszweig `claude/sanitaetsdienst` sichern (Netlify
veröffentlicht nur `main`; auf `main` nur nach „Pushen“).

26.12.2026:
- **Notfall draußen:** „Wenn draußen auf dem Sanitätsdienst ein Notfall ist, soll ab da schon ein lückenloses Protokoll
  erstellt werden, das dann automatisch gleich mit übertragen wird.“ Entwürfe gezeigt, „bau es so“: siehe 7.7. Responda ruft
  weiterhin niemanden, Funk bleibt Pflicht.
- **Protokolle an andere Organisationen** (Schritt 2, noch nicht freigegeben, erst nach einem weiteren Ja und dem Blick auf
  den Datenschutz): in der App per QR (einmalig, rund 15 Minuten, dazu ein kurzer Code) oder online an eine Partnerorganisation,
  die beide Leitungen bestätigt haben. Die Empfänger bekommen ein eigenes, vorausgefülltes Protokoll als Kopie, ohne
  Unterschriften, Besatzung, Einsatznummer und Freigabe, mit dem Vermerk „übernommen von …“; beide sehen, wer wann was
  übergeben hat. Im Eingang und in Push steht kein Patientenname; zurückziehen geht, bis es geöffnet ist, sonst Ablauf nach
  24 h. Vor jeder Übergabe tippt ein Mensch.
  Entwürfe gezeigt (neun Ansichten) und 16 Fragen an den Datenschutz geschrieben: `uebergabe-datenschutz.md`. Fragen 1 bis 6
  müssen vor dem Bauen beantwortet sein. Aus den Fragen kämen dazu: Widerspruch des Patienten eintragen (sperrt die
  Übergabe) und einzelne Abschnitte abwählen; beides ist noch nicht gezeichnet. Vorschlag: erst QR, dann online.
  Der Owner hat den Entwürfen zugestimmt (26.12.2026). Gebaut wird erst, wenn die Fragen 1 bis 6 beantwortet sind.

## Kurzfassung

- Neue App **„Sanitätsdienst“** (Modul `sanitaetsdienst`, Pfad `/sanitaetsdienst`). Je Einsatz eine oder mehrere
  **Behandlungsstellen** (z. B. UHS Marktplatz, Sanitätswache). Ihre Plätze kommen aus einer **Standort-Vorlage**.
  Aufnehmen geht mit einem Tipp (nur die Fallnummer ist Pflicht, Nummer und Zeit setzt der Server), der Rest später.
- Während des Dienstes liegen Patientendaten nur in gesperrten Sammlungen `sanitaet_*`, erreichbar nur über Routen.
  Das Protokoll in `patients` entsteht beim **Abschluss**; spätestens 24 h nach dem Ende des Zugangs legt es der Server
  selbst an („nicht abgeschlossen“). `patients` bekommt kein neues Feld und keinen neuen Status, nur einen
  Server-Schlüssel `sanitaetsdienst` im payload (Verlauf mit Notizen und wer geschrieben hat).
- **Voraussetzung:** Punkt 2 geschlossen (P1).
- Dokumentiert wird mit **demselben Formular** (`src/pages/public/doku/Doku.tsx`) im neuen Modus „Fall“. Listen
  (Maßnahmen, Verlauf) werden Eintrag für Eintrag zusammengeführt, abgeleitete Felder danach neu gerechnet. Vorher
  bekommen die Listen des Formulars zufällige Kennungen (P3).
- Der große Bildschirm ist ein **gekoppeltes Gerät der Stelle** (Code der Stellenleitung), keine persönliche
  Anmeldung. Er sieht nur die Tafel dieser Stelle und auf Antippen den Namen (ohne Geburtsdatum, schließt nach 30 s,
  protokolliert; PIN davor wählbar je Organisation).
- Erinnerungen in **jedem** Stand (wartet, Behandlung, Beobachtung, Transport), ruhig, ohne Ton und ohne Push.

## 1. Ablauf

- **Einrichten:** Standort-Vorlagen (Bereiche und Plätze). Die ärztliche Leitung trägt Ziel-Wartezeiten, Takte und die
  MANV-Schwelle ein und bestätigt sie (`bestaetigt_von`). Responda gibt keine Zahlen vor; ohne Bestätigung lässt sich
  keine Stelle eröffnen.
- **Dienst:** Der Dienst ist ein Einsatz. Darin wird eine Behandlungsstelle eröffnet: Vorlage kopieren und anpassen,
  Ende ist Pflicht. Kein Probealarm (an Proben gibt es keine Stellen).
- **Dienstliste:** Zugang nur nach Bestätigung, auch vorab planbar. Die Leitung der Stelle ernennen nur Führung oder
  Leitung.
- **Aufnehmen:** Pflicht ist nur der Tipp. Wahlweise: Kennzeichen, Name, Initialen oder „unbekannt“; Alter in Jahren
  oder Monaten, auch „geschätzt“; Kurzbeschwerde (Freitext, kein Katalog), Stufe, Platz; „Angekommen um …“ (höchstens
  3 h zurück); ein leiser Hinweis auf ähnliche Fälle (nur Initialen, Alter, Zeit; nie Zustand).
- **Einschätzen und Nachsehen:** nur am Fall auf dem persönlichen Gerät („Nachgesehen, unverändert“ mit „Rückgängig“;
  „Neu einschätzen“ ohne Vorwahl).
- **Weiter am Fall:** Platz (Verlegen), Stand, Zuständigkeit und Übergabe im Team, Protokoll im selben Formular,
  Übergabe an den Rettungsdienst, Verbleib (mit neuen Werten wie „verstorben“, „an Sorgeberechtigte“, „an die
  Polizei“, unter 18 „an wen?“; „Behandlung/Transport abgelehnt“).
- **Abschluss:** Das Protokoll entsteht in `patients` (genau eins). Unterschrift nur mit dem Abschluss. Nach 24 h ohne
  Abschluss legt der Server es an („nicht abgeschlossen“).
- **Storno:** nur bei leerer Doku (mit Doku: Leitung oder ärztliche Leitung).
- **Viele zugleich:** ab der MANV-Schwelle ein ruhiges Band; Aufnahme dann standardmäßig nur mit Kennzeichen und Platz.
- **Kleine Hilfeleistung** (F10): Bagatellen mit kleiner Pflichtkarte im selben Formular, nur ohne Messwert und ohne
  erweiterte Maßnahme; „nicht erhoben“ als ausdrückliche Angabe.

## 2. Datenmodell (Überblick)

Gesperrte Sammlungen (alle API-Regeln null), nur über Routen unter `/api/responda/sanitaet/`:
`sanitaet_standorte`, `sanitaet_einstellungen`, `sanitaet_stellen`, `sanitaet_dienstliste`, `sanitaet_faelle`,
`sanitaet_dokus`, `sanitaet_verlauf` (unveränderlich), `sanitaet_zugriffe` (unveränderlich), `sanitaet_bildschirme`.
Verweise als Text-Kennung mit Kopie des Namens (wie in der Einsatzdoku). Einsatznummer im Fall gesperrt. Ein Einsatz
mit offenen Stellen lässt sich nicht löschen, abschließen oder umnummerieren.

## 3. Zugriff

### 3.2 Wann jemand Zugang hat (alle Bedingungen)
1. Konto aktiv, nicht abgelaufen, keine Teilnehmenden, eigene Organisation, Modul frei.
2. Ein Eintrag mit Status `aktiv` in der Dienstliste dieses Einsatzes, `wirksam_ab` erreicht. Bestätigt hat ihn die
   Führung (`einsaetze`), die Leitung (`admin`) oder eine Person, die **beim Bestätigen** selbst als `leitung` aktiv in
   der Liste stand (`bestaetigt_als`, festgeschrieben). Wird diese Leitung später ausgetragen, bleiben ihre
   Bestätigungen gültig. Die Rolle `leitung` vergeben nur Führung oder Leitung.
3. Der Einsatz ist „aktiv“ und keine Probe.
4. Eine Stelle des Einsatzes ist `offen`, und es gilt eins von beiden: jetzt höchstens 60 min nach ihrem `bis`, oder an
   der Stelle ist ein Fall anwesend (Stand nicht `beendet`/`storniert`) und jetzt höchstens 12 h nach `bis`. Die Tafel
   zeigt ab `bis` „Dienst überzogen: 3 Patienten anwesend. Verlängern oder Verbleib eintragen“.

### 3.3 Wer was darf
| Wer | Tafel | Name, Verlauf, Doku | Aufnehmen, einschätzen, dokumentieren | Stelle und Dienstliste |
|---|---|---|---|---|
| Aktiv in der Dienstliste (Helfer) | ja | ja | ja | eigene Anfrage, eigene Fälle übergeben |
| Aktiv mit Rolle `leitung` | ja | ja | ja | Plätze, Ende (begrenzt), Helfer eintragen und bestätigen, Storno bei leerer Doku, Bildschirm koppeln, Stelle beenden |
| Führung (`einsaetze`), nicht in der Liste | ja (alle laufenden Dienste) | nein; trägt sich bei Bedarf selbst ein, protokolliert | nein | ja, alles, auch Leitung der Stelle ernennen |
| Ärztliche Leitung (`patienten`), Leitung (`admin`) | ja | ja, auch nach dem Dienst | nur mit Eintrag in der Liste | Leitung ja; beide: Storno mit Doku, offene Fälle übernehmen |
| Zuständig ohne Abschluss (Nachlauf) | nein | nur diese Fälle, 24 h nach Ende des eigenen Zugangs | nur diese Fälle abschließen | nein |
| Gekoppelter Bildschirm | nur Tafel dieser Stelle | nur Name auf Antippen (30 s) | nein | nein |
| Supervisor | nur in der eigenen Organisation wie Leitung; nie Absender, kann nie abschließen | | | |

Ziele und Takte stellen Leitung und `patienten` ein, Standorte Leitung und Führung. Kein neues Recht nötig.

### 3.4 Ende, Verlängern, Austragen
- Austragen `normal`: Zugang endet sofort; Nachlauf für eigene zugeordnete Fälle bleibt. Austragen `entzogen`
  (Führung, Leitung): endet auch den Nachlauf. Vorher Übergabe der eigenen Fälle. Die letzte Leitung der offenen Stelle
  lässt sich nur mit Nachfolge austragen.
- Verlängern: Leitung der Stelle je Schritt höchstens 4 h und höchstens bis `von` + 24 h; darüber nur Führung oder
  Leitung (höchstens 7 Tage ab `von`). Jedes Verlängern in den Verlauf. Ab 30 min vor `bis` Hinweis auf der Tafel.
- Nachlauf: nur ausdrücklich zugeordnete Fälle (zuständig oder „ich schließe ab“), höchstens 10 je Person, 24 h nach
  Ende des eigenen Zugangs. Danach Überführung durch den Takt.

### 3.5 Zugriffsprotokoll
Ohne Flut: höchstens ein Eintrag je Person und Fall in 10 min; das Aufdecken eines Namens immer. Nie Inhalte im Log.

## 4. Ersteinschätzung

| Kennung | Wort (vorn) | Farbe | Ziel-Wartezeit | Nachsichtung, solange wartend oder Transport |
|---|---|---|---|---|
| `rot` | SOFORT | rot | Organisation | Organisation |
| `orange` | SEHR DRINGEND | orange | Organisation | Organisation |
| `gelb` | DRINGEND | gelb | Organisation | Organisation |
| `gruen` | NORMAL | grün | Organisation | Organisation |
| `blau` | NICHT DRINGEND | blau | Organisation | Organisation |
| leer | NOCH NICHT EINGESCHÄTZT | grau (gestrichelt) | Ersteinschätzung binnen (Organisation) | |

Dazu je Organisation: Takt „in Behandlung, zuletzt gesehen“ und Takt „Beobachtung“.
- Wort vor Farbe überall. Die Stufen werden nie auf MANV-Sichtungskategorien abgebildet.
- **Keine vorbelegten Zahlen** (F13): Felder „von der ärztlichen Leitung festzulegen“. Technische Grenzen: Ziel
  0–480 min, Nachsichtung, Behandlung und Beobachtung 5–240 min, Ersteinschätzung 1–60 min.
- Rechnung (rein, Zwilling mit Prüffällen): Ankunft = `ankunft_angegeben`, sonst `erfasst_am`. Wartezeit von der
  Ankunft bis `behandlung_ab`, sonst bis jetzt. Ziel überschritten: Wartezeit größer als das Ziel der aktuellen Stufe.
  Erinnerung je Stand (Bezug `letzte_sichtung_am`): `wartet` Takt der Stufe (ohne Stufe: Ersteinschätzung binnen Frist
  ab Ankunft), `behandlung` Takt „zuletzt gesehen“, `beobachtung` Takt „Beobachtung“, `transport` Takt der Stufe,
  `beendet`/`storniert` keine. Prüffall über alle Stände × alle Stufen (auch leer). Wartebereich sortiert nach der vom
  Menschen gesetzten Stufe und der Wartezeit; Messwerte spielen nie eine Rolle.
- Anzeige ohne Alarm: „Jetzt fällig“ als Text („Ziel 60 min, wartet 64 min“); Dauern immer mit Einheit („42 min“,
  „1 h 12 min“); kein Blinken, kein Ton, kein Push. Responda alarmiert nie.
- Keine Vorschläge: keine Vorbelegung einer Stufe, keine Rechnung aus Beschwerde, Alter oder Vitalwerten, kein Katalog
  von Leitsymptomen, keine Diskriminatoren, keine Flussdiagramme, kein lizenziertes System, keine KI.
- MANV-Schwelle (F12): Zahl und Text je Organisation; ruhiges Band; Responda übernimmt keine Sichtung.

## 5. Regulatorik und Datenschutz

- Reine Verwaltung und Dokumentation ist kein Medizinprodukt (MDCG 2019-11); Software, die Daten zum Nutzen einzelner
  Patienten auswertet, schon (MDR Regel 11, mindestens IIa). Die **Vitalwert-Ampel nach Alter** (Entscheidung
  17.12.2026) ist eine solche Auswertung: vor dem ersten echten Dienst fachkundig klären, ob CE-Kennzeichnung nötig ist.
  Die Ersteinschätzung bleibt Verwaltung (Mensch setzt, Responda speichert, Zeiten gegen Ziele der Organisation).
- Nie: Stufe berechnen oder vorschlagen; nach Messwerten sortieren oder Transporte priorisieren; Scores automatisch
  rechnen; Verschlechterung erkennen; KI; Werbung als „Triage-System“ oder Entscheidungshilfe.
- Zweckbestimmung: „Verwaltet und dokumentiert Patienten im Sanitätsdienst; trifft und unterstützt keine Entscheidung
  über die Ersteinschätzung. Das Verfahren legt die Organisation fest und schult es.“
- Datenschutz: Art. 9 DSGVO; Zweckbindung (keine Auswertung je Helfer); Tafel mit Initialen; Name nur auf Antippen,
  protokolliert; Push, Log und KI bekommen nichts. Löschen (F4): Protokoll wie heute; Arbeitsdaten je Fall 30 Tage
  nach Überführung oder Storno; Zugriffe, Dienstliste, Bildschirme 1 Jahr; Statistik nur anonym je Stelle.
- Gerät: Entwurf und Tafel-Stand verschlüsselt, an Person gebunden (24 h bzw. 6 h); Warteschlange an Person und Einsatz
  gebunden, höchstens 24 h.

## 6. Oberfläche (nach den Entwürfen vom 15.12.2026)

Dunkelrot-Design im gemeinsamen Rahmen mit den Bausteinen von Design A (Einsätze: `tiefe.tsx`, `EZA_CSS`).
- **Tafel** (Telefon eine Spalte: Jetzt fällig, Wartebereich, Plätze als Kacheln je Bereich, Protokoll offen; ab 900 px
  zwei Spalten, rechts die Plätze). Zahlen im Kopf: anwesend, wartet, Plätze frei; „Dienst bis 22:00“.
- **Bildschirm der Stelle** (quer, eine Spalte je Bereich und eine für den Wartebereich, große Uhr; Name auf Antippen).
- **Aufnehmen** (oben „Nur Nummer“, dann freiwillige Felder, Stufe untereinander, nur freie Plätze).
- **Patient** (Nachsichtung, Neu einschätzen ohne Vorwahl, Name zeigen, Platz und Stand, Verlauf, Beenden als Blatt).
- **Einrichten:** Standort-Vorlage; Ziele und Takte (leer, bis die ärztliche Leitung einträgt); Stelle eröffnen.
- Stufenfarben (Funktionsfarben, immer mit Wort vorn; linke Kante einer Zeile trägt nur die Stufe):
  Sofort Rot `#c4161c` (Schrift weiß), Sehr dringend Orange `#ef7d1a` (dunkel), Dringend Gelb `#f5c518` (dunkel),
  Normal Grün `#1a7a3a` (weiß), Nicht dringend Blau `#1c5fb8` (weiß), noch nicht eingeschätzt gestrichelt ohne Farbe.
  Getrennt von den Statusfarben der App.

## 7. Pakete

| Paket | Inhalt |
|---|---|
| P1 Punkt 2 | Regeln `patients`/`access_logs` härten (Skript mit Sicherung), Filter über Verweise sperren, PatientView ohne eigenes `access_logs`, Einsätze-Detail nur mit `fields` |
| P2 Rechenkern | `src/lib/sanitaet/` (stufen, einstellungen, fristen, plaetze, zugang, fall, anzeige, aehnlich, vorbelegung, aufbewahrung, manv) + Zwilling `pb_hooks/sanitaet-regeln.js`, Prüffälle mit Gleichlauf. Gebaut am 25.12.2026, siehe 7.1 |
| P3 Formular-Vorarbeit | Vitalwert-Ampel nach Alter (eine Rechnung für alle Stellen), Kennungen in Listen, Zusammenführen. Gebaut am 25.12.2026: `src/lib/vitalAmpel.ts`, `src/pages/public/doku/zusammenfuehren.ts` (Konflikte zeigt P5) |
| P4 Server | `sanitaet.pb.js`, Routen, Takt, Bildschirm-Kopplung, Einrichtungsskript, Doku |
| P5 Formular Modus Fall | `Doku.tsx` mit `fall`-Prop, Entwurf je Person und Fall, Konflikte, Kleine Hilfeleistung. Gebaut am 25.12.2026, siehe 7.3 |
| P6 App-Rahmen und Einrichten | Registrierung der App, Standorte, Ziele und Takte, Stelle eröffnen, Dienstliste. Gebaut am 25.12.2026, siehe 7.4. Offen: Ampelwerte je Organisation anpassen |
| P7 Tafel, Aufnahme, Fall, Bildschirm | Seiten, Abfrage im Takt, Übergabe, MANV-Band. Gebaut am 25.12.2026, siehe 7.5 |
| P8 Ohne Netz | Tafel-Stand im Tresor, Ereignisse, Warteschlange, Papiervorlagen. Gebaut am 26.12.2026, siehe 7.6 |
| Notfall draußen | Protokoll ab dem Losgehen, Zeiten des Weges, Ort und Trupp, Platz freihalten, andere Behandlungsstelle. Gebaut am 26.12.2026, siehe 7.7 |
| P9 Nachbereitung | Auswertung anonym, Verweis im Einsatz, Vorschlag „Ich war dabei“ aus der Dienstliste. Gebaut am 26.12.2026, siehe 7.8 |
| Fachbegriffe | Alle Texte des Sanitätsdienstes auf Fachsprache umgestellt. 26.12.2026, siehe 7.9; frühere Abschnitte dieses Plans nennen noch die alten Wörter |

Erster echter Dienst erst nach P8 und nach der fachkundigen Klärung (5).

### 7.1 Rechenkern (P2), gebaut am 25.12.2026

- `src/lib/sanitaet/`, dazu `personen` (Konto, Modul), `stelle`, `dienstliste`, `verbleib`. Reine Rechnung: „jetzt“ und
  neue Kennungen kommen immer von außen.
- `pb_hooks/sanitaet-regeln.js` wird **erzeugt** (`npm run sanitaet-regeln`), nie von Hand geändert;
  `sanitaetGleichlauf.test.ts` schlägt an, wenn sie veraltet ist. 7.266 zufällige Fälle liefen in PocketBase 0.23.4 und
  0.40.5 gleich wie in der App.
- Beim Bauen festgelegt, weil der Plan es offen ließ (Owner kann es ändern):
  - Noch nicht Eingeschätzte stehen in einer eigenen Gruppe, nicht zwischen den Stufen; unter „Jetzt fällig“ zuerst.
  - Zurück auf „Wartet“: Die Wartezeit läuft wieder ab der Ankunft. „Beobachtung“ beendet sie wie „In Behandlung“,
    „Wartet auf Transport“ nicht.
  - „Beenden“ lässt sich zurücknehmen, solange das Protokoll offen ist; „Nachgesehen“ 10 min lang von derselben Person.
  - Ziele und Takte haben einen gültigen Stand und einen Entwurf: Wer im Dienst etwas ändert, ändert nichts an den
    laufenden Erinnerungen, bis die neuen Zahlen bestätigt sind. Bestätigen dürfen Leitung und Recht `patienten`.
  - Vor dem Austragen müssen nur anwesende Fälle übergeben sein; offene Protokolle bleiben im Nachlauf.
  - Im Zweifel fällig: Ist eine Zeit unlesbar oder fehlt ein Takt, steht der Fall unter „Jetzt fällig“.
  - Die Kurzbeschwerde füllt nicht das Pflichtfeld „Notfallgeschehen“.
- Offen: „Kleine Hilfeleistung“ (F10) kommt mit P5, weil die Liste der erweiterten Maßnahmen von der ärztlichen Leitung
  kommen muss. Wortlaut der Verbleib-Werte (F5) in `verbleib.ts` ist ein Entwurf.
- Aus dem Plan vom 14.12.2026 wiedergefunden, für P4 und P7: Führung sieht nie Namen ohne eigenen Eintrag; die
  Fallnummer wird auch nach einem Storno nicht neu vergeben; das Ereignis `manv` kommt in den Verlauf; Prüffälle für den
  Server (ohne Zugang, abgelehnt, ausgetragen normal und entzogen, Überziehen, Probe, fremde Organisation, Modul aus,
  409 bei Fall, Platz und Doku, genau ein Protokoll, Bildschirm nur Tafel, kein Name im Log); Probelauf mit 30
  erfundenen Fällen, 3 Geräten und 1 Bildschirm.

### 7.2 Server (P4), gebaut am 25.12.2026

- `pb_hooks/sanitaet.pb.js` (Wege, Sperren, Takt), `sanitaet-server.js` (Lesen und Schreiben), Skript
  `scripts/sanitaet-einrichten.py`, Prüflauf `pruefung.mjs` in diesem Ordner. Sammlungen, Fristen und Einrichten:
  `docs/pocketbase-regeln.md`, „Sanitätsdienst: Sammlungen und Routen“.
- Beim Bauen festgelegt (Owner kann es ändern):
  - Jede Änderung am Fall nennt die Fassung, die das Gerät kennt. Ist sie veraltet, kommt 409 mit dem gespeicherten Stand.
    Ausnahmen, weil sie nichts überschreiben: „Nachgesehen“, Notiz und ohne Netz erfasste Einschätzungen.
  - Jeder Vorgang trägt eine Kennung vom Gerät: Eine Wiederholung nach verlorener Antwort zählt einmal.
  - Öffnen der Doku steht eigens im Zugriffsprotokoll, weil das Formular den Namen enthält.
  - PIN für den Namen am Bildschirm: 4 bis 8 Ziffern, 5 falsche Eingaben sperren 15 min. Kopplungs-Code: 8 Zeichen,
    10 min, einmal; höchstens 6 Bildschirme je Stelle.
  - Den Zugang entziehen nur Führung und Leitung; die Leitung der Stelle trägt normal aus.
  - Übernimmt der Server ein Protokoll, steht es bei den übrigen offenen zum Gegenzeichnen, ohne Unterschrift.
- Für P9: Die Statistik braucht Zeiten und Stufen, bevor die Arbeitsdaten nach 30 Tagen gehen. Entweder vorher
  Zahlen ohne Personenbezug speichern oder aus `payload.sanitaetsdienst` der Protokolle rechnen.
- Das Zugriffsprotokoll eines Falls lässt sich in der
  App nur ansehen, solange es den Fall gibt (30 Tage); danach nur noch für den Superuser.

### 7.3 Formular am Fall (P5), gebaut am 25.12.2026

- Seite `/sanitaetsdienst/protokoll/:fallId` (`src/pages/sanitaet/FallProtokoll.tsx`); verlinkt sind bisher nur offene
  Protokolle auf der Startseite (P6), der Weg vom Patienten aus kommt mit P7. Die Maske ist dieselbe (`Doku.tsx`, Prop `fall`), ohne Entwurf und Absenden des normalen
  Protokolls.
- `schreiber.ts` (ohne React, mit Prüffällen) speichert von selbst, führt zusammen, was andere zugleich schreiben, und
  hält auf dem Gerät nur, was der Server noch nicht hat: verschlüsselt, höchstens 24 h, weg beim Abmelden. Ging eine
  Antwort verloren, geht zuerst genau derselbe Stand noch einmal hinaus, sonst entstünde ein Konflikt mit sich selbst.
- Beim Bauen festgelegt (Owner kann es ändern):
  - Schreiben zwei dasselbe Feld verschieden, bleibt der gespeicherte Wert stehen und die Karte „Verschieden
    eingetragen“ fragt nach. Offene Fragen halten den Abschluss auf.
  - Pflicht im Dienst: Auftragsnummer, Alarmzeit, Einsatzart, Ankunft, Transportziel und Übergabeort entfallen; der
    Übergabe-Befund gilt nur bei Übergabe an Rettungsdienst oder andere Stelle. Im normalen Protokoll ist nichts anders.
  - Einsatznummer und Unterschrift stehen fest, beides setzt der Server.
- **Kleine Hilfeleistung** (`src/katalog/dienst.ts`), Entwurf bis zur ärztlichen Leitung: drei Fragen (was passiert, was
  festgestellt, was getan). Der Satz „Befund nach xABCDE und Vitalwerte nicht erhoben“ steht in den Bemerkungen und auf dem
  Ausdruck. Sobald ein Messwert, ein Befund, ein Medikament, eine erweiterte Maßnahme oder eine Übergabe dasteht, gilt
  wieder das volle Protokoll, mit Hinweis.
- Geprüft im Browser mit zwei Telefonen an einem Fall: gleichzeitig schreiben, Konflikt, Funkloch mit Neuladen, verlorene
  Antworten (auch beim Abschluss: ein Protokoll), Abmelden in einem anderen Fenster, dazu das normale Protokoll.
- **Nachtragen nach dem Abschluss** (Owner, 25.12.2026): Mitschreibende finden das Protokoll in Unitas mit „Bearbeiten“, ohne
  „Freigeben“. Speichern zwei gleichzeitig, führt die Maske zusammen (`src/pages/public/doku/nachtrag.ts`) und fragt nur, wo
  dieselbe Angabe verschieden ist. Mit zwei Telefonen geprüft, auch Freigabe, während jemand noch schreibt.
- „Zurück“ führt zur vorigen Seite, sonst zur Startseite des Sanitätsdienstes.

### 7.4 App-Rahmen und Einrichten (P6), gebaut am 25.12.2026

- Modul `sanitaetsdienst` in `src/lib/freigabe.ts`: nur ausdrücklich zu buchen (`nurAusdruecklich`), nur zusammen mit
  Einsätze und Patienten (`braucht`). „Nichts eingetragen“ heißt hier nicht frei. App, Supervisor-Seite, Formular- und
  Push-Hook rechnen gleich, ein Prüffall vergleicht alle Kombinationen. Kachel im Hub mit eigenem Symbol.
- `/sanitaetsdienst` (`src/pages/Sanitaetsdienst.tsx`, Seiten in `src/pages/sanitaet/`, Rechnung mit Prüffällen in
  `einrichten.ts`), Seiten über `?seite=`: Start, `dienst`, `eintragen`, `eintrag`, `eroeffnen`, `stelle`, `standorte`,
  `standort`, `standort-neu`, `ziele`. Dunkelrot-Design mit den Bausteinen von Design A.
- Ein Dienst ist ein Einsatz mit mindestens einer Behandlungsstelle. Angelegt wird er unter Einsätze; die Startseite zeigt
  laufende Einsätze ohne Behandlungsstelle zum Auswählen.
- **Ziele und Takte:** alles leer, Responda schlägt nichts vor. Ein Entwurf ändert nichts, erst „Bestätigen“ (Leitung oder
  ärztliche Leitung, mit Name und Zeit) macht die Zahlen gültig; vorher lässt sich keine Behandlungsstelle eröffnen.
  Speichert jemand dazwischen, bleiben die eigenen Eingaben stehen und der andere Wert steht daneben.
- **Behandlungsstelle:** Standort als Vorlage (Kopie) oder frei; das Ende ist Pflicht und nie vorbelegt. Geht die Antwort
  beim Eröffnen verloren, entsteht beim zweiten Versuch keine zweite Stelle.
- **Dienstliste:** Zugang anfragen, bestätigen, eintragen (mehrere, auch mit späterem Beginn), Aufgabe ändern, austragen,
  Zugang entziehen. Beim Entziehen steht da, welche Fallnummern jetzt niemanden haben. Ernennen und entziehen nur Führung
  und Leitung. Auf keiner dieser Seiten steht etwas über Patienten.
- Geprüft im Browser gegen PocketBase 0.23.4 mit Leitung, Führung, ärztlicher Leitung, Leitung der Stelle, Helfern,
  Teilnehmenden und Organisationen ohne das Modul; gleichzeitiges Ändern, verlorene Antwort, ohne Netz; Telefon (auch 320 px),
  Computer, dunkel.
- Offen: **Ampelwerte je Organisation anpassen** (Entscheidung oben). Das ändert die Anzeige in allen Patientenformularen,
  auch im öffentlichen, und wird deshalb ein eigener Schritt.

### 7.5 Tafel, Aufnahme, Patient, Bildschirm (P7), gebaut am 25.12.2026

- Seiten unter `/sanitaetsdienst?seite=`: `tafel&s`, `platz&s&p`, `aufnahme&s(&p)`, `fall&f`, `angaben&f`, `beenden&f`,
  `bildschirme&s` (`tafel.tsx`, `aufnahme.tsx`, `fall.tsx`, `bildschirme.tsx`, gemeinsame Teile `patientTeile.tsx`). Reine
  Rechnung in `patient.ts` mit Prüffällen (`sanitaetPatient.test.ts`), die gegen den echten Rechenkern laufen.
- **Tafel:** Jetzt fällig, Wartebereich (nicht eingeschätzt zuerst, dann gesetzte Stufe und Wartezeit), Plätze je Bereich,
  Ohne Platz, Protokoll offen; fragt alle 15 s nach, ohne Verbindung steht die Uhrzeit des Stands da. Sortieren und
  Fälligkeit rechnet der Server. Freier Platz antippen: jemanden hinlegen oder dort aufnehmen. Führung ohne Eintrag sieht
  die Tafel, öffnet aber niemanden.
- **Aufnahme:** nichts ist Pflicht, „Nur Nummer“ genügt; die Nummer kommt erst vom Server. Die Stufe ist nie vorgewählt und
  abwählbar. Hinweis auf ähnliche Fälle. Geht die Antwort verloren, entsteht beim zweiten Versuch kein zweiter Patient.
  Bei „Viele zugleich“ nur Kennzeichen und Platz, der Rest auf Antippen. Gezählt wird, wer wartet oder noch nicht
  eingeschätzt ist.
- **Patient:** nachgesehen (10 min zurücknehmbar), neu einschätzen ohne Vorwahl, Platz, Stand, Übergabe, Notiz, Angaben,
  Verbleib, stornieren. Jeder Schritt trägt Fassung und eigene Kennung: Bei gleichzeitigem Ändern gewinnt der erste, der
  zweite sieht den neuen Stand; dieselbe Eingabe zählt nie doppelt. Bei „Angaben“ bleiben eigene Eingaben stehen, der andere
  Wert steht daneben. Name nur auf Antippen, 30 s, protokolliert; Leitung und ärztliche Leitung sehen „Wer hat hineingesehen“.
- **Bildschirm** (`/sanitaetsdienst/bildschirm`, `Bildschirm.tsx`): eigenes Gerät ohne Anmeldung, gekoppelt mit einem Code
  (einmal, 10 min). Feste Seite, Uhr nach dem Server, Stand höchstens 15 s alt; nach rund 50 s ohne Verbindung steht
  „alter Stand“ da, nach dem Trennen ist sofort nichts mehr zu sehen (spätestens bei der nächsten Abfrage). Name nur nach
  Antippen, mit PIN, wenn die Organisation eine festgelegt hat („Ziele und Takte“). Schrift am Fernseher so groß wie möglich.
- Geprüft im Browser gegen PocketBase 0.23.4: zwei Personen am selben Patienten, verlorene Antwort, belegter Platz, ohne
  Netz, falsch gehende Uhr und andere Zeitzone am Gerät, falsche PIN, Trennen; Telefon (auch 320 px), Tablet, Computer,
  Fernseher, dunkel. Hook-Prüflauf auf 0.23.4, 0.28.4 und 0.40.5. Am iPhone und an einem echten Fernseher noch anzusehen.

### 7.6 Ohne Netz und Papier (P8), gebaut am 26.12.2026

- **Was ohne Netz geht:** Tafel und Patienten lesen (letzter Stand, höchstens 6 h alt, mit Uhrzeit), aufnehmen, einschätzen,
  nachsehen, Notiz, Angaben, beenden, Protokoll schreiben. **Nur mit Netz:** Platz, Stand, Übergabe an eine andere Person, Name aufdecken (außer
  dem selbst eingegebenen), Protokoll abschließen, stornieren, zurücknehmen; zwei Geräte legten sonst Verschiedenes fest.
- **Nummer:** Die vergibt nur der Server. Bis dahin steht groß die Uhrzeit da und auf der Tafel „neu“; kommt die Nummer, sagt
  das Gerät „bitte aufs Bändchen schreiben“, bis es jemand bestätigt. War der gewählte Platz inzwischen belegt, steht der
  Patient im Wartebereich, und das Gerät sagt es.
- **Übertragen** (`geraet.ts`, reine Rechnung `ohneNetz.ts`): der Reihe nach, unter der Person und mit der Uhrzeit der Eingabe
  („nachgetragen“ im Verlauf), auch vom Hub aus und nach einem Neustart, immer nur ein Fenster. Eine verlorene Antwort wird
  nach 1,5 s wiederholt, danach spätestens alle 20 s; dank eigener Kennung zählt sie einmal. Hat jemand anderes den Patienten
  inzwischen geändert, geht Beenden nicht still durch: „Braucht dich“ mit „Trotzdem beenden“. Bei Angaben stört nur eine
  Änderung am selben Feld. Notiz und Nachgesehen lassen die Fassung am Server stehen (`OHNE_FASSUNG`); die Antwort nennt
  `vorher`, daran erkennt das Gerät fremde Änderungen dazwischen.
- **Seite „Noch auf dem Gerät“** (`?seite=wartet`): was wartet, was jemanden braucht, Nummern fürs Bändchen; Namen erst auf
  „Inhalt zeigen“. Beim Abmelden wird gewarnt; die Einträge bleiben für dieselbe Person liegen, nach 24 h löscht das Gerät den
  Inhalt und sagt, dass etwas fehlt. Eine andere Person am Gerät sieht und sendet sie nicht.
- **Protokoll:** beginnt ohne Netz mit Einsatznummer und den Angaben vom Gerät und führt später Feld für Feld zusammen; ein
  geschlossenes Protokoll geht von selbst raus (`liegend.ts`). Bei Streit am selben Feld entscheidet ein Mensch.
- **Papier** (`?seite=papier&s`, auch vorab von der Startseite): Aufnahmebogen (ein Patient, eine Seite) und Übersichtsliste
  (15 Zeilen, nur Initialen) zum Drucken (`druck.ts`), ohne Zielzeiten. „Vom Papier übertragen“ (`?seite=nachtrag&s`) verlangt
  die Uhrzeit vom Papier, höchstens 24 h zurück; danach „Schon beendet“ mit Uhrzeit.
- **Auf dem Gerät:** alles im Tresor verschlüsselt, Tafel-Stand und Entwürfe weg beim Abmelden. Im Zwischenspeicher des
  Service Workers liegt nichts vom Sanitätsdienst.
- Geprüft: Prüffälle mit nachgestelltem Server (`sanitaetGeraet.test.ts`, `sanitaetSchreiber.test.ts`; darin 300 zufällige
  Abläufe mit zwei Geräten); im Browser gegen PocketBase 0.23.4: Neustart ganz ohne Netz mit Service Worker, zwei Fenster,
  fremde Änderung dazwischen, belegter Platz, Dienstende vor dem Übertragen, Abmelden und andere Person am Gerät, 5,5 und 7 h
  später, 320 px bis Computer, Druck auf eine Seite. Am iPhone noch auszuprobieren (Flugmodus im echten Dienstablauf).

### 7.7 Notfall draußen, gebaut am 26.12.2026

- **Ein Patient, ein Protokoll, nur früher:** „Notfall draußen“ auf der Tafel, dann „Wir gehen los“ oder „Wir sind schon beim
  Patienten“. Pflicht ist nur der Tipp; Ort, Genauer und Trupp gehen später. Es ist dasselbe Formular wie sonst, ausgefüllt
  wird es von selbst: Losgegangen → `zeit_uebernahme`, Beim Patienten → `zeit_ankunft_patient`, Unterwegs → `zeit_abfahrt`,
  an den Rettungsdienst übergeben → `zeit_uebergabe`. „Angekommen“ hat im Formular kein Feld und steht im Verlauf. Was jemand
  im Formular selbst geändert hat, bleibt. Unterschrieben wird einmal am Schluss.
- **Stand `draussen`:** zählt nicht als anwesend, belegt keinen Platz und wird nie „fällig“. Wartezeit und Erinnerungen
  beginnen mit der Ankunft. Die Tafel zeigt den Abschnitt „Draußen, noch nicht hier“ über dem Wartebereich, der große
  Bildschirm denselben Streifen: Ort und Trupp („Lena B.“), nie einen Patientennamen, nie „Genauer“, kein Ton.
- **Zeiten:** Jeder Tipp setzt eine leere Zeit, nichts wird überschrieben. Vergessen: Uhrzeit antippen, berichtigen, nachtragen
  oder entfernen; sie muss zwischen den Nachbarn liegen, und im Verlauf stehen alte und neue Zeit. „Doch noch draußen“ nimmt
  eine versehentliche Ankunft zurück. „Schon hier? Angekommen“ überspringt vergessene Schritte.
- **Platz freihalten ist ein Vermerk, keine Sperre:** Wer den Platz dringender braucht, belegt ihn trotzdem. Tafel
  und Trupp sehen es sofort („Liege 4 ist inzwischen belegt“, `halt_belegt`); wird er wieder frei, gilt der Vermerk weiter. Bei der Ankunft reicht „Angekommen, auf Liege 4“.
- **Andere Behandlungsstelle** desselben Dienstes: solange der Patient draußen ist, mit allem, was schon eingetragen ist. Dafür
  zählen die Nummern jetzt **je Einsatz** durch, nicht je Stelle; die Nummer am Bändchen bleibt also dieselbe.
- **Ohne Ankunft:** „Vor Ort versorgt“ und „Rettungsdienst übernimmt hier“ führen zum Beenden mit vorgewähltem Verbleib, den
  man noch ändern kann (die einzige Vorwahl, sie kommt vom Tipp eines Menschen).
- **Orte** hinterlegt die Leitung am Standort (eine Zeile je Ort, höchstens 40); eigener Text geht immer.
- **Ohne Netz** gehen Beginnen, Zeiten, Einschätzung, Angaben, Ort, Trupp, Ankunft (in den Wartebereich) und Protokoll. Nur mit
  Netz: Platz, Freihalten, andere Stelle.
- Wer darf: alle in der Dienstliste. Rechnung in `src/lib/sanitaet/draussen.ts` und `weg.ts`, Seiten in
  `src/pages/sanitaet/draussen.tsx`.
- Dabei gefunden und behoben (seit P8, nur auf dem Arbeitszweig): Beim Beenden landete unter „Fahrzeug, Ziel“ bzw. „An wen?“ die
  Ankunftszeit statt der Eingabe; damit griff auch die Pflicht „Unter 18: An wen?“ nicht.
- Geprüft: Prüffälle (`sanitaetDraussen.test.ts`, `sanitaetGeraet.test.ts`, `sanitaetPatient.test.ts`), Hook-Lauf auf drei
  Versionen, im Browser gegen PocketBase 0.23.4 der ganze Weg mit und ohne Netz, verlorene Antwort, großer Bildschirm von
  1920 px bis Telefon, 320 px, dunkle Darstellung. Am iPhone noch auszuprobieren.

### 7.8 Nachbereitung (P9), gebaut am 26.12.2026

- **Entscheidungen des Owners (26.12.2026):** unter 5 Patienten nur die Gesamtzahl; Wartezeiten je Stufe erst ab 3 Patienten;
  die Auswertung sehen nur, wer Einsätze verwaltet, die ärztliche Leitung und die Leitung. Eingetragen wird niemand von selbst.
- **Dienst nach dem Ende:** Karte „Nachbereitung“ mit offenen Protokollen (Nummer, zuständige Person, Frist) und
  Einsatzzeiten zum Prüfen; auf der Startseite die Dienste der letzten 30 Tage.
- **Auswertung** je Behandlungsstelle: Patientenaufkommen je Stunde, Dringlichkeitsstufen mit mittlerer Wartezeit und Zielzeit,
  Verbleib (Verstorbene, Polizei und Sonstiges nur zusammen), Eintreffzeit der Außeneinsätze, höchste Belegung, Minderjährige.
  Fehlt eine Angabe, steht das da. Nie ein Name, eine Nummer oder eine Zahl je Einsatzkraft. Dazu das Jahr mit Tabelle (CSV).
- **Gespeichert** werden die Zahlen (`sanitaet_auswertungen`), sobald jeder Fall Protokoll oder storniert ist, spätestens bevor
  die Arbeitsdaten nach 30 Tagen gelöscht werden. Davor rechnet der Server sie bei jedem Öffnen.
- **Einsatzzeiten:** Wer im Dienst stand, bekommt in „Einsätze“ seine Zeit aus der Dienstliste vorgeschlagen („Zeit übernehmen“ oder
  „Ändern“; mit Standortprüfung über das Formular). Die Führung sieht unter `?seite=zeiten&id=` übereinstimmende (bis 5 Minuten),
  abweichende und ausstehende Zeiten und bestätigt die übereinstimmenden auf einmal, die eigene immer einzeln.
- Überall gilt das wirkliche Ende der Behandlungsstelle, nicht das geplante.
- Dabei gefunden und behoben: Unter Last brach eine Aufnahme mit „database is locked“ ab. Schreibende Schritte holen sich die
  Schreibsperre jetzt zuerst und warten kurz.
- Geprüft: `sanitaetNachbereitung.test.ts`, Hook-Lauf auf drei Versionen, im Browser gegen PocketBase 0.23.4 mit zwei Stellen,
  kleinem Dienst, ohne Netz, doppeltem Tippen, Standortprüfung, laufendem Dienst und ohne Modul; 320 px, dunkel, breit. Am
  iPhone noch anzusehen.

### 7.9 Fachbegriffe (Owner, 26.12.2026)

Owner: „das klingt finde ich nicht seriös“, gewünscht sind die Begriffe wie beim Manchester-Modell. Verbindlich für alle sichtbaren
Texte des Sanitätsdienstes, auch auf Papier, Bildschirm und in Meldungen des Servers. Kennungen im Programm (`draussen`,
`nachgesehen`, Routen, Felder) bleiben.

| Begriff | Statt |
|---|---|
| Ersteinschätzung, Ersteinschätzung offen | Einschätzung, noch nicht eingeschätzt |
| Dringlichkeitsstufe (Sofort, Sehr dringend, Dringend, Normal, Nicht dringend) | Stufe; das Wort „Stufe“ nur in engen Tabellen |
| Erneut einschätzen | Neu einschätzen |
| Verlaufskontrolle, Letzte Kontrolle, Intervall | Nachsichtung, zuletzt gesehen, Takt |
| Zielzeiten und Intervalle, Zielzeit | Ziele und Takte, Ziel |
| Außeneinsatz: Ausgerückt, Beim Patienten, Transportbeginn, Eingetroffen | Notfall draußen: Losgegangen, Beim Patienten, Unterwegs, Angekommen |
| Leitbeschwerde, Patientenband, Status | Kurzbeschwerde, Bändchen, Stand |
| Hohes Patientenaufkommen, Patientenaufkommen | Viele zugleich, Wann sie kamen |
| Verbleib, Sonstiger Verbleib | Wie es ausging, Anderes |
| Mittlere Wartezeit, Behandlungsbeginn nicht dokumentiert | im Schnitt gewartet, ohne Beginn |
| Mögliche Doppelaufnahme, Schnellaufnahme, Identität prüfen, Zugriffsprotokoll | Schon da?, Keine Hand frei?, Richtiger Patient?, Wer hat hineingesehen |
| Übereinstimmend, Abweichend, Ausstehend; Zeit übernehmen | Wie in der Dienstliste, Weicht ab, Noch nicht eingetragen; Stimmt so |

- Ganze, sachliche Sätze; „du“ bleibt wie überall in Responda. „Minderjährige Patienten“ heißt es nur in Zahlen.
- Responda nennt sich nirgends „Manchester-Triage-System“ und gibt keine Diskriminatoren vor (4 und 5): Die Begriffe sind die
  üblichen, das geschützte Verfahren ist nicht enthalten.

## 8. Fragen und Antworten

F1 Dienstliste (entschieden). F2 Führung sieht die Tafel, Name und Doku nur mit eigenem Eintrag; Supervisor nie
Absender. F3 Ende wie 3.4. F4 Aufbewahrung wie 5. F5 neue Verbleib-Werte (Wortlaut mit der ärztlichen Leitung).
F6 keine Push zur Nachsichtung; Protokoll-Push je Stelle und Stunde bündeln. F7 ohne Netz wie P8. F8 Bildschirm wie
Kurzfassung. F9 Punkt 2 vor P4. F10 Kleine Hilfeleistung ja. F11 ersetzt (Ampel nach Alter). F12 MANV-Schwelle ja.
F13 keine vorbelegten Zielzeiten (vorbelegte 0/10/30/90/120 entsprächen einem lizenzierten System). F14 Modul nur bei
ausdrücklicher Buchung, setzt Einsätze und Patienten voraus.

Entschieden (Owner, 25.12.2026): Protokolle lesen nur Verfasser, eingetragene Mannschaft und Berechtigte in Patienten
(`docs/pocketbase-regeln.md`, „Regeln (Punkt 2)“). Aus einem Dienst ist Verfasser, wer den Fall abschließt.

Entschieden (Owner, 25.12.2026, nur im Sanitätsdienst): Wer am Fall mitgeschrieben hat, liest das fertige Protokoll und trägt
nach, „bis es komplett abgeschlossen wird, wie in der Notaufnahme“: bis zur Freigabe, höchstens 24 Stunden, danach nur lesen.
Freigeben, Besatzung und Einsatznummer bleiben bei Verfasser, Teamführer und Berechtigten. Übernimmt der Server nach 24 h
(ohne Unterschrift), lesen Mitschreibende nur. Normale Protokolle sind unverändert.

## 9. Verworfen

„Zugang endet nie, solange ein Fall anwesend ist“ (stattdessen höchstens 12 h nach `bis`); Häkchen „Patient gesehen“
zusätzlich zu „unverändert“; PIN vor jedem Aufdecken als Vorgabe (bleibt Wahl der Organisation); Einheit „Monate“ im
Formular (Monate bleiben am Fall); vorbelegte Zielzeiten als „Beispiel“; Einzelfelder mit stillem Gewinner.
