// Patientenzugang /p/:code: die Rechnung ohne PocketBase (rein, CommonJS wie push-regeln.js).
//
// Wer einen Zugangscode bekommt (z. B. die Klinik), sieht das Protokoll 24 Stunden lang, nach dem
// Geburtsdatum, wenn eines eingetragen ist. Bisher las die Seite das Protokoll ohne Anmeldung direkt
// über die API und prüfte Geburtsdatum, Fehlversuche und Ablauf erst im Browser: Wer die API selbst
// fragte, bekam das ganze Protokoll ohne Geburtsdatum (Owner, 29.11.2026: „Punkt 1“). Jetzt prüft der
// Server (pb_hooks/patientenzugang.pb.js) und gibt das Protokoll erst danach heraus.
//
// Prüffälle: src/lib/__tests__/patientenzugang.test.ts.

/** Zugangscodes sind Ziffern; alles andere fragt gar nicht erst (Anführungszeichen oder % in der Suche). */
const CODE_MUSTER = /^\d{4,12}$/
/** So lange gilt ein Code ab dem Speichern (access_code_created) */
const GUELTIG_MS = 24 * 60 * 60 * 1000
/** Fehlversuche je Protokoll seit dem Speichern seines Codes, danach gesperrt (ein neuer Code hebt die Sperre auf) */
const MAX_FEHL = 5
/** Anfragen je Absender (IP-Topf) und je IPv6-/48, wie die Bremse der öffentlichen Formulare */
const GRENZEN = {
  pz_ip: { fensterMs: 10 * 60000, max: 30 },
  pz_blk: { fensterMs: 10 * 60000, max: 120 },
}

function codeGueltig(c) {
  return typeof c === "string" && CODE_MUSTER.test(c)
}

function istObjekt(x) {
  return !!x && typeof x === "object" && !Array.isArray(x)
}

/** payload als Objekt, auch aus Text oder doppelt kodiert; sonst null (wie payloadLesen in formular-regeln.js). */
function payloadLesen(x) {
  let p = x
  for (let i = 0; i < 2 && typeof p === "string"; i++) {
    try { p = JSON.parse(p) } catch (err) { return null }
  }
  return istObjekt(p) ? p : null
}

function zwei(n) {
  return (n < 10 ? "0" : "") + n
}

/**
 * Geburtsdatum als JJJJ-MM-TT, aus „1980-02-01“ (auch mit Uhrzeit dahinter), „01.02.1980“ oder „1.2.1980“
 * (auch mit Leerzeichen); sonst "". Zweistellige Jahre und unmögliche Tage zählen hier nicht.
 */
function gebNorm(x) {
  const s = String(x === undefined || x === null ? "" : x).trim()
  let j = 0, m = 0, t = 0
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][0-9:.]*Z?)?$/.exec(s)
  if (r) { j = +r[1]; m = +r[2]; t = +r[3] } else {
    r = /^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})$/.exec(s)
    if (!r) return ""
    t = +r[1]; m = +r[2]; j = +r[3]
  }
  const d = new Date(Date.UTC(j, m - 1, t))
  if (j < 1880 || d.getUTCFullYear() !== j || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== t) return ""
  return j + "-" + zwei(m) + "-" + zwei(t)
}

/** Ist im Protokoll ein Geburtsdatum eingetragen (auch ein unlesbares)? Dann öffnet nur ein passendes. */
function hatGeb(payload) {
  return String((payload && payload.gebdatum) || "").trim() !== ""
}

/**
 * Passt die Eingabe zum eingetragenen Geburtsdatum? Die Eingabe muss ein gültiges Datum sein. Eingetragen
 * zählt auch ein zweistelliges Jahr („01.02.80“: Tag, Monat und die letzten zwei Stellen des Jahres);
 * anderes Unlesbares passt nie (das Protokoll bleibt dann zu, bis jemand das Datum dort berichtigt).
 */
