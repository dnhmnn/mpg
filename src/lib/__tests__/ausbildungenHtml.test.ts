// Prüffälle zu src/lib/ausbildungen/html.ts (Durchsicht 03.12.2026: Stored XSS über Textblöcke der
// Lernbücher; KI-Text ohne Absätze; Links im Wissensanhang ohne Prüfung des Schemas).
import { describe, expect, it } from 'vitest'
import { htmlAlsText, htmlBereinigen, htmlIstSauber, sichereAdresse, textAlsHtml } from '../ausbildungen/html'

const ERLAUBT = /^<\/?(p|br|b|strong|i|em|u|ul|ol|li)>$/
const NBSP = String.fromCharCode(0xA0)

/** Die Ausgabe enthält nur erlaubte Tags ohne Attribute, maskierten Text und ist wohlgeformt */
function pruefeSicher(html: string) {
  const tags = html.match(/<[^>]*>/g) || []
  for (const t of tags) expect(t).toMatch(ERLAUBT)
  const text = html.replace(/<\/?(p|br|b|strong|i|em|u|ul|ol|li)>/g, '')
  expect(text).not.toMatch(/[<>]/)
  expect(text.replace(/&(amp|lt|gt|nbsp);/g, '')).not.toMatch(/&/)
  const stapel: string[] = []
  for (const t of tags) {
    const m = /^<(\/?)([a-z]+)>$/.exec(t)!
    if (m[2] === 'br') { expect(m[1]).toBe(''); continue }
    if (!m[1]) stapel.push(m[2])
    else expect(stapel.pop()).toBe(m[2])
  }
  expect(stapel).toEqual([])
}

function bereinigt(eingabe: string): string {
  const aus = htmlBereinigen(eingabe)
  pruefeSicher(aus)
  expect(htmlBereinigen(aus)).toBe(aus)
  return aus
}

