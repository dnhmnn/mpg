// Ein Einsatz und die Unterseiten im Entwurf A mit Tiefe (Owner, 11.12.2026: „A sehr deutlich“; Vorbild ARTE
// Mediathek): reine Rechnung, was im Kopf als Textzeile steht (Stand, Herkunft, Zeit statt Pillen), was der Aufmacher
// mit der Stärke sagt, was auf den Karten der Fahrzeuge und in den Zeilen der Fahrten und Personen steht, wie die
// Gruppen der Anwesenheit heißen, die Zeiten im Bericht und der Satz unter „Einsatz löschen“. Ohne PocketBase und
// React; gezeichnet wird in detail.tsx, bericht.tsx, kraft.tsx und anwesenheit.tsx mit den Bausteinen aus tiefe.tsx.
// Zeiten immer nach deutscher Zeit. Prüffälle: src/lib/__tests__/einsaetzeAnsicht.test.ts.
import { funktionName, selbstBestaetigt, zustand } from '../../lib/einsatzdoku/anwesenheit'
import { istEntwurf as entwurf } from '../../lib/einsatzdoku/kilometer'
import { dauerText } from '../../lib/einsatzdoku/stunden'
import { einzeilig, tausender, txt } from '../../lib/einsatzdoku/text'
import { OHNE_FAHRZEUG, type AnwesenheitStatus, type EdAnwesenheit, type EdFahrt, type EdFahrzeug } from '../../lib/einsatzdoku/typen'
import { berlinTeile, zeitMs } from '../../lib/einsatzdoku/zeit'
import { STATUS_TEXT, type EinsatzStatus } from './logik'
import { vomGruppenfuehrer, type AmEinsatz, type FahrzeugGruppe } from './rechnung'
import { MONATE, tagTeile, type KartenDaten, type TagTeile } from './start'

