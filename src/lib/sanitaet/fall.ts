// Ein Patient in der Behandlungsstelle: aufnehmen, einschätzen, nachsehen, verlegen, beenden (Plan 1). Jede Funktion
// prüft und gibt zurück, was der Server am Fall setzt und was in den unveränderlichen Verlauf kommt.
//
// Pflicht beim Aufnehmen ist nichts: Nummer und Zeit setzt der Server, der Rest kommt später. Die Stufe kommt nur aus
// der Eingabe eines Menschen; nichts belegt sie vor, auch nicht die vorige.
//
// Ohne Netz (P8) schickt die App Aufnahme, Einschätzung, Nachsehen, Notiz und Beenden später nach, mit `am` = wann es
// war. Ein nachgetragenes Ereignis kommt immer in den Verlauf, ändert aber nie einen neueren Stand; Beenden braucht
// deshalb auch nachgetragen die Fassung des Falls (hat ihn inzwischen jemand geändert, entscheidet ein Mensch).

import { einzeilig, hat, mehrzeilig, txt, wahr } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { MINUTE, pbZeit, STUNDE, zeitMs } from '../einsatzdoku/zeit'
import { initialenAus, initialenSauber, standName } from './anzeige'
import { ankunftMs, istAnwesend, istDraussen, istLaufend, vonDraussen } from './fristen'
import { platzPruefen } from './plaetze'
import { stufeInfo, stufeLesen, stufeText } from './stufen'
import { ANWESEND, GRENZEN, LAENGEN, type Platz, type SanFall, type Stand, type VerlaufEintrag, type Wer } from './typen'
import { verbleibInfo, verbleibPruefen } from './verbleib'
import { wegStand } from './weg'
import type { Zugang } from './zugang'

export const nein = (grund: string, fehler: string) => ({ ok: false as const, grund, fehler })

export interface Schritt { fall: Partial<SanFall>; verlauf: VerlaufEintrag }

export function eintrag(art: string, am: number, wer: Wer, rest: Partial<VerlaufEintrag> = {}): VerlaufEintrag {
  return { art, am: pbZeit(am), person_id: wer.id, person_name: einzeilig(wer.name).slice(0, LAENGEN.PERSON_NAME), ...rest }
}

/** Wann es war: leer = jetzt; höchstens 24 h zurück, nie in der Zukunft (die Uhr des Geräts darf 2 min vorgehen). */
export function amLesen(roh: unknown, jetzt: number): Setzen<{ am: number; nachgetragen: boolean }> {
  if (txt(roh).trim() === '') return { ok: true, setzen: { am: jetzt, nachgetragen: false } }
  const t = zeitMs(roh)
  if (t === null) return nein('am', 'Die Zeit ist nicht lesbar.')
  if (t > jetzt + GRENZEN.UHR_VOR_MIN * MINUTE) return nein('am_zukunft', 'Die Zeit liegt in der Zukunft.')
  if (t < jetzt - GRENZEN.NACHTRAG_H * STUNDE) return nein('am_alt', `Ohne Netz erfasst gilt höchstens ${GRENZEN.NACHTRAG_H} Stunden.`)
  const am = Math.min(t, jetzt)
  return { ok: true, setzen: { am, nachgetragen: jetzt - am > GRENZEN.UHR_VOR_MIN * MINUTE } }
}

/**
 * Nächste Nummer im Einsatz (faelle: alle seine Fälle, auch die anderer Behandlungsstellen). So bleibt sie dieselbe, wenn
 * jemand in eine andere Stelle kommt. Nummern werden nie neu vergeben, auch nicht nach einem Storno.
 */
export function naechsteNummer(faelle: Partial<SanFall>[]): number {
  let n = 0
  for (const f of faelle) if (typeof f.nummer === 'number' && f.nummer > n) n = f.nummer
  return n + 1
}

