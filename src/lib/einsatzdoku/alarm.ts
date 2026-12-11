// Alarm-Eingang aus Alamos FE2 (Plugin „URL öffnen“) und Probealarm des Supervisors (Owner, 10.12.2026), ohne
// PocketBase. Beide nehmen denselben Weg: Parameter lesen (alarmLesen), Fahrzeuge der Organisation zuordnen
// (fahrzeugeZuordnen), dann entscheiden, ob ein Einsatz entsteht oder ein vorhandener (gleiche Nummer) Fahrzeuge
// dazubekommt (alarmPlan). Responda alarmiert nie: kein Push, keine Benachrichtigung.
//
// - Parameter: nummer (&EXTERNE_ID&), stichwort (&STICHW&), fahrzeuge (&EINSATZMITTEL_EIGENE&, getrennt durch Komma,
//   Semikolon oder Zeilenumbruch), datum (&D&, TT.MM.JJJJ), zeit (&U&, HH:MM), deutsche Zeit.
// - Nie eine Adresse über GET (sie stünde im Log des Servers); eine Adresse nur im POST-Body (alarmAdresse) und dann
//   nur in den Einsatzbericht.
// - Fahrzeuge über den Funkrufnamen („Florian Musterstadt 40/1“) oder den Namen, ohne Rücksicht auf Groß/Klein,
//   Leerzeichen und Bindestriche; nur ein eindeutiger Treffer zählt, der Rest bleibt als Text am Einsatz sichtbar.
// - Schlüssel je Organisation (32 Zeichen), am Server nur als Hash; Bremse je Schlüssel und Absender (bremse).
//
// Zwilling: fahrzeugSchluessel, fe2Wert, fahrzeugTexte, alarmZeit, alarmLesen, fahrzeugeZuordnen,
// alarmNummerSchluessel, alarmPlan, nenntAdresse, alarmAdresse, schluesselFormat, fe2Vorlage und bremse in
// pb_hooks/einsatzdoku-regeln.js. Prüffälle: selbsttest.ts, einsatzdokuGleichlauf.test.ts.

import { einsatzFahrzeugeLesen, genauText, istProbe } from './einsatz'
import { einzeilig, namensSchluessel, nummerSauber, txt } from './text'
import { GRENZEN, KENNUNG, LAENGEN, type EinsatzFahrzeug } from './typen'
import { berlinTeile, berlinZuUtc, einsatzBeginn, MINUTE, TAG, zeitMs } from './zeit'

/** Parameter des FE2-Eingangs mit den Platzhaltern von Alamos FE2 (Plugin „URL öffnen“). */
export const FE2_PARAMETER: [string, string][] = [
  ['nummer', '&EXTERNE_ID&'],
  ['stichwort', '&STICHW&'],
  ['fahrzeuge', '&EINSATZMITTEL_EIGENE&'],
  ['datum', '&D&'],
  ['zeit', '&U&'],
]

/** Felder einer Adresse im POST-Body des Alarms (nie über GET); kommen nur in den Einsatzbericht. */
export const ALARM_ADRESSE: [string, number][] = [
  ['strasse', LAENGEN.STRASSE],
  ['hausnummer', LAENGEN.HAUSNUMMER],
  ['plz', LAENGEN.PLZ],
  ['ort', LAENGEN.ORT],
  ['ortsteil', LAENGEN.ORTSTEIL],
  ['objekt', LAENGEN.OBJEKT],
  ['adresse', LAENGEN.ADRESSE_ALT],
]

const nein = (grund: string, fehler: string): { ok: false; grund: string; fehler: string } => ({ ok: false, grund, fehler })
type Werte = Record<string, unknown>
const objekt = (x: unknown): Werte => (x && typeof x === 'object' ? x as Werte : {})
const zwei = (n: number) => (n < 10 ? '0' : '') + n
const vier = (n: number) => { const s = String(n); return s.length >= 4 ? s : ('0000' + s).slice(-4) }

function tageImMonat(jahr: number, monat: number): number {
  if (monat === 2) return (jahr % 4 === 0 && jahr % 100 !== 0) || jahr % 400 === 0 ? 29 : 28
  return [4, 6, 9, 11].indexOf(monat) >= 0 ? 30 : 31
}

/** Vergleichsschlüssel für Fahrzeuge (Funkrufname oder Name): ohne Groß/Klein, Leerraum, Binde-, Schräg- und Unterstriche. */
export function fahrzeugSchluessel(x: unknown): string {
  return namensSchluessel(x)
}

