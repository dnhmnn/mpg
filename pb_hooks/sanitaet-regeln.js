// ERZEUGT aus src/lib/sanitaet/ mit „npm run sanitaet-regeln“. Nicht von Hand ändern.
//
// Rechenkern des Sanitätsdienstes für den Server: dieselben Quellen wie in der App. Der Hook lädt die Datei im
// Handler mit require(`${__hooks}/sanitaet-regeln.js`). Eingaben sind einfache Objekte (JSON-Kopien), nie Records.
// Erklärungen stehen in den Quellen.
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/lib/sanitaet/server.ts
var server_exports = {};
__export(server_exports, {
  ANWESEND: () => ANWESEND,
  AUSWERTUNG_AB: () => AUSWERTUNG_AB,
  BESTAETIGT_ALS: () => BESTAETIGT_ALS,
  CODE_LAENGE: () => CODE_LAENGE,
  CODE_ZEICHEN: () => CODE_ZEICHEN,
  FALL_ZEITEN: () => FALL_ZEITEN,
  FASSUNG: () => FASSUNG,
  FELDER: () => FELDER,
  GESPERRT: () => GESPERRT,
  GLEICH_MIN: () => GLEICH_MIN,
  GRENZEN: () => GRENZEN,
  GRUND_TEXTE: () => GRUND_TEXTE,
  LAENGEN: () => LAENGEN,
  LISTEN_STATUS: () => LISTEN_STATUS,
  MODUL_BRAUCHT: () => MODUL_BRAUCHT,
  MODUL_ID: () => MODUL_ID,
  NICHT_ABGESCHLOSSEN: () => NICHT_ABGESCHLOSSEN,
  OHNE_STUFE: () => OHNE_STUFE,
  PLATZ_ARTEN: () => PLATZ_ARTEN,
  ROLLEN: () => ROLLEN,
  STAENDE: () => STAENDE,
  STAMMFELDER: () => STAMMFELDER,
  STUFEN: () => STUFEN,
  STUFEN_IDS: () => STUFEN_IDS,
  VERBLEIB: () => VERBLEIB,
  VERWALTUNG: () => VERWALTUNG,
  WEG: () => WEG,
  ZEITEN_AB: () => ZEITEN_AB,
  ablehnen: () => ablehnen,
  abschlussPruefen: () => abschlussPruefen,
  abschlussUebernehmen: () => abschlussUebernehmen,
  aehnlicheFaelle: () => aehnlicheFaelle,
  alterPasst: () => alterPasst,
  alterText: () => alterText,
  amLesen: () => amLesen,
  anWenPflicht: () => anWenPflicht,
  anfragen: () => anfragen,
  angabenAendern: () => angabenAendern,
  angekommen: () => angekommen,
  ankunftMs: () => ankunftMs,
  arbeiteteDamals: () => arbeiteteDamals,
  arbeitsdatenLoeschbar: () => arbeitsdatenLoeschbar,
  auffaellig: () => auffaellig,
  aufnehmen: () => aufnehmen,
  ausgangName: () => ausgangName,
  austragen: () => austragen,
  auswerten: () => auswerten,
  auswertungFertig: () => auswertungFertig,
  beenden: () => beenden,
  beendenZurueck: () => beendenZurueck,
  beginnMs: () => beginnMs,
  beginnen: () => beginnen,
  belegtVon: () => belegtVon,
  belegung: () => belegung,
  bestaetigt: () => bestaetigt,
  bestaetigtAls: () => bestaetigtAls,
  bildschirmGilt: () => bildschirmGilt,
  bildschirmName: () => bildschirmName,
  codeGilt: () => codeGilt,
  codeSauber: () => codeSauber,
  codeText: () => codeText,
  darfAbschliessen: () => darfAbschliessen,
  darfAuswertung: () => darfAuswertung,
  darfFall: () => darfFall,
  darfStandorte: () => darfStandorte,
  darfZiele: () => darfZiele,
  dauerMs: () => dauerMs,
  dauerText: () => dauerText,
  dienstEnde: () => dienstEnde,
  dienstRaum: () => dienstRaum,
  dienste: () => dienste,
  dienstzeit: () => dienstzeit,
  dienstzeiten: () => dienstzeiten,
  dokuLeer: () => dokuLeer,
  dokuWertePruefen: () => dokuWertePruefen,
  einschaetzen: () => einschaetzen,
  einstellungenLesen: () => einstellungenLesen,
  einstellungenSpeichern: () => einstellungenSpeichern,
  eintrag: () => eintrag,
  eintragGilt: () => eintragGilt,
  eintragen: () => eintragen,
  endeAendern: () => endeAendern,
  endeHinweis: () => endeHinweis,
  erinnerung: () => erinnerung,
  faelleFuerGeraet: () => faelleFuerGeraet,
  faelligTexte: () => faelligTexte,
  fallAnsicht: () => fallAnsicht,
  fallFuerGeraet: () => fallFuerGeraet,
  fehlend: () => fehlend,
  freihalten: () => freihalten,
  gehaltenFuer: () => gehaltenFuer,
  geschriebenDazu: () => geschriebenDazu,
  gezaehlt: () => gezaehlt,
  haltBelegt: () => haltBelegt,
  helferKurz: () => helferKurz,
  initialenAus: () => initialenAus,
  initialenSauber: () => initialenSauber,
  istAnwesend: () => istAnwesend,
  istDraussen: () => istDraussen,
  istLaufend: () => istLaufend,
  jahrSpanne: () => jahrSpanne,
  jahrSumme: () => jahrSumme,
  jahrVon: () => jahrVon,
  leereWerte: () => leereWerte,
  leererWert: () => leererWert,
  mehrereTage: () => mehrereTage,
  minderjaehrig: () => minderjaehrig,
  mitschreibende: () => mitschreibende,
  modulGebucht: () => modulGebucht,
  nachgesehen: () => nachgesehen,
  nachgesehenZurueck: () => nachgesehenZurueck,
  nachweisLoeschbar: () => nachweisLoeschbar,
  naechsteNummer: () => naechsteNummer,
  nameFuerBildschirm: () => nameFuerBildschirm,
  nein: () => nein3,
  nichtDa: () => nichtDa,
  notieren: () => notieren,
  offen: () => offen,
  offeneZugeordnete: () => offeneZugeordnete,
  ohneEinschaetzung: () => ohneEinschaetzung,
  ortTruppAendern: () => ortTruppAendern,
  orteLesen: () => orteLesen,
  ortePruefen: () => ortePruefen,
  personAus: () => personAus,
  personenImDienst: () => personenImDienst,
  pinSauber: () => pinSauber,
  plaetzeAendern: () => plaetzeAendern,
  plaetzeKopieren: () => plaetzeKopieren,
  plaetzeLesen: () => plaetzeLesen,
  plaetzePruefen: () => plaetzePruefen,
  platzArtName: () => platzArtName,
  platzName: () => platzName,
  platzPruefen: () => platzPruefen,
  protokollTitel: () => protokollTitel,
  protokollWerte: () => protokollWerte,
  rolleAendern: () => rolleAendern,
  rolleVon: () => rolleVon,
  sanitaetSchluessel: () => sanitaetSchluessel,
  signaturPruefen: () => signaturPruefen,
  standAendern: () => standAendern,
  standName: () => standName,
  stelleBeenden: () => stelleBeenden,
  stelleEnde: () => stelleEnde,
  stelleEroeffnen: () => stelleEroeffnen,
  stelleOffen: () => stelleOffen,
  stelleWechseln: () => stelleWechseln,
  stornieren: () => stornieren,
  stufeInfo: () => stufeInfo,
  stufeLesen: () => stufeLesen,
  stufeRang: () => stufeRang,
  stufeText: () => stufeText,
  stufeWort: () => stufeWort,
  tafel: () => tafel,
  tafelFuerBildschirm: () => tafelFuerBildschirm,
  tafelZeile: () => tafelZeile,
  truppAuswahl: () => truppAuswahl,
  truppLesen: () => truppLesen,
  verbleibInfo: () => verbleibInfo,
  verbleibPruefen: () => verbleibPruefen,
  verlaufKurz: () => verlaufKurz,
  verlegen: () => verlegen,
  vieleZugleich: () => vieleZugleich,
  vonDraussen: () => vonDraussen,
  vorbelegungAus: () => vorbelegungAus,
  wartendeSortiert: () => wartendeSortiert,
  wartezeit: () => wartezeit,
  wegFuerProtokoll: () => wegFuerProtokoll,
  wegKurz: () => wegKurz,
  wegStand: () => wegStand,
  werteErgaenzen: () => werteErgaenzen,
  wertePruefen: () => wertePruefen,
  zeitBerichtigen: () => zeitBerichtigen,
  zeitMelden: () => zeitMelden,
  zeitenAbgleich: () => zeitenAbgleich,
  zeitenNachziehen: () => zeitenNachziehen,
  zielStand: () => zielStand,
  zuUeberfuehren: () => zuUeberfuehren,
  zugangVon: () => zugangVon,
  zugriffSchreiben: () => zugriffSchreiben,
  zustaendigSetzen: () => zustaendigSetzen
});
module.exports = __toCommonJS(server_exports);

// src/lib/sanitaet/typen.ts
var GRENZEN = {
  /** Ziel-Wartezeit je Stufe, Minuten (nur technische Grenzen, keine Empfehlung) */
  ZIEL_MIN: 0,
  ZIEL_MAX: 480,
  /** Takt der Nachsichtung, „in Behandlung“ und „Beobachtung“, Minuten */
  TAKT_MIN: 5,
  TAKT_MAX: 240,
  /** Ersteinschätzung binnen, Minuten */
  ERST_MIN: 1,
  ERST_MAX: 60,
  MANV_MIN: 2,
  MANV_MAX: 500,
  /** Zugang nach dem Ende der Stelle */
  NACH_ENDE_MIN: 60,
  /** Zugang nach dem Ende, solange dort noch jemand anwesend ist */
  UEBERZIEHEN_H: 12,
  NACHLAUF_H: 24,
  NACHLAUF_FAELLE: 10,
  /** Verlängern durch die Leitung der Stelle: je Schritt, insgesamt ab Beginn */
  VERLAENGERN_SCHRITT_H: 4,
  VERLAENGERN_MAX_H: 24,
  /** Längste Dauer einer Stelle überhaupt (Führung, Leitung) */
  STELLE_MAX_TAGE: 7,
  HINWEIS_ENDE_MIN: 30,
  /** „Ankunft um …“ höchstens so weit zurück */
  ANKUNFT_RUECK_H: 3,
  /** Uhr eines Geräts darf so viel vorgehen */
  UHR_VOR_MIN: 2,
  /** Ohne Netz erfasst: höchstens so alt */
  NACHTRAG_H: 24,
  /** „Nachgesehen“ zurücknehmen */
  RUECKGAENGIG_MIN: 10,
  DIENSTLISTE_VORAUS_TAGE: 60,
  NAME_SICHTBAR_S: 30,
  ZUGRIFF_FENSTER_MIN: 10,
  AEHNLICH_H: 24,
  AEHNLICH_MAX: 3,
  UEBERFUEHREN_H: 24,
  ARBEITSDATEN_TAGE: 30,
  ZUGRIFFE_TAGE: 365,
  PLAETZE_MAX: 80,
  BEREICHE_MAX: 12,
  /** Orte je Standort für Außeneinsatz und Personen in einem Trupp */
  ORTE_MAX: 40,
  TRUPP_MAX: 8,
  ALTER_JAHRE_MAX: 130,
  ALTER_MONATE_MAX: 36,
  /** Code zum Koppeln eines Bildschirms */
  CODE_MIN: 10,
  BILDSCHIRME_MAX: 6,
  PIN_VERSUCHE: 5,
  PIN_SPERRE_MIN: 15,
  /** Zeichen im JSON; zusammen unter 1 MB, der Grenze eines JSON-Felds in PocketBase */
  DOKU_ZEICHEN: 3e5,
  SIGNATUR_ZEICHEN: 2e5,
  VERLAUF_ZEICHEN: 2e5
};
var LAENGEN = {
  STELLE: 80,
  BEREICH: 40,
  PLATZ: 20,
  NAME: 100,
  INITIALEN: 4,
  KENNZEICHEN: 20,
  BESCHWERDE: 120,
  NOTIZ: 500,
  GRUND: 300,
  AN_WEN: 120,
  MANV_TEXT: 200,
  PERSON_NAME: 200,
  ORT: 40,
  ORT_GENAU: 120
};
var STAENDE = [
  { id: "draussen", name: "Außeneinsatz" },
  { id: "wartet", name: "Wartet" },
  { id: "behandlung", name: "In Behandlung" },
  { id: "beobachtung", name: "Beobachtung" },
  { id: "transport", name: "Wartet auf Transport" },
  { id: "beendet", name: "Beendet" },
  { id: "storniert", name: "Storniert" }
];
var ANWESEND = ["wartet", "behandlung", "beobachtung", "transport"];
var PLATZ_ARTEN = [
  { id: "liege", name: "Liege" },
  { id: "stuhl", name: "Stuhl" },
  { id: "beobachtung", name: "Beobachtung" },
  { id: "sonstiges", name: "Sonstiges" }
];
var ROLLEN = ["helfer", "leitung"];
var LISTEN_STATUS = ["angefragt", "aktiv", "abgelehnt", "ausgetragen", "entzogen"];
var BESTAETIGT_ALS = ["fuehrung", "admin", "leitung"];

// src/lib/einsatzdoku/typen.ts
var GRENZEN2 = {
  /** So viele Tage nach dem Einsatzbeginn trägt man sich selbst noch ein (Owner 05.12.2026). */
  NACHTRAG_TAGE: 30,
  /** Längster Eintrag „Ich war dabei“ in Stunden; längere Lagen in mehreren Einträgen. */
  MAX_DAUER_H: 24,
  /** So viele Stunden vor dem Einsatzbeginn darf ein Eintrag beginnen (Bereitschaft, Anfahrt). */
  VORLAUF_H: 6,
  /** So viele Minuten darf ein Zeitpunkt in der Zukunft liegen (Uhren gehen verschieden). */
  ZUKUNFT_MIN: 10,
  /** Längste Fahrt in Stunden. */
  FAHRT_MAX_H: 72,
  /** So viele Tage zurück trägt man eine Fahrt ohne „Fahrzeuge verwalten“ ein. */
  FAHRT_NACHTRAG_TAGE: 30,
  /** Längste Strecke einer Fahrt in km. */
  MAX_KM_FAHRT: 2e3,
  /** So lange nach dem Abschluss ändert man die eigene Fahrt noch direkt, danach nur als Korrektur. */
  KORREKTUR_FENSTER_H: 24,
  /** Größter Kilometerstand. */
  KM_MAX: 9999999,
  /** Höchstens so viele Minuten unter Atemschutz je Eintrag. */
  ATEMSCHUTZ_MAX_MIN: 600,
  /** Höchstens so viele Minuten Pumpenlaufzeit je Fahrt. */
  PUMPE_MAX_MIN: 1440,
  /** Getankt höchstens so viele Liter Kraftstoff bzw. AdBlue je Fahrt. */
  TANK_MAX_L: 1e3,
  ADBLUE_MAX_L: 200,
  /** Höchstens so viele Einträge im Verlauf (die neuesten bleiben). */
  VERLAUF_MAX: 50,
  /** Reihenfolge der Fahrzeuge 0 bis so viel. */
  REIHENFOLGE_MAX: 999,
  /** Standortprüfung (Owner 10.12.2026): Radius eines Standorts in Metern, kleinster, größter, Vorgabe. */
  GEO_RADIUS_MIN: 50,
  GEO_RADIUS_MAX: 5e3,
  GEO_RADIUS_VORGABE: 300,
  /** Höchstens so viele Standorte je Organisation. */
  GEO_STANDORTE_MAX: 10,
  /** Die Genauigkeit des Geräts zählt höchstens mit so vielen Metern zum Radius. */
  GEO_GENAUIGKEIT_MAX: 100,
  /** Höchstens so viele Fahrzeuge an einem Einsatz (FE2, Probealarm, von Hand). */
  ALARM_FAHRZEUGE_MAX: 30,
  /** So viele Tage um die Alarmzeit gilt dieselbe Nummer als derselbe Einsatz. */
  ALARM_GLEICH_TAGE: 60,
  /** Ein Alarm, der mehr als so viele Tage zurückliegt, wird nicht angenommen. */
  ALARM_ALT_TAGE: 30,
  /**
   * Bremse des Alarm-Eingangs: Fenster in Minuten; Meldungen je Schlüssel (schon bekannte zählen nicht; Durchsicht
   * 11.12.2026: FE2 meldet je Einsatzmittel, bei Unwetter viele); Probealarme je Supervisor; falsche Schlüssel aller
   * Absender zusammen (ein Zähler, damit der Speicher nicht je Absender wächst).
   */
  ALARM_BREMSE_MIN: 10,
  ALARM_BREMSE_SCHLUESSEL: 300,
  ALARM_BREMSE_ABSENDER: 30,
  ALARM_BREMSE_FALSCH: 30,
  /** Höchstens so viele Merker herausgenommener automatischer Fahrten je Einsatz. */
  MERKER_MAX: 100
};
var LAENGEN2 = {
  NUMMER: 60,
  STICHWORT: 60,
  BEMERKUNG: 300,
  PRUEF_GRUND: 300,
  PERSON_NAME: 200,
  ZWECK: 120,
  FAHRT_BEMERKUNG: 500,
  KM_HINWEIS: 200,
  KORREKTUR_GRUND: 200,
  FAHRZEUG_NAME: 40,
  FUNKRUFNAME: 60,
  KENNZEICHEN: 15,
  STANDORT: 120,
  FAHRZEUG_BEMERKUNG: 300,
  MANGEL_MIN: 3,
  MANGEL_MAX: 1e3,
  MANGEL_NOTIZ: 1e3,
  STRASSE: 120,
  HAUSNUMMER: 15,
  PLZ: 10,
  ORT: 80,
  ORTSTEIL: 80,
  OBJEKT: 120,
  ORT_ZUSATZ: 200,
  ADRESSE_ALT: 500,
  LAGE: 4e3,
  MASSNAHMEN: 4e3,
  /** Name eines Standorts der Standortprüfung */
  GEO_NAME: 60,
  /** Stichwort aus FE2 am Einsatz */
  ALARM_STICHWORT: 200,
  /** Ein Fahrzeug aus FE2 als Text */
  ALARM_FAHRZEUG: 60,
  /** Schlüssel des FE2-Eingangs (Zeichen) */
  SCHLUESSEL: 32
};

