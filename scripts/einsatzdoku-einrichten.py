#!/usr/bin/env python3
# Responda: Einsatzdokumentation einrichten (Owner, 05.12.2026): wer bei welchem Einsatz war („Ich war dabei“),
# Fahrzeuge, Fahrtenbuch, Mängel und der Einsatzbericht (Adresse, Lage, Maßnahmen nur für die, die Einsätze verwalten).
# Keine Alarmierung, nichts hier sperrt ein Fahrzeug.
#
# Aufruf auf dem Server (erst die Hooks kopieren und PocketBase neu starten, siehe docs/pocketbase-regeln.md,
# „Einsatzdokumentation: API-Regeln“):
#   cd /opt/responda-quelle && git pull && python3 scripts/einsatzdoku-einrichten.py   anzeigen: liest nur, ändert nichts
#   python3 scripts/einsatzdoku-einrichten.py anwenden            Sammlungen und Felder anlegen, Sicherung, Regeln setzen
#                                                                 (einsaetze und einsatz_personen je nach Eingabe JA)
#   python3 scripts/einsatzdoku-einrichten.py zurueck <Sicherung> [users]   Regeln zurück, die seitdem niemand geändert hat
#   python3 scripts/einsatzdoku-einrichten.py adressen-umziehen   PocketBase-Backup, Eingabe UMZIEHEN, dann einsaetze.adresse
#                                                                 in den Bericht (adresse_alt) und am Einsatz leeren
#
# 1. Prüft, dass der Hook läuft (pb_hooks/einsatzdoku.pb.js: GET /api/responda/einsatzdoku/einsaetze ohne Anmeldung
#    antwortet 401, GET /api/responda/einsatzdoku/stand als Superuser nennt die Teile). Ohne Hook ändert es nichts.
# 2. Zeigt den Bestand: die Regeln von einsaetze und einsatz_personen (wie und im Wortlaut) und Zahlen.
# 3. Legt einsatz_berichte, fahrzeuge, einsatz_anwesenheit, fahrten und fahrzeug_maengel an (gesperrt, bis die Regeln
#    gesetzt sind) oder ergänzt fehlende Felder und Indizes; an einsaetze die Felder alarm_am, ende_am und herkunft.
#    Felder mit anderem Typ oder anderer Auswahl zeigt es nur.
# 4. Regeln der fünf Sammlungen (nur für Teile, die der Hook meldet), von einsaetze (List, View, Create, Update) und
#    von einsatz_personen (List, View: die eigene Zeile oder die Führung; Owner 05.12.2026: Einsatzkräfte sehen keine
#    fremden Einträge) je nur nach Eingabe JA, weil der heutige Stand am Server unbekannt ist. Anzeigen zeigt beide
#    heutigen Regeln im Wortlaut und, was es setzen würde.
# 5. users: „Fahrzeuge verwalten“ in die Liste der Rechte, die Ausbildungs-Verwalter nicht vergeben (Fassung aus
#    scripts/hygiene-einrichten.py, NEU3), nur wenn die Regel genau einer bekannten Fassung entspricht.
# Paket 2 (Owner 10.12.2026): einsatz_einstellungen (Modus, Standorte, FE2-Schlüssel nur als Hash; alle Regeln
# gesperrt, nur über die Routen des Hooks), an einsaetze einsatz_fahrzeuge und fahrt_merker, an einsatz_anwesenheit
# einsatz_probe, geo_im_bereich und geo_standort, an fahrten automatisch, entwurf und einsatz_probe (fahrer_id nicht
# mehr Pflicht: Entwürfe haben keinen Fahrer), Auswahl quelle + „gruppenfuehrer“ und herkunft + „probe“ (ergänzt, nie
# gekürzt). Regeln: Besatzung durch den Führer (body.besatzung), Lesen eigener eingetragener Einträge, Entwürfe
# ausfüllen und herausnehmen.
# Beliebig oft ausführbar. Zeigt nie Namen, Adressen oder Inhalte, nur Zahlen und Regeln.
# Gesperrt heißt null (Schloss), nie "" (das hieße öffentlich).
import getpass, importlib.util, json, os, sys, time, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
SICHERUNG = os.environ.get("RESPONDA_SICHERUNG", os.path.expanduser("~"))
TOKEN = ""
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]
KANN = []  # was der Hook von Paket 2 meldet (GET /api/responda/einsatzdoku/stand, „kann“)
# Regeln dieser Sammlungen setzen Paket 2 voraus (Besatzung, Entwürfe): nur, wenn der Hook es meldet
PAKET2 = {"einsatz_anwesenheit": "gruppenfuehrer", "fahrten": "entwuerfe"}

# ── Regeln (wörtlich in docs/pocketbase-regeln.md, „Einsatzdokumentation: API-Regeln“) ─────────────────

AKTIV = '@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now) && @request.auth.role != "teilnehmer"'
ORG = 'organization_id = @request.auth.organization_id'
NEU_ORG = '@request.body.organization_id = @request.auth.organization_id'
BLEIBT = '(@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)'
ZUGANG = '(@request.auth.permissions.dashboard = true || @request.auth.supervisor = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))'
# Führung = wer Einsätze verwaltet: Supervisor, Leitung, Recht einsaetze (auch befristet)
FUEHRUNG_TEIL = '@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.einsaetze = true || (@request.auth.temp_permissions.einsaetze.until ~ " " && @request.auth.temp_permissions.einsaetze.until > @now)'
FUEHRUNG = f'({FUEHRUNG_TEIL})'
# Fahrzeuge verwalten: Recht fahrzeuge_verwalten (auch befristet), Leitung, Supervisor
VERWALTEN_TEIL = '@request.auth.permissions.fahrzeuge_verwalten = true || @request.auth.role = "admin" || @request.auth.supervisor = true || (@request.auth.temp_permissions.fahrzeuge_verwalten.until ~ " " && @request.auth.temp_permissions.fahrzeuge_verwalten.until > @now)'
VERWALTEN = f'({VERWALTEN_TEIL})'
ZUGANG_DAUERHAFT = '(@request.auth.permissions.dashboard = true || (@request.auth.temp_permissions.dashboard.until ~ " " && @request.auth.temp_permissions.dashboard.until > @now))'
EINSATZ_BLEIBT = '(@request.body.einsatz_id:isset = false || @request.body.einsatz_id = einsatz_id)'
PERSON_BLEIBT = '(@request.body.user_id:isset = false || @request.body.user_id = user_id)'

