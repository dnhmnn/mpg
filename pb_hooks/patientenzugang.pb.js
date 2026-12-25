// PocketBase hook: Patientenzugang über den Server  (PocketBase v0.23+ API)
//
// POST /api/responda/patientenzugang  { code, geburtsdatum? }
//
// Die Seite /p/:code (src/pages/public/PatientView.tsx) zeigt ein Protokoll 24 Stunden lang dem, der den
// Code hat (z. B. der Klinik), nach dem Geburtsdatum. Der Server prüft Code, Ablauf, Geburtsdatum und
// Fehlversuche und gibt das Protokoll erst danach heraus; vorher nichts davon, auch keinen Namen.
//   - je Code höchstens 5 Fehlversuche in 24 Stunden (gezählt im Zugangsprotokoll access_logs, das
//     überlebt einen Neustart), danach gesperrt;
//   - je Absender (IP-Topf, IPv6-/48) höchstens 30 Anfragen in 10 Minuten, wie bei den öffentlichen
//     Formularen (formular-regeln.js), damit niemand Codes durchprobiert;
//   - das Zugangsprotokoll bekommt Code, Kennung des Protokolls, Organisation, Ereignis und Browser,
//     nie den Namen des Patienten;
//   - Antworten werden nicht zwischengespeichert (Cache-Control: no-store).
// Jede Antwort trägt „grund“ (so erkennt die App, dass die Route da ist; ohne sie zeigt die Seite seit Punkt 2
// „Keine Verbindung“, einen eigenen Weg über die API gibt es nicht mehr). Rechnung mit Prüffällen in
// patientenzugang-regeln.js.
//
// Dazu (Punkt 2, unten): Filter, Sortierung und expand über Verweise auf Patientendaten lehnt der Hook für alle außer
// dem Superuser ab, bevor PocketBase abfragt.
//
// Muss mit patientenzugang-regeln.js und formular-regeln.js in /opt/pb_hooks liegen; PocketBase lädt ihn
// nach einem Neustart. Die Regeln von patients und access_logs setzt scripts/patienten-regeln.py
// (docs/pocketbase-regeln.md, „Patientenzugang“, „Regeln (Punkt 2)“).

