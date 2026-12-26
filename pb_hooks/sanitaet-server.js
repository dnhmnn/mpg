// Sanitätsdienst: der Teil des Hooks, der PocketBase liest und schreibt (CommonJS, läuft ab PocketBase 0.23.4).
// Die Rechnung steht in sanitaet-regeln.js (erzeugt aus src/lib/sanitaet, npm run sanitaet-regeln): Wer darf was, was
// ändert sich am Fall, wann endet etwas. Diese Datei holt die Datensätze, gibt sie hinein und schreibt das Ergebnis.
// Aufgerufen aus pb_hooks/sanitaet.pb.js über los(e, Name, laden, neuerRecord).
//
// Grundsätze (Plan docs/entwuerfe/sanitaetsdienst/plan.md):
// - Alle zehn Sammlungen sind über die API gesperrt; jede Anfrage rechnet den Zugang neu (R.zugangVon).
// - Jedes Schreiben läuft in einer Transaktion: erst alles prüfen, dann schreiben. PocketBase schreibt immer nur eine
//   Transaktion zugleich, zwei Geräte können denselben Platz also nicht gleichzeitig belegen.
// - Fehlertexte, Log und Push nennen nie einen Namen, eine Beschwerde oder eine Eingabe.
// - „Nicht gefunden“ und „fremde Organisation“ sagen dasselbe.
// - Responda schlägt keine Stufe vor und alarmiert nie.
//
// Regeln für diese Datei wie in einsatzdoku-server.js: kein Spread, keine Vorgabewerte in Parametern, kein ?. und ??.

const KENNUNG = /^[a-z0-9]{15}$/
const FASSUNG = 3
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789"
const STELLEN_MAX = 20
const TEXT_AUSWERTUNG = "Die Auswertung ist für die Einsatzverwaltung, die ärztliche Leitung und die Leitung einsehbar."
const FAELLE_MAX = 3000

const FELDER = {
  sanitaet_einstellungen: { text: ["organization_id", "gueltig", "entwurf", "pin_hash", "pin_salz"], bool: [], zahl: ["version"] },
  sanitaet_standorte: { text: ["organization_id", "name", "plaetze", "orte", "archiviert_am"], bool: [], zahl: ["version"] },
  sanitaet_stellen: {
    text: ["organization_id", "einsatz_id", "einsatz_nummer", "name", "status", "von", "bis", "beendet_am", "plaetze", "standort_id", "standort_name",
      "eroeffnet_von", "eroeffnet_von_name"],
    bool: [], zahl: ["version"],
  },
  sanitaet_dienstliste: {
    text: ["organization_id", "einsatz_id", "user_id", "name", "rolle", "status", "wirksam_ab", "bestaetigt_von", "bestaetigt_von_name",
      "bestaetigt_als", "bestaetigt_am", "ausgetragen_am", "updated"],
    bool: [], zahl: [],
  },
  sanitaet_faelle: {
    text: ["organization_id", "einsatz_id", "stelle_id", "kennzeichen", "name", "vorname", "initialen", "alter_wert", "alter_einheit", "beschwerde",
      "stufe", "stand", "stand_davor", "platz_id", "erfasst_am", "ankunft_angegeben", "eingeschaetzt_am", "letzte_sichtung_am", "letzte_sichtung_von",
      "sichtung_davor", "behandlung_ab", "zustaendig", "zustaendig_name", "abschluss_durch", "beendet_am", "verbleib", "verbleib_an", "verbleib_text",
      "storniert_am", "storno_grund", "ueberfuehrt_am", "protokoll_id",
      "los_am", "patient_am", "unterwegs_am", "angekommen_am", "ort", "ort_genau", "trupp", "halt_platz_id"],
    bool: ["unbekannt", "alter_geschaetzt"], zahl: ["nummer", "version"],
  },
  sanitaet_dokus: { text: ["organization_id", "fall_id", "werte", "geschrieben", "bearbeitet_am", "bearbeitet_von", "bearbeitet_von_name"], bool: [], zahl: ["version"] },
  sanitaet_verlauf: {
    text: ["organization_id", "einsatz_id", "stelle_id", "fall_id", "art", "am", "person_id", "person_name", "von", "nach", "text"],
    bool: ["nachgetragen"], zahl: [],
  },
  sanitaet_zugriffe: { text: ["organization_id", "einsatz_id", "stelle_id", "fall_id", "art", "person_id", "person_name", "bildschirm_id", "am"], bool: [], zahl: ["fall_nummer"] },
  sanitaet_bildschirme: {
    text: ["organization_id", "einsatz_id", "stelle_id", "name", "status", "code_hash", "code_bis", "token_hash", "erstellt_von", "erstellt_von_name",
      "gekoppelt_am", "beendet_am", "zuletzt_am", "updated"],
    bool: [], zahl: [],
  },
  sanitaet_auswertungen: {
    text: ["organization_id", "einsatz_id", "einsatz_nummer", "einsatz_titel", "stelle_id", "stelle_name", "von", "bis", "zahlen"],
    bool: [], zahl: ["personen"],
  },
}
const SAMMLUNGEN = Object.keys(FELDER)

/** Grund → HTTP-Status; alles andere ist eine falsche Eingabe (400). */
const STATUS_GRUND = {
  403: ["recht", "rolle_recht", "fremd", "doku", "entzogen", "konto", "modul", "probe", "nicht_eingetragen", "angefragt", "abgelehnt", "ausgetragen", "noch_nicht", "keine_stelle", "getrennt"],
  404: ["einsatz", "nicht_gefunden"],
  409: ["version", "schon", "gleich", "platz_belegt", "platz_gesperrt", "platz_unbekannt", "storniert", "abgeschlossen", "nicht_da", "nicht_beendet", "beendet", "einsatz_beendet",
    "letzte_leitung", "uebergabe", "anwesend", "status", "kennung", "vorgang", "verbleib", "zu_spaet", "nichts", "erst_einschaetzen",
    "nicht_draussen", "noch_draussen", "platz_gehalten", "stelle_zu", "in_behandlung"],
  413: ["zu_gross"],
}
function statusFuer(grund) {
  const k = Object.keys(STATUS_GRUND)
  for (let i = 0; i < k.length; i++) if (STATUS_GRUND[k[i]].indexOf(grund) >= 0) return Number(k[i])
  return 400
}

// ── Kleine Helfer ───────────────────────────────────────────────────────────

function s(rec, f) { try { return String(rec.getString(f) || "") } catch (err) { return "" } }
function b(rec, f) { try { return rec.getBool(f) === true } catch (err) { return false } }
function z(rec, f) { try { const x = Number(rec.getFloat(f)); return isFinite(x) ? x : 0 } catch (err) { return 0 } }
function setzen(rec, werte) { const k = Object.keys(werte); for (let i = 0; i < k.length; i++) rec.set(k[i], werte[k[i]]) }
function fehler(grund, text, extra) { return { status: statusFuer(grund), grund: grund, fehler: text, extra: extra || null } }
/** Ablehnung aus der Rechnung → Fehler dieser Datei */
function ausRechnung(x) { return fehler(x.grund, x.fehler) }
const NICHT_GEFUNDEN = { status: 404, grund: "nicht_gefunden", fehler: "Diesen Eintrag gibt es nicht.", extra: null }

function alsObjekt(rec, sammlung) {
  const f = FELDER[sammlung]
  const o = { id: rec.id }
  for (let i = 0; i < f.text.length; i++) o[f.text[i]] = s(rec, f.text[i])
  for (let i = 0; i < f.bool.length; i++) o[f.bool[i]] = b(rec, f.bool[i])
  for (let i = 0; i < f.zahl.length; i++) o[f.zahl[i]] = z(rec, f.zahl[i])
  return o
}
function json(text, sonst) {
  if (!text) return sonst
  try { const x = JSON.parse(text); return x === null ? sonst : x } catch (err) { return sonst }
}
function bodyVon(e) {
  let x = null
  try { x = JSON.parse(JSON.stringify(e.requestInfo().body || {})) } catch (err) { x = null }
  return x && typeof x === "object" && !Array.isArray(x) ? x : {}
}
function sammlungDa(app, name) { try { app.findCollectionByNameOrId(name); return true } catch (err) { return false } }
function finden(app, sammlung, id) {
  const k = String(id || "")
  if (!KENNUNG.test(k)) return null
  try { return app.findRecordById(sammlung, k) } catch (err) { return null }
}
function liste(app, sammlung, filter, sort, max, werte) {
  const recs = app.findRecordsByFilter(sammlung, filter, sort, max, 0, werte)
  const aus = []
  for (let i = 0; i < recs.length; i++) aus.push(recs[i])
  return aus
}
function ersteVon(app, sammlung, filter, werte) { try { return app.findFirstRecordByFilter(sammlung, filter, werte) } catch (err) { return null } }
function neueId() { return $security.randomStringWithAlphabet(15, ALPHABET) }
function antwort(e, status, grund, text, extra) {
  try { e.response.header().set("Cache-Control", "no-store") } catch (err) { /* ohne Kopf */ }
  return e.json(status, Object.assign({ status: status, grund: grund, message: text }, extra || {}))
}
function gut(x, extra) { return { ok: true, extra: Object.assign({ jetzt: x.E.pbZeit(x.jetzt) }, extra || {}) } }
function pfad(x, name) { return String(x.e.request.pathValue(name) || "") }

/**
 * Als Erstes in jeder Transaktion schreiben (ändert nichts): So gehört uns die Datenbank, bevor wir lesen. Andere Hooks
 * schreiben auf einer eigenen Verbindung (push.pb.js jede Minute); kam das zwischen unser Lesen und Schreiben, gab
 * SQLite nach 7 s mit „database is locked“ auf, und die Aufnahme eines Patienten scheiterte. Jetzt wartet sie kurz.
 */
function sperren(tx) { tx.db().newQuery("UPDATE `sanitaet_verlauf` SET `art` = `art` WHERE 1 = 0").execute() }

/**
 * In einer Transaktion rechnen und schreiben. fn bekommt x mit app = Transaktion und gibt gut(…) oder { f: Fehler }
 * zurück; bei einem Fehler wird alles zurückgenommen, auch was fn schon geschrieben hatte.
 */
function imTx(x, fn) {
  let erg = null
  try {
    x.app.runInTransaction(function (tx) {
      sperren(tx)
      erg = fn(Object.assign({}, x, { app: tx }))
      if (erg && erg.f) throw new Error("ABBRUCH")
    })
  } catch (err) {
    if (!(erg && erg.f)) throw err
  }
  return erg
}

// ── Wer fragt ───────────────────────────────────────────────────────────────

function userObjekt(rec) {
  return {
    id: rec.id, role: s(rec, "role"), supervisor: b(rec, "supervisor"), disabled: b(rec, "disabled"), expires_at: s(rec, "expires_at"),
    permissions: s(rec, "permissions"), temp_permissions: s(rec, "temp_permissions"), organization_id: s(rec, "organization_id"), name: s(rec, "name"),
  }
}
function orgFrei(R, org) {
  if (!org) return false
  let aktiv = true
  try { if (org.collection().fields.getByName("is_active")) aktiv = b(org, "is_active") } catch (err) { aktiv = true }
  return aktiv && R.modulGebucht({ freigeschaltet: s(org, "freigeschaltet") })
}

/** Angemeldetes Konto mit Person, Organisation und gebuchtem Modul, sonst { f }. */
function konto(e, app, R, jetzt) {
  const a = e.auth
  if (!a) return { f: { status: 401, grund: "nicht_angemeldet", fehler: "Bitte melde dich an.", extra: null } }
  let sammlung = ""
  try { sammlung = a.collection().name } catch (err) { sammlung = "" }
  const u = sammlung === "users" ? userObjekt(a) : null
  const p = u ? R.personAus(u, jetzt) : null
  if (!p) return { f: fehler("konto", R.GRUND_TEXTE.konto) }
  let org = null
  try { org = app.findRecordById("organizations", p.organization_id) } catch (err) { org = null }
  if (!orgFrei(R, org)) return { f: fehler("modul", R.GRUND_TEXTE.modul) }
  return { f: null, person: p, name: u.name, org: org, wer: { id: p.id, name: u.name } }
}

// ── Lage eines Einsatzes ────────────────────────────────────────────────────

function alsStelle(R, rec) { const o = alsObjekt(rec, "sanitaet_stellen"); o.plaetze = R.plaetzeLesen(o.plaetze); return o }
function alsEinsatz(E, rec) {
  return {
    id: rec.id, organization_id: s(rec, "organization_id"), status: s(rec, "status"), herkunft: s(rec, "herkunft"),
    nummer: E.nummerSauber(s(rec, "unit")), stichwort: E.stichwortKurz(s(rec, "keyword")),
    beginn: E.beginnText({ alarm_am: s(rec, "alarm_am"), datum: s(rec, "datum") }),
  }
}

/** Stellen, Fälle, Dienstliste und Zugang der Person; null: Einsatz unbekannt oder fremd. */
function lage(x, einsatzId) {
  const rec = finden(x.app, "einsaetze", einsatzId)
  if (!rec || s(rec, "organization_id") !== x.k.person.organization_id) return null
  const l = { einsatzRec: rec, einsatz: alsEinsatz(x.E, rec), stellen: [], stelleRec: {}, faelle: [], fallRec: {}, dienst: [], dienstRec: {} }
  const f = { e: einsatzId, o: x.k.person.organization_id }
  liste(x.app, "sanitaet_stellen", "einsatz_id = {:e} && organization_id = {:o}", "von", 200, f).forEach(function (r) { l.stellen.push(alsStelle(x.R, r)); l.stelleRec[r.id] = r })
  liste(x.app, "sanitaet_faelle", "einsatz_id = {:e} && organization_id = {:o}", "nummer", 20000, f).forEach(function (r) { l.faelle.push(alsObjekt(r, "sanitaet_faelle")); l.fallRec[r.id] = r })
  liste(x.app, "sanitaet_dienstliste", "einsatz_id = {:e} && organization_id = {:o}", "name", 2000, f).forEach(function (r) { l.dienst.push(alsObjekt(r, "sanitaet_dienstliste")); l.dienstRec[r.id] = r })
  l.zugang = zugang(x, l)
  return l
}
function zugang(x, l) {
  return x.R.zugangVon({ person: x.k.person, modul: true, einsatz: l.einsatz, eintraege: l.dienst.filter(function (d) { return d.user_id === x.k.person.id }), stellen: l.stellen, faelle: l.faelle, jetzt: x.jetzt })
}
/**
 * Ohne Netz erfasst (body.am) und erst nach dem Ende des Zugangs angekommen: War die Person damals im Dienst dieser
 * Stelle, darf sie es nachtragen. Sie liest damit nichts.
 */
