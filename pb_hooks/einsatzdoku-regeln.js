// Einsatzdokumentation: reine Rechnung des Servers (CommonJS wie einladung-regeln.js), Zwilling von
// src/lib/einsatzdoku/*.ts. Der Hook pb_hooks/einsatzdoku.pb.js (mit einsatzdoku-server.js) lädt die Datei im Handler
// mit require(`${__hooks}/einsatzdoku-regeln.js`).
//
// Gleich gehalten mit der App von src/lib/__tests__/einsatzdokuGleichlauf.test.ts: dieselben Fälle durch beide,
// Grenzen, Längen und Listen aus beiden Dateien. Wer hier etwas ändert, ändert es dort mit.
//
// Regeln für diese Datei (JSVM von PocketBase 0.23.4 bis 0.40.5):
// - Kein Spread (...), keine Vorgabewerte in Parametern, kein ?. und kein ??, kein Map/Set, kein Intl.
// - Muster ohne \s (außer zeitMs, das nur Datumsfelder liest), ohne \p{…}, ohne /u, ohne Lookbehind.
// - Eingaben sind einfache Objekte: der Hook gibt den Body der Anfrage und die Datensätze als JSON-Kopie herein
//   (JSON.parse(JSON.stringify(…)) bzw. Felder einzeln), nie Records von PocketBase.
// - Fehlertexte nennen nie einen Wert (keine Namen, keine Adressen); Antworten mit grund und deutschem Text.
//
// Owner, 05.12.2026: Bericht (volle Adresse, Lage, Maßnahmen) nur, wer Einsätze verwaltet (Leitung, Recht einsaetze
// auch befristet, Supervisor). Eintragen mit dem Grundrecht dashboard. „Fahrzeuge verwalten“ als eigenes Recht
// (Leitung immer). Führungskräfte dürfen ihre eigene Einsatzzeit bestätigen, der Eintrag trägt dann sichtbar
// „selbst bestätigt“ (selbst_bestaetigt und im Verlauf). Selbst eintragen bis 30 Tage nach dem Einsatz, ein Eintrag
// höchstens 24 Stunden. Kilometer rückwärts nur mit Begründung (dann km_pruefen). Pumpenlaufzeit nur bei Fahrzeugen
// mit Haken. Ein Mangel sperrt nichts. Keine Alarmierung.
//
// Owner, 10.12.2026 (Paket 2): Die Organisation legt fest, wer die Anwesenheit einträgt (jede Person selbst oder der
// Führer eines Fahrzeugs die Besatzung, dann sofort bestätigt); Standortprüfung beim eigenen Eintrag (Geofence, nur
// „im Bereich“ und der Name des Standorts werden gespeichert, nie die Position); je Einsatz und Fahrzeug genau eine
// automatische Einsatzfahrt als Entwurf, die sich herausnehmen lässt, solange sie niemand ausgefüllt hat; Eingang
// aus Alamos FE2 (Nummer, Stichwort, eigene Einsatzmittel, Datum, Zeit; nie eine Adresse über GET) und Probealarm
// des Supervisors auf demselben Weg (Herkunft „probe“, zählt in keiner Statistik). Responda alarmiert nie.

/** Fassung dieser Rechnung (der Hook meldet sie in GET /api/responda/einsatzdoku/stand) */
const FASSUNG = 2

const GRENZEN = {
  NACHTRAG_TAGE: 30,
  MAX_DAUER_H: 24,
  VORLAUF_H: 6,
  ZUKUNFT_MIN: 10,
  FAHRT_MAX_H: 72,
  FAHRT_NACHTRAG_TAGE: 30,
  MAX_KM_FAHRT: 2000,
  KORREKTUR_FENSTER_H: 24,
  KM_MAX: 9999999,
  ATEMSCHUTZ_MAX_MIN: 600,
  PUMPE_MAX_MIN: 1440,
  TANK_MAX_L: 1000,
  ADBLUE_MAX_L: 200,
  VERLAUF_MAX: 50,
  REIHENFOLGE_MAX: 999,
  GEO_RADIUS_MIN: 50,
  GEO_RADIUS_MAX: 5000,
  GEO_RADIUS_VORGABE: 300,
  GEO_STANDORTE_MAX: 10,
  GEO_GENAUIGKEIT_MAX: 100,
  ALARM_FAHRZEUGE_MAX: 30,
  ALARM_GLEICH_TAGE: 60,
  ALARM_ALT_TAGE: 30,
  ALARM_BREMSE_MIN: 10,
  ALARM_BREMSE_SCHLUESSEL: 300,
  ALARM_BREMSE_ABSENDER: 30,
  ALARM_BREMSE_FALSCH: 30,
  MERKER_MAX: 100,
}

const LAENGEN = {
  NUMMER: 60,
  STICHWORT: 60,
  BEMERKUNG: 300,
  PRUEF_GRUND: 300,
  PERSON_NAME: 200,
  ZWECK: 120,
  FAHRT_BEMERKUNG: 500,
  KM_HINWEIS: 200,
  KORREKTUR_GRUND: 200,
  FAHRZEUG_NAME: 40,
  FUNKRUFNAME: 60,
  KENNZEICHEN: 15,
  STANDORT: 120,
  FAHRZEUG_BEMERKUNG: 300,
  MANGEL_MIN: 3,
  MANGEL_MAX: 1000,
  MANGEL_NOTIZ: 1000,
  STRASSE: 120,
  HAUSNUMMER: 15,
  PLZ: 10,
  ORT: 80,
  ORTSTEIL: 80,
  OBJEKT: 120,
  ORT_ZUSATZ: 200,
  ADRESSE_ALT: 500,
  LAGE: 4000,
  MASSNAHMEN: 4000,
  GEO_NAME: 60,
  ALARM_STICHWORT: 200,
  ALARM_FAHRZEUG: 60,
  SCHLUESSEL: 32,
}

/** Funktionen mit ihrer Ebene für die Stärke (V/Z/U/M) */
const FUNKTIONEN = [
  { id: "verbandsfuehrer", ebene: "V" },
  { id: "zugfuehrer", ebene: "Z" },
  { id: "gruppenfuehrer", ebene: "U" },
  { id: "staffelfuehrer", ebene: "U" },
  { id: "fahrzeugfuehrer", ebene: "U" },
  { id: "teamfuehrer", ebene: "U" },
  { id: "truppfuehrer", ebene: "M" },
  { id: "truppmann", ebene: "M" },
  { id: "maschinist", ebene: "M" },
  { id: "melder", ebene: "M" },
  { id: "notfallsanitaeter", ebene: "M" },
  { id: "rettungssanitaeter", ebene: "M" },
  { id: "rettungsassistent", ebene: "M" },
  { id: "sanitaeter", ebene: "M" },
  { id: "fahrer", ebene: "M" },
  { id: "sonstiges", ebene: "M" },
]
const FUNKTION_IDS = FUNKTIONEN.map(function (f) { return f.id })
const OHNE_FAHRZEUG = ["geraetehaus", "nachgerueckt", "einsatzleitung", "sonstiges"]
const ANWESENHEIT_STATUS = ["offen", "bestaetigt", "korrigiert", "abgelehnt"]
const QUELLEN = ["selbst", "fuehrung", "protokoll", "gruppenfuehrer"]
const HERKUNFT = ["hand", "alarmtext", "doku", "alamos", "fe2", "probe"]
/** Wer die Anwesenheit einträgt (Einstellung der Organisation) */
const MODI = ["selbst", "gruppenfuehrer"]
/** Woher ein Fahrzeug am Einsatz kommt (einsaetze.einsatz_fahrzeuge) */
const FAHRZEUG_QUELLEN = ["alarm", "anwesenheit", "hand"]
/** Parameter des FE2-Eingangs mit den Platzhaltern von Alamos FE2 (Plugin „URL öffnen“) */
const FE2_PARAMETER = [
  ["nummer", "&EXTERNE_ID&"],
  ["stichwort", "&STICHW&"],
  ["fahrzeuge", "&EINSATZMITTEL_EIGENE&"],
  ["datum", "&D&"],
  ["zeit", "&U&"],
]
const FAHRT_ARTEN = ["einsatz", "uebung", "werkstatt", "bewegung", "dienst", "sonstiges", "zaehlerstand"]
const FAHRZEUG_ARTEN = ["kdow", "elw", "mtw", "hlf", "lf", "tsf", "tlf", "dlk", "rw", "gw", "wlf", "rtw", "ktw", "nef", "anhaenger", "boot", "sonstiges"]
const MANGEL_SCHWERE = ["gering", "eingeschraenkt", "nicht_einsatzbereit"]
const MANGEL_STATUS = ["offen", "in_arbeit", "behoben", "kein_mangel"]

const KENNUNG = /^[a-z0-9]{15}$/
const ROUTE_TAGE = { VORGABE: 30, MIN: 1, MAX: 90 }
const ROUTE_MAX = 200
const ALARMTEXT_MAX = 20000

const MINUTE = 60000
const STUNDE = 3600000
const TAG = 86400000

function nein(grund, fehler) { return { ok: false, grund: grund, fehler: fehler } }
function istFehler(p) { return !!p && p.ok === false }
function enthaelt(liste, x) { return liste.indexOf(x) >= 0 }
function objektOderLeer(x) { return x && typeof x === "object" ? x : {} }
function vergleich(a, b) { return a < b ? -1 : a > b ? 1 : 0 }
function zwei(n) { return (n < 10 ? "0" : "") + n }
function vier(n) { const s = String(n); return s.length >= 4 ? s : ("0000" + s).slice(-4) }

// ── Text (Zwilling von text.ts) ─────────────────────────────────────────────────────────────────

const LEERRAUM = /[ \t\n\r\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g

function txt(x) {
  if (typeof x === "string") return x
  if (typeof x === "number") return isFinite(x) ? String(x) : ""
  if (typeof x === "boolean") return String(x)
  return ""
}
function einzeilig(x) { return txt(x).replace(LEERRAUM, " ").trim() }
function mehrzeilig(x) { return txt(x).replace(/\r\n?/g, "\n").trim() }
function zahl(x) {
  if (typeof x === "number") return x
  if (x === null || x === undefined || x === false) return 0
  if (x === true) return NaN
  const s = txt(x).replace(LEERRAUM, "")
  if (s === "") return 0
  if (!/^[+-]?[0-9]+([.,][0-9]+)?$/.test(s)) return NaN
  return Number(s.replace(",", "."))
}
function wahr(x) { return x === true || x === "true" }
function namensSchluessel(x) {
  return txt(x).toLowerCase().replace(/[ \t\n\r\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF\-–—_/.]+/g, "")
}
function nummerSauber(roh) { return einzeilig(roh).slice(0, LAENGEN.NUMMER).trim() }
function kennzeichenSauber(roh) { return txt(roh).toUpperCase().replace(/[^A-Z0-9ÄÖÜ\- ]+/g, " ").replace(/ +/g, " ").trim() }
function kennungOk(x, leerErlaubt) {
  const s = txt(x)
  return (leerErlaubt === true && s === "") || KENNUNG.test(s)
}
function hat(o, feld) {
  return !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, feld) && o[feld] !== undefined
}
function tausender(n) {
  const neg = n < 0
  let s = String(Math.floor(Math.abs(n)))
  let aus = ""
  while (s.length > 3) {
    aus = "." + s.slice(-3) + aus
    s = s.slice(0, -3)
  }
  return (neg ? "-" : "") + s + aus
}

// ── Zeit (Zwilling von zeit.ts und src/lib/ausbildungen/zeit.ts; Europe/Berlin von Hand) ───────

const ZEIT_MUSTER = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*([Zz]|[+-]\d{2}(?::?\d{2})?)?$/

function istSchaltjahr(j) { return (j % 4 === 0 && j % 100 !== 0) || j % 400 === 0 }
function tageImMonat(jahr, monat) {
  if (monat === 2) return istSchaltjahr(jahr) ? 29 : 28
  return [4, 6, 9, 11].indexOf(monat) >= 0 ? 30 : 31
}

/** Millisekunden aus einem PocketBase-Datum („2026-01-15 13:00:00.000Z“), ISO, mit oder ohne Zone (dann UTC). */
function zeitMs(wert) {
  if (wert instanceof Date) {
    const t0 = wert.getTime()
    return isFinite(t0) ? t0 : null
  }
  if (typeof wert !== "string") return null
  const m = ZEIT_MUSTER.exec(wert.trim())
  if (!m) return null
  const jahr = Number(m[1]), monat = Number(m[2]), tag = Number(m[3])
  const std = Number(m[4] || 0), min = Number(m[5] || 0), sek = Number(m[6] || 0)
  const ms = Number(((m[7] || "") + "000").slice(0, 3))
  if (monat < 1 || monat > 12 || tag < 1 || tag > tageImMonat(jahr, monat)) return null
  if (std > 23 || min > 59 || sek > 59) return null
  const d = new Date(0)
  d.setUTCFullYear(jahr, monat - 1, tag)
  d.setUTCHours(std, min, sek, ms)
  let t = d.getTime()
  const zone = m[8]
  if (zone && zone !== "Z" && zone !== "z") {
    const vz = zone.charAt(0) === "-" ? -1 : 1
    const ziffern = zone.slice(1).replace(":", "")
    const zh = Number(ziffern.slice(0, 2)), zm = ziffern.length > 2 ? Number(ziffern.slice(2, 4)) : 0
    if (zh > 23 || zm > 59) return null
    t -= vz * (zh * 60 + zm) * 60000
  }
  return isFinite(t) ? t : null
}

/** Millisekunden als PocketBase-Datum „2026-12-05 14:03:00.000Z“ */
function pbZeit(ms) { return new Date(ms).toISOString().replace("T", " ") }

function letzterSonntag(jahr, monat) {
  const ende = new Date(Date.UTC(jahr, monat + 1, 0))
  return Date.UTC(jahr, monat, ende.getUTCDate() - ende.getUTCDay(), 1)
}
function berlinOffsetMinuten(ms) {
  const jahr = new Date(ms).getUTCFullYear()
  return ms >= letzterSonntag(jahr, 2) && ms < letzterSonntag(jahr, 9) ? 120 : 60
}
function berlinTeile(ms) {
  const d = new Date(ms + berlinOffsetMinuten(ms) * 60000)
  const jahr = d.getUTCFullYear()
  const monat = d.getUTCMonth() + 1
  const tagImMonat = d.getUTCDate()
  const stunde = d.getUTCHours()
  const minute = d.getUTCMinutes()
  const wt = d.getUTCDay()
  return {
    tag: jahr + "-" + zwei(monat) + "-" + zwei(tagImMonat),
    jahr: jahr, monat: monat, tagImMonat: tagImMonat, stunde: stunde, minute: minute,
    wochentag: wt === 0 ? 7 : wt,
    minutenImTag: stunde * 60 + minute,
  }
}
function berlinZuUtc(tag, minuten) {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(String(tag))
  if (!m) return NaN
  const wand = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + Math.floor(Number(minuten) || 0) * 60000
  const sommer = wand - 120 * 60000
  if (berlinOffsetMinuten(sommer) === 120) return sommer
  const winter = wand - 60 * 60000
  if (berlinOffsetMinuten(winter) === 60) return winter
  return letzterSonntag(new Date(winter).getUTCFullYear(), 2)
}
function tagesbeginnBerlin(ms) { return berlinZuUtc(berlinTeile(ms).tag, 0) }

/** Beginn eines Einsatzes: Alarmzeit, sonst Datum; nur ein Tag bekannt (12:00 UTC oder „JJJJ-MM-TT“) → Tagesbeginn; 12:00:00.001 UTC genau. */
function einsatzBeginn(e) {
  const o = objektOderLeer(e)
  const a = zeitMs(o.alarm_am)
  if (a !== null) return { ms: a, nurTag: false }
  const roh = typeof o.datum === "string" ? o.datum.trim() : ""
  const d = zeitMs(roh)
  if (d === null) return { ms: null, nurTag: false }
  const x = new Date(d)
  const mittag = x.getUTCHours() === 12 && x.getUTCMinutes() === 0 && x.getUTCSeconds() === 0
  const nurTag = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(roh) || (mittag && x.getUTCMilliseconds() === 0)
  // 12:00:00.001 UTC: ein genauer Zeitpunkt um 12:00 UTC in einer Kopie (genauText)
  if (mittag && x.getUTCMilliseconds() === 1) return { ms: d - 1, nurTag: false }
  if (!nurTag) return { ms: d, nurTag: false }
  const tag = vier(x.getUTCFullYear()) + "-" + zwei(x.getUTCMonth() + 1) + "-" + zwei(x.getUTCDate())
  return { ms: berlinZuUtc(tag, 0), nurTag: true }
}

// ── Rechte (Zwilling von rechte.ts; genau wie die API-Regeln) ──────────────────────────────────

function jsonObjekt(x) {
  let v = x
  if (typeof v === "string") {
    try { v = JSON.parse(v) } catch (err) { return {} }
  }
  return v && typeof v === "object" && !Array.isArray(v) ? v : {}
}

/** Befristung gültig: Text im PocketBase-Format (mit Leerzeichen) und noch nicht abgelaufen. */
function befristetGueltig(eintrag, jetzt) {
  const bis = jsonObjekt(eintrag).until
  if (typeof bis !== "string" || bis.indexOf(" ") < 0) return false
  const t = zeitMs(bis)
  return t !== null && t > jetzt
}

/**
 * Rechte einer Anmeldung (einfaches Objekt mit id, role, supervisor, disabled, expires_at, permissions,
 * temp_permissions): aktiv, zugang (dashboard), fuehrung (Einsätze verwalten), fahrzeugeVerwalten, bericht, supervisor,
 * leitung (role admin; mit dem Supervisor die Einstellungen der Organisation, Owner 10.12.2026).
 */
function rechteAus(auth, jetzt) {
  const keine = { aktiv: false, zugang: false, fuehrung: false, fahrzeugeVerwalten: false, bericht: false, supervisor: false, leitung: false }
  const u = objektOderLeer(auth)
  if (typeof u.id !== "string" || !u.id) return keine
  const ablauf = typeof u.expires_at === "string" ? u.expires_at.trim() : ""
  const ablaufMs = ablauf ? zeitMs(ablauf) : null
  const aktiv = u.disabled !== true && (ablauf === "" || (ablaufMs !== null && ablaufMs > jetzt)) && u.role !== "teilnehmer"
  if (!aktiv) return keine
  const perms = jsonObjekt(u.permissions)
  const temp = jsonObjekt(u.temp_permissions)
  const supervisor = u.supervisor === true
  const leitung = u.role === "admin"
  const recht = function (r) { return perms[r] === true || befristetGueltig(temp[r], jetzt) }
  const fuehrung = supervisor || leitung || recht("einsaetze")
  return {
    aktiv: aktiv,
    zugang: supervisor || recht("dashboard"),
    fuehrung: fuehrung,
    fahrzeugeVerwalten: supervisor || leitung || recht("fahrzeuge_verwalten"),
    bericht: fuehrung,
    supervisor: supervisor,
    leitung: leitung,
  }
}

// ── Stichwort (Zwilling von stichwortKurz in alarmtext.ts) ──────────────────────────────────────

function schlagwortLesen(s) {
  const teile = s.split("#").map(einzeilig).filter(Boolean)
  if (teile.length > 1 && /^[A-Za-z]{1,4}[0-9]{1,6}$/.test(teile[0])) teile.shift()
  return teile.join(" · ")
}

/** Höchstens so viele Wörter hat ein Stichwort; mehr ist eher ein ganzer Alarmtext (Alamos) als ein Stichwort. */
const STICHWORT_WOERTER = 12

