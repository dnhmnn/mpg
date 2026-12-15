// Bausteine der App Einsätze im Entwurf A mit Tiefe (Owner, 11.12.2026: „A sehr deutlich“; Vorbild ARTE Mediathek):
// Zahlenzeile im Kopf, Abschnittskopf, Aufmacher mit „Auch laufend“, Reihe zum seitlichen Wischen, Karte mit Plakat,
// Werkzeug-Scheiben, Zeilen-Bündel. Aussehen in EZA_CSS (stil.ts): Klassen „eza-“, nur unter der Klasse .eza am
// Rahmen dieser App (Einsaetze.tsx). Was auf Karten und im Aufmacher steht, rechnet start.ts.
import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../benutzer/bausteine'
import { alleZeigen, type KartenDaten } from './start'

/** Eine Zeile großer Zahlen im roten Kopf, Trennlinien wie eingraviert. Noch nicht geladen: „–“. */
export function KopfZahlen({ zahlen }: { zahlen: { wert: string; name: string }[] }) {
  return (
    <div className="eza-zahlen">
      {zahlen.map(z => <div key={z.name}><b>{z.wert}</b><small>{z.name}</small></div>)}
    </div>
  )
}

export interface Aktion { text: string; onClick: () => void; label?: string }

/** Rotes Section-Label, daneben die Anzahl, rechts eine Aktion („Alle“). */
export function AbKopf({ titel, zahl, aktion, erst, id, rechts }: {
  titel: string; zahl?: React.ReactNode; aktion?: Aktion; erst?: boolean; id?: string; rechts?: React.ReactNode
}) {
  return (
    <div className={`eza-ab${erst ? ' erst' : ''}`}>
      <h2 id={id}>{titel}</h2>
      {zahl !== undefined && zahl !== null && zahl !== '' && <em>{zahl}</em>}
      {(aktion || rechts) && (
        <span className="eza-ab-rechts">
          {aktion && <button type="button" className="eza-ab-tun" aria-label={aktion.label} onClick={aktion.onClick}>{aktion.text}</button>}
          {rechts}
        </span>
      )}
    </div>
  )
}

/**
 * Reihe mit Karten zum seitlichen Wischen. Die nächste Karte schaut an; die Reihe gibt den Schatten oben und unten
 * Platz (EZA_CSS). Mit Maus (am Rechner) blättern zwei Pfeile im Abschnittskopf; am Telefon sind sie aus.
 * alle: ab ALLE_AB Karten steht im Kopf „Alle“; dann zeigt die Reihe statt der Karten die Liste (ein Bündel mit
 * Zeilen, auch alles über REIHE_MAX hinaus) und im Kopf „Weniger“. Der Knopf bleibt dabei derselbe (der Fokus bleibt).
 * In der Liste brechen Titel und kleine Zeile um (Marke und Frist rechts lassen am Telefon wenig Platz).
 */
export function Reihe({ titel, zahl, aktion, erst, alle, children }: {
  titel: string; zahl?: React.ReactNode; aktion?: Aktion; erst?: boolean
  alle?: { n: number; an: boolean; setzen: (an: boolean) => void; liste: () => React.ReactNode }
  children: React.ReactNode
}) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [rand, setRand] = useState({ links: false, rechts: false })
  const alsListe = !!alle && alle.an
  const pruefen = useCallback(() => {
    const el = ref.current
    if (!el) return
    const links = el.scrollLeft > 4
    const rechts = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setRand(r => (r.links === links && r.rechts === rechts ? r : { links, rechts }))
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener('scroll', pruefen, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(pruefen) : null
    ro?.observe(el)
    return () => { el.removeEventListener('scroll', pruefen); ro?.disconnect() }
  }, [pruefen, alsListe])
  // Kommen Karten dazu, ändert sich die Breite des Inhalts, nicht die der Reihe
  useEffect(() => { pruefen() })
  const blaettern = (r: 1 | -1) => {
    const el = ref.current
    if (!el) return
    const ruhig = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: r * Math.max(180, el.clientWidth * 0.8), behavior: ruhig ? 'auto' : 'smooth' })
  }
  const pfeile = !alsListe && (rand.links || rand.rechts) && (
    <span className="eza-blaettern">
      <button type="button" aria-label={`${titel}: zurück blättern`} disabled={!rand.links} onClick={() => blaettern(-1)}><Icon n="zurueck" /></button>
      <button type="button" aria-label={`${titel}: weiter blättern`} disabled={!rand.rechts} onClick={() => blaettern(1)}><Icon n="weiter" /></button>
    </span>
  )
  const umschalten: Aktion | undefined = alle && (alle.an || alleZeigen(alle.n))
    ? alle.an
      ? { text: 'Weniger', label: `${titel}: wieder als Reihe zeigen`, onClick: () => alle.setzen(false) }
      : { text: 'Alle', label: `${titel}: alle als Liste zeigen`, onClick: () => alle.setzen(true) }
    : undefined
  return (
    <section className="eza-sektion" aria-labelledby={id}>
      <AbKopf id={id} titel={titel} zahl={zahl} aktion={aktion ?? umschalten} erst={erst} rechts={pfeile || undefined} />
      {alsListe && alle ? <Buendel className="umbruch">{alle.liste()}</Buendel> : <div ref={ref} className="eza-reihe">{children}</div>}
    </section>
  )
}

