// PocketBase hook: Einsatzdokumentation  (läuft ab PocketBase 0.23.4)
//
// Owner, 05.12.2026: wer bei welchem Einsatz war („Ich war dabei“), Fahrzeuge, Fahrtenbuch, Mängel und der
// Einsatzbericht. Keine Alarmierung: nichts hier alarmiert, und ein Mangel sperrt kein Fahrzeug.
//   einsatz_berichte     Adresse, Lage, Maßnahmen; nur, wer Einsätze verwaltet (Leitung, Recht einsaetze auch
//                        befristet, Supervisor). Ein Bericht je Einsatz; geht mit dem Einsatz.
//   fahrzeuge            Stammdaten, „Fahrzeuge verwalten“ (Leitung immer); archivieren statt löschen.
//   einsatz_anwesenheit  Selbst eintragen bis 30 Tage nach dem Einsatz, ein Eintrag höchstens 24 Stunden; die
//                        Führung bestätigt, korrigiert oder lehnt ab. Bestätigt eine Führungskraft ihren eigenen
//                        Eintrag, steht „selbst bestätigt“ daran (selbst_bestaetigt, im Verlauf selbst).
//                        Geprüfte Einträge sind Nachweise und werden nicht gelöscht.
//   fahrten              Fahrtenbuch; nie löschen. Nach der Bestätigung oder 24 Stunden nach dem Abschluss nur
//                        noch als Korrektur (korrektur_von). Kilometer rückwärts nur mit Begründung (km_pruefen).
//   fahrzeug_maengel     Melden mit Zugang, bearbeiten mit „Fahrzeuge verwalten“; nie löschen.
// Rechnung: pb_hooks/einsatzdoku-regeln.js (rein, Zwilling von src/lib/einsatzdoku/*.ts); Lesen und Schreiben:
// pb_hooks/einsatzdoku-server.js. Beide müssen mit dieser Datei in /opt/pb_hooks liegen.
//
// Die API-Regeln sperren das meiste bereits (docs/pocketbase-regeln.md, „Einsatzdokumentation: API-Regeln“,
// eingerichtet mit scripts/einsatzdoku-einrichten.py). Dieser Hook ist die zweite Ebene: Er prüft, was Regeln auf
// 0.23.4 nicht können (JSON, Zeiten, Kilometer, Verweise), und setzt, was nur der Server setzt (Namen, Kopien vom
// Einsatz, Status, Verlauf, Zeitpunkte). Superuser sind von den Feldprüfungen ausgenommen, nicht aber vom
// Löschschutz und von dem, was unveränderlich ist. Einzelne Anfragen, keine Sammelbuchung (0.23.4 ersetzt dort
// die deutschen Meldungen).
//
// Owner, 10.12.2026 (Paket 2): Die Organisation legt fest, wer die Anwesenheit einträgt (jede Person selbst oder der
// Führer eines Fahrzeugs die Besatzung, dann sofort bestätigt); Standortprüfung beim eigenen Eintrag (nur „im Bereich“
// und der Name des Standorts werden gespeichert, nie die Position; das Gerät meldet seinen Standort selbst, eine Hürde,
// kein Beweis); je Einsatz und Fahrzeug genau eine automatische Einsatzfahrt als Entwurf (herausnehmbar, solange nicht
// ausgefüllt); Eingang aus Alamos FE2 und Probealarm des Supervisors auf demselben Weg. Responda alarmiert nie.
//   einsatz_einstellungen  Modus, Standorte, FE2-Schlüssel (nur als SHA-256), letzte Meldung; alle API-Regeln
//                          gesperrt, nur über die Routen unten.
//
// Routen:
//   GET /api/responda/einsatzdoku/einsaetze?tage=30  Einsätze der eigenen Organisation für Einsatzkräfte (Zugang):
//                                                    Kennung, Nummer, Stichwort (gesäubert), Beginn, Ende, Status, ob
//                                                    Probealarm, zugeordnete Fahrzeuge
//   GET /api/responda/einsatzdoku/stand              Stand dieses Hooks für das Skript (nur Superuser)
//   GET  /api/responda/einsatzdoku/einstellungen     Einstellungen (Mitglieder ohne Koordinaten; Leitung, Supervisor alles)
//   POST /api/responda/einsatzdoku/einstellungen     Einstellungen speichern (Leitung, Supervisor)
//   POST /api/responda/alarm/schluessel              FE2-Schlüssel erzeugen oder abschalten (Leitung, Supervisor)
//   GET|POST /api/responda/alarm/{schluessel}        Eingang aus FE2 (Plugin „URL öffnen“); Adresse nur per POST
//   GET  /api/responda/alarm/probe                   Fahrzeuge und Probealarme einer Organisation (Supervisor)
//   POST /api/responda/alarm/probe                   Probealarm (Supervisor), derselbe Weg wie FE2, Herkunft „probe“
//   POST /api/responda/alarm/probe/loeschen          Probealarm samt Einträgen und Fahrten löschen (Leitung, Supervisor)
//
// Hinweis: PocketBase führt jeden Handler für sich aus — alles Gemeinsame steht in den beiden Dateien oben.

