// PocketBase hook: Einladungslink zu Ausbildungsterminen  (PocketBase v0.23+ API)
//
// Die öffentliche Seite /einladung/:token (src/pages/ausbildungen/Einladung.tsx) liest den Termin und
// nimmt Zu- und Absagen ohne Anmeldung an. Alles über diese Routen; die Sammlungen selbst geben ohne
// Anmeldung nichts heraus (scripts/ausbildungen-regeln.py, docs/pocketbase-regeln.md, „Ausbildungen
// und Lernbar: API-Regeln“).
//
//   GET  /einladung/fassung   { fassung, schluesselfeld, status_am, push_selbst, verborgen } (für die Skripte)
//   POST /einladung/lesen     { token, schluessel? }                 → { termin, antwort }
//   POST /einladung/respond   { token, name, status: "zusagen"|"absagen", schluessel? }
//                             → { success, id, termin, antwort, schluessel? (nur bei einer neuen Antwort) }
//
// Gültig ist ein Link nur, solange der Termin genau diesen Schlüssel trägt („Neu generieren“ macht den
// alten ungültig). Termindaten kommen frisch aus dem Termin. Abgesagte, abgeschlossene und vorbei
// gegangene Termine nehmen keine Antworten an. Eine Antwort ändern geht nur mit ihrem geheimen
// Bearbeitungsschlüssel; ohne ihn entsteht eine neue. Bremse je Absender (wie die öffentlichen
// Formulare) und je Termin. Jede Antwort trägt „grund“ und einen deutschen Text in „message“ (so
// erkennt die Seite, dass die Route da ist; ohne sie liest sie wie bisher), nie interne Fehlertexte.
// Rechnung mit Prüffällen in einladung-regeln.js.
//
// Dazu ein Merker für push-versand.js: Die Push „… hat zugesagt“ geht nur, wenn die Person ihre Zu- oder
// Absage selbst ändert (Lernbar, Unitas), nicht wenn die Verwaltung den Status setzt.
//
// Durchsicht 04.12.2026, ebenfalls hier (Rechnung in einladung-regeln.js):
// - status_am an ausbildungen_termine_user setzt der Server (Serverzeit, sobald eine Anfrage status schickt).
// - Der Schlüssel des Links (einladung_token) lässt sich an einem Termin nur setzen, wenn ihn kein anderer Termin
//   und kein Einladungslink eines anderen Termins trägt.
// - Felder nur für die Verwaltung (Dozenten-Info, Lernkonzept, Notizen, Dozenten-Dateien, Schlüssel des Links)
//   blendet die API für alle aus, die Ausbildungen nicht verwalten (Liste, Ansicht, expand, Realtime), und lehnt
//   Filter oder Sortierung über sie ab. Regeln können keine einzelnen Felder sperren.
//
// Muss mit einladung-regeln.js und formular-regeln.js in /opt/pb_hooks liegen; PocketBase lädt ihn
// nach einem Neustart.

routerAdd("GET", "/einladung/fassung", (e) => {
  const E = require(`${__hooks}/einladung-regeln.js`)
  let pushNeu = false
  try { pushNeu = typeof require(`${__hooks}/push-versand.js`).AUSBILDUNG_SELBST === "string" } catch (err) { pushNeu = false }
  return E.routeFassung({ app: $app, security: $security, Record: Record }, e, pushNeu)
})

routerAdd("POST", "/einladung/lesen", (e) => {
  const E = require(`${__hooks}/einladung-regeln.js`)
  let F = null
  try { F = require(`${__hooks}/formular-regeln.js`) } catch (err) { F = null }
  return E.routeLesen({ app: $app, security: $security, Record: Record }, e, F, Date.now())
})

routerAdd("POST", "/einladung/respond", (e) => {
  const E = require(`${__hooks}/einladung-regeln.js`)
  let F = null
  try { F = require(`${__hooks}/formular-regeln.js`) } catch (err) { F = null }
  return E.routeAntworten({ app: $app, security: $security, Record: Record }, e, F, Date.now())
})

