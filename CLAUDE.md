# Responda — Designsprache „La Bella Figura"

## Übersicht
Alle UI-Seiten folgen einem einheitlichen italienisch-editorialen Stil. Denke: Corriere della Sera, Ferrari-Dokumente, Milaneser Hochglanz. Reduziert, elegant, nie verspielt.

## Technologie
- **Framework**: React + TypeScript (Vite)
- **Backend**: PocketBase (`https://api.responda.systems`)
- **Font**: Atkinson Hyperlegible — bereits geladen inkl. Italic: `ital,wght@0,400;0,700;1,400;1,700`
- **Routing**: React Router

---

## Farbpalette

| Token / Wert | Verwendung |
|---|---|
| `#600812` | Primärakzent: aktive Tabs, Zahlen, Section-Labels, Buttons, linke Karten-Border |
| `#1a0e08` | Primärtext (warmes Dunkel, kein kaltes Schwarz) |
| `#8a7a68` | Sekundärtext / Warm Cappuccino-Gray → `var(--warm-gray)` |
| `var(--warm-bg)` | Seitenhintergrund: `#faf9f7` (Elfenbein) |
| `#ffffff` | Cards, Header, Tab Bar |
| `#3d0408` | Greeting-Overlay Hintergrund (sehr dunkles Rot) |
| `#fde8d8` | Cream / Greeting-Name Farbe |

### CSS-Variablen (bereits in `globals.css` definiert)
```css
--warm-bg: #faf9f7;   /* Hintergrund */
--warm-gray: #8a7a68; /* Sekundärtext */
```
Dark-Mode-Varianten sind ebenfalls gesetzt (`#0f0a07` / `#9a8a78`).

---

## Typografie-Regeln

| Element | Stil |
|---|---|
| **Seitenhintergrund** | `background: 'var(--warm-bg)'` |
| **Patientennamen / Hauptnamen** | `fontStyle: 'italic', fontWeight: 700, fontSize: 17` |
| **Datum / Uhrzeit / Crew** | `fontStyle: 'italic', fontWeight: 400, color: 'var(--warm-gray)', fontSize: 12` |
| **Section-Header** | `fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#600812'` |
| **Große Statistik-Zahlen** | `fontSize: 48, fontWeight: 800, color: '#600812'` |
| **Grußname (Übersicht)** | `fontStyle: 'italic', fontWeight: 800, color: '#600812'` |
| **Tags / Hashtags** | `fontStyle: 'italic', fontWeight: 700, color: '#600812', fontSize: 12` |

---

## Komponenten-Patterns

### Header — Masthead-Stil
```tsx
<div style={{ background: '#fff', borderBottom: '0.5px solid rgba(96,8,18,0.12)', height: 60 }}>
  {/* Links: Logo-Kreis #600812, weißes Icon 18px */}
  {/* Mitte: Org/Seitenname bold 15px + italic Datum 11px warm-gray */}
  {/* Rechts: Avatar-Kreis, border '1.5px solid #600812', Initialen in #600812 */}
</div>
```

### Bottom Tab Bar
```tsx
// Aktiver Tab:
{ borderTop: '2px solid #600812', color: '#600812', paddingTop: 10 }
// Inaktiver Tab:
{ borderTop: '2px solid transparent', color: 'var(--warm-gray)' }
// Labels:
{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }
// Container:
{ background: '#fff', borderTop: '0.5px solid rgba(96,8,18,0.12)' }
```

### Karten (Protokolle, Termine, Module)
```tsx
{
  background: '#fff',
  borderRadius: 12,
  boxShadow: '0 1px 4px rgba(0,0,0,0.07)',
  borderLeft: '3px solid #600812',  // Farbe je nach Status
}
// Status-Farben für borderLeft:
// offen/aktiv:      #600812
// freigegeben/done: #16a34a
// archiviert/past:  rgba(139,113,90,0.4)
// abgesagt:         #dc2626
```

### Karten-Action-Bereich (unterer Streifen)
```tsx
{
  borderTop: '0.5px solid rgba(96,8,18,0.08)',
  background: 'rgba(250,249,247,0.8)',
  padding: '8px 12px',
}
```

### Section-Header
```tsx
<div style={{ fontSize: 10, fontWeight: 700, color: '#600812', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 10 }}>
  ABSCHNITT
</div>
```

### Termine-Karte (Programm-Guide-Stil)
```tsx
// Status-Strip oben (3px, farbig nach Status)
// Linke Spalte: Wochentag (9px uppercase) + Tageszahl (30px italic bold #600812) + Monat (9px uppercase)
// Trennlinie: 0.5px solid rgba(96,8,18,0.1)
// Rechte Spalte: Name bold 15px + italic warm-gray Zeilen für Zeit/Ort/Dozent
// Status-Badge: uppercase 10px
```

### Stat-Cards (Übersicht)
```tsx
// Section-Label in Rot oben
// Zahl: fontSize 48, fontWeight 800, color '#600812'
// Beschreibung: italic, warm-gray, fontSize 12
// Kein farbiger left-border — die rote Zahl ist der Akzent
```

### Greeting-Overlay
```tsx
// Hintergrund: #3d0408
// "Servus," klein italic in rgba(253,232,216,0.5)
// Name: #fde8d8, italic bold, fontSize clamp(48px, 13vw, 80px)
// Overlay fährt raus mit opacity-Keyframe greetOverlayOut
```

---

### Seiten im Dunkelrot-Design (Benutzer, Vorgänge und alle weiteren)
- Immer den gemeinsamen Rahmen nehmen: `Seite` aus `src/pages/benutzer/bausteine.tsx`, die Stile
  `BV_CSS` (`src/pages/benutzer/stil.ts`) und `useStatusleiste('--lbf-kopf', { kopf: '.bv-kopf' })`
  (statische Seiten wie der Hub: `{ statisch: true }`, siehe unten).
  Keinen eigenen Kopf, keine eigene Statusleisten-Lösung bauen.
- Safari am iPhone (iOS 26), festgelegt vom Owner am 14.11.2026 (nicht weiter daran herumprobieren):
  - Die Statusleiste (Uhr, WLAN, Akku) ist dunkelrot, solange der rote Kopf zu sehen ist, und
    zwar weich: Beim Scrollen scheint der Kopf unter Uhr und Akku durch. Kein fester Balken.
  - Ist der Kopf weggescrollt, ist die Statusleiste hell wie die Seite.
  - Unten nie Rot, die Safari-Leiste bleibt durchsichtig.
  - Kurze Seiten: Das helle Blatt ist höher als der Bildschirm, der rote Kopf scrollt also ganz
    weg, bevor das Ende kommt. Der leere Platz am Ende kurzer Seiten ist so gewollt. Bei sehr
    schnellem Wischen bis ans Ende kann unten kurz Rot aufzucken; das bleibt so.
- So ist es gebaut (`useStatusleiste`, `BV_CSS`): html und body sind dunkelrot, solange der rote
  Kopf zu sehen ist, sonst hell. `.bv-blatt` hat eine Mindesthöhe über den Bildschirm hinaus
  (`100lvh` plus 144 px plus Home-Leiste). Im Browser liegt der Streifen `.bv-statusleiste`
  hinter der Seite; als App vom Homebildschirm liegt er nur bis iOS 18 vorn.
- Als App vom Homebildschirm ab iOS 26 (Bilder des Owners, 15. und 19.11.2026): iOS legt oben einen
  Schleier in der Farbe von html/body über den Rand, rund 38 px unter die Uhr-Zeile. Ein roter
  Streifen vorn lag nach dem Wegrollen des Kopfs unter dem hellen Schleier (rosa-grauer Balken).
  Deshalb dort wie im Browser: Streifen hinten (`@supports (-webkit-touch-callout: none) and
  (anchor-name: --a)`, das kann erst Safari 26), rot solange der Kopf zu sehen ist, danach hell.
  Knöpfe und Titel im Kopf beginnen als App 14 px tiefer (hochkant). Seiten mit weißem Kopf
  (Unitas …) brauchen nichts: Der Schleier ist dort weiß auf Weiß.
