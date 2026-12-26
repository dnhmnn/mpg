#!/usr/bin/env python3
# Responda: Sanitätsdienst einrichten (Plan docs/entwuerfe/sanitaetsdienst/plan.md, Paket P4).
#
# Aufruf auf dem Server (erst die Hooks kopieren und PocketBase neu starten, siehe docs/pocketbase-regeln.md,
# „Sanitätsdienst: Sammlungen und Routen“):
#   python3 scripts/sanitaet-einrichten.py             nur ansehen, nichts ändern
#   python3 scripts/sanitaet-einrichten.py anwenden    die zehn Sammlungen anlegen oder fehlende Felder ergänzen
#
# 1. Prüft, dass der Hook läuft (GET /api/responda/sanitaet/stand als Superuser). Ohne ihn legt „anwenden“ nichts an:
#    Er sperrt die Sammlungen gegen Löschen und Ändern und führt die Löschfristen aus. Genauso muss der Hook
#    patientenzugang laufen: Er lehnt Suchfilter ab, die über @collection in die gesperrten Sammlungen schauen.
# 2. Prüft die Felder von users, einsaetze, patients und organizations, die der Hook liest.
# 3. Legt die Sammlungen sanitaet_* an. Alle API-Regeln sind und bleiben null (Schloss): Gelesen und geschrieben wird
#    nur über die Routen des Hooks. Steht dort doch eine Regel, setzt „anwenden“ sie auf null.
# Ändert keine andere Sammlung und keine vorhandenen Felder; Abweichungen zeigt es nur. Beliebig oft ausführbar.
# Zeigt nie Namen oder Daten, nur Zahlen. Das Modul muss je Organisation ausdrücklich gebucht sein (freigeschaltet
# enthält „sanitaetsdienst“, „einsaetze“ und „patienten“); vorher sieht niemand etwas davon.
import getpass, json, os, sys, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
TOKEN = ""
FASSUNG = 3
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]


def text(n, pflicht=False, max_=300): return {"name": n, "type": "text", "required": pflicht, "max": max_}
def geheim(n): return {"name": n, "type": "text", "required": False, "max": 100, "hidden": True}
def auswahl(n, werte, pflicht=False): return {"name": n, "type": "select", "required": pflicht, "maxSelect": 1, "values": werte}
def zahl_(n): return {"name": n, "type": "number", "required": False, "onlyInt": True, "min": 0}
def haken(n): return {"name": n, "type": "bool", "required": False}
def datum(n, pflicht=False): return {"name": n, "type": "date", "required": pflicht}
def jsonfeld(n, max_=200000): return {"name": n, "type": "json", "required": False, "maxSize": max_}
ORG = text("organization_id", True, 15)
ZEITEN = [{"name": "created", "type": "autodate", "onCreate": True, "onUpdate": False},
          {"name": "updated", "type": "autodate", "onCreate": True, "onUpdate": True}]

