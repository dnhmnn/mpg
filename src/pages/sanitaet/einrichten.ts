// Rechnung der Seiten zum Einrichten des Sanitätsdienstes (Paket P6): was der Start zeigt, wie jemand im Dienst
// steht, Gruppen der Dienstliste, Plätze anlegen, Felder von „Zielzeiten und Intervalle“, Texte im Verlauf. Rein, ohne Netz
// und React. Was jemand darf, sagt immer der Server (zugang, darf_…); hier steht nur, was daraus zu sehen ist.
// Prüffälle: src/lib/__tests__/sanitaetEinrichten.test.ts.

import { einzeilig, txt } from '../../lib/einsatzdoku/text'
import { berlinTeile, datumBerlin, pbZeit, STUNDE, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import { FELDER, type GueltigeWerte } from '../../lib/sanitaet/einstellungen'
import { GRENZEN, PLATZ_ARTEN, type ListenStatus, type Platz, type PlatzArt, type Rolle, type SanWerte } from '../../lib/sanitaet/typen'

// ── Was der Server schickt (pb_hooks/sanitaet-server.js) ─────────────────────────────────────────

export interface ZugangKurz {
  tafel: boolean; namen: boolean; arbeiten: boolean; leiten: boolean; verwalten: boolean; aufsicht: boolean
  nachlauf: string[]; nachlauf_mehr: number; nachlauf_bis: string; grund: string; text: string
}
export interface EinsatzKurz { id: string; nummer: string; stichwort: string; beginn: string }
export interface StelleKurz { id: string; name: string; von: string; bis: string; offen: boolean }
export interface EigenerEintrag { id: string; status: ListenStatus; rolle: Rolle; wirksam_ab: string }
export interface DienstKurz { einsatz: EinsatzKurz; stellen: StelleKurz[]; eintrag: EigenerEintrag | null; anfragen: number; zugang: ZugangKurz }
export interface NachlaufFall { fall_id: string; nummer: number; stelle: string; einsatz_id: string; einsatz_nummer: string; beendet: boolean; bis: string }
export interface OffenesProtokoll { fall_id: string; nummer: number; stelle: string; einsatz_nummer: string; beendet_am: string; zustaendig: string }
export interface Uebersicht {
  person: { leitung: boolean; fuehrung: boolean; aerztlich: boolean; supervisor: boolean; darf_ziele: boolean; darf_standorte: boolean }
  ziele: { gueltig: boolean; entwurf: boolean }
  dienste: DienstKurz[]; nachlauf: NachlaufFall[]; offene_protokolle: OffenesProtokoll[]; jetzt: string
}
export interface StelleVoll {
  id: string; name: string; status: 'offen' | 'beendet'; von: string; bis: string; beendet_am: string; standort_name: string
  plaetze: Platz[]; version: number; offen: boolean; hinweis: string; eroeffnet_von: string
}
export interface DienstEintrag {
  id: string; user_id: string; name: string; rolle: Rolle; status: ListenStatus; wirksam_ab: string; gilt: boolean
  bestaetigt_von?: string; bestaetigt_als?: string; bestaetigt_am?: string; ausgetragen_am?: string
}
export interface EinsatzAntwort {
  einsatz: EinsatzKurz & { status: string }; zugang: ZugangKurz; darf_bestaetigen: '' | 'admin' | 'fuehrung' | 'leitung'
  stellen: StelleVoll[]; dienstliste: DienstEintrag[]; jetzt: string
}
export interface Standort { id: string; name: string; plaetze: Platz[]; orte: string[]; archiviert: boolean; version: number }
export interface EinstellungenAntwort { gueltig: GueltigeWerte | null; entwurf: SanWerte | null; auffaellig: string[]; pin: boolean; version: number }
export interface VerlaufZeile { art: string; am: string; wer: string; von?: string; nach?: string; text?: string }

// ── Zeiten ───────────────────────────────────────────────────────────────────────────────────────

/** Heute „23:00“, sonst „26.12., 02:00“; ein anderes Jahr mit Jahr. Nicht lesbar: ''. */
export function zeitText(pb: unknown, jetzt: number): string {
  const ms = zeitMs(pb)
  if (ms === null) return ''
  const t = berlinTeile(ms), h = berlinTeile(jetzt)
  if (t.jahr === h.jahr && t.monat === h.monat && t.tagImMonat === h.tagImMonat) return uhrzeitBerlin(ms)
  const tag = datumBerlin(ms)
  return `${t.jahr === h.jahr ? tag.slice(0, 6) : tag}, ${uhrzeitBerlin(ms)}`
}

/** „läuft bis 23:00“, „Ende war 23:00“, „ab 14:00“ */
export function stelleZeit(s: { von: string; bis: string; status?: string; beendet_am?: string }, jetzt: number): string {
  if (s.status === 'beendet') return `beendet ${zeitText(s.beendet_am || s.bis, jetzt)}`.trim()
  const von = zeitMs(s.von), bis = zeitMs(s.bis)
  if (von !== null && von > jetzt) return `ab ${zeitText(s.von, jetzt)}`
  if (bis !== null && bis <= jetzt) return `Ende war ${zeitText(s.bis, jetzt)}`
  return `läuft bis ${zeitText(s.bis, jetzt)}`
}

/** Ende um einige Stunden weiter: ab dem bisherigen Ende, ist es vorbei, ab jetzt (wie endeAendern am Server). */
export function endePlus(bis: string, stunden: number, jetzt: number): string {
  return pbZeit(Math.max(zeitMs(bis) ?? jetzt, jetzt) + stunden * STUNDE)
}

// ── Start ────────────────────────────────────────────────────────────────────────────────────────

const RANG: Record<string, number> = { aktiv: 0, angefragt: 1 }

export interface StartAnsicht {
  /** Der Dienst im Aufmacher: zuerst der eigene, dann der mit wartender eigener Anfrage, sonst der neueste */
  haupt: DienstKurz | null
  weitere: DienstKurz[]
  /** Laufende Einsätze ohne offene Behandlungsstelle (Führung), oder schon eingetragen, bevor eröffnet ist */
  ohne: DienstKurz[]
}

export function startAnsicht(dienste: DienstKurz[]): StartAnsicht {
  const rang = (d: DienstKurz) => RANG[d.eintrag?.status ?? ''] ?? 2
  const mit = dienste.filter(d => d.stellen.length).map((d, i) => ({ d, i })).sort((a, b) => rang(a.d) - rang(b.d) || a.i - b.i).map(x => x.d)
  return { haupt: mit[0] ?? null, weitere: mit.slice(1), ohne: dienste.filter(d => !d.stellen.length) }
}

export function dienstTitel(e: { stichwort: string; nummer: string }): string {
  return einzeilig(e.stichwort) || 'Sanitätsdienst'
}

/** Kleine Zeile eines Dienstes: Stellen und Nummer */
export function dienstZeile(d: DienstKurz): string {
  const namen = d.stellen.map(s => s.name)
  const stellen = namen.length > 2 ? `${namen.slice(0, 2).join(', ')} und ${namen.length - 2} weitere` : namen.join(', ')
  return [stellen, d.einsatz.nummer && `Nr. ${d.einsatz.nummer}`].filter(Boolean).join(' · ')
}

// ── Der eigene Stand in der Dienstliste ──────────────────────────────────────────────────────────

export type EigenerStandArt = 'dienst' | 'spaeter' | 'angefragt' | 'abgelehnt' | 'ausgetragen' | 'entzogen' | 'nicht'
export interface EigenerStand {
  art: EigenerStandArt
  marke: string
  text: string
  /** „Zugang anfragen“ geht (die Führung trägt sich stattdessen selbst ein) */
  anfragen: boolean
}

export function eigenerStand(e: EigenerEintrag | null, jetzt: number): EigenerStand {
  if (!e) return { art: 'nicht', marke: 'Nicht eingetragen', text: 'Bestätigen kann die Anfrage Führung, Leitung oder die Leitung der Stelle.', anfragen: true }
  switch (e.status) {
    case 'aktiv': {
      const ab = zeitMs(e.wirksam_ab)
      if (ab !== null && ab > jetzt) return { art: 'spaeter', marke: `Ab ${zeitText(e.wirksam_ab, jetzt)}`, text: `Du bist ab ${zeitText(e.wirksam_ab, jetzt)} eingetragen.`, anfragen: false }
      return { art: 'dienst', marke: 'Im Dienst', text: e.rolle === 'leitung' ? 'Du bist als Leitung der Stelle eingetragen.' : 'Du bist als Helfer eingetragen.', anfragen: false }
    }
    case 'angefragt': return { art: 'angefragt', marke: 'Angefragt', text: 'Deine Anfrage wartet auf die Bestätigung.', anfragen: false }
    case 'abgelehnt': return { art: 'abgelehnt', marke: 'Abgelehnt', text: 'Deine Anfrage wurde abgelehnt.', anfragen: true }
    case 'ausgetragen': return { art: 'ausgetragen', marke: 'Ausgetragen', text: 'Du bist aus der Dienstliste ausgetragen.', anfragen: true }
    default: return { art: 'entzogen', marke: 'Entzogen', text: 'Dein Zugang wurde entzogen. Eintragen kann dich nur Führung oder Leitung.', anfragen: false }
  }
}

// ── Dienstliste ──────────────────────────────────────────────────────────────────────────────────

export interface DienstGruppen { anfragen: DienstEintrag[]; da: DienstEintrag[]; spaeter: DienstEintrag[]; vorbei: DienstEintrag[] }

export function dienstGruppen(liste: DienstEintrag[], jetzt: number): DienstGruppen {
  const name = (a: DienstEintrag, b: DienstEintrag) => a.name.localeCompare(b.name, 'de')
  const spaeter = (e: DienstEintrag) => (zeitMs(e.wirksam_ab) ?? 0) > jetzt
  const aktiv = liste.filter(e => e.status === 'aktiv')
  return {
    anfragen: liste.filter(e => e.status === 'angefragt').sort(name),
    da: aktiv.filter(e => !spaeter(e)).sort((a, b) => Number(b.rolle === 'leitung') - Number(a.rolle === 'leitung') || name(a, b)),
    spaeter: aktiv.filter(spaeter).sort((a, b) => (zeitMs(a.wirksam_ab) ?? 0) - (zeitMs(b.wirksam_ab) ?? 0) || name(a, b)),
    vorbei: liste.filter(e => e.status !== 'aktiv' && e.status !== 'angefragt').sort(name),
  }
}

export const rolleName = (r: unknown) => (r === 'leitung' ? 'Leitung der Stelle' : 'Helfer')
export const STATUS_NAME: Record<ListenStatus, string> = { angefragt: 'Angefragt', aktiv: 'Im Dienst', abgelehnt: 'Abgelehnt', ausgetragen: 'Ausgetragen', entzogen: 'Entzogen' }

const ALS_NAME: Record<string, string> = { admin: 'Leitung', fuehrung: 'Führung', leitung: 'Leitung der Stelle' }

/** „Bestätigt von Lena Berger (Leitung) um 14:03“ */
export function bestaetigtText(e: DienstEintrag, jetzt: number): string {
  if (!e.bestaetigt_von) return ''
  const als = ALS_NAME[e.bestaetigt_als || '']
  const am = zeitText(e.bestaetigt_am, jetzt)
  return `Eingetragen von ${e.bestaetigt_von}${als ? ` (${als})` : ''}${am ? `, ${am}` : ''}`
}

// ── Plätze ───────────────────────────────────────────────────────────────────────────────────────

const MEHRZAHL: Record<PlatzArt, [string, string]> = {
  liege: ['Liege', 'Liegen'], stuhl: ['Stuhl', 'Stühle'], beobachtung: ['Platz zur Beobachtung', 'Plätze zur Beobachtung'], sonstiges: ['sonstiger Platz', 'sonstige Plätze'],
}

/** „4 Liegen, 2 Stühle“; leer: „ohne Plätze“ */
export function plaetzeText(plaetze: Platz[]): string {
  const teile = PLATZ_ARTEN.map(a => {
    const n = plaetze.filter(p => p.art === a.id).length
    return n ? `${n} ${MEHRZAHL[a.id][n === 1 ? 0 : 1]}` : ''
  }).filter(Boolean)
  const zu = plaetze.filter(p => p.gesperrt).length
  return teile.join(', ') + (teile.length && zu ? `, davon ${zu} gesperrt` : '') || 'ohne Plätze'
}

/** Name, unter dem neue Plätze einer Art durchgezählt werden */
export function platzWort(art: PlatzArt): string {
  return art === 'sonstiges' ? 'Platz' : PLATZ_ARTEN.find(a => a.id === art)!.name
}

/**
 * Mehrere Plätze auf einmal: „Liege 1“ bis „Liege 4“ in „Zelt 1“. Gezählt wird über die ganze Stelle weiter, damit es
 * jeden Namen nur einmal gibt. Die Kennungen sind vorläufig; der Server vergibt eigene.
 */
export function plaetzeDazu(alle: Platz[], neu: { bereich: string; art: PlatzArt; anzahl: number }): Platz[] {
  const wort = platzWort(neu.art)
  const bereich = einzeilig(neu.bereich)
  const schon = alle.find(p => p.bereich.toLowerCase() === bereich.toLowerCase())
  let nr = 0
  for (const p of alle) {
    const m = /^(.*\S)\s+([0-9]{1,4})$/.exec(p.name)
    if (m && m[1].toLowerCase() === wort.toLowerCase()) nr = Math.max(nr, Number(m[2]))
  }
  let k = 0
  const kennung = () => { do k++; while (alle.some(p => p.id === `neu${k}`)); return `neu${k}` }
  const dazu = Array.from({ length: neu.anzahl }, (_, i): Platz => ({ id: kennung(), name: `${wort} ${nr + i + 1}`, bereich: schon ? schon.bereich : bereich, art: neu.art, gesperrt: false }))
  // Neue Plätze stehen bei ihrem Bereich, nicht am Ende
  const letzter = alle.map(p => p.bereich.toLowerCase()).lastIndexOf(bereich.toLowerCase())
  return letzter < 0 ? [...alle, ...dazu] : [...alle.slice(0, letzter + 1), ...dazu, ...alle.slice(letzter + 1)]
}

/** Vorschlag für den Bereich beim Anlegen: der zuletzt genutzte, sonst „Bereich 1“ */
export function bereichVorschlag(alle: Platz[]): string {
  return alle.length ? alle[alle.length - 1].bereich : 'Bereich 1'
}

export function bereicheVon(alle: Platz[]): { bereich: string; plaetze: Platz[] }[] {
  const aus: { bereich: string; plaetze: Platz[] }[] = []
  for (const p of alle) {
    const b = aus.find(x => x.bereich.toLowerCase() === p.bereich.toLowerCase())
    if (b) b.plaetze.push(p)
    else aus.push({ bereich: p.bereich, plaetze: [p] })
  }
  return aus
}

/** Höchstens so viele lassen sich noch anlegen */
export const nochPlaetze = (alle: Platz[]) => Math.max(0, GRENZEN.PLAETZE_MAX - alle.length)

/** Was der Server bekommt: ohne vorläufige Kennungen */
export function plaetzeFuerServer(alle: Platz[]): Record<string, unknown>[] {
  return alle.map(p => ({ ...(p.id.startsWith('neu') && p.id.length < 15 ? {} : { id: p.id }), name: einzeilig(p.name), bereich: einzeilig(p.bereich), art: p.art, gesperrt: p.gesperrt === true }))
}

export function plaetzeGleich(a: Platz[], b: Platz[]): boolean {
  return JSON.stringify(plaetzeFuerServer(a)) === JSON.stringify(plaetzeFuerServer(b))
}

// ── Zielzeiten und Intervalle ──────────────────────────────────────────────────────────────────────────────

/** Eingaben als Text, damit ein leeres Feld leer bleibt und nie als 0 gilt */
export type ZieleForm = Record<string, string>

export function zieleForm(w: SanWerte | null): ZieleForm {
  const aus: ZieleForm = { manv_text: txt(w?.manv_text) }
  for (const f of FELDER) {
    const n = w ? f.lesen(w as unknown as Record<string, unknown>) : null
    aus[f.pfad] = n === null || n === undefined ? '' : String(n)
  }
  return aus
}

export function zieleFuerServer(f: ZieleForm): Record<string, unknown> {
  const aus: Record<string, unknown> = { ziel: {}, takt: {}, manv_text: f.manv_text ?? '' }
  for (const x of FELDER) {
    const [a, b] = x.pfad.split('.')
    const wert = (f[x.pfad] ?? '').trim()
    if (b) (aus[a] as Record<string, unknown>)[b] = wert
    else aus[a] = wert
  }
  return aus
}

/** Felder, die der gespeicherte Stand anders hat als die Eingabe (nach „inzwischen geändert“) */
export function zieleAbweichung(f: ZieleForm, gespeichert: SanWerte | null): Record<string, string> {
  const g = zieleForm(gespeichert)
  const aus: Record<string, string> = {}
  for (const k of Object.keys(g)) if (einzeilig(g[k]) !== einzeilig(f[k])) aus[k] = einzeilig(g[k]) || 'leer'
  return aus
}

// ── Verlauf einer Stelle ─────────────────────────────────────────────────────────────────────────

export function verlaufText(v: VerlaufZeile, jetzt: number): string {
  const wer = einzeilig(v.text)
  switch (v.art) {
    case 'stelle_eroeffnet': return `Behandlungsstelle eröffnet, bis ${zeitText(v.nach, jetzt)}${wer ? `, ${wer}` : ''}`
    case 'stelle_ende': return `Ende geändert: ${zeitText(v.von, jetzt)} → ${zeitText(v.nach, jetzt)}`
    case 'stelle_beendet': return wer || 'Behandlungsstelle beendet'
    case 'plaetze': return v.von === v.nach ? 'Plätze geändert' : `Plätze geändert: ${v.von} → ${v.nach}`
    case 'dienst_angefragt': return `${wer}: Zugang angefragt`
    case 'dienst_eingetragen': return `${wer}: eingetragen (${v.nach || 'Helfer'})`
    case 'dienst_abgelehnt': return `${wer}: Anfrage abgelehnt`
    case 'dienst_rolle': return `${wer}: jetzt ${v.nach}`
    case 'dienst_ausgetragen': return `${wer}: ausgetragen`
    case 'dienst_entzogen': return `${wer}: Zugang entzogen`
    case 'viele_zugleich': return 'Hohes Patientenaufkommen: Schwelle erreicht'
    case 'viele_zugleich_ende': return 'Hohes Patientenaufkommen: Schwelle wieder unterschritten'
    case 'bildschirm_code': return 'Bildschirm: Code erzeugt'
    case 'bildschirm_gekoppelt': return 'Bildschirm gekoppelt'
    case 'bildschirm_getrennt': return 'Bildschirm getrennt'
    default: return wer || 'Eintrag'
  }
}