// src/lib/einsatzdoku/text.ts
var LEERRAUM = /[ \t\n\r\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g;
function txt(x) {
  if (typeof x === "string") return x;
  if (typeof x === "number") return Number.isFinite(x) ? String(x) : "";
  if (typeof x === "boolean") return String(x);
  return "";
}
function einzeilig(x) {
  return txt(x).replace(LEERRAUM, " ").trim();
}
function mehrzeilig(x) {
  return txt(x).replace(/\r\n?/g, "\n").trim();
}
function wahr(x) {
  return x === true || x === "true";
}
function nummerSauber(roh) {
  return einzeilig(roh).slice(0, LAENGEN2.NUMMER).trim();
}
function kennungOk(x, leerErlaubt = false) {
  const s = txt(x);
  return leerErlaubt && s === "" || /^[a-z0-9]{15}$/.test(s);
}
function hat(o, feld) {
  return !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, feld) && o[feld] !== void 0;
}

// src/lib/sanitaet/stufen.ts
var STUFEN = [
  { id: "rot", wort: "Sofort", farbname: "rot", farbe: "#c4161c", schrift: "#ffffff" },
  { id: "orange", wort: "Sehr dringend", farbname: "orange", farbe: "#ef7d1a", schrift: "#1a0e08" },
  { id: "gelb", wort: "Dringend", farbname: "gelb", farbe: "#f5c518", schrift: "#1a0e08" },
  { id: "gruen", wort: "Normal", farbname: "grün", farbe: "#1a7a3a", schrift: "#ffffff" },
  { id: "blau", wort: "Nicht dringend", farbname: "blau", farbe: "#1c5fb8", schrift: "#ffffff" }
];
var STUFEN_IDS = STUFEN.map((s) => s.id);
var OHNE_STUFE = "Ersteinschätzung offen";
function stufeInfo(x) {
  const id = txt(x);
  return STUFEN.find((s) => s.id === id) || null;
}
function stufeLesen(x) {
  const s = stufeInfo(x);
  return s ? s.id : "";
}
function stufeWort(x) {
  const s = stufeInfo(x);
  return s ? s.wort : OHNE_STUFE;
}
function stufeText(x) {
  const s = stufeInfo(x);
  return s ? s.wort + " · " + s.farbname : OHNE_STUFE;
}
function stufeRang(x) {
  const s = stufeInfo(x);
  return s ? 1 + STUFEN.indexOf(s) : 0;
}

// src/lib/ausbildungen/zeit.ts
var OHNE_ENDE_MS = 2 * 36e5;
var MUSTER = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*([Zz]|[+-]\d{2}(?::?\d{2})?)?$/;
function istSchaltjahr(j) {
  return j % 4 === 0 && j % 100 !== 0 || j % 400 === 0;
}
function tageImMonat(jahr, monat) {
  if (monat === 2) return istSchaltjahr(jahr) ? 29 : 28;
  return [4, 6, 9, 11].includes(monat) ? 30 : 31;
}
function zeitMs(wert) {
  var _a, _b, _c, _d;
  if (wert instanceof Date) {
    const t2 = wert.getTime();
    return Number.isFinite(t2) ? t2 : null;
  }
  if (typeof wert !== "string") return null;
  const m = MUSTER.exec(wert.trim());
  if (!m) return null;
  const jahr = Number(m[1]), monat = Number(m[2]), tag = Number(m[3]);
  const std = Number((_a = m[4]) != null ? _a : 0), min = Number((_b = m[5]) != null ? _b : 0), sek = Number((_c = m[6]) != null ? _c : 0);
  const ms = Number((((_d = m[7]) != null ? _d : "") + "000").slice(0, 3));
  if (monat < 1 || monat > 12 || tag < 1 || tag > tageImMonat(jahr, monat)) return null;
  if (std > 23 || min > 59 || sek > 59) return null;
  const d = /* @__PURE__ */ new Date(0);
  d.setUTCFullYear(jahr, monat - 1, tag);
  d.setUTCHours(std, min, sek, ms);
  let t = d.getTime();
  const zone = m[8];
  if (zone && zone !== "Z" && zone !== "z") {
    const vz = zone[0] === "-" ? -1 : 1;
    const ziffern = zone.slice(1).replace(":", "");
    const zh = Number(ziffern.slice(0, 2)), zm = ziffern.length > 2 ? Number(ziffern.slice(2, 4)) : 0;
    if (zh > 23 || zm > 59) return null;
    t -= vz * (zh * 60 + zm) * 6e4;
  }
  return Number.isFinite(t) ? t : null;
}
function alsPbZeit(ms) {
  return new Date(ms).toISOString().replace("T", " ");
}

// src/lib/push/regeln.ts
function zwei(n) {
  return (n < 10 ? "0" : "") + n;
}
function letzterSonntag(jahr, monat) {
  const ende = new Date(Date.UTC(jahr, monat + 1, 0));
  return Date.UTC(jahr, monat, ende.getUTCDate() - ende.getUTCDay(), 1);
}
function berlinOffsetMinuten(ms) {
  const jahr = new Date(ms).getUTCFullYear();
  return ms >= letzterSonntag(jahr, 2) && ms < letzterSonntag(jahr, 9) ? 120 : 60;
}
function berlinTeile(ms) {
  const d = new Date(ms + berlinOffsetMinuten(ms) * 6e4);
  const jahr = d.getUTCFullYear();
  const monat = d.getUTCMonth() + 1;
  const tagImMonat = d.getUTCDate();
  const stunde = d.getUTCHours();
  const minute2 = d.getUTCMinutes();
  const wt = d.getUTCDay();
  return {
    tag: jahr + "-" + zwei(monat) + "-" + zwei(tagImMonat),
    jahr,
    monat,
    tagImMonat,
    stunde,
    minute: minute2,
    wochentag: wt === 0 ? 7 : wt,
    minutenImTag: stunde * 60 + minute2
  };
}
function berlinZuUtc(tag, minuten2) {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(String(tag));
  if (!m) return NaN;
  const wand = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + Math.floor(Number(minuten2) || 0) * 6e4;
  const sommer = wand - 120 * 6e4;
  if (berlinOffsetMinuten(sommer) === 120) return sommer;
  const winter = wand - 60 * 6e4;
  if (berlinOffsetMinuten(winter) === 60) return winter;
  return letzterSonntag(new Date(winter).getUTCFullYear(), 2);
}

// src/lib/einsatzdoku/zeit.ts
var MINUTE = 6e4;
var STUNDE = 36e5;
var TAG = 864e5;
function pbZeit(ms) {
  return alsPbZeit(ms);
}
var zwei2 = (n) => String(n).padStart(2, "0");
function jahrGrenzen(jahr) {
  return { von: berlinZuUtc(`${jahr}-01-01`, 0), bis: berlinZuUtc(`${jahr + 1}-01-01`, 0) };
}
function uhrzeitBerlin(ms) {
  const t = berlinTeile(ms);
  return `${zwei2(t.stunde)}:${zwei2(t.minute)}`;
}
function aufFuenfMinuten(ms) {
  return Math.round(ms / (5 * MINUTE)) * 5 * MINUTE;
}

// src/lib/sanitaet/einstellungen.ts
function leereZeiten() {
  return { rot: null, orange: null, gelb: null, gruen: null, blau: null };
}
function leereWerte() {
  return { ziel: leereZeiten(), takt: leereZeiten(), erst: null, behandlung: null, beobachtung: null, manv: null, manv_text: "" };
}
function objekt(x) {
  let v = x;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch (e) {
      return null;
    }
  }
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}
function ganz(x, min, max) {
  if (x === null || x === void 0) return null;
  if (typeof x !== "number" && typeof x !== "string") return NaN;
  const s = einzeilig(x);
  if (s === "") return typeof x === "number" ? NaN : null;
  if (!/^[0-9]{1,4}$/.test(s)) return NaN;
  const n = Number(s);
  return n >= min && n <= max ? n : NaN;
}
var teil = (w, k) => objekt(w[k]) || {};
var FELDER = [
  ...STUFEN.map((s) => ({
    pfad: "ziel." + s.id,
    name: "Wartezeit " + s.wort,
    min: GRENZEN.ZIEL_MIN,
    max: GRENZEN.ZIEL_MAX,
    lesen: (w) => teil(w, "ziel")[s.id],
    setzen: (w, n) => {
      w.ziel[s.id] = n;
    }
  })),
  ...STUFEN.map((s) => ({
    pfad: "takt." + s.id,
    name: "Kontrolle " + s.wort,
    min: GRENZEN.TAKT_MIN,
    max: GRENZEN.TAKT_MAX,
    lesen: (w) => teil(w, "takt")[s.id],
    setzen: (w, n) => {
      w.takt[s.id] = n;
    }
  })),
  { pfad: "erst", name: "Ersteinschätzung binnen", min: GRENZEN.ERST_MIN, max: GRENZEN.ERST_MAX, lesen: (w) => w.erst, setzen: (w, n) => {
    w.erst = n;
  } },
  { pfad: "behandlung", name: "Kontrolle in Behandlung", min: GRENZEN.TAKT_MIN, max: GRENZEN.TAKT_MAX, lesen: (w) => w.behandlung, setzen: (w, n) => {
    w.behandlung = n;
  } },
  { pfad: "beobachtung", name: "Kontrolle in Beobachtung", min: GRENZEN.TAKT_MIN, max: GRENZEN.TAKT_MAX, lesen: (w) => w.beobachtung, setzen: (w, n) => {
    w.beobachtung = n;
  } },
  { pfad: "manv", name: "Hohes Patientenaufkommen ab", min: GRENZEN.MANV_MIN, max: GRENZEN.MANV_MAX, lesen: (w) => w.manv, setzen: (w, n) => {
    w.manv = n;
  } }
];
function wertePruefen(roh) {
  const o = objekt(roh);
  if (!o) return { ok: false, grund: "werte", fehler: "Die Angaben sind nicht lesbar." };
  const w = leereWerte();
  for (const f of FELDER) {
    const n = ganz(f.lesen(o), f.min, f.max);
    if (n !== null && n !== n) {
      const einheit = f.pfad === "manv" ? "Patienten" : "Minuten";
      return { ok: false, grund: f.pfad, fehler: `${f.name}: bitte eine ganze Zahl von ${f.min} bis ${f.max} (${einheit}).` };
    }
    f.setzen(w, n);
  }
  const text = einzeilig(o.manv_text);
  if (text.length > LAENGEN.MANV_TEXT) return { ok: false, grund: "manv_text", fehler: `Der Text für „hohes Patientenaufkommen“ ist zu lang (höchstens ${LAENGEN.MANV_TEXT} Zeichen).` };
  w.manv_text = text;
  return { ok: true, setzen: w };
}
function fehlend(w) {
  const o = objekt(w) || {};
  return FELDER.filter((f) => {
    const n = ganz(f.lesen(o), f.min, f.max);
    return n === null || n !== n;
  }).map((f) => f.name);
}
function auffaellig(w) {
  const aus = [];
  if (!w) return aus;
  const reihen = [["Wartezeit", w.ziel], ["Kontrolle", w.takt]];
  for (const [name, z] of reihen) {
    let vorher = -1;
    for (let i = 0; i < STUFEN_IDS.length; i++) {
      const n = z[STUFEN_IDS[i]];
      if (n === null || n === void 0) continue;
      if (vorher >= 0 && n < z[STUFEN_IDS[vorher]]) aus.push(`${name}: ${STUFEN[vorher].wort} ist länger als ${STUFEN[i].wort}.`);
      vorher = i;
    }
  }
  return aus;
}
function einstellungenLesen(satz) {
  const o = objekt(satz) || {};
  const g = objekt(o.gueltig);
  let gueltig = null;
  if (g) {
    const w = wertePruefen(g.werte);
    if (w.ok && fehlend(w.setzen).length === 0 && txt(g.bestaetigt_von) !== "" && zeitMs(g.bestaetigt_am) !== null) {
      gueltig = { werte: w.setzen, bestaetigt_von: txt(g.bestaetigt_von), bestaetigt_name: txt(g.bestaetigt_name), bestaetigt_am: txt(g.bestaetigt_am) };
    }
  }
  const e = objekt(o.entwurf) ? wertePruefen(o.entwurf) : null;
  return { gueltig, entwurf: e && e.ok ? e.setzen : null };
}
function einstellungenSpeichern(bisher, body, wer, jetzt) {
  const o = objekt(body) || {};
  const w = wertePruefen(hat(o, "werte") ? o.werte : null);
  if (w.ok === false) return w;
  if (o.bestaetigen !== true) return { ok: true, setzen: { gueltig: bisher.gueltig, entwurf: w.setzen } };
  const leer = fehlend(w.setzen);
  if (leer.length) return { ok: false, grund: "unvollstaendig", fehler: `Zum Bestätigen fehlt noch: ${leer.join(", ")}.` };
  return {
    ok: true,
    setzen: { gueltig: { werte: w.setzen, bestaetigt_von: wer.id, bestaetigt_name: einzeilig(wer.name).slice(0, LAENGEN.PERSON_NAME), bestaetigt_am: pbZeit(jetzt) }, entwurf: null }
  };
}

// src/lib/sanitaet/fristen.ts
function istAnwesend(f) {
  return ANWESEND.indexOf(f.stand) >= 0;
}
function istDraussen(f) {
  return f.stand === "draussen";
}
function istLaufend(f) {
  return istAnwesend(f) || istDraussen(f);
}
function vonDraussen(f) {
  return istDraussen(f) || zeitMs(f.los_am) !== null || zeitMs(f.patient_am) !== null;
}
var nieHier = (f) => vonDraussen(f) && zeitMs(f.angekommen_am) === null;
function bisJetzt(x, jetzt) {
  const t = zeitMs(x);
  return t !== null && t <= jetzt + GRENZEN.UHR_VOR_MIN * MINUTE ? t : null;
}
function ankunftMs(f) {
  var _a, _b;
  return (_b = (_a = zeitMs(f.angekommen_am)) != null ? _a : zeitMs(f.ankunft_angegeben)) != null ? _b : zeitMs(f.erfasst_am);
}
function beginnMs(f) {
  var _a, _b;
  return (_b = (_a = zeitMs(f.los_am)) != null ? _a : zeitMs(f.patient_am)) != null ? _b : ankunftMs(f);
}
var minuten = (ms) => Math.max(0, Math.floor(ms / MINUTE));
function wartezeit(f, jetzt) {
  var _a;
  if (nieHier(f)) return null;
  const von = ankunftMs(f);
  if (von === null) return null;
  const beginn = zeitMs(f.behandlung_ab);
  const ende = (_a = zeitMs(f.beendet_am)) != null ? _a : zeitMs(f.storniert_am);
  return minuten((beginn != null ? beginn : istAnwesend(f) ? jetzt : ende != null ? ende : jetzt) - von);
}
function zielStand(f, w, jetzt) {
  const stufe = stufeLesen(f.stufe);
  const ziel = stufe ? w.ziel[stufe] : null;
  const wartet = wartezeit(f, jetzt);
  return {
    ziel,
    wartet,
    ueberschritten: ziel !== null && ziel !== void 0 && wartet !== null && wartet > ziel,
    offen: istAnwesend(f) && zeitMs(f.behandlung_ab) === null
  };
}
function erinnerung(f, w, jetzt) {
  var _a, _b;
  if (!istAnwesend(f)) return null;
  const stufe = stufeLesen(f.stufe);
  let art;
  let takt;
  if (f.stand === "behandlung") {
    art = "behandlung";
    takt = w.behandlung;
  } else if (f.stand === "beobachtung") {
    art = "beobachtung";
    takt = w.beobachtung;
  } else if (stufe) {
    art = "nachsichtung";
    takt = w.takt[stufe];
  } else {
    art = "ersteinschaetzung";
    takt = w.erst;
  }
  if (takt === void 0) takt = null;
  const hier = bisJetzt(f.angekommen_am, jetzt);
  const ankunft = (_a = hier != null ? hier : bisJetzt(f.ankunft_angegeben, jetzt)) != null ? _a : bisJetzt(f.erfasst_am, jetzt);
  let bezug = art === "ersteinschaetzung" ? ankunft : (_b = bisJetzt(f.letzte_sichtung_am, jetzt)) != null ? _b : ankunft;
  if (hier !== null && bezug !== null && bezug < hier) bezug = hier;
  const faellig = takt === null || bezug === null ? null : bezug + takt * MINUTE;
  return { art, takt, bezug, faellig, istFaellig: faellig === null || jetzt >= faellig };
}
function ohneEinschaetzung(f) {
  return istAnwesend(f) && stufeLesen(f.stufe) === "";
}

// src/lib/sanitaet/manv.ts
function vieleZugleich(faelle, w) {
  const wartend = faelle.filter((f) => f.stand === "wartet").length;
  const offen2 = faelle.filter(ohneEinschaetzung).length;
  const ueber = typeof w.manv === "number" && w.manv > 0 && Math.max(wartend, offen2) >= w.manv;
  const zahlen = `Wartebereich ${wartend}, Ersteinschätzung offen ${offen2}`;
  return { ueber, wartend, offen: offen2, text: !ueber ? "" : w.manv_text ? `${w.manv_text} (${zahlen})` : `Viele Patienten zugleich: ${zahlen}` };
}