function damalsImDienst(x, l, body) {
  if (x.E.txt(body.am) === "") return false
  const a = x.R.amLesen(body.am, x.jetzt)
  return a.ok && x.R.arbeiteteDamals({
    person: x.k.person, modul: true, einsatz: l.einsatz, eintraege: l.dienst.filter(function (d) { return d.user_id === x.k.person.id }), stellen: l.stellen, faelle: l.faelle, jetzt: x.jetzt,
  }, l.stelle.id, a.setzen.am)
}
function lageZurStelle(x, stelleId) {
  const r = finden(x.app, "sanitaet_stellen", stelleId)
  const l = r ? lage(x, s(r, "einsatz_id")) : null
  if (!l) return null
  l.stelle = l.stellen.find(function (y) { return y.id === stelleId }) || null
  return l.stelle ? l : null
}
function lageZumFall(x, fallId) {
  const r = finden(x.app, "sanitaet_faelle", fallId)
  const l = r ? lage(x, s(r, "einsatz_id")) : null
  if (!l) return null
  l.fall = l.faelle.find(function (y) { return y.id === fallId }) || null
  l.stelle = l.fall ? l.stellen.find(function (y) { return y.id === l.fall.stelle_id }) || null : null
  return l.fall && l.stelle ? l : null
}
/** Warum die Person das nicht darf, in ihren Worten (Dienstliste, Ende des Dienstes) */
function keinRecht(x, l, text) {
  const g = l.zugang.grund
  // Immer 403, auch „beendet“: Es geht um den Zugang der Person, nicht um einen veralteten Stand (409)
  return g ? { status: 403, grund: g, fehler: x.R.GRUND_TEXTE[g], extra: null } : fehler("recht", text || "Dafür fehlt dir der Zugang.")
}
function zugangKurz(x, l) {
  const y = l.zugang
  return {
    tafel: y.tafel, namen: y.namen, arbeiten: y.arbeiten, leiten: y.leiten, verwalten: y.verwalten, aufsicht: y.aufsicht, nachlauf: y.nachlauf,
    nachlauf_mehr: y.nachlaufMehr, nachlauf_bis: y.nachlaufBis === null ? "" : x.E.pbZeit(y.nachlaufBis), grund: y.grund, text: y.grund ? x.R.GRUND_TEXTE[y.grund] : "",
  }
}

function einstellungen(x, orgId) {
  const rec = ersteVon(x.app, "sanitaet_einstellungen", "organization_id = {:o}", { o: orgId })
  const roh = rec ? alsObjekt(rec, "sanitaet_einstellungen") : { gueltig: "", entwurf: "", pin_hash: "", pin_salz: "", version: 0 }
  const gelesen = x.R.einstellungenLesen({ gueltig: json(roh.gueltig, null), entwurf: json(roh.entwurf, null) })
  return { rec: rec, roh: roh, lesen: gelesen, werte: gelesen.gueltig ? gelesen.gueltig.werte : x.R.leereWerte() }
}

// ── Schreiben ───────────────────────────────────────────────────────────────

function neuerSatz(x, sammlung, id, werte) {
  const rec = x.neu(x.app.findCollectionByNameOrId(sammlung))
  if (id) rec.set("id", id)
  setzen(rec, werte)
  x.app.save(rec)
  return rec
}

/** Verlauf: unveränderlich. o: { id, einsatz_id, stelle_id, fall_id, v: VerlaufEintrag } */
function verlauf(x, o) {
  return neuerSatz(x, "sanitaet_verlauf", o.id || neueId(), Object.assign({
    organization_id: o.organization_id || x.k.person.organization_id, einsatz_id: o.einsatz_id || "", stelle_id: o.stelle_id || "", fall_id: o.fall_id || "",
    von: "", nach: "", text: "", nachgetragen: false,
  }, o.v))
}
function vEintrag(x, art, rest) {
  return Object.assign({ art: art, am: x.E.pbZeit(x.jetzt), person_id: x.k.wer.id, person_name: x.E.einzeilig(x.k.wer.name).slice(0, 200) }, rest || {})
}

/**
 * Kennung des Vorgangs vom Gerät (wird die Kennung des Verlaufseintrags): Kommt dieselbe Anfrage nach einer verlorenen
 * Antwort noch einmal, zählt sie einmal. bereits: genau dieser Vorgang ist schon gespeichert.
 */
function vorgang(x, body, bezug) {
  const v = x.E.txt(body.vorgang)
  if (v === "") return { id: "", bereits: false }
  if (!KENNUNG.test(v)) return { f: fehler("vorgang_kennung", "Die Kennung des Vorgangs ist nicht lesbar.") }
  const alt = finden(x.app, "sanitaet_verlauf", v)
  if (!alt) return { id: v, bereits: false }
  // Am Fall zählt nur der Fall: Seine Behandlungsstelle kann inzwischen gewechselt haben
  const derselbe = s(alt, "fall_id") === (bezug.fall_id || "") && (bezug.fall_id ? true : s(alt, "stelle_id") === (bezug.stelle_id || ""))
  if (s(alt, "person_id") === x.k.person.id && derselbe) return { id: v, bereits: true }
  return { f: fehler("vorgang", "Diese Kennung ist bereits vergeben.") }
}

/** Zugriff festhalten (nie Inhalte). Ein Name wird erst herausgegeben, wenn das gespeichert ist. */
function zugriff(x, l, art, wer) {
  const o = { f: l.fall.id, p: wer.person_id || "", b: wer.bildschirm_id || "", a: art }
  let letzter = ""
  if (art !== "name") {
    const r = liste(x.app, "sanitaet_zugriffe", "fall_id = {:f} && person_id = {:p} && bildschirm_id = {:b} && art = {:a}", "-am", 1, o)
    letzter = r.length ? s(r[0], "am") : ""
  }
  if (!x.R.zugriffSchreiben(art === "name" ? "name" : "fall", letzter, x.jetzt)) return
  neuerSatz(x, "sanitaet_zugriffe", neueId(), {
    organization_id: l.einsatz.organization_id, einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, fall_id: l.fall.id, fall_nummer: l.fall.nummer, art: art,
    person_id: wer.person_id || "", person_name: x.E.einzeilig(wer.person_name).slice(0, 200), bildschirm_id: wer.bildschirm_id || "", am: x.E.pbZeit(x.jetzt),
  })
}
function ich(x) { return { person_id: x.k.person.id, person_name: x.k.name } }

/** „Viele zugleich“ beginnt oder endet: einmal in den Verlauf der Stelle. */
function vieleVermerken(x, l, vorher, nachher, werte) {
  const a = x.R.vieleZugleich(vorher, werte), n = x.R.vieleZugleich(nachher, werte)
  if (a.ueber === n.ueber) return
  verlauf(x, { einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, v: vEintrag(x, n.ueber ? "viele_zugleich" : "viele_zugleich_ende", { text: "Wartebereich " + n.wartend + ", Ersteinschätzung offen " + n.offen }) })
}
function faelleDer(l) { return l.faelle.filter(function (f) { return f.stelle_id === l.stelle.id }) }
function mitAenderung(faelle, id, neu) { return faelle.map(function (f) { return f.id === id ? Object.assign({}, f, neu) : f }) }

function fallAntwort(x, l, fall, werte) {
  if (!x.R.darfFall(l.zugang, fall.id)) return { id: fall.id, nummer: fall.nummer, stand: fall.stand, version: fall.version }
  return Object.assign(x.R.fallAnsicht(fall, l.stelle.plaetze, faelleDer(l), werte, x.jetzt), { version: fall.version })
}

// ── Übersicht, Einstellungen, Standorte ─────────────────────────────────────

function uebersicht(x) {
  const p = x.k.person, org = p.organization_id, f = { o: org, u: p.id }
  const ein = einstellungen(x, org)
  // Einsätze, die hier zählen: laufende (für alle mit Stelle oder eigenem Eintrag, für die Führung alle) und die mit
  // eigenen offenen Protokollen (Nachlauf, auch wenn der Einsatz schon abgeschlossen ist)
  const ids = []
  const merken = function (id) { if (id && ids.indexOf(id) < 0) ids.push(id) }
  liste(x.app, "einsaetze", "organization_id = {:o} && status = 'aktiv'", "", 200, f).forEach(function (r) { if (s(r, "herkunft") !== "probe") merken(r.id) })
  const laufend = ids.slice()
  liste(x.app, "sanitaet_faelle", "organization_id = {:o} && ueberfuehrt_am = '' && stand != 'storniert' && (zustaendig = {:u} || abschluss_durch = {:u})", "", 200, f)
    .forEach(function (r) { merken(s(r, "einsatz_id")) })
  const dienste = [], nachlauf = []
  for (let i = 0; i < ids.length; i++) {
    const l = lage(x, ids[i])
    if (!l) continue
    const eigen = l.dienst.find(function (d) { return d.user_id === p.id }) || null
    l.zugang.nachlauf.forEach(function (id) {
      const fa = l.faelle.find(function (y) { return y.id === id })
      const st = l.stellen.find(function (y) { return y.id === fa.stelle_id })
      nachlauf.push({ fall_id: id, nummer: fa.nummer, stelle: st ? st.name : "", einsatz_id: l.einsatz.id, einsatz_nummer: l.einsatz.nummer, beendet: fa.stand === "beendet", bis: x.E.pbZeit(l.zugang.nachlaufBis) })
    })
    const offen = l.stellen.filter(function (y) { return y.status === "offen" })
    if (laufend.indexOf(ids[i]) < 0 || !(offen.length || (eigen && eigen.status !== "entzogen") || x.R.darfStandorte(p))) continue
    dienste.push({
      einsatz: { id: l.einsatz.id, nummer: l.einsatz.nummer, stichwort: l.einsatz.stichwort, beginn: l.einsatz.beginn },
      stellen: offen.map(function (y) { return { id: y.id, name: y.name, von: y.von, bis: y.bis, offen: x.R.stelleOffen(y, l.faelle, x.jetzt) } }),
      eintrag: eigen ? { id: eigen.id, status: eigen.status, rolle: eigen.rolle, wirksam_ab: eigen.wirksam_ab } : null,
      anfragen: x.R.bestaetigtAls(p, l.zugang) ? l.dienst.filter(function (d) { return d.status === "angefragt" }).length : 0,
      zugang: zugangKurz(x, l),
    })
  }
  dienste.sort(function (a, c) { return a.einsatz.beginn < c.einsatz.beginn ? 1 : a.einsatz.beginn > c.einsatz.beginn ? -1 : 0 })
  // Offene Protokolle beendeter Patienten: für Leitung und ärztliche Leitung, ohne Namen
  const offene = []
  if (p.leitung || p.aerztlich) {
    liste(x.app, "sanitaet_faelle", "organization_id = {:o} && ueberfuehrt_am = '' && stand = 'beendet'", "beendet_am", 200, f).forEach(function (r) {
      const st = finden(x.app, "sanitaet_stellen", s(r, "stelle_id"))
      offene.push({ fall_id: r.id, nummer: z(r, "nummer"), stelle: st ? s(st, "name") : "", einsatz_nummer: st ? s(st, "einsatz_nummer") : "", beendet_am: s(r, "beendet_am"), zustaendig: s(r, "zustaendig_name") })
    })
  }
  return gut(x, {
    person: { leitung: p.leitung, fuehrung: p.fuehrung, aerztlich: p.aerztlich, supervisor: p.supervisor, darf_ziele: x.R.darfZiele(p), darf_standorte: x.R.darfStandorte(p) },
    ziele: { gueltig: !!ein.lesen.gueltig, entwurf: !!ein.lesen.entwurf }, dienste: dienste, nachlauf: nachlauf, offene_protokolle: offene,
  })
}

function einstellungenAntwort(x, ein) {
  const g = ein.lesen.gueltig
  return { gueltig: g, entwurf: ein.lesen.entwurf, auffaellig: x.R.auffaellig(ein.lesen.entwurf || (g ? g.werte : null)), pin: ein.roh.pin_hash !== "", version: ein.roh.version }
}
function einstellungenHolen(x) {
  if (!x.R.darfZiele(x.k.person) && !x.R.darfStandorte(x.k.person)) return { f: fehler("recht", "Die Zielzeiten und Intervalle sehen Leitung, Führung und ärztliche Leitung.") }
  return gut(x, einstellungenAntwort(x, einstellungen(x, x.k.person.organization_id)))
}
function einstellungenSchreiben(x) {
  const p = x.k.person
  if (!x.R.darfZiele(p)) return { f: fehler("recht", "Zielzeiten und Intervalle tragen Leitung und ärztliche Leitung ein.") }
  return imTx(x, function (y) {
    const ein = einstellungen(y, p.organization_id)
    if (Number(x.body.version) !== ein.roh.version) return { f: fehler("version", "Eine andere Person hat die Werte inzwischen geändert. Bitte erneut prüfen.", einstellungenAntwort(y, ein)) }
    const r = x.R.einstellungenSpeichern(ein.lesen, x.body, x.k.wer, x.jetzt)
    if (!r.ok) return { f: ausRechnung(r) }
    const werte = { organization_id: p.organization_id, gueltig: r.setzen.gueltig, entwurf: r.setzen.entwurf, version: ein.roh.version + 1 }
    if (ein.rec) { setzen(ein.rec, werte); y.app.save(ein.rec) } else neuerSatz(y, "sanitaet_einstellungen", "", werte)
    if (x.body.bestaetigen === true) verlauf(y, { v: vEintrag(y, "ziele_bestaetigt", { text: JSON.stringify(r.setzen.gueltig.werte).slice(0, 1500) }) })
    return gut(y, einstellungenAntwort(y, einstellungen(y, p.organization_id)))
  })
}
/** PIN vor dem Aufdecken eines Namens am Bildschirm; leer schaltet sie ab. Gespeichert nur als Hash. */
function pinSchreiben(x) {
  const p = x.k.person
  if (!x.R.darfZiele(p)) return { f: fehler("recht", "Die PIN legen Leitung und ärztliche Leitung fest.") }
  const roh = x.E.txt(x.body.pin)
  const pin = x.R.pinSauber(roh)
  if (roh !== "" && !pin) return { f: fehler("pin", "Die PIN hat 4 bis 8 Ziffern.") }
  return imTx(x, function (y) {
    const ein = einstellungen(y, p.organization_id)
    const salz = pin ? $security.randomString(24) : ""
    const werte = { organization_id: p.organization_id, pin_salz: salz, pin_hash: pin ? $security.sha256(salz + "|" + pin) : "" }
    if (ein.rec) { setzen(ein.rec, werte); y.app.save(ein.rec) } else neuerSatz(y, "sanitaet_einstellungen", "", werte)
    verlauf(y, { v: vEintrag(y, pin ? "pin_gesetzt" : "pin_aus") })
    return gut(y, { pin: !!pin })
  })
}

