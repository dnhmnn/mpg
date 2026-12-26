// PocketBase hook: Sanitätsdienst  (läuft ab PocketBase 0.23.4)
//
// Plan docs/entwuerfe/sanitaetsdienst/plan.md, Paket P4. Während eines Dienstes liegen Patienten nur in den Sammlungen
// sanitaet_*; das Protokoll in patients entsteht beim Abschluss, spätestens 24 h nach dem Ende durch den Takt.
//   sanitaet_einstellungen  Ziele, Takte (von der ärztlichen Leitung bestätigt), PIN für den Bildschirm als Hash
//   sanitaet_standorte      Vorlagen der Plätze
//   sanitaet_stellen        Behandlungsstelle eines Einsatzes: Plätze, Beginn, Ende
//   sanitaet_dienstliste    Wer im Dienst steht; nur sie gibt Zugang zu Patienten
//   sanitaet_faelle         Patienten eines Dienstes (Arbeitsdaten, 30 Tage nach dem Protokoll gelöscht)
//   sanitaet_dokus          Zwischenstand des Formulars je Fall (ebenso)
//   sanitaet_verlauf        Wer hat wann was geändert; unveränderlich
//   sanitaet_zugriffe       Wer hat wann einen Fall geöffnet oder einen Namen aufgedeckt; unveränderlich, ein Jahr
//   sanitaet_bildschirme    Gekoppelte Bildschirme (Code und Schlüssel nur als Hash)
//   sanitaet_auswertungen   Zahlen je beendeter Stelle, ohne Namen und ohne Kennung eines Patienten; bleiben
// Alle API-Regeln sind gesperrt (scripts/sanitaet-einrichten.py); dieser Hook sperrt dazu jedes Anlegen, Ändern und
// Löschen über die API, auch für den Superuser. Gelesen und geschrieben wird nur über die Routen unten.
//
// Rechnung: pb_hooks/sanitaet-regeln.js (erzeugt aus src/lib/sanitaet, npm run sanitaet-regeln, nie von Hand ändern);
// Lesen und Schreiben: pb_hooks/sanitaet-server.js. Dazu braucht der Hook einsatzdoku-regeln.js (Zeiten, Text) und
// formular-regeln.js (Absender, Besatzung). Alle vier müssen mit dieser Datei in /opt/pb_hooks liegen.
//
// Responda schlägt keine Stufe vor, sortiert nie nach Messwerten und alarmiert nie.
//
// Hinweis: PocketBase führt jeden Handler für sich aus — sie sehen nichts, was in dieser Datei außerhalb steht.

// ── Sammlungen sperren ──────────────────────────────────────────────────────

onRecordCreateRequest((e) => {
  throw new ForbiddenError("Der Sanitätsdienst wird nur über die App geschrieben.")
}, "sanitaet_einstellungen", "sanitaet_standorte", "sanitaet_stellen", "sanitaet_dienstliste", "sanitaet_faelle", "sanitaet_dokus", "sanitaet_verlauf", "sanitaet_zugriffe", "sanitaet_bildschirme", "sanitaet_auswertungen")

onRecordUpdateRequest((e) => {
  throw new ForbiddenError("Der Sanitätsdienst wird nur über die App geschrieben.")
}, "sanitaet_einstellungen", "sanitaet_standorte", "sanitaet_stellen", "sanitaet_dienstliste", "sanitaet_faelle", "sanitaet_dokus", "sanitaet_verlauf", "sanitaet_zugriffe", "sanitaet_bildschirme", "sanitaet_auswertungen")

onRecordDeleteRequest((e) => {
  throw new ForbiddenError("Der Sanitätsdienst löscht nach festen Fristen selbst.")
}, "sanitaet_einstellungen", "sanitaet_standorte", "sanitaet_stellen", "sanitaet_dienstliste", "sanitaet_faelle", "sanitaet_dokus", "sanitaet_verlauf", "sanitaet_zugriffe", "sanitaet_bildschirme", "sanitaet_auswertungen")

