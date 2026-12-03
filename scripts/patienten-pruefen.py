#!/usr/bin/env python3
# Responda: Patientendokumentation am Server prüfen — ÄNDERT NICHTS, liest nur (Owner, 29.11.2026).
#
# Aufruf auf dem Server:
#   cd /opt/responda-quelle && git pull && python3 scripts/patienten-pruefen.py
#
# Zeigt:
# 1. ob der Patientenzugang über den Server läuft (pb_hooks/patientenzugang.pb.js: POST /api/responda/patientenzugang
#    mit einem ungültigen Code antwortet 404 mit „grund“; ohne Hook 404 ohne „grund“),
# 2. die API-Regeln von patients, access_logs und organizations, und für jede, ob sie ohne Anmeldung greift
#    (leer = öffentlich; eine Regel ohne @request.auth gilt auch für Anonyme),
# 3. Zahlen: Protokolle gesamt und mit Zugangscode, Einträge im Zugangsprotokoll — nie Namen oder Inhalte.
# Das ist die Grundlage, um das anonyme Lesen von patients zu schließen (docs/pocketbase-regeln.md,
# „Patientenzugang“). Gesperrt heißt null (Schloss), nie "".
import getpass, json, os, sys, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
TOKEN = ""
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]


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


def anonym(regel):
    """Greift die Regel ohne Anmeldung? None: gesperrt."""
    if regel is None: return False
    if regel.strip() == "": return True
    return "@request.auth" not in regel


def zahl(name, filt):
    s, d = anfrage("GET", "/api/collections/" + name + "/records?perPage=1&fields=id&filter=" + urllib.parse.quote(filt))
    return d.get("totalItems") if s == 200 else None


def main():
    anmelden()
    print("Nur lesen, nichts wird geändert.\n")

    print("1. Patientenzugang über den Server")
    s, d = anfrage("POST", "/api/responda/patientenzugang", {"code": "x"}, mit_token=False)
    if isinstance(d, dict) and d.get("grund"): ok("läuft (pb_hooks/patientenzugang.pb.js)")
    else: warn(f"antwortet {s} ohne „grund“: Hook nicht geladen. Kopieren: cp /opt/responda-quelle/pb_hooks/patientenzugang*.js /opt/pb_hooks/ und PocketBase neu starten.")

    print("\n2. Regeln")
    for name in ("patients", "access_logs", "organizations"):
        s, c = anfrage("GET", "/api/collections/" + name)
        if s != 200: warn(name + ": nicht lesbar (" + str(s) + ")"); continue
        print("  " + name + ":")
        for k in REGELN:
            r = c.get(k)
            zustand = "gesperrt (null)" if r is None else ("ÖFFENTLICH (leer)" if r.strip() == "" else ("vermutlich auch OHNE ANMELDUNG (kein @request.auth): " + r if anonym(r) else r))
            print("    " + k.ljust(11) + zustand)
        if name == "patients":
            offen = [k for k in ("listRule", "viewRule", "updateRule", "deleteRule") if anonym(c.get(k))]
            if offen: warn("patients: " + ", ".join(offen) + " greifen ohne Anmeldung. Wer eine Kennung oder einen Suchfilter kennt, liest oder ändert Protokolle. Schließen, sobald der Patientenzugang über den Server läuft (Punkt 2).")
            else: ok("patients: Lesen, Ändern und Löschen nur mit Anmeldung")
        if name == "access_logs":
            felder = {f["name"]: f for f in c.get("fields", [])}
            fehlt = [n for n in ("access_code", "patient_id", "patient_name", "organization_id", "event", "user_agent") if n not in felder]
            if fehlt: warn("access_logs ohne " + ", ".join(fehlt) + ": Der Server kann Versuche nicht eintragen und prüft dann kein Geburtsdatum (503).")
            ev = felder.get("event")
            if ev and ev.get("type") == "select":
                fehlen = [w for w in ("granted", "dob_failed", "locked", "expired") if w not in (ev.get("values") or [])]
                if fehlen: warn("access_logs.event ist eine Auswahl ohne " + ", ".join(fehlen) + ": bitte ergänzen, sonst scheitert das Eintragen (503).")
                else: ok("access_logs.event: Auswahl mit granted, dob_failed, locked, expired")
            # Diese Felder setzt der Server manchmal leer (nie einen Namen, bei Sperre mehrerer Protokolle keine Kennung)
            leer = [n for n in ("patient_id", "patient_name", "organization_id", "user_agent") if (felder.get(n) or {}).get("required")]
            if leer: warn("access_logs: " + ", ".join(leer) + " ist Pflicht, der Server setzt es manchmal leer (patient_name immer). Pflicht abschalten, sonst 503.")
            elif not fehlt: ok("access_logs: Felder passen")
        if name == "access_logs" and anonym(c.get("createRule")):
            warn("access_logs: Anlegen ohne Anmeldung (alter Weg der Seite /p/:code). Mit dem Zugang über den Server schreibt der Server selbst; dann schließen.")

    print("\n3. Zahlen (keine Inhalte)")
    n = zahl("patients", 'id != ""')
    m = zahl("patients", 'payload ~ \'"access_code":"\'')
    a = zahl("access_logs", 'id != ""')
    info("Protokolle: " + str(n) + ", davon mit Zugangscode: " + str(m))
    info("Einträge im Zugangsprotokoll: " + str(a))
    print("\nFertig. Bitte die Ausgabe von Abschnitt 2 schicken; daraus entsteht das Schließen des anonymen Lesens.")


if __name__ == "__main__":
    main()