function standortAntwort(x, rec) {
  const o = alsObjekt(rec, "sanitaet_standorte")
  return { id: o.id, name: o.name, plaetze: x.R.plaetzeLesen(o.plaetze), orte: x.R.orteLesen(o.orte), archiviert: o.archiviert_am !== "", version: o.version }
}
function standorteHolen(x) {
  if (!x.R.darfStandorte(x.k.person)) return { f: fehler("recht", "Standorte verwalten Leitung und Führung („Einsätze verwalten“).") }
  const l = liste(x.app, "sanitaet_standorte", "organization_id = {:o}", "name", 500, { o: x.k.person.organization_id })
  return gut(x, { standorte: l.map(function (r) { return standortAntwort(x, r) }) })
}
function eigenerStandort(x, id) {
  const r = finden(x.app, "sanitaet_standorte", id)
  return r && s(r, "organization_id") === x.k.person.organization_id ? r : null
}
function standortSchreiben(x) {
  const p = x.k.person, body = x.body
  if (!x.R.darfStandorte(p)) return { f: fehler("recht", "Standorte verwalten Leitung und Führung („Einsätze verwalten“).") }
  const name = x.E.einzeilig(body.name)
  if (!name) return { f: fehler("name", "Bitte dem Standort einen Namen geben.") }
  if (name.length > x.R.LAENGEN.STELLE) return { f: fehler("name", "Der Name hat höchstens " + x.R.LAENGEN.STELLE + " Zeichen.") }
  return imTx(x, function (y) {
    const id = x.E.txt(body.id)
    const rec = id ? eigenerStandort(y, id) : null
    if (id && !rec) return { f: NICHT_GEFUNDEN }
    const alle = liste(y.app, "sanitaet_standorte", "organization_id = {:o} && archiviert_am = ''", "", 500, { o: p.organization_id })
    if (alle.some(function (r) { return r.id !== id && s(r, "name").toLowerCase() === name.toLowerCase() })) return { f: fehler("name_doppelt", "Ein Standort mit diesem Namen besteht bereits.") }
    if (!rec && alle.length >= 100) return { f: fehler("zu_viele", "Höchstens 100 Standorte.") }
    if (rec && Number(body.version) !== z(rec, "version")) return { f: fehler("version", "Eine andere Person hat den Standort inzwischen geändert. Bitte erneut prüfen.", { standort: standortAntwort(y, rec) }) }
    const pl = x.R.plaetzePruefen(body.plaetze, neueId, rec ? x.R.plaetzeLesen(s(rec, "plaetze")) : [])
    if (!pl.ok) return { f: ausRechnung(pl) }
    // Orte für „Notfall draußen“; nennt die Anfrage keine, bleiben die bisherigen
    const orte = Array.isArray(body.orte) || !rec ? x.R.ortePruefen(body.orte || []) : { ok: true, setzen: x.R.orteLesen(s(rec, "orte")) }
    if (!orte.ok) return { f: ausRechnung(orte) }
    if (rec) { setzen(rec, { name: name, plaetze: pl.setzen, orte: orte.setzen, version: z(rec, "version") + 1 }); y.app.save(rec); return gut(y, { standort: standortAntwort(y, rec) }) }
    return gut(y, { standort: standortAntwort(y, neuerSatz(y, "sanitaet_standorte", "", { organization_id: p.organization_id, name: name, plaetze: pl.setzen, orte: orte.setzen, archiviert_am: "", version: 1 })) })
  })
}
function standortArchivieren(x) {
  if (!x.R.darfStandorte(x.k.person)) return { f: fehler("recht", "Standorte verwalten Leitung und Führung („Einsätze verwalten“).") }
  return imTx(x, function (y) {
    const rec = eigenerStandort(y, x.E.txt(x.body.id))
    if (!rec) return { f: NICHT_GEFUNDEN }
    rec.set("archiviert_am", x.body.archiviert === false ? "" : x.E.pbZeit(x.jetzt))
    y.app.save(rec)
    return gut(y, { standort: standortAntwort(y, rec) })
  })
}

// ── Stellen ─────────────────────────────────────────────────────────────────

function stelleAntwort(x, l, st) {
  return {
    id: st.id, name: st.name, status: st.status, von: st.von, bis: st.bis, beendet_am: st.beendet_am, standort_name: st.standort_name, plaetze: st.plaetze, version: st.version,
    offen: x.R.stelleOffen(st, l.faelle, x.jetzt), hinweis: x.R.endeHinweis(st, l.faelle, x.jetzt), eroeffnet_von: st.eroeffnet_von_name,
  }
}
function stelleEroeffnen(x) {
  const body = Object.assign({}, x.body), p = x.k.person
  return imTx(x, function (y) {
    const l = lage(y, x.E.txt(body.einsatz_id))
    if (!l) return { f: fehler("einsatz", x.R.GRUND_TEXTE.einsatz) }
    const id = x.E.txt(body.id)
    if (id !== "" && !KENNUNG.test(id)) return { f: fehler("id", "Die Kennung ist nicht lesbar.") }
    if (id) {
      const schon = finden(y.app, "sanitaet_stellen", id)
      if (schon && s(schon, "einsatz_id") === l.einsatz.id && s(schon, "eroeffnet_von") === p.id) return gut(y, { stelle: stelleAntwort(y, l, alsStelle(x.R, schon)), bereits: true })
      if (schon) return { f: fehler("kennung", "Diese Kennung ist bereits vergeben.") }
    }
    let standort = null
    if (x.E.txt(body.standort_id) !== "") {
      standort = eigenerStandort(y, x.E.txt(body.standort_id))
      if (!standort) return { f: fehler("standort", "Diesen Standort gibt es nicht mehr.") }
      if (!Array.isArray(body.plaetze)) body.plaetze = x.R.plaetzeKopieren(x.R.plaetzeLesen(s(standort, "plaetze")), neueId)
      if (x.E.einzeilig(body.name) === "") body.name = s(standort, "name")
    }
    const r = x.R.stelleEroeffnen({ body: body, person: p, einsatz: l.einsatz, einstellungen: einstellungen(y, p.organization_id).lesen, neueId: neueId, jetzt: x.jetzt })
    if (!r.ok) return { f: ausRechnung(r) }
    if (l.stellen.length >= STELLEN_MAX) return { f: fehler("zu_viele", "Höchstens " + STELLEN_MAX + " Behandlungsstellen je Einsatz.") }
    if (l.stellen.some(function (st) { return st.status === "offen" && st.name.toLowerCase() === r.setzen.name.toLowerCase() })) return { f: fehler("name_doppelt", "In diesem Einsatz besteht bereits eine offene Behandlungsstelle mit diesem Namen.") }
    const rec = neuerSatz(y, "sanitaet_stellen", id || neueId(), Object.assign({
      einsatz_nummer: l.einsatz.nummer, standort_id: standort ? standort.id : "", standort_name: standort ? s(standort, "name") : "",
      eroeffnet_von: p.id, eroeffnet_von_name: x.k.name, version: 1,
    }, r.setzen))
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: rec.id, v: vEintrag(y, "stelle_eroeffnet", { nach: r.setzen.bis, text: r.setzen.plaetze.length + " Plätze" }) })
    return gut(y, { stelle: stelleAntwort(y, l, alsStelle(x.R, rec)) })
  })
}
function stelleEnde(x) {
  return imTx(x, function (y) {
    const l = lageZurStelle(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    const r = x.R.endeAendern(l.stelle, x.body.bis, l.zugang, x.jetzt)
    if (!r.ok) return { f: ausRechnung(r) }
    const rec = l.stelleRec[l.stelle.id]
    rec.set("bis", r.setzen.bis)
    y.app.save(rec)
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: rec.id, v: vEintrag(y, "stelle_ende", { von: l.stelle.bis, nach: r.setzen.bis }) })
    return gut(y, { stelle: stelleAntwort(y, l, alsStelle(x.R, rec)) })
  })
}
function stellePlaetze(x) {
  return imTx(x, function (y) {
    const l = lageZurStelle(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    if (!l.zugang.leiten) return { f: fehler("recht", "Plätze ändern die Leitung der Stelle, die Führung oder die Leitung.") }
    if (l.stelle.status !== "offen") return { f: fehler("beendet", "Diese Behandlungsstelle ist bereits beendet.") }
    if (Number(x.body.version) !== l.stelle.version) return { f: fehler("version", "Eine andere Person hat die Plätze inzwischen geändert. Bitte erneut prüfen.", { stelle: stelleAntwort(y, l, l.stelle) }) }
    const r = x.R.plaetzeAendern(l.stelle.plaetze, x.body.plaetze, faelleDer(l), neueId)
    if (!r.ok) return { f: ausRechnung(r) }
    const rec = l.stelleRec[l.stelle.id]
    setzen(rec, { plaetze: r.setzen, version: l.stelle.version + 1 })
    y.app.save(rec)
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: rec.id, v: vEintrag(y, "plaetze", { von: l.stelle.plaetze.length + " Plätze", nach: r.setzen.length + " Plätze" }) })
    return gut(y, { stelle: stelleAntwort(y, l, alsStelle(x.R, rec)) })
  })
}
function bildschirmeTrennen(app, stelleId, amText) {
  const l = liste(app, "sanitaet_bildschirme", "stelle_id = {:s} && status != 'getrennt'", "", 100, { s: stelleId })
  l.forEach(function (r) { setzen(r, { status: "getrennt", code_hash: "", token_hash: "", beendet_am: amText }); app.save(r) })
  return l.length
}
function stelleBeenden(x) {
  return imTx(x, function (y) {
    const l = lageZurStelle(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    const r = x.R.stelleBeenden(l.stelle, l.faelle, l.zugang, x.jetzt)
    if (!r.ok) return { f: ausRechnung(r) }
    const rec = l.stelleRec[l.stelle.id]
    setzen(rec, r.setzen)
    y.app.save(rec)
    bildschirmeTrennen(y.app, rec.id, r.setzen.beendet_am)
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: rec.id, v: vEintrag(y, "stelle_beendet") })
    const offen = faelleDer(l).filter(function (f) { return f.stand === "beendet" && !f.ueberfuehrt_am }).length
    return gut(y, { stelle: stelleAntwort(y, l, alsStelle(x.R, rec)), offene_protokolle: offen })
  })
}
function stelleTafel(x) {
  const l = lageZurStelle(x, pfad(x, "id"))
  if (!l) return { f: NICHT_GEFUNDEN }
  if (!l.zugang.tafel) return { f: keinRecht(x, l) }
  const werte = einstellungen(x, l.einsatz.organization_id).werte
  return gut(x, {
    stelle: stelleAntwort(x, l, l.stelle), tafel: x.R.tafel(l.stelle, l.faelle, werte, x.jetzt), zugang: zugangKurz(x, l), einsatz: { id: l.einsatz.id, nummer: l.einsatz.nummer, stichwort: l.einsatz.stichwort },
    // Damit das Gerät ohne Netz weiterrechnen kann: nur für den Dienst, ohne Namen
    geraet: l.zugang.arbeiten ? { werte: werte, faelle: x.R.faelleFuerGeraet(l.stelle.id, l.faelle) } : null,
    vor_ort: l.zugang.arbeiten ? vorOrt(x, l) : null,
  })
}
/** Für „Notfall draußen“: die Orte des Standorts (immer die jetzigen) und wer gerade im Dienst steht */
function vorOrt(x, l) {
  const st = finden(x.app, "sanitaet_standorte", l.stelle.standort_id)
  return {
    orte: st && s(st, "organization_id") === l.einsatz.organization_id ? x.R.orteLesen(s(st, "orte")) : [],
    dienst: l.dienst.filter(function (d) { return x.R.eintragGilt(d, x.jetzt) }).map(function (d) { return { id: d.user_id, name: d.name } }),
  }
}
/** Wohin ein Patient von draußen sonst kommen kann: die anderen offenen Stellen dieses Dienstes mit ihren freien Plätzen */
function andereStellen(x, l) {
  return l.stellen.filter(function (st) { return st.id !== l.stelle.id && x.R.stelleOffen(st, l.faelle, x.jetzt) }).map(function (st) {
    const b = x.R.belegung(st.plaetze, l.faelle.filter(function (f) { return f.stelle_id === st.id }))
    return { id: st.id, name: st.name, plaetze: st.plaetze.length, frei: b.reduce(function (n, y) { return n + y.frei }, 0) }
  })
}
function stelleVerlauf(x) {
  const l = lageZurStelle(x, pfad(x, "id"))
  if (!l) return { f: NICHT_GEFUNDEN }
  if (!l.zugang.leiten && !l.zugang.aufsicht) return { f: keinRecht(x, l) }
  const v = liste(x.app, "sanitaet_verlauf", "einsatz_id = {:e} && fall_id = '' && (stelle_id = {:s} || stelle_id = '')", "-am", 500, { e: l.einsatz.id, s: l.stelle.id })
  return gut(x, { verlauf: v.map(function (r) { return x.R.verlaufKurz(alsObjekt(r, "sanitaet_verlauf")) }) })
}

// ── Einsatz und Dienstliste ─────────────────────────────────────────────────

