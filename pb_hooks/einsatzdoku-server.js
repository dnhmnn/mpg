// Einsatzdokumentation: der Teil des Hooks, der PocketBase liest und schreibt (CommonJS, läuft ab PocketBase 0.23.4).
// Die Rechnung selbst steht in einsatzdoku-regeln.js (rein, Zwilling von src/lib/einsatzdoku/*.ts); diese Datei
// holt die Datensätze, gibt sie als einfache Objekte hinein und schreibt zurück, was der Server setzt.
// Aufgerufen aus pb_hooks/einsatzdoku.pb.js: Die Rümpfe der Hooks sehen nichts, was in der Datei außerhalb steht.
//
// Jede Prüfung gibt null (in Ordnung, Felder gesetzt) oder { status, grund, fehler } zurück; der Hook wirft dann
// den passenden Fehler. Fehlertexte nennen nie einen Wert (keine Namen, keine Adressen, keine Kennungen).
// „Nicht gefunden“ und „fremde Organisation“ sagen dasselbe. Superuser sind von den Feldprüfungen ausgenommen,
// nicht aber vom Löschschutz und von dem, was unveränderlich ist.
//
// Regeln für diese Datei wie in einsatzdoku-regeln.js: kein Spread, keine Vorgabewerte in Parametern, kein ?. und ??.

const KENNUNG = /^[a-z0-9]{15}$/

/** Felder je Sammlung, wie sie als einfaches Objekt in die Rechnung gehen (Datum und JSON als Text). */
const FELDER = {
  einsaetze: {
    text: ["organization_id", "unit", "keyword", "alarm_am", "datum", "ende_am", "status", "herkunft"],
    bool: [], zahl: [],
  },
  fahrzeuge: {
    text: ["organization_id", "name", "funkrufname", "kennzeichen", "art", "standort", "lager_ort_id", "lager_ort_name", "bemerkung", "archiviert"],
    bool: ["ohne_km", "pumpe"], zahl: ["reihenfolge"],
  },
  einsatz_anwesenheit: {
    text: ["organization_id", "einsatz_id", "einsatz_nummer", "einsatz_stichwort", "einsatz_beginn", "user_id", "user_name", "funktion",
      "fahrzeug_id", "fahrzeug_name", "ohne_fahrzeug", "von", "bis", "status", "angabe", "verlauf", "quelle", "eingetragen_von",
      "eingetragen_von_name", "geprueft_von", "geprueft_von_name", "geprueft_am", "bemerkung", "pruef_grund", "created"],
    bool: ["atemschutz", "selbst_bestaetigt"], zahl: ["atemschutz_minuten"],
  },
  fahrten: {
    text: ["organization_id", "fahrzeug_id", "fahrzeug_name", "art", "einsatz_id", "einsatz_nummer", "zweck", "fahrer_id", "fahrer_name",
      "beginn", "ende", "km_hinweis", "bemerkung", "korrektur_von", "korrektur_grund", "eingetragen_von", "eingetragen_von_name",
      "abgeschlossen_am", "bestaetigt_am", "bestaetigt_von", "bestaetigt_von_name", "created"],
    bool: ["km_pruefen", "nichtig"], zahl: ["km_beginn", "km_ende", "pumpe_minuten", "getankt_liter", "adblue_liter"],
  },
  fahrzeug_maengel: {
    text: ["organization_id", "fahrzeug_id", "fahrzeug_name", "fahrt_id", "beschreibung", "schwere", "status", "gemeldet_von",
      "gemeldet_von_name", "bearbeitet_von", "bearbeitet_von_name", "erledigt_am", "notiz", "verlauf", "created"],
    bool: [], zahl: [],
  },
  einsatz_berichte: {
    text: ["organization_id", "einsatz_id", "strasse", "hausnummer", "plz", "ort", "ortsteil", "objekt", "ort_zusatz", "adresse_alt",
      "ausgerueckt_am", "eingetroffen_am", "einsatzbereit_am", "lage", "massnahmen", "bearbeitet_von", "bearbeitet_von_name"],
    bool: [], zahl: ["breite", "laenge"],
  },
}

/** Sammlungen dieses Hooks (Teile für GET /api/responda/einsatzdoku/stand) */
const TEILE = { bericht: "einsatz_berichte", fahrzeuge: "fahrzeuge", anwesenheit: "einsatz_anwesenheit", fahrten: "fahrten", maengel: "fahrzeug_maengel" }
const SAMMLUNGEN = ["einsatz_berichte", "fahrzeuge", "einsatz_anwesenheit", "fahrten", "fahrzeug_maengel"]

function fehler(status, grund, text) { return { status: status, grund: grund, fehler: text } }
function s(rec, f) { try { return String(rec.getString(f) || "") } catch (err) { return "" } }
function b(rec, f) { try { return rec.getBool(f) === true } catch (err) { return false } }
function z(rec, f) { try { const x = Number(rec.getFloat(f)); return isFinite(x) ? x : 0 } catch (err) { return 0 } }

/** Ein Datensatz als einfaches Objekt (nur die Felder der Rechnung). */
function alsObjekt(rec, sammlung) {
  const f = FELDER[sammlung]
  const o = { id: rec.id }
  for (let i = 0; i < f.text.length; i++) o[f.text[i]] = s(rec, f.text[i])
  for (let i = 0; i < f.bool.length; i++) o[f.bool[i]] = b(rec, f.bool[i])
  for (let i = 0; i < f.zahl.length; i++) o[f.zahl[i]] = z(rec, f.zahl[i])
  return o
}