/**
 * Karte: weißes Passepartout, darin das Plakat (Papier mit Tiefe) mit Datum oder Hauptzahl; läuft: dunkel wie der
 * Kopf; Probe: eingelassen und gestrichelt. Darunter Titel, eine Zeile und was zu tun ist. Ohne onClick steht sie
 * nur zum Lesen da (kein Knopf, sinkt nicht). Eine lange Hauptzahl (mehr als fünf Zeichen, etwa „71/83-1“) steht
 * kleiner, damit sie ins Plakat passt.
 */
export function Karte({ k, onClick }: { k: KartenDaten; onClick?: () => void }) {
  const inhalt = (
    <>
      <span className={`eza-plakat${k.ton ? ` ${k.ton}` : ''}`}>
        <span className="o"><span>{k.oben}</span>{k.marke && <span className="r">{k.marke}</span>}</span>
        <span className="m"><span className={`z${k.zahl.length > 5 ? ' lang' : ''}`}>{k.zahl}{k.einheit && <small>{k.einheit}</small>}</span>{k.unter && <span className="u">{k.unter}</span>}</span>
      </span>
      <b className="eza-k-titel">{k.titel}</b>
      {k.zeile && <span className="eza-k-zeile">{k.zeile}</span>}
      {k.tun && <span className={`eza-k-tun${k.tunArt ? ` ${k.tunArt}` : ''}`}>{k.tun}</span>}
    </>
  )
  const klasse = `eza-karte${k.ton === 'probe' ? ' probe' : ''}`
  if (!onClick) return <div className={`${klasse} still`} role="group" aria-label={k.label || undefined}>{inhalt}</div>
  return <button type="button" className={klasse} onClick={onClick} aria-label={k.label || undefined}>{inhalt}</button>
}

/**
 * Aufmacher: die höchste Ebene der Seite. Kicker (läuft seit …), Titel mit rotem Kürzel, eine Zeile, Hauptknopf und
 * leiser Weg. Probe als eingelassene, gestrichelte Marke.
 */
export function Aufmacher({ kicker, zusatz, probe, code, rest, zeile, vor, leise, label }: {
  kicker: string; zusatz?: string; probe?: boolean; code: string; rest: string; zeile?: string; vor?: Aktion; leise?: Aktion; label?: string
}) {
  return (
    <section className={`eza-auf${probe ? ' probe' : ''}`} aria-label={label}>
      <div className="eza-kicker">
        {kicker}{zusatz && <span className="g"> · {zusatz}</span>}
        {probe && <span className="eza-probe-marke">Probe</span>}
      </div>
      <h2 className="eza-auf-titel">{code && <span className="code">{code}</span>}{code && rest ? ' ' : ''}{rest}</h2>
      {zeile && <p className="eza-auf-zeile">{zeile}</p>}
      {(vor || leise) && (
        <div className="eza-auf-tun">
          {vor && <button type="button" className="eza-vor" aria-label={vor.label} onClick={vor.onClick}>{vor.text}</button>}
          {leise && <button type="button" className="eza-leise" aria-label={leise.label} onClick={leise.onClick}>{leise.text}</button>}
        </div>
      )}
    </section>
  )
}

/**
 * „Auch laufend“: ein zweites Blatt, das unter dem Aufmacher hervorschaut. Zeit und „+2“ (weitere laufende) bleiben
 * zusammen; wird es am Telefon eng, bricht die Zeile vor der Zeit um, nie mitten darin.
 */
export function AuchLaufend({ titel, seit, weitere, onClick }: { titel: string; seit: string; weitere: number; onClick: () => void }) {
  const label = `Auch laufend: ${titel}${seit ? `, ${seit}` : ''}${weitere > 0 ? `, und ${weitere} ${weitere === 1 ? 'weiterer' : 'weitere'}` : ''}`
  return (
    <button type="button" className="eza-auch" onClick={onClick} aria-label={label}>
      <span>Auch laufend: <b>{titel}</b>{(seit || weitere > 0) && <> <span className="n">{seit && <i>{seit}</i>}{weitere > 0 && <>{seit ? ' ' : ''}+{weitere}</>}</span></>}</span>
      <Icon n="weiter" />
    </button>
  )
}