- Warum es keine perfekte Lösung gibt (WebKit, `LocalFrameView::fixedContainerEdges`,
  `Page::updateFixedContainerEdges`): Safari färbt oben und unten mit derselben Farbe, dem
  Hintergrund von `body`; sie steht auch überall, wo die Seite den Bildschirm nicht bedeckt.
  Verschiedene Farben oben und unten gibt es nur mit einem festen Element am Rand, und das macht
  Safari zu einem festen, deckenden Balken. Lange Seiten (Benutzer) fallen nicht auf, weil der
  Kopf vor dem Ende weggescrollt ist.
- Am iPhone ausprobiert und verworfen (nicht noch einmal versuchen):
  - Ein Farbgeber oben (fester roter Streifen, auch zeitweise, oder der Kopf `position: sticky`):
    fester roter Balken, der beim Scrollen Titel und Knöpfe abschneidet.
  - html/body immer hell oder schon hell, solange der Kopf noch zu sehen ist: Statusleiste hell.
  - Ein heller Streifen am unteren Rand (immer oder nur am Ende): Safari-Leiste deckend, am Ende
    wechselte es zwischen hell und rot, zuletzt ein deckender roter Balken.
  - Eine helle Fläche hinter dem Inhalt (`z-index: -1`): Safari findet sie nicht.
  - Ohne Mindesthöhe (kein Leerraum): unten roter Balken am Ende kurzer Seiten.
  - Nachfedern abschalten (`overscroll-behavior`); nur `html` hell, `body` rot.
- Vor dem Veröffentlichen im Telefonformat prüfen: kurze und lange Seite, jeweils oben, beim
  Scrollen und ganz unten.

#### Statische Seiten (der Hub), festgelegt vom Owner am 14.11.2026
- Der Hub rollt nicht, weder am Telefon noch am Tablet oder Computer. Die Apps füllen den Platz
  unter dem Kopf; passen nicht alle, stehen sie auf Seiten zum Wischen mit Pfeilen und Punkten
  (`src/pages/hub/AppSeiten.tsx`, Rechnung in `src/lib/hubSeiten.ts`).
- Gebaut im gemeinsamen Rahmen, nicht als eigene Lösung: `Seite` mit `statisch` (und `titelUnten`
  für den voll ausgeschriebenen Titel), `useStatusleiste('--lbf-kopf', { statisch: true })`, die
  Regeln `.bv.statisch` in `BV_CSS`.
- Oben liegt der feste rote Streifen `.bv-statusleiste` vorn (`z-index` 60, mindestens 12 px hoch)
  und gibt Safari das Rot. Im Browser bleiben html und body die ganze Zeit hell; unten ist nichts fest,
  die Safari-Leiste bleibt also hell. theme-color ist das Dunkelrot.
- Als App vom Homebildschirm (Bild des Owners, 15.11.2026): iOS 26 legt oben einen Schleier in der
  Farbe von html/body über den Rand, rund 38 px unter die Uhr-Zeile, und fragt den roten Streifen
  nicht. Mit hellem html/body lag ein milchiger Verlauf über Logo und Knöpfen. Deshalb sind html und
  body dort dunkelrot (`statusleistenFarben` in `useStatusleiste`), und Zeichen und Knöpfe beginnen
  14 px tiefer (nur hochkant). Unten gibt es als App keine Safari-Leiste. Am iPhone bestätigt (19.11.2026).
  Als App endet das Fenster der Seite am iPhone um die Höhe der Statusleiste vor dem unteren Rand
  (50 px); darunter zeigt iOS Inhalt, der über das Fenster hinausreicht, sonst das Rot von html/body
  als Balken (Bild des Owners, 19.11.2026; rollende Seiten haben das nicht). Eine feste Fläche zeichnet
  iOS dort nicht (ausprobiert). Deshalb hängt als App eine helle Fläche im normalen Fluss direkt unter
  dem Fenster (`.bv.statisch::after`, absolut, `top: 100%`); `useStatusleiste` setzt verschobenes
  Rollen sofort zurück, die statische Seite rollt also weiter nie. Die Ablehnung „Farbgeber oben“
  galt rollenden Seiten (der Balken schnitt beim Scrollen Titel und Knöpfe ab); eine Seite, die
  nicht rollt, hat das Problem nicht.
- Nur solange die statische Seite zu sehen ist, haben html und body `height: 100%`,
  `overflow: hidden` und `overscroll-behavior: none`. Beim Verlassen und beim Wechsel auf eine
  rollende Seite (auch „Apps anpassen“ unter `/hub?seite=apps`) stellt `useStatusleiste` die
  vorherigen Werte wieder her. Ein hängengebliebenes `overflow: hidden` wäre ein schwerer Fehler.
- Unten bleiben 16 px plus Home-Leiste, überall, auch in Safari am iPhone: Safari hält den Platz
  seiner schwebenden Leiste selbst frei (`100dvh` und Rand enden über ihr). Am iPhone gemessen am
  15.11.2026: Ein zusätzlicher Abstand von 64 px schob die Pfeile 100 px über die Leiste und
  kostete eine Reihe Apps, also keinen eigenen Abstand für Safari einbauen. Höhe der Seite `100dvh`.
  Niedriger als 560 px (Telefon quer): Kopf knapper, ohne Gruß; quer steht der Titel in der Zeile
  der Knöpfe.
  Die Blätter (Glocke, Kurzbefehle, Profil) und „Neu in Responda“ halten in Safari am Telefon
  vorerst unten 64 px plus Home-Leiste frei (am Gerät noch nicht angesehen).
- Luft im Kopf (Owner, 15.11.2026): Bleibt unter den Apps Platz, kommen bis zu 32 px davon in den
  Kopf, je zur Hälfte zwischen Datum und Gruß und unter dem Gruß (`.hub-luft`, gemeldet von
  `AppSeiten`, Rechnung `restHoehe`/`kopfLuft` in `src/lib/hubSeiten.ts`). Gemessen wird ohne diese
  Luft, sie kostet also nie eine Reihe; bei langem Namen der Organisation fällt sie weg.
- Notausgang (Zoom, sehr wenig Höhe): Passt nicht einmal eine Reihe Apps samt Pfeilen, stehen alle
  Apps untereinander, und Kopf und Blatt rollen zusammen innen in `.bv` (`Seite` mit `rolltInnen`,
  `.bv.statisch.rollt-innen`); bei Seitenzoom 300 % füllt der Kopf allein fast den Bildschirm. Der rote
  Streifen oben bleibt vorn stehen, das Dokument bleibt fest, html und body bleiben hell.
- Rollende Seiten (Benutzer, Vorgänge, „Apps anpassen“ und alle weiteren) bleiben beim Standard
  oben, ohne Ausnahme.

#### Zugangsseiten ganz in Dunkelrot, festgelegt vom Owner am 19.11.2026
- Startseite (`/`), Anmeldung (`/login`) und die öffentliche Seite einer Organisation (`/<org-code>`) samt
  ihren Hinweisen (Laden, nicht gefunden, keine Verbindung, Formular aus): volle dunkelrote Fläche wie die
  Begrüßung, groß in der Mitte das Responda-Zeichen im hellen Kreis (176 px, unter 700 px Höhe 136 px) bzw.
  das Logo der Organisation ganz und in seiner eigenen Form auf einer weißen Karte (150 px hoch, höchstens
  280 px breit; im Kreis wurden Wappen und breite Schriftzüge abgeschnitten, Owner 19.11.2026), darunter
  helle Karten. Der Owner wollte für den Eingang ausdrücklich keinen Kopf mit Blatt („wirkt wie
  Verwaltung“), sondern „Ganz in Dunkelrot“ mit großem Logo.
