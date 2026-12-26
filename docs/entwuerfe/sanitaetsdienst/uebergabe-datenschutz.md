# Protokoll an eine andere Organisation übergeben: Fragen an den Datenschutz

Stand 26.12.2026. Entwurf, noch nichts gebaut. Das PDF zum Weitergeben hat denselben Text.

Übernimmt eine andere Organisation einen Patienten, soll sie das begonnene Protokoll in Responda übernehmen können, statt alles neu aufzuschreiben. Das ist geplant und gezeichnet, aber noch nicht gebaut. Vorher brauchen wir Antworten auf die Fragen unten.

Diese Liste bereitet das Gespräch vor und ist keine Rechtsberatung. Die genannten Paragrafen sind Hinweise zum Nachschlagen; ihr Wortlaut wurde dafür nicht geprüft.

## Was geplant ist

- **Weg 1: Code am Patienten:** Die abgebende Person zeigt einen QR-Code oder nennt sechs Ziffern. Die übernehmende Person scannt ihn in ihrem eigenen Responda, angemeldet. Der Code gilt 15 Minuten und nur einmal. Darin steht nichts vom Patienten.
- **Weg 2: online senden:** Nur an Partnerorganisationen, die beide Leitungen vorher bestätigt haben. Im Eingang steht kein Name. Zurückziehen geht, solange niemand geöffnet hat; nach 24 Stunden verfällt die Sendung.
- **In beiden Fällen:** Ein Mensch tippt auf „Übergeben“, ein Mensch sieht die Vorschau (Initialen, Alter, Beschwerde) und tippt auf „Übernehmen“. Dann entsteht eine Kopie als eigenes Protokoll der anderen Organisation. Beide sehen, wer wann was übergeben und übernommen hat.
- **Geht mit:** Name, Geburtsdatum, Geschlecht, Angehörige; Geschehen, Vorerkrankungen, Allergien, Medikamente; Befunde, Messwerte, Maßnahmen und Medikation mit Uhrzeit; Zeiten und Einschätzung.
- **Bleibt:** Besatzung, Unterschriften, Einsatznummer, Dienstliste, Rückfragen, Freigabe, interne Notizen. Wer übergibt und wer übernimmt, steht mit Namen im Nachweis.
- **Technik:** Beide Organisationen arbeiten auf demselben Server in Deutschland, das Protokoll verlässt ihn bei der Übergabe nicht. Die Übertragung zu den Geräten ist verschlüsselt (TLS). Benachrichtigungen enthalten keine Patientendaten.

## Muss vor dem Bauen klar sein

1. **Rechtsgrundlage.** Auf welcher Grundlage dürfen Gesundheitsdaten an die Organisation gehen, die weiterbehandelt? Reicht die Behandlung, oder braucht es eine Einwilligung? Gilt das Rettungsdienstgesetz des Landes auch für einen Sanitätsdienst bei einer Veranstaltung? (Art. 6, Art. 9 Abs. 2 DSGVO; § 22 BDSG; Landesrecht, in Bayern Art. 46 und 47 BayRDG)
   Vorschlag: Grundlage ist die Weiterbehandlung. Übergeben wird nur an die Organisation, die den Patienten wirklich übernimmt.

2. **Schweigepflicht.** Dürfen Helfende das Protokoll weitergeben, auch Ehrenamtliche ohne Heilberuf? Was gilt, wenn der Patient nicht ansprechbar ist, und was, wenn er widerspricht? (§ 203 StGB)
   Vorschlag: Ansprechbare Patienten werden kurz gefragt. Ein Nein wird eingetragen, dann ist die Übergabe gesperrt.

3. **Verantwortung.** Wer ist nach der Übernahme wofür verantwortlich? Jede Organisation für ihr eigenes Protokoll, oder beide gemeinsam? (Art. 4 Nr. 7, Art. 26 DSGVO)
   Vorschlag: Jede für ihr eigenes. Die Kopie gehört ab dem Übernehmen der anderen Organisation.