// src/lib/sanitaet/weg.ts
var WEG = [
  { id: "los", feld: "los_am", name: "Ausgerückt" },
  { id: "patient", feld: "patient_am", name: "Beim Patienten" },
  { id: "unterwegs", feld: "unterwegs_am", name: "Transportbeginn" },
  { id: "angekommen", feld: "angekommen_am", name: "Eingetroffen" }
];
function liste(x) {
  let v = x;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch (e) {
      return [];
    }
  }
  return Array.isArray(v) ? v : [];
}
function truppLesen(x) {
  const aus = [];
  for (const e of liste(x)) {
    if (!e || typeof e !== "object") continue;
    const id = txt(e.id), name = einzeilig(e.name);
    if (id && !aus.some((p) => p.id === id)) aus.push({ id, name });
  }
  return aus;
}
function helferKurz(name) {
  const t = einzeilig(name).split(" ").filter(Boolean);
  if (t.length < 2) return t[0] || "";
  return `${t[0]} ${t[t.length - 1].charAt(0).toUpperCase()}.`;
}
function orteLesen(x) {
  const aus = [];
  for (const e of liste(x)) {
    const o = einzeilig(e);
    if (o && !aus.some((y) => y.toLowerCase() === o.toLowerCase())) aus.push(o);
  }
  return aus.slice(0, GRENZEN.ORTE_MAX);
}
function ortePruefen(roh) {
  if (!Array.isArray(roh)) return { ok: false, grund: "orte", fehler: "Die Orte sind nicht lesbar." };
  const aus = [];
  for (const e of roh) {
    const o = einzeilig(e);
    if (!o) continue;
    if (o.length > LAENGEN.ORT) return { ok: false, grund: "orte", fehler: `Ein Ort hat höchstens ${LAENGEN.ORT} Zeichen.` };
    if (aus.some((y) => y.toLowerCase() === o.toLowerCase())) return { ok: false, grund: "orte", fehler: `Den Ort ${o} gibt es zweimal.` };
    aus.push(o);
  }
  if (aus.length > GRENZEN.ORTE_MAX) return { ok: false, grund: "orte", fehler: `Höchstens ${GRENZEN.ORTE_MAX} Orte.` };
  return { ok: true, setzen: aus };
}
function wegStand(f) {
  for (let i = WEG.length - 1; i >= 0; i--) {
    const ms = zeitMs(f[WEG[i].feld]);
    if (ms !== null) return { id: WEG[i].id, name: WEG[i].name, ms };
  }
  return null;
}
function wegKurz(f) {
  if (!istDraussen(f)) return null;
  const w = wegStand(f);
  return { schritt: w ? w.id : "", seit: w ? uhrzeitBerlin(w.ms) : "", ort: txt(f.ort), trupp: truppLesen(f.trupp).map((p) => helferKurz(p.name)).filter(Boolean).join(", ") };
}
function gehaltenFuer(platzId, faelle) {
  return platzId ? faelle.find((f) => istLaufend(f) && txt(f.halt_platz_id) === platzId && !txt(f.platz_id)) || null : null;
}
function haltBelegt(f, plaetze, faelle) {
  const id = txt(f.halt_platz_id);
  if (id === "") return false;
  const p = plaetze.find((x) => x.id === id);
  return !p || p.gesperrt === true || faelle.some((x) => x.id !== f.id && istLaufend(x) && txt(x.platz_id) === id);
}
function platzName(id, plaetze, sonst) {
  const p = plaetze.find((x) => x.id === txt(id));
  return p ? p.name : sonst;
}
function wegFuerProtokoll(f) {
  if (!vonDraussen(f)) return null;
  return {
    los_am: txt(f.los_am),
    patient_am: txt(f.patient_am),
    unterwegs_am: txt(f.unterwegs_am),
    angekommen_am: txt(f.angekommen_am),
    ort: txt(f.ort),
    ort_genau: txt(f.ort_genau),
    trupp: truppLesen(f.trupp).map((p) => p.name).filter(Boolean)
  };
}

// src/lib/sanitaet/plaetze.ts
function liste2(x) {
  let v = x;
  if (typeof v === "string") {
    if (v.trim() === "") return [];
    try {
      v = JSON.parse(v);
    } catch (e) {
      return null;
    }
  }
  if (v === null || v === void 0) return [];
  return Array.isArray(v) ? v : null;
}
function plaetzeLesen(x) {
  const aus = [];
  for (const e of liste2(x) || []) {
    if (!e || typeof e !== "object") continue;
    const o = e;
    const id = txt(o.id);
    if (!id || aus.some((p) => p.id === id)) continue;
    const art = PLATZ_ARTEN.find((a) => a.id === o.art);
    aus.push({ id, name: einzeilig(o.name), bereich: einzeilig(o.bereich), art: art ? art.id : "sonstiges", gesperrt: o.gesperrt === true });
  }
  return aus;
}
var schluessel = (p) => p.bereich.toLowerCase() + "\n" + p.name.toLowerCase();
function plaetzePruefen(roh, neueId, bisher = []) {
  const l = liste2(roh);
  if (!l) return { ok: false, grund: "plaetze", fehler: "Die Plätze sind nicht lesbar." };
  if (l.length > GRENZEN.PLAETZE_MAX) return { ok: false, grund: "plaetze_zu_viele", fehler: `Höchstens ${GRENZEN.PLAETZE_MAX} Plätze.` };
  const aus = [];
  const bereiche = [];
  for (const e of l) {
    const o = e && typeof e === "object" ? e : {};
    const name = einzeilig(o.name), bereich = einzeilig(o.bereich);
    if (!name) return { ok: false, grund: "platz_name", fehler: "Jeder Platz braucht einen Namen." };
    if (name.length > LAENGEN.PLATZ) return { ok: false, grund: "platz_name", fehler: `Der Name eines Platzes hat höchstens ${LAENGEN.PLATZ} Zeichen.` };
    if (!bereich) return { ok: false, grund: "platz_bereich", fehler: `Platz ${name}: Bitte den Bereich nennen.` };
    if (bereich.length > LAENGEN.BEREICH) return { ok: false, grund: "platz_bereich", fehler: `Der Name eines Bereichs hat höchstens ${LAENGEN.BEREICH} Zeichen.` };
    const art = PLATZ_ARTEN.find((a) => a.id === o.art);
    if (!art) return { ok: false, grund: "platz_art", fehler: `Platz ${name}: Bitte Liege, Stuhl, Beobachtung oder Sonstiges wählen.` };
    const id = txt(o.id);
    const p = { id: bisher.some((b) => b.id === id) && !aus.some((b) => b.id === id) ? id : neueId(), name, bereich, art: art.id, gesperrt: o.gesperrt === true };
    if (aus.some((b) => schluessel(b) === schluessel(p))) return { ok: false, grund: "platz_doppelt", fehler: `Den Platz ${name} gibt es im Bereich ${bereich} zweimal.` };
    if (bereiche.indexOf(bereich.toLowerCase()) < 0) bereiche.push(bereich.toLowerCase());
    if (bereiche.length > GRENZEN.BEREICHE_MAX) return { ok: false, grund: "bereiche_zu_viele", fehler: `Höchstens ${GRENZEN.BEREICHE_MAX} Bereiche.` };
    aus.push(p);
  }
  return { ok: true, setzen: aus };
}
function plaetzeKopieren(vorlage, neueId) {
  return vorlage.map((p) => ({ id: neueId(), name: p.name, bereich: p.bereich, art: p.art, gesperrt: p.gesperrt === true }));
}
function plaetzeAendern(bisher, roh, faelle, neueId) {
  const p = plaetzePruefen(roh, neueId, bisher);
  if (p.ok === false) return p;
  for (const b of bisher) {
    if (!p.setzen.some((x) => x.id === b.id) && belegtVon(b.id, faelle).length) {
      return { ok: false, grund: "platz_belegt", fehler: `Platz ${b.name} ist belegt und lässt sich nicht entfernen.` };
    }
  }
  return p;
}
function belegtVon(platzId, faelle) {
  return platzId ? faelle.filter((f) => istAnwesend(f) && f.platz_id === platzId) : [];
}
function platzPruefen(platzId, fallId, plaetze, faelle) {
  const id = txt(platzId);
  if (id === "") return { ok: true, setzen: { platz_id: "" } };
  const p = plaetze.find((x) => x.id === id);
  if (!p || !kennungOk(id)) return { ok: false, grund: "platz_unbekannt", fehler: "Diesen Platz gibt es an der Stelle nicht mehr." };
  if (p.gesperrt) return { ok: false, grund: "platz_gesperrt", fehler: `Platz ${p.name} ist gesperrt.` };
  const andere = belegtVon(id, faelle).filter((f) => f.id !== fallId);
  if (andere.length) return { ok: false, grund: "platz_belegt", fehler: `Platz ${p.name} ist bereits belegt (Nr. ${andere[0].nummer}).` };
  return { ok: true, setzen: { platz_id: id } };
}
function belegung(plaetze, faelle) {
  const aus = [];
  for (const platz of plaetze) {
    let b = aus.find((x) => x.bereich.toLowerCase() === platz.bereich.toLowerCase());
    if (!b) {
      b = { bereich: platz.bereich, plaetze: [], frei: 0, gehalten: 0, belegt: 0, gesperrt: 0 };
      aus.push(b);
    }
    const drauf = belegtVon(platz.id, faelle);
    const frei = !drauf.length && !platz.gesperrt;
    const halt = frei ? gehaltenFuer(platz.id, faelle) : null;
    b.plaetze.push({ platz, faelle: drauf, frei, halt });
    if (drauf.length) b.belegt++;
    else if (platz.gesperrt) b.gesperrt++;
    else if (halt) b.gehalten++;
    else b.frei++;
  }
  return aus;
}
function platzArtName(x) {
  const a = PLATZ_ARTEN.find((p) => p.id === x);
  return a ? a.name : "Sonstiges";
}

// src/lib/einsatzdoku/rechte.ts
var KEINE = { aktiv: false, zugang: false, fuehrung: false, fahrzeugeVerwalten: false, bericht: false, supervisor: false, leitung: false };
function objekt2(x) {
  let v = x;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch (e) {
      return {};
    }
  }
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function befristetGueltig(eintrag2, jetzt) {
  const bis = objekt2(eintrag2).until;
  if (typeof bis !== "string" || bis.indexOf(" ") < 0) return false;
  const t = zeitMs(bis);
  return t !== null && t > jetzt;
}
function rechteVon(user, jetzt = Date.now()) {
  if (!user || typeof user.id !== "string" || !user.id) return __spreadValues({}, KEINE);
  const ablauf = typeof user.expires_at === "string" ? user.expires_at.trim() : "";
  const ablaufMs = ablauf ? zeitMs(ablauf) : null;
  const aktiv = user.disabled !== true && (ablauf === "" || ablaufMs !== null && ablaufMs > jetzt) && user.role !== "teilnehmer";
  if (!aktiv) return __spreadValues({}, KEINE);
  const perms = objekt2(user.permissions);
  const temp = objekt2(user.temp_permissions);
  const supervisor = user.supervisor === true;
  const leitung = user.role === "admin";
  const recht = (r) => perms[r] === true || befristetGueltig(temp[r], jetzt);
  const fuehrung = supervisor || leitung || recht("einsaetze");
  return {
    aktiv,
    zugang: supervisor || recht("dashboard"),
    fuehrung,
    fahrzeugeVerwalten: supervisor || leitung || recht("fahrzeuge_verwalten"),
    bericht: fuehrung,
    supervisor,
    leitung
  };
}

// src/lib/sanitaet/personen.ts
var MODUL_ID = "sanitaetsdienst";
var MODUL_BRAUCHT = ["einsaetze", "patienten"];
function objekt3(x) {
  let v = x;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch (e) {
      return {};
    }
  }
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function personAus(user, jetzt) {
  const u = user;
  const r = rechteVon(u, jetzt);
  const org = txt(objekt3(user).organization_id);
  if (!r.aktiv || !org) return null;
  const leitung = r.leitung || r.supervisor;
  return {
    id: u.id,
    organization_id: org,
    supervisor: r.supervisor,
    leitung,
    fuehrung: r.fuehrung,
    aerztlich: objekt3(u.permissions).patienten === true || befristetGueltig(objekt3(u.temp_permissions).patienten, jetzt)
  };
}
function modulGebucht(org) {
  let l = objekt3(org).freigeschaltet;
  if (typeof l === "string") {
    try {
      l = JSON.parse(l);
    } catch (e) {
      return false;
    }
  }
  if (!Array.isArray(l)) return false;
  const gebucht = l;
  return [MODUL_ID, ...MODUL_BRAUCHT].every((m) => gebucht.indexOf(m) >= 0);
}
function darfZiele(p) {
  return !!p && (p.leitung || p.aerztlich);
}
function darfStandorte(p) {
  return !!p && (p.leitung || p.fuehrung);
}

// src/lib/einsatzdoku/alarmtext.ts
var LABEL = new RegExp(
  "(^|[^A-Za-zÄÖÜäöüß0-9])(einsatz ?-? ?(?:nummer|nr\\.?)|einsatznr\\.?|e-?nr\\.?|enr|(?:auftrags?|alarm|ereignis|vorgangs?) ?-? ?(?:nummer|nr\\.?)|(?:einsatz|alarm)?stichwort|stichw\\.?|schlagwort|einsatzart|alarm(?:ierungs)?zeit|alarmierung|alarmiert(?: am| um)?|alarm (?:am|um)|einsatzbeginn|einsatzzeit|datum ?\\/ ?uhrzeit|datum und uhrzeit|[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß.\\-]{1,30}) *[:=]",
  "gi"
);

// src/lib/einsatzdoku/einsatz.ts
function istProbe(e) {
  return !!e && typeof e === "object" && txt(e.herkunft) === "probe";
}

