import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Sammlungen, deren Antworten nie in den Zwischenspeicher dürfen (Patienten- und
// Gesundheitsdaten, Konten, Einsätze, Chat, Notizen, Einsatzdokumentation). Dieselbe Liste steht in
// src/lib/zwischenspeicherRegel.ts; ein Prüffall hält beide gleich.
const OHNE_ZWISCHENSPEICHER_SAMMLUNGEN = ['patients', 'patient_docs_nacherfassung', 'access_logs', 'audit_logs', 'users', 'einsaetze', 'einsatz_personen', 'chat_messages', 'chat_channel_keys', 'user_keys', 'notizen', 'einsatz_berichte', 'einsatz_anwesenheit', 'fahrten', 'fahrzeug_maengel']
const OHNE_ZWISCHENSPEICHER = new RegExp(`^https://api\\.responda\\.systems/api/collections/(${OHNE_ZWISCHENSPEICHER_SAMMLUNGEN.join('|')})/`, 'i')

// Eine sichtbare Kennung der Fassung. Ohne sie laesst sich nicht
// unterscheiden, ob eine Meldung aus einer alten, im Service Worker
// festgehaltenen Fassung kommt oder aus der neuen.
const BAUSTAND = new Date().toISOString().slice(0, 16).replace('T', ' ')

export default defineConfig({
  define: {
    __BUILD__: JSON.stringify(BAUSTAND),
  },
  plugins: [
    react(),
    VitePWA({
      // Neue Fassung erst nach Bestätigung (Owner, 19.11.2026): Sie wird installiert und wartet,
      // bis jemand im Hinweis „Aktualisieren“ tippt (src/lib/fassungPruefen.ts, src/lib/swAnmelden.ts,
      // src/components/NeueFassungHinweis.tsx). Mit 'autoUpdate' übernahm sie still, die geöffnete
      // App lief aber mit der alten weiter. Angemeldet wird in src/main.tsx (swAnmelden), deshalb
      // kein eingefügtes Skript. clientsClaim: Beim ersten Besuch und nach „Aktualisieren“
      // übernimmt der Service Worker die Seite gleich (Push, Hintergrundversand).
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Hintergrundversand der Formulare (Background Sync, public/sw-formulare.js):
        // hängt nur einen sync-Handler an, die Regeln unten bleiben, wie sie sind.
        // Push-Benachrichtigungen (public/sw-push.js): push, notificationclick,
        // pushsubscriptionchange. NIE herausnehmen, solange der Server Push sendet: iOS
        // entzieht nach Push-Nachrichten ohne Anzeige das Abo (Rücknahme-Reihenfolge in
        // docs/push-einfuehrung.md; Prüffall in src/lib/__tests__/pushSw.test.ts).
        importScripts: ['sw-formulare.js', 'sw-push.js'],
        runtimeCaching: [
          // Reihenfolge zählt: Workbox nimmt die erste passende Regel.
          // Realtime ist ein endloser SSE-Stream — der darf NIE in einen Cache-Handler.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/api\/realtime/i,
            handler: 'NetworkOnly',
          },
          // Batch (Lager-Buchungen) nie aus dem Zwischenspeicher: eine gecachte Antwort
          // würde offline als Erfolg gewertet.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/api\/batch/i,
            handler: 'NetworkOnly',
          },
          // Die Formular-Routen antworten je Person (wer angemeldet ist, was
          // auf die eigene Unterschrift wartet). Eine gespeicherte Antwort
          // zeigte einem zweiten Menschen am Gerät den Stand des ersten.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/api\/responda\//i,
            handler: 'NetworkOnly',
          },
          // Wer vor dem Schreiben frisch lesen muss (form_config), hängt
          // frisch=1 an. Eine Antwort aus dem Zwischenspeicher wäre ein alter
          // Stand, der beim Speichern das Neuere überschriebe.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/.*[?&]frisch=1(&|$)/i,
            handler: 'NetworkOnly',
          },
          // Das Lager hält offline einen eigenen Zwischenspeicher. Eine gecachte
          // Antwort würde als Erfolg gewertet und einen 24 Stunden alten Bestand
          // als aktuell ausgeben.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/api\/collections\/inventory_/i,
            handler: 'NetworkOnly',
          },
          // CIRS wird vor jedem Schreiben frisch gelesen, damit kein Bearbeiter
          // den anderen überschreibt. Eine Antwort aus dem Zwischenspeicher wäre
          // ein alter Stand, der beim Speichern das Neuere überschriebe.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/api\/collections\/cirs_/i,
            handler: 'NetworkOnly',
          },
          // Einsendungen eigener Formulare (Eingang unter Vorgänge) enthalten
          // personenbezogene Angaben. Sie sollen nicht unverschlüsselt im
          // Zwischenspeicher des Service Workers liegen, und Status und Notiz
          // werden vor dem Schreiben frisch gelesen.
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/api\/collections\/form_submissions\//i,
            handler: 'NetworkOnly',
          },
          // Patienten- und Gesundheitsdaten, Konten, Einsätze, Chat und Notizen
          // sollen nie unverschlüsselt im Zwischenspeicher liegen. Die Liste steht
          // in src/lib/zwischenspeicherRegel.ts. Ohne Netz zeigt die App sie
          // deshalb nicht aus einem alten Stand. Andere Antworten können Namen
          // von Mitgliedern enthalten (etwa wer eine Meldung erfasst hat); den
          // Rest von api-cache leert src/lib/zwischenspeicher.ts beim Wechsel
          // der Person und beim Start ohne Anmeldung.
          {
            urlPattern: OHNE_ZWISCHENSPEICHER,
            handler: 'NetworkOnly',
          },
          // Die Texterkennung der Gesundheitskarte wird beim ersten Mal aus
          // dem Netz geholt. Danach liegt sie im Zwischenspeicher, damit sie
          // im Funkloch nicht fehlt. Sie ist unveraenderlich versioniert,
          // deshalb CacheFirst.
          //
          // Es sind drei Dinge an zwei Orten: die Bibliothek und der
          // WASM-Kern unter npm/tesseract.js…, die Sprachdaten unter
          // npm/@tesseract.js-data/deu. Ein Muster nur auf "npm/tesseract"
          // trifft die Sprachdaten NICHT — dann laedt die Erkennung offline
          // zwar, findet aber kein Deutsch.
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/(@tesseract\.js-data|tesseract\.js)/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'texterkennung',
              expiration: { maxEntries: 20, maxAgeSeconds: 180 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/tessdata\.projectnaptha\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'texterkennung',
              expiration: { maxEntries: 20, maxAgeSeconds: 180 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/api\.responda\.systems\/.*/i,
            handler: 'NetworkFirst',
            options: {
              // Name auch in src/lib/zwischenspeicher.ts (API_CACHE)
              cacheName: 'api-cache',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 300, maxAgeSeconds: 24 * 60 * 60 },
            },
          },
        ],
      },
      manifest: {
        name: 'Responda',
        short_name: 'Responda',
        description: 'Einsatz, Dokumentation, Material und Ausbildung für Hilfsorganisationen und Feuerwehren',
        theme_color: '#c0392b',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  server: {
    port: 5173
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
})
