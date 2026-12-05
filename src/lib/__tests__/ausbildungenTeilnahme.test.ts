// Prüffälle zu src/lib/ausbildungen/teilnahme.ts (Owner, 03.12.2026, Entscheidung 1: Mitglieder ohne
// Rollenwechsel; Durchsicht: „Verknüpfen macht aus einem Mitgliedskonto eine Teilnehmerin“, „Erzeugte
// Anmeldeadresse aus dem Namen: Bei Leerzeichen im Namen scheitert das Anlegen“).
import { describe, expect, it } from 'vitest'
import {
  anzeigeName, darfKontoLoeschen, emailGueltig, entfernenArt, teilnahmenEntfernenFrage, teilnahmenEntfernenPlan, istMitglied, istTeilnehmerKonto, kontoAktiv, lernbarRechte,
  namensTeile, teilnehmerKontoAenderung, teilnehmerKontoNeu, vollerName, waehlbarePersonen, type Konto, type TeilnehmerFormular,
} from '../ausbildungen/teilnahme'

const JETZT = Date.UTC(2026, 11, 3, 12)
const k = (id: string, teil: Partial<Konto> = {}): Konto => ({ id, name: id, email: `${id}@example.org`, organization_id: 'org1', ...teil })
const form = (teil: Partial<TeilnehmerFormular> = {}): TeilnehmerFormular => ({
  vorname: 'Lena', nachname: 'Berger', email: '', telefon: '', whatsapp: '', ausbildung_typ: '', notizen: '', lernbar_zugang_aktiv: false, ...teil,
})

describe('Mitglied oder Teilnehmer-Konto', () => {
  it('jede Rolle außer „teilnehmer“ ist ein Mitglied, auch ohne Rolle und eigene Rollen', () => {
    for (const role of ['admin', 'benutzer', 'fuehrung', 'medizin', 'mpg', 'lager', 'ausbildung', 'qm', 'eigen_ab12cd34', '', undefined, null]) {
      expect(istMitglied(k('x', { role }))).toBe(true)
      expect(istTeilnehmerKonto(k('x', { role }))).toBe(false)
    }
  })
  it('Teilnehmer-Konto: role teilnehmer, eingeschleuste Zusatzrollen ändern nichts', () => {
    expect(istTeilnehmerKonto(k('x', { role: 'teilnehmer' }))).toBe(true)
    expect(istTeilnehmerKonto(k('x', { role: 'teilnehmer', zusatzrollen: ['admin'] }))).toBe(true)
    expect(istMitglied(k('x', { role: 'teilnehmer' }))).toBe(false)
    expect(istMitglied(null)).toBe(false)
    expect(istTeilnehmerKonto(undefined)).toBe(false)
  })
})

describe('waehlbarePersonen', () => {
  const konten: Konto[] = [
    k('m1', { name: 'Max Mustermann', role: 'benutzer' }),
    k('l1', { name: 'Lena Berger', role: 'admin' }),
    k('t1', { name: 'Anna Maria von Berg', role: 'teilnehmer' }),
    k('g1', { name: 'Gesa Gesperrt', role: 'benutzer', disabled: true }),
    k('a1', { name: 'Abgelaufen Alt', role: 'teilnehmer', expires_at: '2026-11-30 00:00:00.000Z' }),
    k('z1', { name: 'Zukunft Zeit', role: 'teilnehmer', expires_at: '2027-01-31 00:00:00.000Z' }),
    k('f1', { name: 'Fremde Person', role: 'benutzer', organization_id: 'org2' }),
    k('m1', { name: 'Max Doppelt', role: 'benutzer' }),
    k('o1', { name: '', email: 'ohne-email-abc@kein-email.intern', contact_email: '', role: 'benutzer' }),
  ]
  it('aktive Mitglieder und Teilnehmer-Konten der Organisation, nach Namen sortiert, ohne Doppelte', () => {
    const p = waehlbarePersonen(konten, { jetzt: JETZT, organisationId: 'org1' })
    expect(p.map(x => x.id)).toEqual(['t1', 'l1', 'm1', 'o1', 'z1'])
    expect(p.find(x => x.id === 'm1')).toEqual({ id: 'm1', name: 'Max Mustermann', vorname: 'Max', nachname: 'Mustermann', art: 'mitglied' })
    expect(p.find(x => x.id === 't1')).toMatchObject({ vorname: 'Anna', nachname: 'Maria von Berg', art: 'teilnehmer' })
    expect(p.find(x => x.id === 'l1')?.art).toBe('mitglied')
    expect(p.find(x => x.id === 'o1')).toMatchObject({ name: 'Unbekannt', vorname: '', nachname: '' })
  })
  it('schon Eingetragene erscheinen nicht noch einmal', () => {
    const p = waehlbarePersonen(konten, { jetzt: JETZT, organisationId: 'org1', ohne: ['m1', 't1'] })
    expect(p.map(x => x.id)).toEqual(['l1', 'o1', 'z1'])
  })
  it('ohne organisationId wird nicht gefiltert', () => {
    expect(waehlbarePersonen(konten, { jetzt: JETZT }).map(x => x.id)).toContain('f1')
  })
  it('kontoAktiv', () => {
    expect(kontoAktiv(k('x'), JETZT)).toBe(true)
    expect(kontoAktiv(k('x', { disabled: true }), JETZT)).toBe(false)
    expect(kontoAktiv(k('x', { expires_at: '2026-12-03 11:59:59.000Z' }), JETZT)).toBe(false)
    expect(kontoAktiv(null, JETZT)).toBe(false)
  })
})

