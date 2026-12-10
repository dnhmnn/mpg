#!/usr/bin/env python3
# Responda: API-Regeln für Ausbildungen und Lernbar, Feld für den Bearbeitungsschlüssel der Einladung und
# Klartext-Passwörter der alten Teilnehmerliste.
#
# Anlass 23.11.2026 (Owner: „eine Benachrichtigung für eine Organisation wird allen angezeigt“): Regeln auf die
# eigene Organisation. Durchsicht 03.12.2026: Jede angemeldete Person der Organisation, auch Teilnehmende, durfte
# alles ändern; ausbildungen_teilnehmer gab Lernbar-Passwörter im Klartext heraus; ausbildungen_praesentationen
# fehlte; Teilnehmende konnten ihre eigene Anwesenheit setzen; der Einladungslink zeigte eine alte Kopie des
# Termins und galt nach „Neu generieren“ weiter; Antworten über den Link ließen sich fremd überschreiben.
# Durchsicht 04.12.2026: Das Feld status_am (Zeitpunkt der Rückmeldung) legte niemand an, PocketBase verwarf es still,
# und jede Antwort über den Link überdeckte eine Zusage der Verwaltung oder aus der Lernbar; einladung_token war nicht
# eindeutig (die Verwaltung einer Organisation konnte den Link einer anderen übernehmen).
#
# Aufruf auf dem Server (erst die Hooks kopieren und PocketBase neu starten, docs/pocketbase-regeln.md,
# „Ausbildungen und Lernbar: API-Regeln“):
#   cd /opt/responda-quelle && git pull
#   python3 scripts/ausbildungen-regeln.py                        zeigt nur, was es täte
#   python3 scripts/ausbildungen-regeln.py anwenden               Feld anlegen, Sicherung, nachtragen, Regeln setzen
#   python3 scripts/ausbildungen-regeln.py passwoerter-leeren     Klartext-Passwörter sichern (Datei), dann leeren
#   python3 scripts/ausbildungen-regeln.py zurueck <Sicherung>    Regeln bzw. Passwörter aus einer Sicherung zurück
#
# 1. Prüft, dass der Hook der Einladung im neuen Stand läuft (GET /einladung/fassung, Fassung 2). Mit dem alten
#    Hook (antwortet nur auf POST /einladung/respond) setzt es nichts: Die Seite der Einladung läse sonst nichts mehr.
# 2. Legt fehlende Felder an: an den Rückmeldungen über den Link das versteckte Feld schluessel_hash (SHA-256 des
#    Bearbeitungsschlüssels; ohne Feld nimmt der Hook jede Antwort als neue), dort und an den Zu- und Absagen
#    (ausbildungen_termine_user) status_am (Datum, Zeitpunkt der Rückmeldung; setzt nur der Hook mit Serverzeit).
#    Dazu einen eindeutigen Index auf ausbildungen_termine.einladung_token (nur nicht leere; gibt es Dubletten,
#    nur deren Zahl und kein Index).
# 3. Sichert die bisherigen Regeln (nie überschreiben; Ordner: RESPONDA_SICHERUNG, sonst das Heimatverzeichnis).
# 4. Trägt die Organisation nach, wo sie fehlt (Rückmeldungen, Rückmeldungen über den Link und Einladungslinks aus
#    dem Termin, Modul-Zuordnungen aus dem Modul), und status_am bei älteren Zu- und Absagen aus updated.
# 5. Setzt die Regeln: Lesen nur aktive Konten der eigenen Organisation, Teilnehmende nur, was sie betrifft;
#    Schreiben nur Leitung, Supervisor oder „Ausbildungen verwalten“ (auch befristet); Teilnehmende ändern nur
#    ihre eigene Zu- oder Absage und ihren eigenen Lernfortschritt; ausbildungen_teilnehmer niemand (nur Superuser).
# 6. Zählt die Lernbar-Passwörter im Klartext.
# 7. Prüft (nur lesen), ob an users die Fassung vom 04.12.2026 steht (scripts/hygiene-einrichten.py setzt sie):
#    Ausbildungs-Verwalter ändern nur Teilnehmer-Konten, auch befristet.
# Zeigt nie Namen, Inhalte oder Passwörter, nur Zahlen.
import getpass, json, os, sys, time, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
TOKEN = ""
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]
HOOK_FASSUNG = 2

AKTIV = '@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now)'
ORG = 'organization_id = @request.auth.organization_id'
NEU_ORG = '@request.body.organization_id = @request.auth.organization_id'
BLEIBT = '(@request.body.organization_id:isset = false || @request.body.organization_id = @request.auth.organization_id)'
MITGLIED = '@request.auth.role != "teilnehmer"'
# Wie darfAusbildungenVerwalten in src/lib/ausbildungen/rechte.ts: Supervisor, Leitung oder „Ausbildungen
# verwalten“ (auch befristet), Teilnehmende nie
VERWALTEN = ('(@request.auth.supervisor = true || (@request.auth.role != "teilnehmer" && (@request.auth.role = "admin"'
             ' || @request.auth.permissions.ausbildungen_manage = true || (@request.auth.temp_permissions.ausbildungen_manage.until ~ " "'
             ' && @request.auth.temp_permissions.ausbildungen_manage.until > @now))))')