routerAdd("POST", "/api/responda/patientenzugang", (e) => {
  const Z = require(`${__hooks}/patientenzugang-regeln.js`)
  try { e.response.header().set("Cache-Control", "no-store") } catch (err) { /* ohne Kopf */ }
  const antwort = (status, grund, extra) => e.json(status, Object.assign({ status: status, grund: grund }, extra || {}))
  const jetzt = Date.now()

  // Bremse je Absender und Lesen des Bodys wie bei den öffentlichen Formularen (nur JSON, kein Formular-Post)
  let F = null
  try { F = require(`${__hooks}/formular-regeln.js`) } catch (err) { F = null }
  let body = null
  if (F) body = F.bodyLesen(e)
  else {
    let ct = ""
    try { ct = String(e.request.header.get("Content-Type") || "") } catch (err) { ct = "" }
    if (ct.toLowerCase().split(";")[0].trim() === "application/json") {
      try { body = JSON.parse(JSON.stringify(e.requestInfo().body || {})) } catch (err) { body = null }
    }
  }
  if (!body || typeof body !== "object") return antwort(400, "anfrage")
  const code = String(body.code === undefined || body.code === null ? "" : body.code).trim()
  const geb = String(body.geburtsdatum === undefined || body.geburtsdatum === null ? "" : body.geburtsdatum).trim().slice(0, 40)
  if (F) {
    const b = F.anonymZaehlen($app, "pz", F.realIP(e), Z.GRENZEN, jetzt)
    if (b && !b.erlaubt) return antwort(429, "zu_viele", { sekunden: b.sekunden || 60 })
  }
  if (!Z.codeGueltig(code)) return antwort(404, "nicht_gefunden")

  // Zugangsprotokoll: ohne Namen, Fehler beim Schreiben halten den Zugang nicht auf
  let ua = ""
  try { ua = String(e.request.header.get("User-Agent") || "").slice(0, 300) } catch (err) { ua = "" }
  const protokoll = (ereignis, patientId, orgId) => {
    try {
      const c = $app.findCollectionByNameOrId("access_logs")
      const r = new Record(c)
      r.set("access_code", code)
      r.set("patient_id", patientId || "")
      r.set("patient_name", "")
      r.set("organization_id", orgId || "")
      r.set("event", ereignis)
      r.set("user_agent", ua)
      $app.save(r)
    } catch (err) { /* Sammlung fehlt */ }
  }

  // Protokolle mit diesem Code (die Suche im Text des payload findet auch Ähnliches; genau prüft kandidaten)
  let saetze = []
  try {
    saetze = $app.findRecordsByFilter("patients", "payload ~ {:m}", "-created", 50, 0, { m: '"access_code":"' + code + '"' })
  } catch (err) { return antwort(503, "fehler") }
  const daten = saetze.map((r) => {
    let p = null
    try { p = r.getString("payload") } catch (err) { p = null }
    return { id: r.id, payload: p, rec: r }
  })
  const k = Z.kandidaten(daten, code, jetzt)
  const satzVon = (id) => { for (const d of daten) if (d.id === id) return d.rec; return null }
  const orgVon = (id) => { const r = satzVon(id); return r ? r.getString("organization_id") : "" }

  const geoeffnet = (t) => {
    const rec = satzVon(t.id)
    let absender = ""
    try { absender = rec.getString("absender_status") } catch (err) { absender = "" }
    // Verlauf und Notizen des Sanitätsdienstes (wer wann was) sind intern und gehen nicht an die Klinik
    if (t.payload && typeof t.payload === "object") delete t.payload.sanitaetsdienst
    return antwort(200, "ok", {
      gueltig_bis: new Date(t.bis).toISOString(),
      datensatz: { id: rec.id, created: rec.getString("created"), organization_id: rec.getString("organization_id"), absender_status: absender, payload: t.payload },
    })
  }

  // Unbekannter Code: antwortet wie ein bekannter mit Geburtsdatum, man erfährt also nicht, ob es ihn gibt.
  // Fehlversuche dafür zählt der Speicher (je Code, 24 Stunden).
  const wieUnbekannt = () => {
    if (!geb) return antwort(200, "geburtsdatum")
    let n = Z.MAX_FEHL
    try {
      if (F) {
        const z = F.zaehlen($app, "pzu:" + code, { fensterMs: Z.GUELTIG_MS, max: Z.MAX_FEHL }, jetzt)
        n = z && z.erlaubt ? Number((z.neu && z.neu.n) || 1) : Z.MAX_FEHL
      } else {
        const schl = "responda:pzu:" + code
        const alt = $app.store().get(schl)
        const a = alt && alt.ab + Z.GUELTIG_MS > jetzt ? alt : { n: 0, ab: jetzt }
        n = Math.min(Z.MAX_FEHL, a.n + 1)
        $app.store().set(schl, { n: n, ab: a.ab })
      }
    } catch (err) { n = Z.MAX_FEHL }
    const rest = Math.max(0, Z.MAX_FEHL - n)
    return antwort(rest > 0 ? 403 : 423, rest > 0 ? "falsch" : "gesperrt", rest > 0 ? { versuche: rest } : {})
  }

  if (!k.alle.length) return wieUnbekannt()
  if (!k.aktiv.length) {
    // Abgelaufen sagt der Server nur, wenn das Protokoll kein Geburtsdatum hat oder das eingegebene passt
    if (!k.alle.some((x) => Z.hatGeb(x.payload))) {
      protokoll("expired", k.alle[0].id, orgVon(k.alle[0].id))
      return antwort(410, "abgelaufen")
    }
    if (!geb) return antwort(200, "geburtsdatum")
    const t = Z.treffer(k.alle, geb)
    if (t) { protokoll("expired", t.id, orgVon(t.id)); return antwort(410, "abgelaufen") }
    return wieUnbekannt()
  }

  const erst = Z.entscheiden(k.aktiv, geb, () => 0)
  if (erst.art === "ok") { protokoll("granted", erst.treffer.id, orgVon(erst.treffer.id)); return geoeffnet(erst.treffer) }
  if (erst.art === "geburtsdatum") return antwort(200, "geburtsdatum")

  // Mit Geburtsdatum: den Versuch vorher reservieren (zählen und eintragen in einer Transaktion; PocketBase
  // schreibt Transaktionen nacheinander), erst dann vergleichen. Gezählt wird je Protokoll seit dem Speichern
  // seines Codes: ein neuer Code hebt die Sperre auf, eine wieder benutzte Nummer erbt keine fremde.
  // Der Versuch steht vorab als „dob_failed“ da (kein neuer Wert: das Feld event kann am Server eine Auswahl
  // sein) und wird bei Erfolg zu „granted“. Lässt sich nichts eintragen, wird nicht geprüft (sonst gäbe es
  // keine Sperre).
  let res = null
  try {
    $app.runInTransaction((tx) => {
      const c = tx.findCollectionByNameOrId("access_logs")
      const fehl = {}
      for (const x of k.aktiv) {
        fehl[x.id] = tx.findRecordsByFilter("access_logs", "patient_id = {:p} && (event = 'dob_failed' || event = 'pruefung') && created >= {:ab}",
          "", Z.MAX_FEHL + 1, 0, { p: x.id, ab: Z.pbZeit(x.bis - Z.GUELTIG_MS) }).length
      }
      const e2 = Z.entscheiden(k.aktiv, geb, (id) => fehl[id])
      if (e2.art !== "pruefen") { res = { art: e2.art }; return }
      const ids = {}
      for (const x of e2.erlaubt) {
        const r = new Record(c)
        r.set("access_code", code)
        r.set("patient_id", x.id)
        r.set("patient_name", "")
        r.set("organization_id", orgVon(x.id))
        r.set("event", "dob_failed")
        r.set("user_agent", ua)
        tx.save(r)
        ids[x.id] = r.id
      }
      res = { art: "pruefen", erlaubt: e2.erlaubt, ids: ids, fehl: fehl }
    })
  } catch (err) { return antwort(503, "fehler") }
  if (!res || res.art !== "pruefen") return antwort(423, "gesperrt")

  const setzen = (id, ereignis) => {
    try { const r = $app.findRecordById("access_logs", id); r.set("event", ereignis); $app.save(r) } catch (err) { /* bleibt „dob_failed“ und zählt weiter */ }
  }
  const t = Z.treffer(res.erlaubt, geb)
  if (t) {
    for (const id of Object.keys(res.ids)) {
      if (id === t.id) setzen(res.ids[id], "granted")
      else { try { $app.delete($app.findRecordById("access_logs", res.ids[id])) } catch (err) { /* zählt dann als Versuch */ } }
    }
    return geoeffnet(t)
  }
  const rest = Z.uebrig(res.erlaubt, (id) => res.fehl[id])
  if (rest <= 0) protokoll("locked", res.erlaubt.length === 1 ? res.erlaubt[0].id : "", orgVon(res.erlaubt[0].id))
  return antwort(rest > 0 ? 403 : 423, rest > 0 ? "falsch" : "gesperrt", rest > 0 ? { versuche: rest } : {})
})