/** Werkzeuge der Führung: erhabene Scheiben (Telefon nebeneinander, Rechner in einer Zeile mit Text daneben). */
export function Werkzeuge({ children }: { children: React.ReactNode }) {
  const n = React.Children.toArray(children).length
  return <nav className="eza-werkzeuge" aria-label="Werkzeuge" style={{ ['--n' as string]: Math.max(1, n) }}>{children}</nav>
}

export function Werkzeug({ sym, text, onClick }: { sym: React.ReactNode; text: string; onClick: () => void }) {
  return (
    <button type="button" className="eza-wz" onClick={onClick}>
      <i aria-hidden="true">{sym}</i><span>{text}</span>
    </button>
  )
}

/** Zeilen in einem Bündel: eine weiße Karte, die wenig über dem Blatt liegt. */
export function Buendel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`eza-liste${className ? ` ${className}` : ''}`}>{children}</div>
}

/**
 * Kleine Zeile aus Teilen mit „ · “: In Bündeln, die umbrechen, bricht sie nur an den Trennern um, nicht mitten in
 * einem kurzen Teil („Nr. 2026-0431“ würde sonst am Bindestrich geteilt). Lange Teile dürfen weiter umbrechen.
 */
function UnterZeile({ text }: { text: React.ReactNode }) {
  if (typeof text !== 'string' || !text.includes(' · ')) return <>{text}</>
  return <>{text.split(' · ').map((t, i) => <React.Fragment key={i}>{i > 0 && ' · '}{t.length <= 18 ? <span className="nw">{t}</span> : t}</React.Fragment>)}</>
}

/**
 * Eine Zeile im Bündel: vorn Tag oder Symbol, Titel und kleine Zeile, rechts ein Wert und der Pfeil. offen: Zeile
 * klappt etwas auf oder zu (Pfeil nach unten bzw. oben, aria-expanded). Ohne onClick eine Zeile nur zum Lesen (ohne
 * Pfeil, sinkt nicht). disabled: Knopf ausgegraut (etwa ein Export ohne Daten).
 */
export function BuendelZeile({ vorn, titel, unter, wert, wertStill, marke, akzent, aus, offen, onClick, label, disabled }: {
  vorn?: React.ReactNode; titel: React.ReactNode; unter?: React.ReactNode; wert?: React.ReactNode; wertStill?: boolean
  marke?: React.ReactNode; akzent?: boolean; aus?: boolean; offen?: boolean; onClick?: () => void; label?: string; disabled?: boolean
}) {
  const klasse = `eza-zl${akzent ? ' akzent' : ''}${aus ? ' aus' : ''}`
  const inhalt = (
    <>
      {vorn}
      <span className="tx"><b>{titel}</b>{unter && <small><UnterZeile text={unter} /></small>}</span>
      {marke}
      {wert !== undefined && wert !== null && wert !== '' && <span className={`wert${wertStill ? ' still' : ''}`}>{wert}</span>}
    </>
  )
  if (!onClick) return <div className={`${klasse} info`} aria-label={label}>{inhalt}</div>
  return (
    <button type="button" className={klasse} onClick={onClick} aria-expanded={offen} aria-label={label} disabled={disabled}>
      {inhalt}
      <Icon n={offen === undefined ? 'weiter' : 'runter'} className={`pf${offen ? ' auf' : ''}`} />
    </button>
  )
}

/** Tag wie im Kalender: Wochentag klein, Tageszahl groß, schräg und rot. Leer: hält nur den Platz (Zeile „N weitere“). */
export function TagFeld({ wochentag = '', tag = '' }: { wochentag?: string; tag?: string }) {
  return <span className="eza-tag" aria-hidden={!tag || undefined}>{wochentag && <small>{wochentag}</small>}{tag && <b>{tag}</b>}</span>
}

/** Symbol vorn in einer Zeile (rot). */
export function ZeilenIcon({ children }: { children: React.ReactNode }) {
  return <span className="ic" aria-hidden="true">{children}</span>
}

// ── Ein Einsatz und die Unterseiten (Teil 2 des Entwurfs; Rechnung in ansicht.ts) ──────────────────

/**
 * Zeile im roten Kopf unter dem Titel statt Pillen: Stand und Herkunft klein in Versalien, Probe als eingelassene
 * Marke, darunter schräg die Zeit (oder eine andere kurze Angabe).
 */
