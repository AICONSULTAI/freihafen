/* Karte „Palmenhaus“: überwuchertes Gewächshaus der Gründerzeit.  node werkzeug/karte-palmen.mjs, danach pruefe-karte.mjs palmen
   Mittelschiff x ±14 (z -20 bis 13), zwei Flügel bis x ±28 (z -20 bis 10), davor die Terrasse bis z 20. Westen = Gärtnerei (Team 0), Osten = Farnhaus (Team 1). */
import { schreibe } from './pruefe-karte.mjs';
const K = [], R = Math.PI / 2, setze = (art, x, z, b, h, t, o = {}) => K.push({ art, form: 'quader', x, y: 0, z, b, h, t, dreh: 0, ...o }), stumm = (x, z, b, h, t, o = {}) => setze('unsichtbar', x, z, b, h, t, { radar: 0, ...o });
const TRAUF = 5.4, SCHIFF = 8.4, GAL = 3;                      // Traufe der Flügel, Traufe des Mittelschiffs, Lauffläche der Galerie
/* Wandstück entlang x (achse 'x') oder z: zu = Sockel und blinde Scheiben, fenster = Sockel, darüber offen bis zum Sturz, tor = offen bis zum Sturz */
const wand = (achse, fest, a, b, wie, hoch, o = {}) => { const m = (a + b) / 2, l = b - a, d = .34, w = (art, h, t, y = 0) => (achse === 'x' ? setze(art, m, fest, l, h, t, { y, ...o }) : setze(art, fest, m, t, h, l, { y, ...o }));
  if (wie !== 'tor') w('sockel', 1, d); if (wie === 'zu') w('scheibe', hoch - 1, .12, 1); else { w('sturz', .24, .24, 3); w('scheibe', hoch - 3.24, .12, 3.24); } };

