# Übergabe an die nächste Sitzung (20.12.2026)

Diese Sitzung wurde zu lang (ein Schlüssel ließ sich nicht mehr speichern). Stand und offene Punkte für die nächste.

## Sanitätsdienst (Arbeitszweig `claude/sanitaetsdienst`, nichts davon auf `main`)

- Plan: `docs/entwuerfe/sanitaetsdienst/plan.md` (Entscheidungen des Owners 14.–19.12.2026).
- **P1 Punkt 2** (Commits caf1df0, 8fca96f): `scripts/patienten-regeln.py` (anzeigen, `anwenden` mit Sicherung,
  `zurueck`), Sperre für Filter über Verweise in `pb_hooks/patientenzugang.pb.js` (400 `patientenpfad`),
  `scripts/patienten-pruefen.py` erweitert, App ohne eigenen Weg an Patientendaten, Löschen nur Supervisor.
  `npm run verify` grün, Rauchprobe 0.23.4/0.40.5 grün. **Offen:** Die unabhängige Gegenprüfung wurde gestoppt,
  als sie eine mögliche Umgehung mit `\u005f`-Escapes zusammen mit doppeltem `query`-Schlüssel in den
  Realtime-Optionen nachstellte; das Ergebnis steht aus. Vor dem Merge nach `main` diese Gegenprüfung neu machen.
- **Ampelwerte nach Alter** (Commits 9bcd704, a0b27dc): `docs/entwuerfe/sanitaetsdienst/ampel-werte.md`, Entwurf,
  am Original geprüft, nicht ärztlich freigegeben; Fragen an die ärztliche Leitung in Abschnitt 7.
- **P3** (Ampel nach Alter einbauen, Kennungen in Listen, Zusammenführen): noch nicht begonnen.
- **P2** (Rechenkern `src/lib/sanitaet/` mit Zwilling): noch nicht neu gebaut (ging beim Rechnerwechsel verloren).
- Offene Frage an den Owner: Sollen weiter alle aktiven Mitglieder alle Protokolle der eigenen Organisation lesen
  (heute so), oder nur Leitung, Recht `patienten` und Supervisor (Empfehlung vor dem Sanitätsdienst)?

Owner am Server (sofort, unabhängig von P1): Delete rule von `patients` auf `@request.auth.supervisor = true`;
Hook `patientenzugang` kopieren und PocketBase neu starten. Die Befehle für P1 erst nach dem Merge nach `main`
(stehen in `docs/pocketbase-regeln.md`, „Regeln (Punkt 2)“).

## Landing Page mit Videos von Runway (Owner, 20.12.2026)

- Connector „Runway Dev“ ist verbunden; er verwaltet nur das Konto. Videos entstehen über die Schnittstelle
  `api.dev.runwayml.com` mit API-Schlüssel als Network secret der Umgebung (Header `Authorization`, Präfix `Bearer`).
  Vorher in Runway: Projekt anlegen (https://dev.runway.com), Schlüssel erzeugen, Guthaben aufladen.
  Ein Schlüssel stand einmal im Chat: er ist zu löschen und durch einen neuen zu ersetzen.
- Grundsätze für die Videos: Runway nur für Szenen aus der echten Welt (Einsatzjacke, Hand, Handy aus der
  Brusttasche, Fahrzeughalle, Nacht); der Bildschirm des Handys bleibt echt (Bilder aus der gebauten App mit
  erfundenen Daten, `docs/entwuerfe/website/aufnahme.mjs`). Keine echten Logos, Wappen oder Abzeichen
  (DRK, Johanniter, Feuerwehr …), keine erkennbaren echten Personen, keine Patienten im Bild.
- Auf der Seite: kurze stille Schleifen mit Standbild, `muted`, `playsinline`; bei „Bewegung reduzieren“ nur das
  Standbild, bei „Daten sparen“ kein Video; laden nur im sichtbaren Fenster (wie die Bilder, CLAUDE.md, Website).
  Kein Video, das beim Scrollen Bild für Bild läuft (ruckelt am iPhone); die Szene beim Scrollen bleibt.
- Offene Frage an den Owner: Videos an alle vier Kapitelmomente (Im Einsatz, Material, Ausbildung, Team und
  Organisation) oder zuerst nur an den Anfang (Handy aus der Jacke)?