const zwei = (n: number) => String(n).padStart(2, '0')
const uhr = (ms: number) => { const t = berlinTeile(ms); return `${zwei(t.stunde)}:${zwei(t.minute)}` }
const satz = (teile: (string | false | null | undefined)[]) => teile.filter(Boolean).join(', ')
/** „1 Person“, „3 Personen“ */
const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`

// ── Kopf: eine Textzeile statt Pillen ────────────────────────────────────────────────────────────

/**
 * Zeit eines Einsatzes für die Zeile im Kopf: „Do. 10.12.2026, 13:08 bis 15:08 Uhr“; über Mitternacht mit dem zweiten
 * Tag („Do. 10.12.2026, 23:10 bis Fr. 11.12., 01:30 Uhr“); ohne Ende nur der Beginn; kennt man nur den Tag, steht keine
 * Uhrzeit da (ein Ende dann als „Ende …“). Ein Ende vor dem Beginn steht trotzdem mit seinem Tag da.
 */
export function zeitspanne(t: TagTeile | null, ende: unknown): string {
  if (!t) return ''
  const tag = `${t.mitPunkt}${t.jahr}`
  const e = zeitMs(ende)
  const eTag = e === null ? '' : berlinTeile(e).tag
  const gleicherTag = e !== null && eTag === berlinTeile(t.ms).tag
  const eText = e === null ? '' : gleicherTag ? uhr(e) : `${tagTeile(e)!.mitPunkt}, ${uhr(e)}`
  if (t.nurTag) return e === null ? tag : `${tag}, Ende ${eText} Uhr`
  if (e === null) return `${tag}, ${t.zeit} Uhr`
  if (e === t.ms) return `${tag}, ${t.zeit} Uhr`
  return `${tag}, ${t.zeit} bis ${eText} Uhr`
}

export interface KopfZeile {
  /** In Versalien vorn: Stand („Läuft“, „Abgeschlossen“), Herkunft („FE2“); Probe steht als eigene Marke */
  marken: string[]
  probe: boolean
  /** Schräg darunter: die Zeit */
  zeit: string
}

/** Kopf eines Einsatzes: Stand und Herkunft als Textzeile, darunter die Zeit. Unbekannter Stand fällt weg. */
export function einsatzKopf(o: { status: unknown; herkunft: '' | 'FE2' | 'Probe'; t: TagTeile | null; ende: unknown }): KopfZeile {
  const stand = STATUS_TEXT[txt(o.status) as EinsatzStatus] || ''
  return { marken: [stand, o.herkunft === 'FE2' ? 'FE2' : ''].filter(Boolean), probe: o.herkunft === 'Probe', zeit: zeitspanne(o.t, o.ende) }
}

// ── Aufmacher mit der Stärke ─────────────────────────────────────────────────────────────────────

export interface StaerkeFolge {
  /** Rote Zahl vorn; 0: keine Zahl, nur der Text */
  zahl: number
  /** „Einsatzzeiten offen“, „von 4 Einträgen offen“, „Alle Einsatzzeiten geprüft“ */
  text: string
  /** Kleine Zeile darunter: „4 Einträge, 1 abgelehnt, 2 Std. Einsatzdauer“ */
  zeile: string
  offen: number
  eintraege: number
}

/**
 * Was unter der großen Stärke steht. ueberblick: „3 Einsatzzeiten offen“ und darunter Einträge und Einsatzdauer
 * (Alarm bis Ende); sonst (Reiter Anwesenheit): „3 von 4 Einträgen offen“. Abgelehnte zählen nicht zur Stärke und
 * stehen deshalb dabei. Ohne Einträge: „Noch niemand eingetragen“.
 */
export function staerkeFolge(eintraege: Partial<EdAnwesenheit>[], o: { ueberblick: boolean; alarm?: unknown; ende?: unknown }): StaerkeFolge {
  const liste = (eintraege || []).filter(Boolean)
  const n = liste.length
  const offen = liste.filter(e => zustand(e) === 'offen').length
  const abgelehnt = liste.filter(e => zustand(e) === 'abgelehnt').length
  const a = zeitMs(o.alarm), e = zeitMs(o.ende)
  const dauer = a !== null && e !== null && e > a ? `${dauerText(e - a)} Einsatzdauer` : ''
  const zeile = satz([o.ueberblick && n ? anzahl(n, 'Eintrag', 'Einträge') : '', abgelehnt ? `${abgelehnt} abgelehnt` : '', o.ueberblick ? dauer : ''])
  if (!n) return { zahl: 0, text: 'Noch niemand eingetragen', zeile: o.ueberblick ? dauer : '', offen, eintraege: n }
  if (!offen) return { zahl: 0, text: n === 1 ? 'Der Eintrag ist geprüft' : `Alle ${n} Einträge geprüft`, zeile, offen, eintraege: n }
  return o.ueberblick
    ? { zahl: offen, text: offen === 1 ? 'Einsatzzeit offen' : 'Einsatzzeiten offen', zeile, offen, eintraege: n }
    : { zahl: offen, text: `von ${anzahl(n, 'Eintrag', 'Einträgen')} offen`, zeile, offen, eintraege: n }
}

// ── Fahrzeuge am Einsatz: Karten in der Reihe ────────────────────────────────────────────────────

/**
 * Kurzer Funkrufname fürs Plakat: der letzte Teil mit einer Ziffer („Florian Musterstadt 40/1“ → „40/1“). Hat der Name
 * keine Ziffer, steht er selbst da, wenn er kurz ist (höchstens sieben Zeichen, etwa „MTW“), sonst nichts.
 */
export function funkKurz(name: unknown): string {
  const s = einzeilig(name)
  if (!s) return ''
  const teile = s.split(' ')
  const letzter = teile[teile.length - 1]
  if (/[0-9]/.test(letzter) && teile.length > 1) return letzter.slice(0, 9)
  return s.length <= 7 ? s : ''
}

export interface FahrzeugImEinsatz {
  /** Kennung des Fahrzeugs; nicht zugeordnet: '' */
  id: string
  name: string
  funkrufname: string
  /** Nur Text aus dem Alarm, keinem Fahrzeug zugeordnet */
  ausAlarm: boolean
  /** Personen laut Anwesenheit (ohne abgelehnte, jede Person einmal) */
  personen: number
  /** Wirksame Fahrten dieses Fahrzeugs zum Einsatz, neueste zuerst */
  fahrten: Partial<EdFahrt>[]
  /** Anhänger, Boot: ohne Kilometer */
  ohneKm: boolean
}

/**
 * Alle Fahrzeuge eines Einsatzes für die Reihe: erst die am Einsatz (FE2, Probealarm; in der Reihenfolge der
 * Stammdaten), dann die aus Fahrten und Anwesenheit (ebenso), zuletzt die nicht zugeordneten Namen aus dem Alarm.
 * Je Fahrzeug die Personen der Anwesenheit und die Fahrten.
 */
export function fahrzeugeImEinsatz(o: {
  amEinsatz: { fahrzeuge: AmEinsatz[]; unbekannt: string[] }; fahrten: Partial<EdFahrt>[]; eintraege: Partial<EdAnwesenheit>[]; stamm: Partial<EdFahrzeug>[]
}): FahrzeugImEinsatz[] {
  const stamm = new Map<string, Partial<EdFahrzeug>>()
  for (const f of o.stamm || []) if (f && f.id) stamm.set(f.id, f)
  const rang = new Map<string, number>()
  ;(o.stamm || []).forEach((f, i) => { if (f && f.id) rang.set(f.id, i) })
  const liste: FahrzeugImEinsatz[] = []
  const dazu = (id: string, name: unknown, funk: unknown) => {
    if (!id || liste.some(x => x.id === id)) return
    const s = stamm.get(id)
    liste.push({ id, name: einzeilig(s?.name) || einzeilig(name) || 'Fahrzeug', funkrufname: einzeilig(s?.funkrufname) || einzeilig(funk), ausAlarm: false, personen: 0, fahrten: [], ohneKm: s?.ohne_km === true })
  }
  for (const f of o.amEinsatz?.fahrzeuge || []) dazu(f.id, f.name, f.funkrufname)
  const weitere: { id: string; name: unknown }[] = []
  for (const f of o.fahrten || []) if (f && txt(f.fahrzeug_id)) weitere.push({ id: txt(f.fahrzeug_id), name: f.fahrzeug_name })
  for (const e of o.eintraege || []) if (e && txt(e.fahrzeug_id) && zustand(e) !== 'abgelehnt') weitere.push({ id: txt(e.fahrzeug_id), name: e.fahrzeug_name })
  weitere.sort((a, b) => (rang.get(a.id) ?? 1e9) - (rang.get(b.id) ?? 1e9))
  for (const w of weitere) dazu(w.id, w.name, '')
  for (const x of liste) {
    x.personen = new Set((o.eintraege || []).filter(e => e && txt(e.fahrzeug_id) === x.id && zustand(e) !== 'abgelehnt').map(e => txt(e.user_id))).size
    x.fahrten = (o.fahrten || []).filter(f => f && txt(f.fahrzeug_id) === x.id)
      .sort((a, b) => (zeitMs(b.beginn) ?? 0) - (zeitMs(a.beginn) ?? 0) || txt(b.id).localeCompare(txt(a.id)))
  }
  for (const n of o.amEinsatz?.unbekannt || []) {
    const name = einzeilig(n)
    if (name) liste.push({ id: '', name, funkrufname: '', ausAlarm: true, personen: 0, fahrten: [], ohneKm: false })
  }
  return liste
}

/** Uhrzeit einer Fahrt, am Tag des Einsatzes ohne Datum: „13:08 bis 15:10“, „ab 15:18“, „Fr. 11.12., 01:10 bis 02:00“. */
export function zeitKurz(von: unknown, bis: unknown, bezugTag = ''): string {
  const v = zeitMs(von)
  if (v === null) return ''
  const b = zeitMs(bis)
  const vTag = berlinTeile(v).tag
  const vText = vTag === bezugTag ? uhr(v) : `${tagTeile(v)!.mitPunkt}, ${uhr(v)}`
  if (b === null) return `ab ${vText}`
  const bText = berlinTeile(b).tag === vTag ? uhr(b) : `${tagTeile(b)!.mitPunkt}, ${uhr(b)}`
  return `${vText} bis ${bText}`
}

/** Gefahrene Kilometer einer Fahrt: „14 km“; ohne Kilometer: ''. */
export function kmText(f: Partial<EdFahrt>): string {
  const a = Number(f.km_beginn), b = Number(f.km_ende)
  if (!Number.isFinite(a) || !Number.isFinite(b) || !a || !b || b < a) return ''
  return `${tausender(b - a)} km`
}

/**
 * Karte eines Fahrzeugs: im Plakat oben der Name („HLF 20“), groß der kurze Funkrufname, darunter die Personen;
 * darunter Funkrufname, die Fahrt (Zeit und Kilometer) und ihr Stand. bezugTag: Tag des Einsatzes („2026-12-10“).
 * fahrtenBekannt: false, solange das Fahrtenbuch lädt oder fehlt; dann steht unten nichts über Fahrten.
 */
export function karteFahrzeug(x: FahrzeugImEinsatz, o: { bezugTag: string; probe: boolean; mitFahrtenbuch: boolean; fahrtenBekannt?: boolean }): KartenDaten {
  const titel = x.funkrufname || x.name
  const id = x.id || `alarm:${x.name}`
  if (x.ausAlarm) {
    return {
      id, oben: 'Aus dem Alarm', marke: '', zahl: funkKurz(x.name) || '–', einheit: '', unter: '', ton: o.probe ? 'probe' : '',
      titel: x.name, zeile: 'Nicht zugeordnet', tun: '', tunArt: '',
      label: satz([x.name, 'aus dem Alarm', 'keinem Fahrzeug zugeordnet']),
    }
  }
  const wirksam = x.fahrten.filter(f => !entwurf(f))
  const f = wirksam[0] || x.fahrten[0] || null
  const laeuft = !!f && !entwurf(f) && !zeitMs(f.ende)
  const mehr = x.fahrten.length > 1 ? anzahl(x.fahrten.length, 'Fahrt', 'Fahrten') : ''
  // Ohne Fahrt steht nur unten, was zu tun ist. Ein automatischer Entwurf zeigt nur seinen Beginn (Alarmzeit; das Ende
  // ist nur das Einsatzende) und „automatisch“: „14:39 bis 16:39 · automatisch“ passte am Telefon nicht auf die Karte.
  const zeile = !f ? ''
    : entwurf(f) ? [mehr, zeitKurz(f.beginn, null, o.bezugTag), 'automatisch'].filter(Boolean).join(' · ')
      : [mehr, zeitKurz(f.beginn, f.ende, o.bezugTag), kmText(f)].filter(Boolean).join(' · ')
  const zeileLang = f && entwurf(f) ? [mehr, zeitKurz(f.beginn, f.ende, o.bezugTag), 'automatisch angelegt'].filter(Boolean).join(' · ') : zeile
  let tun = '', tunArt: KartenDaten['tunArt'] = ''
  if (!f) {
    if (o.fahrtenBekannt !== false) { tun = o.mitFahrtenbuch ? 'Fahrt eintragen' : 'Keine Fahrt'; tunArt = o.mitFahrtenbuch ? '' : 'still' }
  }
  else if (entwurf(f)) tun = x.ohneKm ? 'Noch auszufüllen' : 'Kilometer fehlen'
  else if (laeuft) tun = 'Fahrt läuft'
  else if (txt(f.bestaetigt_am)) { tun = 'Fahrt bestätigt'; tunArt = 'ok' }
  else { tun = 'Noch nicht bestätigt'; tunArt = 'still' }
  const zahl = funkKurz(x.funkrufname) || funkKurz(x.name) || '–'
  const oben = x.funkrufname && x.name.toLowerCase() !== x.funkrufname.toLowerCase() ? x.name : ''
  return {
    id, oben, marke: laeuft ? 'Läuft' : '', zahl, einheit: '', unter: x.personen ? anzahl(x.personen, 'Person', 'Personen') : '',
    ton: o.probe ? 'probe' : laeuft ? 'dunkel' : '',
    titel, zeile, tun, tunArt,
    label: satz([titel, oben, x.personen ? anzahl(x.personen, 'Person', 'Personen') : '', zeileLang, tun]),
  }
}

export interface FahrtZeile { titel: string; unter: string; marke: '' | 'automatisch' | 'läuft' | 'bestätigt'; label: string }

/** Eine Fahrt im Reiter Fahrzeuge: Fahrzeug, Zeit, Kilometer, Fahrer; Stand als Marke. */
export function fahrtZeile(f: Partial<EdFahrt>, o: { fahrzeug: string; bezugTag: string; personen: number }): FahrtZeile {
  const e = entwurf(f)
  const laeuft = !e && !zeitMs(f.ende)
  const titel = o.fahrzeug || einzeilig(f.fahrzeug_name) || 'Fahrzeug'
  const unter = [zeitKurz(f.beginn, f.ende, o.bezugTag), e ? 'Kilometer fehlen' : kmText(f), !e && einzeilig(f.fahrer_name) ? `Fahrer ${einzeilig(f.fahrer_name)}` : '', o.personen ? anzahl(o.personen, 'Person', 'Personen') : '']
    .filter(Boolean).join(' · ')
  const marke: FahrtZeile['marke'] = e ? 'automatisch' : laeuft ? 'läuft' : txt(f.bestaetigt_am) ? 'bestätigt' : ''
  return { titel, unter, marke, label: satz([titel, unter, marke === 'automatisch' ? 'automatisch angelegt' : marke]) }
}

// ── Anwesenheit: Gruppen je Fahrzeug, Personen als flache Zeilen ─────────────────────────────────

/** Kopf einer Gruppe: Funkrufname groß („Florian Musterstadt 40/1“), daneben Name und Zahl („HLF 20 · 3“). */
export function gruppeKopf(g: FahrzeugGruppe, stamm: Partial<EdFahrzeug>[] = []): { titel: string; zusatz: string } {
  const n = new Set(g.eintraege.map(e => txt(e.user_id) || txt(e.id))).size
  const id = g.schluessel.startsWith('f:') ? g.schluessel.slice(2) : ''
  const s = id ? stamm.find(f => f && f.id === id) : undefined
  const funk = einzeilig(s?.funkrufname)
  const name = einzeilig(s?.name) || g.titel
  if (funk && funk.toLowerCase() !== name.toLowerCase()) return { titel: funk, zusatz: `${name} · ${n}` }
  return { titel: name, zusatz: String(n) }
}

/** offen: roter Strich; ok: bestätigt oder korrigiert (grün); aus: abgelehnt */
export type PersonTon = 'offen' | 'ok' | 'aus'

export interface PersonZeile {
  id: string
  name: string
  /** „Gruppenführer · 13:08 bis 15:08“ */
  unter: string
  /** „Atemschutz 25 Min.“ (eigene Zeile, rot) */
  atemschutz: string
  status: AnwesenheitStatus
  ton: PersonTon
  /** Rechts groß in Versalien: „Bestätigt“, „Korrigiert“, „Abgelehnt“; offen: '' (dort steht der Knopf) */
  marke: string
  /** Darunter klein: „selbst bestätigt“, „vom Gruppenführer“ */
  zusatz: string
  label: string
}

const MARKE: Record<AnwesenheitStatus, string> = { offen: '', bestaetigt: 'Bestätigt', korrigiert: 'Korrigiert', abgelehnt: 'Abgelehnt' }

/** Eine Person in der Anwesenheit: Name (du), Funktion und Zeit, Atemschutz, Stand als Strich und Marke. */
export function personZeile(e: Partial<EdAnwesenheit>, o: { uid: string; bezugTag: string }): PersonZeile {
  const z = zustand(e)
  const name = `${einzeilig(e.user_name) || 'Unbekannt'}${o.uid && txt(e.user_id) === o.uid ? ' (du)' : ''}`
  const unter = [e.funktion ? funktionName(txt(e.funktion)) : '', zeitKurz(e.von, e.bis, o.bezugTag)].filter(Boolean).join(' · ')
  const atemschutz = e.atemschutz === true ? `Atemschutz${Number(e.atemschutz_minuten) ? ` ${Number(e.atemschutz_minuten)} Min.` : ''}` : ''
  const zusatz = selbstBestaetigt(e) ? 'selbst bestätigt' : vomGruppenfuehrer(e) ? 'vom Gruppenführer' : ''
  return {
    id: txt(e.id), name, unter, atemschutz, status: z, ton: z === 'offen' ? 'offen' : z === 'abgelehnt' ? 'aus' : 'ok', marke: MARKE[z], zusatz,
    label: satz([name, unter, atemschutz, z === 'offen' ? 'offen' : MARKE[z].toLowerCase(), zusatz]),
  }
}

/** Tag eines Zeitpunkts nach deutscher Zeit („2026-12-10“), für zeitKurz; nicht lesbar: ''. */
export function tagVon(x: unknown): string {
  const ms = typeof x === 'number' ? x : zeitMs(x)
  return ms === null || !Number.isFinite(ms) ? '' : berlinTeile(ms).tag
}

// ── Dazu gehört, Bericht, Löschen ────────────────────────────────────────────────────────────────

/** Namen kurz für eine Zeile: „Rettungsdienst, Polizei“, ab max+1 Namen „A, B, C +2“. */
export function namenKurz(namen: string[], max = 3): string {
  const l = (namen || []).map(einzeilig).filter(Boolean)
  return l.length > max ? `${l.slice(0, max).join(', ')} +${l.length - max}` : l.join(', ')
}

/** Anzahl rechts in einer Zeile: „2“; keine: „keine“ (leise). */
export function anzahlWert(n: number): { wert: string; still: boolean } {
  const z = Math.max(0, Math.floor(Number(n) || 0))
  return z ? { wert: String(z), still: false } : { wert: 'keine', still: true }
}

const BERICHT_NAME: Record<string, string> = { ausgerueckt_am: 'Ausgerückt', eingetroffen_am: 'Eingetroffen', einsatzbereit_am: 'Einsatzbereit' }

/**
 * Zeiten im Bericht als Zeilen: Alarm, Ausgerückt, Eingetroffen, Einsatzbereit, Ende. Am Tag des Alarms nur die
 * Uhrzeit („13:12 Uhr“), sonst mit Tag („Fr. 11.12., 01:10 Uhr“); ohne Alarm der volle Tag. Fehlende fallen weg.
 */
export function berichtZeiten(o: { alarm: unknown; ende: unknown; bericht: Partial<Record<'ausgerueckt_am' | 'eingetroffen_am' | 'einsatzbereit_am', unknown>> | null }): { name: string; wert: string }[] {
  const a = zeitMs(o.alarm)
  const bezug = a === null ? '' : berlinTeile(a).tag
  const text = (x: unknown) => {
    const ms = zeitMs(x)
    if (ms === null) return ''
    const t = tagTeile(ms)!
    if (berlinTeile(ms).tag === bezug) return `${uhr(ms)} Uhr`
    return `${t.mitPunkt}${a === null ? t.jahr : ''}, ${uhr(ms)} Uhr`
  }
  const zeilen = [
    { name: 'Alarm', wert: a === null ? '' : `${tagTeile(a)!.mitPunkt}${tagTeile(a)!.jahr}, ${uhr(a)} Uhr` },
    ...(['ausgerueckt_am', 'eingetroffen_am', 'einsatzbereit_am'] as const).map(k => ({ name: BERICHT_NAME[k], wert: text(o.bericht?.[k]) })),
    { name: 'Ende', wert: text(o.ende) },
  ]
  return zeilen.filter(z => !!z.wert)
}

/**
 * Satz unter den leisen Wegen am Ende des Überblicks. Ein echter Einsatz bleibt als Nachweis, solange Einsatzzeiten oder
 * wirksame Fahrten daran hängen; ein Probealarm geht samt Einträgen, mit Einträgen nur durch Leitung oder Supervisor.
 * Läuft der Einsatz noch und fehlt das Ende: wo man es einträgt.
 */
export function endeHinweis(o: { probe: boolean; darf: boolean; anwesenheit: number; fahrten: number; laeuft: boolean; mitEnde: boolean }): string {
  const ende = o.laeuft && !o.mitEnde ? 'Das Ende trägst du unter Bearbeiten ein.' : ''
  const n = (Number(o.anwesenheit) || 0) + (Number(o.fahrten) || 0)
  const loeschen = o.probe
    ? (o.darf ? 'Ein Probealarm geht samt Einträgen und automatischen Fahrten.' : n > 0 ? 'Mit Einträgen löschen ihn Leitung oder Supervisor.' : '')
    : n > 0 ? 'Löschen geht erst, wenn keine Einsatzzeiten und Fahrten mehr daran hängen.' : ''
  return [ende, loeschen].filter(Boolean).join(' ')
}

// ── Unterseiten: Listen je Monat ─────────────────────────────────────────────────────────────────

export interface MonatsGruppe<T> { schluessel: string; titel: string; eintraege: T[] }

/**
 * Eine Liste je Monat (deutsche Zeit) für die Stunden: Die Reihenfolge der Liste bleibt (neueste zuerst kommt so
 * herein), der Monat steht beim ersten Auftreten. Ohne lesbare Zeit: „Ohne Datum“ zuletzt.
 */
export function nachMonat<T>(liste: T[], zeit: (x: T) => unknown): MonatsGruppe<T>[] {
  const je = new Map<string, MonatsGruppe<T>>()
  for (const x of liste || []) {
    const ms = zeitMs(zeit(x))
    const t = ms === null ? null : berlinTeile(ms)
    const schluessel = t ? `${t.jahr}-${zwei(t.monat)}` : 'ohne'
    let g = je.get(schluessel)
    if (!g) { g = { schluessel, titel: t ? `${MONATE[t.monat - 1]} ${t.jahr}` : 'Ohne Datum', eintraege: [] }; je.set(schluessel, g) }
    g.eintraege.push(x)
  }
  const l = [...je.values()]
  return [...l.filter(g => g.schluessel !== 'ohne'), ...l.filter(g => g.schluessel === 'ohne')]
}

/** Eigener Eintrag (Einsatzkraft) als Zeile: Fahrzeug oder wie dabei, Zeit am Tag des Einsatzes, Dauer. */
export function eigeneZeile(e: Partial<EdAnwesenheit>, bezugTag: string): { titel: string; unter: string } {
  const fz = txt(e.fahrzeug_id) ? (einzeilig(e.fahrzeug_name) || 'Fahrzeug') : (OHNE_FAHRZEUG.find(o => o.id === txt(e.ohne_fahrzeug))?.name ?? '')
  const v = zeitMs(e.von), b = zeitMs(e.bis)
  return {
    titel: `${e.funktion ? funktionName(txt(e.funktion)) : 'Eintrag'}${e.atemschutz === true ? ', unter Atemschutz' : ''}`,
    unter: [fz, zeitKurz(e.von, e.bis, bezugTag), v !== null && b !== null && b > v ? dauerText(b - v) : ''].filter(Boolean).join(' · '),
  }
}