/* ---- Mittelschiff ---- */
/* Becken: acht Randstücke, darin ein Felssockel mit Figur, der die Mitte verdeckt */
const BZ = .8, BR = 4.3; for (let i = 0; i < 8; i++) { const w = i * R / 2; setze('beckenrand', Math.sin(w) * BR, BZ + Math.cos(w) * BR, 3.8, .38, .56, { dreh: w }); }
setze('brunnen', 0, BZ, 2, 1.1, 2, { dreh: R / 2 }); setze('figur', 0, BZ, .95, 1.75, .95, { y: 1.1 });
for (const [i, w] of [1, 3, 5, 7].entries()) setze('vase', Math.sin(w * R / 2) * 5.2, BZ + Math.cos(w * R / 2) * 5.2, .9, 1.1, .9, { dreh: w * R / 2, nr: i });
/* Grotte: zwei Felsrücken, Deckplatte, Felstreppe nach Süden */
setze('fels', 0, -19.1, 11, GAL, 1.8, { teil: 'nord' }); setze('fels', 0, -14.05, 11, GAL, 3.1, { teil: 'sued' }); setze('fels', 0, -16.9, 11, .45, 2.6, { y: GAL - .45, teil: 'decke' });
setze('felstreppe', 0, -9.95, 5.1, GAL, 2.4, { form: 'rampe', dreh: R });
for (const s of [1, -1]) { setze('fels', 2.1 * s, -11.2, 1.8, 1.9, 2.6, { teil: 'flanke' }); setze('fels', 3.9 * s, -11.7, 1.7, 1.05, 1.6, { teil: 'flanke' }); }
for (const s of [1, -1]) {
  const ost = s > 0, f = (o, w) => (ost ? o : w);
  /* Galerie: Arm, Nordstück, Vordertreppe, Säulen, Geländer mit Lücke zum Abspringen */
  setze('galerie', 12.63 * s, -7.5, 2.36, .18, 25, { y: GAL - .18 }); setze('galerie', 8.48 * s, -18.75, 5.95, .18, 2.5, { y: GAL - .18 });
  setze('steintreppe', 12.5 * s, 7.6, 5.2, GAL, 2, { form: 'rampe', dreh: R });
  for (const z of [-15, -10.4, -5.8, -1.2, 3.4]) setze('galeriesaeule', 11.6 * s, z, .2, GAL - .18, .2);
  for (const [a, b] of [[-17.5, -4.4], [-2.2, 5]]) stumm(11.49 * s, (a + b) / 2, .08, 1, b - a, { y: GAL, gitter: 1 }); stumm(8.45 * s, -17.54, 5.9, 1, .08, { y: GAL, gitter: 1 });
  for (const x of [11.46, 13.54]) stumm(x * s, 7.6, .08, GAL + 1, 5.2, { gitter: 2 });
  /* Trennwand zum Flügel, x ±14: Säulen alle fünf Meter, Durchgänge im Norden und in der Mitte (West und Ost versetzt, damit niemand quer durchs ganze Haus schießt) */
  for (const z of [-20, -15, -10, -5, 0, 5, 10]) setze('saeule', 14 * s, z, .36, SCHIFF, .36);
  wand('z', 14 * s, -20, -15, 'tor', TRAUF); wand('z', 14 * s, -15, -10, 'zu', TRAUF); wand('z', 14 * s, -5, 0, f('tor', 'fenster'), TRAUF); wand('z', 14 * s, 0, 5, f('fenster', 'tor'), TRAUF); wand('z', 14 * s, 5, 10, 'zu', TRAUF);
  setze('sockel', 14 * s, -7.5, .34, GAL, 5, { teil: 'hoch' }); setze('scheibe', 14 * s, -9.55, .12, TRAUF - GAL, .9, { y: GAL }); setze('scheibe', 14 * s, -5.9, .12, TRAUF - GAL, 1.8, { y: GAL });
  setze('steintreppe', 16.8 * s, -8, 5.2, GAL, 2, { form: 'rampe', dreh: ost ? Math.PI : 0 });
  for (const z of [-9.04, -6.96]) stumm(16.8 * s, z, 5.2, GAL + 1, .08, { gitter: 2 });
  /* Beete am Becken: hohes Gebüsch mit Palme, vorn niedrig */
  setze('beet', 7.9 * s, -4.9, 2.8, .5, 4.6); setze('busch', 7.9 * s, -4.9, 2.4, 1.7, 4.2, { y: .5 }); setze('stamm', 8.1 * s, -5.6, .42, 5.6, .42, { y: 2.2 }); setze('stamm', 4.4 * s, -19.4, .36, 4.2, .36, { y: GAL });
  setze('beet', 6.6 * s, 8.6, 4.6, .5, 2.4); setze('busch', 6.6 * s, 8.6, 4.2, .55, 2, { y: .5 }); setze('stamm', 7.6 * s, 8.6, .5, 8, .5, { y: .5 });
  setze('gartenbank', 9.7 * s, 2.9, .7, .95, 2.2);
  /* Südwand des Mittelschiffs z 13: Portal, daneben offene Fenster, außen blind */
  for (const x of [2, 6, 10, 14]) setze('saeule', x * s, 13.17, .36, SCHIFF, .36);
  wand('x', 13.17, Math.min(2 * s, 6 * s), Math.max(2 * s, 6 * s), 'fenster', SCHIFF); wand('x', 13.17, Math.min(6 * s, 10 * s), Math.max(6 * s, 10 * s), 'zu', SCHIFF); wand('x', 13.17, Math.min(10 * s, 14 * s), Math.max(10 * s, 14 * s), 'zu', SCHIFF);
  wand('z', 14 * s, 10, 13, 'zu', SCHIFF);

  /* ---- Flügel ---- */
  for (const z of [-10, 0]) for (const x of [23.3, 18.7]) setze('saeule', x * s, z, .3, TRAUF, .3);
  const tisch = (x, z, b, t, o = {}) => (ost ? (setze('beet', x * s, z, b, .5, t, o), setze('busch', x * s, z, b - .3, .55, t - .3, { y: .5, ...o })) : setze('pflanztisch', x * s, z, b, .95, t, o));
  const hoch = (x, z, b, t, o = {}) => (ost ? (setze('beet', x * s, z, b, .5, t + .5, o), setze('busch', x * s, z, b - .3, 1.65, t + .2, { y: .5, ...o })) : setze('regal', x * s, z, b, 2.1, t, o));
  tisch(22.6, -16.7, 1.5, 4.4); tisch(18.2, -13.4, 4, 1.4); hoch(25.6, -10, 3.4, .7); tisch(22.2, -5.1, 1.5, 4.4); hoch(20.9, 0, 3.4, .7); tisch(f(16.1, 17.6), f(9.2, 7), 3.4, 1.4); tisch(24.4, 4.2, 1.5, 3.4);
  setze(f('fels', 'erdsaecke'), 17.2 * s, -3.2, 1.6, 1.05, 1.1, { dreh: .15 * s, teil: 'block' }); setze(f('fels', 'wasserfass'), 19.5 * s, 3.4, 1, 1.05, 1, { teil: 'block' }); setze(f('kuebel', 'wasserfass'), 26.9 * s, -14.8, 1, 1, 1);
  setze('kessel', 27.1 * s, -19.2, 1.6, 2.1, 1.4);
  /* Südwand der Flügel z 10: im Westen eine Tür, im Osten die Bresche der gestürzten Palme */
  for (const x of [18.7, 23.3, 28]) setze('saeule', x * s, 10.17, .36, TRAUF, .36);
  const quer = (a, b, wie) => wand('x', 10.17, Math.min(a * s, b * s), Math.max(a * s, b * s), wie, TRAUF);
  quer(14, 18.7, f('zu', 'fenster')); quer(18.7, 23.3, 'tor'); quer(23.3, 28, f('fenster', 'zu'));
  /* Außenwände */
  setze('sockel', 28.17 * s, -5, .34, 1, 30, { rand: 1 }); setze('scheibe', 28.17 * s, -5, .12, TRAUF - 1, 30, { y: 1, rand: 1 });
  setze('sockel', 21 * s, -20.17, 14, 1, .34, { rand: 1 }); setze('scheibe', 21 * s, -20.17, 14, TRAUF - 1, .12, { y: 1, rand: 1 });

  /* ---- Terrasse ---- */
  setze('hecke', 28.5 * s, 15.2, 1, 2.6, 10, { rand: 1 }); setze('hecke', 9.8 * s, 14.75, 1.2, 2.1, 2.4); setze('orangenkuebel', 4.3 * s, 14.6, 1.1, .95, 1.1); setze('orangenkuebel', 13 * s, 18.8, 1.1, .95, 1.1); setze('orangenkuebel', 25.6 * s, 12.2, 1.1, .95, 1.1);
  setze('gartenbank', 5.6 * s, 19.3, 2.2, .95, .7); setze('stufenvase', 17.2 * s, 14.4, 1, 1.15, 1);
}
/* Gestürzte Palme: Wurzelteller im Farnhaus, Stamm durch die Bresche, Krone auf der Terrasse. Gegenüber ein Heckenblock */
const PD = Math.atan2(10.2, 3.6); setze('palmstamm', 19.9, 9.6, 10.8, .8, .72, { dreh: -PD, teil: 'liegend' }); setze('wurzel', 17.9, 3.9, 1.5, 1.7, 1.5, { dreh: -PD }); setze('palmkrone', 22.3, 16.3, 2.6, 1.9, 2.4, { dreh: -PD });
setze('hecke', -22.3, 16.3, 1.2, 2.1, 2.6); setze('schubkarre', -17.6, 11.7, 1.5, .8, .8, { dreh: .5 });
/* Nordwand des Mittelschiffs, Sturz über dem Portal, Brüstung zum Park, Standbild */
setze('sockel', 0, -20.17, 28, 1, .34, { rand: 1 }); setze('scheibe', 0, -20.17, 28, SCHIFF - 1, .12, { y: 1, rand: 1 }); wand('x', 13.17, -2, 2, 'tor', SCHIFF);
setze('balustrade', 0, 20.2, 57, 1, .4, { rand: 1 }); stumm(0, 20.3, 58, 9, .2); setze('standbild', 0, 18.9, 1.9, 1.3, 1.9); setze('standbild', 0, 18.9, 1.5, 1.7, .8, { y: 1.3, teil: 'figur' });
/* Dächer nur für Granaten */
for (const s of [1, -1]) stumm(21.1 * s, -5, 14, .3, 30.6, { y: 6.6 }); stumm(0, -3.5, 28, .3, 33.6, { y: 9.6 });

