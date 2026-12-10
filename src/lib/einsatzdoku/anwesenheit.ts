// „Ich war dabei“ (Sammlung einsatz_anwesenheit): Die Einsatzkraft trägt sich selbst ein, wer Einsätze
// verwaltet bestätigt, korrigiert oder lehnt ab. Die eigene Angabe bleibt als Kopie (angabe), jede Prüfung
// steht im Verlauf. Owner, 05.12.2026: Führungskräfte dürfen ihre eigene Einsatzzeit selbst bestätigen; der
// Eintrag trägt dann sichtbar „selbst bestätigt“ (Feld selbst_bestaetigt und im Verlauf, vom Server gesetzt).
//
// Zwilling der Prüfungen (pruefeEintrag, neuAnwesenheit, aenderungAnwesenheit, loeschenAnwesenheit,
// ueberschneidet, werteGleich, anwesenheitWerte): pb_hooks/einsatzdoku-regeln.js. Nur hier: Zustand und
// Zählung, Überschneidungen einer Person, Stärke, Vorschläge aus dem Protokoll, „Zum Eintragen“, „Zu prüfen“,
// Pläne zum Schreiben.
// Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import type { Anfrage } from '../mpg/schreiben'
import { stichwortKurz } from './alarmtext'
import { beginnText } from './einsatz'
import { einzeilig, hat, mehrzeilig, nummerSauber, txt, wahr, zahl } from './text'
import {
  ANWESENHEIT_STATUS, FUNKTIONEN, GRENZEN, KENNUNG, LAENGEN, OHNE_FAHRZEUG,
  type AnwesenheitStatus, type AnwesenheitWerte, type EdAnwesenheit, type EdEinsatz, type EdEinsatzKurz, type Ebene, type FunktionId,
  istFehler, type Pruefung, type Setzen, type VerlaufEintrag,
} from './typen'
import { einsatzBeginn, MINUTE, pbZeit, STUNDE, TAG, zeitMs } from './zeit'

const FUNKTION_IDS: string[] = FUNKTIONEN.map(f => f.id)
const OHNE_IDS: string[] = OHNE_FAHRZEUG.map(o => o.id)
const STATUS_IDS: string[] = ANWESENHEIT_STATUS.map(s => s.id)

/** Felder, die die Person (oder die Führung) einträgt */
export const WERTE_FELDER = ['funktion', 'atemschutz', 'atemschutz_minuten', 'fahrzeug_id', 'ohne_fahrzeug', 'von', 'bis', 'bemerkung'] as const

/** Was an einem Eintrag nur der Server setzt; bleibt auch für den Superuser (pb_hooks/einsatzdoku-server.js). */
export const ANWESENHEIT_SERVER_FELDER = [
  'quelle', 'eingetragen_von', 'eingetragen_von_name', 'einsatz_nummer', 'einsatz_stichwort', 'einsatz_beginn',
  'angabe', 'verlauf', 'selbst_bestaetigt', 'geprueft_von', 'geprueft_von_name', 'geprueft_am',
] as const

/** Gesäuberte Werte eines Eintrags nach pruefeEintrag */
export interface EintragWerte {
  user_id: string
  funktion: string
  atemschutz: boolean
  atemschutz_minuten: number
  fahrzeug_id: string
  ohne_fahrzeug: string
  von: string
  bis: string
  bemerkung: string
}

/** Wer prüft oder einträgt: Kennung, Name (Server: aus der Anmeldung), darf Einsätze verwalten */
export interface Wer { id: string; name?: string; fuehrung: boolean }

/** Was der Server beim Anlegen oder Ändern setzt (alle Felder außer organization_id) */
export interface AnwesenheitSetzen extends EintragWerte {
  user_name: string
  fahrzeug_name: string
  einsatz_id: string
  einsatz_nummer: string
  einsatz_stichwort: string
  einsatz_beginn: string
  status: AnwesenheitStatus
  quelle: string
  angabe: AnwesenheitWerte
  verlauf: VerlaufEintrag[]
  eingetragen_von: string
  eingetragen_von_name: string
  geprueft_von: string
  geprueft_von_name: string
  geprueft_am: string
  selbst_bestaetigt: boolean
  pruef_grund: string
}

const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })
type Werte = Record<string, unknown>

/** Die vergleichbaren Werte eines Eintrags oder einer Angabe (Zeiten im PocketBase-Format). */
export function anwesenheitWerte(x: unknown): AnwesenheitWerte {
  const o = (x && typeof x === 'object' ? x : {}) as Werte
  const atemschutz = wahr(o.atemschutz)
  const fid = txt(o.fahrzeug_id)
  const v = zeitMs(o.von)
  const b = zeitMs(o.bis)
  const m = zahl(o.atemschutz_minuten)
  return {
    funktion: txt(o.funktion),
    atemschutz,
    atemschutz_minuten: atemschutz && Number.isFinite(m) ? m : 0,
    fahrzeug_id: fid,
    ohne_fahrzeug: fid ? '' : txt(o.ohne_fahrzeug),
    von: v === null ? '' : pbZeit(v),
    bis: b === null ? '' : pbZeit(b),
  }
}