# Datenmodell: src/lib/sanitaet/typen.ts; gelesen über FELDER in pb_hooks/sanitaet-server.js
FELDER = {
    "sanitaet_einstellungen": [ORG, jsonfeld("gueltig"), jsonfeld("entwurf"), geheim("pin_hash"), geheim("pin_salz"), zahl_("version")],
    "sanitaet_standorte": [ORG, text("name", True, 80), jsonfeld("plaetze"), jsonfeld("orte"), datum("archiviert_am"), zahl_("version")],
    "sanitaet_stellen": [
        ORG, text("einsatz_id", True, 15), text("einsatz_nummer", False, 60), text("name", True, 80), auswahl("status", ["offen", "beendet"], True),
        datum("von", True), datum("bis", True), datum("beendet_am"), jsonfeld("plaetze"), text("standort_id", False, 15), text("standort_name", False, 80),
        text("eroeffnet_von", False, 15), text("eroeffnet_von_name"), zahl_("version"),
    ],
    "sanitaet_dienstliste": [
        ORG, text("einsatz_id", True, 15), text("user_id", True, 15), text("name"), auswahl("rolle", ["helfer", "leitung"], True),
        auswahl("status", ["angefragt", "aktiv", "abgelehnt", "ausgetragen", "entzogen"], True), datum("wirksam_ab"),
        text("bestaetigt_von", False, 15), text("bestaetigt_von_name"), auswahl("bestaetigt_als", ["fuehrung", "admin", "leitung"]), datum("bestaetigt_am"), datum("ausgetragen_am"),
    ],
    "sanitaet_faelle": [
        ORG, text("einsatz_id", True, 15), text("stelle_id", True, 15), zahl_("nummer"), text("kennzeichen", False, 20), text("name", False, 100), text("vorname", False, 100),
        text("initialen", False, 20), haken("unbekannt"), text("alter_wert", False, 3), auswahl("alter_einheit", ["jahre", "monate"]), haken("alter_geschaetzt"),
        text("beschwerde", False, 120), auswahl("stufe", ["rot", "orange", "gelb", "gruen", "blau"]),
        auswahl("stand", ["draussen", "wartet", "behandlung", "beobachtung", "transport", "beendet", "storniert"], True), auswahl("stand_davor", ["draussen", "wartet", "behandlung", "beobachtung", "transport"]),
        text("platz_id", False, 15), datum("erfasst_am", True), datum("ankunft_angegeben"), datum("eingeschaetzt_am"), datum("letzte_sichtung_am"), text("letzte_sichtung_von", False, 15),
        datum("sichtung_davor"), datum("behandlung_ab"), text("zustaendig", False, 15), text("zustaendig_name"), text("abschluss_durch", False, 15),
        datum("beendet_am"), text("verbleib", False, 40), text("verbleib_an", False, 120), text("verbleib_text", False, 1000),
        datum("storniert_am"), text("storno_grund"), datum("ueberfuehrt_am"), text("protokoll_id", False, 15), zahl_("version"),
        # Notfall draußen: Zeiten des Weges, Ort, Trupp, freigehaltener Platz
        datum("los_am"), datum("patient_am"), datum("unterwegs_am"), datum("angekommen_am"), text("ort", False, 40), text("ort_genau", False, 120), jsonfeld("trupp", 10000),
        text("halt_platz_id", False, 15),
    ],
    "sanitaet_dokus": [
        ORG, text("fall_id", True, 15), jsonfeld("werte", 2000000), zahl_("version"), jsonfeld("geschrieben"), datum("bearbeitet_am"), text("bearbeitet_von", False, 15), text("bearbeitet_von_name"),
    ],
    "sanitaet_verlauf": [
        ORG, text("einsatz_id", False, 15), text("stelle_id", False, 15), text("fall_id", False, 15), text("art", True, 40), datum("am", True), text("person_id", False, 15), text("person_name"),
        text("von"), text("nach"), text("text", False, 2000), haken("nachgetragen"),
    ],
    "sanitaet_zugriffe": [
        ORG, text("einsatz_id", False, 15), text("stelle_id", False, 15), text("fall_id", True, 15), zahl_("fall_nummer"), auswahl("art", ["fall", "name", "doku"], True), text("person_id", False, 15),
        text("person_name"), text("bildschirm_id", False, 15), datum("am", True),
    ],
    "sanitaet_bildschirme": [
        ORG, text("einsatz_id", True, 15), text("stelle_id", True, 15), text("name", False, 80), auswahl("status", ["wartet", "gekoppelt", "getrennt"], True), geheim("code_hash"), datum("code_bis"),
        geheim("token_hash"), text("erstellt_von", False, 15), text("erstellt_von_name"), datum("gekoppelt_am"), datum("zuletzt_am"), datum("beendet_am"),
    ],
    # Nur Zahlen je beendeter Behandlungsstelle: kein Name, keine Nummer, keine Kennung eines Patienten
    "sanitaet_auswertungen": [
        ORG, text("einsatz_id", True, 15), text("einsatz_nummer", False, 60), text("einsatz_titel"), text("stelle_id", True, 15), text("stelle_name", False, 80), datum("von", True), datum("bis"),
        zahl_("personen"), jsonfeld("zahlen", 20000),
    ],
}


def index(name, tabelle, spalten, eindeutig=False, wo=""):
    s = ", ".join("`" + x + "`" for x in spalten)
    return (name, "CREATE " + ("UNIQUE " if eindeutig else "") + "INDEX `" + name + "` ON `" + tabelle + "` (" + s + ")" + (" WHERE " + wo if wo else ""))