const spawns = [];
for (const s of [-1, 1]) for (const [x, z, zx, zz] of [[26.4, -17.4, 14, -17.4], [26.2, -12.4, 20, -12], [26.4, -7.2, 20, -7.4], [26.4, -1.6, 14, -2], [26.6, 7.6, 20, 7.4], [26.4, 18.7, 12, 18.5]]) spawns.push({ x: x * s, y: 0, z, blick: +Math.atan2((x - zx) * s, z - zz).toFixed(3), team: s > 0 ? 1 : 0 });
for (const [x, y, z, zx, zz] of [[0, 0, 11.3, 0, 4], [6.8, 0, -9.6, 0, -4], [-6.8, 0, -9.6, 0, -4], [0, 0, 15.6, -12, 16.6], [12.4, GAL, -13.6, 12.4, 2], [-12.4, GAL, -13.6, -12.4, 2]]) spawns.push({ x, y, z, blick: +Math.atan2(x - zx, z - zz).toFixed(3), team: -1 });
const fundorte = [
  { art: 'praezision', x: 0, y: GAL, z: -14.4, zeit: 40 }, { art: 'schrot', x: 0, y: 0, z: -16.9, zeit: 30 }, { art: 'panzer', x: 0, y: 0, z: 7.4, zeit: 30 }, { art: 'praezision', x: 0, y: 0, z: 16.4, zeit: 45 },
  ...[1, -1].flatMap(s => [{ art: 'leben', x: 12.6 * s, y: 0, z: 1.8, zeit: 20 }, { art: 'leben', x: 21 * s, y: 0, z: -9.2, zeit: 20 }, { art: 'granaten', x: 20 * s, y: 0, z: -18.6, zeit: 25 }, { art: 'granaten', x: 24.3 * s, y: 0, z: 14.2, zeit: 25 }, { art: s > 0 ? 'panzer' : 'schrot', x: 12.7 * s, y: GAL, z: -2.6, zeit: 35 }, { art: 'leben', x: 9 * s, y: GAL, z: -18.8, zeit: 25 }, { art: 'leben', x: 8.2 * s, y: 0, z: 17.8, zeit: 20 }]),
];
/* Morgensonne aus Ostsüdost, 36° hoch */
const hoehe = 36 * Math.PI / 180, azimut = 122 * Math.PI / 180, sonne = [Math.sin(azimut) * Math.cos(hoehe), Math.sin(hoehe), -Math.cos(azimut) * Math.cos(hoehe)].map(v => +v.toFixed(4));
const stoffe = { beckenrand: 'beton', brunnen: 'beton', figur: 'beton', vase: 'beton', fels: 'beton', felstreppe: 'beton', steintreppe: 'beton', sockel: 'beton', scheibe: 'glas', beet: 'beton', busch: 'blatt', hecke: 'blatt', stamm: 'holz', palmstamm: 'holz', palmkrone: 'blatt', wurzel: 'erde', gartenbank: 'holz', pflanztisch: 'holz', regal: 'holz', erdsaecke: 'erde', wasserfass: 'holz', kuebel: 'holz', orangenkuebel: 'holz', stufenvase: 'beton', balustrade: 'beton', standbild: 'beton' };
const stimmung = { klang: 'palmen', sonne: [5.2, 4.0, 2.7], himmel: 1.05, himmelRoh: true, dunst: { kuehl: [.32, .42, .44], warm: [.95, .73, .46], hof: [1.2, .82, .44], dichte: .0013 }, belichtung: 1.24, ton: { satt: 1.12, schatten: [.95, 1.02, 1], licht: [1.04, 1, .93] }, teilen: true, heben: .9, fuell: [.018, .024, .028], bahn: [2.6, 1.8, 1], nass: .15,
  wetter: { art: 'pollen', menge: .6, wind: [-.25, .1] }, bahnen: [[4, 0, 8.5, 2.6], [3.5, 3.4, 8, 6], [4.5, 6.7, 9, 9.2], [3, 10, 7, 12.6]].map(von => ({ von, y: 12 })).concat([[21.5, -2.4, 24, -.4], [-18.5, -2.4, -16, -.4]].map(von => ({ von, y: 7.4 }))), spiegel: { ort: [0, 3, 4], kasten: [-28, 28, -20, 20] }, voegel: 0 };
const flug = [[-6, 2.6, 11.5, -.35, .08], [6.5, 4.6, 11, .55, .02], [9, 4.4, -9.5, 2.4, -.05], [-9.5, 4.6, -9, 3.9, -.05]];
schreibe({ id: 'palmen', name: 'Palmenhaus', wasser: null, boden: 'beton', stoffe, flug, stimmung, grenzen: { x: [-28, 28], z: [-20, 20], y: [-1, 20] }, sonne, koerper: K, spawns, fundorte, basen: [{ x: -25, y: 0, z: -1 }, { x: 25, y: 0, z: -1 }], stellungen: [{ x: 0, y: 0, z: 7 }, { x: 0, y: 3, z: -16 }, { x: 0, y: 0, z: 16 }, { x: 0, y: 0, z: -5 }] });
