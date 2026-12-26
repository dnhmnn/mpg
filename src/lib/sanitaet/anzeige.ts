// Was Tafel und Bildschirm zeigen: Initialen, Alter, Stufe als Wort, Kurzbeschwerde, Platz, Stand und Dauern mit
// Einheit. Nie der Name (Owner: „Name erst beim Antippen“). tafelZeile ist die einzige Stelle, die einen Fall für die
// Tafel verkleinert; der Server gibt nur ihr Ergebnis heraus.
//
// Ruhig: „Jetzt fällig“ ist Text, kein Ton, kein Blinken, kein Push. Sortiert wird nur nach der vom Menschen gesetzten
// Stufe und nach Zeit.

import { einzeilig, txt } from '../einsatzdoku/text'
import { MINUTE, uhrzeitBerlin, zeitMs } from '../einsatzdoku/zeit'
import { ankunftMs, beginnMs, erinnerung, istAnwesend, istDraussen, ohneEinschaetzung, vonDraussen, zielStand } from './fristen'
import { vieleZugleich, type VieleZugleich } from './manv'
import { belegung } from './plaetze'
import { endeHinweis } from './stelle'
import { stufeLesen, stufeRang, stufeWort } from './stufen'
import { STAENDE, type Platz, type SanFall, type SanStelle, type SanWerte, type Stand, type Stufe } from './typen'
import { wegKurz, wegStand, type WegId, type WegKurz } from './weg'

/** „42 min“, ab einer Stunde „1 h 12 min“, glatt „2 h“. Immer mit Einheit. */
export function dauerText(min: number | null): string {
  if (min === null || !isFinite(min)) return ''
  const m = Math.max(0, Math.floor(min))
  if (m < 60) return `${m} min`
  const rest = m % 60
  return `${Math.floor(m / 60)} h` + (rest ? ` ${rest} min` : '')
}

/** Buchstaben aus einem Text, ohne \p (gibt es am Server nicht): alles außer Leerraum, Ziffern und Zeichen. */
function buchstaben(x: unknown): string[] {
  return Array.from(einzeilig(x)).filter(z => !/[\u0000-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u2000-\u206F]/.test(z))
}

const gross = (z: string) => (z === 'ß' ? z : z.toUpperCase())

/** Initialen aus Vorname und Name: „L. B.“; fehlt eines, nur das andere. */
export function initialenAus(vorname: unknown, name: unknown): string {
  return [buchstaben(vorname)[0], buchstaben(name)[0]].filter(Boolean).map(z => gross(z) + '.').join(' ')
}

/** Von Hand eingegebene Initialen vereinheitlichen: „lb“, „L.B“ → „L. B.“; höchstens 4 Buchstaben. */
export function initialenSauber(x: unknown): string {
  return buchstaben(x).slice(0, 4).map(z => gross(z) + '.').join(' ')
}

/** „34 J.“, „8 Mon.“, geschätzt „ca. 40 J.“; unbekannt leer. Monate werden nie als Jahre gezeigt. */
export function alterText(f: Partial<SanFall>): string {
  const w = einzeilig(f.alter_wert)
  if (!/^[0-9]{1,3}$/.test(w)) return ''
  return (f.alter_geschaetzt ? 'ca. ' : '') + Number(w) + (f.alter_einheit === 'monate' ? ' Mon.' : ' J.')
}

export function standName(x: unknown): string {
  const s = STAENDE.find(y => y.id === x)
  return s ? s.name : ''
}

export interface TafelZeile {
  id: string
  nummer: number
  kennzeichen: string
  /** Initialen, „unbekannt“ oder leer (nur Nummer) */
  kurz: string
  /** „2 × L. M.“: mehrere Anwesende mit denselben Initialen; sonst leer */
  gleich: string
  alter: string
  stufe: Stufe
  wort: string
  beschwerde: string
  stand: Stand
  stand_name: string
  platz: string
  /** Uhrzeit der Ankunft; draußen leer */
  seit: string
  /** Wartezeit mit Einheit */
  wartet: string
  zustaendig: string
  /** Texte für „Jetzt fällig“, leer: nichts fällig */
  faellig: string[]
  /** Nur solange der Patient draußen ist: Schritt, Ort, Trupp */
  weg: WegKurz | null
  /** Fassung des Falls, damit ein Schritt von der Tafel aus nie einen neueren Stand überschreibt */
  version: number
}

