#!/usr/bin/env python3
# Responda: Regeln von patients und access_logs härten (Punkt 2, 19.12.2026; Lesen enger seit 25.12.2026).
#
# Owner, 25.12.2026: Ein Protokoll lesen nur, wer es geschrieben hat, die Mannschaft, die darin eingetragen ist, und die
# Berechtigten in Patienten (Recht „patienten“, auch befristet, Leitung, Supervisor); im Sanitätsdienst dazu, wer am Fall
# mitgeschrieben hat; sonst niemand. Ändern dürfen
# dieselben, das Bearbeiten in den ersten 24 Stunden, Rückfragen und Nachbearbeitung bleiben also, wie sie sind.
#
# Stand in Produktion (scripts/patienten-pruefen.py, 15.12.2026): patients List, View und Update
# „@request.auth.organization_id = organization_id“ (greift auch OHNE Anmeldung bei Protokollen ohne Organisation,
# und für deaktivierte, abgelaufene Konten und Teilnehmende); Delete „@request.auth.supervisor = true ||
# @request.auth.role = "mpg"“ (ohne Organisationsprüfung: löscht Protokolle jeder Organisation); access_logs Create
# ohne Anmeldung (alter Weg der Seite /p/:code; damit ließen sich fremde Codes mit erfundenen Fehlversuchen sperren).
#
# Aufruf auf dem Server (erst die Hooks kopieren und PocketBase neu starten, docs/pocketbase-regeln.md,
# „Patientenzugang“, „Regeln (Punkt 2)“):
#   cd /opt/responda-quelle && git pull
#   python3 scripts/patienten-regeln.py                       zeigt nur, was es täte (alt → neu, wörtlich)
#   python3 scripts/patienten-regeln.py anwenden              Sicherung in eine neue Datei, dann Regeln setzen
#   python3 scripts/patienten-regeln.py zurueck <Sicherung>   nur zurück, was seitdem niemand anders geändert hat
#
# 1. Prüft, dass users die Felder hat, auf die sich die Regeln beziehen (organization_id, role, supervisor, disabled,
#    expires_at); sonst ändert es nichts.
# 2. Prüft, ob der Patientenzugang über den Server läuft (POST /api/responda/patientenzugang mit ungültigem Code:
#    404 MIT „grund“). Nur dann schließt es das Anlegen in access_logs (der Server schreibt das Zugangsprotokoll
#    selbst); sonst (auch bei 429) bleibt genau diese Regel stehen.
#    Dazu patients: payload (JSON) und absender_status; ohne sie sähe der Verfasser sein eigenes Protokoll nicht mehr.
# 3. Ändert eine Regel nur, wenn sie (bis auf Leerzeichen) genau den Stand aus Produktion hat oder die erste Fassung
#    dieses Skripts (19.12.2026, jedes Mitglied liest alles) oder die zweite (25.12.2026, ohne Sanitätsdienst); sonst ACHTUNG, und sie bleibt stehen. patients.createRule bleibt öffentlich bis nach dem 31.01.2027 (alte App-Stände legen direkt an,
#    docs/pocketbase-regeln.md, „Öffentliche Formulare: später schließen“).
# 4. Sichert vor dem ersten Ändern die bisherigen Werte in ~/patienten-regeln-vorher-<Zeit>.json (neue Datei, nie
#    überschrieben; Ordner: RESPONDA_SICHERUNG).
# Zeigt nie Inhalte von Protokollen, nur Regeln und Zahlen. Gesperrt heißt null (Schloss), nie "" (das hieße öffentlich).
import getpass, json, os, sys, time, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
SICHERUNG = os.environ.get("RESPONDA_SICHERUNG", os.path.expanduser("~"))
TOKEN = ""
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]

# ── Regeln (wörtlich in docs/pocketbase-regeln.md, „Patientenzugang“, „Regeln (Punkt 2)“) ─────────────────────

