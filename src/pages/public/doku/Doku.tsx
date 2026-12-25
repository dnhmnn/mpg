// Patientendokumentation, neu aufgebaut.
//
// Das alte Formular führt durch 20 Schritte mit zusammen 579 Feldern und
// knapp 30.000 Pixeln Scrollhöhe — gemessen auf einem Telefon. Ein Einsatz
// braucht davon selten ein Drittel, aber jeder muss an allem vorbei.
//
// Hier steht ein Block zur Zeit, gewechselt wird über die Zettel am linken
// Rand. Ihre Farbe sagt, wo noch Pflichtfelder offen sind. Die Reihenfolge
// ist die des Papierbogens: wer ihn kennt, findet alles an derselben Stelle.
//
// Abgesendet wird am Ende des letzten Zettels. Was dabei entsteht, ist
// derselbe Datensatz, den das alte Formular anlegt — Unitas und der Ausdruck
// lesen ihn ohne Änderung.
//
// Abgesendet wird über die Route des Servers (Bauplan v2, 4.4): Absender mit
// Passwort, angemeldet oder Name frei, je nach Einstellung der Organisation.
// Was ohne Netz liegen bleibt, schickt die Warteschlange über der Seite
// (src/pages/public/absender/Warteschlange.tsx), nie diese Maske mit einem
// fremden Token. In der App (`imApp`, Unitas „Neues Protokoll“) liegt der
// Entwurf je Person, nicht je Gerät.
//
// Im Sanitätsdienst (`fall`, src/pages/sanitaet/FallProtokoll.tsx) schreiben mehrere am selben Protokoll. Dieselbe
// Maske, nur dass die Werte von außen kommen: Speichern, Entwurf, Konflikte und Abschluss führt der Aufrufer.

import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOrg } from '../OrgPublicLayout'
import { pb } from '../../../lib/pocketbase'
import { aktuelleTokenId } from '../../../lib/formular/api'
import { gepruefterPayload, nurMitgeschrieben } from '../../../lib/formular/absender'
import { ABSENDER_TEXTE } from '../absender/texte'
import { AbmeldenNachSenden, Textknopf } from '../absender/AbsenderFeld'
import { AELRD_ABSCHNITTE, aelrdFeld, type AelrdFeld } from '../../../katalog/aelrd'
import { istSpiegelFeld } from '../../../katalog/aelrdSpiegel'
import { offeneErwartung, offenePflicht, pflichtKarte, type Stand } from '../../../katalog/pflicht'
import { normalbefund, uebergabeUebernehmen, uebernahmeUmfang } from '../../../katalog/uebernahme'
import DokuFeld, { Rasterzelle, gefuellt, istRasterfeld, type Werte } from './DokuFeld'
import {
  entwurfFinden, entwurfSchreiben, entwurfSpeicher, entwurfVerwerfen, standText, type Entwurf,
} from './entwurf'
import EntwurfFrage, { SpeicherLaedt } from './EntwurfFrage'
import { mitgliedAngemeldet, useFormularStand } from '../../../lib/formular/stand'
import { TRESOR_OFFEN_EREIGNIS, tresorBereit, tresorOeffnetNoch } from '../../../lib/tresor'
import Reiter, { ampel, type ReiterStand } from './Reiter'
import { zettelMitFeldern, zettelVon, type ZettelTeil } from './zettel'
import Unterschrift from './Unterschrift'
import Besatzung from './Besatzung'
import Massnahmen from './Massnahmen'
import Verlauf from './Verlauf'
import Adresse from './Adresse'
import Gcs from './Gcs'
import Absenden, { aenderbar, type Gesendet } from './Absenden'
import { fristRestText } from './absenden'
import Pupillen from './Pupillen'
import Zeitstrahl from './Zeitstrahl'
import { adresseSetzen } from './adresse'
import Tracerdiagnose, { FuehrendeDiagnose } from './Tracerdiagnose'
import { diagnoseSetzen, gruppeSetzen, gruppeVormerken } from './diagnose'
import { MASSNAHMEN_FELDER } from '../../../katalog/massnahmenArten'
import { zeitstrahlFelder } from './zeitstrahl'
import { festFuer, mehrereSchreiben, standUebernehmen, zuletztVon } from './nachtrag'
import { konfliktLoesen, type Konflikt } from './zusammenfuehren'
import { Konflikte } from '../../sanitaet/karten'
import { konflikteVereinen } from '../../sanitaet/schreiber'
import { gcsFelder, gcsSkalen } from '../../../katalog/gcs'
import { pupillenFelder } from '../../../katalog/pupillen'
import { besatzungSetzen, type Besetzung, type Posten } from './besatzung'
import { Feldrahmen } from './Markierung'
import { alterAusWerten, heuteBerlin, messwertVon } from '../../../lib/vitalAmpel'
import { VitalKopf } from './VitalHinweis'

// Kamera und Texterkennung werden erst geladen, wenn jemand die Karte
// fotografieren will — sie gehören nicht in den Weg der übrigen Erfassung.
const KartenScan = lazy(() => import('./KartenScan'))

// Die Druckansicht zieht beide Seitenvorlagen nach sich — erst beim Öffnen.
const PdfAnsicht = lazy(() => import('./PdfAnsicht'))

const ROT = 'var(--lbf-akzent)'
/** Der Akzent als gefüllte Fläche mit heller Schrift darauf. */
const ROT_GRUND = 'var(--lbf-akzent-grund)'
const TEXT = 'var(--lbf-text)'
const GRAU = 'var(--warm-gray)'
const LINIE = 'var(--lbf-border)'

function felderVon(abschnittId: string): AelrdFeld[] {
  const a = AELRD_ABSCHNITTE.find((x) => x.id === abschnittId)
  if (!a) return []
  return a.felder
    .filter((id) => !istSpiegelFeld(id))
    .map(aelrdFeld)
    .filter(Boolean) as AelrdFeld[]
}

/**
 * Aufeinanderfolgende Zahlenfelder zu einem Raster zusammenfassen.
 *
 * `imRaster` entscheidet, was ins Raster darf. Ein Feld mit eigener Maske
 * gehört nicht hinein — sonst stünde dort die nackte Zahl, und die Maske
 * käme nie zum Zug.
 */
function inBloecke(
  felder: AelrdFeld[],
  imRaster: (f: AelrdFeld) => boolean = istRasterfeld,
): { raster: boolean; felder: AelrdFeld[] }[] {
  const aus: { raster: boolean; felder: AelrdFeld[] }[] = []
  for (const f of felder) {
    const r = imRaster(f)
    const letzter = aus[aus.length - 1]
    if (letzter && letzter.raster === r) letzter.felder.push(f)
    else aus.push({ raster: r, felder: [f] })
  }
  return aus
}