/**
 * Sieht der Text nach Adresse, Person oder ganzem Alarmtext aus? Im Zweifel ja: lieber kein Stichwort als eine
 * Adresse oder ein Name in der Liste der Einsatzkräfte (Durchsicht 10.12.2026: „Hauptstr 12“, „bei Mustermann“,
 * „Fam. Mustermann“, „Patientin Erika …, 84 J“ gingen durch).
 */
function wirktPersoenlich(s) {
  const o = txt(s).replace(LEERRAUM, " ")
  const l = o.toLowerCase()
  if (/[0-9]{6}/.test(l)) return true
  if (/(^|[^0-9])[0-9]{5}([^0-9]|$)/.test(l)) return true
  if (/[0-9][.,][0-9]{4}/.test(l)) return true
  if (/(stra(ss|ß)e|str|gasse|weg|allee|chaussee)([^a-zäöüß]|$)/.test(l)) return true
  if (/(platz|ring|damm|ufer|markt|steig|stieg|pfad|berg|hof|park|feld|graben|garten|tor|brücke|bruecke|siedlung|anger|winkel|zeile|kamp|wall|kai) ?[0-9]{1,4} ?[a-z]?([^0-9a-zäöüß]|$)/.test(l)) return true
  // Ein Wort mit Großbuchstaben am Anfang und einer Hausnummer dahinter („Hauptstr 12“, „Lindenhof 4a“);
  // Kürzel in Großbuchstaben („THL 1“, „B 3“, „RD 2“) bleiben
  if (/(^|[^A-Za-zÄÖÜäöüß0-9])[A-ZÄÖÜ][a-zäöüß]{2,}\.? ?[0-9]{1,4} ?[A-Za-z]?([^0-9A-Za-zÄÖÜäöüß]|$)/.test(o)) return true
  // Name nach „Patient“, „Fam.“, „Herr“, „Frau“, „bei“ (das nächste Wort mit Großbuchstaben, auch ohne Doppelpunkt)
  if (/(^|[^A-Za-zÄÖÜäöüß])([Pp]atient|[Pp]atientin|[Pp]at|[Ff]am|[Ff]amilie|[Hh]err|[Ff]rau|[Hh]r|[Ff]r|[Bb]ei)\.? ?[A-ZÄÖÜ][a-zäöüß]/.test(o)) return true
  // Alter („84 J“, „84 Jahre“, „84-jährig“)
  if (/(^|[^0-9])[0-9]{1,3} ?-?(j|jahre|jahren|jährig|jaehrig|jhr|jr)\.?([^a-zäöüß]|$)/.test(l)) return true
  if (/(^|[^a-zäöüß])(ort|adresse|einsatzort|objekt|patient|patientin|pat|mitteiler|anrufer|melder|name|tel|telefon|bemerkung|hinweis|info|plz|hausnummer|hnr|geb|geburtsdatum|strasse|straße|lage|einsatznummer|enr) ?\.? ?:/.test(l)) return true
  if (/@|https?:|www\./.test(l)) return true
  const woerter = l.split(" ").filter(function (w) { return /[a-zäöüß0-9]/.test(w) })
  return woerter.length > STICHWORT_WOERTER
}

function kuerzen(s, max) {
  let k = s
  if (k.length > max) {
    const teil = k.slice(0, max + 1)
    const i = teil.lastIndexOf(" ")
    k = i > 0 ? teil.slice(0, i) : k.slice(0, max)
  }
  return k.replace(/[ ,;:\-–—·|/]+$/, "").trim()
}

/** Stichwort zum Zeigen: eine Zeile, höchstens 60 Zeichen, Schlagwort lesbar; wirkt es persönlich: leer. */
function stichwortKurz(roh) {
  let s = txt(roh).slice(0, ALARMTEXT_MAX)
  const zeile = s.replace(LEERRAUM, " ").trim()
  if (zeile.charAt(0) === "#") s = schlagwortLesen(zeile)
  s = s.replace(LEERRAUM, " ").trim()
  if (!s || wirktPersoenlich(s)) return ""
  return kuerzen(s, LAENGEN.STICHWORT)
}

// ── Einsatz (Zwilling von einsatz.ts) ──────────────────────────────────────────────────────────

/**
 * Ein genauer Zeitpunkt, der zufällig auf 12:00:00.000 UTC fällt (Alarm um 13:00 deutscher Winterzeit), bekäme in der
 * Kopie die Bedeutung „nur der Tag bekannt“ (so schreibt die Dokumentation ein Datum ohne Uhrzeit). Er bekommt eine
 * Millisekunde dazu und bleibt so ein genauer Zeitpunkt (Durchsicht 10.12.2026).
 */
function genauText(ms) {
  const x = new Date(ms)
  const mittag = x.getUTCHours() === 12 && x.getUTCMinutes() === 0 && x.getUTCSeconds() === 0 && x.getUTCMilliseconds() === 0
  return pbZeit(mittag ? ms + 1 : ms)
}

function beginnText(einsatz) {
  const o = objektOderLeer(einsatz)
  const a = zeitMs(o.alarm_am)
  if (a !== null) return genauText(a)
  const roh = txt(o.datum).trim()
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(roh)) return zeitMs(roh) === null ? "" : roh + " 12:00:00.000Z"
  const b = einsatzBeginn(o)
  if (b.ms === null) return ""
  if (b.nurTag) return pbZeit(zeitMs(roh))
  return genauText(b.ms)
}

/**
 * Was eine Einsatzkraft vom Einsatz sieht (Route): Kennung, Nummer, Stichwort gesäubert, Beginn, Ende, Status, ob es
 * ein Probealarm ist, und die zugeordneten Fahrzeuge (Kennung, Name, Funkrufname; nicht zugeordnete Texte nicht).
 */
function einsatzKurz(e) {
  const o = objektOderLeer(e)
  const ende = zeitMs(o.ende_am)
  return {
    id: txt(o.id),
    nummer: nummerSauber(o.unit),
    stichwort: stichwortKurz(o.keyword),
    beginn: beginnText(o),
    ende: ende === null ? "" : pbZeit(ende),
    status: txt(o.status),
    probe: istProbe(o),
    fahrzeuge: einsatzFahrzeugeKurz(o.einsatz_fahrzeuge),
  }
}

/** Ein Probealarm (Herkunft „probe“, nur der Server setzt sie): überall markiert, zählt in keiner Statistik. */
function istProbe(e) { return txt(objektOderLeer(e).herkunft) === "probe" }

/** Liste aus JSON (Text oder Liste); kein Array: null. */
function listeRoh(x) {
  let v = x
  if (typeof v === "string") {
    if (!v.trim()) return []
    try { v = JSON.parse(v) } catch (err) { return null }
  }
  if (v === null || v === undefined) return []
  return Array.isArray(v) ? v : null
}

/**
 * Fahrzeuge am Einsatz (einsaetze.einsatz_fahrzeuge) lesen: zugeordnete als { id, name, funkrufname, quelle },
 * nicht zugeordnete aus dem Alarm als { id: "", text, quelle }; jede Kennung und jeder Text einmal, höchstens 30.
 */
function einsatzFahrzeugeLesen(x) {
  const roh = listeRoh(x) || []
  const aus = []
  const ids = {}
  const texte = {}
  for (let i = 0; i < roh.length && aus.length < GRENZEN.ALARM_FAHRZEUGE_MAX; i++) {
    const f = roh[i]
    if (!f || typeof f !== "object" || Array.isArray(f)) continue
    const quelle = enthaelt(FAHRZEUG_QUELLEN, txt(f.quelle)) ? txt(f.quelle) : "hand"
    const id = einzeilig(f.id)
    if (id) {
      if (!KENNUNG.test(id) || ids[id]) continue
      ids[id] = true
      aus.push({ id: id, name: einzeilig(f.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), funkrufname: einzeilig(f.funkrufname).slice(0, LAENGEN.FUNKRUFNAME).trim(), quelle: quelle })
    } else {
      const t = einzeilig(f.text).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
      const k = fahrzeugSchluessel(t)
      if (!t || !k || texte[k]) continue
      texte[k] = true
      aus.push({ id: "", text: t, quelle: quelle })
    }
  }
  return aus
}

/** Die zugeordneten Fahrzeuge eines Einsatzes für Einsatzkräfte: Kennung, Name, Funkrufname. */
function einsatzFahrzeugeKurz(x) {
  return einsatzFahrzeugeLesen(x).filter(function (f) { return !!f.id }).map(function (f) { return { id: f.id, name: f.name, funkrufname: f.funkrufname } })
}

/** Merker der herausgenommenen automatischen Fahrten eines Einsatzes (Kennungen der Fahrzeuge), je einmal, höchstens 100. */
function merkerLesen(x) {
  const roh = listeRoh(x) || []
  const aus = []
  for (let i = 0; i < roh.length && aus.length < GRENZEN.MERKER_MAX; i++) {
    const id = txt(roh[i])
    if (KENNUNG.test(id) && !enthaelt(aus, id)) aus.push(id)
  }
  return aus
}

/**
 * Anlegen oder Ändern eines Einsatzes durch die Führung (nicht der Superuser): Was nur der Server setzt, bleibt.
 * - herkunft: neu nur „hand“ oder „alarmtext“ (leer: „hand“); geändert nur zwischen diesen beiden. „probe“, „fe2“,
 *   „alamos“ und „doku“ setzen die Hooks; ein echter Einsatz wird nie zur Probe (die Löschsperre gilt für Proben nicht).
 * - fahrt_merker: setzt nur der Server.
 * - einsatz_fahrzeuge: Fahrzeuge der Organisation (Name und Funkrufname vom Server), nicht zugeordnete Texte bleiben;
 *   Herkunft eines Eintrags bleibt, neue sind „hand“. Ein archiviertes Fahrzeug bleibt nur, wenn es schon dastand.
 * k = { neu, fahrzeuge (Kennung → { name, funkrufname, archiviert }) }.
 */
function einsatzEingabe(alt, eingabe, k) {
  const e = objektOderLeer(eingabe)
  const a = objektOderLeer(alt)
  const kk = objektOderLeer(k)
  const neu = kk.neu === true
  const frei = ["", "hand", "alarmtext"]
  const herkunftAlt = neu ? "" : txt(a.herkunft)
  let herkunft = hat(e, "herkunft") ? txt(e.herkunft) : herkunftAlt
  if (neu) {
    if (herkunft === "") herkunft = "hand"
    if (herkunft !== "hand" && herkunft !== "alarmtext") return nein("herkunft", "Diese Herkunft setzt nur der Server.")
  } else if (herkunft !== herkunftAlt) {
    if (!enthaelt(frei, herkunftAlt) || herkunft === "" || !enthaelt(frei, herkunft)) return nein("herkunft", "Die Herkunft eines Einsatzes lässt sich nicht ändern.")
  }
  const merker = neu ? [] : merkerLesen(a.fahrt_merker)
  if (hat(e, "fahrt_merker") && JSON.stringify(merkerLesen(e.fahrt_merker)) !== JSON.stringify(merker)) {
    return nein("unveraenderlich", "Diese Angabe setzt nur der Server.")
  }
  const bisher = neu ? [] : einsatzFahrzeugeLesen(a.einsatz_fahrzeuge)
  let liste = bisher
  if (hat(e, "einsatz_fahrzeuge")) {
    const roh = listeRoh(e.einsatz_fahrzeuge)
    if (roh === null) return nein("fahrzeuge", "Die Fahrzeuge sind keine Liste.")
    if (roh.length > GRENZEN.ALARM_FAHRZEUGE_MAX) return nein("fahrzeuge", "Höchstens " + GRENZEN.ALARM_FAHRZEUGE_MAX + " Fahrzeuge je Einsatz.")
    const karte = objektOderLeer(kk.fahrzeuge)
    const aus = []
    for (let i = 0; i < roh.length; i++) {
      const x = objektOderLeer(roh[i])
      const id = einzeilig(x.id)
      if (id) {
        if (!KENNUNG.test(id)) return nein("fahrzeug", "Dieses Fahrzeug gibt es in deiner Organisation nicht.")
        let vorher = null
        for (let j = 0; j < bisher.length; j++) if (bisher[j].id === id) vorher = bisher[j]
        const f = karteHat(karte, id) ? objektOderLeer(karte[id]) : null
        if (f && (!txt(f.archiviert) || vorher)) {
          aus.push({ id: id, name: einzeilig(f.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), funkrufname: einzeilig(f.funkrufname).slice(0, LAENGEN.FUNKRUFNAME).trim(), quelle: vorher ? vorher.quelle : "hand" })
        } else if (vorher) {
          aus.push(vorher)
        } else {
          return nein("fahrzeug", "Dieses Fahrzeug gibt es in deiner Organisation nicht.")
        }
      } else {
        const t = einzeilig(x.text).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
        if (!t) continue
        let q = "hand"
        for (let j = 0; j < bisher.length; j++) if (!bisher[j].id && fahrzeugSchluessel(bisher[j].text) === fahrzeugSchluessel(t)) q = bisher[j].quelle
        aus.push({ id: "", text: t, quelle: q })
      }
    }
    liste = einsatzFahrzeugeLesen(aus)
  }
  return { ok: true, setzen: { herkunft: herkunft, fahrt_merker: merker, einsatz_fahrzeuge: liste } }
}

function routeTage(roh) {
  const s = txt(roh).trim()
  if (!/^[0-9]{1,3}$/.test(s)) return ROUTE_TAGE.VORGABE
  const n = Number(s)
  return n >= ROUTE_TAGE.MIN && n <= ROUTE_TAGE.MAX ? n : ROUTE_TAGE.VORGABE
}
function fensterAb(jetzt, tage) { return pbZeit(jetzt - tage * TAG) }
function imFenster(e, jetzt, tage) {
  const b = einsatzBeginn(e)
  return b.ms !== null && b.ms >= jetzt - tage * TAG && b.ms <= jetzt + TAG
}
function herkunftGueltig(x) { return enthaelt(HERKUNFT, txt(x)) }

/**
 * Nennt ein Filter oder eine Sortierung einen Weg in einen Einsatz oder in einsatz_personen (einsatz_id.adresse,
 * einsatz_personen_via_user_id.…, einsaetze_via_…)? PocketBase 0.23.4 prüft dabei die Regeln der Zielsammlung nicht:
 * Über „einsatz_id.adresse ~ "M%"“ ließ sich die Adresse Zeichen für Zeichen erraten (Durchsicht 10.12.2026). Solche
 * Wege nur für die Führung; die App braucht sie nicht.
 */
function nenntEinsatzPfad(text) {
  return typeof text === "string" && /(einsatz_id *\.|einsaetze_via_|einsatz_personen_via_)/i.test(text)
}

/**
 * Felder einer Fahrt, die zeigen, wer gefahren ist oder eingetragen hat (samt freien Texten). Bei Einsatzfahrten
 * anderer blendet der Hook sie aus für alle ohne Führung oder „Fahrzeuge verwalten“ (Owner 05.12.2026: Einsatzkräfte
 * sehen nicht, wer sonst beim Einsatz war; Durchsicht 10.12.2026).
 */
const FAHRT_PERSON_FELDER = [
  "fahrer_id", "fahrer_name", "eingetragen_von", "eingetragen_von_name", "bestaetigt_von", "bestaetigt_von_name",
  "bemerkung", "km_hinweis", "korrektur_grund",
]

/** Nennt ein Filter oder eine Sortierung eines dieser Felder (sonst ließen sie sich über Filter erraten)? */
function nenntFahrtPerson(text) {
  if (typeof text !== "string" || !text) return false
  const l = text.toLowerCase()
  for (let i = 0; i < FAHRT_PERSON_FELDER.length; i++) {
    const f = FAHRT_PERSON_FELDER[i]
    let ab = l.indexOf(f)
    while (ab >= 0) {
      const vor = ab > 0 ? l.charAt(ab - 1) : ""
      const nach = l.charAt(ab + f.length)
      if (!/[a-z0-9_]/.test(vor) && !/[a-z0-9_]/.test(nach)) return true
      ab = l.indexOf(f, ab + 1)
    }
  }
  return false
}

/**
 * Bleibt bei dieser Fahrt verborgen, wer gefahren ist? Nur bei Einsatzfahrten (Art „einsatz“ oder mit Einsatz) und
 * nur für Konten, die weder selbst gefahren sind noch eingetragen haben und weder Einsätze noch Fahrzeuge verwalten.
 * konto: { id, rechte } oder null (ohne Anmeldung: verborgen); superuser: true → nie.
 */
function fahrtPersonVerborgen(fahrt, konto) {
  const f = objektOderLeer(fahrt)
  if (txt(f.art) !== "einsatz" && !txt(f.einsatz_id)) return false
  if (!konto) return true
  if (konto.superuser === true) return false
  if (txt(konto.id) && (txt(konto.id) === txt(f.fahrer_id) || txt(konto.id) === txt(f.eingetragen_von))) return false
  const r = objektOderLeer(konto.rechte)
  return !(r.fuehrung === true || r.fahrzeugeVerwalten === true)
}

/**
 * Einen Einsatz löschen: gesperrt, solange Einsatzzeiten oder wirksame Fahrten (ohne automatische Entwürfe) daran
 * hängen. Ein Probealarm nicht (Owner 10.12.2026): Er geht samt Einträgen und Fahrten, mit Einträgen aber nur durch
 * Leitung oder Supervisor (darf). setzen.kinder: Einträge und Fahrten des Probealarms mitlöschen.
 */
function einsatzLoeschen(zahlen) {
  const z = objektOderLeer(zahlen)
  const a = Number(z.anwesenheit) || 0
  const f = Number(z.fahrten) || 0
  if (z.probe === true) {
    if (a + f > 0 && z.darf !== true) return nein("probe_recht", "Einen Probealarm mit Einträgen oder Fahrten löschen Leitung oder Supervisor.")
    return { ok: true, setzen: { kinder: true } }
  }
  if (a > 0) return nein("nachweise", "Zu diesem Einsatz gibt es Einsatzzeiten, er bleibt als Nachweis. Offene Einträge vorher entfernen.")
  if (f > 0) return nein("nachweise", "Zu diesem Einsatz gibt es Fahrten im Fahrtenbuch, er bleibt als Nachweis. Die Fahrten vorher per Korrektur einem anderen Einsatz zuordnen oder aufheben.")
  return { ok: true, setzen: {} }
}

// ── Anwesenheit (Zwilling von anwesenheit.ts) ───────────────────────────────────────────────────

const WERTE_FELDER = ["funktion", "atemschutz", "atemschutz_minuten", "fahrzeug_id", "ohne_fahrzeug", "von", "bis", "bemerkung"]

/** Was an einem Eintrag nur der Server setzt; bleibt auch für den Superuser (einsatzdoku-server.js). */
const ANWESENHEIT_SERVER_FELDER = [
  "quelle", "eingetragen_von", "eingetragen_von_name", "einsatz_nummer", "einsatz_stichwort", "einsatz_beginn",
  "angabe", "verlauf", "selbst_bestaetigt", "geprueft_von", "geprueft_von_name", "geprueft_am",
  "einsatz_probe", "geo_im_bereich", "geo_standort",
]

/**
 * Was die Führung bei der Prüfung eines Eintrags festhält (Grund, Verlauf, wer geprüft hat). Außer der Person selbst
 * und der Führung sieht das niemand, auch nicht der Führer, der die Besatzung eingetragen hat (Durchsicht 11.12.2026;
 * Owner 05.12.2026: Einsatzkräfte sehen nicht, was die Führung über andere festhält). Der Hook blendet die Felder aus
 * und lehnt Filter über sie ab.
 */
