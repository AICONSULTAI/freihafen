/* Alle Welten. pfad relativ zu docs/, darin karte.json, licht.json, licht.webp, himmel.webp und die Weltdatei. */
export const WELTEN = [
  { id: 'hafen', name: 'Freihafen', unter: 'Container im Abendlicht', pfad: 'welt/', glb: 'hafen.glb', laden: 'Der Hafen wird aufgebaut …' },
  { id: 'gipfel', name: 'Gipfelstation', unter: 'Seilbahn im Schneetreiben', pfad: 'welten/gipfel/', glb: 'welt.glb', laden: 'Die Gondeln fahren hoch …' },
  { id: 'markt', name: 'Nachtmarkt', unter: 'Neon, Regen, enge Gassen', pfad: 'welten/markt/', glb: 'welt.glb', laden: 'Der Markt macht auf …' },
  { id: 'palmen', name: 'Palmenhaus', unter: 'Dschungel unter Glas', pfad: 'welten/palmen/', glb: 'welt.glb', laden: 'Die Palmen werden gegossen …' },
];
export const weltVon = id => WELTEN.find(w => w.id === id) || WELTEN[0];
const stand = globalThis.document?.querySelector('meta[name=fassung]')?.content;
export const weltOrt = (w, datei) => new URL(`../${w.pfad}${datei}${stand ? '?v=' + stand : ''}`, import.meta.url).href;
