# Videos für responda.systems mit Runway (Entwurf, 20.12.2026)

Auftakt „Handy aus der Brusttasche“: `auftakt-web.mp4` (H.264) und `auftakt-web.webm` (VP9), 720 × 1080, 6 s,
ohne Ton; Standbilder `auftakt-anfang.jpg` (Poster) und `auftakt-ende.jpg` (für „Bewegung reduzieren“).
Owner 20.12.2026: „Man soll auf der Vorderseite alles sehen können“; Fassung 2 nach „mit der einen Hand
unrealistisch“ und „was Europäisches zum Hautbild“.

So entstanden (`lauf.mjs`; Schlüssel nur in der Umgebungsvariable `RUNWAY_KEY`, nie in Dateien):
1. Schlussbild `ende2.json` (Gen-4 Image): Hand zeigt die Vorderseite des Handys, Bildschirm weiß.
   Anfangsbild `anfang.json` (Gen-4 Image, Schlussbild als Bezug): Handy in der Brusttasche.
2. Beide mit Nano Banana 3 bearbeitet (`ende4.json`, `anfang2.json`): helle Haut, nur eine Hand. Das Schlussbild ist
   gespiegelt, damit dieselbe Hand das Handy vom Herausziehen bis zum Ende hält.
3. Auf den weißen Bildschirm ist mit ImageMagick der echte Hub gesetzt (`public/website/hub.webp`, erfundene Daten)
   → `schlussbild-mit-app.jpg`.
4. Video `auftakt6.json` (Kling 3.0 Pro, erstes und letztes Bild fest, 6 s): Der Bildschirm bleibt dunkel, solange
   sich das Handy bewegt, und geht erst am Ende an (sonst malt die KI eine falsche Fassung der App).
5. Oben 300 px abgeschnitten (kein Gesicht), auf 720 px Breite verkleinert, H.264 (crf 23) und VP9 (crf 34).

Grundsätze: kein Gesicht, keine echten Logos oder Abzeichen, auf dem Bildschirm nur echte App-Bilder mit
erfundenen Daten. Kosten bisher rund 410 von 1000 Credits (Versuche eingerechnet).
