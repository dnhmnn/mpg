// Außeneinsatz (Owner, 26.12.2026): Mit „Wir gehen los“ beginnt das Protokoll, lange bevor der Patient in der
// Behandlungsstelle ist. Es ist derselbe Fall und dasselbe eine Protokoll wie sonst; es beginnt nur früher.
//
// - Vier Zeiten: Ausgerückt, Beim Patienten, Transportbeginn, Eingetroffen. Ein Tipp füllt nur eine leere Zeit und nimmt
//   niemandem etwas weg; zwei Geräte dürfen dasselbe melden, die erste Zeit gilt. Berichtigen steht im Verlauf mit
//   vorher und nachher.
// - Ein Tipp vom Weg darf auch spät ankommen (ohne Netz): Er füllt seine Zeit, ändert aber keinen neueren Stand.
// - Freihalten ist ein Vermerk, keine Sperre: Belegen geht trotzdem.
// - Die Behandlungsstelle wechselt nur, wer noch draußen ist; Nummer, Protokoll und Verlauf bleiben.
// - Responda ruft niemanden und schlägt keine Stufe vor.

import { einzeilig, hat, txt } from '../einsatzdoku/text'
import type { Setzen } from '../einsatzdoku/typen'
import { pbZeit, uhrzeitBerlin, zeitMs, MINUTE, STUNDE } from '../einsatzdoku/zeit'
import { amLesen, eintrag, naechsteNummer, nein, nichtDa, offen, type Schritt } from './fall'
import { istAnwesend, istDraussen, vonDraussen } from './fristen'
import { platzPruefen } from './plaetze'
import { GRENZEN, LAENGEN, type ListenEintrag, type Platz, type SanFall, type SanStelle, type VerlaufEintrag, type Wer } from './typen'
import { gehaltenFuer, platzName, truppLesen, WEG } from './weg'
import { eintragGilt, stelleOffen } from './zugang'

const NICHT_DRAUSSEN = nein('nicht_draussen', 'Der Außeneinsatz ist bereits beendet.')
const NACH = { nachgetragen: true }

function ortPruefen(body: Record<string, unknown>, bisher: Partial<SanFall>): Setzen<{ ort: string; ort_genau: string }> {
  const ort = einzeilig(hat(body, 'ort') ? body.ort : bisher.ort), genau = einzeilig(hat(body, 'ort_genau') ? body.ort_genau : bisher.ort_genau)
  if (ort.length > LAENGEN.ORT) return nein('ort', `Der Ort hat höchstens ${LAENGEN.ORT} Zeichen. Alles Weitere gehört zu „Nähere Angabe“.`)
  if (genau.length > LAENGEN.ORT_GENAU) return nein('ort_genau', `„Nähere Angabe“ hat höchstens ${LAENGEN.ORT_GENAU} Zeichen.`)
  return { ok: true, setzen: { ort, ort_genau: genau } }
}

/**
 * Kennungen zu Personen aus der Dienstliste. Wer schon im Trupp steht, bleibt es auch nach dem Austragen. streng: Eine
 * unbekannte Person ist ein Fehler; beim Losgehen fällt sie nur weg, denn daran darf der Beginn nie scheitern.
 */
export function truppAuswahl(roh: unknown, dienst: ListenEintrag[], bisher: Wer[], streng: boolean, jetzt: number): Setzen<Wer[]> {
  const aus: Wer[] = []
  for (const x of Array.isArray(roh) ? roh : []) {
    const id = txt(x)
    if (!id || aus.some(p => p.id === id)) continue
    const d = dienst.find(e => e.user_id === id && eintragGilt(e, jetzt)), alt = bisher.find(p => p.id === id)
    if (d) aus.push({ id, name: einzeilig(d.name).slice(0, LAENGEN.PERSON_NAME) })
    else if (alt) aus.push(alt)
    else if (streng) return nein('trupp', 'Eine Person aus dem Trupp ist derzeit nicht im Dienst.')
  }
  if (aus.length > GRENZEN.TRUPP_MAX) return streng ? nein('trupp', `Höchstens ${GRENZEN.TRUPP_MAX} Personen im Trupp.`) : { ok: true, setzen: aus.slice(0, GRENZEN.TRUPP_MAX) }
  return { ok: true, setzen: aus }
}