// ── Filter über Verweise auf Patientendaten (Punkt 2, 19.12.2026) ──────────────────────────────────────────
//
// Über öffentliche Sammlungen (organizations) ließen sich mit Filtern, Sortierung oder expand über Rückverweise
// (patients_via_organization_id, auch über die Kennung der Sammlung, Groß/Klein egal, mit :length), Relationen mit
// Punkt und @collection Angaben aus patients erschließen, wenn organization_id eine Relation ist: PocketBase 0.23.4
// prüft dabei die Regeln der Zielsammlung nicht. Für alle außer dem Superuser abgelehnt (400, grund „patientenpfad“).
// Erfasst: patients, access_logs, patient_docs_nacherfassung, audit_logs, sanitaet_* und jede Sicht, deren Abfrage
// eine davon nennt. Die App braucht solche Wege nicht (Filter auf payload.einsatz_nr, Zeitpunkte, Relationen ohne
// Patientendaten und Realtime wie das SDK bleiben). Rechnung mit Prüffällen in patientenzugang-regeln.js.
//
// Vor der Abfrage (routerUse): onRecordsListRequest läuft auf 0.23.4 erst nach der Abfrage, und schon die Dauer
// verriete dort einen Treffer. onRecordsListRequest bleibt als Netz; Realtime-Abos prüft onRealtimeSubscribeRequest
// (nicht sauber lesbare Optionen lehnt es ab).