const ANWESENHEIT_PRUEF_FELDER = ["pruef_grund", "verlauf", "geprueft_von", "geprueft_von_name"]

/** Nennt ein Filter oder eine Sortierung eines der Prüffelder (ANWESENHEIT_PRUEF_FELDER)? */
function nenntAnwesenheitPruefung(text) {
  if (typeof text !== "string" || !text) return false
  const l = text.toLowerCase()
  for (let i = 0; i < ANWESENHEIT_PRUEF_FELDER.length; i++) {
    const f = ANWESENHEIT_PRUEF_FELDER[i]
    let ab = l.indexOf(f)
    while (ab >= 0) {
      const vor = ab > 0 ? l.charAt(ab - 1) : ""
      const nach = l.charAt(ab + f.length)
      if (!/[a-z0-9_]/.test(vor) && !/[a-z0-9_]/.test(nach)) return true
      ab = l.indexOf(f, ab + 1)
    }
  }
  return false
}

/** Bleiben die Prüffelder dieses Eintrags verborgen? Nicht für die Person selbst, die Führung und den Superuser. */
function anwesenheitPruefungVerborgen(eintrag, konto) {
  const e = objektOderLeer(eintrag)
  if (!konto) return true
  if (konto.superuser === true) return false
  if (txt(konto.id) && txt(konto.id) === txt(e.user_id)) return false
  return objektOderLeer(konto.rechte).fuehrung !== true
}

/** Funktion der Führungsebene (Verbands-, Zug-, Gruppen-, Staffel-, Fahrzeug-, Teamführer): führt ein Fahrzeug. */
function fuehrungsFunktion(funktion) {
  const f = txt(funktion)
  for (let i = 0; i < FUNKTIONEN.length; i++) if (FUNKTIONEN[i].id === f) return FUNKTIONEN[i].ebene !== "M"
  return false
}

/** Modus „gruppenfuehrer“: Die Besatzung eines Fahrzeugs trägt dessen Führer ein (Owner 10.12.2026). */
const TEXT_MODUS_GF = "In deiner Organisation trägt der Führer eines Fahrzeugs die Besatzung ein. Selbst eintragen kannst du dich als Führer eines Fahrzeugs oder ohne Fahrzeug."

function anwesenheitWerte(x) {
  const o = objektOderLeer(x)
  const atemschutz = wahr(o.atemschutz)
  const fid = txt(o.fahrzeug_id)
  const v = zeitMs(o.von)
  const b = zeitMs(o.bis)
  const m = zahl(o.atemschutz_minuten)
  return {
    funktion: txt(o.funktion),
    atemschutz: atemschutz,
    atemschutz_minuten: atemschutz && isFinite(m) ? m : 0,
    fahrzeug_id: fid,
    ohne_fahrzeug: fid ? "" : txt(o.ohne_fahrzeug),
    von: v === null ? "" : pbZeit(v),
    bis: b === null ? "" : pbZeit(b),
  }
}

function werteGleich(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false
  const x = anwesenheitWerte(a)
  const y = anwesenheitWerte(b)
  return x.funktion === y.funktion && x.atemschutz === y.atemschutz && x.atemschutz_minuten === y.atemschutz_minuten &&
    x.fahrzeug_id === y.fahrzeug_id && x.ohne_fahrzeug === y.ohne_fahrzeug && x.von === y.von && x.bis === y.bis
}

/** Überschneidet sich der Eintrag mit einem anderen, nicht abgelehnten derselben Person im selben Einsatz? */
function ueberschneidet(neu, andere) {
  const n = objektOderLeer(neu)
  const v = zeitMs(n.von)
  const b = zeitMs(n.bis)
  if (v === null || b === null) return false
  const id = txt(n.id)
  const einsatz = txt(n.einsatz_id)
  const liste = andere || []
  for (let i = 0; i < liste.length; i++) {
    const a = liste[i]
    if (!a || typeof a !== "object") continue
    if (id && txt(a.id) === id) continue
    if (txt(a.user_id) !== txt(n.user_id)) continue
    if (einsatz && txt(a.einsatz_id) !== einsatz) continue
    if (txt(a.status) === "abgelehnt") continue
    const av = zeitMs(a.von)
    const ab = zeitMs(a.bis)
    if (av === null || ab === null) continue
    if (av < b && v < ab) return true
  }
  return false
}

/**
 * Einen Eintrag prüfen (Person, Funktion, Atemschutz, Fahrzeug, Zeiten, 30 Tage ohne Führung, Bemerkung, Überschneidung).
 * wer.fuerAndere: der Führer eines Fahrzeugs trägt die Besatzung ein (andere Personen, aber mit den Grenzen ohne Führung).
 */
function pruefeEintrag(eingabe, einsatz, jetzt, wer, andere) {
  const e = objektOderLeer(eingabe)
  const u = einzeilig(e.user_id) || txt(wer.id)
  if (!KENNUNG.test(u)) return nein("person", "Bitte eine Person wählen.")
  const selbst = u === wer.id
  if (!wer.fuehrung && !selbst && wer.fuerAndere !== true) return nein("nur_selbst", "Du kannst nur dich selbst eintragen.")
  const funktion = txt(e.funktion)
  if (!enthaelt(FUNKTION_IDS, funktion)) return nein("funktion", "Bitte die Funktion wählen.")
  const atemschutz = wahr(e.atemschutz)
  let minuten = 0
  if (atemschutz) {
    minuten = zahl(e.atemschutz_minuten)
    if (!Number.isInteger(minuten) || minuten < 0 || minuten > GRENZEN.ATEMSCHUTZ_MAX_MIN) {
      return nein("atemschutz_minuten", "Bitte die Minuten unter Atemschutz als ganze Zahl von 0 bis " + GRENZEN.ATEMSCHUTZ_MAX_MIN + " eingeben.")
    }
  }
  const fid = einzeilig(e.fahrzeug_id)
  if (fid && !KENNUNG.test(fid)) return nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  const ohne = fid ? "" : txt(e.ohne_fahrzeug)
  if (!fid && !enthaelt(OHNE_FAHRZEUG, ohne)) return nein("fahrzeug", "Bitte ein Fahrzeug wählen oder angeben, wie du dabei warst.")
  const v = zeitMs(e.von)
  const b = zeitMs(e.bis)
  if (v === null) return nein("von", "Bitte den Beginn eintragen.")
  if (b === null) return nein("bis", "Bitte das Ende eintragen.")
  if (b <= v) return nein("reihenfolge", "Das Ende muss nach dem Beginn liegen.")
  if (b - v > GRENZEN.MAX_DAUER_H * STUNDE) {
    return nein("dauer", "Ein Eintrag darf höchstens " + GRENZEN.MAX_DAUER_H + " Stunden lang sein. Bei längeren Lagen bitte mehrere Einträge.")
  }
  if (b > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein("zukunft", "Das Ende liegt in der Zukunft.")
  if (atemschutz && minuten * MINUTE > b - v) return nein("atemschutz_dauer", "Die Zeit unter Atemschutz ist länger als die Einsatzzeit.")
  const beginn = einsatzBeginn(einsatz)
  if (beginn.ms !== null && v < beginn.ms - GRENZEN.VORLAUF_H * STUNDE) {
    return nein("vor_einsatz", "Der Beginn liegt mehr als " + GRENZEN.VORLAUF_H + " Stunden vor dem Einsatz.")
  }
  if (beginn.ms !== null && b <= beginn.ms) return nein("ende_vor_einsatz", "Das Ende liegt vor dem Beginn des Einsatzes.")
  if (!wer.fuehrung) {
    const bezug = beginn.ms !== null ? beginn.ms : v
    if (jetzt - bezug > GRENZEN.NACHTRAG_TAGE * TAG) {
      return nein("nachtrag", "Selbst eintragen geht bis " + GRENZEN.NACHTRAG_TAGE + " Tage nach dem Einsatz. Bitte wende dich an jemanden, der Einsätze verwaltet.")
    }
  }
  const bemerkung = mehrzeilig(e.bemerkung)
  if (bemerkung.length > LAENGEN.BEMERKUNG) return nein("bemerkung", "Die Bemerkung ist zu lang (höchstens " + LAENGEN.BEMERKUNG + " Zeichen).")
  const einsatzId = txt(e.einsatz_id) || txt(einsatz && einsatz.id)
  if (ueberschneidet({ id: e.id, user_id: u, einsatz_id: einsatzId, von: pbZeit(v), bis: pbZeit(b) }, andere || [])) {
    return nein("ueberschneidung", selbst ? "Für diesen Einsatz bist du in dieser Zeit schon eingetragen." : "Für diesen Einsatz ist die Person in dieser Zeit schon eingetragen.")
  }
  return { ok: true, werte: { user_id: u, funktion: funktion, atemschutz: atemschutz, atemschutz_minuten: minuten, fahrzeug_id: fid, ohne_fahrzeug: ohne, von: pbZeit(v), bis: pbZeit(b), bemerkung: bemerkung } }
}

function nameVon(x, max) { return einzeilig(x).slice(0, max).trim() }
function karteHat(karte, id) { return !!karte && typeof karte === "object" && Object.prototype.hasOwnProperty.call(karte, id) }

/**
 * Anlegen „Ich war dabei“: k = { einsatz, jetzt, wer: {id, name, fuehrung}, andere, ausProtokoll, fahrzeuge
 * (Kennung → Name, wählbare), personName, modus, geofence }. Liefert { ok, setzen } mit allem, was der Server setzt.
 * Owner 10.12.2026: Im Modus „gruppenfuehrer“ trägt man sich ohne Führung selbst nur als Führer eines Fahrzeugs oder
 * ohne Fahrzeug ein. Den eigenen Eintrag ohne Führung prüft die Standortprüfung (eingabe.geo = { lat, lng,
 * genauigkeit }, geofence = einstellungenAusDatensatz); gespeichert werden nur geo_im_bereich und der Name des
 * Standorts, nie die Position.
 */
function neuAnwesenheit(eingabe, k) {
  const e = objektOderLeer(eingabe)
  const p = pruefeEintrag(e, k.einsatz, k.jetzt, k.wer, k.andere || [])
  if (istFehler(p)) return p
  const w = p.werte
  const selbst = w.user_id === k.wer.id
  const gewuenscht = txt(e.status) || "offen"
  if (!k.wer.fuehrung && gewuenscht !== "offen") return nein("status", "Den Eintrag bestätigt, wer Einsätze verwaltet.")
  if (gewuenscht !== "offen" && gewuenscht !== "bestaetigt") return nein("status", "Ein neuer Eintrag ist offen oder bestätigt.")
  if (!k.wer.fuehrung && k.modus === "gruppenfuehrer" && w.fahrzeug_id && !fuehrungsFunktion(w.funktion)) return nein("modus_gruppenfuehrer", TEXT_MODUS_GF)
  const status = gewuenscht
  const am = pbZeit(k.jetzt)
  const werName = nameVon(k.wer.name, LAENGEN.PERSON_NAME) || "Unbekannt"
  if (w.fahrzeug_id && !karteHat(k.fahrzeuge, w.fahrzeug_id)) return nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  const fahrzeugName = w.fahrzeug_id ? nameVon(k.fahrzeuge[w.fahrzeug_id], LAENGEN.FAHRZEUG_NAME) : ""
  let geo = { im_bereich: false, standort: "" }
  if (selbst && !k.wer.fuehrung) {
    const g = geofencePruefen(k.geofence, e.geo)
    if (istFehler(g)) return g
    geo = { im_bereich: g.im_bereich, standort: g.standort }
  }
  const geprueft = status === "bestaetigt"
  return {
    ok: true,
    setzen: Object.assign({}, w, {
      user_name: nameVon(k.personName, LAENGEN.PERSON_NAME) || "Unbekannt",
      fahrzeug_name: fahrzeugName,
      einsatz_id: txt(k.einsatz && k.einsatz.id),
      einsatz_nummer: nummerSauber(k.einsatz && k.einsatz.unit),
      einsatz_stichwort: stichwortKurz(k.einsatz && k.einsatz.keyword),
      einsatz_beginn: beginnText(k.einsatz),
      einsatz_probe: istProbe(k.einsatz),
      geo_im_bereich: geo.im_bereich,
      geo_standort: geo.standort,
      status: status,
      quelle: selbst ? "selbst" : (k.ausProtokoll === true ? "protokoll" : "fuehrung"),
      angabe: Object.assign({}, anwesenheitWerte(w), { fahrzeug_name: fahrzeugName }),
      verlauf: geprueft ? [{ am: am, wer_id: k.wer.id, wer_name: werName, status: status, selbst: selbst }] : [],
      eingetragen_von: k.wer.id,
      eingetragen_von_name: werName,
      geprueft_von: geprueft ? k.wer.id : "",
      geprueft_von_name: geprueft ? werName : "",
      geprueft_am: geprueft ? am : "",
      selbst_bestaetigt: geprueft && selbst,
      pruef_grund: "",
    }),
  }
}

/**
 * Zeiten, in denen jemand bei einem Einsatz das Fahrzeug fid führt: seine eigenen Einträge (user_id = userId) mit diesem
 * Fahrzeug, einer Funktion der Führungsebene und nicht abgelehnt, als [{ von, bis }] (PocketBase-Zeit), nach Beginn.
 */
function fuehrerFenster(eintraege, fid, userId) {
  const aus = []
  const l = Array.isArray(eintraege) ? eintraege : []
  const f = txt(fid)
  const u = txt(userId)
  if (!KENNUNG.test(f) || !KENNUNG.test(u)) return aus
  for (let i = 0; i < l.length; i++) {
    const x = l[i]
    if (!x || typeof x !== "object") continue
    if (txt(x.user_id) !== u || txt(x.fahrzeug_id) !== f || txt(x.status) === "abgelehnt" || !fuehrungsFunktion(x.funktion)) continue
    const v = zeitMs(x.von)
    const b = zeitMs(x.bis)
    if (v === null || b === null || b <= v) continue
    aus.push({ von: pbZeit(v), bis: pbZeit(b) })
  }
  aus.sort(function (a, b) { return vergleich(a.von, b.von) || vergleich(a.bis, b.bis) })
  return aus
}

/**
 * Liegt [von, bis] ganz in einem der Fenster (fuehrerFenster)? Auf die Minute genau: das Fenster beginnt mit der
 * Minute seines Beginns und endet mit dem Ende der Minute seines Endes (das Formular kennt keine Sekunden).
 */
function imFuehrerFenster(fenster, von, bis) {
  const v = zeitMs(von)
  const b = zeitMs(bis)
  if (v === null || b === null) return false
  const l = Array.isArray(fenster) ? fenster : []
  for (let i = 0; i < l.length; i++) {
    const fv = zeitMs(l[i] && l[i].von)
    const fb = zeitMs(l[i] && l[i].bis)
    if (fv !== null && fb !== null && Math.floor(fv / MINUTE) * MINUTE <= v && b <= Math.ceil(fb / MINUTE) * MINUTE) return true
  }
  return false
}

const TEXT_BESATZUNG_ZEIT = "Die Besatzung trägst du innerhalb deiner eigenen Zeit auf diesem Fahrzeug ein. Wer länger da war, den trägt die Führung ein."

/**
 * Besatzung eintragen (Modus „gruppenfuehrer“, Owner 10.12.2026): Wer sich bei diesem Einsatz als Führer eines
 * Fahrzeugs eingetragen hat (Funktion der Führungsebene, nicht abgelehnt; der Hook gibt seine eigenen Einträge im
 * Einsatz als gfEintraege herein), trägt andere Personen auf DIESEM Fahrzeug ein. Der Eintrag gilt sofort als
 * bestätigt, Quelle „gruppenfuehrer“, im Verlauf vermerkt. Zeiten wie beim eigenen Eintrag (30 Tage, 24 Stunden,
 * Überschneidung) und nur innerhalb der eigenen Zeit des Führers auf diesem Fahrzeug; je Person und Fahrzeug ein
 * Eintrag (Durchsicht 11.12.2026: sonst ließen sich beliebig viele bestätigte Stunden erzeugen). Keine
 * Standortprüfung. k = { einsatz, jetzt, wer: {id, name}, modus, gfEintraege, andere, fahrzeuge, personName }.
 */
function neuBesatzung(eingabe, k) {
  const e = objektOderLeer(eingabe)
  if (k.modus !== "gruppenfuehrer") return nein("modus", "In deiner Organisation trägt sich jede Person selbst ein.")
  const fid = einzeilig(e.fahrzeug_id)
  if (!KENNUNG.test(fid)) return nein("fahrzeug", "Bitte das Fahrzeug wählen.")
  const fenster = fuehrerFenster(k.gfEintraege, fid, k.wer && k.wer.id)
  if (!fenster.length) {
    return nein("kein_fuehrer", "Die Besatzung trägt ein, wer sich bei diesem Einsatz als Führer dieses Fahrzeugs eingetragen hat.")
  }
  const u = einzeilig(e.user_id)
  if (!KENNUNG.test(u)) return nein("person", "Bitte eine Person wählen.")
  if (u === k.wer.id) return nein("selbst", "Deinen eigenen Eintrag trägst du unter „Ich war dabei“ ein.")
  const p = pruefeEintrag(Object.assign({}, e, { user_id: u, fahrzeug_id: fid, ohne_fahrzeug: "" }), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: false, fuerAndere: true }, k.andere || [])
  if (istFehler(p)) return p
  const w = p.werte
  const andere = Array.isArray(k.andere) ? k.andere : []
  for (let i = 0; i < andere.length; i++) {
    const a = andere[i]
    if (a && typeof a === "object" && txt(a.user_id) === u && txt(a.fahrzeug_id) === fid && txt(a.status) !== "abgelehnt" && txt(a.id) !== txt(e.id)) {
      return nein("besatzung_doppelt", "Diese Person ist auf diesem Fahrzeug schon eingetragen. Ändern kann den Eintrag, wer Einsätze verwaltet.")
    }
  }
  if (!imFuehrerFenster(fenster, w.von, w.bis)) return nein("besatzung_zeit", TEXT_BESATZUNG_ZEIT)
  if (!karteHat(k.fahrzeuge, fid)) return nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  const fahrzeugName = nameVon(k.fahrzeuge[fid], LAENGEN.FAHRZEUG_NAME)
  const am = pbZeit(k.jetzt)
  const werName = nameVon(k.wer.name, LAENGEN.PERSON_NAME) || "Unbekannt"
  return {
    ok: true,
    setzen: Object.assign({}, w, {
      user_name: nameVon(k.personName, LAENGEN.PERSON_NAME) || "Unbekannt",
      fahrzeug_name: fahrzeugName,
      einsatz_id: txt(k.einsatz && k.einsatz.id),
      einsatz_nummer: nummerSauber(k.einsatz && k.einsatz.unit),
      einsatz_stichwort: stichwortKurz(k.einsatz && k.einsatz.keyword),
      einsatz_beginn: beginnText(k.einsatz),
      einsatz_probe: istProbe(k.einsatz),
      geo_im_bereich: false,
      geo_standort: "",
      status: "bestaetigt",
      quelle: "gruppenfuehrer",
      angabe: Object.assign({}, anwesenheitWerte(w), { fahrzeug_name: fahrzeugName }),
      verlauf: [{ am: am, wer_id: k.wer.id, wer_name: werName, status: "bestaetigt", selbst: false, gruppenfuehrer: true }],
      eingetragen_von: k.wer.id,
      eingetragen_von_name: werName,
      geprueft_von: k.wer.id,
      geprueft_von_name: werName,
      geprueft_am: am,
      selbst_bestaetigt: false,
      pruef_grund: "",
    }),
  }
}