export function KopfMeta({ marken, probe, zeit }: { marken: string[]; probe?: boolean; zeit?: React.ReactNode }) {
  const m = marken.filter(Boolean)
  if (!m.length && !probe && !zeit) return null
  return (
    <p className="eza-meta">
      {m.map((x, i) => <React.Fragment key={x}>{i > 0 && <span className="p" aria-hidden="true">·</span>}<b>{x}</b></React.Fragment>)}
      {probe && <span className="eza-probe-marke">Probe</span>}
      {zeit && <>{(m.length > 0 || probe) && <br />}<i>{zeit}</i></>}
    </p>
  )
}

/**
 * Aufmacher mit einer großen Angabe (Stärke, Einsatzort): Kicker, groß die Angabe, eine Zeile darunter; nach einem
 * eingeprägten Strich die Folge (rote Zahl, Text, kleine Zeile) mit einem Knopf daneben (umbruch: Knopf darunter).
 */
export function GrossAufmacher({ kicker, gross, klein, unter, folge, knopf, umbruch, label, children }: {
  kicker: string; gross: React.ReactNode; klein?: boolean; unter?: React.ReactNode
  folge?: { zahl?: number; text: React.ReactNode; zeile?: React.ReactNode }; knopf?: React.ReactNode; umbruch?: boolean; label?: string
  children?: React.ReactNode
}) {
  return (
    <section className="eza-auf zahl" aria-label={label}>
      <div className="eza-kicker">{kicker}</div>
      {klein ? <h2 className="eza-auf-titel klein">{gross}</h2> : <b className="eza-gross">{gross}</b>}
      {unter && <span className="eza-unter">{unter}</span>}
      {children}
      {(folge || knopf) && <>
        <div className="eza-strich" />
        <div className={`eza-folge${umbruch ? ' umbruch' : ''}`}>
          {folge && <span>{!!folge.zahl && <><b>{folge.zahl}</b> </>}{folge.text}{folge.zeile && <i>{folge.zeile}</i>}</span>}
          {knopf}
        </div>
      </>}
    </section>
  )
}

/** Leiser Weg unter dem Aufmacher („Person eintragen“): Symbol und Text in Rot, darunter klein eine Zeile. */
export function PlusWeg({ sym, text, unter, onClick, disabled }: { sym: React.ReactNode; text: string; unter?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="eza-plus" onClick={onClick} disabled={disabled}>
      {sym}<span><span>{text}</span>{unter && <small>{unter}</small>}</span>
    </button>
  )
}

/** Kopf über einem Bündel je Fahrzeug: Funkrufname in Rot, rechts Name und Zahl. */
export function GruppenKopf({ titel, zusatz, id }: { titel: string; zusatz?: string; id?: string }) {
  return <div className="eza-gruppe-kopf"><h2 id={id}>{titel}</h2>{zusatz && <em>{zusatz}</em>}</div>
}

/** Bündel mit Personen (Status als Streifen links). */
export function Gruppe({ children, label }: { children: React.ReactNode; label?: string }) {
  return <div className="eza-gruppe" role={label ? 'group' : undefined} aria-label={label}>{children}</div>
}

/**
 * Eine Person flach in der Gruppe: Streifen links nach dem Stand (offen rot, bestätigt grün, abgelehnt, still grau),
 * Name groß und schräg, darunter Funktion und Zeit, Atemschutz in Rot. Rechts die Marke oder ein Knopf (Bestätigen).
 * onClick: die ganze Zeile öffnet den Eintrag; der Knopf steht daneben, nicht darin.
 */
export function PersonEintrag({ ton, name, unter, atemschutz, notiz, marke, zusatz, knopf, onClick, label }: {
  ton: 'offen' | 'ok' | 'aus' | 'still'; name: React.ReactNode; unter?: React.ReactNode; atemschutz?: string; notiz?: string
  marke?: string; zusatz?: string; knopf?: React.ReactNode; onClick?: () => void; label?: string
}) {
  const inhalt = (
    <>
      <span className="tx">
        <b>{name}</b>
        {(unter || atemschutz) && <small>{unter}{atemschutz && <>{unter && <br />}<span className="as">{atemschutz}</span></>}</small>}
        {notiz && <small className="notiz">{notiz}</small>}
      </span>
      {(marke || zusatz) && <span className={`eza-marke ${ton}`}>{marke && <b>{marke}</b>}{zusatz && <i>{zusatz}</i>}</span>}
    </>
  )
  return (
    <div className={`eza-person ${ton}`}>
      {onClick ? <button type="button" className="eza-person-tun" onClick={onClick} aria-label={label}>{inhalt}</button> : <span className="eza-person-tun">{inhalt}</span>}
      {knopf}
    </div>
  )
}

/** Am Ende: leise Wege (Wieder öffnen, Löschen), darunter ein Satz. */
export function EndeWege({ children, hinweis }: { children: React.ReactNode; hinweis?: string }) {
  return <div className="eza-ende">{children}{hinweis && <i>{hinweis}</i>}</div>
}