SELBST_TN = 'teilnehmer_id = @request.auth.id'
MODUL_ORG = 'modul_id.organization_id = @request.auth.organization_id'
# Teilnehmende sehen Termine, zu denen sie eingetragen sind, deren Unterlagen für Teilnehmende und ihre Module
TN_TERMIN = '(@collection.ausbildungen_termine_user.termin_id ?= id && @collection.ausbildungen_termine_user.teilnehmer_id ?= @request.auth.id)'
TN_DOK = '(typ = "teilnehmer" && @collection.ausbildungen_termine_user.termin_id ?= termin_id && @collection.ausbildungen_termine_user.teilnehmer_id ?= @request.auth.id)'
TN_MODUL = '(@collection.ausbildungen_module_progress.modul_id ?= id && @collection.ausbildungen_module_progress.teilnehmer_id ?= @request.auth.id)'

SAMMLUNGEN = [
    "ausbildungen_termine", "ausbildungen_dokumente", "ausbildungen_module", "ausbildungen_module_user",
    "ausbildungen_module_termine", "ausbildungen_konzepte", "ausbildungen_praesentationen", "ausbildungen_teilnehmer",
    "ausbildungen_termine_user", "ausbildungen_module_progress", "lernbar_beitraege", "ausbildungen_einladungen",
    "ausbildungen_einladungs_tokens",
]

# Versteckt: Die API gibt es nie heraus, und ohne Superuser setzt es niemand (nur der Hook)
HASH_FELD = {"name": "schluessel_hash", "type": "text", "required": False, "hidden": True, "max": 128, "min": 0, "pattern": ""}
# Zeitpunkt der Rückmeldung (src/lib/ausbildungen/rueckmeldung.ts); den Wert setzt der Hook mit Serverzeit
STATUS_AM = {"name": "status_am", "type": "date", "required": False, "hidden": False, "min": "", "max": ""}
# Felder, die das Skript anlegt: (Sammlung, Feld, Folge ohne das Feld)
NEUE_FELDER = [
    ("ausbildungen_einladungen", HASH_FELD, "Ohne das Feld nimmt der Hook jede Antwort als neue."),
    ("ausbildungen_einladungen", STATUS_AM, "Ohne das Feld zählt eine geänderte Antwort mit ihrem alten Zeitpunkt."),
    ("ausbildungen_termine_user", STATUS_AM, "Ohne das Feld zählt eine Zusage der Verwaltung oder aus der Lernbar nur über updated."),
]
# Ein Schlüssel des Einladungslinks gehört genau einem Termin (nur nicht leere)
TOKEN_INDEX = "idx_ausbildungen_termine_einladung_token"
TOKEN_INDEX_SQL = ("CREATE UNIQUE INDEX `" + TOKEN_INDEX + "` ON `ausbildungen_termine` (`einladung_token`) "
                   "WHERE `einladung_token` != ''")

# Wo die Organisation fehlt, nachtragen: Sammlung, Feld der Organisation, Verweisfeld, Quelle, deren Feld
NACHTRAGEN = [
    ("ausbildungen_termine_user", "organization_id", "termin_id", "ausbildungen_termine", "organization_id"),
    ("ausbildungen_einladungen", "organization_id", "termin_id", "ausbildungen_termine", "organization_id"),
    ("ausbildungen_einladungs_tokens", "organizations_id", "termin_id", "ausbildungen_termine", "organization_id"),
    ("ausbildungen_module_termine", "organization_id", "modul_id", "ausbildungen_module", "organization_id"),
]

SYSTEMFELDER = {"id", "created", "updated", "collectionId", "collectionName", "expand"}


def nicht_gesetzt(felder, erlaubt):
    """Alle Felder außer den erlaubten dürfen nicht in der Anfrage stehen (Liste aus dem Aufbau am Server)."""
    return " && ".join(f"@request.body.{f}:isset = false" for f in sorted(felder) if f not in erlaubt and f not in SYSTEMFELDER)


def standard(lesen=None, org=ORG, neu=NEU_ORG, bleibt=BLEIBT):
    """Sammlung der Verwaltung: lesen Mitglieder der Organisation (oder `lesen`), schreiben nur, wer verwalten darf."""
    lesen = lesen or f"{AKTIV} && {MITGLIED} && {org}"
    return {
        "listRule": lesen,
        "viewRule": lesen,
        "createRule": f"{AKTIV} && {VERWALTEN} && {neu}",
        "updateRule": f"{AKTIV} && {VERWALTEN} && {org} && {bleibt}",
        "deleteRule": f"{AKTIV} && {VERWALTEN} && {org}",
    }