/** Gleiche Werte (Funktion, Atemschutz, Fahrzeug, Zeiten)? Fehlt eine Seite: nein. */
export function werteGleich(a: unknown, b: unknown): boolean {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const x = anwesenheitWerte(a)
  const y = anwesenheitWerte(b)
  return x.funktion === y.funktion && x.atemschutz === y.atemschutz && x.atemschutz_minuten === y.atemschutz_minuten &&
    x.fahrzeug_id === y.fahrzeug_id && x.ohne_fahrzeug === y.ohne_fahrzeug && x.von === y.von && x.bis === y.bis
}

/**
 * Überschneidet sich der Eintrag mit einem anderen, nicht abgelehnten Eintrag derselben Person im selben
 * Einsatz? (Mehrere Schichten je Einsatz sind erlaubt, nur nicht zur selben Zeit.)
 */
export function ueberschneidet(neu: { id?: unknown; user_id?: unknown; einsatz_id?: unknown; von?: unknown; bis?: unknown }, andere: unknown[] | null | undefined): boolean {
  const v = zeitMs(neu.von)
  const b = zeitMs(neu.bis)
  if (v === null || b === null) return false
  const id = txt(neu.id)
  const einsatz = txt(neu.einsatz_id)
  for (const x of andere || []) {
    if (!x || typeof x !== 'object') continue
    const a = x as Werte
    if (id && txt(a.id) === id) continue
    if (txt(a.user_id) !== txt(neu.user_id)) continue
    if (einsatz && txt(a.einsatz_id) !== einsatz) continue
    if (txt(a.status) === 'abgelehnt') continue
    const av = zeitMs(a.von)
    const ab = zeitMs(a.bis)
    if (av === null || ab === null) continue
    if (av < b && v < ab) return true
  }
  return false
}

/**
 * Einen Eintrag prüfen (anlegen oder ändern, die Person selbst oder die Führung):
 * Person (ohne Führung nur man selbst), Funktion, Atemschutz (Minuten nur mit Haken, ganz, 0 bis 600, nicht
 * länger als der Eintrag), Fahrzeug oder „ohne Fahrzeug“, Zeiten (Beginn und Ende, Ende nach Beginn, höchstens
 * 24 Stunden, Ende höchstens 10 Minuten in der Zukunft, Beginn höchstens 6 Stunden vor dem Einsatz, Ende nach dem
 * Einsatzbeginn; kennt man vom Einsatz nur den Tag, gilt der Tagesbeginn), ohne Führung höchstens 30 Tage nach dem
 * Einsatzbeginn,
 * Bemerkung höchstens 300 Zeichen, keine Überschneidung im selben Einsatz.
 * Ob Person und Fahrzeug zur Organisation gehören, prüft der Hook in der Datenbank.
 */
export function pruefeEintrag(
  eingabe: unknown, einsatz: Partial<EdEinsatz> | null | undefined, jetzt: number,
  wer: { id: string; fuehrung: boolean }, andere: unknown[] = [],
): Pruefung<EintragWerte> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const u = einzeilig(e.user_id) || txt(wer.id)
  if (!KENNUNG.test(u)) return nein('person', 'Bitte eine Person wählen.')
  const selbst = u === wer.id
  if (!wer.fuehrung && !selbst) return nein('nur_selbst', 'Du kannst nur dich selbst eintragen.')
  const funktion = txt(e.funktion)
  if (FUNKTION_IDS.indexOf(funktion) < 0) return nein('funktion', 'Bitte die Funktion wählen.')
  const atemschutz = wahr(e.atemschutz)
  let minuten = 0
  if (atemschutz) {
    minuten = zahl(e.atemschutz_minuten)
    if (!Number.isInteger(minuten) || minuten < 0 || minuten > GRENZEN.ATEMSCHUTZ_MAX_MIN) {
      return nein('atemschutz_minuten', `Bitte die Minuten unter Atemschutz als ganze Zahl von 0 bis ${GRENZEN.ATEMSCHUTZ_MAX_MIN} eingeben.`)
    }
  }
  const fid = einzeilig(e.fahrzeug_id)
  if (fid && !KENNUNG.test(fid)) return nein('fahrzeug', 'Dieses Fahrzeug gibt es nicht.')
  const ohne = fid ? '' : txt(e.ohne_fahrzeug)
  if (!fid && OHNE_IDS.indexOf(ohne) < 0) return nein('fahrzeug', 'Bitte ein Fahrzeug wählen oder angeben, wie du dabei warst.')
  const v = zeitMs(e.von)
  const b = zeitMs(e.bis)
  if (v === null) return nein('von', 'Bitte den Beginn eintragen.')
  if (b === null) return nein('bis', 'Bitte das Ende eintragen.')
  if (b <= v) return nein('reihenfolge', 'Das Ende muss nach dem Beginn liegen.')
  if (b - v > GRENZEN.MAX_DAUER_H * STUNDE) {
    return nein('dauer', `Ein Eintrag darf höchstens ${GRENZEN.MAX_DAUER_H} Stunden lang sein. Bei längeren Lagen bitte mehrere Einträge.`)
  }
  if (b > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return nein('zukunft', 'Das Ende liegt in der Zukunft.')
  if (atemschutz && minuten * MINUTE > b - v) return nein('atemschutz_dauer', 'Die Zeit unter Atemschutz ist länger als die Einsatzzeit.')
  const beginn = einsatzBeginn(einsatz)
  if (beginn.ms !== null && v < beginn.ms - GRENZEN.VORLAUF_H * STUNDE) {
    return nein('vor_einsatz', `Der Beginn liegt mehr als ${GRENZEN.VORLAUF_H} Stunden vor dem Einsatz.`)
  }
  if (beginn.ms !== null && b <= beginn.ms) return nein('ende_vor_einsatz', 'Das Ende liegt vor dem Beginn des Einsatzes.')
  if (!wer.fuehrung) {
    const bezug = beginn.ms !== null ? beginn.ms : v
    if (jetzt - bezug > GRENZEN.NACHTRAG_TAGE * TAG) {
      return nein('nachtrag', `Selbst eintragen geht bis ${GRENZEN.NACHTRAG_TAGE} Tage nach dem Einsatz. Bitte wende dich an jemanden, der Einsätze verwaltet.`)
    }
  }
  const bemerkung = mehrzeilig(e.bemerkung)
  if (bemerkung.length > LAENGEN.BEMERKUNG) return nein('bemerkung', `Die Bemerkung ist zu lang (höchstens ${LAENGEN.BEMERKUNG} Zeichen).`)
  const einsatzId = txt(e.einsatz_id) || txt(einsatz && einsatz.id)
  if (ueberschneidet({ id: e.id, user_id: u, einsatz_id: einsatzId, von: pbZeit(v), bis: pbZeit(b) }, andere)) {
    return nein('ueberschneidung', selbst ? 'Für diesen Einsatz bist du in dieser Zeit schon eingetragen.' : 'Für diesen Einsatz ist die Person in dieser Zeit schon eingetragen.')
  }
  return { ok: true, werte: { user_id: u, funktion, atemschutz, atemschutz_minuten: minuten, fahrzeug_id: fid, ohne_fahrzeug: ohne, von: pbZeit(v), bis: pbZeit(b), bemerkung } }
}

