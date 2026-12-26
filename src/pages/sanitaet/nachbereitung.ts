// Nachbereitung eines Dienstes (Plan 7.8; Owner, 26.12.2026): Texte und Zeilen der Seiten „Auswertung“ und „Nachbereitung“,
// die Tabelle eines Jahres. Rein, ohne Netz und React; gezählt wird in src/lib/sanitaet/auswertung.ts, meist am Server.
// Prüffälle: src/lib/__tests__/sanitaetNachbereitung.test.ts.

import { berlinTeile, datumBerlin, MINUTE, STUNDE, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import {
  AUSWERTUNG_AB, ausgangName, dauerMs, mehrereTage, ZEITEN_AB, type AuswertungSatz, type AuswertungZahlen, type DienstSumme, type StufeZahl,
} from '../../lib/sanitaet/auswertung'
import type { Dienstzeit } from '../../lib/sanitaet/dienstzeiten'
import { STUFEN } from '../../lib/sanitaet/stufen'
import { VERBLEIB } from '../../lib/sanitaet/verbleib'
import { tagTeile } from '../einsaetze/start'
import { zeitText } from './einrichten'

// ── Was der Server schickt ───────────────────────────────────────────────────────────────────────

export interface AuswertungAntwort { stellen: AuswertungSatz[]; offen: number; jetzt: string }
export interface JahrAntwort { jahr: number; erstes: number; letztes: number; stellen: AuswertungSatz[]; jetzt: string }
export interface OffenesProtokollKurz { fall_id: string; nummer: number; zustaendig: string; bis: string }
export interface Nachbereitung {
  /** Alle Stellen beendet */
  fertig: boolean
  stellen: { id: string; name: string; status: string; von: string; bis: string; patienten: number }[]
  protokolle: { gesamt: number; fertig: number; offen: OffenesProtokollKurz[] }
  /** Leitung und ärztliche Leitung öffnen jedes Protokoll */
  darf_protokolle: boolean
  /** null: Einsatzzeiten sieht nur, wer Einsätze verwaltet */
  zeiten: { offen: number; fehlt: number; liste: Dienstzeit[] } | null
  jetzt: string
}
export interface NachDienst { einsatz: { id: string; nummer: string; stichwort: string; beginn: string }; patienten: number; protokolle_offen: number; zeiten_offen: number }
export interface MeineZeit { einsatz_id: string; nummer: string; stichwort: string; beginn: string; von: string; bis: string }

// ── Kleine Texte ─────────────────────────────────────────────────────────────────────────────────

export const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`
export const patientenText = (n: number) => (n ? anzahl(n, 'Patient', 'Patienten') : 'Kein Patient')

/** „Sa 12.09., 17:30 bis 23:30“, über Mitternacht mit dem zweiten Tag */
export function zeitraum(von: unknown, bis: unknown): string {
  const a = tagTeile(zeitMs(von)), b = tagTeile(zeitMs(bis))
  if (!a || !b) return ''
  return `${a.kurz}, ${a.zeit} bis ${spaetTag(a.ms, b.ms) ? `${b.kurz}, ` : ''}${b.zeit}`
}
/** „17:30 bis 23:30“; endet es erst am nächsten Tag nach dem Morgen, steht der Tag dabei */
export function uhrBis(von: unknown, bis: unknown): string {
  const a = tagTeile(zeitMs(von)), b = tagTeile(zeitMs(bis))
  if (!a || !b) return ''
  return `${a.zeit} bis ${spaetTag(a.ms, b.ms) ? `${b.kurz}, ` : ''}${b.zeit}`
}
/** Anderer Tag und nicht einfach „bis 01:30“ in derselben Nacht */
const spaetTag = (a: number, b: number) => berlinTeile(a).tag !== berlinTeile(b).tag && b - a > 12 * STUNDE

/** „6 Stunden“, „4 ½ Stunden“, „45 Minuten“; auf eine halbe Stunde */
export function stundenText(ms: number): string {
  if (ms < STUNDE) return anzahl(Math.round(ms / MINUTE), 'Minute', 'Minuten')
  const halbe = Math.round(ms / (STUNDE / 2)), ganz = Math.floor(halbe / 2)
  return halbe % 2 ? `${ganz} ½ Stunden` : anzahl(ganz, 'Stunde', 'Stunden')
}

// ── Was nach dem Dienst offen ist ────────────────────────────────────────────────────────────────

/** Überschrift und Satz der Karte „Nachbereitung“ */
export function nachText(n: Nachbereitung): { titel: string; zeile: string; offen: number } {
  const p = n.protokolle.offen.length, z = n.zeiten?.offen ?? 0
  const teile = [p ? `${anzahl(p, 'Protokoll', 'Protokolle')} vervollständigen` : '', z ? `${anzahl(z, 'Einsatzzeit', 'Einsatzzeiten')} prüfen` : ''].filter(Boolean)
  if (teile.length) {
    return { titel: anzahl(teile.length, 'Aufgabe offen', 'Aufgaben offen'), zeile: `${teile.join(', ')}.`, offen: teile.length }
  }
  const fehlt = n.zeiten?.fehlt ?? 0
  return {
    titel: 'Keine offenen Aufgaben', offen: 0,
    zeile: [n.protokolle.gesamt ? 'Alle Protokolle sind abgeschlossen.' : 'Es wurden keine Patienten aufgenommen.', n.zeiten && (fehlt ? `${fehltText(fehlt)}.` : 'Alle Einsatzzeiten sind geprüft.')].filter(Boolean).join(' '),
  }
}

export const protokollWer = (o: OffenesProtokollKurz) => `Nr. ${o.nummer}, ${o.zustaendig || 'keine zuständige Person'}`
export const protokollBis = (o: OffenesProtokollKurz, jetzt: number) => (o.bis ? `noch bis ${zeitText(o.bis, jetzt)}` : '')
export function protokolleTitel(p: Nachbereitung['protokolle']): string {
  return p.offen.length ? `${p.fertig} von ${p.gesamt} Protokollen abgeschlossen` : p.gesamt === 1 ? 'Protokoll abgeschlossen' : `Alle ${p.gesamt} Protokolle abgeschlossen`
}
export function fehltText(n: number): string {
  return n ? `Einsatzzeit von ${n === 1 ? 'einer Person' : `${n} Personen`} ausstehend` : 'Alle Einsatzzeiten eingetragen'
}
/** Zeile eines Dienstes auf der Startseite */
export function dienstOffen(d: NachDienst): string {
  return [
    d.protokolle_offen ? anzahl(d.protokolle_offen, 'Protokoll offen', 'Protokolle offen') : '',
    d.zeiten_offen ? anzahl(d.zeiten_offen, 'Einsatzzeit zu prüfen', 'Einsatzzeiten zu prüfen') : '',
  ].filter(Boolean).join(', ')
}

// ── Auswertung ───────────────────────────────────────────────────────────────────────────────────

export interface SaeulenBild {
  /** „Patienten je Stunde“ */
  titel: string
  /** uhr leer: ohne Beschriftung (zu eng); tag: beim ersten Balken eines Tages */
  l: { uhr: string; tag: string; n: number; hoehe: number }[]
  /** Ganzer Satz für Screenreader */
  label: string
}
/** Balken im Bild höchstens so hoch (px) */
export const SAEULE_HOCH = 105

export function saeulenBild(z: AuswertungZahlen): SaeulenBild {
  const max = Math.max(1, ...z.saeulen.map(s => s.n)), tage = mehrereTage(z), ganzerTag = z.schritt === 24
  // Bis 7 Balken steht „17 Uhr“ darunter (auf schmalen Telefonen lässt die Seite „Uhr“ weg), darüber nur die Zahl, ab 9 jede zweite
  const jede = z.saeulen.length > 8 ? 2 : 1
  const kurz = (tag: string) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.`
  const uhr = (h: number) => (h < 10 ? '0' : '') + h
  const titel = ganzerTag ? 'Patienten je Tag' : z.schritt === 1 ? 'Patienten je Stunde' : `Patienten je ${z.schritt} Stunden`
  return {
    titel,
    l: z.saeulen.map((s, i) => ({
      uhr: i % jede ? '' : ganzerTag ? kurz(s.tag) : z.saeulen.length <= 7 ? `${uhr(s.h)} Uhr` : uhr(s.h),
      tag: tage && !ganzerTag && (i === 0 || z.saeulen[i - 1].tag !== s.tag) ? kurz(s.tag) : '',
      n: s.n, hoehe: s.n ? Math.max(4, Math.round(s.n / max * SAEULE_HOCH)) : 0,
    })),
    label: `${titel}: ${z.saeulen.map((s, i) => `${tage && (i === 0 || z.saeulen[i - 1].tag !== s.tag) ? `${kurz(s.tag)} ` : ''}${ganzerTag ? '' : `${uhr(s.h)} Uhr `}${s.n}`).join(', ')}`,
  }
}

