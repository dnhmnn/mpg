// Einladung zu Ausbildungsterminen: Rechnung und Ablauf des öffentlichen Links (CommonJS wie
// patientenzugang-regeln.js). Die Routen stehen in einladung.pb.js, die Prüffälle in
// src/lib/__tests__/einladungRegeln.test.ts.
//
// Bisher (Durchsicht 03.12.2026):
//   - Die Seite /einladung/:token las eine Kopie der Termindaten aus ausbildungen_einladungs_tokens.
//     Verschieben oder Absagen kam nie an, und „Neu generieren“ ließ den alten Link weiterleben.
//   - Eine Antwort mit gleichem Namen überschrieb die eines anderen, beliebig viele Einträge gingen,
//     und Fehler kamen als englisches „Something went wrong.“ samt internem Text an.
// Jetzt:
//   - Gültig ist ein Link nur, solange der Termin genau diesen Schlüssel trägt (einladung_token).
//     Name, Beginn, Ende, Ort, Beschreibung und Status kommen frisch aus dem Termin.
//   - Abgesagte, abgeschlossene und vorbeigegangene Termine nehmen keine Antworten an.
//   - Jede Antwort bekommt einen geheimen Bearbeitungsschlüssel, den nur der Browser kennt (am Server
//     nur sein SHA-256 im versteckten Feld schluessel_hash). Ändern geht nur damit; ohne Schlüssel
//     entsteht eine neue Antwort, nie wird eine fremde überschrieben.
//   - Bremse je Absender wie bei den öffentlichen Formularen (formular-regeln.js) und je Termin.
//   - Antworten immer mit e.json und deutschem Text in message (PocketBase 0.23.4 ersetzt die Texte
//     geworfener Fehler), interne Fehlertexte nur ins Log.
//   - Push „… hat zugesagt“ nur, wenn die Person selbst zu- oder absagt (selbstMerken, gelesen von
//     push-versand.js), nicht wenn die Verwaltung den Status setzt.
// Durchsicht 04.12.2026:
//   - status_am (Zeitpunkt der Rückmeldung) setzt der Server: an der Antwort über den Link bei jeder neuen
//     oder geänderten Antwort, am Eintrag (ausbildungen_termine_user) sobald eine Anfrage status schickt
//     (statusAmWert). Sonst zählte eine geänderte Antwort mit ihrem alten created, und ohne das Feld gewann
//     jede Link-Antwort gegen eine Zusage der Verwaltung oder aus der Lernbar. Nur ein Superuser darf den Wert
//     selbst schicken (scripts/ausbildungen-regeln.py trägt ihn bei älteren Einträgen aus updated nach).
//   - Ein Schlüssel gehört genau einem Termin: Gibt es ihn an zwei Terminen, gilt er nicht (nicht_gefunden).
//     Setzen lässt er sich nur, wenn ihn kein anderer Termin trägt und weder ein Einladungslink noch eine Antwort
//     eines anderen Termins ihn hat (tokenBelegt, in einladung.pb.js vor dem Speichern eines Termins). Sonst
//     übernahm die Verwaltung einer Organisation mit einem fremden Link dessen Rückmeldungen, auch nach „Neu
//     generieren“.
//   - Grenzen je Termin zählen nur Antworten über den aktuellen Link („Neu generieren“ beendet eine Flut),
//     dazu je Absender und Termin höchstens 20 neue Antworten in der Stunde.
//   - Felder nur für die Verwaltung (Dozenten-Info, Lernkonzept, Notizen, Dozenten-Dateien, Schlüssel des
//     Links) gibt die API nur an Konten heraus, die Ausbildungen verwalten (verborgenFuer, NUR_VERWALTUNG), und
//     Filter oder Sortierung über diese Felder lehnt der Hook für alle anderen ab (nenntVerborgenesFeld).

/** Fassung dieses Hooks: scripts/ausbildungen-regeln.py setzt die Regeln erst, wenn sie da ist. */
const FASSUNG = 2

/** Schlüssel der Links: neue sind 36 Hex-Zeichen, ältere (vor 23.11.2026) etwa 20 Zeichen a-z0-9. */
const TOKEN_MUSTER = /^[A-Za-z0-9_-]{8,128}$/
/** Bearbeitungsschlüssel einer Antwort (vom Server erzeugt, nur der Browser kennt ihn) */
const SCHLUESSEL_MUSTER = /^[A-Za-z0-9]{32,64}$/
const SCHLUESSEL_LAENGE = 40
/** Feld der Antworten mit dem SHA-256 des Bearbeitungsschlüssels (versteckt, scripts/ausbildungen-regeln.py) */
const HASH_FELD = "schluessel_hash"