def ziel(felder):
    """Regeln je Sammlung aus dem Aufbau am Server: {name: regeln} und {name: Grund, warum nicht} (fehlende Felder)."""
    regeln, fehlt = {}, {}

    def hat(name, *f):
        da = felder.get(name)
        if da is None: return False
        weg = [x for x in f if x not in da]
        if weg: fehlt[name] = "Feld " + ", ".join(weg) + " fehlt"
        return not weg

    tu = felder.get("ausbildungen_termine_user") or set()
    mp = felder.get("ausbildungen_module_progress") or set()
    tn_termin = {"termin_id", "teilnehmer_id"} <= tu
    tn_modul = {"modul_id", "teilnehmer_id"} <= mp

    if hat("ausbildungen_termine", "organization_id"):
        regeln["ausbildungen_termine"] = standard(f"{AKTIV} && {ORG} && ({MITGLIED} || {TN_TERMIN})" if tn_termin else None)
    if hat("ausbildungen_dokumente", "organization_id"):
        tn = tn_termin and {"typ", "termin_id"} <= felder["ausbildungen_dokumente"]
        regeln["ausbildungen_dokumente"] = standard(f"{AKTIV} && {ORG} && ({MITGLIED} || {TN_DOK})" if tn else None)
    if hat("ausbildungen_module", "organization_id"):
        regeln["ausbildungen_module"] = standard(f"{AKTIV} && {ORG} && ({MITGLIED} || {TN_MODUL})" if tn_modul else None)
    for name in ["ausbildungen_module_user", "ausbildungen_module_termine", "ausbildungen_konzepte", "ausbildungen_praesentationen"]:
        if hat(name, "organization_id"): regeln[name] = standard()
    # Alte Teilnehmerliste mit lernbar_passwort im Klartext: niemand außer dem Superuser (die App nutzt users)
    if "ausbildungen_teilnehmer" in felder:
        regeln["ausbildungen_teilnehmer"] = {k: None for k in REGELN}

    # Zu- und Absagen: die Verwaltung alles in der eigenen Organisation; die Person selbst nur ihren Status (und,
    # falls es das Feld gibt, den Zeitpunkt ihrer Rückmeldung status_am), nie Anwesenheit, Notizen oder Termin
    if hat("ausbildungen_termine_user", "organization_id", "teilnehmer_id", "status"):
        nur_status = nicht_gesetzt(tu, {"status", "status_am"})
        selbst = f'{SELBST_TN} && (@request.body.status = "zugesagt" || @request.body.status = "abgesagt")' + (f" && {nur_status}" if nur_status else "")
        regeln["ausbildungen_termine_user"] = {
            "listRule": f"{AKTIV} && (({ORG} && {VERWALTEN}) || {SELBST_TN})",
            "viewRule": f"{AKTIV} && (({ORG} && {VERWALTEN}) || {SELBST_TN})",
            "createRule": f"{AKTIV} && {VERWALTEN} && {NEU_ORG}",
            "updateRule": f"{AKTIV} && (({ORG} && {VERWALTEN} && {BLEIBT} && @request.body.teilnehmer_id:isset = false) || ({selbst}))",
            "deleteRule": f"{AKTIV} && {VERWALTEN} && {ORG}",
        }

    # Lernfortschritt (das Feld der Organisation wird nicht befüllt, darum über das Modul): die Verwaltung alles;
    # die Person selbst nur Fortschritt und Abschluss, und nur solange das Modul nicht abgeschlossen ist
    if hat("ausbildungen_module_progress", "modul_id", "teilnehmer_id"):
        eigen = f"{SELBST_TN} || user_id = @request.auth.id" if "user_id" in mp else SELBST_TN
        erlaubt = {"fortschritt_prozent", "abgeschlossen_am"} & mp
        teile = [SELBST_TN]
        if "abgeschlossen_am" in mp: teile.append('abgeschlossen_am = ""')
        rest = nicht_gesetzt(mp, erlaubt)
        if rest: teile.append(rest)
        if "fortschritt_prozent" in mp:
            teile.append("(@request.body.fortschritt_prozent:isset = false || (@request.body.fortschritt_prozent >= 0 && @request.body.fortschritt_prozent <= 100))")
        regeln["ausbildungen_module_progress"] = {
            "listRule": f"{AKTIV} && (({MODUL_ORG} && {VERWALTEN}) || {eigen})",
            "viewRule": f"{AKTIV} && (({MODUL_ORG} && {VERWALTEN}) || {eigen})",
            "createRule": f"{AKTIV} && {VERWALTEN} && {MODUL_ORG}",
            "updateRule": f"{AKTIV} && (({MODUL_ORG} && {VERWALTEN} && @request.body.modul_id:isset = false) || ({' && '.join(teile)}))",
            "deleteRule": f"{AKTIV} && {VERWALTEN} && {MODUL_ORG}",
        }

    # Beiträge der Lernbar (Feld organisation_id, Text): lesen alle der Organisation, auch Teilnehmende
    if hat("lernbar_beitraege", "organisation_id"):
        lb = 'organisation_id = @request.auth.organization_id'
        regeln["lernbar_beitraege"] = standard(lesen=f"{AKTIV} && {lb}", org=lb,
                                               neu='@request.body.organisation_id = @request.auth.organization_id',
                                               bleibt='(@request.body.organisation_id:isset = false || @request.body.organisation_id = @request.auth.organization_id)')

    # Rückmeldungen über den Link: schreibt nur der Hook; die Verwaltung liest, ordnet zu, trägt Anwesenheit ein, löscht
    if hat("ausbildungen_einladungen", "organization_id"):
        fest = " && ".join(f"@request.body.{f}:isset = false" for f in ["status", "name", "token", "termin_id", "status_am", "schluessel_hash"] if f in felder["ausbildungen_einladungen"])
        regeln["ausbildungen_einladungen"] = {
            "listRule": f"{AKTIV} && {VERWALTEN} && {ORG}",
            "viewRule": f"{AKTIV} && {VERWALTEN} && {ORG}",
            "createRule": None,
            "updateRule": f"{AKTIV} && {VERWALTEN} && {ORG} && {BLEIBT}" + (f" && {fest}" if fest else ""),
            "deleteRule": f"{AKTIV} && {VERWALTEN} && {ORG}",
        }

    # Einladungslinks: ohne Anmeldung nichts (die Seite liest über den Hook); die Verwaltung ihre eigenen
    if hat("ausbildungen_einladungs_tokens", "organizations_id"):
        regeln["ausbildungen_einladungs_tokens"] = {
            "listRule": f"{AKTIV} && {VERWALTEN} && organizations_id = @request.auth.organization_id",
            "viewRule": f"{AKTIV} && {VERWALTEN} && organizations_id = @request.auth.organization_id",
            "createRule": f"{AKTIV} && {VERWALTEN} && @request.body.organizations_id = @request.auth.organization_id",
            "updateRule": None,
            "deleteRule": None,
        }
    return regeln, fehlt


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
    except urllib.error.URLError as e:
        return 0, {"message": str(e.reason)[:200]}