/** Body der Anfrage als einfaches Objekt (JSON oder Formular); unbekannte Felder bleiben drin (aus_protokoll, bestaetigen). */
function bodyVon(e) {
  let x = null
  try { x = JSON.parse(JSON.stringify(e.requestInfo().body || {})) } catch (err) { x = null }
  return x && typeof x === "object" && !Array.isArray(x) ? x : {}
}

function sammlungDa(app, name) {
  try { app.findCollectionByNameOrId(name); return true } catch (err) { return false }
}
function feldDa(app, sammlung, feld) {
  try { return !!app.findCollectionByNameOrId(sammlung).fields.getByName(feld) } catch (err) { return false }
}
/** Datensatz nach Kennung; ungültige Kennung, fehlende Sammlung oder nicht gefunden: null. */
function finden(app, sammlung, id) {
  const k = String(id || "")
  if (!KENNUNG.test(k)) return null
  try { return app.findRecordById(sammlung, k) } catch (err) { return null }
}
function setzen(rec, werte) {
  const k = Object.keys(werte)
  for (let i = 0; i < k.length; i++) rec.set(k[i], werte[k[i]])
}

/** Anmeldung aus users mit den Rechten wie in den API-Regeln (A, Z, F, V). */
function anmeldung(e, R, jetzt) {
  const a = e.auth
  if (!a) return { f: fehler(401, "nicht_angemeldet", "Bitte melde dich an.") }
  let sammlung = ""
  try { sammlung = a.collection().name } catch (err) { sammlung = "" }
  if (sammlung !== "users") return { f: fehler(403, "nicht_berechtigt", "Bitte melde dich mit deinem Konto an.") }
  const u = {
    id: a.id, role: s(a, "role"), supervisor: b(a, "supervisor"), disabled: b(a, "disabled"), expires_at: s(a, "expires_at"),
    permissions: s(a, "permissions"), temp_permissions: s(a, "temp_permissions"), organization_id: s(a, "organization_id"), name: s(a, "name"),
  }
  if (u.role === "teilnehmer") return { f: fehler(403, "nicht_berechtigt", "Teilnehmende tragen hier nichts ein.") }
  const rechte = R.rechteAus(u, jetzt)
  if (!rechte.aktiv) return { f: fehler(403, "nicht_aktiv", "Dein Konto ist gesperrt oder abgelaufen.") }
  if (!u.organization_id) return { f: fehler(403, "organisation", "Dein Konto gehört zu keiner Organisation.") }
  return { f: null, u: u, rechte: rechte }
}

function eigeneOrganisation(an, org, text) {
  if (!org || org !== an.u.organization_id) return fehler(403, "organisation", text)
  return null
}

/**
 * Mitglied der Organisation (keine Teilnehmenden); mit aktiv zusätzlich nicht gesperrt und nicht abgelaufen.
 * Nicht gefunden, andere Organisation und nicht passend: null.
 */
function mitglied(app, R, id, org, jetzt, aktiv) {
  const p = finden(app, "users", id)
  if (!p || s(p, "organization_id") !== org || s(p, "role") === "teilnehmer") return null
  if (aktiv) {
    if (b(p, "disabled")) return null
    const bis = s(p, "expires_at").trim()
    const ms = bis ? R.zeitMs(bis) : null
    if (bis && !(ms !== null && ms > jetzt)) return null
  }
  return p
}

/** Wählbares Fahrzeug (eigene Organisation, nicht archiviert) als { Kennung: Name }; ohne Sammlung null. */
function fahrzeugKarte(app, fid, org) {
  if (!sammlungDa(app, "fahrzeuge")) return null
  const karte = {}
  if (!fid) return karte
  const f = finden(app, "fahrzeuge", fid)
  if (f && s(f, "organization_id") === org && !s(f, "archiviert")) karte[fid] = s(f, "name")
  return karte
}

/** Lager-Ort der eigenen Organisation (nicht archiviert) als { Kennung: Name }; ohne Sammlung null. */
function lagerKarte(app, ortId, org) {
  if (!sammlungDa(app, "inventory_locations")) return null
  const karte = {}
  if (!ortId) return karte
  const o = finden(app, "inventory_locations", ortId)
  if (o && s(o, "organization_id") === org && !b(o, "archiviert")) karte[ortId] = s(o, "name")
  return karte
}

/** Alle Einträge einer Person in einem Einsatz (für die Überschneidung). Ein Fehler beim Lesen bricht ab. */
function eintraegeVon(app, einsatzId, userId) {
  if (!KENNUNG.test(einsatzId) || !KENNUNG.test(userId)) return []
  const recs = app.findRecordsByFilter("einsatz_anwesenheit", "einsatz_id = {:e} && user_id = {:u}", "", 500, 0, { e: einsatzId, u: userId })
  const aus = []
  for (let i = 0; i < recs.length; i++) aus.push(alsObjekt(recs[i], "einsatz_anwesenheit"))
  return aus
}

/** Steht die Person im Protokoll dieses Einsatzes (einsatz_personen)? */
function imProtokoll(app, einsatzId, userId) {
  if (!sammlungDa(app, "einsatz_personen")) return false
  try {
    app.findFirstRecordByFilter("einsatz_personen", "einsatz_id = {:e} && user_id = {:u}", { e: einsatzId, u: userId })
    return true
  } catch (err) {
    return false
  }
}

/**
 * Wirksame Fahrten eines Fahrzeugs: seine Fahrten und alle Korrekturen der Organisation (eine Korrektur kann das
 * Fahrzeug wechseln), dann die Korrekturketten aufgelöst. Ein Fehler beim Lesen bricht ab.
 */