function nameVon(x: unknown, max: number): string {
  return einzeilig(x).slice(0, max).trim()
}

export interface NeuKontext {
  einsatz: Partial<EdEinsatz>
  jetzt: number
  wer: Wer
  /** Einträge derselben Person im selben Einsatz (für die Überschneidung) */
  andere?: unknown[]
  /** Die Führung übernimmt einen Vorschlag aus einsatz_personen (der Hook hat geprüft, dass die Person dort steht) */
  ausProtokoll?: boolean
  /**
   * Fahrzeuge, die man wählen kann (nicht archiviert, eigene Organisation): Kennung → Name. Fehlt die Sammlung,
   * bleibt es leer, und ein Fahrzeug lässt sich nicht wählen.
   */
  fahrzeuge?: Record<string, string> | null
  /** Name der Person (der Hook liest ihn aus users, nie die E-Mail) */
  personName?: string
}

function karteHat(karte: Record<string, string> | null | undefined, id: string): boolean {
  return !!karte && typeof karte === 'object' && Object.prototype.hasOwnProperty.call(karte, id)
}

/**
 * Anlegen: prüft und liefert alles, was der Server setzt. Ohne Führung immer „offen“; die Führung legt
 * „offen“ oder „bestätigt“ an, auch für sich selbst (dann selbst_bestaetigt). quelle: selbst, wenn die
 * Person sich selbst einträgt, sonst fuehrung bzw. protokoll.
 */
export function neuAnwesenheit(eingabe: unknown, k: NeuKontext): Setzen<AnwesenheitSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const p = pruefeEintrag(e, k.einsatz, k.jetzt, k.wer, k.andere || [])
  if (istFehler(p)) return p
  const w = p.werte
  const selbst = w.user_id === k.wer.id
  const gewuenscht = txt(e.status) || 'offen'
  if (!k.wer.fuehrung && gewuenscht !== 'offen') return nein('status', 'Den Eintrag bestätigt, wer Einsätze verwaltet.')
  if (gewuenscht !== 'offen' && gewuenscht !== 'bestaetigt') return nein('status', 'Ein neuer Eintrag ist offen oder bestätigt.')
  const status = gewuenscht as AnwesenheitStatus
  const am = pbZeit(k.jetzt)
  const werName = nameVon(k.wer.name, LAENGEN.PERSON_NAME) || 'Unbekannt'
  if (w.fahrzeug_id && !karteHat(k.fahrzeuge, w.fahrzeug_id)) return nein('fahrzeug', 'Dieses Fahrzeug gibt es nicht.')
  const fahrzeugName = w.fahrzeug_id ? nameVon(k.fahrzeuge![w.fahrzeug_id], LAENGEN.FAHRZEUG_NAME) : ''
  const geprueft = status === 'bestaetigt'
  return {
    ok: true,
    setzen: {
      ...w,
      user_name: nameVon(k.personName, LAENGEN.PERSON_NAME) || 'Unbekannt',
      fahrzeug_name: fahrzeugName,
      einsatz_id: txt(k.einsatz && k.einsatz.id),
      einsatz_nummer: nummerSauber(k.einsatz && k.einsatz.unit),
      einsatz_stichwort: stichwortKurz(k.einsatz && k.einsatz.keyword),
      einsatz_beginn: beginnText(k.einsatz),
      status,
      quelle: selbst ? 'selbst' : (k.ausProtokoll === true ? 'protokoll' : 'fuehrung'),
      angabe: { ...anwesenheitWerte(w), fahrzeug_name: fahrzeugName },
      verlauf: geprueft ? [{ am, wer_id: k.wer.id, wer_name: werName, status, selbst }] : [],
      eingetragen_von: k.wer.id,
      eingetragen_von_name: werName,
      geprueft_von: geprueft ? k.wer.id : '',
      geprueft_von_name: geprueft ? werName : '',
      geprueft_am: geprueft ? am : '',
      selbst_bestaetigt: geprueft && selbst,
      pruef_grund: '',
    },
  }
}