/** Wartezeit unter einer Stufe, je Angabe eine Zeile */
export function wartezeitText(s: StufeZahl): string {
  if (!s.stufe) return ''
  if (!s.gemessen) return 'Behandlungsbeginn nicht dokumentiert'
  if (s.schnitt === null) return `Wartezeit wird ab ${ZEITEN_AB} Patienten ausgewiesen`
  const ohne = s.n - s.gemessen
  return [
    `Mittlere Wartezeit ${s.schnitt ? `${s.schnitt} min` : 'unter 1 min'}`,
    s.ziel !== null && s.im_ziel !== null ? `Zielzeit (${s.ziel ? `${s.ziel} min` : 'sofort'}) bei ${s.im_ziel} von ${s.gemessen} eingehalten` : '',
    ohne ? `Behandlungsbeginn bei ${ohne} nicht dokumentiert` : '',
  ].filter(Boolean).join('\n')
}

/** Was unter „Weitere Kennzahlen“ steht */
export function ausserdem(z: AuswertungZahlen): { art: 'draussen' | 'voll' | 'alter'; titel: string; unter?: string }[] {
  const aus: { art: 'draussen' | 'voll' | 'alter'; titel: string; unter?: string }[] = []
  if (z.draussen) {
    aus.push(z.draussen_min === null
      ? { art: 'draussen', titel: anzahl(z.draussen, 'Außeneinsatz', 'Außeneinsätze'), unter: `Eintreffzeit wird ab ${ZEITEN_AB} Außeneinsätzen ausgewiesen` }
      : { art: 'draussen', titel: `Eintreffzeit im Mittel ${z.draussen_min ? `${z.draussen_min} min` : 'unter 1 min'}`, unter: `vom Ausrücken bis zum Patienten, ${anzahl(z.draussen, 'Außeneinsatz', 'Außeneinsätze')}` })
  }
  if (z.voll) {
    const am = zeitMs(z.voll.am)
    aus.push({ art: 'voll', titel: am === null ? 'Höchste Belegung' : `Höchste Belegung um ${uhrzeitBerlin(am)}`, unter: `${patientenText(z.voll.n)} gleichzeitig, einschließlich Wartebereich${am !== null && mehrereTage(z) ? `, ${tagTeile(am)!.kurz}` : ''}` })
  }
  // Fehlt ein Alter, steht nie da, dass alle volljährig waren
  if (z.unter18) aus.push({ art: 'alter', titel: anzahl(z.unter18, 'minderjähriger Patient', 'minderjährige Patienten'), unter: z.ohne_alter ? `Alter bei ${z.ohne_alter} nicht dokumentiert` : undefined })
  else if (z.ohne_alter) aus.push({ art: 'alter', titel: z.ohne_alter >= z.patienten ? 'Alter nicht dokumentiert' : `Alter bei ${z.ohne_alter} nicht dokumentiert`, unter: z.ohne_alter >= z.patienten ? undefined : 'alle übrigen Patienten volljährig' })
  return aus
}