/** Beginnen: „Wir gehen los“ oder „Wir sind schon beim Patienten“. Pflicht ist nur der Tipp, Ort und Trupp gehen später. */
export function beginnen(o: {
  body: Record<string, unknown>; stelle: { id: string; organization_id: string; einsatz_id: string }; dienst: ListenEintrag[]
  faelle: Partial<SanFall>[]; wer: Wer; jetzt: number
}): Setzen<{ fall: Omit<SanFall, 'id'>; verlauf: VerlaufEintrag }> {
  const { body, stelle, wer, jetzt } = o
  const w = body.draussen === 'los' ? WEG[0] : body.draussen === 'patient' ? WEG[1] : null
  if (!w) return nein('draussen', 'Bitte „Trupp rückt aus“ oder „Bereits beim Patienten“ wählen.')
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const p = ortPruefen(body, {})
  if (p.ok === false) return p
  const t = truppAuswahl(body.trupp, o.dienst, [], false, jetzt)
  if (t.ok === false) return t
  return {
    ok: true,
    setzen: {
      fall: {
        organization_id: stelle.organization_id, einsatz_id: stelle.einsatz_id, stelle_id: stelle.id, nummer: naechsteNummer(o.faelle), stufe: '', stand: 'draussen', platz_id: '',
        erfasst_am: pbZeit(jetzt), [w.feld]: pbZeit(a.setzen.am), ...p.setzen, trupp: t.setzen, halt_platz_id: '',
      } as Omit<SanFall, 'id'>,
      verlauf: eintrag('beginn_draussen', a.setzen.am, wer, { nach: w.name, ...(p.setzen.ort ? { text: p.setzen.ort } : {}), ...(a.setzen.nachgetragen ? NACH : {}) }),
    },
  }
}

/** So weit darf eine Zeit gehen: zwischen den schon gemeldeten davor und danach */
function dazwischen(f: SanFall, i: number, t: number): number {
  let am = t
  for (let k = 0; k < i; k++) { const x = zeitMs(f[WEG[k].feld]); if (x !== null && x > am) am = x }
  for (let k = WEG.length - 1; k > i; k--) { const x = zeitMs(f[WEG[k].feld]); if (x !== null && x < am) am = x }
  return am
}

/** Ein Tipp von unterwegs: „Beim Patienten“ oder „Transportbeginn“. Nur eine leere Zeit wird gefüllt. */
export function zeitMelden(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const i = WEG.findIndex(w => w.id === body.zeit)
  if (i !== 1 && i !== 2) return nein('zeit', 'Bitte „Beim Patienten“ oder „Transportbeginn“ wählen.')
  if (!vonDraussen(f)) return NICHT_DRAUSSEN
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const { am, nachgetragen } = a.setzen, da = zeitMs(f[WEG[i].feld]), rest = nachgetragen ? NACH : {}
  if (!nachgetragen && da !== null) return nein('gleich', `„${WEG[i].name}“ ist bereits eingetragen: ${uhrzeitBerlin(da)} Uhr.`)
  if (!nachgetragen && !istDraussen(f)) return NICHT_DRAUSSEN
  if (da !== null) return { ok: true, setzen: { fall: {}, verlauf: eintrag('weg', am, wer, { nach: WEG[i].name, text: `Es gilt die bereits eingetragene Zeit: ${uhrzeitBerlin(da)} Uhr.`, ...rest }) } }
  const gilt = dazwischen(f, i, am)
  return { ok: true, setzen: { fall: { [WEG[i].feld]: pbZeit(gilt) }, verlauf: eintrag('weg', gilt, wer, { nach: WEG[i].name, ...rest }) } }
}

/**
 * Eingetroffen: Ab jetzt ist der Patient hier und wartet, auch wenn er gleich auf einen Platz kommt. Ohne Platz (ohne Netz
 * immer) bleibt ein freigehaltener für ihn stehen, bis ihn jemand dorthin legt.
 */
export function angekommen(f: SanFall, body: Record<string, unknown>, plaetze: Platz[], faelle: Partial<SanFall>[], wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!vonDraussen(f)) return NICHT_DRAUSSEN
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const { am, nachgetragen } = a.setzen, rest = nachgetragen ? NACH : {}
  if (!istDraussen(f)) {
    // Jemand anderes hat es schon gemeldet oder den Fall draußen beendet: Der späte Tipp steht nur im Verlauf
    if (nachgetragen) return { ok: true, setzen: { fall: {}, verlauf: eintrag('angekommen', am, wer, { text: 'Bereits eingetragen.', ...rest }) } }
    return istAnwesend(f) ? nein('gleich', 'Die Ankunft des Patienten ist bereits eingetragen.') : NICHT_DRAUSSEN
  }
  const p = platzPruefen(body.platz_id, f.id, plaetze, faelle.filter(x => x.stelle_id === f.stelle_id))
  if (p.ok === false) return p
  const gilt = dazwischen(f, 3, am), platz = p.setzen.platz_id
  return {
    ok: true,
    setzen: {
      fall: { stand: 'wartet', angekommen_am: pbZeit(gilt), platz_id: platz, ...(platz ? { halt_platz_id: '' } : {}) },
      verlauf: eintrag('angekommen', gilt, wer, { nach: platz ? platzName(platz, plaetze, '') : '', ...rest }),
    },
  }
}

