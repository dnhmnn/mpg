#!/usr/bin/env python3
# Responda: Patientendokumentation am Server prüfen — ÄNDERT NICHTS, liest nur (Owner, 29.11.2026; Punkt 2, 19.12.2026; Lesen enger 25.12.2026).
#
# Aufruf auf dem Server:
#   cd /opt/responda-quelle && git pull && python3 scripts/patienten-pruefen.py
#   python3 scripts/patienten-pruefen.py selbsttest     ohne Server: prüft die eigene Rechnung, die Ziel-Regeln aus
#                                                       scripts/patienten-regeln.py und die Liste der Sammlungen im Hook
#
# Zeigt:
# 1. ob der Patientenzugang über den Server läuft (pb_hooks/patientenzugang.pb.js: POST /api/responda/patientenzugang
#    mit einem ungültigen Code antwortet 404 mit „grund“; ohne Hook 404 ohne „grund“) und ob der Hook Filter über
#    Verweise auf Patientendaten ablehnt (Probe ohne Anmeldung: 400 mit grund „patientenpfad“),
# 2. die API-Regeln von patients, access_logs, organizations, patient_docs_nacherfassung und audit_logs, zerlegt an
#    && und || (Klammern und Anführungszeichen beachtet), mit Warnungen: greift ohne Anmeldung, Löschen ohne
#    Organisationsprüfung, Lesen/Ändern ohne disabled, expires_at oder Ausschluss der Teilnehmenden, Randfall leere
#    Organisation (eine Regel „organization_id = @request.auth.organization_id“ ohne @request.auth.organization_id != ""
#    gibt Protokolle ohne Organisation jedem, dessen Konto auch keine hat — ohne Anmeldung jedem),
# 3. den Aufbau: Typ von organization_id in patients, patient_docs_nacherfassung, access_logs, audit_logs, Relationen
#    von und zu ihnen und Sichten (view), deren Abfrage sie nennt, samt deren Regeln,
# 4. Zahlen: Protokolle gesamt, mit Zugangscode, ohne Organisation; Zugangsprotokoll gesamt und alte Einträge mit
#    Namen (patient_name, alter Weg der Seite /p/:code); Protokolle, deren payload als Text gespeichert ist (kommen
#    trotz fields ganz an); Nacherfassungen und Audit-Einträge — nie Namen oder Inhalte.
# Gesperrt heißt null (Schloss), nie "".
import getpass, importlib.util, json, os, re, sys, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
TOKEN = ""
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]
HIER = os.path.dirname(os.path.abspath(__file__))
# Sammlungen mit Patientendaten (wie PATIENTEN_SAMMLUNGEN und PATIENTEN_PRAEFIXE in pb_hooks/patientenzugang-regeln.js)
GESCHUETZT = ["patients", "access_logs", "patient_docs_nacherfassung", "audit_logs"]
PRAEFIXE = ["sanitaet_"]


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
def warn(t): print("  ACHTUNG  " + t)
def info(t): print("  " + t)


def anmelden():
    global TOKEN
    mail = os.environ.get("RESPONDA_SUPERUSER") or input("Superuser-E-Mail: ").strip()
    pw = os.environ.get("RESPONDA_SUPERUSER_PASSWORT") or getpass.getpass("Passwort: ")
    s, d = anfrage("POST", "/api/collections/_superusers/auth-with-password", {"identity": mail, "password": pw})
    if s != 200 or not d.get("token"):
        print("Anmeldung fehlgeschlagen (" + str(s) + ")."); sys.exit(1)
    TOKEN = d["token"]


def regeln_skript():
    """scripts/patienten-regeln.py (ZIEL, PROD, norm); None, wenn nicht lesbar."""
    try:
        sys.dont_write_bytecode = True
        spec = importlib.util.spec_from_file_location("patienten_regeln", os.path.join(HIER, "patienten-regeln.py"))
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return m
    except Exception:
        return None