LESEN_FUEHRUNG = f"{AKTIV} && {ORG} && {FUEHRUNG}"
LESEN_ZUGANG = f"{AKTIV} && {ORG} && {ZUGANG}"
ANLEGEN_ZUGANG = f"{AKTIV} && {NEU_ORG} && {ZUGANG}"

ZIEL = {
    # Einstellungen der Organisation (Modus, Standorte, FE2-Schlüssel als Hash): nur über die Routen des Hooks
    "einsatz_einstellungen": {
        "listRule": None,
        "viewRule": None,
        "createRule": None,
        "updateRule": None,
        "deleteRule": None,
    },
    # Adresse, Lage, Maßnahmen: nur wer Einsätze verwaltet; der Einsatz eines Berichts bleibt
    "einsatz_berichte": {
        "listRule": LESEN_FUEHRUNG,
        "viewRule": LESEN_FUEHRUNG,
        "createRule": f"{AKTIV} && {NEU_ORG} && {FUEHRUNG}",
        "updateRule": f"{AKTIV} && {ORG} && {BLEIBT} && {EINSATZ_BLEIBT} && {FUEHRUNG}",
        "deleteRule": None,
    },
    "fahrzeuge": {
        "listRule": LESEN_ZUGANG,
        "viewRule": LESEN_ZUGANG,
        "createRule": f"{AKTIV} && {NEU_ORG} && {VERWALTEN}",
        "updateRule": f"{AKTIV} && {ORG} && {BLEIBT} && {VERWALTEN}",
        "deleteRule": None,
    },
    # Eigene, selbst eingetragene (Besatzung durch den Führer) oder Führung; selbst nur für sich und offen, die Besatzung
    # prüft der Hook (body.besatzung, Paket 2); geprüfte bleiben
    "einsatz_anwesenheit": {
        "listRule": f'{AKTIV} && {ORG} && (user_id = @request.auth.id || (quelle = "gruppenfuehrer" && eingetragen_von = @request.auth.id) || {FUEHRUNG_TEIL})',
        "viewRule": f'{AKTIV} && {ORG} && (user_id = @request.auth.id || (quelle = "gruppenfuehrer" && eingetragen_von = @request.auth.id) || {FUEHRUNG_TEIL})',
        "createRule": f'{AKTIV} && {NEU_ORG} && {ZUGANG} && ((@request.body.user_id = @request.auth.id && (@request.body.status:isset = false || @request.body.status = "offen")) || @request.body.besatzung = true || {FUEHRUNG_TEIL})',
        "updateRule": f'{AKTIV} && {ORG} && {BLEIBT} && {EINSATZ_BLEIBT} && {PERSON_BLEIBT} && ((user_id = @request.auth.id && status = "offen" && {ZUGANG_DAUERHAFT} && (@request.body.status:isset = false || @request.body.status = "offen")) || {FUEHRUNG_TEIL})',
        "deleteRule": f'{AKTIV} && {ORG} && status = "offen" && (user_id = @request.auth.id || {FUEHRUNG_TEIL})',
    },
    # Fahrtenbuch: alle mit Zugang; Zählerstand nur mit Fahrzeuge verwalten; nie löschen, außer einen automatischen
    # Entwurf herausnehmen (wer darf, prüft der Hook; Paket 2)
    "fahrten": {
        "listRule": LESEN_ZUGANG,
        "viewRule": LESEN_ZUGANG,
        "createRule": f'{ANLEGEN_ZUGANG} && (@request.body.art != "zaehlerstand" || {VERWALTEN_TEIL})',
        "updateRule": f'{AKTIV} && {ORG} && {BLEIBT} && {ZUGANG} && (eingetragen_von = @request.auth.id || fahrer_id = @request.auth.id || (automatisch = true && entwurf = true) || {VERWALTEN_TEIL}) && (@request.body.art:isset = false || @request.body.art != "zaehlerstand" || {VERWALTEN_TEIL})',
        "deleteRule": f'{AKTIV} && {ORG} && {ZUGANG} && automatisch = true && entwurf = true && bestaetigt_am = ""',
    },
    # Melden mit Zugang (immer offen), bearbeiten mit Fahrzeuge verwalten; nie löschen
    "fahrzeug_maengel": {
        "listRule": LESEN_ZUGANG,
        "viewRule": LESEN_ZUGANG,
        "createRule": f'{ANLEGEN_ZUGANG} && (@request.body.status:isset = false || @request.body.status = "offen")',
        "updateRule": f"{AKTIV} && {ORG} && {BLEIBT} && {VERWALTEN}",
        "deleteRule": None,
    },
}

# einsaetze: nur wer Einsätze verwaltet; Einsatzkräfte lesen über GET /api/responda/einsatzdoku/einsaetze.
# deleteRule bleibt (scripts/einsaetze-einrichten.py, wortgleich mit List/View).
EINSAETZE_ZIEL = {
    "listRule": LESEN_FUEHRUNG,
    "viewRule": LESEN_FUEHRUNG,
    "createRule": f"{AKTIV} && {NEU_ORG} && {FUEHRUNG}",
    "updateRule": f"{AKTIV} && {ORG} && {BLEIBT} && {FUEHRUNG}",
}
EINSAETZE_LOESCHEN = LESEN_FUEHRUNG
# einsatz_personen (nach JA): die eigene Zeile oder die Führung (Owner 05.12.2026: keine fremden Einträge)
PERSONEN_ZIEL = {
    "listRule": f"{AKTIV} && einsatz_id.organization_id = @request.auth.organization_id && (user_id = @request.auth.id || {FUEHRUNG_TEIL})",
    "viewRule": f"{AKTIV} && einsatz_id.organization_id = @request.auth.organization_id && (user_id = @request.auth.id || {FUEHRUNG_TEIL})",
}

# Teile, die der Hook melden muss, damit die Regeln einer Sammlung gesetzt werden
TEIL = {"einsatz_berichte": "bericht", "fahrzeuge": "fahrzeuge", "einsatz_anwesenheit": "anwesenheit", "fahrten": "fahrten",
        "fahrzeug_maengel": "maengel", "einsatz_einstellungen": "einstellungen"}

# ── Felder (Datenmodell: src/lib/einsatzdoku/typen.ts; Auswahl gleich gehalten von einsatzdokuSkript.test.ts) ──