INDIZES = {
    "sanitaet_einstellungen": [index("idx_san_einst_org", "sanitaet_einstellungen", ["organization_id"], True)],
    "sanitaet_standorte": [index("idx_san_standorte_org", "sanitaet_standorte", ["organization_id"])],
    "sanitaet_stellen": [index("idx_san_stellen_einsatz", "sanitaet_stellen", ["einsatz_id"]), index("idx_san_stellen_status", "sanitaet_stellen", ["status"])],
    "sanitaet_dienstliste": [index("idx_san_dienst_person", "sanitaet_dienstliste", ["einsatz_id", "user_id"], True)],
    # Zwei Geräte bekommen nie dieselbe Nummer; sie gilt im ganzen Einsatz und bleibt beim Wechsel der Behandlungsstelle
    "sanitaet_faelle": [index("idx_san_faelle_nr_einsatz", "sanitaet_faelle", ["einsatz_id", "nummer"], True), index("idx_san_faelle_einsatz", "sanitaet_faelle", ["einsatz_id"]),
                        index("idx_san_faelle_offen", "sanitaet_faelle", ["organization_id", "ueberfuehrt_am"])],
    "sanitaet_dokus": [index("idx_san_dokus_fall", "sanitaet_dokus", ["fall_id"], True)],
    "sanitaet_verlauf": [index("idx_san_verlauf_fall", "sanitaet_verlauf", ["fall_id", "am"]), index("idx_san_verlauf_einsatz", "sanitaet_verlauf", ["einsatz_id", "am"])],
    "sanitaet_zugriffe": [index("idx_san_zugriffe_fall", "sanitaet_zugriffe", ["fall_id", "am"]), index("idx_san_zugriffe_am", "sanitaet_zugriffe", ["am"])],
    "sanitaet_bildschirme": [index("idx_san_bild_stelle", "sanitaet_bildschirme", ["stelle_id"]), index("idx_san_bild_token", "sanitaet_bildschirme", ["token_hash"], True, "`token_hash` != ''"),
                             index("idx_san_bild_code", "sanitaet_bildschirme", ["code_hash"], True, "`code_hash` != ''")],
    # Je Stelle genau einmal
    "sanitaet_auswertungen": [index("idx_san_ausw_stelle", "sanitaet_auswertungen", ["stelle_id"], True), index("idx_san_ausw_org", "sanitaet_auswertungen", ["organization_id", "von"])],
}

BRAUCHT = {
    "users": ["organization_id", "role", "supervisor", "permissions", "temp_permissions", "disabled", "expires_at", "name"],
    "organizations": ["freigeschaltet", "form_config", "is_active"],
    "einsaetze": ["organization_id", "unit", "keyword", "status", "herkunft", "alarm_am"],
    "patients": ["organization_id", "title", "status", "payload", "absender_status"],
}


def anfrage(methode, pfad, body=None, mit_token=True):
    daten = json.dumps(body).encode() if body is not None else None
    kopf = {"Content-Type": "application/json"}
    if TOKEN and mit_token: kopf["Authorization"] = TOKEN
    q = urllib.request.Request(API + pfad, data=daten, method=methode, headers=kopf)
    try:
        with urllib.request.urlopen(q, timeout=60) as r:
            t = r.read()
            return r.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        t = e.read()
        try: return e.code, json.loads(t)
        except Exception: return e.code, {"message": t[:300].decode("utf-8", "replace")}


def ok(t): print("  ok       " + t)
def neu(t): print("  GEÄNDERT " + t)
def warn(t): print("  ACHTUNG  " + t)


def sammlung(name):
    s, d = anfrage("GET", "/api/collections/" + name)
    return d if s == 200 else None


def anmelden():
    global TOKEN
    mail = input("Superuser-E-Mail: ").strip()
    pw = getpass.getpass("Passwort: ")
    s, d = anfrage("POST", "/api/collections/_superusers/auth-with-password", {"identity": mail, "password": pw})
    if s != 200 or not d.get("token"):
        print("Anmeldung fehlgeschlagen (" + str(s) + "), nichts geändert."); sys.exit(1)
    TOKEN = d["token"]


