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
    text: ["organization_id", "unit", "keyword", "alarm_am", "datum", "ende_am", "status", "herkunft", "einsatz_fahrzeuge", "fahrt_merker"],
    bool: [], zahl: [],
  },
  fahrzeuge: {
    text: ["organization_id", "name", "funkrufname", "kennzeichen", "art", "standort", "lager_ort_id", "lager_ort_name", "bemerkung", "archiviert"],
    bool: ["ohne_km", "pumpe"], zahl: ["reihenfolge"],
  },
  einsatz_anwesenheit: {
    text: ["organization_id", "einsatz_id", "einsatz_nummer", "einsatz_stichwort", "einsatz_beginn", "user_id", "user_name", "funktion",
      "fahrzeug_id", "fahrzeug_name", "ohne_fahrzeug", "von", "bis", "status", "angabe", "verlauf", "quelle", "eingetragen_von",
      "eingetragen_von_name", "geprueft_von", "geprueft_von_name", "geprueft_am", "bemerkung", "pruef_grund", "geo_standort", "created"],
    bool: ["atemschutz", "selbst_bestaetigt", "einsatz_probe", "geo_im_bereich"], zahl: ["atemschutz_minuten"],
  },
  fahrten: {
    text: ["organization_id", "fahrzeug_id", "fahrzeug_name", "art", "einsatz_id", "einsatz_nummer", "zweck", "fahrer_id", "fahrer_name",
      "beginn", "ende", "km_hinweis", "bemerkung", "korrektur_von", "korrektur_grund", "eingetragen_von", "eingetragen_von_name",
      "abgeschlossen_am", "bestaetigt_am", "bestaetigt_von", "bestaetigt_von_name", "created"],
    bool: ["km_pruefen", "nichtig", "automatisch", "entwurf", "einsatz_probe"], zahl: ["km_beginn", "km_ende", "pumpe_minuten", "getankt_liter", "adblue_liter"],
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

/** Sammlungen dieses Hooks (Teile für GET /api/responda/einsatzdoku/stand); Paket 2 (Owner 10.12.2026): einstellungen */
const TEILE = {
  bericht: "einsatz_berichte", fahrzeuge: "fahrzeuge", anwesenheit: "einsatz_anwesenheit", fahrten: "fahrten", maengel: "fahrzeug_maengel",
  einstellungen: "einsatz_einstellungen",
}
const SAMMLUNGEN = ["einsatz_berichte", "fahrzeuge", "einsatz_anwesenheit", "fahrten", "fahrzeug_maengel", "einsatz_einstellungen"]
/** Was Paket 2 kann (das Skript setzt die neuen Regeln nur, wenn der Hook sie meldet) */
const KANN = ["gruppenfuehrer", "geofence", "entwuerfe", "fe2", "probe"]
const EINSTELLUNGEN = "einsatz_einstellungen"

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

/**
 * Besatzung eintragen (Modus „gruppenfuehrer“, Owner 10.12.2026): Body wie „Ich war dabei“ für eine andere Person mit
 * besatzung: true (oder quelle: "gruppenfuehrer"). Der Server prüft, dass die anmeldende Person sich bei diesem Einsatz
 * als Führer genau dieses Fahrzeugs eingetragen hat (Funktion der Führungsebene, nicht abgelehnt), dass die Zeit in
 * ihrer eigenen liegt und die Person auf dem Fahrzeug noch nicht eingetragen ist, und setzt Status, Quelle, Verlauf und
 * Prüfung selbst.
 */
function besatzungAnlegen(e, R, jetzt, an, ein, body) {
  const app = e.app
  const org = an.u.organization_id
  const einsatzId = ein.id
  const userId = R.einzeilig(body.user_id)
  const p = mitglied(app, R, userId, org, jetzt, true)
  if (!p) return fehler(400, "person", "Diese Person wurde in deiner Organisation nicht gefunden.")
  const x = R.neuBesatzung(body, {
    einsatz: alsObjekt(ein, "einsaetze"),
    jetzt: jetzt,
    wer: { id: an.u.id, name: an.u.name },
    modus: einstellungenVon(app, R, org).modus,
    gfEintraege: eintraegeVon(app, einsatzId, an.u.id),
    andere: eintraegeVon(app, einsatzId, userId),
    fahrzeuge: fahrzeugKarte(app, R.einzeilig(body.fahrzeug_id), org),
    personName: s(p, "name"),
  })
  if (!x.ok) return fehler(x.grund === "kein_fuehrer" || x.grund === "modus" ? 403 : 400, x.grund, x.fehler)
  setzen(e.record, x.setzen)
  return null
}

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
  if (R.wahr(body.besatzung) || R.txt(body.quelle) === "gruppenfuehrer") return besatzungAnlegen(e, R, jetzt, an, ein, body)
  const einst = einstellungenVon(app, R, org)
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
    modus: einst.modus,
    geofence: einst,
  })
  if (!x.ok) return fehler(x.grund === "nur_selbst" || x.grund === "modus_gruppenfuehrer" ? 403 : 400, x.grund, x.fehler)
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
    modus: einstellungenVon(app, R, alt.organization_id).modus,
  })
  if (!x.ok) return fehler(x.grund === "nicht_eigen" || x.grund === "modus_gruppenfuehrer" ? 403 : 400, x.grund, x.fehler)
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

/**
 * Nach dem Ändern oder Löschen eines Eintrags: Ist es der Eintrag eines Führers, gehen seine selbst bestätigten
 * Besatzungseinträge, die nicht mehr in einer seiner Zeiten auf dem Fahrzeug liegen, zurück auf offen
 * (R.besatzungZuruecksetzen, Durchsicht 11.12.2026). Speichert ohne Anfrage (keine Request-Hooks). Zahl der geänderten.
 */
