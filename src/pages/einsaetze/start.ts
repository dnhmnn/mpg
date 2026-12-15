// Startseiten der Einsätze im Entwurf A mit Tiefe (Owner, 11.12.2026: „A sehr deutlich“; Vorbild ARTE Mediathek):
// reine Rechnung, was der Aufmacher zeigt, welche Reihen erscheinen, was auf Karten und Zeilen steht und welche
// Monate das Archiv der Führung offen zeigt. Ohne PocketBase und React; gezeichnet wird in kraft.tsx und
// fuehrung.tsx mit den Bausteinen aus tiefe.tsx. Zeiten immer nach deutscher Zeit.
// Prüffälle: src/lib/__tests__/einsaetzeStart.test.ts.
import { zustand, type PruefGruppe } from '../../lib/einsatzdoku/anwesenheit'
import type { AnwesenheitStatus } from '../../lib/einsatzdoku/typen'
import { dauerText, summe, vereinigen, type EinsatzZeile, type Intervall } from '../../lib/einsatzdoku/stunden'
import { einzeilig, txt } from '../../lib/einsatzdoku/text'
import { GRENZEN, type EdAnwesenheit, type EdEinsatzKurz } from '../../lib/einsatzdoku/typen'
import { berlinTeile, einsatzBeginn, MINUTE, TAG, zeitMs } from '../../lib/einsatzdoku/zeit'
import { passt, titel, type Einsatz } from './logik'
import { MODI, type AnwModus } from './einstellung'
import { gesamtStand, herkunftMarke, istProbe, kurzTitel } from './rechnung'

/** So viele Karten zeigt eine Reihe höchstens; der Rest steht unter „Alle“. */
export const REIHE_MAX = 12
/** So viele Einsätze zeigt der erste Monat im Archiv, bevor „N weitere“ kommt. */
export const ARCHIV_KURZ = 3
/** Ab so vielen Karten steht über einer Reihe „Alle“ (darunter sieht man sie auch am Telefon fast ganz). */
export const ALLE_AB = 4

/** Steht über einer Reihe mit n Karten „Alle“? */
export function alleZeigen(n: number): boolean {
  return Number(n) >= ALLE_AB
}

const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const MONATE_KURZ = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const zwei = (n: number) => String(n).padStart(2, '0')

// ── Datum wie im Programm-Guide ──────────────────────────────────────────────────────────────────

export interface TagTeile {
  ms: number
  nurTag: boolean
  /** „Do“ */
  wochentag: string
  /** „10“ */
  tag: string
  /** „Dez“ */
  monat: string
  /** „19:42“, nur der Tag bekannt: '' */
  zeit: string
  /** „Do 10.12.“ */
  kurz: string
  /** „Do. 10.12.“ (im Fließtext) */
  mitPunkt: string
  jahr: number
  monatNr: number
}

/** Ein Zeitpunkt in seine Teile nach deutscher Zeit; nicht lesbar: null. */
export function tagTeile(ms: number | null | undefined, nurTag = false): TagTeile | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return null
  const t = berlinTeile(ms)
  const wt = WOCHENTAGE[t.wochentag - 1]
  const tm = `${zwei(t.tagImMonat)}.${zwei(t.monat)}.`
  return {
    ms, nurTag, wochentag: wt, tag: zwei(t.tagImMonat), monat: MONATE_KURZ[t.monat - 1], zeit: nurTag ? '' : `${zwei(t.stunde)}:${zwei(t.minute)}`,
    kurz: `${wt} ${tm}`, mitPunkt: `${wt}. ${tm}`, jahr: t.jahr, monatNr: t.monat,
  }
}

/** Beginn eines Einsatzes aus der Route oder einer Prüfgruppe (Text im PocketBase-Format, ein reiner Tag bleibt ein Tag). */
export function beginnTeile(beginn: unknown): TagTeile | null {
  const b = einsatzBeginn({ datum: beginn })
  return tagTeile(b.ms, b.nurTag)
}

/** Beginn eines Einsatzes der Führung: Alarmzeit, sonst Datum, sonst angelegt. */
export function einsatzTeile(e: Pick<Einsatz, 'alarm_am' | 'datum' | 'created'>): TagTeile | null {
  const b = einsatzBeginn(e)
  if (b.ms !== null) return tagTeile(b.ms, b.nurTag)
  return tagTeile(zeitMs(e.created))
}