// ── Fehler ausgeben ─────────────────────────────────────────────────────────
// (in jedem Handler: f = { status, grund, fehler } aus einsatzdoku-server.js)
// Beim Anlegen zuerst: Gibt es die gesendete Kennung schon (erneutes Senden nach verlorener Antwort), antwortet der
// Hook wie PocketBase mit einer doppelten Kennung (id: validation_not_unique); die App erkennt daran „schon gespeichert“.

// ── Einsatzbericht ──────────────────────────────────────────────────────────

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  if (S.doppelt(e.app, "einsatz_berichte", e)) throw new BadRequestError("Schon gespeichert.", { id: new ValidationError("validation_not_unique", "Value must be unique.") })
  const f = S.bericht(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), true)
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "einsatz_berichte")

onRecordUpdateRequest((e) => {
  const f = require(`${__hooks}/einsatzdoku-server.js`).bericht(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), false)
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "einsatz_berichte")

// ── Fahrzeuge ───────────────────────────────────────────────────────────────

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  if (S.doppelt(e.app, "fahrzeuge", e)) throw new BadRequestError("Schon gespeichert.", { id: new ValidationError("validation_not_unique", "Value must be unique.") })
  const f = S.fahrzeug(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), true)
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "fahrzeuge")

onRecordUpdateRequest((e) => {
  const f = require(`${__hooks}/einsatzdoku-server.js`).fahrzeug(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), false)
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "fahrzeuge")

// Löschen nur ohne Fahrten, Einsatzzeiten und Mängel (sonst archivieren). Zweimal: Beim Löschen über die API
// ersetzt PocketBase die Meldung aus onRecordDelete durch eine allgemeine; onRecordDelete greift auch beim Leeren.
onRecordDeleteRequest((e) => {
  const f = require(`${__hooks}/einsatzdoku-server.js`).fahrzeugLoeschen(e.app, require(`${__hooks}/einsatzdoku-regeln.js`), e.record)
  if (f) throw new BadRequestError(f.fehler)
  return e.next()
}, "fahrzeuge")

onRecordDelete((e) => {
  const f = require(`${__hooks}/einsatzdoku-server.js`).fahrzeugLoeschen(e.app, require(`${__hooks}/einsatzdoku-regeln.js`), e.record)
  if (f) throw new BadRequestError(f.fehler)
  return e.next()
}, "fahrzeuge")