function wirksameFuer(app, R, org, fahrzeugId) {
  const recs = app.findRecordsByFilter("fahrten", "organization_id = {:o} && (fahrzeug_id = {:f} || korrektur_von != '')", "beginn", 20000, 0, { o: org, f: fahrzeugId })
  const alle = []
  for (let i = 0; i < recs.length; i++) alle.push(alsObjekt(recs[i], "fahrten"))
  return R.wirksameFahrten(alle).fahrten
}

/**
 * Die Glieder vor einer Fahrt in ihrer Korrekturkette: das direkt korrigierte zuerst, bis zur ursprünglichen Fahrt
 * (höchstens 50, ein Kreis oder eine fremde Organisation bricht ab). f: die Fahrt als einfaches Objekt.
 */
function vorgaengerVon(app, f, org) {
  const aus = []
  const gesehen = {}
  gesehen[f.id] = true
  let kv = String(f.korrektur_von || "")
  for (let i = 0; i < 50 && kv && !gesehen[kv]; i++) {
    const r = finden(app, "fahrten", kv)
    if (!r || s(r, "organization_id") !== org) break
    const o = alsObjekt(r, "fahrten")
    aus.push(o)
    gesehen[o.id] = true
    kv = o.korrektur_von
  }
  return aus
}

/** Hat diese Fahrt schon eine Korrektur (außer der Kennung ausser: ein erneutes Senden derselben)? Lesefehler brechen ab. */
function korrigiertDurch(app, id, ausser) {
  if (!KENNUNG.test(String(id || ""))) return false
  return app.findRecordsByFilter("fahrten", "korrektur_von = {:k} && id != {:a}", "", 1, 0, { k: id, a: String(ausser || "") }).length > 0
}

/** Zahl der Datensätze mit diesem Wert; fehlt die Sammlung oder das Feld, 0. Ein anderer Fehler bricht ab. */
function zahlMit(app, sammlung, feld, wert) {
  if (!feldDa(app, sammlung, feld)) return 0
  return app.findRecordsByFilter(sammlung, feld + " = {:w}", "", 1, 0, { w: wert }).length
}

/**
 * Gibt es die gesendete Kennung in dieser Sammlung schon? Dann war es ein erneutes Senden nach verlorener Antwort
 * (oder eine fremde Kennung): Der Hook meldet es wie PocketBase als doppelte Kennung (die App erkennt daran „schon
 * gespeichert“), bevor eigene Prüfungen oder ein eindeutiger Index etwas anderes sagen (Durchsicht 10.12.2026: beim
 * Bericht antwortete sonst der Index über einsatz_id).
 */
function doppelt(app, sammlung, e) {
  const id = String((e.record && e.record.id) || "")
  return KENNUNG.test(id) && !!finden(app, sammlung, id)
}

function bleibt(rec, felder) {
  const alt = rec.original()
  for (let i = 0; i < felder.length; i++) if (s(rec, felder[i]) !== s(alt, felder[i])) return false
  return true
}

// ── Einsatzbericht ─────────────────────────────────────────────────────────────────────────────