const TEXT_BESATZUNG_OFFEN = "Eintrag des Gruppenführers geändert, abgelehnt oder entfernt; bitte prüfen."

/**
 * Nach einer Änderung am Eintrag eines Führers (abgelehnt, Fahrzeug, Funktion oder Zeit geändert, gelöscht): Seine
 * Besatzungseinträge, die er selbst bestätigt hat (quelle „gruppenfuehrer“, eingetragen_von und geprueft_von = er,
 * Status bestätigt) und die nicht mehr in einer seiner Zeiten auf diesem Fahrzeug liegen, gehen zurück auf offen; die
 * Führung prüft sie dann (Durchsicht 11.12.2026). Was die Führung schon selbst geprüft hat, bleibt. Ergebnis
 * [{ id, setzen }] mit Vermerk im Verlauf (wer_id leer, wer_name „Responda“).
 */
function besatzungZuruecksetzen(fuehrerId, fuehrerEintraege, besatzung, jetzt) {
  const aus = []
  const u = txt(fuehrerId)
  if (!KENNUNG.test(u)) return aus
  const l = Array.isArray(besatzung) ? besatzung : []
  const am = pbZeit(jetzt)
  for (let i = 0; i < l.length; i++) {
    const x = l[i]
    if (!x || typeof x !== "object" || !KENNUNG.test(txt(x.id))) continue
    if (txt(x.quelle) !== "gruppenfuehrer" || txt(x.eingetragen_von) !== u || txt(x.user_id) === u) continue
    if (txt(x.status) !== "bestaetigt" || txt(x.geprueft_von) !== u) continue
    if (imFuehrerFenster(fuehrerFenster(fuehrerEintraege, x.fahrzeug_id, u), x.von, x.bis)) continue
    aus.push({
      id: txt(x.id),
      setzen: {
        status: "offen", geprueft_von: "", geprueft_von_name: "", geprueft_am: "", selbst_bestaetigt: false, pruef_grund: "",
        verlauf: jsonListe(x.verlauf).concat([{ am: am, wer_id: "", wer_name: "Responda", status: "offen", selbst: false, grund: TEXT_BESATZUNG_OFFEN }]).slice(-GRENZEN.VERLAUF_MAX),
      },
    })
  }
  return aus
}

function jsonListe(x) {
  let v = x
  if (typeof v === "string") {
    try { v = JSON.parse(v) } catch (err) { return [] }
  }
  return Array.isArray(v) ? v.filter(function (y) { return !!y && typeof y === "object" }) : []
}
function angabeLesen(x) {
  let v = x
  if (typeof v === "string") {
    try { v = JSON.parse(v) } catch (err) { return null }
  }
  return v && typeof v === "object" && !Array.isArray(v) ? v : null
}

/**
 * Ändern eines Eintrags: k = { einsatz, jetzt, wer: {id, name, fuehrung}, andere, fahrzeuge, modus }. Unveränderlich:
 * Organisation, Einsatz, Person; die Person selbst nur solange offen; die Führung bestätigt (korrigiert, wenn die
 * Werte von der Angabe abweichen), lehnt mit Grund ab oder setzt zurück auf offen. Prüft sie den eigenen Eintrag:
 * selbst_bestaetigt und „selbst“ im Verlauf.
 */
function aenderungAnwesenheit(alt, eingabe, k) {
  const e = objektOderLeer(eingabe)
  const a = objektOderLeer(alt)
  const fix = ["organization_id", "einsatz_id", "user_id"]
  for (let i = 0; i < fix.length; i++) {
    if (hat(e, fix[i]) && txt(e[fix[i]]) !== txt(a[fix[i]])) return nein("unveraenderlich", "Einsatz und Person eines Eintrags lassen sich nicht ändern.")
  }
  const eigen = txt(a.user_id) === k.wer.id
  const status = enthaelt(ANWESENHEIT_STATUS, txt(a.status)) ? txt(a.status) : "offen"
  const gewuenscht = hat(e, "status") ? txt(e.status) : status
  if (!enthaelt(ANWESENHEIT_STATUS, gewuenscht)) return nein("status", "Unbekannter Status.")
  const verlaufAlt = jsonListe(a.verlauf)
  const angabeAlt = angabeLesen(a.angabe) || anwesenheitWerte(a)
  const am = pbZeit(k.jetzt)
  const werName = nameVon(k.wer.name, LAENGEN.PERSON_NAME) || "Unbekannt"
  const andere = k.andere || []
  let sendetWerte = false
  for (let i = 0; i < WERTE_FELDER.length; i++) if (hat(e, WERTE_FELDER[i])) sendetWerte = true
  const gemischt = function (basis) {
    const m = { id: a.id, einsatz_id: a.einsatz_id, user_id: a.user_id }
    for (let i = 0; i < WERTE_FELDER.length; i++) {
      const f = WERTE_FELDER[i]
      m[f] = hat(e, f) ? e[f] : basis[f]
    }
    return m
  }
  const fahrzeugNameFuer = function (fid) {
    if (!fid) return ""
    if (karteHat(k.fahrzeuge, fid)) return nameVon(k.fahrzeuge[fid], LAENGEN.FAHRZEUG_NAME)
    if (fid === txt(a.fahrzeug_id)) return txt(a.fahrzeug_name)
    if (fid === txt(angabeAlt.fahrzeug_id)) return txt(angabeAlt.fahrzeug_name)
    return null
  }
  const keinFahrzeug = nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  const fest = {
    user_id: txt(a.user_id),
    user_name: txt(a.user_name),
    einsatz_id: txt(a.einsatz_id),
    einsatz_nummer: txt(a.einsatz_nummer),
    einsatz_stichwort: txt(a.einsatz_stichwort),
    einsatz_beginn: txt(a.einsatz_beginn),
    quelle: txt(a.quelle),
    eingetragen_von: txt(a.eingetragen_von),
    eingetragen_von_name: txt(a.eingetragen_von_name),
    einsatz_probe: wahr(a.einsatz_probe),
    geo_im_bereich: wahr(a.geo_im_bereich),
    geo_standort: txt(a.geo_standort),
  }
  const wieBisher = function () {
    const w = anwesenheitWerte(a)
    return Object.assign({}, fest, {
      funktion: w.funktion, atemschutz: w.atemschutz, atemschutz_minuten: w.atemschutz_minuten, fahrzeug_id: w.fahrzeug_id,
      ohne_fahrzeug: w.ohne_fahrzeug, von: w.von, bis: w.bis, bemerkung: mehrzeilig(a.bemerkung),
      fahrzeug_name: w.fahrzeug_id ? txt(a.fahrzeug_name) : "",
      status: status, angabe: angabeAlt, verlauf: verlaufAlt,
      geprueft_von: txt(a.geprueft_von), geprueft_von_name: txt(a.geprueft_von_name), geprueft_am: txt(a.geprueft_am),
      selbst_bestaetigt: a.selbst_bestaetigt === true, pruef_grund: txt(a.pruef_grund),
    })
  }
  const mitVerlauf = function (x) { return verlaufAlt.concat([x]).slice(-GRENZEN.VERLAUF_MAX) }

  if (!k.wer.fuehrung) {
    if (!eigen) return nein("nicht_eigen", "Diesen Eintrag kannst du nicht ändern.")
    if (status !== "offen") return nein("geprueft", "Dein Eintrag ist schon geprüft und lässt sich nicht mehr ändern.")
    if (gewuenscht !== "offen") return nein("status", "Den Eintrag bestätigt, wer Einsätze verwaltet.")
    const p1 = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: false }, andere)
    if (istFehler(p1)) return p1
    if (k.modus === "gruppenfuehrer" && p1.werte.fahrzeug_id && !fuehrungsFunktion(p1.werte.funktion)) return nein("modus_gruppenfuehrer", TEXT_MODUS_GF)
    const fn1 = fahrzeugNameFuer(p1.werte.fahrzeug_id)
    if (fn1 === null) return keinFahrzeug
    return {
      ok: true,
      setzen: Object.assign({}, wieBisher(), p1.werte, fest, {
        fahrzeug_name: fn1, status: "offen",
        angabe: Object.assign({}, anwesenheitWerte(p1.werte), { fahrzeug_name: fn1 }),
      }),
    }
  }

  if (gewuenscht === "offen") {
    if (eigen || txt(a.quelle) !== "selbst") {
      const p2 = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
      if (istFehler(p2)) return p2
      const fn2 = fahrzeugNameFuer(p2.werte.fahrzeug_id)
      if (fn2 === null) return keinFahrzeug
      return {
        ok: true,
        setzen: Object.assign({}, wieBisher(), p2.werte, fest, {
          fahrzeug_name: fn2, status: "offen",
          angabe: Object.assign({}, anwesenheitWerte(p2.werte), { fahrzeug_name: fn2 }),
          verlauf: status !== "offen" ? mitVerlauf({ am: am, wer_id: k.wer.id, wer_name: werName, status: "offen", selbst: eigen }) : verlaufAlt,
          geprueft_von: "", geprueft_von_name: "", geprueft_am: "", selbst_bestaetigt: false, pruef_grund: "",
        }),
      }
    }
    // Eintrag einer anderen Person zurück auf offen: ihre Angabe gilt wieder
    const ziel = gemischt(Object.assign({}, angabeAlt, { bemerkung: a.bemerkung }))
    if (!werteGleich(ziel, angabeAlt)) {
      return nein("offen_werte", "Zurück auf offen setzt die Angabe der Person wieder ein. Andere Werte bitte mit „Bestätigen“ speichern.")
    }
    const p3 = pruefeEintrag(ziel, k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
    if (istFehler(p3)) return p3
    if (status === "offen" && werteGleich(a, angabeAlt) && p3.werte.bemerkung === mehrzeilig(a.bemerkung)) return { ok: true, setzen: wieBisher() }
    const fn3 = fahrzeugNameFuer(p3.werte.fahrzeug_id)
    if (fn3 === null) return keinFahrzeug
    return {
      ok: true,
      setzen: Object.assign({}, wieBisher(), p3.werte, fest, {
        fahrzeug_name: fn3, status: "offen",
        verlauf: mitVerlauf({ am: am, wer_id: k.wer.id, wer_name: werName, status: "offen", selbst: false }),
        geprueft_von: "", geprueft_von_name: "", geprueft_am: "", selbst_bestaetigt: false, pruef_grund: "",
      }),
    }
  }

  if (gewuenscht === "abgelehnt") {
    const grund = hat(e, "pruef_grund") ? mehrzeilig(e.pruef_grund) : mehrzeilig(a.pruef_grund)
    if (grund.length < 3) return nein("grund", "Bitte einen Grund für die Ablehnung eintragen.")
    if (grund.length > LAENGEN.PRUEF_GRUND) return nein("grund_lang", "Der Grund ist zu lang (höchstens " + LAENGEN.PRUEF_GRUND + " Zeichen).")
    let werte = null
    if (sendetWerte) {
      const p4 = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
      if (istFehler(p4)) return p4
      werte = p4.werte
    }
    if (status === "abgelehnt" && !sendetWerte && grund === mehrzeilig(a.pruef_grund)) return { ok: true, setzen: wieBisher() }
    const basis = wieBisher()
    const fn4 = werte ? fahrzeugNameFuer(werte.fahrzeug_id) : basis.fahrzeug_name
    if (fn4 === null) return keinFahrzeug
    return {
      ok: true,
      setzen: Object.assign({}, basis, werte || {}, fest, {
        fahrzeug_name: fn4, status: "abgelehnt",
        verlauf: mitVerlauf({ am: am, wer_id: k.wer.id, wer_name: werName, status: "abgelehnt", selbst: eigen, grund: grund }),
        geprueft_von: k.wer.id, geprueft_von_name: werName, geprueft_am: am, selbst_bestaetigt: false, pruef_grund: grund,
      }),
    }
  }

  // bestätigt oder korrigiert: entscheidet der Vergleich mit der Angabe
  const p5 = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
  if (istFehler(p5)) return p5
  const grund5 = hat(e, "pruef_grund") ? mehrzeilig(e.pruef_grund) : ""
  if (grund5.length > LAENGEN.PRUEF_GRUND) return nein("grund_lang", "Der Grund ist zu lang (höchstens " + LAENGEN.PRUEF_GRUND + " Zeichen).")
  const neuStatus = werteGleich(p5.werte, angabeAlt) ? "bestaetigt" : "korrigiert"
  if (neuStatus === status && werteGleich(p5.werte, a) && p5.werte.bemerkung === mehrzeilig(a.bemerkung) && grund5 === mehrzeilig(a.pruef_grund)) {
    return { ok: true, setzen: wieBisher() }
  }
  const fn5 = fahrzeugNameFuer(p5.werte.fahrzeug_id)
  if (fn5 === null) return keinFahrzeug
  const eintrag = { am: am, wer_id: k.wer.id, wer_name: werName, status: neuStatus, selbst: eigen }
  if (grund5) eintrag.grund = grund5
  if (neuStatus === "korrigiert") eintrag.werte = Object.assign({}, anwesenheitWerte(p5.werte), { fahrzeug_name: fn5 })
  return {
    ok: true,
    setzen: Object.assign({}, wieBisher(), p5.werte, fest, {
      fahrzeug_name: fn5, status: neuStatus,
      verlauf: mitVerlauf(eintrag),
      geprueft_von: k.wer.id, geprueft_von_name: werName, geprueft_am: am, selbst_bestaetigt: eigen, pruef_grund: grund5,
    }),
  }
}

/**
 * Löschen (zurückziehen): nur offene, nur die eigenen oder mit Führung; wer null (Admin-Oberfläche, Löschen eines
 * Probealarms): nur der Status zählt, Einträge eines Probealarms gehen immer.
 */
function loeschenAnwesenheit(alt, wer) {
  const a = objektOderLeer(alt)
  if (!wer && wahr(a.einsatz_probe)) return { ok: true, setzen: {} }
  if (txt(a.status) !== "offen") return nein("nachweis", "Geprüfte Einsatzzeiten sind Nachweise und lassen sich nicht löschen.")
  if (wer && !(txt(a.user_id) === wer.id || wer.fuehrung)) return nein("nicht_eigen", "Diesen Eintrag kannst du nicht löschen.")
  return { ok: true, setzen: {} }
}

// ── Fahrtenbuch (Zwilling von kilometer.ts) ────────────────────────────────────────────────────

/** Wirksame Fahrten: je Korrekturkette das letzte Glied (neueste Korrektur), ohne aufgehobene; Hinweise bei Doppel und Kreis. */
function wirksameFahrten(alle) {
  const nachId = {}
  const ids = []
  const liste = alle || []
  for (let i = 0; i < liste.length; i++) {
    const f = liste[i]
    const id = txt(f && f.id)
    if (id && !Object.prototype.hasOwnProperty.call(nachId, id)) { nachId[id] = f; ids.push(id) }
  }
  const kinder = {}
  const wurzeln = []
  for (let i = 0; i < ids.length; i++) {
    const f = nachId[ids[i]]
    const k = txt(f.korrektur_von)
    if (k && Object.prototype.hasOwnProperty.call(nachId, k)) {
      if (!kinder[k]) kinder[k] = []
      kinder[k].push(f)
    } else {
      wurzeln.push(f)
    }
  }
  const neuesteZuerst = function (a, b) { return vergleich(txt(b.created), txt(a.created)) || vergleich(txt(b.id), txt(a.id)) }
  const erreichbar = {}
  const stapel = wurzeln.map(function (w) { return txt(w.id) })
  while (stapel.length) {
    const id = stapel.pop()
    if (erreichbar[id]) continue
    erreichbar[id] = true
    const ks = kinder[id] || []
    for (let i = 0; i < ks.length; i++) stapel.push(txt(ks[i].id))
  }
  const fahrten = []
  const hinweise = []
  for (let i = 0; i < wurzeln.length; i++) {
    const w = wurzeln[i]
    let akt = w
    const gesehen = {}
    gesehen[txt(w.id)] = true
    for (;;) {
      const k = (kinder[txt(akt.id)] || []).slice().sort(neuesteZuerst)
      if (!k.length) break
      if (k.length > 1) hinweise.push({ code: "doppelte_korrektur", id: txt(akt.id) })
      if (gesehen[txt(k[0].id)]) {
        hinweise.push({ code: "kreis", id: txt(k[0].id) })
        break
      }
      gesehen[txt(k[0].id)] = true
      akt = k[0]
    }
    if (!wahr(akt.nichtig)) fahrten.push(Object.assign({}, akt, { ur: txt(w.id) }))
  }
  const rest = ids.filter(function (id) { return !erreichbar[id] }).sort(vergleich)
  for (let i = 0; i < rest.length; i++) hinweise.push({ code: "kreis", id: rest[i] })
  fahrten.sort(function (a, b) {
    const x = zeitMs(a.beginn)
    const y = zeitMs(b.beginn)
    const xa = x === null ? Infinity : x
    const yb = y === null ? Infinity : y
    return (xa === yb ? 0 : xa < yb ? -1 : 1) || vergleich(txt(a.created), txt(b.created)) || vergleich(txt(a.id), txt(b.id))
  })
  return { fahrten: fahrten, hinweise: hinweise }
}

function ganzKm(x) { return Number.isInteger(x) && x >= 0 && x <= GRENZEN.KM_MAX }
function kmFehler(grund, fehler) { return { ok: false, grund: grund, fehler: fehler, hinweise: [], begruendung: false, pruefen: false } }
function standNach(f) { return zahl(f.km_ende) > 0 ? zahl(f.km_ende) : zahl(f.km_beginn) }