/** „seit 05:38 Uhr“ (heute), „seit Do. 10.12., 19:42 Uhr“ (anderer Tag), „seit Do. 10.12.“ (nur der Tag). */
export function seitText(t: TagTeile | null, jetzt: number): string {
  if (!t) return ''
  if (t.nurTag) return `seit ${t.mitPunkt}`
  if (berlinTeile(t.ms).tag === berlinTeile(jetzt).tag) return `seit ${t.zeit} Uhr`
  return `seit ${t.mitPunkt}, ${t.zeit} Uhr`
}

/** Letzter Tag zum Selbst-Eintragen (Beginn plus 30 Tage) als „9.1.“; ohne Beginn ''. */
export function eintragenBis(t: TagTeile | null): string {
  if (!t) return ''
  const b = berlinTeile(t.ms + GRENZEN.NACHTRAG_TAGE * TAG)
  return `${b.tagImMonat}.${b.monat}.`
}

/** Dauer als Uhr: 2,5 Stunden → „2:30“, 45 Minuten → „0:45“. */
export function stundenUhr(ms: number): string {
  const min = Math.round(Math.max(0, Number(ms) || 0) / MINUTE)
  return `${Math.floor(min / 60)}:${zwei(min % 60)}`
}

/**
 * Stichwort in Kürzel und Rest, für den Titel des Aufmachers („THL 1“ rot, „Ölspur“ dunkel): Das Kürzel ist ein
 * Wort aus Großbuchstaben (höchstens sechs, dahinter bis zu zwei Ziffern), dazu eine Zahl dahinter. Ein einzelner
 * Buchstabe zählt nur mit Zahl („B 3“). Sonst kein Kürzel.
 */
export function stichwortTeile(s: unknown): { code: string; rest: string } {
  const x = einzeilig(s)
  const m = /^([A-ZÄÖÜ]{1,6}[0-9]{0,2})(?:\s+([0-9]{1,2}))?(?=\s|$)\s*(.*)$/.exec(x)
  if (!m || (m[1].length < 2 && !m[2])) return { code: '', rest: x }
  return { code: m[2] ? `${m[1]} ${m[2]}` : m[1], rest: m[3] || '' }
}

// ── Karten ───────────────────────────────────────────────────────────────────────────────────────

/** dunkel: läuft (wie der Kopf); probe: eingelassen, gestrichelt; ok: bestätigt (Zahl in Textfarbe); grau: abgelehnt (Zahl grau) */
export type Ton = '' | 'dunkel' | 'probe' | 'ok' | 'grau'
/** ok: grün; still: grau und schräg; nein: abgelehnt */
export type TunArt = '' | 'ok' | 'still' | 'nein'

export interface KartenDaten {
  id: string
  /** Im Plakat links oben: Wochentag oder Wochentag mit Datum */
  oben: string
  /** Im Plakat rechts oben: Läuft, Offen, FE2, Probe, Abgebrochen */
  marke: string
  /** Groß: Tag im Monat, Stunden oder eine Anzahl */
  zahl: string
  /** Klein neben der Zahl: „Std.“, „offen“ */
  einheit: string
  /** Unter der Zahl: „Dez · 19:42“ */
  unter: string
  ton: Ton
  titel: string
  zeile: string
  tun: string
  tunArt: TunArt
  /** Für Screenreader alles in einem Satz */
  label: string
}

const satz = (teile: (string | false | null | undefined)[]) => teile.filter(Boolean).join(', ')
const datumSatz = (t: TagTeile | null) => (t ? (t.zeit ? `${t.kurz}, ${t.zeit} Uhr` : t.kurz) : '')

/** Plakat im Programm-Guide-Stil: Wochentag, Tageszahl, Monat und Uhrzeit. */
function plakatTag(t: TagTeile | null): Pick<KartenDaten, 'oben' | 'zahl' | 'unter'> {
  return t ? { oben: t.wochentag, zahl: t.tag, unter: [t.monat, t.zeit].filter(Boolean).join(' · ') } : { oben: '', zahl: '–', unter: '' }
}

/** „Nr. 2026-0418“, wenn der Titel das Stichwort ist; steht die Nummer schon im Titel: „ohne Stichwort“. */
function nummerZeile(stichwort: unknown, nummer: unknown): string {
  const n = einzeilig(nummer)
  if (!n) return ''
  return einzeilig(stichwort) ? `Nr. ${n}` : 'ohne Stichwort'
}