function gebGleich(eingetragen, eingabe) {
  const x = gebNorm(eingabe)
  if (!x) return false
  const e = gebNorm(eingetragen)
  if (e) return e === x
  const r = /^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{2})$/.exec(String(eingetragen || "").trim())
  if (!r) return false
  const teile = x.split("-").map(Number)
  return teile[2] === +r[1] && teile[1] === +r[2] && teile[0] % 100 === +r[3]
}

/** Ende des Zugangs in ms (access_code_created + 24 h); 0, wenn kein lesbarer Zeitpunkt da ist. */
function gueltigBis(payload) {
  const roh = payload && payload.access_code_created
  const t = Date.parse(String(roh || ""))
  return Number.isFinite(t) ? t + GUELTIG_MS : 0
}

/**
 * Datensätze mit diesem Code: nur, wo payload.access_code genau gleich ist (die Suche über den Text des
 * payload findet auch Ähnliches). saetze: [{ id, payload }]. Ergebnis: { alle, aktiv } (aktiv: noch gültig).
 */
function kandidaten(saetze, code, jetzt) {
  const alle = []
  for (const s of saetze || []) {
    const p = payloadLesen(s && s.payload)
    if (!p || String(p.access_code || "") !== code) continue
    alle.push({ id: s.id, payload: p, bis: gueltigBis(p) })
  }
  return { alle: alle, aktiv: alle.filter((k) => k.bis > jetzt) }
}

/**
 * Was der Server antwortet. aktiv: gültige Kandidaten (≥ 1), geb: eingegebenes Geburtsdatum oder "",
 * fehlVon(id): Fehlversuche dieses Protokolls seit dem Speichern seines Codes.
 *   { art: "geburtsdatum" }                 erst das Geburtsdatum (nichts vom Protokoll, keine Zahlen)
 *   { art: "ok", treffer }                  passt (oder das einzige Protokoll hat gar kein Geburtsdatum)
 *   { art: "pruefen", erlaubt }             mit diesen Kandidaten vergleichen (nach dem Reservieren)
 *   { art: "gesperrt" }                     alle Kandidaten haben 5 Fehlversuche
 * Ohne Eingabe antwortet der Server bei bekannten und unbekannten Codes gleich („geburtsdatum“), außer das
 * einzige Protokoll hat kein Geburtsdatum (dann öffnet der Code allein, wie bisher).
 */
function entscheiden(aktiv, geb, fehlVon) {
  if (aktiv.length === 1 && !hatGeb(aktiv[0].payload)) return { art: "ok", treffer: aktiv[0] }
  if (!String(geb || "").trim()) return { art: "geburtsdatum" }
  const erlaubt = aktiv.filter((k) => (fehlVon(k.id) || 0) < MAX_FEHL)
  if (!erlaubt.length) return { art: "gesperrt" }
  return { art: "pruefen", erlaubt: erlaubt }
}

/** Unter den erlaubten Kandidaten den mit passendem Geburtsdatum (bei mehreren den zuletzt gespeicherten), sonst null. */
function treffer(erlaubt, geb) {
  const t = erlaubt.filter((k) => hatGeb(k.payload) && gebGleich(k.payload.gebdatum, geb))
  t.sort((a, b) => b.bis - a.bis)
  return t[0] || null
}

/** Verbleibende Versuche nach einem Fehlversuch (für die Anzeige; die Sperre zählt je Protokoll). */
function uebrig(erlaubt, fehlVon) {
  let n = 0
  for (const k of erlaubt) n = Math.max(n, fehlVon(k.id) || 0)
  return Math.max(0, MAX_FEHL - n - 1)
}

/** PocketBase-Zeitpunkt („2026-11-29 09:57:33.000Z“) aus ms, für Filter auf created */
function pbZeit(ms) {
  return new Date(ms).toISOString().replace("T", " ")
}