FUNKTIONEN = ["verbandsfuehrer", "zugfuehrer", "gruppenfuehrer", "staffelfuehrer", "fahrzeugfuehrer", "teamfuehrer", "truppfuehrer",
              "truppmann", "maschinist", "melder", "notfallsanitaeter", "rettungssanitaeter", "rettungsassistent", "sanitaeter", "fahrer",
              "sonstiges"]
OHNE_FAHRZEUG = ["geraetehaus", "nachgerueckt", "einsatzleitung", "sonstiges"]
ANWESENHEIT_STATUS = ["offen", "bestaetigt", "korrigiert", "abgelehnt"]
QUELLEN = ["selbst", "fuehrung", "protokoll", "gruppenfuehrer"]
HERKUNFT = ["hand", "alarmtext", "doku", "alamos", "fe2", "probe"]
MODI = ["selbst", "gruppenfuehrer"]
FAHRT_ARTEN = ["einsatz", "uebung", "werkstatt", "bewegung", "dienst", "sonstiges", "zaehlerstand"]
FAHRZEUG_ARTEN = ["kdow", "elw", "mtw", "hlf", "lf", "tsf", "tlf", "dlk", "rw", "gw", "wlf", "rtw", "ktw", "nef", "anhaenger", "boot",
                  "sonstiges"]
MANGEL_SCHWERE = ["gering", "eingeschraenkt", "nicht_einsatzbereit"]
MANGEL_STATUS = ["offen", "in_arbeit", "behoben", "kein_mangel"]


def text(n, pflicht=False, max_=0): return {"name": n, "type": "text", "required": pflicht, "max": max_}
def auswahl(n, werte, pflicht=False): return {"name": n, "type": "select", "required": pflicht, "maxSelect": 1, "values": werte}
def ganz(n, max_): return {"name": n, "type": "number", "required": False, "onlyInt": True, "min": 0, "max": max_}
def zahl_(n, min_, max_): return {"name": n, "type": "number", "required": False, "onlyInt": False, "min": min_, "max": max_}
def haken(n): return {"name": n, "type": "bool", "required": False}
def datum(n, pflicht=False): return {"name": n, "type": "date", "required": pflicht}
def jsonfeld(n): return {"name": n, "type": "json", "required": False, "maxSize": 100000}
ZEITEN = [{"name": "created", "type": "autodate", "onCreate": True, "onUpdate": False},
          {"name": "updated", "type": "autodate", "onCreate": True, "onUpdate": True}]

FELDER = {
    "einsatz_einstellungen": [
        text("organization_id", True, 15), auswahl("modus", MODI), haken("geofence_an"), jsonfeld("standorte"), text("fe2_hash", False, 64),
        haken("fe2_an"), datum("fe2_erzeugt_am"), datum("fe2_letzte_am"), text("fe2_letzte_ergebnis", False, 60),
    ] + ZEITEN,
    "einsatz_berichte": [
        text("organization_id", True, 15), text("einsatz_id", True, 15),
        text("strasse", False, 120), text("hausnummer", False, 15), text("plz", False, 10), text("ort", False, 80),
        text("ortsteil", False, 80), text("objekt", False, 120), text("ort_zusatz", False, 200), text("adresse_alt", False, 500),
        zahl_("breite", -90, 90), zahl_("laenge", -180, 180),
        datum("ausgerueckt_am"), datum("eingetroffen_am"), datum("einsatzbereit_am"),
        text("lage", False, 4000), text("massnahmen", False, 4000),
        text("bearbeitet_von", False, 15), text("bearbeitet_von_name", False, 200),
    ] + ZEITEN,
    "fahrzeuge": [
        text("organization_id", True, 15), text("name", True, 40), text("funkrufname", False, 60), text("kennzeichen", False, 15),
        auswahl("art", FAHRZEUG_ARTEN, True), text("standort", False, 120), haken("ohne_km"), haken("pumpe"),
        text("lager_ort_id", False, 15), text("lager_ort_name", False, 120), ganz("reihenfolge", 999), text("bemerkung", False, 300),
        datum("archiviert"),
    ] + ZEITEN,
    "einsatz_anwesenheit": [
        text("organization_id", True, 15), text("einsatz_id", True, 15), text("einsatz_nummer", False, 60),
        text("einsatz_stichwort", False, 60), datum("einsatz_beginn"), text("user_id", True, 15), text("user_name", False, 200),
        auswahl("funktion", FUNKTIONEN, True), haken("atemschutz"), ganz("atemschutz_minuten", 600),
        text("fahrzeug_id", False, 15), text("fahrzeug_name", False, 40), auswahl("ohne_fahrzeug", OHNE_FAHRZEUG),
        datum("von", True), datum("bis", True), auswahl("status", ANWESENHEIT_STATUS, True), jsonfeld("angabe"), jsonfeld("verlauf"),
        auswahl("quelle", QUELLEN), text("eingetragen_von", False, 15), text("eingetragen_von_name", False, 200),
        text("geprueft_von", False, 15), text("geprueft_von_name", False, 200), datum("geprueft_am"), haken("selbst_bestaetigt"),
        text("bemerkung", False, 300), text("pruef_grund", False, 300), haken("einsatz_probe"), haken("geo_im_bereich"), text("geo_standort", False, 60),
    ] + ZEITEN,
    "fahrten": [
        text("organization_id", True, 15), text("fahrzeug_id", True, 15), text("fahrzeug_name", False, 40),
        auswahl("art", FAHRT_ARTEN, True), text("einsatz_id", False, 15), text("einsatz_nummer", False, 60), text("zweck", False, 120),
        text("fahrer_id", False, 15), text("fahrer_name", False, 200), datum("beginn", True), datum("ende"),
        ganz("km_beginn", 9999999), ganz("km_ende", 9999999), ganz("pumpe_minuten", 1440),
        zahl_("getankt_liter", 0, 1000), zahl_("adblue_liter", 0, 200), text("km_hinweis", False, 200), haken("km_pruefen"),
        text("bemerkung", False, 500), text("korrektur_von", False, 15), text("korrektur_grund", False, 200), haken("nichtig"),
        text("eingetragen_von", False, 15), text("eingetragen_von_name", False, 200), datum("abgeschlossen_am"),
        datum("bestaetigt_am"), text("bestaetigt_von", False, 15), text("bestaetigt_von_name", False, 200),
        haken("automatisch"), haken("entwurf"), haken("einsatz_probe"),
    ] + ZEITEN,
    "fahrzeug_maengel": [
        text("organization_id", True, 15), text("fahrzeug_id", True, 15), text("fahrzeug_name", False, 40), text("fahrt_id", False, 15),
        text("beschreibung", True, 1000), auswahl("schwere", MANGEL_SCHWERE, True), auswahl("status", MANGEL_STATUS, True),
        text("gemeldet_von", False, 15), text("gemeldet_von_name", False, 200), text("bearbeitet_von", False, 15),
        text("bearbeitet_von_name", False, 200), datum("erledigt_am"), text("notiz", False, 1000), jsonfeld("verlauf"),
    ] + ZEITEN,
}
EINSAETZE_FELDER = [datum("alarm_am"), datum("ende_am"), auswahl("herkunft", HERKUNFT), jsonfeld("einsatz_fahrzeuge"), jsonfeld("fahrt_merker")]