- Gebaut mit `ZugangRahmen`, `Zeichen` und `OrgLogo` (`src/pages/zugang/Rahmen.tsx`, Stile `ZG_CSS` in
  `src/pages/zugang/stil.ts`); Felder, Zeilen und Knöpfe aus `BV_CSS`, der Streifen `.bv-statusleiste` wie in
  `Seite`. Keine weitere eigene Lösung bauen.
- Ausnahme von „Unten nie Rot“: html und body sind hier die ganze Zeit dunkelrot (`useStatusleiste('--lbf-kopf')`
  ohne Kopf), also auch Safaris Leiste unten und der untere Rand als App. Gewollt, die ganze Seite ist rot.
  Am iPhone noch anzusehen.
- Die Karte „Wartet auf das Senden“ steht auf diesen Seiten eingebettet in der roten Seite, auf den Formularen
  oben (`OrgPublicLayout`, Zusammenhang `rahmen`). Die öffentlichen Formulare selbst (`/<org-code>/patienten`
  usw.) bleiben, wie sie sind.

#### Website responda.systems, festgelegt vom Owner am 19./20.11.2026, neu am 26./27.11.2026
- Ganz in Dunkelrot wie die Zugangsseiten: großes Logo, große helle Schrift (`src/pages/landing/Startseite.tsx`,
  Stile `RS_CSS` in `src/pages/landing/stil.ts`), html und body die ganze Zeit rot (`useStatusleiste('--rs-kopf')`).
  Ein durchgehendes Rot ohne Bänder, nichts Festes am unteren Rand (nur der Streifen `.rs-statusleiste` oben).
- Szene am Scrollen wie auf der Apple-Website (Owner, 26.11.2026): Das Handy kommt aus der Brusttasche einer
  Einsatzjacke, der Bildschirm geht an wie Responda selbst (Dunkelrot, Zeichen), dann zeigt es nacheinander alle
  Apps, auch Einsätze und Ausbildungen (Owner 26.11.2026; hebt „Nicht auf die Website: Einsätze, Ausbildung“ vom
  20.11.2026 auf). Vier Kapitel (Im Einsatz, Material, Ausbildung, Team und Organisation) mit je einem großen
  Kapitelmoment, am Rechner eine Kapitelzeile; zum Schluss „Für den ganzen Dienst. In einer App.“ mit Knopf.
  Danach Grundsätze als Lesezeilen (hellen beim Hochrollen auf), „Für wen“ als ein Satz, Kontakt als Schlussbild.
  Wenig Text („statt es ewig zu erklären“). Push steht nie als Alarmierung da.
- Ablauf und Texte der Szene als reine Rechnung in `src/pages/landing/ablauf.ts` mit Prüffällen
  (`src/lib/__tests__/landingAblauf.test.ts`: Grenzen, nie zwei Texte zugleich, Bilder ohne Schleier, Fenster der
  geladenen Bilder). Scroll in `src/pages/landing/scroll.ts`: eine Höhe aus `.rs-mass` (100svh, Rückfall 100vh),
  nie `window.innerHeight`, kein resize-Listener, malen liest kein Layout. Bilder nur im Fenster um den aktuellen
  Schritt (sonst `display: none`, am iPhone wegen des Speichers), Vorladen im Leerlauf, nicht bei „Daten sparen“.
- „Bewegung reduzieren“: dieselbe Seite, nur über Deckkraft (keine zweite Fassung). Leiste mit „Anmelden“ und
  „Kontakt“, Sprunglinks „Zum Kontakt“ und „Apps überspringen“; die Szene steht für Screenreader als Gliederung
  in `.rs-sr`. Zoomen ist nur auf der Website frei (Skript in `index.html`), in der App bleibt es aus.
- Die Bilder der App (`public/website/*.webp`) entstehen aus der gebauten App mit erfundenen Testdaten:
  `node docs/entwuerfe/website/aufnahme.mjs` (Daten in `docs/entwuerfe/website/daten.mjs` und `daten/`), dann
  `node docs/entwuerfe/website/webp.mjs <ordner-mit-png>`. Nie echte Personen, Organisationen oder Patientendaten.
- Vor dem Veröffentlichen am Telefon und am Rechner aufnehmen (oben, beim Scrollen, Schluss, ganz unten), auch mit
  „Bewegung reduzieren“; am iPhone noch anzusehen.

## Keyframes (in globals.css oder inline `<style>`)
```css
@keyframes greetNameIn {
  from { opacity: 0; transform: translateY(16px); }
  to   { opacity: 1; transform: none; }
}
@keyframes greetOverlayOut {
  from { opacity: 1; }
  to   { opacity: 0; }
}
```

---

## Aktuelle Seitenstruktur