/** Felder, die beim Aufnehmen und später am Fall geändert werden */
export const STAMMFELDER = ['kennzeichen', 'name', 'vorname', 'initialen', 'unbekannt', 'alter_wert', 'alter_einheit', 'alter_geschaetzt', 'beschwerde', 'ankunft_angegeben'] as const
const FELD_NAMEN: Record<string, string> = {
  kennzeichen: 'Kennzeichen', name: 'Name', vorname: 'Vorname', initialen: 'Initialen', unbekannt: 'unbekannt', alter_wert: 'Alter',
  alter_einheit: 'Alter', alter_geschaetzt: 'Alter', beschwerde: 'Leitbeschwerde', ankunft_angegeben: 'Ankunft',
}

/** Kennzeichen, Name, Alter, Kurzbeschwerde und Ankunft prüfen; `bisher` füllt, was die Eingabe nicht nennt. */
function stammdatenPruefen(body: Record<string, unknown>, bisher: Partial<SanFall>, spaetestens: number, fruehestens: number): Setzen<Partial<SanFall>> {
  const wert = (k: string) => (hat(body, k) ? body[k] : (bisher as Record<string, unknown>)[k])
  const kennzeichen = einzeilig(wert('kennzeichen')), name = einzeilig(wert('name')), vorname = einzeilig(wert('vorname')), beschwerde = einzeilig(wert('beschwerde'))
  if (kennzeichen.length > LAENGEN.KENNZEICHEN) return nein('kennzeichen', `Das Kennzeichen hat höchstens ${LAENGEN.KENNZEICHEN} Zeichen.`)
  if (name.length > LAENGEN.NAME || vorname.length > LAENGEN.NAME) return nein('name', `Der Name hat höchstens ${LAENGEN.NAME} Zeichen.`)
  if (beschwerde.length > LAENGEN.BESCHWERDE) return nein('beschwerde', `Die Leitbeschwerde hat höchstens ${LAENGEN.BESCHWERDE} Zeichen.`)

  const alter = einzeilig(wert('alter_wert'))
  const einheit = txt(wert('alter_einheit')) || 'jahre'
  if (alter !== '') {
    if (einheit !== 'jahre' && einheit !== 'monate') return nein('alter_einheit', 'Alter bitte in Jahren oder Monaten.')
    const max = einheit === 'jahre' ? GRENZEN.ALTER_JAHRE_MAX : GRENZEN.ALTER_MONATE_MAX
    if (!/^[0-9]{1,3}$/.test(alter) || Number(alter) > max) return nein('alter_wert', `Alter in ${einheit === 'jahre' ? 'Jahren' : 'Monaten'}: bitte eine ganze Zahl bis ${max}.`)
  }

  let ankunft = txt(wert('ankunft_angegeben'))
  if (ankunft !== '' && (hat(body, 'ankunft_angegeben'))) {
    const t = zeitMs(ankunft)
    if (t === null) return nein('ankunft', 'Die Ankunft ist nicht lesbar.')
    if (t > spaetestens + GRENZEN.UHR_VOR_MIN * MINUTE) return nein('ankunft', 'Die Ankunft liegt in der Zukunft.')
    if (t < fruehestens) return nein('ankunft', `Die Ankunft darf höchstens ${GRENZEN.ANKUNFT_RUECK_H} Stunden zurückliegen.`)
    ankunft = pbZeit(Math.min(t, spaetestens))
  }

  // Mit Namen gelten dessen Initialen; ohne Namen die von Hand; „unbekannt“ nur ohne Namen
  const mitName = name !== '' || vorname !== ''
  return {
    ok: true,
    setzen: {
      kennzeichen, name, vorname, beschwerde,
      initialen: mitName ? initialenAus(vorname, name) : (hat(body, 'initialen') || !(txt(bisher.name) || txt(bisher.vorname)) ? initialenSauber(wert('initialen')) : ''),
      unbekannt: !mitName && wahr(wert('unbekannt')),
      alter_wert: alter === '' ? '' : String(Number(alter)), alter_einheit: alter === '' ? '' : einheit as 'jahre' | 'monate',
      alter_geschaetzt: alter !== '' && wahr(wert('alter_geschaetzt')),
      ankunft_angegeben: ankunft,
    },
  }
}