/** Wert eines Parameters von FE2 (Text; bei mehrfacher Angabe der erste). Ein nicht ersetzter Platzhalter („&STICHW&“) ist leer. */
export function fe2Wert(x: unknown): string {
  let v = x
  if (Array.isArray(v)) v = v.length ? v[0] : ''
  const s = txt(v)
  return /^&[A-Za-z0-9_]+&$/.test(s.trim()) ? '' : s
}

/** Fahrzeuge aus FE2 (&EINSATZMITTEL_EIGENE&): getrennt durch Komma, Semikolon oder Zeilenumbruch; je einmal, höchstens 30. */
export function fahrzeugTexte(roh: unknown): string[] {
  const teile = fe2Wert(roh).split(/[,;\n\r]+/)
  const aus: string[] = []
  const schon: string[] = []
  for (let i = 0; i < teile.length && aus.length < GRENZEN.ALARM_FAHRZEUGE_MAX; i++) {
    const t = einzeilig(fe2Wert(teile[i])).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
    const k = fahrzeugSchluessel(t)
    if (!t || !k || schon.indexOf(k) >= 0) continue
    schon.push(k)
    aus.push(t)
  }
  return aus
}

/** Datum (TT.MM.JJJJ, TT.MM.JJ oder JJJJ-MM-TT) und Uhrzeit (HH:MM oder HH:MM:SS) deutscher Zeit als UTC-Millisekunden; sonst null. */
export function alarmZeit(datum: unknown, zeit: unknown): number | null {
  const d0 = einzeilig(fe2Wert(datum))
  const z = /^([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?$/.exec(einzeilig(fe2Wert(zeit)))
  let jahr = 0
  let monat = 0
  let tag = 0
  const d = /^([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{2}|[0-9]{4})$/.exec(d0)
  const iso = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(d0)
  if (d) {
    jahr = Number(d[3]) + (d[3].length === 2 ? 2000 : 0)
    monat = Number(d[2])
    tag = Number(d[1])
  } else if (iso) {
    jahr = Number(iso[1])
    monat = Number(iso[2])
    tag = Number(iso[3])
  } else {
    return null
  }
  if (!z) return null
  const h = Number(z[1])
  const mi = Number(z[2])
  const se = Number(z[3] || 0)
  if (monat < 1 || monat > 12 || tag < 1 || tag > tageImMonat(jahr, monat) || h > 23 || mi > 59 || se > 59) return null
  const ms = berlinZuUtc(`${vier(jahr)}-${zwei(monat)}-${zwei(tag)}`, h * 60 + mi)
  return Number.isFinite(ms) ? ms + se * 1000 : null
}

export interface AlarmGelesenFe2 {
  nummer: string
  stichwort: string
  fahrzeuge: string[]
  alarm_am: string
  /** alarm: Zeit aus dem Alarm; server: nicht lesbar oder in der Zukunft, dann die Zeit des Servers */
  zeit_quelle: 'alarm' | 'server'
}

/**
 * Parameter eines Alarms lesen (FE2 und Probealarm, derselbe Weg): nummer, stichwort, fahrzeuge, datum, zeit.
 * Ohne lesbare Zeit oder mehr als 10 Minuten in der Zukunft gilt die Zeit des Servers; älter als 30 Tage: abgelehnt.
 * Weder Nummer noch Stichwort noch Fahrzeuge: abgelehnt. Eine Adresse liest diese Rechnung nie (alarmAdresse).
 */
export function alarmLesen(p: unknown, jetzt: number): { ok: true; alarm: AlarmGelesenFe2 } | { ok: false; grund: string; fehler: string } {
  const o = objekt(p)
  const nummer = nummerSauber(fe2Wert(o.nummer))
  const stichwort = einzeilig(fe2Wert(o.stichwort)).slice(0, LAENGEN.ALARM_STICHWORT).trim()
  const fahrzeuge = fahrzeugTexte(o.fahrzeuge)
  if (!nummer && !stichwort && !fahrzeuge.length) return nein('leer', 'Der Alarm enthält weder Nummer noch Stichwort noch Fahrzeuge.')
  let ms = alarmZeit(o.datum, o.zeit)
  let quelle: 'alarm' | 'server' = 'alarm'
  if (ms === null || ms > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) {
    ms = jetzt
    quelle = 'server'
  }
  if (jetzt - ms > GRENZEN.ALARM_ALT_TAGE * TAG) return nein('zu_alt', `Der Alarm liegt mehr als ${GRENZEN.ALARM_ALT_TAGE} Tage zurück.`)
  return { ok: true, alarm: { nummer, stichwort, fahrzeuge, alarm_am: genauText(ms), zeit_quelle: quelle } }
}

export interface Zuordnung {
  zugeordnet: { id: string; name: string; funkrufname: string }[]
  unbekannt: string[]
}

/**
 * Fahrzeuge aus dem Alarm den Fahrzeugen der Organisation zuordnen: über den Funkrufnamen, sonst den Namen (je ohne
 * Groß/Klein, Leerzeichen und Bindestriche). Nur ein eindeutiger Treffer unter den nicht archivierten zählt; alles
 * andere bleibt als Text (unbekannt).
 */
export function fahrzeugeZuordnen(texte: unknown, fahrzeuge: unknown): Zuordnung {
  const liste: Werte[] = []
  const roh = Array.isArray(fahrzeuge) ? fahrzeuge : []
  for (let i = 0; i < roh.length; i++) {
    const f = roh[i] as Werte | null
    if (f && typeof f === 'object' && KENNUNG.test(txt(f.id)) && !txt(f.archiviert)) liste.push(f)
  }
  const treffer = (feld: string, k: string): Werte[] => liste.filter(f => fahrzeugSchluessel(f[feld]) === k)
  const zugeordnet: Zuordnung['zugeordnet'] = []
  const unbekannt: string[] = []
  const ids: string[] = []
  const schon: string[] = []
  const t0 = Array.isArray(texte) ? texte : []
  for (let i = 0; i < t0.length; i++) {
    const t = einzeilig(t0[i]).slice(0, LAENGEN.ALARM_FAHRZEUG).trim()
    const k = fahrzeugSchluessel(t)
    if (!t || !k) continue
    let tr = treffer('funkrufname', k)
    if (!tr.length) tr = treffer('name', k)
    if (tr.length === 1) {
      const f = tr[0]
      const id = txt(f.id)
      if (ids.indexOf(id) < 0) {
        ids.push(id)
        zugeordnet.push({ id, name: einzeilig(f.name).slice(0, LAENGEN.FAHRZEUG_NAME).trim(), funkrufname: einzeilig(f.funkrufname).slice(0, LAENGEN.FUNKRUFNAME).trim() })
      }
    } else if (schon.indexOf(k) < 0) {
      schon.push(k)
      unbekannt.push(t)
    }
  }
  return { zugeordnet, unbekannt }
}

/** Schlüssel zum Vergleichen von Einsatznummern: klein, ohne Leerzeichen („2026 - 17“ = „2026-17“). */
export function alarmNummerSchluessel(x: unknown): string {
  return einzeilig(x).toLowerCase().replace(/ /g, '')
}

/**
 * Nummer eines Probealarms: beginnt immer mit „PROBE-“ (Durchsicht 11.12.2026: Eine Probe mit der Nummer eines späteren
 * echten Einsatzes zog Protokolle und Alamos auf sich). „17“ wird „PROBE-17“, „probe 17“ wird „PROBE-17“; ohne Rest "".
 */
export function probeNummerAus(roh: unknown): string {
  const n = nummerSauber(roh)
  const rest = n.replace(/^probe[\s-]*/i, '').trim()
  return rest ? nummerSauber('PROBE-' + rest) : ''
}

export interface AlarmPlanNeu {
  unit: string
  keyword: string
  alarm_am: string
  datum: string
  status: 'aktiv'
  herkunft: 'fe2' | 'probe'
  einsatz_fahrzeuge: EinsatzFahrzeug[]
  fahrt_merker: string[]
}

export type AlarmPlan =
  | { ok: true; aktion: 'neu'; id: ''; setzen: AlarmPlanNeu; fahrzeug_ids: string[] }
  | { ok: true; aktion: 'ergaenzen' | 'gleich'; id: string; setzen: { einsatz_fahrzeuge?: EinsatzFahrzeug[]; keyword?: string }; fahrzeug_ids: string[] }
  | { ok: false; grund: string; fehler: string }

/**
 * Was ein Alarm am Einsatz tut (FE2 und Probealarm): Gleiche Nummer (in 60 Tagen um die Alarmzeit) ist derselbe Einsatz,
 * dann kommen nur neue Fahrzeuge dazu (und ein fehlendes Stichwort). Ein Probealarm trifft nur Proben, FE2 nur echte
 * Einsätze; die Nummer eines echten Einsatzes ist für eine Probe belegt. Die Nummer einer Probe beginnt immer mit
 * „PROBE-“ (probeNummerAus). Ohne Nummer vergibt der Server
 * „FE2-JJJJMMTT-HHMM“ bzw. „PROBE-…“ (deutsche Zeit); dieselbe Minute mit demselben Stichwort ist derselbe Einsatz,
 * ein anderes Stichwort bekommt „-2“, „-3“ usw.
 * kandidaten: Einsätze der Organisation (id, unit, keyword, alarm_am, datum, herkunft, einsatz_fahrzeuge).
 * fahrzeug_ids: alle zugeordneten Fahrzeuge am Einsatz (für die automatischen Einsatzfahrten).
 */
export function alarmPlan(alarm: unknown, zuordnung: unknown, kandidaten: unknown, herkunft: unknown): AlarmPlan {
  const a = objekt(alarm)
  const z = objekt(zuordnung)
  if (herkunft !== 'fe2' && herkunft !== 'probe') return nein('herkunft', 'Unbekannte Herkunft des Alarms.')
  const probe = herkunft === 'probe'
  const ms = zeitMs(a.alarm_am)
  if (ms === null) return nein('zeit', 'Die Alarmzeit ist nicht lesbar.')
  const eigene = probe ? probeNummerAus(a.nummer) : nummerSauber(a.nummer)
  const t = berlinTeile(ms)
  const basis = eigene || `${probe ? 'PROBE-' : 'FE2-'}${t.jahr}${zwei(t.monat)}${zwei(t.tagImMonat)}-${zwei(t.stunde)}${zwei(t.minute)}`
  const stichwort = einzeilig(a.stichwort).slice(0, LAENGEN.ALARM_STICHWORT).trim()
  const neue: Werte[] = []
  const zg = Array.isArray(z.zugeordnet) ? z.zugeordnet : []
  for (let i = 0; i < zg.length; i++) {
    const f = objekt(zg[i])
    neue.push({ id: txt(f.id), name: txt(f.name), funkrufname: txt(f.funkrufname), quelle: 'alarm' })
  }
  const ub = Array.isArray(z.unbekannt) ? z.unbekannt : []
  for (let i = 0; i < ub.length; i++) neue.push({ id: '', text: txt(ub[i]), quelle: 'alarm' })
  const k0 = Array.isArray(kandidaten) ? kandidaten : []
  let treffer: Werte | null = null
  let trefferMs = -Infinity
  let belegt = false
  const nummern: string[] = []
  for (let i = 0; i < k0.length; i++) {
    const k = objekt(k0[i])
    const kb = einsatzBeginn(k).ms
    if (kb === null || Math.abs(kb - ms) > GRENZEN.ALARM_GLEICH_TAGE * TAG) continue
    const kn = alarmNummerSchluessel(k.unit)
    nummern.push(kn)
    if (kn !== alarmNummerSchluessel(basis)) continue
    if (istProbe(k) !== probe) { belegt = true; continue }
    if (!eigene && namensSchluessel(k.keyword) !== namensSchluessel(stichwort)) continue
    if (kb > trefferMs || (kb === trefferMs && txt(k.id) > txt(treffer && treffer.id))) { treffer = k; trefferMs = kb }
  }
  if (!treffer && probe && belegt && eigene) return nein('nummer_belegt', 'Diese Nummer gehört zu einem echten Einsatz. Bitte eine andere Nummer wählen oder das Feld leer lassen.')
  const ids = (liste: EinsatzFahrzeug[]) => liste.filter(f => !!f.id).map(f => f.id)
  if (treffer) {
    const bisher = einsatzFahrzeugeLesen(treffer.einsatz_fahrzeuge)
    const liste = einsatzFahrzeugeLesen([...bisher, ...neue])
    const setzen: { einsatz_fahrzeuge?: EinsatzFahrzeug[]; keyword?: string } = {}
    if (JSON.stringify(liste) !== JSON.stringify(bisher)) setzen.einsatz_fahrzeuge = liste
    if (!einzeilig(treffer.keyword) && stichwort) setzen.keyword = stichwort
    return { ok: true, aktion: Object.keys(setzen).length ? 'ergaenzen' : 'gleich', id: txt(treffer.id), setzen, fahrzeug_ids: ids(liste) }
  }
  let nummer = basis
  if (!eigene) {
    for (let n = 2; nummern.indexOf(alarmNummerSchluessel(nummer)) >= 0 && n < 100; n++) nummer = `${basis}-${n}`
  }
  const liste = einsatzFahrzeugeLesen(neue)
  return {
    ok: true,
    aktion: 'neu',
    id: '',
    setzen: {
      unit: nummer, keyword: stichwort, alarm_am: genauText(ms), datum: genauText(ms), status: 'aktiv', herkunft: herkunft as 'fe2' | 'probe',
      einsatz_fahrzeuge: liste, fahrt_merker: [],
    },
    fahrzeug_ids: ids(liste),
  }
}

/** Nennt die Anfrage eine Adresse (ein Feld aus ALARM_ADRESSE mit Inhalt)? Bei GET wird sie nie übernommen. */
export function nenntAdresse(o: unknown): boolean {
  const x = objekt(o)
  for (const [f] of ALARM_ADRESSE) if (einzeilig(fe2Wert(x[f]))) return true
  return false
}

/**
 * Adresse aus dem POST-Body für den Einsatzbericht: Straße, Hausnummer, PLZ, Ort, Ortsteil, Objekt (gekürzt auf die
 * Längen des Berichts) und eine freie Adresse („adresse“, in adresse_alt). Ohne Angaben: null.
 */
export function alarmAdresse(body: unknown): Record<string, string> | null {
  const o = objekt(body)
  const aus: Record<string, string> = {}
  let da = false
  for (const [f, max] of ALARM_ADRESSE) {
    const s = einzeilig(fe2Wert(o[f])).slice(0, max).trim()
    aus[f === 'adresse' ? 'adresse_alt' : f] = s
    if (s) da = true
  }
  return da ? aus : null
}

/** Ein Schlüssel für den FE2-Eingang: 32 Zeichen aus Buchstaben und Ziffern. */
export function schluesselFormat(x: unknown): boolean {
  return typeof x === 'string' && /^[A-Za-z0-9]{32}$/.test(x)
}

/** Adresse für FE2 (Plugin „URL öffnen“) mit den Platzhaltern; ohne Schlüssel steht „SCHLÜSSEL“ darin. */
export function fe2Vorlage(schluessel: unknown): string {
  return `/api/responda/alarm/${schluesselFormat(schluessel) ? schluessel as string : 'SCHLÜSSEL'}?${FE2_PARAMETER.map(([n, p]) => `${n}=${p}`).join('&')}`
}

/**
 * Bremse: höchstens grenze Anfragen je Fenster (Millisekunden). stand = { start, n } (oder JSON-Text) aus dem Speicher
 * des Servers; Ergebnis { erlaubt, stand } mit dem neuen Stand zum Zurückschreiben.
 */
export function bremse(stand: unknown, jetzt: number, grenze: number, fenster: number): { erlaubt: boolean; stand: { start: number; n: number } } {
  let s = stand
  if (typeof s === 'string') {
    try { s = JSON.parse(s) } catch { s = null }
  }
  const o = objekt(s)
  let start = typeof o.start === 'number' ? o.start : NaN
  let n = typeof o.n === 'number' && Number.isFinite(o.n) && o.n >= 0 ? Math.floor(o.n) : 0
  if (!Number.isFinite(start) || start > jetzt || jetzt - start >= fenster) {
    start = jetzt
    n = 0
  }
  if (n >= grenze) return { erlaubt: false, stand: { start, n } }
  return { erlaubt: true, stand: { start, n: n + 1 } }
}

/** Eine gezählte Anfrage zurückgeben (eine schon bekannte Meldung zählt nicht): n um eins kleiner; unlesbar: null. */
export function bremseErstatten(stand: unknown): { start: number; n: number } | null {
  let s = stand
  if (typeof s === 'string') {
    try { s = JSON.parse(s) } catch { s = null }
  }
  const o = objekt(s)
  if (typeof o.start !== 'number' || !Number.isFinite(o.start) || typeof o.n !== 'number' || !Number.isFinite(o.n)) return null
  return { start: o.start, n: Math.max(0, Math.floor(o.n) - 1) }
}
