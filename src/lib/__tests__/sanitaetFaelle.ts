// Zufällige, aber immer gleiche Lagen für den Gleichlauf des Sanitätsdienstes: Name der Funktion und Argumente als
// JSON. Dieselben Fälle laufen durch die Quellen (App) und durch die erzeugte Datei des Servers. „@neueId“ steht für die
// Funktion, die Kennungen vergibt. Erfundene Daten.
import { berlinZuUtc, MINUTE, pbZeit, STUNDE } from '../einsatzdoku/zeit'

export interface Fall { fn: string; args: unknown[] }

export function sanitaetFaelle(anzahl: number, saat = 4711): Fall[] {
  let s = saat
  const z = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
  const aus = <X>(l: readonly X[]): X => l[Math.floor(z() * l.length)]
  const id = (t: string) => (t + '000000000000000').slice(0, 15)
  const ORG = id('orga'), EINSATZ = id('einsatz'), STELLEN = [id('stella'), id('stellb')], PERSONEN = [id('lena'), id('jonas'), id('kim')]
  const PLATZ = [id('l1'), id('l2'), id('s1')]
  const aus3: Fall[] = []
  for (let i = 0; i < anzahl; i++) {
    // Auch über die Zeitumstellung hinweg
    const jetzt = berlinZuUtc(aus(['2027-06-12', '2026-10-25', '2027-03-28', '2027-12-31']), Math.floor(z() * 1440))
    const zeit = (std: number) => aus([pbZeit(jetzt - Math.floor(z() * std * 60) * MINUTE), pbZeit(jetzt - Math.floor(z() * std * 60) * MINUTE), pbZeit(jetzt + Math.floor(z() * 240) * MINUTE), '', 'kaputt'])
    const plaetze = PLATZ.map((p, n) => ({ id: p, name: 'Platz ' + n, bereich: aus(['Zelt A', 'Zelt B']), art: aus(['liege', 'stuhl', 'beobachtung', 'sofa']), gesperrt: z() < 0.2 }))
    const faelle = Array.from({ length: Math.floor(z() * 7) }, (_, n) => ({
      id: id('f' + i + 'x' + n), organization_id: ORG, einsatz_id: EINSATZ, stelle_id: aus(STELLEN), nummer: n + 1, stufe: aus(['', 'rot', 'orange', 'gelb', 'gruen', 'blau', 'lila']),
      stand: aus(['draussen', 'draussen', 'wartet', 'behandlung', 'beobachtung', 'transport', 'beendet', 'storniert']), stand_davor: aus(['', 'wartet', 'behandlung', 'draussen']), platz_id: aus(['', ...PLATZ]), erfasst_am: zeit(5), ankunft_angegeben: aus(['', zeit(5)]),
      eingeschaetzt_am: zeit(3), letzte_sichtung_am: zeit(2), letzte_sichtung_von: aus(['', ...PERSONEN]), sichtung_davor: zeit(3), behandlung_ab: aus(['', zeit(2)]), beendet_am: zeit(30), storniert_am: zeit(30),
      ueberfuehrt_am: aus(['', '', zeit(900)]), zustaendig: aus(['', ...PERSONEN]), zustaendig_name: aus(['', 'Jonas Weber']), abschluss_durch: aus(['', ...PERSONEN]), kennzeichen: aus(['', 'A-17', 'a 17', 'Ü 4']),
      vorname: aus(['', 'Erika', 'özlem']), name: aus(['', 'Mustermann', 'ßtest', 'Ω']), initialen: aus(['', 'E. M.', 'Ö. M.']), unbekannt: z() < 0.2, alter_wert: aus(['', '8', '17', '34', 'alt']),
      alter_einheit: aus(['', 'jahre', 'monate']), alter_geschaetzt: z() < 0.3, beschwerde: aus(['', 'Sturz']),
      los_am: aus(['', zeit(3)]), patient_am: aus(['', zeit(3)]), unterwegs_am: aus(['', zeit(2)]), angekommen_am: aus(['', zeit(1)]), ort: aus(['', 'Bühne 2']), ort_genau: aus(['', 'links']),
      trupp: aus(['', '[]', [{ id: PERSONEN[0], name: 'Lena Berger' }], JSON.stringify([{ id: PERSONEN[1], name: 'Jonas Weber' }, { id: '' }, 3])]), halt_platz_id: aus(['', ...PLATZ]), verbleib: aus(['', 'rettungsdienst']),
    }))
    const zahl = (max: number) => aus([null, '', 0, 5, String(Math.floor(z() * max)), Math.floor(z() * max), 'x', 1.5])
    const zeiten = (voll: boolean, max: number) => Object.fromEntries(['rot', 'orange', 'gelb', 'gruen', 'blau'].map(k => [k, voll ? 5 + Math.floor(z() * max) : zahl(500)]))
    const werte = (voll: boolean) => ({ ziel: zeiten(voll, 200), takt: zeiten(voll, 100), erst: voll ? 10 : zahl(70), behandlung: voll ? 20 : zahl(300), beobachtung: voll ? 30 : zahl(300), manv: voll ? 3 : zahl(9), manv_text: aus(['', 'Leitung rufen']) })
    const W = werte(true)
    const stellen = STELLEN.map((sid, n) => ({ id: sid, organization_id: ORG, einsatz_id: EINSATZ, name: 'UHS ' + n, status: aus(['offen', 'offen', 'beendet']), von: zeit(30), bis: zeit(20), beendet_am: zeit(20), plaetze }))
    const konto = { id: aus(PERSONEN), organization_id: ORG, role: aus(['sanitaeter', 'sanitaeter', 'admin', 'teilnehmer']), supervisor: z() < 0.1, disabled: z() < 0.05, expires_at: aus(['', '', zeit(10)]), permissions: aus([{}, { einsaetze: true }, '{"patienten":true}']), temp_permissions: { patienten: { until: zeit(5) } } }
    const eintraege = Array.from({ length: Math.floor(z() * 3) }, (_, n) => ({ id: id('e' + n), organization_id: ORG, einsatz_id: EINSATZ, user_id: aus([konto.id, ...PERSONEN]), rolle: aus(['helfer', 'leitung']), status: aus(['aktiv', 'aktiv', 'angefragt', 'ausgetragen', 'entzogen', 'abgelehnt']), wirksam_ab: zeit(20), bestaetigt_von: aus([PERSONEN[2], '']), bestaetigt_als: aus(['fuehrung', 'admin', 'leitung', '']), ausgetragen_am: zeit(20) }))
    const person = { id: konto.id, organization_id: ORG, supervisor: false, leitung: z() < 0.2, fuehrung: z() < 0.3, aerztlich: z() < 0.2 }
    const einsatz = { id: EINSATZ, organization_id: ORG, status: aus(['aktiv', 'aktiv', 'aktiv', 'abgeschlossen']), herkunft: aus(['hand', 'hand', 'probe']) }
    const zugang = { tafel: true, namen: true, arbeiten: z() < 0.7, leiten: z() < 0.5, verwalten: z() < 0.3, aufsicht: z() < 0.3, abschliessen: z() < 0.8, nachlauf: faelle.slice(0, 1).map(f => f.id), nachlaufMehr: 0, nachlaufBis: null, grund: '' }
    const wer = { id: konto.id, name: ' Lena  Berger ' }
    const f = faelle[0] || { stand: 'wartet', erfasst_am: zeit(1) }
    const body = { stufe: aus(['', 'rot', 'gelb', 'lila']), am: aus(['', zeit(30)]), platz_id: aus(['', ...PLATZ, id('weg')]), vorname: aus(['', 'erika']), name: aus(['', 'Muster']), initialen: aus(['', 'em', 'Ö.ß']), unbekannt: aus([true, 'true', false]), alter_wert: aus(['', 8, '034', '200', 'x']), alter_einheit: aus(['', 'jahre', 'monate', 'tage']), alter_geschaetzt: z() < 0.5, beschwerde: aus(['', ' Sturz  Knie ']), kennzeichen: aus(['', 'A-17']), ankunft_angegeben: aus(['', zeit(4)]), verbleib: aus(['entlassen', 'abgelehnt', 'sorgeberechtigte', 'rettungsdienst', 'x']), verbleib_an: aus(['', 'Mutter']), verbleib_text: aus(['', 'aufgeklärt\r\nabgelehnt']), rolle: aus(['', 'helfer', 'leitung']), wirksam_ab: zeit(3), bis: zeit(4), von: zeit(3), plaetze, draussen: aus(['los', 'patient', 'x', '']), zeit: aus(['los', 'patient', 'unterwegs', 'angekommen', 'x']), um: aus(['', zeit(3)]), ort: aus(['', ' Eingang  Nord ', 'x'.repeat(50)]), trupp: aus([[], [PERSONEN[0], PERSONEN[2]], [konto.id, id('fremd')]]) }
    const einst = { gueltig: aus([null, { werte: W, bestaetigt_von: 'x', bestaetigt_name: '', bestaetigt_am: pbZeit(jetzt) }]), entwurf: aus([null, werte(false)]) }
    const e = eintraege[0]
    const dazu = (fn: string, ...args: unknown[]) => { aus3.push({ fn, args }) }
    dazu('wertePruefen', werte(z() < 0.3))
    dazu('einstellungenLesen', aus([einst, JSON.stringify(einst)]))
    dazu('einstellungenSpeichern', { gueltig: null, entwurf: null }, { werte: werte(z() < 0.6), bestaetigen: z() < 0.6 }, wer, jetzt)
    dazu('auffaellig', W)
    dazu('tafel', stellen[0], faelle, W, jetzt)
    dazu('personAus', konto, jetzt)
    dazu('zugangVon', { person: aus([person, person, null]), modul: z() < 0.95, einsatz, eintraege, stellen, faelle, jetzt })
    dazu('zuUeberfuehren', stellen[0], faelle, jetzt + Math.floor(z() * 60) * STUNDE)
    dazu('erinnerung', f, W, jetzt)
    dazu('zielStand', f, W, jetzt)
    dazu('aufnehmen', { body, stelle: stellen[0], faelle, wer, jetzt })
    dazu('einschaetzen', f, body, wer, jetzt)
    dazu('nachgesehen', f, body, wer, jetzt)
    dazu('nachgesehenZurueck', f, wer, jetzt)
    dazu('standAendern', f, aus(['wartet', 'behandlung', 'beobachtung', 'transport', 'beendet']), wer, jetzt)
    dazu('verlegen', f, body.platz_id, plaetze, faelle, wer, jetzt)
    dazu('angabenAendern', f, body, wer, jetzt)
    dazu('beenden', f, body, wer, jetzt)
    dazu('beginnen', { body, stelle: stellen[0], dienst: eintraege, faelle, wer, jetzt })
    dazu('zeitMelden', f, body, wer, jetzt)
    dazu('angekommen', f, body, plaetze, faelle, wer, jetzt)
    dazu('zeitBerichtigen', f, body, wer, jetzt)
    dazu('ortTruppAendern', f, body, eintraege, wer, jetzt)
    dazu('freihalten', f, body, plaetze, faelle, wer, jetzt)
    dazu('stelleWechseln', { organization_id: ORG, einsatz_id: EINSATZ, stelle_id: STELLEN[0], ...f }, aus([stellen[1], stellen[0], null]), stellen[0], faelle, wer, jetzt)
    dazu('stelleBeenden', stellen[0], faelle, { ...zugang, leiten: true }, jetzt)
    dazu('fallFuerGeraet', f)
    dazu('ortePruefen', aus([['Bühne 1', ' bühne 1'], ['Bühne 1', '', 'Eingang'], 'x', ['x'.repeat(41)]]))
    dazu('orteLesen', aus(['["Bühne 1","","bühne 1"]', '', null, [1, 'B']]))
    dazu('zeitenNachziehen', { zeit_abfahrt: '10:00', zeit_uebernahme: '09:00' }, { zeit_abfahrt: '10:00', zeit_uebernahme: aus(['09:00', '08:00']) }, { zeit_abfahrt: aus(['', '10:01', '10:00']), zeit_uebernahme: '09:05' })
    dazu('beendenZurueck', f, plaetze, faelle, wer, jetzt)
    dazu('stornieren', f, aus(['', 'doppelt']), z() < 0.5, zugang, wer, jetzt)
    dazu('aehnlicheFaelle', body, faelle, jetzt)
    dazu('vorbelegungAus', f, { nummer: 'S 1' })
    dazu('dokuLeer', { name: aus(['', 'Muster']), hf: aus(['', '80']), massnahmen: [] }, { name: 'Muster' })
    dazu('stelleEroeffnen', { body: { ...body, name: aus(['UHS', '']) }, person, einsatz, einstellungen: einst, neueId: '@neueId', jetzt })
    dazu('endeAendern', stellen[0], zeit(1), zugang, jetzt)
    dazu('endeHinweis', stellen[0], faelle, jetzt)
    dazu('plaetzeAendern', plaetze, plaetze.slice(1), faelle, '@neueId')
    dazu('fallAnsicht', { ...f, stelle_id: STELLEN[0], nummer: 1 }, plaetze, faelle, W, jetzt)
    dazu('notieren', f, { ...body, text: body.verbleib_text }, wer, jetzt)
    dazu('bildschirmGilt', { bildschirm: { id: 'b', organization_id: ORG, einsatz_id: EINSATZ, stelle_id: STELLEN[0], name: '', status: aus(['gekoppelt', 'gekoppelt', 'wartet']) }, stelle: stellen[0], einsatz, modul: z() < 0.9, faelle, jetzt })
    const doku = { name: aus(['', 'Muster']), hf: aus(['', '80']), gebdatum: aus(['', '1990-01-01']), einsatz_nr: 'x', signature: 'y' }
    dazu('protokollWerte', { werte: doku, vorbelegt: { vorname: 'Erika', name: 'Mustermann', alter_wert: '34' }, einsatzNummer: ' S  1 ', signature: aus(['', 'data:image/png;base64,AA']) })
    dazu('dokuWertePruefen', aus([doku, null, []]))
    dazu('sanitaetSchluessel', { fall: f, stelle: stellen[0], verlauf: [{ art: 'notiz', am: zeit(1), person_name: 'Kim', text: 'ruhig' }], geschrieben: [{ id: 'x', name: 'Kim', am: '' }, ...eintraege.map(d => ({ id: d.user_id, name: 'Anna', am: '' }))], dienst: eintraege, abschluss: { art: 'server', am: zeit(1), ohneVerbleib: z() < 0.5 } })
    dazu('codeSauber', aus(['abcd-efgh', 'ABCDEFG0', 'xy']))
    if (e) {
      dazu('eintragen', { body, ziel: person, zielName: 'Jonas', bisher: aus([null, e]), person, zugang, jetzt })
      dazu('austragen', { eintrag: e, art: aus(['normal', 'entzogen']), liste: eintraege, faelle, stelleOffen: z() < 0.5, person, zugang, jetzt })
      dazu('rolleAendern', { eintrag: e, rolle: body.rolle, liste: eintraege, stelleOffen: z() < 0.5, person, zugang, jetzt })
    }
  }
  return aus3
}

/** Einen Fall rechnen; „@neueId“ wird zur Funktion, NaN und undefined bleiben sichtbar. */
export function rechne(modul: Record<string, unknown>, f: Fall): string {
  let n = 0
  const neueId = () => 'neu' + String(++n).padStart(12, '0')
  const args = (JSON.parse(JSON.stringify(f.args)) as unknown[]).map(a => {
    if (a === '@neueId') return neueId
    if (a && typeof a === 'object' && (a as { neueId?: unknown }).neueId === '@neueId') (a as { neueId: unknown }).neueId = neueId
    return a
  })
  const x = (modul[f.fn] as (...a: unknown[]) => unknown)(...args)
  return JSON.stringify(x === undefined ? null : x, (_k, v) => (typeof v === 'number' && !isFinite(v) ? '__' + v + '__' : v === undefined ? '__leer__' : v))
}