describe('Namen', () => {
  it('namensTeile, vollerName, anzeigeName', () => {
    expect(namensTeile('  Anna   Maria von Berg ')).toEqual({ vorname: 'Anna', nachname: 'Maria von Berg' })
    expect(namensTeile('Lena')).toEqual({ vorname: 'Lena', nachname: '' })
    expect(namensTeile(null)).toEqual({ vorname: '', nachname: '' })
    expect(vollerName({ vorname: 'Anna Maria ', nachname: ' von  Berg' })).toBe('Anna Maria von Berg')
    expect(anzeigeName({ name: '', email: 'ohne-email-x@kein-email.intern', contact_email: 'lena@example.org' })).toBe('lena@example.org')
    expect(anzeigeName({ name: '', email: 'ohne-email-x@kein-email.intern', contact_email: '' })).toBe('Unbekannt')
    expect(anzeigeName(null)).toBe('Unbekannt')
  })
})

describe('Entfernen und Löschen (Entscheidung 1)', () => {
  it('Mitglieder: nur die Teilnahme; Teilnehmer-Konten: das Konto; Supervisor nie', () => {
    expect(darfKontoLoeschen(k('x', { role: 'teilnehmer' }))).toBe(true)
    expect(entfernenArt(k('x', { role: 'teilnehmer' }))).toBe('konto_loeschen')
    for (const role of ['admin', 'benutzer', 'ausbildung', '']) {
      expect(darfKontoLoeschen(k('x', { role }))).toBe(false)
      expect(entfernenArt(k('x', { role }))).toBe('nur_teilnahme')
    }
    expect(darfKontoLoeschen(k('x', { role: 'teilnehmer', supervisor: true }))).toBe(false)
    expect(entfernenArt(null)).toBe('nur_teilnahme')
  })
})