/** Kilometer einer Fahrt prüfen, gegen die wirksamen Fahrten desselben Fahrzeugs (rueckwaerts, vor_nachfolger, luecke). */
function kmPruefen(wirksame, neu, fahrzeug) {
  const leer = { ok: true, hinweise: [], begruendung: false, pruefen: false }
  const n = objektOderLeer(neu)
  if (!fahrzeug || wahr(fahrzeug.ohne_km) || wahr(n.nichtig)) return leer
  const kb = zahl(n.km_beginn)
  const ke = zahl(n.km_ende)
  if (!ganzKm(kb) || !ganzKm(ke)) return kmFehler("km_zahl", "Bitte die Kilometerstände als ganze Zahl eintragen.")
  if (kb <= 0) return kmFehler("km_beginn", "Bitte den Kilometerstand bei Beginn eintragen.")
  if (txt(n.art) === "zaehlerstand") return leer
  if (zeitMs(n.ende) !== null && ke <= 0) return kmFehler("km_ende", "Bitte den Kilometerstand am Ende eintragen.")
  if (ke > 0 && ke < kb) return kmFehler("km_reihenfolge", "Der Kilometerstand am Ende ist kleiner als am Beginn.")
  if (ke > 0 && ke - kb > GRENZEN.MAX_KM_FAHRT) {
    return kmFehler("km_strecke", "Mehr als " + tausender(GRENZEN.MAX_KM_FAHRT) + " km auf einer Fahrt. Bitte die Kilometerstände prüfen.")
  }
  const b = zeitMs(n.beginn)
  if (b === null) return leer
  const fid = txt(n.fahrzeug_id)
  const id = txt(n.id)
  const kv = txt(n.korrektur_von)
  let vor = null
  let vorB = -Infinity
  let nach = null
  let nachB = Infinity
  const liste = wirksame || []
  for (let i = 0; i < liste.length; i++) {
    const w = liste[i]
    if (!w || txt(w.fahrzeug_id) !== fid) continue
    if (id && txt(w.id) === id) continue
    if (kv && (txt(w.id) === kv || txt(w.ur) === kv)) continue
    // Entwürfe und Fahrten eines Probealarms zählen nicht (Owner 10.12.2026)
    if (wahr(w.nichtig) || wahr(w.einsatz_probe) || istEntwurf(w) || !(zahl(w.km_beginn) > 0)) continue
    const wb = zeitMs(w.beginn)
    if (wb === null) continue
    if (wb <= b) {
      if (wb >= vorB) { vor = w; vorB = wb }
    } else if (wb < nachB) {
      nach = w
      nachB = wb
    }
  }
  const hinweise = []
  let begruendung = false
  if (vor) {
    const stand = standNach(vor)
    if (kb < stand) {
      hinweise.push({ code: "rueckwaerts", km: stand - kb, stand: stand })
      begruendung = true
    } else if (kb > stand) {
      hinweise.push({ code: "luecke", km: kb - stand, stand: stand })
    }
  }
  if (nach && txt(nach.art) !== "zaehlerstand") {
    const ende = ke > 0 ? ke : kb
    const s = zahl(nach.km_beginn)
    if (ende > s) {
      hinweise.push({ code: "vor_nachfolger", km: ende - s, stand: s })
      begruendung = true
    }
  }
  if (begruendung && !einzeilig(n.km_hinweis)) {
    let h = hinweise[0]
    for (let i = 0; i < hinweise.length; i++) if (hinweise[i].code !== "luecke") { h = hinweise[i]; break }
    const text = h.code === "rueckwaerts"
      ? "Der Kilometerstand liegt " + tausender(h.km) + " km unter dem letzten eingetragenen Stand (" + tausender(h.stand) + " km). Bitte eine Begründung eintragen."
      : "Der Kilometerstand liegt " + tausender(h.km) + " km über dem Beginn der nächsten eingetragenen Fahrt (" + tausender(h.stand) + " km). Bitte eine Begründung eintragen."
    return { ok: false, grund: "km_begruendung", fehler: text, hinweise: hinweise, begruendung: begruendung, pruefen: false }
  }
  return { ok: true, hinweise: hinweise, begruendung: begruendung, pruefen: begruendung }
}

function fahrtAbgeschlossen(f, fahrzeug) {
  const x = objektOderLeer(f)
  if (wahr(x.nichtig)) return true
  if (zeitMs(x.ende) === null) return false
  return wahr(fahrzeug && fahrzeug.ohne_km) || zahl(x.km_ende) > 0
}

/**
 * Sperre aus der Korrekturkette für alle ohne „Fahrzeuge verwalten“ (Durchsicht 10.12.2026: über ein älteres Glied
 * ließ sich eine bestätigte Fahrt still ändern). vorgaenger: die Glieder vor der Fahrt, das direkt korrigierte zuerst,
 * bis zur ursprünglichen Fahrt. „bestaetigt“: die Fahrt oder ein Glied davor ist bestätigt. „verwaltung“: ein Glied
 * hat jemand eingetragen, der das Glied davor weder eingetragen hat noch gefahren ist (also die Verwaltung).
 */
function ketteSperre(fahrt, vorgaenger, wer) {
  if (wer.verwalten) return ""
  const glieder = [objektOderLeer(fahrt)].concat((vorgaenger || []).map(objektOderLeer))
  for (let i = 0; i < glieder.length; i++) if (txt(glieder[i].bestaetigt_am)) return "bestaetigt"
  for (let i = 0; i + 1 < glieder.length; i++) {
    const von = txt(glieder[i].eingetragen_von)
    if (von !== txt(glieder[i + 1].eingetragen_von) && von !== txt(glieder[i + 1].fahrer_id)) return "verwaltung"
  }
  return ""
}

function bearbeitbar(fahrt, jetzt, wer, vorgaenger) {
  if (!fahrt || wahr(fahrt.nichtig)) return "nein"
  // Automatischer Entwurf: ausfüllen, wer auf dem Fahrzeug dabei war (beteiligt), Einsätze oder Fahrzeuge verwaltet
  if (istEntwurf(fahrt)) return wer.verwalten || wer.fuehrung === true || wer.beteiligt === true ? "ja" : "nein"
  const eigen = txt(fahrt.eingetragen_von) === wer.id || txt(fahrt.fahrer_id) === wer.id
  if (!eigen && !wer.verwalten) return "nein"
  if (txt(fahrt.bestaetigt_am)) return wer.verwalten ? "korrektur" : "nein"
  if (ketteSperre(fahrt, vorgaenger, wer)) return "nein"
  const ab = zeitMs(fahrt.abgeschlossen_am)
  if (ab !== null && jetzt - ab >= GRENZEN.KORREKTUR_FENSTER_H * STUNDE) return "korrektur"
  return eigen ? "ja" : "korrektur"
}

function darfKorrigieren(ziel, wer, vorgaenger) {
  if (wer.verwalten) return "ja"
  const u = objektOderLeer(ziel)
  const eigen = txt(u.eingetragen_von) === wer.id || txt(u.fahrer_id) === wer.id
  if (!eigen) return "fremd"
  return ketteSperre(u, vorgaenger, wer) || "ja"
}

const TEXT_VERALTET = "Diese Fahrt wurde schon korrigiert. Es gilt die neueste Fassung; bitte diese korrigieren."
const TEXT_VERWALTUNG = "Diese Fahrt hat die Fahrzeugverwaltung korrigiert. Ändern kann sie jetzt, wer Fahrzeuge verwaltet."

const FAHRT_FELDER = [
  "fahrzeug_id", "art", "einsatz_id", "zweck", "fahrer_id", "beginn", "ende", "km_beginn", "km_ende", "pumpe_minuten",
  "getankt_liter", "adblue_liter", "km_hinweis", "bemerkung", "korrektur_grund", "nichtig",
]

function liter(x) { return Math.round(x * 100) / 100 }