AKTIV = '@request.auth.id != "" && @request.auth.disabled != true && (@request.auth.expires_at = "" || @request.auth.expires_at > @now)'
MITGLIED = '@request.auth.role != "teilnehmer"'
MIT_ORG = '@request.auth.organization_id != ""'
ORG = 'organization_id = @request.auth.organization_id'
KONTO = f"{AKTIV} && {MITGLIED} && {MIT_ORG} && {ORG}"
# Berechtigte in Patienten, wie die Leseregel von access_logs und der Anlass „protokoll_neu“ (pb_hooks/push-regeln.js)
BERECHTIGT = '@request.auth.supervisor = true || @request.auth.role = "admin" || @request.auth.permissions.patienten = true || (@request.auth.temp_permissions.patienten.until ~ " " && @request.auth.temp_permissions.patienten.until > @now)'
# Mannschaft und Verfasser wie istMeinProtokoll in src/lib/formular/absender.ts. Die Kennungen setzt nur der Server
# (pb_hooks/formular-regeln.js, besatzungAufloesen); den Verfasser glaubt die Regel nur, wenn das Feld
# absender_status (setzt nur der Server) dasselbe sagt. Solange es auf die Unterschrift wartet, liest es auch, wer
# unterschreiben soll, bis „Das war ich nicht“ (zurückweisen kann nur sie selbst). Ein fehlendes JSON-Feld ist für
# PocketBase null, nicht "": „… = ""“ träfe dort nie, „… != ""“ immer.
MANNSCHAFT = 'payload.mannschaft.tf.id = @request.auth.id || payload.mannschaft.m1.id = @request.auth.id || payload.mannschaft.m2.id = @request.auth.id || payload.mannschaft.m3.id = @request.auth.id'
VERFASSER = 'payload.absender.id = @request.auth.id && payload.absender.status = absender_status && (absender_status = "bestaetigt" || absender_status = "nicht_bestaetigt" || (absender_status = "ausstehend" && payload.absender.zurueckgewiesen.id != @request.auth.id))'
# Nur im Sanitätsdienst: wer am Fall mitgeschrieben hat (Owner, 25.12.2026, „wie in der Notaufnahme“). Die Liste der
# Kennungen setzt nur der Server beim Abschluss (pb_hooks/sanitaet-server.js), normale Protokolle haben sie nicht. „~“
# sucht im Text der Liste; Kennungen haben feste 15 Zeichen. Bis wann sie ändern, regelt pb_hooks/formular.pb.js.
SCHREIBER = 'payload.sanitaetsdienst.schreiber ~ @request.auth.id'
LESEN = f"{KONTO} && ({BERECHTIGT} || {MANNSCHAFT} || {SCHREIBER} || ({VERFASSER}))"
# Zweite Fassung (25.12.2026, vor dem Nachtragen im Sanitätsdienst)
LESEN_OHNE_SCHREIBER = f"{KONTO} && ({BERECHTIGT} || {MANNSCHAFT} || ({VERFASSER}))"

# Lesen und Ändern: Berechtigte in Patienten, Mannschaft und Verfasser (Owner, 25.12.2026).
# Ändern ohne die Organisation zu wechseln; Löschen nur der Supervisor in der eigenen Organisation.
# access_logs anlegen nur noch der Server (pb_hooks/patientenzugang.pb.js).
ZIEL = {
    "patients": {
        "listRule": LESEN,
        "viewRule": LESEN,
        "updateRule": f"{LESEN} && @request.body.organization_id:isset = false",
        "deleteRule": f"{KONTO} && @request.auth.supervisor = true",
    },
    "access_logs": {
        "createRule": None,
    },
}

# Stand in Produktion (Ausgabe von scripts/patienten-pruefen.py, 15.12.2026): nur von diesen Werten aus ändert das Skript
PROD = {
    "patients": {
        "listRule": '@request.auth.organization_id = organization_id',
        "viewRule": '@request.auth.organization_id = organization_id',
        "updateRule": '@request.auth.organization_id = organization_id',
        "deleteRule": '@request.auth.supervisor = true || @request.auth.role = "mpg"',
    },
    "access_logs": {
        "createRule": '@request.body.organization_id != "" && @request.body.access_code != "" && (@request.body.event = "granted" || @request.body.event = "dob_failed" || @request.body.event = "locked" || @request.body.event = "expired")',
    },
}

# Erste Fassung dieses Skripts (19.12.2026): jedes aktive Mitglied liest und ändert alle Protokolle der Organisation
PUNKT2 = {
    "patients": {
        "listRule": KONTO,
        "viewRule": KONTO,
        "updateRule": f"{KONTO} && @request.body.organization_id:isset = false",
    },
}

# Zweite Fassung (25.12.2026, Mannschaft und Verfasser, noch ohne Mitschreibende im Sanitätsdienst): auch von dort aus
OHNE_SCHREIBER = {
    "patients": {
        "listRule": LESEN_OHNE_SCHREIBER,
        "viewRule": LESEN_OHNE_SCHREIBER,
        "updateRule": f"{LESEN_OHNE_SCHREIBER} && @request.body.organization_id:isset = false",
    },
}

