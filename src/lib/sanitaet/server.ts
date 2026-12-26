// Alles, womit der Server rechnet. Daraus entsteht pb_hooks/sanitaet-regeln.js (npm run sanitaet-regeln):
// dieselben Quellen für App und Server. sanitaetGleichlauf.test.ts schlägt an, wenn die Datei veraltet ist.

export * from './typen'
export * from './stufen'
export * from './einstellungen'
export * from './fristen'
export * from './manv'
export * from './plaetze'
export * from './personen'
export * from './zugang'
export * from './stelle'
export * from './dienstliste'
export * from './verbleib'
export * from './anzeige'
export * from './weg'
export * from './fall'
export * from './draussen'
export * from './aehnlich'
export * from './vorbelegung'
export * from './aufbewahrung'
export * from './ansicht'
export * from './bildschirm'
export * from './protokoll'
export * from './auswertung'
export * from './dienstzeiten'

/** Fassung dieser Rechnung (der Hook meldet sie, damit App und Server erkennbar zusammenpassen) */
export const FASSUNG = 3