/** „Zum Eintragen“ (Einsatzkraft): Datum wie im Programm-Guide, bis wann man sich selbst eintragen kann. */
export function karteEintragen(k: EdEinsatzKurz, probe: boolean): KartenDaten {
  const t = beginnTeile(k.beginn)
  const laeuft = txt(k.status) === 'aktiv'
  const bis = eintragenBis(t)
  const ttl = kurzTitel(k)
  return {
    id: k.id, ...plakatTag(t), einheit: '',
    marke: probe ? 'Probe' : laeuft ? 'Läuft' : '',
    ton: probe ? 'probe' : laeuft ? 'dunkel' : '',
    titel: ttl, zeile: nummerZeile(k.stichwort, k.nummer),
    tun: bis ? `Eintragen bis ${bis}` : 'Eintragen', tunArt: '',
    label: satz([ttl, datumSatz(t), probe && 'Probealarm', laeuft && 'läuft', bis ? `eintragen bis ${bis}` : 'eintragen']),
  }
}

/** Eingetragene Zeit (vereinigt), auch abgelehnter Einträge: für die Karte eines abgelehnten Einsatzes. */
function eingetragenMs(eintraege: Partial<EdAnwesenheit>[]): number {
  const iv = eintraege.map(e => [zeitMs(e.von), zeitMs(e.bis)] as const)
    .filter((x): x is readonly [number, number] => x[0] !== null && x[1] !== null && x[1] > x[0])
    .map(x => [x[0], x[1]] as Intervall)
  return summe(vereinigen(iv))
}

/**
 * „Deine Einsätze“: deine Zeit als Hauptzahl, der Stand darunter. Abgelehnt: die eingetragene Zeit grau (nicht 0:00
 * in Rot, das läse sich wie „0 Stunden dabei“), ohne lesbare Zeit ein Strich.
 */
export function karteDeine(z: EinsatzZeile, probe: boolean): KartenDaten {
  const t = tagTeile(zeitMs(z.beginn))
  const g = gesamtStand(z.eintraege)
  const offen = z.eintraege.filter(e => zustand(e) === 'offen').length
  const minuten = z.eintraege.filter(e => e.atemschutz === true && zustand(e) !== 'abgelehnt').reduce((s, e) => s + (Number(e.atemschutz_minuten) || 0), 0)
  const ok = g.status === 'bestaetigt' || g.status === 'korrigiert'
  const abgelehnt = g.status === 'abgelehnt'
  const tun = g.status === 'offen' ? (offen > 1 ? `${offen} Einträge offen` : 'Offen')
    : g.status === 'bestaetigt' ? (g.selbst ? 'Selbst bestätigt' : 'Bestätigt')
      : g.status === 'korrigiert' ? (g.selbst ? 'Korrigiert, selbst bestätigt' : 'Korrigiert') : 'Abgelehnt'
  const eingetragen = abgelehnt ? eingetragenMs(z.eintraege) : 0
  const zeit = abgelehnt ? (eingetragen ? stundenUhr(eingetragen) : '–') : stundenUhr(z.bestaetigtMs + z.offenMs)
  const ttl = kurzTitel(z)
  return {
    id: z.einsatz_id, oben: t ? t.kurz : '', zahl: zeit, einheit: zeit === '–' ? '' : 'Std.', unter: '',
    marke: probe ? 'Probe' : g.status === 'offen' ? 'Offen' : '',
    ton: probe ? 'probe' : ok ? 'ok' : abgelehnt ? 'grau' : '',
    titel: ttl,
    zeile: z.atemschutz ? (minuten ? `Atemschutz ${minuten} Min.` : 'Atemschutz') : (einzeilig(z.nummer) && einzeilig(z.stichwort) ? `Nr. ${einzeilig(z.nummer)}` : ''),
    tun, tunArt: ok ? 'ok' : abgelehnt ? 'nein' : '',
    label: satz([ttl, datumSatz(t), probe && 'Probealarm', abgelehnt ? (eingetragen ? `${zeit} Stunden eingetragen` : '') : `${zeit} Stunden`, tun]),
  }
}

/**
 * Titel, Nummernzeile und Beginn einer Gruppe „Zu prüfen“: aus dem Einsatz, wenn die Führung ihn hat (die Kopie am
 * Eintrag ist bei sehr langen Stichwörtern leer, dann stünde „Einsatz 2026-0415“ da); sonst aus der Kopie am Eintrag.
 */