/** Aufnehmen. Ein leerer Body ist gültig („Nur Nummer“). Der Stand beginnt immer mit „wartet“. faelle: alle des Einsatzes. */
export function aufnehmen(o: {
  body: Record<string, unknown>; stelle: { id: string; organization_id: string; einsatz_id: string; plaetze: Platz[] }
  faelle: Partial<SanFall>[]; wer: Wer; jetzt: number
}): Setzen<{ fall: Omit<SanFall, 'id'>; verlauf: VerlaufEintrag }> {
  const { body, stelle, faelle, wer, jetzt } = o
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const { am, nachgetragen } = a.setzen
  const s = stammdatenPruefen(body, {}, am, am - GRENZEN.ANKUNFT_RUECK_H * STUNDE)
  if (s.ok === false) return s
  const stufe = stufeLesen(body.stufe)
  if (txt(body.stufe) !== '' && !stufe) return nein('stufe', 'Diese Dringlichkeitsstufe gibt es nicht.')
  const p = platzPruefen(body.platz_id, '', stelle.plaetze, faelle.filter(f => f.stelle_id === stelle.id))
  if (p.ok === false) return p
  const zeit = pbZeit(am)
  return {
    ok: true,
    setzen: {
      fall: {
        organization_id: stelle.organization_id, einsatz_id: stelle.einsatz_id, stelle_id: stelle.id, nummer: naechsteNummer(faelle),
        ...s.setzen, stufe, stand: 'wartet', platz_id: p.setzen.platz_id, erfasst_am: pbZeit(jetzt),
        // Ohne Netz erfasst: Die Wartezeit beginnt mit der Aufnahme am Gerät, nicht mit dem Übertragen
        ankunft_angegeben: s.setzen.ankunft_angegeben || (nachgetragen ? zeit : ''),
        eingeschaetzt_am: stufe ? zeit : '', letzte_sichtung_am: stufe ? zeit : '', letzte_sichtung_von: '', sichtung_davor: '', behandlung_ab: '',
      } as Omit<SanFall, 'id'>,
      verlauf: eintrag('aufnahme', am, wer, { nach: stufeText(stufe), ...(nachgetragen ? { nachgetragen: true } : {}) }),
    },
  }
}

/** Gemeinsame Sperre: storniert oder Protokoll schon angelegt → nichts mehr ändern. */
export function offen(f: SanFall): { ok: false; grund: string; fehler: string } | null {
  if (f.stand === 'storniert') return nein('storniert', 'Dieser Fall ist storniert.')
  if (txt(f.ueberfuehrt_am)) return nein('abgeschlossen', 'Das Protokoll ist bereits abgeschlossen.')
  return null
}

const NICHT_DA = nein('nicht_da', 'Dieser Fall ist bereits beendet.')
/** Das geht nur mit jemandem, der hier ist: noch draußen oder schon fort? */
export function nichtDa(f: SanFall) {
  return istDraussen(f) ? nein('noch_draussen', 'Der Patient ist noch im Außeneinsatz. Zuerst „Eingetroffen“ eintragen.') : NICHT_DA
}

/** Einschätzen oder neu einschätzen. Die Stufe muss gewählt sein; dieselbe Stufe noch einmal ist eine neue Einschätzung. */
export function einschaetzen(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const neu = stufeInfo(body.stufe)
  if (!neu) return nein('stufe', 'Bitte eine Dringlichkeitsstufe wählen.')
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const { am, nachgetragen } = a.setzen
  if (!istLaufend(f) && !nachgetragen) return NICHT_DA
  const letzte = zeitMs(f.eingeschaetzt_am), gesehen = zeitMs(f.letzte_sichtung_am)
  const gilt = istLaufend(f) && (letzte === null || am >= letzte)
  const fall: Partial<SanFall> = {}
  if (gilt) { fall.stufe = neu.id; fall.eingeschaetzt_am = pbZeit(am) }
  if (istLaufend(f) && (gesehen === null || am >= gesehen)) { fall.letzte_sichtung_am = pbZeit(am); fall.letzte_sichtung_von = ''; fall.sichtung_davor = '' }
  return {
    ok: true,
    setzen: { fall, verlauf: eintrag('einschaetzung', am, wer, { ...(gilt ? { von: stufeText(f.stufe) } : {}), nach: stufeText(neu.id), ...(nachgetragen ? { nachgetragen: true } : {}) }) },
  }
}