INDIZES = {
    "einsatz_einstellungen": [
        ("idx_ed_einst_org", "CREATE UNIQUE INDEX `idx_ed_einst_org` ON `einsatz_einstellungen` (`organization_id`)"),
        ("idx_ed_einst_fe2", "CREATE INDEX `idx_ed_einst_fe2` ON `einsatz_einstellungen` (`fe2_hash`)"),
    ],
    "einsatz_berichte": [
        ("idx_einsatz_berichte_einsatz", "CREATE UNIQUE INDEX `idx_einsatz_berichte_einsatz` ON `einsatz_berichte` (`einsatz_id`)"),
        ("idx_einsatz_berichte_org", "CREATE INDEX `idx_einsatz_berichte_org` ON `einsatz_berichte` (`organization_id`)"),
    ],
    "fahrzeuge": [
        ("idx_fahrzeuge_org", "CREATE INDEX `idx_fahrzeuge_org` ON `fahrzeuge` (`organization_id`)"),
    ],
    "einsatz_anwesenheit": [
        ("idx_ed_anw_org_von", "CREATE INDEX `idx_ed_anw_org_von` ON `einsatz_anwesenheit` (`organization_id`, `von`)"),
        ("idx_ed_anw_einsatz", "CREATE INDEX `idx_ed_anw_einsatz` ON `einsatz_anwesenheit` (`einsatz_id`)"),
        ("idx_ed_anw_person", "CREATE INDEX `idx_ed_anw_person` ON `einsatz_anwesenheit` (`organization_id`, `user_id`, `von`)"),
    ],
    "fahrten": [
        ("idx_fahrten_fz_beginn", "CREATE INDEX `idx_fahrten_fz_beginn` ON `fahrten` (`organization_id`, `fahrzeug_id`, `beginn`)"),
        ("idx_fahrten_einsatz", "CREATE INDEX `idx_fahrten_einsatz` ON `fahrten` (`einsatz_id`)"),
        ("idx_fahrten_korrektur", "CREATE INDEX `idx_fahrten_korrektur` ON `fahrten` (`korrektur_von`)"),
    ],
    "fahrzeug_maengel": [
        ("idx_fz_maengel_status", "CREATE INDEX `idx_fz_maengel_status` ON `fahrzeug_maengel` (`organization_id`, `status`)"),
        ("idx_fz_maengel_fahrzeug", "CREATE INDEX `idx_fz_maengel_fahrzeug` ON `fahrzeug_maengel` (`fahrzeug_id`)"),
    ],
}


def users_regeln():
    """Fassungen der users-Regeln aus scripts/hygiene-einrichten.py (eine Quelle für beide Skripte)."""
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("hygiene_einrichten", os.path.join(os.path.dirname(os.path.abspath(__file__)), "hygiene-einrichten.py"))
    h = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(h)
    return h


# ── Verbindung ────────────────────────────────────────────────────────────────────────────────────

def anfrage(methode, pfad, body=None, mit_token=True):
    daten = json.dumps(body).encode() if body is not None else None
    kopf = {"Content-Type": "application/json"}
    if TOKEN and mit_token: kopf["Authorization"] = TOKEN
    q = urllib.request.Request(API + pfad, data=daten, method=methode, headers=kopf)
    try:
        with urllib.request.urlopen(q, timeout=120) as r:
            t = r.read()
            return r.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        t = e.read()
        try: return e.code, json.loads(t)
        except Exception: return e.code, {"message": t[:300].decode("utf-8", "replace")}


def ok(t): print("  ok       " + t)
def neu(t): print("  GEÄNDERT " + t)
def warn(t): print("  ACHTUNG  " + t)
def zeige(t): print("           " + t)


def sammlung(name):
    s, d = anfrage("GET", "/api/collections/" + name)
    return d if s == 200 else None


def zahl(name, filt):
    s, d = anfrage("GET", "/api/collections/" + name + "/records?perPage=1&skipTotal=0&fields=id&filter=" + urllib.parse.quote(filt))
    return d.get("totalItems") if s == 200 else None


def anmelden():
    global TOKEN
    mail = input("Superuser-E-Mail: ").strip()
    pw = getpass.getpass("Passwort: ")
    s, d = anfrage("POST", "/api/collections/_superusers/auth-with-password", {"identity": mail, "password": pw})
    if s != 200 or not d.get("token"):
        print("Anmeldung fehlgeschlagen (" + str(s) + "), nichts geändert."); sys.exit(1)
    TOKEN = d["token"]


def wie(regel):
    if regel is None: return "gesperrt (null)"
    if regel == "": return "ÖFFENTLICH (leer)"
    return "eine andere Regel"


def regeln_zeigen(name, c, schluessel, ziel):
    """Heutige Regeln im Wortlaut, dazu wie sie stehen und ob sie dem Ziel entsprechen (zeigt nie Daten)."""
    for k in schluessel:
        jetzt = c.get(k)
        stand = "wie Ziel" if ziel and k in ziel and jetzt == ziel[k] else wie(jetzt)
        zeige(name + "." + k + " (" + stand + "): " + json.dumps(jetzt, ensure_ascii=False))
        if jetzt == "": warn(name + "." + k + " ist ÖFFENTLICH (leer)")