USERS_FELDER = ["organization_id", "role", "supervisor", "disabled", "expires_at", "permissions", "temp_permissions"]
PATIENTS_FELDER = {"organization_id": "", "payload": "json", "absender_status": ""}


# ── Verbindung ────────────────────────────────────────────────────────────────────────────────────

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
def zeige(t): print("           " + t)


def anmelden():
    global TOKEN
    mail = os.environ.get("RESPONDA_SUPERUSER") or input("Superuser-E-Mail: ").strip()
    pw = os.environ.get("RESPONDA_SUPERUSER_PASSWORT") or getpass.getpass("Passwort: ")
    s, d = anfrage("POST", "/api/collections/_superusers/auth-with-password", {"identity": mail, "password": pw})
    if s != 200 or not d.get("token"):
        print("Anmeldung fehlgeschlagen (" + str(s) + "), nichts geändert."); sys.exit(1)
    TOKEN = d["token"]


def sammlung(name):
    s, d = anfrage("GET", "/api/collections/" + urllib.parse.quote(name))
    return d if s == 200 else None


def feldnamen(c):
    return {f.get("name") for f in (c.get("fields") or c.get("schema") or []) if f.get("name")}


def zahl(name, filt):
    s, d = anfrage("GET", "/api/collections/" + name + "/records?perPage=1&skipTotal=0&fields=id&filter=" + urllib.parse.quote(filt))
    return d.get("totalItems") if s == 200 else None


# ── Rechnung ──────────────────────────────────────────────────────────────────────────────────────

def norm(regel):
    """Regel ohne Leerzeichen außerhalb von Anführungszeichen (None bleibt None): „bis auf Leerzeichen gleich“."""
    if regel is None: return None
    aus, q, i = [], "", 0
    while i < len(regel):
        ch = regel[i]
        if q:
            aus.append(ch)
            if ch == "\\" and i + 1 < len(regel):
                aus.append(regel[i + 1]); i += 2; continue
            if ch == q: q = ""
        elif ch in "\"'":
            q = ch; aus.append(ch)
        elif not ch.isspace():
            aus.append(ch)
        i += 1
    return "".join(aus)


def gleich(a, b):
    return norm(a) == norm(b)


def aus_ohne_schreiber(regeln):
    """Steht in patients die zweite Fassung (25.12.2026, ohne Mitschreibende im Sanitätsdienst)?"""
    return all(gleich(regeln.get(k), v) for k, v in OHNE_SCHREIBER["patients"].items())


def aus_punkt2(regeln):
    """Steht in patients die erste Fassung (19.12.2026)?"""
    return all(gleich(regeln.get(k), v) for k, v in PUNKT2["patients"].items())


def wie(regel):
    if regel is None: return "gesperrt (null)"
    if regel.strip() == "": return "ÖFFENTLICH (leer)"
    return regel


def plan(da, hook_ok):
    """Was zu setzen ist: ({sammlung: {regel: neu}}, {sammlung: {regel: alt}}), dazu Ausgabe je Regel."""
    setzen, vorher = {}, {}
    for name, ziel in ZIEL.items():
        c = da.get(name)
        if not c:
            warn(name + " gibt es nicht, nicht angefasst"); continue
        for k, soll in ziel.items():
            alt = c.get(k)
            titel = name + "." + k
            if gleich(alt, soll):
                ok(titel + ": schon so"); continue
            if not gleich(alt, PROD[name][k]) and not any(gleich(alt, f.get(name, {}).get(k, PROD[name][k])) for f in (PUNKT2, OHNE_SCHREIBER)):
                warn(titel + ": weicht vom Stand in Produktion ab, nicht angefasst. Heute: " + wie(alt))
                zeige("Ziel: " + wie(soll) + " (von Hand vergleichen, docs/pocketbase-regeln.md, „Regeln (Punkt 2)“)")
                continue
            if name == "access_logs" and k == "createRule" and not hook_ok:
                warn(titel + ": bleibt stehen, solange der Patientenzugang über den Server nicht sicher läuft (Abschnitt 2). "
                     "Sonst ließe sich kein Zugangsprotokoll mehr schreiben.")
                continue
            ok(titel + ": zu setzen")
            zeige("alt: " + wie(alt))
            zeige("neu: " + wie(soll))
            setzen.setdefault(name, {})[k] = soll
            vorher.setdefault(name, {})[k] = alt
    return setzen, vorher


def sicherungsdatei():
    stamm = os.path.join(SICHERUNG, "patienten-regeln-vorher-" + time.strftime("%Y%m%d-%H%M%S"))
    datei, n = stamm + ".json", 1
    while os.path.exists(datei): datei, n = stamm + "-" + str(n) + ".json", n + 1
    return datei