/** „Nachgesehen, unverändert“. Wer noch nicht eingeschätzt ist und wartet, braucht zuerst eine Einschätzung. */
export function nachgesehen(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const { am, nachgetragen } = a.setzen
  if (!istLaufend(f) && !nachgetragen) return NICHT_DA
  if (!stufeLesen(f.stufe) && (f.stand === 'wartet' || f.stand === 'transport' || istDraussen(f))) return nein('erst_einschaetzen', 'Ersteinschätzung offen: Bitte zuerst eine Dringlichkeitsstufe wählen.')
  const gesehen = zeitMs(f.letzte_sichtung_am)
  const gilt = istLaufend(f) && (gesehen === null || am >= gesehen)
  return {
    ok: true,
    setzen: {
      fall: gilt ? { letzte_sichtung_am: pbZeit(am), letzte_sichtung_von: wer.id, sichtung_davor: txt(f.letzte_sichtung_am) } : {},
      verlauf: eintrag('nachgesehen', am, wer, nachgetragen ? { nachgetragen: true } : {}),
    },
  }
}

/** Das eigene letzte „Nachgesehen“ zurücknehmen (vertippt), höchstens 10 min lang. Bleibt im Verlauf sichtbar. */
export function nachgesehenZurueck(f: SanFall, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const t = zeitMs(f.letzte_sichtung_am)
  if (!txt(f.letzte_sichtung_von) || t === null) return nein('nichts', 'Es gibt keine Kontrolle zum Zurücknehmen.')
  if (f.letzte_sichtung_von !== wer.id) return nein('fremd', 'Zurücknehmen kann nur, wer die Kontrolle eingetragen hat.')
  if (jetzt - t > GRENZEN.RUECKGAENGIG_MIN * MINUTE) return nein('zu_spaet', `Zurücknehmen ist nur ${GRENZEN.RUECKGAENGIG_MIN} Minuten lang möglich.`)
  return {
    ok: true,
    setzen: { fall: { letzte_sichtung_am: txt(f.sichtung_davor), letzte_sichtung_von: '', sichtung_davor: '' }, verlauf: eintrag('nachgesehen_zurueck', jetzt, wer) },
  }
}

/**
 * Stand ändern, solange der Patient da ist. Mit „In Behandlung“ oder „Beobachtung“ endet die Wartezeit; zurück auf
 * „wartet“ läuft sie wieder ab der Ankunft (vertippt, oder die Behandlung hat doch nicht begonnen).
 */
export function standAendern(f: SanFall, neu: unknown, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!istAnwesend(f)) return nichtDa(f)
  const stand = neu as Stand
  if (ANWESEND.indexOf(stand) < 0) return nein('stand', 'Bitte einen Status wählen. Beendet wird über den Verbleib.')
  if (stand === f.stand) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  const fall: Partial<SanFall> = { stand }
  if (stand === 'wartet') fall.behandlung_ab = ''
  else if (stand !== 'transport' && zeitMs(f.behandlung_ab) === null) fall.behandlung_ab = pbZeit(jetzt)
  return { ok: true, setzen: { fall, verlauf: eintrag('stand', jetzt, wer, { von: standName(f.stand), nach: standName(stand) }) } }
}