def ok(t): print("  ok       " + t)
def neu(t): print("  GEÄNDERT " + t)
def warn(t): print("  ACHTUNG  " + t)


def alle(sammlung, filt, felder):
    """Alle Datensätze (nur die genannten Felder) seitenweise."""
    aus, seite = [], 1
    while True:
        q = f"/api/collections/{sammlung}/records?perPage=500&page={seite}&skipTotal=0&fields={felder}&filter=" + urllib.parse.quote(filt)
        s, d = anfrage("GET", q)
        if s != 200: return None
        aus += d.get("items", [])
        if seite >= d.get("totalPages", 1): return aus
        seite += 1


def zahl(sammlung, filt):
    s, d = anfrage("GET", f"/api/collections/{sammlung}/records?perPage=1&fields=id&filter=" + urllib.parse.quote(filt))
    return d.get("totalItems") if s == 200 else None


def sammlung(name):
    s, d = anfrage("GET", "/api/collections/" + name)
    return d if s == 200 else None


def feldnamen(c):
    return {f.get("name") for f in (c.get("fields") or c.get("schema") or []) if f.get("name")}


def anmelden():
    global TOKEN
    mail = input("Superuser-E-Mail: ").strip()
    pw = getpass.getpass("Passwort: ")
    s, d = anfrage("POST", "/api/collections/_superusers/auth-with-password", {"identity": mail, "password": pw})
    if s != 200 or not d.get("token"):
        print("Anmeldung fehlgeschlagen (" + str(s) + "), nichts geändert."); sys.exit(1)
    TOKEN = d["token"]


def sicherungsdatei(art):
    ordner = os.environ.get("RESPONDA_SICHERUNG") or os.path.expanduser("~")
    return os.path.join(ordner, art + "-" + time.strftime("%Y%m%d-%H%M%S") + ".json")


