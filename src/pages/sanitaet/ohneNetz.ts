// Arbeiten ohne Netz (Paket P8), der rechnende Teil: was auf dem Gerät wartet, wie die Tafel damit aussieht und was beim
// Übertragen daraus wird. Rein, ohne Netz, Uhr und Speicher; der Übertrager (geraet.ts) benutzt es.
//
// - Ohne Netz gehen nur Schritte, die niemandem etwas wegnehmen: aufnehmen, einschätzen, nachsehen, notieren, beenden und
//   Angaben. Platz, Stand, Übergabe und Abschluss brauchen Netz: Zwei Geräte würden sonst denselben Platz vergeben.
// - Notfall draußen: Beginnen, alle vier Zeiten, Ort und Trupp gehen ohne Netz, denn draußen ist es oft am schlechtesten.
//   Freihalten, der Platz bei der Ankunft und eine andere Behandlungsstelle brauchen Netz.
// - Gerechnet wird mit demselben Rechenkern wie am Server (src/lib/sanitaet), auf einem Stand ohne Namen.
// - Beenden und Angaben tragen die Fassung des Falls. Hat ihn inzwischen jemand anderes geändert, entscheidet ein Mensch.
// - Nach 24 Stunden ist ein Eintrag zu alt für den Server: Der Inhalt fällt weg, dass etwas fehlt, bleibt stehen.
// Prüffälle: src/lib/__tests__/sanitaetGeraet.test.ts.