def hook_pruefen():
    """Läuft der Hook? Gibt die gemeldeten Teile zurück (leer: kein Hook, dann ändert das Skript nichts)."""
    s, d = anfrage("GET", "/api/responda/einsatzdoku/einsaetze", mit_token=False)
    route = s == 401 and isinstance(d, dict) and d.get("grund") == "nicht_angemeldet"
    s2, d2 = anfrage("GET", "/api/responda/einsatzdoku/stand")
    fassung = d2.get("fassung") if s2 == 200 and isinstance(d2, dict) else None
    teile = d2.get("teile") if s2 == 200 and isinstance(d2, dict) and isinstance(d2.get("teile"), list) else []
    KANN[:] = d2.get("kann") if s2 == 200 and isinstance(d2, dict) and isinstance(d2.get("kann"), list) else []
    if route and isinstance(fassung, int) and not isinstance(fassung, bool) and fassung >= 1:
        ok("läuft (Route einsaetze ohne Anmeldung 401, Route stand: Fassung " + str(fassung) + ", Teile " + ", ".join(teile) + ")")
        if not KANN: warn("Der Hook kennt Paket 2 noch nicht (Gruppenführer, Standortprüfung, Entwürfe, FE2, Probealarm). Die neuen Regeln von "
                          "einsatz_anwesenheit und fahrten setzt das Skript erst mit dem neuen Hook.")
        return teile
    warn(f"antwortet {s}/{s2} (404 heißt: Hook nicht geladen). Erst kopieren: cp pb_hooks/einsatzdoku.pb.js "
         "pb_hooks/einsatzdoku-server.js pb_hooks/einsatzdoku-regeln.js pb_hooks/einsaetze.pb.js pb_hooks/einsatz-regeln.js "
         "pb_hooks/alamos.pb.js pb_hooks/alamos-regeln.js pb_hooks/formular-regeln.js pb_hooks/push-regeln.js /opt/pb_hooks/ "
         "und PocketBase neu starten (docs/pocketbase-regeln.md, „Einsatzdokumentation: API-Regeln“). Ohne Hook ändert "
         "dieses Skript nichts.")
    return []


def einrichten(name, felder, indizes, anwenden):
    """Sammlung anlegen (gesperrt) oder fehlende Felder und Indizes ergänzen; ohne anwenden nur zeigen."""
    c = sammlung(name)
    if not c:
        if not anwenden:
            ok(name + ": fehlt, würde angelegt (alle Regeln gesperrt, bis sie gesetzt sind)")
            return None
        s, d = anfrage("POST", "/api/collections", {
            "name": name, "type": "base", "fields": felder, "indexes": [sql for _, sql in indizes], **{k: None for k in REGELN}})
        if s == 200: neu(name + " angelegt (alle Regeln gesperrt, bis sie gesetzt sind)")
        else: warn(name + " nicht angelegt: " + json.dumps(d, ensure_ascii=False)[:400])
        return sammlung(name)
    da = {f["name"]: f for f in c["fields"]}
    fehlt = [f for f in felder if f["name"] not in da]
    # Paket 2: Auswahl ergänzen (nur dazu, nie weg) und Pflicht aufheben, wo das Ziel kein Pflichtfeld mehr ist (fahrer_id)
    erweitern, lockern = [], []
    for f in felder:
        x = da.get(f["name"])
        if x and x.get("type") != f["type"]:
            warn(name + "." + f["name"] + " ist " + str(x.get("type")) + " statt " + f["type"] + ". Bitte von Hand ansehen.")
        elif x and f["type"] == "select" and sorted(x.get("values") or []) != sorted(f["values"]):
            if set(x.get("values") or []) < set(f["values"]): erweitern.append(f)
            else: warn(name + "." + f["name"] + ": andere Auswahl (" + ", ".join(x.get("values") or []) + "). Bitte von Hand ansehen.")
        if x and x.get("type") == f["type"] and x.get("required") and not f.get("required"): lockern.append(f)
    vorhanden = list(c.get("indexes") or [])
    neue_indizes = [sql for n, sql in indizes if not any(n in i for i in vorhanden)]
    if not fehlt and not neue_indizes and not erweitern and not lockern:
        ok(name + ": alle Felder" + (" und Indizes" if indizes else "") + " da"); return c
    was = ", ".join(([("Felder " + ", ".join(f["name"] for f in fehlt))] if fehlt else []) + ([str(len(neue_indizes)) + " Index/Indizes"] if neue_indizes else [])
                    + ["Auswahl " + f["name"] + " + " + ", ".join(v for v in f["values"] if v not in (da[f["name"]].get("values") or [])) for f in erweitern]
                    + [f["name"] + " nicht mehr Pflicht" for f in lockern])
    if not anwenden:
        ok(name + ": würde ergänzt: " + was); return c
    body = {}
    if erweitern or lockern:
        namen_e = {f["name"]: f for f in erweitern}
        namen_l = {f["name"] for f in lockern}
        neu_felder = []
        for x in c["fields"]:
            x = dict(x)
            if x["name"] in namen_e: x["values"] = list(x.get("values") or []) + [v for v in namen_e[x["name"]]["values"] if v not in (x.get("values") or [])]
            if x["name"] in namen_l: x["required"] = False
            neu_felder.append(x)
        c = dict(c, fields=neu_felder)
        body["fields"] = neu_felder
    if fehlt: body["fields"] = c["fields"] + fehlt
    if neue_indizes: body["indexes"] = vorhanden + neue_indizes
    s, d = anfrage("PATCH", "/api/collections/" + name, body)
    if s == 200: neu(name + ": " + was + " angelegt")
    else: warn(name + ": nicht ergänzt: " + json.dumps(d, ensure_ascii=False)[:400])
    return sammlung(name)


# ── Zurück ────────────────────────────────────────────────────────────────────────────────────────

