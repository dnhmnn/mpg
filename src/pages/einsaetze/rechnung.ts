// Kleine Rechnung der Seiten der Einsätze (Einsatzdokumentation, Owner 05.12.2026), ohne PocketBase:
// Zeiten des Einsatzformulars (Alarm, Ende; der alte Zeitfehler mit new Date(datetime-local) ist behoben),
// „Alarm einfügen“, Anzeige von Einsätzen aus der Route, Einträge je Fahrzeug, Zeiträume für die
// Bescheinigung. Die eigentliche Rechnung (Prüfungen, Stunden, Stärke, Bericht) steht in
// src/lib/einsatzdoku/. Prüffälle: src/lib/__tests__/einsaetzeSeiten.test.ts.
import { einsatzBeginn, berlinZuUtc, datumBerlin, eingabeAlsPb, jahrGrenzen, MINUTE, pbZeit, TAG, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import { einzeilig, nummerSauber, txt } from '../../lib/einsatzdoku/text'
import { zustand, selbstBestaetigt } from '../../lib/einsatzdoku/anwesenheit'
import { ortsText } from '../../lib/einsatzdoku/bericht'
import { GRENZEN, OHNE_FAHRZEUG, type AnwesenheitStatus, type EdAnwesenheit, type EdBericht, type EdEinsatz, type EdEinsatzKurz, type EdFahrzeug } from '../../lib/einsatzdoku/typen'
import { neueNummer, nummerVergeben, type Einsatz } from './logik'

// ── Einsatz aus der Route (Einsatzkräfte) ────────────────────────────────────────────────────────

/** Ein Einsatz aus der Route als Einsatz für die Prüfungen (Beginn als Datum: ein reiner Tag bleibt ein Tag). */
export function kurzAlsEinsatz(k: Partial<EdEinsatzKurz> | null | undefined): EdEinsatz {
  return { id: txt(k && k.id), unit: txt(k && k.nummer), keyword: txt(k && k.stichwort), datum: txt(k && k.beginn), ende_am: txt(k && k.ende), status: txt(k && k.status) }
}

/** Ein Einsatz, wie ihn die Kopien in einem Eintrag beschreiben (älter als das Fenster der Route). */
export function kurzAusEintrag(e: Partial<EdAnwesenheit> | null | undefined): EdEinsatzKurz {
  return { id: txt(e && e.einsatz_id), nummer: txt(e && e.einsatz_nummer), stichwort: txt(e && e.einsatz_stichwort), beginn: txt(e && e.einsatz_beginn), ende: '', status: '' }
}

/** Titel: Stichwort, sonst „Einsatz <Nummer>“, sonst „Einsatz“. */
export function kurzTitel(k: { nummer?: string; stichwort?: string } | null | undefined): string {
  const s = einzeilig(k && k.stichwort)
  if (s) return s
  const n = einzeilig(k && k.nummer)
  return n ? `Einsatz ${n}` : 'Einsatz'
}

/** Beginn zum Lesen (deutsche Zeit): „05.12.2026, 14:03 Uhr“; kennt man nur den Tag, nur das Datum. */
export function beginnAnzeige(beginn: unknown): string {
  const b = einsatzBeginn({ datum: beginn })
  if (b.ms === null) return ''
  return b.nurTag ? datumBerlin(b.ms) : `${datumBerlin(b.ms)}, ${uhrzeitBerlin(b.ms)} Uhr`
}

/** Zeitpunkt zum Lesen (deutsche Zeit): „05.12.2026, 14:03“; nicht lesbar: ''. */
export function zeitpunktText(x: unknown): string {
  const t = zeitMs(x)
  return t === null ? '' : `${datumBerlin(t)}, ${uhrzeitBerlin(t)}`
}

/** Zeitraum zum Lesen: „05.12.2026, 14:00 bis 16:30“, über Mitternacht mit beiden Daten. */
export function zeitraumText(von: unknown, bis: unknown): string {
  const v = zeitMs(von)
  const b = zeitMs(bis)
  if (v === null) return ''
  if (b === null) return `${datumBerlin(v)}, ab ${uhrzeitBerlin(v)}`
  return datumBerlin(v) === datumBerlin(b)
    ? `${datumBerlin(v)}, ${uhrzeitBerlin(v)} bis ${uhrzeitBerlin(b)}`
    : `${datumBerlin(v)}, ${uhrzeitBerlin(v)} bis ${datumBerlin(b)}, ${uhrzeitBerlin(b)}`
}

/** Stunden kurz mit Komma: 3,5 → „3,5“, 2 → „2“, 0,25 → „0,3“ (eine Stelle). */
export function stundenKurz(ms: number): string {
  const h = Math.round((Math.max(0, Number(ms) || 0) / 3_600_000) * 10) / 10
  return String(h).replace('.', ',')
}

// ── Einträge ─────────────────────────────────────────────────────────────────────────────────────

/** Wohin eine Meldung von pruefeEintrag im Formular gehört. */
export type FormFeld = 'person' | 'fahrzeug' | 'funktion' | 'atemschutz' | 'zeit' | 'bemerkung'

const FELD_VON_GRUND: Record<string, FormFeld> = {
  person: 'person', nur_selbst: 'person',
  fahrzeug: 'fahrzeug',
  funktion: 'funktion',
  atemschutz_minuten: 'atemschutz', atemschutz_dauer: 'atemschutz',
  von: 'zeit', bis: 'zeit', reihenfolge: 'zeit', dauer: 'zeit', zukunft: 'zeit', vor_einsatz: 'zeit', ende_vor_einsatz: 'zeit',
  nachtrag: 'zeit', ueberschneidung: 'zeit', zeit_lesen: 'zeit',
  bemerkung: 'bemerkung',
}

export function feldVonGrund(grund: string): FormFeld {
  return FELD_VON_GRUND[grund] ?? 'zeit'
}

/** Gesamtstand mehrerer Einträge einer Person in einem Einsatz: offen vor korrigiert vor bestätigt vor abgelehnt. */
export function gesamtStand(eintraege: Partial<EdAnwesenheit>[]): { status: AnwesenheitStatus; selbst: boolean } {
  const z = eintraege.map(e => zustand(e))
  const status: AnwesenheitStatus = z.includes('offen') ? 'offen' : z.includes('korrigiert') ? 'korrigiert' : z.includes('bestaetigt') ? 'bestaetigt' : z.length ? 'abgelehnt' : 'offen'
  return { status, selbst: eintraege.some(e => zustand(e) === status && selbstBestaetigt(e)) }
}

export interface FahrzeugGruppe { schluessel: string; titel: string; eintraege: Partial<EdAnwesenheit>[] }

/**
 * Einträge eines Einsatzes je Fahrzeug: erst die Fahrzeuge (in der Reihenfolge der Liste, unbekannte nach Namen),
 * dann „ohne Fahrzeug“ in der Reihenfolge von OHNE_FAHRZEUG. In jeder Gruppe nach Beginn, dann Name.
 */
export function jeFahrzeug(eintraege: Partial<EdAnwesenheit>[], fahrzeuge: Partial<EdFahrzeug>[] = []): FahrzeugGruppe[] {
  const rang = new Map<string, number>()
  fahrzeuge.forEach((f, i) => { if (f && f.id) rang.set(f.id, i) })
  const name = new Map<string, string>()
  for (const f of fahrzeuge) if (f && f.id) name.set(f.id, einzeilig(f.name))
  const gruppen = new Map<string, FahrzeugGruppe>()
  for (const e of eintraege) {
    if (!e) continue
    const fid = txt(e.fahrzeug_id)
    const ohne = txt(e.ohne_fahrzeug)
    const schluessel = fid ? `f:${fid}` : `o:${ohne || 'sonstiges'}`
    let g = gruppen.get(schluessel)
    if (!g) {
      const titel = fid
        ? (einzeilig(e.fahrzeug_name) || name.get(fid) || 'Fahrzeug')
        : (OHNE_FAHRZEUG.find(o => o.id === ohne)?.name ?? 'Ohne Fahrzeug')
      g = { schluessel, titel, eintraege: [] }
      gruppen.set(schluessel, g)
    }
    g.eintraege.push(e)
  }
  const ms = (x: unknown) => zeitMs(x) ?? Infinity
  for (const g of gruppen.values()) {
    g.eintraege.sort((a, b) => ms(a.von) - ms(b.von) || einzeilig(a.user_name).localeCompare(einzeilig(b.user_name), 'de') || txt(a.id).localeCompare(txt(b.id)))
  }
  const ohneRang = (s: string) => { const i = OHNE_FAHRZEUG.findIndex(o => `o:${o.id}` === s); return i < 0 ? OHNE_FAHRZEUG.length : i }
  return [...gruppen.values()].sort((a, b) => {
    const fa = a.schluessel.startsWith('f:'), fb = b.schluessel.startsWith('f:')
    if (fa !== fb) return fa ? -1 : 1
    if (fa) {
      const ra = rang.get(a.schluessel.slice(2)) ?? Infinity, rb = rang.get(b.schluessel.slice(2)) ?? Infinity
      return (ra === rb ? 0 : ra < rb ? -1 : 1) || a.titel.localeCompare(b.titel, 'de', { numeric: true })
    }
    return ohneRang(a.schluessel) - ohneRang(b.schluessel)
  })
}

// ── Einsatzformular: Alarm und Ende ──────────────────────────────────────────────────────────────

/**
 * Alarm und Ende aus den Feldern <input type="datetime-local"> (Ortszeit des Geräts) prüfen und ins PocketBase-Format
 * bringen. Kein new Date(text): ältere Safari lasen das als UTC (Zeitfehler im alten Formular). Speichern ohne Änderung
 * verschiebt nichts (vorher). Alarm Pflicht (pflicht), höchstens einen Tag in der Zukunft; Ende optional, nach dem Alarm,
 * höchstens 10 Minuten in der Zukunft, höchstens 7 Tage nach dem Alarm.
 */
export function einsatzZeiten(
  eingabe: { alarm: string; ende: string },
  vorher: { alarm_am?: string; ende_am?: string } | null,
  jetzt: number,
  pflicht = true,
): { ok: true; alarm: string; ende: string } | { ok: false; feld: 'alarm' | 'ende'; fehler: string } {
  const alarm = eingabeAlsPb(eingabe.alarm, vorher?.alarm_am)
  if (alarm === null) return { ok: false, feld: 'alarm', fehler: 'Die Alarmzeit ist kein gültiger Zeitpunkt.' }
  if (alarm === '' && pflicht) return { ok: false, feld: 'alarm', fehler: 'Bitte die Alarmzeit eintragen.' }
  const ende = eingabeAlsPb(eingabe.ende, vorher?.ende_am)
  if (ende === null) return { ok: false, feld: 'ende', fehler: 'Das Ende ist kein gültiger Zeitpunkt.' }
  const a = zeitMs(alarm)
  const e = zeitMs(ende)
  if (a !== null && a > jetzt + TAG) return { ok: false, feld: 'alarm', fehler: 'Die Alarmzeit liegt mehr als einen Tag in der Zukunft.' }
  if (e !== null) {
    if (a !== null && e <= a) return { ok: false, feld: 'ende', fehler: 'Das Ende muss nach der Alarmzeit liegen.' }
    if (e > jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE) return { ok: false, feld: 'ende', fehler: 'Das Ende liegt in der Zukunft.' }
    if (a !== null && e - a > 7 * TAG) return { ok: false, feld: 'ende', fehler: 'Das Ende liegt mehr als 7 Tage nach dem Alarm.' }
  }
  return { ok: true, alarm, ende }
}

/** Alarmzeit, die im Formular vorbelegt wird: alarm_am, sonst das Datum, wenn es eine Uhrzeit hat; nur ein Tag → leer. */
export function alarmVorbelegung(e: Partial<EdEinsatz> | null | undefined): string {
  const a = zeitMs(e && e.alarm_am)
  if (a !== null) return pbZeit(a)
  const b = einsatzBeginn({ datum: e && e.datum })
  return b.ms !== null && !b.nurTag ? pbZeit(b.ms) : ''
}

// ── Alarm einfügen ───────────────────────────────────────────────────────────────────────────────

export interface AlarmEinsatz {
  keyword: string
  unit: string
  datum: string
  alarm_am: string
  status: 'aktiv'
  herkunft: 'alarmtext'
}

/**
 * Einen Einsatz aus „Alarm einfügen“ anlegen: nur Nummer, Stichwort und Alarmzeit (wie geprüft und von Hand geändert).
 * datum = Alarmzeit (Sortierung, Gruppen, Abgleich mit Protokollen), Status „läuft“, Herkunft „alarmtext“.
 * Ohne Nummer vergibt Responda eine; gibt es die Nummer schon, kommt die Kennung jenes Einsatzes zurück.
 */
export function alarmEinsatz(
  f: { nummer: string; stichwort: string; alarm: string },
  alle: Pick<Einsatz, 'id' | 'unit'>[],
  jetzt: number,
  zufall: () => number = Math.random,
): { ok: true; daten: AlarmEinsatz } | { ok: false; feld: 'nummer' | 'stichwort' | 'alarm'; fehler: string; vorhanden?: string } {
  const nummer = nummerSauber(f.nummer)
  const stichwort = einzeilig(f.stichwort).slice(0, 120).trim()
  if (!nummer && !stichwort) return { ok: false, feld: 'stichwort', fehler: 'Bitte ein Stichwort oder eine Einsatznummer eintragen.' }
  const z = einsatzZeiten({ alarm: f.alarm, ende: '' }, null, jetzt)
  if ('fehler' in z) return { ok: false, feld: 'alarm', fehler: z.fehler }
  if (nummer && nummerVergeben(alle, nummer)) {
    const schon = alle.find(e => nummerVergeben([e], nummer))
    return { ok: false, feld: 'nummer', fehler: 'Diese Einsatznummer gibt es schon.', vorhanden: schon ? schon.id : '' }
  }
  const unit = nummer || neueNummer(new Date(jetzt), zufall, alle)
  return { ok: true, daten: { keyword: stichwort, unit, datum: z.alarm, alarm_am: z.alarm, status: 'aktiv', herkunft: 'alarmtext' } }
}

// ── Bericht und Suche ────────────────────────────────────────────────────────────────────────────

/** Text des Einsatzorts aus dem Bericht für die Suche der Führung (Straße, Ort, Ortsteil, Objekt, Zusatz). */
export function berichtSuchtext(b: Partial<EdBericht> | null | undefined): string {
  const o = ortsText(b)
  return [o.zeile, o.zusatz].filter(Boolean).join(' ')
}

// ── Bescheinigung: Zeitraum in Tagen ─────────────────────────────────────────────────────────────

const TAG_MUSTER = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/

/** Der Tag danach („2026-12-31“ → „2027-01-01“); kein gültiger Tag → ''. */
export function tagDanach(tag: string): string {
  const m = TAG_MUSTER.exec(txt(tag))
  if (!m) return ''
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return ''
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/**
 * Zeitraum von Tag bis Tag (beide eingeschlossen) nach deutscher Zeit als [von, bis) in ms.
 * Leer, unlesbar oder bis vor von: null.
 */
/**
 * Zeitraum der Bescheinigung im geladenen Jahr: Die Seite lädt nur die Einträge, die in dieses Jahr reichen. Ein
 * Zeitraum, der über das Jahr hinausgeht, ergäbe eine unvollständige Bescheinigung (Durchsicht 10.12.2026); dann
 * 'jahr'. Ungültig oder „bis“ vor „von“: 'ungueltig'.
 */
export function bescheinigungZeitraum(vonTag: string, bisTag: string, jahr: number): { von: number; bis: number } | 'ungueltig' | 'jahr' {
  const zr = tageZeitraum(vonTag, bisTag)
  if (!zr) return 'ungueltig'
  const g = jahrGrenzen(jahr)
  return zr.von < g.von || zr.bis > g.bis ? 'jahr' : zr
}

export function tageZeitraum(vonTag: string, bisTag: string): { von: number; bis: number } | null {
  const nach = tagDanach(bisTag)
  if (!tagDanach(vonTag) || !nach) return null
  const von = berlinZuUtc(vonTag, 0)
  const bis = berlinZuUtc(nach, 0)
  return Number.isFinite(von) && Number.isFinite(bis) && bis > von ? { von, bis } : null
}