describe('htmlBereinigen: sauberes HTML aus dem Editor bleibt, wie es ist', () => {
  it('erlaubte Tags ohne Attribute', () => {
    for (const h of [
      '<p>Hallo <b>Welt</b></p>',
      '<p>Erste Hilfe: <strong>ABCDE</strong> und <em>SAMPLER</em>, <i>kursiv</i>, <u>unterstrichen</u></p>',
      '<ul><li>eins</li><li>zwei</li></ul><ol><li>drei</li></ol>',
      'Text ohne Absatz<br>zweite Zeile',
      '<p><br></p>',
      '<ul><li>a<ul><li>b</li></ul></li></ul>',
      '<li>x</li>'.replace(/^/, '<ol>') + '</ol>',
      'a &amp; b &lt; c &gt; d',
      'Lena Berger sagt: "Druck 30:2"',
      '<p>Übung für Ärztinnen – „Zitat“ mit ß und €</p>',
      '',
    ]) {
      expect(bereinigt(h)).toBe(h)
      expect(htmlIstSauber(h)).toBe(true)
    }
  })
  it('kein Text ergibt leer', () => {
    for (const w of [null, undefined, 12, {}, ['<p>x</p>']]) expect(htmlBereinigen(w)).toBe('')
    expect(htmlIstSauber(null)).toBe(false)
  })
  it('Großbuchstaben und Leerraum im Tag', () => {
    expect(bereinigt('<P>X</P>')).toBe('<p>X</p>')
    expect(bereinigt('<b\n>x</b\n>')).toBe('<b>x</b>')
    expect(bereinigt('<STRONG>x</strong>')).toBe('<strong>x</strong>')
  })
  it('br in allen Schreibweisen', () => {
    expect(bereinigt('a<br/>b<br />c<BR>d</br>e')).toBe('a<br>b<br>c<br>d<br>e')
  })
  it('Zeilen aus contentEditable (div) werden Absätze', () => {
    expect(bereinigt('Erste<div>Zweite</div><div><br></div><div>Dritte</div>')).toBe('Erste<p>Zweite</p><p><br></p><p>Dritte</p>')
    expect(bereinigt('<div><div>a</div></div>')).toBe('<p>a</p>')
    expect(bereinigt('<h1>Titel</h1><blockquote>Zitat</blockquote>')).toBe('<p>Titel</p><p>Zitat</p>')
  })
  it('Zeichenreferenzen werden gelesen und wieder maskiert', () => {
    expect(bereinigt('<p>Groß &amp; klein &auml; &#228; &#xE4; &nbsp;x</p>')).toBe('<p>Groß &amp; klein ä ä ä &nbsp;x</p>')
    expect(bereinigt('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(bereinigt('&amp;lt;b&amp;gt;')).toBe('&amp;lt;b&amp;gt;')
    expect(bereinigt('&unbekannt; &amp')).toBe('&amp;unbekannt; &amp;')
    expect(bereinigt('&#0;&#x110000;&#xD800;')).toBe(String.fromCharCode(0xFFFD).repeat(3))
    expect(bereinigt('&#128;')).toBe('€')
    expect(bereinigt(`a${NBSP}b`)).toBe('a&nbsp;b')
  })
})

describe('htmlBereinigen: XSS-Varianten', () => {
  const faelle: [string, string][] = [
    ['<img src=x onerror=alert(1)>', ''],
    ['<IMG SRC=JaVaScRiPt:alert(1)>', ''],
    ['<img src="x" onerror="alert(document.cookie)">Text', 'Text'],
    ['<img alt="a>b" src=x onerror=alert(1)>Text', 'Text'],
    ["<img alt='a>b' src=x onerror=alert(1)>Text", 'Text'],
    ['<p onclick="alert(1)">x</p>', '<p>x</p>'],
    ['<p/onclick=alert(1)>x', '<p>x</p>'],
    ['<b onmouseover=alert(1)>x</b>', '<b>x</b>'],
    ['<b style="x:expression(alert(1))">x</b>', '<b>x</b>'],
    ['<script>alert(1)</script>Hallo', 'Hallo'],
    ['<SCRIPT>alert(1)</SCRIPT>', ''],
    ['<ScRiPt>alert(1)</sCrIpT>nach', 'nach'],
    ['<script>alert("</p>")</script>', ''],
    ['<script src=//boese.example/x.js></script>', ''],
    ['<script>alert(1)', ''],
    ['<script/xss src=x>alert(1)</script>', ''],
    ['<<script>alert(1)//<</script>', '&lt;'],
    ['<a href="javascript:alert(1)">Klick</a>', 'Klick'],
    ['<a href="&#106;avascript:alert(1)">x</a>', 'x'],
    ['<a href="jav&#x09;ascript:alert(1)">x</a>', 'x'],
    ['<svg onload=alert(1)><circle/></svg>nach', 'nach'],
    ['<svg/onload=alert(1)>', ''],
    ['<svg><script>alert(1)</script></svg>', ''],
    ['<svg><style></svg><img src=x onerror=alert(1)></style>', ''],
    ['<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', ''],
    ['<math href="javascript:alert(1)">x</math>', ''],
    ['<style>body{background:url(javascript:alert(1))}</style>Text', 'Text'],
    ['<style><img src=x onerror=alert(1)></style>', ''],
    ['<iframe src="javascript:alert(1)"></iframe>', ''],
    ['<iframe srcdoc="<script>alert(1)</script>">', ''],
    ['<iframe><img src=x onerror=alert(1)></iframe>nach', 'nach'],
    ['<object data="javascript:alert(1)"></object>', ''],
    ['<embed src=x>Text', 'Text'],
    ['<input autofocus onfocus=alert(1)>', ''],
    ['<details open ontoggle=alert(1)>x</details>', '<p>x</p>'],
    ['<template><img src=x onerror=alert(1)></template>T', 'T'],
    ['<base href="javascript:alert(1)//">', ''],
    ['<meta http-equiv="refresh" content="0;url=javascript:alert(1)">', ''],
    ['<link rel=stylesheet href=//boese.example/x.css>', ''],
    ['<form action="javascript:alert(1)"><input type=submit></form>', ''],
    ['<plaintext><img src=x onerror=alert(1)>', ''],
    ['<xmp><img src=x onerror=alert(1)></xmp>', ''],
    ['<textarea><img src=x onerror=alert(1)></textarea>', ''],
    ['<title><img src=x onerror=alert(1)></title>', ''],
    ['<noembed><img src=x onerror=alert(1)></noembed>', ''],
    ['<!-- <script>alert(1)</script> -->Text', 'Text'],
    ['<!--><img src=x onerror=alert(1)>-->', '--&gt;'],
    ['<!-- offen <img src=x onerror=alert(1)>', ''],
    ['<!DOCTYPE html><p>a</p>', '<p>a</p>'],
    ['<p>a</p><?xml version="1.0"?>b', '<p>a</p>b'],
    ['<![CDATA[<img src=x onerror=alert(1)>]]>', ']]&gt;'],
    ['<div style="width: expression(alert(1))">', ''],
    ['<video><source onerror=alert(1)></video>', ''],
    ['<audio src=x onerror=alert(1)>', ''],
    ['<marquee onstart=alert(1)>x</marquee>', 'x'],
    ['<body onload=alert(1)>x', 'x'],
    ['<p title="abc', ''],
    ['<p', ''],
    ['a<b', 'a'],
    ['</p>nur Text', 'nur Text'],
    ['</ x>Text', 'Text'],
    ['</>Text', 'Text'],
    ['a </', 'a &lt;/'],
    // „<“ vor einem Zeichen, das kein ASCII-Buchstabe ist, ist Text (wie im Browser)
    ['<ſcript>alert(1)</ſcript>', '&lt;ſcript&gt;alert(1)'],
    ['<scr<script>ipt>alert(1)</script>', 'ipt&gt;alert(1)'],
    ['javascript:alert(1)', 'javascript:alert(1)'],
  ]
  for (const [eingabe, erwartet] of faelle) {
    it(JSON.stringify(eingabe).slice(0, 80), () => {
      expect(bereinigt(eingabe)).toBe(erwartet)
    })
  }

  it('noscript mit End-Tag im Attribut: das img bleibt weg', () => {
    const aus = bereinigt('<noscript><p title="</noscript><img src=x onerror=alert(1)>">')
    expect(aus).not.toMatch(/img|onerror/)
  })
  it('verschachtelt und gemischt', () => {
    const aus = bereinigt('<p><svg><style><a id="</style><img src=1 onerror=alert(1)>"></a></svg></p><p>danach</p>')
    expect(aus).not.toMatch(/img|onerror|svg|style/)
    expect(aus).toContain('danach')
  })
  it('Steuerzeichen und NUL fallen weg', () => {
    expect(bereinigt('a' + String.fromCharCode(0) + 'b' + String.fromCharCode(7) + 'c')).toBe('abc')
    expect(bereinigt('<scr' + String.fromCharCode(0) + 'ipt>alert(1)</script>')).not.toMatch(/script/)
  })
  it('tiefe Verschachtelung bleibt begrenzt und wohlgeformt', () => {
    const tief = '<b><i>'.repeat(500) + 'x' + '</i></b>'.repeat(500)
    const aus = bereinigt(tief)
    expect(aus).toContain('x')
    expect(aus.length).toBeLessThan(200)
    const listen = '<ul><li>'.repeat(200) + 'y'
    expect(bereinigt(listen)).toContain('y')
  })
})

describe('htmlBereinigen: Aufbau wie im Browser', () => {
  it('ein neuer Absatz schließt den offenen', () => {
    expect(bereinigt('<p>a<p>b')).toBe('<p>a</p><p>b</p>')
    expect(bereinigt('<p>a<ul><li>b</li></ul>c')).toBe('<p>a</p><ul><li>b</li></ul>c')
  })
  it('Listenpunkte: ohne Liste kommt eine dazu, ein neuer Punkt schließt den alten', () => {
    expect(bereinigt('<li>x')).toBe('<ul><li>x</li></ul>')
    expect(bereinigt('<ul><li>a<li>b</ul>')).toBe('<ul><li>a</li><li>b</li></ul>')
    expect(bereinigt('<ol><li>a<ul><li>b</ul><li>c</ol>')).toBe('<ol><li>a<ul><li>b</li></ul></li><li>c</li></ol>')
    expect(bereinigt('<ol><li>a<ul><li>b</ol>nach')).toBe('<ol><li>a<ul><li>b</li></ul></li></ol>nach')
  })
  it('Auszeichnung über Absätze hinweg gilt weiter (wie im Browser)', () => {
    expect(bereinigt('<b>a<p>b</p>c</b>')).toBe('<b>a</b><p><b>b</b></p><b>c</b>')
    expect(bereinigt('<b><i>x</b>y</i>')).toBe('<b><i>x</i></b><i>y</i>')
    expect(bereinigt('<b></b>leer')).toBe('leer')
    expect(bereinigt('<b><br></b>')).toBe('<b><br></b>')
  })
  it('offene Tags werden am Ende geschlossen, verirrte End-Tags fallen weg', () => {
    expect(bereinigt('<b>fett')).toBe('<b>fett</b>')
    expect(bereinigt('</b>x</i></ul></li>')).toBe('x')
    expect(bereinigt('<ul><li>a')).toBe('<ul><li>a</li></ul>')
  })
  it('andere Tags fallen weg, ihr Text bleibt; Tabellenzellen getrennt', () => {
    expect(bereinigt('<span style="color:red">rot</span> <font face=x>alt</font>')).toBe('rot alt')
    expect(bereinigt('<table><tr><td>a</td><td>b</td></tr></table>')).toBe('<p> a b</p>')
  })
})

describe('htmlBereinigen: Zufallsprobe', () => {
  it('2000 zufällige Mischungen bleiben sicher, wohlgeformt und stabil', () => {
    const teile = ['<', '>', '</', '/', '"', "'", '=', ' ', '\n', 'p', 'b', 'li', 'ul', 'ol', 'br', 'script', 'style', 'svg',
      'img', 'iframe', 'a', 'onerror', 'onload', 'src', 'href', 'javascript:', 'alert(1)', '&lt;', '&amp;', '&#60;', '&#x3c;',
      '<!--', '-->', '<!', '<?', 'textarea', 'noscript', 'math', 'template', 'Text', 'ä', '<p>', '</p>', '<b>', '</b>',
      '<li>', '<ul>', '</ul>', '<img src=x onerror=alert(1)>', '<script>', '</script>', '<svg>', '</svg>', '"><img src=x>']
    let s = 12345
    const zufall = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
    for (let n = 0; n < 2000; n++) {
      let eingabe = ''
      const laenge = 1 + Math.floor(zufall() * 30)
      for (let k = 0; k < laenge; k++) eingabe += teile[Math.floor(zufall() * teile.length)]
      const aus = htmlBereinigen(eingabe)
      pruefeSicher(aus)
      expect(htmlBereinigen(aus)).toBe(aus)
      expect(aus).not.toMatch(/<(script|img|svg|iframe|style|a)\b/i)
    }
  })
})

describe('htmlAlsText', () => {
  it('Text mit Zeilenwechseln und Punkten', () => {
    expect(htmlAlsText('<p>Erste &amp; Zweite</p><ul><li>eins</li><li>zwei</li></ul>Ende<br>neu')).toBe('Erste & Zweite\n• eins\n• zwei\nEnde\nneu')
    expect(htmlAlsText('<script>alert(1)</script>nur das')).toBe('nur das')
    expect(htmlAlsText(null)).toBe('')
  })
})

describe('textAlsHtml: KI-Text mit Absätzen und Aufzählungen', () => {
  it('Absätze, Aufzählungen, Nummern, fett', () => {
    const ki = 'Die Reanimation beginnt mit der Prüfung.\n\nMerke:\n- Bewusstsein prüfen\n- Atmung prüfen\n* Notruf absetzen\n\n1. Drücken\n2) Beatmen\n\nDas ist **wichtig** für alle.\nZweite Zeile.'
    expect(textAlsHtml(ki)).toBe(
      '<p>Die Reanimation beginnt mit der Prüfung.</p>'
      + '<p>Merke:</p><ul><li>Bewusstsein prüfen</li><li>Atmung prüfen</li><li>Notruf absetzen</li></ul>'
      + '<ol><li>Drücken</li><li>Beatmen</li></ol>'
      + '<p>Das ist <b>wichtig</b> für alle.<br>Zweite Zeile.</p>')
  })
  it('ein < bleibt Text, HTML der KI wird nie ausgeführt', () => {
    expect(textAlsHtml('Wenn a<b und c>d')).toBe('<p>Wenn a&lt;b und c&gt;d</p>')
    expect(textAlsHtml('<img src=x onerror=alert(1)>')).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>')
    expect(textAlsHtml('**<script>**')).toBe('<p><b>&lt;script&gt;</b></p>')
  })
  it('Zeilenenden von Windows, Leerzeilen mit Leerzeichen, -5 °C ist kein Punkt', () => {
    expect(textAlsHtml('a\r\n \r\nb')).toBe('<p>a</p><p>b</p>')
    expect(textAlsHtml('-5 °C draußen')).toBe('<p>-5 °C draußen</p>')
    expect(textAlsHtml('')).toBe('')
    expect(textAlsHtml(null)).toBe('')
  })
  it('das Ergebnis ist schon bereinigt', () => {
    const h = textAlsHtml('Text\n\n- a\n- b')
    expect(htmlIstSauber(h)).toBe(true)
  })
})

describe('sichereAdresse: Links im Wissensanhang', () => {
  it('http und https bleiben, ohne Schema kommt https dazu', () => {
    expect(sichereAdresse('https://www.dguv.de/de/index.jsp')).toBe('https://www.dguv.de/de/index.jsp')
    expect(sichereAdresse('http://example.org')).toBe('http://example.org/')
    expect(sichereAdresse('www.dguv.de/praevention')).toBe('https://www.dguv.de/praevention')
    expect(sichereAdresse('  example.org  ')).toBe('https://example.org/')
    expect(sichereAdresse('//example.org/x')).toBe('https://example.org/x')
    expect(sichereAdresse('example.org:8080/x')).toBe('https://example.org:8080/x')
    expect(sichereAdresse('HTTPS://Example.org')).toBe('https://example.org/')
  })
  it('alles andere wird abgelehnt', () => {
    for (const a of ['javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)',
      'java\nscript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'mailto:a@b.de',
      'file:///etc/passwd', 'https://user:pass@example.org', 'https://', 'localhost', 'nur text',
      'https://exa mple.org', '', '   ', null, undefined, 42, 'javascript%3Aalert(1)', `https://example.org/${'x'.repeat(2100)}`]) {
      expect(sichereAdresse(a)).toBeNull()
    }
  })
})