# ── Regeln zerlegen ───────────────────────────────────────────────────────────────────────────────

def norm(regel):
    """Regel ohne Leerzeichen außerhalb von Anführungszeichen (None bleibt None)."""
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


def teile(regel, op):
    """Regel an op („&&“ oder „||“) auf oberster Ebene teilen; Klammern und Text in Anführungszeichen bleiben ganz."""
    aus, tiefe, q, start, i = [], 0, "", 0, 0
    while i < len(regel):
        ch = regel[i]
        if q:
            if ch == "\\": i += 2; continue
            if ch == q: q = ""
        elif ch in "\"'": q = ch
        elif ch == "(": tiefe += 1
        elif ch == ")": tiefe -= 1
        elif tiefe == 0 and regel.startswith(op, i):
            aus.append(regel[start:i].strip()); i += len(op); start = i; continue
        i += 1
    aus.append(regel[start:].strip())
    return aus


def ohne_klammern(t):
    """Äußere Klammern weg, wenn sie zusammengehören („(a) && (b)“ bleibt)."""
    t = t.strip()
    while t.startswith("(") and t.endswith(")"):
        tiefe, q, i, aussen = 0, "", 0, True
        while i < len(t):
            ch = t[i]
            if q:
                if ch == "\\": i += 2; continue
                if ch == q: q = ""
            elif ch in "\"'": q = ch
            elif ch == "(": tiefe += 1
            elif ch == ")":
                tiefe -= 1
                if tiefe == 0 and i < len(t) - 1: aussen = False; break
            i += 1
        if not aussen: break
        t = t[1:-1].strip()
    return t


def verlangt(regel, atom_ok):
    """Gilt in jedem Fall, in dem die Regel greift, eine Bedingung, für die atom_ok(Bedingung ohne Leerzeichen) wahr ist?
    Gesperrt (None) verlangt alles, leer nichts."""
    if regel is None: return True
    r = ohne_klammern(regel)
    if not r: return False
    oder = teile(r, "||")
    if len(oder) > 1: return all(verlangt(x, atom_ok) for x in oder)
    und = teile(r, "&&")
    if len(und) > 1: return any(verlangt(x, atom_ok) for x in und)
    return atom_ok(norm(r))


ANMELDUNG = re.compile(r'^@request\.auth\.(id!=(""|\'\')|\w+=true|\w+="[^"]+"|\w+=\'[^\']+\'|\w+!=(""|\'\'))$')
def braucht_anmeldung(a): return bool(ANMELDUNG.match(a))
def org_pruefung(a): return a in ("organization_id=@request.auth.organization_id", "@request.auth.organization_id=organization_id")
def mit_org(a): return a in ('@request.auth.organization_id!=""', "@request.auth.organization_id!=''", 'organization_id!=""', "organization_id!=''")
def nicht_deaktiviert(a): return a in ("@request.auth.disabled!=true", "@request.auth.disabled=false")
def ablauf(a): return "@request.auth.expires_at" in a
def ohne_teilnehmende(a): return a in ('@request.auth.role!="teilnehmer"', "@request.auth.role!='teilnehmer'")


def beteiligt_oder_berechtigt(a):
    """Bindet die Bedingung an die Person selbst (Mannschaft, Verfasser, Mitschreibende im Sanitätsdienst) oder an ein Recht in Patienten?"""
    return a in ("@request.auth.supervisor=true", '@request.auth.role="admin"', "@request.auth.permissions.patienten=true",
                 "@request.auth.temp_permissions.patienten.until>@now", "payload.absender.id=@request.auth.id", "payload.sanitaetsdienst.schreiber~@request.auth.id") \
        or a in tuple(f"payload.mannschaft.{p}.id=@request.auth.id" for p in ("tf", "m1", "m2", "m3"))