function Block({ id, titel, teile, zeigeSchritt, felder, werte, setzen, aktion, ersatz, ersatzFeld, vorweg, uebernommen, verlangt, rahmen }: {
  id: string
  titel: string
  /** Die Abschnitte des Bogens, die auf diesem Zettel zusammenstehen. */
  teile: ZettelTeil[]
  /**
   * Die Überschrift des Schrittes zeigen.
   *
   * Gezeigt wird immer nur ein Schritt, `teile` hat also einen Eintrag — an
   * seiner Länge lässt sich nicht mehr ablesen, ob der Zettel mehrere hat.
   * Ohne die Überschrift stünde der Buchstabe nirgends.
   */
  zeigeSchritt: boolean
  felder: AelrdFeld[]
  werte: Werte
  setzen: (id: string, w: unknown) => void
  /** Eine Abkürzung, die diesen Block auf einmal füllt. */
  aktion?: { text: string; onClick: () => void } | null
  /**
   * Teile, die statt ihrer Felder eine eigene Maske zeigen.
   *
   * Die Besatzung ist mehr als vier Namen: an ihr hängt, wer das Protokoll
   * später wiederfindet. Vier Textfelder könnten das nicht leisten.
   */
  ersatz?: Record<string, React.ReactNode>
  /**
   * Einzelne Felder, die eine eigene Maske zeigen.
   *
   * Der Bogen führt die Tracerdiagnose als Schreiblinie; gewählt wird sie
   * aber aus Gruppen. Das Feld bleibt dasselbe, nur die Bedienung nicht.
   */
  ersatzFeld?: Record<string, React.ReactNode>
  /** Masken, die über den Feldern eines Teils stehen. */
  vorweg?: Record<string, React.ReactNode>
  /**
   * Felder, die eine eigene Maske über dem Block führt.
   *
   * Sie zählen weiter zum Block — die Maske schreibt sie ja —, erscheinen
   * aber nicht noch einmal einzeln.
   */
  uebernommen?: Set<string>
  /** Welche Angaben dieses Protokoll gerade verlangt. */
  verlangt?: Map<string, Stand>
  /**
   * Was um ein Feld herum steht.
   *
   * Beim Stellen einer Rückfrage legt sich darüber eine Klickfläche, beim
   * Lesen der Rückfrage eine Markierung. Der Block muss davon nur wissen, wo
   * ein Feld anfängt und aufhört.
   */
  rahmen?: (feldId: string, inhalt: React.ReactNode) => React.ReactNode
}) {
  const umfassen = rahmen ?? ((_id: string, inhalt: React.ReactNode) => inhalt)
  const ausgefuellt = felder.filter((f) => gefuellt(werte[f.id])).length
  return (
    <section
      id={`doku-${id}`}
      // `overflow: clip` statt `hidden`: beides schneidet an den runden Ecken
      // ab, aber `hidden` macht den Block zum Scrollbehälter und setzt damit
      // die mitlaufenden Zwischenüberschriften außer Kraft.
      style={{ background: 'var(--lbf-card)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.07)', borderLeft: `3px solid ${ROT}`, overflow: 'clip', marginBottom: 10, scrollMarginTop: 108 }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '11px 12px', borderBottom: `0.5px solid ${LINIE}` }}>
        <h2 style={{ flex: 1, margin: 0, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: ROT }}>
          {titel}
        </h2>
        <span style={{ fontSize: 11, fontStyle: 'italic', color: ausgefuellt > 0 ? ROT : GRAU }}>
          {ausgefuellt > 0 ? `${ausgefuellt}/${felder.length}` : `${felder.length}`}
        </span>
      </div>

      <div style={{ padding: '10px 12px 12px' }}>
          {aktion ? (
            <button
              type="button" onClick={aktion.onClick}
              style={{ width: '100%', padding: '9px 12px', marginBottom: 12, background: 'var(--lbf-akzent-weich)', border: `0.5px solid ${LINIE}`, borderRadius: 8, color: ROT, fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              {aktion.text}
            </button>
          ) : null}
          {/* Gezeigt wird immer genau ein Schritt; welcher, entscheidet die
              zweite Zettelreihe am Rand. */}
          {teile
            // Ein Teil, dessen Felder alle an eine eigene Maske gegangen
            // sind, hinterließe sonst eine Überschrift ohne Inhalt.
            .filter((teil) => ersatz?.[teil.id] || vorweg?.[teil.id]
              || teil.felder.some((f) => !uebernommen?.has(f.id)))
            .map((teil) => (
            <div key={teil.id} style={{ marginBottom: 4 }}>
              {zeigeSchritt ? (
                <div style={{
                  // Bleibt beim Scrollen stehen: auf einem Zettel mit fast
                  // fünfzig Feldern verliert man sonst, wo man gerade ist.
                  position: 'sticky', top: 62, zIndex: 5,
                  background: 'var(--lbf-card)', margin: '10px -12px 7px', padding: '7px 12px 5px',
                  display: 'flex', alignItems: 'baseline', gap: 8,
                  borderBottom: `0.5px solid ${LINIE}`,
                }}>
                  {teil.kennung ? (
                    // Der Buchstabe des Schemas, groß genug zum Abarbeiten.
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      width: 22, height: 22, flexShrink: 0, borderRadius: 11,
                      background: ROT_GRUND, color: '#fff',
                      fontSize: 12, fontWeight: 800, lineHeight: 1,
                    }}>
                      {teil.kennung}
                    </span>
                  ) : null}
                  <span style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: ROT }}>
                    {teil.titel}
                  </span>
                </div>
              ) : null}
              {vorweg?.[teil.id] ?? null}
              {!ersatz?.[teil.id] && teil.felder.some((f) => istRasterfeld(f) && messwertVon(f.id) && !ersatzFeld?.[f.id] && !uebernommen?.has(f.id)) ? (
                // Für welches Alter die Farben der Messwerte gelten, oder warum es keine gibt
                <VitalKopf
                  alter={alterAusWerten(werte, heuteBerlin())}
                  blutdruck={teil.felder.filter((f) => messwertVon(f.id) === 'rr_sys').map((f) => werte[f.id])}
                />
              ) : null}
              {ersatz?.[teil.id] ?? inBloecke(
                teil.felder.filter((f) => !uebernommen?.has(f.id)),
                (f) => istRasterfeld(f) && !ersatzFeld?.[f.id],
              ).map((gruppe, i) =>
                gruppe.raster ? (
                  <div key={i} style={{
                      display: 'grid',
                      // Neunzig statt sechsundneunzig: mit der zweiten Zettelreihe ist der
                      // Kasten zwanzig Pixel schmaler, und bei sechsundneunzig fiel das
                      // Raster dort von drei auf zwei Spalten. Eine dreistellige Zahl
                      // braucht bei Schriftgroesse 19 rund zweiunddreissig Pixel, dazu
                      // Innenrand und die Einheit am rechten Rand.
                      gridTemplateColumns: 'repeat(auto-fit,minmax(90px,1fr))', gap: 8, marginBottom: 12 }}>
                    {gruppe.felder.map((f) => (
                      <div key={f.id}>
                        {umfassen(f.id, <Rasterzelle feld={f} werte={werte} setzen={setzen} stand={verlangt?.get(f.id)} />)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div key={i}>
                    {gruppe.felder.map((f) => (
                      <div key={f.id}>
                        {umfassen(f.id, ersatzFeld?.[f.id] ?? (
                          <DokuFeld
                            feld={f} werte={werte} setzen={setzen} stand={verlangt?.get(f.id)}
                            /*
                             * Trägt die Überschrift den Namen schon, wird er am
                             * Feld weggelassen — aber nur, solange dort nichts
                             * aussteht. Der Stern braucht eine Zeile, auf der
                             * er sitzen kann; ohne sie war die Pflicht bei x,
                             * A und B unsichtbar.
                             */
                            ohneBeschriftung={
                              Boolean(teil.kennung) && teil.felder.length === 1
                              && !(verlangt?.get(f.id) && !verlangt.get(f.id)!.erfuellt)
                            }
                          />
                        ))}
                        {/* Die Fläche zum Unterschreiben gehört an das Feld,
                            das sie trägt — nicht ans Ende des Blocks. */}
                        {f.id === 'unterschrift' ? (
                          <Unterschrift
                            wert={String(werte.signature ?? '')}
                            onChange={(d) => setzen('signature', d)}
                          />
                        ) : null}
                      </div>
                    ))}
                  </div>
                ),
              )}
            </div>
          ))}
      </div>
    </section>
  )
}

/** Ein Fall aus dem Sanitätsdienst: Werte und alles rund ums Speichern liegen beim Aufrufer. */
export type FallAnsicht = {
  werte: Werte
  setWerte: (fn: (alt: Werte) => Werte) => void
  titel: string
  /** Zweite Zeile im Kopf: Stelle und Stand des Speicherns */
  zeile: string
  /** Die Zeile ist eine Warnung (ohne Netz, abgelehnt) */
  warnt: boolean
  /** Das Gerät behält keinen Entwurf */
  sichertNicht: boolean
  /** Wird gerade abgeschlossen: nichts mehr ändern */
  gesperrt: boolean
  onZurueck: () => void
  /** Felder, die feststehen oder an anderer Stelle geschrieben werden, mit ihrem Text */
  fest: Record<string, string>
  /** Über dem Zettel, zum Beispiel offene Konflikte */
  oben: (zettelId: string, springen: (zettelId: string) => void) => React.ReactNode
  /** Statt „Absenden“ am Ende des letzten Zettels */
  abschluss: (springen: (zettelId: string) => void) => React.ReactNode
}

/** Eine Angabe, die feststeht: Einsatznummer und Name setzt im Sanitätsdienst der Server. */
function FesteAngabe({ label, wert }: { label: string; wert: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: GRAU, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 16, color: TEXT, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{wert || '–'}</div>
    </div>
  )
}

export default function Doku({
  protokollId: ausProps, datensatz: vorgeladen, nurLesen: nichtSchreiben = false,
  markieren = false, markiert = [], onMarkieren, hervorgehoben = [], pdfZuerst = false, hinweis = '',
  imApp = false, fall,
}: {
  /** Ein bestehendes Protokoll — sonst steht die Kennung in ?id=. */
  protokollId?: string
  /** Der Satz dazu, schon vom Server geholt (Patientenzugang): dann nicht noch einmal ohne Anmeldung laden. */
  datensatz?: Record<string, unknown>
  /**
   * Nur ansehen.
   *
   * Dann ist es dieselbe Maske, nur dass nichts geschrieben wird: kein
   * Eintrag, kein Entwurf, kein Absenden. Durchblättern geht weiter — die
   * Zettel, die Schritte und die Lupe bleiben bedienbar, denn genau dafür
   * schaut jemand hinein.
   */
  nurLesen?: boolean
  /**
   * Felder anklicken, statt sie auszufüllen.
   *
   * So stellt der Beauftragte seine Rückfrage: er tippt die Stellen an, die
   * er nicht nachvollziehen kann. Geschrieben wird dabei nichts.
   */
  markieren?: boolean
  /** Die bereits angetippten Felder. */
  markiert?: string[]
  onMarkieren?: (feldId: string) => void
  /** Felder, zu denen eine Rückfrage offen ist — beim Lesen hervorgehoben. */
  hervorgehoben?: string[]
  /**
   * Mit der Druckansicht beginnen statt mit der Maske.
   *
   * Wer das Protokoll nur gezeigt bekommt, will den Bogen sehen — so wie er
   * auf Papier aussieht. Das Formular dahinter bleibt über die Lupe oben
   * rechts erreichbar.
   */
  pdfZuerst?: boolean
  /**
   * Ein Satz, der zum Zugang gehört, nicht zum Protokoll.
   *
   * Beim Zugangscode des Patienten etwa: bis wann er gilt. Er steht in
   * beiden Köpfen — der Maske und der Druckansicht —, denn die Druckansicht
   * füllt den Bildschirm, und sonst stünde er hinter ihr.
   */
  hinweis?: string
  /**
   * In der angemeldeten App (Unitas „Neues Protokoll“): der Entwurf liegt je
   * Person (`doku_entwurf_<org>_u_<id>`), nach dem Absenden geht es zurück zu
   * Unitas.
   */
  imApp?: boolean
  fall?: FallAnsicht
} = {}) {
  /* Wer markiert, liest: ein Protokoll wird durch eine Rückfrage nicht
     geändert. */
  /** Sanitätsdienst: Wer nur mitgeschrieben hat, liest nach der Freigabe noch, ändert aber nichts mehr. */
  const [nurNachlesen, setNurNachlesen] = useState(false)
  const nurLesen = nichtSchreiben || markieren || nurNachlesen
  const { org, orgCode } = useOrg()
  const navigate = useNavigate()
  const imFall = Boolean(fall)
  /** In der angemeldeten App (neu aus Unitas oder ein Protokoll über „Bearbeiten“). */
  const inApp = imApp || Boolean(ausProps)
  /** Unter diesem Namen liegt der Entwurf: je Organisation, in der App je Person. */
  const [entwurfOrt] = useState(() => (imApp ? `${orgCode}_u_${aktuelleTokenId()}` : orgCode))
  /** Eine Kennung in Props oder ?id=: dann wird geändert, nicht neu abgesendet. */
  const [idVorab] = useState(() => (fall ? '' : ausProps || (new URLSearchParams(window.location.search).get('id') ?? '')))
  /**
   * Ohne Anmeldung eines Mitglieds dieser Organisation (öffentliche Seite, geteiltes Tablet)
   * wird ein Entwurf nicht von selbst eingesetzt: erst eine Frage ohne Patientendaten
   * (EntwurfFrage, Review F7). In der App liegt der Entwurf je Person, da gibt es keine Frage.
   */
  const [fragen] = useState(() => !imApp && !mitgliedAngemeldet(String((org as { id?: unknown })?.id ?? '')))
  /*
   * Der Entwurf aus dem Gerät wird gleich beim Aufbau gelesen, nicht in einem
   * Effekt: sonst stünde die Maske einen Augenblick leer da, und ein Tippen
   * in dieser Lücke ginge gegen den leeren Stand. Öffnet der Tresor noch (nach
   * der Zeitgrenze in main.tsx), wartet die Maske erst auf ihn (Review F6):
   * sonst sähe sie den verschlüsselten Entwurf nicht und überschriebe ihn.
   */
  const [start] = useState(() => {
    const leer: { werte: Werte; stand: string; angebot: Entwurf | null; warten: boolean } = { werte: {}, stand: '', angebot: null, warten: false }
    // Mit ?id= gilt der Entwurf des Geräts nicht (er gehört zum zuletzt Angefangenen)
    if (nurLesen || idVorab || fall) return leer
    if (tresorOeffnetNoch()) return { ...leer, warten: true }
    const e = entwurfFinden(entwurfSpeicher(), entwurfOrt)
    if (!e) return leer
    return fragen ? { ...leer, angebot: e } : { ...leer, werte: e.werte as Werte, stand: e.stand }
  })
  const [eigeneWerte, setWerteRoh] = useState<Werte>(start.werte)
  const werte = fall ? fall.werte : eigeneWerte
  /** Beim Ansehen schreibt niemand — der Weg dorthin ist schlicht zu. */
  const setWerte: typeof setWerteRoh = nurLesen ? () => {}
    : fall ? (w) => fall.setWerte(typeof w === 'function' ? w : () => w)
      : setWerteRoh
  /** Der Stand des wiederhergestellten Entwurfs — bis er weggetippt wird. */
  const [wiederhergestellt, setWiederhergestellt] = useState(start.stand)
  /** Ein Entwurf liegt auf dem Gerät, die Frage ist noch offen (ohne Anmeldung). */
  const [angebot, setAngebot] = useState<Entwurf | null>(start.angebot)
  // Jeder angebotene Entwurf bekommt seine eigene Frage samt „Fortsetzen“ (Nachprüfung): neuer Schlüssel je Angebot
  const angebotZaehler = useRef(0)
  const angebotSchluessel = useMemo(() => `angebot-${++angebotZaehler.current}`, [angebot])
  /** Der Tresor öffnet noch: erst danach wird der Entwurf gelesen. */
  const [speicherWartet, setSpeicherWartet] = useState(start.warten)
  /** Einen gefundenen Entwurf einsetzen oder, ohne Anmeldung, erst anbieten. */
  function entwurfAnnehmen(e: Entwurf | null) {
    if (!e) return
    if (fragen) { setAngebot(e); return }
    setWerteRoh(e.werte as Werte)
    setWiederhergestellt(e.stand)
  }
  /** Wenn das Gerät nichts behalten will, muss die Maske es sagen. */
  const [sichertNicht, setSichertNicht] = useState(false)
  /** Nach dem Absenden: die Nummer, oder leer, wenn es in der Warteschlange liegt. */
  const [gesendet, setGesendet] = useState<Gesendet | null>(null)
  /** „Anderer Absender“: ohne Token senden, obwohl dieses Gerät angemeldet ist. */
  const [anderer, setAnderer] = useState(false)
  /** Kennung des neuen Satzes: entsteht beim ersten Versuch, neu nach dem Zurücksetzen. */
  const [kennung, setKennung] = useState('')
  /*
   * Was der Server zum Absender sagt (Modus, angemeldet erkannt). Beim Ansehen
   * und beim Ändern eines abgesendeten Protokolls wird nicht gefragt.
   */
  const { stand, alterServer } = useFormularStand(nurLesen || idVorab || fall ? '' : orgCode, { mitAnmeldung: !anderer, org })
  /**
   * Ein schon abgesendetes Protokoll, das in seiner Frist geändert wird.
   *
   * Unitas verweist mit ?id= hierher. Ohne Kennung entsteht ein neues.
   */
  const [protokollId, setProtokollId] = useState('')
  /** `created` des geladenen Protokolls: die Frist älterer Sätze rechnet ab hier. */
  const [angelegt, setAngelegt] = useState('')
  const [laedt, setLaedt] = useState(false)
  const [ladefehler, setLadefehler] = useState('')
  /** Sanitätsdienst: der geladene Stand, solange mehrere nachtragen (nachtrag.ts), und was dabei verschieden eingetragen ist. */
  const [basis, setBasis] = useState<Werte | undefined>(undefined)
  const [konflikte, setKonflikte] = useState<Konflikt[]>([])
  const jetzige = useRef(eigeneWerte)
  jetzige.current = eigeneWerte
  const [suche, setSuche] = useState('')
  const [kartenScan, setKartenScan] = useState(false)
  /**
   * Ein Block zur Zeit. Gewechselt wird über die Reiter am Rand, nicht durch
   * Scrollen: wer dokumentiert, soll die Stelle ansteuern, nicht suchen.
   */
  const [aktiverBlock, setAktiverBlock] = useState('patient')
  const [pdfOffen, setPdfOffen] = useState(pdfZuerst)
  /** Welcher Schritt des aktiven Zettels gezeigt wird. */
  const [aktiverTeil, setAktiverTeil] = useState('')

  /*
   * Nach jeder Änderung in den Speicher des Geräts — kurz verzögert, damit
   * beim Tippen nicht jeder Buchstabe schreibt.
   */
  useEffect(() => {
    // Beim Ansehen entsteht kein Entwurf: sonst überschriebe ein Blick in ein
    // fremdes Protokoll das eigene angefangene. Ebenso beim Ändern über ?id=:
    // sonst läge das abgesendete Protokoll danach als Entwurf auf dem Gerät
    // und ginge beim nächsten Absenden ein zweites Mal raus.
    // Nach dem Absenden nicht mehr: sonst läge das Gesendete wieder als Entwurf da
    // Solange die Frage zum liegenden Entwurf offen ist oder der Tresor noch öffnet: nichts
    // schreiben, sonst überschriebe die leere Maske den liegenden Entwurf
    if (nurLesen || idVorab || fall || gesendet || angebot || speicherWartet) return
    const uhr = setTimeout(() => {
      const ging = entwurfSchreiben(entwurfSpeicher(), entwurfOrt, werte)
      setSichertNicht(!ging)
    }, 400)
    return () => clearTimeout(uhr)
  }, [werte, entwurfOrt, nurLesen, idVorab, fall, gesendet, angebot, speicherWartet])

  /* Der Tresor öffnet noch: höchstens einige Sekunden warten, dann den Entwurf lesen (Review F6). */
  useEffect(() => {
    if (!speicherWartet) return
    let aus = false
    void tresorBereit().then(() => {
      if (aus) return
      entwurfAnnehmen(entwurfFinden(entwurfSpeicher(), entwurfOrt))
      setSpeicherWartet(false)
    })
    return () => { aus = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speicherWartet])

  /*
   * Ist der Tresor erst noch später offen und wurde in der Maske noch nichts getan, den Entwurf
   * jetzt lesen. Wurde schon getippt, bleibt der ältere Entwurf unter einem eigenen Schlüssel
   * (tresor.ts, ENTWURF_FRUEHER) und wird angeboten, sobald dieses Protokoll fertig ist.
   */
  const unberuehrt = useRef(true)
  unberuehrt.current = werte === start.werte && !angebot && !gesendet
  useEffect(() => {
    if (nurLesen || idVorab || fall) return
    const spaet = () => { if (unberuehrt.current) entwurfAnnehmen(entwurfFinden(entwurfSpeicher(), entwurfOrt)) }
    window.addEventListener(TRESOR_OFFEN_EREIGNIS, spaet)
    return () => window.removeEventListener(TRESOR_OFFEN_EREIGNIS, spaet)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nurLesen, idVorab, entwurfOrt])

  /*
   * Angemeldet erkannt und das Feld Unterschrift leer: einmal mit dem
   * Kontonamen vorbelegen. Nach „Anderer Absender“ nicht, und nie über
   * etwas, das schon dasteht.
   */
  const vorbelegt = useRef(false)
  /** Der Name, mit dem das Feld vorbelegt wurde (nur der wird bei „Anderer Absender“ wieder geleert). */
  const vorbelegterName = useRef('')
  useEffect(() => {
    const name = stand?.angemeldet?.name?.trim()
    if (!name || anderer || nurLesen || idVorab || fall || vorbelegt.current) return
    vorbelegt.current = true
    setWerteRoh((v) => {
      if (String(v.unterschrift ?? '').trim()) return v
      vorbelegterName.current = name
      return { ...v, unterschrift: name }
    })
  }, [stand, anderer, nurLesen, idVorab, fall])

  /*
   * „Anderer Absender“: der vorbelegte Kontoname gehört nicht der Person, die
   * jetzt abgibt. Steht er noch unverändert im Feld Unterschrift, wird er
   * geleert; sonst tippte sie ihr Passwort zum fremden Namen und sperrte nach
   * fünf Versuchen dessen Bestätigung (Befund Client-Abläufe 9). Zurück zu
   * „Doch angemeldet senden“ belegt ein leeres Feld wieder vor.
   */
  function andererWaehlen(v: boolean) {
    setAnderer(v)
    if (v) {
      const vor = vorbelegterName.current
      if (vor) setWerte((w) => (String(w.unterschrift ?? '').trim() === vor ? { ...w, unterschrift: '' } : w))
      vorbelegterName.current = ''
    } else {
      vorbelegt.current = false
    }
  }

  /*
   * Was dieses Protokoll verlangt, hängt an ihm selbst: ein Fehleinsatz
   * braucht keine Vitalwerte, ein Transport eine Übergabezeit. Deshalb wird
   * die Liste bei jeder Änderung neu bestimmt, nicht einmal festgeschrieben.
   */
  const verlangt = useMemo(() => pflichtKarte(werte), [werte])

  /*
   * Was ohne Netz liegen geblieben ist, schickt die Warteschlange über der
   * Seite (OrgPublicLayout, in der App Unitas und ProtokollMaske), auch das
   * aus der alten Warteschlange `offline_queue_<org>`. Diese Maske sendet
   * nichts nach, schon gar nicht mit dem Token, das gerade angemeldet ist.
   */

  /*
   * Mit ?id= wird ein bestehendes Protokoll geöffnet — in seiner Frist. Der
   * Entwurf im Gerät gilt dann nicht: er gehört zum zuletzt Angefangenen,
   * nicht zu diesem.
   */
  useEffect(() => {
    const id = ausProps || (new URLSearchParams(window.location.search).get('id') ?? '')
    if (!id || imFall) return
    setProtokollId(id)
    setLaedt(true)
    ;(vorgeladen && vorgeladen.id === id ? Promise.resolve(vorgeladen) : pb.collection('patients').getOne(id))
      .then((rec) => {
        // payload als Text oder doppelt kodiert; den Absender nur mit passendem Statusfeld (gepruefterPayload)
        const p = gepruefterPayload(rec as unknown as Record<string, unknown>)
        if (!p && typeof rec.payload === 'string' && rec.payload.trim()) throw new Error('payload unlesbar')
        setWerteRoh((p ?? {}) as Werte)
        setBasis(p && mehrereSchreiben(p) ? p : undefined)
        setKonflikte([])
        setNurNachlesen(rec.status !== 'offen' && nurMitgeschrieben(p, aktuelleTokenId()))
        setAngelegt(String(rec.created ?? ''))
        setWiederhergestellt('')
      })
      // 404: gelöscht, oder diese Person hat es weder geschrieben noch steht sie in der Mannschaft (Owner, 25.12.2026)
      .catch((e) => setLadefehler((e as { status?: number })?.status === 404
        ? 'Dieses Protokoll gibt es nicht, oder es ist für dich nicht freigegeben.'
        : 'Dieses Protokoll ließ sich nicht öffnen.'))
      .finally(() => setLaedt(false))
  }, [ausProps, vorgeladen, imFall])

  /** Jemand war beim Speichern schneller: neu laden, zusammenführen, Verschiedenes zeigen. */
  async function zusammenbringen() {
    const rec = await pb.collection('patients').getOne(protokollId, { requestKey: null }).catch(() => null)
    const p = rec ? gepruefterPayload(rec as unknown as Record<string, unknown>) as Werte | null : null
    if (!p || !basis) return null
    const r = standUebernehmen(basis, jetzige.current, p)
    const offen = konflikteVereinen(konflikte, r.konflikte, r.werte)
    setWerteRoh(r.werte)
    setBasis(p)
    setKonflikte(offen)
    return { werte: r.werte, basis: p, konflikte: offen.length }
  }
  function klaeren(k: Konflikt, wahl: 'meins' | 'lassen') {
    const w = wahl === 'meins' ? konfliktLoesen(jetzige.current, k, 'meins') : jetzige.current
    setWerteRoh(w)
    setKonflikte((alt) => konflikteVereinen(alt.filter((x) => x !== k), [], w))
  }
  /** Was für diese Person feststeht (nur Sanitätsdienst) */
  const fest: Record<string, string> = fall ? fall.fest : protokollId && !nurLesen ? festFuer(werte, aktuelleTokenId()) : {}

  /** Ob ein geladenes Protokoll noch geändert werden darf (Frist, Unterschrift ausstehend). */
  const aenderZustand = protokollId ? aenderbar(werte, angelegt) : 'ja'

  const setzen = (id: string, w: unknown) => setWerte((v) => ({ ...v, [id]: w }))
  /** Die Felder, die die Maßnahmen-Maske schreibt — sie stehen dort, nicht einzeln. */
  const uebernommeneFelder = useMemo(
    // Der Zeitstrahl führt die Zeiten selbst; darunter stünden sie ein
    // zweites Mal.
    // Das GCS-Schema führt seine vier Felder selbst; einzeln stünden dort
    // vier Zahlen ohne die Antworten, zu denen sie gehören.
    () => new Set([
      ...MASSNAHMEN_FELDER, ...zeitstrahlFelder(),
      // Erstbefund und Übergabe führen beide GCS und Pupillen; die Masken
      // stehen jeweils an der Stelle des ersten Feldes, der Rest entfällt.
      ...['', 'ub_'].flatMap((v) => [
        ...gcsFelder(v).filter((f) => f !== gcsSkalen(v)[0].feld),
        ...pupillenFelder(v).slice(1),
      ]),
    ]),
    [],
  )
  /**
   * Einen Posten der Besatzung besetzen.
   *
   * Geschrieben werden zwei Dinge auf einmal — der Name für den Bogen und die
   * Benutzerkennung für die Einsicht in Unitas. Deshalb geht das nicht über
   * `setzen`, das nur ein Feld kennt.
   */
  const besetzen = (pos: Posten['pos'], person: Besetzung | null) =>
    setWerte((v) => besatzungSetzen(v, pos, person))
  // Die Zettel, wie sie in zettel.ts gebündelt sind.
  const bloecke = useMemo(() => zettelMitFeldern(), [])

  // Was die Reiter am Rand zeigen: je Block, wie viele Pflichtfelder noch
  // offen sind und wie viel überhaupt eingetragen wurde.
  const staende: ReiterStand[] = bloecke.map((b) => {
    const pflicht = b.felder.filter((f) => verlangt.get(f.id)?.stufe === 'pflicht')
    return {
      id: b.id,
      kurz: b.kurz,
      titel: b.titel,
      pflichtGesamt: pflicht.length,
      pflichtOffen: pflicht.filter((f) => !verlangt.get(f.id)?.erfuellt).length,
      gefuellt: b.felder.filter((f) => gefuellt(werte[f.id])).length,
    }
  })

  /*
   * Was um ein Feld herum steht: die Klickfläche beim Stellen einer
   * Rückfrage, die Markierung beim Lesen. Beides geht über dieselbe Stelle,
   * damit beide Seiten dieselbe Maske sehen.
   */
  const rahmen = markieren || hervorgehoben.length > 0
    ? (feldId: string, inhalt: React.ReactNode) => (
        <Feldrahmen
          markiert={markieren ? markiert.includes(feldId) : hervorgehoben.includes(feldId)}
          anklickbar={markieren}
          beschriftung={aelrdFeld(feldId)?.label}
          onKlick={() => onMarkieren?.(feldId)}
        >
          {inhalt}
        </Feldrahmen>
      )
    : undefined

  /** Den Zettel wechseln — und beim ersten Schritt darin anfangen. */
  function zumBlock(id: string) {
    setAktiverBlock(id)
    setAktiverTeil('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Einen Schritt innerhalb des Zettels wechseln. */
  function zumSchritt(id: string) {
    setAktiverTeil(id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /**
   * Alle Stationen der Reihe nach: jeder Zettel mit seinen Schritten.
   *
   * "Zurück" und "Weiter" gehen damit durch die Schritte und erst am Ende
   * eines Zettels zum nächsten — durchgeklickt wird Schritt für Schritt.
   */
  const stationen = bloecke.flatMap((b) =>
    b.gruppen && b.teile.length > 1
      ? b.teile.map((t) => ({ zettel: b.id, teil: t.id }))
      : [{ zettel: b.id, teil: '' }],
  )
  const aktuell = bloecke.find((b) => b.id === aktiverBlock)

  /**
   * Die Schritte des aktiven Zettels als zweite Reihe.
   *
   * Es gibt kein "Alle": durchgeklickt wird bewusst, Schritt für Schritt.
   * Wer alles auf einmal sehen will, nimmt die Lupe.
   */
  // Die zweite Reihe gibt es nur, wo ein Zettel einem Schema folgt — derzeit
  // allein der Erstbefund mit xABCDE. Die uebrigen zeigen ihre Abschnitte
  // untereinander, wie bisher.
  const schrittweise = Boolean(aktuell?.gruppen)
  const schritte: ReiterStand[] = (schrittweise ? aktuell?.teile ?? [] : []).map((t) => {
    const pflicht = t.felder.filter((f) => verlangt.get(f.id)?.stufe === 'pflicht')
    return {
      id: t.id,
      kurz: t.kurz,
      titel: t.titel,
      pflichtGesamt: pflicht.length,
      pflichtOffen: pflicht.filter((f) => !verlangt.get(f.id)?.erfuellt).length,
      gefuellt: t.felder.filter((f) => gefuellt(werte[f.id])).length,
    }
  })
  const gezeigterTeil = schritte.some((s) => s.id === aktiverTeil) ? aktiverTeil : schritte[0]?.id ?? ''
  const hier = stationen.findIndex(
    (s) => s.zettel === aktiverBlock && (s.teil === gezeigterTeil || s.teil === ''),
  )
  const voriger = hier > 0 ? stationen[hier - 1] : undefined
  const naechster = hier >= 0 && hier < stationen.length - 1 ? stationen[hier + 1] : undefined

  function zuStation(s: { zettel: string; teil: string }) {
    setAktiverBlock(s.zettel)
    setAktiverTeil(s.teil)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const teileZumZeigen = schrittweise
    ? (aktuell?.teile ?? []).filter((t) => schritte.length <= 1 || t.id === gezeigterTeil)
    : aktuell?.teile ?? []

  // Fortschritt über alle Felder, die der Bogen führt.
  const imWeg = bloecke.flatMap((b) => b.felder)
  const fertig = imWeg.filter((f) => gefuellt(werte[f.id])).length
  const pflichtOffen = offenePflicht(werte)
  const erwartungOffen = offeneErwartung(werte)

  // Die beiden Abkürzungen, die den größten Teil des Tippens sparen.
  const offeneUebernahme = uebernahmeUmfang(werte)
  const aktionFuer = (id: string): { text: string; onClick: () => void } | null => {
    /*
     * Beim Ansehen gibt es keine Abkürzungen.
     *
     * Sie füllen den Zettel, und gefüllt wird hier nichts. Der Kartenscan
     * wäre sogar mehr als ein Knopf ohne Wirkung: er lädt die Texterkennung
     * nach und legt ihre Sprachdaten auf dem Gerät ab. Der stillgelegte
     * Kasten hält nur Maus und Finger ab — mit der Tastatur war der Knopf
     * weiter erreichbar, und der Dialog hängt außerhalb der Sperre.
     */
    if (nurLesen) return null
    if (id === 'patient') {
      return { text: 'Gesundheitskarte einlesen (Rückseite)', onClick: () => setKartenScan(true) }
    }
    if (id === 'befund') {
      // Der Normalbefund füllt den ganzen Zettel, nicht den Schritt. Beim
      // Zeitpunkt steht er darum richtig — er geht dem Schema voraus. Über
      // "x" oder "B" sagte derselbe Knopf etwas anderes, als er tut, und
      // wiederholte sich auf jedem der sechs Schritte.
      if (teileZumZeigen.some((t) => t.kennung)) return null
      return {
        text: 'Normalbefund — alles unauffällig',
        onClick: () => setWerte((v) => ({ ...normalbefund(), ...v })),
      }
    }
    if (id === 'uebergabe' && offeneUebernahme > 0) {
      return {
        text: `Erstbefund übernehmen (${offeneUebernahme} Angaben)`,
        onClick: () => setWerte((v) => uebergabeUebernehmen(v)),
      }
    }
    return null
  }

  /**
   * Zu welchem Zettel ein Abschnitt des Bogens gehört.
   *
   * Die Suche kennt nur Abschnitte; Zettel bündeln aber mehrere davon. Ohne
   * diese Zuordnung landete ein Treffer aus dem zweiten Abschnitt eines
   * Zettels auf einem Reiter, den es nicht gibt — die Seite blieb leer.
   */
  const zettelVonAbschnitt = useMemo(() => {
    const zu: Record<string, string> = {}
    for (const z of bloecke) for (const a of z.abschnitte) zu[a] = z.id
    return zu
  }, [bloecke])

  const treffer = useMemo(() => {
    const s = suche.trim().toLowerCase()
    if (s.length < 2) return []
    return AELRD_ABSCHNITTE.flatMap((a) =>
      felderVon(a.id)
        .filter((f) => f.label.toLowerCase().includes(s))
        .map((f) => ({ feld: f, abschnitt: a })),
    ).slice(0, 12)
  }, [suche])

  // Erst die Frage zum liegenden Entwurf (ohne Patientendaten), oder warten, bis der Tresor offen ist
  if (speicherWartet || angebot) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--warm-bg)', paddingBottom: 40 }}>
        <header style={{ background: 'var(--lbf-card)', borderBottom: `0.5px solid ${LINIE}`, padding: '9px 14px' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>Patientendokumentation</div>
          <div style={{ fontSize: 11, fontStyle: 'italic', color: GRAU }}>{org.org_name}</div>
        </header>
        <div style={{ padding: '0 14px' }}>
          {speicherWartet || !angebot ? <SpeicherLaedt /> : (
            <EntwurfFrage
              key={angebotSchluessel}
              stand={angebot.stand}
              onFortsetzen={() => { setWerteRoh(angebot.werte as Werte); setWiederhergestellt(angebot.stand); setAngebot(null) }}
              onVerwerfen={() => {
                entwurfVerwerfen(entwurfSpeicher(), entwurfOrt)
                // Liegt noch ein früher aufgehobener Entwurf, kommt die Frage für ihn
                setAngebot(entwurfFinden(entwurfSpeicher(), entwurfOrt))
              }}
            />
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-bg)', paddingBottom: 40 }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 20, background: 'var(--lbf-card)', borderBottom: `0.5px solid ${LINIE}`, padding: '9px 14px' }}>
        <div style={{ display: 'flex', alignItems: fall ? 'center' : 'baseline', gap: 8 }}>
          {fall ? (
            <button
              type="button" onClick={fall.onZurueck} aria-label="Zurück"
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, margin: '-4px 0 -4px -10px', flexShrink: 0, background: 'none', border: 'none', color: ROT, cursor: 'pointer', padding: 0 }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          ) : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>{fall ? fall.titel : 'Patientendokumentation'}</div>
            <div role={fall ? 'status' : undefined} style={{ fontSize: fall ? 12 : 11, fontStyle: 'italic', color: fall?.warnt ? 'var(--lbf-warn-text-2)' : GRAU, ...(fall?.warnt ? { fontWeight: 700, lineHeight: 1.35 } : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }) }}>
              {fall ? fall.zeile : `${org.org_name} · ${fertig} von ${imWeg.length} Feldern`}
              {nurLesen ? ' · nur ansehen' : ''}
              {protokollId && !nurLesen && !laedt ? ` · ${
                aenderZustand === 'ja' ? `Änderungsfrist ${fristRestText(werte, angelegt)}`
                  : aenderZustand === 'ausstehend' ? 'wartet auf Unterschrift' : 'Frist abgelaufen'}` : ''}
              {pflichtOffen.length > 0 && !fall ? ` · ${pflichtOffen.length} Pflichtangaben offen` : ''}
              {pflichtOffen.length === 0 && !fall && erwartungOffen.length > 0 ? ` · ${erwartungOffen.length} erwartet` : ''}
              {hinweis ? ` · ${hinweis}` : ''}
            </div>
          </div>
          {/* Das Protokoll ansehen, wie es gedruckt aussieht. */}
          <button
            type="button" onClick={() => setPdfOffen(true)}
            aria-label="Protokoll als PDF ansehen" title="Protokoll als PDF ansehen"
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 38, height: 38, flexShrink: 0, borderRadius: 19,
              background: 'var(--lbf-card)', border: `0.5px solid ${LINIE}`, color: ROT,
              cursor: 'pointer', fontFamily: 'inherit', padding: 0,
            }}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4.3-4.3" />
            </svg>
          </button>
        </div>
        <div style={{ height: 3, background: 'var(--lbf-border-light)', borderRadius: 2, marginTop: 7, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${imWeg.length ? (fertig / imWeg.length) * 100 : 0}%`, background: ROT, transition: 'width .2s' }} />
        </div>
      </header>

      {/* Die Suche steht über beiden Leisten, nicht neben ihnen: sonst läge
          der oberste Schrittzettel auf ihr und verdeckte den Anfang. */}
      <div style={{ padding: '12px 14px 0', maxWidth: 830, margin: '0 auto' }}>
        {/* Die Suche bleibt immer sichtbar: sie ist der Weg zu einem Feld,
            dessen Block man nicht im Kopf hat. */}
        <div style={{ marginBottom: 10 }}>
          <input
            type="search" value={suche} onChange={(e) => setSuche(e.target.value)}
            placeholder="Feld suchen, z. B. Pupillen"
            style={{ width: '100%', padding: '9px 11px', background: 'var(--lbf-input-bg)', border: `0.5px solid ${LINIE}`, borderRadius: 999, fontFamily: 'inherit', fontSize: 14, color: TEXT, boxSizing: 'border-box' }}
          />
          {/* Beim Stellen einer Rückfrage: was das Antippen bedeutet. Ohne
              diesen Satz sieht der Beauftragte nur ein Protokoll, das sich
              nicht ausfüllen lässt. */}
        {markieren ? (
          <div style={{ marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-card)', border: `0.5px solid ${ROT}`, borderRadius: 10, fontSize: 12, fontStyle: 'italic', color: TEXT, lineHeight: 1.45 }}>
            Tippen Sie die Felder an, um die es geht.
            {markiert.length > 0 ? (
              <span style={{ fontWeight: 700, color: ROT }}>{` ${markiert.length} angetippt.`}</span>
            ) : null}
          </div>
        ) : null}
        {/* Beim Lesen: zu welchen Feldern gefragt wurde — mit dem Weg dorthin,
            denn sie stehen auf verschiedenen Zetteln. */}
        {!markieren && hervorgehoben.length > 0 ? (
          <div style={{ marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-card)', border: `0.5px solid ${ROT}`, borderRadius: 10 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: ROT, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6 }}>
              Rückfrage zu
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {hervorgehoben.map((f) => {
                const z = zettelVon(f)
                return (
                  <button
                    key={f} type="button" disabled={!z} onClick={() => z && zumBlock(z.id)}
                    style={{ padding: '5px 9px', background: 'var(--lbf-akzent-weich)', border: `0.5px solid ${LINIE}`, borderRadius: 999, color: ROT, fontFamily: 'inherit', fontSize: 11, fontWeight: 700, fontStyle: 'italic', cursor: z ? 'pointer' : 'default' }}
                  >
                    {aelrdFeld(f)?.label ?? f}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
          {/* Was das Gerät behalten hat — sichtbar, nicht heimlich. */}
        {wiederhergestellt ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-card)', border: `0.5px solid ${LINIE}`, borderRadius: 10 }}>
            <span style={{ flex: 1, fontSize: 12, fontStyle: 'italic', color: TEXT, lineHeight: 1.4 }}>
              Entwurf von diesem Gerät wiederhergestellt — Stand {standText(wiederhergestellt)}.
            </span>
            <button
              type="button"
              onClick={() => {
                entwurfVerwerfen(entwurfSpeicher(), entwurfOrt)
                setWerte({})
                setWiederhergestellt('')
              }}
              style={{ background: 'none', border: 'none', color: ROT, fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0 }}
            >
              verwerfen
            </button>
            <button
              type="button" onClick={() => setWiederhergestellt('')} aria-label="Hinweis schließen"
              style={{ background: 'none', border: 'none', color: GRAU, fontSize: 18, lineHeight: 1, padding: '0 2px', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              ×
            </button>
          </div>
        ) : null}
        {laedt ? (
          <div style={{ marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-card)', border: `0.5px solid ${LINIE}`, borderRadius: 10, fontSize: 12, fontStyle: 'italic', color: GRAU }}>
            Protokoll wird geladen …
          </div>
        ) : null}
        {ladefehler ? (
          <div style={{ marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-fehler-grund)', border: '0.5px solid #fca5a5', borderRadius: 10, fontSize: 12, fontStyle: 'italic', color: 'var(--lbf-fehler-text)' }}>
            {ladefehler}
          </div>
        ) : null}
        {protokollId && !nurLesen && !laedt && !ladefehler && aenderZustand !== 'ja' ? (
          <div style={{ marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-warn-grund)', border: '0.5px solid #fde047', borderRadius: 10, fontSize: 12, fontStyle: 'italic', color: 'var(--lbf-warn-text)', lineHeight: 1.45 }}>
            {aenderZustand === 'ausstehend'
              ? ABSENDER_TEXTE.aendernAusstehend
              : 'Die Änderungsfrist ist abgelaufen. Das Protokoll ist eingereicht, Änderungen gehen von hier nicht mehr hinaus.'}
          </div>
        ) : null}
        {sichertNicht || fall?.sichertNicht ? (
          <div style={{ marginBottom: 10, padding: '8px 11px', background: 'var(--lbf-warn-grund)', border: '0.5px solid #fde047', borderRadius: 10, fontSize: 12, fontStyle: 'italic', color: 'var(--lbf-warn-text)', lineHeight: 1.45 }}>
            Dieses Gerät behält nichts — bei einem Neuladen wäre die Eingabe weg.
            Privates Fenster oder abgeschaltete Website-Daten?
          </div>
        ) : null}
        {treffer.length > 0 ? (
            <div style={{ background: 'var(--lbf-card)', border: `0.5px solid ${LINIE}`, borderRadius: 10, marginTop: 6, overflow: 'hidden' }}>
              {treffer.map(({ feld, abschnitt }) => (
                <button
                  key={feld.id} type="button"
                  // Die Suche wechselt den Reiter.
                  onClick={() => { setSuche(''); zumBlock(zettelVonAbschnitt[abschnitt.id] ?? abschnitt.id) }}
                  style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 10, padding: '9px 11px', borderBottom: '0.5px solid rgba(var(--lbf-rot-rgb),0.06)', border: 'none', background: 'transparent', color: TEXT, textAlign: 'left', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}
                >
                  <span>{feld.label}</span>
                  <span style={{ fontSize: 11, fontStyle: 'italic', color: GRAU, textAlign: 'right' }}>{abschnitt.titel}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <main style={{ padding: '10px 14px 12px 0', maxWidth: 830, margin: '0 auto', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <Reiter staende={staende} aktiv={aktiverBlock} onWaehlen={zumBlock} />
        {schritte.length > 1 ? (
          <Reiter
            staende={schritte} aktiv={gezeigterTeil} onWaehlen={zumSchritt}
            beschriftung={`Schritte: ${aktuell?.titel ?? ''}`} schmal ueberlagernd
          />
        ) : null}
        <div style={{ flex: 1, minWidth: 0, pointerEvents: nurLesen || fall?.gesperrt ? 'none' : undefined }}>
        {aktuell ? (
          <>
            {fall && !nurLesen ? fall.oben(aktuell.id, zumBlock) : null}
            {!fall && !nurLesen && basis ? (
              <Konflikte konflikte={konflikte} werte={werte} wer={zuletztVon(basis)} ich={stand?.angemeldet?.name ?? ''} onKlaeren={klaeren} onSpringen={zumBlock} />
            ) : null}
            <Block
              id={aktuell.id} titel={aktuell.titel} teile={teileZumZeigen}
              zeigeSchritt={schritte.length > 1 || teileZumZeigen.length > 1}
              felder={aktuell.felder}
              werte={werte} setzen={setzen} aktion={aktionFuer(aktuell.id)}
              ersatz={{
                besatzung: fest.besatzung !== undefined ? <FesteAngabe label="Besatzung" wert={fest.besatzung} /> : <Besatzung orgCode={orgCode} werte={werte} onSetzen={besetzen} mitAnmeldung={!anderer} />,
                // Der Verlauf ist ein eigener Schritt des Maßnahmen-Zettels,
                // nicht eine Karte darüber: sonst stünde er auf jedem Schritt.
                'massnahmen-verlauf': <Massnahmen werte={werte} setWerte={setWerte} />,
                // Das Kurvenblatt: der Zettel führt keine Felder des Bogens,
                // sondern die Spalten des Verlaufs.
                verlauf: <Verlauf werte={werte} setWerte={setWerte} />,
              }}
              uebernommen={uebernommeneFelder}
              verlangt={verlangt}
              rahmen={rahmen}
              vorweg={{
                // Der Zeitstrahl rechnet die Kette der Statuszeiten und
                // bietet sie den Feldern darunter an.
                zeiten: <Zeitstrahl werte={werte} setWerte={setWerte} setzen={setzen} />,
              }}
              ersatzFeld={{
                // Das Schema steht an der Stelle des ersten GCS-Feldes.
                [gcsSkalen()[0].feld]: <Gcs werte={werte} setWerte={setWerte} />,
                // Der Pupillenstatus steht an der Stelle des ersten seiner
                // vier Felder.
                [pupillenFelder()[0]]: <Pupillen werte={werte} setWerte={setWerte} />,
                // Dieselben Masken für die Übergabe.
                [gcsSkalen('ub_')[0].feld]: <Gcs werte={werte} setWerte={setWerte} vorsatz="ub_" />,
                [pupillenFelder('ub_')[0]]: <Pupillen werte={werte} setWerte={setWerte} vorsatz="ub_" />,
                // Der Bogen führt je eine Schreiblinie; getippt wird in drei
                // Feldern, wie im alten Formular.
                transport_von: (
                  <Adresse
                    feld="transport_von" label="Transport von — Abfahrtsadresse" werte={werte}
                    onSetzen={(teil, w) => setWerte((v) => adresseSetzen(v, 'transport_von', teil, w))}
                  />
                ),
                transport_ziel: (
                  <Adresse
                    feld="transport_ziel" label="Transportziel — Adresse" werte={werte}
                    onSetzen={(teil, w) => setWerte((v) => adresseSetzen(v, 'transport_ziel', teil, w))}
                  />
                ),
                tracerdiagnose: (
                  <Tracerdiagnose
                    wert={String(werte.tracerdiagnose ?? '')}
                    // Setzt die Gruppe in der führenden Diagnose mit, solange
                    // dort nichts Eigenes steht.
                    onChange={(w) => setWerte((v) => diagnoseSetzen(v, w))}
                    // Schon die Gruppe genügt: sie steht damit auch als
                    // führende Diagnose, noch vor der Diagnose selbst.
                    onGruppe={(t) => setWerte((v) => gruppeVormerken(v, t))}
                  />
                ),
                fuehrende_diagnose: (
                  <FuehrendeDiagnose
                    wert={String(werte.fuehrende_diagnose ?? '')}
                    onChange={(w) => setWerte((v) => gruppeSetzen(v, w))}
                  />
                ),
                ...Object.fromEntries(Object.entries(fest).map(([f, w]) => [f, <FesteAngabe key={f} label={aelrdFeld(f)?.label ?? f} wert={w} />])),
              }}
            />

            {/*
              * Abgesendet wird nur gegen einen Stand, der wirklich geladen
              * ist. Schlug das Laden fehl, stünden in der Maske die Werte
              * des zuletzt angefangenen Entwurfs dieses Geräts — und das
              * Absenden schriebe sie über ein fremdes Protokoll.
              */}
            {fall && aktuell.id === 'abschluss' && !nurLesen ? fall.abschluss(zumBlock) : null}
            {!fall && aktuell.id === 'abschluss' && !nurLesen && !laedt && !ladefehler ? (
              <Absenden
                werte={werte} orgId={org.id} orgCode={orgCode} protokollId={protokollId} angelegt={angelegt}
                stand={stand} alterServer={alterServer}
                anderer={anderer} onAnderer={andererWaehlen}
                kennung={kennung} onKennung={setKennung}
                basis={basis} ungeklaert={konflikte.length} onVeraltet={basis ? zusammenbringen : undefined}
                onSpringen={zumBlock}
                onGesendet={(g) => {
                  // Ein geändertes Protokoll hat keinen Entwurf auf dem Gerät
                  if (!g.geaendert) entwurfVerwerfen(entwurfSpeicher(), entwurfOrt)
                  setWiederhergestellt('')
                  setGesendet(g)
                }}
              />
            ) : null}

            {/* Weiter von Zettel zu Zettel, ohne an den Rand greifen zu müssen. */}
            <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
              <button
                type="button" disabled={!voriger}
                onClick={() => voriger && zuStation(voriger)}
                style={{ flex: 1, padding: '11px 12px', background: 'transparent', border: `0.5px solid ${LINIE}`, borderRadius: 12, color: voriger ? GRAU : 'transparent', fontFamily: 'inherit', fontSize: 11, fontWeight: 700, cursor: voriger ? 'pointer' : 'default' }}
              >
                ‹ Zurück
              </button>
              <button
                type="button" disabled={!naechster}
                onClick={() => naechster && zuStation(naechster)}
                style={{ flex: 2, padding: '11px 12px', background: naechster ? ROT_GRUND : 'rgba(var(--lbf-rot-rgb),0.2)', border: 'none', borderRadius: 12, color: '#fff', fontFamily: 'inherit', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: naechster ? 'pointer' : 'default' }}
              >
                Weiter ›
              </button>
            </div>
          </>
        ) : (
          <div style={{ padding: '30px 12px', textAlign: 'center', fontSize: 13, fontStyle: 'italic', color: GRAU }}>
            Dieser Block führt keine Felder.
          </div>
        )}
        </div>
      </main>

      {gesendet ? (
        <div
          role="dialog" aria-label="Protokoll abgesendet"
          style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'var(--warm-bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}
        >
          <div style={{ fontSize: 44, fontWeight: 800, color: ROT, lineHeight: 1 }}>✓</div>
          <div style={{ fontSize: 17, fontStyle: 'italic', fontWeight: 700, color: TEXT, marginTop: 12 }}>
            {gesendet.offline ? 'Auf dem Gerät gesichert' : gesendet.geaendert ? 'Änderungen übernommen' : 'Protokoll abgesendet'}
          </div>
          <div style={{ fontSize: 13, fontStyle: 'italic', color: GRAU, marginTop: 6, maxWidth: 320, lineHeight: 1.5 }}>
            {gesendet.offline
              ? (gesendet.meldung || 'Ohne Netz gespeichert. Geht raus, sobald wieder Netz da ist.')
              : gesendet.geaendert
                ? 'Die Änderungsfrist bleibt, wie sie war.'
                : gesendet.alterWeg
                  ? ABSENDER_TEXTE.alterWegGesendet
                  : gesendet.absender?.status === 'bestaetigt'
                    ? 'Es steht jetzt in Unitas, bei der erkannten Besatzung und beim Absender.'
                    : 'Es steht jetzt in Unitas, bei der erkannten Besatzung.'}
          </div>
          {gesendet.nummer ? (
            <div style={{ fontSize: 15, fontWeight: 700, color: ROT, marginTop: 10, fontVariantNumeric: 'tabular-nums' }}>
              {gesendet.nummer}
            </div>
          ) : null}
          {gesendet.geaendert ? (
            <button
              type="button" onClick={() => setGesendet(null)}
              style={{ marginTop: 22, padding: '13px 22px', background: ROT_GRUND, border: 'none', borderRadius: 12, color: '#fff', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer' }}
            >
              Schließen
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                // Das nächste Protokoll bekommt eine neue Kennung und fängt beim eigenen Namen an
                setWerte({}); setKennung(''); setAnderer(false); vorbelegt.current = false
                setGesendet(null); zumBlock('patient')
              }}
              style={{ marginTop: 22, padding: '13px 22px', background: ROT_GRUND, border: 'none', borderRadius: 12, color: '#fff', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer' }}
            >
              Neues Protokoll
            </button>
          )}
          {inApp ? (
            <div style={{ marginTop: 14 }}>
              <Textknopf onClick={() => navigate('/unitas')}>{ABSENDER_TEXTE.zurueckUnitas}</Textknopf>
            </div>
          ) : null}
          {/* Fremdes Gerät: wer angemeldet gesendet hat, meldet sich hier wieder ab */}
          {!inApp ? <AbmeldenNachSenden /> : null}
        </div>
      ) : null}

      {pdfOffen ? (
        <Suspense fallback={null}>
          <PdfAnsicht
            zumFormular={pdfZuerst}
            hinweis={hinweis}
            werte={werte}
            organisation={org.org_name}
            onSchliessen={() => setPdfOffen(false)}
          />
        </Suspense>
      ) : null}

      {kartenScan && !nurLesen ? (
        <Suspense fallback={null}>
          <KartenScan
            onSchliessen={() => setKartenScan(false)}
            onUebernehmen={(ausDerKarte) => {
              // Was schon im Formular steht, bleibt stehen: die Besatzung hat
              // es eingetragen, die Kamera hat es nur gelesen.
              setWerte((v) => {
                const aus = { ...v }
                for (const [id, wert] of Object.entries(ausDerKarte)) {
                  if (!gefuellt(aus[id])) aus[id] = wert
                }
                return aus
              })
              setKartenScan(false)
            }}
          />
        </Suspense>
      ) : null}
    </div>
  )
}