routerUse((e) => {
  let pfad = ""
  try { pfad = String(e.request.url.path || "") } catch (err) { pfad = "" }
  const batch = pfad === "/api/batch"
  if (pfad.indexOf("/api/collections/") !== 0 && !batch) return e.next()
  // e.next() nie in try: Fehler der Abfrage dahinter (z. B. ein ungültiger Filter) kommen als Ausnahme zurück
  let su = false
  try { su = e.hasSuperuserAuth() } catch (err) { su = false }
  if (su) return e.next()
  const Z = require(`${__hooks}/patientenzugang-regeln.js`)
  const abweisen = () => e.json(400, { status: 400, grund: "patientenpfad", message: Z.PFAD_MELDUNG, data: {} })
  let gesperrt = false
  let anfragen = []
  try {
    let roh = ""
    try { roh = String(e.request.url.rawQuery || "") } catch (err) { roh = "" }
    const paare = Z.abfrageWerte(roh)
    if (paare === null) return abweisen()
    anfragen = [{ sammlung: Z.sammlungAus(pfad), paare: paare }]
    if (batch) {
      // Teile eines Batch (POST /api/batch, { requests: [{ method, url, body }] }): Pfad und Abfrage jeder URL
      let adressen = []
      try { adressen = Z.batchAdressen(JSON.parse(JSON.stringify(e.requestInfo().body || {}))) } catch (err) { return abweisen() }
      for (const url of adressen) {
        const q = url.indexOf("?")
        let teilPfad = ""
        try { teilPfad = decodeURIComponent(q < 0 ? url : url.slice(0, q)) } catch (err) { return abweisen() }
        const tp = Z.abfrageWerte(q < 0 ? "" : url.slice(q + 1))
        if (tp === null) return abweisen()
        anfragen.push({ sammlung: Z.sammlungAus(teilPfad), paare: tp })
      }
    }
    gesperrt = Z.anfragenGesperrt(anfragen, Z.authSammlung(e), Date.now(), () => Z.sammlungenLesen($app))
  } catch (err) {
    gesperrt = Z.grobGesperrt(anfragen)
    try { $app.logger().error("[patientenzugang] Prüfung der Anfrage nicht möglich", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
  if (gesperrt) return abweisen()
  return e.next()
})

// Netz für Listen (läuft auf 0.23.4 nach der Abfrage; die Anfrage hat routerUse oben schon geprüft)
onRecordsListRequest((e) => {
  let gesperrt = false
  try {
    if (!e.hasSuperuserAuth()) {
      const Z = require(`${__hooks}/patientenzugang-regeln.js`)
      let q = null
      try { q = e.requestInfo().query } catch (err) { q = null }
      const paare = []
      if (q) {
        for (const k of Object.keys(q)) {
          const v = q[k]
          if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) paare.push([k, String(v[i])]) }
          else paare.push([k, v === undefined || v === null ? "" : String(v)])
        }
      }
      let sammlung = ""
      try { sammlung = e.collection.name } catch (err) { sammlung = "" }
      gesperrt = Z.anfragenGesperrt([{ sammlung: sammlung, paare: paare }], Z.authSammlung(e), Date.now(), () => Z.sammlungenLesen($app))
    }
  } catch (err) {
    try { $app.logger().error("[patientenzugang] Prüfung der Liste nicht möglich", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
  if (gesperrt) return e.json(400, { status: 400, grund: "patientenpfad", message: "Filter, Sortierung oder Erweiterung über Verweise auf Patientendaten sind nicht möglich.", data: {} })
  return e.next()
})

// Realtime: Optionen jedes Themas (query.filter, query.expand, …) wie bei einer Anfrage; nicht sauber lesbare ablehnen
onRealtimeSubscribeRequest((e) => {
  let gesperrt = false
  let Z = null
  const anfragen = []
  try {
    if (!e.hasSuperuserAuth()) {
      Z = require(`${__hooks}/patientenzugang-regeln.js`)
      const themen = e.subscriptions || []
      for (let i = 0; i < themen.length; i++) {
        const r = Z.realtimeAbfrage(String(themen[i]))
        if (r === null) { gesperrt = true; break }
        anfragen.push(r)
      }
      if (!gesperrt) gesperrt = Z.anfragenGesperrt(anfragen, Z.authSammlung(e), Date.now(), () => Z.sammlungenLesen($app))
    }
  } catch (err) {
    if (Z) gesperrt = Z.grobGesperrt(anfragen)
    try { $app.logger().error("[patientenzugang] Prüfung des Abos nicht möglich", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
  if (gesperrt) return e.json(400, { status: 400, grund: "patientenpfad", message: "Filter, Sortierung oder Erweiterung über Verweise auf Patientendaten sind nicht möglich.", data: {} })
  return e.next()
})