// ── Anwesenheit („Ich war dabei“) ───────────────────────────────────────────

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  if (S.doppelt(e.app, "einsatz_anwesenheit", e)) throw new BadRequestError("Schon gespeichert.", { id: new ValidationError("validation_not_unique", "Value must be unique.") })
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = S.anwesenheitAnlegen(e, R, Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  e.next()
  // Mit Fahrzeug: das Fahrzeug an den Einsatz und seine automatische Einsatzfahrt (Owner 10.12.2026). Ein Fehler hier
  // hält den Eintrag nicht auf, er ist schon gespeichert.
  try { S.nachAnwesenheit(e.app, R, e.record, Date.now(), (c) => new Record(c)) } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Fahrzeug am Einsatz nicht nachgetragen", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "einsatz_anwesenheit")

onRecordUpdateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = S.anwesenheitAendern(e, R, Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  const vorher = e.record.original().getString("fahrzeug_id")
  e.next()
  if (e.record.getString("fahrzeug_id") !== vorher) {
    try { S.nachAnwesenheit(e.app, R, e.record, Date.now(), (c) => new Record(c)) } catch (err) {
      try { e.app.logger().warn("[einsatzdoku] Fahrzeug am Einsatz nicht nachgetragen", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    }
  }
  // Eintrag eines Führers abgelehnt oder geändert: seine selbst bestätigte Besatzung außerhalb seiner Zeit zurück auf offen
  try { S.besatzungNachfuehren(e.app, R, e.record.getString("einsatz_id"), e.record.getString("user_id"), Date.now()) } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Besatzung nicht nachgeführt", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "einsatz_anwesenheit")

onRecordDeleteRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = S.anwesenheitLoeschen(e, R, Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  const einsatzId = e.record.getString("einsatz_id")
  const userId = e.record.getString("user_id")
  e.next()
  // Ein Führer nimmt seinen eigenen (offenen) Eintrag zurück: seine selbst bestätigte Besatzung zurück auf offen
  try { S.besatzungNachfuehren(e.app, R, einsatzId, userId, Date.now()) } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Besatzung nicht nachgeführt", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "einsatz_anwesenheit")

// Auch ohne API-Anfrage (Leeren in der Admin-Oberfläche): geprüfte Einsatzzeiten bleiben, außer zu einem Probealarm
onRecordDelete((e) => {
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  let probe = false
  try { probe = e.record.getBool("einsatz_probe") } catch (err) { probe = false }
  const x = R.loeschenAnwesenheit({ status: e.record.getString("status"), einsatz_probe: probe }, null)
  if (!x.ok) throw new BadRequestError(x.fehler)
  return e.next()
}, "einsatz_anwesenheit")

// ── Fahrtenbuch ─────────────────────────────────────────────────────────────

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  if (S.doppelt(e.app, "fahrten", e)) throw new BadRequestError("Schon gespeichert.", { id: new ValidationError("validation_not_unique", "Value must be unique.") })
  const f = S.fahrtAnlegen(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "fahrten")

onRecordUpdateRequest((e) => {
  const f = require(`${__hooks}/einsatzdoku-server.js`).fahrtAendern(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "fahrten")

// Fahrten sind Nachweise: nie löschen, auch nicht als Superuser oder beim Leeren. Ausnahmen (Owner 10.12.2026): ein
// automatischer Entwurf lässt sich herausnehmen (danach merkt sich der Einsatz das Fahrzeug, der Entwurf entsteht nicht
// neu), und Fahrten eines Probealarms gehen mit ihm.
onRecordDeleteRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = S.fahrtHerausnehmen(e, R, Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  const einsatzId = e.record.getString("einsatz_id")
  const fahrzeugId = e.record.getString("fahrzeug_id")
  e.next()
  try { S.merkerSetzen(e.app, R, einsatzId, fahrzeugId) } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Merker nicht gesetzt", "einsatz", einsatzId, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "fahrten")

onRecordDelete((e) => {
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = require(`${__hooks}/einsatzdoku-server.js`).alsObjekt(e.record, "fahrten")
  if (!R.fahrtLoeschbar(f)) throw new BadRequestError(R.fahrtLoeschen().fehler)
  return e.next()
}, "fahrten")

// ── Einsätze (Paket 2): Herkunft, Fahrzeuge am Einsatz, Entwürfe, Probealarm löschen ─────────────
// einsaetze.pb.js läuft zuerst (Kopien nachführen, Löschsperre, Aufräumen); hier kommen Prüfung und Nacharbeit dazu.

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = S.einsatzPruefen(e, R, Date.now(), true)
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  e.next()
  try { S.nachEinsatz(e.app, R, e.record, Date.now(), (c) => new Record(c)) } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Entwürfe nicht angelegt", "einsatz", e.record.id, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "einsaetze")

onRecordUpdateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const f = S.einsatzPruefen(e, R, Date.now(), false)
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  e.next()
  try { S.nachEinsatz(e.app, R, e.record, Date.now(), (c) => new Record(c)) } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Entwürfe nicht angelegt", "einsatz", e.record.id, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "einsaetze")

// Löschen über die API: einsaetze.pb.js prüft die Sperre (Einsatzzeiten, Fahrten) und räumt Personen, Bericht und
// CIRS-Verweise auf. Hier: Einen Probealarm mit Einträgen oder Fahrten löschen nur Leitung und Supervisor; danach gehen
// seine Einträge und Fahrten mit, bei echten Einsätzen nur die automatischen Entwürfe.
onRecordDeleteRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  const R = require(`${__hooks}/einsatzdoku-regeln.js`)
  const id = e.record.id
  const probe = e.record.getString("herkunft") === "probe"
  const f = S.einsatzLoeschen(e.app, R, id, S.darfProbeLoeschen(e, R, Date.now()))
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : new BadRequestError(f.fehler)
  e.next()
  try {
    const z = S.kinderWeg(e.app, R, id, probe)
    if (probe) e.app.logger().info("[einsatzdoku] Probealarm gelöscht", "einsatz", id, "eintraege", z.eintraege, "fahrten", z.fahrten)
  } catch (err) {
    try { e.app.logger().warn("[einsatzdoku] Einträge oder Entwürfe nicht aufgeräumt", "einsatz", id, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
}, "einsaetze")

// ── Mängel ──────────────────────────────────────────────────────────────────

onRecordCreateRequest((e) => {
  const S = require(`${__hooks}/einsatzdoku-server.js`)
  if (S.doppelt(e.app, "fahrzeug_maengel", e)) throw new BadRequestError("Schon gespeichert.", { id: new ValidationError("validation_not_unique", "Value must be unique.") })
  const f = S.mangelAnlegen(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "fahrzeug_maengel")

onRecordUpdateRequest((e) => {
  const f = require(`${__hooks}/einsatzdoku-server.js`).mangelAendern(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
  if (f) throw f.status === 403 ? new ForbiddenError(f.fehler) : f.status === 401 ? new UnauthorizedError(f.fehler) : new BadRequestError(f.fehler)
  return e.next()
}, "fahrzeug_maengel")

onRecordDeleteRequest((e) => {
  throw new BadRequestError(require(`${__hooks}/einsatzdoku-regeln.js`).mangelLoeschen().fehler)
}, "fahrzeug_maengel")

onRecordDelete((e) => {
  throw new BadRequestError(require(`${__hooks}/einsatzdoku-regeln.js`).mangelLoeschen().fehler)
}, "fahrzeug_maengel")

// ── Sammlungen bleiben und behalten ihren Namen ─────────────────────────────
// (auch beim Import mit „fehlende löschen“; umbenannt griffe keiner dieser Hooks mehr)

onCollectionDelete((e) => {
  if (["einsatz_berichte", "fahrzeuge", "einsatz_anwesenheit", "fahrten", "fahrzeug_maengel"].includes(e.collection.name)) {
    throw new BadRequestError("Diese Sammlung enthält Nachweise der Einsatzdokumentation und bleibt.")
  }
  e.next()
})

onCollectionDeleteRequest((e) => {
  if (["einsatz_berichte", "fahrzeuge", "einsatz_anwesenheit", "fahrten", "fahrzeug_maengel"].includes(e.collection.name)) {
    throw new BadRequestError("Diese Sammlung enthält Nachweise der Einsatzdokumentation und bleibt.")
  }
  e.next()
})

onCollectionUpdate((e) => {
  const namen = ["einsatz_berichte", "fahrzeuge", "einsatz_anwesenheit", "fahrten", "fahrzeug_maengel"]
  let bisher = ""
  try { bisher = e.app.findCollectionByNameOrId(e.collection.id).name } catch (err) { bisher = "" }
  if (namen.includes(bisher) && e.collection.name !== bisher) {
    throw new BadRequestError("Diese Sammlung enthält Nachweise der Einsatzdokumentation und behält ihren Namen.")
  }
  e.next()
})

// ── Wege in Einsätze in Filtern, wer bei einem Einsatz gefahren ist ─────────
// PocketBase 0.23.4 prüft bei Filtern über Verweise die Regeln der Zielsammlung nicht: Über
// einsatz_personen?filter=einsatz_id.adresse ~ "M%" (oder users?filter=einsatz_personen_via_user_id.einsatz_id…) ließen
// sich Adresse, Vermerke und wer bei welchem Einsatz war erraten (Durchsicht 10.12.2026). Solche Wege in Filter oder
// Sortierung nur für die Führung (Einsätze verwalten) und den Superuser; die App braucht sie nicht. Ohne
// Sammlungsnamen: alle Sammlungen. Auch Realtime-Abos mit solchen Filtern.
// Das Fahrtenbuch lesen alle mit Zugang (Kilometerstand, wer das Fahrzeug hat). Bei Einsatzfahrten anderer blendet
// der Server aus, wer gefahren ist und wer eingetragen hat, samt freier Texte (Owner 05.12.2026: Einsatzkräfte sehen
// nicht, wer sonst beim Einsatz war) — außer für die Führung, „Fahrzeuge verwalten“ und den Superuser; Filter über
// diese Felder ebenso. Im Zweifel ausblenden.

onRecordsListRequest((e) => {
  let gesperrt = false
  try {
    const S = require(`${__hooks}/einsatzdoku-server.js`)
    gesperrt = S.abfrageGesperrt(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), S.listParameter(e))
  } catch (err) {
    try { $app.logger().error("[einsatzdoku] Prüfung der Liste nicht möglich", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
  if (gesperrt) return e.json(400, { status: 400, grund: "nur_fuehrung", message: "Diese Abfrage ist nur für die Führung oder die Fahrzeugverwaltung möglich.", data: {} })
  return e.next()
})

onRealtimeSubscribeRequest((e) => {
  let gesperrt = false
  try {
    const S = require(`${__hooks}/einsatzdoku-server.js`)
    gesperrt = S.abfrageGesperrt(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), S.realtimeThemen(e, (k) => { try { return $app.findCachedCollectionByNameOrId(k).name } catch (err2) { return "" } }))
  } catch (err) { /* weiter */ }
  if (gesperrt) return e.json(400, { status: 400, grund: "nur_fuehrung", message: "Diese Abfrage ist nur für die Führung oder die Fahrzeugverwaltung möglich.", data: {} })
  return e.next()
})

onRecordEnrich((e) => {
  try {
    require(`${__hooks}/einsatzdoku-server.js`).fahrtEnrich(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
  } catch (err) {
    // Im Zweifel ausblenden (bei Einsatzfahrten)
    let einsatz = true
    try { einsatz = e.record.getString("art") === "einsatz" || e.record.getString("einsatz_id") !== "" } catch (err2) { einsatz = true }
    if (einsatz) {
      const namen = ["fahrer_id", "fahrer_name", "eingetragen_von", "eingetragen_von_name", "bestaetigt_von", "bestaetigt_von_name", "bemerkung", "km_hinweis", "korrektur_grund"]
      for (let i = 0; i < namen.length; i++) { try { e.record.hide(namen[i]) } catch (err3) { /* Feld fehlt */ } }
    }
  }
  return e.next()
}, "fahrten")

// Einsatzzeiten: Grund, Verlauf und wer geprüft hat nur für die Person selbst, die Führung und den Superuser (auch nicht
// für den Führer, der die Besatzung eingetragen hat; Durchsicht 11.12.2026). Im Zweifel ausblenden, außer für die Person.
onRecordEnrich((e) => {
  try {
    require(`${__hooks}/einsatzdoku-server.js`).anwesenheitEnrich(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
  } catch (err) {
    let eigen = false
    try { eigen = !!e.requestInfo && !!e.requestInfo.auth && e.requestInfo.auth.id === e.record.getString("user_id") } catch (err2) { eigen = false }
    if (!eigen) {
      const namen = ["pruef_grund", "verlauf", "geprueft_von", "geprueft_von_name"]
      for (let i = 0; i < namen.length; i++) { try { e.record.hide(namen[i]) } catch (err3) { /* Feld fehlt */ } }
    }
  }
  return e.next()
}, "einsatz_anwesenheit")

// ── Routen ──────────────────────────────────────────────────────────────────

routerAdd("GET", "/api/responda/einsatzdoku/einsaetze", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeEinsaetze(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
})

routerAdd("GET", "/api/responda/einsatzdoku/stand", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeStand(e, require(`${__hooks}/einsatzdoku-regeln.js`))
})

routerAdd("GET", "/api/responda/einsatzdoku/einstellungen", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeEinstellungen(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
})

routerAdd("POST", "/api/responda/einsatzdoku/einstellungen", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeEinstellungenSpeichern(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), (c) => new Record(c))
})

// Feste Pfade vor dem Muster {schluessel}: der genauere Pfad gewinnt (Router von PocketBase ab 0.23)
routerAdd("POST", "/api/responda/alarm/schluessel", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeSchluessel(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), (c) => new Record(c))
})

routerAdd("GET", "/api/responda/alarm/probe", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeProbeListe(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
})

routerAdd("POST", "/api/responda/alarm/probe", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeProbe(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), (c) => new Record(c))
})

routerAdd("POST", "/api/responda/alarm/probe/loeschen", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeProbeLoeschen(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now())
})

// Eingang aus Alamos FE2 (Plugin „URL öffnen“): GET mit Platzhaltern in der Abfrage, POST auch mit Adresse im Body.
// Nie eine Alarmierung, nie ein Push.
routerAdd("GET", "/api/responda/alarm/{schluessel}", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeAlarm(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), "GET", (c) => new Record(c))
})

routerAdd("POST", "/api/responda/alarm/{schluessel}", (e) => {
  return require(`${__hooks}/einsatzdoku-server.js`).routeAlarm(e, require(`${__hooks}/einsatzdoku-regeln.js`), Date.now(), "POST", (c) => new Record(c))
})