const NAME_MIN = 2
const NAME_MAX = 80
/** So viel der Beschreibung geht an die Seite */
const BESCHREIBUNG_MAX = 4000

/** Ohne Ende gilt der Termin so lange */
const DAUER_MS = 2 * 3600000
/** So lange nach dem Ende nimmt der Link noch Antworten an (am selben Abend, verschobene Zeiten) */
const NACHLAUF_MS = 6 * 3600000

/** Bremse je Absender (IP-Topf, IPv6-/48) wie bei den öffentlichen Formularen; dazu je Termin */
const GRENZEN = {
  el_ip: { fensterMs: 10 * 60000, max: 120 },
  el_blk: { fensterMs: 10 * 60000, max: 480 },
  ea_ip: { fensterMs: 10 * 60000, max: 30 },
  ea_blk: { fensterMs: 10 * 60000, max: 120 },
  /** neue Antworten je Termin und Link in einer Stunde */
  neuJeStunde: 150,
  /** Antworten je Termin und Link insgesamt */
  neuGesamt: 1000,
  /** neue Antworten je Absender (IP-Topf bzw. IPv6-/48) und Termin in einer Stunde (Gerätehaus-WLAN: viele hinter einer IP) */
  et_ip: { fensterMs: 3600000, max: 20 },
  et_blk: { fensterMs: 3600000, max: 40 },
}

const TEXTE = {
  ok: "Einladung gefunden.",
  gespeichert: "Deine Rückmeldung ist gespeichert.",
  anfrage: "Die Anfrage ist unvollständig. Bitte die Seite neu laden.",
  name: "Bitte gib deinen Vor- und Nachnamen ein (2 bis 80 Zeichen).",
  status: "Bitte wähle Zusagen oder Absagen.",
  nicht_gefunden: "Dieser Einladungslink ist ungültig.",
  ersetzt: "Dieser Einladungslink gilt nicht mehr. Bitte frag nach dem neuen Link.",
  abgesagt: "Dieser Termin wurde abgesagt.",
  abgeschlossen: "Dieser Termin ist abgeschlossen. Rückmeldungen sind nicht mehr möglich.",
  vorbei: "Dieser Termin ist vorbei. Rückmeldungen sind nicht mehr möglich.",
  zu_viele: "Zu viele Anfragen. Bitte in ein paar Minuten noch einmal versuchen.",
  termin_voll: "Für diesen Termin kamen gerade sehr viele Rückmeldungen. Bitte später noch einmal versuchen.",
  fehler: "Das hat gerade nicht geklappt. Bitte später noch einmal versuchen.",
  token_belegt: "Dieser Einladungslink gehört schon zu einem anderen Termin. Bitte einen neuen Link erzeugen.",
  verborgen: "Nach diesen Feldern kann nur suchen, wer Ausbildungen verwaltet.",
}

/**
 * Merker für push-versand.js: Die Person hat ihre Zu- oder Absage selbst geändert (Lernbar, Unitas).
 * Unter dem Präfix der Drossel von formular-regeln.js, damit deren Aufräumen abgelaufene Merker
 * entfernt (Feld ende). Gleicher Text in push-versand.js (AUSBILDUNG_SELBST, Prüffall hält beide gleich).
 */
const SELBST_PREFIX = "responda:formular:ausbildung_selbst:"
const SELBST_MS = 120000

function meldung(grund) {
  return TEXTE[grund] || TEXTE.fehler
}

function tokenGueltig(t) {
  return typeof t === "string" && TOKEN_MUSTER.test(t)
}

function schluesselGueltig(s) {
  return typeof s === "string" && SCHLUESSEL_MUSTER.test(s)
}

function statusGueltig(s) {
  return s === "zusagen" || s === "absagen" ? s : ""
}