export function pruefenKopf(g: PruefGruppe, e?: Einsatz | null): { titel: string; zeile: string; t: TagTeile | null } {
  if (e) return { titel: titel(e), zeile: e.keyword?.trim() && e.unit?.trim() ? `Nr. ${e.unit.trim()}` : '', t: einsatzTeile(e) ?? beginnTeile(g.beginn) }
  return { titel: kurzTitel(g), zeile: einzeilig(g.stichwort) && einzeilig(g.nummer) ? `Nr. ${einzeilig(g.nummer)}` : '', t: beginnTeile(g.beginn) }
}

/** „Zu prüfen“ (Führung): Zahl der offenen Einsatzzeiten des Einsatzes. e: der Einsatz selbst, falls geladen. */
export function kartePruefen(g: PruefGruppe, probe: boolean, e?: Einsatz | null): KartenDaten {
  const { titel: ttl, zeile, t } = pruefenKopf(g, e)
  const n = g.eintraege.length
  return {
    id: g.einsatz_id, oben: t ? t.kurz : '', zahl: String(n), einheit: 'offen', unter: '',
    marke: probe ? 'Probe' : '', ton: probe ? 'probe' : '',
    titel: ttl, zeile,
    tun: 'Prüfen', tunArt: '',
    label: satz([ttl, datumSatz(t), probe && 'Probealarm', `${n} ${n === 1 ? 'Einsatzzeit' : 'Einsatzzeiten'} offen, prüfen`]),
  }
}

/** Monatsreihe der Führung: läuft dunkel, Probe eingelassen, Herkunft FE2 als Marke. */
export function karteMonat(e: Einsatz): KartenDaten {
  const t = einsatzTeile(e)
  const probe = istProbe(e as unknown as Record<string, unknown>)
  const laeuft = e.status === 'aktiv'
  const fe2 = herkunftMarke(e as unknown as Record<string, unknown>) === 'FE2'
  const marke = probe ? 'Probe' : laeuft ? 'Läuft' : fe2 ? 'FE2' : e.status === 'abgebrochen' ? 'Abgebrochen' : ''
  const ttl = titel(e)
  return {
    id: e.id, ...plakatTag(t), einheit: '', marke,
    ton: probe ? 'probe' : laeuft ? 'dunkel' : '',
    titel: ttl, zeile: e.keyword?.trim() && e.unit?.trim() ? `Nr. ${e.unit.trim()}` : '',
    tun: '', tunArt: '',
    label: satz([ttl, datumSatz(t), marke === 'FE2' ? 'aus FE2' : marke === 'Probe' ? 'Probealarm' : marke.toLowerCase()]),
  }
}

export interface ArchivZeile {
  id: string; wochentag: string; tag: string; titel: string; unter: string; marke: '' | 'FE2' | 'Probe'; laeuft: boolean; abgebrochen: boolean
  /** Für Screenreader: Titel, Datum, Uhrzeit, Nummer, Stand */
  label: string
}

/** Eine Zeile im Archiv: Tag wie im Kalender, Uhrzeit und Nummer darunter. */
export function archivZeile(e: Einsatz): ArchivZeile {
  const t = einsatzTeile(e)
  const marke = herkunftMarke(e as unknown as Record<string, unknown>)
  const unter = [t && t.zeit ? `${t.zeit} Uhr` : '', e.keyword?.trim() && e.unit?.trim() ? `Nr. ${e.unit.trim()}` : ''].filter(Boolean).join(' · ')
  const laeuft = e.status === 'aktiv'
  const abgebrochen = e.status === 'abgebrochen'
  return {
    id: e.id, wochentag: t ? t.wochentag : '', tag: t ? t.tag : '–', titel: titel(e), unter, marke, laeuft, abgebrochen,
    label: satz([titel(e), t ? t.kurz : '', unter, marke === 'FE2' ? 'aus FE2' : marke === 'Probe' ? 'Probealarm' : '', laeuft && 'läuft', abgebrochen && 'abgebrochen']),
  }
}

export interface DeineZeile { id: string; wochentag: string; tag: string; titel: string; unter: string; status: AnwesenheitStatus; selbst: boolean; label: string }