| Seite | Pfad | Beschreibung |
|---|---|---|
| Unitas | `src/pages/Unitas.tsx` | Haupt-App für Einsatzkräfte: Übersicht, Protokolle, Vorgänge, Konto |
| Lernbar | `src/pages/Lernbar.tsx` | Feed, Termine, Module |
| Ausbildungen | `src/pages/ausbildungen/Ausbildungen.tsx` | Admin-Verwaltung Ausbildungen. Jede Abfrage nur für die eigene Organisation (`eigeneListe`, Owner 23.11.2026: Rückmeldungen erschienen bei allen); Regeln am Server prüfen mit `scripts/ausbildungen-pruefen.py`, setzen mit `scripts/ausbildungen-regeln.py` (`docs/pocketbase-regeln.md`, „Ausbildungen und Lernbar: API-Regeln“). Öffentliche Einladung nur über die Routen von `pb_hooks/einladung.pb.js` (`POST /einladung/lesen` und `/einladung/respond`; der Link gilt nur, solange `einladung_token` am Termin gleich ist, eine Antwort ändern nur mit ihrem Bearbeitungsschlüssel); Dozenten-Felder (Lernkonzept, Notizen, Dozenten-Dateien, Schlüssel des Links) gibt der Hook nur an die Verwaltung heraus. Rechnung für die neue Oberfläche in `src/lib/ausbildungen/` (Rückmeldungen, Jahresquote, Teilnahme, Rechte, Video, HTML) |
| Patienten | `src/pages/patienten/Patienten.tsx` | Admin-Protokollverwaltung |
| MPG | `src/pages/mpg/` | Dunkelrot-Design (Owner, 22.11.2026: „Startseite mit Kacheln“ statt Leiste unten und Seitenleiste): Startseite `/mpg` mit den Zahlen (bereit, Handlungsbedarf, gesperrt) im roten Kopf, Kacheln (Geräte, Meldungen, STK und MTK, Logbuch), darunter Zu tun, Prüfrunden je Standort, bald fällig, Einrichtung (Prüfvorlagen, Gerät anlegen, Formular Defektmeldung). Jeder Bereich eine eigene Seite mit Zurück; am Rechner stehen Geräte und Meldungen neben ihrem Detail. Ein roter Kopf im Rahmen (`MpgLayout`), Titel, Zurück, Knöpfe und Reiter meldet die Ansicht vorne (`src/pages/mpg/kopf.tsx`, `SeitenKopf` in `teile.tsx`). Medizinprodukte: Geräte mit Gerätebuch, Prüfung, Meldungen/Defekte, Fristen (STK/MTK), Vorlagen, Logbuch — eine Adresse je Ansicht unter `/mpg/*` (`/mpg/mehr` führt zur Startseite). Rechenkern und Schreibwege in `src/lib/mpg/` (STK/MTK: `fristen.ts`, `kontrollen.ts`; eine überfällige oder nicht bestandene STK oder MTK sperrt). Die Schwere eines Defekts schätzt beim Bestätigen einer Meldung ein, wer bestätigt; offener Defekt: „Schwere ändern“ mit „MPG verwalten“ (`planeSchwere`, hoch/kritisch sperrt, Herabstufen gibt nie frei, unter „hoch“ nur mit Begründung; Owner 23.11.2026). Geräteliste des Meldeformulars über die Route `GET /api/responda/formular/{code}/geraete`. Rechte („MPG verwalten“) in `src/lib/mpg/rechte.ts`. Prüfintervall auch „alle N Tage“ (`interval_days`, wie in der Hygiene; Owner 27.11.2026; die Glocke im Hub liest die Fristfelder aus `FRIST_FELDER`). Außer Betrieb genommene Geräte lassen sich löschen (Owner 27.11.2026): aus Bestand und Geräteliste, nur noch unter „Gelöscht“, wiederherstellbar; die Nachweise bleiben fünf Jahre ab dem Löschen (Serverzeit), frühestens ab der Außerbetriebnahme, dann löscht sie der Cron `mpg_aufbewahrung` in `pb_hooks/mpg.pb.js` endgültig. Server einrichten mit `scripts/mpg-einrichten.py` (`docs/pocketbase-regeln.md`, „MPG: API-Regeln“) |
| Hygiene | `src/pages/Hygiene.tsx`, `src/pages/hygiene/` | Dunkelrot-Design (Owner, 23.11.2026): Objekte (Fahrzeug, Raum, Rucksack, Gerät, Material, Sonstiges) mit Intervall (täglich, wöchentlich, alle N Tage, monatlich, nach jeder Benutzung) und Checkliste; Desinfektion nach Plan oder aus Anlass (feste Anlässe, optional Einsatznummer, nie Patientendaten). Nicht abgehakte Punkte sind Mängel, eine unvollständige Durchführung setzt die Frist nicht neu. Überfällig wird nur angezeigt, nichts gesperrt, auch nicht im MPG oder Lager. Eintragen mit dem Grundrecht `dashboard`, Einrichten mit „Hygiene verwalten“ (`hygiene_verwalten`, Leitung immer; `src/lib/hygiene/rechte.ts`). Vorschläge aus MPG und Lager über die Route `GET /api/responda/hygiene/quellen`. Seiten `?seite=objekte`, `objekt&id`, `durchfuehren&id` (`&anlass=1`), `neu`, `bearbeiten&id`, `vorschlaege`, `nachweise`, `nachweis&id`. Rechenkern mit Prüffällen in `src/lib/hygiene/` (`fristen.ts`, `vorschlaege.ts`, `aktionen.ts`, `selbsttest.ts`). Einzelne Anfragen gehen ohne Sammelbuchung raus: PocketBase 0.23.4 ersetzt dort die Meldungen des Hooks durch einen englischen Text. Checklisten-Vorlagen (Owner, 26.11.2026: „im Feuerwehrauto gibt es keine Trage“): die von Responda je Fahrzeugart, Raum und Gegenstand in `checklisten.ts` (Auswahl nach Art und Namen, `vorlageFuer`: „HLF“ → Feuerwehrfahrzeug ohne Trage, „RTW“ → Rettungsdienst mit Trage), eigene in `hygiene_vorlagen` (`src/pages/hygiene/vorlagen.tsx`, Seiten `vorlagen`, `vorlage&id`, `vorlage-neu`); das Objekt merkt sich die Vorlage in `vorlage_id`. Eine geänderte eigene Vorlage geht nur auf Objekte über, die sie unverändert nutzen (`uebertragen`) |
| Lager | `src/pages/Lager.tsx`, `src/pages/lager/` | Dunkelrot-Design (Owner, 20.11.2026: „Startseite mit Kacheln“ statt der Leiste mit 16 Knöpfen): Startseite mit Standort im roten Kopf, Zahlen (in Ordnung, bald fällig, abgelaufen), sechs Kacheln (Bestand, Scannen, Ausgaben, Bestellen, Inventur, Checks), darunter die übrigen Wege in Gruppen (`src/pages/lager/Start.tsx`, Stile `LG_CSS`); Bestand unter `/lager?seite=bestand`. Die übrigen Wege öffnen vorerst noch die alten Fenster und werden nacheinander zu eigenen Seiten |
| Einsätze | `src/pages/Einsaetze.tsx`, `src/pages/einsaetze/` | Dunkelrot-Design (Owner, 22.11.2026); Gestaltung „Design A“ (Owner, 11.12.2026: „A sehr deutlich“) nach dem Vorbild der ARTE Mediathek (Aufmacher, Reihen mit Karten zum seitlichen Wischen, wenig Text) mit Tiefe Ton in Ton (warme Schatten in drei Höhen, Plakate mit Papiertiefe, plastische Knöpfe, eingelassene Felder), nur in dieser App: Stile `EZA_CSS` in `src/pages/einsaetze/stil.ts` unter der Klasse `.eza` am Rahmen, Bausteine `tiefe.tsx`, Rechnung `start.ts` und `ansicht.ts` (Prüffälle `einsaetzeStart.test.ts`, `einsaetzeAnsicht.test.ts`); Rahmen, Kopf und Statusleiste bleiben die gemeinsamen (`Seite`, `BV_CSS`, `useStatusleiste`), die Oberkante des Kopfs bleibt `--lbf-kopf`; in Reihen stehen laufende vorn, echte vor Probealarmen. Seit 05.12.2026 für alle Einsatzkräfte (Grundrecht `dashboard`): Einsatzkräfte sehen nur ihre eigenen Einsätze, „Ich war dabei“ (bis 30 Tage nach dem Einsatz, ein Eintrag höchstens 24 Stunden) und ihre Stunden; keine Adresse, kein Bericht, keine fremden Einträge; die Einsätze kommen über die Route `GET /api/responda/einsatzdoku/einsaetze` (nur Nummer, gesäubertes Stichwort, Beginn, Ende, Status). Wer Einsätze verwaltet (Recht `einsaetze`, in der Oberfläche „Einsätze verwalten“, auch befristet; Leitung, Supervisor): Liste (laufend, je Monat, Suche auch über den Ort aus dem Bericht), „Alarm einfügen“ (liest nur Nummer, Stichwort, Alarmzeit; Responda alarmiert nicht), Einsatz mit Reitern Überblick, Anwesenheit (bestätigen, korrigieren, ablehnen; eigene Zeit mit Vermerk „selbst bestätigt“), Fahrzeuge, Bericht (Adresse, Lage, Maßnahmen; Karte nur auf Tippen), Stunden-Übersicht mit CSV und Bescheinigung (Datum, Zeiten, Nummer, ohne Stichwort), Löschen nur ohne Einsatzzeiten und wirksame Fahrten. Seiten `?seite=einsatz&id=&teil=`, `dabei`, `meine`, `anwesenheit`, `bericht`, `alarm`, `uebersicht`, `stunden`, `neu`, `bearbeiten`; Rechnung in `src/lib/einsatzdoku/` und `src/pages/einsaetze/rechnung.ts`. EKS ist entfernt (`/eks` führt hierher). Paket 2 (Owner, 10.12.2026): Einstellungen je Organisation nur Leitung und Supervisor (Route `/api/responda/einsatzdoku/einstellungen`): Modus `selbst` oder `gruppenfuehrer` (wer sich als Führer eines Fahrzeugs einträgt, trägt dessen Besatzung ein, `besatzung: true`, sofort bestätigt, Quelle `gruppenfuehrer`; nur in seiner eigenen Zeit auf dem Fahrzeug, je Person und Fahrzeug einmal; wird sein Eintrag abgelehnt, entfernt oder geändert, geht die Besatzung außerhalb seiner Zeit zurück auf offen; Grund und Verlauf der Prüfung sieht er nicht), Standortprüfung beim eigenen Eintrag (Body `geo`, der Server rechnet; gespeichert nur „im Bereich“ und der Name des Standorts, nie die Position; das Gerät meldet den Standort selbst, eine Hürde, kein Beweis), FE2-Eingang `GET|POST /api/responda/alarm/{schluessel}` (Schlüssel nur als Hash, nie eine Adresse über GET, Fahrzeuge über den Funkrufnamen, Log ohne Schlüssel und Inhalte), Probealarm nur Supervisor (`/api/responda/alarm/probe`, derselbe Weg, Herkunft `probe`, Nummer immer mit `PROBE-`, zählt in keiner Statistik, samt Einträgen löschbar; Fahrzeuge und Proben fremder Organisationen nur über die Route, nie über die Sammlungen; nie hängt sich ein Protokoll oder Alamos an eine Probe). Rechnung `src/lib/einsatzdoku/einstellungen.ts`, `alarm.ts`. Responda alarmiert nie |
| Fahrzeuge | `src/pages/Fahrzeuge.tsx`, `src/pages/fahrzeuge/` | Dunkelrot-Design (Owner, 05.12.2026), Modul `fahrzeuge`, für alle Einsatzkräfte (Grundrecht `dashboard`): Fahrzeuge mit Lage und Kilometerstand, Fahrtenbuch („Fahrt beginnen“, später „beenden“; eigene Fahrt bis 24 Stunden nach dem Abschluss ändern, danach nur als Korrektur; Kilometer rückwärts nur mit Begründung), Mängel melden (ein Mangel sperrt nichts). Mit „Fahrzeuge verwalten“ (`fahrzeuge_verwalten`, auch befristet; Leitung immer): Stammdaten, Zählerstand, Fahrten bestätigen, Kilometer prüfen, jede Fahrt korrigieren, Mängel bearbeiten. Fahrten werden nie gelöscht; korrigiert wird nur die neueste Fassung. Wer bei einer Einsatzfahrt anderer gefahren ist, sehen nur Führung und Verwaltung. Automatische Einsatzfahrten (Owner, 10.12.2026): je Einsatz und Fahrzeug genau ein Entwurf (`automatisch`, `entwurf`: Beginn = Alarmzeit, ohne Kilometer und Fahrer), zählt in keiner Kilometer-Prüfung; ausfüllen oder herausnehmen (wirklich löschen, entsteht nicht neu: `fahrt_merker`) dürfen „Fahrzeuge verwalten“, „Einsätze verwalten“ und wer auf dem Fahrzeug dabei war; mit Kilometern wird daraus eine normale Fahrt. Rechnung in `src/lib/einsatzdoku/` (`kilometer.ts`, `fahrzeuge.ts`, `maengel.ts`) und `src/pages/fahrzeuge/rechnung.ts`. Der feste Pfad `/fahrzeuge` hat Vorrang vor einer Organisation mit diesem Code |
| Hub | `src/pages/Hub.tsx`, `src/pages/hub/` | Startseite nach dem Login im Dunkelrot-Design, statisch (rollt nicht): Gruß, Organisation voll ausgeschrieben, Glocke mit Neuigkeiten und Mitteilung der Organisation (Blatt), Apps auf Seiten zum Wischen mit Pfeilen (`src/lib/hubSeiten.ts`; Auswahl und Reihenfolge je Benutzer: `src/lib/hubApps.ts`, Feld `users.hub_apps`), Kurzbefehle, Profil. Symbole: `src/lib/hubIcons.ts`, erzeugt mit `npm run hub-icons` aus `docs/entwuerfe/hub-icons/bau.mjs` |
| Benachrichtigungen | `src/pages/Benachrichtigungen.tsx`, `src/pages/benachrichtigungen/` | Push-Benachrichtigungen im Dunkelrot-Design, rollend (`/benachrichtigungen`, aus Profil im Hub und Einstellungen): Push je Gerät mit Probe, Anlässe, Ruhezeit, angemeldete Geräte, Hinweis „Keine Alarmierung“; für die Leitung `?seite=organisation` (Anlässe der Organisation, „Mitteilung an die Organisation“). App-Teil in `src/lib/push/` (Abgleich, Einschalten, API, Texte; Service Worker `public/sw-push.js`), siehe Abschnitt „Push-Benachrichtigungen“ |