def befund(name, regeln):
    """Warnungen zu den Regeln einer Sammlung mit Patientendaten: [(art, text)] (art: ok oder warn)."""
    aus = []
    lesen = ["listRule", "viewRule", "updateRule"]
    for k in lesen + ["deleteRule"]:
        r = regeln.get(k)
        if r is None: continue
        if r.strip() == "":
            aus.append(("warn", f"{name}.{k} ist ÖFFENTLICH (leer)")); continue
        if not verlangt(r, braucht_anmeldung):
            aus.append(("warn", f"{name}.{k} greift auch ohne Anmeldung" + (" (bei Datensätzen ohne Organisation)" if verlangt(r, org_pruefung) else "")))
        if not verlangt(r, org_pruefung):
            aus.append(("warn", f"{name}.{k} ohne Organisationsprüfung: " + ("löscht" if k == "deleteRule" else "trifft") + " Datensätze jeder Organisation"))
        if k in lesen:
            fehlt = [t for t, f in (("disabled", nicht_deaktiviert), ("expires_at", ablauf), ("teilnehmer", ohne_teilnehmende)) if not verlangt(r, f)]
            if fehlt: aus.append(("warn", f"{name}.{k} ohne Prüfung von " + ", ".join(fehlt) + " (deaktivierte, abgelaufene Konten oder Teilnehmende)"))
    return aus


def leer_org_offen(regeln):
    """Regeln mit Organisationsprüfung, die Datensätze ohne Organisation trotzdem herausgeben (Randfall leere Organisation)."""
    return [k for k in ("listRule", "viewRule", "updateRule", "deleteRule")
            if regeln.get(k) is not None and regeln.get(k).strip() != "" and verlangt(regeln.get(k), org_pruefung)
            and not verlangt(regeln.get(k), mit_org)]


def nur_mit_anmeldung(regeln):
    return all(regeln.get(k) is None or (regeln.get(k).strip() != "" and verlangt(regeln.get(k), braucht_anmeldung))
               for k in ("listRule", "viewRule", "updateRule", "deleteRule"))


def anonym(regel):
    """Greift die Regel ohne Anmeldung? None: gesperrt."""
    if regel is None: return False
    if regel.strip() == "": return True
    return not verlangt(regel, braucht_anmeldung)


def geschuetzt_name(n):
    n = (n or "").lower()
    return n in GESCHUETZT or any(n.startswith(p) for p in PRAEFIXE)


def nennt_geschuetzt(sql, namen):
    woerter = set(re.findall(r"[a-z0-9_]+", (sql or "").lower()))
    return any(w in namen or any(w.startswith(p) for p in PRAEFIXE) for w in woerter)


# ── Mit Server ────────────────────────────────────────────────────────────────────────────────────

def zahl(name, filt):
    s, d = anfrage("GET", "/api/collections/" + name + "/records?perPage=1&skipTotal=0&fields=id&filter=" + urllib.parse.quote(filt))
    return d.get("totalItems") if s == 200 else None


def payload_als_text():
    """Zahl der Protokolle, deren payload als Text gespeichert ist (doppelt kodiert). Die kommen trotz fields ganz an
    (PocketBase wählt payload.einsatz_nr nur in Objekten aus). Liest nur payload.einsatz_nr, zeigt nichts davon."""
    n, seite = 0, 1
    while True:
        s, d = anfrage("GET", f"/api/collections/patients/records?perPage=200&page={seite}&skipTotal=0&fields=id,payload.einsatz_nr")
        if s != 200: return None
        n += sum(1 for r in d.get("items", []) if isinstance(r.get("payload"), str))
        if seite >= (d.get("totalPages") or 1): return n
        seite += 1


def alle_sammlungen():
    s, d = anfrage("GET", "/api/collections?perPage=500")
    if s != 200: return []
    return d.get("items") or []


def felder(c):
    return c.get("fields") or c.get("schema") or []


