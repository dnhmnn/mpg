// Einsatzdokumentation: reine Rechnung des Servers (CommonJS wie einladung-regeln.js), Zwilling von
// src/lib/einsatzdoku/*.ts. Der Hook pb_hooks/einsatzdoku.pb.js lädt die Datei im Handler mit
// require(`${__hooks}/einsatzdoku-regeln.js`); Paket 1 bringt nur die Rechnung, noch keinen Hook.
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

/** Fassung dieser Rechnung (der Hook meldet sie in GET /api/responda/einsatzdoku/stand) */
const FASSUNG = 1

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
const QUELLEN = ["selbst", "fuehrung", "protokoll"]
const HERKUNFT = ["hand", "alarmtext", "doku", "alamos", "fe2"]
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
 * temp_permissions): aktiv, zugang (dashboard), fuehrung (Einsätze verwalten), fahrzeugeVerwalten, bericht, supervisor.
 */
function rechteAus(auth, jetzt) {
  const keine = { aktiv: false, zugang: false, fuehrung: false, fahrzeugeVerwalten: false, bericht: false, supervisor: false }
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

/** Was eine Einsatzkraft vom Einsatz sieht (Route): Kennung, Nummer, Stichwort gesäubert, Beginn, Ende, Status. */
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
  }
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

function einsatzLoeschen(zahlen) {
  const z = objektOderLeer(zahlen)
  const a = Number(z.anwesenheit) || 0
  const f = Number(z.fahrten) || 0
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
]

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

/** Einen Eintrag prüfen (Person, Funktion, Atemschutz, Fahrzeug, Zeiten, 30 Tage ohne Führung, Bemerkung, Überschneidung). */
function pruefeEintrag(eingabe, einsatz, jetzt, wer, andere) {
  const e = objektOderLeer(eingabe)
  const u = einzeilig(e.user_id) || txt(wer.id)
  if (!KENNUNG.test(u)) return nein("person", "Bitte eine Person wählen.")
  const selbst = u === wer.id
  if (!wer.fuehrung && !selbst) return nein("nur_selbst", "Du kannst nur dich selbst eintragen.")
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
 * (Kennung → Name, wählbare), personName }. Liefert { ok, setzen } mit allem, was der Server setzt.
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
  const status = gewuenscht
  const am = pbZeit(k.jetzt)
  const werName = nameVon(k.wer.name, LAENGEN.PERSON_NAME) || "Unbekannt"
  if (w.fahrzeug_id && !karteHat(k.fahrzeuge, w.fahrzeug_id)) return nein("fahrzeug", "Dieses Fahrzeug gibt es nicht.")
  const fahrzeugName = w.fahrzeug_id ? nameVon(k.fahrzeuge[w.fahrzeug_id], LAENGEN.FAHRZEUG_NAME) : ""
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
 * Ändern eines Eintrags: k = { einsatz, jetzt, wer: {id, name, fuehrung}, andere, fahrzeuge }. Unveränderlich:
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

/** Löschen (zurückziehen): nur offene, nur die eigenen oder mit Führung; wer null (Admin-Oberfläche): nur der Status zählt. */
function loeschenAnwesenheit(alt, wer) {
  const a = objektOderLeer(alt)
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
    if (wahr(w.nichtig) || !(zahl(w.km_beginn) > 0)) continue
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
 * fahrerName }. ur: das korrigierte Glied; urVorgaenger: die Glieder davor; urKorrigiert: es hat schon eine Korrektur.
 */