## PocketBase Collections (wichtigste)

| Collection | Zweck |
|---|---|
| `patients` | Protokolle, Status: `offen` → `freigegeben` → `archiviert`. Patientenzugang `/p/:code` (Klinik, 24 h): die Seite fragt `POST /api/responda/patientenzugang` (`pb_hooks/patientenzugang.pb.js`, Owner 29.11.2026): Code, Geburtsdatum, 5 Fehlversuche je Protokoll und Ablauf prüft der Server, vorher nichts vom Protokoll (auch kein Unterschied zwischen bekanntem und unbekanntem Code), `access_logs` ohne Namen; prüfen mit `scripts/patienten-pruefen.py` (liest nur). **Lesen und Ändern (Owner, 25.12.2026): nur Verfasser, eingetragene Mannschaft und Berechtigte in Patienten (Recht `patienten`, auch befristet, Leitung, Supervisor; in der App `darfPatienten` in `src/lib/apps.ts`), sonst niemand; das Bearbeiten in den ersten 24 Stunden, Freigabe, Rückfragen und Nachbearbeitung bleiben, wie sie sind.** Nur im Sanitätsdienst dazu, wer am Fall mitgeschrieben hat (`payload.sanitaetsdienst.schreiber`, setzt nur der Server): nachtragen bis zur Freigabe, höchstens 24 h, nie freigeben, danach nur lesen; gespeichert wird mit `stand`, bei 409 führt `nachtrag.ts` zusammen. Die Regel (`scripts/patienten-regeln.py`, mit Sicherung) folgt `istMeinProtokoll`; nach jeder Änderung daran `node docs/entwuerfe/patienten/pruefung.mjs <pocketbase> <port>`. Dazu (Punkt 2, 19.12.2026) nur aktive Konten der eigenen, nicht leeren Organisation ohne Teilnehmende (Ändern ohne Wechsel der Organisation), Löschen nur der Supervisor der eigenen Organisation, `access_logs` schreibt nur der Server; Filter, Sortierung und expand über Verweise auf Patientendaten (…_via_…, Relation mit Punkt, @collection) lehnt `pb_hooks/patientenzugang.pb.js` vor der Abfrage ab (400 `patientenpfad`); die Einsatz-Ansicht lädt Protokolle nur mit `fields` (`protokollFelder`); `/p/:code` hat keinen eigenen Weg mehr — `docs/pocketbase-regeln.md`, „Patientenzugang“ |
| `lernbar_beitraege` | Feed-Posts (typ: bild/text/video/quiz), Feld: `organisation_id` |
| `ausbildungen_termine` | Termine |
| `ausbildungen_module` | Lernmodule |
| `organizations` | Organisationen mit Logo, Rollen-Vorlagen (`role_permissions`), eigene Rollen (`eigene_rollen`, nur über `src/lib/rollen.ts` lesen) und verknüpfte Rechte. Update-Regel: Lizenz und Module nur Supervisor, Rollen und Vorlagen Admin/Benutzerverwaltung, Formulare Vorgänge — `docs/pocketbase-regeln.md`, „Eigene Rollen der Organisationen“ |
| `users` | User mit `organization_id`, `organization_name`, `organization_logo`; Rollen: erste in `role`, weitere in `zusatzrollen` (JSON). Was jemand darf, kommt nur aus den Rollen (`src/lib/rollen.ts`, `rechteAusRollen`), gespeichert als Kopie in `permissions`; je Person weicht nur `temp_permissions` ab. Leitung (`admin`) und Teilnehmende sind fest. Passwörter legt jeder selbst fest (Link), nur der Supervisor setzt fremde. Ohne E-Mail: Platzhalter `…@kein-email.intern` (`isPlaceholderEmail`, nie anzeigen: `sichtbareEmail`) — `docs/pocketbase-regeln.md`, „users: Passwörter legt jeder selbst fest“. App-Auswahl im Hub in `hub_apps` (JSON), zuletzt bestätigter Hinweis in `hinweis_gesehen_am`. Benutzername zum Anmelden in `username` (selbst festgelegt im Hub unter Profil, `src/lib/benutzername.ts`; Server: `scripts/benutzername-einrichten.py`, `docs/pocketbase-regeln.md`, „users: Benutzername“). |
| `einsaetze` | Einsätze: entstehen automatisch, sobald ein Protokoll oder eine Produktausgabe mit Einsatznummer abgeschickt wird (Hook `pb_hooks/einsaetze.pb.js`, Owner 22.11.2026; nie Namen oder Adressen), oder von Hand. Dazu `organisationen`, `verknuepfungen`, `einsatz_personen`; CIRS-Verknüpfung nur an der Meldung (`cirs_reports.einsatz_id`). Felder `alarm_am`, `ende_am`, `herkunft`; die Adresse steht nur noch im Einsatzbericht (`einsatz_berichte`, auch von Alamos), Einsatzkräfte lesen `einsaetze` nie direkt. Löschen räumt Personen, Bericht und CIRS-Verweise auf und ist gesperrt, solange Einsatzzeiten oder wirksame Fahrten daran hängen; geänderte Nummer oder Stichwort ziehen die Kopien nach. Alamos nicht mehr in der App. Verknüpfung über die Nummer (`src/lib/einsatzNummer.ts`) — `docs/pocketbase-regeln.md`, „Einsätze aus der Dokumentation“ |
| `inventory_transactions` | Lager-Journal (**unveränderlich**, Hook `pb_hooks/lager.pb.js`). Buchungen nur über `src/lib/lagerBuchung.ts` (Batch, Client-ID, genau einmal); Korrektur = Gegenbuchung (`storno_von`) |
| `inventory_items`, `inventory_locations` | Lager-Stammdaten; benutzt → `archiviert` statt löschen |
| `mpg_ereignisse` | MPG-Gerätebuch (**unveränderlich**, Hook `pb_hooks/mpg.pb.js`): Sperren, Freigaben, Stammdatenänderungen, Außerbetriebnahme, STK/MTK (mit `angaben`), Vermerke. Geschrieben nur über die Pläne in `src/lib/mpg/aktionen.ts` und `src/lib/mpg/kontrollen.ts`; Korrektur = Vermerk mit `bezug` |
| `responda_hinweise` | „Neu in Responda“: kurze Info des Supervisors nach Updates; jeder sieht den neuesten veröffentlichten einmal (`users.hinweis_gesehen_am`; Feld anlegen und prüfen mit `scripts/hinweise-einrichten.py`, der Merker auf dem Gerät übersteht das Abmelden und wird ins Konto nachgetragen). Logik `src/lib/hinweise.ts`; Regeln `docs/pocketbase-regeln.md`, „Hub und Hinweise“ |
| `hub_notifications` | Mitteilung der Organisation (Glocke im Hub und Push an alle aktiven Konten der Organisation). Anlegen, ändern, zurückziehen: Supervisor (jede Organisation) oder Leitung (`admin`, nur die eigene, höchstens 3 in 24 h); `push.pb.js` prüft das selbst vor dem Speichern, dazu die Regeln aus `docs/pocketbase-regeln.md`, „hub_notifications: Mitteilungen“ |
| `push_geraete`, `push_warteschlange`, `push_merker` | Push: angemeldete Geräte, zurückgehaltene Benachrichtigungen (nur Anlass und Kennungen, nie Text), Merker. **Alle API-Regeln gesperrt**, nur Hooks und Routen `/api/responda/push/*`. Einstellungen in den versteckten Feldern `users.push_einstellungen` und `organizations.push_anlaesse` (nur über die Routen) — `docs/pocketbase-regeln.md`, „Push-Benachrichtigungen“ |
| `mpg_devices`, `mpg_inspections`, `mpg_defects` | MPG; Prüfprotokolle unveränderlich, Defekte nicht löschbar, Gerät mit Nachweisen → `ausser_betrieb` statt löschen. Regeln: `docs/pocketbase-regeln.md`, „MPG: API-Regeln“ |
| `hygiene_objekte`, `hygiene_durchfuehrungen`, `hygiene_vorlagen` | Hygiene: Checklisten-Vorlagen der Organisation (archivieren statt löschen), Objekte mit Intervall und Checkliste (archivieren statt löschen; Verweise auf MPG und Lager nur als Text-Kennung mit Kopie des Namens) und Durchführungen (**unveränderlich**, Hook `pb_hooks/hygiene.pb.js`; Name, Objektname und offene Punkte setzt der Server). Einrichten mit `scripts/hygiene-einrichten.py`, das auch die users-Regeln in der Fassung setzt, die auf 0.23.4 wirkt — `docs/pocketbase-regeln.md`, „Hygiene: API-Regeln“ |
| `einsatz_berichte`, `fahrzeuge`, `einsatz_anwesenheit`, `fahrten`, `fahrzeug_maengel`, `einsatz_einstellungen` | Einsatzdokumentation (Owner, 05.12.2026; Paket 2 10.12.2026: `einsatz_einstellungen` mit Modus, Standorten und FE2-Schlüssel als Hash, alle API-Regeln gesperrt, nur über die Routen; `einsaetze.einsatz_fahrzeuge` und `fahrt_merker`; Herkunft `fe2` und `probe` setzt nur der Server): Bericht je Einsatz (volle Adresse, Lage, Maßnahmen; nur wer Einsätze verwaltet), Fahrzeuge (archivieren statt löschen), „Ich war dabei“ (eigene Angabe, Prüfung mit Verlauf; geprüfte Einträge sind Nachweise), Fahrtenbuch und Mängel (nie löschen). Verweise nur als Text-Kennung mit Kopie des Namens, keine Relationen. Hook `pb_hooks/einsatzdoku.pb.js` mit `einsatzdoku-server.js` und dem reinen Zwilling `einsatzdoku-regeln.js` (Gleichlauf `einsatzdokuGleichlauf.test.ts`); er sperrt auch Filter über `einsatz_id.…` und `…_via_…` für alle außer der Führung (0.23.4 prüft dort die Regeln der Zielsammlung nicht). Einrichten mit `scripts/einsatzdoku-einrichten.py` (`anwenden`, `adressen-umziehen`, `zurueck`), das auch die users-Regel um „Fahrzeuge verwalten“ erweitert — `docs/pocketbase-regeln.md`, „Einsatzdokumentation: API-Regeln“ |