function bericht(e, R, jetzt, neu) {
  const app = e.app
  const r = e.record
  if (!neu && !bleibt(r, ["organization_id", "einsatz_id"])) return fehler(400, "unveraenderlich", "Ein Bericht bleibt bei seinem Einsatz.")
  if (e.hasSuperuserAuth()) return null
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const org = s(r, "organization_id")
  const fo = eigeneOrganisation(an, org, "Berichte nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.bericht) return fehler(403, "nicht_berechtigt", "Den Einsatzbericht bearbeitet, wer Einsätze verwaltet.")
  const body = bodyVon(e)
  const alt = neu ? null : alsObjekt(r.original(), "einsatz_berichte")
  const einsatzId = alt ? alt.einsatz_id : R.einzeilig(body.einsatz_id)
  const ein = finden(app, "einsaetze", einsatzId)
  const einsatzDa = !!ein && s(ein, "organization_id") === org
  let schonEiner = false
  if (neu && einsatzDa) {
    // Ohne die gesendete Kennung: Ein erneutes Senden nach verlorener Antwort meldet PocketBase dann als doppelt
    // (die App erkennt daran „schon gespeichert“), statt dass der eben angelegte Bericht sich selbst im Weg steht
    schonEiner = app.findRecordsByFilter("einsatz_berichte", "einsatz_id = {:e} && id != {:id}", "", 1, 0, { e: einsatzId, id: R.einzeilig(body.id) }).length > 0
  }
  const x = R.pruefeBericht(body, { alt: alt, einsatzDa: einsatzDa, schonEiner: schonEiner, jetzt: jetzt, wer: { id: an.u.id, name: an.u.name } })
  if (!x.ok) return fehler(400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

// ── Fahrzeuge ──────────────────────────────────────────────────────────────────────────────────

function fahrzeug(e, R, jetzt, neu) {
  const app = e.app
  const r = e.record
  if (!neu && !bleibt(r, ["organization_id"])) return fehler(400, "unveraenderlich", "Ein Fahrzeug bleibt in seiner Organisation.")
  if (e.hasSuperuserAuth()) return null
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const org = s(r, "organization_id")
  const fo = eigeneOrganisation(an, org, "Fahrzeuge nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.fahrzeugeVerwalten) return fehler(403, "nicht_berechtigt", "Fahrzeuge richtet ein, wer das Recht „Fahrzeuge verwalten“ hat.")
  const body = bodyVon(e)
  const alt = neu ? null : alsObjekt(r.original(), "fahrzeuge")
  const recs = app.findRecordsByFilter("fahrzeuge", "organization_id = {:o}", "", 2000, 0, { o: org })
  const andere = []
  for (let i = 0; i < recs.length; i++) andere.push({ id: recs[i].id, name: s(recs[i], "name"), archiviert: s(recs[i], "archiviert") })
  const ortId = R.hat(body, "lager_ort_id") ? R.einzeilig(body.lager_ort_id) : (alt ? alt.lager_ort_id : "")
  const x = R.pruefeFahrzeug(body, { alt: alt, jetzt: jetzt, andere: andere, lagerOrte: lagerKarte(app, ortId, org) })
  if (!x.ok) return fehler(400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

/** Löschen eines Fahrzeugs (nur der Superuser, die Regel ist gesperrt): nicht, solange etwas darauf verweist. */
function fahrzeugLoeschen(app, R, rec) {
  const x = R.fahrzeugLoeschen({
    fahrten: zahlMit(app, "fahrten", "fahrzeug_id", rec.id),
    anwesenheit: zahlMit(app, "einsatz_anwesenheit", "fahrzeug_id", rec.id),
    maengel: zahlMit(app, "fahrzeug_maengel", "fahrzeug_id", rec.id),
  })
  return x.ok ? null : fehler(400, x.grund, x.fehler)
}

// ── Anwesenheit („Ich war dabei“) ──────────────────────────────────────────────────────────────

function anwesenheitAnlegen(e, R, jetzt) {
  const app = e.app
  const r = e.record
  if (e.hasSuperuserAuth()) return null
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const org = s(r, "organization_id")
  const fo = eigeneOrganisation(an, org, "Einsatzzeiten nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.zugang) return fehler(403, "kein_zugang", "Dafür fehlt dir das Grundrecht zum Eintragen.")
  const body = bodyVon(e)
  const einsatzId = R.einzeilig(body.einsatz_id)
  const ein = finden(app, "einsaetze", einsatzId)
  if (!ein || s(ein, "organization_id") !== org) return fehler(400, "einsatz", "Dieser Einsatz wurde in deiner Organisation nicht gefunden.")
  const userId = R.einzeilig(body.user_id) || an.u.id
  let personName = an.u.name
  if (userId !== an.u.id) {
    if (!an.rechte.fuehrung) return fehler(403, "nur_selbst", "Du kannst nur dich selbst eintragen.")
    const p = mitglied(app, R, userId, org, jetzt, true)
    if (!p) return fehler(400, "person", "Diese Person wurde in deiner Organisation nicht gefunden.")
    personName = s(p, "name")
  }
  const x = R.neuAnwesenheit(body, {
    einsatz: alsObjekt(ein, "einsaetze"),
    jetzt: jetzt,
    wer: { id: an.u.id, name: an.u.name, fuehrung: an.rechte.fuehrung },
    andere: eintraegeVon(app, einsatzId, userId),
    ausProtokoll: R.wahr(body.aus_protokoll) && an.rechte.fuehrung && userId !== an.u.id && imProtokoll(app, einsatzId, userId),
    fahrzeuge: fahrzeugKarte(app, R.einzeilig(body.fahrzeug_id), org),
    personName: personName,
  })
  if (!x.ok) return fehler(x.grund === "nur_selbst" ? 403 : 400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

function anwesenheitAendern(e, R, jetzt) {
  const app = e.app
  const r = e.record
  if (!bleibt(r, ["organization_id", "einsatz_id", "user_id"])) return fehler(400, "unveraenderlich", "Einsatz und Person eines Eintrags lassen sich nicht ändern.")
  if (e.hasSuperuserAuth()) {
    // Auch für den Superuser bleibt, was nur der Server setzt: Herkunft, Kopien vom Einsatz, die eigene Angabe,
    // der Verlauf und wer geprüft hat
    return bleibt(r, R.ANWESENHEIT_SERVER_FELDER) ? null : fehler(400, "unveraenderlich", "Herkunft, Angabe, Verlauf und Prüfung eines Eintrags setzt nur der Server.")
  }
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const alt = alsObjekt(r.original(), "einsatz_anwesenheit")
  const fo = eigeneOrganisation(an, alt.organization_id, "Einsatzzeiten nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.fuehrung && !an.rechte.zugang) return fehler(403, "kein_zugang", "Dafür fehlt dir das Grundrecht zum Eintragen.")
  const body = bodyVon(e)
  const ein = finden(app, "einsaetze", alt.einsatz_id)
  const einsatz = ein && s(ein, "organization_id") === alt.organization_id ? alsObjekt(ein, "einsaetze") : { id: alt.einsatz_id }
  const fid = R.hat(body, "fahrzeug_id") ? R.einzeilig(body.fahrzeug_id) : ""
  const x = R.aenderungAnwesenheit(alt, body, {
    einsatz: einsatz,
    jetzt: jetzt,
    wer: { id: an.u.id, name: an.u.name, fuehrung: an.rechte.fuehrung },
    andere: eintraegeVon(app, alt.einsatz_id, alt.user_id),
    fahrzeuge: fid && fid !== alt.fahrzeug_id ? fahrzeugKarte(app, fid, alt.organization_id) : {},
  })
  if (!x.ok) return fehler(x.grund === "nicht_eigen" ? 403 : 400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

/** Löschen über die API: nur offene; ohne Superuser nur die eigenen oder mit Führung. */
function anwesenheitLoeschen(e, R, jetzt) {
  const alt = alsObjekt(e.record, "einsatz_anwesenheit")
  if (e.hasSuperuserAuth()) {
    const y = R.loeschenAnwesenheit(alt, null)
    return y.ok ? null : fehler(400, y.grund, y.fehler)
  }
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const fo = eigeneOrganisation(an, alt.organization_id, "Einsatzzeiten nur in der eigenen Organisation.")
  if (fo) return fo
  const x = R.loeschenAnwesenheit(alt, { id: an.u.id, fuehrung: an.rechte.fuehrung })
  if (!x.ok) return fehler(x.grund === "nicht_eigen" ? 403 : 400, x.grund, x.fehler)
  return null
}

// ── Fahrtenbuch ────────────────────────────────────────────────────────────────────────────────

function fahrzeugDerOrganisation(app, fid, org) {
  const f = finden(app, "fahrzeuge", fid)
  return f && s(f, "organization_id") === org ? alsObjekt(f, "fahrzeuge") : null
}

function fahrtAnlegen(e, R, jetzt) {
  const app = e.app
  const r = e.record
  if (e.hasSuperuserAuth()) return null
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const org = s(r, "organization_id")
  const fo = eigeneOrganisation(an, org, "Fahrten nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.zugang) return fehler(403, "kein_zugang", "Dafür fehlt dir das Grundrecht zum Eintragen.")
  const body = bodyVon(e)
  const fz = fahrzeugDerOrganisation(app, R.einzeilig(body.fahrzeug_id), org)
  if (!fz) return fehler(400, "fahrzeug", "Dieses Fahrzeug gibt es in deiner Organisation nicht.")
  const kv = R.einzeilig(body.korrektur_von)
  let ur = null
  let urVorgaenger = []
  let urKorrigiert = false
  if (kv) {
    const u0 = finden(app, "fahrten", kv)
    if (!u0 || s(u0, "organization_id") !== org) return fehler(400, "korrektur_von", "Die zu korrigierende Fahrt gibt es nicht.")
    ur = alsObjekt(u0, "fahrten")
    urVorgaenger = vorgaengerVon(app, ur, org)
    urKorrigiert = korrigiertDurch(app, ur.id, R.einzeilig(body.id))
  }
  let einsatzNummer = ""
  const eid = R.txt(body.art) === "einsatz" ? R.einzeilig(body.einsatz_id) : ""
  if (eid) {
    const ein = finden(app, "einsaetze", eid)
    if (!ein || s(ein, "organization_id") !== org) return fehler(400, "einsatz", "Der Einsatz wurde in deiner Organisation nicht gefunden.")
    einsatzNummer = s(ein, "unit")
  }
  const fahrerId = R.einzeilig(body.fahrer_id) || an.u.id
  let fahrerName = an.u.name
  if (fahrerId !== an.u.id) {
    const p = mitglied(app, R, fahrerId, org, jetzt, false)
    if (!p) return fehler(400, "fahrer", "Die Person, die gefahren ist, wurde in deiner Organisation nicht gefunden.")
    fahrerName = s(p, "name")
  }
  const x = R.neueFahrt(body, {
    fahrzeug: fz, jetzt: jetzt, wer: { id: an.u.id, name: an.u.name, verwalten: an.rechte.fahrzeugeVerwalten },
    wirksame: wirksameFuer(app, R, org, fz.id), ur: ur, urVorgaenger: urVorgaenger, urKorrigiert: urKorrigiert,
    einsatzNummer: einsatzNummer, fahrerName: fahrerName,
  })
  if (!x.ok) return fehler(x.grund === "korrektur_recht" || x.grund === "zaehlerstand" ? 403 : 400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

function fahrtAendern(e, R, jetzt) {
  const app = e.app
  const r = e.record
  if (!bleibt(r, ["organization_id", "korrektur_von"])) return fehler(400, "unveraenderlich", "Diese Angabe lässt sich nicht ändern.")
  const orig = r.original()
  if (e.hasSuperuserAuth()) {
    // Auch für den Superuser: wer eingetragen hat, bleibt; bestätigt oder vor mehr als 24 Stunden abgeschlossen
    // nur noch als Korrektur
    if (!bleibt(r, ["eingetragen_von", "eingetragen_von_name"])) return fehler(400, "unveraenderlich", "Diese Angabe lässt sich nicht ändern.")
    if (s(orig, "bestaetigt_am")) return fehler(400, "abgeschlossen", "Diese Fahrt ist bestätigt und bleibt ein Nachweis. Bitte eine Korrektur eintragen.")
    const ab = R.zeitMs(s(orig, "abgeschlossen_am"))
    if (ab !== null && jetzt - ab >= R.GRENZEN.KORREKTUR_FENSTER_H * 3600000) return fehler(400, "abgeschlossen", "Diese Fahrt ist abgeschlossen. Bitte eine Korrektur eintragen.")
    return null
  }
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const alt = alsObjekt(orig, "fahrten")
  const org = alt.organization_id
  const fo = eigeneOrganisation(an, org, "Fahrten nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.zugang) return fehler(403, "kein_zugang", "Dafür fehlt dir das Grundrecht zum Eintragen.")
  const body = bodyVon(e)
  const fz = fahrzeugDerOrganisation(app, R.hat(body, "fahrzeug_id") ? R.einzeilig(body.fahrzeug_id) : alt.fahrzeug_id, org)
  if (!fz) return fehler(400, "fahrzeug", "Dieses Fahrzeug gibt es in deiner Organisation nicht.")
  const k = {
    fahrzeug: fz, jetzt: jetzt, wer: { id: an.u.id, name: an.u.name, verwalten: an.rechte.fahrzeugeVerwalten }, wirksame: [],
    vorgaenger: vorgaengerVon(app, alt, org), korrigiert: korrigiertDurch(app, alt.id, ""),
  }
  if (!R.wahr(body.bestaetigen)) {
    const art = R.hat(body, "art") ? R.txt(body.art) : alt.art
    const eid = R.hat(body, "einsatz_id") ? R.einzeilig(body.einsatz_id) : alt.einsatz_id
    if (art === "einsatz" && eid && eid !== alt.einsatz_id) {
      const ein = finden(app, "einsaetze", eid)
      if (!ein || s(ein, "organization_id") !== org) return fehler(400, "einsatz", "Der Einsatz wurde in deiner Organisation nicht gefunden.")
      k.einsatzNummer = s(ein, "unit")
    }
    const fahrerId = R.hat(body, "fahrer_id") ? (R.einzeilig(body.fahrer_id) || an.u.id) : (alt.fahrer_id || an.u.id)
    if (fahrerId !== alt.fahrer_id) {
      if (fahrerId === an.u.id) {
        k.fahrerName = an.u.name
      } else {
        const p = mitglied(app, R, fahrerId, org, jetzt, false)
        if (!p) return fehler(400, "fahrer", "Die Person, die gefahren ist, wurde in deiner Organisation nicht gefunden.")
        k.fahrerName = s(p, "name")
      }
    }
    k.wirksame = wirksameFuer(app, R, org, fz.id)
  }
  const x = R.aenderungFahrt(alt, body, k)
  if (!x.ok) return fehler(x.grund === "bestaetigen_recht" || x.grund === "nicht_eigen" || x.grund === "zaehlerstand" ? 403 : 400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

// ── Mängel ─────────────────────────────────────────────────────────────────────────────────────

function mangelAnlegen(e, R, jetzt) {
  const app = e.app
  const r = e.record
  if (e.hasSuperuserAuth()) return null
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const org = s(r, "organization_id")
  const fo = eigeneOrganisation(an, org, "Mängel nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.zugang) return fehler(403, "kein_zugang", "Dafür fehlt dir das Grundrecht zum Eintragen.")
  const body = bodyVon(e)
  const fz = fahrzeugDerOrganisation(app, R.einzeilig(body.fahrzeug_id), org)
  if (!fz) return fehler(400, "fahrzeug", "Dieses Fahrzeug gibt es in deiner Organisation nicht.")
  const fid = R.einzeilig(body.fahrt_id)
  let fahrt = null
  if (fid) {
    const f0 = finden(app, "fahrten", fid)
    if (f0 && s(f0, "organization_id") === org) fahrt = alsObjekt(f0, "fahrten")
  }
  const x = R.neuMangel(body, { fahrzeug: fz, fahrt: fahrt, jetzt: jetzt, wer: { id: an.u.id, name: an.u.name, verwalten: an.rechte.fahrzeugeVerwalten } })
  if (!x.ok) return fehler(400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

function mangelAendern(e, R, jetzt) {
  const r = e.record
  if (!bleibt(r, ["organization_id", "fahrzeug_id", "fahrt_id", "beschreibung", "gemeldet_von", "gemeldet_von_name"])) {
    return fehler(400, "unveraenderlich", "Fahrzeug, Fahrt, Beschreibung und Meldung eines Mangels lassen sich nicht ändern. Ergänzungen bitte in die Notiz.")
  }
  if (e.hasSuperuserAuth()) return null
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const alt = alsObjekt(r.original(), "fahrzeug_maengel")
  const fo = eigeneOrganisation(an, alt.organization_id, "Mängel nur in der eigenen Organisation.")
  if (fo) return fo
  const x = R.aenderungMangel(alt, bodyVon(e), { jetzt: jetzt, wer: { id: an.u.id, name: an.u.name, verwalten: an.rechte.fahrzeugeVerwalten } })
  if (!x.ok) return fehler(x.grund === "recht" ? 403 : 400, x.grund, x.fehler)
  setzen(r, x.setzen)
  return null
}

// ── Einsatz löschen (pb_hooks/einsaetze.pb.js) ─────────────────────────────────────────────────

/**
 * Wirksame Fahrten, die auf diesen Einsatz zeigen (Korrekturketten aufgelöst): Eine aufgehobene Fahrt oder eine, die
 * per Korrektur einem anderen Einsatz zugeordnet ist, hält den Einsatz nicht mehr (Durchsicht 10.12.2026). Fehlt die
 * Sammlung oder das Feld, 0. Ein Lesefehler bricht ab.
 */
function wirksameFahrtenZu(app, R, einsatzId) {
  if (!feldDa(app, "fahrten", "einsatz_id") || !KENNUNG.test(String(einsatzId || ""))) return 0
  const recs = app.findRecordsByFilter("fahrten", "einsatz_id = {:e}", "", 2000, 0, { e: einsatzId })
  const gesehen = {}
  const zaehlt = {}
  for (let i = 0; i < recs.length; i++) {
    const org = s(recs[i], "organization_id")
    const fz = s(recs[i], "fahrzeug_id")
    if (gesehen[org + "/" + fz]) continue
    gesehen[org + "/" + fz] = true
    const w = wirksameFuer(app, R, org, fz)
    for (let j = 0; j < w.length; j++) if (w[j].einsatz_id === einsatzId) zaehlt[w[j].id] = true
  }
  return Object.keys(zaehlt).length
}

/** Ein Einsatz mit Einsatzzeiten oder wirksamen Fahrten bleibt als Nachweis. Fehlt eine Sammlung, zählt sie nicht. */
function einsatzLoeschen(app, R, einsatzId) {
  const x = R.einsatzLoeschen({
    anwesenheit: zahlMit(app, "einsatz_anwesenheit", "einsatz_id", einsatzId),
    fahrten: wirksameFahrtenZu(app, R, einsatzId),
  })
  return x.ok ? null : fehler(400, x.grund, x.fehler)
}

/**
 * Nach dem Ändern eines Einsatzes (einsaetze.pb.js, nach e.next()): Nummer, Stichwort (gesäubert) und Beginn stehen
 * als Kopie an den Einsatzzeiten, die Nummer an den Einsatzfahrten. Ändert die Führung sie am Einsatz, ziehen die
 * Kopien nach (sonst druckten Bescheinigung und Fahrtenbuch die alte Nummer; Durchsicht 10.12.2026). Nur diese
 * Felder; gespeichert ohne Anfrage, die Prüfungen der Anfrage greifen also nicht. Zahl der geänderten Einträge.
 */
function kopienNachfuehren(app, R, rec) {
  const ein = alsObjekt(rec, "einsaetze")
  const nummer = R.nummerSauber(ein.unit)
  const stichwort = R.stichwortKurz(ein.keyword)
  const beginn = R.beginnText(ein)
  let n = 0
  if (feldDa(app, "einsatz_anwesenheit", "einsatz_id")) {
    const recs = app.findRecordsByFilter("einsatz_anwesenheit", "einsatz_id = {:e}", "", 5000, 0, { e: rec.id })
    for (let i = 0; i < recs.length; i++) {
      const x = recs[i]
      if (s(x, "einsatz_nummer") === nummer && s(x, "einsatz_stichwort") === stichwort && R.zeitMs(s(x, "einsatz_beginn")) === R.zeitMs(beginn)) continue
      x.set("einsatz_nummer", nummer)
      x.set("einsatz_stichwort", stichwort)
      x.set("einsatz_beginn", beginn)
      app.save(x)
      n++
    }
  }
  if (feldDa(app, "fahrten", "einsatz_nummer")) {
    const recs = app.findRecordsByFilter("fahrten", "einsatz_id = {:e} && art = 'einsatz'", "", 5000, 0, { e: rec.id })
    for (let i = 0; i < recs.length; i++) {
      if (s(recs[i], "einsatz_nummer") === nummer) continue
      recs[i].set("einsatz_nummer", nummer)
      app.save(recs[i])
      n++
    }
  }
  return n
}

// ── Wege in Einsätze in Filtern (alle Sammlungen) ──────────────────────────────────────────────

/** Filter und Sortierung einer Liste aus requestInfo().query (0.23.4 bis 0.40.5: Text je Parameter) als { sammlung, text }. */
function listParameter(e) {
  let q = null
  try { q = e.requestInfo().query } catch (err) { q = null }
  const wert = function (k) {
    const v = q ? q[k] : undefined
    if (Array.isArray(v)) return v.map(String).join(" ")
    return v === undefined || v === null ? "" : String(v)
  }
  let sammlung = ""
  try { sammlung = e.collection.name } catch (err) { sammlung = "" }
  return [{ sammlung: sammlung, text: wert("filter") }, { sammlung: sammlung, text: wert("sort") }]
}

/** Realtime-Themen als { sammlung, text } („einsatz_personen/*?options=…“, entschlüsselt). */
function realtimeThemen(e) {
  const aus = []
  const themen = e.subscriptions || []
  for (let i = 0; i < themen.length; i++) {
    const t = String(themen[i] || "")
    let x = t
    try { x = decodeURIComponent(t) } catch (err) { x = t }
    aus.push({ sammlung: t.split(/[/?]/)[0], text: x })
  }
  return aus
}

/**
 * Filter und Sortierung (texte je { sammlung, text }) gesperrt? Wege in einen Einsatz oder in einsatz_personen
 * (R.nenntEinsatzPfad, alle Sammlungen) nur für die Führung; bei fahrten Felder, die zeigen, wer gefahren ist
 * (R.nenntFahrtPerson), nur für die Führung und „Fahrzeuge verwalten“. Der Superuser immer; ohne Anmeldung nie.
 */
function abfrageGesperrt(e, R, jetzt, texte) {
  let pfad = false
  let person = false
  for (let i = 0; i < texte.length; i++) {
    if (R.nenntEinsatzPfad(texte[i].text)) pfad = true
    if (texte[i].sammlung === "fahrten" && R.nenntFahrtPerson(texte[i].text)) person = true
  }
  if (!pfad && !person) return false
  try { if (e.hasSuperuserAuth()) return false } catch (err) { /* weiter */ }
  const an = anmeldung(e, R, jetzt)
  if (an.f) return true
  if (pfad && !an.rechte.fuehrung) return true
  return person && !(an.rechte.fuehrung || an.rechte.fahrzeugeVerwalten)
}

/** Die Anmeldung einer Anfrage als Konto für R.fahrtPersonVerborgen (onRecordEnrich: e.requestInfo.auth). */
function kontoFuerFahrt(auth, R, jetzt) {
  if (!auth) return null
  let sammlung = ""
  try { sammlung = auth.collection().name } catch (err) { sammlung = "" }
  if (sammlung === "_superusers") return { superuser: true }
  try { if (typeof auth.isSuperuser === "function" && auth.isSuperuser()) return { superuser: true } } catch (err) { /* weiter */ }
  if (sammlung !== "users") return null
  const u = {
    id: auth.id, role: s(auth, "role"), supervisor: b(auth, "supervisor"), disabled: b(auth, "disabled"), expires_at: s(auth, "expires_at"),
    permissions: s(auth, "permissions"), temp_permissions: s(auth, "temp_permissions"),
  }
  return { id: auth.id, rechte: R.rechteAus(u, jetzt) }
}

/** onRecordEnrich für fahrten: Bei Einsatzfahrten anderer die Felder ausblenden, die zeigen, wer gefahren ist. */
function fahrtEnrich(e, R, jetzt) {
  const r = e.record
  let auth = null
  try { auth = e.requestInfo ? e.requestInfo.auth : null } catch (err) { auth = null }
  const f = { art: s(r, "art"), einsatz_id: s(r, "einsatz_id"), fahrer_id: s(r, "fahrer_id"), eingetragen_von: s(r, "eingetragen_von") }
  if (!R.fahrtPersonVerborgen(f, kontoFuerFahrt(auth, R, jetzt))) return false
  for (let i = 0; i < R.FAHRT_PERSON_FELDER.length; i++) {
    try { r.hide(R.FAHRT_PERSON_FELDER[i]) } catch (err) { /* Feld fehlt */ }
  }
  return true
}

/** Nach dem Löschen eines Einsatzes: seinen Bericht entfernen (Zahl der entfernten). */
function berichtWeg(app, einsatzId) {
  if (!sammlungDa(app, "einsatz_berichte") || !KENNUNG.test(String(einsatzId || ""))) return 0
  const recs = app.findRecordsByFilter("einsatz_berichte", "einsatz_id = {:e}", "", 10, 0, { e: einsatzId })
  for (let i = 0; i < recs.length; i++) app.delete(recs[i])
  return recs.length
}

// ── Routen ─────────────────────────────────────────────────────────────────────────────────────

function antwort(e, status, grund, text, extra) {
  try { e.response.header().set("Cache-Control", "no-store") } catch (err) { /* ohne Kopf */ }
  return e.json(status, Object.assign({ status: status, grund: grund, message: text }, extra || {}))
}

/**
 * GET /api/responda/einsatzdoku/einsaetze?tage=30: Einsätze der eigenen Organisation mit Beginn in den letzten
 * tage (1 bis 90, sonst 30) Tagen, neueste zuerst, höchstens 200. Nur Kennung, Nummer, gesäubertes Stichwort,
 * Beginn, Ende und Status; nie Adresse, Vermerke, Karte, Organisationen, Verknüpfungen oder Alamos-Nummer.
 */
function routeEinsaetze(e, R, jetzt) {
  const app = e.app || $app
  const an = anmeldung(e, R, jetzt)
  // Ohne Anmeldung, gesperrt oder abgelaufen: 401; ein anderes Konto als users (Superuser) oder ohne Zugang: 403
  if (an.f && (an.f.grund === "nicht_berechtigt" || an.f.grund === "organisation")) return antwort(e, 403, "nicht_berechtigt", "Dafür fehlt dir der Zugang.")
  if (an.f) return antwort(e, 401, "nicht_angemeldet", "Bitte melde dich an.")
  if (!an.rechte.zugang) return antwort(e, 403, "nicht_berechtigt", "Dafür fehlt dir der Zugang.")
  let q = {}
  try { q = e.requestInfo().query || {} } catch (err) { q = {} }
  const roh = q.tage
  const tage = R.routeTage(Array.isArray(roh) ? roh[0] : roh)
  if (!sammlungDa(app, "einsaetze")) return antwort(e, 200, "ok", "", { einsaetze: [] })
  const ab = R.fensterAb(jetzt, tage + 1)
  const filter = "organization_id = {:o} && (datum >= {:ab}" + (feldDa(app, "einsaetze", "alarm_am") ? " || alarm_am >= {:ab}" : "") + ")"
  let recs = []
  try {
    recs = app.findRecordsByFilter("einsaetze", filter, "-datum", 1000, 0, { o: an.u.organization_id, ab: ab })
  } catch (err) {
    try { app.logger().error("[einsatzdoku] Einsätze nicht lesbar", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    return antwort(e, 500, "fehler", "Die Einsätze lassen sich gerade nicht lesen. Bitte später erneut versuchen.")
  }
  const liste = []
  for (let i = 0; i < recs.length; i++) {
    const o = alsObjekt(recs[i], "einsaetze")
    if (R.imFenster(o, jetzt, tage)) liste.push(R.einsatzKurz(o))
  }
  liste.sort(function (a, b2) {
    const x = R.zeitMs(a.beginn)
    const y = R.zeitMs(b2.beginn)
    return (y === null ? -Infinity : y) - (x === null ? -Infinity : x) || (a.id < b2.id ? -1 : a.id > b2.id ? 1 : 0)
  })
  return antwort(e, 200, "ok", "", { einsaetze: liste.slice(0, R.ROUTE_MAX) })
}

/** GET /api/responda/einsatzdoku/stand: nur Superuser; für scripts/einsatzdoku-einrichten.py. */
function routeStand(e, R) {
  if (!e.auth) return antwort(e, 401, "nicht_angemeldet", "Bitte melde dich an.")
  if (!e.hasSuperuserAuth()) return antwort(e, 403, "nicht_berechtigt", "Nur für den Superuser.")
  return antwort(e, 200, "ok", "", { fassung: 1, regeln: R.FASSUNG, teile: Object.keys(TEILE), sammlungen: SAMMLUNGEN })
}

module.exports = {
  FELDER, TEILE, SAMMLUNGEN, alsObjekt, bodyVon, anmeldung, doppelt,
  bericht, fahrzeug, fahrzeugLoeschen, anwesenheitAnlegen, anwesenheitAendern, anwesenheitLoeschen,
  fahrtAnlegen, fahrtAendern, mangelAnlegen, mangelAendern, einsatzLoeschen, kopienNachfuehren, berichtWeg, routeEinsaetze, routeStand,
  listParameter, realtimeThemen, abfrageGesperrt, kontoFuerFahrt, fahrtEnrich,
}