// ── Filter über Verweise (Punkt 2, 19.12.2026) ───────────────────────────────────────────────────────────
//
// Ist organization_id in patients eine Relation, hat jede Organisation den Rückverweis patients_via_organization_id.
// organizations ist öffentlich lesbar, und PocketBase 0.23.4 prüft bei Filtern, Sortierung und expand über
// Rückverweise (…_via_…), Relationen mit Punkt (rel.feld) und @collection die Regeln der Zielsammlung nicht: Über
// „organizations?filter=patients_via_organization_id.payload ~ "M%"“ ließ sich ein Protokoll ohne Anmeldung Zeichen
// für Zeichen erraten. Der Hook (patientenzugang.pb.js) lehnt solche Wege für alle außer dem Superuser ab, bevor
// PocketBase abfragt (sonst verriete schon die Dauer einen Treffer). Die App braucht sie nicht.
// Prüffälle: src/lib/__tests__/patientenPfad.test.ts.

/** Sammlungen mit Patientendaten; dazu jede, die mit einem der Präfixe beginnt, und jede Sicht, deren Abfrage eine nennt */
const PATIENTEN_SAMMLUNGEN = ["patients", "access_logs", "patient_docs_nacherfassung", "audit_logs"]
const PATIENTEN_PRAEFIXE = ["sanitaet_"]
/** Obergrenze je Realtime-Thema (Zeichen). Das SDK schickt „sammlung/*?options=…“ mit wenigen hundert Zeichen. */
const REALTIME_MAX = 4096
/** Obergrenze je Abfrage einer HTTP-Anfrage (Zeichen) */
const ABFRAGE_MAX = 100000
/** Tiefe der Realtime-Optionen (JSON), tiefer ist nicht sauber lesbar */
const OPTIONEN_TIEFE = 6
/** So lange gilt der gelesene Aufbau der Sammlungen (je JS-Umgebung des Servers) */
const SCHEMA_MS = 30000

/**
 * Vergleichsform eines Namens: Groß und Klein egal, auch wie Go vergleicht (strings.EqualFold: „ſ“ ist „s“, das
 * Kelvin-Zeichen „k“). PocketBase findet Sammlungen ohne Rücksicht auf Groß und Klein.
 */
function falten(s) {
  return String(s === undefined || s === null ? "" : s).toUpperCase().toLowerCase()
}

/**
 * Aufbau der Sammlungen, nur was die Prüfung braucht: [{ id, name, type, viewQuery, relationen: { feld: zielId } }]
 * (Feldnamen gefaltet). liste: Sammlungen wie JSON (JSON.parse(JSON.stringify($app.findAllCollections()))).
 */
function schemaAus(liste) {
  const aus = []
  for (const c of Array.isArray(liste) ? liste : []) {
    if (!c || typeof c !== "object") continue
    const relationen = {}
    const felder = Array.isArray(c.fields) ? c.fields : Array.isArray(c.schema) ? c.schema : []
    for (const f of felder) {
      if (!f || f.type !== "relation") continue
      const ziel = f.collectionId || (f.options && f.options.collectionId) || ""
      if (f.name && ziel) relationen[falten(f.name)] = String(ziel)
    }
    aus.push({ id: String(c.id || ""), name: String(c.name || ""), type: String(c.type || ""), viewQuery: String(c.viewQuery || (c.options && c.options.query) || ""), relationen: relationen })
  }
  return aus
}

let SCHEMA_SPEICHER = null
/** Aufbau mit kurzem Zwischenspeicher (laden() liefert die Liste wie für schemaAus; Fehler: leerer Aufbau, nur feste Namen) */
function schemaMitSpeicher(jetzt, laden) {
  if (SCHEMA_SPEICHER && jetzt - SCHEMA_SPEICHER.zeit >= 0 && jetzt - SCHEMA_SPEICHER.zeit < SCHEMA_MS) return SCHEMA_SPEICHER.wert
  let wert = []
  try { wert = schemaAus(laden()) } catch (err) { return [] }
  SCHEMA_SPEICHER = { zeit: jetzt, wert: wert }
  return wert
}

