# PocketBase: API-Regeln

Die API-Regeln entscheiden auf dem Server, wer welche Datensätze sieht und
ändert. Die App filtert zusätzlich, ersetzt die Regeln aber nicht: Ohne Regel
kann jeder angemeldete Benutzer per API alles abfragen.

Eintragen in PocketBase: *Collections → Sammlung → Zahnrad → API Rules*.
Jede Regel unten ist gegen PocketBase 0.28.4 und 0.40.5 mit zwei
Organisationen geprüft.

## unitas_neuigkeiten

Neuigkeiten in Unitas. Jede Organisation sieht nur ihre eigenen; anlegen,
ändern und löschen dürfen Supervisor und Benutzer mit dem Recht
Benutzerverwaltung — nur in der eigenen Organisation. Einträge ohne
Organisation sieht niemand mehr (im Admin-Bereich zuordnen oder löschen).

**List/Search**
```
@request.auth.id != "" && organisation_id != "" && organisation_id = @request.auth.organization_id
```

**View**
```
@request.auth.id != "" && organisation_id != "" && organisation_id = @request.auth.organization_id
```

**Create**
```
@request.auth.id != "" && @request.body.organisation_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.permissions.unitarii = true)
```

**Update**
```
@request.auth.id != "" && organisation_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.permissions.unitarii = true) && (@request.body.organisation_id:isset = false || @request.body.organisation_id = @request.auth.organization_id)
```

**Delete**
```
@request.auth.id != "" && organisation_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.permissions.unitarii = true)
```

## cirs_reports

CIRS-Meldungen. Melden darf jeder über die Seite der Organisation; lesen und
bearbeiten nur Supervisor und Benutzer mit dem Recht Vorgänge, nur in der
eigenen Organisation. Dazu gehört der Hook `pb_hooks/cirs.pb.js`.

**Create**
```
organization_id != ""
```

**List/Search**, **View** und **Update**
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.permissions.dokumente = true)
```

**Delete**: gesperrt — in der Admin-Oberfläche das Schloss stehen lassen
(null), nicht leeren Text eintragen (das hieße „öffentlich“).

Befristete Vorgänge-Rechte sind hier bewusst nicht drin (siehe unten); wer
das Recht nur befristet hat, sieht CIRS-Meldungen über die API nicht.

## Befristete Rechte in Regeln

PocketBase vergleicht das Ablaufdatum (`temp_permissions.<recht>.until`) als
**Text** mit `@now`. Das stimmt nur, wenn beide dasselbe Format haben:
`2026-10-15 08:00:00.000Z` — mit Leerzeichen, nicht mit „T“. Früher speicherte
die App das ISO-Format (`2026-10-15T07:00:00.000Z`); ein am selben Tag
abgelaufenes Recht hätte dann bis Mitternacht (UTC) weiter gegolten.

Seit dem Lager-Paket 4 speichert die Benutzerverwaltung das Ablaufdatum im
PocketBase-Format. Regeln prüfen befristete Rechte deshalb so — nur Einträge im
neuen Format zählen, alte (mit „T“) werden sicher abgelehnt, bis sie neu
vergeben werden:
```
(@request.auth.temp_permissions.<recht>.until ~ " " && @request.auth.temp_permissions.<recht>.until > @now)
```
Geprüft auf PocketBase 0.28.4 und 0.40.5: gültig → erlaubt, eine Minute
abgelaufen → abgelehnt, altes Format → abgelehnt. Die Lager-Regeln unten nutzen
das bereits; für andere Bereiche (z. B. CIRS oben) lässt es sich genauso ergänzen.

## Lager: Buchungen (inventory_transactions, inventory_stock)

Jede Lagerbuchung läuft über `src/lib/lagerBuchung.ts`: Bestand und Journal
gehen als **eine** Sammelbuchung (Batch) an PocketBase — alles oder nichts —,
die erste Journalzeile trägt eine im Gerät vergebene ID. Kommt nach einem
Abbruch dieselbe Buchung noch einmal, lehnt der Server die doppelte ID ab:
gebucht wird genau einmal.

**Einstellungen → Application → Batch API einschalten** (Max. Anfragen 50 oder
mehr). Ohne Batch bucht die App Anfrage für Anfrage; reißt dabei mittendrin die
Verbindung ab, kann eine Buchung teilweise ankommen. Die App meldet das dann
(„Bestand zählen, notfalls per Inventur korrigieren“) und wiederholt nicht.

Felder an `inventory_transactions` (Typ *Plain text*, nicht Pflicht):

- `vorgang` — alle Zeilen einer Buchung tragen dieselbe Nummer; das Logbuch
  fasst sie damit exakt zusammen.
- `storno_von` — eine Rücknahme („Rückgängig“) verweist auf ihre Originalzeile.
- `erfasst_am` (Typ *Date*) — bei offline erfassten Buchungen der echte Zeitpunkt
  der Entnahme; `created` ist dann der Zeitpunkt der Übertragung.

Fehlen die Felder, verwirft PocketBase die Werte ohne Fehler; das Logbuch
fasst dann nach Zeitnähe zusammen und ordnet Rücknahmen derselben Person zu.

Empfohlen an `inventory_stock.quantity`: **Min 0**. Dann scheitert eine
Entnahme, die gleichzeitig ein anderes Gerät schon vorgenommen hat, als Ganzes,
und die App plant mit dem frischen Bestand neu, statt ins Minus zu buchen.

Indizes für das Logbuch (optional): `organization_id, created` und
`organization_id, location_id, created`, dazu `vorgang`.

## Lager: API-Regeln

Seit Paket 4 braucht im Lager nur noch das Gefährliche das Recht **Lager
verwalten**: Artikel und Standorte archivieren oder löschen, die Einstellungen
(`lager_settings`, darunter „Statistik ab Datum“) und volle Bestandszeilen
löschen. Buchen, Artikel und Stammdaten pflegen, Inventur und Bestellen bleiben
beim Recht **Lager**. Buchungen sind unveränderlich: Ein Fehler wird nie
geändert oder gelöscht, sondern mit einer Gegenbuchung (Stornieren) korrigiert.

„Lager verwalten“ haben automatisch die Rollen `admin`, `lager` (Lagerwart) und
`mpg` sowie Supervisor; sonst das Häkchen `permissions.lager_verwalten`. Die App
blendet nur aus (`src/lib/lagerRechte.ts`) — durchgesetzt wird es hier.

Geprüft gegen **PocketBase 0.28.4 und 0.40.5**, mit zwei Organisationen und
Admin, Lagerwart, MPG-Beauftragtem, Helfer (nur Lager), Benutzer ohne Lager,
Supervisor, Ausbildungs-Verwalter, Teilnehmer und einem Admin der anderen
Organisation. Jede Regel wurde mit Einzelanfragen und als Sammelbuchung (Batch)
geprüft: 1278 Prüfungen je Version (auch mit befristeten Rechten), alle bestanden.

Eintragen: *Collections → Sammlung → Zahnrad → API Rules*. **Gesperrt** heißt:
Schloss stehen lassen (null), nicht leeren Text eintragen — leer heißt
„öffentlich“.

### Vorher

1. Felder anlegen (alle nicht Pflicht):
   - `inventory_items.archiviert` und `inventory_locations.archiviert` — *Bool*
   - `inventory_transactions.user_id` — *Plain text* (setzt der Hook aus der
     Anmeldung; bewusst keine Relation: Wird ein Konto gelöscht, würde
     PocketBase sonst still die Journalzeilen ändern)
   - `inventory_transactions.storno_von` — *Plain text* (falls noch nicht da)
   - `lager_settings.statistik_ab` — *Date*
2. `pb_hooks/lager.pb.js` nach **`/opt/pb_hooks`** kopieren und PocketBase neu
   starten (siehe unten).
3. Batch muss an sein (*Einstellungen → Application → Batch API*, siehe
   Abschnitt oben). Ohne Batch bucht die App Anfrage für Anfrage; scheitert
   dabei eine Anfrage, lassen sich die schon geschriebenen Journalzeilen nicht
   mehr löschen — die App meldet die Buchung dann als „teilweise übertragen“.
4. Sind `item_id` oder `location_id` in `inventory_transactions` als Relation
   angelegt: **Cascade delete aus**. Sonst löscht PocketBase beim Löschen eines
   Artikels dessen Buchungen mit — der Hook bemerkt das nicht, weil es keine
   API-Anfrage ist.

### Bausteine

Recht **Lager**:
```
(@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now))
```

Recht **Lager verwalten** (Regeln verlangen es immer zusätzlich zu „Lager“):
```
(@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now))
```

Daraus die vier Regeln, die sich unten wiederholen:

**L — Lesen** (Organisation + Lager)
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now))
```

**A — Anlegen** (nur in der eigenen Organisation)
```
@request.auth.id != "" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now))
```

**Ä — Ändern** (Organisation + Lager, nicht in eine andere Organisation verschieben)
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)
```

**V — Verwalten** (Organisation + Lager + Lager verwalten)
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now))
```

Befristete Rechte zählen mit (siehe „Befristete Rechte in Regeln“ oben): Wer
„Lager“ oder „Lager verwalten“ befristet bekommen hat, darf bis zum Ablauf —
auf die Sekunde. Befristungen von vor Paket 4 (altes Datumsformat) zählen nicht;
einfach neu vergeben.

### Übersicht

| Collection | List/View | Create | Update | Delete |
|---|---|---|---|---|
| `inventory_items` | öffentlich (vorerst) | A | Artikel/Standorte ¹ | V |
| `inventory_locations` | öffentlich (vorerst) | A | Artikel/Standorte ¹ | V |
| `inventory_stock` | L | A | Ä | Bestand ² |
| `inventory_transactions` | L | Buchung ³ | gesperrt | gesperrt |
| `lager_settings` | L | Einstellungen ⁴ | Einstellungen ⁴ | gesperrt |
| `inventory_audits` | L | A | Inventur ⁵ | Inventur ⁵ |
| `inventory_audit_items` | L | A | Ä | Inventurposition ⁶ |
| `inventory_kits` | L | A | Ä | V |
| `inventory_kit_checks` | L | A | V | V |
| `inventory_orders` | L | A | Ä | V |

**¹ Artikel und Standorte — Update.** Name, Einheit, Soll, Codes usw. darf jeder
mit Lager-Recht ändern; wer `archiviert` mitschickt (archivieren oder
wiederherstellen), braucht „Lager verwalten“.
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.body.archiviert:isset = false || (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now)))
```

**² Bestand — Delete.** Die App löscht nach einer Entnahme Zeilen, die auf 0
stehen; das darf jeder mit Lager-Recht. Eine Zeile mit Bestand löschen nur
„Lager verwalten“. PocketBase prüft die Regel gegen den gespeicherten Stand —
auch im selben Batch direkt nach dem Abbuchen auf 0 (geprüft).
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (quantity <= 0 || (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now)))
```

**³ Buchungen — Create.** Nur in der eigenen Organisation. Wer schreibt, setzt
der Hook `lager.pb.js` selbst aus der Anmeldung in `user_id` — ein mitgeschickter
Wert wird überschrieben, auch in Sammelbuchungen (geprüft auf 0.28.4 und 0.40.5).
Deshalb verlangt die Regel `user_id` **nicht**: Ältere App-Stände (die iOS-App vor
ihrem nächsten Update, lange offene Tabs) schicken es nicht mit und würden sonst
nicht mehr buchen können. Überträgt jemand eine fremde Offline-Buchung, steht in
`user` die Person, die erfasst hat, in `user_id` die, die überträgt.
```
@request.auth.id != "" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now))
```
Update und Delete bleiben gesperrt; zusätzlich sperrt der Hook (unten).

Das Stornieren fremder Buchungen prüft nur die App, nicht die Regel: Eine
Gegenbuchung ist eine gewöhnliche neue Buchung, und buchen darf jeder mit
Lager-Recht. Sie steht mit Namen im Logbuch.

**⁴ Einstellungen — Create/Update** (Inventur-Plan, Statistik ab Datum): nur
„Lager verwalten“.
```
@request.auth.id != "" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now))
```
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)
```

**⁵ Inventuren — Update/Delete.** Eine offene Inventur darf jeder mit
Lager-Recht abschließen, abbrechen oder neu starten. Eine abgeschlossene darf
nur „Lager verwalten“ ändern oder löschen („Zurücksetzen“) — sonst ließe sie
sich wieder öffnen und dann löschen.
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (status != "abgeschlossen" || (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now)))
```
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && (status != "abgeschlossen" || (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now)))
```

**⁶ Inventurpositionen — Delete.** Positionen einer offenen Inventur
(Abbrechen, Neu starten) darf jeder mit Lager-Recht löschen; die einer
abgeschlossenen oder verwaisten nur „Lager verwalten“. Funktioniert, ob
`audit_id` Text oder Relation ist.
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now)) && ((@collection.inventory_audits.id ?= audit_id && @collection.inventory_audits.status ?!= "abgeschlossen") || (@request.auth.permissions.lager_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "lager" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager_verwalten.until ~ " " && @request.auth.temp_permissions.lager_verwalten.until > @now)))
```

### Öffentliches Formular Produktausgabe

`src/pages/public/OrgProduktausgabe.tsx` liest Artikel und Standorte **ohne
Anmeldung**. List und View von `inventory_items` und `inventory_locations`
bleiben deshalb vorerst öffentlich (leer, Schloss offen) — damit kann jeder die
Artikel- und Standortlisten aller Organisationen abfragen. Das schließt
Paket 5, indem die öffentliche Ausgabe über einen Hook läuft. Danach für beide
Collections List und View auf **L**:
```
@request.auth.id != "" && organization_id = @request.auth.organization_id && (@request.auth.permissions.lager = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.lager.until ~ " " && @request.auth.temp_permissions.lager.until > @now))
```

Das Formular legt einen Standort „Lager“ an, wenn die Organisation keinen hat.
Das geht ohne Anmeldung nicht mehr (Create verlangt Lager). Betroffen wären nur
Organisationen ganz ohne Standort — die haben auch keine Artikel, das Formular
war dort ohnehin nicht nutzbar.

Das Formular sucht keine Benutzer mehr: Den Absender prüft der Server
(`/api/responda/formular/…`, Abschnitt „Öffentliche Formulare: Absender“).

### Hook `pb_hooks/lager.pb.js`

Sperrt Update und Delete von `inventory_transactions` über die API — **auch
für Superuser**, also auch in der Admin-Oberfläche und im Batch. Das ist die
zweite Ebene, falls eine Regel versehentlich geöffnet wird (geprüft: auch bei
offener Regel abgelehnt). Antworten: „Buchungen sind unveränderlich —
Korrekturen als Gegenbuchung (Stornieren) erfassen.“ bzw. „Buchungen dürfen
nicht gelöscht werden.“ Anlegen bleibt möglich.

Datei nach **`/opt/pb_hooks/lager.pb.js`** kopieren und PocketBase neu starten.
Muss eine Buchung ausnahmsweise wirklich weg (etwa Datenschutz): Datei
vorübergehend entfernen, neu starten, löschen, Datei zurück, neu starten — und
den Vorgang festhalten.

### Was PocketBase bei Ablehnung antwortet

- Create: 400 „Failed to create record.“
- Update/Delete eines Datensatzes, den die Regel nicht freigibt: 404
- Gesperrte Aktion (Schloss): 403 „Only superusers can perform this action.“
- Batch: 400 „Batch transaction failed.“ — der ganze Batch wird zurückgerollt,
  auch die erlaubten Teile (geprüft: Bestand unverändert).

### users: Rechte vergeben nur Verantwortliche

Eine Update-Regel wie `id = @request.auth.id || …` lässt jeden Benutzer seine
eigenen `permissions` schreiben — er kann sich damit selbst „Lager verwalten“
oder jedes andere Recht geben, und alle Regeln oben wären wertlos. Die folgende
Regel erlaubt:

- **sich selbst** nur harmlose Felder: Name, Telefon, Benutzername,
  Kontakt-E-Mail, Einführung, Lager-Benachrichtigungen, Passwort (mit altem
  Passwort). Nicht: `permissions`, `temp_permissions`, `role`, `supervisor`,
  `organization_id`, `disabled`, `expires_at`, `permissions_migrated` — auch
  nicht unverändert mitgeschickt.
- **Admin** (Rolle `admin` oder Recht Benutzerverwaltung `unitarii`, auch
  befristet — wie in der App): alle
  Benutzer der eigenen Organisation, auch sich selbst — aber kein
  Supervisor-Recht vergeben, niemanden in eine andere Organisation verschieben
  und Supervisor-Konten gar nicht ändern (sonst könnte ein Admin das Passwort
  eines Supervisors setzen).
- **Supervisor**: alles.
- Alles nur mit **aktivem Konto** (nicht gesperrt, nicht abgelaufen) — sonst
  entsperrte sich ein gesperrter Admin mit seinem alten Token selbst.
- **Ausbildungs-Verwalter** (`ausbildungen_manage`, auch befristet, nie als
  Teilnehmende; wie `darfAusbildungenVerwalten` in `src/lib/ausbildungen/rechte.ts`):
  Teilnehmer-Konten (Rolle `teilnehmer`) der eigenen Organisation anlegen und
  pflegen — nie sich selbst, nie ein Mitgliedskonto (Owner, 03.12.2026: „Mitglieder
  behalten ihre Rolle“; bis 04.12.2026 durften sie einfache Benutzer, Rolle
  `benutzer` oder ohne Rolle, zur Teilnehmerin machen und ihnen dabei alle Rechte
  nehmen), und niemandem ein Recht neu geben außer Unitas (`lernbar`), Chat, Notizen und
  QR-Codes (seit MPG-Paket 3 nicht mehr „MPG & Einstellungen“, `dashboard`).
  Rechte, die ein Teilnehmer-Konto schon hat, bleiben erlaubt. (Sonst legte
  er einen Teilnehmer mit selbst gewähltem Passwort und Benutzerverwaltung an
  und meldete sich damit an.) Kommt ein neues Recht dazu, gehört es in diese
  Liste, und zwar an allen Stellen der Regel (zuletzt „Fahrzeuge verwalten“,
  `fahrzeuge_verwalten`, siehe „Einsatzdokumentation: API-Regeln“, davor „Hygiene
  verwalten“, `hygiene_verwalten`; `scripts/hygiene-einrichten.py anwenden` und
  `scripts/einsatzdoku-einrichten.py anwenden` setzen die Fassung unten, Stand
  05.12.2026). Befristete Rechte vergeben sie nicht, auch
  nicht beim Anlegen (`@request.body.temp_permissions:isset = false`).
- **Warum die Liste so lang ist (PocketBase 0.23.4, gefunden 26.11.2026):** Einen
  Pfad in das JSON der Anfrage wie `@request.body.permissions.unitarii` wertet
  0.23.4 nie aus (erst neuere Versionen). Mit der bisherigen Fassung legte ein
  Ausbildungs-Verwalter dort einen Teilnehmer mit Benutzerverwaltung und eigenem
  Passwort an, meldete sich damit an und machte das Konto zur Leitung. Deshalb
  prüft die Regel zusätzlich, was auf 0.23.4 wirkt: beim **Anlegen** das Feld des
  neuen Datensatzes (`permissions.<recht> != true`, so wie es gespeichert wird),
  beim **Ändern** den Text der gesendeten Rechte: Kommt ein Recht darin vor
  (`'"<recht>"'`), dann mit `false` und nur einmal, außer die Person hat es schon.
  In beiden kein `\u` im gesendeten Text (sonst ließe sich der Name eines Rechts
  verschleiern) und kein Recht doppelt (0.23.4 speichert doppelte Schlüssel; die
  Regeln läsen den ersten, Hooks und App den letzten). Die App schickt die Rechte
  als Objekt (`Ausbildungen.tsx`), PocketBase macht daraus Text ohne Leerzeichen;
  als Text mit Leerzeichen geschickt, lehnt die Regel ein Recht auch mit `false`
  ab. Im Update bleibt der Pfad in das JSON drin (wirkt auf neueren Versionen); beim
  Anlegen ersetzt ihn das Feld des neuen Datensatzes, das auf beiden wirkt.

**Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && ((@request.auth.supervisor = true && @request.body.supervisor:isset = false) || (organization_id = @request.auth.organization_id && (@request.auth.role = "admin" || @request.auth.permissions.unitarii = true || (@request.auth.temp_permissions.unitarii.until ~ " " && @request.auth.temp_permissions.unitarii.until > @now)) && supervisor != true && @request.body.supervisor:isset = false && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)) || (id = @request.auth.id && @request.body.permissions:isset = false && @request.body.temp_permissions:isset = false && @request.body.role:isset = false && @request.body.supervisor:isset = false && @request.body.organization_id:isset = false && @request.body.disabled:isset = false && @request.body.expires_at:isset = false && @request.body.permissions_migrated:isset = false && @request.body.zusatzrollen:isset = false) || (organization_id = @request.auth.organization_id && @request.auth.role != "teilnehmer" && (@request.auth.permissions.ausbildungen_manage = true || (@request.auth.temp_permissions.ausbildungen_manage.until ~ " " && @request.auth.temp_permissions.ausbildungen_manage.until > @now)) && id != @request.auth.id && supervisor != true && role = "teilnehmer" && (@request.body.role:isset = false || @request.body.role = "teilnehmer") && @request.body.temp_permissions:isset = false && @request.body.supervisor:isset = false && @request.body.organization_id:isset = false && @request.body.disabled:isset = false && @request.body.expires_at:isset = false && @request.body.permissions_migrated:isset = false && @request.body.zusatzrollen:isset = false && (@request.body.permissions:isset = false || (@request.body.permissions !~ "\\u" && ((@request.body.permissions.dashboard != true && (@request.body.permissions !~ '"dashboard"' || (@request.body.permissions ~ '"dashboard":false' && @request.body.permissions !~ '%"dashboard"%"dashboard"%'))) || permissions.dashboard = true) && ((@request.body.permissions.unitarii != true && (@request.body.permissions !~ '"unitarii"' || (@request.body.permissions ~ '"unitarii":false' && @request.body.permissions !~ '%"unitarii"%"unitarii"%'))) || permissions.unitarii = true) && ((@request.body.permissions.patienten != true && (@request.body.permissions !~ '"patienten"' || (@request.body.permissions ~ '"patienten":false' && @request.body.permissions !~ '%"patienten"%"patienten"%'))) || permissions.patienten = true) && ((@request.body.permissions.dokumente != true && (@request.body.permissions !~ '"dokumente"' || (@request.body.permissions ~ '"dokumente":false' && @request.body.permissions !~ '%"dokumente"%"dokumente"%'))) || permissions.dokumente = true) && ((@request.body.permissions.einsaetze != true && (@request.body.permissions !~ '"einsaetze"' || (@request.body.permissions ~ '"einsaetze":false' && @request.body.permissions !~ '%"einsaetze"%"einsaetze"%'))) || permissions.einsaetze = true) && ((@request.body.permissions.eks != true && (@request.body.permissions !~ '"eks"' || (@request.body.permissions ~ '"eks":false' && @request.body.permissions !~ '%"eks"%"eks"%'))) || permissions.eks = true) && ((@request.body.permissions.lager != true && (@request.body.permissions !~ '"lager"' || (@request.body.permissions ~ '"lager":false' && @request.body.permissions !~ '%"lager"%"lager"%'))) || permissions.lager = true) && ((@request.body.permissions.lager_verwalten != true && (@request.body.permissions !~ '"lager_verwalten"' || (@request.body.permissions ~ '"lager_verwalten":false' && @request.body.permissions !~ '%"lager_verwalten"%"lager_verwalten"%'))) || permissions.lager_verwalten = true) && ((@request.body.permissions.produktausgabe != true && (@request.body.permissions !~ '"produktausgabe"' || (@request.body.permissions ~ '"produktausgabe":false' && @request.body.permissions !~ '%"produktausgabe"%"produktausgabe"%'))) || permissions.produktausgabe = true) && ((@request.body.permissions.dateien != true && (@request.body.permissions !~ '"dateien"' || (@request.body.permissions ~ '"dateien":false' && @request.body.permissions !~ '%"dateien"%"dateien"%'))) || permissions.dateien = true) && ((@request.body.permissions.ausbildungen_manage != true && (@request.body.permissions !~ '"ausbildungen_manage"' || (@request.body.permissions ~ '"ausbildungen_manage":false' && @request.body.permissions !~ '%"ausbildungen_manage"%"ausbildungen_manage"%'))) || permissions.ausbildungen_manage = true) && ((@request.body.permissions.mpg_verwalten != true && (@request.body.permissions !~ '"mpg_verwalten"' || (@request.body.permissions ~ '"mpg_verwalten":false' && @request.body.permissions !~ '%"mpg_verwalten"%"mpg_verwalten"%'))) || permissions.mpg_verwalten = true) && ((@request.body.permissions.hygiene_verwalten != true && (@request.body.permissions !~ '"hygiene_verwalten"' || (@request.body.permissions ~ '"hygiene_verwalten":false' && @request.body.permissions !~ '%"hygiene_verwalten"%"hygiene_verwalten"%'))) || permissions.hygiene_verwalten = true) && ((@request.body.permissions.fahrzeuge_verwalten != true && (@request.body.permissions !~ '"fahrzeuge_verwalten"' || (@request.body.permissions ~ '"fahrzeuge_verwalten":false' && @request.body.permissions !~ '%"fahrzeuge_verwalten"%"fahrzeuge_verwalten"%'))) || permissions.fahrzeuge_verwalten = true)))))
```

**Manage** (E-Mail eines anderen ohne altes Passwort setzen, etwa bei einer
Person ohne E-Mail nachtragen. Ein fremdes **Passwort** setzt nur der
Supervisor — Admins und Verwalter schicken den Link, siehe „users: Passwörter
legt jeder selbst fest“):
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && (@request.auth.supervisor = true || (organization_id = @request.auth.organization_id && supervisor != true && (@request.auth.role = "admin" || @request.auth.permissions.unitarii = true || (@request.auth.temp_permissions.unitarii.until ~ " " && @request.auth.temp_permissions.unitarii.until > @now)) && @request.body.password:isset = false))
```

**Create** — ohne passende Regel legt man sich sonst einfach ein zweites Konto
mit Admin-Rechten an:
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && ((@request.auth.supervisor = true && (@request.body.supervisor:isset = false || @request.body.supervisor = false)) || (@request.body.organization_id = @request.auth.organization_id && (@request.body.supervisor:isset = false || @request.body.supervisor = false) && ((@request.auth.role = "admin" || @request.auth.permissions.unitarii = true || (@request.auth.temp_permissions.unitarii.until ~ " " && @request.auth.temp_permissions.unitarii.until > @now)) || (@request.auth.role != "teilnehmer" && (@request.auth.permissions.ausbildungen_manage = true || (@request.auth.temp_permissions.ausbildungen_manage.until ~ " " && @request.auth.temp_permissions.ausbildungen_manage.until > @now)) && @request.body.role = "teilnehmer" && @request.body.zusatzrollen:isset = false && @request.body.temp_permissions:isset = false && permissions.dashboard != true && permissions.unitarii != true && permissions.patienten != true && permissions.dokumente != true && permissions.einsaetze != true && permissions.eks != true && permissions.lager != true && permissions.lager_verwalten != true && permissions.produktausgabe != true && permissions.dateien != true && permissions.ausbildungen_manage != true && permissions.mpg_verwalten != true && permissions.hygiene_verwalten != true && permissions.fahrzeuge_verwalten != true && (@request.body.permissions:isset = false || (@request.body.permissions !~ "\\u" && @request.body.permissions !~ '%"dashboard"%"dashboard"%' && @request.body.permissions !~ '%"unitarii"%"unitarii"%' && @request.body.permissions !~ '%"patienten"%"patienten"%' && @request.body.permissions !~ '%"dokumente"%"dokumente"%' && @request.body.permissions !~ '%"einsaetze"%"einsaetze"%' && @request.body.permissions !~ '%"eks"%"eks"%' && @request.body.permissions !~ '%"lager"%"lager"%' && @request.body.permissions !~ '%"lager_verwalten"%"lager_verwalten"%' && @request.body.permissions !~ '%"produktausgabe"%"produktausgabe"%' && @request.body.permissions !~ '%"dateien"%"dateien"%' && @request.body.permissions !~ '%"ausbildungen_manage"%"ausbildungen_manage"%' && @request.body.permissions !~ '%"mpg_verwalten"%"mpg_verwalten"%' && @request.body.permissions !~ '%"hygiene_verwalten"%"hygiene_verwalten"%' && @request.body.permissions !~ '%"fahrzeuge_verwalten"%"fahrzeuge_verwalten"%'))))))
```

**Delete**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && (@request.auth.supervisor = true || (organization_id = @request.auth.organization_id && supervisor != true && id != @request.auth.id && ((@request.auth.role = "admin" || @request.auth.permissions.unitarii = true || (@request.auth.temp_permissions.unitarii.until ~ " " && @request.auth.temp_permissions.unitarii.until > @now)) || (@request.auth.permissions.ausbildungen_manage = true && role = "teilnehmer"))))
```

**Authentication rule** (unter den API-Regeln bei „Additional auth collection rules“) —
gesperrte und abgelaufene Konten melden sich nicht an und erneuern kein Token:
(setzt die Felder `disabled` und `expires_at` an `users` voraus, siehe „Felder prüfen“ bei MPG-Paket 3)
```
disabled != true && (expires_at = "" || expires_at > @now)
```

List und View von `users`: bis zur Einführung der Absender offen; danach schließt der Owner sie
(Abschnitt „users: List und View schließen“ unter „Öffentliche Formulare: Absender“).

**Rechte-Übernahme beim ersten Login.** `src/hooks/useAuth.ts` schreibt bei
Konten ohne `permissions_migrated` einmal die Rechte der Rolle in das eigene
Konto — das verbietet die Regel oben. Vorher in PocketBase unter `users` filtern:
```
permissions_migrated != true
```
Ist die Liste leer, gilt die Regel oben. Sonst bei diesen Benutzern in der
PocketBase-Oberfläche die Rechte prüfen und `permissions_migrated` anhaken —
oder übergangsweise diese Update-Regel nehmen, die die Übernahme genau einmal
zulässt (bis dahin kann sich ein solches Konto dabei aber beliebige Rechte
geben):
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && ((@request.auth.supervisor = true && @request.body.supervisor:isset = false) || (organization_id = @request.auth.organization_id && (@request.auth.role = "admin" || @request.auth.permissions.unitarii = true || (@request.auth.temp_permissions.unitarii.until ~ " " && @request.auth.temp_permissions.unitarii.until > @now)) && supervisor != true && @request.body.supervisor:isset = false && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)) || (id = @request.auth.id && @request.body.permissions:isset = false && @request.body.temp_permissions:isset = false && @request.body.role:isset = false && @request.body.supervisor:isset = false && @request.body.organization_id:isset = false && @request.body.disabled:isset = false && @request.body.expires_at:isset = false && @request.body.permissions_migrated:isset = false && @request.body.zusatzrollen:isset = false) || (organization_id = @request.auth.organization_id && @request.auth.role != "teilnehmer" && (@request.auth.permissions.ausbildungen_manage = true || (@request.auth.temp_permissions.ausbildungen_manage.until ~ " " && @request.auth.temp_permissions.ausbildungen_manage.until > @now)) && id != @request.auth.id && supervisor != true && role = "teilnehmer" && (@request.body.role:isset = false || @request.body.role = "teilnehmer") && @request.body.temp_permissions:isset = false && @request.body.supervisor:isset = false && @request.body.organization_id:isset = false && @request.body.disabled:isset = false && @request.body.expires_at:isset = false && @request.body.permissions_migrated:isset = false && @request.body.zusatzrollen:isset = false && (@request.body.permissions:isset = false || (@request.body.permissions !~ "\\u" && ((@request.body.permissions.dashboard != true && (@request.body.permissions !~ '"dashboard"' || (@request.body.permissions ~ '"dashboard":false' && @request.body.permissions !~ '%"dashboard"%"dashboard"%'))) || permissions.dashboard = true) && ((@request.body.permissions.unitarii != true && (@request.body.permissions !~ '"unitarii"' || (@request.body.permissions ~ '"unitarii":false' && @request.body.permissions !~ '%"unitarii"%"unitarii"%'))) || permissions.unitarii = true) && ((@request.body.permissions.patienten != true && (@request.body.permissions !~ '"patienten"' || (@request.body.permissions ~ '"patienten":false' && @request.body.permissions !~ '%"patienten"%"patienten"%'))) || permissions.patienten = true) && ((@request.body.permissions.dokumente != true && (@request.body.permissions !~ '"dokumente"' || (@request.body.permissions ~ '"dokumente":false' && @request.body.permissions !~ '%"dokumente"%"dokumente"%'))) || permissions.dokumente = true) && ((@request.body.permissions.einsaetze != true && (@request.body.permissions !~ '"einsaetze"' || (@request.body.permissions ~ '"einsaetze":false' && @request.body.permissions !~ '%"einsaetze"%"einsaetze"%'))) || permissions.einsaetze = true) && ((@request.body.permissions.eks != true && (@request.body.permissions !~ '"eks"' || (@request.body.permissions ~ '"eks":false' && @request.body.permissions !~ '%"eks"%"eks"%'))) || permissions.eks = true) && ((@request.body.permissions.lager != true && (@request.body.permissions !~ '"lager"' || (@request.body.permissions ~ '"lager":false' && @request.body.permissions !~ '%"lager"%"lager"%'))) || permissions.lager = true) && ((@request.body.permissions.lager_verwalten != true && (@request.body.permissions !~ '"lager_verwalten"' || (@request.body.permissions ~ '"lager_verwalten":false' && @request.body.permissions !~ '%"lager_verwalten"%"lager_verwalten"%'))) || permissions.lager_verwalten = true) && ((@request.body.permissions.produktausgabe != true && (@request.body.permissions !~ '"produktausgabe"' || (@request.body.permissions ~ '"produktausgabe":false' && @request.body.permissions !~ '%"produktausgabe"%"produktausgabe"%'))) || permissions.produktausgabe = true) && ((@request.body.permissions.dateien != true && (@request.body.permissions !~ '"dateien"' || (@request.body.permissions ~ '"dateien":false' && @request.body.permissions !~ '%"dateien"%"dateien"%'))) || permissions.dateien = true) && ((@request.body.permissions.ausbildungen_manage != true && (@request.body.permissions !~ '"ausbildungen_manage"' || (@request.body.permissions ~ '"ausbildungen_manage":false' && @request.body.permissions !~ '%"ausbildungen_manage"%"ausbildungen_manage"%'))) || permissions.ausbildungen_manage = true) && ((@request.body.permissions.mpg_verwalten != true && (@request.body.permissions !~ '"mpg_verwalten"' || (@request.body.permissions ~ '"mpg_verwalten":false' && @request.body.permissions !~ '%"mpg_verwalten"%"mpg_verwalten"%'))) || permissions.mpg_verwalten = true) && ((@request.body.permissions.hygiene_verwalten != true && (@request.body.permissions !~ '"hygiene_verwalten"' || (@request.body.permissions ~ '"hygiene_verwalten":false' && @request.body.permissions !~ '%"hygiene_verwalten"%"hygiene_verwalten"%'))) || permissions.hygiene_verwalten = true) && ((@request.body.permissions.fahrzeuge_verwalten != true && (@request.body.permissions !~ '"fahrzeuge_verwalten"' || (@request.body.permissions ~ '"fahrzeuge_verwalten":false' && @request.body.permissions !~ '%"fahrzeuge_verwalten"%"fahrzeuge_verwalten"%'))) || permissions.fahrzeuge_verwalten = true)))) || (id = @request.auth.id && permissions_migrated != true && @request.body.permissions_migrated = true && @request.body.temp_permissions:isset = false && @request.body.role:isset = false && @request.body.supervisor:isset = false && @request.body.organization_id:isset = false && @request.body.disabled:isset = false && @request.body.expires_at:isset = false && @request.body.zusatzrollen:isset = false))
```

## MPG: API-Regeln

Seit MPG-Paket 3 gilt im MPG dasselbe wie im Lager: Nur das Gefährliche braucht
ein eigenes Recht. **Jede Person mit Zugang zum MPG** (Recht „MPG & Einstellungen“,
`permissions.dashboard`) darf prüfen, Mängel melden, Geräte sperren, geringe und
mittlere Mängel beheben, Vermerke ins Gerätebuch schreiben und alles lesen.
**MPG verwalten** braucht es für alles, was ein Gerät freigibt oder den Bestand
ändert: Geräte anlegen, ändern, außer Betrieb nehmen oder löschen, Prüfvorlagen,
Freigeben — auch das Beheben eines Defekts „hoch“ oder „kritisch“, denn es hebt
die Sperre auf — und Meldungen von außen bestätigen oder ablehnen.

„MPG verwalten“ haben automatisch die Rollen `admin` und `mpg`
(MPG-Beauftragte) sowie Supervisor; sonst das Häkchen `permissions.mpg_verwalten`
(Benutzerverwaltung → Rechte → „MPG verwalten“), auch befristet. Die App blendet
nur aus (`src/lib/mpg/rechte.ts`) — durchgesetzt wird es hier.

Nachweise bleiben: Prüfprotokolle und Einträge im Gerätebuch werden nie geändert
oder gelöscht (eine Korrektur ist ein Vermerk dazu), Defekte werden geschlossen
statt gelöscht, und ein Gerät mit Prüfungen, Defekten, bestätigten Meldungen oder
Einträgen im Gerätebuch wird außer Betrieb genommen statt gelöscht.

Gesperrte (`disabled`) und abgelaufene Konten (`expires_at`) dürfen im MPG
nichts mehr — auch nicht mit einem noch gültigen Token — und, mit den neuen
`users`-Regeln, sich weder anmelden noch sich selbst oder andere Konten ändern.

Geprüft gegen **PocketBase 0.28.4 und 0.40.5**, mit zwei Organisationen und
Admin, MPG-Beauftragtem, Helfer, Helfer mit Häkchen, befristetem Recht (gültig,
abgelaufen, altes Datumsformat), gesperrtem und abgelaufenem Konto, Lagerwart,
Teilnehmer ohne MPG, Supervisor, Ausbilder und einem Admin der anderen
Organisation — einzeln und als Sammelbuchung (Batch) so, wie die App schreibt,
dazu Trickanfragen (Text statt Ja/Nein, Formular statt JSON, Herabstufen und
Schließen in einem Zug, Prüfstand ohne Protokoll, vorab belegte Kennungen,
gefälschte Namen, Zurücksetzen auf eine ältere Prüfung, Protokolle in der
Zukunft, vor- und nachgehende Geräte-Uhren, Wiederöffnen und Umhängen von
Defekten, Ablehnen nach teilweisem Bestätigen, gesperrte Admins mit altem Token,
Leeren, Import und Umbenennen von Sammlungen): 275 Prüfungen je Version, alle
bestanden. Gegenprobe mit offenen Regeln und ohne Hook: 174 schlagen an.

### Vorher

**Mit dem Skript (seit 27.11.2026):** Die Schritte 1 bis 3 und 8 erledigt
`scripts/mpg-einrichten.py`: Es legt fehlende Sammlungen (`mpg_ereignisse`) und
Felder an (auch `interval_days` für „alle N Tage“, die Auswahl `days` an
`interval` und `geloescht`), prüft die Felder von `users` und die Batch-API und
setzt die Regeln unten wörtlich, mit Sicherung und `zurueck`. Regeln setzt es nur,
wenn der Hook in Fassung 3 läuft (`GET /api/responda/mpg/fassung`); `interval_days`,
`geloescht` und `days` legt es erst dann an (der Hook verlangt dafür „MPG verwalten“):
```
cd /opt/responda-quelle && git pull
cp pb_hooks/mpg.pb.js pb_hooks/push-fristen.js pb_hooks/push-versand.js /opt/pb_hooks/ && systemctl restart pocketbase
python3 scripts/mpg-einrichten.py            # zeigt, was es täte (legt Sammlungen und Felder schon an)
python3 scripts/mpg-einrichten.py anwenden   # dazu Sicherung, dann die Regeln
```
Die Schritte unten bleiben als Beschreibung, was das Skript tut, und für den Fall,
dass jemand von Hand einrichtet.

Die App läuft auch ohne diese Schritte weiter; sie erkennt selbst, was schon da
ist. Bis dahin schreibt sie ohne Gerätebuch, und „Außer Betrieb nehmen“ zeigt
einen Hinweis statt still nichts zu speichern.

1. Collection **`mpg_ereignisse`** anlegen (*New collection → Base*). Felder,
   keines Pflicht:
   - `organization_id`, `device_id`, `device_name`, `art`, `text`, `bezug`,
     `user_name`, `user_id` — *Plain text*
   - `aenderungen` und `angaben` — *JSON* (`angaben`: die Angaben einer STK oder
     MTK — `art`, `datum`, `ergebnis`, `pruefer`, `firma`, `protokoll`,
     `plakette`, `ausserplanmaessig`, `maengel`, `naechste`, `nachgetragen`)
   - `created` und `updated` (*Autodate*) legt PocketBase schon an — stehen lassen.

   `user_id` setzt der Hook aus der Anmeldung (Text statt Relation: Wird ein
   Konto gelöscht, würde PocketBase sonst still Einträge ändern). Die ID vergibt
   die App (15 Zeichen `a–z0–9`), so kommt nichts doppelt an. Die Regeln noch
   **nicht** eintragen.
2. An **`mpg_devices`** diese Felder anlegen, nicht Pflicht:
   `ausser_betrieb` (*Date*), `ausser_betrieb_grund` (*Plain text*),
   `verbleib` (*Plain text*), `inbetriebnahme` (*Date*, für die erste STK und MTK),
   `interval_days` (*Number*, ganze Zahl, 0 bis 365: Abstand bei „alle N Tage“) und
   `geloescht` (*Date*: gelöscht nach der Außerbetriebnahme, setzt der Hook). Ist
   `interval` eine Auswahl, kommt der Wert `days` dazu (Owner, 27.11.2026).

   Empfohlen, ebenfalls *Plain text*, nicht Pflicht: `user_id` an
   `mpg_inspections`, `reported_by_id` und `resolved_by_id` an `mpg_defects`.
   Der Hook trägt dort die Kennung der angemeldeten Person ein — der Name allein
   ließe sich durch Umbenennen des eigenen Kontos verstellen.
3. **Felder prüfen**, auf die sich die Regeln beziehen:
   - `users`: `disabled` (*Bool*) und `expires_at` (*Date*), beide nicht Pflicht.
     **Vor den Regeln anlegen.** Die Authentication rule lehnt PocketBase ohne
     sie ab („invalid left operand "disabled" - unknown field“); Regeln, die nur
     `@request.auth.disabled` prüfen, speichert es dagegen — Sperre und Ablauf
     greifen dann still nicht. Ohne die Felder verwirft PocketBase außerdem,
     was die App dort schreibt: „Gesperrt“ wirkt nicht, und temporäre Zugänge
     laufen nie ab. Ist `expires_at` *Plain text*, gilt ein Ablauf erst ab dem
     folgenden Tag (UTC); auf die Sekunde nur als *Date*.
     **Nicht *Autodate*:** Ein Autodate-Feld trägt beim Anlegen (und je nach
     Einstellung bei jedem Ändern) die aktuelle Uhrzeit ein. Jede neue Person ist
     dann sofort abgelaufen und kann sich nicht anmelden (geprüft mit 0.28.4 und
     0.40.5; die App meldet es beim Speichern). Abhilfe: unter users → Fields das
     Feld `expires_at` löschen und **im selben Schritt** ein Feld `expires_at` vom
     Typ *Date* anlegen, dann speichern. Die Regeln bleiben gültig, die falschen
     Werte sind danach leer. Temporäre Zugänge bekommen ihr Ablaufdatum neu.
   - `severity` an `mpg_defects`, `reporter_user_id` an
     `mpg_defect_reports` — fehlt eines, lehnt PocketBase das Speichern der
     Regel ab.
   - `mpg_devices` darf nur diese Felder haben (dazu `id`, `created`,
     `updated`): `name`, `type`, `serial_number`, `location`, `interval`, `interval_days`, `last_inspection`, `last_inspection_passed`, `next_inspection_due`, `operational`, `has_stk`, `last_stk`, `stk_interval_months`, `has_mtk`, `last_mtk`, `mtk_interval_months`, `ausser_betrieb`, `ausser_betrieb_grund`, `verbleib`, `inbetriebnahme`, `geloescht`, `organization_id`. Jedes weitere könnte jeder mit MPG-Zugang
     ändern — dann in die Update-Regel ² nach demselben Muster
     (`@request.body.<feld>:isset = false`) aufnehmen, bevor sie gespeichert wird.
4. `pb_hooks/mpg.pb.js` nach **`/opt/pb_hooks`** kopieren und PocketBase neu
   starten (siehe unten).
5. **Batch API** einschalten, falls aus (*Einstellungen → Application → Batch
   API*, siehe „Lager: Buchungen“).
6. **`users`-Regeln ersetzen** (Abschnitt „users: Rechte vergeben nur
   Verantwortliche“): Update, Create, Manage, Delete und die Authentication rule.
   Neu: Nur aktive Konten ändern Konten, gesperrte und abgelaufene melden sich
   nicht an, und Ausbilder vergeben weder „MPG verwalten“ noch „MPG &
   Einstellungen“.
7. **„MPG verwalten“ vergeben:** Wer außer Admin und MPG-Beauftragten Geräte
   freigibt, Defekte „hoch“/„kritisch“ schließt oder Meldungen bearbeitet
   (Gerätewart, Wachleitung), bekommt in der Benutzerverwaltung das Häkchen
   „MPG verwalten“ — sonst kann nach Schritt 8 niemand sonst ein gesperrtes
   Gerät freigeben. Vorher vergeben schadet nicht.
8. Erst jetzt die Regeln unten eintragen — zuerst die von `mpg_ereignisse`
   (alle fünf auf einmal), dann die übrigen.

Optional, für schnelle Gerätebücher und Logbuch: Indizes auf `mpg_ereignisse`
über `organization_id, created` und `device_id, created`.

### Bausteine

Recht **MPG** (Zugang zum Modul):
```
(@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

Recht **MPG verwalten** (Regeln verlangen es immer zusätzlich zu „MPG“):
```
(@request.auth.permissions.mpg_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.mpg_verwalten.until ~ " " && @request.auth.temp_permissions.mpg_verwalten.until > @now))
```

Daraus die vier Regeln, die sich unten wiederholen:

**R — Lesen** (Organisation + MPG)
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**A — Anlegen** (nur in der eigenen Organisation)
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**AV — Anlegen mit „MPG verwalten“**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.auth.permissions.mpg_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.mpg_verwalten.until ~ " " && @request.auth.temp_permissions.mpg_verwalten.until > @now))
```

**V — Ändern oder löschen mit „MPG verwalten“** (nicht in eine andere Organisation verschieben)
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.auth.permissions.mpg_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.mpg_verwalten.until ~ " " && @request.auth.temp_permissions.mpg_verwalten.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)
```

Jede Regel mit Anmeldung beginnt mit **aktivem Konto** — nicht gesperrt, nicht abgelaufen:
```
@request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now)
```
Die App meldet solche Konten zwar ab; ein noch gültiger Token käme ohne diese Bedingung
aber weiter durch. Die Lager-Regeln haben dieselbe Lücke — dort beim nächsten
Lager-Paket nachziehen.

Befristete Rechte zählen mit, auf die Sekunde (siehe „Befristete Rechte in Regeln“).

### Übersicht

| Collection | List/View | Create | Update | Delete |
|---|---|---|---|---|
| `mpg_devices` | öffentlich (vorerst) ¹ | AV | Gerät ² | V |
| `mpg_inspections` | R | A | gesperrt | gesperrt |
| `mpg_defects` | R | A | Defekt ³ | gesperrt |
| `mpg_defect_reports` | Meldungen ⁴ | öffentlich ⁵ | V | gesperrt |
| `mpg_checklists` | R | AV | V | V |
| `mpg_ereignisse` | R | Gerätebuch ⁶ | gesperrt | gesperrt |

**Gesperrt** heißt: Schloss stehen lassen (null), nicht leeren Text eintragen —
leer heißt „öffentlich“.

**¹ Geräte — List/View.** Das öffentliche Meldeformular
(`src/pages/public/OrgDefektmeldung.tsx`) holt seine Geräteliste seit 23.11.2026
über die Route `GET /api/responda/formular/{code}/geraete` (`pb_hooks/formular.pb.js`):
nur Kennung, Name, Typ und Standort, ohne außer Betrieb genommene, nur bei
eingeschaltetem Formular (nicht öffentlich: nur für Mitglieder). Die Route hängt
nicht an dieser Regel. Direkt gelesen war die Liste ohne Anmeldung je nach Regel
leer („Keine Geräte gefunden“, Owner 23.11.2026). Kennt der Server die Route nicht
(404), liest die App wie bisher direkt. Liegt `formular.pb.js` mit der Route in
`/opt/pb_hooks`, List und View von `mpg_devices` auf **R** setzen; bis dahin
öffentlich (leer, Schloss offen).

**² Geräte — Update.** Mit „MPG verwalten“ alles. Ohne nur der Prüfstand
(`last_inspection`, `last_inspection_passed`, `next_inspection_due`) und
Sperren (`operational` auf `false`) — keine Stammdaten, keine Freigabe, keine
Außerbetriebnahme. „Zuletzt geprüft“ und „bestanden“ prüft zusätzlich der Hook:
Sie müssen zu einem gespeicherten Prüfprotokoll desselben Geräts passen
(Zeitpunkt und Ergebnis). `next_inspection_due` prüft er nicht — die App
berechnet die Fälligkeit selbst aus dem Prüfstand und liest das Feld nicht.
Seit 27.11.2026 zählen auch `interval_days` (alle N Tage) und `geloescht` (Löschen
nach der Außerbetriebnahme) zu den Stammdaten; die Fassung davor ohne die beiden
ersetzt `scripts/mpg-einrichten.py`.
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && ((@request.auth.permissions.mpg_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.mpg_verwalten.until ~ " " && @request.auth.temp_permissions.mpg_verwalten.until > @now)) || (@request.body.name:isset = false && @request.body.type:isset = false && @request.body.serial_number:isset = false && @request.body.location:isset = false && @request.body.interval:isset = false && @request.body.interval_days:isset = false && @request.body.has_stk:isset = false && @request.body.last_stk:isset = false && @request.body.stk_interval_months:isset = false && @request.body.has_mtk:isset = false && @request.body.last_mtk:isset = false && @request.body.mtk_interval_months:isset = false && @request.body.ausser_betrieb:isset = false && @request.body.ausser_betrieb_grund:isset = false && @request.body.verbleib:isset = false && @request.body.inbetriebnahme:isset = false && @request.body.geloescht:isset = false && @request.body.organization_id:isset = false && (@request.body.operational:isset = false || @request.body.operational = false)))
```

**³ Defekte — Update.** Geringe und mittlere Mängel schließt jeder; einen Defekt
„hoch“ oder „kritisch“ nur „MPG verwalten“. Ohne das Recht lassen sich Schwere,
Gerät, Beschreibung und Melder nicht ändern (sonst ließe sich ein sperrender
Defekt erst herabstufen und dann schließen). PocketBase prüft `severity` am
gespeicherten Stand.
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && ((@request.auth.permissions.mpg_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.mpg_verwalten.until ~ " " && @request.auth.temp_permissions.mpg_verwalten.until > @now)) || (severity != "high" && severity != "critical" && @request.body.severity:isset = false && @request.body.device_id:isset = false && @request.body.description:isset = false && @request.body.reported_by:isset = false && @request.body.device_name:isset = false))
```

**⁴ Meldungen von außen — List/View.** Die Organisation mit MPG-Zugang — und wer
selbst gemeldet hat (Unitas zeigt „Meine Meldungen“), auch ohne MPG.
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && organization_id = @request.auth.organization_id && ((@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) || reporter_user_id = @request.auth.id)
```

**⁵ Meldungen von außen — Create.** Das Meldeformular legt ohne Anmeldung an
(vorerst — MPG-Paket 4), aber nur als offene Meldung einer Organisation:
```
@request.body.organization_id != "" && @request.body.status = "pending"
```
Delete bleibt gesperrt; Spam löscht der Superuser in der Admin-Oberfläche.

**⁶ Gerätebuch — Create.** Sperren mit Grund und Vermerke schreibt jeder mit
MPG-Zugang; alle anderen Einträge (freigegeben, angelegt, geändert, außer Betrieb,
wieder in Betrieb, gelöscht, STK, MTK) nur „MPG verwalten“. Das Datum der
letzten STK oder MTK am Gerät (`last_stk`, `last_mtk`) und die Inbetriebnahme
sind Stammdaten (Regel ²) — eine Kontrolle eintragen heißt also: Eintrag mit den
Angaben im Gerätebuch, dann das Datum am Gerät, beides mit „MPG verwalten“.
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && ((@request.auth.permissions.mpg_verwalten = true || @request.auth.role = "admin" || @request.auth.role = "mpg" || @request.auth.supervisor = true || (@request.auth.temp_permissions.mpg_verwalten.until ~ " " && @request.auth.temp_permissions.mpg_verwalten.until > @now)) || @request.body.art = "gesperrt" || @request.body.art = "vermerk")
```

### Hook `pb_hooks/mpg.pb.js`

Die zweite Ebene, falls eine Regel versehentlich geöffnet wird. Unveränderlichkeit
und Löschschutz gelten **auch für Superuser**, also auch in der Admin-Oberfläche
und im Batch; Prüfstand, Namen und Status (die Punkte ab „Der Prüfstand“) darf der
Superuser korrigieren:

- `mpg_ereignisse` und `mpg_inspections`: Ändern und Löschen abgelehnt
  („Das Gerätebuch ist unveränderlich — eine Korrektur bitte als Vermerk
  eintragen.“, „Prüfprotokolle sind unveränderlich …“).
- `mpg_defects`: Löschen abgelehnt („Defekte bleiben als Nachweis erhalten …“).
- Auch „Truncate“ (Sammlung leeren), das Löschen und Umbenennen der Sammlungen
  `mpg_ereignisse`, `mpg_inspections`, `mpg_defects` und `mpg_devices` sowie
  ein Import mit „fehlende löschen“, der eine davon entfernen würde, sind
  gesperrt. **Nicht abgedeckt:** Felder einer dieser Sammlungen in der
  Admin-Oberfläche entfernen — dabei gehen deren Werte verloren. Das bitte
  unterlassen.
- `mpg_devices`, Löschen nach der Außerbetriebnahme (Owner, 27.11.2026): `geloescht`
  lässt sich nur bei einem außer Betrieb genommenen Gerät und nur mit „MPG
  verwalten“ setzen (auch der Abstand `interval_days`), den Zeitpunkt setzt der
  Server; beim Anlegen ist es abgelehnt. Danach bleibt das Gerät, wie es ist (Ändern
  abgelehnt: „Das Gerät ist gelöscht …“), bis es wiederhergestellt wird (`geloescht`
  leeren, sonst nichts). Die App zeigt es nur noch unter „Gelöscht“.
- **Aufbewahrung** (Cron `mpg_aufbewahrung`, nachts 03:23): Ein gelöschtes Gerät wird
  mit allen Einträgen im Gerätebuch, Prüfungen, Defekten und Meldungen endgültig
  gelöscht, wenn fünf Jahre vorbei sind (Medizinproduktebuch), gerechnet ab dem
  spätesten von Datum der Außerbetriebnahme, Zeitpunkt des Löschens (Serverzeit) und
  neuestem Eintrag im Gerätebuch. Ein rückdatiertes Datum löscht so nie früher
  (Durchsicht 28.11.2026: per API zurückdatiert und gelöscht, wären die Nachweise sonst
  in der nächsten Nacht weg gewesen). In der Transaktion liest der Lauf alles noch
  einmal (ein eben wiederhergestelltes Gerät bleibt). Nur dieser Lauf darf Nachweise
  löschen (Merker je Datensatz während des Löschens); er schreibt je Gerät eine Zeile
  ins Log (Kennungen und Zahlen).
- `mpg_devices`: Löschen nur ohne Prüfungen, Defekte, bestätigte Meldungen und
  ohne Einträge im Gerätebuch derselben Organisation (außer „angelegt“,
  „geändert“, „gelöscht“) — ein versehentlich angelegtes Gerät darf wieder weg,
  auch wenn jemand ohne Anmeldung eine offene Meldung dazu abgeschickt hat. Gilt
  auch beim Leeren der Sammlung.
- Der Prüfstand eines Geräts (zuletzt geprüft und bestanden) lässt sich nur
  passend zu einem gespeicherten Prüfprotokoll desselben Geräts und derselben
  Organisation setzen. Ein neues Gerät hat noch keinen Prüfstand. Kommt eine
  Prüfung mit älterem Zeitpunkt an als der gespeicherte Stand (andere Geräte-Uhr,
  später gesendet), gehen Protokoll, Defekt und Sperre trotzdem durch, und der
  neuere Stand bleibt stehen — ein durchgefallenes Gerät lässt sich also nicht
  auf eine ältere, bestandene Prüfung zurücksetzen. Zwei Ausnahmen, beide zur
  sicheren Seite: **„nicht bestanden“ setzt sich gegen ein gespeichertes
  „bestanden“ immer durch** (dann wird das Gerät einmal mehr geprüft, statt nach
  einer Reparatur ohne bestandene Prüfung als einsatzbereit zu gelten), und ein
  gespeicherter Stand nach der Serverzeit (Uhr ging vor) zählt nicht als neuer.
  Prüfprotokolle mit einem Datum mehr als eine Stunde in der Zukunft werden
  abgelehnt (Spielraum für eine falsch gehende Geräte-Uhr).
- Nach einer nicht bestandenen STK oder MTK bleibt das Gerät gesperrt, bis eine
  bestandene im Gerätebuch steht: Freigeben und ein späteres Datum der letzten
  Kontrolle am Gerät werden bis dahin abgelehnt — auch, wenn das Häkchen „STK
  erforderlich“ dazwischen ab- und wieder angeschaltet wird (wieder an: gesperrt).
  Die neueste Kontrolle zählt nach ihrem Tag (`angaben.datum`, als JJJJ-MM-TT),
  bei gleichem Tag nach der Eintragszeit; fehlt der Eintrag, zählt ihr Defekt
  („STK nicht bestanden: …“). Es zählen nur Einträge und Defekte der Organisation
  des Geräts; eine nachgetragene ältere Kontrolle zählt nicht, wenn am Gerät schon
  eine neuere bestandene steht.
- Einträge im Gerätebuch gehören zur Organisation ihres Geräts — zu einem Gerät
  einer anderen Organisation wird nichts eingetragen.
- STK, MTK und Inbetriebnahme: kein Datum in der Zukunft (ein Tag Spielraum) —
  ein Tippfehler im Jahr gäbe sonst ein überfälliges Gerät für Jahre frei. Beim
  Ändern zählt nur ein geänderter Wert. Ebenso der Tag einer eingetragenen STK
  oder MTK im Gerätebuch.
- Namen setzt der Server aus der Anmeldung: Prüfer im Protokoll, Name und
  `user_id` im Gerätebuch, Melder und „behoben von“ am Defekt — samt Kennung,
  wenn die empfohlenen Felder angelegt sind. Ein mitgeschickter Wert wird
  überschrieben, auch in Sammelbuchungen. Beim Bestätigen einer Meldung steht als
  Melder der Name aus der Meldung; die Kennung (`reported_by_id`) nur, wenn der
  Server den Melder bestätigt hat (`reporter_status = "bestaetigt"`: Passwort,
  Anmeldung oder nachgereichte Unterschrift, siehe „Öffentliche Formulare:
  Absender“), sonst bleibt sie leer. `reporter_status` setzt nur der Server; ein
  Update über die API stellt es zurück.
- Defekte: immer offen angelegt; „behoben“ ist endgültig. Gerät, Melder und
  Organisation bleiben, wie angelegt — ein Defekt lässt sich nicht auf ein
  anderes Gerät umhängen. Nach dem Beheben bleiben auch Beschreibung, Schwere,
  Gerätename, „behoben von“ und die Notiz dazu, wie sie sind.
- Meldungen von außen: Eine bestätigte oder abgelehnte Meldung bleibt, wie sie
  ist — auch der Ablehnungsgrund; Gerät, Melder, Beschreibung und Schwere
  bleiben immer, wie gemeldet. Ablehnen geht nicht mehr, sobald aus der Meldung
  ein Defekt oder Eintrag entstanden ist (eine teilweise gespeicherte
  Bestätigung von einem anderen Gerät) — dann wird sie bestätigt.
- Defekt und Eintrag mit der Kennung einer Meldung von außen (so entsteht aus
  einer Meldung genau ein Defekt) legt nur an, wer die Meldung bearbeiten darf —
  sonst ließe sich das Bestätigen durch eine vorab belegte Kennung blockieren.
  Umgekehrt darf eine Meldung von außen keine Kennung tragen, die schon ein
  Defekt oder Eintrag hat.

Datei nach **`/opt/pb_hooks/mpg.pb.js`** kopieren und PocketBase neu starten.
Muss ein Nachweis ausnahmsweise wirklich weg (etwa Datenschutz): Datei
vorübergehend entfernen, neu starten, löschen, Datei zurück, neu starten — und
den Vorgang festhalten. Die Aufbewahrung nach einer Außerbetriebnahme zeigt die
App am Gerät (5 Jahre nach dem Datum der Außerbetriebnahme).

### users: nur aktive Konten, „MPG verwalten“ vergeben nur Verantwortliche

Ausbildungs-Verwalter dürfen `mpg_verwalten` nicht vergeben — und auch
`dashboard` („MPG & Einstellungen“) nicht mehr, denn das öffnet jetzt das Prüfen
und Sperren von Medizinprodukten. Und alle `users`-Regeln gelten nur noch für
aktive Konten: Ohne das könnte ein gesperrter Admin mit seinem alten Token sich
selbst entsperren oder das Passwort eines anderen Kontos setzen und sich damit
anmelden. Gesperrte und abgelaufene Konten melden sich gar nicht mehr an
(Authentication rule). Die Regeln im Abschnitt „users: Rechte vergeben nur
Verantwortliche“ enthalten das seit Paket 3 — wer sie vorher eingetragen hat,
ersetzt Update, Create, Manage und Delete durch die dortige Fassung und trägt die
Authentication rule ein. Steht als Update-Regel die Übergangsregel, sie durch
die neue Übergangsregel ersetzen.

### users: Benutzerverwaltung auch befristet

Die App öffnet die Benutzerverwaltung auch mit einem **befristeten** Recht
„Benutzerverwaltung“ (`temp_permissions.unitarii`) — die Regeln kannten bisher
nur das dauerhafte. Wer es nur befristet hatte, sah die Seite, aber Anlegen,
Ändern und Löschen scheiterten mit „Failed to create record.“ ohne Grund. Die
Fassungen von Update, Create, Manage und Delete (und der Übergangsregel) im
Abschnitt „users: Rechte vergeben nur Verantwortliche“ prüfen das befristete
Recht jetzt mit — genauso wie die MPG-Regeln. Wer die Regeln schon eingetragen
hat, ersetzt diese vier (bzw. fünf) durch die dortige Fassung.

Geprüft gegen PocketBase 0.28.4 und 0.40.5: Admin, Verwalter, befristeter und
abgelaufener Verwalter, Helfer, befristeter Verwalter einer anderen
Organisation, Supervisor — dazu kein Supervisor-Recht, keine fremde
Organisation, kein fremdes Passwort; die 275 Prüfungen von MPG-Paket 3 bestehen
weiter.

### users: Supervisor nur in PocketBase

Supervisor ist der Betreiber von Responda. Das Recht vergibt niemand über die App
oder die Schnittstelle, auch kein Supervisor: Update und Create im Abschnitt
„users: Rechte vergeben nur Verantwortliche“ (und die Übergangsregel) lehnen
jede Anfrage ab, die `supervisor` mitschickt, außer `supervisor = false` beim
Anlegen. Gesetzt oder entzogen wird es nur in der PocketBase-Oberfläche
(Superuser, für den die Regeln nicht gelten). Alles andere darf ein Supervisor
weiter, auch fremde Passwörter (Manage). Die Benutzerverwaltung zeigt keinen
Schalter mehr dafür. Geprüft gegen 0.28.4 und 0.40.5.

### users: Mehrere Rollen je Person

Was jemand darf, kommt aus seinen Rollen; hat jemand mehrere, zählen sie
zusammen (`src/lib/rollen.ts`, `rechteAusRollen`). Die erste Rolle steht wie
bisher in `users.role` und zählt in den Regeln (etwa `role = "admin"`), die
weiteren stehen im neuen Feld **`users.zusatzrollen`** (Typ *JSON*, nicht Pflicht,
z. B. `["ausbildung", "eigen_k3m9x2qa"]`). Die App schreibt das Ergebnis wie bisher
als Kopie nach `users.permissions`; die Regeln prüfen weiter nur diese Kopie.

**Einrichten, in dieser Reihenfolge:**
1. **Zuerst die Regeln:** Update, Create und (falls eingetragen) die
   Übergangsregel durch die Fassung im Abschnitt „users: Rechte vergeben nur
   Verantwortliche“ ersetzen. Neu ist dort `@request.body.zusatzrollen:isset =
   false` im eigenen Zweig und im Zweig der Ausbildungs-Verwalter (sonst könnte
   sich jemand selbst eine Rolle eintragen, und der nächste Abgleich gäbe ihm die
   Rechte), dazu die Supervisor-Sperre (siehe „Supervisor nur in PocketBase“).
   Die Regeln lassen sich schon vor dem Feld speichern.
2. **Dann das Feld:** `users` → Fields → neues Feld `zusatzrollen`, Typ **JSON**,
   nicht Pflicht.

Leitung und Teilnehmende als weitere Rolle wertet die App nie aus: Steht so etwas
in `zusatzrollen`, wurde es eingeschleust.

Ohne das Feld verwirft PocketBase die weiteren Rollen still; die App meldet das
beim Speichern. Zum Zählen nach einer Rolle braucht der Filter Anführungszeichen
um die ID (`zusatzrollen ~ '"fuehrung"'`), sonst zählt `eigen_x` auch `eigen_xy`.
Geprüft gegen 0.28.4 und 0.40.5 (110 Prüfungen, Gegenprobe mit Batch, multipart,
anderen Schreibweisen): Niemand gibt sich selbst Rollen, Ausbildungs-Verwalter
vergeben keine, Admin, Verwalter (auch befristet) und Supervisor schon.

**Leitung und Teilnehmende sind fest.** Die Leitung (`admin`) hat immer alle
Rechte samt Benutzerverwaltung, eine Organisation kann ihr nichts wegnehmen.
Teilnehmende bekommen Unitas über die Ausbildungen. Beide stehen allein.

### users: Passwörter legt jeder selbst fest

In der Benutzerverwaltung setzt niemand mehr das Passwort einer anderen Person.
Die Person legt es selbst fest: über die Willkommens-E-Mail oder den
„Passwort-Link“, beides geht an ihre eigene Adresse. Die App schickt kein
Passwort mehr mit (Benutzerverwaltung, Einstellungen → Benutzer). Damit das
auch über die Schnittstelle gilt, steht in der **Manage**-Regel im Abschnitt
„users: Rechte vergeben nur Verantwortliche“ für Admins und Verwalter
`@request.body.password:isset = false`. Wer die Regel schon eingetragen hat,
ersetzt sie durch die dortige Fassung.

Was bleibt:
- Der **Supervisor** setzt weiter jedes Passwort (Supervisor-Seite).
- Jeder ändert sein **eigenes** Passwort mit dem alten (Einstellungen).
- **Temporäre Zugänge** bekommen ihr Passwort beim Anlegen (Create-Regel,
  unverändert) — es gibt keine Adresse, an die ein Link gehen könnte.
- Fehlt die Bedingung, weist PocketBase ein fremdes Passwort nicht ab; die App
  schickt nur keins mehr.

Geprüft gegen PocketBase 0.28.4 und 0.40.5: Admin, Verwalter und befristeter
Verwalter setzen kein fremdes Passwort mehr (400 `oldPassword`), auch nicht per
Batch, multipart oder mit leerem Passwort; auch nicht bei Teilnehmern über den
Zweig der Ausbildungs-Verwalter. Weiter möglich: Namen und Rechte ändern, eine
E-Mail nachtragen, Personen ohne E-Mail anlegen, temporäre Zugänge, eigenes
Passwort mit dem alten, Supervisor.

**Personen ohne E-Mail.** Die Benutzerverwaltung legt sie mit einer erzeugten
Adresse `ohne-email-<12 Zeichen>@kein-email.intern` an (wie Teilnehmer der
Ausbildungen, Endung `@kein-email.intern`), mit einem Zufallspasswort, das niemand
kennt. Sie können sich nicht anmelden. Die Adresse erscheint nirgends in der App.
Trägt ein Admin später eine E-Mail nach, schickt die App die Willkommens-E-Mail
(`/willkommen/senden`); beim Anlegen schickt der Server sie bei Platzhaltern nicht.

**Bewusst offen gelassen:** Admins und Verwalter dürfen die E-Mail einer
anderen Person weiter ändern (etwa einen Tippfehler korrigieren). Ändert jemand sie auf eine eigene Adresse, schickt sich
den Passwort-Link und stellt die Adresse zurück, hat er doch ein fremdes
Passwort gesetzt. Das ging schon vorher. Schließen lässt es sich mit einer
weiteren Bedingung am Admin-Zweig der Manage-Regel:
`&& (@request.body.email:isset = false || @request.body.email = email || email ~ "%@kein-email.intern")`.
Folge: Eine echte Adresse (auch einen Tippfehler darin) ändert dann nur noch der
Supervisor; Nachtragen bei Personen ohne E-Mail geht weiter. Die App meldet die
Ablehnung verständlich. Geprüft gegen beide Versionen; Stand Oktober 2026 nicht
eingetragen (Entscheidung des Betreibers).

### users: Benutzername

Jede Person kann einen Benutzernamen festlegen und sich damit statt mit der E-Mail-Adresse anmelden
(Owner, 21.11.2026). In der App: Hub → Profil → Benutzername (`/hub?seite=benutzername`,
`src/pages/hub/BenutzernameSeite.tsx`, Prüfen in `src/lib/benutzername.ts`); die Anmeldung schickt einen
Benutzernamen klein (`anmeldeKennung`).

Auf dem Server (einmal, zweimal schadet nicht):
```bash
cd /opt/responda-quelle && git pull && python3 scripts/benutzername-einrichten.py
```
Das Skript legt an, was fehlt, und ändert sonst nichts:
- Feld `username` an `users` (Plain text, nicht Pflicht, höchstens 32 Zeichen, Muster `^[a-z0-9_.-]{3,32}$`).
  Gibt es das Feld schon (Server aus PocketBase 0.22: Pflicht, Namen wie `users482913`), bleibt es, wie es ist;
  die App zeigt solche Namen als „vom System vergeben“.
- eindeutiger Index `CREATE UNIQUE INDEX idx_users_username ON users (username) WHERE username != ''`
  (fehlt nur, wenn noch keiner auf `username` liegt; auch `COLLATE NOCASE` zählt).
- `username` als Anmeldefeld (`passwordAuth.identityFields`: `email`, `username`).

Die Update-Regel oben („users: Rechte vergeben nur Verantwortliche“) lässt `username` am eigenen Konto
zu. Doppelte Namen lehnt der Index ab (`validation_not_unique`, die App sagt „schon vergeben“). Die Drossel
für falsche Passwörter zählt je Konto und Herkunft, gleich ob mit E-Mail oder Benutzername angemeldet.

Achtung, anders als ein Name taugt ein Benutzername zum Anmelden: Solange `users` ohne Anmeldung lesbar ist
(„users: List und View schließen“ noch offen), liest ihn jeder, nach dem Schließen jedes Mitglied der
Organisation, während die E-Mail-Adresse dann verborgen ist (`emailVisibility`). Offen: `username` für
andere als die Person selbst, die Leitung und den Supervisor ausblenden (Hook `onRecordEnrich`).
Benutzernamen mit Großbuchstaben (Server aus 0.22) findet PocketBase nur genau so; die App versucht deshalb
erst die Eingabe wie getippt und nur nach einer Ablehnung klein (`src/pages/Login.tsx`).

Geprüft gegen **PocketBase 0.23.4** (21.11.2026), ohne Feld und mit Feld wie nach 0.22: anlegen, zweiter
Lauf ohne Änderung, festlegen, anmelden mit Benutzername und mit E-Mail, falsches Passwort, schon vergeben,
Großbuchstaben, entfernen.

## Einsätze aus der Dokumentation (einsaetze)

Owner, 22.11.2026: Einsätze entstehen nicht mehr über Alamos, sondern sobald ein Patientenprotokoll
(`patients`, `payload.einsatz_nr`) oder eine Produktausgabe (`product_outputs`, `payload.einsatz`) mit einer
Einsatznummer abgeschickt wird. Hook `pb_hooks/einsaetze.pb.js` (nach dem Speichern, auch aus der
Formular-Route, Transaktionen und dem Batch), Regeln `pb_hooks/einsatz-regeln.js`, Prüffälle
`src/lib/__tests__/einsatzRegeln.test.ts`.

- Gibt es in der Organisation in den letzten 60 Tagen schon einen Einsatz mit derselben Nummer (Feld `unit`,
  ohne Rücksicht auf Leerzeichen und Groß/Klein), bleibt es bei diesem; sonst entsteht einer mit Nummer,
  Datum (`einsatz_datum` bzw. `datum`, sonst Zeitpunkt des Anlegens), Einsatzart (`einsatz_art`, nur aus dem
  Protokoll) und Status **abgeschlossen** (`STATUS_NEU`; die Dokumentation kommt nach dem Einsatz, die
  Einsatzführung bleibt frei für laufende Einsätze; Owner hat den Status noch offen gelassen).
- Nie Namen, Adressen oder andere Angaben aus dem Protokoll im Einsatz.
- Ohne Nummer kein Einsatz. Scheitert das Anlegen, bleibt das Protokoll trotzdem gespeichert (`[einsatz] nicht
  angelegt` im Log); sonst `[einsatz] angelegt` bzw. `[einsatz] vorhanden`.
- Die Seite Einsätze verknüpft Protokolle (`einsatz_nr`, alte: `unit`) und Produktausgaben (`einsatz`) über
  dieselbe Nummer (`src/lib/einsatzNummer.ts`, Zwilling, Gleichlauf im Prüffall).

Einspielen: `pb_hooks/einsaetze.pb.js` und `pb_hooks/einsatz-regeln.js` nach `/opt/pb_hooks`, PocketBase
neu starten. Geprüft gegen PocketBase 0.23.4 und 0.40.5 (22.11.2026). Schon abgeschickte Protokolle erzeugen
nachträglich keinen Einsatz.

Dazu (Owner, 22.11.2026), eingerichtet mit `python3 scripts/einsaetze-einrichten.py`:
- `einsaetze.organisationen` (JSON, beteiligte Organisationen als freier Text, höchstens 20) und
  `einsaetze.verknuepfungen` (JSON `[{ art: "protokoll"|"produktausgabe", id }]`, von Hand verknüpft).
- CIRS: Feld `cirs_reports.einsatz_id` an der Meldung, nicht am Einsatz. So sehen nur CIRS-Berechtigte
  (Regel von `cirs_reports`), dass es zu einem Einsatz eine Meldung gibt; Meldende bleiben für alle anderen
  unerkennbar.
- `einsatz_personen` (Personen der Organisation mit Funktion): legt das Skript an, wenn es sie nicht gibt
  (`einsatz_id` als Verweis mit Löschen, Regeln über `einsatz_id.organization_id`).
- Löschen (deleteRule `einsaetze`): Leitung, Recht Einsätze (auch befristet), Supervisor, nur die eigene
  Organisation, nie Teilnehmende:
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```
  Beim Löschen räumt `einsaetze.pb.js` (nach `e.next()`) die Personen weg und löst `cirs_reports.einsatz_id`;
  Protokolle, Produktausgaben und CIRS-Meldungen bleiben.

Nachtrag Einsatzdokumentation (Owner, 05.12.2026; „Einsatzdokumentation: API-Regeln“ unten):
- Solange Einsatzzeiten (`einsatz_anwesenheit`) oder wirksame Fahrten (`fahrten`, Korrekturketten aufgelöst; eine
  aufgehobene oder per Korrektur einem anderen Einsatz zugeordnete Fahrt zählt nicht) an einem Einsatz hängen, lehnt
  `einsaetze.pb.js` das Löschen ab („Zu diesem Einsatz gibt es Einsatzzeiten, er bleibt als Nachweis. Offene Einträge
  vorher entfernen.“ bzw. „… Fahrten im Fahrtenbuch … per Korrektur einem anderen Einsatz zuordnen oder aufheben.“),
  vor `e.next()` und in `onRecordDelete` (auch beim Leeren und für den Superuser). Geht ein Einsatz, geht sein
  Einsatzbericht (`einsatz_berichte`) mit. Dafür müssen `einsatzdoku-server.js` und `einsatzdoku-regeln.js` mit
  `einsaetze.pb.js` in `/opt/pb_hooks` liegen.
- Ändert die Führung Nummer, Stichwort oder Alarmzeit eines Einsatzes, zieht `einsaetze.pb.js` die Kopien an den
  Einsatzzeiten (`einsatz_nummer`, `einsatz_stichwort`, `einsatz_beginn`) und an den Einsatzfahrten
  (`einsatz_nummer`) nach `e.next()` nach (Durchsicht 10.12.2026: sonst druckten Bescheinigung und Fahrtenbuch die
  alte Nummer). Nur bei Änderungen über die API, nicht bei Änderungen durch andere Hooks.
- Ein Einsatz aus der Dokumentation bekommt `herkunft = "doku"` (fehlt das Feld noch, ignoriert PocketBase den Wert).
- Nach `scripts/einsatzdoku-einrichten.py anwenden` (mit `JA`) lesen, legen an und ändern `einsaetze` nur noch, wer
  Einsätze verwaltet; Einsatzkräfte bekommen Nummer, Stichwort und Zeiten über `GET /api/responda/einsatzdoku/einsaetze`.
  Die Löschregel oben bleibt.

## EKS entfernt

Owner, 22.11.2026: Die Einsatzführung (EKS) ist aus App, Rechten, Modulen und Hooks entfernt; `/eks` führt zu
den Einsätzen, die App löscht beim Start die lokale Datenbank `responda-eks`. Auf dem Server: `eks.pb.js` aus
`/opt/pb_hooks` nehmen; die Daten (`eks_events`) löscht `python3 scripts/einsaetze-einrichten.py eks-loeschen`
nach einer Sicherung (PocketBase-Backup `vor-eks-loeschen-…zip`) und der Eingabe `LÖSCHEN`. Gespeicherte Rechte
`eks` an Konten und in Rollen-Vorlagen wirken nicht mehr (unbekannte Rechte fallen beim nächsten Speichern weg).

## Alamos-Eingang (einsaetze)

Seit 22.11.2026 nicht mehr in der App (Einsätze entstehen aus der Dokumentation, siehe oben); die Route bleibt
erreichbar. Bei einem Alarm ruft aPager PRO („Allgemeine Webhooks“, Smart-Home-Paket; der Aufruf geht vom Telefon aus)
`https://api.responda.systems/alamos/<organization_id>` auf, per POST (JSON `{"unit","keyword"}`) oder per GET
mit `?unit=…&keyword=…`; `pb_hooks/alamos.pb.js` legt daraus einen Einsatz an (Regeln und Anlegen in
`pb_hooks/alamos-regeln.js`, Prüffälle `src/lib/__tests__/alamosRegeln.test.ts`). Laut Alamos-Handbuch löst der
Webhook nur bei echten Alarmen aus und nur für Einheiten, bei denen er eingeschaltet ist (Klingeltöne →
Einheitenkonfiguration → Einheit → „Webhooks aktivieren“); seit aPager PRO 6.7.1 muss die FE2-Organisation
Webhooks erlauben. „Webhook testen“ in der App schickt immer `unit1`/`B3` und läuft an diesen Bedingungen vorbei.
Ab 21.11.2026 (Owner: Test kam an, echte Alarme nicht):

- Der Hook liest den Body selbst, gleich welcher Content-Type: JSON (auch als `text/plain` oder ohne
  Angabe), Formular-Daten, eine Ebene verschachtelt (`data`, `einsatz`, `alarm`, `parameters` …).
  Vorher lehnte PocketBase `text/plain` mit 400 ab, bevor der Hook lief.
- Doppelt ist ein Alarm nur mit gleicher Nummer, gleichem Stichwort und gleichem Ort in 6 Stunden, ohne
  Nummer mit gleichem Stichwort und Ort in 10 Minuten, ohne Nummer und ohne Ort (aPager PRO schickt nur
  Einheit und Stichwort) nur in 30 Sekunden; dann kommt die Einheit dazu. Vorher verwarf eine
  immer gleiche `id` jeden weiteren Alarm still.
- Je Aufruf eine Zeile im Log (`[alamos] neu|doppelt|nicht angelegt|unbekannte Organisation`) mit
  Content-Type, Feldnamen und dem Namen der Organisation, nie Werten (keine Adressen, keine Stichworte).
- Zeitstempel: ISO, `YYYY-MM-DD HH:MM:SS`, Sekunden, Millisekunden oder `21.11.2026 14:03`; sonst jetzt.
- GET wird angenommen (aPager PRO ohne „HTTP POST statt GET“, iOS vor 1.22.0, AMweb), legt aber nur mit
  `unit` oder `keyword` einen Einsatz an (kein Einsatz beim Öffnen im Browser).

Einspielen: `pb_hooks/alamos.pb.js` und `pb_hooks/alamos-regeln.js` nach `/opt/pb_hooks`, PocketBase neu
starten. Geprüft gegen PocketBase 0.23.4 und 0.40.5 (21.11.2026).

Nachtrag Einsatzdokumentation (Owner, 05.12.2026): Gibt es `einsatz_berichte`, schreibt der Eingang die Adresse
nur noch in den Bericht (`adresse_alt`, höchstens 500 Zeichen), `einsaetze.adresse` bleibt leer (bei einer älteren
Sammlung mit Pflichtfeld der Platzhalter „–“); dazu `herkunft = "alamos"` und `alarm_am` = Alarmzeit. Doppelte
erkennt er dann über die Adresse im Bericht. Scheitert der Bericht, bleibt die Adresse wie bisher am Einsatz (sie
geht nicht verloren; Log `[alamos] Bericht nicht angelegt`). Ohne die Sammlung wie bisher. Im Log steht beim Ort nur
„im Bericht“, „am Einsatz“, „ja“ (ohne Berichte) oder „fehlt“, nie die Adresse. Alte Adressen zieht
`scripts/einsatzdoku-einrichten.py adressen-umziehen` nach einer Sicherung in den Bericht um.

Offen: Der Eingang braucht keinen Schlüssel; wer die Adresse samt Kennung der Organisation kennt, kann
Einsätze anlegen.

## Eigene Rollen der Organisationen

Neben den vorgegebenen Rollen (Admin, Benutzer, MPG-Beauftragter, Lagerwart,
Ausbilder, Qualitätsmanagement, Teilnehmer) legt eine Organisation in der
Benutzerverwaltung eigene Rollen an, etwa „Kassenwart“. Die Rollen stehen im
JSON-Feld `organizations.eigene_rollen`:
```json
[{ "id": "eigen_k3m9x2qa", "name": "Kassenwart", "hinweis": "Dateien und Vorgänge", "farbe": "cognac", "archiviert": false }]
```
Die Rechte einer eigenen Rolle stehen wie bei den vorgegebenen in
`organizations.role_permissions[id]`, am Benutzer steht `users.role =
"eigen_k3m9x2qa"` oder die ID in `users.zusatzrollen` (siehe „users: Mehrere
Rollen je Person“). Die ID ist `eigen_` plus acht Zeichen aus `a–z0–9` und ändert
sich nie; Umbenennen ändert nur `name`.

**Die Rollen geben die Rechte, die Regeln prüfen die Kopie.** Die App rechnet aus
allen Rollen einer Person ihre Rechte und speichert sie in `users.permissions`;
ändert eine Organisation eine Rolle, zieht die App die Personen mit dieser Rolle
nach Rückfrage nach. Eine `eigen_`-ID kommt in keiner Regel vor; anders als
`admin`, `lager` und `mpg`, die in den Regeln oben Rechte auch ohne die Kopie
geben. Die App verwirft beim Lesen jede Rolle, deren ID nicht dem Muster
entspricht (`src/lib/rollen.ts`): Eine Rolle mit der ID `admin` und dem Namen
„Kassenwart“ ließe einen Admin sonst unwissentlich `role = "admin"` vergeben.

Bisher war die Update-Regel von `organizations` nicht festgehalten. Die App
schreibt dort an drei Stellen: Benutzerverwaltung (`role_permissions`,
`eigene_rollen`, `verknuepfungen`), Vorgänge (`form_config`) und die
Supervisor-Seite (Name, Kürzel, Lizenz, Freischaltung, Anlegen). Die Regeln
unten sperren die Felder von Lizenz, Freischaltung und Stammdaten für alle außer
dem Supervisor; alle übrigen Felder bleiben für Verwalter und
Vorgänge-Bearbeiter offen (siehe „Vorher“, Schritt 4).

### Vorher

1. **Die heutigen Regeln von `organizations` ablesen** und notieren (Update,
   Create, Delete), damit sie sich zurückstellen lassen.
2. **Feld `users.role` prüfen** (*Collections → users → Feld role*):
   - Typ **Plain text**, *Max length* **0** (Standard) oder mindestens
     **14**. Ist sie kleiner, hochsetzen. Sonst antwortet PocketBase beim
     Speichern einer eigenen Rolle mit `validation_max_text_constraint` (siehe
     unten).
   - Typ **Select**: Eigene Rollen lassen sich so nicht speichern. Die App
     erkennt die Antwort (siehe unten) und meldet es. Den Typ ändert PocketBase
     nicht. **Nicht** das Feld löschen und als Text neu anlegen: Dabei gehen alle
     Rollen verloren (geprüft: aus `admin` wird `""`), und jede Regel, die auf
     `role = "admin"` schaut, greift nicht mehr. Stattdessen die Migration unten
     einspielen. Vorher eine Sicherung anlegen (*Settings → Backups*).
3. **Neues Feld in `organizations`:** `eigene_rollen`, Typ **JSON**, nicht
   Pflicht, nicht versteckt (die App liest es). *Max size* beim Standard lassen.
4. **Felder von `organizations` prüfen**, auf die sich die Update-Regel bezieht:
   `org_name`, `org_code`, `logo`, `is_active`, `license_type`, `max_users`,
   `license_valid_until`, `freigeschaltet`, `role_permissions`, `eigene_rollen`,
   `verknuepfungen`, `form_config`. **PocketBase speichert die Regel auch, wenn
   eines fehlt oder anders heißt** (geprüft), der Schutz dieses Felds fehlt dann
   still. Jedes weitere Feld der Sammlung dürfen Verwalter und
   Vorgänge-Bearbeiter ändern. Gehört es zu Lizenz oder Freischaltung, nach
   demselben Muster (`@request.body.<feld>:isset = false`) in die Update-Regel
   aufnehmen, direkt hinter `@request.body.freigeschaltet:isset = false`.
5. **Alte Rollenwerte suchen** (*Collections → users*, Filter unten). Werte wie
   `mitglied` stören die Regeln nicht; die App zeigt sie unverändert an. Vor dem
   optionalen Pattern (unten) muss die Liste leer sein.
6. Erst jetzt die Regeln unten eintragen.

**Migration Select → Plain text.** Datei `1761750000_users_role_text.js` in den
Ordner `pb_migrations` legen. Er liegt neben `pb_data`, sofern PocketBase nicht
mit `--migrationsDir` startet; liegen die Hooks in `/opt/pb_hooks`, ist es
meist `/opt/pb_migrations`. Danach PocketBase neu starten. Die Migration läuft
beim Start genau einmal, als Ganzes oder gar nicht, und tut nichts, wenn `role`
schon Text ist. Von PocketBase selbst angelegte Dateien im Ordner stören nicht:
```js
// Stellt users.role von „Select“ auf „Plain text“ um; die Werte bleiben erhalten.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users")
  const alt = users.fields.getByName("role")
  if (!alt || alt.type() !== "select") return // schon Text: nichts zu tun
  if (alt.maxSelect > 1) throw new Error("users.role ist eine Mehrfachauswahl — nicht automatisch umstellbar")
  // 1. Textfeld daneben anlegen, Werte kopieren
  users.fields.add(new TextField({ name: "role_text", max: 0 }))
  app.save(users)
  app.db().newQuery("UPDATE {{users}} SET [[role_text]] = [[role]]").execute()
  // 2. Select entfernen und das Textfeld umbenennen, in einem Speichern (die Regeln bleiben gültig)
  const c = app.findCollectionByNameOrId("users")
  c.fields.removeByName("role")
  c.fields.getByName("role_text").name = "role"
  app.save(c)
})
```
Geprüft auf 0.28.4 und 0.40.5 mit acht Konten (alle vorgegebenen Rollen und
ohne Rolle): Danach ist `role` Plain text, jede Rolle ist erhalten, alle sieben
`users`-Regeln sind unverändert, ein Admin (nur über `role = "admin"`) legt einen
Benutzer mit eigener Rolle an, ein Benutzer ohne Recht gibt sich weiter keine
Rolle, und ein zweiter Start ändert nichts: 22 Prüfungen je Version, alle
bestanden.

### organizations: API-Regeln

| Wer | Was |
|---|---|
| Supervisor | alles, in jeder Organisation; als Einziger anlegen und löschen |
| Admin (`role = "admin"`) oder Benutzerverwaltung (`unitarii`, auch befristet) | nur die eigene Organisation: `role_permissions`, `eigene_rollen`, `verknuepfungen`, `form_config` sowie jedes Feld, das die Regel nicht ausdrücklich sperrt |
| Vorgänge (`dokumente`, auch befristet) | nur die eigene Organisation: `form_config` sowie jedes Feld, das die Regel nicht ausdrücklich sperrt — nicht aber die Rollenfelder |
| alle anderen, auch ohne Anmeldung | lesen |

Name, Kürzel, Logo, aktiv, Lizenz, Obergrenze, Ablauf und Freischaltung ändert
nur der Supervisor, auch nicht unverändert mitgeschickt. Alles nur mit
**aktivem Konto**, wie bei `users`. Wer die Benutzerverwaltung hat, kann ohnehin
jedes Recht vergeben; für die Rollenfelder entsteht dadurch keine neue Macht.

**List/Search** und **View**: unverändert öffentlich (leer, Schloss offen). Die
öffentlichen Seiten lesen ohne Anmeldung (`OrgPublicLayout.tsx` per
`org_code`, `PatientView.tsx`). Damit sind auch `role_permissions` und
`eigene_rollen` öffentlich lesbar; einzelne Felder blendet eine Regel nicht aus.
Rollennamen und Häkchen sind wenig sensibel.

**Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && (@request.auth.supervisor = true || (id = @request.auth.organization_id && @request.body.org_name:isset = false && @request.body.org_code:isset = false && @request.body.logo:isset = false && @request.body.is_active:isset = false && @request.body.license_type:isset = false && @request.body.max_users:isset = false && @request.body.license_valid_until:isset = false && @request.body.freigeschaltet:isset = false && ((@request.auth.role = "admin" || @request.auth.permissions.unitarii = true || (@request.auth.temp_permissions.unitarii.until ~ " " && @request.auth.temp_permissions.unitarii.until > @now)) || ((@request.auth.permissions.dokumente = true || (@request.auth.temp_permissions.dokumente.until ~ " " && @request.auth.temp_permissions.dokumente.until > @now)) && @request.body.role_permissions:isset = false && @request.body.eigene_rollen:isset = false && @request.body.verknuepfungen:isset = false))))
```

**Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.supervisor = true
```

**Delete** (die App löscht keine Organisationen; das Schloss stehen zu lassen
geht auch)
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.supervisor = true
```

Ablehnung: Update und Delete 404 („The requested resource wasn't found.“),
Create 400 („Failed to create record.“). Die App meldet bei 404: „Der Server
lässt das Ändern der Organisation nicht zu.“ Eine Sammelbuchung (Batch) mit
einem verbotenen Teil wird ganz abgelehnt.

### users: eigene Rollen

Die `users`-Regeln oben brauchen nichts Neues. Geprüft mit `role` als Plain
text:

- Admin, Verwalter, befristeter Verwalter, Verwalter mit eigener Rolle und
  Supervisor legen Benutzer mit `role = "eigen_k3m9x2qa"` an (die Anfrage aus
  `src/pages/benutzer/PersonSeite.tsx`, `saveUser`) und ändern die Rolle hin und zurück.
- Kein Benutzer ändert seine eigene Rolle: Helfer → eigene Rolle, eigene Rolle →
  `admin`, eigene Rolle → andere eigene Rolle, auch nicht unverändert
  mitgeschickt. Den eigenen Namen ändert er weiter.
- Eine eigene Rolle ohne Häkchen gibt nichts: Ein Mitglied mit eigener Rolle
  legt niemanden an, ändert niemand anderen und gibt sich keine
  Benutzerverwaltung.
- Abgelaufene, gesperrte und fremde Verwalter (andere Organisation) ändern nichts.
- **Ausbildungs-Verwalter** machen einen Benutzer mit eigener Rolle nicht zum
  Teilnehmer und legen keinen mit eigener Rolle an. Die Regel verlangt
  `benutzer`, `""` bzw. `teilnehmer`. Das ist strenger als nötig und unkritisch.
  Bitte nicht mit `role ~ "eigen_"` erweitern (siehe Filter unten).

**Was PocketBase antwortet, wenn `role` nicht passt** (auf 0.28.4 und 0.40.5
gleich). Unterscheiden lässt es sich an `e.response.data.role.code`:

- `role` ist **Select** (Anlegen; beim Ändern dasselbe mit „Failed to update
  record.“):
  ```json
  {"data":{"role":{"code":"validation_invalid_value","message":"Invalid value eigen_k3m9x2qa.","params":{"value":"eigen_k3m9x2qa"}}},"message":"Failed to create record.","status":400}
  ```
- `role` ist Plain text mit zu kleiner *Max length* (hier 10):
  ```json
  {"data":{"role":{"code":"validation_max_text_constraint","message":"Must be no more than 10 character(s).","params":{"max":10}}},"message":"Failed to create record.","status":400}
  ```
- Fehlt das Recht, kommt 400 ohne Feldfehler: `{"data":{},"message":"Failed to create record.","status":400}`.
  Ein Feldfehler an `role` heißt also: Die Regel hätte es erlaubt, das Feld nicht.

**Alte Rollenwerte finden.** Filter in *Collections → users*: Rollen, die weder
vorgegeben sind noch mit `eigen_` beginnen:
```
role != "" && role != "admin" && role != "benutzer" && role != "mpg" && role != "lager" && role != "ausbildung" && role != "qm" && role != "teilnehmer" && role !~ "eigen\_%"
```
Geprüft: Er findet `mitglied`, `Admin`, `eigenxk3m9x2qa` und `xeigen_k3m9x2qa`,
nicht aber die vorgegebenen, die leere Rolle und `eigen_…`. Zu `~` in
PocketBase (geprüft auf beiden Versionen):

- Ohne `%` heißt `~` „enthält“, und `_` zählt als Zeichen: `role ~ "eigen_"`
  findet nur Werte mit `eigen_` darin.
- Mit `%` ist `_` ein Platzhalter für ein beliebiges Zeichen: `role ~ "eigen_%"`
  findet auch `eigenxk3m9x2qa`. Deshalb `\_`.
- `~` unterscheidet nicht nach Groß- und Kleinschreibung: `role ~ "eigen\_%"`
  findet auch `EIGEN_K3M9X2QA`.

**Optional, als Härtung: Pattern an `users.role`**
```
^(admin|benutzer|mpg|lager|ausbildung|qm|teilnehmer|eigen_[a-z0-9]{8})$
```
Dann speichert PocketBase nur noch vorgegebene Rollen, eigene Rollen im
richtigen Muster und die leere Rolle. Abgelehnt werden zum Beispiel `mitglied`,
`EIGEN_K3M9X2QA`, `eigen_abc` und `admin ` (mit Leerzeichen), und zwar mit
`{"data":{"role":{"code":"validation_invalid_format","message":"Invalid value format."}},…}`.
**Vorsicht:** Ein Konto mit einem alten Wert lässt sich danach gar nicht mehr
speichern, auch nicht nur sein Name (geprüft). Deshalb vorher den Filter oben
leeren und mit `role ~ "eigen\_%"` nachsehen, dass jede eigene Rolle genau
`eigen_` plus acht Kleinbuchstaben oder Ziffern ist. Kommt eine neue vorgegebene
Rolle dazu, gehört sie ins Pattern.

### Geprüft

Gegen **PocketBase 0.28.4 und 0.40.5**, mit zwei Organisationen, `logo` als
Datei-Feld (wie in der App) und zusätzlich als Text-Feld. Beteiligt waren
Supervisor, gesperrter Supervisor, Admin, Verwalter, befristeter Verwalter
(gültig, abgelaufen, altes Datumsformat), Verwalter mit eigener Rolle, Mitglied
mit eigener Rolle, Vorgänge-Bearbeiter (dauerhaft, befristet, abgelaufen),
Helfer, Teilnehmer, MPG-Beauftragter ohne Benutzerverwaltung, Ausbilder,
gesperrter und abgelaufener Admin mit altem Token, Admin und Vorgänge-Bearbeiter
der anderen Organisation und ohne Anmeldung.

- **Matrix:** jede dieser Personen mit jedem Feld einzeln und in Kombinationen
  (Rollen mit Freischaltung, Rollen mit `max_users`, `form_config` mit
  `eigene_rollen` bzw. `verknuepfungen`), in der eigenen und der anderen
  Organisation. Erlaubt heißt gespeichert, abgelehnt heißt: Datensatz
  unverändert, auch `updated`. Das sind 1428 Fälle je Version: 144 erlaubt, 1284
  abgelehnt.
- **Trickanfragen:** Formular statt JSON (`max_users`, `freigeschaltet`,
  `eigene_rollen`, `role_permissions`), Logo hochladen, `logo+`, `+logo`,
  `logo-`, `logo` leer oder null, `max_users+`, `max_users-`,
  `org_code:autogenerate`, Freischaltung leeren (`null` oder `[]`, das hieße
  „alles frei“), Rolle mit der ID `admin`, die Vorlage `benutzer` über Vorgänge,
  die Kennung von A auf B ändern, sich selbst nach B verschieben,
  Sammelbuchungen (Batch) mit erlaubten und verbotenen Teilen. Die Antwort des
  Speicherns enthält `eigene_rollen`, so erkennt die App das Feld.
- Lesen ohne Anmeldung (per `org_code`, einzeln, Liste), Anlegen und Löschen nur
  durch den Supervisor, dazu die `users`-Fälle, der Filter, das Pattern, die zu
  kleine *Max length* und `role` als Select.

Zusammen **1601 Prüfungen je Version, alle bestanden**. Gegenprobe mit der
weiten Regel `id = @request.auth.organization_id` (jedes Mitglied darf alles an
der eigenen Organisation, jeder Angemeldete legt an): 702 schlagen an.

## Öffentliche Formulare: Absender

Patientendoku (`/doku`, `/patienten`, `/patienten-alt`, `/schnelldoku`), Produktausgabe und
Defektmeldung senden über eigene Routen unter `/api/responda/formular/…`. Der Server
entscheidet, wer Absender ist, und setzt Status, Frist, Absender und Besatzung selbst:

- **angemeldet** (Token eines aktiven Mitglieds dieser Organisation): die angemeldete Person,
  bestätigt. Gilt auch, wenn das öffentliche Formular ausgeschaltet ist (`hidden_forms`
  heißt „öffentlicher Link aus“); dann zählt nur, ob das Modul frei ist.
- **Modus „passwort“** (Voreinstellung der Patientendoku, sofort für alle Organisationen):
  voller Name und Passwort des Mitglieds, bestätigt. Aus der Warteschlange eines Geräts geht es
  auch ohne Passwort als **„Unterschrift ausstehend“**, aber nur, wenn der Name genau zu einem
  Mitglied passt; die Besatzung steht dann nur als Namen da, bis der Absender angemeldet
  unterschreibt.
- **Modus „frei“** (Voreinstellung von Produktausgabe und Defektmeldung): ein Name; passt er
  genau auf ein Mitglied, wird er verknüpft und als „nicht bestätigt“ markiert, sonst „ohne
  Konto“.

Die Wahl steht je Formular in `organizations.form_config.absender`
(`{ "patienten": "passwort", "produktausgabe": "frei", "defektmeldung": "frei" }`); fehlt sie
oder ist sie unlesbar, gilt die Voreinstellung. Schreiben dürfen sie wie bisher alle, die
`form_config` ändern dürfen (Update-Regel von `organizations`).

Den Namensabgleich macht nur der Server (`normName` in `pb_hooks/formular-regeln.js`): Groß
und klein, Leerzeichen, „Berg, Anna“ und „Anna Berg“, Umlaute und ae/oe/ue, ß und ss, Akzente,
Bindestriche und Apostrophe zählen gleich. Dazu Unicode NFKC (Vollbreite, Ligaturen,
mathematische Buchstaben), unsichtbare Zeichen fallen weg (Nullbreiten, Richtungszeichen wie LRM,
Variantenwähler, Füller), und Buchstaben anderer Schriften, die wie lateinische aussehen, zählen
als lateinische (Auszug der Verwechsler nach Unicode UTS 39: „Аnna Berg“ mit kyrillischem А ist
Anna Berg). Ein Name braucht Vor- und Nachnamen. Verknüpfbar ist
ein Konto der Organisation, das nicht gesperrt und nicht abgelaufen ist, keine Teilnehmenden
und kein Supervisor.

### Felder

Anlegen (*Plain text*, nicht Pflicht), **erst wenn die Hooks laufen** (Einführung Schritt 6). Ohne
sie gibt es kein „Unterschrift ausstehend“, alles andere geht:

| Sammlung | Feld | Werte |
|---|---|---|
| `patients` | `absender_status` | `bestaetigt`, `nicht_bestaetigt`, `ohne_konto`, `ausstehend`, `ohne_unterschrift`; leer bei alten Sätzen |
| `product_outputs` | `absender_status` | wie oben (ohne `ohne_unterschrift`) |
| `mpg_defect_reports` | `reporter_status` | wie oben (ohne `ohne_unterschrift`) |

Die Felder sind der Index für „Wartet auf deine Unterschrift“ und die Obergrenze offener
Einträge; die volle Angabe steht in `payload.absender` (Patienten, Produktausgabe:
`{ id, name, status, weg, modus, am, feld }`, bei „ohne Unterschrift“ dazu `abschluss`). Der
Server setzt sie, ein mitgeschickter Wert wird überschrieben. Server und App glauben
`payload.absender` nur, wenn `absender_status` denselben Status trägt; ein `payload.absender`
ohne passendes Feld (aus der Zeit ohne Hooks) gilt als alter Satz.

Vor den Hooks setzt niemand die Felder, und die Create- und Update-Regeln sind offen: Wer sie
vorher anlegt, lässt jeden „bestätigt“ oder „ausstehend“ mit fremdem Absender eintragen. Deshalb
leert der **erste Start** von `formular.pb.js` einmal alle gesetzten Statusfelder (Anzahl im Log,
`[formular] Erster Start`; Merker `responda_formular_start.txt` im Datenverzeichnis, danach nie
wieder). Fehlt `formular.pb.js` später (Rücknahme), hält `formular-felder.pb.js` die Felder dicht.

### Hook-Dateien

| Datei | Zweck |
|---|---|
| `formular-regeln.js` | Regeln als reine Funktionen (Namensabgleich, Absender, Besatzung, Drossel, Datenprüfung). Prüffälle: `src/lib/__tests__/formularRegeln.test.ts` |
| `formular.pb.js` | die Routen unten, der Schutz direkter API-Aufrufe, die gemeinsame Sperre mit der Anmeldung (auth-with-password), der Aufräum-Lauf der Drossel, das einmalige Leeren beim ersten Start |
| `formular-felder.pb.js` | nur ohne `formular.pb.js` (Rücknahme): Statusfelder bleiben leer bzw. wie sie waren, Absender bestehender Sätze bleibt; kommt ohne `formular-regeln.js` aus |
| `mitglieder-namen.pb.js` | kein zweites aktives Mitglied gleichen Namens in einer Organisation (nach `normName`, also auch mit Verwechslern oder unsichtbaren Zeichen); Namen mit gemischten Schriften werden abgewiesen |
| `doku-frist.pb.js` | Frist-Lauf, repariert (las den payload bisher falsch und schloss nie ab), lässt Ausstehendes liegen |
| `mpg.pb.js` | `reported_by_id` nur bei bestätigtem Melder und nur, solange `formular.pb.js` läuft; `reporter_status` fest |

Alle nach **`/opt/pb_hooks`** kopieren, PocketBase neu starten. Ein Syntaxfehler in einer Datei
unter `pb_hooks` hält PocketBase beim Start an (geprüft auf 0.28.4 und 0.40.5): Nach dem Kopieren
`GET /api/health` prüfen. Die CI startet beide Versionen mit `pb_hooks`
(`scripts/hooks-rauchprobe.mjs`). Einführung Schritt für Schritt:
`docs/formulare-absender-einfuehrung.md`.

### Routen

| Route | Wer | Was |
|---|---|---|
| `GET /api/responda/formular/{code}/stand` | alle | Einstellung je Formular, ob „ausstehend“ geht, `angemeldet` bei Mitglieds-Token |
| `POST /api/responda/formular/{code}/name` | alle (gedrosselt) | `{ vollstaendig, gefunden, eindeutig }`, nur ja/nein, keine Liste, keine E-Mail |
| `POST /api/responda/formular/{code}/absenden` | alle (gedrosselt) | ein Weg für alle drei Formulare; Kennung vom Client, doppelt gesendet mit gleichen Daten: `bereits: true` |
| `GET /api/responda/formular/unterschriften` | Mitglied | was auf die eigene Unterschrift wartet |
| `POST /api/responda/formular/unterschreiben` | Mitglied, nur das Ziel selbst | bestätigt nachträglich, Frist ab jetzt, Besatzung wird verknüpft |
| `POST /api/responda/formular/zurueckweisen` | Mitglied, nur das Ziel selbst | „Das war ich nicht“ statt zu unterschreiben. Patientendoku: wartet weiter, aber nicht mehr auf diese Person (`payload.absender.zurueckgewiesen`), die Leitung schließt sie ohne Unterschrift ab. Produktausgabe und Meldung: danach `ohne_konto` unter dem eingetragenen Namen, Kennung geleert |
| `POST /api/responda/formular/ohne-unterschrift` | Leitung, Recht `patienten` (auch befristet), Supervisor | Notausgang für ausstehende Patientenprotokolle, Pflicht-Begründung (10 bis 500 Zeichen), Satz wird freigegeben |
| `GET /api/responda/formular/mitglieder-pruefung` | wer Formulare einstellen darf | `koennen_nicht`: wer nicht mit Passwort bestätigen kann (Name unvollständig, ohne E-Mail); `doppelt`: Namen, die es mehrfach gibt (Passwort geht, Besatzung und „ohne Passwort“ nicht) |
| `GET /api/responda/formular/diagnose` | nur Superuser | `realIP`, IP-Topf, Trusted proxy, Felder, Größe des Speichers |

Antworten im Fehlerfall: `{ "status", "message", "grund", … }`; `message` ist deutsch und
wird in der App unverändert gezeigt. Der Hook gibt nie ein Token aus und schreibt nie Passwort,
Begründung oder Body ins Log. Er ist keine Anmeldung: Konten mit Anmeldung per Passwort und
E-Mail-Code bestätigen ein Formular mit dem Passwort allein.

Frist der Patientenprotokolle: 24 Stunden ab Eingang beim Server (bestätigt, nicht bestätigt,
ohne Konto). „Ausstehend“ hat keine Frist; sie beginnt mit dem Unterschreiben. Solange ein Satz
aussteht, lehnt der Server jede Änderung am payload und jeden Statuswechsel ab, auch von der
Leitung (sonst ließe er sich ohne Unterschrift archivieren).

### Schutz direkter API-Aufrufe

Solange die Create-Regeln der drei Sammlungen offen sind (alte App-Stände legen direkt an),
prüfen Hooks jede API- und Batch-Anfrage (Superuser ausgenommen):

- **Anlegen ohne Mitglieds-Token:** Organisation aktiv und Formular an und öffentlich, sonst
  403; gedrosselt wie die Route. Modus „passwort“: **403** „Diese Fassung der App kann nicht mehr
  absenden. Bitte zuerst den Entwurf speichern, dann die App neu öffnen.“ Modus „frei“: Absender
  nach dem Namen im Satz, leerer Name wird „ohne Konto“. Produktausgabe und Meldung: Ort,
  Artikel und Gerät müssen zur Organisation gehören (Gerät nicht außer Betrieb), Namen und
  Einheiten aus dem Bestand. Status vom Server. Die alte Maske (`ausfueller_name`, auch mit
  `protokoll_version` 2) wird am Feld „Name Ausfüller“ erkannt. Ein abgelehnter Teil rollt den
  ganzen Batch zurück.
- **Anlegen mit Mitglieds-Token:** Modul frei, sonst 403; Absender ist die angemeldete Person.
- **Ändern `patients`:** Absender, Frist, `abgesendet`, Prüfsumme und Änderungsliste bleiben,
  wie der Server sie gesetzt hat, ebenso `absender_status` und `organization_id`. Ohne
  Mitglieds-Token bleibt der Status, und der Inhalt eines bestätigten oder ohne Unterschrift
  abgeschlossenen Satzes lässt sich nicht ändern (403); ebenso eines Satzes, der nicht mehr offen
  oder dessen Frist abgelaufen ist (403, „abgeschlossen“; so überschreibt auch eine übernommene
  Änderung alter App-Stände nichts Freigegebenes). Rückfragen und Stellungnahmen ändern nur
  Mitglieder. Bei solchen gesperrten Sätzen bleiben ohne Mitglieds-Token auch alle anderen Felder
  (Titel, Gegenzeichnung `admin_name`, `admin_datum`, `admin_unterschrift`); bei ausstehenden für
  jeden alle außer payload und Status. Die Gegenzeichnung setzt ohne Mitglieds-Token niemand,
  auch nicht bei offenen Sätzen oder beim Anlegen (der Ausdruck der Patientenverwaltung zeigt sie
  als Bild). Druckname und gezeichnete Unterschrift bleiben beim bestätigten Absender, wenn
  jemand anderes ändert. Die Besatzung behält unveränderte Verknüpfungen; Kennungen übernimmt der
  Server nur aus Anfragen eines Mitglieds, passend zu einem verknüpfbaren Mitglied. Ein leeres
  flaches Feld (`mannschaft_tf` …) heißt „nicht angegeben“: Dann gilt der verschachtelte Name,
  geräumt ist ein Posten erst, wenn beide leer sind. Jede Änderung steht in `payload.aenderungen`. Ein Body nur mit `status` lässt den payload unberührt; ein
  unlesbarer payload führt nie zu einem Fehler.
- **Ändern `product_outputs`:** Absender und Empfänger (`user_id`, `user_name`) bleiben. Ein
  Body nur mit `status` (Lager „Ausbuchen“ im Batch) bleibt unberührt.
- **`mpg_defect_reports`:** `reporter_status` gehört zu den festen Feldern in `mpg.pb.js`.

### Drossel und Sperre

Im Speicher des Servers, nach einem Neustart leer. Anonyme Anfragen zählen je IP-Topf (IPv4 je
Adresse, IPv6 je /64), IPv6 zusätzlich je /48, angemeldete je Konto. Jede Passwortprüfung wird vor
dem Prüfen atomar reserviert, auch gleichzeitige Anfragen prüfen nie mehr als erlaubt. Die
normale Anmeldung (`auth-with-password` von `users`) zählt mit denselben Zählern, sonst ließe
sich die Sperre dort umgehen.

| Zweck | Grenze |
|---|---|
| Namensprüfung | anonym 120 je 5 Minuten, Mitglied 200 |
| Absenden (Route und direkte API) | anonym 60 je 10 Minuten, Mitglied 120 |
| „ausstehend“ | 20 je IP-Topf und Stunde, 10 je Ziel-Mitglied und Stunde, höchstens 20 offen je Ziel |
| Passwort je Konto und IP-Topf | 5 Prüfungen, mit der 5. 15 Minuten Sperre (dieses Konto von dieser Adresse); auch 20 gleichzeitige Anfragen prüfen höchstens 5 |
| Passwort je Konto | 30 Prüfungen über alle Adressen, dann 15 Minuten Sperre für Adressen, die das Konto schon falsch versucht haben; eine Adresse ohne eigene Fehlversuche darf weiter prüfen (niemand sperrt ein Konto aus der Ferne) |
| Passwort je IP-Topf | 30 falsche je 15 Minuten über alle Konten, dann 15 Minuten Sperre; unbekannte Namen zählen nicht; ein richtiges Passwort gibt seinen Platz zurück |
| je IPv6-/48 | Namensprüfung 500, Absenden 240, Passwort 100 je Fenster, höchstens 1 % des Speichers |
| Unterschriften-Liste, Unterschreiben, Mitglieder-Prüfung | 120, 30, 30 je 10 Minuten und Konto |
| Speicher | über 50000 Einträge zuerst sofort aufräumen (höchstens alle 30 Sekunden); bleibt er voll, werden nur anonyme Anfragen abgewiesen |

Ein 429 beim Absenden ist kein Verlust: Die App legt den Eintrag auf das Gerät und versucht es
nach der genannten Zeit erneut. Aufräumen alle 10 Minuten (`responda_formular_aufraeumen`).

### Trusted proxy

Läuft PocketBase hinter einem Proxy, kommen ohne Einstellung alle Anfragen von derselben
internen Adresse, und alle teilen sich einen Topf (gemeinsame Drossel, gemeinsame Sperre).
Deshalb **bevor die Hooks liegen**: unter *Settings → Trusted proxy* den Kopf des Proxys
eintragen (meist `X-Forwarded-For` oder `X-Real-IP`, bei Cloudflare `CF-Connecting-IP`). Ohne
echten Proxy nichts eintragen, sonst ließe sich die Adresse über den Kopf fälschen (geprüft).
Prüfen: `GET /api/responda/formular/diagnose` mit Superuser-Token zeigt bei `realIP` die eigene
öffentliche Adresse und keine `warnung`. Ohne Einstellung schreibt der Hook beim ersten Aufruf
nach dem Start eine Warnung ins Log.

### Rücknahme

Nur `formular.pb.js` aus `/opt/pb_hooks` entfernen und neu starten (`mitglieder-namen.pb.js` kann
bei Bedarf mit raus). Die App erkennt den alten Server und legt wieder direkt an; Geräte, die den
neuen Server in den letzten 24 Stunden gesehen haben, halten ihre Einträge so lange auf dem Gerät.
`doku-frist.pb.js` läuft ohne `formular.pb.js` und sogar ohne `formular-regeln.js` weiter
(eingebauter Rückfall) und lässt ausstehende Protokolle liegen.

Die Felder bleiben, ebenso **`formular-felder.pb.js` und `mpg.pb.js`**: Sie halten die
Statusfelder dicht, solange `formular.pb.js` fehlt (Merker `responda:formular_aktiv` fehlt). Neue
Sätze bekommen kein Statusfeld; bei bestehenden bleiben Feld, Organisation und die Schlüssel des
Servers im payload; bestätigte und ohne Unterschrift abgeschlossene ändert ohne Anmeldung
niemand, ausstehende niemand; `reported_by_id` setzt `mpg.pb.js` dann nie. Wer stattdessen alle
Dateien aus der Sicherung zurückspielt, löscht vorher die drei Felder; bei einer
Wiedereinführung legt er sie wieder erst nach den Hooks an.

### users: List und View schließen

Owner-Schritt 8 der Einführung, frühestens 7 Tage nach dem Kopieren der Hooks. Vorher den
bisherigen Wert von List und View notieren (für die Rücknahme). Voraussetzung: Kein öffentliches
Formular liest `users` mehr (mit diesem Paket erfüllt). Die Routen lesen über den Server und
hängen nicht an dieser Regel.

**List und View**
```
@request.auth.id != "" && (id = @request.auth.id || @request.auth.supervisor = true || (organization_id != "" && organization_id = @request.auth.organization_id && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now)))
```

- Ohne Anmeldung: List 200 mit 0 Einträgen, View 404.
- Mitglieder sehen die Konten ihrer Organisation, Supervisor alle, jeder seinen eigenen Satz
  (auch ohne Organisation, auch gesperrt). Anmelden und Token erneuern gehen weiter.
- Danach `node scripts/emails-verbergen.mjs` (Probelauf, zeigt die Zahl), dann mit
  `--ausfuehren`: setzt `emailVisibility = false` bei allen Konten. Wer die Manage-Regel erfüllt
  (Leitung, Benutzerverwaltung, Supervisor), sieht E-Mails weiter; andere Mitglieder nicht. Neue
  Konten legt die App schon mit `emailVisibility: false` an.
- Ein Filter `email ~ …` trifft verborgene Adressen still nicht; die Suchen der
  Patientenverwaltung gehen deshalb nur noch nach Namen.

Prüfen: ohne Anmeldung liefert `GET /api/collections/users/records` keine Einträge; Anmelden,
Benutzerverwaltung, Patientenverwaltung (Mannschaft nachtragen) und Unitas gehen.

### Geprüft

Gegen **PocketBase 0.28.4 und 0.40.5** mit Sammlungen und Regeln wie in Produktion (offene
Create-Regeln der Formulare, `users`-Regeln dieses Dokuments) und sieben Organisationen (Voreinstellung,
umgekehrte Einstellung, nur Patienten, inaktiv, öffentliche Formulare aus, alles mit Passwort,
Namensbeispiele): Namensabgleich (alle Beispiele, Einschleusung, Gleichlauf PocketBase und Node
Zeichen für Zeichen, ebenso Prüfsumme und IP-Topf), Absender in allen Fällen, Sperre auch bei 20
gleichzeitigen falschen Passwörtern (höchstens 5 Prüfungen), 48 gleichzeitige an 12 Konten
(genau 30 Prüfungen), Anmeldung teilt die Sperre, verteilte Fehlversuche sperren kein Konto aus
der Ferne, Drossel je Topf und Konto, IPv6 je /64 und je /48, Obergrenze des Speichers (auch
sofortiges Aufräumen), Verwechsler und unsichtbare Zeichen im Namens-Hook, Titel und
Gegenzeichnung gesperrter Sätze, leere flache Besatzungsfelder, alte Maske im Modus frei, „ausstehend“ mit allen Grenzen, Unterschreiben (auch zwei
gleichzeitig), ohne Unterschrift abschließen, übernommene Änderungen alter Stände, direkte
API-Aufrufe (Anlegen, Ändern, Batch, Lager „Ausbuchen“, unlesbare payloads), Frist-Lauf über mehr
als 200 offene Protokolle, Namens-Hook, `users` List/View geschlossen und `emailVisibility`, kein
Passwort im Log; dazu eigene Starts ohne `formular.pb.js` (Rücknahme), ohne `formular-regeln.js`,
ohne die Felder `absender_status`/`reporter_status` und ein Lebenslauf auf demselben
Datenverzeichnis (Felder vor den Hooks gefälscht, erster Start leert, Rücknahme hält dicht,
Wiedereinführung leert nicht noch einmal). **781 Prüfungen je Version, alle bestanden.**
Gegenprobe ohne `formular.pb.js`: 315 von 692 schlagen an.

## Eigene Formulare und anpassbare Standardformulare

Organisationen bauen eigene Formulare (`form_templates`, verwaltet unter Vorgänge), Einsendungen
landen in `form_submissions` (Eingang unter Vorgänge). Produktausgabe, Defektmeldung und CIRS
lassen sich je Organisation anpassen (Bezeichnung, Hilfetext, optionale Felder ausblenden,
Pflicht, Reihenfolge, eigene Felder); die Einstellung steht in
`organizations.form_config.formulare.<formular>` und wird geschrieben wie bisher (Update-Regel von
`organizations`). Patientendoku ist fest und hat keine Einstellung. Vertrag:
`pb_hooks/formular-regeln.js` (Abschnitt „Felder“, Zwilling `src/lib/formular/felder.ts`,
Prüffälle `formularFelder.test.ts` und `formularFelderGleichlauf.test.ts`).

### Eigene Formulare: API-Regeln

Recht Vorgänge (`dokumente`, auch befristet nach „Befristete Rechte in Regeln“), Leitung oder
Supervisor, aktives Konto, keine Teilnehmenden; dieselbe Rechnung wie `darfVorgaenge` im Hook. In
den Regeln unten steht dieser Teil jeweils ausgeschrieben (zum Kopieren):
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.dokumente = true || (@request.auth.temp_permissions.dokumente.until ~ " " && @request.auth.temp_permissions.dokumente.until > @now))
```

`form_templates` (Vorlagen). List und View bleiben **öffentlich** (leerer Text): Die öffentlichen
Seiten lesen die Vorlage ohne Anmeldung.

**Vorlagen Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.dokumente = true || (@request.auth.temp_permissions.dokumente.until ~ " " && @request.auth.temp_permissions.dokumente.until > @now)) && @request.body.organization_id = @request.auth.organization_id
```

**Vorlagen Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.dokumente = true || (@request.auth.temp_permissions.dokumente.until ~ " " && @request.auth.temp_permissions.dokumente.until > @now)) && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)
```

**Vorlagen Delete**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.dokumente = true || (@request.auth.temp_permissions.dokumente.until ~ " " && @request.auth.temp_permissions.dokumente.until > @now)) && organization_id = @request.auth.organization_id
```

`form_submissions` (Einsendungen). Lesen und ändern nur Berechtigte derselben Organisation;
Echtzeit-Abos folgen dieser Regel (geprüft: ohne Recht und aus fremder Organisation kommt nichts
an). **Delete**: gesperrt (Schloss, null), gelöscht wird nur in der Admin-Oberfläche. **Create**
bleibt vorerst, wie es ist (offen): Alte App-Stände legen direkt an, der Hook in `formular.pb.js`
weist sie ab („später schließen“ unten).

**Einsendungen List, View und Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.dokumente = true || (@request.auth.temp_permissions.dokumente.until ~ " " && @request.auth.temp_permissions.dokumente.until > @now)) && organization_id = @request.auth.organization_id
```

War List oder View von `form_submissions` vorher offen (leerer Text), konnte jeder ohne Anmeldung
alle Einsendungen aller Organisationen lesen; ab Schritt 2 der Einführung ist das zu. Die
Vorprüfung zeigt, wie die Regel heute steht. Steht sie noch offen, antwortet die Liste mit 403
statt Einsendungen anderer Organisationen zu zeigen (Hook, Eintrag im Log); Echtzeit hält nur die
Regel dicht.

`cirs_reports`: Regeln unverändert (oben, „cirs_reports“). Neu prüft der Hook beim Anlegen
Organisation, Modul, Inhalt und eigene Felder.

### Felder

| Sammlung | Feld | Typ | wann | schreibt |
|---|---|---|---|---|
| `form_templates` | `absender` | Plain text | **vor der App** | App: `passwort`, `frei`, `anonym`; fehlt oder unbekannt heißt `frei` |
| `form_templates` | `archiviert` | Bool | **vor der App** | App; archiviert heißt immer inaktiv |
| `form_templates` | `abschnitte` | JSON | **vor der App** | App: `[{ id, titel, hilfe? }]` |
| `form_templates` | `version` | Number | nach den Hooks | nur Hook |
| `form_templates` | `fassungen` | JSON | nach den Hooks | nur Hook: die letzten 10 Fassungen `{ "<version>": { schema, abschnitte, am } }` |
| `form_submissions` | `status` | Plain text | nach den Hooks | Server beim Anlegen `neu`, danach Berechtigte: `neu`, `in_bearbeitung`, `erledigt` |
| `form_submissions` | `notiz` | Plain text | nach den Hooks | Berechtigte, bis 4000 Zeichen |
| `form_submissions` | `absender_status` | Plain text | nach den Hooks | nur Server (wie `product_outputs`) |
| `form_submissions` | `bearbeitung` | JSON | nach den Hooks | nur Hook: `{ verlauf: [{ id, am, von: { id, name }, status_vorher, status, notiz }] }`, höchstens 500 |
| `mpg_defect_reports` | `eigene` | JSON | nach den Hooks | nur Server (Route) |

**Größe der JSON-Felder** (in der Admin-Oberfläche „Max size“, 0 heißt 1 MB): `form_templates.schema`
**2000000**, `form_templates.fassungen` **8000000**, `form_submissions.payload` **2000000**. Die
übrigen (`abschnitte`, `bearbeitung`, `mpg_defect_reports.eigene`) reichen mit der Vorgabe. Zu klein
heißt: Eine große Vorlage oder Einsendung lässt sich nicht speichern („Failed to create record“).
`fassungen` hält der Hook selbst unter 2 000 000 Zeichen (die älteste Fassung fällt zuerst weg, die
aktuelle bleibt immer); die Vorprüfung zeigt, wie groß die Felder heute sein dürfen.

Felder, die die App schreibt, kommen **vor** die App, sonst verwirft PocketBase den Wert still
(die App sagt es, wenn eines fehlt). Felder, die nur der Server setzt, kommen **nach** den Hooks:
vorher könnte sie jeder ohne Anmeldung füllen. `form_submissions.absender_status` leert der erste
Start dieses Pakets einmal (`[formular] Erster Start eigene` im Log, Merker
`responda_eigene_start.txt` im Datenverzeichnis), unabhängig vom Merker des Absender-Pakets.
`template_id` darf Text oder Relation sein.

`form_templates.schema` bleibt eine Liste. Der Hook speichert jedes Feld in der neuen Form
(`{ id, typ, label, hilfe?, pflicht?, aus?, optionen?, einheit?, min?, max?, abschnitt? }`) und
spiegelt dazu die alten Schlüssel (`fieldType`, `required`, `hint`, `options`), damit alte
App-Stände die Vorlage weiter anzeigen. Alte Vorlagen liest der Server und die App wie neue.
Feldtypen: Text, Langtext, Zahl, Datum, Uhrzeit, Auswahl, Mehrfachauswahl, Ja/Nein.

Eigene Angaben eines Standardformulars stehen als `{ v: 1, version, felder, werte, aelter? }` in
`product_outputs.payload.eigene`, `mpg_defect_reports.eigene` und `cirs_reports.payload.eigene`;
`felder` ist ein Schnappschuss der Felder dieser Fassung, Bezeichnungen kommen vom Server, nie vom
Client. Eine Einsendung trägt im payload `{ v: 2, titel, version, abschnitte, felder, werte,
aelter, absender?, absender_modus, abgesendet, eingang_sha256 }`; bei „anonym“ fehlt `absender`.
Alte Einsendungen (flacher payload) bleiben lesbar.

### Hook-Dateien

| Datei | Zweck |
|---|---|
| `formular-regeln.js` | dazu: Felder, Einstellung lesen (`standardKonfig`), Schema prüfen und normalisieren, Werte prüfen (`angabenBauen`), Fassungen, Rechte `darfVorgaenge` |
| `formular.pb.js` | Routen für eigene Formulare (`formular: "eigen"`), eigene Felder in Produktausgabe und Defektmeldung, `form_submissions` direkt anlegen gesperrt, `payload.eigene` beim Ändern fest |
| `eigene-formulare.pb.js` (neu) | Vorlagen prüfen (Schema, Titel, Absender, Fassungen, Konflikt 409, Löschen nur ohne Einsendungen), Einsendungen nur Status und Notiz ändern (mit Verlauf), nie löschen, Liste und Ansicht nur mit Recht; bleibt bei einer Rücknahme liegen und kommt ohne `formular-regeln.js` aus (dann nur Regeln, Einsendungen trotzdem nur Status und Notiz) |
| `cirs.pb.js` | beim Anlegen: Organisation aktiv, CIRS an und öffentlich, „Was ist passiert?“ nicht leer, eigene Felder geprüft; `eigene` bleibt beim Ändern; Rückfall ohne `formular-regeln.js` |
| `formular-felder.pb.js` | ohne `formular.pb.js`: Einsendungen gehen wieder direkt (alter Weg), `status` `neu`, Server-Felder leer |
| `mpg.pb.js` | `mpg_defect_reports.eigene` bleibt beim Ändern, wie gemeldet |

### Routen (zusätzlich)

| Route | Neu |
|---|---|
| `GET /{code}/stand` | `version: 2`; `formulare.eigen` (`an` = Modul Vorgänge frei, `ausstehend` = Feld `form_submissions.absender_status` da); `faehig.eigene_felder` (Defektmeldung nur mit Feld `mpg_defect_reports.eigene`), `faehig.eigene_formulare`, `faehig.eingang` (Felder `status`, `notiz`, `bearbeitung` da) |
| `POST /{code}/name` | `{ formular: "eigen", vorlage, name }`; Vorlage fehlt 400 (`feld: vorlage`), nimmt nichts an 403 `formular_aus` („Dieses Formular ist nicht aktiv.“), anonym 400 (`feld: formular`) |
| `POST /{code}/absenden` | `{ formular: "eigen", vorlage, id, absender, daten: { version, werte } }`. Die Vorlage muss zur Organisation gehören, aktiv und nicht archiviert sein, Modul Vorgänge frei, auch mit Mitglieds-Token. Absender nach der Vorlage: `passwort` und `frei` wie bei der Produktausgabe (auch „ausstehend“), `anonym` ohne Absender, auch mit Token, ein mitgeschickter Name wird verworfen. Pflicht und Werte prüft der Server gegen die Fassung `daten.version`. Als älter gilt nur eine ganze Zahl kleiner als die aktuelle Fassung: daraus nimmt er an, was gültig ist, legt Unpassendes als Text unter `aelter` ab und hält die genannte Fassung im Satz fest (nichts bleibt in einer Warteschlange hängen). Alles andere (fehlt, Text, gleich, größer) prüft er streng wie die aktuelle Fassung, Pflicht eingeschlossen; so lässt sich die Prüfung nicht mit einer falschen Nummer umgehen. Dasselbe gilt für `eigene` der Standardformulare und `payload.eigene` bei CIRS. Fehler 400 `daten` mit `feld: "werte.<Kennung>"` und Text („Bitte „…“ ausfüllen.“, „Bitte „…“ prüfen.“), zu groß (200 000 Zeichen) `feld: "werte"`. Antwort dazu `anonym: true/false`. Produktausgabe und Defektmeldung nehmen `daten.eigene = { version, werte }` (Fehler `feld: "eigene.<Kennung>"`, zu groß ab 60 000 `feld: "eigene"`); Defektmeldung nur mit Feld `eigene`, sonst verworfen |
| `GET /unterschriften`, `POST /unterschreiben`, `POST /zurueckweisen` | auch `formular: "eigen"` (Eintrag mit `vorlage`, `titel`, Zusammenfassung „Titel: erster Wert“); die Obergrenze offener „ausstehend“ zählt Einsendungen mit |
| `GET /diagnose` | `felder` nennt auch die Felder oben |

### Schutz direkter API-Aufrufe (zusätzlich)

- **`form_submissions` anlegen:** nur über die Route; direkt ohne Superuser **403** „Diese Fassung
  der App kann dieses Formular nicht mehr senden. Bitte die Seite neu laden.“
- **`form_submissions` ändern:** nur `status` (`neu`, `in_bearbeitung`, `erledigt`, sonst 400) und
  `notiz` (bis 4000, sonst 400); alles andere (payload, Absender, Vorlage, Organisation) bleibt.
  Jede Änderung von Status oder Notiz steht mit Person und Zeit in `bearbeitung.verlauf` (ohne den
  Text der Notiz). Auch ausstehende Einsendungen lassen sich so bearbeiten.
- **`form_submissions` löschen:** nur Superuser.
- **`form_templates` anlegen und ändern:** Schema geprüft (Kennungen, Arten, Bezeichnung bis 120,
  Hilfetext bis 300, Auswahl 2 bis 30 Optionen ohne Doppelte, Zahlgrenzen, Abschnitte bis 20,
  Felder bis 80), Titel 1 bis 120, Beschreibung bis 500, sonst 400 mit Grund („Die Felder des
  Formulars sind nicht gültig: Feld 3 hat keine Bezeichnung.“). `version` und `fassungen` setzt
  nur der Hook (+1, wenn sich Felder oder Abschnitte ändern; die letzten 10 Fassungen, höchstens
  2 000 000 Zeichen). Ein Body mit `basis_version`, die nicht mehr stimmt: **409** „Das Formular
  wurde inzwischen an anderer Stelle geändert. Bitte neu laden.“ Die Organisation bleibt beim
  Ändern. **Bestandsschutz:** Der alte Baukasten ließ Auswahlfelder mit weniger als zwei Optionen,
  doppelte Optionen und lange Texte zu. Bleibt ein solches gespeichertes Schema (oder ein zu langer
  Titel, eine zu lange Beschreibung) bei einer Änderung inhaltlich gleich, lässt der Hook es stehen;
  so lässt sich eine alte Vorlage weiter aktivieren, deaktivieren und archivieren. Wer Felder
  ändert, muss sie gültig machen.
- **Regeln noch offen:** Stehen Create, Update oder Delete von `form_templates` offen, prüft der
  Hook das Recht selbst (403 „Eigene Formulare verwalten nur Mitglieder mit dem Recht für
  Vorgänge.“). Steht List oder View von `form_submissions` offen, antwortet die Liste ohne Recht
  oder mit Einsendungen anderer Organisationen mit 403 und die Ansicht ohne Recht mit 403 (Eintrag
  im Log). Echtzeit-Abos hält nur die Regel dicht.
- **`form_templates` löschen:** mit Einsendungen **400** „Dieses Formular hat Einsendungen. Bitte
  archivieren statt löschen.“
- **`product_outputs`, `mpg_defect_reports`:** direkt angelegt ohne `payload.eigene` bzw. mit
  leerem `eigene`; beim Ändern bleiben die eigenen Angaben (auch Lager „Ausbuchen“ im Batch).
- **`cirs_reports` anlegen:** Organisation aktiv und CIRS an und öffentlich, sonst 403; „Was ist
  passiert?“ leer: 400; eigene Felder ungültig: 400 mit Text. Ohne `formular-regeln.js` prüft der
  Hook wie früher nur den Status und behält von `payload.eigene` nur `version` und `werte` (bis
  60 000 Zeichen).

### Rücknahme

Nur `formular.pb.js` entfernen: Eigene Formulare senden dann auf dem alten Weg direkt (ohne
Prüfung, `status` `neu`, Server-Felder leer), Vorlagen und Eingang bleiben durch
`eigene-formulare.pb.js` geschützt, CIRS durch `cirs.pb.js`. Die Felder bleiben.

### Geprüft

Nachgeprüft am 20.11.2026 auch gegen **0.23.4** (Produktion): 180 Abläufe der Formular-Hooks wie auf 0.40.5;
`$os.stat` fehlt dort, der Merker „Erster Start“ wird deshalb mit `$os.readFile` geprüft.

Gegen **PocketBase 0.28.4 und 0.40.5** mit den Regeln dieses Abschnitts (Hook-Prüfung
`scratchpad/pb/formular-test/pruefen.mjs`, zusätzlich zu den Fällen des Absender-Pakets): **1235
Prüfungen je Version, alle bestanden**, davon 454 für dieses Paket. Geprüft: Vorlagen anlegen und
ändern mit und ohne Recht (befristet gültig und abgelaufen, fremde Organisation, anonym, auch bei
offenen Regeln), jede Regel von `schemaFehler`, Altschlüssel, Fassungen (12 Änderungen, genau 10),
`basis_version` 409, Archivieren, Bestandsschutz, Löschen mit und ohne Einsendungen; Absenden in
allen drei Absender-Arten (anonym auch mit Mitglieds-Token ohne Namen), jeder Feldtyp gültig und
ungültig, Pflicht nur bei der aktuellen Fassung, ältere Fassung mit `aelter`, falsche Fassungsnummer streng, zu groß, doppelt;
Einsendungen nur Status und Notiz mit Verlauf, nie löschen, Liste, Ansicht und Echtzeit nur für
Berechtigte derselben Organisation; Unterschreiben, Zurückweisen und Obergrenze mit eigenen
Formularen; eigene Felder in Produktausgabe (auch Lager „Ausbuchen“ im Batch), Defektmeldung und
CIRS; Gleichlauf goja = Node; Rücknahme, ohne `formular-regeln.js`, ohne die Felder nach den Hooks,
erster Start eigene (auch wenn das Absender-Paket schon lief). Gegenproben auf 0.40.5: ohne
`eigene-formulare.pb.js` schlagen 147 Fälle an, ohne `cirs.pb.js` 15, ohne `formular.pb.js` 495
von 1084. Dazu `scripts/formular-vorpruefung.mjs` (30 Prüfungen je Version) und
`scripts/hooks-rauchprobe.mjs` auf beiden Versionen.

## Patientenzugang (/p/:code) über den Server

Seit 29.11.2026 (Owner: „Punkt 1“). Wer einen Zugangscode bekommt (z. B. die Klinik), sieht das Protokoll
24 Stunden lang, nach dem Geburtsdatum, wenn eines eingetragen ist. Bisher las die Seite `/p/:code`
(`src/pages/public/PatientView.tsx`) das Protokoll ohne Anmeldung direkt über die API (`patients`, Suche im
payload) und prüfte Geburtsdatum, Fehlversuche und Ablauf erst im Browser: Wer die API selbst fragte, bekam
das ganze Protokoll ohne Geburtsdatum, und vor dem Geburtsdatum stand schon der Name.

Jetzt fragt die Seite `POST /api/responda/patientenzugang` `{ code, geburtsdatum? }`
(`pb_hooks/patientenzugang.pb.js`, Rechnung mit Prüffällen in `pb_hooks/patientenzugang-regeln.js`):

- Ohne Geburtsdatum antwortet der Server nur „geburtsdatum“, ohne Zahlen, ohne Organisation, nichts vom
  Protokoll. So antwortet er auch bei einem unbekannten, einem abgelaufenen und einem gesperrten Code: Wer
  Codes durchprobiert, erfährt nicht, welche es gibt (Durchsicht 29.11.2026). Hat das einzige gültige
  Protokoll mit diesem Code gar kein Geburtsdatum, öffnet der Code allein (wie bisher; Owner noch zu fragen).
  Ein eingetragenes, aber unlesbares Geburtsdatum öffnet nie ohne Eingabe; „01.02.80“ passt zu 1980-02-01.
- Geburtsdatum in jeder üblichen Schreibweise; teilen sich mehrere gültige Protokolle einen Code, wählt das
  Geburtsdatum.
- Je Protokoll höchstens 5 Fehlversuche seit dem Speichern seines Codes, dann gesperrt (423); ein neu
  gespeicherter Code hebt die Sperre auf. Der Versuch wird vor dem Vergleich in einer Transaktion gezählt und
  als `dob_failed` eingetragen (bei Erfolg `granted`), gleichzeitige Versuche kommen also nicht an der Sperre
  vorbei. Lässt sich `access_logs` nicht schreiben, prüft der Server kein Geburtsdatum (503).
- Unbekannte Codes zählen genauso (5 Versuche je Code in 24 Stunden, im Speicher des Servers).
- Abgelaufen (410) sagt der Server nur ohne eingetragenes Geburtsdatum oder nach dem richtigen.
- Je Absender höchstens 30 Anfragen in 10 Minuten (Bremse der öffentlichen Formulare, 429).
- Das Zugangsprotokoll `access_logs` schreibt der Server: Code, Kennung des Protokolls, Organisation,
  Ereignis (`granted`, `dob_failed`, `locked`, `expired`), Browser, nie der Name. Die Verwaltung zeigt den
  Namen aus dem geladenen Protokoll. `patient_name`, `patient_id`, `organization_id` und `user_agent` dürfen
  keine Pflichtfelder sein (der Server setzt sie manchmal leer); `scripts/patienten-pruefen.py` prüft das.
- Antworten mit `Cache-Control: no-store`, nur JSON (kein Formular-Post).
- Die Maske (ÄLRD-Bogen) lädt das Protokoll nicht noch einmal ohne Anmeldung, sie bekommt den Satz vom Server.

Kennt der Server die Route nicht (404 ohne `grund`), zeigt die Seite seit Punkt 2 „Keine Verbindung“ mit „Erneut
versuchen“; einen eigenen Weg über die API (Suche in `patients`, Zählung im Browser, Eintrag in `access_logs`) gibt
es nicht mehr. Ältere App-Stände nehmen den alten Weg nur, wenn die Route fehlt; nach Punkt 2 kämen sie darüber
nicht mehr an die Protokolle.

### Einrichten

```
cd /opt/responda-quelle && git pull
cp pb_hooks/patientenzugang.pb.js pb_hooks/patientenzugang-regeln.js /opt/pb_hooks/ && systemctl restart pocketbase
python3 scripts/patienten-pruefen.py   # liest nur: läuft die Route, Regeln von patients und access_logs, Zahlen
```
`formular-regeln.js` muss in `/opt/pb_hooks` liegen (Bremse und Lesen des Bodys); es liegt dort seit den
öffentlichen Formularen.

### Regeln (Punkt 2)

Seit 19.12.2026 (Paket P1 des Sanitätsdienstes, Voraussetzung für P4), Lesen und Ändern enger seit 25.12.2026. Gesetzt
mit `scripts/patienten-regeln.py` (mit Sicherung), geprüft mit `scripts/patienten-pruefen.py` (liest nur).

**Wer ein Protokoll liest** (Owner, 25.12.2026): wer es geschrieben hat, die Mannschaft, die darin eingetragen ist, und
die Berechtigten in Patienten (Recht `patienten`, auch befristet, Leitung, Supervisor). Sonst niemand. Das Bearbeiten in
den ersten 24 Stunden, Freigabe, Rückfragen und Nachbearbeitung bleiben, wie sie sind (Owner, 25.12.2026).

**Nur im Sanitätsdienst** dazu, wer am Fall mitgeschrieben hat (Owner, 25.12.2026: „weiter bearbeiten können, bis es komplett
abgeschlossen wird, wie in der Notaufnahme“). Beim Abschluss legt der Server ihre Kennungen in
`payload.sanitaetsdienst.schreiber` ab (`mitschreibende` in `src/lib/sanitaet/protokoll.ts`; wem der Zugang entzogen wurde,
nicht). Normale Protokolle haben den Schlüssel nicht, und kein Client kann ihn setzen (`SERVER_SCHLUESSEL`). Was sie dürfen,
prüft `pb_hooks/formular.pb.js`:
- Ändern bis zur Freigabe, höchstens in der Frist (24 h) und nur bei einem unterschriebenen Protokoll; danach nur lesen.
- Freigeben nicht: das bleibt bei Verfasser, Teamführer und Berechtigten. Auch Besatzung, Einsatznummer, Name und Unterschrift,
  Rückfragen, Code der Klinik und alles außerhalb von `payload` und `title` bleiben (`NACHTRAG_FEST`).
- Kein Überschreiben: Die Maske nennt beim Speichern die Fassung, die sie geladen hat (`stand` im Body, letzte Zeile von
  `payload.aenderungen`). Hat inzwischen jemand geändert oder freigegeben, antwortet der Server 409, die Maske lädt neu und führt
  zusammen (`src/pages/public/doku/nachtrag.ts`); prüfen und speichern in einer Transaktion. Bei Verfasser und Mannschaft
  gilt das, wenn sie `stand` mitschicken (die Maske tut es bei jedem Protokoll aus dem Sanitätsdienst).
- Übernimmt der Server ein nicht abgeschlossenes Protokoll (ohne Unterschrift), lesen Mitschreibende es nur.
- Die Liste steht mit dem Abschluss fest: Wem der Zugang erst danach entzogen wird, der behält sein Protokoll.

**Stand vorher** (Ausgabe von `scripts/patienten-pruefen.py` am 15.12.2026; 12 Protokolle, keins mit Zugangscode):

```
patients.listRule, viewRule, updateRule: @request.auth.organization_id = organization_id
patients.createRule:                     "" (öffentlich)
patients.deleteRule:                     @request.auth.supervisor = true || @request.auth.role = "mpg"
access_logs.createRule:                  @request.body.organization_id != "" && @request.body.access_code != "" && (@request.body.event = "granted" || @request.body.event = "dob_failed" || @request.body.event = "locked" || @request.body.event = "expired")
```

| Regel | Folge |
|---|---|
| `patients` List, View, Update | Ohne Anmeldung lesbar und änderbar, sobald ein Protokoll keine Organisation hat (`"" = ""`); deaktivierte und abgelaufene Konten und Teilnehmende lesen und ändern alles ihrer Organisation; Ändern kann die Organisation wechseln |
| `patients` Create | bleibt öffentlich bis nach dem 31.01.2027 (alte App-Stände legen direkt an) |
| `patients` Delete | ohne Organisationsprüfung: Supervisor und Rolle `mpg` löschen Protokolle **jeder** Organisation |
| `access_logs` Create | ohne Anmeldung: Jeder konnte fremde Codes mit erfundenen Fehlversuchen sperren |
| `access_logs` List, View | bleibt (aktiv, keine Teilnehmenden, eigene Organisation, Supervisor, Leitung oder Recht `patienten`, auch befristet) |

**Ziel-Regeln** (wörtlich in `scripts/patienten-regeln.py`; Bausteine wie bei `access_logs`):

**patients.listRule / patients.viewRule**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.auth.organization_id != "" && organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.patienten = true || (@request.auth.temp_permissions.patienten.until ~ " " && @request.auth.temp_permissions.patienten.until > @now) || payload.mannschaft.tf.id = @request.auth.id || payload.mannschaft.m1.id = @request.auth.id || payload.mannschaft.m2.id = @request.auth.id || payload.mannschaft.m3.id = @request.auth.id || payload.sanitaetsdienst.schreiber ~ @request.auth.id || (payload.absender.id = @request.auth.id && payload.absender.status = absender_status && (absender_status = "bestaetigt" || absender_status = "nicht_bestaetigt" || (absender_status = "ausstehend" && payload.absender.zurueckgewiesen.id != @request.auth.id))))
```

**patients.updateRule**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.auth.organization_id != "" && organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.patienten = true || (@request.auth.temp_permissions.patienten.until ~ " " && @request.auth.temp_permissions.patienten.until > @now) || payload.mannschaft.tf.id = @request.auth.id || payload.mannschaft.m1.id = @request.auth.id || payload.mannschaft.m2.id = @request.auth.id || payload.mannschaft.m3.id = @request.auth.id || payload.sanitaetsdienst.schreiber ~ @request.auth.id || (payload.absender.id = @request.auth.id && payload.absender.status = absender_status && (absender_status = "bestaetigt" || absender_status = "nicht_bestaetigt" || (absender_status = "ausstehend" && payload.absender.zurueckgewiesen.id != @request.auth.id)))) && @request.body.organization_id:isset = false
```

**patients.deleteRule**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.auth.organization_id != "" && organization_id = @request.auth.organization_id && @request.auth.supervisor = true
```

- Mannschaft und Verfasser sind dieselben wie in Unitas unter „Meine Protokolle“ (`istMeinProtokoll` in
  `src/lib/formular/absender.ts`); bisher filterte dort nur der Browser. Die Kennungen in `payload.mannschaft` und
  `payload.absender` setzt nur der Server (`besatzungAufloesen`, `pb_hooks/formular-regeln.js`). Den Verfasser glaubt die
  Regel nur, wenn das Feld `absender_status` dasselbe sagt.
- Wartet ein Protokoll auf die Unterschrift, liest es außer den Berechtigten nur, wer unterschreiben soll; nach „Das war
  ich nicht“ auch diese Person nicht mehr. Die Mannschaft liest ab der Unterschrift.
- Wird jemand aus der Mannschaft genommen, liest er das Protokoll nicht mehr; wer dazukommt, liest es sofort.
- Protokolle ohne Konto-Kennung (ältere, oder ohne Konto geschrieben): nur Berechtigte. Unitas zeigte sie auch bisher
  niemandem in der eigenen Liste. Das Skript nennt vor dem Setzen, wie viele es sind.
- Ein fehlendes JSON-Feld ist für PocketBase null, nicht leer: `… = ""` träfe dort nie, `… != ""` immer. Deshalb
  `zurueckgewiesen.id != @request.auth.id` (zurückweisen kann nur die genannte Person selbst).

**patients.createRule**: unverändert leer (öffentlich), siehe „Öffentliche Formulare: später schließen“.

**access_logs.createRule**: gesperrt (null). Das Zugangsprotokoll schreibt nur noch der Server
(`pb_hooks/patientenzugang.pb.js`, als Superuser, ohne Regel). Das Skript schließt es nur, wenn `POST
/api/responda/patientenzugang` mit einem ungültigen Code 404 **mit** `grund` antwortet; sonst (auch bei 429) bleibt
genau diese Regel stehen.

Das Skript ändert eine Regel nur, wenn sie (bis auf Leerzeichen außerhalb von Anführungszeichen) genau den Stand
aus Produktion hat, die erste Fassung vom 19.12.2026 (jedes Mitglied liest alles) oder die zweite vom 25.12.2026 (noch ohne
Mitschreibende im Sanitätsdienst); sonst ACHTUNG, und sie bleibt
stehen. Vorher prüft es, dass `users` die Felder `organization_id`, `role`, `supervisor`, `disabled`, `expires_at`,
`permissions` und `temp_permissions` hat und `patients` die Felder `payload` (JSON) und `absender_status` (sonst ändert
es nichts).

**Wer liest und ändert** (nach Punkt 2):

| Wer | Lesen (List, View) | Ändern | Löschen |
|---|---|---|---|
| Verfasser und eingetragene Mannschaft (aktives Konto der eigenen Organisation, nicht abgelaufen, keine Teilnehmenden) | ihre Protokolle | ihre Protokolle, ohne die Organisation zu wechseln; bis wann, regelt die App wie bisher (24 Stunden, Nachbearbeitung, Rückfragen) | nein |
| Sanitätsdienst: wer am Fall mitgeschrieben hat (gleiche Bedingungen an das Konto) | diese Protokolle | bis zur Freigabe, höchstens 24 Stunden; ohne Freigabe, Besatzung und Einsatznummer | nein |
| Leitung, Recht `patienten` (auch befristet) | alle Protokolle der Organisation | wie oben | nein |
| Supervisor | alle Protokolle der eigenen Organisation | wie oben | ja, nur in der eigenen Organisation |
| Alle anderen Mitglieder, auch „Einsätze verwalten“ und Rolle `mpg` | nein | nein | nein |
| Teilnehmende, deaktivierte oder abgelaufene Konten, Konten ohne Organisation | nein | nein | nein |
| Ohne Anmeldung | nein (auch nicht Protokolle ohne Organisation) | nein | nein |
| Superuser | alles | alles | alles |

Protokolle ohne Organisation sieht danach nur der Superuser (Zahl in `scripts/patienten-pruefen.py`; in PocketBase
zuordnen). In der Verwaltung (`src/pages/patienten/Patienten.tsx`) steht „Löschen“ nur beim Supervisor; „gelöscht“
kommt ins Zugriffsprotokoll erst, wenn der Server gelöscht hat, und beim Löschen nach Aufbewahrungsfrist zählt und
meldet die Seite, was nicht gelöscht wurde.

**Wege ohne Anmeldung** an Patientendaten danach: nur `POST /api/responda/patientenzugang` (Code, Geburtsdatum,
Sperre, Bremse; siehe oben) und das Anlegen eines Protokolls (`patients` Create, öffentlich bis nach dem 31.01.2027,
und die Routen der öffentlichen Formulare). Die Seite `/p/:code` (`src/pages/public/PatientView.tsx`) liest nichts
mehr selbst und schreibt kein Zugangsprotokoll. `organizations` bleibt öffentlich lesbar; Filter über Verweise
darüber sperrt der Hook (nächster Abschnitt).

**Owner-Befehle in Reihenfolge** (auf dem Server, nach dem Zusammenführen nach `main`):
```
cd /opt/responda-quelle && git pull
cp pb_hooks/patientenzugang.pb.js pb_hooks/patientenzugang-regeln.js /opt/pb_hooks/ && systemctl restart pocketbase
python3 scripts/patienten-pruefen.py              # liest nur: Route, Sperre der Verweise, Regeln, Aufbau, Zahlen
python3 scripts/patienten-regeln.py               # zeigt alt → neu (wörtlich), ändert nichts
python3 scripts/patienten-regeln.py anwenden      # Sicherung ~/patienten-regeln-vorher-<Zeit>.json, dann setzen
python3 scripts/patienten-pruefen.py              # erneut prüfen: „ok … nur mit Anmeldung“, „Regeln wie in … (Punkt 2)“
```
`formular-regeln.js` muss in `/opt/pb_hooks` liegen (liegt dort seit den öffentlichen Formularen).

**Rücknahme**:
```
python3 scripts/patienten-regeln.py zurueck ~/patienten-regeln-vorher-<Zeit>.json
```
Stellt nur zurück, was heute noch so steht, wie das Skript es gesetzt hat; was seitdem jemand anders geändert hat,
bleibt (ACHTUNG). Die Sperre der Verweise im Hook bleibt davon unberührt; sie zurückzunehmen hieße, die Fassung vor
Punkt 2 aus git nach `/opt/pb_hooks` zu kopieren (`git log --oneline -- pb_hooks/patientenzugang.pb.js`) und
PocketBase neu zu starten — nicht empfohlen, solange `organizations` öffentlich ist.

**Geprüft** (19.12.2026) gegen ein lokales PocketBase 0.23.4 mit `organizations` (öffentlich), `users` (Felder wie in
Produktion), `patients` und `access_logs` mit **genau** den Produktionsregeln, `organization_id` in `patients` einmal
als Relation und einmal als Text, Hook geladen, nur erfundene Testdaten:
- Vorher (alter Hook, Relation): ohne Anmeldung verriet `organizations?filter=patients_via_organization_id.payload
  ?~ "Erika"` bzw. `?~ "1980-02"`, welche Organisation ein solches Protokoll hat; ein angemeldetes Konto einer
  fremden Organisation ebenso über `patients_via_organization_id.id != ""`. Mit Produktionsregeln lasen ohne Anmeldung
  das Protokoll ohne Organisation (List, View, Update), Teilnehmende, deaktivierte und abgelaufene Konten alles ihrer
  Organisation, ein Mitglied konnte die Organisation eines Protokolls wechseln, und `access_logs` ließ sich ohne
  Anmeldung anlegen.
- Skript: anzeigen, `anwenden` (Sicherung, dann PATCH), `zurueck` (eine inzwischen von Hand geänderte Regel blieb
  stehen), erneut `anwenden`; eine Regel mit anderen Leerzeichen zählt als Produktionsstand.
- Nachher mit echten Anmeldungen: ohne Anmeldung nichts (List, View, Update, Delete, auch das Protokoll ohne
  Organisation; `access_logs` anlegen 403; Verweis-Filter 400); Teilnehmende, deaktivierte, abgelaufene Konten,
  Konten ohne Organisation und fremde Organisation nichts von Organisation A; Rolle `mpg` und Mitglieder löschen nicht
  (404); ein Mitglied liest und ändert wie bisher, die Organisation wechseln kann es nicht (404); der Supervisor löscht
  (204). Die Route schreibt `access_logs` selbst (`dob_failed`, dann `granted`, ohne Namen); ungültiger Code 404 mit
  `grund`.
- Kurz auch gegen 0.40.5 (Relation): derselbe Durchlauf, alle Fälle wie erwartet.
- `node scripts/hooks-rauchprobe.mjs` auf 0.23.4 und 0.40.5 (Fall 9: Verweis-Filter → 400 `patientenpfad`).

**Geprüft** (25.12.2026) mit `node docs/entwuerfe/patienten/pruefung.mjs <pocketbase> <port>` (alle Hooks, erfundene
Daten, 72 Prüfungen, bestanden auf 0.23.4, 0.28.4 und 0.40.5): von allen drei Ausgangslagen aus setzen und zurück;
untergeschobene Liste der Mitschreibenden öffnet nichts; je Protokoll, wer von 16 Konten es einzeln und in der Liste sieht; bearbeiten durch Verfasser und Teamführer, Mannschaft
wechseln, freigeben, Rückfrage und Antwort danach, Nachbearbeitung, archivieren; Unterschrift ausstehend,
nachgereicht, „Das war ich nicht“, ohne Unterschrift abgeschlossen; ältere Protokolle; Löschen; Live-Meldungen.

In der App dazu: Die Seite Patienten öffnet nur für Berechtigte (sonst Hinweis auf Unitas), die Glocke zählt für alle
anderen nur eigene Protokolle, die sie noch bearbeiten können, und der Einsatz zeigt ohne Berechtigung „Eigene
Protokolle“.

### Filter über Verweise

Ist `organization_id` in `patients` eine Relation, hat jede Organisation den Rückverweis
`patients_via_organization_id`. PocketBase 0.23.4 prüft bei Filtern, Sortierung und `expand` über Rückverweise,
Relationen mit Punkt und `@collection` die Regeln der Zielsammlung nicht. Über die öffentliche Sammlung
`organizations` ließ sich so ein Protokoll ohne Anmeldung Zeichen für Zeichen erraten (`?~` trifft, sobald eins
passt); die Regeln von `patients` helfen dagegen nicht.

`pb_hooks/patientenzugang.pb.js` lehnt solche Wege für alle außer dem Superuser ab (400, `grund: "patientenpfad"`),
Rechnung mit Prüffällen in `pb_hooks/patientenzugang-regeln.js` (`src/lib/__tests__/patientenPfad.test.ts`):
- als `routerUse`-Middleware **vor** der Abfrage, für alle Anfragen unter `/api/collections/…` (Listen, Einzelabruf,
  Anlegen und Ändern mit `expand`, Anmeldung) und die Teile eines `POST /api/batch`. `onRecordsListRequest` läuft auf
  0.23.4 erst nach der Abfrage; schon die Dauer verriete dort einen Treffer. Es bleibt als Netz.
- `onRealtimeSubscribeRequest`: die Optionen jedes Themas (`query.filter`, `query.expand`, …). Nicht sauber lesbare
  Themen lehnt der Hook ab (anderes als sichtbares ASCII, kaputtes `%`, ungültiges UTF-8, Optionen kein JSON-Objekt,
  zu tief, länger als 4096 Zeichen): Go nimmt ungültiges UTF-8 an und liest `\u005f` als `_`; darüber ging ein Filter
  durch, der im rohen Text nicht zu sehen war. Geprüft werden alle Schlüssel und Werte aller Optionen (Go liest
  `query` ohne Rücksicht auf Groß und Klein). Die Optionen müssen außerdem genau so geschrieben sein, wie
  `JSON.stringify` sie schreibt (so macht es das SDK): Bei doppelten Schlüsseln (`{"query":{"filter":…},"query":{}}`)
  liest JavaScript nur den letzten, Go legt beide zusammen; damit ging am 25.12.2026 noch ein Filter durch.
- Einsatzdoku- und Einladungs-Hook lesen Realtime-Themen seit dem 25.12.2026 ebenso (`themaText`: Prozent-Zeichen Byte
  für Byte, `\uXXXX` aufgelöst) und lösen die Kennung der Sammlung in den Namen auf. Vorher ließen sich über
  `einsatz\u005fid.adresse` oder `pbc_…/*` Adressen, Lernkonzepte und Fahrer erfragen (sechs Lücken, nachgestellt).
- Batch: Adressen der Teile in jeder Schreibweise der Schlüssel (`REQUESTS`, `Url`, `requests.0.url`). Scheitert die
  genaue Prüfung, sperrt eine grobe nach dem Text weiter Rückverweise und `@collection` (`grobGesperrt`).
- Erkannt: Rückverweise auf eine geschützte Sammlung (auch über die Kennung der Sammlung, Groß/Klein egal, auch wie
  Go „ſ“ als „s“ liest, mit `:length`), `@collection.<geschützt>` (auch mit Alias), Relationen mit Punkt in eine
  geschützte Sammlung (über mehrere Stufen, ab `@request.auth` und `@request.body`), jedes Segment in `expand`.
  Geschützt sind `patients`, `access_logs`, `patient_docs_nacherfassung`, `audit_logs`, alle `sanitaet_*` und jede
  Sicht, deren Abfrage eine davon nennt (auch über andere Sichten). Der Aufbau der Sammlungen wird je JS-Umgebung
  30 Sekunden gehalten und nur gelesen, wenn ein Wert einen Punkt, einen Rückverweis oder `expand` enthält.
- Die App darf weiter: Filter auf `payload.einsatz_nr`, Zeitpunkte, eigene Felder, Relationen ohne Patientendaten
  (`expand=user_id` in `einsatz_personen`), `fields`, Realtime wie das SDK (`sammlung/*?options={"query":{}}`, auch mit
  `requestKey`).
- Auf 0.23.4 kommt ein Fehler der Abfrage hinter `e.next()` als Ausnahme zurück: `e.next()` steht im Hook nie in
  `try` (sonst sperrte er bei einem ungültigen Filter den Superuser; Probe 19.12.2026).
- Die Einsatz-Ansicht (`src/pages/einsaetze/detail.tsx`) lädt Protokolle nur mit `fields`
  (`protokollFelder` in `src/pages/einsaetze/logik.ts`: id, status, created, `payload.einsatz_nr`, `payload.unit`,
  `payload.mannschaft`, `payload.mannschaft_tf`/`_1`/`_2`/`_3`; Vor- und Nachname nur mit `darfPatientennamen`). Ein
  payload, der als Text gespeichert ist (doppelt kodiert), kommt trotz `fields` ganz an (PocketBase wählt nur in
  Objekten aus); die Seite kürzt ihn sofort, `scripts/patienten-pruefen.py` zählt solche Protokolle.

### Weitere Sammlungen mit Patientendaten

- `patient_docs_nacherfassung` (Nacherfassungen) und `audit_logs` (Zugriffe der Verwaltung; `record_title` trägt
  den Namen des Patienten): Regeln in Produktion noch unbekannt. `scripts/patienten-pruefen.py` zeigt sie samt
  Warnungen (ohne Anmeldung, ohne Organisationsprüfung, ohne `disabled`/`expires_at`/Teilnehmende, leere
  Organisation) und Zahlen; daraus entsteht das Härten wie bei `patients`. Bis dahin nicht angefasst.
- `access_logs`: alte Einträge des früheren Wegs der Seite `/p/:code` tragen `patient_name`; der Server schreibt nie
  einen Namen. Zahl in `scripts/patienten-pruefen.py`; sie bleiben bis zur Löschfrist (Owner).
- `sanitaet_*` (Sanitätsdienst, ab P4): alle API-Regeln gesperrt, nur über Routen; Verweise darauf sperrt der Hook
  schon jetzt.
- Sichten (view), deren Abfrage eine dieser Sammlungen nennt: zeigt `scripts/patienten-pruefen.py` mit ihren Regeln.
- Relationen von und zu diesen Sammlungen und der Typ von `organization_id` je Sammlung: ebenfalls im Prüfskript
  (Abschnitt 3).

### Offen (Owner)

- Regeln von `patient_docs_nacherfassung` und `audit_logs` nach der Ausgabe von `scripts/patienten-pruefen.py`; beide
  tragen Patientennamen, Ziel nach der Entscheidung vom 25.12.2026: nur Berechtigte in Patienten.
- Protokolle mit payload als Text (doppelt kodiert) als Objekt speichern; Protokolle ohne Organisation zuordnen.
- Alte Einträge in `access_logs` mit Namen: bis zur Löschfrist lassen oder leeren.
- `patients.createRule` schließen nach dem 31.01.2027 (siehe nächsten Abschnitt).

## Öffentliche Formulare: später schließen

Noch **nicht** ausführen. Erst, wenn keine alten App-Stände mehr direkt anlegen (frühestens nach
dem 31.01.2027, dem Enddatum des alten Wegs in der App, `ALTER_SERVER_BIS`) und im Log keine
direkten Anlagen mehr auftauchen:

1. Create-Regel von `patients`, `product_outputs`, `mpg_defect_reports` und `form_submissions`
   auf **gesperrt** (Schloss, null). Dann legt nur noch der Server über die Routen an. Vorher die
   bisherigen Werte notieren.
2. Danach erst, mit eigenen Routen: List/View von `inventory_items` und
   `inventory_locations` (Artikelliste der Produktausgabe), List/View von `mpg_devices`
   (Geräteliste der Defektmeldung).

Rücknahme: die notierten Regeln wieder eintragen.

## Hub und Hinweise

Der Hub merkt sich am Konto, welche Apps jemand sehen will (App-Auswahl), und „Neu in Responda“
zeigt jedem Benutzer nach einem Update einmal eine kurze Info des Supervisors. Dafür zwei neue
Felder an `users` und die neue Sammlung `responda_hinweise`. Schritte in der richtigen
Reihenfolge: `docs/hub-und-hinweise-einfuehrung.md`. Die App läuft schon vorher (Rückhalt auf dem
Gerät, ohne Sammlung erscheint kein Hinweis).

### users: hub_apps und hinweis_gesehen_am

| Feld | Typ | Inhalt |
|---|---|---|
| `hub_apps` | JSON, nicht Pflicht, Max size 4000 | `{ "ausgeblendet": [...], "reihenfolge": [...] }`: App-IDs aus `src/lib/apps.ts`. Ausgeblendete statt sichtbarer Liste, damit neu erteilte Apps von selbst erscheinen (`src/lib/hubApps.ts`) |
| `hinweis_gesehen_am` | Date, nicht Pflicht | `veroeffentlicht_am` des zuletzt bestätigten Hinweises (`src/lib/hinweise.ts`) |

**Keine Regeländerung nötig.** Die Update-Regel aus „users: Rechte vergeben nur
Verantwortliche“ (Fassung mit `zusatzrollen`) erlaubt im eigenen Zweig
(`id = @request.auth.id && …`) alles außer einer **Sperrliste** heikler Felder: `permissions`,
`temp_permissions`, `role`, `supervisor`, `organization_id`, `disabled`, `expires_at`,
`permissions_migrated`, `zusatzrollen`. `hub_apps` und `hinweis_gesehen_am` stehen nicht darauf:
Jeder darf sie an sich selbst schreiben (wie heute schon `einfuehrung`), mit aktivem Konto (die
Bedingung vorn in der Regel). Fremde Konten ändern wie bei jedem Feld nur Admin und Verwalter
(eigene Organisation) und der Supervisor. Der Hook `pb_hooks/mitglieder-namen.pb.js` prüft beim
Ändern nur den Namen. Harmlos: Wer sich selbst Unsinn in die Felder schreibt, ändert nur seinen
eigenen Hub bzw. sieht einen Hinweis nicht. Steht noch die Übergangsregel, gilt dasselbe (gleicher
eigener Zweig).

Ohne die Felder verwirft PocketBase die Werte still; die App merkt sich Auswahl und Bestätigung
dann nur auf dem Gerät (`hub_wahl_<id>`, `hinweis_gesehen_<id>`). Diese Merker überstehen das Abmelden
(Owner, 22.11.2026: der bestätigte Hinweis kam nach jedem Anmelden wieder; `geraeteMerkerBleibt` in
`src/lib/hinweise.ts`), und eine Bestätigung, die nur auf dem Gerät steht, trägt die App beim nächsten
Öffnen ins Konto nach, sobald das Feld da ist (`kontoNachtragen`). Felder anlegen und prüfen (auch, dass
sie nicht versteckt sind, sonst liest die App sie nie): `python3 scripts/hinweise-einrichten.py`. Fehlt
`hinweis_gesehen_am`, sagt es der Reiter „Hinweise“ auf der Supervisor-Seite. Mit Feld steht eine Änderung der
App-Auswahl, die noch nicht im Konto ist (ohne Netz), gekennzeichnet auf dem Gerät
(`hub_wahl_<id>` und `hub_wahl_offen_<id>`): Sie gilt dort vor dem Kontowert und wird beim
nächsten Öffnen des Hubs, wenn das Netz wiederkommt oder die App wieder in den Vordergrund kommt,
ins Konto geschrieben. Die letzte Änderung gewinnt. Beim Abmelden leert die App den
Gerätespeicher: Ohne Felder geht die Auswahl dann verloren, und ein schon bestätigter Hinweis
kann noch einmal erscheinen.

### responda_hinweise: API-Regeln

Neue Sammlung, Typ **Base**, Name `responda_hinweise`:

| Feld | Typ | |
|---|---|---|
| `titel` | Plain text | Nonempty, Max length 120 |
| `text` | Plain text | Max length 5000. Absätze mit Leerzeile, Aufzählung mit „- “, kein HTML (die App zeigt ihn nur als Text) |
| `veroeffentlicht` | Bool | |
| `veroeffentlicht_am` | Date | beim ersten Veröffentlichen gesetzt, nach der **Serverzeit**, bleibt danach |
| `erstellt_von` | Plain text | Max length 120, Name des Supervisors, sonst „Supervisor“; nie die E-Mail. Die App zeigt es nur in der Verwaltung, lesbar ist es aber für jeden Angemeldeten (siehe unten) |
| `created`, `updated` | Autodate | wie PocketBase sie anlegt, nicht löschen: `updated` liefert beim Veröffentlichen die Serverzeit |

Hinweise gelten für alle Organisationen (Betreiber-Info nach Updates). Lesen dürfen angemeldete
Benutzer nur veröffentlichte, der Supervisor alle; schreiben nur der Supervisor mit aktivem Konto;
löschen nur Unveröffentlichtes (ein veröffentlichter Hinweis wird zurückgezogen, nicht gelöscht).

**List/Search**
```
@request.auth.id != "" && (veroeffentlicht = true || @request.auth.supervisor = true)
```

**View**
```
@request.auth.id != "" && (veroeffentlicht = true || @request.auth.supervisor = true)
```

**Create**
```
@request.auth.id != "" && @request.auth.supervisor = true && @request.auth.disabled != true
```

**Update**
```
@request.auth.id != "" && @request.auth.supervisor = true && @request.auth.disabled != true
```

**Delete**
```
@request.auth.id != "" && @request.auth.supervisor = true && @request.auth.disabled != true && veroeffentlicht != true
```

Ohne Anmeldung: Liste leer, Ansicht 404. Ohne eingetragene Regel (Schloss) sieht nur der Superuser
etwas; die App zeigt dann keinen Hinweis und der Supervisor bekommt beim Laden eine Ablehnung.

List und View geben bei veröffentlichten Hinweisen **alle Felder** heraus, auch `erstellt_von`, an
jeden angemeldeten Benutzer aller Organisationen. Die App schreibt dort deshalb nur den Namen des
Supervisors (ohne Namen „Supervisor“), nie seine E-Mail, und das Blatt „Neu in Responda“ fragt nur
`id,titel,text,veroeffentlicht,veroeffentlicht_am` ab.

**Datum nach der Serverzeit.** Welcher Hinweis der neueste ist und wer ihn schon gesehen hat,
entscheidet allein `veroeffentlicht_am`. Ginge die Uhr des Supervisor-Geräts vor, verdeckte ein zu
spät datierter Hinweis jeden späteren. Die Verwaltung veröffentlicht deshalb in zwei Schritten:
erst speichern (in der Liste ohne Änderung), dann `veroeffentlicht: true` mit
`veroeffentlicht_am` = Serverzeit. Die Serverzeit kommt aus `updated` der ersten Antwort (PocketBase
setzt `updated` bei jedem Speichern neu, auch ohne Änderung; geprüft mit 0.28.4 und 0.40.5). Geht
die Uhr des Geräts mehr als 2 Minuten falsch, sagt die Verwaltung das. Ohne `updated` gilt die
Geräte-Uhr.

### Geprüft

Gegen **PocketBase 0.28.4 und 0.40.5** mit den Regeln aus diesem Abschnitt (gelesen aus dieser
Datei) und der Update-Regel von `users` aus „users: Rechte vergeben nur Verantwortliche“: **67
Prüfungen je Version, alle bestanden**. Geprüft: Liste, Ansicht und Filter auf Entwürfe ohne
Anmeldung, als Mitglied, als Leitung (kein Supervisor) und als Supervisor; Anlegen, Ändern,
Veröffentlichen und Löschen (Entwurf, veröffentlicht, zurückgezogen) für alle, dazu ein gesperrter
Supervisor mit noch gültigem Token und Löschen per Batch; Titel leer, 121 Zeichen, 120 Umlaute,
Text 5001 Zeichen. An `users`: eigenes `hub_apps` und `hinweis_gesehen_am` schreiben ja, fremdes
nein, zusammen mit `permissions` nein, `hub_apps` über 4000 Bytes nein, Leitung für ein Mitglied
der eigenen Organisation ja; ohne die Felder 200 mit still verworfenen Werten; ohne Sammlung 404.
Dazu die Browserprobe (gebaute App gegen 0.40.5, Abschnitte 34 bis 37, 103 Prüfungen): Supervisor
→ Hinweise, das Blatt nach dem Login und ohne Login, nach der Einführung, in der Lernbar, nur der
neueste, einmal (auch nach Ab- und Anmelden), neue Konten ohne Blatt, HTML bleibt Text, ohne Feld
am Konto (Gerät), ohne Sammlung und ohne Netz kein Blatt und kein Fehler; Supervisor-Gerät mit
einen Tag vorgehender Uhr (Datum nach der Serverzeit, Satz zur Uhr), Konto ohne Namen
(`erstellt_von` = „Supervisor“), das Blatt fragt nur seine Felder ab.

## hub_notifications: Mitteilungen

Die Mitteilung der Organisation steht oben im Blatt hinter der Glocke im Hub und geht seit dem
Push-Paket auch als Push-Benachrichtigung an alle aktiven Konten der Organisation, auch an
Teilnehmende (Owner, 15.11.2026). Sie ist Pflicht (lässt sich nicht abschalten), kommt in der
Voreinstellung auch in der Ruhezeit und ist von der Drossel ausgenommen. Wer anlegen darf, könnte
also einer ganzen Organisation nachts eigenen Text schicken. Deshalb gilt (Owner 12.3):

- **Supervisor**: jede Organisation (wie bisher in `supervisor-dashboard.html`).
- **Leitung** (Rolle `admin` in `role`, aktives Konto): nur die **eigene** Organisation, in der App
  unter Benachrichtigungen → Für die Organisation festlegen → „Mitteilung an die Organisation“.
  Höchstens **3 neue Mitteilungen je Organisation in 24 Stunden** (der Supervisor ist ausgenommen).
- Titel höchstens **120**, Text höchstens **1000** Zeichen, nur Text, kein HTML.

Die Sammlung gibt es schon (Felder `title`, `message`, `type`, `organization_id`, `active`,
`created_by`); ihre Regeln standen bisher nirgends im Repo. Neu einzutragen (*Collections →
hub_notifications → Zahnrad → API Rules*; die alten Regeln vorher notieren):

**List/Search**
```
@request.auth.id != "" && (@request.auth.supervisor = true || organization_id = @request.auth.organization_id)
```

**View**
```
@request.auth.id != "" && (@request.auth.supervisor = true || organization_id = @request.auth.organization_id)
```

**Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && (@request.auth.supervisor = true || (@request.auth.role = "admin" && @request.body.organization_id = @request.auth.organization_id))
```

**Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && (@request.auth.supervisor = true || (@request.auth.role = "admin" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)))
```

**Delete**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && (@request.auth.supervisor = true || (@request.auth.role = "admin" && organization_id = @request.auth.organization_id))
```

(setzt `disabled` und `expires_at` an `users` voraus, wie die MPG-Regeln)

**Der Hook schützt auch ohne diese Regeln.** `pb_hooks/push.pb.js` prüft Anlegen, Ändern und
Löschen vor dem Speichern selbst (`onRecord…Request`, unabhängig von den Regeln): nur Superuser,
Supervisor oder Leitung der eigenen Organisation mit aktivem Konto; sonst 403 „Mitteilungen der
Organisation schicken nur der Supervisor und die Leitung der eigenen Organisation.“ Nur der Hook
hält die Drossel der Leitung (darüber 429 „Höchstens drei Mitteilungen je Organisation in 24
Stunden. Die nächste geht in … wieder.“), die Längen und „nur Text“ (400) und prüft, dass die
Organisation existiert (400). `created_by` setzt der Hook beim Anlegen auf das angemeldete Konto
und hält es beim Ändern fest (`supervisor-dashboard.html` setzt es weiter selbst; der Hook
überschreibt es mit derselben Kennung, das ist unschädlich). Wieder aktivieren (`active` von
false auf true) schickt erneut Push und zählt bei der Leitung in die Drossel; Zurückziehen ist
`active: false` (die App) oder Löschen (Supervisor-Seite). Die Regeln oben verhindern zusätzlich,
dass Mitglieder überhaupt etwas schreiben, falls `push.pb.js` einmal fehlt.

Die Diagnose (`GET /api/responda/push/diagnose`, Abschnitt „Push-Benachrichtigungen“) zeigt die
tatsächlichen Regeln und warnt, wenn die Create- oder Update-Regel offen (leer) ist.

### Geprüft

Gegen **PocketBase 0.28.4 und 0.40.5** mit den fünf Regeln oben (gelesen aus dieser Datei), je
Version einmal **nur mit den Regeln** (ohne `push.pb.js`) und einmal mit Regeln und Push-Hooks:
**184 Prüfungen, alle bestanden** (44 bzw. 48 je Lauf). Geprüft: Liste und Ansicht ohne Anmeldung,
als Mitglied, Teilnehmerin, Leitung der eigenen und einer anderen Organisation und als Supervisor
(nur eigene Organisation, Supervisor alle; Entwürfe der eigenen Organisation sichtbar); Anlegen,
Ändern (Titel, Zurückziehen, Aktivieren, in eine andere Organisation verschieben) und Löschen für
Mitglied, Teilnehmerin, Lager-Rolle, Leitung (eigene und fremde Organisation, ohne
`organization_id`, gesperrt mit noch gültigem Token, abgelaufen) und Supervisor (auch aus einer
anderen Organisation); Anlegen per Batch als Mitglied und als Leitung für eine fremde
Organisation. Mit Hook zusätzlich: `created_by` gefälscht wird überschrieben, Titel 121 Zeichen und
HTML 400. Drossel, Längen und Push an die Organisation prüft die Hook-Prüfung des Push-Pakets
(Abschnitt „Push-Benachrichtigungen“, Geprüft).

## Push-Benachrichtigungen

Responda schickt auf Wunsch Push-Benachrichtigungen auf Telefon, Tablet und Rechner (Web Push).
Wer was bekommt, entscheidet PocketBase (Hooks `push*.js`); verschlüsselt und gesendet wird in
einem eigenen kleinen Dienst auf demselben Server (`dienste/push`, nur `127.0.0.1:8095`), weil
die JavaScript-Umgebung von PocketBase die nötige Kryptographie nicht kann. **Push ist keine
Alarmierung.** Schritte in der richtigen Reihenfolge: `docs/push-einfuehrung.md`; der Dienst
selbst: `dienste/push/README.md`.

### Sammlungen

Drei neue Sammlungen, Typ **Base**. **Alle fünf API-Regeln gesperrt lassen** (Schloss, null):
Gelesen und geschrieben wird nur über die Hooks und Routen. So kann niemand ein Gerät für eine
fremde Person anmelden, fremde Einstellungen lesen oder Merker fälschen. `created` und `updated`
(Autodate) jeweils stehen lassen.

**`push_geraete`** (ein Datensatz je angemeldetem Gerät)

| Feld | Typ | Einstellung |
|---|---|---|
| `user_id` | Plain text | Nonempty, Max length 30 |
| `organization_id` | Plain text | Max length 30 |
| `endpoint` | Plain text | Nonempty, Max length 1000 |
| `endpoint_hash` | Plain text | Nonempty, Max length 64 |
| `p256dh` | Plain text | Nonempty, Max length 200 |
| `auth` | Plain text | Nonempty, Max length 100 |
| `geraet` | Plain text | Max length 80 |
| `gemeldet_am` | Date | |

```sql
CREATE UNIQUE INDEX idx_push_geraete_hash ON push_geraete (endpoint_hash)
CREATE INDEX idx_push_geraete_user ON push_geraete (user_id)
```

**`push_warteschlange`** (zurückgehaltene Benachrichtigungen: Ruhezeit, Drossel, Wiederholung).
Speichert nur Anlass und Kennungen, **nie Text**; der Text entsteht erst beim Zustellen.

| Feld | Typ | Einstellung |
|---|---|---|
| `user_id` | Plain text | Nonempty, Max length 30 |
| `organization_id` | Plain text | Max length 30 |
| `anlass` | Plain text | Nonempty, Max length 40 |
| `kontext` | JSON | Max size 1000 |
| `schluessel` | Plain text | Nonempty, Max length 64 |
| `grund` | Plain text | Max length 20 |
| `faellig_am` | Date | Nonempty |
| `versuche` | Number | |
| `lauf` | Plain text | Max length 20 |
| `buendel` | Plain text | Max length 40 |

```sql
CREATE INDEX idx_push_ws_faellig ON push_warteschlange (faellig_am)
CREATE INDEX idx_push_ws_user ON push_warteschlange (user_id)
CREATE INDEX idx_push_ws_lauf ON push_warteschlange (lauf)
```

**`push_merker`** (was schon gemeldet ist, Läufe, Grabsteine abgemeldeter Geräte)

| Feld | Typ | Einstellung |
|---|---|---|
| `schluessel` | Plain text | Nonempty, Max length 200 |
| `art` | Plain text | Nonempty, Max length 40 |
| `organization_id` | Plain text | Max length 30 |
| `wert` | JSON | Max size 2000 |
| `bis` | Date | |

```sql
CREATE UNIQUE INDEX idx_push_merker_schluessel ON push_merker (schluessel)
CREATE INDEX idx_push_merker_org_art ON push_merker (organization_id, art)
CREATE INDEX idx_push_merker_bis ON push_merker (bis)
```

Die eindeutigen Indizes sind Teil der Logik (jede Nachricht genau einmal, ein Gerät nur einmal):
ohne sie keine Push.

### Neue Felder an users und organizations

| Sammlung | Feld | Typ | Einstellung |
|---|---|---|---|
| `users` | `push_einstellungen` | JSON | **Hidden** an, nicht Pflicht, Max size 2000 |
| `organizations` | `push_anlaesse` | JSON | **Hidden** an, nicht Pflicht, Max size 1000 |

**Keine Regeländerung an `users` oder `organizations`.** Versteckte Felder liefert PocketBase nicht
aus und verwirft sie beim Schreiben über die API still (geprüft mit 0.28.4 und 0.40.5). Schreiben
geht nur über die Routen unten, und die schreiben nur diese eine Spalte (nie den ganzen
Datensatz, damit eine gleichzeitige Sperre durch die Leitung nicht verloren geht). Vergisst man
„Hidden“, setzt `push.pb.js` beide Felder bei jeder Änderung über die API (nicht Superuser) auf
den gespeicherten Wert zurück; die Diagnose warnt dann, weil Ruhezeiten lesbar wären
(`organizations` ist öffentlich lesbar).

Fehlt der Eintrag, gilt die Voreinstellung: alle Anlässe an, Ruhezeit 22:00 bis 06:00 Uhr,
Mitteilungen auch in der Ruhezeit.

### Wer was bekommt

Nur aktive Konten (nicht gesperrt, nicht abgelaufen) der Organisation, Organisation aktiv, Modul
freigeschaltet, Anlass weder von der Organisation noch von der Person abgeschaltet (die Mitteilung
ist Pflicht), mindestens ein Gerät. Die Rechte bildet `darfAnlass` (`pb_hooks/push-regeln.js`)
genau nach den Regeln dieser Datei nach, damit niemand von etwas erfährt, das er über die API
nicht öffnen kann:

| Anlass | Wer (zusätzlich) |
|---|---|
| Mitteilung der Organisation | alle, auch Teilnehmende |
| Wartet auf deine Unterschrift | nur die Person, die unterschreiben soll |
| Neues Patientenprotokoll | Leitung, `patienten` (auch befristet im neuen Format), Supervisor; nicht Teilnehmende, nicht der Absender |
| MPG: Gerät gesperrt, Defekt, Prüfungen bald fällig | Zugang MPG und „MPG verwalten“ wie „MPG: API-Regeln“; nicht, wer gesperrt hat |
| Lager: unter Mindestbestand, abgelaufen, läuft bald ab, Produktausgabe | `lager` wie „Lager: API-Regeln“ oder Supervisor |
| Neue Einsendung | Supervisor, Leitung oder `dokumente` (wie `form_submissions`) |
| Neue CIRS-Meldung, CIRS überfällig | Supervisor oder **dauerhaftes** `dokumente` (die `cirs_reports`-Regel kennt keine befristeten Rechte); mit dauerhaftem `dokumente` auch Teilnehmende |
| Ausbildung: Zu- und Absagen | Supervisor oder dauerhaftes `ausbildungen_manage` |

Die Prüffälle `src/lib/__tests__/pushGleichlauf.test.ts` lesen die Regeln aus dieser Datei: Ändert
sich eine Regel, schlägt der Test an, und `darfAnlass` ist anzupassen. Für `patients` (List) und
`ausbildungen_termine_user` stehen die Regeln nicht im Repo; die Diagnose zeigt die echten. Für alle
Sammlungen `ausbildungen_*` und `lernbar_*` zeigt `python3 scripts/ausbildungen-pruefen.py` Felder und
Regeln und markiert, was nicht auf die eigene Organisation beschränkt ist (Owner, 23.11.2026: eine
Rückmeldung einer Organisation erschien bei allen). Die App filtert dort seit 23.11.2026 selbst nach
Organisation (Glocke im Hub, Verwaltung der Ausbildungen); die Sperre gehört aber in die Regeln.

Inhalt: Namen von Geräten, Formularen, Artikeln und Lagern nur aus den Stammdaten derselben
Organisation, nie aus Feldern, die der Client setzt. **Nie** Patientennamen oder anderes aus
Protokollen, nie der Text einer CIRS-Meldung oder eines Defekts, nie E-Mail-Adressen.

Was in der Ruhezeit oder hinter der Drossel wartet, prüft der Takt beim Zustellen neu (Konto,
Recht, Modul, Schalter der Organisation und der Person, Gegenstand); beim Wochenüberblick jede
Zeile für sich (`wocheZeilen`), es bleiben nur erlaubte Zahlen.

**Neues Passwort** (selbst gesetzt, über den Link oder vom Supervisor): PocketBase erneuert dabei
`tokenKey`, alle Anmeldungen der Person werden ungültig. `push.pb.js` löscht dann alle Geräte und
wartenden Einträge der Person, wie beim Löschen des Kontos; sonst bekäme ein verlorenes Telefon mit
der alten Anmeldung weiter Einzelheiten. Nach der nächsten Anmeldung meldet die App das Gerät still
wieder an. Meldet ein Gerät ein Abo mit einem alten Schlüssel (`409 schluessel_neu`), löscht die
Route den eigenen Eintrag dieses Abos.

### Hook-Dateien

Fünf Dateien nach `/opt/pb_hooks`:

| Datei | Inhalt |
|---|---|
| `push.pb.js` | nur Registrierung: Schutz der Mitteilungen, Schutz der versteckten Felder, Auslöser, Routen, Minutentakt `responda_push_takt` |
| `push-regeln.js` | reine Regeln (Rechte, Einstellungen, Zeit nach Europe/Berlin, Texte, Abo-Prüfung); Zwilling `src/lib/push/regeln.ts` |
| `push-fristen.js` | STK/MTK- und CIRS-Fristen für Morgen- und Wochenlauf (Port von `src/lib/mpg/fristen.ts` und `src/lib/cirs.ts`) |
| `push-versand.js` | Datenbank, Warteschlange, Dienst, Routen, Takt |
| `lager-regeln.js` | neue Fassung mit `lagerWarnungenDaten` (die Mail an die Leitung bleibt wörtlich gleich) |

Fehlt eine Sammlung, ein Feld oder die Umgebung, antworten die Routen 503 mit `fehlt` und die
Auslöser tun nichts (eine Warnung je Start); alles andere geht weiter wie vorher. Jeder Auslöser
ruft zuerst `e.next()` und fängt jeden eigenen Fehler.

Umgebung von PocketBase (Datei `/etc/responda/pocketbase-push.env`, root, 0600, erzeugt von
`dienste/push/schluessel-erzeugen.mjs`, eingebunden mit `systemctl edit`):

| Variable | Inhalt |
|---|---|
| `RESPONDA_PUSH_URL` | `http://127.0.0.1:8095` |
| `RESPONDA_PUSH_GEHEIMNIS` | gemeinsames Geheimnis mit dem Dienst (64 Hex-Zeichen, mindestens 32) |
| `RESPONDA_PUSH_SCHLUESSEL` | öffentlicher VAPID-Schlüssel (87 Zeichen); die Geräte abonnieren damit |

`RESPONDA_PUSH_TEST_HOSTS` und `RESPONDA_PUSH_TESTZEIT` nur in Prüfungen; im Betrieb warnt die
Diagnose, wenn eine davon gesetzt ist.

### Routen

Alle unter `/api/responda/push/`, Antworten JSON, Fehler als `{status, message, grund, …}`:

| Route | Wer | Was |
|---|---|---|
| `GET stand` | angemeldet, aktiv | eingerichtet, Dienst erreichbar, öffentlicher Schlüssel, eigene Geräte (ohne Endpoint und Schlüssel), Anlässe, die die Person bekommen kann, eigene Einstellungen, `darf_organisation`, `darf_mitteilung` |
| `POST geraet` | angemeldet, aktiv | Gerät anmelden (höchstens 10 je Person, 30 je Stunde) |
| `POST geraet/abmelden` | angemeldet | eigenes Gerät abmelden; ein anderes Gerät aus der Liste bekommt einen Grabstein (30 Tage), damit es sich nicht still wieder anmeldet |
| `POST einstellungen` | angemeldet, aktiv | eigene Anlässe und Ruhezeit (120 je Stunde) |
| `GET`/`POST organisation` | Leitung der eigenen Organisation (`admin`, `unitarii`, auch befristet im neuen Format) oder Supervisor für die eigene Organisation | Anlässe der Organisation |
| `POST probe` | angemeldet, aktiv | „Responda: Probe“ an alle eigenen Geräte (5 je 10 Minuten) |
| `GET diagnose` | nur Superuser | Sammlungen, Felder (versteckt?), Regeln von `hub_notifications` und der Quellen, Dienst (erreichbar, Schlüssel gleich), Warnungen als Sätze |
| `POST takt` | nur Superuser | den Minutentakt sofort ausführen |

Der Takt läuft jede Minute (`cronAdd`, auch `POST /api/crons/responda_push_takt`): Rückmeldungen
des Dienstes (abgemeldete Geräte löschen, nur bei 404 und 410), Warteschlange zustellen, Lager
prüfen, Morgenlauf ab 06:00 Uhr (STK/MTK überfällig, Lager abgelaufen, Aufräumen: Geräte, die sich
180 Tage nicht gemeldet haben, Einträge über 72 Stunden, Geräte gesperrter und gelöschter Konten),
Wochenüberblick montags ab 07:00 Uhr (deutsche Zeit).

### Rücknahme

Genau in dieser Reihenfolge, sonst entzieht iOS die Abos:

1. `push.pb.js` aus `/opt/pb_hooks` entfernen, PocketBase neu starten. Ab jetzt sendet niemand
   mehr; die übrigen `push-*.js` sind passive Module. `lager-regeln.js` in der neuen Fassung kann
   bleiben (die Mail ist gleich).
2. Dienst stoppen: `systemctl disable --now responda-push`.
3. Erst danach, wenn überhaupt, eine App ohne `sw-push.js` veröffentlichen. Nie einen Service
   Worker ohne Push-Teil ausliefern, solange der Server noch sendet (Prüffall in
   `src/lib/__tests__/pushSw.test.ts`).

Sammlungen und Felder können bleiben. Die Regeln von `hub_notifications` bleiben auch ohne Push
richtig (die Leitung kann dann Mitteilungen anlegen, bekommt aber keine Drossel: wer das nicht
will, Create und Update wieder auf den Supervisor beschränken).

### Geprüft

Stand 16.11.2026, alles nur mit erfundenen Testdaten auf Wegwerf-Servern:

- **Hook-Prüfung** gegen **PocketBase 0.28.4 und 0.40.5** mit allen Hooks und einem falschen Dienst:
  **771 von 771 je Version**. Darin: ohne Sammlungen, Felder und Geheimnis gehen Formulare, MPG,
  Lager und CIRS wie vorher; Gleichlauf von `push-regeln.js` in der JSVM gegen Node (418 Werte);
  Geräte (FCM, Apple, Mozilla, WNS, ungültige Endpoints, Testhost nur im Prüfbetrieb, höchstens 10,
  Grabstein, Schlüsselwechsel); jeder Anlass mit den erwarteten Empfängern, und jeder Empfänger
  liest den Gegenstand mit seinem eigenen Token über die API; MPG-Sperren mit den echten Plänen
  der App; Mitteilungen mit Leitung, Drossel und Längen; Datenschutz (in 232 Nachrichten kein
  Patientenname, kein CIRS- oder Freitext, kein „@“); Dienst hängt oder fehlt, Takt-Überlappung,
  Ruhezeit, Drossel, Obergrenze, Morgen- und Wochenlauf, Rückmeldungen mit 403. Gegenprobe ohne
  `push.pb.js`: 5 von 5 Schutzfällen schlagen an. Gemessen: Formular-Route bei hängendem Dienst
  rund 1020 ms, Batch mit drei Anlässen rund 1070 ms, danach unter 300 ms (Schutzschalter);
  `lagerWarnungenDaten` mit 20000 Buchungen 470 bis 750 ms.
- **Rauchprobe** (`scripts/hooks-rauchprobe.mjs`, auch in der CI): beide Versionen starten mit
  allen Hooks, Push-Routen und Push-Takt sind geladen.
- **Regeln von `hub_notifications`**: siehe dort, 184 Prüfungen.
- **Push-Dienst** (`dienste/push`, `npm test`): 66 Prüffälle.
- **vitest**: 2808 Prüffälle unter Node 22 und Node 20 (wie die CI), darunter
  `pushDreiwege.test.ts` (`urlSicher` in Server, App und Service Worker auf 500 Eingaben gleich,
  `HOSTS` in PocketBase und Dienst gleich, Endpoint-Fälle gegen beide).
- **Browserprobe** (gebaute App gegen 0.40.5 mit allen Hooks, echter Dienst, falscher
  HTTPS-Endpunkt, Abschnitte 40 bis 46): **105 Prüfungen, alle bestanden**. Einschalten, Probe,
  iPhone in Safari, abgelehnt; Anlässe, Ruhezeit, Geräteliste mit Grabstein, Organisation und
  Mitteilung der Leitung; Mitteilung, Patientenprotokoll, Einsendung, CIRS, Produktausgabe,
  MPG-Sperre über die App und Lager über den echten Dienst, entschlüsselt (TTL und Dringlichkeit
  immer gleich, immer 2048 Bytes, Topic nur bei Zuständen, keine Inhalte im Klartext); Anzeige im
  Service Worker, neutral für andere Personen, Tippen führt zum Ziel; Abmelden, Wechsel der Person,
  abgelaufene Sitzung (nur neutraler Text, nach erneuter Anmeldung wieder Einzelheiten); Dienst weg
  und wieder da, Doppelte im echten Dienst. Die übrigen Abschnitte (16, 30 bis 39) laufen mit den
  Push-Hooks: 833 Prüfungen, alle bestanden.

## Ausbildungen und Lernbar: API-Regeln

Anlass (Owner, 23.11.2026): Eine Rückmeldung einer Organisation erschien bei allen. `scripts/ausbildungen-pruefen.py`
zeigte 26 Regeln, die offen waren oder die Organisation nicht erwähnten. Durchsicht 03.12.2026 (bestätigte Fehler):
Innerhalb der Organisation durfte jedes aktive Konto, auch Teilnehmende, alles anlegen, ändern und löschen;
`ausbildungen_teilnehmer` gab Lernbar-Passwörter im Klartext an jedes Konto der Organisation heraus;
`ausbildungen_praesentationen` fehlte im Skript; Teilnehmende konnten ihre eigene Anwesenheit setzen und Module
selbst abschließen; der Einladungslink zeigte eine Kopie des Termins (Verschieben und Absagen kamen nie an) und galt
nach „Neu generieren“ weiter; über den Link ließen sich fremde Antworten mit gleichem Namen überschreiben und
beliebig viele anlegen; Fehler kamen als englisches „Something went wrong.“ mit internem Text an; die Push „… hat
zugesagt“ kam auch, wenn der Dozent den Status setzte, und trug den frei getippten Namen; das Skript hielt den alten
Hook für „läuft“. Durchsicht 04.12.2026: Das Feld `status_am` (Zeitpunkt der Rückmeldung) legte niemand an, jede Antwort
über den Link überdeckte deshalb eine Zusage der Verwaltung oder aus der Lernbar; Teilnehmende und Mitglieder lasen
Dozenten-Info, Notizen und Dozenten-Dateien ihrer Termine über die API; `einladung_token` war nicht eindeutig (die
Verwaltung einer Organisation konnte den Link einer anderen übernehmen, auch einen alten); wer Ausbildungen verwaltet,
konnte über `users` eine Einsatzkraft zur Teilnehmerin machen, befristete Ausbilder dagegen keine Teilnehmer-Konten
anlegen.

### Schritte auf dem Server, in dieser Reihenfolge

1. **Zuerst die App veröffentlichen** (Push auf `main`, Netlify): Die neue Seite der Einladung liest über den Hook
   und fällt ohne ihn auf den bisherigen Weg zurück. Die bisherige Seite läse nach den neuen Regeln nichts mehr.
2. Hooks kopieren und PocketBase neu starten (`einladung.pb.js` und `einladung-regeln.js` neu bzw. geändert,
   `push-versand.js` geändert; `formular-regeln.js` muss für die Bremse daneben liegen, liegt dort schon):
   ```bash
   cd /opt/responda-quelle && git pull
   cp pb_hooks/einladung.pb.js pb_hooks/einladung-regeln.js pb_hooks/push-versand.js /opt/pb_hooks/
   systemctl restart pocketbase
   curl -s https://api.responda.systems/einladung/fassung
   # {"fassung":2, …, "push_selbst":true, "verborgen":true}  (status_am und schluesselfeld werden mit Schritt 4 true)
   ```
3. `python3 scripts/ausbildungen-regeln.py` zeigt, was es täte (ändert nichts). Unter 1. muss „läuft im neuen Stand
   (Fassung 2, Dozenten-Felder nur für die Verwaltung)“ stehen; mit dem alten Hook oder dem Zwischenstand ohne
   Schutz der Dozenten-Felder setzt `anwenden` nichts.
4. `python3 scripts/ausbildungen-regeln.py anwenden`: legt `ausbildungen_einladungen.schluessel_hash` an (Text,
   versteckt) und `status_am` (Datum) an `ausbildungen_einladungen` und `ausbildungen_termine_user`, dazu den
   eindeutigen Index `idx_ausbildungen_termine_einladung_token` (nur nicht leere Schlüssel; stehen Schlüssel an mehr
   als einem Termin, nennt es nur deren Zahl und legt keinen Index an: am betroffenen Termin „Neu generieren“, dann
   erneut starten). Sichert die bisherigen Regeln nach `~/ausbildungen-regeln-vorher-<Zeit>.json` (nur für root
   lesbar, überschreibt nie; Ordner mit `RESPONDA_SICHERUNG` änderbar; ist nichts zu ändern, keine Sicherung),
   trägt fehlende Organisationen nach (Rückmeldungen, Rückmeldungen über den Link und Einladungslinks aus dem
   Termin, Modul-Zuordnungen aus dem Modul) und bei älteren Zu- und Absagen `status_am` aus `updated` (so bleibt der
   heutige Vergleich mit Antworten über den Link stehen; das darf nur der Superuser) und setzt die Regeln. Beliebig
   oft ausführbar. Zurück: `python3 scripts/ausbildungen-regeln.py zurueck <Sicherung>` (nur Sammlungen, deren
   Regeln seitdem niemand geändert hat).
5. `python3 scripts/ausbildungen-pruefen.py` zur Kontrolle (ändert nichts, zeigt Aufbau, Regeln, Stand des Hooks
   und die Zahl der Passwörter im Klartext).
6. Klartext-Passwörter leeren: `python3 scripts/ausbildungen-regeln.py passwoerter-leeren` sichert die Passwörter
   nach `~/ausbildungen-passwoerter-vorher-<Zeit>.json` (nur für root lesbar, gibt nur Zahl und Datei aus) und
   leert dann `lernbar_passwort`. Die App nutzt die Sammlung nicht mehr (Lernbar-Zugang über `users`). Nach der
   Kontrolle die Sicherung löschen: `shred -u <Datei>`. Zurück nur falls nötig: `… zurueck <Datei>` (setzt nur, wo
   das Feld noch leer ist).
7. `users` (Owner, 03.12.2026: „Mitglieder behalten ihre Rolle“): `python3 scripts/hygiene-einrichten.py anwenden`
   setzt die Fassung vom 04.12.2026 (Abschnitt „users: Rechte vergeben nur Verantwortliche“: Ausbildungs-Verwalter
   ändern nur Konten, die schon Teilnehmende sind, und „Ausbildungen verwalten“ gilt auch befristet), mit Sicherung
   und nur aus einer bekannten Fassung. `ausbildungen-regeln.py` zeigt unter 7., ob sie steht (ändert dort nichts).

Die Regeln setzt das Skript aus dem Aufbau am Server (welche Felder es gibt); fehlt ein Feld, das eine Regel
braucht, setzt es die Regeln dieser Sammlung nicht und sagt es. Kommt an `ausbildungen_termine_user` oder
`ausbildungen_module_progress` ein Feld dazu, das Teilnehmende selbst schreiben sollen, gehört es in die Liste des
Skripts (sonst lehnt die Regel es ab) und das Skript ist erneut mit `anwenden` zu starten.

### Wer darf was

| Sammlung | Lesen | Anlegen | Ändern | Löschen |
|---|---|---|---|---|
| `ausbildungen_termine` | Mitglieder der Organisation; Teilnehmende nur Termine, zu denen sie eingetragen sind. Felder nur für die Verwaltung (Lernkonzept, Notizen, Aufgaben und To-dos der Dozenten, Co-Dozenten, Dozenten-Dateien, Schlüssel des Links) blendet der Hook für alle anderen aus | Verwalten | Verwalten, bleibt in der Organisation; `einladung_token` nur, wenn ihn kein anderer Termin hat oder hatte | Verwalten |
| `ausbildungen_dokumente` | Mitglieder; Teilnehmende nur `typ = "teilnehmer"` ihrer Termine | Verwalten | Verwalten, bleibt | Verwalten |
| `ausbildungen_module` | Mitglieder; Teilnehmende nur Module, die ihnen zugewiesen sind | Verwalten | Verwalten, bleibt | Verwalten |
| `ausbildungen_module_user`, `…_module_termine`, `…_konzepte`, `…_praesentationen` | Mitglieder der Organisation | Verwalten | Verwalten, bleibt | Verwalten |
| `ausbildungen_teilnehmer` (alte Liste, `lernbar_passwort` im Klartext) | niemand (nur Superuser) | niemand | niemand | niemand |
| `ausbildungen_termine_user` (Zu- und Absagen, Anwesenheit) | Verwalten in der Organisation, sonst nur die eigenen | Verwalten | Verwalten (Person bleibt); die Person selbst nur `status` auf `zugesagt` oder `abgesagt`, nie Anwesenheit, Notizen, Termin oder Person. `status_am` setzt der Hook (Serverzeit, sobald `status` geschickt wird); ein geschickter Wert zählt nur vom Superuser | Verwalten |
| `ausbildungen_module_progress` (über das Modul, `modul_id.organization_id`) | Verwalten, sonst nur die eigenen (`teilnehmer_id`, `user_id`) | Verwalten | Verwalten (Modul bleibt); die Person selbst nur `fortschritt_prozent` (0 bis 100) und `abgeschlossen_am`, und nur solange das Modul nicht abgeschlossen ist | Verwalten |
| `lernbar_beitraege` (Feld `organisation_id`, Text) | alle der Organisation, auch Teilnehmende | Verwalten | Verwalten, bleibt | Verwalten |
| `ausbildungen_einladungen` (Rückmeldungen über den Link) | Verwalten | niemand (nur der Hook) | Verwalten, nur Zuordnung und Anwesenheit (`status`, `name`, `token`, `termin_id`, `status_am` nie; `schluessel_hash` ist versteckt) | Verwalten |
| `ausbildungen_einladungs_tokens` (Einladungslinks) | Verwalten (ohne Anmeldung nichts, auch nicht mit Schlüssel) | Verwalten, nur für die eigene (`organizations_id`) | niemand | niemand |

Alles nur mit aktivem Konto (angemeldet, nicht gesperrt, nicht abgelaufen) und nur in der eigenen Organisation.
**Verwalten** ist dieselbe Regel wie `darfAusbildungenVerwalten` in `src/lib/ausbildungen/rechte.ts`.

### Bausteine (wörtlich in `scripts/ausbildungen-regeln.py`)

**Aktiv**:
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now)
```

**Mitglied** (keine Teilnehmenden): `@request.auth.role != "teilnehmer"`

**Verwalten** (Supervisor, Leitung oder „Ausbildungen verwalten“, auch befristet; Teilnehmende nie, auch nicht mit
Häkchen):
```
(@request.auth.supervisor = true || (@request.auth.role != "teilnehmer" && (@request.auth.role = "admin" || @request.auth.permissions.ausbildungen_manage = true || (@request.auth.temp_permissions.ausbildungen_manage.until ~ " " && @request.auth.temp_permissions.ausbildungen_manage.until > @now))))
```

**Teilnehmende lesen ihre Termine, Unterlagen und Module** (je eine Zeile in `ausbildungen_termine_user` bzw.
`ausbildungen_module_progress`; beide Bedingungen gelten für dieselbe Zeile):
```
(@collection.ausbildungen_termine_user.termin_id ?= id && @collection.ausbildungen_termine_user.teilnehmer_id ?= @request.auth.id)
(typ = "teilnehmer" && @collection.ausbildungen_termine_user.termin_id ?= termin_id && @collection.ausbildungen_termine_user.teilnehmer_id ?= @request.auth.id)
(@collection.ausbildungen_module_progress.modul_id ?= id && @collection.ausbildungen_module_progress.teilnehmer_id ?= @request.auth.id)
```

**Eigene Zu- oder Absage** (Update von `ausbildungen_termine_user`, zweiter Zweig; die Liste der übrigen Felder
baut das Skript aus dem Aufbau am Server):
```
teilnehmer_id = @request.auth.id && (@request.body.status = "zugesagt" || @request.body.status = "abgesagt") && @request.body.anwesend:isset = false && @request.body.anwesenheit_status:isset = false && … (alle übrigen Felder)
```

**Eigener Lernfortschritt** (Update von `ausbildungen_module_progress`, zweiter Zweig):
```
teilnehmer_id = @request.auth.id && abgeschlossen_am = "" && @request.body.modul_id:isset = false && … (alle übrigen Felder außer fortschritt_prozent und abgeschlossen_am) && (@request.body.fortschritt_prozent:isset = false || (@request.body.fortschritt_prozent >= 0 && @request.body.fortschritt_prozent <= 100))
```

### Einladungslink: Hook `pb_hooks/einladung.pb.js`

Rechnung mit Prüffällen in `pb_hooks/einladung-regeln.js` (`src/lib/__tests__/einladungRegeln.test.ts`), die Seite
in `src/pages/ausbildungen/Einladung.tsx` mit `src/lib/ausbildungen/einladung.ts` und `kalender.ts`
(`src/lib/__tests__/ausbildungenEinladung.test.ts`).

- `POST /einladung/lesen { token, schluessel? }` liefert Name, Beginn, Ende, Ort, Beschreibung und Status frisch aus
  dem Termin, dazu den Zustand (`offen`, `abgesagt`, `abgeschlossen`, `vorbei`: 6 Stunden nach dem Ende, ohne Ende
  8 Stunden nach dem Beginn) und mit Bearbeitungsschlüssel die eigene Antwort (Name, Zu- oder Absage). Nie
  Organisation, Dozenten-Info oder andere Felder.
- Gültig ist ein Link nur, solange `ausbildungen_termine.einladung_token` genau diesen Schlüssel trägt. „Neu
  generieren“ macht den alten sofort ungültig (410 `ersetzt`), ein unbekannter ist 404 `nicht_gefunden`.
  Die Kopie der Termindaten in `ausbildungen_einladungs_tokens` liest niemand mehr ohne Anmeldung.
- `POST /einladung/respond { token, name, status: "zusagen"|"absagen", schluessel? }` nimmt bei abgesagten,
  abgeschlossenen und vorbei gegangenen Terminen nichts an (409 mit dem Grund). Name 2 bis 80 Zeichen ohne Steuer-
  und unsichtbare Zeichen. Eine neue Antwort bekommt einen geheimen Bearbeitungsschlüssel (40 Zeichen), den nur der
  Browser kennt; am Server steht nur sein SHA-256 im versteckten Feld `schluessel_hash`. Ändern geht nur damit
  (auch über einen neu erzeugten Link desselben Termins); ohne oder mit falschem Schlüssel entsteht eine neue
  Antwort, nie wird eine fremde überschrieben, auch nicht bei gleichem Namen. Termin und Organisation setzt der
  Server. Ohne das Feld `schluessel_hash` (Skript noch nicht gelaufen) ist jede Antwort neu.
- Bremse wie bei den öffentlichen Formularen (`formular-regeln.js`, `anonymZaehlen`, je IP-Topf und IPv6-/48):
  lesen 120, antworten 30 Anfragen in 10 Minuten; je Absender und Termin höchstens 20 neue Antworten in der Stunde
  (IPv6-/48: 40); je Termin und Link höchstens 150 neue Antworten in einer Stunde und 1000 insgesamt (429 `zu_viele`
  bzw. `termin_voll`). Gezählt wird je Link: „Neu generieren“ beendet eine Flut über den alten.
- `status_am` (Zeitpunkt der Rückmeldung, `src/lib/ausbildungen/rueckmeldung.ts`) setzt der Hook: an der Antwort
  über den Link bei jeder neuen oder geänderten Antwort, an `ausbildungen_termine_user` mit Serverzeit, sobald eine
  Anfrage `status` schickt (Verwaltung, Lernbar); Anwesenheit, Zuordnung oder Notizen ändern ihn nicht, ein
  geschickter Wert zählt nie (nur vom Superuser, für das Nachtragen). Ohne das Feld zählt am Eintrag `updated`,
  sobald er eine Rückmeldung hat.
- Ein Schlüssel gehört genau einem Termin: Tragen ihn zwei Termine, gilt er für keinen (404). Setzen lässt er sich an
  einem Termin nur, wenn ihn kein anderer Termin trägt und weder ein Einladungslink (`ausbildungen_einladungs_tokens`)
  noch eine Antwort eines anderen Termins ihn hat (400 `token_belegt`, auch für den Superuser); dazu der eindeutige
  Index aus Schritt 4.
- Felder nur für die Verwaltung (`NUR_VERWALTUNG` in `einladung-regeln.js`: `lernkonzept`, `notizen`, `dozent_todos`,
  `dozent_aufgaben`, `co_dozenten`, `dateien`, `dateien_links`, `dateien_names`, `einladung_token`) blendet
  `onRecordEnrich` für alle aus, die Ausbildungen nicht verwalten (wie **Verwalten** unten): Liste, Ansicht, `expand`
  aus anderen Sammlungen, `fields=` und Realtime. Filter oder Sortierung über diese Felder, auch über Pfade wie
  `termin_id.lernkonzept`, lehnt der Hook für sie ab (400 `verborgen`, auch Realtime-Abos mit solchen Filtern).
  Regeln können einzelne Felder nicht sperren. Teilnehmende sehen `teilnehmer_info` und `anhang`.
- Jede Antwort mit `e.json`, `grund` und einem deutschen Text in `message` (PocketBase 0.23.4 ersetzt die Texte
  geworfener Fehler), nie interne Fehlertexte (die nur ins Log); `Cache-Control: no-store`.
- `GET /einladung/fassung` nennt die Fassung (2), ob `schluessel_hash` und `status_am` da sind, ob `push-versand.js`
  die eigene Zusage kennt und ob die Dozenten-Felder geschützt sind (`verborgen`); daran erkennen die Skripte den
  neuen Stand.
- Die Seite merkt sich im Browser nur den Bearbeitungsschlüssel je Termin (`responda:einladung`), nie Name oder
  Antwort, und löscht die Einträge der bisherigen Seite (`einladung_<token>…`). „Für eine andere Person antworten“
  vergisst den Schlüssel, die nächste Antwort ist neu. Kalender: `.ics` mit UID (`<termin-id>@responda.systems`),
  DTSTAMP, echtem Ende (ohne Ende 2 Stunden) und maskiertem Text; bei abgesagten Terminen keine Kalendereinträge.
- Übergang: Kennt der Server `/einladung/lesen` nicht (404 ohne `grund`), liest die Seite wie bisher die Kopie am
  Link und antwortet über den bisherigen Hook (ohne Bearbeitungsschlüssel); kennt er auch `/einladung/respond`
  nicht, schreibt sie direkt in `ausbildungen_einladungen` (nur solange die alten Regeln das erlauben).

**Push „… hat zugesagt“**: nur, wenn die Person ihre Zu- oder Absage selbst ändert (Lernbar, Unitas). Der Hook
merkt sich das bei `onRecordUpdateRequest` von `ausbildungen_termine_user` (angemeldet, eigene Zeile, neuer Status
`zugesagt` oder `abgesagt`) für 2 Minuten im Speicher (`responda:formular:ausbildung_selbst:<id>`, das Aufräumen der
Formular-Drossel entfernt abgelaufene); `push-versand.js` (`selbstGeantwortet`) sendet nur damit. Setzt die
Verwaltung den Status, keine Push. Bei Antworten über den Link nie der getippte Name (Namen nur aus Stammdaten):
der Name der zugeordneten Person, sonst „Jemand“. Deshalb `einladung.pb.js` und `push-versand.js` immer zusammen
kopieren (ohne den Merker käme für Zusagen in der Lernbar keine Push mehr).

### Geprüft

Gegen **PocketBase 0.23.4** (Produktion) und **0.40.5**, je ein frisches Verzeichnis mit zwei Organisationen
(Feuerwehr Musterstadt, Rettungsdienst Beispielhausen), erfundenen Konten (Leitung, Ausbilder mit Recht, befristet,
befristet abgelaufen, Einsatzkraft ohne Recht, zwei Teilnehmende, Teilnehmende mit eingeschleustem Häkchen,
gesperrt, Supervisor, Leitung der anderen Organisation) und offenen bzw. losen Regeln wie vor dem 23.11.2026
(03.12.2026): Skript mit dem alten Hook (zeigt, setzt mit `anwenden` nichts), mit dem neuen (zeigen, anwenden,
zweites Mal nichts zu ändern), Prüfskript, **139 Proben, alle bestanden** (lesen mit gültigem, altem, falschem und
eingeschleustem Schlüssel; frisch nach Verschieben; neu generieren; Antworten anlegen, mit und ohne bzw. mit
falschem Bearbeitungsschlüssel ändern; abgesagt, abgeschlossen, vorbei; Name, Status, Formular-Post; anonym nichts
lesen oder anlegen; Lesen und Schreiben je Konto und Sammlung; eigene Zu- und Absage, nicht Anwesenheit, Notiz,
fremde Zeile, Termin oder Person; Merker für die Push nur bei eigener Zusage; Lernfortschritt nur bis zum Abschluss;
Bremse), Passwörter leeren, zurück und erneut leeren, Regeln zurück und erneut setzen. Rauchprobe auf beiden.

Nach der Durchsicht vom 04.12.2026 erneut gegen **0.23.4** und **0.40.5** (frische Verzeichnisse, dieselben erfundenen
Daten, dazu ein Schlüssel an zwei Terminen vor dem Index): Skript mit Dublette (Felder und Nachtragen ja, Index nein),
nach dem Auflösen mit Index, drittes Mal nichts zu ändern; die 139 Proben von oben und **53 neue**: Felder und Index am
Server, `status_am` nachgetragen, neu und geändert über den Link, eigene Absage mit eingeschleustem Zeitpunkt,
Anwesenheit ändert ihn nicht, Zusage der Verwaltung, Superuser, Anlegen; Dozenten-Felder je Konto (Teilnehmerin,
Mitglied, befristet abgelaufen, Ausbilder, befristet, Leitung, Supervisor) in Ansicht, Liste, `expand`, `fields=` und
Realtime, Filter und Sortierung darüber (auch Pfade, Großschreibung, `@collection`); fremden, alten und nur an Antworten
stehenden Schlüssel nicht übernehmen, auch nicht als Superuser, eigener neuer geht; Bremse je Absender und Termin
(20 je Stunde, anderer Absender und anderer Termin gehen). `users`: Gegenprobe mit der Fassung vom 26.11.2026 (der
Ausbilder macht eine Einsatzkraft zur Teilnehmerin, befristete Ausbilder legen nichts an), dann
`hygiene-einrichten.py anwenden` und **35 Proben** (Mitglieder mit und ohne Rolle weder umstellen noch ändern noch
Rechte nehmen, Teilnehmer-Konten pflegen, anlegen, nie Mitgliedskonto oder Recht wie MPG oder Benutzerverwaltung,
abgelaufen, Teilnehmende mit Häkchen und andere Organisation nichts, Leitung weiter). **Alle bestanden** auf beiden.
Dabei gefunden: Auf 0.23.4 ließ `e.request.url.query().get("filter")` jeden Filter durch; der Hook liest jetzt
`requestInfo().query`.

### Offen

- **Modulabschluss**: Das Quiz wertet weiter nur der Browser aus, und die richtigen Antworten kommen mit dem Modul
  (`ausbildungen_module.inhalte`) zu den Teilnehmenden. Die Regeln verhindern nur, dass ein abgeschlossenes Modul
  danach noch geändert wird, und alles außer Fortschritt und Abschluss. Ganz sicher erst mit einer Route, die die
  Antworten am Server prüft und die Module ohne Lösungen ausliefert.
- **Felder nur für Dozenten**: Der Hook blendet sie aus (oben). Wirkt erst mit dem neuen Hook; bis dahin lesen
  Teilnehmende und Mitglieder sie mit, also keine Lösungen als Dozenten-Datei hochladen, bevor `einladung/fassung`
  `"verborgen":true` meldet. Wer einen Dateinamen von früher kennt, lädt die Datei weiter über `/api/files/…`, solange
  das Feld `dateien` nicht geschützt ist (Protected in der Admin-Oberfläche; die App schickt den Datei-Schlüssel schon
  mit). Dauerhaft sauberer wäre eine eigene Sammlung für alles, was nur Dozenten sehen.
- **Flut über einen bekannten Link**: Je Absender und Termin höchstens 20 neue Antworten in der Stunde, je Link 150 bzw.
  1000; viele Absender zugleich (Botnetz) füllen einen Termin trotzdem, und jede neue Antwort löst eine Push an die
  Verwaltung aus. Abhilfe dann: „Neu generieren“ (zählt neu) und die Antworten einzeln löschen. Bündeln der Push und
  „alle Antworten über den alten Link löschen“ fehlen noch.

## Hygiene: API-Regeln

Owner, 23.11.2026: Fahrzeuge, Räume, Rucksäcke und Koffer, Geräte und Material werden in einem Intervall
nach Checkliste gereinigt und desinfiziert; jede Durchführung ist ein unveränderlicher Nachweis. Überfällig
wird nur angezeigt, nichts wird gesperrt (auch nicht im MPG oder Lager). Datenmodell und Grenzen:
`src/lib/hygiene/typen.ts`, Rechte in der App: `src/lib/hygiene/rechte.ts` (blendet nur aus).

- **Eintragen** (Durchführungen anlegen, alles lesen): jede Person mit Zugang, also dem Recht
  „MPG & Einstellungen“ (`permissions.dashboard`, wie Geräte prüfen im MPG), auch befristet, und Supervisor.
- **Einrichten** (Objekte und Checklisten-Vorlagen anlegen, ändern, archivieren): nur mit **Hygiene
  verwalten** — Leitung (`role = "admin"`) und Supervisor immer, sonst das Häkchen
  `permissions.hygiene_verwalten`, auch befristet.
- **Teilnehmende** (`role = "teilnehmer"`) nie, auch nicht mit Häkchen. Alles nur mit aktivem Konto (nicht
  gesperrt, nicht abgelaufen) und nur in der eigenen Organisation.
- Objekte werden nie gelöscht, solange Durchführungen darauf verweisen (archivieren). Durchführungen werden
  nie geändert oder gelöscht; eine Korrektur ist eine neue Durchführung mit Bemerkung.
- Verweise auf MPG und Lager stehen als Text-Kennung mit Kopie des Namens am Objekt (`quelle`, `quelle_id`,
  `quelle_name`), nie als Relation: Das Löschen eines Geräts oder Artikels ändert keinen Nachweis.
- **Checklisten-Vorlagen** (Owner, 26.11.2026: „Checklisten bearbeiten“): Die Organisation legt eigene
  Vorlagen an (`hygiene_vorlagen`: Name, Art, vorgeschlagenes Intervall, Checkliste), dazu kommen die
  Vorlagen von Responda im Code (`src/lib/hygiene/checklisten.ts`, Kennung `std:…`, nicht in der Datenbank).
  Ein Objekt merkt sich in `vorlage_id`, woher seine Checkliste stammt (Text-Kennung, keine Relation); die
  Punkte selbst stehen kopiert am Objekt, eine Vorlage zu ändern ändert also kein Objekt still. Vorlagen
  werden archiviert statt gelöscht.
- Keine Patientendaten: feste Anlässe statt freiem Grund, Punkte nur als Text und erledigt. Namen setzt der
  Server aus dem Konto (`name`, sonst „Unbekannt“), nie die E-Mail-Adresse.

### Schritte auf dem Server

1. Hooks kopieren und PocketBase neu starten — `hygiene.pb.js` neu, `formular-regeln.js` und `push-regeln.js`
   kennen das Modul `hygiene` (`MODUL_IDS`):
   ```bash
   cd /opt/responda-quelle && git pull
   cp pb_hooks/hygiene.pb.js pb_hooks/formular-regeln.js pb_hooks/push-regeln.js /opt/pb_hooks/
   systemctl restart pocketbase
   ```
2. `python3 scripts/hygiene-einrichten.py` legt `hygiene_objekte`, `hygiene_durchfuehrungen` und
   `hygiene_vorlagen` an (alle Regeln gesperrt, bis sie gesetzt sind) oder ergänzt fehlende Felder und Indizes;
   Felder mit anderem Typ zeigt es nur. Es prüft, ob der Hook läuft (`GET /api/responda/hygiene/quellen` ohne
   Anmeldung: 401, ohne Hook 404), und zwar im Stand mit Vorlagen (`GET /api/responda/hygiene/stand` als
   Superuser: `fassung` 2; der Stand davor antwortet 404), und ob die Batch-API an ist (sonst *Settings →
   Application → Batch API* einschalten, Max. Anfragen 50 oder mehr), und zeigt, welche Regeln es setzen würde.
   Zeigt nie Namen oder Daten, nur Zahlen. Beliebig oft ausführbar.
3. `python3 scripts/hygiene-einrichten.py anwenden` sichert die bisherigen Regeln der drei Sammlungen und die
   Update- und Create-Regel von `users` nach `~/hygiene-regeln-vorher-<Zeit>.json` (überschreibt nie eine
   Sicherung; Ordner mit `RESPONDA_SICHERUNG` änderbar) und setzt dann die Regeln unten. Ohne laufenden Hook
   oder mit dem Hook im alten Stand (ohne Vorlagen) setzt es keine Regeln. Ist nichts zu ändern, sichert es
   auch nichts. Zurück: `python3 scripts/hygiene-einrichten.py zurueck <Sicherung>`.
4. In der Benutzerverwaltung „Hygiene verwalten“ an die vergeben, die außer der Leitung einrichten sollen.

**Nachtrag Checklisten-Vorlagen (26.11.2026), auf dem Server mit Hygiene im bisherigen Stand:**
```bash
cd /opt/responda-quelle && git pull
cp pb_hooks/hygiene.pb.js /opt/pb_hooks/
systemctl restart pocketbase
python3 scripts/hygiene-einrichten.py            # legt hygiene_vorlagen an (gesperrt), ergänzt hygiene_objekte.vorlage_id
python3 scripts/hygiene-einrichten.py anwenden   # Sicherung, dann die Regeln von hygiene_vorlagen
```
Der erste Lauf soll unter 1. „Stand mit Checklisten-Vorlagen“ zeigen; steht dort „alter Stand“, ist der Hook
nicht neu kopiert oder PocketBase nicht neu gestartet. Die Regeln der beiden anderen Sammlungen und von `users`
stehen schon („schon so“) und bleiben. Bis `anwenden` gelaufen ist, ist `hygiene_vorlagen` gesperrt: Die App
zeigt dann nur die Vorlagen von Responda. Mit dem alten Hook nähme der Server am Objekt jede `vorlage_id` an,
die die API-Regeln durchlassen (nur eigene Organisation, nur mit Hygiene verwalten); deshalb den Hook zuerst.

`users`: Das Skript ersetzt die Update-Regel (bzw. die Übergangsregel) und die Create-Regel durch die Fassung
im Abschnitt „users: Rechte vergeben nur Verantwortliche“: Liste der Rechte, die Ausbildungs-Verwalter nicht
vergeben dürfen, mit `hygiene_verwalten`, und zwar so, dass sie auch auf PocketBase 0.23.4 wirkt (die bisherige
Liste wirkte dort nicht, siehe „Geprüft“), dazu keine befristeten Rechte beim Anlegen. Nur wenn die Regel auf
dem Server **genau** der bisherigen Fassung dieser Datei entspricht; sonst ändert es nichts und verweist auf den
Abschnitt (dann von Hand vergleichen und ersetzen). Steht als Update-Regel noch die Übergangsregel, sagt es das:
Mit ihr kann sich jedes Konto ohne `permissions_migrated` beim ersten Anmelden beliebige Rechte geben, auch ein
neuer Teilnehmer, den ein Ausbildungs-Verwalter angelegt hat.

### Bausteine

**Aktiv** (angemeldet, nicht gesperrt, nicht abgelaufen, keine Teilnehmenden):
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer"
```

**Zugang** (Eintragen und Lesen):
```
(@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**Hygiene verwalten** (Einrichten):
```
(@request.auth.permissions.hygiene_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.hygiene_verwalten.until ~ " " && @request.auth.temp_permissions.hygiene_verwalten.until > @now))
```

### Übersicht

| Collection | List/View | Create | Update | Delete |
|---|---|---|---|---|
| `hygiene_objekte` | Aktiv + Organisation + Zugang | Aktiv + neu in der eigenen Organisation + Hygiene verwalten | Aktiv + Organisation, bleibt + Hygiene verwalten | gesperrt |
| `hygiene_durchfuehrungen` | Aktiv + Organisation + Zugang | Aktiv + neu in der eigenen Organisation + Zugang | gesperrt | gesperrt |
| `hygiene_vorlagen` | Aktiv + Organisation + Zugang | Aktiv + neu in der eigenen Organisation + Hygiene verwalten | Aktiv + Organisation, bleibt + Hygiene verwalten | gesperrt |

**Gesperrt** heißt: Schloss stehen lassen (null), nicht leeren Text eintragen — leer heißt „öffentlich“.
Wer einrichten darf, aber keinen Zugang hat (Hygiene verwalten ohne „MPG & Einstellungen“), legt an, sieht die
Objekte und Vorlagen aber nicht; die Leitung hat beides.

**Objekte List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**Objekte Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.hygiene_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.hygiene_verwalten.until ~ " " && @request.auth.temp_permissions.hygiene_verwalten.until > @now))
```

**Objekte Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.auth.permissions.hygiene_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.hygiene_verwalten.until ~ " " && @request.auth.temp_permissions.hygiene_verwalten.until > @now))
```

**Objekte Delete**: gesperrt (null).

**Durchführungen List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**Durchführungen Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**Durchführungen Update** und **Delete**: gesperrt (null).

**Vorlagen List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**Vorlagen Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.hygiene_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.hygiene_verwalten.until ~ " " && @request.auth.temp_permissions.hygiene_verwalten.until > @now))
```

**Vorlagen Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.auth.permissions.hygiene_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.hygiene_verwalten.until ~ " " && @request.auth.temp_permissions.hygiene_verwalten.until > @now))
```

**Vorlagen Delete**: gesperrt (null) — archivieren statt löschen.

### Felder

`hygiene_objekte`: `organization_id` (Text, Pflicht), `name` (Text, Pflicht, höchstens 120), `art` (Auswahl
`fahrzeug`, `raum`, `rucksack`, `geraet`, `material`, `sonstiges`, Pflicht), `standort` (Text, höchstens 120),
`intervall` (Auswahl `taeglich`, `woechentlich`, `tage`, `monatlich`, `benutzung`, Pflicht), `intervall_tage`
(Zahl, ganz, 0 bis 365), `punkte` (JSON, Liste von Texten), `quelle` (Auswahl `mpg_geraet`, `lager_ort`,
`lager_satz`, `lager_artikel`, leer = von Hand), `quelle_id` (Text, höchstens 64), `quelle_name` (Text,
höchstens 200), `vorlage_id` (Text, höchstens 64: leer, `std:…` oder Kennung aus `hygiene_vorlagen`; seit
26.11.2026, das Skript ergänzt es), `archiviert` (Datum, leer = in Gebrauch), `created`, `updated` (Autodate).
Index auf `organization_id`.

`hygiene_durchfuehrungen`: `organization_id` (Text, Pflicht), `objekt_id` (Text, Pflicht), `objekt_name` (Text,
höchstens 200), `art` (Auswahl `plan`, `anlass`, Pflicht), `anlass` (Auswahl `infektion`, `verschmutzung`,
`sonstiges`), `einsatz_nummer` (Text, höchstens 40), `punkte` (JSON, Liste von `{text, erledigt}`), `offen`
(Zahl, ganz, 0 bis 40), `bemerkung` (Text, höchstens 1000), `zeitpunkt` (Datum, Pflicht), `user_id`,
`user_name` (Text), `created`, `updated` (Autodate). Indizes auf `organization_id, zeitpunkt` und `objekt_id`.

`hygiene_vorlagen` (seit 26.11.2026): `organization_id` (Text, Pflicht), `name` (Text, Pflicht, höchstens 120),
`art` (Auswahl wie bei den Objekten, Pflicht), `intervall` (Auswahl wie bei den Objekten, Pflicht; Vorschlag für
neue Objekte), `intervall_tage` (Zahl, ganz, 0 bis 365), `punkte` (JSON, Liste von Texten), `archiviert` (Datum,
leer = in Gebrauch), `created`, `updated` (Autodate). Index auf `organization_id`.

### Hook `pb_hooks/hygiene.pb.js`

Die zweite Ebene, falls eine Regel versehentlich geöffnet wird. Unveränderlichkeit und Löschschutz gelten
**auch für Superuser**, also auch in der Admin-Oberfläche und im Batch; die Prüfung der Felder gilt für alle
außer dem Superuser.

- `hygiene_durchfuehrungen`: Ändern und Löschen abgelehnt („Nachweise der Hygiene sind unveränderlich — eine
  Korrektur bitte als neue Durchführung mit Bemerkung eintragen.“, „… dürfen nicht gelöscht werden.“).
- Auch „Truncate“, das Löschen und Umbenennen der drei Sammlungen und ein Import mit „fehlende löschen“, der eine
  davon entfernen würde, sind gesperrt. **Nicht abgedeckt:** Felder in der Admin-Oberfläche entfernen.
- `hygiene_objekte`: Löschen nur ohne Durchführungen („… Bitte archivieren.“), auch beim Leeren der Sammlung.
- `hygiene_vorlagen`: Löschen (nur der Superuser, die Regel ist gesperrt) nur, solange kein Objekt in
  `vorlage_id` darauf verweist („Diese Vorlage ist an Objekten hinterlegt und bleibt. Bitte archivieren.“), auch
  beim Leeren der Sammlung; auch archivierte Objekte zählen.
- Durchführung anlegen: nur angemeldet aus `users`, nur in der eigenen Organisation; das Objekt muss zur
  Organisation gehören und darf nicht archiviert sein (unbekannt und fremd: dieselbe Meldung); `objekt_name`,
  `user_id`, `user_name` und `offen` (Zahl der nicht erledigten Punkte) setzt der Server, ein mitgeschickter
  Wert wird überschrieben, auch im Batch. `art` `plan` ohne Anlass, `anlass` mit einem der drei Anlässe;
  Einsatznummer höchstens 40 Zeichen; höchstens 40 Punkte, je Text (höchstens 200 Zeichen, nicht leer) und
  erledigt als Ja/Nein, weitere Angaben werden nicht gespeichert; Bemerkung höchstens 1000 Zeichen;
  `zeitpunkt` Pflicht, höchstens 10 Minuten in der Zukunft (Geräte-Uhr) und höchstens 8 Tage zurück
  (`NACHTRAG_TAGE` = 7 plus ein Tag Puffer).
- Objekt anlegen und ändern: nur angemeldet aus `users`, nur in der eigenen Organisation, die Organisation
  bleibt beim Ändern. Name 1 bis 120 Zeichen, Standort höchstens 120 (beide mit einfachen Leerzeichen), Art und
  Intervall aus den Listen, bei `tage` 1 bis 365 Tage (sonst setzt der Server 0), Checkliste 1 bis 40 Punkte,
  je Text, nicht leer, höchstens 200 Zeichen. Mit Herkunft muss `quelle_id` ein Datensatz derselben
  Organisation sein (`mpg_devices`, `inventory_locations`, `inventory_kits`, `inventory_items`, jeweils
  `organization_id`); `quelle_name` setzt dann der Server aus dessen Namen. Fehlt die Sammlung auf dem Server,
  bleibt es beim gesendeten Namen. Geprüft wird nur, wenn die Herkunft neu ist oder sich ändert: Ein später
  gelöschtes Gerät blockiert das Ändern nicht, und der gespeicherte Name bleibt. Ohne Herkunft werden Kennung und
  Name geleert. `archiviert`: den Zeitpunkt setzt der Server; ein archiviertes Objekt behält ihn.
- `vorlage_id` am Objekt: leer, `std:` gefolgt von 1 bis 40 Zeichen `a`–`z` oder `_` (Vorlage von Responda; welche
  es gibt, weiß nur die App), oder die Kennung einer Vorlage derselben Organisation, die nicht archiviert ist
  (unbekannt und fremd: dieselbe Meldung „Die Vorlage wurde in deiner Organisation nicht gefunden.“). Geprüft wird
  nur, wenn sie neu ist oder sich ändert: Eine inzwischen archivierte Vorlage blockiert das Ändern eines
  bestehenden Objekts nicht. Leerzeichen am Rand entfernt der Server. Fehlt das Feld noch (Skript nicht gelaufen),
  kommt immer leer an.
- Vorlage anlegen und ändern: nur angemeldet aus `users`, nur in der eigenen Organisation, die Organisation bleibt
  beim Ändern („Eine Vorlage bleibt in ihrer Organisation.“). Name 1 bis 120 Zeichen (mit einfachen
  Leerzeichen), Art und Intervall aus den Listen, bei `tage` 1 bis 365 Tage (sonst setzt der Server 0),
  Checkliste 1 bis 40 Punkte, je Text, nicht leer, höchstens 200 Zeichen (gesäubert). `archiviert`: den
  Zeitpunkt setzt der Server; eine archivierte Vorlage behält ihn, leer nimmt sie wieder in Gebrauch.

Muss ein Nachweis ausnahmsweise wirklich weg (etwa Datenschutz): Datei vorübergehend entfernen, neu starten,
löschen, Datei zurück, neu starten — und den Vorgang festhalten.

### Route `GET /api/responda/hygiene/quellen`

Für die Vorschläge beim Einrichten (`src/lib/hygiene/vorschlaege.ts`). Nur angemeldete, aktive Konten aus
`users` (ohne Anmeldung, gesperrt oder abgelaufen: 401 `nicht_angemeldet`), keine Teilnehmenden, mit „Hygiene
verwalten“ wie in der Regel (sonst 403 `nicht_berechtigt`, auch für den Superuser ohne Konto). Antwort, nur die
eigene Organisation, je nach Name, höchstens 2000:
```json
{ "geraete": [{ "id": "…", "name": "…", "type": "…", "location": "…" }], "orte": [{ "id": "…", "name": "…" }],
  "saetze": [{ "id": "…", "name": "…" }], "artikel": [{ "id": "…", "name": "…" }] }
```
Ohne außer Betrieb genommene Geräte (`ausser_betrieb` gesetzt) und ohne archivierte Orte, Sollausstattungen und
Artikel (`archiviert`, wo es das Feld gibt). Fehlt eine Sammlung, ist ihre Liste leer.

### Route `GET /api/responda/hygiene/stand`

Für `scripts/hygiene-einrichten.py`: Nur der Superuser bekommt `200 { "fassung": 2, "vorlagen": true }`
(ohne Anmeldung 401, andere Konten 403). Der Hook vor den Vorlagen kennt die Route nicht (404); dann setzt das
Skript keine Regeln.

### Rücknahme

Regeln mit `… zurueck <Sicherung>` zurück (die Sammlungen sind dann wieder gesperrt), danach `hygiene.pb.js`
aus `/opt/pb_hooks` entfernen und neu starten. Die Sammlungen bleiben (der Hook sperrt ihr Löschen, solange er
geladen ist). `zurueck` setzt nur Regeln zurück, die seitdem niemand geändert hat. Nur die Vorlagen zurücknehmen:
`… zurueck <Sicherung vom Nachtrag>` sperrt `hygiene_vorlagen` wieder (die beiden anderen Sammlungen standen
dort schon so und bleiben); danach den vorherigen `hygiene.pb.js` kopieren und neu starten. Feld
`hygiene_objekte.vorlage_id` und Sammlung bleiben. Ganz zurück: erst `… zurueck <Sicherung vom Nachtrag>`,
dann `… zurueck <Sicherung vom ersten Einrichten>` (die erste Sicherung kennt `hygiene_vorlagen` nicht und
ließe sie sonst offen), danach `hygiene.pb.js` entfernen. **`users` bleibt auf der neuen
Fassung:** Die alte wirkt auf 0.23.4 nicht (ein Ausbildungs-Verwalter käme bis zur Leitung), die neue schadet ohne
Hygiene nicht. Nur mit `… zurueck <Sicherung> users` auch `users`, und nur, wenn dort noch genau die neue Fassung steht.

### Geprüft

Gegen **PocketBase 0.23.4** (Produktion) und 0.40.5, je ein frisches Verzeichnis mit zwei Organisationen und nur
erfundenen Daten (26.11.2026). Zuerst das Skript: Anzeigen (legt die Sammlungen gesperrt an, ändert keine Regel),
`anwenden`, zweiter Lauf ohne Änderung und ohne neue Sicherung, `zurueck` (Regeln beider Sammlungen und von `users`
wie vorher), `users`-Update-Regel mit einem Leerzeichen anders (nicht angefasst, Hinweis; die Create-Regel wird
ersetzt), Übergangsregel (ersetzt, Hinweis), Zwischenstand mit `hygiene_verwalten` in der alten Form (ersetzt),
ohne Hook (keine Regeln gesetzt, keine Sicherung; nur 0.23.4).
Dann 163 Prüfungen je Version, alle bestanden: Leitung, Häkchen, befristet (gültig, abgelaufen, altes
Datumsformat), Helfer, ohne Zugang, Zugang befristet, Teilnehmer mit Häkchen, gesperrt und abgelaufen mit altem
Token, Supervisor, Ausbilder, Konto ohne Namen, Leitung der anderen Organisation, ohne Anmeldung, Superuser —
anlegen, ändern, lesen, Felder und Grenzen (auch als Formular statt JSON), Herkunft (eigene, fremde, unbekannte
Kennung, Sammlung fehlt, Gerät später gelöscht), Archivieren, Zeitpunkt (±Minuten, Tage zurück, ISO-Format),
Unveränderlichkeit auch für den Superuser und im Batch, Leeren, Löschen, Umbenennen, Import, Batch mit Objekt
und Durchführung in einer Buchung und mit einem ungültigen Teil (ganz abgelehnt), die Route mit allen Personen.
Gegenprobe auf 0.23.4 mit gesetzten Regeln, aber ohne Hook: 57 schlagen an, dann bricht der Lauf ab, weil sich
die Sammlungen leeren und löschen ließen. Die Rauchprobe (`scripts/hooks-rauchprobe.mjs`) besteht auf beiden.

**Checklisten-Vorlagen (26.11.2026)**, wieder nur erfundene Daten in frischen Verzeichnissen:
- Nachtrag auf **0.23.4** mit Hygiene im bisherigen Stand (alter Hook, bisheriges Skript mit `anwenden`, Objekte
  und Durchführungen zweier Organisationen):
  - Reihenfolge wie oben, erst der neue Hook: Auf der Datenbank ohne `hygiene_vorlagen` und ohne `vorlage_id`
    gehen Objekte anlegen, ändern und archivieren, Durchführungen, Route `quellen` und der Löschschutz wie
    bisher; eine mitgeschickte `vorlage_id` wird ignoriert (13 von 13).
  - Danach das Skript: legt die Sammlung gesperrt an und ergänzt `vorlage_id`; `anwenden` sichert und setzt nur
    die Regeln von `hygiene_vorlagen` (die übrigen und `users` „schon so“); der zweite Lauf ändert nichts und
    sichert nichts.
  - Hook vergessen (Skript mit dem alten Hook): Sammlung und Feld werden angelegt, „alter Stand“ als Hinweis,
    `anwenden` setzt keine Regel und sichert nichts. Nach dem Kopieren des Hooks wie oben.
  - `zurueck` mit der Sicherung vom Nachtrag sperrt `hygiene_vorlagen` wieder, `users` bleibt; eine von Hand
    geänderte Regel der Vorlagen bleibt („seit dem Setzen geändert“); ganz zurück mit beiden Sicherungen sperrt
    alle drei Sammlungen.
- Frisch eingerichtet auf **0.23.4** und **0.40.5**: Skript zweimal (drei Sammlungen, dann nichts zu ändern), die
  Regeln am Server wörtlich wie hier, die bisherigen Prüfungen (in der jetzigen Fassung 161) und 132 neue, alle
  bestanden, ebenso die 132 im Nachtrag. Neu geprüft: Vorlagen anlegen, ändern, lesen mit denselben Personen wie
  oben (Leitung, Häkchen, befristet, Helfer, Teilnehmer mit Häkchen, gesperrt, abgelaufen, Ausbilder, Supervisor,
  andere Organisation, ohne Anmeldung); Felder und Grenzen (auch als Formular); Organisation bleibt; Archivieren
  mit Zeitpunkt vom Server und wieder in Gebrauch; `vorlage_id` mit leer, `std:…`, zehn ungültigen Kennungen, eigener,
  fremder, unbekannter und archivierter Vorlage, beim Ändern unverändert trotz inzwischen archivierter oder
  fremder Vorlage; Batch mit Vorlage und Objekt daraus in einer Buchung und mit einem ungültigen Teil (ganz
  abgelehnt); Löschen über die API gesperrt, als Superuser nur ohne verweisende Objekte (auch archivierte zählen,
  auch im Batch), Leeren, Löschen, Umbenennen und Import der Sammlung abgelehnt; Route `stand`.
- Gegenprobe auf 0.23.4 mit gesetzten Regeln, aber altem Hook: 55 der neuen Prüfungen schlagen an, dann bricht der
  Lauf ab, weil sich `hygiene_vorlagen` umbenennen ließ. Die Rauchprobe besteht auf 0.23.4 und 0.40.5.

**`users`, gefunden dabei und behoben (betraf nicht nur Hygiene):** Auf PocketBase **0.23.4** wirkte die Liste
der Rechte im Zweig der Ausbildungs-Verwalter nicht (`@request.body.permissions.<recht>` ist dort immer leer).
Gegenprobe mit der bisherigen Fassung: Ein Ausbildungs-Verwalter legte einen Teilnehmer mit Benutzerverwaltung
und eigenem Passwort an, meldete sich damit an und machte das Konto zur Leitung (`role = "admin"`, 200). Derselbe
Weg ging auf **allen** Versionen, auch 0.40.5, über eine befristete Benutzerverwaltung beim Anlegen
(`temp_permissions`, im Zweig nicht geprüft). Von 73 Prüfungen der Ausbildungs-Verwalter gingen auf 0.23.4 52
anders aus als gewollt, auf 0.40.5 6. Mit der neuen Fassung (Abschnitt „users: Rechte vergeben nur
Verantwortliche“) alle 73 wie gewollt, auf beiden Versionen, mit Update-Regel und mit Übergangsregel: Teilnehmer
anlegen und ändern wie die App (`Ausbildungen.tsx`, Rechte-Karte mit `false`, Unitas an und aus, nur Name),
Unitas, Chat, Notizen und QR geben, Benutzer mit eigenen Rechten verknüpfen und Rechte stehen lassen, die jemand
schon hat — erlaubt; jedes der 13 Rechte der Liste beim Anlegen, Ändern und Verknüpfen, befristete
Benutzerverwaltung, Rolle Leitung, andere Organisation, sich selbst Rechte geben — abgelehnt, ebenso die
Schreibweisen `1`, `1.0`, Text mit Leerzeichen oder Zeilenumbruch, `\u`-Escape (als Text und im Objekt),
doppelte Schlüssel (0.23.4 speichert sie: die Regeln läsen den ersten, Hooks wie `cirs.pb.js` den letzten), ein
gefälschtes `\"unitarii`, multipart und `@jsonPayload`. Die Leitung vergibt weiter jedes Recht.

**Offen:** Steht auf dem Server noch die Übergangsregel, kann sich jedes Konto ohne `permissions_migrated` beim
ersten Anmelden beliebige Rechte geben, auch ein neuer Teilnehmer eines Ausbildungs-Verwalters (bekannt, siehe
„Rechte-Übernahme beim ersten Login“; das Skript sagt es). Nicht gegen 0.28.4 geprüft (läuft nicht in Produktion).

## Einsatzdokumentation: API-Regeln

Owner, 05.12.2026: Wer bei welchem Einsatz war („Ich war dabei“), Fahrzeuge, Fahrtenbuch, Mängel an Fahrzeugen und
der Einsatzbericht. Grundlage dafür, dass später ein Einsatz auch aus FE2 entsteht und die Dokumentation daran hängt.
Rechnung in der App `src/lib/einsatzdoku/` (Prüffälle `src/lib/__tests__/einsatzdoku.test.ts`), Zwilling am Server
`pb_hooks/einsatzdoku-regeln.js` (Gleichlauf `einsatzdokuGleichlauf.test.ts`), Hook `pb_hooks/einsatzdoku.pb.js` mit
`pb_hooks/einsatzdoku-server.js`, eingerichtet mit `scripts/einsatzdoku-einrichten.py`. **Keine Alarmierung:** nichts
hier alarmiert, kein Push, und ein Mangel sperrt kein Fahrzeug („nicht einsatzbereit“ ist nur Anzeige).

### Entscheidungen des Owners (05.12.2026)

- **Einsatzbericht** (volle Adresse, Lage, Maßnahmen) sehen und bearbeiten nur, wer Einsätze verwaltet: Leitung
  (`role = "admin"`), Recht `einsaetze` (auch befristet), Supervisor. Die Adresse steht nur noch in
  `einsatz_berichte`, nie mehr in `einsaetze.adresse` (alte Werte zieht `adressen-umziehen` nach einer Sicherung
  um). Karte nur aus dem Bericht und nur auf Tippen.
- **Einsätze für alle Einsatzkräfte** (Grundrecht `dashboard`): eigene Einsätze, „Ich war dabei“, eigene Stunden;
  keine Adresse, kein Bericht, keine fremden Einträge. Einsatzkräfte lesen `einsaetze` nicht direkt, sondern über
  die Route `GET /api/responda/einsatzdoku/einsaetze` (Nummer, gesäubertes Stichwort, Beginn, Ende, Status). Das
  Recht `einsaetze` heißt in der Oberfläche „Einsätze verwalten“.
- Eigenes Recht **„Fahrzeuge verwalten“** (`fahrzeuge_verwalten`, auch befristet; Leitung und Supervisor immer):
  Stammdaten, Zählerstand, Fahrten bestätigen, Mängel bearbeiten. Fahrten eintragen und Mängel melden darf jede
  Einsatzkraft mit Zugang.
- **Führungskräfte dürfen ihre eigene Einsatzzeit bestätigen**; der Eintrag trägt dann sichtbar „selbst bestätigt“
  (`selbst_bestaetigt`, im Verlauf `selbst: true`), gesetzt vom Server.
- Selbst eintragen bis **30 Tage** nach dem Einsatz, ein Eintrag höchstens **24 Stunden**, Beginn höchstens 6 Stunden
  vor dem Einsatz, Ende höchstens 10 Minuten in der Zukunft. Die Führung trägt auch später nach.
- **Einsatz löschen gesperrt**, solange Einsatzzeiten oder Fahrten daran hängen (offene Einträge vorher entfernen;
  aufgehobene Fahrten zählen nicht).
- **Fahrtenbuch** lesen alle mit Zugang (Kilometerstand, wer das Fahrzeug hat). Bei Einsatzfahrten anderer blendet
  der Server aus, wer gefahren ist und wer eingetragen hat, samt freier Texte; sichtbar für die Führung, „Fahrzeuge
  verwalten“, den Superuser und wer selbst gefahren ist oder eingetragen hat (Durchsicht 10.12.2026, abgeleitet aus
  „keine fremden Einträge“; **vom Owner noch zu bestätigen**, ob Einsatzkräfte die Fahrer von Einsatzfahrten sehen
  sollen).
- **Kilometer rückwärts** (unter dem Stand der Fahrt davor oder über den der Fahrt danach) nur mit Begründung; die
  Fahrt ist dann zur Prüfung markiert (`km_pruefen`). Pumpenlaufzeit nur bei Fahrzeugen mit Haken (`pumpe`).
- Fahrten werden nie gelöscht. Nach der Bestätigung oder 24 Stunden nach dem Abschluss geht eine Änderung nur noch
  als Korrektur (neue Fahrt mit `korrektur_von`, Grund Pflicht; `nichtig` hebt eine Fahrt auf). Korrigiert wird nur
  die neueste Fassung; ist ein Glied der Kette bestätigt oder stammt es von der Verwaltung, korrigiert nur noch, wer
  Fahrzeuge verwaltet. Aufgehobene, noch nicht bestätigte Fahrten stehen für die Verwaltung unter „Zu prüfen“ und
  lassen sich dort bestätigen (Durchsicht 10.12.2026).
- Einsatzkräfte sehen keine fremden Einsatzzeiten, auch nicht über `einsatz_personen` (eigene Zeile oder Führung).
- Bescheinigung für den Arbeitgeber mit Datum, Zeiten und Nummer, ohne Stichwort (nur App).
- Aufbewahrung: vorerst kein automatisches Löschen (offen). Namen bleiben als Kopie am Eintrag, auch wenn das Konto
  gelöscht wird (Text-Kennungen, keine Relationen mit Löschen).
- Nie Namen oder Adressen in Logs oder Fehlertexten; Fehler antworten mit `grund` und deutschem Text. Einzelne
  Anfragen, keine Sammelbuchung (0.23.4 ersetzt dort die deutschen Meldungen).

### Paket 2: Gruppenführer, Standortprüfung, Fahrtenbuch automatisch, FE2, Probealarm (Owner, 10.12.2026)

- **Wer die Anwesenheit einträgt**, legt die Organisation fest (`einsatz_einstellungen.modus`): `selbst` (wie bisher:
  jede Person „Ich war dabei“, die Führung bestätigt) oder `gruppenfuehrer`: Wer sich bei einem Einsatz mit einer
  Funktion der Führungsebene (Verbands-, Zug-, Gruppen-, Staffel-, Fahrzeug-, Teamführer, `FUNKTIONEN` mit Ebene V, Z
  oder U) auf einem Fahrzeug eingetragen hat (nicht abgelehnt), trägt danach die Besatzung **dieses** Fahrzeugs ein.
  Diese Einträge gelten sofort als bestätigt: Quelle `gruppenfuehrer`, `eingetragen_von` und `geprueft_von` der
  Führer, im Verlauf `gruppenfuehrer: true` (alles vom Server). Die Besatzung liegt zeitlich in der eigenen Zeit des
  Führers auf diesem Fahrzeug, je Person und Fahrzeug ein Eintrag; wird sein Eintrag abgelehnt, entfernt oder
  geändert, geht seine Besatzung außerhalb seiner Zeit zurück auf offen (Durchsicht 11.12.2026). Als Führer zählt auch
  ein noch offener eigener Eintrag (so im Auftrag; mit dem Owner zu klären). Der eigene Eintrag des Führers folgt den
  bisherigen Regeln (offen, mit „Einsätze verwalten“ auch „selbst bestätigt“). Ohne Führung trägt man sich im Modus
  `gruppenfuehrer` selbst nur als Führer eines Fahrzeugs oder ohne Fahrzeug ein. Die Führung korrigiert in beiden
  Modi alles. Einstellen dürfen nur Leitung (`role = "admin"`) und Supervisor.
- **Standortprüfung beim eigenen Eintrag** (beide Modi, nur ohne „Einsätze verwalten“): Die Leitung legt bis zu 10
  Standorte fest (Name, Breite, Länge, Radius 50 bis 5000 m, Vorgabe 300) oder schaltet die Prüfung aus. Die App
  schickt den Standort des Geräts im Body mit (`geo: { lat, lng, genauigkeit }`); der Hook rechnet die Entfernung zum
  nächsten Standort (Haversine) und nimmt an, wenn sie höchstens Radius plus Genauigkeit ist (Genauigkeit höchstens
  100 m). Sonst deutsche Ablehnung (`standort_fehlt`, `standort_aussen`, `standort_ungenau`). Gespeichert wird **nie
  die Position**, nur `geo_im_bereich` und der Name des Standorts (`geo_standort`). Ehrlich: **Das Gerät meldet seinen
  Standort selbst.** Die Prüfung ist eine Hürde, kein Beweis; wer es darauf anlegt, kann einen Standort vortäuschen.
  Mitglieder bekommen die Einstellungen ohne Koordinaten (Name, Radius, an/aus).
- **Fahrtenbuch automatisch**: Hat ein Einsatz Fahrzeuge (aus FE2, dem Probealarm, von Hand am Einsatz oder sobald
  ein Eintrag mit Fahrzeug entsteht), legt der Server je Einsatz und Fahrzeug **genau eine** Einsatzfahrt als Entwurf
  an (`automatisch`, `entwurf`: Art Einsatz, Beginn = Alarmzeit, Ende = Einsatzende falls bekannt, ohne Kilometer,
  ohne Fahrer, unbestätigt; feste Kennung aus Einsatz und Fahrzeug, auch bei gleichzeitigen Anfragen nur eine). Gibt
  es zu dem Paar schon eine Fahrt (auch eine ausgefüllte oder aufgehobene), entsteht keine. Entwürfe zählen in keiner
  Kilometer-Prüfung und halten keinen Einsatz. Ausfüllen dürfen „Fahrzeuge verwalten“, „Einsätze verwalten“ (Leitung
  ist beides) und wer bei diesem Einsatz auf diesem Fahrzeug eingetragen ist; mit den Kilometern wird daraus eine
  normale Fahrt dessen, der ausfüllt (dann gelten die bisherigen Regeln). Solange unbestätigt und nicht ausgefüllt,
  lässt sich ein Entwurf **herausnehmen** (wirklich löschen) durch dieselben Personen; danach merkt sich der Einsatz
  das Fahrzeug (`fahrt_merker`), und der Entwurf entsteht nicht von selbst neu. Eine Einsatzfahrt von Hand neben einem
  Entwurf lehnt der Hook ab („Bitte diesen ausfüllen.“). Bestätigte und normale Fahrten bleiben „nie löschen“. Ändert
  die Führung Alarmzeit, Ende oder Nummer des Einsatzes, ziehen die Entwürfe nach.
- **FE2-Eingang** (Alamos FE2, Plugin „URL öffnen“): `GET` und `POST /api/responda/alarm/{schluessel}` mit `nummer`
  (`&EXTERNE_ID&`), `stichwort` (`&STICHW&`), `fahrzeuge` (`&EINSATZMITTEL_EIGENE&`, getrennt durch Komma, Semikolon
  oder Zeilenumbruch), `datum` (`&D&`, TT.MM.JJJJ) und `zeit` (`&U&`, HH:MM), deutsche Zeit. Je Organisation ein
  Schlüssel (32 Zeichen), gespeichert **nur als SHA-256**, erzeugt oder erneuert von Leitung oder Supervisor; der
  Klartext steht nur einmal in der Antwort. Abschaltbar. Gleiche Nummer (60 Tage um die Alarmzeit) = derselbe Einsatz,
  dann kommen nur neue Fahrzeuge dazu. Fahrzeuge über den Funkrufnamen oder den Namen (ohne Rücksicht auf
  Groß/Klein, Leerzeichen, Binde-, Schräg- und Unterstriche; nur ein eindeutiger Treffer zählt), nicht zuordenbare
  bleiben als Text am Einsatz. **Nie eine Adresse über GET** (sie stünde im Log); eine Adresse nur im POST-Body
  (`strasse`, `hausnummer`, `plz`, `ort`, `ortsteil`, `objekt`, `adresse`), dann nur in den Einsatzbericht. Herkunft
  `fe2`. Antwort knapp `{ ok, grund }`, keine Daten. Bremse je Schlüssel (300 Meldungen in 10 Minuten; schon bekannte,
  `unveraendert`, zählen nicht, weil FE2 je Einsatzmittel meldet) und ein gemeinsamer Zähler für alle falschen
  Schlüssel (30 in 10 Minuten); nie ein Zähler je Absender, sonst wüchse der Speicher von PocketBase mit jeder Adresse
  (Durchsicht 11.12.2026). Die Bremse steht im Speicher des Prozesses und beginnt nach einem Neustart neu (0.23.4 hat
  kein `setFunc`). Wird gebremst, steht unter Einsätze → Einstellungen „gebremst“ mit dem Hinweis, fehlende Einsätze
  von Hand nachzutragen. Im Log von PocketBase steht die Anfrage als
  `/api/responda/alarm/-` (ohne Schlüssel und Abfrage), dazu eine Zeile `[alarm] FE2` nur mit Ergebnis und Zahlen.
- **Probealarm** (nur Supervisor): Organisation, Stichwort, Nummer (leer: `PROBE-JJJJMMTT-HHMM`), Fahrzeuge, Zeit;
  **derselbe Verarbeitungsweg** wie FE2, ohne Schlüssel, Herkunft `probe`. Die Nummer einer Probe beginnt **immer**
  mit `PROBE-` (der Server stellt es voran: „17“ wird `PROBE-17`; Durchsicht 11.12.2026: eine Probe mit der Nummer
  eines späteren echten Einsatzes zog dessen Protokolle und Alamos auf sich). Proben treffen nur Proben; die Nummer
  eines echten Einsatzes ist für eine Probe belegt. Umgekehrt hängt sich nie ein Protokoll, eine Produktausgabe
  (`einsatz-regeln.js`, `vorhanden`) oder ein Alarm aus Alamos (`alamos-regeln.js`, `doppelt`) an eine Probe. Die
  Probealarm-Seite liest Fahrzeuge und Proben jeder Organisation über `GET /api/responda/alarm/probe` und löscht über
  `POST /api/responda/alarm/probe/loeschen` (die Regeln der Sammlungen lassen nur die eigene Organisation zu). Probe-Einsätze sind überall markiert (`probe` in der Route,
  `einsatz_probe` an Einträgen und Fahrten), zählen in keiner Stunden-Übersicht, Bescheinigung oder Statistik
  (`src/lib/einsatzdoku/stunden.ts`, `ohneProbeEintraege`) und keiner Kilometer-Prüfung. Supervisor und Leitung
  löschen sie samt Einträgen, automatischen und ausgefüllten Fahrten und Bericht (die Löschsperre gilt für Proben
  nicht; „Einsätze verwalten“ allein nur eine Probe ohne Einträge und Fahrten). Herkunft `probe` setzt nur der
  Server; ein echter Einsatz wird nie zur Probe und umgekehrt (auch nicht durch den Superuser).
- **Responda alarmiert nie**: kein Push, keine Benachrichtigung aus FE2 oder dem Probealarm.

### Schritte auf dem Server

Erst die Hooks, dann die Regeln, dann die App (Push auf `main`).

1. Hooks kopieren und PocketBase neu starten. `einsaetze.pb.js` lädt beim Löschen eines Einsatzes
   `einsatzdoku-server.js` und `einsatzdoku-regeln.js`, deshalb alle zusammen; `formular-regeln.js` und
   `push-regeln.js` kennen das Modul `fahrzeuge` (`MODUL_IDS`):
   ```bash
   cd /opt/responda-quelle && git pull
   cp pb_hooks/einsatzdoku.pb.js pb_hooks/einsatzdoku-server.js pb_hooks/einsatzdoku-regeln.js \
      pb_hooks/einsaetze.pb.js pb_hooks/einsatz-regeln.js pb_hooks/alamos.pb.js pb_hooks/alamos-regeln.js \
      pb_hooks/formular-regeln.js pb_hooks/push-regeln.js /opt/pb_hooks/
   systemctl restart pocketbase
   ```
2. `python3 scripts/einsatzdoku-einrichten.py` (anzeigen, ändert nichts): prüft, dass der Hook läuft
   (`GET /api/responda/einsatzdoku/einsaetze` ohne Anmeldung 401 mit `grund`, `GET /api/responda/einsatzdoku/stand`
   als Superuser nennt Fassung und Teile; ohne Hook 404, dann ändert das Skript nichts), zeigt die heutigen Regeln
   von `einsaetze` und `einsatz_personen` im Wortlaut, Zahlen (Einsätze, davon mit Adresse am Einsatz, mit
   Alamos-Nummer, Einträge in `einsatz_personen`), welche Sammlungen und Felder fehlen und welche Regeln es setzen
   würde (für `einsaetze` und `einsatz_personen` mit dem neuen Wortlaut). Zeigt nie Namen, Adressen oder Inhalte.
3. `python3 scripts/einsatzdoku-einrichten.py anwenden`:
   - legt `einsatz_berichte`, `fahrzeuge`, `einsatz_anwesenheit`, `fahrten` und `fahrzeug_maengel` an (alle Regeln
     gesperrt, bis sie gesetzt sind) oder ergänzt fehlende Felder und Indizes; an `einsaetze` die Felder `alarm_am`,
     `ende_am` und `herkunft`. Ist `adresse`, `keyword` oder `unit` an `einsaetze` Pflicht, hebt es das auf (die
     Adresse steht künftig im Bericht). Felder mit anderem Typ oder anderer Auswahl zeigt es nur.
   - sichert die bisherigen Regeln nach `~/einsatzdoku-regeln-vorher-<Zeit>.json` (überschreibt nie eine Sicherung;
     Ordner mit `RESPONDA_SICHERUNG` änderbar) und setzt die Regeln der fünf Sammlungen, nur für Teile, die der Hook
     meldet;
   - `einsaetze` (List, View, Create, Update) und `einsatz_personen` (List, View) je nur nach der Eingabe `JA`, weil
     der heutige Stand am Server unbekannt ist. Danach lesen nur noch Leitung, Recht Einsätze und Supervisor die
     Einsätze direkt; die Löschregel von `einsaetze` bleibt (`scripts/einsaetze-einrichten.py`).
   - `users`: „Fahrzeuge verwalten“ in die Liste der Rechte, die Ausbildungs-Verwalter nicht vergeben (Fassung im
     Abschnitt „users: Rechte vergeben nur Verantwortliche“, Stand 05.12.2026, dieselbe wie
     `scripts/hygiene-einrichten.py`), nur wenn die Regel am Server genau einer bekannten früheren Fassung
     entspricht; sonst ändert es nichts und verweist auf den Abschnitt.
   Beliebig oft ausführbar; ist nichts zu ändern, sichert es auch nichts.
4. `python3 scripts/einsatzdoku-einrichten.py adressen-umziehen`: legt ein PocketBase-Backup
   `vor-adressen-umzug-<Zeit>.zip` an (wartet, bis es da ist), fragt nach der Eingabe `UMZIEHEN` und schreibt dann je
   Einsatz die Adresse aus `einsaetze.adresse` in den Bericht (`einsatz_berichte.adresse_alt`, höchstens 500
   Zeichen; steht dort schon eine andere, kommen beide hinein) und leert sie am Einsatz; den Platzhalter „–“ leert
   es nur. Gibt nur Zahlen aus. Zurück nur über das Backup.
5. In der Benutzerverwaltung „Fahrzeuge verwalten“ an die vergeben, die außer der Leitung Fahrzeuge pflegen
   (Gerätewart), und prüfen, wer „Einsätze verwalten“ hat: Diese Personen sehen Berichte samt Adresse.
6. **Paket 2 (10.12.2026)**: dieselben Hook-Dateien kopieren und neu starten (Schritt 1), dann wieder
   `python3 scripts/einsatzdoku-einrichten.py` (anzeigen) und `… anwenden`. Das Skript legt `einsatz_einstellungen`
   an (alle Regeln gesperrt), ergänzt an `einsaetze` `einsatz_fahrzeuge` und `fahrt_merker`, an `einsatz_anwesenheit`
   `einsatz_probe`, `geo_im_bereich`, `geo_standort`, an `fahrten` `automatisch`, `entwurf`, `einsatz_probe`, hebt die
   Pflicht von `fahrten.fahrer_id` auf (Entwürfe haben keinen Fahrer) und erweitert die Auswahl `quelle` um
   `gruppenfuehrer` und `herkunft` um `probe` (nur dazu, nie weg). Die neuen Regeln von `einsatz_anwesenheit` und
   `fahrten` setzt es erst, wenn der Hook Paket 2 meldet (`kann` in der Route `stand`); vorher sichert es wie immer.
   Danach in der App unter Einsätze → Einstellungen den Modus und die Standorte setzen und, falls gewünscht, den
   FE2-Schlüssel erzeugen (siehe „FE2 anbinden“).

### Bausteine

**Aktiv** (angemeldet, nicht gesperrt, nicht abgelaufen, keine Teilnehmenden):
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer"
```

**Organisation**: `organization_id = @request.auth.organization_id`; **neu in der eigenen Organisation**: `@request.body.organization_id = @request.auth.organization_id`.

**Organisation bleibt**:
```
(@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)
```

**Zugang** (Eintragen und Lesen, Grundrecht `dashboard`):
```
(@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**Führung** (Einsätze verwalten: Supervisor, Leitung, Recht `einsaetze`, auch befristet):
```
(@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**Fahrzeuge verwalten**:
```
(@request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now))
```

### Übersicht

| Collection | List/View | Create | Update | Delete |
|---|---|---|---|---|
| `einsaetze` (nach `JA`) | Aktiv + Organisation + Führung | Aktiv + neu in der eigenen Organisation + Führung | Aktiv + Organisation, bleibt + Führung | wie bisher (Führung) |
| `einsatz_berichte` | Aktiv + Organisation + Führung | Aktiv + neu in der eigenen Organisation + Führung | Aktiv + Organisation, bleibt + Einsatz bleibt + Führung | gesperrt |
| `fahrzeuge` | Aktiv + Organisation + Zugang | Aktiv + neu in der eigenen Organisation + Fahrzeuge verwalten | Aktiv + Organisation, bleibt + Fahrzeuge verwalten | gesperrt |
| `einsatz_anwesenheit` | Aktiv + Organisation + (eigene, selbst eingetragene oder Führung) | Aktiv + neu + Zugang + (für sich und offen, Besatzung (`besatzung: true`, prüft der Hook) oder Führung) | Aktiv + Organisation, bleibt + Einsatz und Person bleiben + (eigene offen mit Zugang oder Führung) | Aktiv + Organisation + offen + (eigene oder Führung) |
| `fahrten` | Aktiv + Organisation + Zugang | Aktiv + neu + Zugang + (kein Zählerstand oder Fahrzeuge verwalten) | Aktiv + Organisation, bleibt + Zugang + (Ersteller, Fahrer, automatischer Entwurf oder Fahrzeuge verwalten) | Aktiv + Organisation + Zugang + automatischer, unbestätigter Entwurf |
| `einsatz_einstellungen` | gesperrt | gesperrt | gesperrt | gesperrt |
| `fahrzeug_maengel` | Aktiv + Organisation + Zugang | Aktiv + neu + Zugang + offen | Aktiv + Organisation, bleibt + Fahrzeuge verwalten | gesperrt |
| `einsatz_personen` (nach `JA`) | Aktiv + Organisation des Einsatzes + (eigene Zeile oder Führung) | wie bisher | wie bisher | wie bisher |

**Gesperrt** heißt: Schloss stehen lassen (null), nicht leeren Text eintragen — leer heißt „öffentlich“. Die Regeln
lassen grob durch; was 0.23.4 in Regeln nicht prüfen kann (JSON, Zeiten, Kilometer, Verweise, wer was setzt), prüft
der Hook. JSON wie `angabe` und `verlauf` schreibt nur der Server; die Regeln prüfen nur Felder der obersten Ebene
(`status`, `user_id`, `art`, `einsatz_id`).

### Regeln wörtlich

**einsaetze List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsaetze Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsaetze Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsaetze Delete**: bleibt, wie in „Einsätze aus der Dokumentation“ (wortgleich mit List/Search).

**einsatz_berichte List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsatz_berichte Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsatz_berichte Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.body.einsatz_id:isset = false || @request.body.einsatz_id = einsatz_id) && (@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsatz_berichte Delete**: gesperrt (null); der Bericht geht mit seinem Einsatz (Hook).

**fahrzeuge List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**fahrzeuge Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now))
```

**fahrzeuge Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now))
```

**fahrzeuge Delete**: gesperrt (null) — archivieren statt löschen.

**einsatz_anwesenheit List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (user_id = @request.auth.id || (quelle = "gruppenfuehrer" && eingetragen_von = @request.auth.id) || @request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsatz_anwesenheit Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && ((@request.body.user_id = @request.auth.id && (@request.body.status:isset = false || @request.body.status = "offen")) || @request.body.besatzung = true || @request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsatz_anwesenheit Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.body.einsatz_id:isset = false || @request.body.einsatz_id = einsatz_id) && (@request.body.user_id:isset = false || @request.body.user_id = user_id) && ((user_id = @request.auth.id && status = "offen" && (@request.auth.permissions.dashboard = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.body.status:isset = false || @request.body.status = "offen")) || @request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**einsatz_anwesenheit Delete**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && status = "offen" && (user_id = @request.auth.id || @request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

**fahrten List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**fahrten Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.body.art != "zaehlerstand" || @request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now))
```

**fahrten Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (eingetragen_von = @request.auth.id || fahrer_id = @request.auth.id || (automatisch = true && entwurf = true) || @request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now)) && (@request.body.art:isset = false || @request.body.art != "zaehlerstand" || @request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now))
```

**fahrten Delete** (Paket 2: nur einen automatischen, unbestätigten Entwurf herausnehmen; wer darf, prüft der Hook)
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && automatisch = true && entwurf = true && bestaetigt_am = ""
```

**fahrzeug_maengel List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))
```

**fahrzeug_maengel Create**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && @request.body.organization_id = @request.auth.organization_id && (@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now)) && (@request.body.status:isset = false || @request.body.status = "offen")
```

**fahrzeug_maengel Update**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && organization_id = @request.auth.organization_id && (@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id) && (@request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now))
```

**fahrzeug_maengel Delete**: gesperrt (null).

**einsatz_personen List/Search und View**
```
@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer" && einsatz_id.organization_id = @request.auth.organization_id && (user_id = @request.auth.id || @request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now))
```

`users`: Update-, Übergangs- und Create-Regel in der Fassung im Abschnitt „users: Rechte vergeben nur
Verantwortliche“ (Stand 05.12.2026, mit `fahrzeuge_verwalten`).

### Felder

Alle neuen Sammlungen: `organization_id` (Text, Pflicht, 15), `created`, `updated` (Autodate). Verweise sind
Text-Kennungen (15 Zeichen) mit einer Kopie des Namens, die der Server setzt, nie Relationen mit Löschen: Einsatzzeiten
und Fahrten verschwinden weder mit einem Konto noch mit einem Fahrzeug. Die Kennungen vergibt die App (ein erneutes
Senden nach einem Funkloch legt nichts doppelt an).

`einsaetze` (neu): `alarm_am` (Datum), `ende_am` (Datum), `herkunft` (Auswahl `hand`, `alarmtext`, `doku`, `alamos`,
`fe2`). `adresse` bleibt als Feld, wird aber nicht mehr beschrieben.

`einsatz_berichte`: `einsatz_id` (Text, Pflicht, 15, eindeutiger Index), `strasse` (120), `hausnummer` (15), `plz`
(10), `ort` (80), `ortsteil` (80), `objekt` (120), `ort_zusatz` (200), `adresse_alt` (500, nur Umzug und Alamos;
in der App nur leeren), `breite` (−90…90), `laenge` (−180…180), `ausgerueckt_am`, `eingetroffen_am`,
`einsatzbereit_am` (Datum), `lage`, `massnahmen` (je 4000), `bearbeitet_von` (15), `bearbeitet_von_name` (200).
Indizes `idx_einsatz_berichte_einsatz` (eindeutig, `einsatz_id`) und `idx_einsatz_berichte_org`.

`fahrzeuge`: `name` (Pflicht, 40, je Organisation eindeutig unter den nicht archivierten), `funkrufname` (60),
`kennzeichen` (15), `art` (Auswahl `kdow`, `elw`, `mtw`, `hlf`, `lf`, `tsf`, `tlf`, `dlk`, `rw`, `gw`, `wlf`, `rtw`,
`ktw`, `nef`, `anhaenger`, `boot`, `sonstiges`, Pflicht), `standort` (120), `ohne_km`, `pumpe` (Haken),
`lager_ort_id` (15), `lager_ort_name` (120), `reihenfolge` (ganz, 0…999), `bemerkung` (300), `archiviert` (Datum).
Index `idx_fahrzeuge_org`.

`einsatz_anwesenheit`: `einsatz_id`, `user_id` (Pflicht, 15), `einsatz_nummer` (60), `einsatz_stichwort` (60),
`einsatz_beginn` (Datum), `user_name` (200), `funktion` (Auswahl `verbandsfuehrer`, `zugfuehrer`,
`gruppenfuehrer`, `staffelfuehrer`, `fahrzeugfuehrer`, `teamfuehrer`, `truppfuehrer`, `truppmann`, `maschinist`,
`melder`, `notfallsanitaeter`, `rettungssanitaeter`, `rettungsassistent`, `sanitaeter`, `fahrer`, `sonstiges`,
Pflicht), `atemschutz` (Haken), `atemschutz_minuten` (ganz, 0…600), `fahrzeug_id` (15), `fahrzeug_name` (40),
`ohne_fahrzeug` (Auswahl `geraetehaus`, `nachgerueckt`, `einsatzleitung`, `sonstiges`), `von`, `bis` (Datum,
Pflicht), `status` (Auswahl `offen`, `bestaetigt`, `korrigiert`, `abgelehnt`, Pflicht), `angabe`, `verlauf` (JSON),
`quelle` (Auswahl `selbst`, `fuehrung`, `protokoll`), `eingetragen_von` (15), `eingetragen_von_name` (200),
`geprueft_von` (15), `geprueft_von_name` (200), `geprueft_am` (Datum), `selbst_bestaetigt` (Haken), `bemerkung`
(300), `pruef_grund` (300). Indizes `idx_ed_anw_org_von`, `idx_ed_anw_einsatz`, `idx_ed_anw_person`.

`fahrten`: `fahrzeug_id` (Pflicht, 15), `fahrzeug_name` (40), `art` (Auswahl `einsatz`, `uebung`, `werkstatt`,
`bewegung`, `dienst`, `sonstiges`, `zaehlerstand`, Pflicht), `einsatz_id` (15), `einsatz_nummer` (60), `zweck` (120,
nie eine Zieladresse), `fahrer_id` (Pflicht, 15), `fahrer_name` (200), `beginn` (Datum, Pflicht), `ende` (Datum,
leer = Fahrt läuft), `km_beginn`, `km_ende` (ganz, 0…9 999 999), `pumpe_minuten` (ganz, 0…1440), `getankt_liter`
(0…1000), `adblue_liter` (0…200), `km_hinweis` (200), `km_pruefen` (Haken), `bemerkung` (500), `korrektur_von`
(15), `korrektur_grund` (200), `nichtig` (Haken), `eingetragen_von` (15), `eingetragen_von_name` (200),
`abgeschlossen_am`, `bestaetigt_am` (Datum), `bestaetigt_von` (15), `bestaetigt_von_name` (200). Indizes
`idx_fahrten_fz_beginn`, `idx_fahrten_einsatz`, `idx_fahrten_korrektur`.

`fahrzeug_maengel`: `fahrzeug_id` (Pflicht, 15), `fahrzeug_name` (40), `fahrt_id` (15), `beschreibung` (Pflicht,
1000), `schwere` (Auswahl `gering`, `eingeschraenkt`, `nicht_einsatzbereit`, Pflicht), `status` (Auswahl `offen`,
`in_arbeit`, `behoben`, `kein_mangel`, Pflicht), `gemeldet_von` (15), `gemeldet_von_name` (200), `bearbeitet_von`
(15), `bearbeitet_von_name` (200), `erledigt_am` (Datum), `notiz` (1000), `verlauf` (JSON). Indizes
`idx_fz_maengel_status`, `idx_fz_maengel_fahrzeug`.

`einsatz_einstellungen` (Paket 2, eine je Organisation, alle Regeln gesperrt): `organization_id` (Pflicht, 15, eindeutiger
Index `idx_ed_einst_org`), `modus` (Auswahl `selbst`, `gruppenfuehrer`), `geofence_an` (Haken), `standorte` (JSON:
`[{ name, lat, lng, radius }]`), `fe2_hash` (64, SHA-256 des Schlüssels, Index `idx_ed_einst_fe2`), `fe2_an` (Haken),
`fe2_erzeugt_am`, `fe2_letzte_am` (Datum), `fe2_letzte_ergebnis` (60, nur der Ergebniscode wie `neu`, `ergaenzt`,
`unveraendert`, `leer`, `bremse`). Nie die Position eines Geräts, nie der Klartext des Schlüssels, nie Inhalte eines
Alarms.

Paket 2 an den bestehenden Sammlungen: `einsaetze.einsatz_fahrzeuge` (JSON: zugeordnet `{ id, name, funkrufname,
quelle }`, nicht zugeordnet `{ id: "", text, quelle }`, `quelle` `alarm`, `anwesenheit` oder `hand`; höchstens 30),
`einsaetze.fahrt_merker` (JSON, Kennungen der Fahrzeuge, deren Entwurf herausgenommen wurde; nur der Server),
`einsaetze.herkunft` + `probe`; `einsatz_anwesenheit.einsatz_probe`, `geo_im_bereich` (Haken), `geo_standort` (60),
`quelle` + `gruppenfuehrer`; `fahrten.automatisch`, `entwurf`, `einsatz_probe` (Haken), `fahrer_id` nicht mehr
Pflicht.

Zwischenspeicher der App: `einsatz_berichte`, `einsatz_anwesenheit`, `fahrten` und `fahrzeug_maengel` stehen auf
der Liste ohne Zwischenspeicher (`src/lib/zwischenspeicherRegel.ts`, `vite.config.ts`); `fahrzeuge` darf
zwischengespeichert werden.

### Hook `pb_hooks/einsatzdoku.pb.js`

Die zweite Ebene hinter den Regeln. Rechnung in `einsatzdoku-regeln.js` (rein), Lesen und Schreiben in
`einsatzdoku-server.js`. Nur angemeldet aus `users`, nur die eigene Organisation („nicht gefunden“ und „fremde
Organisation“ sagen dasselbe); die Rechte liest `rechteAus` genau wie die Regeln (Aktiv, Zugang, Führung, Fahrzeuge
verwalten, auch befristet). Der Superuser ist von den Feldprüfungen ausgenommen, nicht aber vom Löschschutz und von
dem, was unveränderlich ist. Fehlertexte nennen nie einen Wert.

- **Sammlungen:** Löschen, Leeren, Import mit „fehlende löschen“ und Umbenennen der fünf Sammlungen sind gesperrt.
  **Nicht abgedeckt:** Felder in der Admin-Oberfläche entfernen.
- **`einsatz_berichte`:** Der Einsatz gehört zur Organisation; je Einsatz ein Bericht (deutsch: „Zu diesem Einsatz
  gibt es schon einen Bericht.“, bevor der eindeutige Index englisch antwortet; ein erneutes Senden derselben Kennung
  meldet PocketBase als doppelt, die App erkennt daran „schon gespeichert“). Einsatz und Organisation bleiben.
  Längen geprüft, Leerzeichen gesäubert; Koordinaten nur beide oder keine und in den Grenzen; Zeiten höchstens 10
  Minuten in der Zukunft; `adresse_alt` lässt sich in der App nur leeren. `bearbeitet_von` und `_name` aus der
  Anmeldung. Wird der Einsatz gelöscht, löscht `einsaetze.pb.js` den Bericht nach `e.next()`.
- **`fahrzeuge`:** Name 1 bis 40 Zeichen, eindeutig unter den nicht archivierten der Organisation (ohne Rücksicht auf
  Groß/Klein und Leerzeichen: „HLF 20“ = „hlf-20“; beim Anlegen zählt die gesendete Kennung selbst nicht), Art aus der Liste, Kennzeichen in Großbuchstaben; `lager_ort_id`
  muss ein nicht archivierter Lager-Ort der Organisation sein, den Namen setzt der Server (fehlt die Sammlung, bleibt
  das Feld leer); `archiviert` setzt der Server auf jetzt. Löschen (nur der Superuser) nur, solange keine Fahrten,
  Einsatzzeiten oder Mängel darauf verweisen, auch beim Leeren.
- **`einsatz_anwesenheit` anlegen:** Einsatz der Organisation; Nummer, Stichwort (gesäubert) und Beginn kopiert der
  Server. Ohne Führung nur für sich selbst und `offen`; mit Führung für ein aktives Mitglied der Organisation (keine
  Teilnehmenden, nicht gesperrt, nicht abgelaufen), `offen` oder `bestaetigt`. Funktion aus der Liste;
  Atemschutz-Minuten nur mit Atemschutz (sonst 0), höchstens 600 und nicht länger als der Eintrag. Fahrzeug der
  Organisation und nicht archiviert (Name vom Server), sonst `ohne_fahrzeug` Pflicht. Zeiten: `von` und `bis`
  Pflicht, `bis` nach `von`, höchstens 24 Stunden, `von` höchstens 6 Stunden vor dem Einsatzbeginn (ist nur der Tag
  bekannt, gilt der Tagesbeginn nach deutscher Zeit), `bis` höchstens 10 Minuten in der Zukunft; ohne Führung
  höchstens 30 Tage nach dem Einsatzbeginn. Keine Überschneidung mit einem anderen, nicht abgelehnten Eintrag
  derselben Person im selben Einsatz („Für diesen Einsatz bist du in dieser Zeit schon eingetragen.“). `user_name`
  (Name, sonst „Unbekannt“, nie die E-Mail), `angabe`, `verlauf`, `quelle` (`selbst`, `fuehrung`, `protokoll` nur,
  wenn die Person in `einsatz_personen` steht), `eingetragen_*`, `geprueft_*` und `selbst_bestaetigt` setzt der
  Server; Gesendetes wird überschrieben.
- **Wege in Einsätze in Filtern (alle Sammlungen):** PocketBase 0.23.4 prüft bei Filtern und Sortierungen über
  Verweise die Regeln der Zielsammlung nicht. Über `einsatz_personen?filter=einsatz_id.adresse ~ "M%"` oder
  `users?filter=einsatz_personen_via_user_id.einsatz_id = "…"` ließen sich Adresse, Vermerke, Stichwort und wer bei
  welchem Einsatz war erraten, auch für Teilnehmende (Durchsicht 10.12.2026, lokal auf 0.23.4 nachgestellt). Deshalb
  lehnt `onRecordsListRequest` (ohne Sammlungsnamen) Filter oder Sortierungen mit `einsatz_id.`, `einsaetze_via_` oder
  `einsatz_personen_via_` ab (400 `nur_fuehrung`), außer für die Führung und den Superuser; ebenso
  `onRealtimeSubscribeRequest` für Abos mit solchen Filtern. Die App braucht solche Wege nicht. `@collection.…` lehnt
  PocketBase für Konten ohnehin ab, `expand` hält die Regeln ein.
- **`fahrten` lesen:** Bei Einsatzfahrten (Art `einsatz` oder mit `einsatz_id`) anderer blendet `onRecordEnrich`
  `fahrer_id`, `fahrer_name`, `eingetragen_von`, `eingetragen_von_name`, `bestaetigt_von`, `bestaetigt_von_name`,
  `bemerkung`, `km_hinweis` und `korrektur_grund` aus (Liste, Ansicht, Realtime), außer für die Führung, „Fahrzeuge
  verwalten“, den Superuser und wer selbst gefahren ist oder eingetragen hat. Filter und Sortierungen über diese
  Felder lehnt der Hook dann ab (400 `nur_fuehrung`), auch in Realtime-Abos; sonst ließen sie sich erraten. Im
  Zweifel (Fehler im Hook) ausgeblendet.
- **`einsatz_anwesenheit` ändern:** `organization_id`, `einsatz_id` und `user_id` bleiben (auch für den
  Superuser), ebenso `quelle`, `eingetragen_*`, die Kopien vom Einsatz, `angabe`, `verlauf`, `selbst_bestaetigt` und
  `geprueft_*` (der Superuser ändert nur die Werte, etwa die Bemerkung). Die Person selbst nur, solange `offen`
  (dieselben Prüfungen; `angabe` wird nachgeführt). Die Führung: Werte gleich der Angabe ergibt `bestaetigt`,
  ungleich `korrigiert` (der Server entscheidet), `abgelehnt` nur mit Grund, zurück auf `offen` setzt die Angabe
  wieder ein; dazu `geprueft_von`, `_name`, `_am` und ein Eintrag im `verlauf` (höchstens 50). Prüft eine
  Führungskraft ihren eigenen Eintrag, steht `selbst_bestaetigt` (und `selbst: true` im Verlauf); prüft danach eine
  andere Führungskraft, fällt der Vermerk weg. Die Zeitgrenzen gelten auch für die Führung, die 30 Tage nicht.
- **`einsatz_anwesenheit` löschen:** nur `offen`, eigene oder mit Führung; geprüfte Einträge sind Nachweise, auch
  für den Superuser und beim Leeren.
- **`fahrten` anlegen:** Fahrzeug der Organisation, nicht archiviert (Name vom Server). `zaehlerstand` nur mit
  „Fahrzeuge verwalten“ und mit Grund. Art `einsatz`: Einsatz der Organisation Pflicht, Nummer vom Server; sonst
  `einsatz_id` leer. Fahrer ist ein Mitglied der Organisation (Name vom Server), ohne Angabe die anmeldende Person.
  `beginn` höchstens 10 Minuten in der Zukunft, ohne „Fahrzeuge verwalten“ höchstens 30 Tage zurück; `ende` nach
  `beginn`, höchstens 72 Stunden. Kilometer (nur ohne `ohne_km`): `km_beginn` Pflicht, `km_ende` Pflicht, sobald
  `ende` gesetzt ist, nicht kleiner als `km_beginn`, höchstens 2000 km je Fahrt; gegen die wirksamen Fahrten davor
  und danach (Korrekturen aufgelöst, ein Zählerstand setzt die Basis neu) nur mit Begründung (`km_hinweis`), dann
  `km_pruefen`. `pumpe_minuten` nur bei Fahrzeugen mit `pumpe`, sonst 0. Korrektur: `korrektur_von` ist eine Fahrt
  der Organisation, Grund Pflicht. Korrigiert wird nur die neueste Fassung (das letzte Glied der Kette; sonst „Diese
  Fahrt wurde schon korrigiert. Es gilt die neueste Fassung; bitte diese korrigieren.“, auch für die Verwaltung).
  Korrigieren dürfen „Fahrzeuge verwalten“ sowie Ersteller und Fahrer der Fassung, Letztere nur, solange kein Glied
  der Kette bestätigt ist und keines von der Verwaltung stammt (eingetragen von jemandem, der das Glied davor weder
  eingetragen hat noch gefahren ist; Durchsicht 10.12.2026: über die unbestätigte Urfahrt oder eine Korrektur der
  Verwaltung ließ sich eine bestätigte Fahrt still ändern oder aufheben). Mit `nichtig` werden keine Werte verlangt.
  `abgeschlossen_am` setzt der Server, `bestaetigt_*` werden beim Anlegen geleert. Ein erneutes Senden derselben
  Kennung meldet PocketBase als doppelt (die App erkennt daran „schon gespeichert“).
- **`fahrten` ändern:** Ist die Fahrt bestätigt oder vor mehr als 24 Stunden abgeschlossen: „Diese Fahrt ist
  abgeschlossen. Bitte eine Korrektur eintragen.“ (auch für den Superuser, der außerdem `eingetragen_*` nicht ändert).
  Hat sie schon eine Korrektur, gilt die neueste Fassung (ändern und bestätigen nur dort). Ersteller oder Fahrer im
  Fenster ändern mit denselben Prüfungen, nicht aber, wenn ein Glied davor bestätigt ist oder von der Verwaltung
  stammt; `eingetragen_*`, `korrektur_von` und `bestaetigt_*` bleiben. „Fahrzeuge verwalten“ bestätigt
  (`bestaetigen: true`, alle übrigen Felder bleiben gleich, keine laufende Fahrt); Fahrten anderer ändert sie nur als
  Korrektur.
- **`fahrten` löschen:** immer abgelehnt, auch für den Superuser und beim Leeren („Fahrten sind Nachweise. Bitte als
  nichtig korrigieren.“).
- **`fahrzeug_maengel`:** Anlegen mit Fahrzeug der Organisation (eine angegebene Fahrt muss zur Organisation und zum
  selben Fahrzeug gehören), Beschreibung 3 bis 1000 Zeichen, Status `offen`; `gemeldet_*` und der erste Eintrag im
  Verlauf vom Server. Ändern nur mit „Fahrzeuge verwalten“: Beschreibung, Fahrzeug, Fahrt und Meldung bleiben (auch
  für den Superuser); Status frei (auch zurück auf `offen`), eine geänderte Schwere steht im Verlauf;
  `erledigt_am` und `bearbeitet_*` vom Server. Löschen immer abgelehnt. Ein Mangel sperrt nichts.
- **`einsaetze` löschen** (`pb_hooks/einsaetze.pb.js`): abgelehnt, solange `einsatz_anwesenheit` mit dieser
  `einsatz_id` besteht oder eine wirksame Fahrt (Korrekturketten aufgelöst, aufgehobene zählen nicht) auf den Einsatz
  zeigt, mit je eigener Meldung, vor `e.next()` und noch einmal in `onRecordDelete` (auch beim Leeren, auch für den
  Superuser). Fehlt eine Sammlung, zählt sie nicht.
- **`einsaetze` ändern** (`pb_hooks/einsaetze.pb.js`): nach `e.next()` die Kopien an Einsatzzeiten und
  Einsatzfahrten nachführen (Nummer, Stichwort gesäubert, Beginn).

- **Paket 2 (10.12.2026):**
  - `einsatz_anwesenheit` anlegen mit `besatzung: true` (Body): Besatzung durch den Führer (siehe oben); Person
    aktives Mitglied der Organisation, Fahrzeug genau das, das die anmeldende Person bei diesem Einsatz führt
    (`kein_fuehrer`, 403), nicht sie selbst, Zeiten wie beim eigenen Eintrag (30 Tage, 24 Stunden, Überschneidung)
    und nur innerhalb der eigenen Zeit des Führers auf diesem Fahrzeug (400 `besatzung_zeit`), je Person und Fahrzeug
    ein Eintrag (400 `besatzung_doppelt`). Wird der Eintrag eines Führers abgelehnt, gelöscht oder in Fahrzeug,
    Funktion oder Zeit geändert, gehen seine selbst bestätigten Besatzungseinträge außerhalb seiner verbliebenen Zeit
    zurück auf offen (`besatzungZuruecksetzen`, Verlauf „Responda“); was die Führung selbst geprüft hat, bleibt.
    Modus `selbst`: 403 `modus`. Eigener Eintrag ohne Führung: Modus `gruppenfuehrer` mit Fahrzeug nur als Führer
    (403 `modus_gruppenfuehrer`), Standortprüfung aus `geo` (400 `standort_*`), gespeichert nur `geo_im_bereich` und
    `geo_standort`. `einsatz_probe` vom Einsatz. Nach dem Speichern: Fahrzeug an den Einsatz (Quelle `anwesenheit`)
    und sein Entwurf (auch beim Ändern des Fahrzeugs).
  - Lesen: Der Führer liest die Besatzung, die er eingetragen hat (Regel `quelle = "gruppenfuehrer" &&
    eingetragen_von = @request.auth.id`; Durchsicht 11.12.2026: nicht mehr jeden Eintrag, den jemand einmal als
    Führung für andere angelegt hat). Grund einer Ablehnung, Verlauf, Angabe und wer geprüft hat blendet der Hook für
    alle außer der Person selbst und der Führung aus (`onRecordEnrich`, `ANWESENHEIT_PRUEF_FELDER`).
  - `einsatz_anwesenheit` löschen: Einträge eines Probealarms gehen ohne Anfrage mit ihm (`onRecordDelete` mit
    `einsatz_probe`); über die API gilt weiter „nur offen“.
  - `fahrten`: Entwürfe ausfüllen (siehe oben, 403 `nicht_eigen` für Unbeteiligte; Fahrzeug, Art und Einsatz bleiben;
    erst ausfüllen, dann bestätigen), Einsatzfahrt neben Entwurf 400 `entwurf_da`, Korrektur eines Entwurfs 400
    `entwurf`. Löschen über die API nur für Entwürfe (Regel), der Hook prüft wer (`herausnehmenPruefen`, 403 `recht`)
    und setzt danach den Merker; `onRecordDelete` lässt nur Entwürfe und Fahrten eines Probealarms durch. Der
    Superuser ändert `automatisch`, `entwurf` und `einsatz_probe` nicht.
  - `einsaetze` anlegen und ändern über die API (`einsatzPruefen`): Herkunft neu nur `hand` oder `alarmtext`, ändern
    nur zwischen diesen; `fahrt_merker` nur der Server; `einsatz_fahrzeuge` nur Fahrzeuge der Organisation (Name und
    Funkrufname vom Server; archivierte nur, wenn sie schon dastanden), Texte bleiben. Danach Entwürfe für die
    zugeordneten Fahrzeuge. Löschen: ein Probealarm mit Einträgen oder Fahrten nur durch Leitung oder Supervisor
    (403 `probe_recht`); danach gehen seine Einträge und Fahrten mit, bei echten Einsätzen nur die Entwürfe.

Muss ein Nachweis ausnahmsweise wirklich weg (etwa Datenschutz): Datei vorübergehend entfernen, neu starten,
löschen, Datei zurück, neu starten — und den Vorgang festhalten.

### Routen

`GET /api/responda/einsatzdoku/einsaetze?tage=30` — für Einsatzkräfte („Ich war dabei“). Nur angemeldete, aktive
Konten aus `users` (sonst 401 `nicht_angemeldet`), keine Teilnehmenden und nur mit Zugang (sonst 403
`nicht_berechtigt`, auch für den Superuser ohne Konto). Nur die eigene Organisation, Einsätze mit Beginn (Alarmzeit,
sonst Datum) in den letzten `tage` Tagen (1 bis 90, sonst 30), neueste zuerst, höchstens 200:
```json
{ "einsaetze": [{ "id": "…", "nummer": "…", "stichwort": "…", "beginn": "…", "ende": "…", "status": "…", "probe": false,
  "fahrzeuge": [{ "id": "…", "name": "HLF 20", "funkrufname": "Florian Musterstadt 40/1" }] }] }
```
Das Stichwort ist gesäubert (`stichwortKurz`: eine Zeile, höchstens 60 Zeichen; wirkt es nach Adresse oder Person,
ist es leer: Postleitzahl, Straßen samt „…str“ ohne Punkt, ein Wort mit Hausnummer wie „Hauptstr 12“, ein Name nach
„Patient“, „Fam.“, „Herr“, „Frau“ oder „bei“, ein Alter wie „84 J“, Felder wie „Ort:“, E-Mail, Links, mehr als 12
Wörter wie ein ganzer Alarmtext von Alamos; Durchsicht 10.12.2026). Ein Beginn genau um 12:00:00.000 UTC bedeutet
„nur der Tag bekannt“ (so schreibt die Dokumentation ein Datum); eine Alarmzeit, die zufällig darauf fällt, steht in
der Route und in den Kopien als 12:00:00.001 UTC. Nie Adresse, Vermerke, Karte, Organisationen, Verknüpfungen oder
Alamos-Nummer. `probe`: Probealarm; `fahrzeuge`: nur zugeordnete (Texte aus FE2 nicht). Antworten mit `grund` und
deutschem `message`, `Cache-Control: no-store`.

`GET /api/responda/einsatzdoku/stand` — für das Skript: nur der Superuser bekommt
`200 { "fassung": 2, "regeln": 2, "teile": ["bericht", "fahrzeuge", "anwesenheit", "fahrten", "maengel", "einstellungen"], "sammlungen": […],
"kann": ["gruppenfuehrer", "geofence", "entwuerfe", "fe2", "probe"] }` (ohne
Anmeldung 401 `nicht_angemeldet`, andere Konten 403). Ohne Hook 404; dann setzt das Skript keine Regeln. Die
Rauchprobe (`scripts/hooks-rauchprobe.mjs`) prüft, dass die Route ohne Anmeldung 401 mit `grund` liefert.

Paket 2 (alle mit `grund` und deutschem `message`, `Cache-Control: no-store`; 401 `nicht_angemeldet` ohne gültige
Anmeldung, 403 `nicht_berechtigt` ohne Recht oder für ein anderes Konto als `users`):

- `GET /api/responda/einsatzdoku/einstellungen[?organization_id=…]` — Mitglieder (Zugang oder Führung) der eigenen
  Organisation; eine andere Organisation nur der Supervisor.
  ```json
  { "eingerichtet": true, "modus": "gruppenfuehrer", "geofence": { "an": true, "standorte": [{ "name": "Gerätehaus", "radius": 300 }] },
    "fe2": null, "darf_einstellen": false }
  ```
  Leitung (eigene Organisation) und Supervisor: Standorte mit `lat`, `lng`, dazu
  `"fe2": { "an": true, "erzeugt_am": "…", "letzte": { "am": "…", "ergebnis": "neu" } }` und `darf_einstellen: true`.
  Nie der Schlüssel oder sein Hash.
- `POST /api/responda/einsatzdoku/einstellungen` `{ "organization_id"?: "…", "modus"?: "selbst" | "gruppenfuehrer",
  "geofence"?: { "an"?: true, "standorte"?: [{ "name": "Gerätehaus", "lat": 49.3762, "lng": 10.1784, "radius": 300 }] } }`
  — Leitung (eigene) und Supervisor (jede); nicht Gesendetes bleibt. Antwort wie GET (voll). 400 mit `grund`
  `modus`, `geofence`, `standorte`, `standort`, `standort_name`, `standort_lat`, `standort_lng`, `standort_radius`;
  503 `nicht_eingerichtet` ohne Sammlung.
- `POST /api/responda/alarm/schluessel` `{ "organization_id"?: "…", "aktion": "erzeugen" | "aus" }` — Leitung (eigene),
  Supervisor (jede). `erzeugen`: `{ "ok": true, "an": true, "schluessel": "<32 Zeichen>", "pfad": "/api/responda/alarm/<…>",
  "vorlage": "/api/responda/alarm/<…>?nummer=&EXTERNE_ID&&stichwort=&STICHW&&fahrzeuge=&EINSATZMITTEL_EIGENE&&datum=&D&&zeit=&U&" }`
  (der Klartext nur hier; ein früherer Schlüssel gilt nicht mehr). `aus`: `{ "ok": true, "an": false }`.
- `GET|POST /api/responda/alarm/{schluessel}` — FE2 (siehe „FE2 anbinden“). Antwort `{ "ok": true, "grund": "neu" |
  "ergaenzt" | "unveraendert" }` (bei GET mit Adresse `…_adresse_ignoriert`), sonst `{ "ok": false, "grund": … }` mit 400
  `leer` / `zu_alt` / `zeit`, 403 `schluessel` (unbekannt, abgeschaltet, falsches Format), 429 `bremse`, 500 `fehler`,
  503 `nicht_eingerichtet`. Jeden gespeicherten Code übersetzt die App (`FE2_ERGEBNISSE` in
  `src/pages/einsaetze/einstellung.ts`; ein Prüffall liest die Codes aus Hook und Rechnung).
- `POST /api/responda/alarm/probe` `{ "organization_id": "…", "nummer": "" , "stichwort": "Probe THL 1",
  "fahrzeuge": "Florian Musterstadt 40/1; …", "datum": "TT.MM.JJJJ", "zeit": "HH:MM" }` — nur Supervisor. Antwort
  `{ "ok": true, "grund": "neu" | "ergaenzt" | "unveraendert", "einsatz_id": "…", "nummer": "PROBE-…", "neu": true,
  "zugeordnet": [{ "id", "name", "funkrufname" }], "unbekannt": ["…"], "entwuerfe": 1 }`; 409 `nummer_belegt`, 400
  `leer`/`zu_alt`/`organisation`, 429 `bremse`.
- `GET /api/responda/alarm/probe?organization_id=…` — nur Supervisor: `{ "organization_id", "fahrzeuge": [{ "id", "name",
  "funkrufname" }], "einsaetze": [{ "id", "nummer", "stichwort", "alarm_am", "status", "fahrzeuge": […], "unbekannt": […],
  "eintraege": 0, "fahrten": 1 }], "fe2": { "an", "erzeugt_am", "letzte": { "am", "ergebnis" } } }` (die letzten 20
  Probealarme; nie Adresse oder Bericht).
- `POST /api/responda/alarm/probe/loeschen` `{ "id": "…" }` — Supervisor (jede Organisation), Leitung (eigene):
  `{ "ok": true, "eintraege": 1, "fahrten": 2 }`; 400 `keine_probe` für echte Einsätze, 404 `einsatz`. In der eigenen
  Organisation geht auch `DELETE /api/collections/einsaetze/records/{id}` (Führung; mit Einträgen oder Fahrten nur
  Leitung und Supervisor).
- Besatzung eintragen: `POST /api/collections/einsatz_anwesenheit/records` mit den Feldern wie „Ich war dabei“ für die
  andere Person (`user_id`, `fahrzeug_id` = das eigene Fahrzeug, `funktion`, `von`, `bis`, …) und `"besatzung": true`.
- Eigener Eintrag mit Standort: dasselbe für sich selbst mit `"geo": { "lat": 49.3765, "lng": 10.1784, "genauigkeit": 15 }`.
- Entwurf herausnehmen: `DELETE /api/collections/fahrten/records/{id}`; ausfüllen: `PATCH` mit Kilometern (und Ende).

### FE2 anbinden (für den FE2-Admin)

1. In Responda (Einsätze → Einstellungen, Leitung) oder auf der Probealarm-Seite (Supervisor) „Schlüssel erzeugen“.
   Der Schlüssel steht nur einmal da; geht er verloren, einen neuen erzeugen (der alte gilt dann nicht mehr).
2. In FE2 eine Regel mit dem Plugin **„URL öffnen“** anlegen, Methode GET, Adresse:
   `https://api.responda.systems/api/responda/alarm/<SCHLÜSSEL>?nummer=&EXTERNE_ID&&stichwort=&STICHW&&fahrzeuge=&EINSATZMITTEL_EIGENE&&datum=&D&&zeit=&U&`
   FE2 ersetzt die Platzhalter; Werte mit Leerzeichen oder Umlauten müssen URL-kodiert ankommen (in FE2 die Kodierung
   der Parameter eingeschaltet lassen). Soll die Adresse mit in den Einsatzbericht, statt GET einen **POST** mit den
   Feldern im Body (Formular oder JSON) und zusätzlich `strasse`, `hausnummer`, `plz`, `ort`, `ortsteil`, `objekt`;
   **nie eine Adresse in die URL** (sie stünde im Log; der Server übernimmt sie über GET ohnehin nicht).
3. In Responda bei jedem Fahrzeug den Funkrufnamen genau so eintragen, wie FE2 ihn unter „Eigene Einsatzmittel“
   meldet (z. B. „Florian Musterstadt 40/1“); Groß/Klein, Leerzeichen und Bindestriche spielen keine Rolle.
4. Mit einem Testalarm in FE2 oder dem Probealarm prüfen; unter Einsätze → Einstellungen steht „letzte Meldung“ mit
   Zeit und Ergebnis (`neu`, `ergaenzt`, `unveraendert`, `leer`, `bremse`, …), nie mit Inhalten.

### Rücknahme

Paket 2 zurücknehmen: zuerst in FE2 die Regel „URL öffnen“ abschalten, dann die Regeln wie unten zurück (die
Sicherung enthält die Fassung vor Paket 2), dann die vorherigen Hook-Dateien kopieren und neu starten.
`einsatz_einstellungen` und die neuen Felder bleiben (ohne Hook liest sie niemand; alle Regeln sind gesperrt).

Regeln mit `python3 scripts/einsatzdoku-einrichten.py zurueck <Sicherung>` zurück (die fünf Sammlungen sind dann
wieder gesperrt, `einsaetze` und `einsatz_personen` wie vorher); es setzt nur Regeln zurück, die seitdem niemand
geändert hat. Danach `einsatzdoku.pb.js` aus `/opt/pb_hooks` entfernen und neu starten; `einsatzdoku-server.js` und
`einsatzdoku-regeln.js` bleiben liegen, solange `einsaetze.pb.js` sie lädt (sonst auch den vorherigen
`einsaetze.pb.js` kopieren). Die Sammlungen und Felder bleiben. **`users` bleibt auf der neuen Fassung** (sie schadet
ohne Einsatzdokumentation nicht); nur mit `… zurueck <Sicherung> users` auch `users`, und nur, wenn dort noch genau
die neue Fassung steht. Umgezogene Adressen kommen nur über das Backup `vor-adressen-umzug-…zip` zurück an den
Einsatz.

### Geprüft

Gegen **PocketBase 0.23.4** (Produktion) und **0.40.5**, je ein frisches Verzeichnis mit zwei Organisationen
(Feuerwehr Musterstadt, Feuerwehr Beispielhausen) und nur erfundenen Daten (05.12.2026). Zuerst das Skript:
Anzeigen (ändert nichts, zeigt die Regeln von `einsaetze` und `einsatz_personen`), `anwenden` mit `JA` (Sammlungen,
Felder, Indizes, Regeln, `users` von der Fassung 04.12.2026 auf die neue), zweiter Lauf ohne Änderung und ohne
Sicherung, `adressen-umziehen` zweimal (Backup, Berichte angelegt und ergänzt, Platzhalter geleert; der zweite Lauf
findet nichts mehr), auf 0.23.4 dazu `zurueck` (ohne und mit `users`) und das Skript ohne Hook (legt nichts an, setzt
keine Regel, sichert nichts). `scripts/hygiene-einrichten.py` erkennt die neue Fassung von `users` als „wie in der
Doku“.
Dann je Version 183 Prüfungen, alle bestanden: Leitung, Einsatzkraft, Führung (Recht Einsätze, befristet gültig und
abgelaufen), Gerätewart mit „Fahrzeuge verwalten“ (auch befristet), ohne Zugang, Teilnehmende mit Häkchen, gesperrt
mit altem Token, Konto ohne Namen, Leitung und Einsatzkraft der anderen Organisation, ohne Anmeldung, Superuser —
Route (Fenster 30/60/90 Tage, nur die eigene Organisation, nur die sechs Felder, Stichwort mit Adresse leer, nur der
Tag bekannt), Bericht (nur Führung lesen und schreiben, einer je Einsatz auf Deutsch, Einsatz bleibt, Grenzen),
Fahrzeuge (Rechte, Name doppelt, Lager-Ort fremd und archiviert, Archivieren), „Ich war dabei“ (nur für sich, fremde
Organisation, 30 Tage, 24 Stunden, 6 Stunden vor dem Einsatz, Zukunft, Überschneidung, Fahrzeug archiviert, ohne
Fahrzeug, Atemschutz), Prüfen (bestätigt, korrigiert mit Angabe, abgelehnt nur mit Grund, zurück auf offen,
„selbst bestätigt“ beim Anlegen und später, durch eine andere Führung wieder weg), Löschen (nur offen, Leeren
abgelehnt), Fahrten (Kilometer rückwärts nur mit Begründung und markiert, über 2000 km, Ende vor Beginn, Einsatzfahrt,
Anhänger ohne Kilometer, Pumpe nur mit Haken, Zählerstand nur verwalten und mit Grund, Fahrer fremd, 30 Tage, ändern im
Fenster, nach 24 Stunden und nach der Bestätigung nur Korrektur, Korrektur fremd und bestätigt, nichtig, Löschen und
Leeren abgelehnt), Mängel (melden, nur offen, Fahrt eines anderen Fahrzeugs, bearbeiten nur verwalten, Beschreibung
bleibt, Schwere im Verlauf, Löschen abgelehnt), Einsatz löschen (mit Nachweisen gesperrt, auch für den Superuser und
beim Leeren; ohne Nachweise geht der Bericht mit), Sammlungen löschen und umbenennen abgelehnt, Alamos (Adresse nur
im Bericht, Doppelte über die Adresse im Bericht erkannt), `einsatz_personen` (eigene Zeile, Führung alle, andere
Organisation nichts), `users` (Ausbildungs-Verwalter vergibt „Fahrzeuge verwalten“ nicht, auch nicht als Text; die
Leitung schon).
Nach der Durchsicht vom 10.12.2026 erneut, je Version 258 Prüfungen, alle bestanden; dazu: Filter und Sortierungen über
`einsatz_id.…` und `einsatz_personen_via_…` (Einsatzkraft, Teilnehmende, ohne Zugang, abgelaufene Führung: 400;
Führung, befristete Führung, Superuser: 200; Rückverweis über `users`; Realtime-Abo mit solchem Filter), Fahrtenbuch
(fremde Einsatzfahrt ohne Fahrer und freie Texte für die Einsatzkraft, eigene und Übungsfahrten mit Namen, Führung,
Verwaltung und Superuser mit Namen; Filter, Sortierung und Realtime über Fahrer gesperrt, die Filter der App
erlaubt), Korrekturketten (Korrektur der Verwaltung an einer bestätigten Fahrt ändert und korrigiert der Fahrer nicht,
eine bestätigte Korrektur lässt sich nicht über die Urfahrt aufheben, nur die neueste Fassung, auch für die
Verwaltung), erneutes Senden (Bericht, Fahrzeug, Korrektur, Eintrag: doppelte Kennung statt einer anderen Meldung),
Route (Stichwort „… bei Mustermann“ leer, Alarm um 12:00 UTC als 12:00:00.001Z, Kopie im Eintrag ebenso), Kopien
nachgeführt (Nummer und Stichwort an Eintrag und Fahrt), Einsatz mit aufgehobener Fahrt löschbar, das Aufheben
bestätigt nur die Verwaltung (danach korrigiert der Fahrer nicht mehr), was nur der Server
setzt, ändert auch der Superuser nicht (Fahrt nach 24 Stunden, `eingetragen_von`, Herkunft, Verlauf, Prüfung).
Gegenprobe auf 0.23.4 mit gesetzten Regeln, aber ohne `einsatzdoku.pb.js`: 184 der 258 Prüfungen schlagen an (die
Regeln allein lassen zu viel durch). Die Rauchprobe besteht auf 0.23.4 und 0.40.5. Gegen 0.28.4 lokal nicht geprüft
(nur in der CI).
**Paket 2 (11.12.2026)**: dieselben Läufe, erweitert, je Version (0.23.4 und 0.40.5) 353 Prüfungen, alle bestanden,
Rauchprobe auf beiden bestanden. Neu: Einstellungen (ohne Anmeldung, Mitglied liest ohne Koordinaten und schreibt
nicht, „Einsätze verwalten“ allein schreibt nicht, Radius 20 und „an ohne Standort“ abgelehnt, Komma in der Breite,
Vorgabe 300 m, fremde Leitung und fremdes Mitglied abgelehnt, Supervisor liest eine andere Organisation voll,
Superuser ohne Konto 403, Sammlung über die API gesperrt), Einsatz von Hand (Merker und Herkunft `probe`/`fe2` nur der
Server, Fahrzeug mit Namen vom Server, Text bleibt, archiviertes Fahrzeug neu abgelehnt, Entwurf entsteht),
Standortprüfung (ohne Standort, außen, ungenau, innen mit Name und ohne Position, Führung ohne Prüfung),
Gruppenführer (Truppmann auf Fahrzeug selbst abgelehnt, Führer offen, Besatzung bestätigt mit Quelle und Verlauf,
fremdes Fahrzeug, Nicht-Führer, fremde Person abgelehnt, Führer liest seine Besatzung, Besatzung liest nichts
Fremdes, Führer ändert den bestätigten Eintrag nicht, Führung lehnt ab, Modus `selbst` lehnt Besatzung ab), Entwürfe
(genau einer je Einsatz und Fahrzeug, auch aus der Anwesenheit; Einsatzfahrt von Hand daneben abgelehnt;
Unbeteiligte und fremde Organisation füllen nicht aus und nehmen nicht heraus; Fahrzeug bleibt; erst ausfüllen, dann
bestätigen; ausgefüllt = normale Fahrt; ausgefüllte nimmt auch der Superuser nicht heraus; herausgenommen entsteht
nicht neu, auch nicht über eine neue Anwesenheit oder eine Änderung am Einsatz; Ende zieht nach; echter Einsatz nur
mit Entwurf löschbar, Entwurf geht mit), FE2 (Schlüssel nur Leitung/Supervisor, nur als Hash, GET URL-kodiert mit
Umlaut, Alarmzeit deutscher Zeit, Funkrufname zugeordnet, Unbekanntes als Text, Entwurf, doppelt unverändert, gleiche
Nummer ergänzt, nicht ersetzte Platzhalter, Adresse über GET ignoriert und über POST nur im Bericht, Formular-POST,
Route mit Funkrufnamen ohne Texte, letzte Meldung, falscher Schlüssel, falsches Format, vier gleichzeitige Meldungen =
ein Einsatz und ein Entwurf, Log der Anfragen ohne Schlüssel und Inhalte, abschalten, erneuern durch den Supervisor,
Bremse je Schlüssel, Bremse für falsche Schlüssel), Probealarm (nur Supervisor, PROBE-Nummer, Nummer eines
echten Einsatzes belegt, Liste mit Funkrufnamen nur Supervisor, in der Route markiert, Eintrag markiert, bleibt Probe,
„Einsätze verwalten“ allein löscht mit Einträgen nicht, Leitung löscht samt bestätigtem Eintrag und Entwurf, Route
löscht keinen echten Einsatz und keinen fremden, Supervisor löscht samt ausgefüllter Probe-Fahrt).

## Sanitätsdienst: Sammlungen und Routen

Stand 26.12.2026 (`docs/entwuerfe/sanitaetsdienst/plan.md`, 7.2, 7.7 und 7.8). Vor dem ersten echten Dienst müssen P5 bis P8
fertig, die Medizinprodukte-Frage fachkundig geklärt und Zahlen und Texte von der ärztlichen Leitung bestätigt sein.

Zehn Sammlungen `sanitaet_*`, alle vom Typ **Base**, **alle API-Regeln gesperrt** (Schloss, `null`). Gelesen und
geschrieben wird nur über die Routen `/api/responda/sanitaet/*`; jede Anfrage rechnet den Zugang neu. Der Hook lehnt
Anlegen, Ändern und Löschen über die API ab, auch als Superuser, und lässt keine Regel öffnen.

| Sammlung | Inhalt | Wie lange |
|---|---|---|
| `sanitaet_einstellungen` | Zielzeiten und Intervalle (gültiger Stand und Entwurf), PIN des Bildschirms als Hash | bleibt |
| `sanitaet_standorte` | Vorlagen der Plätze, dazu die Einsatzorte für Außeneinsätze (`orte`); archivieren statt löschen | bleibt |
| `sanitaet_stellen` | Behandlungsstelle eines Einsatzes | bleibt; ohne Einsatz und Fälle ein Jahr |
| `sanitaet_dienstliste` | Wer im Dienst steht (Zugang zu Patienten) | ein Jahr |
| `sanitaet_faelle`, `sanitaet_dokus`, Verlauf je Fall | Patienten während des Dienstes | 30 Tage nach dem Protokoll oder Storno |
| `sanitaet_verlauf` (ohne Fall) | Stelle, Dienstliste, Bildschirm; unveränderlich | ein Jahr |
| `sanitaet_zugriffe` | Wer einen Fall geöffnet oder einen Namen aufgedeckt hat; unveränderlich | ein Jahr |
| `sanitaet_bildschirme` | Gekoppelte Bildschirme; Code und Schlüssel nur als Hash | ein Jahr |
| `sanitaet_auswertungen` | Zahlen je beendeter Behandlungsstelle, anonym (unter 5 Patienten nur die Gesamtzahl); unveränderlich | bleibt |

Das Protokoll entsteht beim Abschluss in `patients`, spätestens 24 h nach dem Ende des Dienstes durch den Takt
(`sanitaet_takt`, alle 10 Minuten; dann ohne Unterschrift, Vermerk „nicht abgeschlossen“). `payload.sanitaetsdienst`
(Einsatz, Stelle, Fallnummer, Stufen, Verlauf) setzt nur der Server; die Klinik unter `/p/:code` bekommt ihn nicht.

### Einrichten (erst wenn das Paket auf `main` ist)

1. Hooks kopieren, alle zusammen: `sanitaet.pb.js`, `sanitaet-server.js`, `sanitaet-regeln.js`, dazu die mitgeänderten
   `einsatz-regeln.js`, `einsatzdoku-server.js`, `formular-regeln.js`, `patientenzugang.pb.js`,
   `patientenzugang-regeln.js`, `push-regeln.js`, `push-versand.js`. `einsatzdoku-regeln.js` muss schon da sein.
   Danach `systemctl restart pocketbase`.
2. `python3 scripts/sanitaet-einrichten.py` zeigt, was fehlt; `… anwenden` legt die Sammlungen an. Ohne den Hook und ohne
   den Schutz vor Suchfiltern (`patientenzugang.pb.js`) legt es nichts an.
3. Das Modul je Organisation buchen: `organizations.freigeschaltet` enthält `sanitaetsdienst`, `einsaetze` und
   `patienten`. „Nichts eingetragen“ heißt hier, anders als bei den übrigen Modulen, **nicht** frei. Gebucht wird
   in der App unter Supervisor bei der Organisation (`src/lib/freigabe.ts`); alle drei Module müssen angehakt sein.

Rücknahme: das Modul bei den Organisationen herausnehmen; dann sieht niemand mehr etwas, der Takt schließt offene
Protokolle weiter ab. Den Hook erst entfernen, wenn kein Dienst mehr läuft und keine Protokolle offen sind
(`sanitaet_faelle` ohne Eintrag mit leerem `ueberfuehrt_am`, der nicht storniert ist); sonst entsteht ihr Protokoll nicht,
und die Löschfristen laufen nicht.

PocketBase darf nicht mit `--dev` laufen: Dann schreibt es jede Datenbankanweisung samt Namen ins Log.

### Nachgereichte Einträge (P8, ohne Netz)

Aufnahme, Ersteinschätzung, Kontrolle, Notiz, Angaben, die Schritte im Außeneinsatz und Beenden nehmen die Uhrzeit der Eingabe an (`am`, höchstens 24 h zurück, nie
in der Zukunft); im Verlauf steht „nachgetragen“. Sie gelten auch, wenn die Person inzwischen ausgetragen ist, solange sie
zu dieser Uhrzeit im Dienst stand; nach entzogenem Zugang nie. Jeder Vorgang zählt über seine Kennung einmal, und die Antwort nennt mit
`vorher` die Fassung davor. Auf dem Gerät liegt alles verschlüsselt, der Tafel-Stand höchstens 6 h, Einträge höchstens 24 h.

### Außeneinsatz (26.12.2026, Fassung 2 der Sammlungen)

`sanitaet_faelle` hat dazu den Stand `draussen` und die Felder `los_am`, `patient_am`, `unterwegs_am`, `angekommen_am`, `ort`,
`ort_genau`, `trupp`, `halt_platz_id`. Schritte unter `faelle/{id}/`: `weg`, `angekommen`, `freihalten` (ohne Fassung, ändern
sie aber), `zeit-berichtigen`, `ort-trupp`, `stelle` (mit Fassung). Begonnen wird mit `stellen/{id}/faelle` und `draussen`
(`los` oder `patient`). Der Trupp kommt aus der Dienstliste, der Server setzt die Namen. `freihalten` sperrt nichts.
Die Fallnummer ist jetzt je Einsatz eindeutig (Index `idx_san_faelle_nr_einsatz`), nicht mehr je Stelle.
`sanitaet-einrichten.py anwenden` ergänzt Felder und Auswahlwerte und nimmt nie etwas weg.

### Nachbereitung (26.12.2026, Fassung 3 der Sammlungen)

| Route | Wer | Was |
|---|---|---|
| `GET nachbereitung`, `GET einsatz/{id}/nachbereitung` | Führung, ärztliche Leitung, Leitung | offene Protokolle, für die Führung auch Einsatzzeiten |
| `GET einsatz/{id}/auswertung`, `GET auswertungen/{jahr}` | dieselben | Zahlen je Behandlungsstelle |
| `GET meine-zeiten` | jede Person nur für sich | Zeiten aus der Dienstliste beendeter Dienste als Vorschlag |

`sanitaet_auswertungen` schreibt nur der Server: sobald die Stelle beendet und jeder Fall Protokoll oder storniert ist, spätestens vor
dem Löschen der Arbeitsdaten; je Stelle genau einmal. Einsatzzeiten trägt der Server nie selbst ein.

Schreibende Schritte holen sich die Schreibsperre von SQLite zuerst: Schrieb ein anderer Hook
zwischen dem Lesen und dem Schreiben einer Transaktion, gab SQLite nach 7 s mit „database is locked“ auf; so scheiterte eine
Aufnahme.

### Was der Hook an anderen Stellen sperrt

- **Einsatz** (`einsaetze`): Solange eine Behandlungsstelle offen ist, bleiben Nummer, Status, Herkunft und Organisation;
  löschen geht nicht, solange dort ein Patient steht, also bis 30 Tage nach dem letzten Protokoll. Beides auch für den
  Superuser. Eine geänderte Nummer geht auf die Stelle über.
- **Protokolle aus dem Dienst** gehören über die Kennung zum Einsatz, nicht über die Nummer; sie legen nie einen zweiten an.
- **Push** „Neues Patientenprotokoll“: je Behandlungsstelle und Stunde höchstens eine, ohne Namen und ohne Stelle.

### Geprüft

`node docs/entwuerfe/sanitaetsdienst/pruefung.mjs <pocketbase> <port>` richtet ein leeres PocketBase ein und geht einen
Dienst mit erfundenen Daten durch: 346 Prüfungen, bestanden auf 0.23.4, 0.28.4 und 0.40.5.
Darin: ohne Zugang, angefragt, abgelehnt, ausgetragen, entzogen, fremde Organisation, Modul aus, Probealarm; Nachlauf;
zwei Geräte auf einen Platz; veralteter Stand bei Fall, Plätzen und Doku; dreimal Abschließen, ein Protokoll; Übernahme nach
24 h; Nachtragen nach dem Abschluss (wer mitgeschrieben hat, sonst niemand; vier im selben Augenblick, genau einer; nicht
nach Frist oder Freigabe); Löschfristen; Bildschirm ohne Namen, PIN-Sperre; Suchfilter; Rücknahme bei Fehlern; Log ohne Namen. 15 absichtlich
eingebaute Fehler fand er. Mit 500 Fällen (0.23.4, Testrechner) antwortet die Tafel in rund 0,2 s.