// src/lib/sanitaet/zugang.ts
var KEINER = {
  tafel: false,
  namen: false,
  arbeiten: false,
  leiten: false,
  verwalten: false,
  aufsicht: false,
  abschliessen: false,
  nachlauf: [],
  nachlaufMehr: 0,
  nachlaufBis: null,
  grund: "konto"
};
var anwesendAn = (stelleId, faelle) => faelle.some((f) => f.stelle_id === stelleId && istLaufend(f));
function stelleOffen(s, faelle, jetzt) {
  const bis = zeitMs(s.bis);
  if (s.status !== "offen" || bis === null) return false;
  if (jetzt <= bis + GRENZEN.NACH_ENDE_MIN * MINUTE) return true;
  return jetzt <= bis + GRENZEN.UEBERZIEHEN_H * STUNDE && anwesendAn(s.id, faelle);
}
function stelleEnde(s, faelle) {
  var _a;
  const bis = zeitMs(s.bis);
  if (bis === null) return null;
  const frueh = bis + GRENZEN.NACH_ENDE_MIN * MINUTE, spaet = bis + GRENZEN.UEBERZIEHEN_H * STUNDE;
  let ende = frueh;
  if (anwesendAn(s.id, faelle)) ende = spaet;
  else {
    for (const f of faelle) {
      if (f.stelle_id !== s.id) continue;
      const t = (_a = zeitMs(f.beendet_am)) != null ? _a : zeitMs(f.storniert_am);
      if (t !== null) ende = Math.max(ende, Math.min(t, spaet));
    }
  }
  if (s.status !== "offen") {
    const zu = zeitMs(s.beendet_am);
    if (zu !== null) ende = Math.min(ende, zu);
  }
  return ende;
}
function bestaetigt(e) {
  return txt(e.bestaetigt_von) !== "" && BESTAETIGT_ALS.indexOf(e.bestaetigt_als) >= 0;
}
function rolleVon(e) {
  return e.rolle === "leitung" && (e.bestaetigt_als === "fuehrung" || e.bestaetigt_als === "admin") ? "leitung" : "helfer";
}
function wirksam(e, jetzt) {
  const ab = txt(e.wirksam_ab) === "" ? null : zeitMs(e.wirksam_ab);
  if (txt(e.wirksam_ab) !== "" && ab === null) return false;
  return ab === null || ab <= jetzt;
}
function eintragGilt(e, jetzt) {
  return e.status === "aktiv" && bestaetigt(e) && wirksam(e, jetzt);
}
function offeneZugeordnete(personId, faelle) {
  return faelle.filter((f) => (f.zustaendig === personId || f.abschluss_durch === personId) && f.stand !== "storniert" && !txt(f.ueberfuehrt_am)).sort((a, b) => {
    var _a, _b;
    return ((_a = zeitMs(a.erfasst_am)) != null ? _a : 0) - ((_b = zeitMs(b.erfasst_am)) != null ? _b : 0) || (a.id < b.id ? -1 : 1);
  });
}
function warum(l, eigene, offen2) {
  if (!eigene.length) return "nicht_eingetragen";
  if (eigene.some((e) => e.status === "aktiv" && bestaetigt(e))) {
    if (!eigene.some((e) => eintragGilt(e, l.jetzt))) return "noch_nicht";
    return offen2 ? "" : l.stellen.length ? "beendet" : "keine_stelle";
  }
  if (eigene.some((e) => e.status === "ausgetragen" || e.status === "entzogen")) return "ausgetragen";
  return eigene.some((e) => e.status === "angefragt" || e.status === "aktiv") ? "angefragt" : "abgelehnt";
}
function nachlaufVon(l, person, eigene) {
  const keiner = { nachlauf: [], nachlaufMehr: 0, nachlaufBis: null };
  if (!eigene.length || eigene.some((e) => e.status === "entzogen") && !eigene.some((e) => e.status === "aktiv" && bestaetigt(e))) return keiner;
  let stellenEnde = null;
  for (const s of l.stellen) {
    const t = stelleEnde(s, l.faelle);
    if (t !== null && (stellenEnde === null || t > stellenEnde)) stellenEnde = t;
  }
  let ende = null;
  for (const e of eigene) {
    if (!bestaetigt(e)) continue;
    let t = null;
    if (e.status === "aktiv") t = stellenEnde;
    else if (e.status === "ausgetragen") {
      const aus = zeitMs(e.ausgetragen_am);
      t = aus === null || stellenEnde === null ? null : Math.min(aus, stellenEnde);
    }
    if (t === null) continue;
    t = Math.min(t, l.jetzt);
    if (wirksam(e, t) && (ende === null || t > ende)) ende = t;
  }
  if (ende === null) return keiner;
  const bis = ende + GRENZEN.NACHLAUF_H * STUNDE;
  if (l.jetzt > bis) return keiner;
  const alle = offeneZugeordnete(person.id, l.faelle);
  if (!alle.length) return keiner;
  return { nachlauf: alle.slice(0, GRENZEN.NACHLAUF_FAELLE).map((f) => f.id), nachlaufMehr: Math.max(0, alle.length - GRENZEN.NACHLAUF_FAELLE), nachlaufBis: bis };
}
function zugangVon(l) {
  const p = l.person;
  if (!p) return __spreadValues({}, KEINER);
  if (!l.modul) return __spreadProps(__spreadValues({}, KEINER), { grund: "modul" });
  const e = l.einsatz;
  if (!e || !e.id || e.organization_id !== p.organization_id) return __spreadProps(__spreadValues({}, KEINER), { grund: "einsatz" });
  if (istProbe(e)) return __spreadProps(__spreadValues({}, KEINER), { grund: "probe" });
  const stellen = l.stellen.filter((s) => s.organization_id === p.organization_id && s.einsatz_id === e.id);
  const faelle = l.faelle.filter((f) => stellen.some((s) => s.id === f.stelle_id));
  const eigene = l.eintraege.filter((x) => x.user_id === p.id && x.organization_id === p.organization_id && x.einsatz_id === e.id);
  const lage = __spreadProps(__spreadValues({}, l), { stellen, faelle });
  const offen2 = e.status === "aktiv" && stellen.some((s) => stelleOffen(s, faelle, l.jetzt));
  const gueltig = eigene.filter((x) => eintragGilt(x, l.jetzt));
  const imDienst = offen2 && gueltig.length > 0;
  const aufsicht = p.leitung || p.aerztlich;
  const nach = imDienst ? { nachlauf: [], nachlaufMehr: 0, nachlaufBis: null } : nachlaufVon(lage, p, eigene);
  return __spreadProps(__spreadValues({
    // Führung sieht die Tafel laufender Dienste, solange eine Stelle offen ist (auch nach den 12 h, damit jemand aufräumen kann)
    tafel: imDienst || aufsicht || p.fuehrung && stellen.some((s) => s.status === "offen"),
    namen: imDienst || aufsicht,
    arbeiten: imDienst,
    leiten: imDienst && gueltig.some((x) => rolleVon(x) === "leitung") || p.leitung || p.fuehrung,
    verwalten: p.leitung || p.fuehrung,
    aufsicht,
    abschliessen: !p.supervisor && (imDienst || nach.nachlauf.length > 0 || aufsicht)
  }, nach), {
    grund: imDienst ? "" : warum(lage, eigene, offen2)
  });
}
function arbeiteteDamals(l, stelleId, am) {
  const p = l.person, e = l.einsatz;
  if (!p || !l.modul || !e || !e.id || e.organization_id !== p.organization_id || istProbe(e) || am > l.jetzt) return false;
  const s = l.stellen.find((x) => x.id === stelleId && x.organization_id === p.organization_id && x.einsatz_id === e.id);
  const ende = s ? stelleEnde(s, l.faelle) : null;
  if (!s || ende === null || am > ende || s.status !== "offen" && zeitMs(s.beendet_am) === null) return false;
  const eigene = l.eintraege.filter((x) => x.user_id === p.id && x.organization_id === p.organization_id && x.einsatz_id === e.id);
  if (eigene.some((x) => x.status === "entzogen")) return false;
  return eigene.some((x) => {
    if (!bestaetigt(x) || !wirksam(x, am)) return false;
    const aus = zeitMs(x.ausgetragen_am);
    return x.status === "aktiv" || x.status === "ausgetragen" && aus !== null && am <= aus;
  });
}
function darfFall(z, fallId) {
  return z.namen || z.nachlauf.indexOf(fallId) >= 0;
}
function darfAbschliessen(z, personId, f) {
  return z.abschliessen && (z.arbeiten || z.nachlauf.indexOf(f.id) >= 0 || z.aufsicht && f.abschluss_durch === personId);
}
var GRUND_TEXTE = {
  konto: "Dieses Konto hat keinen Zugang zum Sanitätsdienst.",
  modul: "Der Sanitätsdienst ist für diese Organisation nicht freigeschaltet.",
  einsatz: "Diesen Einsatz gibt es nicht.",
  probe: "An einem Probealarm gibt es keine Behandlungsstelle.",
  keine_stelle: "Für diesen Dienst ist noch keine Behandlungsstelle eröffnet.",
  nicht_eingetragen: "Du stehst nicht in der Dienstliste. Frage den Zugang an oder lass dich eintragen.",
  angefragt: "Deine Anfrage wartet auf die Bestätigung.",
  abgelehnt: "Deine Anfrage wurde abgelehnt.",
  ausgetragen: "Du bist aus der Dienstliste ausgetragen.",
  noch_nicht: "Dein Eintrag in der Dienstliste gilt noch nicht.",
  beendet: "Der Dienst ist beendet."
};

// src/lib/sanitaet/stelle.ts
var nein = (grund, fehler) => ({ ok: false, grund, fehler });
function stelleEroeffnen(o) {
  const { body, person, einsatz, jetzt } = o;
  if (!darfStandorte(person)) return nein("recht", "Eine Behandlungsstelle eröffnen Leitung und Führung („Einsätze verwalten“).");
  if (!einsatz || einsatz.organization_id !== person.organization_id) return nein("einsatz", "Diesen Einsatz gibt es nicht.");
  if (istProbe(einsatz)) return nein("probe", "An einem Probealarm gibt es keine Behandlungsstelle.");
  if (einsatz.status !== "aktiv") return nein("einsatz_beendet", "Der Einsatz ist bereits abgeschlossen.");
  if (!o.einstellungen.gueltig) return nein("ziele", "Zuerst muss die ärztliche Leitung die Zielzeiten und Intervalle eintragen und bestätigen.");
  const name = einzeilig(body.name);
  if (!name) return nein("name", "Bitte der Behandlungsstelle einen Namen geben.");
  if (name.length > LAENGEN.STELLE) return nein("name", `Der Name hat höchstens ${LAENGEN.STELLE} Zeichen.`);
  const von = einzeilig(body.von) === "" ? jetzt : zeitMs(body.von);
  const bis = zeitMs(body.bis);
  if (von === null) return nein("von", "Der Beginn ist nicht lesbar.");
  if (bis === null) return nein("bis", "Bitte das geplante Ende des Dienstes angeben.");
  if (bis <= von) return nein("bis", "Das Ende muss nach dem Beginn liegen.");
  if (bis <= jetzt) return nein("bis", "Das Ende liegt in der Vergangenheit.");
  if (bis > von + GRENZEN.STELLE_MAX_TAGE * TAG) return nein("bis", `Eine Behandlungsstelle läuft höchstens ${GRENZEN.STELLE_MAX_TAGE} Tage.`);
  const p = plaetzePruefen(body.plaetze, o.neueId);
  if (p.ok === false) return p;
  return { ok: true, setzen: { organization_id: einsatz.organization_id, einsatz_id: einsatz.id, name, status: "offen", von: pbZeit(von), bis: pbZeit(bis), beendet_am: "", plaetze: p.setzen } };
}
function endeAendern(s, neu, z, jetzt) {
  if (!z.leiten) return nein("recht", "Das Ende ändert die Leitung der Stelle, die Führung oder die Leitung.");
  if (s.status !== "offen") return nein("beendet", "Diese Behandlungsstelle ist bereits beendet.");
  const von = zeitMs(s.von), alt = zeitMs(s.bis), t = zeitMs(neu);
  if (t === null) return nein("bis", "Bitte das geplante Ende des Dienstes angeben.");
  if (von === null || alt === null) return nein("zeit", "Beginn oder Ende der Stelle sind nicht lesbar.");
  if (t <= jetzt || t <= von) return nein("bis", "Das neue Ende muss in der Zukunft liegen.");
  if (t > von + GRENZEN.STELLE_MAX_TAGE * TAG) return nein("bis_grenze", `Eine Behandlungsstelle läuft höchstens ${GRENZEN.STELLE_MAX_TAGE} Tage.`);
  if (!z.verwalten && t > alt) {
    if (t > von + GRENZEN.VERLAENGERN_MAX_H * STUNDE) return nein("bis_grenze", `Über ${GRENZEN.VERLAENGERN_MAX_H} Stunden ab Beginn verlängern nur Führung oder Leitung.`);
    if (t > Math.max(alt, jetzt) + GRENZEN.VERLAENGERN_SCHRITT_H * STUNDE) return nein("bis_schritt", `Je Schritt höchstens ${GRENZEN.VERLAENGERN_SCHRITT_H} Stunden.`);
  }
  return { ok: true, setzen: { bis: pbZeit(t) } };
}
function stelleBeenden(s, faelle, z, jetzt) {
  if (!z.leiten) return nein("recht", "Beenden dürfen die Leitung der Stelle, die Führung oder die Leitung.");
  if (s.status !== "offen") return nein("beendet", "Diese Behandlungsstelle ist bereits beendet.");
  const da = faelle.filter((f) => f.stelle_id === s.id && istAnwesend(f)).length, weg = faelle.filter((f) => f.stelle_id === s.id && istDraussen(f)).length;
  if (!da && weg) return nein("anwesend", `${weg === 1 ? "Ein Außeneinsatz ist" : weg + " Außeneinsätze sind"} noch nicht beendet. Zuerst „Eingetroffen“ oder den Verbleib eintragen.`);
  if (da) return nein("anwesend", `${da === 1 ? "Ein Patient ist" : da + " Patienten sind"} noch anwesend. Zuerst den Verbleib eintragen.`);
  return { ok: true, setzen: { status: "beendet", beendet_am: pbZeit(jetzt) } };
}
function endeHinweis(s, faelle, jetzt) {
  const bis = zeitMs(s.bis);
  if (s.status !== "offen" || bis === null || jetzt < bis - GRENZEN.HINWEIS_ENDE_MIN * MINUTE) return "";
  if (jetzt < bis) return `Dienst endet um ${uhrzeitBerlin(bis)}, verlängern?`;
  const da = faelle.filter((f) => f.stelle_id === s.id && istAnwesend(f)).length, weg = faelle.filter((f) => f.stelle_id === s.id && istDraussen(f)).length;
  if (weg) return `Dienst überzogen: ${[da ? `${da === 1 ? "1 Patient" : da + " Patienten"} anwesend` : "", `${weg} im Außeneinsatz`].filter(Boolean).join(", ")}. Verlängern oder Verbleib eintragen.`;
  if (!da) return `Dienst endete um ${uhrzeitBerlin(bis)}. Verlängern oder beenden.`;
  return `Dienst überzogen: ${da === 1 ? "1 Patient" : da + " Patienten"} anwesend. Verlängern oder Verbleib eintragen.`;
}

// src/lib/sanitaet/dienstliste.ts
var nein2 = (grund, fehler) => ({ ok: false, grund, fehler });
function bestaetigtAls(p, z) {
  if (!p) return null;
  if (p.leitung) return "admin";
  if (p.fuehrung) return "fuehrung";
  return z.leiten && z.arbeiten ? "leitung" : null;
}
function abPruefen(roh, jetzt) {
  if (txt(roh).trim() === "") return { ok: true, setzen: { wirksam_ab: pbZeit(jetzt) } };
  const t = zeitMs(roh);
  if (t === null) return nein2("wirksam_ab", "Der Beginn ist nicht lesbar.");
  if (t > jetzt + GRENZEN.DIENSTLISTE_VORAUS_TAGE * TAG) return nein2("wirksam_ab", `Höchstens ${GRENZEN.DIENSTLISTE_VORAUS_TAGE} Tage im Voraus.`);
  return { ok: true, setzen: { wirksam_ab: pbZeit(t) } };
}
function anfragen(p, bisher) {
  if (!p) return nein2("konto", "Dieses Konto kann nicht in die Dienstliste.");
  if (bisher && bisher.status === "aktiv") return nein2("schon", "Du bist bereits in der Dienstliste eingetragen.");
  if (bisher && bisher.status === "angefragt") return nein2("schon", "Deine Anfrage wartet bereits auf Bestätigung.");
  if (bisher && bisher.status === "entzogen") return nein2("entzogen", "Der Zugang wurde entzogen. Eintragen kann dich nur Führung oder Leitung.");
  return { ok: true, setzen: { user_id: p.id, rolle: "helfer", status: "angefragt", wirksam_ab: "", bestaetigt_von: "", bestaetigt_als: "", bestaetigt_am: "", ausgetragen_am: "" } };
}
function eintragen(o) {
  const als = bestaetigtAls(o.person, o.zugang);
  if (!als) return nein2("recht", "Eintragen und bestätigen dürfen Führung, Leitung oder die Leitung der Stelle.");
  if (!o.ziel || o.ziel.organization_id !== o.person.organization_id) return nein2("ziel", "Dieses Konto kann nicht in die Dienstliste.");
  if (o.bisher && o.bisher.status === "aktiv") return nein2("schon", "Diese Person ist bereits in der Dienstliste eingetragen.");
  if (o.bisher && o.bisher.status === "entzogen" && als === "leitung") return nein2("entzogen", "Der Zugang wurde entzogen. Neu eintragen nur durch Führung oder Leitung.");
  const rolle = txt(o.body.rolle) === "" ? "helfer" : o.body.rolle;
  if (ROLLEN.indexOf(rolle) < 0) return nein2("rolle", "Bitte Helfer oder Leitung der Stelle wählen.");
  if (rolle === "leitung" && als === "leitung") return nein2("rolle_recht", "Die Leitung der Stelle ernennen nur Führung oder Leitung.");
  const ab = abPruefen(o.body.wirksam_ab, o.jetzt);
  if (ab.ok === false) return ab;
  return {
    ok: true,
    setzen: {
      user_id: o.ziel.id,
      name: einzeilig(o.zielName).slice(0, LAENGEN.PERSON_NAME),
      rolle,
      status: "aktiv",
      wirksam_ab: ab.setzen.wirksam_ab,
      bestaetigt_von: o.person.id,
      bestaetigt_als: als,
      bestaetigt_am: pbZeit(o.jetzt),
      ausgetragen_am: ""
    }
  };
}
function ablehnen(e, p, z) {
  if (!bestaetigtAls(p, z)) return nein2("recht", "Ablehnen dürfen Führung, Leitung oder die Leitung der Stelle.");
  if (e.status !== "angefragt") return nein2("status", "Es liegt keine Anfrage vor.");
  return { ok: true, setzen: { status: "abgelehnt" } };
}
function andereLeitung(e, liste3, jetzt) {
  return liste3.some((x) => x.id !== e.id && x.user_id !== e.user_id && eintragGilt(x, jetzt) && rolleVon(x) === "leitung");
}
function rolleAendern(o) {
  const als = bestaetigtAls(o.person, o.zugang);
  if (als !== "admin" && als !== "fuehrung") return nein2("rolle_recht", "Die Leitung der Stelle ernennen nur Führung oder Leitung.");
  if (o.eintrag.status !== "aktiv") return nein2("status", "Diese Person steht nicht in der Dienstliste.");
  const rolle = o.rolle;
  if (ROLLEN.indexOf(rolle) < 0) return nein2("rolle", "Bitte Helfer oder Leitung der Stelle wählen.");
  if (rolle === rolleVon(o.eintrag)) return nein2("schon", "Keine Änderung gegenüber dem bisherigen Stand.");
  if (rolle === "helfer" && o.stelleOffen && !andereLeitung(o.eintrag, o.liste, o.jetzt)) return nein2("letzte_leitung", "Zuerst eine andere Leitung der Stelle ernennen.");
  return { ok: true, setzen: { rolle, bestaetigt_von: o.person.id, bestaetigt_als: als, bestaetigt_am: pbZeit(o.jetzt) } };
}
function austragen(o) {
  const { eintrag: e, person: p, jetzt } = o;
  if (!p) return nein2("konto", "Dieses Konto hat keinen Zugang.");
  if (e.status !== "aktiv" && !(o.art === "entzogen" && (e.status === "ausgetragen" || e.status === "angefragt"))) return nein2("status", "Diese Person steht nicht in der Dienstliste.");
  const als = bestaetigtAls(p, o.zugang);
  const zugeordnet = o.faelle.filter((f) => f.zustaendig === e.user_id && istLaufend(f));
  if (o.art === "entzogen") {
    if (als !== "admin" && als !== "fuehrung") return nein2("recht", "Den Zugang entziehen nur Führung oder Leitung.");
    return { ok: true, setzen: { eintrag: { status: "entzogen", ausgetragen_am: e.status === "ausgetragen" ? e.ausgetragen_am : pbZeit(jetzt) }, ohneZustaendig: zugeordnet.map((f) => f.id) } };
  }
  if (e.user_id !== p.id && !als) return nein2("recht", "Andere austragen dürfen Führung, Leitung oder die Leitung der Stelle.");
  if (e.user_id !== p.id && als === "leitung" && rolleVon(e) === "leitung") return nein2("rolle_recht", "Eine Leitung der Stelle tragen nur Führung oder Leitung aus.");
  if (zugeordnet.length) return nein2("uebergabe", `Zuerst übergeben: ${zugeordnet.map((f) => "Nr. " + f.nummer).join(", ")}.`);
  const draussen = o.faelle.filter((f) => istDraussen(f) && truppLesen(f.trupp).some((p2) => p2.id === e.user_id));
  if (draussen.length) return nein2("uebergabe", `Noch im Außeneinsatz: ${draussen.map((f) => "Nr. " + f.nummer).join(", ")}. Zuerst „Eingetroffen“ eintragen oder den Trupp ändern.`);
  if (o.stelleOffen && rolleVon(e) === "leitung" && !andereLeitung(e, o.liste, jetzt)) return nein2("letzte_leitung", "Zuerst eine andere Leitung der Stelle ernennen.");
  return { ok: true, setzen: { eintrag: { status: "ausgetragen", ausgetragen_am: pbZeit(jetzt) }, ohneZustaendig: [] } };
}

