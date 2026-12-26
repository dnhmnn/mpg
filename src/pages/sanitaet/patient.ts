// Rechnung der Seiten am Patienten (Paket P7): Tafel, Aufnahme, Patient, Bildschirm der Stelle. Rein, ohne Netz und
// React. Was fällig ist, wie sortiert wird und was jemand darf, rechnet der Server (src/lib/sanitaet, Hook); hier steht
// nur, wie es angezeigt und eingegeben wird. Nichts hier leitet eine Stufe ab oder schlägt eine vor.
// Prüffälle: src/lib/__tests__/sanitaetPatient.test.ts.

import { einzeilig, txt } from '../../lib/einsatzdoku/text'
import { berlinTeile, berlinZuUtc, MINUTE, pbZeit, STUNDE, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'
import type { Aehnlich } from '../../lib/sanitaet/aehnlich'
import type { FallAnsicht, FallRoh } from '../../lib/sanitaet/ansicht'
import { initialenAus, initialenSauber, type Tafel, type TafelPlatz, type TafelZeile } from '../../lib/sanitaet/anzeige'
import { stufeInfo } from '../../lib/sanitaet/stufen'
import { helferKurz, WEG, type WegId, type WegKurz } from '../../lib/sanitaet/weg'
import { GRENZEN, STAENDE, type AlterEinheit, type Platz, type SanFall, type SanWerte, type StufeId } from '../../lib/sanitaet/typen'
import { anWenPflicht, verbleibInfo } from '../../lib/sanitaet/verbleib'
import { zeitText, type DienstEintrag, type StelleVoll, type VerlaufZeile, type ZugangKurz } from './einrichten'

// ── Was der Server schickt ───────────────────────────────────────────────────────────────────────

export interface TafelAntwort {
  stelle: StelleVoll; tafel: Tafel; zugang: ZugangKurz; einsatz: { id: string; nummer: string; stichwort: string }; jetzt: string
  /** Nur im Dienst: womit das Gerät ohne Netz weiterrechnet (ohneNetz.ts), nie ein Name */
  geraet?: { werte: SanWerte; faelle: FallRoh[] } | null
  vor_ort?: VorOrt | null
}
/** Für „Notfall draußen“: die Orte des Standorts und wer gerade im Dienst steht */
export interface VorOrt { orte: string[]; dienst: { id: string; name: string }[] }
export interface AndereStelle { id: string; name: string; plaetze: number; frei: number }
export type FallVoll = FallAnsicht
export interface FallVerlaufZeile extends VerlaufZeile { id: string; nachgetragen?: boolean }
export interface FallDarf { arbeiten: boolean; dokumentieren: boolean; abschliessen: boolean; uebernehmen: boolean; stornieren: boolean; zugriffe?: boolean }
export interface FallAntwort {
  fall: FallVoll; verlauf: FallVerlaufZeile[]; doku: { version: number; leer: boolean; bearbeitet_von: string; bearbeitet_am: string }
  darf: FallDarf; stelle: { id: string; name: string; plaetze: Platz[] }; einsatz: { id: string; nummer: string }; jetzt: string
  /** Nur bei einem Notfall von draußen */
  vor_ort?: VorOrt | null; andere_stellen?: AndereStelle[]
}
export interface NameAntwort { name: string; vorname: string; unbekannt: boolean; sekunden: number }
export interface Bildschirm { id: string; name: string; status: 'wartet' | 'gekoppelt'; code_bis: string; gekoppelt_am: string; zuletzt_am: string; von: string }
export interface SchirmAntwort { name: string; tafel: Tafel; pin: boolean; jetzt: string }

/** Uhr des Servers aus der Antwort; nicht lesbar: die eigene */
export const serverZeit = (d: { jetzt?: unknown } | null, sonst: number): number => (d ? zeitMs(d.jetzt) : null) ?? sonst

// ── Wer ist es: Nummer, Initialen, Alter ─────────────────────────────────────────────────────────

type Kurz = Pick<TafelZeile, 'nummer' | 'kurz' | 'alter'>

/** „L. M., 17 J.“, „unbekannt, ca. 30 J.“; ohne Angaben leer */
export function werText(z: Kurz): string {
  return [z.kurz, z.alter].filter(Boolean).join(', ')
}

/** Die Nummer vergibt der Server; ohne Netz aufgenommen gibt es noch keine (0). */
export function nummerText(nummer: number): string {
  return nummer ? `Nr. ${nummer}` : 'Noch ohne Nummer'
}

/** „Nr. 7 · P. N., 19 J.“ zum Abgleich vor jedem Schritt */
export function fallTitel(z: Kurz): string {
  return [nummerText(z.nummer), werText(z)].filter(Boolean).join(' · ')
}

export { helferKurz }

/** Eine Zeile vorgelesen: Nummer, wer, Stufe als Wort, Beschwerde, Platz, Stand, was fällig ist */
export function vorlesen(z: TafelZeile): string {
  return [fallTitel(z).replace(' · ', ', '), z.wort, z.beschwerde, z.platz, standZeile(z), ...z.faellig].filter(Boolean).join(', ')
}

/** Wo jemand von draußen gerade ist: „Kommt, unterwegs seit 21:27“, „Trupp geht hin, seit 21:29“ */
export function wegText(w: Pick<WegKurz, 'schritt' | 'seit'>): string {
  // Geschützt, damit die Uhrzeit nie allein in der nächsten Zeile steht
  const seit = w.seit && ` seit\u00a0${w.seit}`
  if (w.schritt === 'los') return `Trupp ausgerückt${seit && `,${seit}`}`
  if (w.schritt === 'patient') return `Trupp beim Patienten${seit && `,${seit}`}`
  if (w.schritt === 'unterwegs') return `Transport${seit}`
  return w.schritt === 'angekommen' ? `Eingetroffen${seit && `,${seit}`}` : 'Außeneinsatz'
}

/** Stand mit Zeit: „wartet 30 min“, sonst „In Behandlung, da seit 14:25“ */
export function standZeile(z: Pick<TafelZeile, 'stand' | 'stand_name' | 'wartet' | 'seit'> & { weg?: WegKurz | null }): string {
  if (z.weg) return [wegText(z.weg), z.weg.ort].filter(Boolean).join(', ')
  if (z.stand === 'wartet') return z.wartet ? `wartet ${z.wartet}` : 'wartet'
  return [z.stand_name, z.seit && `Ankunft ${z.seit}`].filter(Boolean).join(', ')
}

// ── Tafel ────────────────────────────────────────────────────────────────────────────────────────

/** Alle Wartenden: zuerst, wen noch niemand eingeschätzt hat, dann nach Stufe und Wartezeit (sortiert der Server). */
export function wartende(t: Tafel): TafelZeile[] {
  return [...t.nichtEingeschaetzt, ...t.wartebereich]
}

/** Wer ohne Platz da ist und auf einen freien Platz kann, in der Reihenfolge der Tafel */
export function ohnePlatzAlle(t: Tafel): TafelZeile[] {
  return [...wartende(t).filter(z => !z.platz), ...t.ohnePlatz]
}

/** „1 frei, 1 freigehalten, 1 gesperrt“; ganz belegt: „alle belegt“ */
export function bereichText(b: { frei: number; gehalten: number; gesperrt: number; plaetze: unknown[] }): string {
  const teile = [b.frei ? `${b.frei} frei` : '', b.gehalten ? `${b.gehalten} freigehalten` : '', b.gesperrt ? `${b.gesperrt} gesperrt` : ''].filter(Boolean)
  return teile.join(', ') || (b.plaetze.length ? 'alle belegt' : '')
}

/** halt: Nummer, für die der Platz freigehalten wird (0: für niemanden). Belegen geht trotzdem. */
export interface FreierBereich { bereich: string; plaetze: { id: string; name: string; halt: number }[] }

/** Freie Plätze je Bereich, zum Aufnehmen und Verlegen */
export function freiePlaetze(t: Tafel): FreierBereich[] {
  return t.bereiche.map(b => ({ bereich: b.bereich, plaetze: b.plaetze.filter(p => p.frei).map(p => ({ id: p.id, name: p.name, halt: p.halt?.nummer ?? 0 })) })).filter(b => b.plaetze.length)
}

export function platzVon(t: Tafel, id: string): TafelPlatz | null {
  for (const b of t.bereiche) for (const p of b.plaetze) if (p.id === id) return p
  return null
}

// ── Aufnehmen und Angaben ────────────────────────────────────────────────────────────────────────

export interface Angaben {
  kennzeichen: string; vorname: string; name: string; initialen: string; unbekannt: boolean
  alter_wert: string; alter_einheit: AlterEinheit; alter_geschaetzt: boolean; beschwerde: string
  /** Uhrzeit „14:20“, leer: jetzt */
  ankunft: string
}
export const LEERE_ANGABEN: Angaben = { kennzeichen: '', vorname: '', name: '', initialen: '', unbekannt: false, alter_wert: '', alter_einheit: 'jahre', alter_geschaetzt: false, beschwerde: '', ankunft: '' }

/** Was auf der Tafel stehen wird */
export function tafelInitialen(a: Pick<Angaben, 'vorname' | 'name' | 'initialen' | 'unbekannt'>): string {
  return initialenAus(a.vorname, a.name) || (a.unbekannt ? 'unbekannt' : initialenSauber(a.initialen))
}

/**
 * Uhrzeit der Ankunft als Zeitpunkt: heute, und liegt sie dann mehr als 2 min in der Zukunft, gestern (Dienst über
 * Mitternacht). leer: ''; nicht lesbar: null.
 */
export function ankunftPb(uhrzeit: string, jetzt: number): string | null {
  const u = uhrzeit.trim()
  if (!u) return ''
  if (!/^\d{1,2}:\d{2}$/.test(u)) return null
  const [h, m] = u.split(':').map(Number)
  if (h > 23 || m > 59) return null
  const an = (ms: number) => berlinZuUtc(berlinTeile(ms).tag, h * 60 + m)
  const heute = an(jetzt)
  if (heute <= jetzt + GRENZEN.UHR_VOR_MIN * MINUTE) return pbZeit(heute)
  // Mittag gestern: Auch an den Tagen der Zeitumstellung landet man sicher am Vortag
  return pbZeit(an(jetzt - (berlinTeile(jetzt).stunde + 12) * STUNDE))
}

/**
 * Body für Aufnehmen und Ändern. bezug: Aufnahme jetzt, beim Ändern der Zeitpunkt der Aufnahme. ohne: Felder, die nicht
 * mitgehen (Name nicht angesehen: er bleibt, wie er ist).
 */
export function angabenBody(a: Angaben, bezug: number, ohne: (keyof Angaben)[] = []): { ok: true; body: Record<string, unknown> } | { ok: false; feld: string; text: string } {
  const ankunft = ohne.includes('ankunft') ? '' : ankunftPb(a.ankunft, bezug)
  if (ankunft === null) return { ok: false, feld: 'ankunft', text: 'Die Ankunft ist nicht lesbar.' }
  if (ankunft && (zeitMs(ankunft) ?? bezug) < bezug - GRENZEN.ANKUNFT_RUECK_H * STUNDE) return { ok: false, feld: 'ankunft', text: `Die Ankunft muss in den ${GRENZEN.ANKUNFT_RUECK_H} Stunden vor der Aufnahme liegen.` }
  const body: Record<string, unknown> = {
    kennzeichen: a.kennzeichen, vorname: a.vorname, name: a.name, initialen: a.initialen, unbekannt: a.unbekannt, beschwerde: a.beschwerde,
    alter_wert: a.alter_wert, alter_einheit: a.alter_einheit, alter_geschaetzt: a.alter_geschaetzt, ankunft_angegeben: ankunft,
  }
  for (const k of ohne) delete body[k === 'ankunft' ? 'ankunft_angegeben' : k]
  return { ok: true, body }
}

/** Lohnt sich die Frage nach ähnlichen Fällen? Nur mit Kennzeichen oder Initialen. */
export function aehnlichFragen(a: Angaben): boolean {
  return einzeilig(a.kennzeichen) !== '' || initialenAus(a.vorname, a.name) !== '' || initialenSauber(a.initialen) !== ''
}

/** „Nr. 13 · L. M., 17 J., da seit 15:12“ */
export function aehnlichText(a: Aehnlich): string {
  return `${fallTitel(a)}, ${a.draussen ? 'Außeneinsatz seit' : 'Ankunft'} ${a.um}${a.gleichesKennzeichen ? ', gleiches Kennzeichen' : ''}`
}

/** Fehler vom Server an sein Feld */
export function feldZuGrund(grund: string): string {
  if (grund === 'alter_wert' || grund === 'alter_einheit') return 'alter'
  if (grund.startsWith('platz')) return 'platz'
  return grund
}

// ── Patient ──────────────────────────────────────────────────────────────────────────────────────

export interface Sichtung {
  kicker: string
  titel: string
  zeile: string
  faellig: boolean
  /** „Nachgesehen, unverändert“ geht (wer noch nicht eingeschätzt ist und wartet, braucht zuerst eine Einschätzung) */
  nachgesehen: boolean
  /** Das eigene „Nachgesehen“ lässt sich noch zurücknehmen */
  zurueck: boolean
}

const GESEHEN = ['nachgesehen', 'einschaetzung', 'aufnahme']

export function sichtung(f: FallVoll, verlauf: FallVerlaufZeile[], ich: string, jetzt: number): Sichtung {
  const am = zeitMs(f.letzte_sichtung_am)
  const letzte = am === null ? undefined : [...verlauf].reverse().find(v => GESEHEN.includes(v.art) && zeitMs(v.am) === am)
  const ohne = !f.stufe && (f.stand === 'wartet' || f.stand === 'transport')
  const gesehen = am === null ? '' : `Letzte Kontrolle ${zeitText(f.letzte_sichtung_am, jetzt)}${letzte?.wer ? ` von ${letzte.wer}` : ''}`
  const faellig = f.faellig.length > 0, titel = faellig ? f.faellig[f.faellig.length - 1] : gesehen || 'Noch keine Verlaufskontrolle'
  // „Zuletzt gesehen vor 25 min“ steht schon da: Die Uhrzeit nur dazu, wenn auch die Person bekannt ist
  const dazu = ohne || (faellig && (!!letzte?.wer || !titel.startsWith('Letzte Kontrolle')))
  return {
    kicker: faellig ? 'Jetzt fällig' : 'Verlaufskontrolle',
    titel: ohne ? 'Ersteinschätzung offen' : titel,
    zeile: [...(faellig ? (ohne ? f.faellig : f.faellig.slice(0, -1)) : []), ...(dazu ? [gesehen] : [])].filter(Boolean).join('. '),
    faellig, nachgesehen: !ohne,
    zurueck: f.letzte_sichtung_von === ich && ich !== '' && am !== null && jetzt - am <= GRENZEN.RUECKGAENGIG_MIN * MINUTE,
  }
}

/** „Dringend, gesetzt 14:46 von Lena Berger“ über „Neu einschätzen“ */
export function stufeGesetzt(f: FallVoll, verlauf: FallVerlaufZeile[], jetzt: number): string {
  if (!f.stufe) return ''
  const am = zeitMs(f.eingeschaetzt_am)
  const v = [...verlauf].reverse().find(x => (x.art === 'einschaetzung' || x.art === 'aufnahme') && zeitMs(x.am) === am)
  return `Jetzt ${f.wort}, gesetzt ${zeitText(f.eingeschaetzt_am, jetzt)}${v?.wer ? ` von ${v.wer}` : ''}`
}

const VERBLEIB_ENDE = (nach: string) => (nach ? `Beendet: ${nach}` : 'Beendet')

/** Ein Eintrag im Verlauf des Patienten in Worten */
export function fallVerlaufText(v: FallVerlaufZeile): string {
  const text = txt(v.text)
  switch (v.art) {
    case 'aufnahme': return `Aufgenommen${v.nach ? `, ${v.nach}` : ''}`
    case 'einschaetzung': return v.von && v.von !== v.nach ? `Eingeschätzt: ${v.von} → ${v.nach}` : `Eingeschätzt: ${v.nach || ''}${v.von ? ' (unverändert)' : ''}`
    case 'nachgesehen': return 'Kontrolliert, unverändert'
    case 'nachgesehen_zurueck': return 'Kontrolle zurückgenommen'
    case 'stand': return `Stand: ${v.von} → ${v.nach}`
    case 'platz': return `Platz: ${v.von} → ${v.nach}`
    case 'zustaendig': return `Zuständig: ${v.von} → ${v.nach}`
    case 'abschluss_uebernommen': return 'Abschluss des Protokolls übernommen'
    case 'angaben': return `Angaben geändert: ${text}`
    case 'notiz': return text
    case 'beendet': return VERBLEIB_ENDE(txt(v.nach))
    case 'beenden_zurueck': return `Beenden zurückgenommen, wieder ${v.nach || 'da'}`
    case 'storniert': return `Storniert${text ? `: ${text}` : ''}`
    case 'abgeschlossen': return 'Protokoll abgeschlossen'
    case 'beginn_draussen': return ['Außeneinsatz', text, v.nach === 'Ausgerückt' ? 'Trupp ausgerückt' : 'Trupp bereits beim Patienten'].filter(Boolean).join(', ')
    case 'weg': return `${v.nach}${text ? `. ${text}` : ''}`
    case 'angekommen': return `Eingetroffen${v.nach ? `, ${v.nach}` : ''}${text ? `. ${text}` : ''}`
    case 'zeit_berichtigt': return `Zeit berichtigt, ${text}: ${v.von} → ${v.nach}`
    case 'ort_trupp': return text
    case 'freihalten': return v.nach ? `${v.nach} freigehalten` : `${v.von || 'Platz'} nicht mehr freigehalten`
    case 'stelle_gewechselt': return `Andere Behandlungsstelle: ${v.von} → ${v.nach}`
    case 'vom_server': return text || 'Protokoll nicht abgeschlossen, vom Server übernommen'
    default: return text || 'Eintrag'
  }
}

export interface VerlaufGruppe { titel: string; zeilen: FallVerlaufZeile[] }
/** Der Verlauf, das Neueste oben. Begann der Fall draußen, in Abschnitten: das Ende, in der Behandlungsstelle, draußen. */
export function verlaufGruppen(f: Pick<FallVoll, 'von_draussen' | 'angekommen_am' | 'beendet_am' | 'verbleib'>, verlauf: FallVerlaufZeile[]): VerlaufGruppe[] {
  const oben = verlauf.slice().reverse()
  if (!f.von_draussen) return oben.length ? [{ titel: '', zeilen: oben }] : []
  const an = zeitMs(f.angekommen_am), ende = zeitMs(f.beendet_am)
  const wo = (v: FallVerlaufZeile) => {
    const am = zeitMs(v.am) ?? 0
    return ende !== null && am >= ende ? 0 : an !== null && am >= an ? 1 : 2
  }
  const titel = [f.verbleib === 'rettungsdienst' ? 'Übergabe' : 'Ende', 'In der Behandlungsstelle', 'Außeneinsatz']
  return titel.map((t, i) => ({ titel: t, zeilen: oben.filter(v => wo(v) === i) })).filter(g => g.zeilen.length)
}

export interface WegZeile { id: WegId; name: string; um: string }
/** Die vier Zeiten für die Anzeige; um leer: noch offen */
export function wegZeilen(f: Pick<FallVoll, 'los_am' | 'patient_am' | 'unterwegs_am' | 'angekommen_am'>): WegZeile[] {
  return WEG.map(w => { const ms = zeitMs(f[w.feld]); return { id: w.id, name: w.name, um: ms === null ? '' : uhrzeitBerlin(ms) } })
}
/** Der nächste Tipp nach dem weitesten gemeldeten Schritt; leer: keiner mehr */
export function naechsterSchritt(f: FallVoll): Exclude<WegId, 'los'> | '' {
  if (f.stand !== 'draussen') return ''
  return f.unterwegs_am ? 'angekommen' : f.patient_am ? 'unterwegs' : 'patient'
}

/** Orte aus einem Textfeld, einer je Zeile */
export const orteAusText = (t: string): string[] => t.split('\n').map(einzeilig).filter(Boolean)

/** Wem man übergeben kann: gerade im Dienst, man selbst zuerst */
export function uebergabeListe(liste: DienstEintrag[], ich: string): { id: string; name: string }[] {
  return liste.filter(e => e.status === 'aktiv' && e.gilt).map(e => ({ id: e.user_id, name: e.name || 'Ohne Namen' }))
    .sort((a, b) => Number(b.id === ich) - Number(a.id === ich) || a.name.localeCompare(b.name, 'de'))
}

/** Stände, zwischen denen gewechselt wird, solange jemand da ist */
export const STAND_WAHL = STAENDE.filter(s => s.id !== 'draussen' && s.id !== 'beendet' && s.id !== 'storniert')

/** Welche Felder zum gewählten Verbleib gehören und welche Pflicht sind */
export function verbleibFelder(id: string, f: Partial<SanFall>): { an: { frage: string; pflicht: boolean } | null; text: { frage: string; pflicht: boolean } | null } {
  const v = verbleibInfo(id)
  if (!v) return { an: null, text: null }
  return {
    an: v.frage ? { frage: v.frage, pflicht: anWenPflicht(v, f) } : null,
    text: { frage: v.id === 'abgelehnt' ? 'Aufklärung und abgelehnte Maßnahmen' : 'Bemerkung', pflicht: v.text },
  }
}

/** „Entlassen, an die Mutter“ */
export function verbleibText(f: Pick<FallVoll, 'verbleib' | 'verbleib_an'>): string {
  return [verbleibInfo(f.verbleib)?.name, f.verbleib_an].filter(Boolean).join(', ')
}

/** Marke einer Stufe: Wort, darunter kleiner der Farbname. null: noch nicht eingeschätzt */
export function stufeMarke(id: StufeId | ''): { wort: string; farbname: string; farbe: string; schrift: string } | null {
  return stufeInfo(id)
}

// ── Bildschirm der Stelle ────────────────────────────────────────────────────────────────────────

export interface Spalte { id: string; titel: string; zusatz: string; wartend?: TafelZeile[]; plaetze?: TafelPlatz[]; breit: boolean }

/** Eine Spalte für den Wartebereich (wer schon auf einem Platz liegt, steht dort), je Bereich eine, dazu „Ohne Platz“. */
export function spalten(t: Tafel): Spalte[] {
  const warten = wartende(t).filter(z => !z.platz)
  return [
    { id: 'warten', titel: 'Wartebereich', zusatz: warten.length ? `${warten.length}, nach Dringlichkeit und Wartezeit` : 'niemand', wartend: warten, breit: true },
    ...(t.ohnePlatz.length ? [{ id: 'ohne', titel: 'Ohne Platz', zusatz: String(t.ohnePlatz.length), wartend: t.ohnePlatz, breit: false }] : []),
    ...t.bereiche.map((b, i) => ({ id: `b${i}`, titel: b.bereich, zusatz: bereichText(b), plaetze: b.plaetze, breit: false })),
  ]
}

/** Ab wann der Bildschirm sagt, dass sein Stand alt ist (drei verpasste Abfragen) */
export const SCHIRM_TAKT_MS = 15000
export const SCHIRM_ALT_MS = 3 * SCHIRM_TAKT_MS + 5000

/** „vor 40 s“, „vor 3 min“ für „zuletzt gesehen“ in der Liste der Bildschirme */
export function herText(pb: unknown, jetzt: number): string {
  const ms = zeitMs(pb)
  if (ms === null) return ''
  const min = Math.floor((jetzt - ms) / MINUTE)
  return min < 2 ? 'gerade eben' : min < 60 ? `vor ${min} min` : zeitText(pb, jetzt)
}

// ── Angaben ändern, während jemand anderes dasselbe tut ──────────────────────────────────────────

/** Angaben des Falls als Formular; der Name fehlt darin (nur nach dem Aufdecken) */
export function angabenAus(f: FallVoll): Angaben {
  const an = zeitMs(f.ankunft_angegeben) ?? zeitMs(f.erfasst_am)
  return {
    ...LEERE_ANGABEN, kennzeichen: f.kennzeichen, initialen: f.hat_name || f.unbekannt ? '' : f.kurz, unbekannt: f.unbekannt, alter_wert: f.alter_wert,
    alter_einheit: f.alter_einheit || 'jahre', alter_geschaetzt: f.alter_geschaetzt, beschwerde: f.beschwerde, ankunft: an === null ? '' : uhrzeitBerlin(an),
  }
}

const FELD_WERT: Partial<Record<keyof Angaben, (a: Angaben) => string>> = {
  kennzeichen: a => a.kennzeichen, beschwerde: a => a.beschwerde, alter_wert: a => a.alter_wert, alter_einheit: a => (a.alter_einheit === 'monate' ? 'Monate' : 'Jahre'),
  ankunft: a => a.ankunft, initialen: a => a.initialen,
}

/**
 * Jemand anderes hat inzwischen gespeichert: Was man selbst nicht angefasst hat, übernimmt den neuen Wert; wo beide
 * etwas geändert haben, bleibt die eigene Eingabe stehen und der andere Wert steht daneben.
 */
export function angabenZusammen(form: Angaben, alt: Angaben, neu: Angaben): { form: Angaben; anders: Partial<Record<keyof Angaben, string>> } {
  const aus = { ...form } as Record<string, unknown>
  const anders: Partial<Record<keyof Angaben, string>> = {}
  for (const k of Object.keys(neu) as (keyof Angaben)[]) {
    if (form[k] === alt[k]) { aus[k] = neu[k]; continue }
    if (neu[k] !== alt[k] && neu[k] !== form[k]) anders[k] = FELD_WERT[k]?.(neu) || 'leer'
  }
  return { form: aus as unknown as Angaben, anders }
}

/** Felder, die nicht mitgehen, weil sie niemand angefasst hat (die Ankunft hat nur Minuten, der Name ist verdeckt) */
export function unveraendert(form: Angaben, basis: Angaben, nameOffen: boolean): (keyof Angaben)[] {
  const ohne: (keyof Angaben)[] = nameOffen ? [] : ['vorname', 'name', 'initialen', 'unbekannt']
  if (form.ankunft === basis.ankunft) ohne.push('ankunft')
  return ohne
}