/** Eine Fahrt prüfen und säubern; k = { fahrzeug, jetzt, wer: {id, name, verwalten}, wirksame, alt, ur }. */
function pruefeFahrt(eingabe, k) {
  const e = objektOderLeer(eingabe)
  const fz = k.fahrzeug
  const alt = k.alt || null
  if (!fz || !txt(fz.id)) return nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  const bisherigesFahrzeug = (!!alt && txt(alt.fahrzeug_id) === txt(fz.id)) || (!!k.ur && txt(k.ur.fahrzeug_id) === txt(fz.id))
  if (txt(fz.archiviert) && !bisherigesFahrzeug) return nein("fahrzeug_archiviert", "Dieses Fahrzeug ist archiviert.")
  const art = txt(e.art)
  if (!enthaelt(FAHRT_ARTEN, art)) return nein("art", "Bitte die Art der Fahrt wählen.")
  if (art === "zaehlerstand" && !k.wer.verwalten) return nein("zaehlerstand", "Den Zählerstand setzt, wer Fahrzeuge verwaltet.")
  const einsatzId = art === "einsatz" ? einzeilig(e.einsatz_id) : ""
  if (art === "einsatz" && !KENNUNG.test(einsatzId)) return nein("einsatz", "Bitte den Einsatz wählen.")
  const zweck = einzeilig(e.zweck)
  if (zweck.length > LAENGEN.ZWECK) return nein("zweck", "Der Zweck ist zu lang (höchstens " + LAENGEN.ZWECK + " Zeichen).")
  const fahrer = einzeilig(e.fahrer_id) || k.wer.id
  if (!KENNUNG.test(fahrer)) return nein("fahrer", "Bitte die Person wählen, die gefahren ist.")
  const korrekturVon = einzeilig(e.korrektur_von)
  if (korrekturVon && !KENNUNG.test(korrekturVon)) return nein("korrektur_von", "Die zu korrigierende Fahrt gibt es nicht.")
  const nichtig = wahr(e.nichtig)
  if (nichtig && !korrekturVon) return nein("nichtig", "Nur eine Korrektur kann eine Fahrt aufheben.")
  const korrekturGrund = korrekturVon ? mehrzeilig(e.korrektur_grund) : ""
  if (korrekturVon && korrekturGrund.length < 3) return nein("korrektur_grund", "Bitte den Grund der Korrektur eintragen.")
  if (korrekturGrund.length > LAENGEN.KORREKTUR_GRUND) return nein("korrektur_grund_lang", "Der Grund ist zu lang (höchstens " + LAENGEN.KORREKTUR_GRUND + " Zeichen).")
  const bemerkung = mehrzeilig(e.bemerkung)
  if (bemerkung.length > LAENGEN.FAHRT_BEMERKUNG) return nein("bemerkung", "Die Bemerkung ist zu lang (höchstens " + LAENGEN.FAHRT_BEMERKUNG + " Zeichen).")
  const kmHinweis = einzeilig(e.km_hinweis)
  if (kmHinweis.length > LAENGEN.KM_HINWEIS) return nein("km_hinweis", "Die Begründung ist zu lang (höchstens " + LAENGEN.KM_HINWEIS + " Zeichen).")

  const b = zeitMs(e.beginn)
  const endeRoh = txt(e.ende).trim()
  let en = endeRoh ? zeitMs(endeRoh) : null
  const werte = {
    fahrzeug_id: txt(fz.id), art: art, einsatz_id: einsatzId, zweck: zweck, fahrer_id: fahrer,
    beginn: b === null ? "" : pbZeit(b), ende: en === null ? "" : pbZeit(en),
    km_beginn: 0, km_ende: 0, pumpe_minuten: 0, getankt_liter: 0, adblue_liter: 0,
    km_hinweis: "", km_pruefen: false, bemerkung: bemerkung, korrektur_von: korrekturVon, korrektur_grund: korrekturGrund, nichtig: nichtig,
  }
  if (nichtig) return { ok: true, werte: werte, hinweise: [] }

  if (b === null) return nein("beginn", "Bitte den Beginn der Fahrt eintragen.")
  if (b > k.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein("zukunft", "Der Beginn liegt in der Zukunft.")
  if (art === "zaehlerstand") {
    en = b
    werte.ende = pbZeit(b)
  } else if (endeRoh) {
    if (en === null) return nein("ende", "Das Ende ist kein gültiger Zeitpunkt.")
    if (en <= b) return nein("reihenfolge", "Das Ende muss nach dem Beginn liegen.")
    if (en - b > GRENZEN.FAHRT_MAX_H * STUNDE) return nein("dauer", "Eine Fahrt dauert höchstens " + GRENZEN.FAHRT_MAX_H + " Stunden.")
    if (en > k.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein("zukunft_ende", "Das Ende liegt in der Zukunft.")
  }
  const beginnNeu = alt ? zeitMs(alt.beginn) !== b : !korrekturVon
  if (!k.wer.verwalten && beginnNeu && k.jetzt - b > GRENZEN.FAHRT_NACHTRAG_TAGE * TAG) {
    return nein("nachtrag", "Fahrten lassen sich bis " + GRENZEN.FAHRT_NACHTRAG_TAGE + " Tage zurück eintragen. Ältere trägt ein, wer Fahrzeuge verwaltet.")
  }

  if (wahr(fz.pumpe)) {
    const p = zahl(e.pumpe_minuten)
    if (!Number.isInteger(p) || p < 0 || p > GRENZEN.PUMPE_MAX_MIN) return nein("pumpe", "Bitte die Pumpenlaufzeit in ganzen Minuten eintragen (0 bis " + GRENZEN.PUMPE_MAX_MIN + ").")
    werte.pumpe_minuten = p
  }
  const tank = zahl(e.getankt_liter)
  if (!(tank >= 0 && tank <= GRENZEN.TANK_MAX_L)) return nein("tanken", "Bitte die getankte Menge in Litern eintragen (0 bis " + GRENZEN.TANK_MAX_L + ").")
  const ad = zahl(e.adblue_liter)
  if (!(ad >= 0 && ad <= GRENZEN.ADBLUE_MAX_L)) return nein("adblue", "Bitte die Menge AdBlue in Litern eintragen (0 bis " + GRENZEN.ADBLUE_MAX_L + ").")
  werte.getankt_liter = liter(tank)
  werte.adblue_liter = liter(ad)

  if (wahr(fz.ohne_km)) return { ok: true, werte: werte, hinweise: [] }
  werte.km_beginn = zahl(e.km_beginn)
  werte.km_ende = art === "zaehlerstand" ? werte.km_beginn : zahl(e.km_ende)
  werte.km_hinweis = kmHinweis
  if (art === "zaehlerstand" && !kmHinweis) {
    const km0 = kmPruefen([], werte, fz)
    if (!km0.ok) return nein(km0.grund, km0.fehler)
    return nein("zaehlerstand_grund", "Bitte den Grund für den neuen Zählerstand eintragen, etwa Tachotausch.")
  }
  const km = kmPruefen(k.wirksame || [], Object.assign({}, werte, { id: txt(e.id) || txt(alt && alt.id) }), fz)
  if (!km.ok) return nein(km.grund, km.fehler)
  werte.km_pruefen = km.pruefen
  return { ok: true, werte: werte, hinweise: km.hinweise }
}

/**
 * Anlegen (auch eine Korrektur); k = { fahrzeug, jetzt, wer, wirksame, ur, urVorgaenger, urKorrigiert, einsatzNummer,
 * fahrerName, einsatzProbe, entwurfDa }. ur: das korrigierte Glied; urVorgaenger: die Glieder davor; urKorrigiert: es
 * hat schon eine Korrektur; entwurfDa: zu diesem Einsatz und Fahrzeug gibt es einen automatischen Entwurf (dann diesen
 * ausfüllen, Owner 10.12.2026).
 */
function neueFahrt(eingabe, k) {
  const p = pruefeFahrt(eingabe, Object.assign({}, k, { alt: null, ur: k.ur || null }))
  if (istFehler(p)) return p
  const w = p.werte
  if (w.korrektur_von) {
    if (!k.ur || txt(k.ur.id) !== w.korrektur_von) return nein("korrektur_von", "Die zu korrigierende Fahrt gibt es nicht.")
    if (istEntwurf(k.ur)) return nein("entwurf", "Einen automatischen Eintrag bitte ausfüllen oder herausnehmen, nicht korrigieren.")
    // Nur das letzte Glied einer Kette lässt sich korrigieren (auch für die Verwaltung), sonst entstünden Zweige
    if (k.urKorrigiert) return nein("veraltet", TEXT_VERALTET)
    const d = darfKorrigieren(k.ur, k.wer, k.urVorgaenger)
    if (d === "bestaetigt") return nein("korrektur_recht", "Diese Fahrt ist bestätigt. Korrigieren kann sie jetzt, wer Fahrzeuge verwaltet.")
    if (d === "verwaltung") return nein("korrektur_recht", TEXT_VERWALTUNG)
    if (d === "fremd") return nein("korrektur_recht", "Diese Fahrt kannst du nicht korrigieren.")
  } else if (w.art === "einsatz" && k.entwurfDa === true) {
    return nein("entwurf_da", "Für dieses Fahrzeug gibt es zu diesem Einsatz schon einen automatischen Eintrag. Bitte diesen ausfüllen.")
  }
  const werName = einzeilig(k.wer.name).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt"
  return {
    ok: true,
    setzen: Object.assign({}, w, {
      fahrzeug_name: einzeilig(k.fahrzeug && k.fahrzeug.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(),
      fahrer_name: einzeilig(k.fahrerName).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt",
      einsatz_nummer: w.art === "einsatz" ? nummerSauber(k.einsatzNummer) : "",
      eingetragen_von: k.wer.id,
      eingetragen_von_name: werName,
      abgeschlossen_am: fahrtAbgeschlossen(w, k.fahrzeug) ? pbZeit(k.jetzt) : "",
      bestaetigt_am: "",
      bestaetigt_von: "",
      bestaetigt_von_name: "",
      automatisch: false,
      entwurf: false,
      einsatz_probe: w.art === "einsatz" && k.einsatzProbe === true,
    }),
  }
}

const ZEIT_FELDER = ["beginn", "ende"]
const ZAHL_FELDER = ["km_beginn", "km_ende", "pumpe_minuten", "getankt_liter", "adblue_liter"]
const HAKEN_FELDER = ["nichtig"]

function gleichFeld(f, x, y) {
  if (enthaelt(ZEIT_FELDER, f)) return zeitMs(x) === zeitMs(y)
  if (enthaelt(ZAHL_FELDER, f)) return zahl(x) === zahl(y)
  if (enthaelt(HAKEN_FELDER, f)) return wahr(x) === wahr(y)
  return mehrzeilig(x) === mehrzeilig(y)
}

/**
 * Ändern einer Fahrt; k = { fahrzeug, jetzt, wer, wirksame, vorgaenger, korrigiert, einsatzNummer, fahrerName,
 * einsatzProbe, entwurfDarf }; „bestaetigen: true“ bestätigt. vorgaenger: die Glieder vor der Fahrt; korrigiert: sie
 * hat schon eine Korrektur (dann gilt die neueste Fassung, auch zum Bestätigen).
 * Automatischer Entwurf (Owner 10.12.2026): ausfüllen darf, wer auf dem Fahrzeug dabei war oder Einsätze oder
 * Fahrzeuge verwaltet (entwurfDarf); Fahrzeug, Art und Einsatz bleiben; mit den Kilometern (bzw. ohne Kilometer bei
 * Fahrzeugen ohne Zähler) wird daraus eine normale Fahrt dessen, der sie ausfüllt. Bestätigen erst danach.
 */
function aenderungFahrt(alt, eingabe, k) {
  const e = objektOderLeer(eingabe)
  const a = objektOderLeer(alt)
  if (txt(a.bestaetigt_am)) return nein("abgeschlossen", "Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.")
  if (k.korrigiert) return nein("veraltet", TEXT_VERALTET)
  const fix = ["organization_id", "korrektur_von"]
  for (let i = 0; i < fix.length; i++) {
    if (hat(e, fix[i]) && txt(e[fix[i]]) !== txt(a[fix[i]])) return nein("unveraenderlich", "Diese Angabe lässt sich nicht ändern.")
  }
  const werName = einzeilig(k.wer.name).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt"
  const probeNeu = function (art, eid) {
    if (art !== "einsatz") return false
    if (eid === txt(a.einsatz_id) || k.einsatzProbe === undefined) return wahr(a.einsatz_probe)
    return k.einsatzProbe === true
  }
  if (istEntwurf(a)) {
    if (wahr(e.bestaetigen)) return nein("entwurf", "Ein automatischer Eintrag lässt sich erst bestätigen, wenn er ausgefüllt ist.")
    if (k.entwurfDarf !== true) {
      return nein("nicht_eigen", "Diesen automatischen Eintrag füllt aus, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet.")
    }
    const bleibt = ["fahrzeug_id", "art", "einsatz_id"]
    for (let i = 0; i < bleibt.length; i++) {
      if (hat(e, bleibt[i]) && txt(e[bleibt[i]]) !== txt(a[bleibt[i]])) {
        return nein("unveraenderlich", "Fahrzeug und Einsatz eines automatischen Eintrags bleiben. Für ein anderes Fahrzeug bitte herausnehmen und neu eintragen.")
      }
    }
    const m0 = { id: a.id, korrektur_von: "" }
    for (let i = 0; i < FAHRT_FELDER.length; i++) {
      const f = FAHRT_FELDER[i]
      m0[f] = hat(e, f) && !enthaelt(bleibt, f) ? e[f] : a[f]
    }
    const p0 = pruefeFahrt(m0, Object.assign({}, k, { alt: a }))
    if (istFehler(p0)) return p0
    const w0 = p0.werte
    const fahrerName0 = k.fahrerName !== undefined
      ? einzeilig(k.fahrerName).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt"
      : (w0.fahrer_id === k.wer.id ? werName : "Unbekannt")
    return {
      ok: true,
      setzen: Object.assign({}, w0, {
        korrektur_von: "",
        eingetragen_von: k.wer.id,
        eingetragen_von_name: werName,
        fahrzeug_name: einzeilig(k.fahrzeug && k.fahrzeug.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim() || txt(a.fahrzeug_name),
        fahrer_name: fahrerName0,
        einsatz_nummer: txt(a.einsatz_nummer),
        abgeschlossen_am: fahrtAbgeschlossen(w0, k.fahrzeug) ? pbZeit(k.jetzt) : "",
        bestaetigt_am: "",
        bestaetigt_von: "",
        bestaetigt_von_name: "",
        automatisch: true,
        entwurf: false,
        einsatz_probe: wahr(a.einsatz_probe),
      }),
    }
  }
  const fest = {
    korrektur_von: txt(a.korrektur_von),
    eingetragen_von: txt(a.eingetragen_von),
    eingetragen_von_name: txt(a.eingetragen_von_name),
    automatisch: wahr(a.automatisch),
    entwurf: false,
  }
  if (wahr(e.bestaetigen)) {
    if (!k.wer.verwalten) return nein("bestaetigen_recht", "Bestätigen kann, wer Fahrzeuge verwaltet.")
    if (!fahrtAbgeschlossen(a, k.fahrzeug)) return nein("laeuft", "Eine laufende Fahrt lässt sich nicht bestätigen.")
    for (let i = 0; i < FAHRT_FELDER.length; i++) {
      const f = FAHRT_FELDER[i]
      if (hat(e, f) && !gleichFeld(f, e[f], a[f])) {
        return nein("nur_bestaetigen", "Beim Bestätigen bleiben die Angaben, wie sie sind. Änderungen bitte als Korrektur eintragen.")
      }
    }
    return {
      ok: true,
      setzen: Object.assign({
        fahrzeug_id: txt(a.fahrzeug_id), art: txt(a.art), einsatz_id: txt(a.einsatz_id), zweck: txt(a.zweck), fahrer_id: txt(a.fahrer_id),
        beginn: txt(a.beginn), ende: txt(a.ende), km_beginn: zahl(a.km_beginn), km_ende: zahl(a.km_ende), pumpe_minuten: zahl(a.pumpe_minuten),
        getankt_liter: zahl(a.getankt_liter), adblue_liter: zahl(a.adblue_liter), km_hinweis: txt(a.km_hinweis), km_pruefen: wahr(a.km_pruefen),
        bemerkung: txt(a.bemerkung), korrektur_grund: txt(a.korrektur_grund), nichtig: wahr(a.nichtig),
        fahrzeug_name: txt(a.fahrzeug_name), fahrer_name: txt(a.fahrer_name), einsatz_nummer: txt(a.einsatz_nummer),
        abgeschlossen_am: txt(a.abgeschlossen_am), einsatz_probe: wahr(a.einsatz_probe),
      }, fest, {
        bestaetigt_am: pbZeit(k.jetzt), bestaetigt_von: k.wer.id, bestaetigt_von_name: werName,
      }),
    }
  }
  const ab = zeitMs(a.abgeschlossen_am)
  if (ab !== null && k.jetzt - ab >= GRENZEN.KORREKTUR_FENSTER_H * STUNDE) return nein("abgeschlossen", "Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.")
  const eigen = txt(a.eingetragen_von) === k.wer.id || txt(a.fahrer_id) === k.wer.id
  if (!eigen) {
    return k.wer.verwalten
      ? nein("nur_korrektur", "Änderungen an Fahrten anderer bitte als Korrektur eintragen.")
      : nein("nicht_eigen", "Diese Fahrt kannst du nicht ändern.")
  }
  const sperre = ketteSperre(a, k.vorgaenger, k.wer)
  if (sperre === "bestaetigt") return nein("abgeschlossen", "Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.")
  if (sperre === "verwaltung") return nein("nicht_eigen", TEXT_VERWALTUNG)
  const m = { id: a.id, korrektur_von: a.korrektur_von }
  for (let i = 0; i < FAHRT_FELDER.length; i++) {
    const f = FAHRT_FELDER[i]
    m[f] = hat(e, f) ? e[f] : a[f]
  }
  const p = pruefeFahrt(m, Object.assign({}, k, { alt: a }))
  if (istFehler(p)) return p
  const w = p.werte
  const fahrerName = k.fahrerName !== undefined
    ? einzeilig(k.fahrerName).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt"
    : (w.fahrer_id === txt(a.fahrer_id) ? txt(a.fahrer_name) : "Unbekannt")
  const nummer = w.art !== "einsatz" ? "" : k.einsatzNummer !== undefined ? nummerSauber(k.einsatzNummer) : (w.einsatz_id === txt(a.einsatz_id) ? txt(a.einsatz_nummer) : "")
  return {
    ok: true,
    setzen: Object.assign({}, w, fest, {
      fahrzeug_name: einzeilig(k.fahrzeug && k.fahrzeug.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(),
      fahrer_name: fahrerName,
      einsatz_nummer: nummer,
      einsatz_probe: probeNeu(w.art, w.einsatz_id),
      abgeschlossen_am: txt(a.abgeschlossen_am) || (fahrtAbgeschlossen(w, k.fahrzeug) ? pbZeit(k.jetzt) : ""),
      bestaetigt_am: "",
      bestaetigt_von: "",
      bestaetigt_von_name: "",
    }),
  }
}

function fahrtLoeschen() { return nein("nachweis", "Fahrten sind Nachweise. Bitte als nichtig korrigieren.") }

// ── Automatische Einsatzfahrten (Owner 10.12.2026) ─────────────────────────────────────────────

/**
 * Ein automatischer Entwurf: vom Server angelegt (automatisch, entwurf), noch von niemandem ausgefüllt, nicht
 * bestätigt, nicht aufgehoben. Entwürfe zählen in keiner Kilometer-Prüfung und halten keinen Einsatz. Wer ihn ausfüllt,
 * macht daraus eine normale Fahrt (entwurf false, eingetragen_von gesetzt); automatisch bleibt als Herkunft.
 */
function istEntwurf(f) {
  const x = objektOderLeer(f)
  return wahr(x.automatisch) && wahr(x.entwurf) && !txt(x.bestaetigt_am) && !wahr(x.nichtig)
}

/**
 * Die automatische Einsatzfahrt zu einem Einsatz und einem Fahrzeug: Art Einsatz, Beginn = Alarmzeit (sonst Beginn des
 * Einsatzes, höchstens jetzt), Ende = Einsatzende, falls bekannt und passend (nach dem Beginn, höchstens 72 Stunden,
 * nicht in der Zukunft), ohne Kilometer und ohne Fahrer, unbestätigt. Archivierte Fahrzeuge bekommen keine.
 */
function fahrtEntwurf(einsatz, fahrzeug, jetzt) {
  const ein = objektOderLeer(einsatz)
  const fz = objektOderLeer(fahrzeug)
  const eid = txt(ein.id)
  const fid = txt(fz.id)
  if (!KENNUNG.test(eid) || !KENNUNG.test(fid)) return nein("fehlt", "Einsatz oder Fahrzeug fehlt.")
  if (txt(fz.archiviert)) return nein("fahrzeug_archiviert", "Dieses Fahrzeug ist archiviert.")
  const b0 = einsatzBeginn(ein).ms
  let b = b0 === null ? jetzt : b0
  if (b > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) b = jetzt
  const en = zeitMs(ein.ende_am)
  const ende = en !== null && en > b && en - b <= GRENZEN.FAHRT_MAX_H * STUNDE && en <= jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE ? pbZeit(en) : ""
  return {
    ok: true,
    setzen: {
      fahrzeug_id: fid, fahrzeug_name: einzeilig(fz.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), art: "einsatz", einsatz_id: eid,
      einsatz_nummer: nummerSauber(ein.unit), zweck: "", fahrer_id: "", fahrer_name: "", beginn: pbZeit(b), ende: ende,
      km_beginn: 0, km_ende: 0, pumpe_minuten: 0, getankt_liter: 0, adblue_liter: 0, km_hinweis: "", km_pruefen: false, bemerkung: "",
      korrektur_von: "", korrektur_grund: "", nichtig: false, eingetragen_von: "", eingetragen_von_name: "", abgeschlossen_am: "",
      bestaetigt_am: "", bestaetigt_von: "", bestaetigt_von_name: "", automatisch: true, entwurf: true, einsatz_probe: istProbe(ein),
    },
  }
}

/** Ändert sich der Einsatz (Alarmzeit, Ende, Nummer), zieht ein Entwurf nach: nur die geänderten Felder; sonst leer. */
function entwurfNachfuehren(fahrt, einsatz, jetzt) {
  const f = objektOderLeer(fahrt)
  if (!istEntwurf(f)) return { ok: true, setzen: {} }
  const x = fahrtEntwurf(einsatz, { id: f.fahrzeug_id, name: f.fahrzeug_name }, jetzt)
  if (istFehler(x)) return { ok: true, setzen: {} }
  const aus = {}
  if (zeitMs(x.setzen.beginn) !== zeitMs(f.beginn)) aus.beginn = x.setzen.beginn
  if (zeitMs(x.setzen.ende) !== zeitMs(f.ende)) aus.ende = x.setzen.ende
  if (x.setzen.einsatz_nummer !== txt(f.einsatz_nummer)) aus.einsatz_nummer = x.setzen.einsatz_nummer
  if (x.setzen.einsatz_probe !== wahr(f.einsatz_probe)) aus.einsatz_probe = x.setzen.einsatz_probe
  return { ok: true, setzen: aus }
}

/**
 * Einen automatischen Entwurf herausnehmen (wirklich löschen; danach entsteht er für dieses Paar nicht von selbst neu):
 * nur Entwürfe ohne Korrektur; durch Einsätze verwalten, Fahrzeuge verwalten (Leitung ist beides) oder wer bei diesem
 * Einsatz auf diesem Fahrzeug eingetragen ist (beteiligt). k = { wer: { fuehrung, verwalten }, beteiligt, korrigiert }.
 */
function herausnehmenPruefen(fahrt, k) {
  const f = objektOderLeer(fahrt)
  const kk = objektOderLeer(k)
  const wer = objektOderLeer(kk.wer)
  if (!wahr(f.automatisch)) return nein("nicht_automatisch", "Nur automatische Einträge lassen sich herausnehmen. Andere Fahrten bitte als nichtig korrigieren.")
  if (txt(f.bestaetigt_am)) return nein("bestaetigt", "Diese Fahrt ist bestätigt und bleibt ein Nachweis.")
  if (!istEntwurf(f)) return nein("ausgefuellt", "Dieser Eintrag ist schon ausgefüllt und bleibt im Fahrtenbuch. Bitte als nichtig korrigieren.")
  if (kk.korrigiert === true) return nein("korrigiert", "Zu diesem Eintrag gibt es eine Korrektur; er bleibt im Fahrtenbuch.")
  if (!(wer.fuehrung === true || wer.verwalten === true || kk.beteiligt === true)) {
    return nein("recht", "Herausnehmen kann, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet.")
  }
  return { ok: true, setzen: {} }
}

/** Darf diese Fahrt gelöscht werden (Herausnehmen, Löschen eines Probealarms)? Nur Entwürfe und Fahrten eines Probealarms. */
function fahrtLoeschbar(f) {
  return istEntwurf(f) || wahr(objektOderLeer(f).einsatz_probe)
}

// ── Fahrzeuge (Zwilling von fahrzeuge.ts) ──────────────────────────────────────────────────────

const FAHRZEUG_FELDER = ["name", "funkrufname", "kennzeichen", "art", "standort", "ohne_km", "pumpe", "lager_ort_id", "reihenfolge", "bemerkung", "archiviert"]

/** Anlegen oder Ändern eines Fahrzeugs; k = { alt, jetzt, andere, lagerOrte (Kennung → Name oder null) }. */
function pruefeFahrzeug(eingabe, k) {
  const e = objektOderLeer(eingabe)
  const alt = k.alt || null
  const wert = function (f) { return hat(e, f) ? e[f] : alt ? alt[f] : undefined }

  const name = einzeilig(wert("name"))
  if (!name) return nein("name", "Bitte den Namen des Fahrzeugs eintragen, etwa „HLF 20“.")
  if (name.length > LAENGEN.FAHRZEUG_NAME) return nein("name_lang", "Der Name ist zu lang (höchstens " + LAENGEN.FAHRZEUG_NAME + " Zeichen).")
  const art = txt(wert("art"))
  if (!enthaelt(FAHRZEUG_ARTEN, art)) return nein("art", "Bitte die Art des Fahrzeugs wählen.")
  const funkrufname = einzeilig(wert("funkrufname"))
  if (funkrufname.length > LAENGEN.FUNKRUFNAME) return nein("funkrufname", "Der Funkrufname ist zu lang (höchstens " + LAENGEN.FUNKRUFNAME + " Zeichen).")
  const kennzeichen = kennzeichenSauber(wert("kennzeichen"))
  if (kennzeichen.length > LAENGEN.KENNZEICHEN) return nein("kennzeichen", "Das Kennzeichen ist zu lang (höchstens " + LAENGEN.KENNZEICHEN + " Zeichen).")
  const standort = einzeilig(wert("standort"))
  if (standort.length > LAENGEN.STANDORT) return nein("standort", "Der Standort ist zu lang (höchstens " + LAENGEN.STANDORT + " Zeichen).")
  const bemerkung = mehrzeilig(wert("bemerkung"))
  if (bemerkung.length > LAENGEN.FAHRZEUG_BEMERKUNG) return nein("bemerkung", "Die Bemerkung ist zu lang (höchstens " + LAENGEN.FAHRZEUG_BEMERKUNG + " Zeichen).")
  const reihenfolge = zahl(wert("reihenfolge"))
  if (!Number.isInteger(reihenfolge) || reihenfolge < 0 || reihenfolge > GRENZEN.REIHENFOLGE_MAX) {
    return nein("reihenfolge", "Die Reihenfolge ist eine ganze Zahl von 0 bis " + GRENZEN.REIHENFOLGE_MAX + ".")
  }

  let ortId = einzeilig(wert("lager_ort_id"))
  let ortName = ""
  if (ortId && (k.lagerOrte === null || k.lagerOrte === undefined)) {
    ortId = ""
  } else if (ortId) {
    const bleibt = !!alt && ortId === txt(alt.lager_ort_id)
    if (kennungOk(ortId) && karteHat(k.lagerOrte, ortId)) ortName = einzeilig(k.lagerOrte[ortId]).slice(0, LAENGEN.STANDORT).trim()
    else if (bleibt) ortName = txt(alt.lager_ort_name)
    else return nein("lager_ort", "Der Lager-Ort wurde in deiner Organisation nicht gefunden.")
  }

  const archivWunsch = hat(e, "archiviert") ? !!txt(e.archiviert) && txt(e.archiviert) !== "false" : !!(alt && txt(alt.archiviert))
  const vorher = alt ? txt(alt.archiviert) : ""
  const archiviert = archivWunsch ? (vorher || pbZeit(k.jetzt)) : ""

  if (!archiviert) {
    const s = namensSchluessel(name)
    // Beim Anlegen die gesendete Kennung: Ein erneutes Senden nach verlorener Antwort trifft sonst sich selbst
    const eigeneId = alt ? txt(alt.id) : einzeilig(e.id)
    const andere = k.andere || []
    for (let i = 0; i < andere.length; i++) {
      const x = andere[i]
      if (!x || (eigeneId && txt(x.id) === eigeneId) || txt(x.archiviert)) continue
      if (namensSchluessel(x.name) === s) return nein("name_doppelt", "Ein Fahrzeug mit diesem Namen gibt es schon.")
    }
  }

  return {
    ok: true,
    setzen: {
      name: name, funkrufname: funkrufname, kennzeichen: kennzeichen, art: art, standort: standort,
      ohne_km: wahr(wert("ohne_km")), pumpe: wahr(wert("pumpe")),
      lager_ort_id: ortId, lager_ort_name: ortName, reihenfolge: reihenfolge, bemerkung: bemerkung, archiviert: archiviert,
    },
  }
}

function fahrzeugLoeschen(zahlen) {
  const z = objektOderLeer(zahlen)
  const n = (Number(z.fahrten) || 0) + (Number(z.anwesenheit) || 0) + (Number(z.maengel) || 0)
  if (n > 0) return nein("nachweise", "Auf dieses Fahrzeug verweisen Fahrten, Einsatzzeiten oder Mängel. Bitte archivieren statt löschen.")
  return { ok: true, setzen: {} }
}

// ── Mängel (Zwilling von maengel.ts) ───────────────────────────────────────────────────────────

function mangelErledigt(status) { return txt(status) === "behoben" || txt(status) === "kein_mangel" }
function personName(x) { return einzeilig(x).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt" }

/** Einen Mangel melden; k = { fahrzeug, fahrt, jetzt, wer: {id, name, verwalten} }. */
function neuMangel(eingabe, k) {
  const e = objektOderLeer(eingabe)
  const fz = k.fahrzeug
  if (!fz || !txt(fz.id)) return nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  if (txt(fz.archiviert)) return nein("fahrzeug_archiviert", "Dieses Fahrzeug ist archiviert.")
  const fahrtId = einzeilig(e.fahrt_id)
  if (fahrtId) {
    if (!kennungOk(fahrtId) || !k.fahrt || txt(k.fahrt.id) !== fahrtId || txt(k.fahrt.fahrzeug_id) !== txt(fz.id)) {
      return nein("fahrt", "Die Fahrt zu diesem Mangel wurde nicht gefunden.")
    }
  }
  const beschreibung = mehrzeilig(e.beschreibung)
  if (beschreibung.length < LAENGEN.MANGEL_MIN) return nein("beschreibung", "Bitte den Mangel kurz beschreiben.")
  if (beschreibung.length > LAENGEN.MANGEL_MAX) return nein("beschreibung_lang", "Die Beschreibung ist zu lang (höchstens " + LAENGEN.MANGEL_MAX + " Zeichen).")
  const schwere = txt(e.schwere)
  if (!enthaelt(MANGEL_SCHWERE, schwere)) return nein("schwere", "Bitte angeben, wie schwer der Mangel ist.")
  if (hat(e, "status") && txt(e.status) !== "offen") return nein("status", "Ein neuer Mangel ist offen.")
  const am = pbZeit(k.jetzt)
  const wer = personName(k.wer.name)
  return {
    ok: true,
    setzen: {
      fahrzeug_id: txt(fz.id),
      fahrzeug_name: einzeilig(fz.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(),
      fahrt_id: fahrtId,
      beschreibung: beschreibung,
      schwere: schwere,
      status: "offen",
      gemeldet_von: k.wer.id,
      gemeldet_von_name: wer,
      bearbeitet_von: "",
      bearbeitet_von_name: "",
      erledigt_am: "",
      notiz: "",
      verlauf: [{ am: am, wer_id: k.wer.id, wer_name: wer, status: "offen", schwere: schwere }],
    },
  }
}

/** Einen Mangel bearbeiten (nur Fahrzeuge verwalten); k = { jetzt, wer: {id, name, verwalten} }. */
function aenderungMangel(alt, eingabe, k) {
  const e = objektOderLeer(eingabe)
  const a = objektOderLeer(alt)
  if (!k.wer.verwalten) return nein("recht", "Mängel bearbeitet, wer Fahrzeuge verwaltet.")
  const fix = ["organization_id", "fahrzeug_id", "fahrt_id", "gemeldet_von", "gemeldet_von_name", "fahrzeug_name"]
  for (let i = 0; i < fix.length; i++) {
    if (hat(e, fix[i]) && txt(e[fix[i]]) !== txt(a[fix[i]])) return nein("unveraenderlich", "Fahrzeug, Fahrt und Meldung eines Mangels lassen sich nicht ändern.")
  }
  if (hat(e, "beschreibung") && mehrzeilig(e.beschreibung) !== mehrzeilig(a.beschreibung)) {
    return nein("unveraenderlich", "Die Beschreibung eines Mangels bleibt, wie sie gemeldet wurde. Ergänzungen bitte in die Notiz.")
  }
  const statusAlt = enthaelt(MANGEL_STATUS, txt(a.status)) ? txt(a.status) : "offen"
  const schwereAlt = enthaelt(MANGEL_SCHWERE, txt(a.schwere)) ? txt(a.schwere) : "gering"
  const status = hat(e, "status") ? txt(e.status) : statusAlt
  if (!enthaelt(MANGEL_STATUS, status)) return nein("status", "Unbekannter Status.")
  const schwere = hat(e, "schwere") ? txt(e.schwere) : schwereAlt
  if (!enthaelt(MANGEL_SCHWERE, schwere)) return nein("schwere", "Bitte angeben, wie schwer der Mangel ist.")
  const notiz = hat(e, "notiz") ? mehrzeilig(e.notiz) : mehrzeilig(a.notiz)
  if (notiz.length > LAENGEN.MANGEL_NOTIZ) return nein("notiz", "Die Notiz ist zu lang (höchstens " + LAENGEN.MANGEL_NOTIZ + " Zeichen).")

  const am = pbZeit(k.jetzt)
  const wer = personName(k.wer.name)
  const verlaufAlt = jsonListe(a.verlauf)
  const geaendert = status !== statusAlt || schwere !== schwereAlt
  const bisher = {
    fahrzeug_id: txt(a.fahrzeug_id), fahrzeug_name: txt(a.fahrzeug_name), fahrt_id: txt(a.fahrt_id), beschreibung: txt(a.beschreibung),
    schwere: schwereAlt, status: statusAlt,
    gemeldet_von: txt(a.gemeldet_von), gemeldet_von_name: txt(a.gemeldet_von_name),
    bearbeitet_von: txt(a.bearbeitet_von), bearbeitet_von_name: txt(a.bearbeitet_von_name),
    erledigt_am: txt(a.erledigt_am), notiz: mehrzeilig(a.notiz), verlauf: verlaufAlt,
  }
  if (!geaendert && notiz === mehrzeilig(a.notiz)) return { ok: true, setzen: bisher }
  const eintrag = { am: am, wer_id: k.wer.id, wer_name: wer, status: status }
  if (schwere !== schwereAlt) {
    eintrag.schwere = schwere
    eintrag.schwere_vorher = schwereAlt
  }
  const erledigtAm = mangelErledigt(status) ? (mangelErledigt(statusAlt) && txt(a.erledigt_am) ? txt(a.erledigt_am) : am) : ""
  return {
    ok: true,
    setzen: Object.assign({}, bisher, {
      schwere: schwere,
      status: status,
      notiz: notiz,
      bearbeitet_von: k.wer.id,
      bearbeitet_von_name: wer,
      erledigt_am: erledigtAm,
      verlauf: geaendert ? verlaufAlt.concat([eintrag]).slice(-GRENZEN.VERLAUF_MAX) : verlaufAlt,
    }),
  }
}

function mangelLoeschen() { return nein("nachweis", "Mängel lassen sich nicht löschen. Bitte als „kein Mangel“ oder „behoben“ abschließen.") }

// ── Bericht (Zwilling von bericht.ts) ──────────────────────────────────────────────────────────

const BERICHT_ZEILEN = [
  ["strasse", LAENGEN.STRASSE, "Die Straße"],
  ["hausnummer", LAENGEN.HAUSNUMMER, "Die Hausnummer"],
  ["plz", LAENGEN.PLZ, "Die Postleitzahl"],
  ["ort", LAENGEN.ORT, "Der Ort"],
  ["ortsteil", LAENGEN.ORTSTEIL, "Der Ortsteil"],
  ["objekt", LAENGEN.OBJEKT, "Das Objekt"],
  ["ort_zusatz", LAENGEN.ORT_ZUSATZ, "Der Zusatz zum Ort"],
]
const BERICHT_TEXTE = [
  ["lage", LAENGEN.LAGE, "Die Lage"],
  ["massnahmen", LAENGEN.MASSNAHMEN, "Die Maßnahmen"],
]
const BERICHT_ZEITEN = ["ausgerueckt_am", "eingetroffen_am", "einsatzbereit_am"]

/** Anlegen oder Ändern eines Berichts; k = { alt, einsatzDa, schonEiner, jetzt, wer: {id, name} }. */
function pruefeBericht(eingabe, k) {
  const e = objektOderLeer(eingabe)
  const alt = k.alt || null
  const wert = function (f) { return hat(e, f) ? e[f] : alt ? alt[f] : undefined }

  const einsatzId = alt ? txt(alt.einsatz_id) : einzeilig(e.einsatz_id)
  if (alt && hat(e, "einsatz_id") && txt(e.einsatz_id) !== einsatzId) return nein("unveraenderlich", "Ein Bericht bleibt bei seinem Einsatz.")
  if (!kennungOk(einsatzId) || !k.einsatzDa) return nein("einsatz", "Der Einsatz wurde in deiner Organisation nicht gefunden.")
  if (k.schonEiner) return nein("schon_einer", "Zu diesem Einsatz gibt es schon einen Bericht.")

  const aus = { einsatz_id: einsatzId }
  for (let i = 0; i < BERICHT_ZEILEN.length; i++) {
    const z = BERICHT_ZEILEN[i]
    const s = einzeilig(wert(z[0]))
    if (s.length > z[1]) return nein(z[0], z[2] + " ist zu lang (höchstens " + z[1] + " Zeichen).")
    aus[z[0]] = s
  }
  for (let i = 0; i < BERICHT_TEXTE.length; i++) {
    const z = BERICHT_TEXTE[i]
    const s = mehrzeilig(wert(z[0]))
    if (s.length > z[1]) return nein(z[0], z[2] + " ist zu lang (höchstens " + z[1] + " Zeichen).")
    aus[z[0]] = s
  }

  const altText = alt ? mehrzeilig(alt.adresse_alt) : ""
  const adresseAlt = hat(e, "adresse_alt") ? mehrzeilig(e.adresse_alt) : altText
  if (adresseAlt !== "" && adresseAlt !== altText) return nein("adresse_alt", "Die frühere Adresse lässt sich nur leeren. Bitte den Einsatzort in die Felder eintragen.")
  aus.adresse_alt = adresseAlt

  const breite = zahl(wert("breite"))
  const laenge = zahl(wert("laenge"))
  if (!isFinite(breite) || !isFinite(laenge)) return nein("koordinaten", "Die Koordinaten sind keine Zahlen.")
  if ((breite === 0) !== (laenge === 0)) return nein("koordinaten", "Bitte beide Koordinaten eintragen oder beide leer lassen.")
  if (breite < -90 || breite > 90 || laenge < -180 || laenge > 180) return nein("koordinaten", "Die Koordinaten liegen außerhalb der Grenzen.")
  aus.breite = breite
  aus.laenge = laenge

  for (let i = 0; i < BERICHT_ZEITEN.length; i++) {
    const f = BERICHT_ZEITEN[i]
    const roh = txt(wert(f)).trim()
    if (!roh) { aus[f] = ""; continue }
    const ms = zeitMs(roh)
    if (ms === null) return nein(f, "Eine Zeit im Bericht ist kein gültiger Zeitpunkt.")
    if (ms > k.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein(f, "Eine Zeit im Bericht liegt in der Zukunft.")
    aus[f] = pbZeit(ms)
  }

  aus.bearbeitet_von = k.wer.id
  aus.bearbeitet_von_name = einzeilig(k.wer.name).slice(0, LAENGEN.PERSON_NAME).trim() || "Unbekannt"
  return { ok: true, setzen: aus }
}

// ── Einstellungen der Organisation, Standortprüfung (Owner 10.12.2026; Zwilling von einstellungen.ts) ─────

/** Zahl als Koordinate (Zahl oder Text mit Punkt oder Komma) in den Grenzen; sonst null. Leer ist keine Koordinate. */
function koordinate(x, grenze) {
  if (x === null || x === undefined || x === "" || typeof x === "boolean") return null
  const n = typeof x === "number" ? x : zahl(x)
  return isFinite(n) && Math.abs(n) <= grenze ? n : null
}

/**
 * Einstellungen aus dem Datensatz (einsatz_einstellungen) oder der Vorgabe (kein Datensatz: Modus „selbst“,
 * Standortprüfung aus, FE2 aus). Ungültige Standorte fallen weg; die Prüfung ist nur mit Standort an. Der Hash des
 * FE2-Schlüssels kommt nie heraus, nur ob der Eingang an ist.
 */
function einstellungenAusDatensatz(rec) {
  const r = objektOderLeer(rec)
  const modus = enthaelt(MODI, txt(r.modus)) ? txt(r.modus) : "selbst"
  const roh = listeRoh(r.standorte) || []
  const standorte = []
  for (let i = 0; i < roh.length && standorte.length < GRENZEN.GEO_STANDORTE_MAX; i++) {
    const x = roh[i]
    if (!x || typeof x !== "object" || Array.isArray(x)) continue
    const name = einzeilig(x.name).slice(0, LAENGEN.GEO_NAME).trim()
    const lat = koordinate(x.lat, 90)
    const lng = koordinate(x.lng, 180)
    const radius = zahl(x.radius)
    if (!name || lat === null || lng === null) continue
    if (!(Number.isInteger(radius) && radius >= GRENZEN.GEO_RADIUS_MIN && radius <= GRENZEN.GEO_RADIUS_MAX)) continue
    standorte.push({ name: name, lat: lat, lng: lng, radius: radius })
  }
  const letzte = zeitMs(r.fe2_letzte_am)
  const erzeugt = zeitMs(r.fe2_erzeugt_am)
  return {
    modus: modus,
    geofence: { an: wahr(r.geofence_an) && standorte.length > 0, standorte: standorte },
    fe2: {
      an: wahr(r.fe2_an) && /^[0-9a-f]{64}$/.test(txt(r.fe2_hash)),
      erzeugt_am: erzeugt === null ? "" : pbZeit(erzeugt),
      letzte_am: letzte === null ? "" : pbZeit(letzte),
      letzte_ergebnis: einzeilig(r.fe2_letzte_ergebnis).slice(0, 60).trim(),
    },
  }
}

/**
 * Antwort der Route GET /api/responda/einsatzdoku/einstellungen: Mitglieder bekommen die Standorte ohne Koordinaten
 * (Name und Radius) und nichts über FE2; Leitung und Supervisor (voll) alles außer dem Schlüssel.
 */
function einstellungenFuerAnsicht(einst, voll) {
  const e = objektOderLeer(einst)
  const g = objektOderLeer(e.geofence)
  const f = objektOderLeer(e.fe2)
  const roh = Array.isArray(g.standorte) ? g.standorte : []
  const standorte = []
  for (let i = 0; i < roh.length; i++) {
    const s = objektOderLeer(roh[i])
    standorte.push(voll === true ? { name: txt(s.name), radius: zahl(s.radius), lat: zahl(s.lat), lng: zahl(s.lng) } : { name: txt(s.name), radius: zahl(s.radius) })
  }
  return {
    modus: enthaelt(MODI, txt(e.modus)) ? txt(e.modus) : "selbst",
    geofence: { an: wahr(g.an) && standorte.length > 0, standorte: standorte },
    fe2: voll === true ? { an: wahr(f.an), erzeugt_am: txt(f.erzeugt_am), letzte: { am: txt(f.letzte_am), ergebnis: txt(f.letzte_ergebnis) } } : null,
    darf_einstellen: voll === true,
  }
}

/**
 * Einstellungen speichern (Leitung, Supervisor): alt = einstellungenAusDatensatz, eingabe = { modus?, geofence?:
 * { an?, standorte? } }; nicht Gesendetes bleibt. Standorte: Name 1 bis 60 Zeichen, eindeutig (ohne Rücksicht auf
 * Groß/Klein), Breite −90 bis 90, Länge −180 bis 180 (nicht beide 0), Radius ganze Meter 50 bis 5000 (leer: 300),
 * höchstens 10; eingeschaltet nur mit mindestens einem Standort. Koordinaten auf sechs Stellen (rund 10 cm).
 */
function einstellungenPruefen(alt, eingabe) {
  const e = objektOderLeer(eingabe)
  const a = objektOderLeer(alt)
  const ag = objektOderLeer(a.geofence)
  const modus = hat(e, "modus") ? txt(e.modus) : (enthaelt(MODI, txt(a.modus)) ? txt(a.modus) : "selbst")
  if (!enthaelt(MODI, modus)) return nein("modus", "Bitte wählen, wer die Anwesenheit einträgt.")
  if (hat(e, "geofence") && (!e.geofence || typeof e.geofence !== "object" || Array.isArray(e.geofence))) return nein("geofence", "Die Standortprüfung ist nicht lesbar.")
  const g = hat(e, "geofence") ? e.geofence : {}
  const an = hat(g, "an") ? wahr(g.an) : wahr(ag.an)
  const roh = hat(g, "standorte") ? listeRoh(g.standorte) : (Array.isArray(ag.standorte) ? ag.standorte : [])
  if (roh === null) return nein("standorte", "Die Standorte sind keine Liste.")
  if (roh.length > GRENZEN.GEO_STANDORTE_MAX) return nein("standorte", "Höchstens " + GRENZEN.GEO_STANDORTE_MAX + " Standorte.")
  const standorte = []
  const namen = []
  for (let i = 0; i < roh.length; i++) {
    const x = roh[i]
    if (!x || typeof x !== "object" || Array.isArray(x)) return nein("standort", "Ein Standort ist nicht lesbar.")
    const name = einzeilig(x.name)
    if (!name) return nein("standort_name", "Bitte jedem Standort einen Namen geben, etwa „Gerätehaus“.")
    if (name.length > LAENGEN.GEO_NAME) return nein("standort_name", "Der Name eines Standorts ist zu lang (höchstens " + LAENGEN.GEO_NAME + " Zeichen).")
    if (enthaelt(namen, name.toLowerCase())) return nein("standort_name", "Zwei Standorte haben denselben Namen.")
    namen.push(name.toLowerCase())
    const lat = koordinate(x.lat, 90)
    const lng = koordinate(x.lng, 180)
    if (lat === null) return nein("standort_lat", "Die Breite eines Standorts ist keine Zahl von −90 bis 90.")
    if (lng === null) return nein("standort_lng", "Die Länge eines Standorts ist keine Zahl von −180 bis 180.")
    if (lat === 0 && lng === 0) return nein("standort_lat", "Breite und Länge 0 liegen im Meer. Bitte den Standort prüfen.")
    const r0 = x.radius === undefined || x.radius === null || txt(x.radius).trim() === "" ? GRENZEN.GEO_RADIUS_VORGABE : zahl(x.radius)
    if (!(Number.isInteger(r0) && r0 >= GRENZEN.GEO_RADIUS_MIN && r0 <= GRENZEN.GEO_RADIUS_MAX)) {
      return nein("standort_radius", "Der Radius ist eine ganze Zahl von " + GRENZEN.GEO_RADIUS_MIN + " bis " + GRENZEN.GEO_RADIUS_MAX + " Metern.")
    }
    standorte.push({ name: name, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, radius: r0 })
  }
  if (an && !standorte.length) return nein("standorte", "Für die Standortprüfung bitte mindestens einen Standort eintragen, etwa das Gerätehaus.")
  return { ok: true, setzen: { modus: modus, geofence_an: an, standorte: standorte } }
}

/** Entfernung zweier Punkte in Metern (Haversine, mittlerer Erdradius), auf 0,1 m. */
function entfernungM(a, b) {
  const x = objektOderLeer(a)
  const y = objektOderLeer(b)
  const rad = Math.PI / 180
  const f1 = zahl(x.lat) * rad
  const f2 = zahl(y.lat) * rad
  const df = (zahl(y.lat) - zahl(x.lat)) * rad
  const dl = (zahl(y.lng) - zahl(x.lng)) * rad
  const h = Math.sin(df / 2) * Math.sin(df / 2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2)
  const d = 2 * 6371008.8 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)))
  return Math.round(d * 10) / 10
}

const TEXT_STANDORT_FEHLT = "In deiner Organisation trägt man sich nur am Standort ein (etwa im Gerätehaus). Dafür braucht Responda einmal den Standort deines Geräts. Bitte die Standortfreigabe erlauben und erneut versuchen."

/**
 * Standortprüfung beim eigenen Eintrag (Owner 10.12.2026): einst = einstellungenAusDatensatz, standort = { lat, lng,
 * genauigkeit } vom Gerät (aus dem Body, auch als JSON-Text). Aus: { ok, im_bereich: false, standort: "" }. An: im
 * Bereich, wenn die Entfernung zu einem Standort höchstens Radius plus Genauigkeit ist (Genauigkeit höchstens 100 m;
 * fehlt sie, zählt 0); dann der Name des nächsten Standorts. Die Position selbst gibt die Prüfung nie zurück. Das
 * Gerät meldet seinen Standort selbst: eine Hürde, kein Beweis.
 */
function geofencePruefen(einst, standort) {
  const g = objektOderLeer(objektOderLeer(einst).geofence)
  const orte = Array.isArray(g.standorte) ? g.standorte : []
  if (!wahr(g.an) || !orte.length) return { ok: true, im_bereich: false, standort: "" }
  let s = standort
  if (typeof s === "string") {
    try { s = JSON.parse(s) } catch (err) { s = null }
  }
  if (!s || typeof s !== "object" || Array.isArray(s)) return nein("standort_fehlt", TEXT_STANDORT_FEHLT)
  const lat = koordinate(s.lat, 90)
  const lng = koordinate(s.lng, 180)
  if (lat === null || lng === null || (lat === 0 && lng === 0)) return nein("standort_fehlt", TEXT_STANDORT_FEHLT)
  let gen = s.genauigkeit === undefined || s.genauigkeit === null || s.genauigkeit === "" ? 0 : zahl(s.genauigkeit)
  if (!isFinite(gen) || gen < 0) gen = 0
  const zugabe = Math.min(gen, GRENZEN.GEO_GENAUIGKEIT_MAX)
  let bester = null
  let besterAbstand = Infinity
  let knapp = false
  for (let i = 0; i < orte.length; i++) {
    const o = objektOderLeer(orte[i])
    const d = entfernungM({ lat: lat, lng: lng }, o)
    const r = zahl(o.radius)
    if (d <= r + zugabe) {
      if (d - r < besterAbstand) { bester = o; besterAbstand = d - r }
    } else if (gen > GRENZEN.GEO_GENAUIGKEIT_MAX && d <= r + gen) {
      knapp = true
    }
  }
  if (bester) return { ok: true, im_bereich: true, standort: einzeilig(bester.name).slice(0, LAENGEN.GEO_NAME).trim() }
  if (knapp) return nein("standort_ungenau", "Der Standort deines Geräts ist zu ungenau. Bitte die genaue Ortung einschalten oder kurz ins Freie gehen und erneut versuchen.")
  return nein("standort_aussen", "Du bist nicht am Standort deiner Organisation. Selbst eintragen geht in deiner Organisation nur dort (etwa im Gerätehaus). Bitte dort erneut versuchen oder an jemanden wenden, der Einsätze verwaltet.")
}

// ── Alarm-Eingang aus FE2 und Probealarm (Owner 10.12.2026; Zwilling von alarm.ts) ─────────────────────────

/** Vergleichsschlüssel für Fahrzeuge (Funkrufname oder Name): ohne Groß/Klein, Leerraum, Binde-, Schräg- und Unterstriche. */
function fahrzeugSchluessel(x) { return namensSchluessel(x) }

/** Wert eines Parameters von FE2 (Text; bei mehrfacher Angabe der erste). Ein nicht ersetzter Platzhalter („&STICHW&“) ist leer. */
function fe2Wert(x) {
  let v = x
  if (Array.isArray(v)) v = v.length ? v[0] : ""
  const s = txt(v)
  return /^&[A-Za-z0-9_]+&$/.test(s.trim()) ? "" : s
}

/** Fahrzeuge aus FE2 (&EINSATZMITTEL_EIGENE&): getrennt durch Komma, Semikolon oder Zeilenumbruch; je einmal, höchstens 30. */
function fahrzeugTexte(roh) {
  const teile = fe2Wert(roh).split(/[,;\n\r]+/)
  const aus = []
  const schon = []
  for (let i = 0; i < teile.length && aus.length < GRENZEN.ALARM_FAHRZEUGE_MAX; i++) {
    const t = einzeilig(fe2Wert(teile[i])).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
    const k = fahrzeugSchluessel(t)
    if (!t || !k || enthaelt(schon, k)) continue
    schon.push(k)
    aus.push(t)
  }
  return aus
}

/** Datum (TT.MM.JJJJ, TT.MM.JJ oder JJJJ-MM-TT) und Uhrzeit (HH:MM oder HH:MM:SS) deutscher Zeit als UTC-Millisekunden; sonst null. */
function alarmZeit(datum, zeit) {
  const d0 = einzeilig(fe2Wert(datum))
  const z = /^([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?$/.exec(einzeilig(fe2Wert(zeit)))
  let jahr = 0
  let monat = 0
  let tag = 0
  const d = /^([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{2}|[0-9]{4})$/.exec(d0)
  const iso = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(d0)
  if (d) {
    jahr = Number(d[3]) + (d[3].length === 2 ? 2000 : 0)
    monat = Number(d[2])
    tag = Number(d[1])
  } else if (iso) {
    jahr = Number(iso[1])
    monat = Number(iso[2])
    tag = Number(iso[3])
  } else {
    return null
  }
  if (!z) return null
  const h = Number(z[1])
  const mi = Number(z[2])
  const se = Number(z[3] || 0)
  if (monat < 1 || monat > 12 || tag < 1 || tag > tageImMonat(jahr, monat) || h > 23 || mi > 59 || se > 59) return null
  const ms = berlinZuUtc(vier(jahr) + "-" + zwei(monat) + "-" + zwei(tag), h * 60 + mi)
  return isFinite(ms) ? ms + se * 1000 : null
}

/**
 * Parameter eines Alarms lesen (FE2 und Probealarm, derselbe Weg): nummer, stichwort, fahrzeuge, datum, zeit.
 * Ohne lesbare Zeit oder mehr als 10 Minuten in der Zukunft gilt die Zeit des Servers; älter als 30 Tage: abgelehnt.
 * Weder Nummer noch Stichwort noch Fahrzeuge: abgelehnt. Eine Adresse liest diese Rechnung nie (alarmAdresse).
 */
function alarmLesen(p, jetzt) {
  const o = objektOderLeer(p)
  const nummer = nummerSauber(fe2Wert(o.nummer))
  const stichwort = einzeilig(fe2Wert(o.stichwort)).slice(0, LAENGEN.ALARM_STICHWORT).trim()
  const fahrzeuge = fahrzeugTexte(o.fahrzeuge)
  if (!nummer && !stichwort && !fahrzeuge.length) return nein("leer", "Der Alarm enthält weder Nummer noch Stichwort noch Fahrzeuge.")
  let ms = alarmZeit(o.datum, o.zeit)
  let quelle = "alarm"
  if (ms === null || ms > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) {
    ms = jetzt
    quelle = "server"
  }
  if (jetzt - ms > GRENZEN.ALARM_ALT_TAGE * TAG) return nein("zu_alt", "Der Alarm liegt mehr als " + GRENZEN.ALARM_ALT_TAGE + " Tage zurück.")
  return { ok: true, alarm: { nummer: nummer, stichwort: stichwort, fahrzeuge: fahrzeuge, alarm_am: genauText(ms), zeit_quelle: quelle } }
}

/**
 * Fahrzeuge aus dem Alarm den Fahrzeugen der Organisation zuordnen: über den Funkrufnamen, sonst den Namen (je ohne
 * Groß/Klein, Leerzeichen und Bindestriche). Nur ein eindeutiger Treffer unter den nicht archivierten zählt; alles
 * andere bleibt als Text (unbekannt). fahrzeuge: [{ id, name, funkrufname, archiviert }].
 */
function fahrzeugeZuordnen(texte, fahrzeuge) {
  const liste = []
  const roh = Array.isArray(fahrzeuge) ? fahrzeuge : []
  for (let i = 0; i < roh.length; i++) {
    const f = roh[i]
    if (f && typeof f === "object" && KENNUNG.test(txt(f.id)) && !txt(f.archiviert)) liste.push(f)
  }
  const treffer = function (feld, k) {
    const aus = []
    for (let i = 0; i < liste.length; i++) if (fahrzeugSchluessel(liste[i][feld]) === k) aus.push(liste[i])
    return aus
  }
  const zugeordnet = []
  const unbekannt = []
  const ids = []
  const schon = []
  const t0 = Array.isArray(texte) ? texte : []
  for (let i = 0; i < t0.length; i++) {
    const t = einzeilig(t0[i]).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
    const k = fahrzeugSchluessel(t)
    if (!t || !k) continue
    let tr = treffer("funkrufname", k)
    if (!tr.length) tr = treffer("name", k)
    if (tr.length === 1) {
      const f = tr[0]
      if (!enthaelt(ids, f.id)) {
        ids.push(f.id)
        zugeordnet.push({ id: f.id, name: einzeilig(f.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), funkrufname: einzeilig(f.funkrufname).slice(0, LAENGEN.FUNKRUFNAME).trim() })
      }
    } else if (!enthaelt(schon, k)) {
      schon.push(k)
      unbekannt.push(t)
    }
  }
  return { zugeordnet: zugeordnet, unbekannt: unbekannt }
}

/** Schlüssel zum Vergleichen von Einsatznummern: klein, ohne Leerzeichen („2026 - 17“ = „2026-17“). */
function alarmNummerSchluessel(x) { return einzeilig(x).toLowerCase().replace(/ /g, "") }

/**
 * Nummer eines Probealarms: beginnt immer mit „PROBE-“ (Durchsicht 11.12.2026: Eine Probe mit der Nummer eines späteren
 * echten Einsatzes zog Protokolle und Alamos auf sich). „17“ wird „PROBE-17“, „probe 17“ wird „PROBE-17“; ohne Rest "".
 */
function probeNummerAus(roh) {
  const n = nummerSauber(roh)
  const rest = n.replace(/^probe[\s-]*/i, "").trim()
  return rest ? nummerSauber("PROBE-" + rest) : ""
}

/**
 * Was ein Alarm am Einsatz tut (FE2 und Probealarm): Gleiche Nummer (in 60 Tagen um die Alarmzeit) ist derselbe Einsatz,
 * dann kommen nur neue Fahrzeuge dazu (und ein fehlendes Stichwort). Ein Probealarm trifft nur Proben, FE2 nur echte
 * Einsätze; die Nummer eines echten Einsatzes ist für eine Probe belegt. Die Nummer einer Probe beginnt immer mit
 * „PROBE-“ (probeNummerAus). Ohne Nummer vergibt der Server
 * „FE2-JJJJMMTT-HHMM“ bzw. „PROBE-…“ (deutsche Zeit); dieselbe Minute mit demselben Stichwort ist derselbe Einsatz,
 * ein anderes Stichwort bekommt „-2“, „-3“ usw.
 * kandidaten: Einsätze der Organisation (id, unit, keyword, alarm_am, datum, herkunft, einsatz_fahrzeuge).
 * Ergebnis: { ok, aktion: neu | ergaenzen | gleich, id, setzen, fahrzeug_ids } (fahrzeug_ids: alle zugeordneten am Einsatz).
 */
function alarmPlan(alarm, zuordnung, kandidaten, herkunft) {
  const a = objektOderLeer(alarm)
  const z = objektOderLeer(zuordnung)
  if (herkunft !== "fe2" && herkunft !== "probe") return nein("herkunft", "Unbekannte Herkunft des Alarms.")
  const probe = herkunft === "probe"
  const ms = zeitMs(a.alarm_am)
  if (ms === null) return nein("zeit", "Die Alarmzeit ist nicht lesbar.")
  const eigene = probe ? probeNummerAus(a.nummer) : nummerSauber(a.nummer)
  const t = berlinTeile(ms)
  const basis = eigene || ((probe ? "PROBE-" : "FE2-") + t.jahr + zwei(t.monat) + zwei(t.tagImMonat) + "-" + zwei(t.stunde) + zwei(t.minute))
  const stichwort = einzeilig(a.stichwort).slice(0, LAENGEN.ALARM_STICHWORT).trim()
  const neue = []
  const zg = Array.isArray(z.zugeordnet) ? z.zugeordnet : []
  for (let i = 0; i < zg.length; i++) {
    const f = objektOderLeer(zg[i])
    neue.push({ id: txt(f.id), name: txt(f.name), funkrufname: txt(f.funkrufname), quelle: "alarm" })
  }
  const ub = Array.isArray(z.unbekannt) ? z.unbekannt : []
  for (let i = 0; i < ub.length; i++) neue.push({ id: "", text: txt(ub[i]), quelle: "alarm" })
  const k0 = Array.isArray(kandidaten) ? kandidaten : []
  let treffer = null
  let trefferMs = -Infinity
  let belegt = false
  const nummern = []
  for (let i = 0; i < k0.length; i++) {
    const k = objektOderLeer(k0[i])
    const kb = einsatzBeginn(k).ms
    if (kb === null || Math.abs(kb - ms) > GRENZEN.ALARM_GLEICH_TAGE * TAG) continue
    const kn = alarmNummerSchluessel(k.unit)
    nummern.push(kn)
    if (kn !== alarmNummerSchluessel(basis)) continue
    if (istProbe(k) !== probe) { belegt = true; continue }
    if (!eigene && namensSchluessel(k.keyword) !== namensSchluessel(stichwort)) continue
    if (kb > trefferMs || (kb === trefferMs && txt(k.id) > txt(treffer.id))) { treffer = k; trefferMs = kb }
  }
  if (!treffer && probe && belegt && eigene) return nein("nummer_belegt", "Diese Nummer gehört zu einem echten Einsatz. Bitte eine andere Nummer wählen oder das Feld leer lassen.")
  const ids = function (liste) {
    const aus = []
    for (let i = 0; i < liste.length; i++) if (liste[i].id) aus.push(liste[i].id)
    return aus
  }
  if (treffer) {
    const bisher = einsatzFahrzeugeLesen(treffer.einsatz_fahrzeuge)
    const liste = einsatzFahrzeugeLesen(bisher.concat(neue))
    const setzen = {}
    if (JSON.stringify(liste) !== JSON.stringify(bisher)) setzen.einsatz_fahrzeuge = liste
    if (!einzeilig(treffer.keyword) && stichwort) setzen.keyword = stichwort
    return { ok: true, aktion: Object.keys(setzen).length ? "ergaenzen" : "gleich", id: txt(treffer.id), setzen: setzen, fahrzeug_ids: ids(liste) }
  }
  let nummer = basis
  if (!eigene) {
    for (let n = 2; enthaelt(nummern, alarmNummerSchluessel(nummer)) && n < 100; n++) nummer = basis + "-" + n
  }
  const liste = einsatzFahrzeugeLesen(neue)
  return {
    ok: true,
    aktion: "neu",
    id: "",
    setzen: {
      unit: nummer, keyword: stichwort, alarm_am: genauText(ms), datum: genauText(ms), status: "aktiv", herkunft: herkunft,
      einsatz_fahrzeuge: liste, fahrt_merker: [],
    },
    fahrzeug_ids: ids(liste),
  }
}

/** Felder einer Adresse im POST-Body des Alarms (nie über GET); kommen nur in den Einsatzbericht. */
const ALARM_ADRESSE = [
  ["strasse", LAENGEN.STRASSE],
  ["hausnummer", LAENGEN.HAUSNUMMER],
  ["plz", LAENGEN.PLZ],
  ["ort", LAENGEN.ORT],
  ["ortsteil", LAENGEN.ORTSTEIL],
  ["objekt", LAENGEN.OBJEKT],
  ["adresse", LAENGEN.ADRESSE_ALT],
]

/** Nennt die Anfrage eine Adresse (ein Feld aus ALARM_ADRESSE mit Inhalt)? Bei GET wird sie nie übernommen. */
function nenntAdresse(o) {
  const x = objektOderLeer(o)
  for (let i = 0; i < ALARM_ADRESSE.length; i++) if (einzeilig(fe2Wert(x[ALARM_ADRESSE[i][0]]))) return true
  return false
}

/**
 * Adresse aus dem POST-Body für den Einsatzbericht: Straße, Hausnummer, PLZ, Ort, Ortsteil, Objekt (gekürzt auf die
 * Längen des Berichts) und eine freie Adresse („adresse“, in adresse_alt). Ohne Angaben: null.
 */
function alarmAdresse(body) {
  const o = objektOderLeer(body)
  const aus = {}
  let da = false
  for (let i = 0; i < ALARM_ADRESSE.length; i++) {
    const f = ALARM_ADRESSE[i]
    const s = einzeilig(fe2Wert(o[f[0]])).slice(0, f[1]).trim()
    aus[f[0] === "adresse" ? "adresse_alt" : f[0]] = s
    if (s) da = true
  }
  return da ? aus : null
}

/** Ein Schlüssel für den FE2-Eingang: 32 Zeichen aus Buchstaben und Ziffern. */
function schluesselFormat(x) { return typeof x === "string" && /^[A-Za-z0-9]{32}$/.test(x) }

/** Adresse für FE2 (Plugin „URL öffnen“) mit den Platzhaltern; ohne Schlüssel steht „SCHLÜSSEL“ darin. */
function fe2Vorlage(schluessel) {
  const teile = []
  for (let i = 0; i < FE2_PARAMETER.length; i++) teile.push(FE2_PARAMETER[i][0] + "=" + FE2_PARAMETER[i][1])
  return "/api/responda/alarm/" + (schluesselFormat(schluessel) ? schluessel : "SCHLÜSSEL") + "?" + teile.join("&")
}

/**
 * Bremse: höchstens grenze Anfragen je Fenster (Millisekunden). stand = { start, n } (oder JSON-Text) aus dem Speicher
 * des Servers; Ergebnis { erlaubt, stand } mit dem neuen Stand zum Zurückschreiben.
 */
function bremse(stand, jetzt, grenze, fenster) {
  let s = stand
  if (typeof s === "string") {
    try { s = JSON.parse(s) } catch (err) { s = null }
  }
  const o = objektOderLeer(s)
  let start = typeof o.start === "number" ? o.start : NaN
  let n = typeof o.n === "number" && isFinite(o.n) && o.n >= 0 ? Math.floor(o.n) : 0
  if (!isFinite(start) || start > jetzt || jetzt - start >= fenster) {
    start = jetzt
    n = 0
  }
  if (n >= grenze) return { erlaubt: false, stand: { start: start, n: n } }
  return { erlaubt: true, stand: { start: start, n: n + 1 } }
}

/** Eine gezählte Anfrage zurückgeben (eine schon bekannte Meldung zählt nicht): n um eins kleiner; unlesbar: null. */
function bremseErstatten(stand) {
  let s = stand
  if (typeof s === "string") {
    try { s = JSON.parse(s) } catch (err) { s = null }
  }
  const o = objektOderLeer(s)
  if (typeof o.start !== "number" || !isFinite(o.start) || typeof o.n !== "number" || !isFinite(o.n)) return null
  return { start: o.start, n: Math.max(0, Math.floor(o.n) - 1) }
}

module.exports = {
  FASSUNG, GRENZEN, LAENGEN, FUNKTIONEN, FUNKTION_IDS, OHNE_FAHRZEUG, ANWESENHEIT_STATUS, QUELLEN, HERKUNFT, FAHRT_ARTEN,
  FAHRZEUG_ARTEN, MANGEL_SCHWERE, MANGEL_STATUS, KENNUNG, ROUTE_TAGE, ROUTE_MAX, ALARMTEXT_MAX, STICHWORT_WOERTER, WERTE_FELDER, FAHRT_FELDER,
  FAHRZEUG_FELDER, BERICHT_ZEILEN, BERICHT_TEXTE, BERICHT_ZEITEN, MODI, FAHRZEUG_QUELLEN, FE2_PARAMETER, ALARM_ADRESSE,
  // Text und Zeit
  txt, einzeilig, mehrzeilig, zahl, wahr, namensSchluessel, nummerSauber, kennzeichenSauber, kennungOk, hat, tausender,
  zeitMs, pbZeit, berlinTeile, berlinZuUtc, tagesbeginnBerlin, einsatzBeginn,
  // Rechte und Einsatz
  befristetGueltig, rechteAus, wirktPersoenlich, stichwortKurz,
  genauText, beginnText, einsatzKurz, routeTage, fensterAb, imFenster, herkunftGueltig, einsatzLoeschen, nenntEinsatzPfad,
  istProbe, einsatzFahrzeugeLesen, einsatzFahrzeugeKurz, merkerLesen, einsatzEingabe,
  FAHRT_PERSON_FELDER, nenntFahrtPerson, fahrtPersonVerborgen,
  // Anwesenheit
  ANWESENHEIT_SERVER_FELDER, anwesenheitWerte, werteGleich, ueberschneidet, pruefeEintrag, neuAnwesenheit, aenderungAnwesenheit, loeschenAnwesenheit,
  fuehrungsFunktion, neuBesatzung, fuehrerFenster, imFuehrerFenster, besatzungZuruecksetzen,
  ANWESENHEIT_PRUEF_FELDER, nenntAnwesenheitPruefung, anwesenheitPruefungVerborgen,
  // Einstellungen und Standortprüfung
  einstellungenAusDatensatz, einstellungenFuerAnsicht, einstellungenPruefen, entfernungM, geofencePruefen,
  // Alarm-Eingang (FE2, Probealarm)
  fahrzeugSchluessel, fe2Wert, fahrzeugTexte, alarmZeit, alarmLesen, fahrzeugeZuordnen, alarmNummerSchluessel, probeNummerAus, alarmPlan, nenntAdresse,
  alarmAdresse, schluesselFormat, fe2Vorlage, bremse, bremseErstatten,
  // Fahrtenbuch
  wirksameFahrten, kmPruefen, fahrtAbgeschlossen, ketteSperre, bearbeitbar, darfKorrigieren, pruefeFahrt, neueFahrt, aenderungFahrt, fahrtLoeschen,
  istEntwurf, fahrtEntwurf, entwurfNachfuehren, herausnehmenPruefen, fahrtLoeschbar,
  // Fahrzeuge, Mängel, Bericht
  pruefeFahrzeug, fahrzeugLoeschen, mangelErledigt, neuMangel, aenderungMangel, mangelLoeschen, pruefeBericht,
}