4. **Verträge.** Muss der Vertrag zur Auftragsverarbeitung mit dem Betreiber von Responda ergänzt werden? Im Entwurf steht heute, dass Organisationen strikt getrennt sind und nichts ohne Weisung weitergeht. Brauchen die Organisationen auch untereinander eine Vereinbarung? (Art. 28 DSGVO)
   Vorschlag: Vertrag ergänzen: Das Tippen auf „Übergeben“ ist die Weisung. Für Weg 2 eine kurze Vereinbarung je Partner.

5. **Weg 1 ohne Partnerschaft.** Darf der Code am Patienten an jede Organisation gehen, die Responda nutzt, oder nur an bestätigte Partner?
   Vorschlag: An jede, weil man sich gegenübersteht. Die Leitung kann das abschalten.

6. **Folgenabschätzung.** Ist eine Datenschutz-Folgenabschätzung nötig, und wer erstellt sie? (Art. 35 DSGVO)
   Vorschlag: Offen. Diese Liste und die Entwürfe können als Beschreibung dienen.

## Umfang und Ablauf

7. **Umfang.** Dürfen alle Angaben unter „Geht mit“ übergeben werden? Gibt es Angaben, die nur ausdrücklich mitgehen sollen, zum Beispiel Angehörige, Freitext, Infektionen oder ein Verdacht auf eine Straftat? (Art. 5 Abs. 1 Buchst. c DSGVO)
   Vorschlag: Alles Medizinische geht mit. Einzelne Abschnitte lassen sich vorher abwählen.

8. **Berechtigte.** Wer darf übergeben, wer darf übernehmen? (Art. 32 DSGVO)
   Vorschlag: Übergeben: wer an diesem Protokoll schreiben darf. Übernehmen: wer in der anderen Organisation Protokolle schreibt.

9. **Information der Patienten.** Wie erfahren Patienten von der Übergabe, und reicht ein Aushang am Sanitätsdienst? (Art. 13 und 14 DSGVO)
   Vorschlag: Ein Satz in den Datenschutzhinweisen und im Aushang, dazu mündlich.

10. **Kinder und Betreute.** Wer entscheidet und wer wird informiert, wenn der Patient das nicht selbst kann?
   Vorschlag: Wie Frage 2, gefragt werden die Sorgeberechtigten oder die Betreuung, wenn sie da sind.

## Danach

11. **Nachweis.** Wie lange wird aufbewahrt, wer wann an wen übergeben hat, und wer darf das sehen? (Art. 5 Abs. 2 DSGVO)
   Vorschlag: So lange wie das Protokoll. Sichtbar für alle, die das Protokoll lesen dürfen.

12. **Aufbewahrung der Kopie.** Welche Frist gilt für die Kopie bei der übernehmenden Organisation? (§ 630f Abs. 3 BGB, Landesrecht)
   Vorschlag: Die Frist der übernehmenden Organisation. Was niemand übernimmt, wird nach 24 Stunden gelöscht.

13. **Falscher Empfänger.** Was ist zu tun, wenn ein Protokoll an die Falschen ging? Ab wann ist das eine meldepflichtige Panne, und wer meldet? (Art. 33 und 34 DSGVO)
   Vorschlag: Vor dem Öffnen: zurückziehen. Danach: Die Empfänger löschen die Kopie und bestätigen das, die abgebende Leitung wird informiert.

14. **Auskunft, Berichtigung, Löschung.** Wendet sich ein Patient an eine der beiden Organisationen: Muss sie die andere informieren? (Art. 15 bis 19 DSGVO)
   Vorschlag: Ja, über den Nachweis ist klar, an wen es ging.

15. **Nachträge.** Darf die abgebende Organisation später Ergänztes nachschicken?
   Vorschlag: Ja, aber nie von selbst: Jemand tippt darauf, und die andere Seite sieht es als Nachtrag.

16. **Bestehender Code für Kliniken.** Heute kann eine Klinik ein Protokoll mit Zugangscode 24 Stunden lang lesen, nach dem Geburtsdatum, falls eins eingetragen ist. Gelten die Antworten dafür genauso?
   Vorschlag: Ja. Wer liest, ist dort nicht mit Namen bekannt, nur der Zeitpunkt.