// Zu- oder Absage der Person selbst merken (nur angemeldet, nur die eigene Zeile, nur ein neuer Status).
// Scheitert das Speichern, fällt der Merker weg; sonst nimmt ihn push-versand.js gleich nach dem Speichern
// (in einer Sammelbuchung nach deren Ende) und entfernt ihn. Übrige verfallen nach 2 Minuten.
onRecordUpdateRequest((e) => {
  let schl = ""
  try {
    if (e.auth && !e.hasSuperuserAuth()) {
      const E = require(`${__hooks}/einladung-regeln.js`)
      schl = E.selbstMerken($app.store(), e.auth.id, e.record, e.record.original(), Date.now())
    }
  } catch (err) { schl = "" }
  // Zeitpunkt der Rückmeldung: Serverzeit, sobald die Anfrage status schickt (der Wert aus der Anfrage zählt nie)
  try { require(`${__hooks}/einladung-regeln.js`).statusAmSetzen(e, "aendern", Date.now()) } catch (err) { /* ohne Feld */ }
  try {
    e.next()
  } catch (err) {
    if (schl) { try { $app.store().remove(schl) } catch (err2) { /* verfällt */ } }
    throw err
  }
}, "ausbildungen_termine_user")

onRecordCreateRequest((e) => {
  try { require(`${__hooks}/einladung-regeln.js`).statusAmSetzen(e, "anlegen", Date.now()) } catch (err) { /* ohne Feld */ }
  return e.next()
}, "ausbildungen_termine_user")

// Schlüssel des Links gehört genau einem Termin (vor dem Speichern prüfen; abgelehnt: 400 token_belegt)
onRecordCreateRequest((e) => {
  const E = require(`${__hooks}/einladung-regeln.js`)
  if (E.tokenPruefen({ app: $app }, e, "anlegen")) return
  return e.next()
}, "ausbildungen_termine")

onRecordUpdateRequest((e) => {
  const E = require(`${__hooks}/einladung-regeln.js`)
  if (E.tokenPruefen({ app: $app }, e, "aendern")) return
  return e.next()
}, "ausbildungen_termine")

// Felder nur für die Verwaltung ausblenden (Liste, Ansicht, expand, Realtime). Im Zweifel ausblenden.
onRecordEnrich((e) => {
  let namen = ["lernkonzept", "notizen", "dozent_todos", "dozent_aufgaben", "co_dozenten", "dateien", "dateien_links", "dateien_names", "einladung_token"]
  let verbergen = true
  try {
    const E = require(`${__hooks}/einladung-regeln.js`)
    namen = E.NUR_VERWALTUNG
    const info = e.requestInfo
    verbergen = E.verborgenFuer(E.kontoAusAuth(info ? info.auth : null), Date.now())
  } catch (err) { verbergen = true }
  if (verbergen) {
    for (let i = 0; i < namen.length; i++) {
      try { e.record.hide(namen[i]) } catch (err) { /* Feld fehlt */ }
    }
  }
  return e.next()
}, "ausbildungen_termine")

// Filter oder Sortierung über diese Felder nur für die Verwaltung (sonst ließe sich der Inhalt erraten).
// Ohne Sammlungsnamen: auch Pfade aus anderen Sammlungen (termin_id.lernkonzept, @collection.ausbildungen_termine.…).
onRecordsListRequest((e) => {
  try {
    const E = require(`${__hooks}/einladung-regeln.js`)
    let sammlung = ""
    try { sammlung = e.collection.name } catch (err) { sammlung = "" }
    const q = E.listParameter(e)
    if ((E.nenntVerborgenesFeld(sammlung, q.filter) || E.nenntVerborgenesFeld(sammlung, q.sort))
      && E.verborgenFuer(E.kontoAusAuth(e.auth), Date.now())) {
      return e.json(400, { status: 400, grund: "verborgen", message: E.meldung("verborgen"), data: {} })
    }
  } catch (err) {
    try { $app.logger().error("[einladung] Prüfung der Liste nicht möglich", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
  return e.next()
})

onRealtimeSubscribeRequest((e) => {
  try {
    const E = require(`${__hooks}/einladung-regeln.js`)
    const themen = e.subscriptions || []
    let treffer = false
    for (let i = 0; i < themen.length; i++) {
      const t = E.realtimeThema(themen[i], (k) => { try { return $app.findCachedCollectionByNameOrId(k).name } catch (err) { return "" } })
      if (E.nenntVerborgenesFeld(t.sammlung, t.text)) treffer = true
    }
    if (treffer && E.verborgenFuer(E.kontoAusAuth(e.auth), Date.now())) {
      return e.json(400, { status: 400, grund: "verborgen", message: E.meldung("verborgen"), data: {} })
    }
  } catch (err) { /* weiter */ }
  return e.next()
})
