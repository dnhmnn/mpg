// Rechnung des Probealarms (nur Supervisor, Owner 10.12.2026), ohne PocketBase: Eingaben prüfen und so aufbereiten,
// wie FE2 sie schickt (Nummer, Stichwort, Fahrzeuge als Text mit Funkrufnamen, Datum TT.MM.JJJJ und Zeit HH:MM in
// deutscher Zeit), damit der Server denselben Verarbeitungsweg nimmt. Ohne Nummer vergibt die Seite „PROBE-…“; eine
// eigene Nummer beginnt wie am Server immer mit „PROBE-“ (probeNummerAus, Durchsicht 11.12.2026). Dazu die Antwort der
// Route GET /api/responda/alarm/probe lesen (probeListeLesen).
// Prüffälle: src/lib/__tests__/einsatzAlarmSeiten.test.ts.
import { probeNummerAus } from '../../lib/einsatzdoku/alarm'
import { einzeilig, txt } from '../../lib/einsatzdoku/text'
import { KENNUNG, LAENGEN, type EdFahrzeug } from '../../lib/einsatzdoku/typen'
import { ausEingabe, berlinTeile, datumBerlin, MINUTE, TAG, uhrzeitBerlin, zeitMs } from '../../lib/einsatzdoku/zeit'

export interface ProbeEingabe {
  organization_id: string
  nummer: string
  stichwort: string
  /** Wie in FE2 (&EINSATZMITTEL_EIGENE&): Funkrufnamen, sonst Namen, getrennt durch Semikolon */
  fahrzeuge: string
  /** TT.MM.JJJJ, deutsche Zeit */
  datum: string
  /** HH:MM, deutsche Zeit */
  zeit: string
}

const zwei = (n: number) => String(n).padStart(2, '0')

/** „PROBE-20261210-1403-K7Q“: Datum und Uhrzeit (deutsche Zeit) und drei Zeichen gegen Gleichstand. */
export function probeNummer(jetzt: number, zufall: () => number = Math.random): string {
  const t = berlinTeile(jetzt)
  const z = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let rest = ''
  for (let i = 0; i < 3; i++) rest += z[Math.floor(zufall() * z.length) % z.length]
  return `PROBE-${t.jahr}${zwei(t.monat)}${zwei(t.tagImMonat)}-${zwei(t.stunde)}${zwei(t.minute)}-${rest}`
}

/** Fahrzeuge wie FE2 sie meldet: Funkrufname, sonst Name; ohne Doppelte. */
export function fahrzeugeText(fahrzeuge: Partial<EdFahrzeug>[]): string {
  const aus: string[] = []
  for (const f of fahrzeuge) {
    const n = einzeilig(f && (f.funkrufname || f.name))
    if (n && !aus.includes(n)) aus.push(n)
  }
  return aus.join('; ')
}

export type ProbeFeld = 'organisation' | 'stichwort' | 'nummer' | 'zeit'

/**
 * Eingaben des Probealarms prüfen: Organisation Pflicht, Stichwort Pflicht (höchstens 60 Zeichen), Nummer höchstens 60
 * Zeichen (leer: „PROBE-…“, sonst mit „PROBE-“ davor), Zeit aus dem Feld (Ortszeit des Geräts) höchstens 10 Minuten in der Zukunft und höchstens
 * 30 Tage zurück; Datum und Uhrzeit dann in deutscher Zeit wie bei FE2.
 */