export interface AenderungKontext {
  /** Der Einsatz, wie er jetzt ist (für die Grenzen der Zeiten) */
  einsatz: Partial<EdEinsatz>
  jetzt: number
  wer: Wer
  andere?: unknown[]
  /** Fahrzeuge, die man wählen kann (wie bei NeuKontext); das bisherige Fahrzeug bleibt auch ohne Eintrag hier gültig */
  fahrzeuge?: Record<string, string> | null
}

function verlaufLesen(x: unknown): VerlaufEintrag[] {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return [] }
  }
  return Array.isArray(v) ? v.filter(y => !!y && typeof y === 'object') as VerlaufEintrag[] : []
}

function angabeLesen(x: unknown): Werte | null {
  let v = x
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return null }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Werte : null
}

/**
 * Ändern eines Eintrags: liefert alles, was der Server setzt, oder warum er ablehnt.
 * - Unveränderlich: Organisation, Einsatz, Person; quelle, eingetragen_*, Kopien vom Einsatz und user_name
 *   setzt der Server zurück.
 * - Die Person selbst (ohne Führung), nur solange offen: Werte ändern mit denselben Prüfungen, die Angabe geht mit.
 * - Die Führung: „bestätigt“ (Werte gleich der Angabe) oder „korrigiert“ (Werte anders, entscheidet der Server),
 *   „abgelehnt“ nur mit Grund, zurück auf „offen“. Prüft sie ihren eigenen Eintrag, steht „selbst bestätigt“
 *   am Eintrag und im Verlauf. „Offen“ für den Eintrag einer anderen Person setzt deren Angabe wieder ein.
 *   Eigene Einträge und solche der Führung ändert sie offen wie die Person selbst (die Angabe geht mit).
 *   Zeiten und Überschneidung gelten auch für die Führung, die 30 Tage nicht.
 * - Jede Prüfung kommt in den Verlauf (höchstens 50, die neuesten bleiben); eine Anfrage ohne Änderung nicht.
 */