def sicherung_schreiben(datei, inhalt):
    """Nur für den Besitzer lesbar, nie eine vorhandene Datei überschreiben."""
    fd = os.open(datei, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f: json.dump(inhalt, f, ensure_ascii=False, indent=1)


def laden():
    """Sammlungen am Server: {name: collection} und {name: Feldnamen}."""
    da, felder = {}, {}
    for name in SAMMLUNGEN:
        c = sammlung(name)
        if c: da[name] = c; felder[name] = feldnamen(c)
    return da, felder


def hook_pruefen():
    """Stand des Hooks: (fassung, push_neu, schluesselfeld, stand, verborgen) oder (0, …) ohne den neuen Hook."""
    s, d = anfrage("GET", "/einladung/fassung", mit_token=False)
    if s == 200 and isinstance(d, dict):
        try: f = int(d.get("fassung") or 0)
        except Exception: f = 0
        return f, bool(d.get("push_selbst")), bool(d.get("schluesselfeld")), "neu", bool(d.get("verborgen"))
    s2, _ = anfrage("POST", "/einladung/respond", {}, mit_token=False)
    return 0, False, False, ("alt" if s2 == 400 else "fehlt"), False


def token_dubletten():
    """Zahl der Schlüssel, die mehr als ein Termin trägt (None: nicht lesbar). Nie die Schlüssel selbst."""
    saetze = alle("ausbildungen_termine", 'einladung_token != ""', "id,einladung_token")
    if saetze is None: return None
    zaehler = {}
    for r in saetze:
        t = r.get("einladung_token") or ""
        if t: zaehler[t] = zaehler.get(t, 0) + 1
    return sum(1 for n in zaehler.values() if n > 1)


def zurueck(datei):
    anmelden()
    try: alt = json.load(open(datei))
    except Exception as e: print("Sicherung nicht lesbar: " + str(e)); sys.exit(1)
    if isinstance(alt, dict) and alt.get("art") == "lernbar_passwort":
        werte = alt.get("werte") or {}
        n = uebrig = 0
        for rid, pw in werte.items():
            s, d = anfrage("GET", f"/api/collections/ausbildungen_teilnehmer/records/{urllib.parse.quote(rid)}?fields=id,lernbar_passwort")
            if s != 200 or d.get("lernbar_passwort"): uebrig += 1; continue
            s, _ = anfrage("PATCH", f"/api/collections/ausbildungen_teilnehmer/records/{urllib.parse.quote(rid)}", {"lernbar_passwort": pw})
            if s == 200: n += 1
            else: uebrig += 1
        neu(f"{n} Passwörter zurück" + (f", {uebrig} nicht (Datensatz fehlt oder hat inzwischen einen Wert)" if uebrig else ""))
        return
    da, felder = laden()
    jetzt, _ = ziel(felder)
    for name, regeln in alt.items():
        c = da.get(name)
        if not c: warn(name + " gibt es nicht mehr"); continue
        if name in jetzt and any(c.get(k) != jetzt[name].get(k) for k in REGELN):
            warn(name + ": Die Regeln sind seit dem Setzen geändert worden, nicht angefasst."); continue
        s, d = anfrage("PATCH", "/api/collections/" + name, regeln)
        (neu if s == 200 else warn)(name + (": alte Regeln zurück" if s == 200 else ": " + json.dumps(d, ensure_ascii=False)[:300]))


def passwoerter_leeren():
    anmelden()
    c = sammlung("ausbildungen_teilnehmer")
    if not c: ok("ausbildungen_teilnehmer gibt es nicht, nichts zu tun"); return
    if "lernbar_passwort" not in feldnamen(c): ok("ausbildungen_teilnehmer hat kein Feld lernbar_passwort, nichts zu tun"); return
    saetze = alle("ausbildungen_teilnehmer", 'lernbar_passwort != ""', "id,lernbar_passwort")
    if saetze is None: warn("ausbildungen_teilnehmer nicht lesbar, nichts geändert."); sys.exit(1)
    if not saetze: ok("keine Passwörter im Klartext, nichts zu tun"); return
    datei = sicherungsdatei("ausbildungen-passwoerter-vorher")
    try:
        sicherung_schreiben(datei, {"art": "lernbar_passwort", "sammlung": "ausbildungen_teilnehmer", "zeit": time.strftime("%Y-%m-%d %H:%M:%S"),
                                    "werte": {r["id"]: r.get("lernbar_passwort") or "" for r in saetze}})
    except Exception as e:
        warn("Sicherung nicht geschrieben (" + str(e) + "). Nichts geändert."); sys.exit(1)
    ok(f"{len(saetze)} gesichert in {datei} (nur für diesen Benutzer lesbar)")
    geleert = fehl = 0
    for r in saetze:
        s, _ = anfrage("PATCH", f"/api/collections/ausbildungen_teilnehmer/records/{urllib.parse.quote(r['id'])}", {"lernbar_passwort": ""})
        if s == 200: geleert += 1
        else: fehl += 1
    (neu if geleert else warn)(f"{geleert} Passwörter geleert" + (f", {fehl} nicht" if fehl else ""))
    rest = zahl("ausbildungen_teilnehmer", 'lernbar_passwort != ""')
    ok(f"jetzt noch {rest} im Klartext" if rest is not None else "Kontrolle nicht lesbar")
    print("\nDie Sicherung enthält die Passwörter im Klartext. Nach der Kontrolle löschen: shred -u " + datei)
    print("Zurück (nur falls nötig): python3 scripts/ausbildungen-regeln.py zurueck " + datei)


def users_pruefen():
    """Nur lesen: Steht an users die Fassung vom 04.12.2026 oder neuer (scripts/hygiene-einrichten.py, NEU2_*, NEU3_*)? Sonst Hinweis."""
    try:
        import importlib.util
        sys.dont_write_bytecode = True
        spec = importlib.util.spec_from_file_location("hygiene_einrichten", os.path.join(os.path.dirname(os.path.abspath(__file__)), "hygiene-einrichten.py"))
        h = importlib.util.module_from_spec(spec); spec.loader.exec_module(h)
    except Exception as e:
        warn("scripts/hygiene-einrichten.py nicht lesbar (" + str(e)[:100] + ")"); return
    u = sammlung("users")
    if not u: warn("users nicht lesbar"); return
    # NEU3 (Einsatzdokumentation, „Fahrzeuge verwalten“) enthält alle Korrekturen von NEU2
    neu_upd = {h.NEU2_UPDATE, h.NEU2_UEBERGANG, getattr(h, "NEU3_UPDATE", None), getattr(h, "NEU3_UEBERGANG", None)} - {None}
    neu_create = {h.NEU2_CREATE, getattr(h, "NEU3_CREATE", None)} - {None}
    if u.get("updateRule") in neu_upd and u.get("createRule") in neu_create:
        ok("users: Fassung vom 04.12.2026 oder neuer (Mitglieder behalten ihre Rolle, Ausbilder auch befristet)")
    else:
        warn("users: noch nicht die Fassung vom 04.12.2026 oder neuer. Bis dahin kann, wer Ausbildungen verwaltet, über die API eine "
             "Einsatzkraft zur Teilnehmerin machen und ihr die Rechte nehmen, und befristete Ausbilder legen keine Teilnehmer-Konten "
             "an. Setzen: python3 scripts/hygiene-einrichten.py anwenden (mit Sicherung; nur aus einer bekannten Fassung).")


# Zu- und Absagen mit Rückmeldung, aber ohne Zeitpunkt (vor dem Feld gespeichert)
RUECKMELDUNG = '(status = "zugesagt" || status = "abgesagt" || status = "entschuldigt")'


def status_am_nachtragen(da, felder, anwenden):
    """status_am bei älteren Zu- und Absagen aus updated nachtragen (nur Superuser darf es, der Hook lässt es zu).
    Bis dahin zählt für sie updated, und schon das Eintragen der Anwesenheit machte sie neuer als eine Antwort über
    den Link. Nachgetragen bleibt der heutige Vergleich stehen."""
    name = "ausbildungen_termine_user"
    if name not in da or not {"status", "updated"} <= felder[name]: return
    if "status_am" not in felder[name]:
        n = zahl(name, RUECKMELDUNG)
        if n: ok(f"{name}: {n} Zu- oder Absagen bekämen status_am aus updated (nach dem Anlegen des Felds)")
        return
    offen = alle(name, 'status_am = "" && ' + RUECKMELDUNG, "id,updated")
    if offen is None: warn(name + ": status_am nicht nachgetragen (nicht lesbar)"); return
    if not offen: ok(name + ": status_am überall da, wo es eine Rückmeldung gibt"); return
    gesetzt = ohne = 0
    for r in offen:
        wert = r.get("updated") or ""
        if not wert: ohne += 1; continue
        if anwenden:
            s, _ = anfrage("PATCH", f"/api/collections/{name}/records/{urllib.parse.quote(r['id'])}", {"status_am": wert})
            if s == 200: gesetzt += 1
            else: ohne += 1
        else:
            gesetzt += 1
    (neu if anwenden and gesetzt else ok)(f"{name}: status_am bei {gesetzt} Zu- oder Absagen {'aus updated nachgetragen' if anwenden else 'würde aus updated nachgetragen'}"
                                           + (f", {ohne} nicht" if ohne else ""))


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "zurueck":
        zurueck(sys.argv[2]); return
    if len(sys.argv) > 1 and sys.argv[1] == "passwoerter-leeren":
        passwoerter_leeren(); return
    anwenden = len(sys.argv) > 1 and sys.argv[1] == "anwenden"
    if len(sys.argv) > 1 and not anwenden:
        print("Aufruf: ausbildungen-regeln.py [anwenden | passwoerter-leeren | zurueck <sicherung.json>]"); sys.exit(2)
    anmelden()
    print("Modus: " + ("ANWENDEN" if anwenden else "nur zeigen (zum Ausführen: … anwenden)"))

    print("\n1. Hook der Einladung (pb_hooks/einladung.pb.js)")
    fassung, push_neu, feld_da, stand, verborgen = hook_pruefen()
    hook_ok = fassung >= HOOK_FASSUNG and verborgen
    if fassung >= HOOK_FASSUNG and not verborgen:
        warn("Der Hook ist ein Zwischenstand ohne Schutz der Dozenten-Felder und ohne status_am. Erst kopieren und neu starten: "
             "cp pb_hooks/einladung.pb.js pb_hooks/einladung-regeln.js pb_hooks/push-versand.js /opt/pb_hooks/ && systemctl restart pocketbase")
    if hook_ok:
        ok(f"läuft im neuen Stand (Fassung {fassung}, Dozenten-Felder nur für die Verwaltung)")
        if not push_neu:
            warn("push-versand.js ist noch der alte Stand: Die Push „… hat zugesagt“ käme dann nie mehr für Zusagen in der "
                 "Lernbar. Bitte pb_hooks/push-versand.js mitkopieren und PocketBase neu starten.")
    elif fassung >= HOOK_FASSUNG:
        pass
    elif stand == "alt":
        warn("Es läuft noch der alte Hook (ohne GET /einladung/fassung). Erst kopieren und neu starten: "
             "cp pb_hooks/einladung.pb.js pb_hooks/einladung-regeln.js pb_hooks/push-versand.js /opt/pb_hooks/ && "
             "systemctl restart pocketbase. Mit dem alten Hook ließe die Seite der Einladung nach den neuen Regeln nichts mehr lesen.")
    else:
        warn("Der Hook antwortet nicht. Erst kopieren und neu starten (siehe docs/pocketbase-regeln.md).")
    if anwenden and not hook_ok:
        print("Nichts geändert."); sys.exit(1)

    da, felder = laden()
    for name in SAMMLUNGEN:
        if name not in da: warn(name + " gibt es nicht, wird übersprungen")

    print("\n2. Felder (schluessel_hash versteckt, status_am) und eindeutiger Schlüssel des Links")
    for name, feld, folge in NEUE_FELDER:
        titel = name + "." + feld["name"]
        if name not in da:
            warn(name + " fehlt"); continue
        if feld["name"] in felder[name]:
            f = next((x for x in da[name].get("fields", []) if x.get("name") == feld["name"]), {})
            if f.get("type") != feld["type"]:
                warn(f"{titel}: da, aber Typ {f.get('type')} statt {feld['type']}. Nicht angefasst; von Hand prüfen.")
            elif feld.get("hidden") and not f.get("hidden"):
                warn(f"{titel}: da, aber nicht versteckt: in der Admin-Oberfläche „Hidden“ einschalten")
            else:
                ok(titel + ": da" + (" (versteckt)" if feld.get("hidden") else ""))
            continue
        if not anwenden:
            ok(titel + ": würde angelegt"); continue
        s, d = anfrage("PATCH", "/api/collections/" + name, {"fields": da[name]["fields"] + [feld]})
        if s == 200:
            neu(titel + " angelegt" + (" (versteckt)" if feld.get("hidden") else ""))
            da, felder = laden()
        else:
            warn(titel + " nicht angelegt: " + json.dumps(d, ensure_ascii=False)[:300] + ". " + folge)
    if "ausbildungen_termine" in da and "einladung_token" in felder["ausbildungen_termine"]:
        idx = da["ausbildungen_termine"].get("indexes") or []
        if any(TOKEN_INDEX in i for i in idx):
            ok("ausbildungen_termine.einladung_token: eindeutig (Index da)")
        else:
            n = token_dubletten()
            if n is None:
                warn("ausbildungen_termine nicht lesbar, Index nicht angelegt")
            elif n:
                warn(f"{n} Schlüssel von Einladungslinks {'steht' if n == 1 else 'stehen'} an mehr als einem Termin. Index nicht angelegt; diese Links gelten "
                     "mit dem neuen Hook nicht mehr. Am betroffenen Termin „Neu generieren“, dann das Skript erneut starten.")
            elif not anwenden:
                ok("ausbildungen_termine.einladung_token: eindeutiger Index würde angelegt (keine Dubletten)")
            else:
                s, d = anfrage("PATCH", "/api/collections/ausbildungen_termine", {"indexes": idx + [TOKEN_INDEX_SQL]})
                if s == 200:
                    neu("ausbildungen_termine.einladung_token: eindeutiger Index angelegt")
                    da, felder = laden()
                else:
                    warn("Index nicht angelegt: " + json.dumps(d, ensure_ascii=False)[:300] + ". Der Hook prüft beim Speichern trotzdem.")

    ziele, fehlt = ziel(felder)
    for name, grund in fehlt.items():
        warn(f"{name}: {grund}, Regeln dieser Sammlung werden nicht gesetzt")

    print("\n3. Sicherung der bisherigen Regeln")
    sicherung = {n: {k: da[n].get(k) for k in REGELN} for n in ziele if n in da}
    aendern = [n for n in ziele if any(da[n].get(k) != ziele[n].get(k) for k in REGELN)]
    if not aendern:
        ok("nichts zu ändern, keine Sicherung nötig")
    elif anwenden:
        datei = sicherungsdatei("ausbildungen-regeln-vorher")
        try:
            sicherung_schreiben(datei, sicherung)
            ok("gesichert in " + datei + " (zurück: python3 scripts/ausbildungen-regeln.py zurueck " + datei + ")")
        except Exception as e:
            warn("Sicherung nicht geschrieben (" + str(e) + "). Nichts geändert."); sys.exit(1)
    else:
        ok("würde gesichert in " + sicherungsdatei("ausbildungen-regeln-vorher"))

    print("\n4. Organisation und Zeitpunkt der Rückmeldung nachtragen, wo sie fehlen")
    quellen = {}
    for name, feld, verweis, quelle, qfeld in NACHTRAGEN:
        if name not in da or feld not in felder[name] or verweis not in felder[name]: continue
        offen = alle(name, f'{feld} = ""', f"id,{verweis}")
        if offen is None: warn(name + ": nicht lesbar"); continue
        if not offen: ok(name + ": überall eingetragen"); continue
        gesetzt = ohne = 0
        for r in offen:
            vid = r.get(verweis) or ""
            schl = (quelle, vid)
            if vid and schl not in quellen:
                s, t = anfrage("GET", f"/api/collections/{quelle}/records/" + urllib.parse.quote(vid) + "?fields=" + qfeld)
                quellen[schl] = (t.get(qfeld) or "") if s == 200 else ""
            org = quellen.get(schl, "")
            if not org: ohne += 1; continue
            if anwenden:
                s, _ = anfrage("PATCH", f"/api/collections/{name}/records/{r['id']}", {feld: org})
                if s == 200: gesetzt += 1
                else: ohne += 1
            else:
                gesetzt += 1
        (neu if anwenden and gesetzt else ok)(f"{name}: {gesetzt} {'nachgetragen' if anwenden else 'würden nachgetragen'}"
                                               + (f", {ohne} ohne {quelle.replace('ausbildungen_', '')} (bleiben für die Verwaltung unsichtbar)" if ohne else ""))
    status_am_nachtragen(da, felder, anwenden)
    for name, feld in [("lernbar_beitraege", "organisation_id"), ("ausbildungen_praesentationen", "organization_id"),
                       ("ausbildungen_konzepte", "organization_id"), ("ausbildungen_dokumente", "organization_id")]:
        if name in da and feld in felder[name]:
            n = zahl(name, f'{feld} = ""')
            if n: warn(f"{name}: {n} ohne Organisation, nach den neuen Regeln für niemanden sichtbar")
    if "ausbildungen_module_progress" in da and "modul_id" in felder["ausbildungen_module_progress"]:
        n = zahl("ausbildungen_module_progress", 'modul_id = ""')
        if n: warn(f"ausbildungen_module_progress: {n} Fortschritte ohne Modul, sieht dann nur die eigene Person")

    print("\n5. Regeln")
    for name in SAMMLUNGEN:
        if name not in ziele: continue
        regeln = ziele[name]
        if name not in aendern: ok(name + ": schon so"); continue
        if not anwenden: ok(name + ": würde gesetzt"); continue
        s, d = anfrage("PATCH", "/api/collections/" + name, regeln)
        if s == 200: neu(name + ": Regeln gesetzt")
        else: warn(name + ": nicht gesetzt: " + json.dumps(d, ensure_ascii=False)[:400])

    print("\n6. Lernbar-Passwörter im Klartext (ausbildungen_teilnehmer.lernbar_passwort)")
    if "ausbildungen_teilnehmer" in da and "lernbar_passwort" in felder["ausbildungen_teilnehmer"]:
        n = zahl("ausbildungen_teilnehmer", 'lernbar_passwort != ""')
        if n is None: warn("nicht lesbar")
        elif n: warn(f"{n} im Klartext gespeichert. Leeren (mit Sicherung): python3 scripts/ausbildungen-regeln.py passwoerter-leeren")
        else: ok("keine")
    else:
        ok("Feld gibt es nicht")

    print("\n7. users: Ausbildungs-Verwalter ändern nur Teilnehmer-Konten (setzt scripts/hygiene-einrichten.py)")
    users_pruefen()

    print("\nFertig." + ("" if anwenden else " Zum Ausführen: python3 scripts/ausbildungen-regeln.py anwenden"))
    if anwenden: print("Prüfen: python3 scripts/ausbildungen-pruefen.py")


if __name__ == "__main__":
    main()