---

## Neue Version der App (Owner, 19.11.2026)

- Eine neue Fassung übernimmt nicht still: Der Service Worker wartet (`registerType: 'prompt'` in
  `vite.config.ts`), bis jemand im Hinweis „Neue Version von Responda“ auf „Aktualisieren“ tippt;
  dann lädt die App neu. „Später“ blendet den Hinweis eine Stunde aus; wird die App ganz geschlossen,
  gilt die neue Fassung beim nächsten Start.
- Die App fragt beim Start, alle 30 Minuten und beim Zurückkommen aus dem Hintergrund (höchstens alle
  5 Minuten) nach einer neuen Fassung. Rechnung und Speicher: `src/lib/fassungPruefen.ts` (Prüffälle),
  Anmeldung: `src/lib/swAnmelden.ts`, Hinweis: `src/components/NeueFassungHinweis.tsx`.
- Kein `skipWaiting` in `sw-push.js` oder `sw-formulare.js`; ein Prüffall achtet darauf.

## Seitenwechsel (Owner, 22.11.2026: „schaut so unsauber aus“)

- Kein leerer Zwischenschirm beim Wechsel: Die Bausteine der Apps stehen an einer Stelle in
  `src/lib/seitenLaden.ts` (`seite()`), der Hub lädt die seiner Kacheln im Leerlauf vor, und eine schon
  geladene Seite erscheint sofort im selben Bild. Lädt sie noch, steht der rote Zwischenbildschirm.
  Nicht `v7_startTransition` des Routers einschalten (Durchsicht 22.11.2026): Damit laufen auch
  Adresswechsel aus Suchfeldern als Transition, und in Feldern, deren Wert an der Adresse hängt
  (Gerätesuche im MPG, Logbuch), springt der Cursor und gehen Zeichen verloren.