function dienstAntwort(x, d, voll) {
  const o = { id: d.id, user_id: d.user_id, name: d.name, rolle: x.R.rolleVon(d), status: d.status, wirksam_ab: d.wirksam_ab, gilt: x.R.eintragGilt(d, x.jetzt) }
  if (voll) { o.bestaetigt_von = d.bestaetigt_von_name; o.bestaetigt_als = d.bestaetigt_als; o.bestaetigt_am = d.bestaetigt_am; o.ausgetragen_am = d.ausgetragen_am }
  return o
}
/** Dienstliste: ganz für alle, die bestätigen, dazu die Aufsicht; im Dienst die Aktiven (Übergabe); sonst nur der eigene Eintrag. */
function dienstSichtbar(x, l) {
  const alle = !!x.R.bestaetigtAls(x.k.person, l.zugang) || l.zugang.aufsicht
  return l.dienst
    .filter(function (d) { return alle || d.user_id === x.k.person.id || (l.zugang.arbeiten && d.status === "aktiv") })
    .map(function (d) { return dienstAntwort(x, d, alle) })
}
function einsatzHolen(x) {
  const l = lage(x, pfad(x, "id"))
  if (!l) return { f: fehler("einsatz", x.R.GRUND_TEXTE.einsatz) }
  return gut(x, {
    einsatz: { id: l.einsatz.id, nummer: l.einsatz.nummer, stichwort: l.einsatz.stichwort, beginn: l.einsatz.beginn, status: l.einsatz.status },
    zugang: zugangKurz(x, l), darf_bestaetigen: x.R.bestaetigtAls(x.k.person, l.zugang) || "", stellen: l.stellen.map(function (st) { return stelleAntwort(x, l, st) }), dienstliste: dienstSichtbar(x, l),
  })
}
/** Wen man eintragen kann: aktive Konten der Organisation, nur Kennung und Name (die Leitung der Stelle liest users sonst nicht). */
function einsatzPersonen(x) {
  const l = lage(x, pfad(x, "id"))
  if (!l) return { f: fehler("einsatz", x.R.GRUND_TEXTE.einsatz) }
  if (!x.R.bestaetigtAls(x.k.person, l.zugang)) return { f: fehler("recht", "Eintragen und bestätigen dürfen Führung, Leitung oder die Leitung der Stelle.") }
  const aus = []
  liste(x.app, "users", "organization_id = {:o}", "name", 2000, { o: x.k.person.organization_id }).forEach(function (r) {
    if (!x.R.personAus(userObjekt(r), x.jetzt)) return
    const d = l.dienst.find(function (y) { return y.user_id === r.id })
    aus.push({ id: r.id, name: s(r, "name"), status: d ? d.status : "" })
  })
  return gut(x, { personen: aus })
}
/** Gemeinsam für die Wege der Dienstliste: Einsatz oder Eintrag suchen, Einsatz muss laufen. */
function dienstLage(y, eintragId, einsatzId) {
  let l = null
  if (eintragId !== null) {
    const r = finden(y.app, "sanitaet_dienstliste", eintragId)
    l = r ? lage(y, s(r, "einsatz_id")) : null
    if (l) l.eintrag = l.dienst.find(function (d) { return d.id === eintragId }) || null
    if (!l || !l.eintrag) return { f: NICHT_GEFUNDEN }
  } else {
    l = lage(y, einsatzId)
    if (!l) return { f: fehler("einsatz", y.R.GRUND_TEXTE.einsatz) }
  }
  if (y.E.istProbe(l.einsatz)) return { f: fehler("probe", y.R.GRUND_TEXTE.probe) }
  return { l: l, offen: l.stellen.some(function (st) { return y.R.stelleOffen(st, l.faelle, y.jetzt) }) }
}
function dienstSpeichern(y, l, bisher, werte, art, text, rest) {
  let rec = bisher ? l.dienstRec[bisher.id] : null
  const alle = Object.assign({ organization_id: l.einsatz.organization_id, einsatz_id: l.einsatz.id }, werte)
  if (rec) { setzen(rec, alle); y.app.save(rec) } else rec = neuerSatz(y, "sanitaet_dienstliste", "", alle)
  verlauf(y, { einsatz_id: l.einsatz.id, v: vEintrag(y, art, Object.assign({ text: text }, rest || {})) })
  return dienstAntwort(y, alsObjekt(rec, "sanitaet_dienstliste"), true)
}
function dienstAnfragen(x) {
  return imTx(x, function (y) {
    const d = dienstLage(y, null, x.E.txt(x.body.einsatz_id))
    if (d.f) return d
    const l = d.l, p = x.k.person
    if (l.einsatz.status !== "aktiv") return { f: fehler("einsatz_beendet", "Der Einsatz ist bereits abgeschlossen.") }
    const bisher = l.dienst.find(function (e) { return e.user_id === p.id }) || null
    const r = x.R.anfragen(p, bisher)
    if (!r.ok) return { f: ausRechnung(r) }
    const werte = Object.assign({ name: x.E.einzeilig(x.k.name).slice(0, 200), bestaetigt_von_name: "" }, r.setzen)
    return gut(y, { eintrag: dienstSpeichern(y, l, bisher, werte, "dienst_angefragt", werte.name) })
  })
}
function dienstEintragen(x) {
  return imTx(x, function (y) {
    const d = dienstLage(y, null, x.E.txt(x.body.einsatz_id))
    if (d.f) return d
    const l = d.l
    if (l.einsatz.status !== "aktiv") return { f: fehler("einsatz_beendet", "Der Einsatz ist bereits abgeschlossen.") }
    const zielRec = finden(y.app, "users", x.E.txt(x.body.user_id))
    const ziel = zielRec ? x.R.personAus(userObjekt(zielRec), x.jetzt) : null
    const bisher = ziel ? l.dienst.find(function (e) { return e.user_id === ziel.id }) || null : null
    const r = x.R.eintragen({ body: x.body, ziel: ziel, zielName: zielRec ? s(zielRec, "name") : "", bisher: bisher, person: x.k.person, zugang: l.zugang, jetzt: x.jetzt })
    if (!r.ok) return { f: ausRechnung(r) }
    const werte = Object.assign({}, r.setzen, { bestaetigt_von_name: x.k.name })
    return gut(y, { eintrag: dienstSpeichern(y, l, bisher, werte, "dienst_eingetragen", werte.name, { nach: r.setzen.rolle === "leitung" ? "Leitung der Stelle" : "Helfer" }) })
  })
}
function dienstAblehnen(x) {
  return imTx(x, function (y) {
    const d = dienstLage(y, x.E.txt(x.body.id), "")
    if (d.f) return d
    const r = x.R.ablehnen(d.l.eintrag, x.k.person, d.l.zugang)
    if (!r.ok) return { f: ausRechnung(r) }
    return gut(y, { eintrag: dienstSpeichern(y, d.l, d.l.eintrag, r.setzen, "dienst_abgelehnt", d.l.eintrag.name) })
  })
}
function dienstRolle(x) {
  return imTx(x, function (y) {
    const d = dienstLage(y, x.E.txt(x.body.id), "")
    if (d.f) return d
    const l = d.l
    const r = x.R.rolleAendern({ eintrag: l.eintrag, rolle: x.body.rolle, liste: l.dienst, stelleOffen: d.offen, person: x.k.person, zugang: l.zugang, jetzt: x.jetzt })
    if (!r.ok) return { f: ausRechnung(r) }
    return gut(y, { eintrag: dienstSpeichern(y, l, l.eintrag, Object.assign({}, r.setzen, { bestaetigt_von_name: x.k.name }), "dienst_rolle", l.eintrag.name, { nach: r.setzen.rolle === "leitung" ? "Leitung der Stelle" : "Helfer" }) })
  })
}
function dienstAustragen(x) {
  return imTx(x, function (y) {
    const d = dienstLage(y, x.E.txt(x.body.id), "")
    if (d.f) return d
    const l = d.l
    const art = x.body.art === "entzogen" ? "entzogen" : "normal"
    const r = x.R.austragen({ eintrag: l.eintrag, art: art, liste: l.dienst, faelle: l.faelle, stelleOffen: d.offen, person: x.k.person, zugang: l.zugang, jetzt: x.jetzt })
    if (!r.ok) return { f: ausRechnung(r) }
    // Zugang entzogen: Seine Patienten haben danach niemanden; das steht an jedem Fall und in der Antwort
    const ohne = []
    r.setzen.ohneZustaendig.forEach(function (id) {
      const f = l.faelle.find(function (q) { return q.id === id })
      const schritt = x.R.zustaendigSetzen(f, null, x.k.wer, x.jetzt)
      if (!schritt.ok) return
      fallSchreiben(y, l, f, schritt.setzen, "", true)
      ohne.push({ id: f.id, nummer: f.nummer })
    })
    return gut(y, { eintrag: dienstSpeichern(y, l, l.eintrag, r.setzen.eintrag, art === "entzogen" ? "dienst_entzogen" : "dienst_ausgetragen", l.eintrag.name), ohne_zustaendig: ohne })
  })
}

// ── Fälle ───────────────────────────────────────────────────────────────────

/** Fall und Verlauf schreiben; mitVersion: Der Fall bekommt eine neue Fassung (andere Geräte merken die Änderung). */
function fallSchreiben(y, l, f, schritt, vorgangId, mitVersion) {
  const rec = l.fallRec[f.id]
  const neu = Object.assign({}, schritt.fall)
  if (mitVersion) neu.version = f.version + 1
  if (Object.keys(neu).length) { setzen(rec, neu); y.app.save(rec) }
  verlauf(y, { id: vorgangId, einsatz_id: f.einsatz_id, stelle_id: f.stelle_id, fall_id: f.id, v: schritt.verlauf })
  return alsObjekt(rec, "sanitaet_faelle")
}

function fallAufnehmen(x) {
  const body = x.body
  return imTx(x, function (y) {
    const l = lageZurStelle(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    const damals = damalsImDienst(x, l, body)
    if (!l.zugang.arbeiten && !damals) return { f: keinRecht(x, l) }
    const werte = einstellungen(y, l.einsatz.organization_id).werte
    const id = x.E.txt(body.id) || neueId()
    if (!KENNUNG.test(id)) return { f: fehler("id", "Die Kennung ist nicht lesbar.") }
    const schon = finden(y.app, "sanitaet_faelle", id)
    if (schon) {
      const selbst = ersteVon(y.app, "sanitaet_verlauf", "fall_id = {:f} && (art = 'aufnahme' || art = 'beginn_draussen') && person_id = {:p}", { f: id, p: x.k.person.id })
      // Von draußen kann er inzwischen in eine andere Stelle desselben Dienstes unterwegs sein
      const wo = l.stellen.find(function (st) { return st.id === s(schon, "stelle_id") })
      if (!wo || !selbst || (wo.id !== l.stelle.id && !body.draussen)) return { f: fehler("kennung", "Diese Kennung ist bereits vergeben.") }
      l.stelle = wo
      return gut(y, { fall: fallAntwort(y, l, alsObjekt(schon, "sanitaet_faelle"), werte), bereits: true })
    }
    const zu = !x.R.stelleOffen(l.stelle, l.faelle, x.jetzt)
    if (zu && !damals) return { f: fehler("beendet", "Diese Behandlungsstelle ist beendet.") }
    const vorher = faelleDer(l)
    if (vorher.length >= FAELLE_MAX) return { f: fehler("zu_viele", "In dieser Behandlungsstelle sind bereits " + FAELLE_MAX + " Fälle. Bitte eine weitere Stelle eröffnen.") }
    // Die Nummer zählt im ganzen Einsatz, deshalb alle seine Fälle
    const r = x.E.txt(body.draussen) !== ""
      ? x.R.beginnen({ body: body, stelle: l.stelle, dienst: l.dienst, faelle: l.faelle, wer: x.k.wer, jetzt: x.jetzt })
      : x.R.aufnehmen({ body: body, stelle: l.stelle, faelle: l.faelle, wer: x.k.wer, jetzt: x.jetzt })
    if (!r.ok) return { f: ausRechnung(r) }
    // Nach dem Dienst nachgetragen: Wer aufgenommen hat, ist zuständig und kann den Fall im Nachlauf fertigschreiben
    const spaet = zu || !l.zugang.arbeiten ? { zustaendig: x.k.person.id, zustaendig_name: x.E.einzeilig(x.k.name).slice(0, 200) } : {}
    const rec = neuerSatz(y, "sanitaet_faelle", id, Object.assign({}, r.setzen.fall, spaet, { version: 1 }))
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, fall_id: id, v: r.setzen.verlauf })
    const f = alsObjekt(rec, "sanitaet_faelle")
    l.faelle.push(f)
    vieleVermerken(y, l, vorher, vorher.concat([f]), werte)
    l.zugang = zugang(y, l)
    return gut(y, { fall: fallAntwort(y, l, f, werte), bereits: false })
  })
}
function stelleAehnlich(x) {
  const l = lageZurStelle(x, pfad(x, "id"))
  if (!l) return { f: NICHT_GEFUNDEN }
  if (!l.zugang.arbeiten) return { f: keinRecht(x, l) }
  return gut(x, { aehnlich: x.R.aehnlicheFaelle(x.body, l.faelle, x.jetzt) })
}

/** Fall holen und prüfen, ob die Person ihn öffnen darf; sonst { f }. */
function fallOeffnen(x) {
  const l = lageZumFall(x, pfad(x, "id"))
  if (!l) return { f: NICHT_GEFUNDEN }
  if (!x.R.darfFall(l.zugang, l.fall.id)) return { f: keinRecht(x, l, "Diesen Fall kannst du nicht öffnen.") }
  return { l: l }
}
function dokuVon(app, fallId) {
  const rec = ersteVon(app, "sanitaet_dokus", "fall_id = {:f}", { f: fallId })
  if (!rec) return { rec: null, werte: null, version: 0, geschrieben: [], von: "", am: "" }
  return { rec: rec, werte: json(s(rec, "werte"), {}), version: z(rec, "version"), geschrieben: json(s(rec, "geschrieben"), []), von: s(rec, "bearbeitet_von_name"), am: s(rec, "bearbeitet_am") }
}
function vorbelegt(x, l) { return x.R.vorbelegungAus(l.fall, { nummer: l.einsatz.nummer }) }
/** Das fertige Protokoll, wenn diese Person es lesen darf (Regel von patients), sonst null. Nur dann verweist das Formular darauf. */
function protokollLesbar(x, id) {
  try {
    const rec = x.app.findRecordById("patients", id)
    return x.app.canAccessRecord(rec, x.e.requestInfo(), rec.collection().viewRule) === true ? rec : null
  } catch (err) { return null }
}
/**
 * Der Zwischenstand für das Formular. Was darin leer blieb und am Fall steht, ist schon ergänzt, genau wie später beim
 * Abschluss: Man sieht, was im Protokoll stehen wird. Dazu der Kopf (Nummer, Stelle, Verbleib, Rechte), damit das
 * Formular nicht auch noch den Fall holen muss.
 */
function dokuStand(x, l, d) {
  const f = l.fall, darf = x.R.darfAbschliessen(l.zugang, x.k.person.id, f)
  const fertig = f.ueberfuehrt_am ? protokollLesbar(x, f.protokoll_id) : null
  return {
    werte: Object.assign({}, x.R.werteErgaenzen(d.werte || {}, vorbelegt(x, l)), { einsatz_nr: l.einsatz.nummer }),
    version: d.version, bearbeitet_von: d.von, bearbeitet_am: d.am, geschrieben: d.geschrieben.map(function (g) { return { name: g.name, am: g.am } }),
    kopf: {
      fall_id: f.id, nummer: f.nummer, kennzeichen: f.kennzeichen, stelle: l.stelle.name, einsatz_nr: l.einsatz.nummer, stand: f.stand, verbleib: f.verbleib,
      dokumentieren: l.zugang.arbeiten || darf, abschliessen: darf, abgeschlossen: !!f.ueberfuehrt_am, protokoll_id: fertig ? f.protokoll_id : "",
      // Bis zur Freigabe, höchstens 24 h: Wer mitgeschrieben hat, trägt dort nach
      protokoll_offen: !!fertig && x.F.nachtragenOffen(s(fertig, "status"), x.F.payloadLesen(x.F.jsonWert(fertig, "payload")), x.jetzt),
    },
  }
}