/** Was jetzt fällig ist, als Text: überschrittenes Ziel (solange die Behandlung nicht begonnen hat) und Erinnerung. */
export function faelligTexte(f: Partial<SanFall>, w: SanWerte, jetzt: number): string[] {
  const aus: string[] = []
  const z = zielStand(f, w, jetzt)
  if (z.offen && z.ueberschritten) aus.push(`Ziel ${dauerText(z.ziel)}, wartet ${dauerText(z.wartet)}`)
  const e = erinnerung(f, w, jetzt)
  if (!e || !e.istFaellig) return aus
  if (e.bezug === null) return [...aus, 'Zeit nicht lesbar, bitte kontrollieren']
  const her = dauerText((jetzt - e.bezug) / MINUTE)
  if (e.art === 'ersteinschaetzung') aus.push(`Ersteinschätzung fällig, Ankunft vor ${her}`)
  else if (e.takt === null) aus.push(`Letzte Kontrolle vor ${her}, kein Intervall hinterlegt`)
  else aus.push(`Letzte Kontrolle vor ${her}, Intervall ${dauerText(e.takt)}`)
  return aus
}

function kurzVon(f: Partial<SanFall>): string {
  return txt(f.initialen) || (f.unbekannt ? 'unbekannt' : '')
}

/** Ein Fall für die Tafel. Name, Vorname, Verlauf und Doku kommen hier nie heraus. */
export function tafelZeile(f: SanFall, plaetze: Platz[], alle: Partial<SanFall>[], w: SanWerte, jetzt: number): TafelZeile {
  const platz = plaetze.find(p => p.id === f.platz_id)
  const ini = txt(f.initialen)
  const gleich = ini && istAnwesend(f) ? alle.filter(x => istAnwesend(x) && txt(x.initialen) === ini).length : 0
  const an = vonDraussen(f) && zeitMs(f.angekommen_am) === null ? null : ankunftMs(f)
  const stufe = stufeLesen(f.stufe)
  return {
    id: f.id, nummer: f.nummer, kennzeichen: txt(f.kennzeichen), kurz: kurzVon(f), gleich: gleich > 1 ? `${gleich} × ${ini}` : '',
    alter: alterText(f), stufe, wort: stufeWort(stufe), beschwerde: txt(f.beschwerde), stand: f.stand, stand_name: standName(f.stand),
    platz: platz ? platz.name : '', seit: an === null ? '' : uhrzeitBerlin(an), wartet: dauerText(zielStand(f, w, jetzt).wartet),
    zustaendig: txt(f.zustaendig_name), faellig: faelligTexte(f, w, jetzt), weg: wegKurz(f), version: typeof f.version === 'number' ? f.version : 0,
  }
}

/** Für wen ein freier Platz freigehalten wird, mit dem Stand seines Weges */
export interface TafelHalt { id: string; nummer: number; schritt: WegId | ''; seit: string }
export interface TafelPlatz { id: string; name: string; art: string; gesperrt: boolean; frei: boolean; halt: TafelHalt | null; faelle: TafelZeile[] }
export interface TafelBereich { bereich: string; frei: number; gehalten: number; belegt: number; gesperrt: number; plaetze: TafelPlatz[] }

export interface Tafel {
  stelle: { id: string; name: string; status: string; bis: string }
  zahlen: { anwesend: number; wartet: number; plaetze: number; frei: number; gehalten: number; draussen: number }
  hinweis: string
  viele: VieleZugleich
  jetztFaellig: TafelZeile[]
  /** Noch nicht hier: zuerst, wer schon unterwegs ist, dann wie im Wartebereich nach Stufe, darin nach Beginn */
  draussen: TafelZeile[]
  /** Eigene Gruppe, damit niemand sie einer Stufe zurechnet */
  nichtEingeschaetzt: TafelZeile[]
  /** Eingeschätzte Wartende: nach Stufe, darin die längste Wartezeit zuerst */
  wartebereich: TafelZeile[]
  bereiche: TafelBereich[]
  /** Da, aber weder wartend noch auf einem Platz */
  ohnePlatz: TafelZeile[]
  /** Beendet, Protokoll noch nicht abgeschlossen */
  protokollOffen: TafelZeile[]
}

const nr = (a: SanFall, b: SanFall) => a.nummer - b.nummer || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const an = (f: SanFall) => ankunftMs(f) ?? 0