export function aenderungAnwesenheit(alt: Partial<EdAnwesenheit>, eingabe: unknown, k: AenderungKontext): Setzen<AnwesenheitSetzen> {
  const e = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Werte
  const a = alt as Werte
  for (const f of ['organization_id', 'einsatz_id', 'user_id']) {
    if (hat(e, f) && txt(e[f]) !== txt(a[f])) return nein('unveraenderlich', 'Einsatz und Person eines Eintrags lassen sich nicht ändern.')
  }
  const eigen = txt(a.user_id) === k.wer.id
  const status = (STATUS_IDS.indexOf(txt(a.status)) >= 0 ? txt(a.status) : 'offen') as AnwesenheitStatus
  const gewuenscht = hat(e, 'status') ? txt(e.status) : status
  if (STATUS_IDS.indexOf(gewuenscht) < 0) return nein('status', 'Unbekannter Status.')
  const verlaufAlt = verlaufLesen(a.verlauf)
  const angabeAlt = angabeLesen(a.angabe) || anwesenheitWerte(a)
  const am = pbZeit(k.jetzt)
  const werName = nameVon(k.wer.name, LAENGEN.PERSON_NAME) || 'Unbekannt'
  const andere = k.andere || []
  const sendetWerte = WERTE_FELDER.some(f => hat(e, f))
  const gemischt = (basis: Werte): Werte => {
    const m: Werte = { id: a.id, einsatz_id: a.einsatz_id, user_id: a.user_id }
    for (const f of WERTE_FELDER) m[f] = hat(e, f) ? e[f] : basis[f]
    return m
  }
  /** Name zum Fahrzeug; null: gibt es nicht (weder wählbar noch das bisherige oder das der Angabe) */
  const fahrzeugNameFuer = (fid: string): string | null => {
    if (!fid) return ''
    if (karteHat(k.fahrzeuge, fid)) return nameVon(k.fahrzeuge![fid], LAENGEN.FAHRZEUG_NAME)
    if (fid === txt(a.fahrzeug_id)) return txt(a.fahrzeug_name)
    if (fid === txt(angabeAlt.fahrzeug_id)) return txt(angabeAlt.fahrzeug_name)
    return null
  }
  const keinFahrzeug = nein('fahrzeug', 'Dieses Fahrzeug gibt es nicht.')
  const fest = {
    user_id: txt(a.user_id),
    user_name: txt(a.user_name),
    einsatz_id: txt(a.einsatz_id),
    einsatz_nummer: txt(a.einsatz_nummer),
    einsatz_stichwort: txt(a.einsatz_stichwort),
    einsatz_beginn: txt(a.einsatz_beginn),
    quelle: txt(a.quelle),
    eingetragen_von: txt(a.eingetragen_von),
    eingetragen_von_name: txt(a.eingetragen_von_name),
  }
  const wieBisher = (): AnwesenheitSetzen => {
    const w = anwesenheitWerte(a)
    return {
      ...fest,
      funktion: w.funktion, atemschutz: w.atemschutz, atemschutz_minuten: w.atemschutz_minuten, fahrzeug_id: w.fahrzeug_id,
      ohne_fahrzeug: w.ohne_fahrzeug, von: w.von, bis: w.bis, bemerkung: mehrzeilig(a.bemerkung),
      fahrzeug_name: w.fahrzeug_id ? txt(a.fahrzeug_name) : '',
      status, angabe: angabeAlt as unknown as AnwesenheitWerte, verlauf: verlaufAlt,
      geprueft_von: txt(a.geprueft_von), geprueft_von_name: txt(a.geprueft_von_name), geprueft_am: txt(a.geprueft_am),
      selbst_bestaetigt: a.selbst_bestaetigt === true, pruef_grund: txt(a.pruef_grund),
    }
  }
  const mitVerlauf = (x: VerlaufEintrag): VerlaufEintrag[] => verlaufAlt.concat([x]).slice(-GRENZEN.VERLAUF_MAX)

  if (!k.wer.fuehrung) {
    if (!eigen) return nein('nicht_eigen', 'Diesen Eintrag kannst du nicht ändern.')
    if (status !== 'offen') return nein('geprueft', 'Dein Eintrag ist schon geprüft und lässt sich nicht mehr ändern.')
    if (gewuenscht !== 'offen') return nein('status', 'Den Eintrag bestätigt, wer Einsätze verwaltet.')
    const p = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: false }, andere)
    if (istFehler(p)) return p
    const fn = fahrzeugNameFuer(p.werte.fahrzeug_id)
    if (fn === null) return keinFahrzeug
    return {
      ok: true,
      setzen: {
        ...wieBisher(), ...p.werte, ...fest, fahrzeug_name: fn, status: 'offen',
        angabe: { ...anwesenheitWerte(p.werte), fahrzeug_name: fn },
      },
    }
  }

  if (gewuenscht === 'offen') {
    if (eigen || txt(a.quelle) !== 'selbst') {
      const p = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
      if (istFehler(p)) return p
      const fn = fahrzeugNameFuer(p.werte.fahrzeug_id)
      if (fn === null) return keinFahrzeug
      return {
        ok: true,
        setzen: {
          ...wieBisher(), ...p.werte, ...fest, fahrzeug_name: fn, status: 'offen',
          angabe: { ...anwesenheitWerte(p.werte), fahrzeug_name: fn },
          verlauf: status !== 'offen' ? mitVerlauf({ am, wer_id: k.wer.id, wer_name: werName, status: 'offen', selbst: eigen }) : verlaufAlt,
          geprueft_von: '', geprueft_von_name: '', geprueft_am: '', selbst_bestaetigt: false, pruef_grund: '',
        },
      }
    }
    // Eintrag einer anderen Person zurück auf offen: ihre Angabe gilt wieder
    const ziel = gemischt({ ...angabeAlt, bemerkung: a.bemerkung })
    if (!werteGleich(ziel, angabeAlt)) {
      return nein('offen_werte', 'Zurück auf offen setzt die Angabe der Person wieder ein. Andere Werte bitte mit „Bestätigen“ speichern.')
    }
    const p = pruefeEintrag(ziel, k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
    if (istFehler(p)) return p
    if (status === 'offen' && werteGleich(a, angabeAlt) && p.werte.bemerkung === mehrzeilig(a.bemerkung)) return { ok: true, setzen: wieBisher() }
    const fn = fahrzeugNameFuer(p.werte.fahrzeug_id)
    if (fn === null) return keinFahrzeug
    return {
      ok: true,
      setzen: {
        ...wieBisher(), ...p.werte, ...fest, fahrzeug_name: fn, status: 'offen',
        verlauf: mitVerlauf({ am, wer_id: k.wer.id, wer_name: werName, status: 'offen', selbst: false }),
        geprueft_von: '', geprueft_von_name: '', geprueft_am: '', selbst_bestaetigt: false, pruef_grund: '',
      },
    }
  }

  if (gewuenscht === 'abgelehnt') {
    const grund = hat(e, 'pruef_grund') ? mehrzeilig(e.pruef_grund) : mehrzeilig(a.pruef_grund)
    if (grund.length < 3) return nein('grund', 'Bitte einen Grund für die Ablehnung eintragen.')
    if (grund.length > LAENGEN.PRUEF_GRUND) return nein('grund_lang', `Der Grund ist zu lang (höchstens ${LAENGEN.PRUEF_GRUND} Zeichen).`)
    let werte: EintragWerte | null = null
    if (sendetWerte) {
      const p = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
      if (istFehler(p)) return p
      werte = p.werte
    }
    if (status === 'abgelehnt' && !sendetWerte && grund === mehrzeilig(a.pruef_grund)) return { ok: true, setzen: wieBisher() }
    const basis = wieBisher()
    const fn = werte ? fahrzeugNameFuer(werte.fahrzeug_id) : basis.fahrzeug_name
    if (fn === null) return keinFahrzeug
    return {
      ok: true,
      setzen: {
        ...basis, ...(werte || {}), ...fest, fahrzeug_name: fn, status: 'abgelehnt',
        verlauf: mitVerlauf({ am, wer_id: k.wer.id, wer_name: werName, status: 'abgelehnt', selbst: eigen, grund }),
        geprueft_von: k.wer.id, geprueft_von_name: werName, geprueft_am: am, selbst_bestaetigt: false, pruef_grund: grund,
      },
    }
  }

  // bestätigt oder korrigiert: entscheidet der Vergleich mit der Angabe
  const p = pruefeEintrag(gemischt(a), k.einsatz, k.jetzt, { id: k.wer.id, fuehrung: true }, andere)
  if (istFehler(p)) return p
  const grund = hat(e, 'pruef_grund') ? mehrzeilig(e.pruef_grund) : ''
  if (grund.length > LAENGEN.PRUEF_GRUND) return nein('grund_lang', `Der Grund ist zu lang (höchstens ${LAENGEN.PRUEF_GRUND} Zeichen).`)
  const neuStatus: AnwesenheitStatus = werteGleich(p.werte, angabeAlt) ? 'bestaetigt' : 'korrigiert'
  if (neuStatus === status && werteGleich(p.werte, a) && p.werte.bemerkung === mehrzeilig(a.bemerkung) && grund === mehrzeilig(a.pruef_grund)) {
    return { ok: true, setzen: wieBisher() }
  }
  const fn = fahrzeugNameFuer(p.werte.fahrzeug_id)
  if (fn === null) return keinFahrzeug
  const eintrag: VerlaufEintrag = { am, wer_id: k.wer.id, wer_name: werName, status: neuStatus, selbst: eigen }
  if (grund) eintrag.grund = grund
  if (neuStatus === 'korrigiert') eintrag.werte = { ...anwesenheitWerte(p.werte), fahrzeug_name: fn }
  return {
    ok: true,
    setzen: {
      ...wieBisher(), ...p.werte, ...fest, fahrzeug_name: fn, status: neuStatus,
      verlauf: mitVerlauf(eintrag),
      geprueft_von: k.wer.id, geprueft_von_name: werName, geprueft_am: am, selbst_bestaetigt: eigen, pruef_grund: grund,
    },
  }
}

