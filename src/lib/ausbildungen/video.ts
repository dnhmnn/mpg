// Video-Blöcke in Lernbüchern und Beiträgen der Lernbar (Durchsicht 04.12.2026: „Stored XSS: javascript:-Adresse im
// Video-Block des Lernbuch-Editors“). Der Editor setzte die Eingabe ungeprüft als Adresse eines Rahmens (iframe);
// React blockiert javascript: dort nicht, das Skript lief mit der Anmeldung dessen, der das Buch öffnete.
//
// Jetzt, für Editor und Lernbar gemeinsam:
// - Eingebettet werden nur YouTube und Vimeo, und die Adresse des Rahmens wird aus der erkannten Kennung neu gebaut
//   (nie die Eingabe selbst).
// - Jede andere Adresse steht nur als Link, und nur http oder https (sichereAdresse).
// - Alles andere (javascript:, data:, Steuerzeichen, Leerraum mitten in der Adresse) ist ungültig; Speichern lehnt es ab.
// Rahmen bekommen dazu RAHMEN_SANDBOX.
//
// Prüffälle: src/lib/__tests__/ausbildungenVideo.test.ts

import { sichereAdresse } from './html'

export type VideoAnzeige =
  | { art: 'youtube' | 'vimeo'; kennung: string; einbettung: string }
  | { art: 'link'; adresse: string }

/** sandbox für eingebettete Videos: eigene Skripte und Herkunft des Anbieters, Vollbild, „Auf YouTube ansehen“ */
export const RAHMEN_SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,32}$/
const VIMEO_ID = /^\d{1,15}$/
const YOUTUBE_HOSTS = new Set(['youtube.com', 'youtube-nocookie.com'])

function ohneVorsatz(host: string): string {
  return host.toLowerCase().replace(/^(www\.|m\.|music\.)/, '')
}

/**
 * Was ein Video-Block zeigt: YouTube oder Vimeo eingebettet (Adresse aus der Kennung gebaut), sonst ein Link auf
 * eine http(s)-Adresse; ungültig oder leer: null.
 */
export function videoErkennen(eingabe: unknown): VideoAnzeige | null {
  const adresse = sichereAdresse(typeof eingabe === 'string' ? eingabe : '')
  if (!adresse) return null
  let u: URL
  try { u = new URL(adresse) } catch { return null }
  const host = ohneVorsatz(u.hostname)
  const teile = u.pathname.split('/').filter(Boolean)
  let yt = ''
  if (host === 'youtu.be') yt = teile[0] || ''
  else if (YOUTUBE_HOSTS.has(host)) {
    if (u.pathname === '/watch') yt = u.searchParams.get('v') || ''
    else if (['embed', 'shorts', 'live', 'v'].includes(teile[0] || '')) yt = teile[1] || ''
  }
  if (yt && YOUTUBE_ID.test(yt)) return { art: 'youtube', kennung: yt, einbettung: `https://www.youtube.com/embed/${yt}?rel=0` }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = host === 'player.vimeo.com' ? (teile[0] === 'video' ? teile[1] : '') : teile.find(t => VIMEO_ID.test(t))
    if (id && VIMEO_ID.test(id)) return { art: 'vimeo', kennung: id, einbettung: `https://player.vimeo.com/video/${id}` }
  }
  return { art: 'link', adresse }
}

/** Adresse für einen Rahmen (nur YouTube und Vimeo), sonst null */
export function videoEinbettung(eingabe: unknown): string | null {
  const v = videoErkennen(eingabe)
  return v && v.art !== 'link' ? v.einbettung : null
}

/**
 * Prüfung beim Speichern eines Video-Blocks: leer ist erlaubt (Block ohne Video), sonst nur, was videoErkennen
 * annimmt. Gespeichert wird die Eingabe ohne Leerraum am Rand.
 */
export function videoAdresseSpeichern(eingabe: unknown): { ok: true; wert: string } | { ok: false; text: string } {
  const wert = typeof eingabe === 'string' ? eingabe.trim() : ''
  if (!wert) return { ok: true, wert: '' }
  if (!videoErkennen(wert)) return { ok: false, text: 'Video-Adresse ungültig: nur YouTube, Vimeo oder eine Adresse mit https://' }
  return { ok: true, wert }
}