def setzen_mit_sicherung(setzen, vorher):
    """Erst die Sicherung (neue Datei, open 'x'), dann je Sammlung ein PATCH. Ohne Sicherung ändert es nichts."""
    datei = sicherungsdatei()
    inhalt = dict(vorher)
    inhalt["_gesetzt"] = setzen
    inhalt["_zeit"] = time.strftime("%Y-%m-%d %H:%M:%S")
    try:
        with open(datei, "x") as f: json.dump(inhalt, f, ensure_ascii=False, indent=1)
    except Exception as e:
        warn("Sicherung nicht geschrieben (" + str(e) + "). Nichts geändert."); sys.exit(1)
    ok("gesichert in " + datei)
    for name, regeln in setzen.items():
        s, d = anfrage("PATCH", "/api/collections/" + name, regeln)
        if s == 200: neu(name + ": " + ", ".join(regeln) + " gesetzt")
        else: warn(name + ": nicht gesetzt: " + json.dumps(d, ensure_ascii=False)[:400])
    return datei


def hook_pruefen():
    """Patientenzugang über den Server: (läuft, Text). Nur 404 MIT „grund“ zählt (ungültiger Code)."""
    s, d = anfrage("POST", "/api/responda/patientenzugang", {"code": "x"}, mit_token=False)
    if s == 404 and isinstance(d, dict) and d.get("grund"):
        return True, "läuft (ungültiger Code: 404 mit „grund“)"
    if s == 429:
        return False, "antwortet 429 (zu viele Anfragen von hier). In 10 Minuten erneut starten."
    return False, ("antwortet " + str(s) + " ohne „grund“: Hook nicht geladen. Kopieren: cp /opt/responda-quelle/pb_hooks/patientenzugang*.js "
                   "/opt/pb_hooks/ und PocketBase neu starten.")


def verweis_probe():
    """Lehnt der Hook Filter über Verweise ab (400, grund „patientenpfad“)? Ohne Anmeldung, nur Kennungen."""
    filt = urllib.parse.quote('patients_via_organization_id.id != ""')
    s, d = anfrage("GET", "/api/collections/organizations/records?perPage=1&fields=id&filter=" + filt, mit_token=False)
    return s == 400 and isinstance(d, dict) and d.get("grund") == "patientenpfad"


def wer_liest():
    """Nur Zahlen: Wie viele Protokolle hängen nach dem Setzen allein an den Berechtigten?"""
    alle = zahl("patients", 'id != ""')
    mann = " || ".join(f'payload.mannschaft.{p}.id > ""' for p in ("tf", "m1", "m2", "m3"))
    verf = '(payload.absender.id > "" && payload.absender.status = absender_status && absender_status != "" && absender_status != "ohne_unterschrift")'
    mit = zahl("patients", f"{mann} || {verf}")
    if alle is None or mit is None:
        warn("Zahlen nicht lesbar (patients)"); return
    ok(f"{alle} Protokolle: {mit} mit verknüpfter Mannschaft oder Verfasser, {alle - mit} danach nur für Berechtigte in Patienten")
    if alle - mit: zeige("(ältere oder ohne Konto geschriebene; auch bisher zeigte Unitas sie niemandem in der eigenen Liste)")
    n = zahl("users", 'disabled != true && role != "teilnehmer" && (supervisor = true || role = "admin" || permissions.patienten = true)')
    if n is not None: (ok if n else warn)(f"{n} aktive Konten mit dauerhaftem Zugang zu Patienten (Recht, Leitung oder Supervisor, alle Organisationen)")


# ── Zurück ────────────────────────────────────────────────────────────────────────────────────────

def zurueck(datei):
    """Regeln aus der Sicherung zurück, aber nur, wo heute noch steht, was das Skript gesetzt hat."""
    anmelden()
    try:
        with open(datei) as f: alt = json.load(f)
    except Exception as e:
        print("Sicherung nicht lesbar: " + str(e)); sys.exit(1)
    gesetzt = alt.get("_gesetzt") or {}
    for name, regeln in alt.items():
        if name.startswith("_") or not isinstance(regeln, dict): continue
        c = sammlung(name)
        if c is None:
            warn(name + ": nicht lesbar, nicht angefasst."); continue
        body = {}
        for k, vorher in regeln.items():
            jetzt = c.get(k)
            soll = (gesetzt.get(name) or {}).get(k, (ZIEL.get(name) or {}).get(k))
            if gleich(jetzt, vorher):
                ok(name + "." + k + ": steht schon so")
            elif gleich(jetzt, soll):
                body[k] = vorher
            else:
                warn(name + "." + k + ": seitdem von jemand anderem geändert, nicht angefasst. Heute: " + wie(jetzt))
        if not body: continue
        s, d = anfrage("PATCH", "/api/collections/" + name, body)
        if s == 200: neu(name + ": " + ", ".join(body) + " zurück")
        else: warn(name + ": nicht zurück: " + json.dumps(d, ensure_ascii=False)[:300])