/**
 * „Deine Einsätze“ als Zeile (unter „Alle“): Tag wie im Kalender, deine Zeit (bestätigt, offen), Atemschutz, zuletzt die
 * Uhrzeit (wird es am Telefon eng, kürzt die Zeile hinten, und die Zeit bleibt zu sehen).
 */
export function deineZeile(z: EinsatzZeile): DeineZeile {
  const t = tagTeile(zeitMs(z.beginn))
  const g = gesamtStand(z.eintraege)
  const unter = [
    z.bestaetigtMs ? dauerText(z.bestaetigtMs) : '',
    z.offenMs ? `${dauerText(z.offenMs)} offen` : '',
    z.atemschutz ? 'Atemschutz' : '',
    t && t.zeit ? `${t.zeit} Uhr` : '',
  ].filter(Boolean).join(' · ')
  const ttl = kurzTitel(z)
  return { id: z.einsatz_id, wochentag: t ? t.wochentag : '', tag: t ? t.tag : '–', titel: ttl, unter, status: g.status, selbst: g.selbst, label: satz([ttl, t ? t.kurz : '', unter]) }
}

// ── Aufmacher: was gerade läuft ──────────────────────────────────────────────────────────────────

export interface LaufendWahl<T> {
  /** Oben groß */
  aufmacher: T | null
  /** Darunter: „Auch laufend“ */
  auch: T | null
  /** Noch mehr laufende („und 2 weitere“) */
  weitere: number
}

type Ordnung<T> = { id: (x: T) => string; beginn: (x: T) => number | null; probe: (x: T) => boolean }

/** Laufende in der Reihenfolge des Aufmachers: echte vor Probealarmen, darin der neueste zuerst. */
export function laufendSortiert<T>(liste: T[], o: Ordnung<T>): T[] {
  return [...liste].sort((a, b) => Number(o.probe(a)) - Number(o.probe(b)) || (o.beginn(b) ?? -Infinity) - (o.beginn(a) ?? -Infinity) || o.id(a).localeCompare(o.id(b)))
}

/**
 * Reihenfolge einer Reihe (Monatsreihe der Führung, „Zum Eintragen“, laufende in der Suche): die laufenden vorn wie
 * beim Aufmacher (echte vor Probealarmen, darin die neuesten zuerst), dann die übrigen in der Reihenfolge der Liste.
 * Ein neuer Probealarm steht so nie vor einem echten laufenden Einsatz.
 */
export function laufendeVorn<T>(liste: T[], o: Ordnung<T> & { laeuft: (x: T) => boolean }): T[] {
  const l = (liste || []).filter(Boolean)
  return [...laufendSortiert(l.filter(o.laeuft), o), ...l.filter(x => !o.laeuft(x))]
}

export function laufendWahl<T>(liste: T[], o: Ordnung<T>): LaufendWahl<T> {
  const sortiert = laufendSortiert(liste, o)
  return { aufmacher: sortiert[0] ?? null, auch: sortiert[1] ?? null, weitere: Math.max(0, sortiert.length - 2) }
}

export interface KraftStartModell extends LaufendWahl<EdEinsatzKurz> {
  /** Hat die Person sich für den Aufmacher schon eingetragen? */
  eingetragen: boolean
  /** Reihe „Zum Eintragen“ ohne Aufmacher und „Auch laufend“ */
  zumEintragen: EdEinsatzKurz[]
}

/**
 * Startseite der Einsatzkraft: Aufmacher ist ein laufender Einsatz (Status „läuft“), in den man sich noch selbst
 * eintragen kann (höchstens 30 Tage alt, nicht mehr als 10 Minuten in der Zukunft). Was oben steht, kommt in der
 * Reihe „Zum Eintragen“ nicht noch einmal; weitere laufende stehen dort vorn (dunkel, echte vor Probealarmen).
 */