def regeln_zeigen(name, c):
    print("  " + name + ":")
    for k in REGELN:
        r = c.get(k)
        if r is None: zustand = "gesperrt (null)"
        elif r.strip() == "": zustand = "ÖFFENTLICH (leer)"
        elif anonym(r): zustand = "auch OHNE ANMELDUNG: " + r
        else: zustand = r
        print("    " + k.ljust(11) + zustand)


def main():
    anmelden()
    print("Nur lesen, nichts wird geändert.\n")
    R = regeln_skript()

    print("1. Patientenzugang über den Server")
    s, d = anfrage("POST", "/api/responda/patientenzugang", {"code": "x"}, mit_token=False)
    route = isinstance(d, dict) and bool(d.get("grund"))
    if route: ok("läuft (pb_hooks/patientenzugang.pb.js)")
    elif s == 429: warn("antwortet 429 (zu viele Anfragen von hier); in 10 Minuten erneut")
    else: warn(f"antwortet {s} ohne „grund“: Hook nicht geladen. Kopieren: cp /opt/responda-quelle/pb_hooks/patientenzugang*.js /opt/pb_hooks/ und PocketBase neu starten.")
    s, d = anfrage("GET", "/api/collections/organizations/records?perPage=1&fields=id&filter=" + urllib.parse.quote('patients_via_organization_id.id != ""'), mit_token=False)
    probe = s == 400 and isinstance(d, dict) and d.get("grund") == "patientenpfad"
    if probe: ok("Filter über Verweise auf Patientendaten abgelehnt (400 patientenpfad)")
    else: warn(f"Filter über Verweise nicht abgelehnt ({s}): Hook vor Punkt 2. Kopieren wie oben und PocketBase neu starten.")

    alle = alle_sammlungen()
    nach_id = {c.get("id"): c for c in alle}
    nach_name = {c.get("name"): c for c in alle}

    print("\n2. Regeln")
    zahlen = {}
    for name in ("patients", "access_logs", "organizations", "patient_docs_nacherfassung", "audit_logs"):
        c = nach_name.get(name)
        if not c:
            s, c = anfrage("GET", "/api/collections/" + name)
            if s != 200: (warn if name in ("patients", "access_logs") else info)(name + ": nicht da oder nicht lesbar (" + str(s) + ")"); continue
        regeln_zeigen(name, c)
        if name == "organizations":
            if anonym(c.get("listRule")) or anonym(c.get("viewRule")):
                info("organizations ist ohne Anmeldung lesbar; Filter über Verweise sperrt der Hook (Abschnitt 1)")
            continue
        regeln = {k: c.get(k) for k in REGELN}
        for art, text in befund(name, regeln): (ok if art == "ok" else warn)(text)
        offen = leer_org_offen(regeln)
        if offen and "organization_id" in {f.get("name") for f in felder(c)}:
            n = zahl(name, 'organization_id = ""')
            zahlen[name + "_ohne_org"] = n
            (warn if n != 0 else info)(f"{name}: " + ", ".join(offen) + " ohne @request.auth.organization_id != \"\" (Randfall leere "
                                       + f"Organisation): {n if n is not None else '?'} Datensätze ohne Organisation")
        if name == "patients":
            if nur_mit_anmeldung(regeln): ok("patients: Lesen, Ändern und Löschen nur mit Anmeldung")
            if R and all(norm(regeln.get(k)) == norm(v) for k, v in R.ZIEL["patients"].items()):
                ok("patients: Regeln wie in scripts/patienten-regeln.py (Punkt 2; lesen nur Verfasser, Mannschaft und Berechtigte)")
            elif R and R.aus_punkt2(regeln):
                warn("patients: erste Fassung vom 19.12.2026, noch liest jedes Mitglied alle Protokolle der Organisation. "
                     "Enger setzen: python3 scripts/patienten-regeln.py anwenden")
            elif R and all(norm(regeln.get(k)) == norm(v) for k, v in R.PROD["patients"].items()):
                warn("patients: noch der Stand vor Punkt 2. Setzen: python3 scripts/patienten-regeln.py anwenden")
        if name == "access_logs":
            fs = {f["name"]: f for f in felder(c)}
            fehlt = [n for n in ("access_code", "patient_id", "patient_name", "organization_id", "event", "user_agent") if n not in fs]
            if fehlt: warn("access_logs ohne " + ", ".join(fehlt) + ": Der Server kann Versuche nicht eintragen und prüft dann kein Geburtsdatum (503).")
            ev = fs.get("event")
            if ev and ev.get("type") == "select":
                fehlen = [w for w in ("granted", "dob_failed", "locked", "expired") if w not in (ev.get("values") or [])]
                if fehlen: warn("access_logs.event ist eine Auswahl ohne " + ", ".join(fehlen) + ": bitte ergänzen, sonst scheitert das Eintragen (503).")
                else: ok("access_logs.event: Auswahl mit granted, dob_failed, locked, expired")
            # Diese Felder setzt der Server manchmal leer (nie einen Namen, bei Sperre mehrerer Protokolle keine Kennung)
            leer = [n for n in ("patient_id", "patient_name", "organization_id", "user_agent") if (fs.get(n) or {}).get("required")]
            if leer: warn("access_logs: " + ", ".join(leer) + " ist Pflicht, der Server setzt es manchmal leer (patient_name immer). Pflicht abschalten, sonst 503.")
            elif not fehlt: ok("access_logs: Felder passen")
            if c.get("createRule") is None: ok("access_logs: Anlegen nur noch über den Server")
            elif anonym(c.get("createRule")):
                warn("access_logs: Anlegen ohne Anmeldung (alter Weg der Seite /p/:code; damit ließen sich fremde Codes mit erfundenen "
                     "Fehlversuchen sperren). Schließen: python3 scripts/patienten-regeln.py anwenden")

    print("\n3. Aufbau: Organisation, Relationen und Sichten")
    namen = {n for n in GESCHUETZT} | {c.get("name", "").lower() for c in alle if geschuetzt_name(c.get("name"))}
    neu = True
    while neu:
        neu = False
        for c in alle:
            n = (c.get("name") or "").lower()
            if c.get("type") == "view" and n not in namen and nennt_geschuetzt(c.get("viewQuery") or (c.get("options") or {}).get("query"), namen):
                namen.add(n); neu = True
    for name in ("patients", "patient_docs_nacherfassung", "access_logs", "audit_logs"):
        c = nach_name.get(name)
        if not c: continue
        f = next((x for x in felder(c) if x.get("name") == "organization_id"), None)
        if not f: warn(name + ": kein Feld organization_id"); continue
        if f.get("type") == "relation":
            ziel = (nach_id.get(f.get("collectionId")) or {}).get("name") or f.get("collectionId")
            info(f"{name}.organization_id: Relation → {ziel} (Rückverweis {name}_via_organization_id; sperrt der Hook)")
        else:
            info(f"{name}.organization_id: {f.get('type')}")
    rel = 0
    for c in alle:
        for f in felder(c):
            if f.get("type") != "relation": continue
            ziel = nach_id.get(f.get("collectionId")) or {}
            quelle, zname = (c.get("name") or ""), (ziel.get("name") or f.get("collectionId") or "")
            if quelle.lower() not in namen and zname.lower() not in namen: continue
            rel += 1
            info(f"Relation {quelle}.{f.get('name')} → {zname}")
            if zname.lower() in namen and quelle.lower() not in namen and (anonym(c.get("listRule")) or anonym(c.get("viewRule"))):
                warn(f"{quelle} ist ohne Anmeldung lesbar und verweist auf {zname}: Wege darüber sperrt der Hook (Abschnitt 1)")
    if not rel: info("keine Relationen von oder zu Sammlungen mit Patientendaten")
    sichten = [c for c in alle if c.get("type") == "view" and (c.get("name") or "").lower() in namen]
    for c in sichten:
        info("Sicht " + c.get("name") + " nennt Patientendaten:")
        regeln_zeigen(c.get("name"), c)
        for art, text in befund(c.get("name"), {k: c.get(k) for k in REGELN}): (ok if art == "ok" else warn)(text)
    if not sichten: info("keine Sicht, deren Abfrage Patientendaten nennt")

    print("\n4. Zahlen (keine Inhalte)")
    n = zahl("patients", 'id != ""')
    m = zahl("patients", 'payload ~ \'"access_code":"\'')
    o = zahlen.get("patients_ohne_org", zahl("patients", 'organization_id = ""'))
    info(f"Protokolle: {n}, davon mit Zugangscode: {m}, ohne Organisation: {o}")
    t = payload_als_text()
    if t: warn(f"{t} Protokolle mit payload als Text (doppelt kodiert): Die Einsatz-Ansicht bekommt sie trotz fields ganz "
               "(die App kürzt sie, übertragen sind sie). Reparieren: payload als Objekt speichern (Owner).")
    elif t == 0: ok("kein Protokoll mit payload als Text")
    a = zahl("access_logs", 'id != ""')
    an = zahl("access_logs", 'patient_name != ""')
    info(f"Einträge im Zugangsprotokoll: {a}, davon alte mit Namen (patient_name): {an}")
    if an: warn(f"{an} alte Einträge im Zugangsprotokoll tragen einen Namen (alter Weg der Seite /p/:code). Der Server schreibt nie einen; "
                "die alten Einträge bleiben bis zur Löschfrist (Owner).")
    for name in ("patient_docs_nacherfassung", "audit_logs"):
        if name not in nach_name: continue
        t = zahl(name, 'id != ""')
        oo = zahlen.get(name + "_ohne_org", zahl(name, 'organization_id = ""') if "organization_id" in {f.get("name") for f in felder(nach_name[name])} else None)
        info(f"{name}: {t}" + (f", ohne Organisation: {oo}" if oo is not None else ""))
    print("\nFertig. Bitte die Ausgabe schicken (keine Inhalte darin).")