def zurueck(datei, mit_users=False):
    """Regeln aus der Sicherung zurück, aber nur, wo seitdem niemand etwas anderes gesetzt hat. users nur auf
    ausdrücklichen Wunsch (die frühere Fassung ohne Fahrzeuge verwalten ließe Ausbildungs-Verwalter dieses Recht geben)."""
    anmelden()
    try: alt = json.load(open(datei))
    except Exception as e: print("Sicherung nicht lesbar: " + str(e)); sys.exit(1)
    for name, regeln in alt.items():
        jetzt = sammlung(name)
        if jetzt is None:
            warn(name + ": nicht lesbar, nicht angefasst."); continue
        if name == "users":
            if not mit_users:
                ok("users: nicht angefasst. Die neue Fassung bleibt; sie schadet ohne Einsatzdokumentation nicht. "
                   "Nur mit „… zurueck " + datei + " users“ auch users zurück.")
                continue
            h = users_regeln()
            neue = {k: {t for _, t in h.USERS[k][1]} for k in h.USERS}
            if any(jetzt.get(k) not in neue.get(k, set()) for k in regeln):
                warn("users: Die Regeln sind seit dem Setzen geändert worden, nicht angefasst."); continue
        else:
            ziel = ZIEL.get(name) or (EINSAETZE_ZIEL if name == "einsaetze" else PERSONEN_ZIEL if name == "einsatz_personen" else None)
            if ziel is None:
                warn(name + ": nicht von diesem Skript, nicht angefasst."); continue
            geaendert = [k for k in regeln if jetzt.get(k) != ziel.get(k) and jetzt.get(k) != regeln[k]]
            if geaendert:
                warn(name + ": Die Regeln sind seit dem Setzen geändert worden (" + ", ".join(geaendert) + "), nicht angefasst."); continue
            if all(jetzt.get(k) == regeln[k] for k in regeln):
                ok(name + ": steht schon so"); continue
        s, d = anfrage("PATCH", "/api/collections/" + name, regeln)
        (neu if s == 200 else warn)(name + (": alte Regeln zurück" if s == 200 else ": " + json.dumps(d, ensure_ascii=False)[:300]))


# ── Adressen umziehen ─────────────────────────────────────────────────────────────────────────────

def adressen_umziehen():
    """einsaetze.adresse → einsatz_berichte.adresse_alt (höchstens 500 Zeichen; das Backup behält alles), dann leeren.
    Vorher ein PocketBase-Backup und die Eingabe UMZIEHEN. Zeigt nur Zahlen."""
    anmelden()
    print("1. Stand")
    if not sammlung("einsatz_berichte"):
        warn("einsatz_berichte gibt es noch nicht. Erst: python3 scripts/einsatzdoku-einrichten.py anwenden"); sys.exit(1)
    if not hook_pruefen(): sys.exit(1)
    c = sammlung("einsaetze")
    if not c or "adresse" not in {f["name"] for f in c["fields"]}:
        ok("einsaetze ohne Feld adresse, nichts umzuziehen"); return
    if any(f["name"] == "adresse" and f.get("required") for f in c["fields"]):
        warn("einsaetze.adresse ist noch Pflicht. Erst: python3 scripts/einsatzdoku-einrichten.py anwenden"); sys.exit(1)
    filt = 'adresse != ""'
    n = zahl("einsaetze", filt)
    ok(str(n) + " Einsätze mit Adresse am Einsatz")
    if not n: print("Fertig."); return
    print("\n2. Sicherung")
    print("           Die Adressen stehen danach nur noch im Einsatzbericht (lesen nur, wer Einsätze verwaltet).")
    if input("           Zum Umziehen UMZIEHEN eintippen: ").strip() != "UMZIEHEN":
        print("           Nicht umgezogen."); return
    name = "vor-adressen-umzug-" + time.strftime("%Y%m%d-%H%M%S") + ".zip"
    s, d = anfrage("POST", "/api/backups", {"name": name})
    if s not in (200, 204):
        warn("Sicherung nicht angelegt (" + str(s) + "), nichts geändert: " + json.dumps(d, ensure_ascii=False)[:300]); sys.exit(1)
    da = False
    for _ in range(120):
        s, liste = anfrage("GET", "/api/backups")
        if s == 200 and any(b.get("key") == name for b in (liste or [])): da = True; break
        time.sleep(2)
    if not da:
        warn("Sicherung " + name + " nicht gefunden, nichts geändert."); sys.exit(1)
    neu("Sicherung " + name + " (PocketBase-Admin → Settings → Backups)")

    print("\n3. Umziehen")
    zaehler = {"neu": 0, "ergaenzt": 0, "schon": 0, "platzhalter": 0, "ohne_org": 0, "fehler": 0}
    gesehen = set()
    while True:
        s, d = anfrage("GET", "/api/collections/einsaetze/records?perPage=200&skipTotal=1&fields=id,organization_id,adresse&filter="
                       + urllib.parse.quote(filt))
        if s != 200: warn("einsaetze nicht lesbar (" + str(s) + ")"); break
        offen = [x for x in (d.get("items") or []) if x["id"] not in gesehen]
        if not offen: break
        for x in offen:
            gesehen.add(x["id"])
            adresse = str(x.get("adresse") or "").strip()
            org = str(x.get("organization_id") or "")
            if adresse and adresse != "–":
                if not org: zaehler["ohne_org"] += 1; continue
                s, b = anfrage("GET", "/api/collections/einsatz_berichte/records?perPage=1&fields=id,adresse_alt&filter="
                               + urllib.parse.quote('einsatz_id = "' + x["id"] + '"'))
                if s != 200: zaehler["fehler"] += 1; continue
                items = b.get("items") or []
                kurz = adresse[:500]
                if not items:
                    s, _ = anfrage("POST", "/api/collections/einsatz_berichte/records", {"organization_id": org, "einsatz_id": x["id"], "adresse_alt": kurz})
                    if s != 200: zaehler["fehler"] += 1; continue
                    zaehler["neu"] += 1
                else:
                    bisher = str(items[0].get("adresse_alt") or "").strip()
                    if bisher == kurz.strip() or kurz.strip() in bisher.split("\n"):
                        zaehler["schon"] += 1
                    else:
                        # Steht schon eine andere frühere Adresse im Bericht: beide, die bisherige zuerst
                        s, _ = anfrage("PATCH", "/api/collections/einsatz_berichte/records/" + items[0]["id"],
                                       {"adresse_alt": ((bisher + "\n" + kurz) if bisher else kurz)[:500]})
                        if s != 200: zaehler["fehler"] += 1; continue
                        zaehler["ergaenzt"] += 1
            else:
                zaehler["platzhalter"] += 1
            s, _ = anfrage("PATCH", "/api/collections/einsaetze/records/" + x["id"], {"adresse": ""})
            if s != 200: zaehler["fehler"] += 1
    neu(f"{zaehler['neu']} Berichte angelegt, {zaehler['ergaenzt']} ergänzt, {zaehler['schon']} standen schon so, "
        f"{zaehler['platzhalter']} Platzhalter „–“ geleert")
    if zaehler["ohne_org"]: warn(str(zaehler["ohne_org"]) + " Einsätze ohne Organisation: nicht umgezogen, Adresse bleibt")
    if zaehler["fehler"]: warn(str(zaehler["fehler"]) + " nicht umgezogen (Fehler), Adresse bleibt am Einsatz")
    rest = zahl("einsaetze", filt)
    ok("jetzt noch " + str(rest) + " Einsätze mit Adresse am Einsatz")
    print("Fertig. Zurück nur über das Backup " + name + ".")