describe('teilnehmerKontoNeu', () => {
  const hilfen = { platzhalter: () => 'ohne-email-test12345678@kein-email.intern', passwort: () => 'Zufall-Passwort-1234567890' }

  it('Leerzeichen im Namen: Anmeldeadresse ohne Namen, gültig', () => {
    const p = teilnehmerKontoNeu(form({ vorname: 'Anna Maria ', nachname: 'von Berg' }), 'org1', hilfen)
    expect(p.ok).toBe(true)
    if (!p.ok) return
    expect(p.daten.name).toBe('Anna Maria von Berg')
    expect(p.daten.email).toBe('ohne-email-test12345678@kein-email.intern')
    expect(p.anmeldeAdresseEcht).toBe(false)
  })
  it('ohne Hilfen: zufällige Platzhalter-Adresse ohne Namen und starkes Passwort', () => {
    const p = teilnehmerKontoNeu(form({ vorname: 'Anna Maria', nachname: 'von Berg' }), 'org1')
    expect(p.ok).toBe(true)
    if (!p.ok) return
    expect(String(p.daten.email)).toMatch(/^ohne-email-[a-z0-9]{12}@kein-email\.intern$/)
    expect(String(p.daten.email)).not.toMatch(/anna|berg/i)
    expect(String(p.daten.password).length).toBeGreaterThanOrEqual(32)
    expect(p.daten.passwordConfirm).toBe(p.daten.password)
  })
  it('nur Teilnehmer-Rolle, nur Unitas als Recht, nie Zusatzrollen oder Befristungen', () => {
    const p = teilnehmerKontoNeu(form({ lernbar_zugang_aktiv: true, email: 'lena@example.org' }), 'org1', hilfen)
    expect(p.ok).toBe(true)
    if (!p.ok) return
    expect(p.daten.role).toBe('teilnehmer')
    expect(p.daten.organization_id).toBe('org1')
    expect(p.daten.emailVisibility).toBe(false)
    expect('zusatzrollen' in p.daten).toBe(false)
    expect('temp_permissions' in p.daten).toBe(false)
    const rechte = p.daten.permissions as Record<string, boolean>
    expect(rechte.lernbar).toBe(true)
    expect(Object.entries(rechte).filter(([, v]) => v).map(([r]) => r)).toEqual(['lernbar'])
    expect(rechte.ausbildungen_manage).toBe(false)
    expect(rechte.dashboard).toBe(false)
  })
  it('mit Lernbar und echter E-Mail: diese ist die Anmeldeadresse; ohne Lernbar der Platzhalter', () => {
    const mit = teilnehmerKontoNeu(form({ lernbar_zugang_aktiv: true, email: ' lena@example.org ' }), 'org1', hilfen)
    expect(mit).toMatchObject({ ok: true, anmeldeAdresseEcht: true })
    if (mit.ok) { expect(mit.daten.email).toBe('lena@example.org'); expect(mit.daten.contact_email).toBe('lena@example.org') }
    const ohne = teilnehmerKontoNeu(form({ lernbar_zugang_aktiv: false, email: 'lena@example.org' }), 'org1', hilfen)
    expect(ohne).toMatchObject({ ok: true, anmeldeAdresseEcht: false })
    if (ohne.ok) { expect(ohne.daten.email).toBe(hilfen.platzhalter()); expect(ohne.daten.contact_email).toBe('lena@example.org') }
    if (ohne.ok) expect((ohne.daten.permissions as Record<string, boolean>).lernbar).toBe(false)
  })
  it('Fehler: kein Name, ungültige E-Mail, Platzhalter als E-Mail', () => {
    expect(teilnehmerKontoNeu(form({ vorname: ' ', nachname: '' }), 'org1', hilfen)).toMatchObject({ ok: false, grund: 'name' })
    expect(teilnehmerKontoNeu(form({ email: 'lena at example' }), 'org1', hilfen)).toMatchObject({ ok: false, grund: 'email' })
    expect(teilnehmerKontoNeu(form({ email: 'x@kein-email.intern' }), 'org1', hilfen)).toMatchObject({ ok: false, grund: 'email' })
    expect(emailGueltig('lena@example.org')).toBe(true)
    expect(emailGueltig('lena@example')).toBe(false)
    expect(emailGueltig('"x"@example.org')).toBe(false)
  })
})