// src/lib/sanitaet/verbleib.ts
var VERBLEIB = [
  { id: "entlassen", name: "Entlassen", anWen: "minderjaehrig", frage: "Übergeben an", text: false },
  { id: "rettungsdienst", name: "An den Rettungsdienst übergeben", anWen: "frei", frage: "Fahrzeug, Ziel", text: false },
  { id: "arzt", name: "Selbstständig zum Arzt oder ins Krankenhaus", anWen: "minderjaehrig", frage: "Begleitperson", text: false },
  { id: "andere_stelle", name: "An eine andere Behandlungsstelle", anWen: "pflicht", frage: "Name der Behandlungsstelle", text: false },
  { id: "sorgeberechtigte", name: "An Sorgeberechtigte übergeben", anWen: "pflicht", frage: "Übergeben an", text: false },
  { id: "polizei", name: "An die Polizei übergeben", anWen: "frei", frage: "Dienststelle, Fahrzeug", text: false },
  { id: "abgelehnt", name: "Behandlung oder Transport abgelehnt", anWen: "minderjaehrig", frage: "Entscheidung durch", text: true },
  { id: "gegangen", name: "Behandlungsstelle ohne Abmeldung verlassen", anWen: "frei", frage: "", text: false },
  { id: "verstorben", name: "Verstorben", anWen: "frei", frage: "", text: true },
  { id: "sonstiges", name: "Sonstiges", anWen: "frei", frage: "", text: true }
];
function verbleibInfo(id) {
  return VERBLEIB.find((v) => v.id === id) || null;
}
function minderjaehrig(f) {
  const t = einzeilig(f.alter_wert);
  if (!/^[0-9]{1,3}$/.test(t)) return null;
  return f.alter_einheit === "monate" ? true : Number(t) < 18;
}
function anWenPflicht(v, f) {
  return v.anWen === "pflicht" || v.anWen === "minderjaehrig" && minderjaehrig(f) === true;
}
function verbleibPruefen(body, f) {
  const v = verbleibInfo(body.verbleib);
  if (!v) return { ok: false, grund: "verbleib", fehler: "Bitte den Verbleib wählen." };
  const an2 = einzeilig(body.verbleib_an), text = mehrzeilig(body.verbleib_text);
  if (an2.length > LAENGEN.AN_WEN) return { ok: false, grund: "verbleib_an", fehler: `Höchstens ${LAENGEN.AN_WEN} Zeichen bei „${v.frage || "Übergeben an"}“.` };
  if (text.length > LAENGEN.NOTIZ) return { ok: false, grund: "verbleib_text", fehler: `Die Bemerkung hat höchstens ${LAENGEN.NOTIZ} Zeichen.` };
  if (!an2 && anWenPflicht(v, f)) return { ok: false, grund: "verbleib_an", fehler: v.anWen === "pflicht" ? `${v.name}: ${v.frage}` : `Unter 18 Jahren: ${v.frage}` };
  if (!text && v.text) {
    return { ok: false, grund: "verbleib_text", fehler: v.id === "abgelehnt" ? "Bitte die Aufklärung und die abgelehnten Maßnahmen dokumentieren." : "Bitte kurz beschreiben." };
  }
  return { ok: true, setzen: { verbleib: v.id, verbleib_an: an2, verbleib_text: text } };
}

// src/lib/sanitaet/anzeige.ts
function dauerText(min) {
  if (min === null || !isFinite(min)) return "";
  const m = Math.max(0, Math.floor(min));
  if (m < 60) return `${m} min`;
  const rest = m % 60;
  return `${Math.floor(m / 60)} h` + (rest ? ` ${rest} min` : "");
}
function buchstaben(x) {
  return Array.from(einzeilig(x)).filter((z) => !/[\u0000-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u2000-\u206F]/.test(z));
}
var gross = (z) => z === "ß" ? z : z.toUpperCase();
function initialenAus(vorname, name) {
  return [buchstaben(vorname)[0], buchstaben(name)[0]].filter(Boolean).map((z) => gross(z) + ".").join(" ");
}
function initialenSauber(x) {
  return buchstaben(x).slice(0, 4).map((z) => gross(z) + ".").join(" ");
}
function alterText(f) {
  const w = einzeilig(f.alter_wert);
  if (!/^[0-9]{1,3}$/.test(w)) return "";
  return (f.alter_geschaetzt ? "ca. " : "") + Number(w) + (f.alter_einheit === "monate" ? " Mon." : " J.");
}
function standName(x) {
  const s = STAENDE.find((y) => y.id === x);
  return s ? s.name : "";
}
function faelligTexte(f, w, jetzt) {
  const aus = [];
  const z = zielStand(f, w, jetzt);
  if (z.offen && z.ueberschritten) aus.push(`Ziel ${dauerText(z.ziel)}, wartet ${dauerText(z.wartet)}`);
  const e = erinnerung(f, w, jetzt);
  if (!e || !e.istFaellig) return aus;
  if (e.bezug === null) return [...aus, "Zeit nicht lesbar, bitte kontrollieren"];
  const her = dauerText((jetzt - e.bezug) / MINUTE);
  if (e.art === "ersteinschaetzung") aus.push(`Ersteinschätzung fällig, Ankunft vor ${her}`);
  else if (e.takt === null) aus.push(`Letzte Kontrolle vor ${her}, kein Intervall hinterlegt`);
  else aus.push(`Letzte Kontrolle vor ${her}, Intervall ${dauerText(e.takt)}`);
  return aus;
}
function kurzVon(f) {
  return txt(f.initialen) || (f.unbekannt ? "unbekannt" : "");
}
function tafelZeile(f, plaetze, alle, w, jetzt) {
  const platz = plaetze.find((p) => p.id === f.platz_id);
  const ini = txt(f.initialen);
  const gleich = ini && istAnwesend(f) ? alle.filter((x) => istAnwesend(x) && txt(x.initialen) === ini).length : 0;
  const an2 = vonDraussen(f) && zeitMs(f.angekommen_am) === null ? null : ankunftMs(f);
  const stufe = stufeLesen(f.stufe);
  return {
    id: f.id,
    nummer: f.nummer,
    kennzeichen: txt(f.kennzeichen),
    kurz: kurzVon(f),
    gleich: gleich > 1 ? `${gleich} × ${ini}` : "",
    alter: alterText(f),
    stufe,
    wort: stufeWort(stufe),
    beschwerde: txt(f.beschwerde),
    stand: f.stand,
    stand_name: standName(f.stand),
    platz: platz ? platz.name : "",
    seit: an2 === null ? "" : uhrzeitBerlin(an2),
    wartet: dauerText(zielStand(f, w, jetzt).wartet),
    zustaendig: txt(f.zustaendig_name),
    faellig: faelligTexte(f, w, jetzt),
    weg: wegKurz(f),
    version: typeof f.version === "number" ? f.version : 0
  };
}
var nr = (a, b) => a.nummer - b.nummer || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
var an = (f) => {
  var _a;
  return (_a = ankunftMs(f)) != null ? _a : 0;
};
function wartendeSortiert(faelle) {
  return faelle.slice().sort((a, b) => stufeRang(a.stufe) - stufeRang(b.stufe) || an(a) - an(b) || nr(a, b));
}
function draussenSortiert(faelle) {
  const kommt = (f) => zeitMs(f.unterwegs_am) === null ? 1 : 0;
  return faelle.slice().sort((a, b) => {
    var _a, _b;
    return kommt(a) - kommt(b) || stufeRang(a.stufe) - stufeRang(b.stufe) || ((_a = beginnMs(a)) != null ? _a : 0) - ((_b = beginnMs(b)) != null ? _b : 0) || nr(a, b);
  });
}
function haltVon(f) {
  if (!f) return null;
  const w = wegStand(f);
  return { id: f.id, nummer: f.nummer, schritt: w ? w.id : "", seit: w ? uhrzeitBerlin(w.ms) : "" };
}
function tafel(stelle, faelleAlle, w, jetzt) {
  const faelle = faelleAlle.filter((f) => f.stelle_id === stelle.id);
  const da = faelle.filter(istAnwesend);
  const zeile = (f) => tafelZeile(f, stelle.plaetze, da, w, jetzt);
  const weg = faelle.filter(istDraussen);
  const bereiche = belegung(stelle.plaetze, da.concat(weg));
  const aufPlatz = (f) => stelle.plaetze.some((p) => p.id === f.platz_id);
  const faellig = (f) => {
    const e = erinnerung(f, w, jetzt);
    return e && e.faellig !== null ? e.faellig : 0;
  };
  const t = zeitMs(stelle.bis);
  return {
    stelle: { id: stelle.id, name: stelle.name, status: stelle.status, bis: t === null ? "" : uhrzeitBerlin(t) },
    zahlen: {
      anwesend: da.length,
      wartet: da.filter((f) => f.stand === "wartet").length,
      plaetze: stelle.plaetze.length,
      frei: bereiche.reduce((s, b) => s + b.frei, 0),
      gehalten: bereiche.reduce((s, b) => s + b.gehalten, 0),
      draussen: weg.length
    },
    hinweis: endeHinweis(stelle, faelle, jetzt),
    viele: vieleZugleich(da, w),
    jetztFaellig: da.filter((f) => faelligTexte(f, w, jetzt).length > 0).sort((a, b) => stufeRang(a.stufe) - stufeRang(b.stufe) || faellig(a) - faellig(b) || nr(a, b)).map(zeile),
    draussen: draussenSortiert(weg).map(zeile),
    nichtEingeschaetzt: wartendeSortiert(da.filter((f) => f.stand === "wartet" && ohneEinschaetzung(f))).map(zeile),
    wartebereich: wartendeSortiert(da.filter((f) => f.stand === "wartet" && !ohneEinschaetzung(f))).map(zeile),
    bereiche: bereiche.map((b) => ({
      bereich: b.bereich,
      frei: b.frei,
      gehalten: b.gehalten,
      belegt: b.belegt,
      gesperrt: b.gesperrt,
      plaetze: b.plaetze.map((p) => ({ id: p.platz.id, name: p.platz.name, art: p.platz.art, gesperrt: p.platz.gesperrt === true, frei: p.frei, halt: haltVon(p.halt), faelle: p.faelle.map(zeile) }))
    })),
    ohnePlatz: da.filter((f) => f.stand !== "wartet" && !aufPlatz(f)).sort(nr).map(zeile),
    protokollOffen: faelle.filter((f) => f.stand === "beendet" && !txt(f.ueberfuehrt_am)).sort(nr).map(zeile)
  };
}
function nameFuerBildschirm(f) {
  const n = [einzeilig(f.vorname), einzeilig(f.name)].filter(Boolean).join(" ");
  return n || (f.unbekannt ? "Name unbekannt" : "Kein Name eingetragen");
}