import { hat, txt } from '../../lib/einsatzdoku/text'
import { pbZeit, STUNDE, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import { fallAnsicht, type FallAnsicht, type FallRoh } from '../../lib/sanitaet/ansicht'
import { alterText, standName, tafel } from '../../lib/sanitaet/anzeige'
import { angekommen, beginnen, ortTruppAendern, zeitBerichtigen, zeitMelden } from '../../lib/sanitaet/draussen'
import { angabenAendern, aufnehmen, beenden, einschaetzen, nachgesehen, notieren } from '../../lib/sanitaet/fall'
import { endeHinweis } from '../../lib/sanitaet/stelle'
import { stufeText } from '../../lib/sanitaet/stufen'
import { GRENZEN, type ListenEintrag, type SanFall, type SanStelle, type SanWerte, type VerlaufEintrag, type Wer } from '../../lib/sanitaet/typen'
import { verbleibInfo } from '../../lib/sanitaet/verbleib'
import { WEG } from '../../lib/sanitaet/weg'
import { stelleOffen } from '../../lib/sanitaet/zugang'
import { zeitText } from './einrichten'
import { nummerText, type FallAntwort, type FallVerlaufZeile, type TafelAntwort } from './patient'

/** So lange nimmt der Server etwas an, das ohne Netz erfasst wurde */
export const FRIST_MS = GRENZEN.NACHTRAG_H * STUNDE
/** So lange zeigt das Gerät einen gespeicherten Stand der Tafel */
export const STAND_FRIST_MS = 6 * STUNDE

/** Ein Notfall draußen beginnt als „aufnehmen“ mit body.draussen: derselbe Weg am Server, dieselbe Nummer danach. */
export type Art = 'aufnehmen' | 'einschaetzen' | 'nachgesehen' | 'notiz' | 'beenden' | 'angaben' | 'weg' | 'angekommen' | 'zeit-berichtigen' | 'ort-trupp'
/** Schritte am Patienten, die ohne Netz gehen (Aufnehmen hat seinen eigenen Weg) */
export const OHNE_NETZ: readonly string[] = ['einschaetzen', 'nachgesehen', 'notiz', 'beenden', 'angaben', 'weg', 'angekommen', 'zeit-berichtigen', 'ort-trupp']
/** Diese tragen die Fassung des Falls */
const MIT_FASSUNG: readonly string[] = ['beenden', 'angaben', 'zeit-berichtigen', 'ort-trupp']

/**
 * wartet: geht mit dem nächsten Netz raus. braucht: jemand anderes hat den Fall geändert, ein Mensch entscheidet.
 * abgelehnt: der Server nimmt es nicht, der Inhalt bleibt zum Abschreiben stehen. abgelaufen: nach 24 Stunden, ohne
 * Inhalt. nummer: übertragen, die Nummer muss noch aufs Bändchen.
 */
export type Lage = 'wartet' | 'braucht' | 'abgelehnt' | 'abgelaufen' | 'nummer'

export interface Eintrag {
  /** Aufnahme: Kennung des Falls. Sonst: Kennung des Schritts, damit eine Wiederholung am Server nur einmal zählt */
  id: string
  art: Art
  lage: Lage
  fall_id: string
  stelle_id: string
  stelle: string
  einsatz_id: string
  /** Wann es war, in Server-Zeit */
  am: string
  body: Record<string, unknown>
  /** 0: noch keine */
  nummer: number
  /** Initialen und Alter, nie ein Name */
  wem: string
  /** Fassung des Falls, auf der dieser Schritt aufbaut */
  version: number
  /** Womit schon einmal gesendet wurde, ohne dass eine Antwort kam */
  gesendet?: string
  /** Angaben, Zeiten, Ort und Trupp: die Werte davor, um zu erkennen, ob jemand anderes dieselben Felder geändert hat */
  davor?: Record<string, unknown>
  /** Satz zur Lage */
  text?: string
  /** braucht: der Stand am Server */
  jetzt?: { version: number; text: string }
}

export type Kontext = { stelle_id: string; stelle: string; einsatz_id: string; nummer: number; wem: string; version: number }

export const wartend = (l: Eintrag[]) => l.filter(e => e.lage === 'wartet')
/** Wo ein Mensch etwas tun muss */
export const offen = (l: Eintrag[]) => l.filter(e => e.lage === 'braucht' || e.lage === 'abgelehnt' || e.lage === 'abgelaufen')
export const zumFall = (l: Eintrag[], fallId: string) => l.filter(e => e.fall_id === fallId && e.lage !== 'nummer')
/** Der Server kennt diesen Patienten noch nicht */
export const nochNichtDa = (l: Eintrag[], fallId: string) => l.some(e => e.fall_id === fallId && e.art === 'aufnehmen' && e.lage !== 'nummer')

/** Seine Aufnahme liegt fest (abgelehnt oder abgelaufen): Ohne sie kennt der Server den Patienten nicht. */
export const wartetAufAufnahme = (l: Eintrag[], e: Eintrag) => e.art !== 'aufnehmen' && l.some(x => x.fall_id === e.fall_id && x.art === 'aufnehmen' && (x.lage === 'abgelehnt' || x.lage === 'abgelaufen' || x.lage === 'braucht'))

export function eintragNeu(art: Art, id: string, fallId: string, k: Kontext, body: Record<string, unknown>, jetzt: number, davor?: Record<string, unknown>): Eintrag {
  const am = zeitMs(body.am) ?? jetzt
  const ohne = { ...body }
  for (const x of ['am', 'version', 'vorgang', 'id']) delete ohne[x]
  return {
    id, art, lage: 'wartet', fall_id: fallId, stelle_id: k.stelle_id, stelle: k.stelle, einsatz_id: k.einsatz_id, am: pbZeit(Math.min(am, jetzt)), body: ohne,
    nummer: k.nummer, wem: k.wem, version: k.version, ...(davor ? { davor } : {}),
  }
}

// ── Weiterrechnen auf dem Gerät ──────────────────────────────────────────────────────────────

type Roh = SanFall & { hat_name?: boolean }
const alsFall = (f: FallRoh): Roh => ({ ...f, organization_id: '', einsatz_id: '' } as unknown as Roh)

/** Einen Fall aus einer Antwort des Servers so verkleinern, wie ihn das Gerät behält */
export function rohAus(f: FallAnsicht): FallRoh {
  return {
    id: f.id, stelle_id: f.stelle_id, nummer: f.nummer, version: f.version, kennzeichen: f.kennzeichen, initialen: f.unbekannt ? '' : f.kurz, unbekannt: f.unbekannt,
    alter_wert: f.alter_wert, alter_einheit: f.alter_einheit, alter_geschaetzt: f.alter_geschaetzt, beschwerde: f.beschwerde, stufe: f.stufe, stand: f.stand, platz_id: f.platz_id,
    erfasst_am: f.erfasst_am, ankunft_angegeben: f.ankunft_angegeben, eingeschaetzt_am: f.eingeschaetzt_am, letzte_sichtung_am: f.letzte_sichtung_am, behandlung_ab: f.behandlung_ab,
    zustaendig_name: f.zustaendig, beendet_am: f.beendet_am, verbleib: f.verbleib, verbleib_an: f.verbleib_an, hat_name: f.hat_name,
    los_am: f.los_am, patient_am: f.patient_am, unterwegs_am: f.unterwegs_am, angekommen_am: f.angekommen_am, ort: f.ort, ort_genau: f.ort_genau, halt_platz_id: f.halt_platz_id, trupp: f.trupp,
  }
}

/** Neuerer Stand eines Falls in die Liste des Geräts; storniert oder abgeschlossen fällt heraus */
export function rohEinsetzen(l: FallRoh[], f: FallAnsicht): FallRoh[] {
  const da = l.find(x => x.id === f.id)
  if (da && (da.version ?? 0) > f.version) return l
  const rest = l.filter(x => x.id !== f.id)
  return f.stand === 'storniert' || f.ueberfuehrt_am ? rest : [...rest, rohAus(f)]
}

type StelleFuer = Pick<SanStelle, 'id' | 'plaetze'> & { dienst: ListenEintrag[] }
/** Wer im Dienst steht, hat der Server schon geprüft; hier gelten alle */
const dienstVon = (d: TafelAntwort): ListenEintrag[] => (d.vor_ort?.dienst ?? []).map(p => ({
  id: p.id, organization_id: '', einsatz_id: d.einsatz.id, user_id: p.id, name: p.name, rolle: 'helfer', status: 'aktiv', bestaetigt_von: 'server', bestaetigt_als: 'fuehrung',
}))
export const stelleFuer = (d: TafelAntwort) => ({ ...d.stelle, organization_id: '', einsatz_id: d.einsatz.id, dienst: dienstVon(d) }) as unknown as SanStelle & StelleFuer

/** Ein wartender Eintrag am Fall, mit derselben Rechnung wie am Server. null: ändert nichts mehr. */
function schrittFragen(e: Eintrag, f: Roh, dienst: ListenEintrag[], wer: Wer, jetzt: number) {
  const b = { ...e.body, am: e.am }
  if (e.art === 'weg') return zeitMelden(f, b, wer, jetzt)
  if (e.art === 'angekommen') return angekommen(f, { ...b, platz_id: '' }, [], [], wer, jetzt)
  if (e.art === 'zeit-berichtigen') return zeitBerichtigen(f, b, wer, jetzt)
  if (e.art === 'ort-trupp') return ortTruppAendern(f, b, dienst, wer, jetzt)
  return e.art === 'einschaetzen' ? einschaetzen(f, b, wer, jetzt) : e.art === 'nachgesehen' ? nachgesehen(f, b, wer, jetzt)
    : e.art === 'notiz' ? notieren(f, b, wer, jetzt) : e.art === 'beenden' ? beenden(f, b, wer, jetzt) : e.art === 'angaben' ? angabenAendern(f, b, wer, jetzt) : null
}
function schrittRechnen(e: Eintrag, f: Roh, dienst: ListenEintrag[], wer: Wer, jetzt: number): { fall: Partial<SanFall>; verlauf: VerlaufEintrag } | null {
  const r = schrittFragen(e, f, dienst, wer, jetzt)
  return r && r.ok === true ? r.setzen : null
}
const aufnahmeFragen = (e: Eintrag, body: Record<string, unknown>, stelle: StelleFuer, faelle: Roh[], wer: Wer, jetzt: number) =>
  txt(body.draussen) !== ''
    ? beginnen({ body: { ...body, am: e.am }, stelle: { id: stelle.id, organization_id: '', einsatz_id: '' }, dienst: stelle.dienst, faelle, wer, jetzt })
    : aufnehmen({ body: { ...body, am: e.am }, stelle: { id: stelle.id, organization_id: '', einsatz_id: '', plaetze: stelle.plaetze }, faelle, wer, jetzt })

function aufnahmeRechnen(e: Eintrag, stelle: StelleFuer, faelle: Roh[], wer: Wer, jetzt: number): { fall: Roh; verlauf: VerlaufEintrag } | null {
  let r = aufnahmeFragen(e, e.body, stelle, faelle, wer, jetzt)
  if (r.ok === false && r.grund.startsWith('platz')) r = aufnahmeFragen(e, { ...e.body, platz_id: '' }, stelle, faelle, wer, jetzt)
  if (r.ok === false) return null
  const hatName = txt(e.body.name).trim() !== '' || txt(e.body.vorname).trim() !== ''
  return { fall: { ...r.setzen.fall, id: e.fall_id, nummer: 0, version: 1, erfasst_am: e.am, hat_name: hatName } as Roh, verlauf: r.setzen.verlauf }
}

/** Nimmt der Server das so an? Geprüft mit dem, was das Gerät weiß; null: ja, soweit es sich sagen lässt. */
export function eintragPruefen(e: Eintrag, d: TafelAntwort, davor: Eintrag[], wer: Wer, jetzt: number): { ok: false; grund: string; text: string } | null {
  if (!d.geraet) return null
  const st = stelleFuer(d), faelle = anwenden(st, d.geraet.faelle, davor, wer, jetzt), f = faelle.find(x => x.id === e.fall_id)
  const r = e.art === 'aufnehmen' ? aufnahmeFragen(e, e.body, st, faelle, wer, jetzt) : f ? schrittFragen(e, f, st.dienst, wer, jetzt) : null
  return r && r.ok === false ? { ok: false, grund: r.grund, text: r.fehler } : null
}

/** Die Fälle des Geräts mit allem, was noch wartet. Reihenfolge: so, wie es passiert ist. */
export function anwenden(stelle: StelleFuer, faelle: FallRoh[], liste: Eintrag[], wer: Wer, jetzt: number): Roh[] {
  let aus = faelle.map(alsFall)
  for (const e of wartend(liste)) {
    if (e.stelle_id !== stelle.id) continue
    if (e.art === 'aufnehmen') {
      if (aus.some(f => f.id === e.fall_id)) continue
      const r = aufnahmeRechnen(e, stelle, aus, wer, jetzt)
      if (r) aus = [...aus, r.fall]
      continue
    }
    aus = aus.map(f => { if (f.id !== e.fall_id) return f; const r = schrittRechnen(e, f, stelle.dienst, wer, jetzt); return r ? { ...f, ...r.fall, hat_name: f.hat_name || !!(r.fall.name || r.fall.vorname) } : f })
  }
  return aus
}

/** Die Tafel aus dem Stand des Geräts, mit den eigenen wartenden Eingaben und der Uhr von jetzt */
export function tafelWeiter(d: TafelAntwort, liste: Eintrag[], wer: Wer, jetzt: number): TafelAntwort {
  if (!d.geraet) return d
  const st = stelleFuer(d)
  const faelle = anwenden(st, d.geraet.faelle, liste, wer, jetzt)
  return { ...d, tafel: tafel(st, faelle, d.geraet.werte, jetzt), stelle: { ...d.stelle, offen: stelleOffen(st, faelle, jetzt), hinweis: endeHinweis(st, faelle, jetzt) } }
}

const ohneFasel = (v: VerlaufEintrag, id: string): FallVerlaufZeile => ({ id, art: v.art, am: v.am, wer: v.person_name, von: v.von, nach: v.nach, text: v.text })

/**
 * Ein Patient aus dem Stand des Geräts. bekannt: die letzte volle Antwort, wenn es sie in dieser Sitzung gab (sonst fehlt der
 * Verlauf). null: Das Gerät weiß nichts von ihm.
 */
export function fallWeiter(fallId: string, d: TafelAntwort | null, bekannt: FallAntwort | null, liste: Eintrag[], wer: Wer, jetzt: number): FallAntwort | null {
  if (!d?.geraet) return null
  const st = stelleFuer(d)
  const faelle = anwenden(st, d.geraet.faelle, liste, wer, jetzt)
  const f = faelle.find(x => x.id === fallId)
  if (!f) return null
  const eigene: FallVerlaufZeile[] = []
  // Noch einmal der Reihe nach, damit jede Zeile zeigt, was sie geändert hat
  let lauf = d.geraet.faelle.map(alsFall).find(x => x.id === fallId) ?? null
  for (const e of wartend(liste)) {
    if (e.fall_id !== fallId) continue
    const r = e.art === 'aufnehmen' ? (lauf ? null : aufnahmeRechnen(e, st, d.geraet.faelle.map(alsFall), wer, jetzt)) : lauf ? schrittRechnen(e, lauf, st.dienst, wer, jetzt) : null
    if (!r) continue
    lauf = { ...(lauf ?? {}), ...r.fall } as Roh
    eigene.push(ohneFasel(r.verlauf, e.id))
  }
  const da = f.stand !== 'beendet' && f.stand !== 'storniert'
  return {
    fall: { ...fallAnsicht(f, st.plaetze, faelle, d.geraet.werte as SanWerte, jetzt), hat_name: !!f.hat_name },
    verlauf: [...(bekannt?.verlauf ?? []), ...eigene],
    doku: bekannt?.doku ?? { version: 0, leer: false, bearbeitet_von: '', bearbeitet_am: '' },
    darf: { arbeiten: da && d.zugang.arbeiten, dokumentieren: d.zugang.arbeiten || !!bekannt?.darf.dokumentieren, abschliessen: false, uebernehmen: false, stornieren: false },
    stelle: { id: st.id, name: d.stelle.name, plaetze: st.plaetze }, einsatz: { id: d.einsatz.id, nummer: d.einsatz.nummer }, jetzt: pbZeit(jetzt),
    vor_ort: d.vor_ort ?? null, andere_stellen: [],
  }
}

// ── Übertragen ──────────────────────────────────────────────────────────────────────────

/** Was der Server bekommt. serverJetzt: Eine vorgehende Uhr am Gerät darf nichts in die Zukunft legen. */
export function sendung(e: Eintrag, serverJetzt: number): { pfad: string; body: Record<string, unknown> } {
  const am = pbZeit(Math.min(zeitMs(e.am) ?? serverJetzt, serverJetzt))
  const f = encodeURIComponent(e.fall_id)
  if (e.art === 'aufnehmen') return { pfad: `stellen/${encodeURIComponent(e.stelle_id)}/faelle`, body: { ...e.body, id: e.fall_id, am } }
  return { pfad: `faelle/${f}/${e.art}`, body: { ...e.body, am, vorgang: e.id, ...(MIT_FASSUNG.includes(e.art) ? { version: e.version } : {}) } }
}

export function zuAlt(e: Eintrag, serverJetzt: number): boolean {
  const am = zeitMs(e.am)
  return am === null || serverJetzt - am > FRIST_MS
}

/** Nach 24 Stunden: ohne jeden Inhalt, nur dass etwas fehlt */
export function stummel(e: Eintrag): Eintrag {
  return {
    id: e.id, art: e.art, lage: 'abgelaufen', fall_id: e.fall_id, stelle_id: e.stelle_id, stelle: e.stelle, einsatz_id: e.einsatz_id, am: e.am, body: {}, nummer: e.nummer, wem: '', version: 0,
    text: 'Nicht übertragen, nach 24 Stunden vom Gerät gelöscht.',
  }
}

/**
 * Ein eigener Schritt kam an. Die übrigen eigenen Einträge an diesem Fall bauen darauf auf, aber nur, wenn dazwischen niemand
 * anderes etwas geändert hat. War die Antwort beim ersten Mal verloren (bereits), sagt der Server die Fassung davor nicht
 * mehr: Dann zählt genau der Sprung, den der eigene Schritt gemacht hätte.
 */
/** Notiz und Nachgesehen lassen die Fassung am Server stehen (SCHRITTE in pb_hooks/sanitaet-server.js, „neu“) */
const OHNE_FASSUNG: Art[] = ['notiz', 'nachgesehen']

export function fassungNachziehen(l: Eintrag[], e: Eintrag, r: { version: number; vorher?: number; bereits?: boolean }): Eintrag[] {
  return l.map(x => {
    if (x.id === e.id || x.fall_id !== e.fall_id || x.lage !== 'wartet') return x
    const davor = r.bereits || r.vorher === undefined ? r.version - (OHNE_FASSUNG.includes(e.art) ? 0 : 1) : r.vorher
    return e.art === 'aufnehmen' ? (r.version === 1 || !r.bereits ? { ...x, version: r.version } : x) : x.version === davor ? { ...x, version: r.version } : x
  })
}

const w = (x: unknown): string => (x === undefined || x === null || x === false ? '' : String(x).trim())
const initialenVon = (f: FallAnsicht) => (f.unbekannt || f.hat_name ? '' : f.kurz)
/** Wie ein Feld am Server steht (der Name kommt nie mit, nur ob es einen gibt; der Trupp als Kennungen) */
const feldAm = (f: FallAnsicht, k: string): unknown => (k === 'initialen' ? initialenVon(f) : k === 'trupp' ? f.trupp.map(p => p.id).sort().join() : (f as unknown as Record<string, unknown>)[k])

/** Hat jemand anderes genau die Felder geändert, die hier geändert werden sollen? */
export function feldStreit(e: Eintrag, f: FallAnsicht): boolean {
  return !e.davor || Object.keys(e.davor).some(k => w(e.davor![k]) !== w(feldAm(f, k)))
}

/** Welche Felder eine Zeit, der Ort oder der Trupp anfasst, mit dem Wert davor */
export function davorVon(name: string, body: Record<string, unknown>, f: FallAnsicht): Record<string, unknown> {
  const felder = name === 'zeit-berichtigen' ? WEG.filter(w => w.id === body.zeit).map(w => w.feld as string) : ['ort', 'ort_genau', 'trupp'].filter(k => hat(body, k))
  const aus: Record<string, unknown> = {}
  for (const k of felder) aus[k] = feldAm(f, k)
  return aus
}

/** Nur, was sich gegenüber dem bekannten Stand geändert hat: So nimmt eine späte Eingabe niemandem etwas weg. */
export function nurGeaendert(body: Record<string, unknown>, f: FallAnsicht): { body: Record<string, unknown>; davor: Record<string, unknown> } {
  const aus: Record<string, unknown> = {}, davor: Record<string, unknown> = {}
  const gruppe = (felder: string[], neu: boolean, merken = felder) => {
    if (!neu) return
    for (const k of felder) if (hat(body, k)) aus[k] = body[k]
    for (const k of merken) davor[k] = feldAm(f, k)
  }
  for (const k of ['kennzeichen', 'beschwerde', 'ankunft_angegeben']) gruppe([k], hat(body, k) && w(body[k]) !== w(feldAm(f, k)))
  // Alter, Einheit und „geschätzt“ gehören zusammen; ohne Zahl zählen die beiden anderen nicht
  const alter = (x: (k: string) => unknown) => (w(x('alter_wert')) === '' ? '' : [Number(x('alter_wert')), w(x('alter_einheit')), !!x('alter_geschaetzt')].join())
  gruppe(['alter_wert', 'alter_einheit', 'alter_geschaetzt'], hat(body, 'alter_wert') && alter(k => body[k]) !== alter(k => feldAm(f, k)))
  const name = ['vorname', 'name', 'initialen', 'unbekannt']
  gruppe(name, name.some(k => hat(body, k)) && (w(body.vorname) !== '' || w(body.name) !== '' || w(body.initialen) !== w(initialenVon(f)) || !!body.unbekannt !== f.unbekannt), ['hat_name', 'initialen', 'unbekannt'])
  return { body: aus, davor }
}

// ── In Worten ─────────────────────────────────────────────────────────────────────────

/** „Nr. 12 · E. M., 34 J.“; ohne Nummer: „Neu um 14:32 · E. M., 34 J.“ */
export function fuerWen(e: Eintrag, l: Eintrag[], jetzt: number): string {
  const an = l.find(x => x.fall_id === e.fall_id && x.art === 'aufnehmen')
  const nummer = e.nummer || an?.nummer || 0
  return [nummer ? nummerText(nummer) : `Neu um ${zeitText((an ?? e).am, jetzt)}`, e.wem || an?.wem || ''].filter(Boolean).join(' · ')
}

const eingaben = (n: number) => (n === 1 ? '1 Eingabe' : `${n} Eingaben`)
/** Das Band über den Seiten. Zuerst, was einen Menschen braucht; null: nichts liegt auf dem Gerät. */
export function bandText(l: Eintrag[], o: { laeuft: boolean; anmelden: boolean; protokolle: number }): { fett: string; rest: string; braucht: boolean } | null {
  const o1 = offen(l).length + o.protokolle, w1 = wartend(l).length, n1 = l.filter(e => e.lage === 'nummer')
  const warten = !w1 ? '' : o.anmelden ? `${eingaben(w1)} noch auf dem Gerät: Zum Übertragen bitte neu anmelden.` : o.laeuft ? `${eingaben(w1)} ${w1 === 1 ? 'wird' : 'werden'} übertragen.` : `${eingaben(w1)} ${w1 === 1 ? 'wartet' : 'warten'} auf das Netz.`
  const nummer = !n1.length ? '' : n1.length === 1 ? `${nummerText(n1[0].nummer)} bitte auf das Patientenband schreiben${n1[0].wem ? ` (${n1[0].wem})` : ''}.` : `${n1.length} neue Nummern bitte auf die Patientenbänder schreiben.`
  const teile = [o1 ? `${eingaben(o1)} ${o1 === 1 ? 'erfordert' : 'erfordern'} deine Rückmeldung.` : '', nummer, warten].filter(Boolean)
  return teile.length ? { fett: teile[0], rest: teile.slice(1).join(' '), braucht: o1 > 0 || o.anmelden } : null
}

export function wasText(e: Eintrag): string {
  const b = e.body
  switch (e.art) {
    case 'aufnehmen': return b.draussen ? `Außeneinsatz${b.ort ? `, ${txt(b.ort)}` : ''}` : e.lage === 'abgelaufen' ? 'Aufnahme' : `Aufgenommen, ${stufeText((b.stufe || '') as never) || 'Ersteinschätzung offen'}`
    case 'einschaetzen': return b.stufe ? `Eingeschätzt: ${stufeText(b.stufe as never)}` : 'Einschätzung'
    case 'nachgesehen': return 'Kontrolliert, unverändert'
    case 'notiz': return b.text ? `Notiz: ${txt(b.text)}` : 'Notiz'
    case 'beenden': return b.verbleib ? `Beendet: ${verbleibInfo(b.verbleib)?.name ?? ''}` : 'Beendet'
    case 'angaben': return 'Angaben geändert'
    case 'weg': return WEG.find(w => w.id === b.zeit)?.name ?? 'Zeit im Außeneinsatz'
    case 'angekommen': return 'Eingetroffen'
    case 'zeit-berichtigen': return b.zeit ? `Zeit berichtigt: ${WEG.find(w => w.id === b.zeit)?.name ?? ''}${b.um ? `, ${uhrzeitBerlin(zeitMs(b.um) ?? 0)}` : ' entfernt'}` : 'Zeit berichtigt'
    case 'ort-trupp': return 'Ort und Trupp geändert'
  }
}

const FELD: [string, string][] = [['kennzeichen', 'Kennzeichen'], ['vorname', 'Vorname'], ['name', 'Nachname'], ['initialen', 'Initialen'], ['beschwerde', 'Beschwerde'], ['verbleib_an', 'Übergeben an'], ['verbleib_text', 'Bemerkung'], ['text', 'Notiz'], ['ort', 'Ort'], ['ort_genau', 'Nähere Angabe']]
/** Der ganze Inhalt zum Abschreiben, wenn der Server etwas nicht nimmt; mit Namen, erst nach „Ansehen“ */
export function inhalt(e: Eintrag): { name: string; wert: string }[] {
  const b = e.body, aus: { name: string; wert: string }[] = []
  for (const [k, name] of FELD) if (txt(b[k]).trim() !== '') aus.push({ name, wert: txt(b[k]) })
  const alter = alterText(b as Partial<SanFall>)
  if (alter) aus.push({ name: 'Alter', wert: alter })
  if (b.unbekannt) aus.push({ name: 'Name', wert: 'unbekannt' })
  if (b.stufe) aus.push({ name: 'Stufe', wert: stufeText(b.stufe as never) })
  if (b.verbleib) aus.push({ name: 'Verbleib', wert: verbleibInfo(b.verbleib)?.name ?? '' })
  return aus
}

/** Warum ein Mensch entscheiden muss: wie der Fall jetzt am Server steht */
export function standAmServer(f: FallAnsicht): string {
  return [standName(f.stand), f.wort, f.platz].filter(Boolean).join(', ')
}