# ── Selbsttest (ohne Server) ──────────────────────────────────────────────────────────────────────

def selbsttest():
    fehler, n = [], 0

    def gleich(name, ist, soll):
        nonlocal n
        n += 1
        if ist != soll: fehler.append(f"{name}: {ist!r} statt {soll!r}")

    gleich("norm", norm('a = "x y" && b != \'\''), 'a="x y"&&b!=\'\'')
    gleich("teile &&", teile('a = 1 && (b = 2 || c = 3) && d = "x && y"', "&&"), ["a = 1", "(b = 2 || c = 3)", 'd = "x && y"'])
    gleich("teile ||", teile('a = "x || y" || (b && c)', "||"), ['a = "x || y"', "(b && c)"])
    gleich("teile Escape", teile('a = "x \\" && y" && b', "&&"), ['a = "x \\" && y"', "b"])
    gleich("ohne_klammern", ohne_klammern("((a || b))"), "a || b")
    gleich("ohne_klammern getrennt", ohne_klammern("(a) && (b)"), "(a) && (b)")
    gleich("ohne_klammern Text", ohne_klammern('(a = ")")'), 'a = ")"')

    R = regeln_skript()
    gleich("scripts/patienten-regeln.py lesbar", R is not None, True)
    if R:
        gleich("gleiche Rechnung (norm)", R.norm('x = " a " &&\n y'), norm('x = " a " &&\n y'))
        p, z = R.PROD["patients"], R.ZIEL["patients"]
        # Stand vor Punkt 2: alle Warnungen
        b = [t for _, t in befund("patients", p)]
        gleich("Produktion: Lesen ohne Anmeldung erkannt", any("listRule greift auch ohne Anmeldung" in t for t in b), True)
        gleich("Produktion: Löschen ohne Organisationsprüfung erkannt", any("deleteRule ohne Organisationsprüfung" in t for t in b), True)
        gleich("Produktion: disabled, expires_at, teilnehmer fehlen", any("updateRule ohne Prüfung von disabled, expires_at, teilnehmer" in t for t in b), True)
        gleich("Produktion: leere Organisation offen", leer_org_offen(p), ["listRule", "viewRule", "updateRule"])
        gleich("Produktion: nicht nur mit Anmeldung", nur_mit_anmeldung(p), False)
        gleich("Produktion: access_logs anonym anlegen", anonym(R.PROD["access_logs"]["createRule"]), True)
        # Ziel: keine Warnung
        gleich("Ziel: keine Warnung", befund("patients", z), [])
        gleich("Ziel: leere Organisation geschützt", leer_org_offen(z), [])
        gleich("Ziel: nur mit Anmeldung", nur_mit_anmeldung(z), True)
        gleich("Ziel: Löschen nur Supervisor", verlangt(z["deleteRule"], lambda a: a == "@request.auth.supervisor=true"), True)
        gleich("Ziel: Ändern ohne Organisationswechsel", verlangt(z["updateRule"], lambda a: a == "@request.body.organization_id:isset=false"), True)
        gleich("Ziel: access_logs nur über den Server", R.ZIEL["access_logs"]["createRule"], None)
        gleich("Ziel: patients.createRule unverändert", "createRule" in z, False)
        # Lesen und Ändern nur Berechtigte, Mannschaft, Verfasser (Owner, 25.12.2026)
        for k in ("listRule", "viewRule", "updateRule"):
            gleich("Ziel: " + k + " nur beteiligt oder berechtigt", verlangt(z[k], beteiligt_oder_berechtigt), True)
        gleich("Zweite Fassung: auch schon eng", verlangt(R.OHNE_SCHREIBER["patients"]["listRule"], beteiligt_oder_berechtigt), True)
        gleich("Erste Fassung: jedes Mitglied liest", verlangt(R.PUNKT2["patients"]["listRule"], beteiligt_oder_berechtigt), False)
        gleich("Erste Fassung erkannt", (R.aus_punkt2(R.PUNKT2["patients"]), R.aus_punkt2(z), R.aus_punkt2(p)), (True, False, False))
        # Gegenproben
        gleich("Gegenprobe: oder ohne Anmeldung", verlangt('@request.auth.id != "" || status = "x"', braucht_anmeldung), False)
        gleich("Gegenprobe: role != teilnehmer allein", verlangt('@request.auth.role != "teilnehmer"', braucht_anmeldung), False)
        gleich("Gegenprobe: Text in Anführungszeichen", verlangt('title = "@request.auth.id != \\"\\""', braucht_anmeldung), False)

    try:
        with open(os.path.join(HIER, "..", "pb_hooks", "patientenzugang-regeln.js")) as f: hook = f.read()
        liste = lambda name: re.findall(r'"([^"]+)"', re.search(r"const " + name + r" = \[([^\]]*)\]", hook).group(1))
        gleich("Sammlungen wie im Hook", liste("PATIENTEN_SAMMLUNGEN"), GESCHUETZT)
        gleich("Präfixe wie im Hook", liste("PATIENTEN_PRAEFIXE"), PRAEFIXE)
    except Exception as e:
        fehler.append("pb_hooks/patientenzugang-regeln.js nicht lesbar: " + str(e)[:100])

    if fehler:
        print("selbsttest: FEHLER")
        for f in fehler: print("  " + f)
        sys.exit(1)
    print(f"selbsttest: {n} Prüfungen bestanden")


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "selbsttest": selbsttest()
    elif len(sys.argv) > 1: print("Aufruf: patienten-pruefen.py [selbsttest]"); sys.exit(2)
    else: main()