function praefixGeschuetzt(gefaltet) {
  for (const p of PATIENTEN_PRAEFIXE) if (gefaltet.indexOf(p) === 0) return true
  return false
}

/** Wörter einer SQL-Abfrage (gefaltet) */
function woerter(text) {
  return falten(text).match(/[a-z0-9_]+/g) || []
}

/**
 * Geschützte Sammlungen als { gefalteter Name oder Kennung: true }: die festen Namen, alle mit Präfix sanitaet_ und
 * jede Sicht, deren Abfrage eine geschützte Sammlung nennt (auch über andere Sichten).
 */
function geschuetzt(schema) {
  const aus = {}
  for (const n of PATIENTEN_SAMMLUNGEN) aus[n] = true
  const dazu = (c) => { aus[falten(c.name)] = true; if (c.id) aus[falten(c.id)] = true }
  for (const c of schema || []) {
    const n = falten(c.name)
    if (aus[n] || praefixGeschuetzt(n)) dazu(c)
  }
  let neu = true
  while (neu) {
    neu = false
    for (const c of schema || []) {
      if (c.type !== "view" || aus[falten(c.name)]) continue
      if (woerter(c.viewQuery).some((w) => aus[w] || praefixGeschuetzt(w))) { dazu(c); neu = true }
    }
  }
  return aus
}

function istGeschuetzt(nameOderId, schutz) {
  const f = falten(nameOderId)
  return !!f && (!!schutz[f] || praefixGeschuetzt(f))
}

function sammlungFinden(schema, nameOderId) {
  const f = falten(nameOderId)
  if (!f) return null
  for (const c of schema || []) if (falten(c.name) === f || falten(c.id) === f) return c
  return null
}

/** Sammlungen eines Rückverweises „<sammlung>_via_<feld>“: jede Trennung an „_via_“ (PocketBase nimmt die letzte) */
function viaSammlungen(segment) {
  const aus = []
  let i = segment.indexOf("_via_")
  while (i > 0) {
    aus.push(segment.slice(0, i))
    i = segment.indexOf("_via_", i + 1)
  }
  return aus
}