/**
 * Löschen (zurückziehen): nur offene Einträge, nur die eigenen oder mit Führung. wer null: Löschen ohne
 * Anfrage (Admin-Oberfläche), dann zählt nur der Status. Geprüfte Einträge sind Nachweise.
 */
export function loeschenAnwesenheit(alt: Partial<EdAnwesenheit>, wer: { id: string; fuehrung: boolean } | null): Setzen<Record<string, never>> {
  if (txt(alt && alt.status) !== 'offen') return nein('nachweis', 'Geprüfte Einsatzzeiten sind Nachweise und lassen sich nicht löschen.')
  if (wer && !(txt(alt.user_id) === wer.id || wer.fuehrung)) return nein('nicht_eigen', 'Diesen Eintrag kannst du nicht löschen.')
  return { ok: true, setzen: {} }
}

// ── Nur in der App: Zustand, Zählung, Stärke, Vorschläge, Pläne ─────────────────────────────────

/** Status zum Anzeigen: „bestätigt“ mit Werten ungleich der Angabe ist „korrigiert“. */
export function zustand(e: Partial<EdAnwesenheit> | null | undefined): AnwesenheitStatus {
  const s = txt(e && e.status)
  if (s === 'bestaetigt') {
    const angabe = angabeLesen(e!.angabe)
    if (angabe && !werteGleich(e, angabe)) return 'korrigiert'
  }
  return (STATUS_IDS.indexOf(s) >= 0 ? s : 'offen') as AnwesenheitStatus
}

/** Hat die Führungskraft ihre eigene Einsatzzeit bestätigt (Marke „selbst bestätigt“)? */
export function selbstBestaetigt(e: Partial<EdAnwesenheit> | null | undefined): boolean {
  if (!e) return false
  const z = zustand(e)
  if (z !== 'bestaetigt' && z !== 'korrigiert') return false
  return e.selbst_bestaetigt === true || (!!e.geprueft_von && e.geprueft_von === e.user_id)
}

/** Zählt der Eintrag zu den Stunden? ja (bestätigt, korrigiert), offen, nein (abgelehnt). */
export function zaehlt(e: Partial<EdAnwesenheit> | null | undefined): 'ja' | 'offen' | 'nein' {
  const z = zustand(e)
  return z === 'abgelehnt' ? 'nein' : z === 'offen' ? 'offen' : 'ja'
}

export function statusText(e: Partial<EdAnwesenheit>): string {
  const z = zustand(e)
  const name = ANWESENHEIT_STATUS.find(s => s.id === z)?.name ?? 'Offen'
  return selbstBestaetigt(e) ? `${name}, selbst bestätigt` : name
}

export function funktionName(id: string): string {
  return FUNKTIONEN.find(f => f.id === id)?.name ?? 'Sonstiges'
}

export interface Ueberschneidung {
  user_id: string
  /** Kennungen der beiden Einträge */
  a: string
  b: string
  /** Wie lange sie sich überschneiden */
  minuten: number
  gleicherEinsatz: boolean
}