export function verlegen(f: SanFall, platzId: unknown, plaetze: Platz[], faelle: Partial<SanFall>[], wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!istAnwesend(f)) return nichtDa(f)
  const p = platzPruefen(platzId, f.id, plaetze, faelle.filter(x => x.stelle_id === f.stelle_id))
  if (p.ok === false) return p
  if (p.setzen.platz_id === txt(f.platz_id)) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  const name = (id: string) => { const x = plaetze.find(y => y.id === id); return x ? x.name : 'ohne Platz' }
  return { ok: true, setzen: { fall: { ...p.setzen, ...(p.setzen.platz_id && txt(f.halt_platz_id) ? { halt_platz_id: '' } : {}) }, verlauf: eintrag('platz', jetzt, wer, { von: name(txt(f.platz_id)), nach: name(p.setzen.platz_id) }) } }
}

/** Zuständigkeit übergeben oder übernehmen. `ziel` ist jemand, der gerade im Dienst steht (prüft der Aufrufer); null: niemand. */
export function zustaendigSetzen(f: SanFall, ziel: Wer | null, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (txt(f.zustaendig) === (ziel ? ziel.id : '')) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  const name = ziel ? einzeilig(ziel.name).slice(0, LAENGEN.PERSON_NAME) : ''
  return {
    ok: true,
    setzen: { fall: { zustaendig: ziel ? ziel.id : '', zustaendig_name: name }, verlauf: eintrag('zustaendig', jetzt, wer, { von: txt(f.zustaendig_name) || 'niemand', nach: name || 'niemand' }) },
  }
}

/** „Ich schließe ab“: Der Nachlauf gilt dann auch dafür. Leitung und ärztliche Leitung übernehmen so offene Fälle. */
export function abschlussUebernehmen(f: SanFall, z: Zugang, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!z.abschliessen || !(z.arbeiten || z.aufsicht)) return nein('recht', 'Übernehmen kann, wer im Dienst steht, dazu Leitung und ärztliche Leitung.')
  if (f.abschluss_durch === wer.id) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  return { ok: true, setzen: { fall: { abschluss_durch: wer.id }, verlauf: eintrag('abschluss_uebernommen', jetzt, wer) } }
}

/** Angaben nachtragen oder berichtigen, auch nach dem Beenden. Der Verlauf nennt nur die Felder, nie die Werte. */
export function angabenAendern(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  // Von draußen steht die Ankunft bei den Zeiten des Weges und wird dort berichtigt (draussen.ts)
  const eingabe = { ...body }
  if (vonDraussen(f)) delete eingabe.ankunft_angegeben
  const s = stammdatenPruefen(eingabe, f, jetzt, ankunftGrenze(f, jetzt))
  if (s.ok === false) return s
  const fall: Record<string, unknown> = {}
  const felder: string[] = []
  for (const k of STAMMFELDER) {
    const neu = (s.setzen as Record<string, unknown>)[k], alt = (f as unknown as Record<string, unknown>)[k]
    if (neu === alt || (neu === '' && !alt) || (neu === false && !alt)) continue
    fall[k] = neu
    if (felder.indexOf(FELD_NAMEN[k]) < 0) felder.push(FELD_NAMEN[k])
  }
  if (!felder.length) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  return { ok: true, setzen: { fall: fall as Partial<SanFall>, verlauf: eintrag('angaben', a.setzen.am, wer, { text: felder.join(', '), ...(a.setzen.nachgetragen ? { nachgetragen: true } : {}) }) } }
}

/**
 * Früheste erlaubte Ankunft beim Berichtigen: 3 Stunden vor der Aufnahme (nicht vor jetzt). Eine schon frühere Ankunft
 * (ohne Netz erfasst) bleibt erlaubt, lässt sich aber nicht Schritt für Schritt weiter nach vorn schieben.
 */
function ankunftGrenze(f: SanFall, jetzt: number): number {
  const grenze = (zeitMs(f.erfasst_am) ?? jetzt) - GRENZEN.ANKUNFT_RUECK_H * STUNDE
  const an = ankunftMs(f)
  return an !== null && an < grenze ? an : grenze
}