// ── Ein Jahr ─────────────────────────────────────────────────────────────────────────────────────

/** Zeilen unter einem Dienst: Patienten, darunter Personen und Dauer */
export function dienstUnter(d: DienstSumme): [string, string] {
  return [
    [patientenText(d.patienten), d.uebergeben ? `${d.uebergeben} an den Rettungsdienst übergeben` : ''].filter(Boolean).join(', '),
    [d.stellen.length > 1 ? `${d.stellen.length} Stellen` : '', d.personen ? anzahl(d.personen, 'Einsatzkraft', 'Einsatzkräfte') : '', stundenText(dauerMs(d.von, d.bis))].filter(Boolean).join(', '),
  ]
}

/** Tabelle: je Behandlungsstelle eine Zeile. Leer heißt: gibt Responda nicht an (zu wenige Patienten oder nicht gemessen). */
export function jahrTabelle(l: DienstSumme[]): string[][] {
  const wege = VERBLEIB.map(v => v.id).filter(id => l.some(d => d.stellen.some(s => s.zahlen.verbleib.some(v => v.id === id))))
  const kopf = ['Datum', 'Einsatznummer', 'Dienst', 'Behandlungsstelle', 'Beginn', 'Ende', 'Einsatzkräfte', 'Patienten', 'Davon Außeneinsätze', 'Minderjährig', 'Alter nicht dokumentiert',
    ...STUFEN.map(s => `${s.wort} (${s.farbname})`), 'Ohne Ersteinschätzung', ...STUFEN.map(s => `Mittlere Wartezeit ${s.farbname} (min)`), ...wege.map(ausgangName), 'Sonstiger Verbleib']
  const zeilen = [...l].reverse().flatMap(d => d.stellen.map(s => {
    const z = s.zahlen, a = zeitMs(s.von), b = zeitMs(s.bis)
    const zahl = (n: number | null | undefined) => (z.nur_gesamt || n === null || n === undefined ? '' : String(n))
    const stufe = (id: string) => z.stufen.find(x => x.stufe === id)
    const ausgang = (id: string) => z.verbleib.find(v => v.id === id)?.n ?? 0
    return [
      a === null ? '' : datumBerlin(a), d.nummer, d.titel || 'Sanitätsdienst', s.stelle_name, a === null ? '' : uhrzeitBerlin(a), b === null ? '' : uhrzeitBerlin(b), String(d.personen),
      String(z.patienten), zahl(z.draussen), zahl(z.unter18), zahl(z.ohne_alter), ...STUFEN.map(x => zahl(stufe(x.id)?.n ?? 0)), zahl(stufe('')?.n ?? 0), ...STUFEN.map(x => zahl(stufe(x.id)?.schnitt)),
      ...wege.map(id => zahl(ausgang(id))), zahl(ausgang('anderes')),
    ]
  }))
  return [kopf, ...zeilen]
}

export const NUR_GESAMT = `Unter ${AUSWERTUNG_AB} Patienten wird nur die Gesamtzahl ausgewiesen, um Rückschlüsse auf einzelne Personen auszuschließen.`

// ── Einsatzzeiten (App „Einsätze“) ───────────────────────────────────────────────────────────────

/** Eigene Zeiten aus der Dienstliste, zu denen es noch keinen Eintrag gibt (ein abgelehnter ist einer). */
export function offeneZeiten(zeiten: MeineZeit[], eigene: { einsatz_id?: string }[]): MeineZeit[] {
  return zeiten.filter(z => !eigene.some(e => e.einsatz_id === z.einsatz_id))
}