function fallHolen(x) {
  const o = fallOeffnen(x)
  if (o.f) return o
  const l = o.l, d = dokuVon(x.app, l.fall.id)
  zugriff(x, l, "fall", ich(x))
  const v = liste(x.app, "sanitaet_verlauf", "fall_id = {:f}", "am", 2000, { f: l.fall.id })
  return gut(x, {
    fall: fallAntwort(x, l, l.fall, einstellungen(x, l.einsatz.organization_id).werte),
    verlauf: v.map(function (r) { return Object.assign({ id: r.id }, x.R.verlaufKurz(alsObjekt(r, "sanitaet_verlauf"))) }),
    doku: { version: d.version, leer: x.R.dokuLeer(d.werte, vorbelegt(x, l)), bearbeitet_von: d.von, bearbeitet_am: d.am },
    darf: {
      arbeiten: l.zugang.arbeiten, dokumentieren: l.zugang.arbeiten || x.R.darfAbschliessen(l.zugang, x.k.person.id, l.fall), abschliessen: x.R.darfAbschliessen(l.zugang, x.k.person.id, l.fall),
      uebernehmen: x.R.abschlussUebernehmen(l.fall, l.zugang, x.k.wer, x.jetzt).ok, stornieren: l.zugang.leiten || l.zugang.aufsicht, zugriffe: l.zugang.aufsicht,
    },
    stelle: { id: l.stelle.id, name: l.stelle.name, plaetze: l.stelle.plaetze }, einsatz: { id: l.einsatz.id, nummer: l.einsatz.nummer },
    vor_ort: l.zugang.arbeiten && x.R.vonDraussen(l.fall) ? vorOrt(x, l) : null, andere_stellen: l.zugang.arbeiten && x.R.istDraussen(l.fall) ? andereStellen(x, l) : [],
  })
}
function fallName(x) {
  const o = fallOeffnen(x)
  if (o.f) return o
  zugriff(x, o.l, "name", ich(x))
  return gut(x, { name: o.l.fall.name, vorname: o.l.fall.vorname, unbekannt: o.l.fall.unbekannt, sekunden: x.R.GRENZEN.NAME_SICHTBAR_S })
}
/** Wer den Fall geöffnet oder den Namen aufgedeckt hat: für Leitung und ärztliche Leitung. */
function fallZugriffe(x) {
  const l = lageZumFall(x, pfad(x, "id"))
  if (!l) return { f: NICHT_GEFUNDEN }
  if (!l.zugang.aufsicht) return { f: fehler("recht", "Das Zugriffsprotokoll sehen Leitung und ärztliche Leitung.") }
  const v = liste(x.app, "sanitaet_zugriffe", "fall_id = {:f}", "-am", 1000, { f: l.fall.id })
  return gut(x, { zugriffe: v.map(function (r) { return { art: s(r, "art"), am: s(r, "am"), wer: s(r, "person_name"), bildschirm: s(r, "bildschirm_id") !== "" } }) })
}

/**
 * Was an einem Fall geht. wer: arbeiten (im Dienst), auch (dazu, wer ihn abschließen darf: Nachlauf, übernommen),
 * selbst (die Rechnung prüft). frei: ohne Fassung des Falls, weil es keinem anderen etwas überschreibt; ohne Netz
 * Erfasstes (am) ändert nach der Rechnung nie einen neueren Stand und braucht deshalb auch keine. spaet: ohne Netz
 * Erfasstes geht auch nach dem Ende des Zugangs, wenn die Person damals im Dienst war.
 */
const SCHRITTE = {
  einschaetzen: { wer: "arbeiten", spaet: true, frei: function (o) { return o.x.E.txt(o.body.am) !== "" }, neu: true, rechne: function (o) { return o.x.R.einschaetzen(o.f, o.body, o.wer, o.x.jetzt) } },
  nachgesehen: { wer: "arbeiten", spaet: true, frei: function () { return true }, neu: false, rechne: function (o) { return o.x.R.nachgesehen(o.f, o.body, o.wer, o.x.jetzt) } },
  "nachgesehen-zurueck": { wer: "arbeiten", frei: function () { return true }, neu: false, rechne: function (o) { return o.x.R.nachgesehenZurueck(o.f, o.wer, o.x.jetzt) } },
  stand: { wer: "arbeiten", neu: true, rechne: function (o) { return o.x.R.standAendern(o.f, o.body.stand, o.wer, o.x.jetzt) } },
  platz: { wer: "arbeiten", neu: true, rechne: function (o) { return o.x.R.verlegen(o.f, o.body.platz_id, o.l.stelle.plaetze, o.l.faelle, o.wer, o.x.jetzt) } },
  zustaendig: { wer: "arbeiten", neu: true, rechne: zustaendigRechnen },
  angaben: { wer: "auch", neu: true, rechne: function (o) { return o.x.R.angabenAendern(o.f, o.body, o.wer, o.x.jetzt) } },
  notiz: { wer: "auch", spaet: true, frei: function () { return true }, neu: false, rechne: function (o) { return o.x.R.notieren(o.f, o.body, o.wer, o.x.jetzt) } },
  beenden: { wer: "auch", spaet: true, neu: true, rechne: function (o) { return o.x.R.beenden(o.f, o.body, o.wer, o.x.jetzt) } },
  // Notfall draußen. Ein Tipp vom Weg füllt nur eine leere Zeit, Ankommen und Freihalten prüfen den Platz selbst: ohne Fassung
  weg: { wer: "arbeiten", spaet: true, frei: function () { return true }, neu: true, rechne: function (o) { return o.x.R.zeitMelden(o.f, o.body, o.wer, o.x.jetzt) } },
  angekommen: { wer: "arbeiten", spaet: true, frei: function () { return true }, neu: true, rechne: function (o) { return o.x.R.angekommen(o.f, o.body, o.l.stelle.plaetze, o.l.faelle, o.wer, o.x.jetzt) } },
  freihalten: { wer: "arbeiten", frei: function () { return true }, neu: true, rechne: function (o) { return o.x.R.freihalten(o.f, o.body, o.l.stelle.plaetze, o.l.faelle, o.wer, o.x.jetzt) } },
  "zeit-berichtigen": { wer: "auch", spaet: true, neu: true, rechne: function (o) { return o.x.R.zeitBerichtigen(o.f, o.body, o.wer, o.x.jetzt) } },
  "ort-trupp": { wer: "auch", spaet: true, neu: true, rechne: function (o) { return o.x.R.ortTruppAendern(o.f, o.body, o.l.dienst, o.wer, o.x.jetzt) } },
  stelle: {
    wer: "arbeiten", neu: true,
    rechne: function (o) {
      const id = o.x.E.txt(o.body.stelle_id)
      return o.x.R.stelleWechseln(o.f, o.l.stellen.find(function (st) { return st.id === id }) || null, o.l.stelle, o.l.faelle, o.wer, o.x.jetzt)
    },
  },
  "beenden-zurueck": {
    wer: "arbeiten", neu: true,
    rechne: function (o) {
      if (!o.x.R.stelleOffen(o.l.stelle, o.l.faelle, o.x.jetzt)) return { ok: false, grund: "beendet", fehler: "Diese Behandlungsstelle ist bereits beendet." }
      return o.x.R.beendenZurueck(o.f, o.l.stelle.plaetze, o.l.faelle, o.wer, o.x.jetzt)
    },
  },
  uebernehmen: { wer: "selbst", neu: true, rechne: function (o) { return o.x.R.abschlussUebernehmen(o.f, o.l.zugang, o.wer, o.x.jetzt) } },
  stornieren: {
    wer: "selbst", neu: true,
    rechne: function (o) {
      const d = dokuVon(o.y.app, o.f.id)
      return o.x.R.stornieren(o.f, o.body.grund, o.x.R.dokuLeer(d.werte, vorbelegt(o.x, o.l)), o.l.zugang, o.wer, o.x.jetzt)
    },
  },
}
/** Übergeben nur an jemanden, der gerade im Dienst steht; leer: niemand. */
function zustaendigRechnen(o) {
  const id = o.x.E.txt(o.body.user_id)
  if (id === "") return o.x.R.zustaendigSetzen(o.f, null, o.wer, o.x.jetzt)
  const d = o.l.dienst.find(function (e) { return e.user_id === id && o.x.R.eintragGilt(e, o.x.jetzt) })
  const u = d ? finden(o.y.app, "users", id) : null
  if (!u || !o.x.R.personAus(userObjekt(u), o.x.jetzt)) return { ok: false, grund: "ziel", fehler: "Diese Person ist derzeit nicht im Dienst." }
  return o.x.R.zustaendigSetzen(o.f, { id: id, name: s(u, "name") }, o.wer, o.x.jetzt)
}
/** Eine Zeit am Fall wurde berichtigt: Steht im Zwischenstand der Doku noch genau die alte, zieht sie dort mit. */
function zeitenInDoku(y, l, alt, neu) {
  const e = { nummer: l.einsatz.nummer }, d = dokuVon(y.app, alt.id)
  const werte = d.rec ? y.R.zeitenNachziehen(d.werte, y.R.vorbelegungAus(alt, e), y.R.vorbelegungAus(neu, e)) : null
  if (!werte) return
  setzen(d.rec, { werte: werte, version: d.version + 1 })
  y.app.save(d.rec)
}
function fallSchritt(x) {
  const schritt = Object.prototype.hasOwnProperty.call(SCHRITTE, x.schritt) ? SCHRITTE[x.schritt] : null
  if (!schritt) return { f: NICHT_GEFUNDEN }
  return imTx(x, function (y) {
    const l = lageZumFall(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    const f = l.fall, body = x.body
    if (schritt.wer !== "selbst" && !l.zugang.arbeiten && !(schritt.wer === "auch" && x.R.darfAbschliessen(l.zugang, x.k.person.id, f)) && !(schritt.spaet && damalsImDienst(x, l, body))) return { f: keinRecht(x, l) }
    if (schritt.wer === "selbst" && !l.zugang.tafel && !x.R.darfFall(l.zugang, f.id)) return { f: keinRecht(x, l) }
    const werte = einstellungen(y, l.einsatz.organization_id).werte
    const v = vorgang(y, body, { fall_id: f.id, stelle_id: f.stelle_id })
    if (v.f) return v
    if (v.bereits) return gut(y, { fall: fallAntwort(y, l, f, werte), bereits: true })
    if (!(schritt.frei && schritt.frei({ x: x, body: body })) && Number(body.version) !== f.version) {
      return { f: fehler("version", "Eine andere Person hat diesen Fall inzwischen geändert. Bitte erneut prüfen.", { fall: fallAntwort(y, l, f, werte) }) }
    }
    const r = schritt.rechne({ x: x, y: y, l: l, f: f, body: body, wer: x.k.wer })
    if (!r.ok) return { f: ausRechnung(r) }
    const vorher = faelleDer(l)
    // Ein später Tipp, der nur noch in den Verlauf kommt, ändert auch die Fassung nicht
    const neu = fallSchreiben(y, l, f, r.setzen, v.id, schritt.neu && (Object.keys(r.setzen.fall).length > 0 || !schritt.frei))
    l.faelle = mitAenderung(l.faelle, f.id, neu)
    zeitenInDoku(y, l, f, neu)
    vieleVermerken(y, l, vorher, faelleDer(l), werte)
    // Andere Behandlungsstelle: Die Antwort zeigt ihn dort
    l.stelle = l.stellen.find(function (st) { return st.id === neu.stelle_id }) || l.stelle
    // Wer jetzt abgeschlossen oder übernommen hat, darf den Fall danach sehen
    l.zugang = zugang(y, l)
    // vorher: So erkennt ein Gerät, das mehrere Einträge nachreicht, ob dazwischen jemand anderes geändert hat
    return gut(y, { fall: fallAntwort(y, l, neu, werte), bereits: false, vorher: f.version })
  })
}

// ── Doku und Abschluss ──────────────────────────────────────────────────────

function dokuHolen(x) {
  const o = fallOeffnen(x)
  if (o.f) return o
  // Das Formular enthält den Namen: ein eigener Eintrag im Zugriffsprotokoll
  zugriff(x, o.l, "doku", ich(x))
  return gut(x, dokuStand(x, o.l, dokuVon(x.app, o.l.fall.id)))
}
function dokuSchreiben(y, l, d, werte) {
  const am = y.E.pbZeit(y.jetzt)
  const satz = {
    organization_id: l.einsatz.organization_id, fall_id: l.fall.id, werte: werte, version: d.version + 1, geschrieben: y.R.geschriebenDazu(d.geschrieben, y.k.wer, am),
    bearbeitet_am: am, bearbeitet_von: y.k.person.id, bearbeitet_von_name: y.k.name,
  }
  if (d.rec) { setzen(d.rec, satz); y.app.save(d.rec) } else neuerSatz(y, "sanitaet_dokus", "", satz)
  return dokuVon(y.app, l.fall.id)
}
/** Gemeinsam für Speichern und Abschließen: Werte prüfen, Fassung vergleichen. gleich: Es steht schon genau so da. */
function dokuPruefen(x, y, l, d) {
  const w = x.R.dokuWertePruefen(x.body.werte)
  if (!w.ok) return { f: ausRechnung(w) }
  const gleich = !!d.rec && x.F.kanonisch(w.setzen) === x.F.kanonisch(d.werte)
  if (!gleich && Number(x.body.version) !== d.version) {
    return { f: fehler("version", "Eine andere Person hat das Protokoll inzwischen ergänzt. Die Angaben werden zusammengeführt.", dokuStand(y, l, d)) }
  }
  return { werte: w.setzen, gleich: gleich }
}
function dokuSpeichern(x) {
  return imTx(x, function (y) {
    const o = fallOeffnen(y)
    if (o.f) return o
    const l = o.l, f = l.fall
    if (!l.zugang.arbeiten && !x.R.darfAbschliessen(l.zugang, x.k.person.id, f)) return { f: keinRecht(x, l, "Dokumentieren kann, wer im Dienst steht oder den Abschluss übernommen hat.") }
    if (f.stand === "storniert") return { f: fehler("storniert", "Dieser Fall ist storniert.") }
    if (f.ueberfuehrt_am) return { f: fehler("abgeschlossen", "Das Protokoll ist bereits abgeschlossen.") }
    const d = dokuVon(y.app, f.id)
    const w = dokuPruefen(x, y, l, d)
    if (w.f) return w
    const neu = w.gleich ? d : dokuSchreiben(y, l, d, w.werte)
    return gut(y, { version: neu.version, bearbeitet_am: neu.am, geschrieben: dokuStand(y, l, neu).geschrieben, bereits: w.gleich })
  })
}

/** Kennung des Protokolls aus der Kennung des Falls: So entsteht auch bei einem zweiten Anlauf kein zweites. */
function protokollKennung(app, fallId) {
  const id = $security.sha256("responda-sanitaet|" + fallId).slice(0, 15)
  let belegt = false
  try { app.findRecordById("patients", id); belegt = true } catch (err) { belegt = false }
  return belegt ? neueId() : id
}

/**
 * Das Protokoll in patients anlegen und den Fall als überführt kennzeichnen (in der Transaktion des Aufrufers).
 * o: { l, doku, absender, art, ohneVerbleib, signature, mitglied }. Besatzung, Frist, Absender und Druckname setzt
 * patientenPayload wie bei jedem abgesendeten Protokoll; danach laufen dieselben Hooks (Einsatz, Push).
 */
function protokollAnlegen(y, o) {
  const l = o.l, f = l.fall, iso = new Date(y.jetzt).toISOString(), am = y.E.pbZeit(y.jetzt)
  const org = l.einsatz.organization_id
  const werte = y.R.protokollWerte({ werte: o.doku.werte || {}, vorbelegt: vorbelegt(y, l), einsatzNummer: l.einsatz.nummer, signature: o.signature || "" })
  const v = liste(y.app, "sanitaet_verlauf", "fall_id = {:f}", "am", 5000, { f: f.id }).map(function (r) { return alsObjekt(r, "sanitaet_verlauf") })
  const payload = y.F.patientenPayload(werte, {
    maske: "doku", absender: o.absender, eingangMs: y.jetzt, pruefsumme: $security.sha256(y.F.kanonisch(werte)), mitglieder: y.F.mitgliederLaden(y.app, org), orgId: org, mitglied: o.mitglied, jetzt: y.jetzt,
  })
  payload.sanitaetsdienst = y.R.sanitaetSchluessel({ fall: f, stelle: l.stelle, verlauf: v, geschrieben: o.doku.geschrieben, dienst: l.dienst, abschluss: { art: o.art, am: iso, ohneVerbleib: !!o.ohneVerbleib } })
  const id = protokollKennung(y.app, f.id)
  const satz = { organization_id: org, title: y.R.protokollTitel(werte, f.nummer), status: "offen", payload: payload }
  if (y.F.feldDa(y.app, "patients", "absender_status")) satz.absender_status = o.absender.status
  neuerSatz(y, "patients", id, satz)
  const rec = l.fallRec[f.id]
  setzen(rec, { ueberfuehrt_am: am, protokoll_id: id, version: f.version + 1 })
  y.app.save(rec)
  return id
}

function fallAbschliessen(x) {
  return imTx(x, function (y) {
    // Vor der Frage nach dem Zugang: Im Nachlauf endet er mit dem Abschluss. Kommt die Antwort nicht an und das Gerät
    // fragt noch einmal, soll dieselbe Person ihr „abgeschlossen“ bekommen und keine Ablehnung.
    const l = lageZumFall(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    const f = l.fall
    const v = vorgang(y, x.body, { fall_id: f.id, stelle_id: f.stelle_id })
    if (!v.f && v.bereits && f.ueberfuehrt_am) return gut(y, { protokoll_id: f.protokoll_id, bereits: true })
    if (!x.R.darfFall(l.zugang, f.id)) return { f: keinRecht(x, l, "Diesen Fall kannst du nicht öffnen.") }
    if (v.f) return v
    const r = x.R.abschlussPruefen(f, l.zugang, x.k.person.id)
    if (!r.ok) return { f: ausRechnung(r) }
    const sig = x.R.signaturPruefen(x.body.signature)
    if (!sig.ok) return { f: ausRechnung(sig) }
    let d = dokuVon(y.app, f.id)
    if (x.E.hat(x.body, "werte")) {
      const w = dokuPruefen(x, y, l, d)
      if (w.f) return w
      if (!w.gleich) d = dokuSchreiben(y, l, d, w.werte)
    } else if (Number(x.body.version) !== d.version) {
      return { f: fehler("version", "Eine andere Person hat das Protokoll inzwischen ergänzt. Bitte erneut prüfen.", dokuStand(y, l, d)) }
    }
    verlauf(y, { id: v.id, einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, fall_id: f.id, v: vEintrag(y, "abgeschlossen") })
    const org = x.F.orgPerId(y.app, l.einsatz.organization_id)
    const name = x.F.kontoName({ name: x.k.name })
    const absender = x.F.absenderEintrag({ person: { id: x.k.person.id }, name: name, status: "bestaetigt", weg: "anmeldung" }, x.F.absenderModus(org ? org.form_config : null, "patienten"), new Date(x.jetzt).toISOString())
    const id = protokollAnlegen(y, { l: l, doku: d, absender: absender, art: "person", signature: sig.setzen.signature, mitglied: true })
    return gut(y, { protokoll_id: id, bereits: false })
  })
}

// ── Großer Bildschirm ───────────────────────────────────────────────────────

function bildschirmAnlegen(x) {
  return imTx(x, function (y) {
    const l = lageZurStelle(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    if (!l.zugang.leiten) return { f: fehler("recht", "Einen Bildschirm koppeln die Leitung der Stelle, die Führung oder die Leitung.") }
    if (!x.R.stelleOffen(l.stelle, l.faelle, x.jetzt)) return { f: fehler("beendet", "Diese Behandlungsstelle ist beendet.") }
    const da = liste(y.app, "sanitaet_bildschirme", "stelle_id = {:s} && status != 'getrennt'", "", 100, { s: l.stelle.id })
    let zahl = 0
    da.forEach(function (r) {
      // Abgelaufene Codes, die niemand eingelöst hat, zählen nicht
      if (s(r, "status") === "wartet" && !x.R.codeGilt(alsObjekt(r, "sanitaet_bildschirme"), x.jetzt)) { setzen(r, { status: "getrennt", code_hash: "", beendet_am: x.E.pbZeit(x.jetzt) }); y.app.save(r) } else zahl++
    })
    if (zahl >= x.R.GRENZEN.BILDSCHIRME_MAX) return { f: fehler("zu_viele", "Höchstens " + x.R.GRENZEN.BILDSCHIRME_MAX + " Bildschirme je Stelle. Bitte zuerst einen trennen.") }
    const code = $security.randomStringWithAlphabet(x.R.CODE_LAENGE, x.R.CODE_ZEICHEN)
    const bis = x.E.pbZeit(x.jetzt + x.R.GRENZEN.CODE_MIN * 60000)
    const name = x.R.bildschirmName(x.body.name)
    const rec = neuerSatz(y, "sanitaet_bildschirme", "", {
      organization_id: l.einsatz.organization_id, einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, name: name, status: "wartet", code_hash: $security.sha256("code|" + code), code_bis: bis,
      erstellt_von: x.k.person.id, erstellt_von_name: x.k.name,
    })
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, v: vEintrag(y, "bildschirm_code", { text: name }) })
    return gut(y, { bildschirm: { id: rec.id, name: name }, code: x.R.codeText(code), bis: bis })
  })
}
function bildschirme(x) {
  const l = lageZurStelle(x, pfad(x, "id"))
  if (!l) return { f: NICHT_GEFUNDEN }
  if (!l.zugang.leiten) return { f: keinRecht(x, l) }
  const da = liste(x.app, "sanitaet_bildschirme", "stelle_id = {:s} && status != 'getrennt'", "name", 100, { s: l.stelle.id }).map(function (r) { return alsObjekt(r, "sanitaet_bildschirme") })
  return gut(x, {
    bildschirme: da.filter(function (o) { return o.status === "gekoppelt" || x.R.codeGilt(o, x.jetzt) })
      .map(function (o) { return { id: o.id, name: o.name, status: o.status, code_bis: o.status === "wartet" ? o.code_bis : "", gekoppelt_am: o.gekoppelt_am, zuletzt_am: o.zuletzt_am, von: o.erstellt_von_name } }),
  })
}
function bildschirmTrennen(x) {
  return imTx(x, function (y) {
    const l = lageZurStelle(y, pfad(x, "id"))
    if (!l) return { f: NICHT_GEFUNDEN }
    if (!l.zugang.leiten) return { f: fehler("recht", "Einen Bildschirm trennen die Leitung der Stelle, die Führung oder die Leitung.") }
    const rec = finden(y.app, "sanitaet_bildschirme", x.E.txt(x.body.bildschirm_id))
    if (!rec || s(rec, "stelle_id") !== l.stelle.id) return { f: NICHT_GEFUNDEN }
    if (s(rec, "status") === "getrennt") return gut(y, { bereits: true })
    setzen(rec, { status: "getrennt", code_hash: "", token_hash: "", beendet_am: x.E.pbZeit(x.jetzt) })
    y.app.save(rec)
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, v: vEintrag(y, "bildschirm_getrennt", { text: s(rec, "name") }) })
    return gut(y, { bereits: false })
  })
}