/** Notiz im Verlauf (Beobachtung, Absprache), auch nach dem Beenden. Sie lässt sich nicht ändern, nur ergänzen. */
export function notieren(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const text = mehrzeilig(body.text)
  if (!text) return nein('text', 'Bitte etwas eintragen.')
  if (text.length > LAENGEN.NOTIZ) return nein('text', `Eine Notiz hat höchstens ${LAENGEN.NOTIZ} Zeichen.`)
  return { ok: true, setzen: { fall: {}, verlauf: eintrag('notiz', a.setzen.am, wer, { text, ...(a.setzen.nachgetragen ? { nachgetragen: true } : {}) }) } }
}

/**
 * Beenden mit Verbleib, auch draußen (vor Ort versorgt, der Rettungsdienst übernimmt dort). Der Platz ist danach frei.
 * Ohne Netz erfasst gilt die Zeit am Gerät, nie vor der Ankunft oder dem letzten Schritt des Weges.
 */
export function beenden(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!istLaufend(f)) return NICHT_DA
  const v = verbleibPruefen(body, f)
  if (v.ok === false) return v
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const weg = vonDraussen(f) ? wegStand(f) : null
  const ab = vonDraussen(f) ? (weg ? weg.ms : null) : ankunftMs(f)
  const am = Math.min(jetzt, Math.max(a.setzen.am, ab ?? a.setzen.am))
  return {
    ok: true,
    setzen: {
      fall: { stand: 'beendet', stand_davor: f.stand, beendet_am: pbZeit(am), ...v.setzen, ...(txt(f.halt_platz_id) ? { halt_platz_id: '' } : {}) },
      verlauf: eintrag('beendet', am, wer, { von: standName(f.stand), nach: verbleibInfo(v.setzen.verbleib).name, ...(a.setzen.nachgetragen ? { nachgetragen: true } : {}) }),
    },
  }
}

/** Beenden zurücknehmen (der Patient ist noch da oder wieder da), solange das Protokoll offen ist. */
export function beendenZurueck(f: SanFall, plaetze: Platz[], faelle: Partial<SanFall>[], wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (f.stand !== 'beendet') return nein('nicht_beendet', 'Dieser Fall ist nicht beendet.')
  const stand: Stand = istLaufend({ stand: f.stand_davor }) ? f.stand_davor as Stand : 'wartet'
  const frei = platzPruefen(f.platz_id, f.id, plaetze, faelle.filter(x => x.stelle_id === f.stelle_id)).ok
  return {
    ok: true,
    setzen: {
      fall: { stand, stand_davor: '', beendet_am: '', verbleib: '', verbleib_an: '', verbleib_text: '', ...(frei ? {} : { platz_id: '' }) },
      verlauf: eintrag('beenden_zurueck', jetzt, wer, { nach: standName(stand) }),
    },
  }
}

/** Storno: versehentlich oder doppelt angelegt. Mit Angaben in der Doku nur Leitung oder ärztliche Leitung. */
export function stornieren(f: SanFall, grundRoh: unknown, dokuIstLeer: boolean, z: Zugang, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const grund = einzeilig(grundRoh)
  if (!z.leiten && !z.aufsicht) return nein('recht', 'Stornieren dürfen die Leitung der Stelle, Leitung und ärztliche Leitung.')
  if (!dokuIstLeer && !z.aufsicht) return nein('doku', 'Es liegt bereits eine Dokumentation vor. Stornieren dürfen dann nur Leitung und ärztliche Leitung.')
  if (!grund) return nein('grund', 'Bitte einen Grund angeben, zum Beispiel „doppelt angelegt“.')
  if (grund.length > LAENGEN.GRUND) return nein('grund', `Der Grund hat höchstens ${LAENGEN.GRUND} Zeichen.`)
  return { ok: true, setzen: { fall: { stand: 'storniert', storniert_am: pbZeit(jetzt), storno_grund: grund }, verlauf: eintrag('storniert', jetzt, wer, { von: standName(f.stand), text: grund }) } }
}