/** Steuerzeichen, Richtungs- und unsichtbare Zeichen (werden zu Leerraum) */
const UNSICHTBAR = /[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB]/g
/** Mindestens ein Zeichen, das weder Leerraum, Ziffer noch ASCII-Satzzeichen ist (also ein Buchstabe) */
const BUCHSTABE = /[^\s0-9!-\/:-@\[-`{-~]/

/**
 * Name aus der Eingabe: ohne Steuer-, Richtungs- und unsichtbare Zeichen, Leerraum zusammengefasst.
 * Zu kurz, zu lang oder ohne Buchstaben: "".
 */
function nameBereinigen(n) {
  if (typeof n !== "string") return ""
  const s = n.slice(0, 400).replace(UNSICHTBAR, " ").replace(/\s+/g, " ").trim()
  if (s.length < NAME_MIN || s.length > NAME_MAX) return ""
  if (!BUCHSTABE.test(s)) return ""
  return s
}

/** ms aus PocketBase („2026-12-10 17:00:00.000Z“) oder ISO; sonst NaN */
function zeitMs(s) {
  if (typeof s !== "string" || !s.trim()) return NaN
  let t = s.trim().replace(" ", "T")
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(t)) t += "Z"
  const ms = Date.parse(t)
  return Number.isFinite(ms) ? ms : NaN
}

function isoZeit(s) {
  const ms = zeitMs(s)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : ""
}

/** Ende des Termins in ms: das eingetragene, wenn es nach dem Beginn liegt, sonst Beginn plus 2 Stunden */
function endeMs(start, ende) {
  const a = zeitMs(start)
  const b = zeitMs(ende)
  if (Number.isFinite(b) && (!Number.isFinite(a) || b > a)) return b
  return Number.isFinite(a) ? a + DAUER_MS : NaN
}

/**
 * Nimmt der Termin Antworten an? „offen“, sonst der Grund: abgesagt, abgeschlossen, vorbei
 * (Ende plus Nachlauf vorüber). Ohne lesbare Zeit gilt er als offen.
 */
function terminZustand(t, jetzt) {
  const st = String((t && t.status) || "")
  if (st === "abgesagt") return "abgesagt"
  if (st === "abgeschlossen") return "abgeschlossen"
  const e = endeMs(t && t.start_datetime, t && t.end_datetime)
  if (Number.isFinite(e) && e + NACHLAUF_MS < jetzt) return "vorbei"
  return "offen"
}

/** Was die Seite vom Termin bekommt (frisch aus dem Termin, nichts darüber hinaus) */
function terminAusgabe(t, jetzt) {
  const ende = zeitMs(t.end_datetime)
  const start = zeitMs(t.start_datetime)
  return {
    id: String(t.id || ""),
    name: String(t.name || "").slice(0, 300),
    beginn: isoZeit(t.start_datetime),
    ende: Number.isFinite(ende) && (!Number.isFinite(start) || ende > start) ? new Date(ende).toISOString() : "",
    ort: String(t.location || "").slice(0, 300),
    beschreibung: String(t.description || "").slice(0, BESCHREIBUNG_MAX),
    status: String(t.status || ""),
    zustand: terminZustand(t, jetzt),
  }
}

/** Eigene Antwort für die Seite: Name, Zu- oder Absage, Zeitpunkt; sonst null */
function antwortAusgabe(a) {
  if (!a) return null
  const st = statusGueltig(String(a.status || ""))
  if (!st) return null
  return { name: String(a.name || ""), status: st, geaendert: isoZeit(a.updated) }
}

/** PocketBase-Zeitpunkt aus ms, für Filter auf created */
function pbZeit(ms) {
  return new Date(ms).toISOString().replace("T", " ")
}

// ── Mit PocketBase (U = { app, security, Record }) ───────────────────────────────────────────────

function satzWerte(r) {
  const g = (f) => { try { return r.getString(f) } catch (err) { return "" } }
  return {
    id: r.id, name: g("name"), start_datetime: g("start_datetime"), end_datetime: g("end_datetime"),
    location: g("location"), description: g("description"), status: g("status"), organization_id: g("organization_id"),
  }
}

/**
 * Termin zum Schlüssel: { termin, werte } oder { grund: "nicht_gefunden" | "ersetzt" }. Tragen zwei Termine den
 * Schlüssel (ohne den eindeutigen Index aus scripts/ausbildungen-regeln.py möglich), gilt er nicht.
 */
function terminZumToken(U, token) {
  let treffer = []
  try { treffer = U.app.findRecordsByFilter("ausbildungen_termine", "einladung_token = {:t}", "", 2, 0, { t: token }) || [] } catch (err) { treffer = [] }
  if (treffer.length > 1) return { grund: "nicht_gefunden" }
  const t = treffer.length === 1 ? treffer[0] : null
  if (t && t.getString("einladung_token") === token) return { termin: t, werte: satzWerte(t) }
  // Kennt die Liste der Links den Schlüssel, gilt er nicht mehr (neu erzeugt oder Termin gelöscht)
  try {
    U.app.findFirstRecordByFilter("ausbildungen_einladungs_tokens", "token = {:t}", { t: token })
    return { grund: "ersetzt" }
  } catch (err) {
    return { grund: "nicht_gefunden" }
  }
}

/** Hat die Sammlung der Antworten dieses Feld? (Sammlungen ohne created gibt es, wenn sie über die API ohne Zeitfelder angelegt wurden) */
function feldDa(U, name) {
  try { return !!U.app.findCollectionByNameOrId("ausbildungen_einladungen").fields.getByName(name) } catch (err) { return false }
}

function hashFeldDa(U) {
  return feldDa(U, HASH_FELD)
}

/** Antwort zu Termin und Bearbeitungsschlüssel, sonst null */
function antwortZumSchluessel(U, terminId, schluessel) {
  if (!terminId || !schluesselGueltig(schluessel) || !hashFeldDa(U)) return null
  try {
    return U.app.findFirstRecordByFilter("ausbildungen_einladungen", "termin_id = {:t} && " + HASH_FELD + " = {:h}",
      { t: terminId, h: U.security.sha256(schluessel) })
  } catch (err) {
    return null
  }
}

function satzAntwort(r) {
  if (!r) return null
  return antwortAusgabe({ name: r.getString("name"), status: r.getString("status"), updated: r.getString("updated") })
}

function antworten(e, status, grund, extra) {
  try { e.response.header().set("Cache-Control", "no-store") } catch (err) { /* ohne Kopf */ }
  return e.json(status, Object.assign({ status: status, grund: grund, message: meldung(grund) }, extra || {}))
}

/** JSON-Body (nur application/json), über formular-regeln.js, wenn da */
function bodyVon(e, F) {
  if (F && typeof F.bodyLesen === "function") return F.bodyLesen(e)
  let ct = ""
  try { ct = String(e.request.header.get("Content-Type") || "") } catch (err) { ct = "" }
  if (ct.toLowerCase().split(";")[0].trim() !== "application/json") return null
  try {
    const b = JSON.parse(JSON.stringify(e.requestInfo().body || {}))
    return b && typeof b === "object" && !Array.isArray(b) ? b : null
  } catch (err) {
    return null
  }
}

/** Bremse je Absender über formular-regeln.js (liegt auf dem Server seit den öffentlichen Formularen). Gebremst: { sekunden } */
function gebremst(U, e, F, art, jetzt) {
  if (!F || typeof F.anonymZaehlen !== "function") return null
  try {
    const b = F.anonymZaehlen(U.app, art, F.realIP(e), GRENZEN, jetzt)
    return b && !b.erlaubt ? b : null
  } catch (err) {
    return null
  }
}

/** Bremse je Absender und Termin (eigener Zähler je Termin, gleiche Töpfe wie oben). Gebremst: { sekunden } */
function gebremstJeTermin(U, e, F, terminId, jetzt) {
  if (!F || typeof F.anonymZaehlen !== "function" || !/^[A-Za-z0-9]{1,40}$/.test(String(terminId || ""))) return null
  const art = "et_" + terminId
  const g = {}
  g[art + "_ip"] = GRENZEN.et_ip
  g[art + "_blk"] = GRENZEN.et_blk
  try {
    const b = F.anonymZaehlen(U.app, art, F.realIP(e), g, jetzt)
    return b && !b.erlaubt ? b : null
  } catch (err) {
    return null
  }
}

function text(x, max) {
  return x === undefined || x === null || typeof x === "object" ? "" : String(x).trim().slice(0, max)
}

function log(U, textFest, err) {
  try { U.app.logger().error("[einladung] " + textFest, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (e2) { /* ohne Log */ }
}

/** POST /einladung/lesen { token, schluessel? } */
function routeLesen(U, e, F, jetzt) {
  try {
    const body = bodyVon(e, F)
    if (!body) return antworten(e, 400, "anfrage")
    const b = gebremst(U, e, F, "el", jetzt)
    if (b) return antworten(e, 429, "zu_viele", { sekunden: b.sekunden || 60 })
    const token = text(body.token, 200)
    if (!tokenGueltig(token)) return antworten(e, 404, "nicht_gefunden")
    const t = terminZumToken(U, token)
    if (!t.termin) return antworten(e, t.grund === "ersetzt" ? 410 : 404, t.grund)
    const a = antwortZumSchluessel(U, t.termin.id, text(body.schluessel, 100))
    return antworten(e, 200, "ok", { fassung: FASSUNG, termin: terminAusgabe(t.werte, jetzt), antwort: satzAntwort(a) })
  } catch (err) {
    log(U, "Einladung nicht gelesen", err)
    return antworten(e, 503, "fehler")
  }
}

/** POST /einladung/respond { token, name, status, schluessel? } */
function routeAntworten(U, e, F, jetzt) {
  try {
    const body = bodyVon(e, F)
    if (!body) return antworten(e, 400, "anfrage")
    const b = gebremst(U, e, F, "ea", jetzt)
    if (b) return antworten(e, 429, "zu_viele", { sekunden: b.sekunden || 60 })
    const token = text(body.token, 200)
    if (!tokenGueltig(token)) return antworten(e, 404, "nicht_gefunden")
    const status = statusGueltig(text(body.status, 20))
    if (!status) return antworten(e, 400, "status")
    const name = nameBereinigen(typeof body.name === "string" ? body.name : "")
    if (!name) return antworten(e, 400, "name")

    const t = terminZumToken(U, token)
    if (!t.termin) return antworten(e, t.grund === "ersetzt" ? 410 : 404, t.grund)
    const termin = terminAusgabe(t.werte, jetzt)
    if (termin.zustand !== "offen") return antworten(e, 409, termin.zustand, { termin: termin })
    const terminId = t.termin.id
    const orgId = t.werte.organization_id

    // Eigene Antwort ändern: nur mit dem Bearbeitungsschlüssel (über alle Links desselben Termins)
    const alt = antwortZumSchluessel(U, terminId, text(body.schluessel, 100))
    if (alt) {
      alt.set("status", status)
      alt.set("name", name)
      alt.set("token", token)
      if (orgId) alt.set("organization_id", orgId)
      if (feldDa(U, "status_am")) alt.set("status_am", pbZeit(jetzt))
      U.app.save(alt)
      return antworten(e, 200, "gespeichert", { success: true, id: alt.id, termin: termin, antwort: satzAntwort(alt) })
    }

    // Neue Antwort: Grenzen je Termin und Link (Datenbank, übersteht einen Neustart; „Neu generieren“ beendet eine
    // Flut über den alten Link); je Stunde nur mit dem Feld created
    if (feldDa(U, "created")) {
      const seitStunde = U.app.findRecordsByFilter("ausbildungen_einladungen", "termin_id = {:t} && token = {:k} && created >= {:ab}", "",
        GRENZEN.neuJeStunde + 1, 0, { t: terminId, k: token, ab: pbZeit(jetzt - 3600000) })
      if (seitStunde.length >= GRENZEN.neuJeStunde) return antworten(e, 429, "termin_voll", { sekunden: 600 })
    }
    const gesamt = U.app.findRecordsByFilter("ausbildungen_einladungen", "termin_id = {:t} && token = {:k}", "", GRENZEN.neuGesamt + 1, 0, { t: terminId, k: token })
    if (gesamt.length >= GRENZEN.neuGesamt) return antworten(e, 429, "termin_voll", { sekunden: 3600 })
    // Je Absender und Termin (zählt erst hier: Änderungen mit Schlüssel und abgelehnte Anfragen nicht)
    const bt = gebremstJeTermin(U, e, F, terminId, jetzt)
    if (bt) return antworten(e, 429, "zu_viele", { sekunden: bt.sekunden || 600 })

    const col = U.app.findCollectionByNameOrId("ausbildungen_einladungen")
    const rec = new U.Record(col)
    rec.set("token", token)
    rec.set("termin_id", terminId)
    rec.set("name", name)
    rec.set("status", status)
    if (orgId) rec.set("organization_id", orgId)
    if (feldDa(U, "status_am")) rec.set("status_am", pbZeit(jetzt))
    // Ohne das Feld (Skript noch nicht gelaufen) gibt es keinen Schlüssel: jede Antwort ist dann neu
    let schluessel = ""
    if (hashFeldDa(U)) {
      schluessel = U.security.randomString(SCHLUESSEL_LAENGE)
      rec.set(HASH_FELD, U.security.sha256(schluessel))
    }
    U.app.save(rec)
    const extra = { success: true, id: rec.id, termin: termin, antwort: satzAntwort(rec) }
    if (schluessel) extra.schluessel = schluessel
    return antworten(e, 200, "gespeichert", extra)
  } catch (err) {
    log(U, "Antwort nicht gespeichert", err)
    return antworten(e, 503, "fehler")
  }
}

/**
 * GET /einladung/fassung: Fassung des Hooks, ob die Felder schluessel_hash und status_am da sind, ob push-versand.js die
 * Zusagen kennt und ob dieser Stand die Felder nur für die Verwaltung schützt (verborgen; fehlt im Zwischenstand)
 */
function routeFassung(U, e, pushNeu) {
  return antworten(e, 200, "ok", { fassung: FASSUNG, schluesselfeld: hashFeldDa(U), status_am: feldDa(U, "status_am"), push_selbst: !!pushNeu, verborgen: true })
}

/**
 * Für push-versand.js: Ändert die Person ihre eigene Zu- oder Absage (Lernbar, Unitas), merkt sich der
 * Server das kurz; setzt die Verwaltung den Status, nicht. Gibt den Schlüssel im Speicher zurück (oder "").
 * rec ist der Datensatz mit den neuen Werten, alt der Stand davor (original()).
 */
function selbstMerken(store, authId, rec, alt, jetzt) {
  if (!store || !authId || !rec || !alt) return ""
  const st = rec.getString("status")
  if (st === alt.getString("status") || (st !== "zugesagt" && st !== "abgesagt")) return ""
  const tn = alt.getString("teilnehmer_id")
  if (!tn || tn !== authId || rec.getString("teilnehmer_id") !== tn) return ""
  const schl = SELBST_PREFIX + rec.id
  store.set(schl, { s: st, ende: jetzt + SELBST_MS })
  return schl
}

// ── Zeitpunkt der Rückmeldung am Eintrag (ausbildungen_termine_user) ─────────────────────────────

/**
 * Wert für status_am am Eintrag, den der Server setzt (der Wert aus der Anfrage zählt nie):
 * - Ändern: schickt die Anfrage status, die Serverzeit (auch bei gleichem Status: „Zusagen“ nach einer neueren
 *   Absage über den Link muss gewinnen); sonst der bisherige Wert.
 * - Anlegen: mit einer Rückmeldung (zugesagt, abgesagt, entschuldigt) die Serverzeit, sonst "".
 */
function statusAmWert(art, statusGesendet, status, bisher, jetzt) {
  if (art === "anlegen") return statusGesendet && (status === "zugesagt" || status === "abgesagt" || status === "entschuldigt") ? pbZeit(jetzt) : ""
  return statusGesendet ? pbZeit(jetzt) : String(bisher || "")
}

/** Hat die Anfrage status gesendet? (JSON oder Formular; null und undefined zählen nicht) */
function statusGesendet(body) {
  if (!body || typeof body !== "object") return false
  const v = body["status"]
  return v !== undefined && v !== null
}

/** Schickt ein Superuser status_am selbst? (scripts/ausbildungen-regeln.py trägt es bei älteren Einträgen nach) */
function superuserSetztStatusAm(e, body) {
  let su = false
  try { su = !!(e.hasSuperuserAuth && e.hasSuperuserAuth()) } catch (err) { su = false }
  if (!su || !body || typeof body !== "object") return false
  const v = body["status_am"]
  return v !== undefined && v !== null
}

/**
 * In onRecordCreateRequest/onRecordUpdateRequest von ausbildungen_termine_user vor e.next(); nur mit dem Feld.
 * Ausnahme: Ein Superuser darf status_am selbst setzen (Nachtragen älterer Einträge durch das Skript).
 */
function statusAmSetzen(e, art, jetzt) {
  let da = false
  try { da = !!e.record.collection().fields.getByName("status_am") } catch (err) { da = false }
  if (!da) return
  let body = null
  try { body = e.requestInfo().body } catch (err) { body = null }
  if (superuserSetztStatusAm(e, body)) return
  let bisher = ""
  if (art !== "anlegen") { try { bisher = e.record.original().getString("status_am") } catch (err) { bisher = "" } }
  e.record.set("status_am", statusAmWert(art, statusGesendet(body), e.record.getString("status"), bisher, jetzt))
}

// ── Schlüssel des Links gehört genau einem Termin ─────────────────────────────────────────────────

/**
 * Trägt ein anderer Termin diesen Schlüssel, oder hat ihn ein Einladungslink eines anderen Termins? Dann darf
 * er an diesem Termin nicht gesetzt werden (sonst übernähme ein Termin den Link eines fremden, auch nach „Neu
 * generieren“ den alten). Im Zweifel (Fehler beim Lesen) belegt.
 */
function tokenBelegt(U, terminId, token) {
  if (!token) return false
  try {
    const andere = U.app.findRecordsByFilter("ausbildungen_termine", "einladung_token = {:t} && id != {:id}", "", 1, 0, { t: token, id: terminId || "" }) || []
    if (andere.length) return true
  } catch (err) {
    return true
  }
  // Links eines anderen Termins (auch alte nach „Neu generieren“) und Antworten, die über einen solchen Link kamen
  // (ältere Links stehen nicht immer in ausbildungen_einladungs_tokens)
  for (const sammlung of ["ausbildungen_einladungs_tokens", "ausbildungen_einladungen"]) {
    try {
      const treffer = U.app.findRecordsByFilter(sammlung, "token = {:t} && termin_id != {:id}", "", 1, 0, { t: token, id: terminId || "" }) || []
      if (treffer.length) return true
    } catch (err) {
      // Ohne die Sammlung gibt es dort nichts zu prüfen
      try { U.app.findCollectionByNameOrId(sammlung) } catch (err2) { continue }
      return true
    }
  }
  return false
}

/** In onRecordCreateRequest/onRecordUpdateRequest von ausbildungen_termine vor e.next(): true = abgelehnt (Antwort gesendet) */
function tokenPruefen(U, e, art) {
  const neu = e.record.getString("einladung_token")
  let bisher = ""
  if (art !== "anlegen") { try { bisher = e.record.original().getString("einladung_token") } catch (err) { bisher = "" } }
  if (!neu || neu === bisher) return false
  if (!tokenBelegt(U, e.record.id, neu)) return false
  e.json(400, { status: 400, grund: "token_belegt", message: meldung("token_belegt"), data: {} })
  return true
}

// ── Felder nur für die Verwaltung ───────────────────────────────────────────────────────────────

/**
 * Felder von ausbildungen_termine, die nur Konten mit „Ausbildungen verwalten“ sehen: Dozenten-Info und
 * Lernkonzept, Notizen, Aufgaben und To-dos der Dozenten, Co-Dozenten, Dateien „Für Dozenten“ (dateien, auch
 * verknüpfte aus der Bibliothek und ihre Namen) und der Schlüssel des Einladungslinks. Teilnehmende sehen
 * teilnehmer_info und anhang (src/pages/Lernbar.tsx).
 */
const NUR_VERWALTUNG = ["lernkonzept", "notizen", "dozent_todos", "dozent_aufgaben", "co_dozenten", "dateien", "dateien_links", "dateien_names", "einladung_token"]

function istObjekt(x) {
  return !!x && typeof x === "object" && !Array.isArray(x)
}

/**
 * Darf das Konto Ausbildungen verwalten? Genau wie VERWALTEN in scripts/ausbildungen-regeln.py und
 * darfAusbildungenVerwalten in src/lib/ausbildungen/rechte.ts: Supervisor, sonst nie Teilnehmende; Leitung,
 * „Ausbildungen verwalten“ dauerhaft oder befristet (until als Text mit Leerzeichen und später als jetzt).
 * u: { role, supervisor, permissions, temp_permissions } (Objekte)
 */
function verwaltetWieRegel(u, jetzt) {
  if (!u) return false
  if (u.supervisor === true) return true
  if (u.role === "teilnehmer") return false
  if (u.role === "admin") return true
  const p = istObjekt(u.permissions) ? u.permissions : {}
  if (p.ausbildungen_manage === true) return true
  const tp = istObjekt(u.temp_permissions) ? u.temp_permissions : {}
  const t = tp.ausbildungen_manage
  const bis = istObjekt(t) ? t.until : undefined
  return typeof bis === "string" && bis.indexOf(" ") >= 0 && bis > pbZeit(jetzt)
}

function jsonObjekt(rec, feld) {
  try {
    let v = JSON.parse(rec.getString(feld) || "null")
    if (typeof v === "string") v = JSON.parse(v)
    return istObjekt(v) ? v : {}
  } catch (err) {
    return {}
  }
}

/** Konto aus dem Datensatz der Anmeldung (users); Superuser: { superuser: true } */
function kontoAusAuth(auth) {
  if (!auth) return null
  try { if (typeof auth.isSuperuser === "function" && auth.isSuperuser()) return { superuser: true } } catch (err) { /* weiter */ }
  try { if (auth.collection().name === "_superusers") return { superuser: true } } catch (err) { /* weiter */ }
  return {
    role: auth.getString("role"),
    supervisor: auth.getBool("supervisor"),
    permissions: jsonObjekt(auth, "permissions"),
    temp_permissions: jsonObjekt(auth, "temp_permissions"),
  }
}

/** Sind die Felder für dieses Konto verborgen? Ohne Anmeldung oder bei Fehlern: ja. */
function verborgenFuer(konto, jetzt) {
  if (!konto) return true
  if (konto.superuser === true) return false
  return !verwaltetWieRegel(konto, jetzt)
}

const VERBORGEN_PFAD = new RegExp("\\.\\s*(" + NUR_VERWALTUNG.join("|") + ")\\b", "i")
const VERBORGEN_FELD = new RegExp("\\b(" + NUR_VERWALTUNG.join("|") + ")\\b", "i")

/**
 * Nennt ein Filter oder eine Sortierung ein Feld nur für die Verwaltung? In ausbildungen_termine jede Nennung,
 * in allen Sammlungen ein Pfad, der darauf endet (termin_id.lernkonzept, @collection.ausbildungen_termine.dateien,
 * ausbildungen_termine_via_….notizen). Sonst ließe sich der Inhalt über Filter Zeichen für Zeichen erraten.
 */
function nenntVerborgenesFeld(sammlung, text) {
  if (typeof text !== "string" || !text) return false
  if (VERBORGEN_PFAD.test(text)) return true
  return sammlung === "ausbildungen_termine" && VERBORGEN_FELD.test(text)
}

/**
 * filter und sort einer Liste aus requestInfo().query (0.23.4 und 0.40.5: Text je Parameter). Mit
 * e.request.url.query().get ging auf 0.23.4 ein Filter über lernkonzept durch (Probe vom 04.12.2026).
 */
function listParameter(e) {
  let q = null
  try { q = e.requestInfo().query } catch (err) { q = null }
  const wert = (k) => {
    const v = q ? q[k] : undefined
    if (Array.isArray(v)) return v.map(String).join(" ")
    return v === undefined || v === null ? "" : String(v)
  }
  return { filter: wert("filter"), sort: wert("sort") }
}

/**
 * Text eines Realtime-Themas, wie PocketBase ihn liest: Prozent-Zeichen Byte für Byte entschlüsselt (Go nimmt auch
 * ungültiges UTF-8, decodeURIComponent wirft dann) und \uXXXX aufgelöst. Sonst stand „einsatz\u005fid“ statt
 * „einsatz_id“ im geprüften Text, und der Filter ging durch (nachgestellt am 25.12.2026).
 */
function themaText(thema) {
  const t = String(thema || "")
  let x = t
  try { x = decodeURIComponent(t) } catch (err) {
    x = t.replace(/%([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
  }
  return x.replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
}

/**
 * Sammlung eines Realtime-Themas („ausbildungen_termine/*?options=…“) und der Text, in dem Filter stehen können.
 * PocketBase nimmt statt des Namens auch die Kennung der Sammlung; nameVon(kennung) löst sie auf (im Hook).
 */
function realtimeThema(thema, nameVon) {
  let sammlung = String(thema || "").split(/[/?]/)[0]
  if (typeof nameVon === "function") sammlung = nameVon(sammlung) || sammlung
  return { sammlung: sammlung, text: themaText(thema) }
}

module.exports = {
  FASSUNG, TOKEN_MUSTER, SCHLUESSEL_MUSTER, SCHLUESSEL_LAENGE, HASH_FELD, NAME_MIN, NAME_MAX, BESCHREIBUNG_MAX, DAUER_MS, NACHLAUF_MS,
  GRENZEN, TEXTE, SELBST_PREFIX, SELBST_MS,
  meldung, tokenGueltig, schluesselGueltig, statusGueltig, nameBereinigen, zeitMs, isoZeit, endeMs, terminZustand,
  terminAusgabe, antwortAusgabe, pbZeit,
  terminZumToken, antwortZumSchluessel, routeLesen, routeAntworten, routeFassung, selbstMerken,
  statusAmWert, statusGesendet, statusAmSetzen, superuserSetztStatusAm, tokenBelegt, tokenPruefen,
  NUR_VERWALTUNG, verwaltetWieRegel, kontoAusAuth, verborgenFuer, nenntVerborgenesFeld, listParameter, themaText, realtimeThema,
}