// src/lib/sanitaet/fall.ts
var nein3 = (grund, fehler) => ({ ok: false, grund, fehler });
function eintrag(art, am, wer, rest = {}) {
  return __spreadValues({ art, am: pbZeit(am), person_id: wer.id, person_name: einzeilig(wer.name).slice(0, LAENGEN.PERSON_NAME) }, rest);
}
function amLesen(roh, jetzt) {
  if (txt(roh).trim() === "") return { ok: true, setzen: { am: jetzt, nachgetragen: false } };
  const t = zeitMs(roh);
  if (t === null) return nein3("am", "Die Zeit ist nicht lesbar.");
  if (t > jetzt + GRENZEN.UHR_VOR_MIN * MINUTE) return nein3("am_zukunft", "Die Zeit liegt in der Zukunft.");
  if (t < jetzt - GRENZEN.NACHTRAG_H * STUNDE) return nein3("am_alt", `Ohne Netz erfasst gilt höchstens ${GRENZEN.NACHTRAG_H} Stunden.`);
  const am = Math.min(t, jetzt);
  return { ok: true, setzen: { am, nachgetragen: jetzt - am > GRENZEN.UHR_VOR_MIN * MINUTE } };
}
function naechsteNummer(faelle) {
  let n = 0;
  for (const f of faelle) if (typeof f.nummer === "number" && f.nummer > n) n = f.nummer;
  return n + 1;
}
var STAMMFELDER = ["kennzeichen", "name", "vorname", "initialen", "unbekannt", "alter_wert", "alter_einheit", "alter_geschaetzt", "beschwerde", "ankunft_angegeben"];
var FELD_NAMEN = {
  kennzeichen: "Kennzeichen",
  name: "Name",
  vorname: "Vorname",
  initialen: "Initialen",
  unbekannt: "unbekannt",
  alter_wert: "Alter",
  alter_einheit: "Alter",
  alter_geschaetzt: "Alter",
  beschwerde: "Leitbeschwerde",
  ankunft_angegeben: "Ankunft"
};
function stammdatenPruefen(body, bisher, spaetestens, fruehestens) {
  const wert = (k) => hat(body, k) ? body[k] : bisher[k];
  const kennzeichen = einzeilig(wert("kennzeichen")), name = einzeilig(wert("name")), vorname = einzeilig(wert("vorname")), beschwerde = einzeilig(wert("beschwerde"));
  if (kennzeichen.length > LAENGEN.KENNZEICHEN) return nein3("kennzeichen", `Das Kennzeichen hat höchstens ${LAENGEN.KENNZEICHEN} Zeichen.`);
  if (name.length > LAENGEN.NAME || vorname.length > LAENGEN.NAME) return nein3("name", `Der Name hat höchstens ${LAENGEN.NAME} Zeichen.`);
  if (beschwerde.length > LAENGEN.BESCHWERDE) return nein3("beschwerde", `Die Leitbeschwerde hat höchstens ${LAENGEN.BESCHWERDE} Zeichen.`);
  const alter = einzeilig(wert("alter_wert"));
  const einheit = txt(wert("alter_einheit")) || "jahre";
  if (alter !== "") {
    if (einheit !== "jahre" && einheit !== "monate") return nein3("alter_einheit", "Alter bitte in Jahren oder Monaten.");
    const max = einheit === "jahre" ? GRENZEN.ALTER_JAHRE_MAX : GRENZEN.ALTER_MONATE_MAX;
    if (!/^[0-9]{1,3}$/.test(alter) || Number(alter) > max) return nein3("alter_wert", `Alter in ${einheit === "jahre" ? "Jahren" : "Monaten"}: bitte eine ganze Zahl bis ${max}.`);
  }
  let ankunft = txt(wert("ankunft_angegeben"));
  if (ankunft !== "" && hat(body, "ankunft_angegeben")) {
    const t = zeitMs(ankunft);
    if (t === null) return nein3("ankunft", "Die Ankunft ist nicht lesbar.");
    if (t > spaetestens + GRENZEN.UHR_VOR_MIN * MINUTE) return nein3("ankunft", "Die Ankunft liegt in der Zukunft.");
    if (t < fruehestens) return nein3("ankunft", `Die Ankunft darf höchstens ${GRENZEN.ANKUNFT_RUECK_H} Stunden zurückliegen.`);
    ankunft = pbZeit(Math.min(t, spaetestens));
  }
  const mitName = name !== "" || vorname !== "";
  return {
    ok: true,
    setzen: {
      kennzeichen,
      name,
      vorname,
      beschwerde,
      initialen: mitName ? initialenAus(vorname, name) : hat(body, "initialen") || !(txt(bisher.name) || txt(bisher.vorname)) ? initialenSauber(wert("initialen")) : "",
      unbekannt: !mitName && wahr(wert("unbekannt")),
      alter_wert: alter === "" ? "" : String(Number(alter)),
      alter_einheit: alter === "" ? "" : einheit,
      alter_geschaetzt: alter !== "" && wahr(wert("alter_geschaetzt")),
      ankunft_angegeben: ankunft
    }
  };
}
function aufnehmen(o) {
  const { body, stelle, faelle, wer, jetzt } = o;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const { am, nachgetragen } = a.setzen;
  const s = stammdatenPruefen(body, {}, am, am - GRENZEN.ANKUNFT_RUECK_H * STUNDE);
  if (s.ok === false) return s;
  const stufe = stufeLesen(body.stufe);
  if (txt(body.stufe) !== "" && !stufe) return nein3("stufe", "Diese Dringlichkeitsstufe gibt es nicht.");
  const p = platzPruefen(body.platz_id, "", stelle.plaetze, faelle.filter((f) => f.stelle_id === stelle.id));
  if (p.ok === false) return p;
  const zeit = pbZeit(am);
  return {
    ok: true,
    setzen: {
      fall: __spreadProps(__spreadValues({
        organization_id: stelle.organization_id,
        einsatz_id: stelle.einsatz_id,
        stelle_id: stelle.id,
        nummer: naechsteNummer(faelle)
      }, s.setzen), {
        stufe,
        stand: "wartet",
        platz_id: p.setzen.platz_id,
        erfasst_am: pbZeit(jetzt),
        // Ohne Netz erfasst: Die Wartezeit beginnt mit der Aufnahme am Gerät, nicht mit dem Übertragen
        ankunft_angegeben: s.setzen.ankunft_angegeben || (nachgetragen ? zeit : ""),
        eingeschaetzt_am: stufe ? zeit : "",
        letzte_sichtung_am: stufe ? zeit : "",
        letzte_sichtung_von: "",
        sichtung_davor: "",
        behandlung_ab: ""
      }),
      verlauf: eintrag("aufnahme", am, wer, __spreadValues({ nach: stufeText(stufe) }, nachgetragen ? { nachgetragen: true } : {}))
    }
  };
}
function offen(f) {
  if (f.stand === "storniert") return nein3("storniert", "Dieser Fall ist storniert.");
  if (txt(f.ueberfuehrt_am)) return nein3("abgeschlossen", "Das Protokoll ist bereits abgeschlossen.");
  return null;
}
var NICHT_DA = nein3("nicht_da", "Dieser Fall ist bereits beendet.");
function nichtDa(f) {
  return istDraussen(f) ? nein3("noch_draussen", "Der Patient ist noch im Außeneinsatz. Zuerst „Eingetroffen“ eintragen.") : NICHT_DA;
}
function einschaetzen(f, body, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const neu = stufeInfo(body.stufe);
  if (!neu) return nein3("stufe", "Bitte eine Dringlichkeitsstufe wählen.");
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const { am, nachgetragen } = a.setzen;
  if (!istLaufend(f) && !nachgetragen) return NICHT_DA;
  const letzte = zeitMs(f.eingeschaetzt_am), gesehen = zeitMs(f.letzte_sichtung_am);
  const gilt = istLaufend(f) && (letzte === null || am >= letzte);
  const fall = {};
  if (gilt) {
    fall.stufe = neu.id;
    fall.eingeschaetzt_am = pbZeit(am);
  }
  if (istLaufend(f) && (gesehen === null || am >= gesehen)) {
    fall.letzte_sichtung_am = pbZeit(am);
    fall.letzte_sichtung_von = "";
    fall.sichtung_davor = "";
  }
  return {
    ok: true,
    setzen: { fall, verlauf: eintrag("einschaetzung", am, wer, __spreadValues(__spreadProps(__spreadValues({}, gilt ? { von: stufeText(f.stufe) } : {}), { nach: stufeText(neu.id) }), nachgetragen ? { nachgetragen: true } : {})) }
  };
}
function nachgesehen(f, body, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const { am, nachgetragen } = a.setzen;
  if (!istLaufend(f) && !nachgetragen) return NICHT_DA;
  if (!stufeLesen(f.stufe) && (f.stand === "wartet" || f.stand === "transport" || istDraussen(f))) return nein3("erst_einschaetzen", "Ersteinschätzung offen: Bitte zuerst eine Dringlichkeitsstufe wählen.");
  const gesehen = zeitMs(f.letzte_sichtung_am);
  const gilt = istLaufend(f) && (gesehen === null || am >= gesehen);
  return {
    ok: true,
    setzen: {
      fall: gilt ? { letzte_sichtung_am: pbZeit(am), letzte_sichtung_von: wer.id, sichtung_davor: txt(f.letzte_sichtung_am) } : {},
      verlauf: eintrag("nachgesehen", am, wer, nachgetragen ? { nachgetragen: true } : {})
    }
  };
}
function nachgesehenZurueck(f, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const t = zeitMs(f.letzte_sichtung_am);
  if (!txt(f.letzte_sichtung_von) || t === null) return nein3("nichts", "Es gibt keine Kontrolle zum Zurücknehmen.");
  if (f.letzte_sichtung_von !== wer.id) return nein3("fremd", "Zurücknehmen kann nur, wer die Kontrolle eingetragen hat.");
  if (jetzt - t > GRENZEN.RUECKGAENGIG_MIN * MINUTE) return nein3("zu_spaet", `Zurücknehmen ist nur ${GRENZEN.RUECKGAENGIG_MIN} Minuten lang möglich.`);
  return {
    ok: true,
    setzen: { fall: { letzte_sichtung_am: txt(f.sichtung_davor), letzte_sichtung_von: "", sichtung_davor: "" }, verlauf: eintrag("nachgesehen_zurueck", jetzt, wer) }
  };
}
function standAendern(f, neu, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!istAnwesend(f)) return nichtDa(f);
  const stand = neu;
  if (ANWESEND.indexOf(stand) < 0) return nein3("stand", "Bitte einen Status wählen. Beendet wird über den Verbleib.");
  if (stand === f.stand) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  const fall = { stand };
  if (stand === "wartet") fall.behandlung_ab = "";
  else if (stand !== "transport" && zeitMs(f.behandlung_ab) === null) fall.behandlung_ab = pbZeit(jetzt);
  return { ok: true, setzen: { fall, verlauf: eintrag("stand", jetzt, wer, { von: standName(f.stand), nach: standName(stand) }) } };
}
function verlegen(f, platzId, plaetze, faelle, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!istAnwesend(f)) return nichtDa(f);
  const p = platzPruefen(platzId, f.id, plaetze, faelle.filter((x) => x.stelle_id === f.stelle_id));
  if (p.ok === false) return p;
  if (p.setzen.platz_id === txt(f.platz_id)) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  const name = (id) => {
    const x = plaetze.find((y) => y.id === id);
    return x ? x.name : "ohne Platz";
  };
  return { ok: true, setzen: { fall: __spreadValues(__spreadValues({}, p.setzen), p.setzen.platz_id && txt(f.halt_platz_id) ? { halt_platz_id: "" } : {}), verlauf: eintrag("platz", jetzt, wer, { von: name(txt(f.platz_id)), nach: name(p.setzen.platz_id) }) } };
}
function zustaendigSetzen(f, ziel, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (txt(f.zustaendig) === (ziel ? ziel.id : "")) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  const name = ziel ? einzeilig(ziel.name).slice(0, LAENGEN.PERSON_NAME) : "";
  return {
    ok: true,
    setzen: { fall: { zustaendig: ziel ? ziel.id : "", zustaendig_name: name }, verlauf: eintrag("zustaendig", jetzt, wer, { von: txt(f.zustaendig_name) || "niemand", nach: name || "niemand" }) }
  };
}
function abschlussUebernehmen(f, z, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!z.abschliessen || !(z.arbeiten || z.aufsicht)) return nein3("recht", "Übernehmen kann, wer im Dienst steht, dazu Leitung und ärztliche Leitung.");
  if (f.abschluss_durch === wer.id) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  return { ok: true, setzen: { fall: { abschluss_durch: wer.id }, verlauf: eintrag("abschluss_uebernommen", jetzt, wer) } };
}
function angabenAendern(f, body, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const eingabe = __spreadValues({}, body);
  if (vonDraussen(f)) delete eingabe.ankunft_angegeben;
  const s = stammdatenPruefen(eingabe, f, jetzt, ankunftGrenze(f, jetzt));
  if (s.ok === false) return s;
  const fall = {};
  const felder = [];
  for (const k of STAMMFELDER) {
    const neu = s.setzen[k], alt = f[k];
    if (neu === alt || neu === "" && !alt || neu === false && !alt) continue;
    fall[k] = neu;
    if (felder.indexOf(FELD_NAMEN[k]) < 0) felder.push(FELD_NAMEN[k]);
  }
  if (!felder.length) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  return { ok: true, setzen: { fall, verlauf: eintrag("angaben", a.setzen.am, wer, __spreadValues({ text: felder.join(", ") }, a.setzen.nachgetragen ? { nachgetragen: true } : {})) } };
}
function ankunftGrenze(f, jetzt) {
  var _a;
  const grenze = ((_a = zeitMs(f.erfasst_am)) != null ? _a : jetzt) - GRENZEN.ANKUNFT_RUECK_H * STUNDE;
  const an2 = ankunftMs(f);
  return an2 !== null && an2 < grenze ? an2 : grenze;
}
function notieren(f, body, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const text = mehrzeilig(body.text);
  if (!text) return nein3("text", "Bitte etwas eintragen.");
  if (text.length > LAENGEN.NOTIZ) return nein3("text", `Eine Notiz hat höchstens ${LAENGEN.NOTIZ} Zeichen.`);
  return { ok: true, setzen: { fall: {}, verlauf: eintrag("notiz", a.setzen.am, wer, __spreadValues({ text }, a.setzen.nachgetragen ? { nachgetragen: true } : {})) } };
}
function beenden(f, body, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!istLaufend(f)) return NICHT_DA;
  const v = verbleibPruefen(body, f);
  if (v.ok === false) return v;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const weg = vonDraussen(f) ? wegStand(f) : null;
  const ab = vonDraussen(f) ? weg ? weg.ms : null : ankunftMs(f);
  const am = Math.min(jetzt, Math.max(a.setzen.am, ab != null ? ab : a.setzen.am));
  return {
    ok: true,
    setzen: {
      fall: __spreadValues(__spreadValues({ stand: "beendet", stand_davor: f.stand, beendet_am: pbZeit(am) }, v.setzen), txt(f.halt_platz_id) ? { halt_platz_id: "" } : {}),
      verlauf: eintrag("beendet", am, wer, __spreadValues({ von: standName(f.stand), nach: verbleibInfo(v.setzen.verbleib).name }, a.setzen.nachgetragen ? { nachgetragen: true } : {}))
    }
  };
}
function beendenZurueck(f, plaetze, faelle, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (f.stand !== "beendet") return nein3("nicht_beendet", "Dieser Fall ist nicht beendet.");
  const stand = istLaufend({ stand: f.stand_davor }) ? f.stand_davor : "wartet";
  const frei = platzPruefen(f.platz_id, f.id, plaetze, faelle.filter((x) => x.stelle_id === f.stelle_id)).ok;
  return {
    ok: true,
    setzen: {
      fall: __spreadValues({ stand, stand_davor: "", beendet_am: "", verbleib: "", verbleib_an: "", verbleib_text: "" }, frei ? {} : { platz_id: "" }),
      verlauf: eintrag("beenden_zurueck", jetzt, wer, { nach: standName(stand) })
    }
  };
}
function stornieren(f, grundRoh, dokuIstLeer, z, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const grund = einzeilig(grundRoh);
  if (!z.leiten && !z.aufsicht) return nein3("recht", "Stornieren dürfen die Leitung der Stelle, Leitung und ärztliche Leitung.");
  if (!dokuIstLeer && !z.aufsicht) return nein3("doku", "Es liegt bereits eine Dokumentation vor. Stornieren dürfen dann nur Leitung und ärztliche Leitung.");
  if (!grund) return nein3("grund", "Bitte einen Grund angeben, zum Beispiel „doppelt angelegt“.");
  if (grund.length > LAENGEN.GRUND) return nein3("grund", `Der Grund hat höchstens ${LAENGEN.GRUND} Zeichen.`);
  return { ok: true, setzen: { fall: { stand: "storniert", storniert_am: pbZeit(jetzt), storno_grund: grund }, verlauf: eintrag("storniert", jetzt, wer, { von: standName(f.stand), text: grund }) } };
}

// src/lib/sanitaet/draussen.ts
var NICHT_DRAUSSEN = nein3("nicht_draussen", "Der Außeneinsatz ist bereits beendet.");
var NACH = { nachgetragen: true };
function ortPruefen(body, bisher) {
  const ort = einzeilig(hat(body, "ort") ? body.ort : bisher.ort), genau = einzeilig(hat(body, "ort_genau") ? body.ort_genau : bisher.ort_genau);
  if (ort.length > LAENGEN.ORT) return nein3("ort", `Der Ort hat höchstens ${LAENGEN.ORT} Zeichen. Alles Weitere gehört zu „Nähere Angabe“.`);
  if (genau.length > LAENGEN.ORT_GENAU) return nein3("ort_genau", `„Nähere Angabe“ hat höchstens ${LAENGEN.ORT_GENAU} Zeichen.`);
  return { ok: true, setzen: { ort, ort_genau: genau } };
}
function truppAuswahl(roh, dienst, bisher, streng, jetzt) {
  const aus = [];
  for (const x of Array.isArray(roh) ? roh : []) {
    const id = txt(x);
    if (!id || aus.some((p) => p.id === id)) continue;
    const d = dienst.find((e) => e.user_id === id && eintragGilt(e, jetzt)), alt = bisher.find((p) => p.id === id);
    if (d) aus.push({ id, name: einzeilig(d.name).slice(0, LAENGEN.PERSON_NAME) });
    else if (alt) aus.push(alt);
    else if (streng) return nein3("trupp", "Eine Person aus dem Trupp ist derzeit nicht im Dienst.");
  }
  if (aus.length > GRENZEN.TRUPP_MAX) return streng ? nein3("trupp", `Höchstens ${GRENZEN.TRUPP_MAX} Personen im Trupp.`) : { ok: true, setzen: aus.slice(0, GRENZEN.TRUPP_MAX) };
  return { ok: true, setzen: aus };
}
function beginnen(o) {
  const { body, stelle, wer, jetzt } = o;
  const w = body.draussen === "los" ? WEG[0] : body.draussen === "patient" ? WEG[1] : null;
  if (!w) return nein3("draussen", "Bitte „Trupp rückt aus“ oder „Bereits beim Patienten“ wählen.");
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const p = ortPruefen(body, {});
  if (p.ok === false) return p;
  const t = truppAuswahl(body.trupp, o.dienst, [], false, jetzt);
  if (t.ok === false) return t;
  return {
    ok: true,
    setzen: {
      fall: __spreadProps(__spreadValues({
        organization_id: stelle.organization_id,
        einsatz_id: stelle.einsatz_id,
        stelle_id: stelle.id,
        nummer: naechsteNummer(o.faelle),
        stufe: "",
        stand: "draussen",
        platz_id: "",
        erfasst_am: pbZeit(jetzt),
        [w.feld]: pbZeit(a.setzen.am)
      }, p.setzen), {
        trupp: t.setzen,
        halt_platz_id: ""
      }),
      verlauf: eintrag("beginn_draussen", a.setzen.am, wer, __spreadValues(__spreadValues({ nach: w.name }, p.setzen.ort ? { text: p.setzen.ort } : {}), a.setzen.nachgetragen ? NACH : {}))
    }
  };
}
function dazwischen(f, i, t) {
  let am = t;
  for (let k = 0; k < i; k++) {
    const x = zeitMs(f[WEG[k].feld]);
    if (x !== null && x > am) am = x;
  }
  for (let k = WEG.length - 1; k > i; k--) {
    const x = zeitMs(f[WEG[k].feld]);
    if (x !== null && x < am) am = x;
  }
  return am;
}
function zeitMelden(f, body, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const i = WEG.findIndex((w) => w.id === body.zeit);
  if (i !== 1 && i !== 2) return nein3("zeit", "Bitte „Beim Patienten“ oder „Transportbeginn“ wählen.");
  if (!vonDraussen(f)) return NICHT_DRAUSSEN;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const { am, nachgetragen } = a.setzen, da = zeitMs(f[WEG[i].feld]), rest = nachgetragen ? NACH : {};
  if (!nachgetragen && da !== null) return nein3("gleich", `„${WEG[i].name}“ ist bereits eingetragen: ${uhrzeitBerlin(da)} Uhr.`);
  if (!nachgetragen && !istDraussen(f)) return NICHT_DRAUSSEN;
  if (da !== null) return { ok: true, setzen: { fall: {}, verlauf: eintrag("weg", am, wer, __spreadValues({ nach: WEG[i].name, text: `Es gilt die bereits eingetragene Zeit: ${uhrzeitBerlin(da)} Uhr.` }, rest)) } };
  const gilt = dazwischen(f, i, am);
  return { ok: true, setzen: { fall: { [WEG[i].feld]: pbZeit(gilt) }, verlauf: eintrag("weg", gilt, wer, __spreadValues({ nach: WEG[i].name }, rest)) } };
}
function angekommen(f, body, plaetze, faelle, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!vonDraussen(f)) return NICHT_DRAUSSEN;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const { am, nachgetragen } = a.setzen, rest = nachgetragen ? NACH : {};
  if (!istDraussen(f)) {
    if (nachgetragen) return { ok: true, setzen: { fall: {}, verlauf: eintrag("angekommen", am, wer, __spreadValues({ text: "Bereits eingetragen." }, rest)) } };
    return istAnwesend(f) ? nein3("gleich", "Die Ankunft des Patienten ist bereits eingetragen.") : NICHT_DRAUSSEN;
  }
  const p = platzPruefen(body.platz_id, f.id, plaetze, faelle.filter((x) => x.stelle_id === f.stelle_id));
  if (p.ok === false) return p;
  const gilt = dazwischen(f, 3, am), platz = p.setzen.platz_id;
  return {
    ok: true,
    setzen: {
      fall: __spreadValues({ stand: "wartet", angekommen_am: pbZeit(gilt), platz_id: platz }, platz ? { halt_platz_id: "" } : {}),
      verlauf: eintrag("angekommen", gilt, wer, __spreadValues({ nach: platz ? platzName(platz, plaetze, "") : "" }, rest))
    }
  };
}
function zeitBerichtigen(f, body, wer, jetzt) {
  var _a;
  const zu = offen(f);
  if (zu) return zu;
  if (!vonDraussen(f)) return NICHT_DRAUSSEN;
  const i = WEG.findIndex((w2) => w2.id === body.zeit);
  if (i < 0) return nein3("zeit", "Diese Zeit gibt es nicht.");
  const w = WEG[i], alt = zeitMs(f[w.feld]), hier = w.id === "angekommen";
  if (hier && alt === null) return nein3("nicht_da", "Zuerst „Eingetroffen“ eintragen, dann lässt sich die Zeit berichtigen.");
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const rest = __spreadValues({ text: w.name, von: alt === null ? "noch offen" : uhrzeitBerlin(alt) }, a.setzen.nachgetragen ? NACH : {});
  if (txt(body.um).trim() === "") {
    if (alt === null) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
    if (hier) {
      if (f.stand !== "wartet" || zeitMs(f.behandlung_ab) !== null) return nein3("in_behandlung", "Entfernen ist nur möglich, solange der Patient im Wartebereich ist. Die Uhrzeit lässt sich berichtigen.");
      return { ok: true, setzen: { fall: { stand: "draussen", angekommen_am: "", platz_id: "" }, verlauf: eintrag("zeit_berichtigt", a.setzen.am, wer, __spreadProps(__spreadValues({}, rest), { nach: "entfernt, wieder im Außeneinsatz" })) } };
    }
    if (i < 2 && zeitMs(f[WEG[1 - i].feld]) === null) return nein3("zeit_beginn", "Der Beginn muss stehen bleiben. Bitte die Uhrzeit berichtigen.");
    return { ok: true, setzen: { fall: { [w.feld]: "" }, verlauf: eintrag("zeit_berichtigt", a.setzen.am, wer, __spreadProps(__spreadValues({}, rest), { nach: "entfernt" })) } };
  }
  const t = zeitMs(body.um);
  if (t === null) return nein3("um", "Die Uhrzeit ist nicht lesbar.");
  if (t > jetzt + GRENZEN.UHR_VOR_MIN * MINUTE) return nein3("um", "Die Uhrzeit liegt in der Zukunft.");
  if (t < ((_a = zeitMs(f.erfasst_am)) != null ? _a : jetzt) - GRENZEN.NACHTRAG_H * STUNDE) return nein3("um", `Höchstens ${GRENZEN.NACHTRAG_H} Stunden vor dem Beginn.`);
  if (alt !== null && Math.floor(alt / MINUTE) === Math.floor(t / MINUTE)) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  for (let k = 0; k < WEG.length; k++) {
    const x = zeitMs(f[WEG[k].feld]);
    if (x === null || k === i) continue;
    if (k < i && t < Math.floor(x / MINUTE) * MINUTE) return nein3("um", `Das liegt vor „${WEG[k].name}“ (${uhrzeitBerlin(x)}).`);
    if (k > i && Math.floor(t / MINUTE) > Math.floor(x / MINUTE)) return nein3("um", `Das liegt nach „${WEG[k].name}“ (${uhrzeitBerlin(x)}).`);
  }
  const ende = zeitMs(f.beendet_am), beh = zeitMs(f.behandlung_ab);
  if (ende !== null && Math.floor(t / MINUTE) > Math.floor(ende / MINUTE)) return nein3("um", `Das liegt nach dem Ende (${uhrzeitBerlin(ende)}).`);
  if (beh !== null && Math.floor(t / MINUTE) > Math.floor(beh / MINUTE)) return nein3("um", `Das liegt nach dem Beginn der Behandlung (${uhrzeitBerlin(beh)}).`);
  const neu = Math.min(t, jetzt);
  return { ok: true, setzen: { fall: { [w.feld]: pbZeit(dazwischen(f, i, neu)) }, verlauf: eintrag("zeit_berichtigt", a.setzen.am, wer, __spreadProps(__spreadValues({}, rest), { nach: uhrzeitBerlin(neu) })) } };
}
var ortText = (ort, genau) => [ort, genau].filter(Boolean).join(", ");
function ortTruppAendern(f, body, dienst, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!vonDraussen(f)) return NICHT_DRAUSSEN;
  const a = amLesen(body.am, jetzt);
  if (a.ok === false) return a;
  const p = ortPruefen(body, f);
  if (p.ok === false) return p;
  const bisher = truppLesen(f.trupp);
  const t = hat(body, "trupp") ? truppAuswahl(body.trupp, dienst, bisher, true, jetzt) : { ok: true, setzen: bisher };
  if (t.ok === false) return t;
  const fall = {}, was = [];
  if (p.setzen.ort !== txt(f.ort) || p.setzen.ort_genau !== txt(f.ort_genau)) {
    fall.ort = p.setzen.ort;
    fall.ort_genau = p.setzen.ort_genau;
    was.push(`Ort: ${ortText(p.setzen.ort, p.setzen.ort_genau) || "ohne Angabe"}`);
  }
  if (t.setzen.map((x) => x.id).sort().join() !== bisher.map((x) => x.id).sort().join()) {
    fall.trupp = t.setzen;
    was.push(`Trupp: ${t.setzen.map((x) => x.name).filter(Boolean).join(", ") || "niemand eingetragen"}`);
  }
  if (!was.length) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  return { ok: true, setzen: { fall, verlauf: eintrag("ort_trupp", a.setzen.am, wer, __spreadValues({ text: was.join(". ") }, a.setzen.nachgetragen ? NACH : {})) } };
}
function freihalten(f, body, plaetze, faelle, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  const id = txt(body.platz_id), alt = txt(f.halt_platz_id);
  if (id === alt) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  if (id === "") return { ok: true, setzen: { fall: { halt_platz_id: "" }, verlauf: eintrag("freihalten", jetzt, wer, { von: platzName(alt, plaetze, "Platz"), nach: "" }) } };
  if (!istDraussen(f)) return NICHT_DRAUSSEN;
  const hier = faelle.filter((x) => x.stelle_id === f.stelle_id);
  const p = platzPruefen(id, f.id, plaetze, hier);
  if (p.ok === false) return p;
  const andere = gehaltenFuer(id, hier.filter((x) => x.id !== f.id));
  if (andere) return nein3("platz_gehalten", `${platzName(id, plaetze, "Der Platz")} ist bereits für Nr. ${andere.nummer} freigehalten.`);
  return { ok: true, setzen: { fall: { halt_platz_id: id }, verlauf: eintrag("freihalten", jetzt, wer, __spreadProps(__spreadValues({}, alt ? { von: platzName(alt, plaetze, "Platz") } : {}), { nach: platzName(id, plaetze, "") })) } };
}
function stelleWechseln(f, ziel, von, alle, wer, jetzt) {
  const zu = offen(f);
  if (zu) return zu;
  if (!istDraussen(f)) return istAnwesend(f) ? nein3("nicht_draussen", "Der Patient ist bereits in der Behandlungsstelle. Zur Übergabe bitte beenden mit „An eine andere Behandlungsstelle“.") : nichtDa(f);
  if (!ziel || ziel.einsatz_id !== f.einsatz_id || ziel.organization_id !== f.organization_id) return nein3("stelle", "Diese Behandlungsstelle gibt es in diesem Dienst nicht.");
  if (ziel.id === f.stelle_id) return nein3("gleich", "Keine Änderung gegenüber dem bisherigen Stand.");
  if (!stelleOffen(ziel, alle, jetzt)) return nein3("stelle_zu", `${ziel.name} ist nicht mehr offen.`);
  const belegt = alle.some((x) => x.id !== f.id && x.stelle_id === ziel.id && x.nummer === f.nummer);
  return {
    ok: true,
    setzen: { fall: __spreadValues({ stelle_id: ziel.id, halt_platz_id: "", platz_id: "" }, belegt ? { nummer: naechsteNummer(alle) } : {}), verlauf: eintrag("stelle_gewechselt", jetzt, wer, { von: von.name, nach: ziel.name }) }
  };
}