function besatzungNachfuehren(app, R, einsatzId, fuehrerId, jetzt) {
  if (!KENNUNG.test(String(einsatzId || "")) || !KENNUNG.test(String(fuehrerId || ""))) return 0
  if (!feldDa(app, "einsatz_anwesenheit", "quelle")) return 0
  const recs = app.findRecordsByFilter("einsatz_anwesenheit", "einsatz_id = {:e} && eingetragen_von = {:u} && quelle = 'gruppenfuehrer' && user_id != {:u} && status = 'bestaetigt'", "", 500, 0,
    { e: einsatzId, u: fuehrerId })
  if (!recs.length) return 0
  const liste = []
  for (let i = 0; i < recs.length; i++) liste.push(alsObjekt(recs[i], "einsatz_anwesenheit"))
  const plan = R.besatzungZuruecksetzen(fuehrerId, eintraegeVon(app, einsatzId, fuehrerId), liste, jetzt)
  let n = 0
  for (let i = 0; i < plan.length; i++) {
    let rec = null
    for (let j = 0; j < recs.length; j++) if (recs[j].id === plan[i].id) rec = recs[j]
    if (!rec) continue
    setzen(rec, plan[i].setzen)
    app.save(rec)
    n++
  }
  if (n) {
    try { app.logger().info("[einsatzdoku] Besatzung zurück auf offen", "einsatz", einsatzId, "eintraege", n) } catch (err) { /* ohne Log */ }
  }
  return n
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
  let einsatzProbe = false
  let entwurfDa = false
  const eid = R.txt(body.art) === "einsatz" ? R.einzeilig(body.einsatz_id) : ""
  if (eid) {
    const ein = finden(app, "einsaetze", eid)
    if (!ein || s(ein, "organization_id") !== org) return fehler(400, "einsatz", "Der Einsatz wurde in deiner Organisation nicht gefunden.")
    einsatzNummer = s(ein, "unit")
    einsatzProbe = s(ein, "herkunft") === "probe"
    // Genau eine Einsatzfahrt je Einsatz und Fahrzeug: Gibt es den automatischen Entwurf, wird dieser ausgefüllt
    if (!kv && feldDa(app, "fahrten", "entwurf")) {
      entwurfDa = app.findRecordsByFilter("fahrten", "einsatz_id = {:e} && fahrzeug_id = {:f} && entwurf = true && id != {:id}", "", 1, 0, { e: eid, f: fz.id, id: R.einzeilig(body.id) }).length > 0
    }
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
    einsatzNummer: einsatzNummer, fahrerName: fahrerName, einsatzProbe: einsatzProbe, entwurfDa: entwurfDa,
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
    if (b(r, "automatisch") !== b(orig, "automatisch") || b(r, "entwurf") !== b(orig, "entwurf") || b(r, "einsatz_probe") !== b(orig, "einsatz_probe")) {
      return fehler(400, "unveraenderlich", "Herkunft, Entwurf und Probe einer Fahrt setzt nur der Server.")
    }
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
  if (R.istEntwurf(alt)) {
    // Ausfüllen darf, wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist, oder wer Einsätze oder Fahrzeuge verwaltet
    k.entwurfDarf = an.rechte.fuehrung || an.rechte.fahrzeugeVerwalten || beteiligtAn(app, alt.einsatz_id, alt.fahrzeug_id, an.u.id)
  }
  if (!R.wahr(body.bestaetigen)) {
    const art = R.hat(body, "art") ? R.txt(body.art) : alt.art
    const eid = R.hat(body, "einsatz_id") ? R.einzeilig(body.einsatz_id) : alt.einsatz_id
    if (art === "einsatz" && eid && eid !== alt.einsatz_id) {
      const ein = finden(app, "einsaetze", eid)
      if (!ein || s(ein, "organization_id") !== org) return fehler(400, "einsatz", "Der Einsatz wurde in deiner Organisation nicht gefunden.")
      k.einsatzNummer = s(ein, "unit")
      k.einsatzProbe = s(ein, "herkunft") === "probe"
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
    // Automatische Entwürfe halten keinen Einsatz (Owner 10.12.2026)
    for (let j = 0; j < w.length; j++) if (w[j].einsatz_id === einsatzId && !R.istEntwurf(w[j])) zaehlt[w[j].id] = true
  }
  return Object.keys(zaehlt).length
}

/**
 * Behandlungsstellen des Sanitätsdienstes (sanitaet_*, pb_hooks/sanitaet-server.js): Solange eine offen ist oder ein
 * Patient dieses Einsatzes dort noch steht (auch bis 30 Tage nach seinem Protokoll), lässt er sich nicht löschen.
 * Danach gehen Stelle, Dienstliste und Zugriffsprotokoll nach ihrer eigenen Frist. Fehlen die Sammlungen, zählt nichts.
 */
function dienstSperre(app, einsatzId) {
  if (offeneStellen(app, einsatzId)) return fehler(400, "stelle_offen", "An diesem Einsatz ist eine Behandlungsstelle offen. Bitte zuerst im Sanitätsdienst beenden.")
  if (feldDa(app, "sanitaet_faelle", "einsatz_id") && KENNUNG.test(String(einsatzId || ""))) {
    if (app.findRecordsByFilter("sanitaet_faelle", "einsatz_id = {:e} && stand != 'storniert'", "", 1, 0, { e: einsatzId }).length) {
      return fehler(400, "patienten", "Zu diesem Einsatz gibt es Patienten aus dem Sanitätsdienst. Löschen geht frühestens 30 Tage nach dem letzten Protokoll.")
    }
  }
  return null
}
function offeneStellen(app, einsatzId) {
  if (!feldDa(app, "sanitaet_stellen", "einsatz_id") || !KENNUNG.test(String(einsatzId || ""))) return 0
  return app.findRecordsByFilter("sanitaet_stellen", "einsatz_id = {:e} && status = 'offen'", "", 100, 0, { e: einsatzId }).length
}
/**
 * Ändern mit offener Behandlungsstelle: Nummer, Status und Organisation bleiben, sonst verlören die Helfer mitten im
 * Dienst den Zugang oder die Protokolle bekämen verschiedene Nummern. Gilt auch für den Superuser.
 */
function dienstLaeuft(app, R, r, alt) {
  if (!alt) return null
  const nummer = R.nummerSauber(alt.unit) !== R.nummerSauber(s(r, "unit"))
  if (!nummer && alt.status === s(r, "status") && alt.organization_id === s(r, "organization_id") && alt.herkunft === s(r, "herkunft")) return null
  if (!offeneStellen(app, r.id)) return null
  return fehler(400, "stelle_offen", nummer ? "An diesem Einsatz ist eine Behandlungsstelle offen. Die Nummer lässt sich erst danach ändern." : "An diesem Einsatz ist eine Behandlungsstelle offen. Bitte zuerst im Sanitätsdienst beenden.")
}

/**
 * Ein Einsatz mit Einsatzzeiten oder wirksamen Fahrten (ohne automatische Entwürfe) bleibt als Nachweis. Fehlt eine
 * Sammlung, zählt sie nicht. Ein Probealarm geht samt Einträgen und Fahrten, mit Einträgen oder Fahrten aber nur, wenn
 * darf (Leitung, Supervisor; ohne Angabe: ja, so ruft es einsaetze.pb.js und onRecordDelete auf — die Anfrage prüft
 * einsatzdoku.pb.js vorher mit darfProbeLoeschen).
 */
function einsatzLoeschen(app, R, einsatzId, darf) {
  const dienst = dienstSperre(app, einsatzId)
  if (dienst) return dienst
  const rec = finden(app, "einsaetze", einsatzId)
  const x = R.einsatzLoeschen({
    anwesenheit: zahlMit(app, "einsatz_anwesenheit", "einsatz_id", einsatzId),
    fahrten: wirksameFahrtenZu(app, R, einsatzId),
    probe: !!rec && s(rec, "herkunft") === "probe",
    darf: darf !== false,
  })
  return x.ok ? null : fehler(x.grund === "probe_recht" ? 403 : 400, x.grund, x.fehler)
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
      // Automatische Entwürfe ziehen auch Alarmzeit und Ende nach (Owner 10.12.2026)
      const f = alsObjekt(recs[i], "fahrten")
      const nach = R.istEntwurf(f) ? R.entwurfNachfuehren(f, ein, Date.now()).setzen : {}
      if (s(recs[i], "einsatz_nummer") === nummer && !Object.keys(nach).length) continue
      recs[i].set("einsatz_nummer", nummer)
      setzen(recs[i], nach)
      app.save(recs[i])
      n++
    }
  }
  if (feldDa(app, "sanitaet_stellen", "einsatz_nummer")) {
    const recs = app.findRecordsByFilter("sanitaet_stellen", "einsatz_id = {:e}", "", 200, 0, { e: rec.id })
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
 * Realtime-Themen als { sammlung, text } („einsatz_personen/*?options=…“, entschlüsselt). PocketBase nimmt statt des
 * Namens auch die Kennung der Sammlung („pbc_…/*“); nameVon(kennung) löst sie auf (im Hook).
 */
function realtimeThemen(e, nameVon) {
  const aus = []
  const themen = e.subscriptions || []
  for (let i = 0; i < themen.length; i++) {
    let sammlung = String(themen[i] || "").split(/[/?]/)[0]
    if (typeof nameVon === "function") sammlung = nameVon(sammlung) || sammlung
    aus.push({ sammlung: sammlung, text: themaText(themen[i]) })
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
    // Prüffelder der Einsatzzeiten (Grund, Verlauf, wer geprüft hat): Filter nur für die Führung (Durchsicht 11.12.2026)
    if (texte[i].sammlung === "einsatz_anwesenheit" && R.nenntAnwesenheitPruefung(texte[i].text)) pfad = true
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

/**
 * onRecordEnrich für einsatz_anwesenheit: Grund, Verlauf und wer geprüft hat nur für die Person selbst, die Führung und
 * den Superuser (R.anwesenheitPruefungVerborgen, Durchsicht 11.12.2026).
 */
function anwesenheitEnrich(e, R, jetzt) {
  const r = e.record
  let auth = null
  try { auth = e.requestInfo ? e.requestInfo.auth : null } catch (err) { auth = null }
  if (!R.anwesenheitPruefungVerborgen({ user_id: s(r, "user_id") }, kontoFuerFahrt(auth, R, jetzt))) return false
  for (let i = 0; i < R.ANWESENHEIT_PRUEF_FELDER.length; i++) {
    try { r.hide(R.ANWESENHEIT_PRUEF_FELDER[i]) } catch (err) { /* Feld fehlt */ }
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

// ── Paket 2 (Owner 10.12.2026): Einstellungen, Entwürfe, Herausnehmen, Probe löschen ──────────────────────────

/** Datensatz der Einstellungen einer Organisation (einsatz_einstellungen); fehlt die Sammlung oder der Datensatz: null. */
function einstellungenRec(app, org) {
  if (!KENNUNG.test(String(org || "")) || !sammlungDa(app, EINSTELLUNGEN)) return null
  try { return app.findFirstRecordByFilter(EINSTELLUNGEN, "organization_id = {:o}", { o: org }) } catch (err) { return null }
}

function einstellungenObjekt(rec) {
  if (!rec) return {}
  return {
    modus: s(rec, "modus"), geofence_an: b(rec, "geofence_an"), standorte: s(rec, "standorte"), fe2_an: b(rec, "fe2_an"), fe2_hash: s(rec, "fe2_hash"),
    fe2_erzeugt_am: s(rec, "fe2_erzeugt_am"), fe2_letzte_am: s(rec, "fe2_letzte_am"), fe2_letzte_ergebnis: s(rec, "fe2_letzte_ergebnis"),
  }
}

/** Einstellungen einer Organisation (R.einstellungenAusDatensatz); ohne Datensatz die Vorgabe (selbst, ohne Standortprüfung). */
function einstellungenVon(app, R, org) {
  return R.einstellungenAusDatensatz(einstellungenObjekt(einstellungenRec(app, org)))
}

/** Einstellungen schreiben (legt den Datensatz an, wenn er fehlt). neuerRecord: (collection) => new Record(collection). */
function einstellungenSchreiben(app, org, werte, neuerRecord) {
  let rec = einstellungenRec(app, org)
  if (!rec) {
    rec = neuerRecord(app.findCollectionByNameOrId(EINSTELLUNGEN))
    rec.set("organization_id", org)
  }
  setzen(rec, werte)
  app.save(rec)
  return rec
}

/** Ist die Person bei diesem Einsatz auf diesem Fahrzeug eingetragen (nicht abgelehnt)? */
function beteiligtAn(app, einsatzId, fahrzeugId, userId) {
  if (!KENNUNG.test(String(einsatzId || "")) || !KENNUNG.test(String(fahrzeugId || "")) || !KENNUNG.test(String(userId || ""))) return false
  return app.findRecordsByFilter("einsatz_anwesenheit", "einsatz_id = {:e} && fahrzeug_id = {:f} && user_id = {:u} && status != 'abgelehnt'", "", 1, 0,
    { e: einsatzId, f: fahrzeugId, u: userId }).length > 0
}

/** Kennung des automatischen Entwurfs zu Einsatz und Fahrzeug: fest, damit es auch bei gleichzeitigen Anfragen genau einer bleibt. */
function entwurfKennung(einsatzId, fahrzeugId) {
  return String($security.sha256("responda-entwurf|" + einsatzId + "|" + fahrzeugId)).slice(0, 15)
}

/**
 * Automatische Einsatzfahrten (Entwürfe) anlegen: je Fahrzeug der Liste genau eine, nur wenn es zu diesem Einsatz und
 * Fahrzeug noch keine Fahrt gibt (auch keine ausgefüllte oder aufgehobene), das Fahrzeug zur Organisation gehört und
 * nicht archiviert ist, und es nicht herausgenommen wurde (fahrt_merker). Ohne die Felder (Skript noch nicht gelaufen)
 * nichts. Zahl der angelegten. Gespeichert ohne Anfrage (die Prüfungen der Anfrage greifen nicht; R.fahrtEntwurf prüft).
 */
function entwuerfeAnlegen(app, R, einsatzRec, fahrzeugIds, jetzt, neuerRecord) {
  if (!feldDa(app, "fahrten", "entwurf") || !feldDa(app, "fahrten", "automatisch") || !einsatzRec) return 0
  const ein = alsObjekt(einsatzRec, "einsaetze")
  const merker = R.merkerLesen(ein.fahrt_merker)
  const ids = Array.isArray(fahrzeugIds) ? fahrzeugIds : []
  const gesehen = {}
  let n = 0
  for (let i = 0; i < ids.length; i++) {
    const fid = String(ids[i] || "")
    if (!KENNUNG.test(fid) || gesehen[fid] || merker.indexOf(fid) >= 0) continue
    gesehen[fid] = true
    const fz = fahrzeugDerOrganisation(app, fid, ein.organization_id)
    if (!fz || fz.archiviert) continue
    if (app.findRecordsByFilter("fahrten", "einsatz_id = {:e} && fahrzeug_id = {:f}", "", 1, 0, { e: ein.id, f: fid }).length) continue
    const x = R.fahrtEntwurf(ein, fz, jetzt)
    if (!x.ok) continue
    const id = entwurfKennung(ein.id, fid)
    if (finden(app, "fahrten", id)) continue
    try {
      const rec = neuerRecord(app.findCollectionByNameOrId("fahrten"))
      rec.set("id", id)
      setzen(rec, x.setzen)
      rec.set("organization_id", ein.organization_id)
      app.save(rec)
      n++
    } catch (err) {
      // Gleichzeitig angelegt (gleiche Kennung) oder ein Pflichtfeld fehlt (fahrer_id: Skript noch nicht gelaufen)
      try { app.logger().warn("[einsatzdoku] Entwurf nicht angelegt", "einsatz", ein.id, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    }
  }
  return n
}

/**
 * Nach einem Eintrag mit Fahrzeug (anlegen oder Fahrzeug geändert, nicht abgelehnt): Das Fahrzeug kommt an den Einsatz
 * (Quelle „anwesenheit“), und seine automatische Einsatzfahrt entsteht, wenn es noch keine gibt.
 */
function nachAnwesenheit(app, R, rec, jetzt, neuerRecord) {
  const fid = s(rec, "fahrzeug_id")
  if (!fid || s(rec, "status") === "abgelehnt") return 0
  const org = s(rec, "organization_id")
  const ein = finden(app, "einsaetze", s(rec, "einsatz_id"))
  if (!ein || s(ein, "organization_id") !== org) return 0
  const fz = fahrzeugDerOrganisation(app, fid, org)
  if (!fz) return 0
  if (feldDa(app, "einsaetze", "einsatz_fahrzeuge")) {
    const bisher = R.einsatzFahrzeugeLesen(s(ein, "einsatz_fahrzeuge"))
    let da = false
    for (let i = 0; i < bisher.length; i++) if (bisher[i].id === fid) da = true
    if (!da && !fz.archiviert) {
      const neu = R.einsatzFahrzeugeLesen(bisher.concat([{ id: fid, name: fz.name, funkrufname: fz.funkrufname, quelle: "anwesenheit" }]))
      if (neu.length > bisher.length) {
        ein.set("einsatz_fahrzeuge", neu)
        app.save(ein)
      }
    }
  }
  return entwuerfeAnlegen(app, R, ein, [fid], jetzt, neuerRecord)
}

/**
 * Anlegen oder Ändern eines Einsatzes über die API (onRecordCreateRequest / onRecordUpdateRequest): Herkunft „probe“,
 * „fe2“, „alamos“, „doku“ und die Merker setzt nur der Server; Fahrzeuge am Einsatz nur der eigenen Organisation (Name
 * und Funkrufname vom Server). Der Superuser ändert frei, nur macht er keinen echten Einsatz zur Probe und umgekehrt
 * (für Proben gilt die Löschsperre nicht).
 */
function einsatzPruefen(e, R, jetzt, neu) {
  const app = e.app
  const r = e.record
  const alt = neu ? null : alsObjekt(r.original(), "einsaetze")
  const laeuft = dienstLaeuft(app, R, r, alt)
  if (laeuft) return laeuft
  if (e.hasSuperuserAuth()) {
    if (!neu && R.istProbe(alt) !== (s(r, "herkunft") === "probe")) return fehler(400, "herkunft", "Ein Probealarm bleibt ein Probealarm, ein Einsatz bleibt ein Einsatz.")
    return null
  }
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const org = s(r, "organization_id")
  const fo = eigeneOrganisation(an, org, "Einsätze nur in der eigenen Organisation.")
  if (fo) return fo
  const body = bodyVon(e)
  // JSON-Felder kommen in requestInfo().body je nach Fassung als Bytes an: den Wert aus dem Datensatz nehmen, den
  // PocketBase aus dem Body geladen hat (als JSON-Text)
  const json = ["einsatz_fahrzeuge", "fahrt_merker"]
  for (let i = 0; i < json.length; i++) if (R.hat(body, json[i])) body[json[i]] = s(r, json[i])
  const karte = {}
  const liste = R.hat(body, "einsatz_fahrzeuge") ? body.einsatz_fahrzeuge : null
  let roh = liste
  if (typeof roh === "string") { try { roh = JSON.parse(roh) } catch (err) { roh = null } }
  if (Array.isArray(roh) && sammlungDa(app, "fahrzeuge")) {
    for (let i = 0; i < roh.length && i < 60; i++) {
      const id = roh[i] && typeof roh[i] === "object" ? R.einzeilig(roh[i].id) : ""
      if (!id || karte[id]) continue
      const f = fahrzeugDerOrganisation(app, id, org)
      if (f) karte[id] = { name: f.name, funkrufname: f.funkrufname, archiviert: f.archiviert }
    }
  }
  const x = R.einsatzEingabe(alt, body, { neu: neu, fahrzeuge: karte })
  if (!x.ok) return fehler(400, x.grund, x.fehler)
  if (feldDa(app, "einsaetze", "herkunft")) r.set("herkunft", x.setzen.herkunft)
  if (feldDa(app, "einsaetze", "fahrt_merker")) r.set("fahrt_merker", x.setzen.fahrt_merker)
  if (feldDa(app, "einsaetze", "einsatz_fahrzeuge")) r.set("einsatz_fahrzeuge", x.setzen.einsatz_fahrzeuge)
  return null
}

/** Nach dem Speichern eines Einsatzes (Anfrage): automatische Einsatzfahrten für seine zugeordneten Fahrzeuge. */
function nachEinsatz(app, R, rec, jetzt, neuerRecord) {
  const ids = []
  const l = R.einsatzFahrzeugeLesen(s(rec, "einsatz_fahrzeuge"))
  for (let i = 0; i < l.length; i++) if (l[i].id) ids.push(l[i].id)
  return ids.length ? entwuerfeAnlegen(app, R, rec, ids, jetzt, neuerRecord) : 0
}

/** Darf die Anfrage einen Probealarm samt Einträgen löschen? Superuser, Supervisor, Leitung. */
function darfProbeLoeschen(e, R, jetzt) {
  try { if (e.hasSuperuserAuth()) return true } catch (err) { /* weiter */ }
  const an = anmeldung(e, R, jetzt)
  return !an.f && (an.rechte.supervisor || an.rechte.leitung)
}

/**
 * Was mit einem Einsatz geht: bei einem Probealarm alle Einträge und alle Fahrten zu ihm (Entwürfe und Fahrten mit
 * einsatz_probe), sonst nur seine automatischen Entwürfe. Nach dem Löschen des Einsatzes (oder davor in der Route).
 * Zahlen { eintraege, fahrten }. Ein Fehler beim Löschen bricht ab.
 */
function kinderWeg(app, R, einsatzId, probe) {
  const z = { eintraege: 0, fahrten: 0 }
  if (!KENNUNG.test(String(einsatzId || ""))) return z
  if (probe && feldDa(app, "einsatz_anwesenheit", "einsatz_id")) {
    const recs = app.findRecordsByFilter("einsatz_anwesenheit", "einsatz_id = {:e}", "", 5000, 0, { e: einsatzId })
    for (let i = 0; i < recs.length; i++) {
      if (!b(recs[i], "einsatz_probe")) { recs[i].set("einsatz_probe", true); app.save(recs[i]) }
      app.delete(recs[i])
      z.eintraege++
    }
  }
  if (feldDa(app, "fahrten", "einsatz_id")) {
    const recs = app.findRecordsByFilter("fahrten", "einsatz_id = {:e}", "", 5000, 0, { e: einsatzId })
    for (let i = 0; i < recs.length; i++) {
      const f = alsObjekt(recs[i], "fahrten")
      if (R.istEntwurf(f) || (probe && f.einsatz_probe)) {
        app.delete(recs[i])
        z.fahrten++
      }
    }
  }
  return z
}

/**
 * Einen Einsatz samt allem entfernen (Route des Supervisors für Probealarme; dieselbe Aufräumarbeit wie
 * einsaetze.pb.js beim Löschen über die API): Einträge und Fahrten (Probe), Bericht, Personen, CIRS-Verweise, dann
 * der Einsatz. In einer Transaktion: Geht etwas schief, bleibt alles.
 */
function einsatzEntfernen(app, R, rec) {
  const id = rec.id
  const probe = s(rec, "herkunft") === "probe"
  let z = { eintraege: 0, fahrten: 0 }
  app.runInTransaction(function (tx) {
    z = kinderWeg(tx, R, id, probe)
    berichtWeg(tx, id)
    if (sammlungDa(tx, "einsatz_personen")) {
      const ps = tx.findRecordsByFilter("einsatz_personen", "einsatz_id = {:e}", "", 1000, 0, { e: id })
      for (let i = 0; i < ps.length; i++) tx.delete(ps[i])
    }
    if (feldDa(tx, "cirs_reports", "einsatz_id")) {
      const cs = tx.findRecordsByFilter("cirs_reports", "einsatz_id = {:e}", "", 1000, 0, { e: id })
      for (let i = 0; i < cs.length; i++) { cs[i].set("einsatz_id", ""); tx.save(cs[i]) }
    }
    tx.delete(tx.findRecordById("einsaetze", id))
  })
  return z
}

/**
 * Einen automatischen Entwurf herausnehmen (DELETE /api/collections/fahrten/records/{id}): nur Entwürfe ohne Korrektur;
 * durch Einsätze verwalten, Fahrzeuge verwalten oder wer bei diesem Einsatz auf dem Fahrzeug eingetragen ist. Der
 * Superuser wie die Verwaltung. Danach merkt sich der Einsatz das Fahrzeug (merkerSetzen), der Entwurf entsteht nicht neu.
 */
function fahrtHerausnehmen(e, R, jetzt) {
  const app = e.app
  const f = alsObjekt(e.record, "fahrten")
  const korrigiert = korrigiertDurch(app, f.id, "")
  if (e.hasSuperuserAuth()) {
    const y = R.herausnehmenPruefen(f, { wer: { verwalten: true }, korrigiert: korrigiert })
    return y.ok ? null : fehler(400, y.grund, y.fehler)
  }
  const an = anmeldung(e, R, jetzt)
  if (an.f) return an.f
  const fo = eigeneOrganisation(an, f.organization_id, "Fahrten nur in der eigenen Organisation.")
  if (fo) return fo
  if (!an.rechte.zugang) return fehler(403, "kein_zugang", "Dafür fehlt dir das Grundrecht zum Eintragen.")
  const x = R.herausnehmenPruefen(f, {
    wer: { fuehrung: an.rechte.fuehrung, verwalten: an.rechte.fahrzeugeVerwalten },
    beteiligt: beteiligtAn(app, f.einsatz_id, f.fahrzeug_id, an.u.id),
    korrigiert: korrigiert,
  })
  if (!x.ok) return fehler(x.grund === "recht" ? 403 : 400, x.grund, x.fehler)
  return null
}

/** Nach dem Herausnehmen: Der Einsatz merkt sich das Fahrzeug (fahrt_merker), damit der Entwurf nicht neu entsteht. */
function merkerSetzen(app, R, einsatzId, fahrzeugId) {
  if (!feldDa(app, "einsaetze", "fahrt_merker")) return false
  const ein = finden(app, "einsaetze", einsatzId)
  if (!ein) return false
  const bisher = R.merkerLesen(s(ein, "fahrt_merker"))
  if (bisher.indexOf(fahrzeugId) >= 0) return false
  ein.set("fahrt_merker", R.merkerLesen(bisher.concat([fahrzeugId])))
  app.save(ein)
  return true
}

// ── Paket 2: Routen (Einstellungen, FE2-Eingang, Probealarm) ─────────────────────────────────────────────────

/** Organisation, für die eine Anfrage gilt: ohne Angabe die eigene; eine andere nur der Supervisor (Leitung nur die eigene). */
function zielOrganisation(app, an, roh) {
  const org = R0txt(roh)
  if (!org || org === an.u.organization_id) return { org: an.u.organization_id }
  if (!an.rechte.supervisor) return { f: fehler(403, "nicht_berechtigt", "Nur für die eigene Organisation.") }
  if (!KENNUNG.test(org)) return { f: fehler(404, "organisation", "Diese Organisation gibt es nicht.") }
  try { app.findRecordById("organizations", org) } catch (err) { return { f: fehler(404, "organisation", "Diese Organisation gibt es nicht.") } }
  return { org: org }
}
function R0txt(x) {
  let v = x
  if (Array.isArray(v)) v = v.length ? v[0] : ""
  return typeof v === "string" ? v.trim() : ""
}
function abfrage(e) {
  let q = {}
  try { q = e.requestInfo().query || {} } catch (err) { q = {} }
  return q
}
function anmeldungRoute(e, R, jetzt) {
  const an = anmeldung(e, R, jetzt)
  if (an.f && (an.f.grund === "nicht_berechtigt" || an.f.grund === "organisation")) return { r: antwort(e, 403, "nicht_berechtigt", "Dafür fehlt dir der Zugang.") }
  if (an.f) return { r: antwort(e, 401, "nicht_angemeldet", "Bitte melde dich an.") }
  return { an: an }
}

/**
 * GET /api/responda/einsatzdoku/einstellungen[?organization_id=…]: Mitglieder (Zugang oder Führung) der eigenen
 * Organisation sehen Modus und Standorte ohne Koordinaten; Leitung und Supervisor (dieser auch für eine andere
 * Organisation) alles außer dem Schlüssel, dazu den Stand des FE2-Eingangs.
 */
function routeEinstellungen(e, R, jetzt) {
  const app = e.app || $app
  const a = anmeldungRoute(e, R, jetzt)
  if (a.r) return a.r
  const an = a.an
  if (!an.rechte.zugang && !an.rechte.fuehrung) return antwort(e, 403, "nicht_berechtigt", "Dafür fehlt dir der Zugang.")
  const z = zielOrganisation(app, an, abfrage(e).organization_id)
  if (z.f) return antwort(e, z.f.status, z.f.grund, z.f.fehler)
  const voll = an.rechte.supervisor || (an.rechte.leitung && z.org === an.u.organization_id)
  return antwort(e, 200, "ok", "", Object.assign({ eingerichtet: sammlungDa(app, EINSTELLUNGEN) }, R.einstellungenFuerAnsicht(einstellungenVon(app, R, z.org), voll)))
}

/** POST /api/responda/einsatzdoku/einstellungen { organization_id?, modus?, geofence?: { an?, standorte? } }: Leitung, Supervisor. */
function routeEinstellungenSpeichern(e, R, jetzt, neuerRecord) {
  const app = e.app || $app
  const a = anmeldungRoute(e, R, jetzt)
  if (a.r) return a.r
  const an = a.an
  if (!an.rechte.leitung && !an.rechte.supervisor) return antwort(e, 403, "nicht_berechtigt", "Die Einstellungen ändern Leitung und Supervisor.")
  const body = bodyVon(e)
  const z = zielOrganisation(app, an, body.organization_id)
  if (z.f) return antwort(e, z.f.status, z.f.grund, z.f.fehler)
  if (!sammlungDa(app, EINSTELLUNGEN)) return antwort(e, 503, "nicht_eingerichtet", "Die Einstellungen sind am Server noch nicht eingerichtet.")
  const x = R.einstellungenPruefen(einstellungenVon(app, R, z.org), body)
  if (!x.ok) return antwort(e, 400, x.grund, x.fehler)
  try {
    einstellungenSchreiben(app, z.org, x.setzen, neuerRecord)
  } catch (err) {
    try { app.logger().error("[einsatzdoku] Einstellungen nicht gespeichert", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    return antwort(e, 500, "fehler", "Die Einstellungen ließen sich nicht speichern. Bitte später erneut versuchen.")
  }
  try { app.logger().info("[einsatzdoku] Einstellungen geändert", "org", z.org.slice(0, 6), "modus", x.setzen.modus, "geofence", x.setzen.geofence_an ? "an" : "aus") } catch (err) { /* ohne Log */ }
  return antwort(e, 200, "ok", "", R.einstellungenFuerAnsicht(einstellungenVon(app, R, z.org), true))
}

/**
 * POST /api/responda/alarm/schluessel { organization_id?, aktion: "erzeugen" | "aus" }: Leitung (eigene Organisation),
 * Supervisor (jede). erzeugen: neuer Schlüssel (32 Zeichen), gespeichert nur als SHA-256; der Klartext steht nur in
 * dieser Antwort ({ schluessel, pfad, vorlage }); ein früherer Schlüssel gilt danach nicht mehr. aus: Eingang ab.
 */
function routeSchluessel(e, R, jetzt, neuerRecord) {
  const app = e.app || $app
  const a = anmeldungRoute(e, R, jetzt)
  if (a.r) return a.r
  const an = a.an
  if (!an.rechte.leitung && !an.rechte.supervisor) return antwort(e, 403, "nicht_berechtigt", "Den Schlüssel für FE2 erzeugen Leitung und Supervisor.")
  const body = bodyVon(e)
  const z = zielOrganisation(app, an, body.organization_id)
  if (z.f) return antwort(e, z.f.status, z.f.grund, z.f.fehler)
  if (!sammlungDa(app, EINSTELLUNGEN)) return antwort(e, 503, "nicht_eingerichtet", "Die Einstellungen sind am Server noch nicht eingerichtet.")
  const aktion = R.txt(body.aktion)
  if (aktion !== "erzeugen" && aktion !== "aus") return antwort(e, 400, "aktion", "Bitte „erzeugen“ oder „aus“ wählen.")
  let schluessel = ""
  try {
    if (aktion === "erzeugen") {
      schluessel = String($security.randomString(R.LAENGEN.SCHLUESSEL))
      if (!R.schluesselFormat(schluessel)) throw new Error("Schlüssel ungültig")
      einstellungenSchreiben(app, z.org, { fe2_hash: String($security.sha256(schluessel)), fe2_an: true, fe2_erzeugt_am: R.pbZeit(jetzt) }, neuerRecord)
    } else {
      einstellungenSchreiben(app, z.org, { fe2_hash: "", fe2_an: false }, neuerRecord)
    }
  } catch (err) {
    try { app.logger().error("[alarm] Schlüssel nicht gespeichert", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    return antwort(e, 500, "fehler", "Der Schlüssel ließ sich nicht speichern. Bitte später erneut versuchen.")
  }
  try { app.logger().info("[alarm] Schlüssel " + (aktion === "erzeugen" ? "erzeugt" : "abgeschaltet"), "org", z.org.slice(0, 6)) } catch (err) { /* ohne Log */ }
  if (aktion === "aus") return antwort(e, 200, "ok", "", { ok: true, an: false })
  return antwort(e, 200, "ok", "", { ok: true, an: true, schluessel: schluessel, pfad: "/api/responda/alarm/" + schluessel, vorlage: R.fe2Vorlage(schluessel) })
}

/**
 * Bremse über den Speicher des Servers (je Prozess): true, wenn gebremst. Nur feste Schlüssel (je FE2-Schlüssel, je
 * Supervisor, einer für alle falschen Schlüssel), nie je Absender: sonst wüchse der Speicher mit jeder Adresse
 * (Durchsicht 11.12.2026).
 */
function gebremst(app, R, schluessel, jetzt, grenze) {
  const speicher = app.store()
  let stand = null
  try { stand = speicher.get(schluessel) } catch (err) { stand = null }
  const x = R.bremse(typeof stand === "string" ? stand : null, jetzt, grenze, R.GRENZEN.ALARM_BREMSE_MIN * 60000)
  try { speicher.set(schluessel, JSON.stringify(x.stand)) } catch (err) { /* ohne Bremse */ }
  return !x.erlaubt
}

/** Eine gezählte Meldung zurückgeben (schon bekannt, nichts geändert): zählt nicht in die Bremse. */
function bremseErstatten(app, R, schluessel) {
  try {
    const speicher = app.store()
    const stand = speicher.get(schluessel)
    const x = R.bremseErstatten(typeof stand === "string" ? stand : null)
    if (x) speicher.set(schluessel, JSON.stringify(x))
  } catch (err) { /* bleibt gezählt */ }
}

/**
 * Was im Log der Anfrage steht: PocketBase schreibt den Pfad samt Abfrage ins Log. Der Schlüssel und die Angaben des
 * Alarms gehören dort nicht hin; der Handler kürzt beides, bevor das Log geschrieben wird.
 */
function spurKuerzen(e) {
  try { e.request.url.rawQuery = "" } catch (err) { /* bleibt */ }
  try { e.request.url.path = "/api/responda/alarm/-" } catch (err) { /* bleibt */ }
  try { e.request.url.rawPath = "" } catch (err) { /* bleibt */ }
}

/**
 * Einen Alarm verarbeiten (FE2-Eingang und Probealarm, derselbe Weg): lesen, Fahrzeuge zuordnen, Einsatz anlegen oder
 * ergänzen (gleiche Nummer), automatische Einsatzfahrten, Adresse (nur aus dem POST-Body) in den Bericht. Nie ein
 * Push, nie eine Alarmierung. Ergebnis { ok, status, grund, fehler?, einsatz_id, nummer, neu, zugeordnet, unbekannt }.
 */
function alarmVerarbeiten(app, R, org, params, herkunft, jetzt, adresse, neuerRecord) {
  const g = R.alarmLesen(params, jetzt)
  if (!g.ok) return { ok: false, status: 400, grund: g.grund, fehler: g.fehler }
  if (!sammlungDa(app, "einsaetze")) return { ok: false, status: 503, grund: "nicht_eingerichtet", fehler: "Einsätze sind am Server nicht eingerichtet." }
  const fz = []
  if (sammlungDa(app, "fahrzeuge")) {
    const recs = app.findRecordsByFilter("fahrzeuge", "organization_id = {:o}", "", 2000, 0, { o: org })
    for (let i = 0; i < recs.length; i++) fz.push(alsObjekt(recs[i], "fahrzeuge"))
  }
  const zu = R.fahrzeugeZuordnen(g.alarm.fahrzeuge, fz)
  const ms = R.zeitMs(g.alarm.alarm_am)
  const fenster = (R.GRENZEN.ALARM_GLEICH_TAGE + 1) * 86400000
  const von = R.pbZeit(ms - fenster)
  const bis = R.pbZeit(ms + fenster)
  const mitAlarm = feldDa(app, "einsaetze", "alarm_am")
  const filter = "organization_id = {:o} && ((datum >= {:von} && datum <= {:bis})" + (mitAlarm ? " || (alarm_am >= {:von} && alarm_am <= {:bis})" : "") + ")"
  const kandidaten = []
  const recs = app.findRecordsByFilter("einsaetze", filter, "-created", 2000, 0, { o: org, von: von, bis: bis })
  for (let i = 0; i < recs.length; i++) kandidaten.push(alsObjekt(recs[i], "einsaetze"))
  let plan = R.alarmPlan(g.alarm, zu, kandidaten, herkunft)
  if (!plan.ok) return { ok: false, status: plan.grund === "nummer_belegt" ? 409 : 400, grund: plan.grund, fehler: plan.fehler }
  let rec = null
  if (plan.aktion === "neu") {
    // Feste Kennung aus Organisation, Herkunft und Nummer: Kommen zwei Meldungen gleichzeitig (FE2 je Einsatzmittel),
    // entsteht trotzdem nur ein Einsatz; die zweite ergänzt ihn.
    const id = String($security.sha256("responda-einsatz|" + org + "|" + herkunft + "|" + R.alarmNummerSchluessel(plan.setzen.unit))).slice(0, 15)
    const schon = finden(app, "einsaetze", id)
    if (schon && s(schon, "organization_id") === org) {
      plan = R.alarmPlan(g.alarm, zu, [alsObjekt(schon, "einsaetze")], herkunft)
      if (!plan.ok) return { ok: false, status: 400, grund: plan.grund, fehler: plan.fehler }
    }
    if (plan.aktion === "neu") {
      rec = neuerRecord(app.findCollectionByNameOrId("einsaetze"))
      if (!schon) rec.set("id", id)
      setzen(rec, plan.setzen)
      rec.set("organization_id", org)
      try {
        app.save(rec)
      } catch (err) {
        // Gleichzeitig angelegt: dann ergänzen
        const da = finden(app, "einsaetze", id)
        if (da && s(da, "organization_id") === org) {
          plan = R.alarmPlan(g.alarm, zu, [alsObjekt(da, "einsaetze")], herkunft)
          if (!plan.ok) return { ok: false, status: 400, grund: plan.grund, fehler: plan.fehler }
          rec = null
        } else if (feldDa(app, "einsaetze", "adresse") && !s(rec, "adresse")) {
          // Ältere Sammlungen haben den Ort als Pflicht (wie einsatz-regeln.js): Platzhalter „–“
          rec.set("adresse", "–")
          app.save(rec)
        } else {
          throw err
        }
      }
    }
  }
  if (!rec) {
    rec = app.findRecordById("einsaetze", plan.id)
    if (plan.aktion === "ergaenzen") {
      setzen(rec, plan.setzen)
      app.save(rec)
    }
  }
  let entwuerfe = 0
  try { entwuerfe = entwuerfeAnlegen(app, R, rec, plan.fahrzeug_ids, jetzt, neuerRecord) } catch (err) {
    try { app.logger().warn("[alarm] Entwürfe nicht angelegt", "einsatz", rec.id, "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
  }
  let bericht = false
  if (adresse && sammlungDa(app, "einsatz_berichte")) {
    try { bericht = berichtAusAlarm(app, org, rec.id, adresse, neuerRecord) } catch (err) {
      try { app.logger().warn("[alarm] Bericht nicht angelegt", "einsatz", rec.id, "fehler", String((err && err.message) || err).slice(0, 120)) } catch (err2) { /* ohne Log */ }
    }
  }
  return {
    ok: true, status: 200, grund: plan.aktion === "neu" ? "neu" : plan.aktion === "ergaenzen" ? "ergaenzt" : "unveraendert",
    einsatz_id: rec.id, nummer: s(rec, "unit"), neu: plan.aktion === "neu", zugeordnet: zu.zugeordnet, unbekannt: zu.unbekannt, entwuerfe: entwuerfe, bericht: bericht,
  }
}

/** Adresse aus dem Alarm in den Bericht: neuer Bericht, oder leere Felder eines vorhandenen füllen (nie überschreiben). */
function berichtAusAlarm(app, org, einsatzId, adresse, neuerRecord) {
  let rec = null
  try { rec = app.findFirstRecordByFilter("einsatz_berichte", "einsatz_id = {:e}", { e: einsatzId }) } catch (err) { rec = null }
  let neu = false
  if (!rec) {
    rec = neuerRecord(app.findCollectionByNameOrId("einsatz_berichte"))
    rec.set("organization_id", org)
    rec.set("einsatz_id", einsatzId)
    rec.set("bearbeitet_von_name", "FE2")
    neu = true
  }
  let geaendert = neu
  const k = Object.keys(adresse)
  for (let i = 0; i < k.length; i++) {
    if (adresse[k[i]] && !s(rec, k[i])) { rec.set(k[i], adresse[k[i]]); geaendert = true }
  }
  if (geaendert) app.save(rec)
  return geaendert
}

/**
 * GET und POST /api/responda/alarm/{schluessel} (Alamos FE2, Plugin „URL öffnen“): nummer, stichwort, fahrzeuge,
 * datum, zeit (Abfrage oder POST-Body); eine Adresse nur aus dem POST-Body (über GET nie, sie stünde im Log). Antwort
 * knapp { ok, grund } ohne Daten. Bremse je Schlüssel (schon bekannte Meldungen zählen nicht), falsche Schlüssel alle
 * zusammen.
 * Log ohne Inhalte; die letzte Meldung (Zeit, Ergebnis) steht in den Einstellungen.
 */
function routeAlarm(e, R, jetzt, methode, neuerRecord) {
  const app = e.app || $app
  let schluessel = ""
  try { schluessel = String(e.request.pathValue("schluessel") || "") } catch (err) { schluessel = "" }
  const q = abfrage(e)
  const body = methode === "POST" ? bodyVon(e) : {}
  spurKuerzen(e)
  const knapp = function (status, ok, grund) {
    try { e.response.header().set("Cache-Control", "no-store") } catch (err) { /* ohne Kopf */ }
    return e.json(status, { ok: ok, grund: grund })
  }
  let rec = null
  if (R.schluesselFormat(schluessel) && sammlungDa(app, EINSTELLUNGEN)) {
    try { rec = app.findFirstRecordByFilter(EINSTELLUNGEN, "fe2_hash = {:h} && fe2_an = true", { h: String($security.sha256(schluessel)) }) } catch (err) { rec = null }
  }
  if (!rec) {
    const zuViele = gebremst(app, R, "alarm:falsch", jetzt, R.GRENZEN.ALARM_BREMSE_FALSCH)
    try { app.logger().warn("[alarm] unbekannter Schlüssel", "methode", methode, "gebremst", zuViele ? "ja" : "nein") } catch (err) { /* ohne Log */ }
    return knapp(zuViele ? 429 : 403, false, zuViele ? "bremse" : "schluessel")
  }
  const org = s(rec, "organization_id")
  const hash = s(rec, "fe2_hash").slice(0, 16)
  const bremsSchluessel = "alarm:schluessel:" + hash
  if (gebremst(app, R, bremsSchluessel, jetzt, R.GRENZEN.ALARM_BREMSE_SCHLUESSEL)) {
    letzteMeldung(app, rec, jetzt, "bremse")
    try { app.logger().warn("[alarm] gebremst", "org", org.slice(0, 6), "methode", methode) } catch (err) { /* ohne Log */ }
    return knapp(429, false, "bremse")
  }
  const params = {}
  for (let i = 0; i < R.FE2_PARAMETER.length; i++) {
    const n = R.FE2_PARAMETER[i][0]
    params[n] = R.hat(body, n) ? body[n] : q[n]
  }
  const adresse = methode === "POST" ? R.alarmAdresse(body) : null
  const adresseImGet = methode === "GET" && R.nenntAdresse(q)
  let x = null
  try {
    x = alarmVerarbeiten(app, R, org, params, "fe2", jetzt, adresse, neuerRecord)
  } catch (err) {
    try { app.logger().error("[alarm] nicht verarbeitet", "org", org.slice(0, 6), "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    letzteMeldung(app, rec, jetzt, "fehler")
    return knapp(500, false, "fehler")
  }
  const grund = x.ok && adresseImGet ? x.grund + "_adresse_ignoriert" : x.grund
  // Schon bekannt (FE2 meldet je Einsatzmittel, auch doppelt): zählt nicht in die Bremse
  if (x.ok && x.grund === "unveraendert") bremseErstatten(app, R, bremsSchluessel)
  letzteMeldung(app, rec, jetzt, grund)
  try {
    app.logger().info("[alarm] FE2", "org", org.slice(0, 6), "methode", methode, "ergebnis", grund, "fahrzeuge", x.ok ? x.zugeordnet.length : 0,
      "unbekannt", x.ok ? x.unbekannt.length : 0, "entwuerfe", x.ok ? x.entwuerfe : 0, "bericht", x.ok && x.bericht ? "ja" : "nein")
  } catch (err) { /* ohne Log */ }
  return knapp(x.ok ? 200 : x.status, x.ok, grund)
}

function letzteMeldung(app, rec, jetzt, ergebnis) {
  try {
    rec.set("fe2_letzte_am", new Date(jetzt).toISOString().replace("T", " "))
    rec.set("fe2_letzte_ergebnis", String(ergebnis || "").slice(0, 60))
    app.save(rec)
  } catch (err) { /* nicht vermerkt */ }
}

/**
 * POST /api/responda/alarm/probe { organization_id, nummer?, stichwort, fahrzeuge, datum, zeit }: nur der Supervisor.
 * Derselbe Weg wie der FE2-Eingang, ohne Schlüssel, Herkunft „probe“. Nie ein Push, nie eine Alarmierung.
 * Antwort { ok, grund, einsatz_id, nummer, neu, zugeordnet: [{ id, name, funkrufname }], unbekannt: [Text] }.
 */
function routeProbe(e, R, jetzt, neuerRecord) {
  const app = e.app || $app
  const a = anmeldungRoute(e, R, jetzt)
  if (a.r) return a.r
  const an = a.an
  if (!an.rechte.supervisor) return antwort(e, 403, "nicht_berechtigt", "Einen Probealarm sendet nur der Supervisor.")
  const body = bodyVon(e)
  const org = R0txt(body.organization_id)
  if (!KENNUNG.test(org)) return antwort(e, 400, "organisation", "Bitte die Organisation wählen.")
  try { app.findRecordById("organizations", org) } catch (err) { return antwort(e, 404, "organisation", "Diese Organisation gibt es nicht.") }
  if (gebremst(app, R, "alarm:probe:" + an.u.id, jetzt, R.GRENZEN.ALARM_BREMSE_ABSENDER)) return antwort(e, 429, "bremse", "Zu viele Probealarme in kurzer Zeit. Bitte etwas warten.")
  const params = {}
  for (let i = 0; i < R.FE2_PARAMETER.length; i++) params[R.FE2_PARAMETER[i][0]] = body[R.FE2_PARAMETER[i][0]]
  let x = null
  try {
    x = alarmVerarbeiten(app, R, org, params, "probe", jetzt, null, neuerRecord)
  } catch (err) {
    try { app.logger().error("[alarm] Probealarm nicht verarbeitet", "org", org.slice(0, 6), "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    return antwort(e, 500, "fehler", "Der Probealarm ließ sich nicht verarbeiten. Bitte später erneut versuchen.")
  }
  if (!x.ok) return antwort(e, x.status, x.grund, x.fehler, { ok: false })
  try { app.logger().info("[alarm] Probealarm", "org", org.slice(0, 6), "ergebnis", x.grund, "fahrzeuge", x.zugeordnet.length, "unbekannt", x.unbekannt.length) } catch (err) { /* ohne Log */ }
  return antwort(e, 200, x.grund, "", { ok: true, einsatz_id: x.einsatz_id, nummer: x.nummer, neu: x.neu, zugeordnet: x.zugeordnet, unbekannt: x.unbekannt, entwuerfe: x.entwuerfe })
}

/**
 * GET /api/responda/alarm/probe?organization_id=…: für den Supervisor die Fahrzeuge der Organisation (Kennung, Name,
 * Funkrufname) und ihre letzten 20 Probealarme (Nummer, Stichwort, Alarmzeit, Fahrzeuge, Zahl der Einträge und
 * Fahrten), dazu der Stand des FE2-Eingangs. Nie Adresse oder Bericht.
 */
function routeProbeListe(e, R, jetzt) {
  const app = e.app || $app
  const a = anmeldungRoute(e, R, jetzt)
  if (a.r) return a.r
  const an = a.an
  if (!an.rechte.supervisor) return antwort(e, 403, "nicht_berechtigt", "Nur für den Supervisor.")
  const z = zielOrganisation(app, an, abfrage(e).organization_id)
  if (z.f) return antwort(e, z.f.status, z.f.grund, z.f.fehler)
  const fahrzeuge = []
  if (sammlungDa(app, "fahrzeuge")) {
    const recs = app.findRecordsByFilter("fahrzeuge", "organization_id = {:o} && archiviert = ''", "reihenfolge,name", 500, 0, { o: z.org })
    for (let i = 0; i < recs.length; i++) fahrzeuge.push({ id: recs[i].id, name: s(recs[i], "name"), funkrufname: s(recs[i], "funkrufname") })
  }
  const einsaetze = []
  if (feldDa(app, "einsaetze", "herkunft")) {
    const recs = app.findRecordsByFilter("einsaetze", "organization_id = {:o} && herkunft = 'probe'", "-created", 20, 0, { o: z.org })
    for (let i = 0; i < recs.length; i++) {
      const o = alsObjekt(recs[i], "einsaetze")
      const l = R.einsatzFahrzeugeLesen(o.einsatz_fahrzeuge)
      const fz = []
      const unbekannt = []
      for (let j = 0; j < l.length; j++) {
        if (l[j].id) fz.push({ id: l[j].id, name: l[j].name, funkrufname: l[j].funkrufname })
        else unbekannt.push(l[j].text)
      }
      einsaetze.push({
        id: o.id, nummer: R.nummerSauber(o.unit), stichwort: R.einzeilig(o.keyword).slice(0, 200), alarm_am: o.alarm_am, status: o.status, fahrzeuge: fz, unbekannt: unbekannt,
        eintraege: zahlAlle(app, "einsatz_anwesenheit", "einsatz_id", o.id), fahrten: zahlAlle(app, "fahrten", "einsatz_id", o.id),
      })
    }
  }
  const f = R.einstellungenFuerAnsicht(einstellungenVon(app, R, z.org), true).fe2
  return antwort(e, 200, "ok", "", { organization_id: z.org, fahrzeuge: fahrzeuge, einsaetze: einsaetze, fe2: f })
}

function zahlAlle(app, sammlung, feld, wert) {
  if (!feldDa(app, sammlung, feld)) return 0
  try { return app.findRecordsByFilter(sammlung, feld + " = {:w}", "", 1000, 0, { w: wert }).length } catch (err) { return 0 }
}

/**
 * POST /api/responda/alarm/probe/loeschen { id }: einen Probealarm samt Einträgen, Fahrten und Bericht löschen
 * (Supervisor jede Organisation, Leitung die eigene). Nur Einsätze mit Herkunft „probe“; echte Einsätze nie.
 */
function routeProbeLoeschen(e, R, jetzt) {
  const app = e.app || $app
  const a = anmeldungRoute(e, R, jetzt)
  if (a.r) return a.r
  const an = a.an
  if (!an.rechte.supervisor && !an.rechte.leitung) return antwort(e, 403, "nicht_berechtigt", "Einen Probealarm löschen Leitung und Supervisor.")
  const body = bodyVon(e)
  const rec = finden(app, "einsaetze", R.einzeilig(body.id))
  if (!rec || (!an.rechte.supervisor && s(rec, "organization_id") !== an.u.organization_id)) return antwort(e, 404, "einsatz", "Diesen Probealarm gibt es nicht.")
  if (s(rec, "herkunft") !== "probe") return antwort(e, 400, "keine_probe", "Nur Probealarme lassen sich hier löschen.")
  let z = null
  try {
    z = einsatzEntfernen(app, R, rec)
  } catch (err) {
    try { app.logger().error("[alarm] Probealarm nicht gelöscht", "fehler", String((err && err.message) || err).slice(0, 200)) } catch (err2) { /* ohne Log */ }
    return antwort(e, 500, "fehler", "Der Probealarm ließ sich nicht löschen. Bitte später erneut versuchen.")
  }
  try { app.logger().info("[alarm] Probealarm gelöscht", "org", s(rec, "organization_id").slice(0, 6), "eintraege", z.eintraege, "fahrten", z.fahrten) } catch (err) { /* ohne Log */ }
  return antwort(e, 200, "ok", "", { ok: true, eintraege: z.eintraege, fahrten: z.fahrten })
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
  return antwort(e, 200, "ok", "", { fassung: 2, regeln: R.FASSUNG, teile: Object.keys(TEILE), sammlungen: SAMMLUNGEN, kann: KANN })
}

module.exports = {
  FELDER, TEILE, SAMMLUNGEN, KANN, alsObjekt, bodyVon, anmeldung, doppelt,
  einstellungenVon, beteiligtAn, entwuerfeAnlegen, nachAnwesenheit, einsatzPruefen, nachEinsatz, darfProbeLoeschen, kinderWeg, einsatzEntfernen,
  fahrtHerausnehmen, merkerSetzen, alarmVerarbeiten, routeEinstellungen, routeEinstellungenSpeichern, routeSchluessel, routeAlarm, routeProbe,
  routeProbeListe, routeProbeLoeschen,
  bericht, fahrzeug, fahrzeugLoeschen, anwesenheitAnlegen, anwesenheitAendern, anwesenheitLoeschen, besatzungNachfuehren,
  fahrtAnlegen, fahrtAendern, mangelAnlegen, mangelAendern, einsatzLoeschen, kopienNachfuehren, berichtWeg, routeEinsaetze, routeStand,
  listParameter, themaText, realtimeThemen, abfrageGesperrt, kontoFuerFahrt, fahrtEnrich, anwesenheitEnrich,
}