const CODE_FALSCH = "Dieser Code stimmt nicht oder ist abgelaufen."
/** Code gegen den Schlüssel des Geräts tauschen, genau einmal. Ohne Anmeldung, deshalb je Netz begrenzt. */
function bildschirmKoppeln(x) {
  const d = x.F.zaehlen(x.app, "sanitaet:koppeln:" + x.F.ipTopf(x.F.realIP(x.e)), { fensterMs: 10 * 60000, max: 20 }, x.jetzt)
  if (!d.erlaubt) return { f: { status: 429, grund: "drossel", fehler: "Zu viele Versuche. Bitte in einigen Minuten erneut.", extra: { sekunden: d.sekunden } } }
  const code = x.R.codeSauber(x.body.code)
  if (!code) return { f: fehler("code", CODE_FALSCH) }
  return imTx(x, function (y) {
    const rec = ersteVon(y.app, "sanitaet_bildschirme", "code_hash = {:h} && status = 'wartet'", { h: $security.sha256("code|" + code) })
    if (!rec || !x.R.codeGilt(alsObjekt(rec, "sanitaet_bildschirme"), x.jetzt)) return { f: fehler("code", CODE_FALSCH) }
    const token = $security.randomString(64)
    setzen(rec, { status: "gekoppelt", code_hash: "", token_hash: $security.sha256("token|" + token), gekoppelt_am: x.E.pbZeit(x.jetzt), zuletzt_am: x.E.pbZeit(x.jetzt) })
    const l = bildschirmLage(y, rec)
    if (l.f) return l
    y.app.save(rec)
    const wer = { art: "bildschirm_gekoppelt", am: x.E.pbZeit(x.jetzt), person_id: s(rec, "erstellt_von"), person_name: s(rec, "erstellt_von_name"), text: s(rec, "name") }
    verlauf(y, { organization_id: l.einsatz.organization_id, einsatz_id: l.einsatz.id, stelle_id: l.stelle.id, v: wer })
    return gut(y, { token: token, name: s(rec, "name"), stelle: l.stelle.name })
  })
}
/** Lage für einen Bildschirm: nur seine Stelle, nur solange ihr Dienst läuft. */
function bildschirmLage(x, rec) {
  const bs = alsObjekt(rec, "sanitaet_bildschirme")
  const stRec = finden(x.app, "sanitaet_stellen", bs.stelle_id), eRec = finden(x.app, "einsaetze", bs.einsatz_id)
  let org = null
  try { org = x.app.findRecordById("organizations", bs.organization_id) } catch (err) { org = null }
  const stelle = stRec ? alsStelle(x.R, stRec) : null, einsatz = eRec ? alsEinsatz(x.E, eRec) : null
  const faelle = stelle ? liste(x.app, "sanitaet_faelle", "stelle_id = {:s}", "nummer", FAELLE_MAX, { s: stelle.id }).map(function (r) { return alsObjekt(r, "sanitaet_faelle") }) : []
  const r = x.R.bildschirmGilt({ bildschirm: bs, stelle: stelle, einsatz: einsatz, modul: orgFrei(x.R, org), faelle: faelle, jetzt: x.jetzt })
  if (!r.ok) return { f: ausRechnung(r) }
  return { bildschirm: bs, rec: rec, stelle: stelle, einsatz: einsatz, faelle: faelle }
}
function bildschirmVon(x) {
  const token = x.E.txt(x.body.token)
  const rec = token.length === 64 ? ersteVon(x.app, "sanitaet_bildschirme", "token_hash = {:h}", { h: $security.sha256("token|" + token) }) : null
  if (!rec) return { f: fehler("getrennt", "Dieser Bildschirm ist nicht gekoppelt.") }
  return bildschirmLage(x, rec)
}
function bildschirmTafel(x) {
  const l = bildschirmVon(x)
  if (l.f) return l
  const ein = einstellungen(x, l.einsatz.organization_id)
  const zuletzt = x.E.zeitMs(l.bildschirm.zuletzt_am)
  if (zuletzt === null || x.jetzt - zuletzt > 60000) { l.rec.set("zuletzt_am", x.E.pbZeit(x.jetzt)); x.app.save(l.rec) }
  return gut(x, { name: l.bildschirm.name, tafel: x.R.tafelFuerBildschirm(x.R.tafel(l.stelle, l.faelle, ein.werte, x.jetzt)), pin: ein.roh.pin_hash !== "" })
}
/** PIN prüfen: 5 falsche Eingaben je Bildschirm sperren 15 Minuten. null: in Ordnung. */
function pinPruefen(x, ein, bildschirmId) {
  if (ein.roh.pin_hash === "") return null
  const G = x.R.GRENZEN, schluessel = "sanitaet:pin:" + bildschirmId, store = x.app.store()
  const sperre = G.PIN_SPERRE_MIN * 60000
  const alt = store.get(schluessel)
  const lauf = alt && Number(alt.ab) + sperre > x.jetzt ? alt : { n: 0, ab: x.jetzt }
  if (Number(lauf.n) >= G.PIN_VERSUCHE) return { status: 429, grund: "pin_gesperrt", fehler: "Zu viele falsche Eingaben. Bitte in " + G.PIN_SPERRE_MIN + " Minuten erneut.", extra: null }
  const pin = x.R.pinSauber(x.body.pin)
  if (!pin) return { status: 403, grund: "pin_noetig", fehler: "Bitte die PIN eingeben.", extra: null }
  if ($security.equal($security.sha256(ein.roh.pin_salz + "|" + pin), ein.roh.pin_hash)) { store.remove(schluessel); return null }
  store.set(schluessel, { n: Number(lauf.n) + 1, ab: Number(lauf.ab) })
  return { status: 403, grund: "pin_falsch", fehler: "Die PIN stimmt nicht.", extra: null }
}
function bildschirmName(x) {
  const l = bildschirmVon(x)
  if (l.f) return l
  const p = pinPruefen(x, einstellungen(x, l.einsatz.organization_id), l.bildschirm.id)
  if (p) return { f: p }
  l.fall = l.faelle.find(function (f) { return f.id === x.E.txt(x.body.fall_id) && x.R.istAnwesend(f) }) || null
  if (!l.fall) return { f: NICHT_GEFUNDEN }
  zugriff(x, l, "name", { person_name: "Bildschirm " + l.bildschirm.name, bildschirm_id: l.bildschirm.id })
  return gut(x, { name: x.R.nameFuerBildschirm(l.fall), nummer: l.fall.nummer, sekunden: x.R.GRENZEN.NAME_SICHTBAR_S })
}

// ── Takt: überführen, beenden, löschen ──────────────────────────────────────

const SERVER_WER = { id: "", name: "Server" }

/** x ohne Anfrage: für den Takt */
function ohneAnfrage(app, M, neu, jetzt) { return { e: null, app: app, R: M.R, E: M.E, F: M.F, neu: neu, jetzt: jetzt, k: { person: { id: "", organization_id: "" }, name: "Server", wer: SERVER_WER } } }