export function kraftStart(o: { kurz: EdEinsatzKurz[]; eigene: Partial<EdAnwesenheit>[]; eintragen: EdEinsatzKurz[]; uid: string; jetzt: number; probeIds: ReadonlySet<string> }): KraftStartModell {
  const beginn = (k: EdEinsatzKurz) => einsatzBeginn({ datum: k.beginn }).ms
  const laufend = (o.kurz || []).filter(k => {
    const b = beginn(k)
    return !!k && txt(k.status) === 'aktiv' && b !== null && o.jetzt - b <= GRENZEN.NACHTRAG_TAGE * TAG && b <= o.jetzt + GRENZEN.ZUKUNFT_MIN * MINUTE
  })
  const ordnung = { id: (k: EdEinsatzKurz) => k.id, beginn, probe: (k: EdEinsatzKurz) => k.probe === true || o.probeIds.has(k.id) }
  const w = laufendWahl(laufend, ordnung)
  const oben = new Set([w.aufmacher?.id, w.auch?.id].filter(Boolean) as string[])
  const eingetragen = !!w.aufmacher && (o.eigene || []).some(e => !!e && txt(e.einsatz_id) === w.aufmacher!.id && txt(e.user_id) === o.uid)
  const rest = (o.eintragen || []).filter(k => !!k && !oben.has(k.id))
  return { ...w, eingetragen, zumEintragen: laufendeVorn(rest, { ...ordnung, laeuft: k => txt(k.status) === 'aktiv' }) }
}

export interface Monat { schluessel: string; titel: string; einsaetze: Einsatz[] }

export interface MonatsReihe {
  schluessel: string
  /** „Dezember 2026“ */
  titel: string
  /** Alle Einsätze der Reihe: die laufenden (auch aus älteren Monaten) vorn, dann der Monat, neueste zuerst */
  einsaetze: Einsatz[]
  /** Die ersten REIHE_MAX davon als Karten; alle stehen unter „Alle“ */
  karten: Einsatz[]
  mehr: number
}

export interface FuehrungStartModell extends LaufendWahl<Einsatz> {
  /** Reihe unter den Werkzeugen: der neueste Monat, laufende vorn (dunkel); null, wenn es keine Einsätze gibt */
  reihe: MonatsReihe | null
  /** Die übrigen Monate ohne laufende (die stehen in der Reihe), neueste zuerst */
  archiv: Monat[]
}

function beginnMs(e: Einsatz): number | null {
  return einsatzBeginn(e).ms ?? zeitMs(e.created)
}

/** Einsätze je Monat (deutsche Zeit), neueste zuerst; ohne Datum zuletzt. In jedem Monat der neueste zuerst. */
export function jeMonat(einsaetze: Einsatz[]): Monat[] {
  const je = new Map<string, Monat>()
  const sortiert = [...einsaetze].sort((a, b) => (beginnMs(b) ?? -Infinity) - (beginnMs(a) ?? -Infinity) || a.id.localeCompare(b.id))
  for (const e of sortiert) {
    const ms = beginnMs(e)
    const t = ms === null ? null : berlinTeile(ms)
    const schluessel = t ? `${t.jahr}-${zwei(t.monat)}` : 'ohne'
    let m = je.get(schluessel)
    if (!m) { m = { schluessel, titel: t ? `${MONATE[t.monat - 1]} ${t.jahr}` : 'Ohne Datum', einsaetze: [] }; je.set(schluessel, m) }
    m.einsaetze.push(e)
  }
  return [...je.values()].sort((a, b) => (a.schluessel === 'ohne' ? 1 : b.schluessel === 'ohne' ? -1 : b.schluessel.localeCompare(a.schluessel)))
}

/**
 * Startseite der Führung: Aufmacher der neueste laufende Einsatz (echte vor Proben, jedes Alter, damit nichts
 * vergessen offen bleibt). Die Reihe trägt den Namen des neuesten Monats und zeigt alle laufenden (auch vergessene aus
 * älteren Monaten) vorn, dann die übrigen Einsätze dieses Monats, höchstens REIHE_MAX als Karten. Das Archiv zeigt die
 * übrigen Monate ohne die laufenden; ein Monat, in dem nur laufende waren, fällt dort weg.
 */
const EINSATZ_ORDNUNG: Ordnung<Einsatz> = { id: e => e.id, beginn: beginnMs, probe: e => istProbe(e as unknown as Record<string, unknown>) }

export function fuehrungStart(einsaetze: Einsatz[]): FuehrungStartModell {
  const alleEinsaetze = (einsaetze || []).filter(e => !!e && !!e.id)
  const laufende = alleEinsaetze.filter(e => e.status === 'aktiv')
  const w = laufendWahl(laufende, EINSATZ_ORDNUNG)
  const monate = jeMonat(alleEinsaetze)
  const erster = monate[0]
  if (!erster) return { ...w, reihe: null, archiv: [] }
  const alle = [...laufendSortiert(laufende, EINSATZ_ORDNUNG), ...erster.einsaetze.filter(e => e.status !== 'aktiv')]
  const reihe: MonatsReihe = { schluessel: erster.schluessel, titel: erster.titel, einsaetze: alle, karten: alle.slice(0, REIHE_MAX), mehr: Math.max(0, alle.length - REIHE_MAX) }
  const archiv = monate.slice(1)
    .map(m => ({ ...m, einsaetze: m.einsaetze.filter(e => e.status !== 'aktiv') }))
    .filter(m => m.einsaetze.length > 0)
  return { ...w, reihe, archiv }
}