/**
 * Eine Zeit berichtigen, nachtragen oder (leer) entfernen, bis das Protokoll abgeschlossen ist. Die Reihenfolge des
 * Weges bleibt gewahrt. „Eingetroffen“ entfernen heißt: Der Patient ist doch noch draußen (vertippt), nur solange hier
 * noch keine Behandlung begonnen hat.
 */
export function zeitBerichtigen(f: SanFall, body: Record<string, unknown>, wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!vonDraussen(f)) return NICHT_DRAUSSEN
  const i = WEG.findIndex(w => w.id === body.zeit)
  if (i < 0) return nein('zeit', 'Diese Zeit gibt es nicht.')
  const w = WEG[i], alt = zeitMs(f[w.feld]), hier = w.id === 'angekommen'
  if (hier && alt === null) return nein('nicht_da', 'Zuerst „Eingetroffen“ eintragen, dann lässt sich die Zeit berichtigen.')
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const rest = { text: w.name, von: alt === null ? 'noch offen' : uhrzeitBerlin(alt), ...(a.setzen.nachgetragen ? NACH : {}) }

  if (txt(body.um).trim() === '') {
    if (alt === null) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
    if (hier) {
      if (f.stand !== 'wartet' || zeitMs(f.behandlung_ab) !== null) return nein('in_behandlung', 'Entfernen ist nur möglich, solange der Patient im Wartebereich ist. Die Uhrzeit lässt sich berichtigen.')
      return { ok: true, setzen: { fall: { stand: 'draussen', angekommen_am: '', platz_id: '' }, verlauf: eintrag('zeit_berichtigt', a.setzen.am, wer, { ...rest, nach: 'entfernt, wieder im Außeneinsatz' }) } }
    }
    if (i < 2 && zeitMs(f[WEG[1 - i].feld]) === null) return nein('zeit_beginn', 'Der Beginn muss stehen bleiben. Bitte die Uhrzeit berichtigen.')
    return { ok: true, setzen: { fall: { [w.feld]: '' }, verlauf: eintrag('zeit_berichtigt', a.setzen.am, wer, { ...rest, nach: 'entfernt' }) } }
  }

  const t = zeitMs(body.um)
  if (t === null) return nein('um', 'Die Uhrzeit ist nicht lesbar.')
  if (t > jetzt + GRENZEN.UHR_VOR_MIN * MINUTE) return nein('um', 'Die Uhrzeit liegt in der Zukunft.')
  if (t < (zeitMs(f.erfasst_am) ?? jetzt) - GRENZEN.NACHTRAG_H * STUNDE) return nein('um', `Höchstens ${GRENZEN.NACHTRAG_H} Stunden vor dem Beginn.`)
  if (alt !== null && Math.floor(alt / MINUTE) === Math.floor(t / MINUTE)) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  // Verglichen wird auf die Minute: Eingetippt werden nur Stunde und Minute, die gemeldeten Zeiten haben Sekunden
  for (let k = 0; k < WEG.length; k++) {
    const x = zeitMs(f[WEG[k].feld])
    if (x === null || k === i) continue
    if (k < i && t < Math.floor(x / MINUTE) * MINUTE) return nein('um', `Das liegt vor „${WEG[k].name}“ (${uhrzeitBerlin(x)}).`)
    if (k > i && Math.floor(t / MINUTE) > Math.floor(x / MINUTE)) return nein('um', `Das liegt nach „${WEG[k].name}“ (${uhrzeitBerlin(x)}).`)
  }
  const ende = zeitMs(f.beendet_am), beh = zeitMs(f.behandlung_ab)
  if (ende !== null && Math.floor(t / MINUTE) > Math.floor(ende / MINUTE)) return nein('um', `Das liegt nach dem Ende (${uhrzeitBerlin(ende)}).`)
  if (beh !== null && Math.floor(t / MINUTE) > Math.floor(beh / MINUTE)) return nein('um', `Das liegt nach dem Beginn der Behandlung (${uhrzeitBerlin(beh)}).`)
  const neu = Math.min(t, jetzt)
  return { ok: true, setzen: { fall: { [w.feld]: pbZeit(dazwischen(f, i, neu)) }, verlauf: eintrag('zeit_berichtigt', a.setzen.am, wer, { ...rest, nach: uhrzeitBerlin(neu) }) } }
}