export function probeEingabe(
  f: { orgId: string; stichwort: string; nummer: string; alarm: string; fahrzeuge: Partial<EdFahrzeug>[] },
  jetzt: number,
  zufall: () => number = Math.random,
): { ok: true; eingabe: ProbeEingabe } | { ok: false; feld: ProbeFeld; fehler: string } {
  if (!/^[a-z0-9]{15}$/.test(txt(f.orgId))) return { ok: false, feld: 'organisation', fehler: 'Bitte die Organisation wählen.' }
  const stichwort = einzeilig(f.stichwort)
  if (!stichwort) return { ok: false, feld: 'stichwort', fehler: 'Bitte ein Stichwort eintragen, etwa „Probe THL 1“.' }
  if (stichwort.length > LAENGEN.STICHWORT) return { ok: false, feld: 'stichwort', fehler: `Das Stichwort ist zu lang (höchstens ${LAENGEN.STICHWORT} Zeichen).` }
  const nummerRoh = einzeilig(f.nummer)
  if (nummerRoh.length > LAENGEN.NUMMER) return { ok: false, feld: 'nummer', fehler: `Die Nummer ist zu lang (höchstens ${LAENGEN.NUMMER} Zeichen).` }
  const iso = txt(f.alarm).trim() ? ausEingabe(f.alarm) : ''
  if (iso === null) return { ok: false, feld: 'zeit', fehler: 'Die Zeit ist kein gültiger Zeitpunkt.' }
  const ms = iso ? zeitMs(iso) : jetzt
  if (ms === null) return { ok: false, feld: 'zeit', fehler: 'Die Zeit ist kein gültiger Zeitpunkt.' }
  if (ms > jetzt + 10 * MINUTE) return { ok: false, feld: 'zeit', fehler: 'Die Zeit liegt in der Zukunft.' }
  if (jetzt - ms > 30 * TAG) return { ok: false, feld: 'zeit', fehler: 'Die Zeit liegt mehr als 30 Tage zurück.' }
  return {
    ok: true,
    eingabe: {
      organization_id: f.orgId,
      nummer: probeNummerAus(nummerRoh) || probeNummer(jetzt, zufall),
      stichwort,
      fahrzeuge: fahrzeugeText(f.fahrzeuge),
      datum: datumBerlin(ms),
      zeit: uhrzeitBerlin(ms),
    },
  }
}

/** Fahrzeug der Organisation, wie die Route es liefert (nur Kennung, Name, Funkrufname). */
export interface ProbeFahrzeug { id: string; name: string; funkrufname: string }

/** Ein Probealarm in der Liste der Route (nie Adresse oder Bericht). */
export interface ProbeEinsatz {
  id: string
  nummer: string
  stichwort: string
  alarm_am: string
  fahrzeuge: ProbeFahrzeug[]
  unbekannt: string[]
  eintraege: number
  fahrten: number
}

const zahlOderNull = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
function fahrzeugLesen(x: unknown): ProbeFahrzeug | null {
  const o = x && typeof x === 'object' ? x as Record<string, unknown> : null
  const id = txt(o && o.id)
  if (!o || !KENNUNG.test(id)) return null
  return { id, name: einzeilig(o.name).slice(0, LAENGEN.FAHRZEUG_NAME), funkrufname: einzeilig(o.funkrufname).slice(0, LAENGEN.FUNKRUFNAME) }
}

/**
 * Antwort von GET /api/responda/alarm/probe?organization_id=… lesen: Fahrzeuge der Organisation (für den Supervisor
 * auch fremder Organisationen, die Sammlungen ließen das nicht zu) und ihre letzten Probealarme. Unbrauchbares fällt weg.
 */
export function probeListeLesen(a: unknown): { fahrzeuge: ProbeFahrzeug[]; einsaetze: ProbeEinsatz[] } {
  const o = a && typeof a === 'object' ? a as Record<string, unknown> : {}
  const fahrzeuge: ProbeFahrzeug[] = []
  for (const x of Array.isArray(o.fahrzeuge) ? o.fahrzeuge : []) {
    const f = fahrzeugLesen(x)
    if (f && !fahrzeuge.some(y => y.id === f.id)) fahrzeuge.push(f)
  }
  const einsaetze: ProbeEinsatz[] = []
  for (const x of Array.isArray(o.einsaetze) ? o.einsaetze : []) {
    const e = x && typeof x === 'object' ? x as Record<string, unknown> : null
    const id = txt(e && e.id)
    if (!e || !KENNUNG.test(id) || einsaetze.some(y => y.id === id)) continue
    einsaetze.push({
      id,
      nummer: einzeilig(e.nummer).slice(0, LAENGEN.NUMMER),
      stichwort: einzeilig(e.stichwort).slice(0, 200),
      alarm_am: txt(e.alarm_am),
      fahrzeuge: (Array.isArray(e.fahrzeuge) ? e.fahrzeuge : []).map(fahrzeugLesen).filter((f): f is ProbeFahrzeug => !!f),
      unbekannt: (Array.isArray(e.unbekannt) ? e.unbekannt : []).filter((u): u is string => typeof u === 'string').map(u => einzeilig(u).slice(0, 80)).filter(Boolean),
      eintraege: zahlOderNull(e.eintraege),
      fahrten: zahlOderNull(e.fahrten),
    })
  }
  return { fahrzeuge, einsaetze }
}