function stelleLaden(x, app, stelleId) {
  const rec = finden(app, "sanitaet_stellen", stelleId)
  if (!rec) return null
  const st = alsStelle(x.R, rec), eRec = finden(app, "einsaetze", st.einsatz_id), l = { rec: rec, stelle: st, faelle: [], fallRec: {} }
  l.einsatz = eRec ? alsEinsatz(x.E, eRec) : { id: st.einsatz_id, organization_id: st.organization_id, nummer: st.einsatz_nummer, status: "" }
  liste(app, "sanitaet_faelle", "stelle_id = {:s}", "nummer", FAELLE_MAX + 100, { s: stelleId }).forEach(function (r) { l.faelle.push(alsObjekt(r, "sanitaet_faelle")); l.fallRec[r.id] = r })
  return l
}
// ── Nachbereitung ───────────────────────────────────────────────────────────
// Auswertung ohne Namen (R.auswerten) und die Zeiten aus der Dienstliste als Vorschlag für „Ich war dabei“. Gespeichert
// wird je Behandlungsstelle genau einmal, sobald jeder Fall Protokoll oder storniert ist: nur Zahlen, ohne Kennung eines
// Falls oder einer Einsatzkraft. Vorher wird aus den Fällen gerechnet. Danach dürfen die Arbeitsdaten nach 30 Tagen weg.

function auswertungVon(app, stelleId) { return ersteVon(app, "sanitaet_auswertungen", "stelle_id = {:s}", { s: stelleId }) }
function dienstlisteVon(app, einsatzId, orgId) {
  return liste(app, "sanitaet_dienstliste", "einsatz_id = {:e} && organization_id = {:o}", "name", 2000, { e: einsatzId, o: orgId }).map(function (r) { return alsObjekt(r, "sanitaet_dienstliste") })
}
/** Letzter Patient je Stelle, so viel wie R.dienstEnde braucht; sind die Fälle schon gelöscht, aus der Auswertung. */
function letzteDer(x, stellen) {
  const aus = []
  stellen.forEach(function (st) {
    const a = auswertungVon(x.app, st.id)
    if (a) { aus.push({ stelle_id: st.id, stand: "beendet", beendet_am: s(a, "bis") }); return }
    const spaet = x.E.zeitMs(st.bis)
    if (spaet === null) return
    const l = liste(x.app, "sanitaet_faelle", "stelle_id = {:s} && stand = 'beendet' && beendet_am != '' && beendet_am <= {:t}", "-beendet_am", 1, { s: st.id, t: x.E.pbZeit(spaet + x.R.GRENZEN.UEBERZIEHEN_H * 3600000) })
    if (l.length) aus.push({ stelle_id: st.id, stand: "beendet", beendet_am: s(l[0], "beendet_am") })
  })
  return aus
}
/** Satz für die Auswertung einer beendeten Stelle: gespeichert oder aus den Fällen. Nummer und Titel wie jetzt am Einsatz. */
function auswertungSatz(x, st, einsatzRec) {
  const a = auswertungVon(x.app, st.id), e = einsatzRec ? alsEinsatz(x.E, einsatzRec) : null
  if (a) {
    return {
      einsatz_id: s(a, "einsatz_id"), einsatz_nummer: e ? e.nummer : s(a, "einsatz_nummer"), einsatz_titel: e ? e.stichwort : s(a, "einsatz_titel"), stelle_id: st.id, stelle_name: s(a, "stelle_name"),
      von: s(a, "von"), bis: s(a, "bis"), personen: z(a, "personen"), zahlen: json(s(a, "zahlen"), { patienten: 0, nur_gesamt: true }),
    }
  }
  const faelle = liste(x.app, "sanitaet_faelle", "stelle_id = {:s}", "", FAELLE_MAX + 100, { s: st.id }).map(function (r) { return alsObjekt(r, "sanitaet_faelle") })
  const ende = x.R.dienstEnde(st, faelle)
  return {
    einsatz_id: st.einsatz_id, einsatz_nummer: e ? e.nummer : st.einsatz_nummer, einsatz_titel: e ? e.stichwort : "", stelle_id: st.id, stelle_name: st.name,
    von: st.von, bis: ende === null ? st.bis : x.E.pbZeit(ende), personen: x.R.personenImDienst(dienstlisteVon(x.app, st.einsatz_id, st.organization_id), ende),
    zahlen: x.R.auswerten(st, faelle, einstellungen(x, st.organization_id).werte),
  }
}
/**
 * Die Zahlen einer Stelle festhalten, genau einmal. dringend: auch, wenn noch etwas offen ist (gleich gehen Fälle weg).
 * Gibt zurück, ob gespeichert wurde.
 */
function auswertungSichern(x, stelleId, dringend) {
  const l = stelleLaden(x, x.app, stelleId)
  if (!l || l.stelle.status !== "beendet" || auswertungVon(x.app, stelleId)) return false
  if (!dringend && !x.R.auswertungFertig(l.stelle, l.faelle)) return false
  const satz = auswertungSatz(x, l.stelle, finden(x.app, "einsaetze", l.stelle.einsatz_id))
  neuerSatz(x, "sanitaet_auswertungen", neueId(), Object.assign({ organization_id: l.stelle.organization_id }, satz, { zahlen: satz.zahlen }))
  return true
}

function auswertungenHolen(x) {
  const org = x.k.person.organization_id
  if (!x.R.darfAuswertung(x.k.person)) return { f: fehler("recht", TEXT_AUSWERTUNG) }
  const jahr = Number(pfad(x, "jahr")), heute = x.R.jahrVon(x.E.pbZeit(x.jetzt))
  if (!(jahr >= 2020 && jahr <= heute + 1) || jahr % 1 !== 0) return { f: fehler("jahr", "Dieses Jahr gibt es hier nicht.") }
  const g = x.R.jahrSpanne(jahr), stellen = {}, saetze = [], einsatz = {}
  const einsatzRec = function (id) { if (!(id in einsatz)) { const r = finden(x.app, "einsaetze", id); einsatz[id] = r && s(r, "organization_id") === org ? r : null } return einsatz[id] }
  const f = { o: org, a: g.von, b: g.bis }
  liste(x.app, "sanitaet_stellen", "organization_id = {:o} && status = 'beendet' && von >= {:a} && von < {:b}", "-von", 2000, f).forEach(function (r) {
    const st = alsStelle(x.R, r)
    stellen[r.id] = true
    saetze.push(auswertungSatz(x, st, einsatzRec(st.einsatz_id)))
  })
  // Stellen ohne Einsatz gehen nach einem Jahr, ihre Zahlen bleiben
  liste(x.app, "sanitaet_auswertungen", "organization_id = {:o} && von >= {:a} && von < {:b}", "-von", 2000, f).forEach(function (r) {
    if (!stellen[s(r, "stelle_id")]) saetze.push(auswertungSatz(x, { id: s(r, "stelle_id") }, einsatzRec(s(r, "einsatz_id"))))
  })
  let erstes = heute
  const alt = [liste(x.app, "sanitaet_stellen", "organization_id = {:o} && status = 'beendet'", "von", 1, f), liste(x.app, "sanitaet_auswertungen", "organization_id = {:o}", "von", 1, f)]
  alt.forEach(function (l) { const j = l.length ? x.R.jahrVon(s(l[0], "von")) : null; if (j !== null && j < erstes) erstes = j })
  return gut(x, { jahr: jahr, erstes: erstes, letztes: heute, stellen: saetze })
}

/** Alle beendeten Stellen eines Einsatzes; auch wenn es den Einsatz nicht mehr gibt, nur die der eigenen Organisation. */
function auswertungHolen(x) {
  const org = x.k.person.organization_id, id = pfad(x, "id")
  if (!x.R.darfAuswertung(x.k.person)) return { f: fehler("recht", TEXT_AUSWERTUNG) }
  if (!KENNUNG.test(id)) return { f: fehler("einsatz", x.R.GRUND_TEXTE.einsatz) }
  let rec = finden(x.app, "einsaetze", id)
  if (rec && s(rec, "organization_id") !== org) rec = null
  const f = { e: id, o: org }, stellen = {}, saetze = []
  let offen = 0
  liste(x.app, "sanitaet_stellen", "einsatz_id = {:e} && organization_id = {:o}", "von", 200, f).forEach(function (r) {
    stellen[r.id] = true
    if (s(r, "status") === "beendet") saetze.push(auswertungSatz(x, alsStelle(x.R, r), rec)); else offen++
  })
  liste(x.app, "sanitaet_auswertungen", "einsatz_id = {:e} && organization_id = {:o}", "von", 200, f).forEach(function (r) {
    if (!stellen[s(r, "stelle_id")]) saetze.push(auswertungSatz(x, { id: s(r, "stelle_id") }, rec))
  })
  if (!rec && !saetze.length) return { f: fehler("einsatz", x.R.GRUND_TEXTE.einsatz) }
  return gut(x, { stellen: saetze, offen: offen })
}

/** Was nach einem Dienst noch offen ist: Protokolle und Einsatzzeiten; dazu die Zeiten aus der Dienstliste. */
function nachbereitungVon(x, l) {
  const p = x.k.person, darfZeiten = p.leitung || p.fuehrung, protokolle = { gesamt: 0, fertig: 0, offen: [] }, letzte = letzteDer(x, l.stellen)
  const stellen = l.stellen.map(function (st) {
    const a = auswertungVon(x.app, st.id), eigene = x.R.gezaehlt(st, l.faelle), n = a ? json(s(a, "zahlen"), { patienten: 0 }).patienten : eigene.length
    const offen = a ? [] : eigene.filter(function (f) { return f.ueberfuehrt_am === "" })
    protokolle.gesamt += n
    protokolle.fertig += n - offen.length
    const ende = x.R.stelleEnde(st, l.faelle)
    offen.forEach(function (f) {
      protokolle.offen.push({ fall_id: f.id, nummer: f.nummer, zustaendig: f.zustaendig_name, bis: ende === null ? "" : x.E.pbZeit(ende + x.R.GRENZEN.UEBERFUEHREN_H * 3600000) })
    })
    // Beendet: das wirkliche Ende wie in Auswertung und Dienstliste, nicht das geplante
    const zu = st.status === "beendet" ? x.R.dienstEnde(st, letzte) : null
    return { id: st.id, name: st.name, status: st.status, von: st.von, bis: a ? s(a, "bis") : zu === null ? st.bis : x.E.pbZeit(zu), patienten: n }
  })
  let zeiten = null
  if (darfZeiten && sammlungDa(x.app, "einsatz_anwesenheit")) {
    const dz = x.R.dienstzeiten(l.dienst, l.stellen, letzte)
    const e = liste(x.app, "einsatz_anwesenheit", "einsatz_id = {:e} && organization_id = {:o}", "", 5000, { e: l.einsatz.id, o: p.organization_id }).map(function (r) {
      return { id: r.id, user_id: s(r, "user_id"), status: s(r, "status"), von: s(r, "von"), bis: s(r, "bis") }
    })
    const ab = x.R.zeitenAbgleich(e, dz)
    zeiten = { offen: ab.gleich.length + ab.anders.length, fehlt: ab.fehlt.length, liste: dz }
  }
  return { fertig: l.stellen.length > 0 && l.stellen.every(function (st) { return st.status === "beendet" }), stellen: stellen, protokolle: protokolle, darf_protokolle: p.leitung || p.aerztlich, zeiten: zeiten }
}
function nachbereitungHolen(x) {
  if (!x.R.darfAuswertung(x.k.person)) return { f: fehler("recht", TEXT_AUSWERTUNG) }
  const l = lage(x, pfad(x, "id"))
  if (!l) return { f: fehler("einsatz", x.R.GRUND_TEXTE.einsatz) }
  return gut(x, nachbereitungVon(x, l))
}
/** Dienste der letzten 30 Tage, der neueste zuerst: für die Startseite */
function nachbereitungListe(x) {
  if (!x.R.darfAuswertung(x.k.person)) return gut(x, { dienste: [] })
  const ids = [], aus = []
  liste(x.app, "sanitaet_stellen", "organization_id = {:o} && status = 'beendet' && beendet_am > {:t}", "-beendet_am", 200, { o: x.k.person.organization_id, t: x.E.pbZeit(x.jetzt - 30 * 86400000) })
    .forEach(function (r) { const id = s(r, "einsatz_id"); if (ids.indexOf(id) < 0) ids.push(id) })
  ids.slice(0, 5).forEach(function (id) {
    const l = lage(x, id)
    if (!l) return
    const n = nachbereitungVon(x, l)
    if (!n.fertig) return
    aus.push({
      einsatz: { id: l.einsatz.id, nummer: l.einsatz.nummer, stichwort: l.einsatz.stichwort, beginn: l.einsatz.beginn }, patienten: n.protokolle.gesamt,
      protokolle_offen: n.protokolle.offen.length, zeiten_offen: n.zeiten ? n.zeiten.offen : 0,
    })
  })
  return gut(x, { dienste: aus })
}

/** Eigene Zeiten aus der Dienstliste der letzten 30 Tage, als Vorschlag für „Ich war dabei“. Trägt nichts ein. */
function meineZeiten(x) {
  const p = x.k.person, aus = []
  liste(x.app, "sanitaet_dienstliste", "user_id = {:u} && organization_id = {:o} && (status = 'aktiv' || status = 'ausgetragen')", "-updated", 60, { u: p.id, o: p.organization_id }).forEach(function (r) {
    const rec = finden(x.app, "einsaetze", s(r, "einsatz_id"))
    if (!rec || s(rec, "organization_id") !== p.organization_id) return
    const e = alsEinsatz(x.E, rec), beginn = x.E.zeitMs(e.beginn)
    if (e.herkunft === "probe" || beginn === null || x.jetzt - beginn > 30 * 86400000) return
    const stellen = liste(x.app, "sanitaet_stellen", "einsatz_id = {:e} && organization_id = {:o}", "von", 200, { e: e.id, o: p.organization_id }).map(function (q) { return alsStelle(x.R, q) })
    const d = x.R.dienstzeiten([alsObjekt(r, "sanitaet_dienstliste")], stellen, letzteDer(x, stellen))[0]
    if (d) aus.push({ einsatz_id: e.id, nummer: e.nummer, stichwort: e.stichwort, beginn: e.beginn, von: d.von, bis: d.bis })
  })
  return gut(x, { zeiten: aus })
}