- `useAuth` beginnt mit dem zuletzt bestätigten Benutzer (`zuletztBestaetigt`, nur dieselbe gültige
  Anmeldung, Abmelden oder andere Person leert ihn) und prüft im Hintergrund wie bisher. Seiten
  zeichnen ab dem zweiten Wechsel ihren Rahmen also im ersten Bild.
- `useAuth`: Eigene Änderungen über das SDK (Update des eigenen Datensatzes) kommen über
  `authStore.onChange` gleich in den letzten Stand; ein älterer Stand (`updated`) überschreibt nie einen neueren.
- Farben der Statusleiste (`useStatusleiste`), Rücksprung nach oben (`ObenBeginnen` in `App.tsx`
  beim Wechsel der App, also des ersten Pfadteils; innerhalb einer App regelt sie das selbst, im MPG
  bleibt die Liste neben dem Gerät stehen) und die App-Auswahl im Hub gelten vor dem ersten Bild
  (`useLayoutEffect` bzw. im ersten Rendern). Zurück zum Hub nie mit `<a href>` (lädt alles neu),
  sondern `Link` oder `navigate`.
- Was beim Laden schon Platz braucht, hält ihn (Standort im Kopf des Lagers, Striche statt Nullen).
- Sanft einblenden (Owner, 22.11.2026): Beim Wechsel der App (erster Pfadteil; Hub → App, App → Hub,
  App → App) blendet die neue App in 0,2 s von 35 % Deckkraft ein. Auf Dunkelrot-Seiten stehen Kopf und
  Blatt als Flächen, nur ihr Inhalt blendet ein (sonst schien das Rot durch, das Blatt wirkte rosa), und
  der Inhalt des Blatts hebt sich 8 px (nicht im Hub: er misst beim Öffnen die Reihen der Apps); Seiten
  mit weißem Kopf blenden als Ganzes ein
  (`AppEinblenden` in `App.tsx`, `appEinblenden` in `src/lib/seitenLaden.ts`, CSS `html.app-ein`). Nicht
  bei Unterseiten und nicht bei Zurück/Vor des Browsers (Safari zeigt beim Zurückwischen schon eigene
  Bewegung). Kein `transform` auf `#root` (feste Elemente blieben sonst nicht am Rand), kein Federn.
- Roter Zwischenbildschirm (Owner, 22.11.2026: „Kann man einen roten Zwischenbildschirm stattdessen?“):
  Wo gewartet wird, steht nie eine leere oder helle Fläche, sondern `Zwischenschirm`
  (`src/components/Zwischenschirm.tsx`): ganz Dunkelrot wie die Begrüßung, das Responda-Zeichen erst nach
  250 ms; folgen Schirme aufeinander (Start, Laden, Anmeldung prüfen), läuft die Einblendung weiter statt
  neu zu beginnen. Beim Start der App schon statisch in `index.html` (Klasse `startet` am html, dazu ein
  rotes theme-color mit `data-zwischen` und die Darstellung aus `localStorage` vor dem ersten Bild), als
  Ersatzfläche, solange der Baustein einer Seite lädt, in den Ladezweigen der Seiten (Anmeldung wird
  geprüft) und beim Weiterleiten (`/` mit Sitzung, `/eks`). Ein Ladezustand einer Seite zeigt
  `<Zwischenschirm />`, nie `null`. html und body färbt die Klasse `zwischen` (mit `!important` in
  `globals.css`), theme-color ein eigenes meta vorn im head, nicht `useStatusleiste` (es greift nur
  `meta[name="theme-color"]:not([data-zwischen])`): Die Farben der Seite darunter bleiben so unberührt und
  gelten danach weiter. Ausnahme von „Unten nie Rot“ wie bei den Zugangsseiten, solange der Schirm steht.

## Push-Benachrichtigungen

- **Push ist keine Alarmierung.** Jede Stelle, an der man Push einstellt, sagt das (Hinweis
  „Keine Alarmierung“). Nie etwas bauen, das sich auf Push als Alarm verlässt.
- Aufbau: PocketBase entscheidet, wer was bekommt (`pb_hooks/push.pb.js` nur Registrierung,
  `push-regeln.js` rein mit Zwilling `src/lib/push/regeln.ts`, `push-fristen.js`, `push-versand.js`).
  Verschlüsselt (RFC 8291) und gesendet wird im eigenen Dienst `dienste/push/` (Node, nur
  `127.0.0.1:8095`, eigene Prüffälle: `cd dienste/push && npm ci && npm test`, die CI prüft mit
  Node 24). Owner-Schritte: `docs/push-einfuehrung.md`.
- Inhalt: nie Patientendaten (bei `patients` nie `title` oder `payload` außer `absender.id`), nie
  Text einer CIRS-Meldung oder eines Defekts, nie E-Mail-Adressen, nie Endpoint oder Schlüssel in
  Logs. Namen nur aus Stammdaten derselben Organisation über die Kennung, nie aus Feldern, die der
  Client setzt. Die Warteschlange speichert keinen Text.
- Empfänger genau wie die API-Regel des Gegenstands (`darfAnlass`); `pushGleichlauf.test.ts` liest
  die Regeln aus `docs/pocketbase-regeln.md` und schlägt an, wenn sie sich ändern.
- `urlSicher` steht dreimal (Server, App, Service Worker) und `HOSTS` zweimal (Server, Dienst);
  `pushDreiwege.test.ts` hält sie gleich.
- Abgelaufene Anmeldung oder andere Person auf dem Gerät: der Service Worker zeigt nur „Es gibt
  Neues in Responda.“ (Owner 12.4). Jede Push zeigt immer eine Benachrichtigung (iOS entzieht sonst
  das Abo); nie einen Service Worker ohne `sw-push.js` ausliefern, solange der Server sendet.
- Rücknahme genau so: erst `push.pb.js` entfernen, dann den Dienst stoppen, erst danach die App.

## PocketBase in Produktion: v0.23.4

Der Server (`api.responda.systems`, systemd-Einheit `pocketbase`, Hooks in `/opt/pb_hooks`)
läuft mit **PocketBase 0.23.4** (Owner, 16.11.2026). Alle Hooks müssen dort laufen; die CI startet
sie mit 0.23.4, 0.28.4 und 0.40.5. Was 0.23.4 nicht kann:
- `$app.store().setFunc` gibt es erst ab 0.26: nur über `speicherSetzen` (in `push-versand.js` und
  `formular-regeln.js`), das ohne `setFunc` liest, rechnet und schreibt.