const ortText = (ort: string, genau: string) => [ort, genau].filter(Boolean).join(', ')

/** Ort und Trupp nachtragen oder ändern. dienst: die Dienstliste, aus der der Trupp kommt. */
export function ortTruppAendern(f: SanFall, body: Record<string, unknown>, dienst: ListenEintrag[], wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!vonDraussen(f)) return NICHT_DRAUSSEN
  const a = amLesen(body.am, jetzt)
  if (a.ok === false) return a
  const p = ortPruefen(body, f)
  if (p.ok === false) return p
  const bisher = truppLesen(f.trupp)
  const t = hat(body, 'trupp') ? truppAuswahl(body.trupp, dienst, bisher, true, jetzt) : { ok: true as const, setzen: bisher }
  if (t.ok === false) return t
  const fall: Partial<SanFall> = {}, was: string[] = []
  if (p.setzen.ort !== txt(f.ort) || p.setzen.ort_genau !== txt(f.ort_genau)) {
    fall.ort = p.setzen.ort; fall.ort_genau = p.setzen.ort_genau
    was.push(`Ort: ${ortText(p.setzen.ort, p.setzen.ort_genau) || 'ohne Angabe'}`)
  }
  if (t.setzen.map(x => x.id).sort().join() !== bisher.map(x => x.id).sort().join()) {
    fall.trupp = t.setzen
    was.push(`Trupp: ${t.setzen.map(x => x.name).filter(Boolean).join(', ') || 'niemand eingetragen'}`)
  }
  if (!was.length) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  return { ok: true, setzen: { fall, verlauf: eintrag('ort_trupp', a.setzen.am, wer, { text: was.join('. '), ...(a.setzen.nachgetragen ? NACH : {}) }) } }
}

/** Einen Platz für jemanden draußen vormerken; leer nimmt den Vermerk weg. Belegt oder schon für jemand anderen: nein. */
export function freihalten(f: SanFall, body: Record<string, unknown>, plaetze: Platz[], faelle: Partial<SanFall>[], wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  const id = txt(body.platz_id), alt = txt(f.halt_platz_id)
  if (id === alt) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  if (id === '') return { ok: true, setzen: { fall: { halt_platz_id: '' }, verlauf: eintrag('freihalten', jetzt, wer, { von: platzName(alt, plaetze, 'Platz'), nach: '' }) } }
  if (!istDraussen(f)) return NICHT_DRAUSSEN
  const hier = faelle.filter(x => x.stelle_id === f.stelle_id)
  const p = platzPruefen(id, f.id, plaetze, hier)
  if (p.ok === false) return p
  const andere = gehaltenFuer(id, hier.filter(x => x.id !== f.id))
  if (andere) return nein('platz_gehalten', `${platzName(id, plaetze, 'Der Platz')} ist bereits für Nr. ${andere.nummer} freigehalten.`)
  return { ok: true, setzen: { fall: { halt_platz_id: id }, verlauf: eintrag('freihalten', jetzt, wer, { ...(alt ? { von: platzName(alt, plaetze, 'Platz') } : {}), nach: platzName(id, plaetze, '') }) } }
}

/** Kommt doch in eine andere Behandlungsstelle desselben Dienstes. alle: die Fälle des ganzen Einsatzes. */
export function stelleWechseln(f: SanFall, ziel: SanStelle | null, von: SanStelle, alle: SanFall[], wer: Wer, jetzt: number): Setzen<Schritt> {
  const zu = offen(f)
  if (zu) return zu
  if (!istDraussen(f)) return istAnwesend(f) ? nein('nicht_draussen', 'Der Patient ist bereits in der Behandlungsstelle. Zur Übergabe bitte beenden mit „An eine andere Behandlungsstelle“.') : nichtDa(f)
  if (!ziel || ziel.einsatz_id !== f.einsatz_id || ziel.organization_id !== f.organization_id) return nein('stelle', 'Diese Behandlungsstelle gibt es in diesem Dienst nicht.')
  if (ziel.id === f.stelle_id) return nein('gleich', 'Keine Änderung gegenüber dem bisherigen Stand.')
  if (!stelleOffen(ziel, alle, jetzt)) return nein('stelle_zu', `${ziel.name} ist nicht mehr offen.`)
  const belegt = alle.some(x => x.id !== f.id && x.stelle_id === ziel.id && x.nummer === f.nummer)
  return {
    ok: true,
    setzen: { fall: { stelle_id: ziel.id, halt_platz_id: '', platz_id: '', ...(belegt ? { nummer: naechsteNummer(alle) } : {}) }, verlauf: eintrag('stelle_gewechselt', jetzt, wer, { von: von.name, nach: ziel.name }) },
  }
}