/** Ein offenes Protokoll 24 h nach dem Ende des Dienstes übernehmen, damit es nicht unsichtbar bleibt. */
function vomServer(x, stelleId, fallId) {
  return imTx(x, function (y) {
    const l = stelleLaden(y, y.app, stelleId)
    if (l) l.fall = l.faelle.find(function (f) { return f.id === fallId }) || null
    const auftrag = l ? x.R.zuUeberfuehren(l.stelle, l.faelle, x.jetzt).find(function (a) { return a.id === fallId }) : null
    if (!auftrag) return gut(y, { uebersprungen: true })
    y.k = Object.assign({}, x.k, { person: { id: "", organization_id: l.einsatz.organization_id } })
    const am = x.E.pbZeit(x.jetzt)
    if (auftrag.ohneVerbleib) {
      const stand = { stand: "beendet", stand_davor: l.fall.stand, beendet_am: am, halt_platz_id: "" }
      setzen(l.fallRec[fallId], stand)
      l.fall = Object.assign({}, l.fall, stand)
    }
    verlauf(y, { einsatz_id: l.einsatz.id, stelle_id: stelleId, fall_id: fallId, v: vEintrag(y, "vom_server", { text: x.R.NICHT_ABGESCHLOSSEN + (auftrag.ohneVerbleib ? " Ohne Verbleib." : "") }) })
    const iso = new Date(x.jetzt).toISOString()
    // Wer mitgeschrieben hat, liest es; dafür die Dienstliste (entzogen)
    l.dienst = liste(y.app, "sanitaet_dienstliste", "einsatz_id = {:e} && organization_id = {:o}", "name", 2000, { e: l.einsatz.id, o: l.einsatz.organization_id }).map(function (r) { return alsObjekt(r, "sanitaet_dienstliste") })
    const absender = { id: "", name: "", status: "ohne_unterschrift", weg: "server", modus: "", am: "", abschluss: { id: "", name: "Server", am: iso, grund: x.R.NICHT_ABGESCHLOSSEN } }
    protokollAnlegen(y, { l: l, doku: dokuVon(y.app, fallId), absender: absender, art: "server", ohneVerbleib: auftrag.ohneVerbleib, signature: "", mitglied: false })
    return gut(y, {})
  })
}

/**
 * Darf dieser Datensatz jetzt gelöscht werden? Genau das prüft auch onRecordDelete, für jeden Weg: Arbeitsdaten eines
 * Falls 30 Tage nach der Überführung oder dem Storno, Nachweise ein Jahr; sonst nie.
 */
function darfWeg(app, R, sammlung, rec, jetzt) {
  const fallWeg = function (id) { const f = finden(app, "sanitaet_faelle", id); return !f || R.arbeitsdatenLoeschbar(alsObjekt(f, "sanitaet_faelle"), jetzt) }
  switch (sammlung) {
    case "sanitaet_faelle": return R.arbeitsdatenLoeschbar(alsObjekt(rec, sammlung), jetzt)
    case "sanitaet_dokus": return fallWeg(s(rec, "fall_id"))
    case "sanitaet_verlauf": return s(rec, "fall_id") ? fallWeg(s(rec, "fall_id")) : R.nachweisLoeschbar(s(rec, "am"), jetzt)
    case "sanitaet_zugriffe": return R.nachweisLoeschbar(s(rec, "am"), jetzt)
    case "sanitaet_dienstliste": case "sanitaet_bildschirme": return R.nachweisLoeschbar(s(rec, "updated"), jetzt)
    case "sanitaet_stellen": {
      // Eine Stelle bleibt, solange es ihren Einsatz gibt; nur ohne Einsatz und ohne Fälle geht sie nach einem Jahr
      if (s(rec, "status") !== "beendet" || !R.nachweisLoeschbar(s(rec, "beendet_am"), jetzt)) return false
      return !finden(app, "einsaetze", s(rec, "einsatz_id")) && !ersteVon(app, "sanitaet_faelle", "stelle_id = {:s}", { s: rec.id })
    }
    // Auswertungen (nur Zahlen), Einstellungen, Standorte
    default: return false
  }
}

/** Ein Lauf. Ein Fehler an einem Fall hält die anderen nicht auf; im Log stehen nur Zahlen und Kennungen. */
function takt(app, M, neu, jetzt) {
  const x = ohneAnfrage(app, M, neu, jetzt), R = M.R, E = M.E
  const n = { ueberfuehrt: 0, beendet: 0, gesichert: 0, geloescht: 0, fehler: 0 }
  const versuch = function (was, id, fn) {
    try { fn() } catch (err) { n.fehler++; app.logger().error("[sanitaet] Takt: " + was + " gescheitert", "id", id, "fehler", String((err && err.message) || err).slice(0, 200)) }
  }
  // 1. Offene Protokolle übernehmen; danach die Stelle beenden, wenn niemand sie beendet hat
  const stellen = []
  liste(app, "sanitaet_faelle", "ueberfuehrt_am = '' && stand != 'storniert'", "", 20000, {}).forEach(function (r) { const id = s(r, "stelle_id"); if (stellen.indexOf(id) < 0) stellen.push(id) })
  liste(app, "sanitaet_stellen", "status = 'offen'", "", 5000, {}).forEach(function (r) { if (stellen.indexOf(r.id) < 0) stellen.push(r.id) })
  stellen.forEach(function (id) {
    versuch("Stelle", id, function () {
      const l = stelleLaden(x, app, id)
      if (!l) return
      R.zuUeberfuehren(l.stelle, l.faelle, jetzt).forEach(function (a) { versuch("Überführen", a.id, function () { const r = vomServer(x, id, a.id); if (r.ok && !r.extra.uebersprungen) n.ueberfuehrt++ }) })
      const ende = R.stelleEnde(l.stelle, l.faelle)
      if (l.stelle.status !== "offen" || ende === null || jetzt <= ende + R.GRENZEN.UEBERFUEHREN_H * 3600000) return
      imTx(x, function (y) {
        const m = stelleLaden(y, y.app, id)
        if (m.stelle.status !== "offen" || m.faelle.some(R.istLaufend)) return gut(y, {})
        setzen(m.rec, { status: "beendet", beendet_am: E.pbZeit(jetzt) })
        y.app.save(m.rec)
        bildschirmeTrennen(y.app, id, E.pbZeit(jetzt))
        verlauf(y, { organization_id: m.stelle.organization_id, einsatz_id: m.stelle.einsatz_id, stelle_id: id, v: vEintrag(y, "stelle_beendet", { text: "Vom Server beendet, 24 Stunden nach dem Ende." }) })
        n.beendet++
        return gut(y, {})
      })
    })
  })
  // 2. Zahlen ohne Namen festhalten, sobald an einer beendeten Stelle nichts mehr offen ist
  const sichern = function (id, dringend) { imTx(x, function (y) { if (auswertungSichern(y, id, dringend)) n.gesichert++; return gut(y, {}) }) }
  liste(app, "sanitaet_stellen", "status = 'beendet' && beendet_am > {:t}", "", 5000, { t: E.pbZeit(jetzt - 60 * 86400000) }).forEach(function (r) {
    if (!auswertungVon(app, r.id)) versuch("Auswertung", r.id, function () { sichern(r.id, false) })
  })
  // 3. Arbeitsdaten 30 Tage nach der Überführung oder dem Storno. Fehlen die Zahlen noch (lange kein Takt), erst sie;
  //    klappt das nicht, geht der Patient trotzdem: Die Frist zählt mehr als die Statistik.
  const alt30 = E.pbZeit(jetzt - R.GRENZEN.ARBEITSDATEN_TAGE * 86400000)
  liste(app, "sanitaet_faelle", "(ueberfuehrt_am != '' && ueberfuehrt_am < {:t}) || (stand = 'storniert' && storniert_am != '' && storniert_am < {:t})", "", 500, { t: alt30 }).forEach(function (r) {
    versuch("Löschen", r.id, function () {
      if (!darfWeg(app, R, "sanitaet_faelle", r, jetzt)) return
      const stelleId = s(r, "stelle_id")
      if (!auswertungVon(app, stelleId)) versuch("Auswertung", stelleId, function () { sichern(stelleId, true) })
      app.runInTransaction(function (tx) {
        sperren(tx)
        liste(tx, "sanitaet_dokus", "fall_id = {:f}", "", 10, { f: r.id }).forEach(function (q) { tx.delete(q) })
        liste(tx, "sanitaet_verlauf", "fall_id = {:f}", "", 5000, { f: r.id }).forEach(function (q) { tx.delete(q) })
        tx.delete(tx.findRecordById("sanitaet_faelle", r.id))
      })
      n.geloescht++
    })
  })
  // 4. Nachweise nach einem Jahr
  const alt365 = E.pbZeit(jetzt - R.GRENZEN.ZUGRIFFE_TAGE * 86400000)
  const jahr = [["sanitaet_zugriffe", "am < {:t}"], ["sanitaet_verlauf", "fall_id = '' && am < {:t}"], ["sanitaet_dienstliste", "updated < {:t}"], ["sanitaet_bildschirme", "updated < {:t}"], ["sanitaet_stellen", "status = 'beendet' && beendet_am < {:t}"]]
  jahr.forEach(function (j) {
    versuch(j[0], "", function () {
      liste(app, j[0], j[1], "", 1000, { t: alt365 }).forEach(function (r) { if (darfWeg(app, R, j[0], r, jetzt)) versuch("Löschen", r.id, function () { app.delete(r); n.geloescht++ }) })
    })
  })
  if (n.ueberfuehrt || n.beendet || n.gesichert || n.geloescht || n.fehler) app.logger().info("[sanitaet] Takt", "ueberfuehrt", n.ueberfuehrt, "beendet", n.beendet, "gesichert", n.gesichert, "geloescht", n.geloescht, "fehler", n.fehler)
  return n
}
/** Alle Sammlungen da, und die Fälle mit den Feldern dieser Fassung? Sonst ginge ein Notfall draußen ohne seine Zeiten verloren. */
function alleDa(app) {
  if (!SAMMLUNGEN.every(function (n) { return sammlungDa(app, n) })) return false
  try { return !!app.findCollectionByNameOrId("sanitaet_faelle").fields.getByName("los_am") } catch (err) { return false }
}

// ── Routen ──────────────────────────────────────────────────────────────────

/** Name → { fn, wer }. wer: person (Vorgabe), geraet (Schlüssel im Body), superuser. */
const ROUTEN = {
  uebersicht: { fn: uebersicht },
  einstellungen: { fn: einstellungenHolen }, "einstellungen-speichern": { fn: einstellungenSchreiben }, pin: { fn: pinSchreiben },
  standorte: { fn: standorteHolen }, "standort-speichern": { fn: standortSchreiben }, "standort-archivieren": { fn: standortArchivieren },
  einsatz: { fn: einsatzHolen }, personen: { fn: einsatzPersonen },
  "stelle-eroeffnen": { fn: stelleEroeffnen }, "stelle-ende": { fn: stelleEnde }, "stelle-plaetze": { fn: stellePlaetze }, "stelle-beenden": { fn: stelleBeenden },
  tafel: { fn: stelleTafel }, "stelle-verlauf": { fn: stelleVerlauf },
  anfragen: { fn: dienstAnfragen }, eintragen: { fn: dienstEintragen }, ablehnen: { fn: dienstAblehnen }, rolle: { fn: dienstRolle }, austragen: { fn: dienstAustragen },
  aufnehmen: { fn: fallAufnehmen }, aehnlich: { fn: stelleAehnlich }, fall: { fn: fallHolen }, name: { fn: fallName }, zugriffe: { fn: fallZugriffe }, schritt: { fn: fallSchritt },
  doku: { fn: dokuHolen }, "doku-speichern": { fn: dokuSpeichern }, abschliessen: { fn: fallAbschliessen },
  bildschirme: { fn: bildschirme }, "bildschirm-anlegen": { fn: bildschirmAnlegen }, "bildschirm-trennen": { fn: bildschirmTrennen },
  koppeln: { fn: bildschirmKoppeln, wer: "geraet" }, "bildschirm-tafel": { fn: bildschirmTafel, wer: "geraet" }, "bildschirm-name": { fn: bildschirmName, wer: "geraet" },
  auswertungen: { fn: auswertungenHolen }, auswertung: { fn: auswertungHolen }, nachbereitung: { fn: nachbereitungHolen }, "nachbereitung-liste": { fn: nachbereitungListe }, "meine-zeiten": { fn: meineZeiten },
  stand: { wer: "superuser", fn: function (x) {
    const da = {}
    SAMMLUNGEN.forEach(function (n) { da[n] = sammlungDa(x.app, n) })
    return { ok: true, extra: { fassung: FASSUNG, regeln: x.R.FASSUNG, sammlungen: da } }
  } },
  takt: { wer: "superuser", fn: function (x) { return alleDa(x.app) ? { ok: true, extra: takt(x.app, { R: x.R, E: x.E, F: x.F }, x.neu, x.jetzt) } : { f: fehler("nicht_eingerichtet", "Die Sammlungen fehlen noch (scripts/sanitaet-einrichten.py).") } } },
}

/** Eine Anfrage beantworten. laden(Datei) holt die Regeln, neu(Sammlung) baut einen Datensatz (beides kennt nur der Hook). */
function los(e, name, laden, neu, schritt) {
  const app = e.app || $app, weg = ROUTEN[name], jetzt = Date.now()
  try {
    const x = { e: e, app: app, R: laden("sanitaet-regeln.js"), E: laden("einsatzdoku-regeln.js"), F: laden("formular-regeln.js"), neu: neu, jetzt: jetzt, body: {}, schritt: schritt || "" }
    if (weg.wer === "superuser") {
      if (!e.auth) return antwort(e, 401, "nicht_angemeldet", "Bitte melde dich an.")
      if (!e.hasSuperuserAuth()) return antwort(e, 403, "recht", "Nur für den Superuser.")
    } else {
      if (weg.wer !== "geraet" && !e.auth) return antwort(e, 401, "nicht_angemeldet", "Bitte melde dich an.")
      if (!alleDa(app)) return antwort(e, 503, "nicht_eingerichtet", "Der Sanitätsdienst ist auf dem Server noch nicht eingerichtet.")
      if (weg.wer !== "geraet") {
        x.k = konto(e, app, x.R, jetzt)
        if (x.k.f) return antwort(e, x.k.f.status, x.k.f.grund, x.k.f.fehler)
      } else x.k = { person: { id: "", organization_id: "" }, name: "", wer: { id: "", name: "" } }
    }
    if (String(e.request.method) !== "GET") x.body = bodyVon(e)
    const r = weg.fn(x)
    if (r.f) return antwort(e, r.f.status, r.f.grund, r.f.fehler, r.f.extra)
    return antwort(e, 200, "ok", "", r.extra)
  } catch (err) {
    // Nur Weg und Art des Fehlers, nie Eingaben
    try { app.logger().error("[sanitaet] Anfrage gescheitert", "weg", name, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    return antwort(e, 500, "server", "Die Anfrage ist fehlgeschlagen. Bitte erneut versuchen.")
  }
}

module.exports = { FASSUNG, SAMMLUNGEN, FELDER, SCHRITTE: Object.keys(SCHRITTE), ROUTEN: Object.keys(ROUTEN), statusFuer, los, takt, darfWeg, alleDa }