/** Alle Überschneidungen von nicht abgelehnten Einträgen derselben Person (über alle Einsätze). */
export function ueberschneidungen(liste: Partial<EdAnwesenheit>[]): Ueberschneidung[] {
  const gueltig = liste
    .filter(e => e && zaehlt(e) !== 'nein')
    .map(e => ({ e, v: zeitMs(e.von), b: zeitMs(e.bis) }))
    .filter((x): x is { e: Partial<EdAnwesenheit>; v: number; b: number } => x.v !== null && x.b !== null && x.b > x.v)
    .sort((x, y) => x.v - y.v || txt(x.e.id).localeCompare(txt(y.e.id)))
  const aus: Ueberschneidung[] = []
  for (let i = 0; i < gueltig.length; i++) {
    for (let j = i + 1; j < gueltig.length; j++) {
      const x = gueltig[i], y = gueltig[j]
      // nach Beginn sortiert: alle weiteren beginnen erst nach dem Ende von x
      if (y.v >= x.b) break
      if (txt(x.e.user_id) !== txt(y.e.user_id)) continue
      const ms = Math.min(x.b, y.b) - y.v
      aus.push({ user_id: txt(x.e.user_id), a: txt(x.e.id), b: txt(y.e.id), minuten: Math.round(ms / MINUTE), gleicherEinsatz: txt(x.e.einsatz_id) === txt(y.e.einsatz_id) })
    }
  }
  return aus
}

const EBENE_RANG: Record<Ebene, number> = { V: 4, Z: 3, U: 2, M: 1 }

export interface Staerke { v: number; z: number; u: number; m: number; gesamt: number; text: string }

/**
 * Stärke eines Einsatzes nach FwDV 3: Verbandsführer / Zugführer / Unterführer / Mannschaft / gesamt.
 * Jede Person einmal (mit der höchsten Ebene ihrer Einträge), abgelehnte zählen nicht.
 */
export function staerke(liste: Partial<EdAnwesenheit>[]): Staerke {
  const je = new Map<string, Ebene>()
  for (const e of liste) {
    if (!e || zaehlt(e) === 'nein') continue
    const u = txt(e.user_id)
    if (!u) continue
    const ebene = FUNKTIONEN.find(f => f.id === e.funktion)?.ebene ?? 'M'
    const bisher = je.get(u)
    if (!bisher || EBENE_RANG[ebene] > EBENE_RANG[bisher]) je.set(u, ebene)
  }
  const s = { v: 0, z: 0, u: 0, m: 0 }
  for (const eb of je.values()) {
    if (eb === 'V') s.v++
    else if (eb === 'Z') s.z++
    else if (eb === 'U') s.u++
    else s.m++
  }
  const gesamt = s.v + s.z + s.u + s.m
  return { ...s, gesamt, text: `${s.v}/${s.z}/${s.u}/${s.m}/${gesamt}` }
}

function schluessel(s: string): string {
  return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]/g, '')
}

const ROLLEN: Record<string, { funktion: FunktionId; atemschutz: boolean }> = {
  atemschutz: { funktion: 'truppmann', atemschutz: true },
  atemschutzgeraetetraeger: { funktion: 'truppmann', atemschutz: true },
  agt: { funktion: 'truppmann', atemschutz: true },
  nfs: { funktion: 'notfallsanitaeter', atemschutz: false },
  rs: { funktion: 'rettungssanitaeter', atemschutz: false },
  ra: { funktion: 'rettungsassistent', atemschutz: false },
  san: { funktion: 'sanitaeter', atemschutz: false },
}
for (const f of FUNKTIONEN) {
  ROLLEN[schluessel(f.id)] = { funktion: f.id, atemschutz: false }
  ROLLEN[schluessel(f.name)] = { funktion: f.id, atemschutz: false }
}

/**
 * Vorschlag für die Funktion aus der Rolle im Protokoll (einsatz_personen.rolle, ROLLEN_IM_EINSATZ):
 * „Teamführer“ → teamfuehrer, „Atemschutz“ → Truppmann unter Atemschutz, Unbekanntes oder leer → null.
 */
export function funktionAusRolle(rolle: unknown): { funktion: FunktionId; atemschutz: boolean } | null {
  const s = schluessel(txt(rolle))
  if (!s) return null
  const r = ROLLEN[s]
  return r ? { ...r } : null
}

export interface Vorschlag { user_id: string; name: string; rolle: string; funktion: FunktionId | null; atemschutz: boolean }

/**
 * „Laut Protokoll dabei, noch nicht eingetragen“: Personen aus einsatz_personen ohne Eintrag in diesem Einsatz
 * (auch ein abgelehnter zählt als Eintrag: Darüber hat die Führung schon entschieden). Jede Person einmal.
 */
export function vorschlaege(
  personen: { user_id?: string; rolle?: string; name?: string }[],
  eintraege: Partial<EdAnwesenheit>[],
): Vorschlag[] {
  const schon = new Set(eintraege.map(e => txt(e && e.user_id)).filter(Boolean))
  const aus: Vorschlag[] = []
  for (const p of personen || []) {
    const u = txt(p && p.user_id)
    if (!KENNUNG.test(u) || schon.has(u)) continue
    schon.add(u)
    const f = funktionAusRolle(p.rolle)
    aus.push({ user_id: u, name: einzeilig(p.name) || 'Unbekannt', rolle: einzeilig(p.rolle), funktion: f ? f.funktion : null, atemschutz: f ? f.atemschutz : false })
  }
  return aus
}

