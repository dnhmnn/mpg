#!/usr/bin/env python3
# Responda: Ausbildungen und Lernbar prüfen (Owner, 23.11.2026: „Ausbildungen ist vermutlich nicht multi-tenant-fähig,
# eine Benachrichtigung für eine Organisation wird allen angezeigt“; Durchsicht 03.12.2026).
# Aufruf auf dem Server:  cd /opt/responda-quelle && git pull && python3 scripts/ausbildungen-pruefen.py
#
# Ändert nichts. Zeigt für jede Sammlung ausbildungen_* und lernbar_* die Felder (Name, Typ, Ziel einer
# Relation) und die fünf API-Regeln und markiert, was auffällt:
#   OFFEN          Regel leer: jeder, auch ohne Anmeldung
#   ALLE ORGS      Regel erwähnt weder die Organisation noch die eigene Person
#   ALLE SCHREIBEN Anlegen, Ändern oder Löschen ohne „Ausbildungen verwalten“ (jede Person der Organisation)
# Dazu: Stand des Hooks der Einladung (Felder schluessel_hash und status_am, Schutz der Dozenten-Felder), den
# eindeutigen Index auf ausbildungen_termine.einladung_token und die Zahl der Lernbar-Passwörter im Klartext
# (ausbildungen_teilnehmer.lernbar_passwort).
# Zeigt nie Datensätze, Namen, Inhalte oder Passwörter, nur Aufbau, Regeln und Zahlen.
import getpass, json, os, sys, urllib.error, urllib.parse, urllib.request

API = os.environ.get("RESPONDA_API", "https://api.responda.systems").rstrip("/")
TOKEN = ""
REGELN = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]
NAME = {"listRule": "List", "viewRule": "View", "createRule": "Create", "updateRule": "Update", "deleteRule": "Delete"}
SCHREIBEN = {"createRule", "updateRule", "deleteRule"}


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


def bewertung(k, regel):
    """Kurzurteil zu einer Regel (None = nur Superuser). Grob: Die Regeln stehen darunter vollständig."""
    if regel is None: return "gesperrt (nur Superuser)"
    if regel.strip() == "": return "OFFEN: jeder, auch ohne Anmeldung"
    r = regel.replace(" ", "")
    if k in SCHREIBEN and "ausbildungen_manage" not in r and "teilnehmer_id=@request.auth.id" not in r:
        return "ALLE SCHREIBEN: ohne „Ausbildungen verwalten“, jede Person der Organisation"
    if "organization_id" in r or "organisation_id" in r or "organizations_id" in r:
        return "erwähnt die Organisation (genau prüfen, besonders Teile mit ||)"
    if "@request.auth.id" in r and ("=@request.auth.id" in r or "@request.auth.id=" in r.replace("@request.auth.id!=", "")):
        return "bezieht die eigene Person ein (genau prüfen)"
    return "ALLE ORGS: erwähnt die Organisation nicht"


def zahl(sammlung, filt):
    s, d = anfrage("GET", f"/api/collections/{sammlung}/records?perPage=1&fields=id&filter=" + urllib.parse.quote(filt))
    return d.get("totalItems") if s == 200 else None