# ── Ablauf ────────────────────────────────────────────────────────────────────────────────────────

def main():
    if len(sys.argv) == 3 and sys.argv[1] == "zurueck":
        zurueck(sys.argv[2]); return
    anwenden = len(sys.argv) == 2 and sys.argv[1] == "anwenden"
    if len(sys.argv) > 1 and not anwenden:
        print("Aufruf: patienten-regeln.py [anwenden | zurueck <sicherung.json>]"); sys.exit(2)
    anmelden()
    print("Modus: " + ("ANWENDEN" if anwenden else "nur zeigen (liest nur, ändert nichts; zum Setzen: … anwenden)"))

    print("\n1. users: Felder, auf die sich die Regeln beziehen")
    u = sammlung("users")
    if not u:
        warn("users nicht lesbar. Nichts geändert."); sys.exit(1)
    fehlt = [f for f in USERS_FELDER if f not in feldnamen(u)]
    if fehlt:
        warn("users ohne " + ", ".join(fehlt) + ": Die Regeln griffen dann still nicht. Nichts geändert.")
        sys.exit(1)
    ok(", ".join(USERS_FELDER) + " da")

    print("\n2. Patientenzugang über den Server (pb_hooks/patientenzugang.pb.js)")
    hook_ok, text = hook_pruefen()
    (ok if hook_ok else warn)(text)
    if verweis_probe(): ok("Filter über Verweise auf Patientendaten abgelehnt (400 patientenpfad)")
    else: warn("Filter über Verweise werden nicht abgelehnt (Hook vor Punkt 2). Kopieren: cp /opt/responda-quelle/pb_hooks/patientenzugang*.js "
               "/opt/pb_hooks/ und PocketBase neu starten. Die Regeln unten helfen dagegen nicht.")

    da = {}
    for name in ZIEL:
        c = sammlung(name)
        if c: da[name] = c
    if "patients" in da:
        arten = {f.get("name"): f.get("type") for f in (da["patients"].get("fields") or da["patients"].get("schema") or [])}
        falsch = [n for n, art in PATIENTS_FELDER.items() if n not in arten or (art and arten[n] != art)]
        if falsch:
            warn("patients ohne " + ", ".join(falsch) + " (payload muss JSON sein, absender_status kommt mit den öffentlichen "
                 "Formularen, docs/pocketbase-regeln.md). Ohne sie sähen Verfasser und Mannschaft nichts mehr. Nichts geändert.")
            sys.exit(1)

    print("\n3. Regeln (nur ändern, wo genau der Stand aus Produktion steht)")
    setzen, vorher = plan(da, hook_ok)
    if "patients" in da:
        ohne = zahl("patients", 'organization_id = ""')
        if ohne: warn(f"{ohne} Protokolle ohne Organisation: danach sieht sie nur noch der Superuser (in PocketBase zuordnen)")
        elif ohne == 0: ok("keine Protokolle ohne Organisation")

        if aus_punkt2(da["patients"]): zeige("(erste Fassung vom 19.12.2026 gefunden, wird enger)")
        if aus_ohne_schreiber(da["patients"]): zeige("(Fassung vom 25.12.2026 gefunden, dazu kommt, wer im Sanitätsdienst mitgeschrieben hat)")
        wer_liest()

    print("\n4. Sicherung und Setzen")
    if not setzen:
        ok("nichts zu ändern")
    elif not anwenden:
        ok("würde gesichert in " + sicherungsdatei() + " und dann gesetzt (… anwenden)")
    else:
        datei = setzen_mit_sicherung(setzen, vorher)
        print("\nZurück (nur falls nötig): python3 scripts/patienten-regeln.py zurueck " + datei)

    print("\nFertig." + ("" if anwenden else " Zum Setzen: python3 scripts/patienten-regeln.py anwenden"))
    if anwenden: print("Prüfen: python3 scripts/patienten-pruefen.py")


if __name__ == "__main__":
    main()