describe('teilnehmerKontoAenderung', () => {
  it('Mitglieder werden nie geändert (keine Rolle, keine Rechte, keine Zusatzrollen)', () => {
    for (const role of ['admin', 'benutzer', 'fuehrung', '']) {
      const p = teilnehmerKontoAenderung(k('x', { role, permissions: { lernbar: true, einsaetze: true } }), form({ lernbar_zugang_aktiv: false }))
      expect(p).toMatchObject({ ok: false, grund: 'mitglied' })
    }
  })
  it('Teilnehmer-Konto: Stammdaten, aber nie role, email, zusatzrollen; permissions nur bei Änderung von Lernbar', () => {
    const konto = k('t', { role: 'teilnehmer', email: 'ohne-email-x@kein-email.intern', permissions: { lernbar: false } })
    const gleich = teilnehmerKontoAenderung(konto, form({ telefon: ' 0170 1234567 ', notizen: 'Brille' }))
    expect(gleich.ok).toBe(true)
    if (!gleich.ok) return
    expect(gleich.daten).toEqual({ name: 'Lena Berger', contact_email: '', phone: '0170 1234567', whatsapp: '', ausbildung_typ: '', notizen: 'Brille' })
    for (const feld of ['role', 'email', 'zusatzrollen', 'permissions', 'temp_permissions', 'password']) expect(feld in gleich.daten).toBe(false)
    const an = teilnehmerKontoAenderung(konto, form({ lernbar_zugang_aktiv: true, email: 'lena@example.org' }))
    expect(an.ok).toBe(true)
    if (!an.ok) return
    expect(an.daten.permissions).toEqual(lernbarRechte(true))
    expect(an.anmeldeAdresseNachtragen).toBe(true)
    expect(an.anmeldeAdresseEcht).toBe(false)
    expect('email' in an.daten).toBe(false)
  })
  it('Lernbar aus: nur Unitas weg; echte Anmeldeadresse muss nicht nachgetragen werden', () => {
    const konto = k('t', { role: 'teilnehmer', email: 'lena@example.org', permissions: { lernbar: true } })
    const aus = teilnehmerKontoAenderung(konto, form({ lernbar_zugang_aktiv: false }))
    expect(aus).toMatchObject({ ok: true, anmeldeAdresseEcht: true, anmeldeAdresseNachtragen: false })
    if (aus.ok) expect(aus.daten.permissions).toEqual(lernbarRechte(false))
    const bleibt = teilnehmerKontoAenderung(konto, form({ lernbar_zugang_aktiv: true }))
    expect(bleibt).toMatchObject({ ok: true, anmeldeAdresseNachtragen: false })
    if (bleibt.ok) expect('permissions' in bleibt.daten).toBe(false)
  })
})

describe('Teilnahmen eines Mitglieds entfernen (Durchsicht 04.12.2026)', () => {
  const eintraege = [{ id: 'tu1', teilnehmer_id: 'erik' }, { id: 'tu2', teilnehmer_id: 'erik' }, { id: 'tu3', teilnehmer_id: 'lena' }]
  const fortschritte = [{ id: 'mp1', teilnehmer_id: 'erik' }, { id: 'mp2', teilnehmer_id: 'max' }]
  const zugeordnet = [{ id: 'ei1', teilnehmer_id: 'erik' }, { id: 'ei2', teilnehmer_id: '' }]
  it('löscht Einträge und Fortschritte, leert an zugeordneten Antworten über den Link nur die Zuordnung', () => {
    expect(teilnahmenEntfernenPlan('erik', eintraege, fortschritte, zugeordnet)).toEqual([
      { art: 'loeschen', sammlung: 'ausbildungen_termine_user', id: 'tu1' },
      { art: 'loeschen', sammlung: 'ausbildungen_termine_user', id: 'tu2' },
      { art: 'loeschen', sammlung: 'ausbildungen_module_progress', id: 'mp1' },
      { art: 'aendern', sammlung: 'ausbildungen_einladungen', id: 'ei1', daten: { teilnehmer_id: '' } },
    ])
  })
  it('nur Datensätze dieser Person, nie users; ohne Kennung nichts', () => {
    const plan = teilnahmenEntfernenPlan('erik', eintraege, fortschritte, zugeordnet)
    expect(plan.every(s => (s.sammlung as string) !== 'users')).toBe(true)
    expect(teilnahmenEntfernenPlan('', eintraege, fortschritte, zugeordnet)).toEqual([])
    expect(teilnahmenEntfernenPlan('niemand', eintraege, fortschritte, zugeordnet)).toEqual([])
  })
  it('Rückfrage nennt die Zahlen und dass das Konto bleibt', () => {
    const plan = teilnahmenEntfernenPlan('erik', eintraege, fortschritte, zugeordnet)
    expect(teilnahmenEntfernenFrage('Erik Einsatzkraft', plan)).toBe(
      'Erik Einsatzkraft ist Mitglied der Organisation. Entfernt werden nur die Teilnahmen (2 Termine, 1 Modul samt Lernfortschritt; '
      + '1 zugeordnete Rückmeldung über den Link bleibt ohne Person). Das Konto bleibt. Fortfahren?')
    expect(teilnahmenEntfernenFrage('  ', [])).toBe('Diese Person ist Mitglied der Organisation. Entfernt werden nur die Teilnahmen (0 Termine, 0 Module samt Lernfortschritt). Das Konto bleibt. Fortfahren?')
  })
})