/** Suche der Führung über alle Einsätze: laufende zuerst als eigene Gruppe (wie die Reihe geordnet), dann je Monat. */
export function fuehrungSuche(einsaetze: Einsatz[], suche: string, orte: Record<string, string>): Monat[] {
  const treffer = einsaetze.filter(e => passt(e, suche, orte[e.id] || ''))
  const laufend = treffer.filter(e => e.status === 'aktiv')
  const monate = jeMonat(treffer.filter(e => e.status !== 'aktiv'))
  return laufend.length ? [{ schluessel: 'laufend', titel: 'Laufend', einsaetze: laufendSortiert(laufend, EINSATZ_ORDNUNG) }, ...monate] : monate
}

// ── Archiv: welche Monate offen stehen ───────────────────────────────────────────────────────────

/** zu: nur eine Zeile mit der Zahl; kurz: die ersten drei und „N weitere“; voll: alle */
export type MonatZustand = 'zu' | 'kurz' | 'voll'

export type ArchivBlock =
  | { art: 'offen'; monat: Monat; zeigen: Einsatz[]; weitere: number }
  | { art: 'zu'; monate: Monat[] }

/**
 * Das Archiv als Blöcke: Ohne eigene Wahl steht der erste Monat kurz offen (drei Einsätze und „N weitere“), die
 * übrigen zu; zugeklappte Monate hintereinander stehen in einem Bündel. Fehlt nur ein Einsatz, steht er gleich da.
 * alleOffen (Suche): jeder Monat voll.
 */
export function archivBloecke(monate: Monat[], gewaehlt: Record<string, MonatZustand>, alleOffen = false): ArchivBlock[] {
  const bloecke: ArchivBlock[] = []
  monate.forEach((m, i) => {
    const z: MonatZustand = alleOffen ? 'voll' : gewaehlt[m.schluessel] ?? (i === 0 ? 'kurz' : 'zu')
    if (z === 'zu') {
      const letzter = bloecke[bloecke.length - 1]
      if (letzter && letzter.art === 'zu') letzter.monate.push(m)
      else bloecke.push({ art: 'zu', monate: [m] })
      return
    }
    const kurz = z === 'kurz' && m.einsaetze.length > ARCHIV_KURZ + 1
    const zeigen = kurz ? m.einsaetze.slice(0, ARCHIV_KURZ) : m.einsaetze
    bloecke.push({ art: 'offen', monat: m, zeigen, weitere: m.einsaetze.length - zeigen.length })
  })
  return bloecke
}

/** „8 weitere im November“, „2 weitere ohne Datum“, „3 weitere laufende“ */
export function weitereText(m: Pick<Monat, 'schluessel'>, n: number): string {
  if (m.schluessel === 'ohne') return `${n} weitere ohne Datum`
  if (m.schluessel === 'laufend') return `${n} weitere laufende`
  const nr = Number(m.schluessel.slice(5, 7))
  return nr >= 1 && nr <= 12 ? `${n} weitere im ${MONATE[nr - 1]}` : `${n} weitere`
}

/** „1 Einsatz“, „9 Einsätze“ */
export function einsaetzeText(n: number): string {
  return `${n} ${n === 1 ? 'Einsatz' : 'Einsätze'}`
}

// ── Welche Reihen erscheinen ─────────────────────────────────────────────────────────────────────

/** reihe: mit Karten; leer: Überschrift mit einem ruhigen Satz; aus: gar nicht */
export type ReiheZustand = 'reihe' | 'leer' | 'aus'

/**
 * Einsatzkraft: „Zum Eintragen“ erscheint mit Karten, wenn es etwas einzutragen gibt. Sonst steht dort ein ruhiger Satz,
 * außer der Aufmacher wartet gerade auf den Eintrag (dann ist er das, was einzutragen ist). „Deine Einsätze“ steht
 * immer da: ohne Einträge mit einem Satz, wie es geht.
 */