/**
 * „Zum Eintragen“ für eine Einsatzkraft: Einsätze aus der Route, deren Beginn höchstens 30 Tage zurückliegt (so
 * lange trägt man sich selbst ein) und zu denen es noch keinen eigenen Eintrag gibt (auch keinen abgelehnten);
 * neueste zuerst. Weitere Schichten trägt man im Einsatz selbst ein.
 */
export function zumEintragen(einsaetze: EdEinsatzKurz[], eigene: Partial<EdAnwesenheit>[], jetzt: number, userId: string): EdEinsatzKurz[] {
  const schon = new Set((eigene || []).filter(e => e && txt(e.user_id) === userId).map(e => txt(e.einsatz_id)))
  return (einsaetze || [])
    .map(x => ({ x, b: einsatzBeginn({ datum: x && x.beginn }).ms }))
    .filter((y): y is { x: EdEinsatzKurz; b: number } => !!y.x && KENNUNG.test(txt(y.x.id)) && !schon.has(y.x.id) && y.b !== null &&
      jetzt - y.b <= GRENZEN.NACHTRAG_TAGE * TAG && y.b <= jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE)
    .sort((a, b) => b.b - a.b || txt(a.x.id).localeCompare(txt(b.x.id)))
    .map(y => y.x)
}

export interface PruefGruppe {
  einsatz_id: string
  nummer: string
  stichwort: string
  beginn: string
  /** Offene Einträge dieses Einsatzes, nach Beginn */
  eintraege: Partial<EdAnwesenheit>[]
}

/** „Zu prüfen“ für die Führung: offene Einträge je Einsatz, neueste Einsätze zuerst. */
export function zuPruefen(eintraege: Partial<EdAnwesenheit>[]): PruefGruppe[] {
  const je = new Map<string, PruefGruppe>()
  for (const e of eintraege || []) {
    if (!e || zustand(e) !== 'offen' || !txt(e.einsatz_id)) continue
    const id = txt(e.einsatz_id)
    let g = je.get(id)
    if (!g) {
      g = { einsatz_id: id, nummer: txt(e.einsatz_nummer), stichwort: txt(e.einsatz_stichwort), beginn: txt(e.einsatz_beginn), eintraege: [] }
      je.set(id, g)
    }
    g.eintraege.push(e)
  }
  const ms = (x: unknown) => zeitMs(x) ?? -Infinity
  const gruppen = [...je.values()]
  for (const g of gruppen) g.eintraege.sort((a, b) => ms(a.von) - ms(b.von) || txt(a.id).localeCompare(txt(b.id)))
  return gruppen.sort((a, b) => ms(b.beginn) - ms(a.beginn) || a.einsatz_id.localeCompare(b.einsatz_id))
}

/** Werte zum Senden (Zeiten im PocketBase-Format). */
function koerper(w: Partial<EintragWerte>): Record<string, unknown> {
  const v = zeitMs(w.von)
  const b = zeitMs(w.bis)
  const atemschutz = w.atemschutz === true
  const fid = txt(w.fahrzeug_id)
  return {
    user_id: txt(w.user_id),
    funktion: txt(w.funktion),
    atemschutz,
    atemschutz_minuten: atemschutz ? zahl(w.atemschutz_minuten) || 0 : 0,
    fahrzeug_id: fid,
    ohne_fahrzeug: fid ? '' : txt(w.ohne_fahrzeug),
    von: v === null ? '' : pbZeit(v),
    bis: b === null ? '' : pbZeit(b),
    bemerkung: mehrzeilig(w.bemerkung),
  }
}

/**
 * „Ich war dabei“ eintragen oder ändern (die Person selbst; die Führung mit status „bestaetigt“ oder für
 * andere). Einzeln senden, nie als Sammelbuchung (PocketBase 0.23.4 ersetzt dort die deutschen Meldungen).
 * Status und Person gehen immer mit (die Regeln sehen nur, was gesendet wird).
 */
export function planeEintrag(o: {
  id: string
  neu: boolean
  organization_id: string
  einsatz_id: string
  werte: Partial<EintragWerte>
  status?: 'offen' | 'bestaetigt'
  ausProtokoll?: boolean
}): Anfrage[] {
  const body: Record<string, unknown> = { ...koerper(o.werte), status: o.status ?? 'offen' }
  if (o.neu) {
    body.organization_id = o.organization_id
    body.einsatz_id = o.einsatz_id
    if (o.ausProtokoll) body.aus_protokoll = true
  }
  return [{ collection: 'einsatz_anwesenheit', aktion: o.neu ? 'create' : 'update', id: o.id, body }]
}

/** Prüfen durch die Führung: bestätigen (mit geänderten Werten wird es „korrigiert“), ablehnen (Grund), zurück auf offen. */
export function planePruefung(o: {
  id: string
  user_id: string
  status: AnwesenheitStatus
  werte?: Partial<EintragWerte>
  grund?: string
}): Anfrage[] {
  const body: Record<string, unknown> = o.werte ? { ...koerper({ ...o.werte, user_id: o.user_id }) } : { user_id: o.user_id }
  body.status = o.status
  if (o.grund !== undefined) body.pruef_grund = mehrzeilig(o.grund)
  return [{ collection: 'einsatz_anwesenheit', aktion: 'update', id: o.id, body }]
}

/** Einen offenen Eintrag zurückziehen. */
export function planeRueckzug(id: string): Anfrage[] {
  return [{ collection: 'einsatz_anwesenheit', aktion: 'delete', id, body: {} }]
}
