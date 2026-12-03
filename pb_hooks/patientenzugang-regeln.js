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

module.exports = {
  CODE_MUSTER, GUELTIG_MS, MAX_FEHL, GRENZEN,
  codeGueltig, payloadLesen, gebNorm, gebGleich, hatGeb, gueltigBis, kandidaten, entscheiden, treffer, uebrig, pbZeit,
}