// src/lib/sanitaet/aehnlich.ts
function jahre(f) {
  const t = einzeilig(f.alter_wert);
  if (!/^[0-9]{1,3}$/.test(t)) return null;
  return f.alter_einheit === "monate" ? Number(t) / 12 : Number(t);
}
function alterPasst(a, b) {
  const x = jahre(a), y = jahre(b);
  if (x === null || y === null) return true;
  return Math.abs(x - y) <= (a.alter_geschaetzt || b.alter_geschaetzt ? 10 : 1);
}
var kz = (x) => einzeilig(x).toLowerCase().replace(/[^a-z0-9äöü]+/g, "");
function aehnlicheFaelle(neu, faelle, jetzt) {
  const ini = initialenAus(neu.vorname, neu.name) || initialenSauber(neu.initialen);
  const kennzeichen = kz(neu.kennzeichen);
  if (!ini && !kennzeichen) return [];
  return faelle.filter((f) => f.id !== neu.id && f.stand !== "storniert").map((f) => ({ f, an: beginnMs(f), k: kennzeichen !== "" && kz(f.kennzeichen) === kennzeichen })).filter((x) => x.an !== null && jetzt - x.an <= GRENZEN.AEHNLICH_H * STUNDE && (x.k || ini !== "" && txt(x.f.initialen) === ini && alterPasst(neu, x.f))).sort((a, b) => Number(b.k) - Number(a.k) || b.an - a.an || b.f.nummer - a.f.nummer).slice(0, GRENZEN.AEHNLICH_MAX).map((x) => ({ id: x.f.id, nummer: x.f.nummer, kurz: txt(x.f.initialen), alter: alterText(x.f), um: uhrzeitBerlin(x.an), gleichesKennzeichen: x.k, draussen: istDraussen(x.f) }));
}

// src/lib/sanitaet/vorbelegung.ts
function vorbelegungAus(f, einsatz) {
  const w = {};
  const setze = (k, v) => {
    if (v !== "") w[k] = v;
  };
  setze("einsatz_nr", einzeilig(einsatz.nummer));
  const beginn = beginnMs(f);
  if (beginn !== null) w.einsatz_datum = berlinTeile(beginn).tag;
  const uhr = (k, ms) => {
    if (ms !== null) w[k] = uhrzeitBerlin(ms);
  };
  if (vonDraussen(f)) {
    uhr("zeit_uebernahme", zeitMs(f.los_am));
    uhr("zeit_ankunft_patient", zeitMs(f.patient_am));
    uhr("zeit_abfahrt", zeitMs(f.unterwegs_am));
  } else uhr("zeit_ankunft_patient", ankunftMs(f));
  if (f.stand === "beendet" && f.verbleib === "rettungsdienst") uhr("zeit_uebergabe", zeitMs(f.beendet_am));
  setze("name", einzeilig(f.name));
  setze("vorname", einzeilig(f.vorname));
  const alter = einzeilig(f.alter_wert);
  if (/^[0-9]{1,3}$/.test(alter) && f.alter_einheit === "jahre") {
    w.alter_wert = String(Number(alter));
    w.alter_einheit = "jahre";
    if (f.alter_geschaetzt) w.alter_geschaetzt = true;
  }
  return w;
}
var FALL_ZEITEN = ["zeit_uebernahme", "zeit_ankunft_patient", "zeit_abfahrt", "zeit_uebergabe"];
function zeitenNachziehen(werte, vorher, nachher) {
  if (!werte) return null;
  const aus = __spreadValues({}, werte);
  let anders = false;
  for (const k of FALL_ZEITEN) {
    const alt = txt(vorher[k]), neu = txt(nachher[k]);
    if (alt === neu || alt === "" || txt(werte[k]) !== alt) continue;
    if (neu === "") delete aus[k];
    else aus[k] = neu;
    anders = true;
  }
  return anders ? aus : null;
}
var VERWALTUNG = ["einsatz_nr", "unterschrift", "protokoll_version", "absender", "frist", "abgesendet", "eingang_sha256", "aenderungen", "sanitaetsdienst"];
function leererWert(v) {
  if (v === null || v === void 0 || v === false) return true;
  if (typeof v === "string") return einzeilig(v) === "";
  if (Array.isArray(v)) return v.every(leererWert);
  if (typeof v === "object") return Object.keys(v).every((k) => leererWert(v[k]));
  return false;
}
function dokuLeer(werte, vorbelegt = {}) {
  let o = werte;
  if (typeof o === "string") {
    if (o.trim() === "") return true;
    try {
      o = JSON.parse(o);
    } catch (e) {
      return false;
    }
  }
  if (o === null || o === void 0) return true;
  if (typeof o !== "object" || Array.isArray(o)) return false;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (VERWALTUNG.indexOf(k) >= 0 || leererWert(v)) continue;
    if (Object.prototype.hasOwnProperty.call(vorbelegt, k) && txt(v) !== "" && txt(v) === txt(vorbelegt[k])) continue;
    return false;
  }
  return true;
}

// src/lib/sanitaet/aufbewahrung.ts
function abschlussPruefen(f, z, personId) {
  if (f.stand === "storniert") return { ok: false, grund: "storniert", fehler: "Dieser Fall ist storniert." };
  if (txt(f.ueberfuehrt_am)) return { ok: false, grund: "abgeschlossen", fehler: "Das Protokoll ist bereits abgeschlossen." };
  if (!darfAbschliessen(z, personId, f)) return { ok: false, grund: "recht", fehler: "Dieses Protokoll kannst du nicht abschließen." };
  if (f.stand !== "beendet") return { ok: false, grund: "verbleib", fehler: "Zuerst den Verbleib eintragen." };
  return { ok: true, setzen: { fallId: f.id } };
}
function zuUeberfuehren(stelle, faelle, jetzt) {
  const ende = stelleEnde(stelle, faelle);
  if (ende === null || jetzt <= ende + GRENZEN.UEBERFUEHREN_H * STUNDE) return [];
  return faelle.filter((f) => f.stelle_id === stelle.id && f.stand !== "storniert" && !txt(f.ueberfuehrt_am)).map((f) => ({ id: f.id, ohneVerbleib: f.stand !== "beendet" }));
}
function arbeitsdatenLoeschbar(f, jetzt) {
  var _a;
  const t = (_a = zeitMs(f.ueberfuehrt_am)) != null ? _a : f.stand === "storniert" ? zeitMs(f.storniert_am) : null;
  return t !== null && jetzt > t + GRENZEN.ARBEITSDATEN_TAGE * TAG;
}
function nachweisLoeschbar(am, jetzt) {
  const t = zeitMs(am);
  return t !== null && jetzt > t + GRENZEN.ZUGRIFFE_TAGE * TAG;
}
function zugriffSchreiben(art, letzter, jetzt) {
  if (art === "name") return true;
  const t = zeitMs(letzter);
  return t === null || t > jetzt || jetzt - t >= GRENZEN.ZUGRIFF_FENSTER_MIN * MINUTE;
}

// src/lib/sanitaet/ansicht.ts
function fallAnsicht(f, plaetze, alle, w, jetzt) {
  return __spreadProps(__spreadValues({}, tafelZeile(f, plaetze, alle, w, jetzt)), {
    stelle_id: f.stelle_id,
    hat_name: einzeilig(f.name) !== "" || einzeilig(f.vorname) !== "",
    unbekannt: f.unbekannt === true,
    alter_wert: txt(f.alter_wert),
    alter_einheit: f.alter_einheit || "",
    alter_geschaetzt: f.alter_geschaetzt === true,
    platz_id: txt(f.platz_id),
    erfasst_am: txt(f.erfasst_am),
    ankunft_angegeben: txt(f.ankunft_angegeben),
    eingeschaetzt_am: txt(f.eingeschaetzt_am),
    letzte_sichtung_am: txt(f.letzte_sichtung_am),
    letzte_sichtung_von: txt(f.letzte_sichtung_von),
    behandlung_ab: txt(f.behandlung_ab),
    zustaendig_id: txt(f.zustaendig),
    abschluss_durch: txt(f.abschluss_durch),
    beendet_am: txt(f.beendet_am),
    verbleib: txt(f.verbleib),
    verbleib_an: txt(f.verbleib_an),
    verbleib_text: txt(f.verbleib_text),
    storniert_am: txt(f.storniert_am),
    storno_grund: txt(f.storno_grund),
    ueberfuehrt_am: txt(f.ueberfuehrt_am),
    von_draussen: vonDraussen(f),
    los_am: txt(f.los_am),
    patient_am: txt(f.patient_am),
    unterwegs_am: txt(f.unterwegs_am),
    angekommen_am: txt(f.angekommen_am),
    ort: txt(f.ort),
    ort_genau: txt(f.ort_genau),
    trupp: truppLesen(f.trupp),
    halt_platz_id: txt(f.halt_platz_id),
    halt_belegt: haltBelegt(f, plaetze, alle)
  });
}
var FELDER_GERAET = [
  "id",
  "stelle_id",
  "nummer",
  "version",
  "kennzeichen",
  "initialen",
  "unbekannt",
  "alter_wert",
  "alter_einheit",
  "alter_geschaetzt",
  "beschwerde",
  "stufe",
  "stand",
  "platz_id",
  "erfasst_am",
  "ankunft_angegeben",
  "eingeschaetzt_am",
  "letzte_sichtung_am",
  "behandlung_ab",
  "zustaendig_name",
  "beendet_am",
  "verbleib",
  "verbleib_an",
  "los_am",
  "patient_am",
  "unterwegs_am",
  "angekommen_am",
  "ort",
  "ort_genau",
  "halt_platz_id"
];
function fallFuerGeraet(f) {
  const aus = { hat_name: einzeilig(f.name) !== "" || einzeilig(f.vorname) !== "" };
  for (const k of FELDER_GERAET) {
    const v = f[k];
    if (v !== void 0 && v !== "" && v !== false) aus[k] = v;
  }
  const trupp = truppLesen(f.trupp);
  if (trupp.length) aus.trupp = trupp;
  return aus;
}
function faelleFuerGeraet(stelleId, faelle) {
  return faelle.filter((f) => f.stelle_id === stelleId && (istLaufend(f) || f.stand === "beendet" && !txt(f.ueberfuehrt_am))).map(fallFuerGeraet);
}
function tafelFuerBildschirm(t) {
  return __spreadProps(__spreadValues({}, t), { protokollOffen: [] });
}
function verlaufKurz(v) {
  const aus = { art: txt(v.art), am: txt(v.am), wer: txt(v.person_name) };
  if (txt(v.von) !== "") aus.von = txt(v.von);
  if (txt(v.nach) !== "") aus.nach = txt(v.nach);
  if (txt(v.text) !== "") aus.text = txt(v.text);
  if (v.nachgetragen === true) aus.nachgetragen = true;
  return aus;
}