/** Bezeichner eines Ausdrucks (Filter, Sortierung, expand, fields), gefaltet; auch aus Text in Anführungszeichen */
function bezeichner(text) {
  return falten(text).split(/[\s()'"`=!<>~&|,+\-*\/%?[\]{};^$\\]+/).filter(Boolean)
}

/** Ein Weg (Segmente) ab Sammlung c: führt eine Relation oder ein Rückverweis in eine geschützte Sammlung? */
function wegGesperrt(segmente, c, schema, schutz) {
  let jetzt = c
  for (let i = 0; i < segmente.length; i++) {
    const seg = segmente[i].split(":")[0]
    if (!seg) return false
    const via = viaSammlungen(seg)
    if (via.length) {
      for (const v of via) if (istGeschuetzt(v, schutz)) return true
      jetzt = sammlungFinden(schema, via[via.length - 1])
      if (!jetzt) return false
      continue
    }
    if (!jetzt) return false
    const ziel = jetzt.relationen[seg]
    if (!ziel) return false
    const z = sammlungFinden(schema, ziel)
    if (istGeschuetzt(ziel, schutz) || (z && istGeschuetzt(z.name, schutz))) return true
    if (!z) return false
    jetzt = z
  }
  return false
}

/**
 * Nennt ein Text (Filter, Sortierung, expand, fields) einen Weg in Patientendaten? start: die abgefragte Sammlung
 * (Name oder Kennung, "" wenn unbekannt), schema: schemaAus(…), auth: Sammlung der Anmeldung (für @request.auth.…).
 * Erkannt: Rückverweise auf eine geschützte Sammlung (auch über die Kennung, Groß/Klein egal, mit :length),
 * @collection.<geschützt>, Relationen mit Punkt in eine geschützte Sammlung (auch über mehrere Stufen und ab
 * @request.auth). Felder der abgefragten Sammlung selbst (payload.einsatz_nr) sind kein Weg.
 */
function nenntPatientenPfad(text, start, schema, auth) {
  if (text === undefined || text === null) return false
  const s = String(text)
  if (!s) return false
  const schutz = geschuetzt(schema)
  const startC = start ? sammlungFinden(schema, start) : null
  for (const t of bezeichner(s)) {
    const segmente = t.split(".")
    // Rückverweise und @collection irgendwo im Bezeichner
    for (let i = 0; i < segmente.length; i++) {
      const seg = segmente[i].split(":")[0]
      for (const v of viaSammlungen(seg)) if (istGeschuetzt(v, schutz)) return true
      if (seg === "@collection" && i + 1 < segmente.length && istGeschuetzt(segmente[i + 1].split(":")[0], schutz)) return true
    }
    // Relationen mit Punkt: ab der abgefragten Sammlung, ab @collection.<x> oder ab @request.auth
    if (segmente.length < 2) continue
    let c = startC
    let rest = segmente
    if (segmente[0] === "@collection") {
      c = sammlungFinden(schema, segmente[1].split(":")[0])
      rest = segmente.slice(2)
    } else if (segmente[0] === "@request") {
      if (segmente[1] === "auth") { c = sammlungFinden(schema, auth || "users"); rest = segmente.slice(2) }
      else if (segmente[1] === "body") rest = segmente.slice(2)
      else continue
    } else if (segmente[0].charAt(0) === "@" || segmente[0].charAt(0) === "#") continue
    if (c && wegGesperrt(rest, c, schema, schutz)) return true
  }
  return false
}

/** Weg aus expand („a,b.c“): dort ist jedes Segment ein Sprung, auch ein einzelnes (expand=protokoll_id) */
function expandGesperrt(text, start, schema, auth) {
  const schutz = geschuetzt(schema)
  const c = start ? sammlungFinden(schema, start) : null
  for (const t of bezeichner(text)) {
    if (wegGesperrt(t.split("."), c, schema, schutz)) return true
  }
  return false
}

/**
 * Braucht die Prüfung den Aufbau der Sammlungen? Nur bei Punkt, Rückverweis oder expand; sonst kann kein Weg darin
 * stehen (schneller Weg für die meisten Anfragen). paare: [[schlüssel, wert], …].
 */
function brauchtAufbau(paare) {
  for (const p of paare || []) {
    const k = falten(p[0])
    const v = falten(p[1])
    if (k === "expand" && v) return true
    if (k.indexOf(".") >= 0 || v.indexOf(".") >= 0 || k.indexOf("_via_") >= 0 || v.indexOf("_via_") >= 0) return true
  }
  return false
}

/**
 * Nennt irgendein Paar einer Anfrage einen Weg in Patientendaten? paare: [[schlüssel, wert], …] aller Parameter
 * (Filter, Sortierung, expand, fields und alles andere); start/auth wie bei nenntPatientenPfad.
 */
function pfadGesperrt(paare, start, schema, auth) {
  for (const p of paare || []) {
    if (nenntPatientenPfad(p[0], start, schema, auth) || nenntPatientenPfad(p[1], start, schema, auth)) return true
    if (falten(p[0]) === "expand" && expandGesperrt(p[1], start, schema, auth)) return true
  }
  return false
}

/** Sammlung aus dem Pfad einer Anfrage („/api/collections/<x>/records…“) oder einem Realtime-Thema („<x>/*?…“) */
function sammlungAus(pfad) {
  const s = String(pfad || "")
  const m = /^\/api\/collections\/([^/?#]+)/.exec(s)
  if (m) return m[1]
  if (s.charAt(0) === "/") return ""
  return s.split(/[/?#]/)[0]
}

function entschluesseln(x) {
  return decodeURIComponent(x.replace(/\+/g, " "))
}

/**
 * Schlüssel und Werte einer Abfrage („a=1&b=%22x%22“) als [[schlüssel, wert], …], entschlüsselt wie Go (+ ist ein
 * Leerzeichen); null, wenn etwas nicht sauber lesbar ist (kaputtes %, ungültiges UTF-8) oder die Abfrage zu lang ist.
 * Strenger als Go (das solche Paare still überspringt): so sieht der Hook nie weniger als PocketBase.
 */
function abfrageWerte(roh) {
  const s = String(roh === undefined || roh === null ? "" : roh)
  if (s.length > ABFRAGE_MAX) return null
  const paare = []
  for (const paar of s.split("&")) {
    if (!paar) continue
    const i = paar.indexOf("=")
    try {
      paare.push([entschluesseln(i < 0 ? paar : paar.slice(0, i)), i < 0 ? "" : entschluesseln(paar.slice(i + 1))])
    } catch (err) { return null }
  }
  return paare
}

/** Alle Schlüssel und Werte eines gelesenen JSON-Werts als Paare (Listen unter ihrem Schlüssel); null bei zu großer Tiefe */
function jsonPaare(x, schluessel, tiefe, aus) {
  if (tiefe > OPTIONEN_TIEFE) return null
  if (x === null || x === undefined) return aus
  if (typeof x === "string" || typeof x === "number" || typeof x === "boolean") { aus.push([schluessel, String(x)]); return aus }
  if (Array.isArray(x)) {
    for (const y of x) if (jsonPaare(y, schluessel, tiefe + 1, aus) === null) return null
    return aus
  }
  if (typeof x === "object") {
    for (const k of Object.keys(x)) {
      aus.push([k, ""])
      if (jsonPaare(x[k], k, tiefe + 1, aus) === null) return null
    }
    return aus
  }
  return null
}

/**
 * Ein Realtime-Thema lesen: { sammlung, paare } oder null, wenn es nicht sauber lesbar ist. Nicht sauber: länger als
 * REALTIME_MAX, anderes als sichtbares ASCII (das SDK kodiert alles), kaputtes %, ungültiges UTF-8, Optionen kein
 * JSON-Objekt oder zu tief. Go nimmt ungültiges UTF-8 an und liest \u005f als „_“; darüber ging ein Filter durch,
 * der im rohen Text nicht zu sehen war. Hier zählen die gelesenen Texte (JSON.parse liest \u005f ebenso), und zwar
 * alle Schlüssel und Werte aller Optionen (Go nimmt „query“ ohne Rücksicht auf Groß und Klein).
 * Dazu müssen die Optionen genau so geschrieben sein, wie JSON.stringify sie schreibt (so macht es das SDK): Bei
 * doppelten Schlüsseln ({"query":{"filter":…},"query":{}}) nimmt JavaScript nur den letzten, Go legt beide zusammen;
 * am 25.12.2026 kam darüber mit \u005f ein Filter durch (nachgestellt auf 0.23.4).
 */
function realtimeAbfrage(thema) {
  if (typeof thema !== "string" || thema.length > REALTIME_MAX) return null
  if (/[^\x21-\x7e]/.test(thema)) return null
  const q = thema.indexOf("?")
  const sammlung = sammlungAus(q < 0 ? thema : thema.slice(0, q))
  if (q < 0) return { sammlung: sammlung, paare: [] }
  const roh = abfrageWerte(thema.slice(q + 1).replace(/#/g, "&"))
  if (roh === null) return null
  const paare = []
  for (const p of roh) {
    paare.push(p)
    if (falten(p[0]) !== "options") continue
    let o = null
    try { o = JSON.parse(p[1]) } catch (err) { return null }
    if (!o || typeof o !== "object" || Array.isArray(o)) return null
    if (JSON.stringify(o) !== p[1]) return null
    if (jsonPaare(o, "", 0, paare) === null) return null
  }
  return { sammlung: sammlung, paare: paare }
}

/**
 * Die Adressen aller Teile eines Batch (gelesener Body): Go nimmt die Schlüssel „requests“ und „url“ ohne Rücksicht auf
 * Groß und Klein, als Formular auch flach („requests.0.url“, „requests[0][url]“). Deshalb zählen alle Schreibweisen.
 */
function batchAdressen(body) {
  const aus = []
  if (!body || typeof body !== "object") return aus
  for (const k of Object.keys(body)) {
    const f = falten(k)
    if (/^requests[.[].*url\]?$/.test(f)) { aus.push(String(body[k])); continue }
    if (f !== "requests" || !body[k] || typeof body[k] !== "object") continue
    const teile = body[k]
    for (const i of Object.keys(teile)) {
      const teil = teile[i]
      if (!teil || typeof teil !== "object") continue
      for (const u of Object.keys(teil)) if (falten(u) === "url") aus.push(String(teil[u]))
    }
  }
  return aus
}

/**
 * Gesperrt? anfragen: [{ sammlung, paare }] (eine HTTP-Anfrage, die Teile eines Batch oder die Themen eines
 * Realtime-Abos), auth: Sammlung der Anmeldung, laden(): Sammlungen wie für schemaAus (nur gelesen, wenn nötig).
 */
function anfragenGesperrt(anfragen, auth, jetzt, laden) {
  let schema = null
  for (const a of anfragen || []) {
    if (!brauchtAufbau(a.paare)) continue
    if (schema === null) schema = schemaMitSpeicher(jetzt, laden)
    if (pfadGesperrt(a.paare, a.sammlung, schema, auth)) return true
  }
  return false
}

/**
 * Grobe Prüfung nur nach dem Text, falls die genaue scheitert (z. B. Sammlungen nicht lesbar): sperrt Rückverweise und
 * @collection, lässt alles andere durch. So öffnet ein Fehler den Weg nicht, und die App bleibt benutzbar.
 */
function grobGesperrt(anfragen) {
  for (const a of anfragen || []) {
    for (const p of (a && a.paare) || []) {
      const t = falten(p[0]) + " " + falten(p[1])
      if (t.indexOf("_via_") >= 0 || t.indexOf("@collection") >= 0) return true
    }
  }
  return false
}

/** Sammlung der Anmeldung einer Anfrage ("" ohne) */
function authSammlung(e) {
  try { return e.auth ? String(e.auth.collection().name) : "" } catch (err) { return "" }
}

/** Sammlungen des Servers als JSON (für schemaAus) */
function sammlungenLesen(app) {
  return JSON.parse(JSON.stringify(app.findAllCollections()))
}

/** Antwort bei einem gesperrten Weg (400, grund „patientenpfad“) */
const PFAD_MELDUNG = "Filter, Sortierung oder Erweiterung über Verweise auf Patientendaten sind nicht möglich."

module.exports = {
  CODE_MUSTER, GUELTIG_MS, MAX_FEHL, GRENZEN,
  codeGueltig, payloadLesen, gebNorm, gebGleich, hatGeb, gueltigBis, kandidaten, entscheiden, treffer, uebrig, pbZeit,
  PATIENTEN_SAMMLUNGEN, PATIENTEN_PRAEFIXE, REALTIME_MAX, ABFRAGE_MAX, SCHEMA_MS,
  falten, schemaAus, schemaMitSpeicher, geschuetzt, nenntPatientenPfad, expandGesperrt, brauchtAufbau, pfadGesperrt,
  sammlungAus, abfrageWerte, realtimeAbfrage, batchAdressen, anfragenGesperrt, grobGesperrt, authSammlung, sammlungenLesen, PFAD_MELDUNG,
}