// Verlauf, Zugriffe und Auswertungen ändert niemand, auch kein eigener Code
onRecordUpdate((e) => {
  throw new BadRequestError("Verlauf, Zugriffsprotokoll und Auswertung sind unveränderlich.")
}, "sanitaet_verlauf", "sanitaet_zugriffe", "sanitaet_auswertungen")

// Löschen nur nach den Fristen (Takt), auf jedem Weg, auch beim Leeren der Sammlung
onRecordDelete((e) => {
  const S = require(`${__hooks}/sanitaet-server.js`)
  if (!S.darfWeg(e.app, require(`${__hooks}/sanitaet-regeln.js`), e.record.collection().name, e.record, Date.now())) {
    throw new BadRequestError("Diese Daten des Sanitätsdienstes bleiben bis zum Ende ihrer Frist.")
  }
  return e.next()
}, "sanitaet_einstellungen", "sanitaet_standorte", "sanitaet_stellen", "sanitaet_dienstliste", "sanitaet_faelle", "sanitaet_dokus", "sanitaet_verlauf", "sanitaet_zugriffe", "sanitaet_bildschirme", "sanitaet_auswertungen")

onCollectionDelete((e) => {
  if (e.collection.name.indexOf("sanitaet_") === 0) throw new BadRequestError("Diese Sammlung gehört zum Sanitätsdienst und bleibt.")
  e.next()
})

onCollectionDeleteRequest((e) => {
  if (e.collection.name.indexOf("sanitaet_") === 0) throw new BadRequestError("Diese Sammlung gehört zum Sanitätsdienst und bleibt.")
  e.next()
})

// Name bleibt, und keine API-Regel wird geöffnet: Lesen geht nur über die Routen, die den Zugang prüfen
onCollectionUpdate((e) => {
  let bisher = ""
  try { bisher = e.app.findCollectionByNameOrId(e.collection.id).name } catch (err) { bisher = "" }
  if (bisher.indexOf("sanitaet_") === 0 && e.collection.name !== bisher) throw new BadRequestError("Diese Sammlung gehört zum Sanitätsdienst und behält ihren Namen.")
  if (e.collection.name.indexOf("sanitaet_") === 0) {
    const c = JSON.parse(JSON.stringify(e.collection))
    const regeln = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]
    for (let i = 0; i < regeln.length; i++) {
      if (c[regeln[i]] !== null && c[regeln[i]] !== undefined) throw new BadRequestError("Die Sammlungen des Sanitätsdienstes bleiben gesperrt. Gelesen wird nur über die App.")
    }
  }
  e.next()
})

// ── Takt ────────────────────────────────────────────────────────────────────
// Alle 10 Minuten: offene Protokolle 24 h nach dem Ende übernehmen, vergessene Stellen beenden, Fristen zum Löschen.
// Von Hand: POST /api/responda/sanitaet/takt (Superuser); 0.23.4 kennt POST /api/crons noch nicht.

cronAdd("sanitaet_takt", "*/10 * * * *", () => {
  try {
    const S = require(`${__hooks}/sanitaet-server.js`)
    if (!S.alleDa($app)) return
    S.takt($app, {
      R: require(`${__hooks}/sanitaet-regeln.js`), E: require(`${__hooks}/einsatzdoku-regeln.js`), F: require(`${__hooks}/formular-regeln.js`),
    }, (c) => new Record(c), Date.now())
  } catch (err) {
    $app.logger().error("[sanitaet] Takt gescheitert", "fehler", String(err).slice(0, 200))
  }
})

// ── Routen ──────────────────────────────────────────────────────────────────
// Antworten: 200 { status, grund: "ok", jetzt, … }, sonst { status, grund, message, … }. 409 „version“ bringt den
// gespeicherten Stand mit, damit die App zusammenführen oder neu anzeigen kann.