def main():
    global TOKEN
    mail = input("Superuser-E-Mail: ").strip()
    pw = getpass.getpass("Passwort: ")
    s, d = anfrage("POST", "/api/collections/_superusers/auth-with-password", {"identity": mail, "password": pw})
    if s != 200 or not d.get("token"):
        print("Anmeldung fehlgeschlagen (" + str(s) + ")."); sys.exit(1)
    TOKEN = d["token"]

    s, d = anfrage("GET", "/api/collections?perPage=500")
    if s != 200:
        print("Sammlungen nicht lesbar (" + str(s) + ")."); sys.exit(1)
    alle = d.get("items", [])
    namen_von_id = {c["id"]: c["name"] for c in alle}
    gewaehlt = sorted([c for c in alle if c["name"].startswith("ausbildungen_") or c["name"].startswith("lernbar_")], key=lambda c: c["name"])
    auffaellig = 0
    for c in gewaehlt:
        print("\n== " + c["name"] + " (" + c.get("type", "") + ")")
        felder = []
        for f in c.get("fields", []):
            if f.get("system") or f["name"] in ("id", "created", "updated"): continue
            t = f.get("type", "")
            if t == "relation": t += "→" + namen_von_id.get(f.get("collectionId", ""), "?")
            if f.get("hidden"): t += " (versteckt)"
            felder.append(f["name"] + ":" + t)
        print("   Felder: " + ", ".join(felder))
        for k in REGELN:
            regel = c.get(k)
            urteil = bewertung(k, regel)
            if urteil.startswith("OFFEN") or urteil.startswith("ALLE"): auffaellig += 1
            zeile = "   " + NAME[k].ljust(7) + urteil
            print(zeile)
            if regel is not None and regel.strip():
                print("           " + regel)

    print("\n== Einladungslink")
    s, d = anfrage("GET", "/einladung/fassung", mit_token=False)
    if s == 200 and isinstance(d, dict):
        print(f"   Hook: neuer Stand (Fassung {d.get('fassung')}), Feld schluessel_hash: {'da' if d.get('schluesselfeld') else 'FEHLT'}, "
              f"status_am: {'da' if d.get('status_am') else 'FEHLT'}, push-versand.js: {'neu' if d.get('push_selbst') else 'ALT'}, "
              f"Dozenten-Felder: {'nur Verwaltung' if d.get('verborgen') else 'FÜR ALLE LESBAR (Zwischenstand des Hooks)'}")
        if not d.get("schluesselfeld") or not d.get("push_selbst") or not d.get("status_am") or not d.get("verborgen"): auffaellig += 1
    else:
        s2, _ = anfrage("POST", "/einladung/respond", {}, mit_token=False)
        print("   Hook: " + ("ALTER STAND (ohne /einladung/fassung und /einladung/lesen)" if s2 == 400 else "LÄUFT NICHT"))
        auffaellig += 1

    tu = next((c for c in alle if c["name"] == "ausbildungen_termine_user"), None)
    if tu and not any(f.get("name") == "status_am" for f in tu.get("fields", [])):
        print("\n== ausbildungen_termine_user.status_am FEHLT (anlegen: python3 scripts/ausbildungen-regeln.py anwenden)")
        auffaellig += 1
    te = next((c for c in alle if c["name"] == "ausbildungen_termine"), None)
    if te and any(f.get("name") == "einladung_token" for f in te.get("fields", [])):
        eindeutig = any("idx_ausbildungen_termine_einladung_token" in i for i in (te.get("indexes") or []))
        print("\n== Schlüssel des Einladungslinks: " + ("eindeutig (Index da)" if eindeutig else
              "NICHT EINDEUTIG (Index fehlt; anlegen: python3 scripts/ausbildungen-regeln.py anwenden)"))
        if not eindeutig: auffaellig += 1

    print("\n== Lernbar-Passwörter im Klartext (ausbildungen_teilnehmer.lernbar_passwort)")
    tn = next((c for c in alle if c["name"] == "ausbildungen_teilnehmer"), None)
    if not tn or not any(f.get("name") == "lernbar_passwort" for f in tn.get("fields", [])):
        print("   Feld gibt es nicht")
    else:
        n = zahl("ausbildungen_teilnehmer", 'lernbar_passwort != ""')
        gesamt = zahl("ausbildungen_teilnehmer", 'id != ""')
        print(f"   {n if n is not None else '?'} von {gesamt if gesamt is not None else '?'} Einträgen mit Passwort im Klartext"
              + (" (leeren: python3 scripts/ausbildungen-regeln.py passwoerter-leeren)" if n else ""))
        if n: auffaellig += 1

    print("\n" + (str(auffaellig) + " Stellen auffällig. Diese Ausgabe an Claude schicken (sie enthält keine Daten)." if auffaellig else "Nichts auffällig."))


if __name__ == "__main__":
    main()