export function kraftReihen(o: { zumEintragen: number; deine: number; aufmacherOffen: boolean }): { eintragen: ReiheZustand; deine: ReiheZustand } {
  return {
    eintragen: o.zumEintragen > 0 ? 'reihe' : o.aufmacherOffen ? 'aus' : 'leer',
    deine: o.deine > 0 ? 'reihe' : 'leer',
  }
}

/**
 * Führung: „Zu prüfen“ nur, wenn etwas offen ist (und die Einsatzzeiten geladen sind). Monatsreihe und Archiv nur mit
 * Einsätzen; ohne jeden Einsatz steht an ihrer Stelle ein Satz, wie Einsätze entstehen. Die Suche im Archiv steht da,
 * sobald es einen Einsatz gibt (sie findet auch die der Reihe), und auch, solange etwas gesucht wird.
 */
export function fuehrungReihen(o: { pruefen: number; anwesenheitGeladen: boolean; einsaetze: number; suche: boolean }): {
  pruefen: ReiheZustand; monat: ReiheZustand; archiv: boolean
} {
  return {
    pruefen: o.anwesenheitGeladen && o.pruefen > 0 ? 'reihe' : 'aus',
    monat: o.einsaetze > 0 ? 'reihe' : o.suche ? 'aus' : 'leer',
    archiv: o.einsaetze > 0 || o.suche,
  }
}

// ── Weiteres: Zeile „Einstellungen“ ─────────────────────────────────────────────────────────────

/**
 * Kurze Zeile unter „Einstellungen“ (passt am Telefon in eine Zeile): wer einträgt, dann „Standorte“ und „FE2“, wenn
 * an. Noch nicht eingerichtet: was es dort gibt.
 */
export function einstellungenKurz(e: { modus: AnwModus | string; geofence?: { an?: boolean } | null; fe2?: { an?: boolean } | null } | null, fehlt = false): string {
  if (fehlt || !e) return 'Wer einträgt, Standorte, FE2'
  const wer = e.modus === 'gruppenfuehrer' ? 'Gruppenführer trägt ein' : MODI.some(m => m.id === e.modus) ? 'Selbst eintragen' : ''
  return [wer, e.geofence?.an ? 'Standorte' : '', e.fe2?.an ? 'FE2' : ''].filter(Boolean).join(', ')
}

// ── Aufmacher-Text ───────────────────────────────────────────────────────────────────────────────

export interface AufmacherText {
  /** „Läuft seit 05:38 Uhr“ */
  kicker: string
  /** „aus FE2“ (grau); Probe steht als eigene Marke */
  zusatz: string
  code: string
  rest: string
  zeile: string
}

/**
 * Text des Aufmachers. Einsatzkraft (mitTag): „Fr. 11.12. · Nr. 2026-0419“, dazu „eingetragen“; Führung: Nummer,
 * Fahrzeuge (Funkrufnamen, höchstens zwei und „+N“) und offene Einsatzzeiten.
 */
export function aufmacherText(o: {
  t: TagTeile | null; jetzt: number; stichwort: unknown; nummer: unknown; fe2?: boolean; mitTag?: boolean; eingetragen?: boolean; fahrzeuge?: string[]; offen?: number
}): AufmacherText {
  const stichwort = einzeilig(o.stichwort)
  const nummer = einzeilig(o.nummer)
  const tt = stichwort ? stichwortTeile(stichwort) : { code: '', rest: nummer ? `Einsatz ${nummer}` : 'Einsatz' }
  const fz = (o.fahrzeuge || []).filter(Boolean)
  const fzText = fz.length > 2 ? `${fz.slice(0, 2).join(', ')} +${fz.length - 2}` : fz.join(', ')
  const offen = Number(o.offen) || 0
  return {
    kicker: o.t ? `Läuft ${seitText(o.t, o.jetzt)}` : 'Läuft',
    zusatz: o.fe2 ? 'aus FE2' : '',
    code: tt.code, rest: tt.rest,
    zeile: [
      o.mitTag && o.t ? o.t.mitPunkt : '',
      stichwort && nummer ? `Nr. ${nummer}` : '',
      fzText,
      offen ? `${offen} ${offen === 1 ? 'Eintrag' : 'Einträge'} offen` : '',
      o.eingetragen ? 'du bist eingetragen' : '',
    ].filter(Boolean).join(' · '),
  }
}