// GET stand: Stand dieses Hooks für das Skript (Superuser)
routerAdd("GET", "/api/responda/sanitaet/stand", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "stand", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST takt: Takt von Hand (Superuser)
routerAdd("POST", "/api/responda/sanitaet/takt", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "takt", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET uebersicht: laufende Dienste, eigene offene Protokolle, was die Person darf
routerAdd("GET", "/api/responda/sanitaet/uebersicht", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "uebersicht", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET einstellungen: Zielzeiten und Intervalle (Leitung, ärztliche Leitung, Führung)
routerAdd("GET", "/api/responda/sanitaet/einstellungen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "einstellungen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST einstellungen: { werte, bestaetigen, version }
routerAdd("POST", "/api/responda/sanitaet/einstellungen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "einstellungen-speichern", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST einstellungen/pin: { pin } für den Bildschirm; leer schaltet ab
routerAdd("POST", "/api/responda/sanitaet/einstellungen/pin", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "pin", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET standorte: Vorlagen der Plätze (Leitung, Führung)
routerAdd("GET", "/api/responda/sanitaet/standorte", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "standorte", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST standorte: { id, name, plaetze, version }
routerAdd("POST", "/api/responda/sanitaet/standorte", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "standort-speichern", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST standorte/archivieren: { id, archiviert }
routerAdd("POST", "/api/responda/sanitaet/standorte/archivieren", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "standort-archivieren", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET einsatz/{id}: Stellen, eigener Zugang, Dienstliste
routerAdd("GET", "/api/responda/sanitaet/einsatz/{id}", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "einsatz", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET einsatz/{id}/personen: wen man eintragen kann (nur wer bestätigen darf)
routerAdd("GET", "/api/responda/sanitaet/einsatz/{id}/personen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "personen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST dienstliste/anfragen: { einsatz_id }
routerAdd("POST", "/api/responda/sanitaet/dienstliste/anfragen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "anfragen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST dienstliste/eintragen: { einsatz_id, user_id, rolle, wirksam_ab }; bestätigt auch Anfragen
routerAdd("POST", "/api/responda/sanitaet/dienstliste/eintragen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "eintragen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST dienstliste/ablehnen: { id }
routerAdd("POST", "/api/responda/sanitaet/dienstliste/ablehnen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "ablehnen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST dienstliste/rolle: { id, rolle }
routerAdd("POST", "/api/responda/sanitaet/dienstliste/rolle", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "rolle", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST dienstliste/austragen: { id, art: normal | entzogen }
routerAdd("POST", "/api/responda/sanitaet/dienstliste/austragen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "austragen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen: { id, einsatz_id, name, von, bis, plaetze | standort_id }
routerAdd("POST", "/api/responda/sanitaet/stellen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "stelle-eroeffnen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen/{id}/ende: { bis }
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/ende", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "stelle-ende", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen/{id}/plaetze: { plaetze, version }
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/plaetze", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "stelle-plaetze", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/beenden", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "stelle-beenden", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET stellen/{id}/tafel: ohne Namen
routerAdd("GET", "/api/responda/sanitaet/stellen/{id}/tafel", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "tafel", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET stellen/{id}/verlauf: Ereignisse der Stelle und der Dienstliste
routerAdd("GET", "/api/responda/sanitaet/stellen/{id}/verlauf", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "stelle-verlauf", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen/{id}/faelle: { id, … }; leer: nur Nummer
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/faelle", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "aufnehmen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen/{id}/aehnlich: leiser Hinweis auf ähnliche Fälle
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/aehnlich", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "aehnlich", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET stellen/{id}/bildschirme: gekoppelte Bildschirme
routerAdd("GET", "/api/responda/sanitaet/stellen/{id}/bildschirme", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "bildschirme", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen/{id}/bildschirm: { name } → Code, 10 min, einmal
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/bildschirm", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "bildschirm-anlegen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST stellen/{id}/bildschirm/trennen: { bildschirm_id }
routerAdd("POST", "/api/responda/sanitaet/stellen/{id}/bildschirm/trennen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "bildschirm-trennen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET faelle/{id}: ohne Namen; steht im Zugriffsprotokoll
routerAdd("GET", "/api/responda/sanitaet/faelle/{id}", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "fall", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST faelle/{id}/name: Name aufdecken; steht immer im Zugriffsprotokoll
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/name", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "name", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET faelle/{id}/zugriffe: Zugriffsprotokoll (Leitung, ärztliche Leitung)
routerAdd("GET", "/api/responda/sanitaet/faelle/{id}/zugriffe", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "zugriffe", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET faelle/{id}/doku: Zwischenstand des Formulars
routerAdd("GET", "/api/responda/sanitaet/faelle/{id}/doku", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "doku", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST faelle/{id}/doku: { werte, version }
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/doku", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "doku-speichern", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST faelle/{id}/abschliessen: { version, werte, signature, vorgang } → Protokoll in patients
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/abschliessen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "abschliessen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST bildschirm/koppeln: { code } → Schlüssel des Geräts (ohne Anmeldung)
routerAdd("POST", "/api/responda/sanitaet/bildschirm/koppeln", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "koppeln", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST bildschirm/tafel: { token }
routerAdd("POST", "/api/responda/sanitaet/bildschirm/tafel", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "bildschirm-tafel", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// POST bildschirm/name: { token, fall_id, pin }
routerAdd("POST", "/api/responda/sanitaet/bildschirm/name", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "bildschirm-name", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// Schritte am Fall: { version, vorgang, … }; vorgang ist eine Kennung vom Gerät, damit eine Wiederholung einmal zählt
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/einschaetzen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "einschaetzen"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/nachgesehen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "nachgesehen"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/nachgesehen-zurueck", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "nachgesehen-zurueck"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/stand", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "stand"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/platz", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "platz"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/zustaendig", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "zustaendig"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/angaben", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "angaben"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/notiz", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "notiz"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/beenden", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "beenden"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/beenden-zurueck", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "beenden-zurueck"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/uebernehmen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "uebernehmen"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/stornieren", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "stornieren"))
// Außeneinsatz: Zeiten des Weges, Ankunft, freigehaltener Platz, Ort und Trupp, andere Behandlungsstelle
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/weg", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "weg"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/angekommen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "angekommen"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/freihalten", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "freihalten"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/zeit-berichtigen", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "zeit-berichtigen"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/ort-trupp", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "ort-trupp"))
routerAdd("POST", "/api/responda/sanitaet/faelle/{id}/stelle", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "schritt", (d) => require(`${__hooks}/` + d), (c) => new Record(c), "stelle"))
// Nachbereitung: nur Zahlen, und die Zeiten aus der Dienstliste als Vorschlag
// GET auswertungen/{jahr}: alle beendeten Stellen eines Jahres (Führung, ärztliche Leitung, Leitung)
routerAdd("GET", "/api/responda/sanitaet/auswertungen/{jahr}", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "auswertungen", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET einsatz/{id}/auswertung: die beendeten Stellen eines Einsatzes, ohne Namen
routerAdd("GET", "/api/responda/sanitaet/einsatz/{id}/auswertung", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "auswertung", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET einsatz/{id}/nachbereitung: offene Protokolle, offene Einsatzzeiten, Zeiten aus der Dienstliste
routerAdd("GET", "/api/responda/sanitaet/einsatz/{id}/nachbereitung", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "nachbereitung", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET nachbereitung: Dienste der letzten 30 Tage mit dem, was offen ist
routerAdd("GET", "/api/responda/sanitaet/nachbereitung", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "nachbereitung-liste", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
// GET meine-zeiten: eigene Zeiten aus der Dienstliste, Vorschlag für „Ich war dabei“
routerAdd("GET", "/api/responda/sanitaet/meine-zeiten", (e) => require(`${__hooks}/sanitaet-server.js`).los(e, "meine-zeiten", (d) => require(`${__hooks}/` + d), (c) => new Record(c)))