function neueFahrt(eingabe, k) {
  const p = pruefeFahrt(eingabe, Object.assign({}, k, { alt: null, ur: k.ur || null }))
  if (istFehler(p)) return p
  const w = p.werte
  if (w.korrektur_von) {
    if (!k.ur || txt(k.ur.id) !== w.korrektur_von) return nein("korrektur_von", "Die zu korrigierende Fahrt gibt es nicht.")
    // Nur das letzte Glied einer Kette lässt sich korrigieren (auch für die Verwaltung), sonst entstünden Zweige
    if (k.urKorrigiert) return nein("veraltet", TEXT_VERALTET)
    const d = darfKorrigieren(k.ur, k.wer, k.urVorgaenger)
    if (d === "bestaetigt") return nein("korrektur_recht", "Diese Fahrt ist bestätigt. Korrigieren kann sie jetzt, wer Fahrzeuge verwaltet.")
    if (d === "verwaltung") return nein("korrektur_recht", TEXT_VERWALTUNG)
    if (d === "fremd") return nein("korrektur_recht", "Diese Fahrt kannst du nicht korrigieren.")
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
 * Ändern einer Fahrt; k = { fahrzeug, jetzt, wer, wirksame, vorgaenger, korrigiert, einsatzNummer, fahrerName };
 * „bestaetigen: true“ bestätigt. vorgaenger: die Glieder vor der Fahrt; korrigiert: sie hat schon eine Korrektur
 * (dann gilt die neueste Fassung, auch zum Bestätigen).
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
  const fest = {
    korrektur_von: txt(a.korrektur_von),
    eingetragen_von: txt(a.eingetragen_von),
    eingetragen_von_name: txt(a.eingetragen_von_name),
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
        abgeschlossen_am: txt(a.abgeschlossen_am),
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
      abgeschlossen_am: txt(a.abgeschlossen_am) || (fahrtAbgeschlossen(w, k.fahrzeug) ? pbZeit(k.jetzt) : ""),
      bestaetigt_am: "",
      bestaetigt_von: "",
      bestaetigt_von_name: "",
    }),
  }
}

function fahrtLoeschen() { return nein("nachweis", "Fahrten sind Nachweise. Bitte als nichtig korrigieren.") }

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

module.exports = {
  FASSUNG, GRENZEN, LAENGEN, FUNKTIONEN, FUNKTION_IDS, OHNE_FAHRZEUG, ANWESENHEIT_STATUS, QUELLEN, HERKUNFT, FAHRT_ARTEN,
  FAHRZEUG_ARTEN, MANGEL_SCHWERE, MANGEL_STATUS, KENNUNG, ROUTE_TAGE, ROUTE_MAX, ALARMTEXT_MAX, STICHWORT_WOERTER, WERTE_FELDER, FAHRT_FELDER,
  FAHRZEUG_FELDER, BERICHT_ZEILEN, BERICHT_TEXTE, BERICHT_ZEITEN,
  // Text und Zeit
  txt, einzeilig, mehrzeilig, zahl, wahr, namensSchluessel, nummerSauber, kennzeichenSauber, kennungOk, hat, tausender,
  zeitMs, pbZeit, berlinTeile, berlinZuUtc, tagesbeginnBerlin, einsatzBeginn,
  // Rechte und Einsatz
  befristetGueltig, rechteAus, wirktPersoenlich, stichwortKurz,
  genauText, beginnText, einsatzKurz, routeTage, fensterAb, imFenster, herkunftGueltig, einsatzLoeschen, nenntEinsatzPfad,
  FAHRT_PERSON_FELDER, nenntFahrtPerson, fahrtPersonVerborgen,
  // Anwesenheit
  ANWESENHEIT_SERVER_FELDER, anwesenheitWerte, werteGleich, ueberschneidet, pruefeEintrag, neuAnwesenheit, aenderungAnwesenheit, loeschenAnwesenheit,
  // Fahrtenbuch
  wirksameFahrten, kmPruefen, fahrtAbgeschlossen, ketteSperre, bearbeitbar, darfKorrigieren, pruefeFahrt, neueFahrt, aenderungFahrt, fahrtLoeschen,
  // Fahrzeuge, Mängel, Bericht
  pruefeFahrzeug, fahrzeugLoeschen, mangelErledigt, neuMangel, aenderungMangel, mangelLoeschen, pruefeBericht,
}