/** Reihenfolge im Wartebereich: gesetzte Stufe, dann wer länger da ist, dann die Nummer. */
export function wartendeSortiert(faelle: SanFall[]): SanFall[] {
  return faelle.slice().sort((a, b) => stufeRang(a.stufe) - stufeRang(b.stufe) || an(a) - an(b) || nr(a, b))
}

/** Draußen: Wer schon unterwegs ist, kommt als Nächstes an und steht oben; sonst wie im Wartebereich, dann der Beginn. */
function draussenSortiert(faelle: SanFall[]): SanFall[] {
  const kommt = (f: SanFall) => (zeitMs(f.unterwegs_am) === null ? 1 : 0)
  return faelle.slice().sort((a, b) => kommt(a) - kommt(b) || stufeRang(a.stufe) - stufeRang(b.stufe) || (beginnMs(a) ?? 0) - (beginnMs(b) ?? 0) || nr(a, b))
}

function haltVon(f: SanFall | null): TafelHalt | null {
  if (!f) return null
  const w = wegStand(f)
  return { id: f.id, nummer: f.nummer, schritt: w ? w.id : '', seit: w ? uhrzeitBerlin(w.ms) : '' }
}

/** Die ganze Tafel einer Stelle. Jeder Anwesende und jeder draußen steht in mindestens einer der Listen. */
export function tafel(stelle: SanStelle, faelleAlle: SanFall[], w: SanWerte, jetzt: number): Tafel {
  const faelle = faelleAlle.filter(f => f.stelle_id === stelle.id)
  const da = faelle.filter(istAnwesend)
  const zeile = (f: SanFall) => tafelZeile(f, stelle.plaetze, da, w, jetzt)
  const weg = faelle.filter(istDraussen)
  const bereiche = belegung(stelle.plaetze, da.concat(weg))
  const aufPlatz = (f: SanFall) => stelle.plaetze.some(p => p.id === f.platz_id)
  const faellig = (f: SanFall) => {
    const e = erinnerung(f, w, jetzt)
    return e && e.faellig !== null ? e.faellig : 0
  }
  const t = zeitMs(stelle.bis)
  return {
    stelle: { id: stelle.id, name: stelle.name, status: stelle.status, bis: t === null ? '' : uhrzeitBerlin(t) },
    zahlen: {
      anwesend: da.length, wartet: da.filter(f => f.stand === 'wartet').length, plaetze: stelle.plaetze.length,
      frei: bereiche.reduce((s, b) => s + b.frei, 0), gehalten: bereiche.reduce((s, b) => s + b.gehalten, 0), draussen: weg.length,
    },
    hinweis: endeHinweis(stelle, faelle, jetzt),
    viele: vieleZugleich(da, w),
    jetztFaellig: da.filter(f => faelligTexte(f, w, jetzt).length > 0)
      .sort((a, b) => stufeRang(a.stufe) - stufeRang(b.stufe) || faellig(a) - faellig(b) || nr(a, b)).map(zeile),
    draussen: draussenSortiert(weg).map(zeile),
    nichtEingeschaetzt: wartendeSortiert(da.filter(f => f.stand === 'wartet' && ohneEinschaetzung(f))).map(zeile),
    wartebereich: wartendeSortiert(da.filter(f => f.stand === 'wartet' && !ohneEinschaetzung(f))).map(zeile),
    bereiche: bereiche.map(b => ({
      bereich: b.bereich, frei: b.frei, gehalten: b.gehalten, belegt: b.belegt, gesperrt: b.gesperrt,
      plaetze: b.plaetze.map(p => ({ id: p.platz.id, name: p.platz.name, art: p.platz.art, gesperrt: p.platz.gesperrt === true, frei: p.frei, halt: haltVon(p.halt), faelle: p.faelle.map(zeile) })),
    })),
    ohnePlatz: da.filter(f => f.stand !== 'wartet' && !aufPlatz(f)).sort(nr).map(zeile),
    protokollOffen: faelle.filter(f => f.stand === 'beendet' && !txt(f.ueberfuehrt_am)).sort(nr).map(zeile),
  }
}

/** Was der Bildschirm der Stelle nach dem Antippen zeigt: nur der Name, ohne Geburtsdatum und Notizen. */
export function nameFuerBildschirm(f: Partial<SanFall>): string {
  const n = [einzeilig(f.vorname), einzeilig(f.name)].filter(Boolean).join(' ')
  return n || (f.unbekannt ? 'Name unbekannt' : 'Kein Name eingetragen')
}
