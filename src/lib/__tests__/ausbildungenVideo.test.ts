// Prüffälle zu src/lib/ausbildungen/video.ts: Video-Blöcke in Lernbuch-Editor und Lernbar (Durchsicht 04.12.2026,
// „Stored XSS: javascript:-Adresse im Video-Block“). Eingebettet werden nur YouTube und Vimeo mit neu gebauter
// Adresse, alles andere höchstens als http(s)-Link.
import { describe, expect, it } from 'vitest'
import { RAHMEN_SANDBOX, videoAdresseSpeichern, videoEinbettung, videoErkennen } from '../ausbildungen/video'

describe('videoErkennen: gefährliche Adressen', () => {
  const boese = [
    "javascript:parent.document.title='XSS:'+parent.localStorage.getItem('pocketbase_auth')",
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    '\tjavascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'javascript\u0000:alert(1)',
    '\u0001javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://www.youtube.com/abc',
    'about:blank',
    'https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.you tube.com/watch?v=dQw4w9WgXcQ',
    '',
    '   ',
  ]
  it.each(boese)('ungültig: %j', (a) => {
    expect(videoErkennen(a)).toBeNull()
    expect(videoEinbettung(a)).toBeNull()
    if (a.trim()) expect(videoAdresseSpeichern(a).ok).toBe(false)
  })
  it('keine Zeichenkette', () => {
    for (const x of [null, undefined, 12, {}, ['https://youtu.be/dQw4w9WgXcQ']]) expect(videoErkennen(x)).toBeNull()
  })
  it('YouTube-Muster in einer javascript:-Adresse wird nie eingebettet', () => {
    expect(videoErkennen('javascript:alert(1)//youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(videoErkennen('javascript:alert(1)//youtu.be/dQw4w9WgXcQ')).toBeNull()
  })
})

describe('videoErkennen: YouTube und Vimeo', () => {
  it('YouTube in den üblichen Formen, Adresse neu gebaut', () => {
    const erwartet = 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0'
    for (const a of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=42',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?si=abc', 'youtu.be/dQw4w9WgXcQ',
      'www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', '  https://youtu.be/dQw4w9WgXcQ  ',
    ]) {
      expect(videoErkennen(a)).toEqual({ art: 'youtube', kennung: 'dQw4w9WgXcQ', einbettung: erwartet })
      expect(videoAdresseSpeichern(a)).toEqual({ ok: true, wert: a.trim() })
    }
  })
  it('Vimeo', () => {
    for (const a of ['https://vimeo.com/76979871', 'https://vimeo.com/channels/staffpicks/76979871', 'https://player.vimeo.com/video/76979871'])
      expect(videoErkennen(a)).toEqual({ art: 'vimeo', kennung: '76979871', einbettung: 'https://player.vimeo.com/video/76979871' })
  })
  it('Kennung mit fremden Zeichen: nicht eingebettet, höchstens als Link', () => {
    const v = videoErkennen('https://www.youtube.com/watch?v=abc"onload="x')
    expect(v?.art).toBe('link')
    expect(videoEinbettung('https://youtu.be/../../evil')).toBeNull()
    expect(videoEinbettung('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(videoEinbettung('https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
  })
})

describe('Andere Adressen nur als Link', () => {
  it('https bleibt ein Link, ohne Schema wird https ergänzt', () => {
    expect(videoErkennen('https://www.dguv.de/medien/film.mp4')).toEqual({ art: 'link', adresse: 'https://www.dguv.de/medien/film.mp4' })
    expect(videoErkennen('www.dguv.de/film')).toEqual({ art: 'link', adresse: 'https://www.dguv.de/film' })
    expect(videoEinbettung('https://www.dguv.de/film')).toBeNull()
  })
  it('leer speichern ist erlaubt (Block ohne Video)', () => {
    expect(videoAdresseSpeichern('')).toEqual({ ok: true, wert: '' })
    expect(videoAdresseSpeichern('  ')).toEqual({ ok: true, wert: '' })
  })
  it('sandbox ohne Zugriff auf Formulare oder das obere Fenster', () => {
    expect(RAHMEN_SANDBOX).toContain('allow-scripts')
    expect(RAHMEN_SANDBOX).not.toContain('allow-top-navigation')
    expect(RAHMEN_SANDBOX).not.toContain('allow-forms')
  })
})