// src/lib/sanitaet/bildschirm.ts
var CODE_ZEICHEN = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
var CODE_LAENGE = 8;
function codeSauber(x) {
  const s = txt(x).toUpperCase().replace(/[^A-Z0-9]+/g, "");
  if (s.length !== CODE_LAENGE) return "";
  for (let i = 0; i < s.length; i++) if (CODE_ZEICHEN.indexOf(s.charAt(i)) < 0) return "";
  return s;
}
function codeText(code) {
  return code.slice(0, 4) + "-" + code.slice(4);
}
function pinSauber(x) {
  const s = einzeilig(x);
  return /^[0-9]{4,8}$/.test(s) ? s : "";
}
function bildschirmName(x) {
  return einzeilig(x).slice(0, LAENGEN.STELLE) || "Bildschirm";
}
function bildschirmGilt(o) {
  const { bildschirm: b, stelle: s, einsatz: e } = o;
  const nein4 = (grund, fehler) => ({ ok: false, grund, fehler });
  if (!b || b.status !== "gekoppelt") return nein4("getrennt", "Dieser Bildschirm ist nicht gekoppelt.");
  if (!o.modul || !s || !e || s.id !== b.stelle_id || s.einsatz_id !== e.id || s.organization_id !== b.organization_id || e.organization_id !== b.organization_id || istProbe(e)) {
    return nein4("getrennt", "Dieser Bildschirm ist nicht gekoppelt.");
  }
  if (e.status !== "aktiv" || !stelleOffen(s, o.faelle, o.jetzt)) return nein4("beendet", "Der Dienst ist beendet.");
  return { ok: true, setzen: {} };
}
function codeGilt(b, jetzt) {
  const bis = b ? zeitMs(b.code_bis) : null;
  return !!b && b.status === "wartet" && bis !== null && jetzt <= bis;
}

// src/lib/protokoll.ts
var NEUE_FASSUNG = 2;

// src/lib/sanitaet/protokoll.ts
var GESPERRT = [...VERWALTUNG, "signature"];
function dokuWertePruefen(roh) {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) return { ok: false, grund: "werte", fehler: "Die Angaben sind nicht lesbar." };
  const w = {};
  for (const k of Object.keys(roh)) {
    if (k === "__proto__" || GESPERRT.indexOf(k) >= 0) continue;
    w[k] = roh[k];
  }
  if (JSON.stringify(w).length > GRENZEN.DOKU_ZEICHEN) return { ok: false, grund: "zu_gross", fehler: "Das Protokoll ist zu groß zum Speichern." };
  return { ok: true, setzen: w };
}
function signaturPruefen(roh) {
  const s = txt(roh);
  if (s === "") return { ok: true, setzen: { signature: "" } };
  if (!/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(s) || s.length > GRENZEN.SIGNATUR_ZEICHEN) return { ok: false, grund: "signatur", fehler: "Die Unterschrift ist nicht lesbar. Bitte erneut unterschreiben." };
  return { ok: true, setzen: { signature: s } };
}
var ZUSAMMEN = [["name", "vorname"], ["gebdatum", "gebdatum_geschaetzt", "alter_wert", "alter_einheit", "alter_geschaetzt"], ["einsatz_datum"], ...FALL_ZEITEN.map((k) => [k])];
function werteErgaenzen(werte, vorbelegt) {
  const aus = __spreadValues({}, werte);
  for (const gruppe of ZUSAMMEN) {
    if (gruppe.some((k) => !leererWert(werte[k]))) continue;
    for (const k of gruppe) if (!leererWert(vorbelegt[k])) aus[k] = vorbelegt[k];
  }
  return aus;
}
function protokollTitel(w, nummer) {
  const name = [einzeilig(w.vorname), einzeilig(w.name)].filter(Boolean).join(" ");
  if (name) return `Patientendoku: ${name}`;
  const nr2 = einzeilig(w.einsatz_nr);
  return `Patientendoku: ${nr2 ? "Einsatz " + nr2 + ", " : ""}Nr. ${nummer}`;
}
function geschriebenDazu(bisher, wer, am) {
  let l = bisher;
  if (typeof l === "string") {
    try {
      l = JSON.parse(l);
    } catch (e) {
      l = [];
    }
  }
  const aus = [];
  for (const x of Array.isArray(l) ? l : []) {
    if (x && typeof x === "object" && txt(x.id) !== "" && txt(x.id) !== wer.id) aus.push({ id: txt(x.id), name: txt(x.name), am: txt(x.am) });
  }
  return [...aus, { id: wer.id, name: einzeilig(wer.name), am }];
}
function mitschreibende(geschrieben, dienst) {
  return geschrieben.map((g) => txt(g.id)).filter((id, i, alle) => {
    if (id === "" || alle.indexOf(id) !== i) return false;
    const eigene = dienst.filter((e) => e.user_id === id);
    return !eigene.some((e) => e.status === "entzogen") || eigene.some((e) => e.status === "aktiv" && bestaetigt(e));
  });
}
function sanitaetSchluessel(o) {
  const { fall: f } = o;
  const v = verbleibInfo(f.verbleib);
  const verlauf = [];
  let zeichen = 0;
  for (let i = o.verlauf.length - 1; i >= 0; i--) {
    const x = verlaufKurz(o.verlauf[i]);
    zeichen += JSON.stringify(x).length;
    if (zeichen > GRENZEN.VERLAUF_ZEICHEN) break;
    verlauf.unshift(x);
  }
  const aus = {
    fall_id: f.id,
    einsatz_id: f.einsatz_id,
    stelle_id: o.stelle.id,
    stelle: o.stelle.name,
    nummer: f.nummer,
    kennzeichen: txt(f.kennzeichen),
    alter: alterText(f),
    beschwerde: txt(f.beschwerde),
    stufe: stufeLesen(f.stufe),
    stufe_text: stufeText(f.stufe),
    erfasst_am: txt(f.erfasst_am),
    ankunft_angegeben: txt(f.ankunft_angegeben),
    behandlung_ab: txt(f.behandlung_ab),
    beendet_am: txt(f.beendet_am),
    verbleib_id: v ? v.id : "",
    verbleib: v ? v.name : "",
    verbleib_an: txt(f.verbleib_an),
    verbleib_text: txt(f.verbleib_text),
    abschluss: o.abschluss.art,
    abschluss_am: o.abschluss.am,
    geschrieben: o.geschrieben.map((g) => ({ name: g.name, am: g.am })),
    schreiber: mitschreibende(o.geschrieben, o.dienst),
    verlauf
  };
  if (o.abschluss.ohneVerbleib) aus.ohne_verbleib = true;
  const draussen = wegFuerProtokoll(f);
  if (draussen) aus.draussen = draussen;
  if (verlauf.length < o.verlauf.length) aus.verlauf_gekuerzt = o.verlauf.length - verlauf.length;
  return aus;
}
function protokollWerte(o) {
  const aus = werteErgaenzen(o.werte, o.vorbelegt);
  for (const k of GESPERRT) delete aus[k];
  aus.einsatz_nr = nummerSauber(o.einsatzNummer);
  aus.protokoll_version = NEUE_FASSUNG;
  if (txt(o.signature) !== "") aus.signature = txt(o.signature);
  return aus;
}
var NICHT_ABGESCHLOSSEN = "Nicht abgeschlossen. 24 Stunden nach dem Ende des Dienstes vom Server übernommen.";

// src/lib/sanitaet/auswertung.ts
var AUSWERTUNG_AB = 5;
var ZEITEN_AB = 3;
var ANDERES = ["polizei", "verstorben", "sonstiges", ""];
var SAEULEN_MAX = 12;
var SCHRITTE = [1, 2, 3, 6, 12, 24];
var LEER = {
  nur_gesamt: true,
  draussen: 0,
  draussen_min: null,
  uebergeben: 0,
  unter18: 0,
  ohne_alter: 0,
  ohne_beginn: 0,
  schritt: 1,
  saeulen: [],
  stufen: [],
  verbleib: [],
  voll: null
};
var schnitt = (l) => l.length < ZEITEN_AB ? null : Math.round(l.reduce((s, x) => s + x, 0) / l.length);
var zwei3 = (n) => (n < 10 ? "0" : "") + n;
function gezaehlt(stelle, faelle) {
  return faelle.filter((f) => f.stelle_id === stelle.id && f.stand !== "storniert");
}
function saeulenVon(zeiten) {
  if (!zeiten.length) return { schritt: 1, saeulen: [] };
  const wand = zeiten.map((ms) => {
    const t = berlinTeile(ms);
    return Math.round(Date.UTC(t.jahr, t.monat - 1, t.tagImMonat) / STUNDE) + t.stunde;
  });
  const von = Math.min(...wand), bis = Math.max(...wand);
  const schritt = SCHRITTE.find((s) => Math.floor(bis / s) - Math.floor(von / s) + 1 <= SAEULEN_MAX) || 24;
  const saeulen = [];
  for (let k = Math.floor(von / schritt); k <= Math.floor(bis / schritt); k++) {
    const d = new Date(k * schritt * STUNDE);
    saeulen.push({ tag: `${d.getUTCFullYear()}-${zwei3(d.getUTCMonth() + 1)}-${zwei3(d.getUTCDate())}`, h: d.getUTCHours(), n: wand.filter((w) => Math.floor(w / schritt) === k).length });
  }
  return { schritt, saeulen };
}
function vollste(faelle) {
  const w = [];
  for (const f of faelle) {
    if (vonDraussen(f) && zeitMs(f.angekommen_am) === null) continue;
    const von = ankunftMs(f), bis = zeitMs(f.beendet_am);
    if (von === null || bis === null || bis <= von) continue;
    w.push({ t: von, d: 1 }, { t: bis, d: -1 });
  }
  w.sort((a, b) => a.t - b.t || a.d - b.d);
  let da = 0, n = 0, am = 0;
  for (const x of w) {
    da += x.d;
    if (da > n) {
      n = da;
      am = x.t;
    }
  }
  return n ? { n, am: pbZeit(aufFuenfMinuten(am)) } : null;
}
function auswerten(stelle, alle, werte) {
  var _a;
  const f = gezaehlt(stelle, alle);
  if (f.length < AUSWERTUNG_AB) return __spreadValues({ patienten: f.length }, LEER);
  const wege = [];
  for (const x of f) {
    const los = zeitMs(x.los_am), da = zeitMs(x.patient_am);
    if (los !== null && da !== null && da >= los) wege.push(Math.round((da - los) / MINUTE));
  }
  const gewartet = (x) => zeitMs(x.behandlung_ab) === null ? null : wartezeit(x, 0);
  const stufen = [];
  for (const stufe of [...STUFEN.map((s) => s.id), ""]) {
    const l = f.filter((x) => stufeLesen(x.stufe) === stufe);
    if (!l.length) continue;
    const zeiten = l.map(gewartet).filter((x) => x !== null);
    const genug = zeiten.length >= ZEITEN_AB;
    const ziel = genug && stufe ? (_a = werte.ziel[stufe]) != null ? _a : null : null;
    stufen.push({ stufe, n: l.length, gemessen: zeiten.length, schnitt: schnitt(zeiten), ziel, im_ziel: ziel === null ? null : zeiten.filter((x) => x <= ziel).length });
  }
  const verbleib = [];
  for (const v of VERBLEIB) {
    const n = f.filter((x) => x.verbleib === v.id).length;
    if (ANDERES.indexOf(v.id) < 0 && n) verbleib.push({ id: v.id, n });
  }
  verbleib.sort((a, b) => b.n - a.n);
  const anderes = f.length - verbleib.reduce((s, x) => s + x.n, 0);
  if (anderes) verbleib.push({ id: "anderes", n: anderes });
  const alter = f.map(minderjaehrig);
  return __spreadProps(__spreadValues({
    patienten: f.length,
    nur_gesamt: false,
    draussen: f.filter(vonDraussen).length,
    draussen_min: schnitt(wege),
    uebergeben: f.filter((x) => x.verbleib === "rettungsdienst").length,
    unter18: alter.filter((x) => x === true).length,
    ohne_alter: alter.filter((x) => x === null).length,
    ohne_beginn: f.filter((x) => zeitMs(x.behandlung_ab) === null).length
  }, saeulenVon(f.map(beginnMs).filter((x) => x !== null))), {
    stufen,
    verbleib,
    voll: vollste(f)
  });
}
function ausgangName(id) {
  var _a, _b;
  return (_b = (_a = VERBLEIB.find((v) => v.id === id)) == null ? void 0 : _a.name) != null ? _b : "Sonstiger Verbleib";
}
function darfAuswertung(p) {
  return !!p && (p.leitung || p.fuehrung || p.aerztlich);
}
function auswertungFertig(stelle, faelle) {
  return stelle.status === "beendet" && !faelle.some((f) => f.stelle_id === stelle.id && (istLaufend(f) || f.stand !== "storniert" && !txt(f.ueberfuehrt_am)));
}
function dienstEnde(stelle, faelle) {
  const bis = zeitMs(stelle.bis);
  if (bis === null) return null;
  let ende = bis;
  for (const f of faelle) {
    if (f.stelle_id !== stelle.id || f.stand === "storniert") continue;
    const t = zeitMs(f.beendet_am);
    if (t !== null && t <= bis + GRENZEN.UEBERZIEHEN_H * STUNDE) ende = Math.max(ende, t);
  }
  const zu = zeitMs(stelle.beendet_am);
  return zu === null ? ende : Math.min(ende, zu);
}
function dienste(l) {
  var _a;
  const m = {};
  const folge = [];
  for (const x of l) {
    let d = m[x.einsatz_id];
    if (!d) {
      d = m[x.einsatz_id] = { einsatz_id: x.einsatz_id, nummer: x.einsatz_nummer, titel: x.einsatz_titel, von: x.von, bis: x.bis, personen: 0, stellen: [], patienten: 0, uebergeben: null };
      folge.push(d);
    }
    if (x.von < d.von) d.von = x.von;
    if (x.bis > d.bis) d.bis = x.bis;
    d.personen = Math.max(d.personen, x.personen);
    d.patienten += x.zahlen.patienten;
    if (!x.zahlen.nur_gesamt) d.uebergeben = ((_a = d.uebergeben) != null ? _a : 0) + x.zahlen.uebergeben;
    d.stellen.push(x);
  }
  for (const d of folge) d.stellen.sort((a, b) => a.von < b.von ? -1 : a.von > b.von ? 1 : a.stelle_name < b.stelle_name ? -1 : 1);
  return folge.sort((a, b) => a.von < b.von ? 1 : a.von > b.von ? -1 : 0);
}
function jahrSumme(l) {
  return {
    dienste: l.length,
    patienten: l.reduce((s, d) => s + d.patienten, 0),
    uebergeben: l.reduce((s, d) => {
      var _a;
      return s + ((_a = d.uebergeben) != null ? _a : 0);
    }, 0),
    /** Dienste mit Patienten, bei denen eine Stelle nur die Gesamtzahl hat */
    ohne: l.filter((d) => d.stellen.some((x) => x.zahlen.nur_gesamt && x.zahlen.patienten > 0)).length
  };
}
function dauerMs(von, bis) {
  const a = zeitMs(von), b = zeitMs(bis);
  return a === null || b === null ? 0 : Math.max(0, b - a);
}
function mehrereTage(z) {
  return z.saeulen.length > 1 && z.saeulen[0].tag !== z.saeulen[z.saeulen.length - 1].tag;
}
function jahrVon(am) {
  const t = zeitMs(am);
  return t === null ? null : berlinTeile(t).jahr;
}
function jahrSpanne(jahr) {
  const g = jahrGrenzen(jahr);
  return { von: pbZeit(g.von), bis: pbZeit(g.bis) };
}

// src/lib/sanitaet/dienstzeiten.ts
var GLEICH_MIN = 5;
var minute = (ms) => Math.floor(ms / MINUTE) * MINUTE;
function dienstRaum(stellen, faelle) {
  let von = Infinity, bis = -Infinity;
  for (const s of stellen) {
    const a = zeitMs(s.von), e = dienstEnde(s, faelle);
    if (s.status !== "beendet" || a === null || e === null) return null;
    if (e <= a) continue;
    von = Math.min(von, a);
    bis = Math.max(bis, e);
  }
  return bis > von ? { von: minute(von), bis: minute(bis) } : null;
}
function dienstzeit(e, raum) {
  if (!raum || e.status !== "aktiv" && e.status !== "ausgetragen" || !bestaetigt(e)) return null;
  const ab = zeitMs(e.wirksam_ab), weg = e.status === "ausgetragen" ? zeitMs(e.ausgetragen_am) : null;
  if (txt(e.wirksam_ab) !== "" && ab === null) return null;
  if (e.status === "ausgetragen" && weg === null) return null;
  const von = ab === null ? raum.von : Math.max(raum.von, minute(ab)), bis = weg === null ? raum.bis : Math.min(raum.bis, minute(weg));
  if (bis <= von || bis - von > GRENZEN2.MAX_DAUER_H * STUNDE) return null;
  return { user_id: e.user_id, name: txt(e.name), von: pbZeit(von), bis: pbZeit(bis), frueher: bis < raum.bis };
}
function dienstzeiten(eintraege, stellen, faelle) {
  const raum = dienstRaum(stellen, faelle);
  return eintraege.map((e) => dienstzeit(e, raum)).filter((x) => x !== null).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
}
function personenImDienst(eintraege, ende) {
  return eintraege.filter((e) => {
    var _a;
    return (e.status === "aktiv" || e.status === "ausgetragen") && bestaetigt(e) && (ende === null || ((_a = zeitMs(e.wirksam_ab)) != null ? _a : 0) < ende);
  }).length;
}
var nah = (a, b) => {
  const x = zeitMs(a), y = zeitMs(b);
  return x !== null && y !== null && Math.abs(x - y) <= GLEICH_MIN * MINUTE;
};
function zeitenAbgleich(eintraege, zeiten) {
  const r = { gleich: [], anders: [], fehlt: [], fertig: 0 };
  for (const e of eintraege) {
    if (e.status !== "offen") {
      r.fertig++;
      continue;
    }
    const d = zeiten.find((x) => x.user_id === e.user_id) || null;
    const allein = eintraege.filter((x) => x.user_id === e.user_id && x.status !== "abgelehnt").length === 1;
    if (d && allein && nah(e.von, d.von) && nah(e.bis, d.bis)) r.gleich.push({ e, d });
    else r.anders.push({ e, d });
  }
  r.fehlt = zeiten.filter((d) => !eintraege.some((e) => e.user_id === d.user_id));
  return r;
}

// src/lib/sanitaet/server.ts
var FASSUNG = 3;