# ── Hauptteil ─────────────────────────────────────────────────────────────────────────────────────

def main():
    if len(sys.argv) > 2 and sys.argv[1] == "zurueck":
        zurueck(sys.argv[2], mit_users=len(sys.argv) > 3 and sys.argv[3] == "users"); return
    if len(sys.argv) == 2 and sys.argv[1] == "adressen-umziehen":
        adressen_umziehen(); return
    anwenden = len(sys.argv) == 2 and sys.argv[1] == "anwenden"
    if len(sys.argv) > 1 and not anwenden:
        print("Aufruf: einsatzdoku-einrichten.py [anwenden | zurueck <sicherung.json> [users] | adressen-umziehen]"); sys.exit(2)
    anmelden()
    print("Modus: " + ("ANWENDEN" if anwenden else "anzeigen (liest nur, ändert nichts; zum Einrichten: … anwenden)"))

    print("\n1. Hook pb_hooks/einsatzdoku.pb.js")
    teile = hook_pruefen()
    if anwenden and not teile:
        print("\nNichts geändert."); sys.exit(1)

    print("\n2. users: Felder, auf die sich die Regeln beziehen")
    u = sammlung("users")
    if not u: warn("users nicht lesbar. Nichts geändert."); sys.exit(1)
    unamen = {f["name"] for f in u["fields"]}
    fehlt = [f for f in ("organization_id", "role", "supervisor", "permissions", "temp_permissions", "disabled", "expires_at", "name") if f not in unamen]
    if fehlt: warn("users ohne " + ", ".join(fehlt) + ": Regeln greifen dann still nicht (docs/pocketbase-regeln.md, MPG „Felder prüfen“).")
    else: ok("organization_id, role, supervisor, permissions, temp_permissions, disabled, expires_at, name da")

    print("\n3. Bestand: einsaetze und einsatz_personen (heutige Regeln)")
    c_ein = sammlung("einsaetze")
    if not c_ein:
        warn("einsaetze gibt es nicht. Nichts geändert."); sys.exit(1)
    regeln_zeigen("einsaetze", c_ein, REGELN, dict(EINSAETZE_ZIEL, deleteRule=EINSAETZE_LOESCHEN))
    enamen = {f["name"] for f in c_ein["fields"]}
    ok("einsaetze: " + str(zahl("einsaetze", 'id != ""')) + " Einsätze, davon "
       + (str(zahl("einsaetze", 'adresse != "" && adresse != "–"')) + " mit Adresse am Einsatz" if "adresse" in enamen else "ohne Feld adresse")
       + (", " + str(zahl("einsaetze", 'alamos_id != ""')) + " mit Alamos-Nummer" if "alamos_id" in enamen else ""))
    pflicht = [f["name"] for f in c_ein["fields"] if f["name"] in ("adresse", "keyword", "unit") and f.get("required")]
    if pflicht: warn("einsaetze: " + ", ".join(pflicht) + " ist Pflicht (" + ("wird aufgehoben" if anwenden else "würde aufgehoben") + ")")
    c_pers = sammlung("einsatz_personen")
    if c_pers:
        regeln_zeigen("einsatz_personen", c_pers, REGELN, PERSONEN_ZIEL)
        ok("einsatz_personen: " + str(zahl("einsatz_personen", 'id != ""')) + " Einträge")
    else:
        ok("einsatz_personen gibt es nicht (Vorschläge „laut Protokoll dabei“ entfallen)")

    print("\n4. Sammlungen und Felder")
    sammlungen = {}
    for name in ZIEL:
        c = einrichten(name, FELDER[name], INDIZES[name], anwenden)
        if c: sammlungen[name] = c
    c_ein = einrichten("einsaetze", EINSAETZE_FELDER, [], anwenden) or c_ein
    if pflicht and anwenden:
        felder = c_ein["fields"]
        for f in felder:
            if f["name"] in pflicht: f["required"] = False
        s, d = anfrage("PATCH", "/api/collections/einsaetze", {"fields": felder})
        if s == 200: neu("einsaetze: " + ", ".join(pflicht) + " nicht mehr Pflicht")
        else: warn("einsaetze: Pflicht nicht aufgehoben: " + json.dumps(d, ensure_ascii=False)[:300])
        c_ein = sammlung("einsaetze")
    for name in sammlungen:
        ok(name + ": " + str(zahl(name, 'id != ""')) + " Datensätze")

    aenderungen = []  # (Sammlung, Regeln, Text)

    print("\n5. Regeln der Einsatzdokumentation")
    for name, regeln in ZIEL.items():
        c = sammlungen.get(name)
        if not c:
            ok(name + ": Regeln nach dem Anlegen (… anwenden)"); continue
        if TEIL[name] not in teile:
            warn(name + ": der Hook meldet den Teil „" + TEIL[name] + "“ nicht, Regeln bleiben gesperrt"); continue
        if name in PAKET2 and PAKET2[name] not in KANN:
            warn(name + ": Regeln für Paket 2 erst mit dem neuen Hook (meldet „" + PAKET2[name] + "“ nicht), nicht angefasst"); continue
        alt = {k: c.get(k) for k in REGELN}
        if alt == regeln: ok(name + ": schon so"); continue
        anders = [k for k in REGELN if alt[k] != regeln[k]]
        for k in anders:
            if alt[k] == "": warn(name + "." + k + " ist ÖFFENTLICH (leer)")
        ok(name + ": zu setzen: " + ", ".join(k + " (bisher " + wie(alt[k]) + ")" for k in anders))
        aenderungen.append((name, regeln, name + ": Regeln gesetzt (" + ", ".join(anders) + ")"))

    print("\n6. einsaetze: lesen, anlegen, ändern nur, wer Einsätze verwaltet (Einsatzkräfte über die Route)")
    alt = {k: c_ein.get(k) for k in EINSAETZE_ZIEL}
    anders = [k for k in EINSAETZE_ZIEL if alt[k] != EINSAETZE_ZIEL[k]]
    if not anders:
        ok("einsaetze: schon so")
    else:
        ok("einsaetze: zu setzen: " + ", ".join(k + " (bisher " + wie(alt[k]) + ")" for k in anders))
        for k in anders: zeige("einsaetze." + k + " neu: " + json.dumps(EINSAETZE_ZIEL[k], ensure_ascii=False))
        aenderung = ("einsaetze", {k: EINSAETZE_ZIEL[k] for k in anders}, "einsaetze: Regeln gesetzt (" + ", ".join(anders) + ")")
        if not anwenden:
            zeige("mit „anwenden“ nach Eingabe JA")
            aenderungen.append(aenderung)
        elif "bericht" in teile:
            print("           Danach lesen nur noch Leitung, Recht Einsätze und Supervisor die Einsätze direkt;")
            print("           Einsatzkräfte bekommen Nummer, Stichwort und Zeiten über die Route (ohne Adresse).")
            if input("           Regeln von einsaetze setzen? JA eintippen: ").strip() == "JA":
                aenderungen.append(aenderung)
            else:
                ok("einsaetze: nicht gesetzt (ohne JA)")
        else:
            warn("einsaetze: der Hook meldet den Teil „bericht“ nicht, Regeln bleiben")
    if c_ein.get("deleteRule") != EINSAETZE_LOESCHEN:
        warn("einsaetze.deleteRule weicht von „Einsätze aus der Dokumentation“ ab (python3 scripts/einsaetze-einrichten.py setzt sie)")

    print("\n7. einsatz_personen: lesen nur die eigene Zeile oder die Führung (Einsatzkräfte sehen keine fremden Einträge)")
    if c_pers:
        alt = {k: c_pers.get(k) for k in PERSONEN_ZIEL}
        anders = [k for k in PERSONEN_ZIEL if alt[k] != PERSONEN_ZIEL[k]]
        if not anders: ok("einsatz_personen: schon so")
        else:
            ok("einsatz_personen: zu setzen: " + ", ".join(k + " (bisher " + wie(alt[k]) + ")" for k in anders))
            for k in anders: zeige("einsatz_personen." + k + " neu: " + json.dumps(PERSONEN_ZIEL[k], ensure_ascii=False))
            aenderung = ("einsatz_personen", {k: PERSONEN_ZIEL[k] for k in anders}, "einsatz_personen: Regeln gesetzt (" + ", ".join(anders) + ")")
            if not anwenden:
                zeige("mit „anwenden“ nach Eingabe JA")
                aenderungen.append(aenderung)
            elif "anwesenheit" in teile:
                print("           Danach sieht jede Einsatzkraft nur ihre eigene Zeile, die Führung alle.")
                if input("           Regeln von einsatz_personen setzen? JA eintippen: ").strip() == "JA":
                    aenderungen.append(aenderung)
                else:
                    ok("einsatz_personen: nicht gesetzt (ohne JA)")
            else:
                warn("einsatz_personen: der Hook meldet den Teil „anwesenheit“ nicht, Regeln bleiben")

    print("\n8. users: „Fahrzeuge verwalten“ vergeben Ausbildungs-Verwalter nicht (Fassung aus scripts/hygiene-einrichten.py)")
    try:
        h = users_regeln()
    except Exception as e:
        warn("scripts/hygiene-einrichten.py nicht lesbar (" + str(e)[:100] + "), users nicht angefasst"); h = None
    if h:
        for k, (fruehere, neue) in h.USERS.items():
            jetzt = u.get(k)
            schon = next((t for t, n in neue if jetzt == n), None)
            treffer = next(((t, n) for t, a, n in fruehere if jetzt == a), None)
            if schon:
                ok(k + ": " + schon + " wie in docs/pocketbase-regeln.md (" + h.USERS_STAND + ")")
            elif treffer is None:
                warn(k + ": weicht von den bekannten Fassungen in docs/pocketbase-regeln.md ab, nicht angefasst. Von Hand mit dem "
                     "Abschnitt „users: Rechte vergeben nur Verantwortliche“ vergleichen und ersetzen.")
            else:
                ok(k + ": " + treffer[0] + " wie in der Doku, wird durch die neue Fassung ersetzt")
                aenderungen.append(("users", {k: treffer[1]}, k + ": " + treffer[0] + " durch die neue Fassung ersetzt (" + h.USERS_STAND + ")"))
        if u.get("updateRule") in h.UEBERGANG:
            warn("Als Update-Regel steht die Übergangsregel (docs/pocketbase-regeln.md, „Rechte-Übernahme beim ersten Login“).")

    print("\n9. Sicherung und Setzen")
    if not aenderungen:
        ok("keine Regel zu ändern")
    elif not anwenden:
        ok(str(len(aenderungen)) + " Änderung(en) würden nach einer Sicherung gesetzt (… anwenden)")
    else:
        # Nie eine vorhandene Sicherung überschreiben
        stamm = os.path.join(SICHERUNG, "einsatzdoku-regeln-vorher-" + time.strftime("%Y%m%d-%H%M%S"))
        datei, n = stamm + ".json", 1
        while os.path.exists(datei): datei, n = stamm + "-" + str(n) + ".json", n + 1
        sicherung = {}
        for name, body, _ in aenderungen:
            quelle = u if name == "users" else c_ein if name == "einsaetze" else c_pers if name == "einsatz_personen" else sammlungen[name]
            sicherung.setdefault(name, {}).update({k: quelle.get(k) for k in body})
        try:
            with open(datei, "x") as f: json.dump(sicherung, f, ensure_ascii=False, indent=1)
            ok("gesichert in " + datei + " (zurück: python3 scripts/einsatzdoku-einrichten.py zurueck " + datei + ")")
        except Exception as e:
            warn("Sicherung nicht geschrieben (" + str(e) + "). Keine Regeln geändert."); sys.exit(1)
        for name, body, text_ in aenderungen:
            s, d = anfrage("PATCH", "/api/collections/" + name, body)
            if s == 200: neu(text_)
            else: warn(name + ": nicht gesetzt: " + json.dumps(d, ensure_ascii=False)[:400])

    if anwenden: print("\nFertig.")
    else: print("\nFertig (nichts geändert). Zum Einrichten: python3 scripts/einsatzdoku-einrichten.py anwenden")


if __name__ == "__main__":
    main()