def einrichten(name, anwenden):
    """Sammlung anlegen (gesperrt) oder Fehlendes ergänzen. True: so, wie sie sein soll."""
    c = sammlung(name)
    if not c:
        if not anwenden: ok(name + ": würde angelegt (gesperrt)"); return False
        s, d = anfrage("POST", "/api/collections", {"name": name, "type": "base", "fields": FELDER[name] + ZEITEN, "indexes": [sql for _, sql in INDIZES[name]], **{k: None for k in REGELN}})
        if s == 200: neu(name + " angelegt (gesperrt)"); return True
        warn(name + " nicht angelegt: " + json.dumps(d, ensure_ascii=False)[:400]); return False
    gut = True
    da = {f["name"]: f for f in c["fields"]}
    soll = FELDER[name] + ZEITEN
    werte_dazu = []
    for f in soll:
        x = da.get(f["name"])
        if x and x.get("type") != f["type"]:
            warn(name + "." + f["name"] + " ist " + str(x.get("type")) + " statt " + f["type"] + ". Bitte von Hand ansehen."); gut = False
        elif x and f["type"] == "select" and not set(f["values"]) <= set(x.get("values") or []):
            # Nur ergänzen, nie wegnehmen: Diese Sammlungen gehören allein dem Sanitätsdienst
            neue = [w for w in f["values"] if w not in (x.get("values") or [])]
            x["values"] = list(x.get("values") or []) + neue
            werte_dazu.append(f["name"] + " um " + ", ".join(neue))
    fehlt = [f for f in soll if f["name"] not in da]
    indizes = list(c.get("indexes") or [])
    neue_indizes = [sql for n, sql in INDIZES[name] if not any("`" + n + "`" in i for i in indizes)]
    offen = [k for k in REGELN if c.get(k) is not None]
    if offen: warn(name + ": API-Regel(n) offen: " + ", ".join(offen))
    body = {}
    if fehlt or werte_dazu: body["fields"] = c["fields"] + fehlt
    if neue_indizes: body["indexes"] = indizes + neue_indizes
    for k in offen: body[k] = None
    if not body:
        if gut: ok(name + ": vollständig und gesperrt")
        return gut
    was = "; ".join(x for x in ["Felder " + ", ".join(f["name"] for f in fehlt) if fehlt else "", "Auswahl " + "; ".join(werte_dazu) if werte_dazu else "", str(len(neue_indizes)) + " Index/Indizes" if neue_indizes else "", "Regeln auf null" if offen else ""] if x)
    if not anwenden: ok(name + ": würde ergänzt: " + was); return False
    s, d = anfrage("PATCH", "/api/collections/" + name, body)
    if s != 200: warn(name + ": nicht ergänzt: " + json.dumps(d, ensure_ascii=False)[:400]); return False
    neu(name + ": " + was); return gut


def main():
    anwenden = len(sys.argv) > 1 and sys.argv[1] == "anwenden"
    if len(sys.argv) > 1 and not anwenden:
        print("Aufruf: sanitaet-einrichten.py [anwenden]"); sys.exit(2)
    anmelden()
    print("Modus: " + ("ANWENDEN" if anwenden else "NUR ANSEHEN (zum Anlegen: … anwenden)"))

    print("\n1. Hook pb_hooks/sanitaet.pb.js")
    s, d = anfrage("GET", "/api/responda/sanitaet/stand")
    f = d.get("fassung") if s == 200 and isinstance(d, dict) else None
    hook = isinstance(f, int) and not isinstance(f, bool) and f >= FASSUNG
    if hook: ok("läuft (Fassung " + str(f) + ", Rechnung " + str(d.get("regeln")) + ")")
    else: warn(f"antwortet {s} (404 heißt: nicht geladen). Erst kopieren: sanitaet.pb.js, sanitaet-server.js, sanitaet-regeln.js und die mitgeänderten Hooks aus der Anleitung, dann PocketBase neu starten.")
    s, d = anfrage("GET", "/api/collections/organizations/records?perPage=1&filter=" + urllib.parse.quote('@collection.sanitaet_faelle.id != ""'), mit_token=False)
    schutz = s == 400 and isinstance(d, dict) and d.get("grund") == "patientenpfad"
    if schutz: ok("patientenzugang.pb.js lehnt Suchfilter auf Patientendaten ab")
    else: warn(f"Der Schutz vor Suchfiltern auf Patientendaten fehlt (Antwort {s}). Erst kopieren: patientenzugang.pb.js und patientenzugang-regeln.js, dann PocketBase neu starten.")
    hook = hook and schutz

    print("\n2. Felder, die der Hook liest")
    vollstaendig = True
    for name, felder in BRAUCHT.items():
        c = sammlung(name)
        fehlt = felder if not c else [x for x in felder if x not in {y["name"] for y in c["fields"]}]
        if fehlt: vollstaendig = False; warn(name + (": Sammlung fehlt" if not c else " ohne " + ", ".join(fehlt)))
        else: ok(name + ": " + ", ".join(felder) + " da")

    print("\n3. Sammlungen")
    if anwenden and not hook: warn("Nichts angelegt: Zuerst müssen beide Hooks aus Schritt 1 laufen.")
    fertig = all([einrichten(name, anwenden and hook) for name in FELDER])

    print("\n4. Organisationen")
    s, d = anfrage("GET", "/api/collections/organizations/records?perPage=500&fields=freigeschaltet")
    if s == 200:
        n = sum(1 for o in d.get("items", []) if isinstance(o.get("freigeschaltet"), list) and "sanitaetsdienst" in o["freigeschaltet"])
        ok(str(n) + " von " + str(d.get("totalItems")) + " mit gebuchtem Modul „sanitaetsdienst“ (die Buchung in der App kommt mit Paket P6)")

    print("\nFertig." if fertig and hook and vollstaendig else "\nNoch nicht vollständig, siehe oben.")


if __name__ == "__main__":
    main()