- `POST /api/crons/{id}` gibt es erst ab 0.24: Läufe von Hand über eigene Routen anstoßen
  (z. B. `POST /api/responda/push/takt`).
- In `onRecordAfterDeleteSuccess` scheitert jeder Datenbankzugriff („transaction has already been
  committed“): Aufräumen nach dem Löschen in `onRecordDeleteRequest` nach `e.next()`, dazu ein
  Sicherheitsnetz im Takt.
- `$os.stat` gibt es nicht (ein Aufruf wirft „Object has no member 'stat'“): ob eine Datei da ist, mit
  `$os.readFile` prüfen (so der Merker „Erster Start“ in `formular.pb.js`; ohne das leerte jeder Neustart
  alle Absender-Status). Die Formular-Hooks sind gegen 0.23.4 und 0.40.5 praktisch geprüft (20.11.2026,
  180 bzw. 183 Fälle).

## Was NICHT zum Stil passt
- iOS-Pill-Indikatoren in der Tab Bar
- Farbige Gradient-Header
- Kalte Grau-Töne (`#8e8e93`, `#f2f2f7`)
- Bounce-Animationen
- Emojis in der UI
- Verspielt wirkende Elemente jeder Art


---

## Prüfung vor dem Veröffentlichen

Responda wird im Einsatz benutzt, und Netlify veröffentlicht jeden Push auf `main`
direkt. Änderungen müssen deshalb durch das Prüfnetz:

```bash
npm run verify     # Typprüfung + Tests + Build — das, was auch die CI ausführt
npm run typecheck  # nur Typen
npm run test       # nur Tests (vitest)
npm run test:watch # beim Entwickeln
```

- `npm run build` prüft die Typen mit. Der Bestand ist **fehlerfrei** — neue
  Typfehler blockieren ab sofort den Build und damit die Veröffentlichung.
- Sicherheitskritische Rechenteile haben Prüffälle, die in der CI laufen:
  `src/lib/gs1.ts` (DataMatrix) und
  `src/lib/mpg/` (Prüffristen, Gerätezustand, Prüfergebnis — ob ein Medizinprodukt
  als einsatzbereit gilt). Die Prüffälle stehen in `*selbsttest.ts` und sind auch in der App aufrufbar;
  `src/lib/__tests__/` bindet sie an vitest an.
- Der Push-Dienst (`dienste/push/`) hat eigene Prüffälle (`npm test` dort, Node 22 oder neuer),
  die CI läuft sie mit Node 24. Sie heißen `*.pruefung.mjs`, damit vitest sie nicht aufgreift.
- Vitalwert-Ampel (Owner, 17.12.2026): eine Rechnung nach Alter für alle Formulare, `src/lib/vitalAmpel.ts`, Werte und
  Quellen in `docs/entwuerfe/sanitaetsdienst/ampel-werte.md` (der Test hält beide gleich). Ohne Alter keine Farbe, Gelb
  und Rot immer mit Wort, nichts sortiert oder stuft nach ihr. Medikation nur über `src/lib/medikation.ts` lesen (Text
  oder Liste).
- Sanitätsdienst (im Bau, Arbeitszweig `claude/sanitaetsdienst`, Plan `docs/entwuerfe/sanitaetsdienst/plan.md`):
  Rechenkern in `src/lib/sanitaet/`. `pb_hooks/sanitaet-regeln.js` entsteht daraus mit `npm run sanitaet-regeln`, nie von
  Hand ändern. Server (P4): `pb_hooks/sanitaet.pb.js` und `sanitaet-server.js`, zehn Sammlungen `sanitaet_*` mit gesperrten
  Regeln, nur über `/api/responda/sanitaet/*`; einrichten mit `scripts/sanitaet-einrichten.py`; nach jeder Änderung daran
  `node docs/entwuerfe/sanitaetsdienst/pruefung.mjs <pocketbase> <port>` (echtes PocketBase, erfundene Daten). Formular am Fall
  (P5): `src/pages/sanitaet/` (`schreiber.ts` speichert, führt zusammen, hält Konflikte), Maske `Doku.tsx` mit `fall`;
  Pflicht im Dienst und „Kleine Hilfeleistung“ (Entwurf bis zur ärztlichen Leitung) in `src/katalog/dienst.ts`. App (P6):
  `/sanitaetsdienst` (`src/pages/Sanitaetsdienst.tsx`, `src/pages/sanitaet/`), Seiten über `?seite=`: Dienst mit
  Dienstliste, Behandlungsstelle, Standorte, Zielzeiten und Intervalle (P7: `tafel`, `platz`, `aufnahme`, `fall`, `angaben`, `beenden`,
  `bildschirme`; Rechnung `src/pages/sanitaet/patient.ts`); der große Bildschirm `/sanitaetsdienst/bildschirm` ist ein
  gekoppeltes Gerät ohne Anmeldung mit eigenem Schlüssel; jeder Schritt am Patienten geht über `useSchritt` (Fassung und
  Kennung). Ohne Netz (P8, plan.md 7.6): `geraet.ts` (Warteschlange 24 h, Tafel-Stand 6 h, im Tresor, je Person), reine
  Rechnung `ohneNetz.ts`; ohne Netz geht nur, was niemandem etwas wegnimmt (nie Platz, Stand, Übergabe, Abschluss), die
  Nummer vergibt nur der Server; Papier `druck.ts`, `papier.tsx`. „Außeneinsatz“ (Owner, 26.12.2026, plan.md 7.7): das
  Protokoll beginnt beim Ausrücken (`draussen.ts`, `weg.ts`, Seite `draussen.tsx`), Stand `draussen` ist nie „fällig“ und nicht
  anwesend, Platz freihalten ist ein Vermerk und sperrt nichts, Nummern zählen je Einsatz; Responda ruft niemanden. Nachbereitung (P9, plan.md 7.8):
  anonyme Auswertung (`auswertung.ts`; unter 5 Patienten nur die Gesamtzahl, Wartezeiten ab 3; nur Führung, ärztliche Leitung,
  Leitung), Einsatzzeiten aus der Dienstliste nur als Vorschlag. **Texte in Fachsprache wie bei der Ersteinschätzung nach
  Manchester** (Owner, 26.12.2026, Wortliste plan.md 7.9: Ersteinschätzung, Dringlichkeitsstufe, Verlaufskontrolle, Verbleib,
  Außeneinsatz; nichts Umgangssprachliches), Responda nennt sich aber nie „Manchester-Triage-System“. Modul nur ausdrücklich buchbar und nur mit Einsätze und
  Patienten (`nurAusdruecklich`, `braucht` in `src/lib/freigabe.ts`, gleich in `formular-regeln.js` und `push-regeln.js`).
  Daten nur über `san()` (`api.ts`), was jemand darf, sagt der Server. Arbeitsdaten
  gehen 30 Tage nach dem Protokoll, Nachweise nach einem Jahr (`docs/pocketbase-regeln.md`, „Sanitätsdienst“). Die Stufe setzt immer ein Mensch: nichts schlägt sie vor, belegt sie vor oder sortiert nach Messwerten;
  Zielzeiten und Takte gibt Responda nicht vor; auf der Tafel steht nie ein Name.
- **Neue Rechenlogik bekommt Prüffälle** — besonders alles, woran im Einsatz eine
  Entscheidung hängt.
- `.github/workflows/pruefung.yml` prüft jeden Pull Request und jeden Push auf
  `main`: Typen, Tests, Build und die Syntax der `pb_hooks`.
