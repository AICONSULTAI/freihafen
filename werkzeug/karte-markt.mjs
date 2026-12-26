/* Nachtmarkt: Grundriss.   node werkzeug/karte-markt.mjs   schreibt docs/welten/markt/karte.json
   48 x 40 m, Meter, y nach oben, Norden = -z. Vier Häuserblöcke um einen Platz, im Kern punktsymmetrisch (Westen = Team 0, Osten = Team 1):
     Nordgasse (z -20 … -15.2), Marktzeile mit Platz (z -5.5 … 5.5), Südgasse (z 15.2 … 20), dazwischen zwei lange Quergassen (x -5 … -2 und 2 … 5).
     Obere Runde auf E = 3.3 m: Galerie Nordwest → Teehaus → Schuppen → Brücke Ost → Galerie Südost → Dach der Markthalle → Brücke West. Vier Rampen, dazu Lücken zum Herunterspringen.
   stimmung.lampen kommen aus karte-markt.lampen.json, das markt.py schreibt: danach dieses Skript noch einmal laufen lassen.
   Zusatzfelder für markt.py: name, sorte, stand (Nummer des Stands), stock, gel (Geländer zum Anzeigen auf unsichtbaren Körpern). */
import fs from 'node:fs'; import { schreibe } from './pruefe-karte.mjs';
const K = [], R = Math.PI / 2, E = 3.3, D = .2;
/* k: Quader aus Bereichen, m: Quader aus Mitte und Maßen */
const k = (art, x0, x1, z0, z1, y0, y1, o = {}) => { K.push({ art, form: 'quader', x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2, b: x1 - x0, h: y1 - y0, t: z1 - z0, dreh: 0, ...o }); };
const m = (art, x, z, b, h, t, o = {}) => { K.push({ art, form: 'quader', x, y: 0, z, b, h, t, dreh: 0, ...o }); };
const haus = (name, x0, x1, z0, z1, h, o) => k('haus', x0, x1, z0, z1, 0, h, { name, ...o });

/* ---- Häuserblöcke ---- */
haus('nw1', -18.5, -12.6, -10.2, -5.5, 9.6); haus('nw2', -18.5, -12.6, -15.2, -10.2, 6.9);
haus('nw3', -10.2, -5, -10.6, -5.5, 6.9); haus('nw4', -10.2, -5, -15.2, -10.6, 9.6);
haus('so1', 12.6, 18.5, 5.5, 10.2, 6.9); haus('so2', 12.6, 18.5, 10.2, 15.2, 9.6);
haus('so3', 5, 10.2, 5.5, 10.6, 9.6); haus('so4', 5, 10.2, 10.6, 15.2, 6.9);
haus('sw1', -18.5, -12.6, 5.5, 10.4, 6.9); haus('sw2', -18.5, -12.6, 10.4, 15.2, 9.6);
haus('no1', 12.6, 18.5, -10.4, -5.5, 9.6); haus('no2', 12.6, 18.5, -15.2, -10.4, 6.9);
haus('hof1', -2, 1.8, -15.2, -12.2, 9.6); haus('hof2', 1.8, 5.2, -15.2, -12.2, 6.9);
/* Teehaus und Schuppen: niedrige Dächer der oberen Runde */
k('teehaus', -2, 4, -9, -5.5, 0, E); k('schuppen', 7.4, 10, -9, -5.5, 0, E);
k('steg', 4, 7.4, -7.3, -5.5, E - D, E); k('pfeiler', 7.95, 8.2, -15.2, -14.8, 0, 3.1); k('bogen', 5.2, 8.2, -15.2, -14.8, 3.1, 4.3);
/* ---- Rand: Fassaden, Tor im Westen, Absperrung im Osten ---- */
const T = 1.4, reihe = (seite, liste) => { for (const [name, a, b, h, o] of liste) { const p = { name, rand: seite, ...o }; if (seite === 'n') haus(name, a, b, -20 - T, -20, h, p); if (seite === 's') haus(name, a, b, 20, 20 + T, h, p); if (seite === 'w') haus(name, -24 - T, -24, a, b, h, p); if (seite === 'o') haus(name, 24, 24 + T, a, b, h, p); } };
reihe('n', [['n1', -24, -18.4, 9.6], ['n2', -18.4, -13, 6.9], ['n3', -13, -7.2, 9.6], ['n4', -7.2, -.8, 9.6], ['n5', -.8, 4.6, 6.9], ['n6', 4.6, 9.8, 9.6], ['n7', 9.8, 15.4, 6.9], ['n8', 15.4, 19.8, 9.6], ['n9', 19.8, 24, 6.9]]);
reihe('s', [['s1', -24, -19.6, 6.9], ['s2', -19.6, -14, 9.6], ['s3', -14, -9, 6.9], ['s4', -9, -3.4, 9.6], ['s5', -3.4, 1, 6.9], ['s6', 1, 7, 9.6], ['s7', 7, 12.6, 6.9], ['s8', 12.6, 18.2, 9.6], ['s9', 18.2, 24, 6.9]]);
reihe('w', [['w1', -20, -13.4, 6.9], ['w2', -13.4, -4.6, 9.6], ['w4', 4.6, 10.4, 9.6], ['w5', 10.4, 15.4, 6.9], ['w6', 15.4, 20, 9.6]]);
reihe('o', [['o1', -20, -15, 9.6], ['o2', -15, -9.8, 6.9], ['o3', -9.8, -4.6, 9.6], ['o5', 4.6, 13.4, 9.6], ['o6', 13.4, 20, 6.9]]);
k('tor', -24.6, -24, -4.6, 4.6, 0, 4.6); k('absperrung', 24, 24.5, -4.6, 4.6, 0, 2.6); k('unsichtbar', 24, 24.3, -4.6, 4.6, 2.6, 9);
haus('vw', -24, -21.3, -11, -6.8, 6.9, { vorbau: 1 }); haus('vo', 21.3, 24, 6.8, 11, 6.9, { vorbau: 1 });

/* ---- Markthalle: Wände mit fünf Durchgängen, Säulen, begehbares Dach ---- */
const wand = (x0, x1, z0, z1, y0 = 0, y1 = E - D) => k('hallenwand', x0, x1, z0, z1, y0, y1), S = 2.75;
wand(-10, -9, 5.5, 5.8); wand(-6.2, -1.8, 5.5, 5.8); wand(1, 2, 5.5, 5.8); wand(-9, -6.2, 5.5, 5.8, S); wand(-1.8, 1, 5.5, 5.8, S);
wand(-10, -3.4, 14.9, 15.2); wand(-.8, 2, 14.9, 15.2); wand(-3.4, -.8, 14.9, 15.2, S);
wand(-10, -9.7, 5.8, 9); wand(-10, -9.7, 11.8, 14.9); wand(-10, -9.7, 9, 11.8, S); wand(1.7, 2, 5.8, 9.4); wand(1.7, 2, 12.2, 14.9); wand(1.7, 2, 9.4, 12.2, S);
k('hallendach', -10, 2, 5.5, 15.2, E - D, E); for (const x of [-6.2, -1.8]) for (const z of [8.7, 12]) m('saeule', x, z, .36, E - D, .36);
/* ---- Obere Runde: Galerien, Brücken, Rampen ---- */
k('steg', -12.8, 0, -5.5, -3.7, E - D, E); k('steg', 0, 12.8, 3.7, 5.5, E - D, E); k('steg', -8.8, -7, -3.7, 5.5, E - D, E, { bruecke: 1 }); k('steg', 7, 8.8, -5.5, 3.7, E - D, E, { bruecke: 1 }); k('steg', -4, -2.2, 15.2, 17, E - D, E);
const rampe = (x, z, dreh, sorte) => K.push({ art: 'treppe', form: 'rampe', x, y: 0, z, b: 5.8, h: E, t: 1.8, dreh, sorte });
rampe(-15.7, -4.6, 0, 'holz'); rampe(15.7, 4.6, 2 * R, 'holz'); rampe(-6.9, 16.1, 0, 'stahl'); rampe(9.1, -11.9, -R, 'stahl');
for (const [x, z] of [[-10.08, -3.85], [-5.12, -3.85], [-1.9, -3.85], [-8.68, 1.1], [-7.12, 1.1], [-2.33, 16.87], [10.08, 3.85], [5.12, 3.85], [1.9, 3.85], [8.68, -1.1], [7.12, -1.1]]) m('pfosten', x, z, .18, E - D, .18);
/* Geländer: hält Figuren auf, Schüsse gehen durch. Lücken sind Absprünge */
const gel = (x0, x1, z0, z1, y = E, h = 1) => k('unsichtbar', x0, x1, z0, z1, y, y + h, { gel: 1, radar: 0 }), G = .08;
for (const s of [1, -1]) { const g = (a, b, c, d) => gel(Math.min(a * s, b * s), Math.max(a * s, b * s), Math.min(c * s, d * s), Math.max(c * s, d * s));
  g(-12.8, -8.8, -3.7 - G, -3.7); g(-7, -3.9, -3.7 - G, -3.7); g(-2.6, 0, -3.7 - G, -3.7); g(-G, 0, -5.5, -3.7); g(-12.6, -10.2, -5.5, -5.5 + G); g(-5, -2, -5.5, -5.5 + G); g(-12.8, -12.8 + G, -5.5 - G, -5.5);
  g(-8.8, -8.8 + G, -3.7, 5.5); g(-7 - G, -7, -3.7, 1.6); g(-7 - G, -7, 3, 5.5); }
gel(-2, -2 + G, -9, -5.5); gel(-2, 1.4, -9, -9 + G); gel(2.8, 4, -9, -9 + G); gel(4, 7.4, -7.3, -7.3 + G); gel(4, 7, -5.5 - G, -5.5); gel(4 - G, 4, -9, -7.3); gel(7.4, 7.4 + G, -9, -7.3); gel(7.4, 8.2, -9, -9 + G); gel(10 - G, 10, -9, -5.5); gel(8.8, 10, -5.5 - G, -5.5);
gel(-4, -2.2, 17 - G, 17); gel(-2.2 - G, -2.2, 15.2, 17);
const att = (x0, x1, z0, z1) => k('attika', x0, x1, z0, z1, E, E + .5);
att(-10, -9.75, 5.5, 12); att(-10, -9.75, 13.6, 15.2); att(-9.75, -4, 14.95, 15.2); att(-2.2, .4, 14.95, 15.2); att(1.75, 2, 8.4, 15.2); att(-10, -8.8, 5.5, 5.75); att(-7, -6.6, 5.5, 5.75); att(-1, 0, 5.5, 5.75);
k('dachschild', -6.6, -1, 5.55, 5.85, E, E + 1.12, { name: 'halle' }); k('dachschild', .6, 3.6, -5.85, -5.55, E, E + 1.05, { name: 'teehaus' });
/* Dachaufbauten */
k('oberlicht', -6.8, -3.4, 9.3, 11.1, E, E + 1.05); m('klimagross', -8.4, 13.3, 1.5, 1.1, 1, { y: E }); m('wassertank', .6, 12.2, 1.4, 1.95, 1.4, { y: E }); m('klimagross', .4, 7.2, 1.1, 1.05, .9, { y: E, dreh: R });
m('pflanzkasten', -1.1, -8.3, 1.5, .95, .55, { y: E }); m('klimagross', 3.2, -8.2, 1.2, 1.05, .9, { y: E });

/* ---- Platz: Laternenbaum im achteckigen Beet ---- */
for (let i = 0; i < 4; i++) m('beet', 0, 0, 2.6, .95, 1.08, { dreh: i * Math.PI / 4, nr: i }); m('baum', 0, 0, .5, 5, .5, { radar: 0 });

/* ---- Stände: Theke, Rückwand, Dach. vorn = lokales +z ---- */
let nr = 0; const stand = (x, z, b, t, dreh, sorte, { rueck = 1, dach = 1 } = {}) => {
  const c = Math.cos(dreh), s = Math.sin(dreh), n = nr++, teil = (art, lz, h, tt, y = 0, bb = b) => K.push({ art, form: 'quader', x: x + s * lz, y, z: z + c * lz, b: bb, h, t: tt, dreh, stand: n, sorte });
  teil('theke', 0, 1, t); if (rueck) teil('rueckwand', -t / 2 + .05, 1.4, .1, 1); if (dach) teil('markise', .1, .14, t + .5, 2.42, b + .3); };
stand(-15.2, -.95, 3.2, 1.6, Math.PI, 'fisch'); stand(-16.8, 2.8, 3, 1.5, 0, 'obst'); stand(15.2, .95, 3.2, 1.6, 0, 'nudeln'); stand(16.8, -2.8, 3, 1.5, Math.PI, 'schirme');
stand(-5.8, -.6, 2.8, 1.5, -R, 'laternen'); stand(5.8, .6, 2.8, 1.5, R, 'reparatur');
stand(.7, -4.95, 3.6, 1.1, 0, 'suppe', { rueck: 0, dach: 0 }); stand(-3.9, 4.95, 3.2, 1.1, Math.PI, 'tee', { rueck: 0, dach: 0 });
stand(-6.8, 8.5, 3.2, 1.1, 0, 'eis', { rueck: 0, dach: 0 }); stand(-1.7, 10.4, 2.6, 1, R, 'gewuerz', { rueck: 0, dach: 0 }); m('kuehlregal', -5.6, 12.9, 1, 2.1, 2.2);
/* ---- Buden, Wagen, Kisten ---- */
k('kiosk', -10.2, -7.4, -20, -17.9, 0, 2.75, { name: 'kn1' }); k('kiosk', .2, 3, -17.1, -15.2, 0, 2.75, { name: 'kn2' }); k('kiosk', 7.4, 10.2, 17.9, 20, 0, 2.75, { name: 'ks1' }); k('kiosk', -1.6, 1, 18.1, 20, 0, 2.75, { name: 'ks2' });
m('lieferwagen', 15.4, -18.95, 3.7, 2, 1.6, { dreh: .03 }); m('dreirad', -15.6, 19, 2.6, 1.9, 1.1, { dreh: Math.PI - .05 }); m('lieferwagen', -22.7, 9, 3.7, 2, 1.6, { dreh: R + .04, farbe: 1 }); m('kistenstapel', 22.8, -9, 1.6, 2.1, 3, { sorte: 'getraenke' });
for (const s of [1, -1]) {
  m('kiste', -10.6 * s, 1.5 * s, 1.2, 1.05, 1.1, { dreh: .2 }); m('kistenstapel', -20.3 * s, .9 * s, .9, 1.1, 1.7, { sorte: s > 0 ? 'obst' : 'fisch' }); m('muelltonne', -18.95 * s, -13.6 * s, .8, 1.1, 1.2); m('gasflaschen', -18.9 * s, 12.6 * s, .7, 1.05, 1.1);
  m('kiste', -16 * s, -19.3 * s, 1.5, 1.05, 1, { dreh: -.1 }); m('kistenstapel', 5.9 * s, -19.4 * s, 1.5, 1.1, .9, { sorte: 'fisch' }); m('kiste', -4.45 * s, -8.8 * s, .8, 1, 1); m('muelltonne', 12.25 * s, -12.6 * s, .6, 1.05, .9); m('muelltonne', -10.55 * s, -8.2 * s, .6, 1.05, .9);
  m('roller', -21.6 * s, 8.9 * s - (s > 0 ? 3.4 : -3.4), 1.75, 1.08, .62, { dreh: (s > 0 ? 0 : Math.PI) + .35 });
  m('kistenstapel', -3.2 * s, -1.9 * s - (s > 0 ? 0 : .1), 1, 1, .8, { dreh: .3, sorte: 'getraenke' }); m('kiste', -21.9 * s, -15.6 * s, 1.1, 1, 1.1, { dreh: .4 }); m('kiste', -20.9 * s, 16.4 * s, 1.1, 1.05, 1.1, { dreh: -.3 });
}
m('kistenstapel', 1, -11.75, 1.6, 1.1, .8, { sorte: 'getraenke' }); m('waschkorb', 5, -9.2, .9, 1, .9); m('gasflaschen', 3.5, -9.35, .9, 1.05, .6); m('kistenstapel', -9.1, 7, .9, 1.1, 1.3, { sorte: 'fisch' }); m('kistenstapel', .9, 13.9, 1.2, 1.15, 1.1, { sorte: 'obst' }); m('kiste', -8.8, 13.8, 1.2, 1.05, 1.2);
for (const [x, z] of [[-.5, -3.95], [.5, -4], [1.5, -3.93], [-3.2, 3.98], [-4.3, 3.95], [12.9, 2.35], [14, 2.4]]) m('hocker', x, z, .36, .45, .36, { radar: 0 });

/* ---- Startpunkte: Blick auf (zx, zz), eine freie Gasse ---- */
const spawns = []; for (const s of [1, -1]) for (const [x, z, zx, zz] of [[-23, -18.4, -12, -16.7], [-22.8, -13.9, -12, -18.6], [-22.9, -4.6, -12, 1], [-23, 3.4, -20.4, -8], [-20.4, 12.4, -20, 0], [-23, 14.2, -10, 18.2], [-23, 18.6, -10, 17.6]]) spawns.push({ x: x * s, y: 0, z: z * s, blick: +Math.atan2((x - zx) * s, (z - zz) * s).toFixed(3), team: s > 0 ? 0 : 1 });
for (const [x, z, zx, zz] of [[-3.5, -18.6, -3.4, 0], [3.5, 18.6, 3.4, 0], [6.3, -11.4, 5.7, 0], [-8.2, 10.6, 5, 10.8], [-11.4, 13.8, -11.4, 0], [11.4, -13.8, 11.4, 0], [3.6, -2.4, 10, -2.6], [-3.6, 2.6, -12, 1]]) spawns.push({ x, y: 0, z, blick: +Math.atan2(x - zx, z - zz).toFixed(3), team: -1 });
const fundorte = [
  { art: 'praezision', x: -2, y: E, z: 8.6, zeit: 40 }, { art: 'praezision', x: 1.4, y: E, z: -7.4, zeit: 40 }, { art: 'schrot', x: 0, y: 0, z: 2.4, zeit: 30 }, { art: 'schrot', x: 3, y: 0, z: -10.6, zeit: 30 }, { art: 'schrot', x: -3.9, y: 0, z: 10.6, zeit: 30 }, { art: 'panzer', x: 0, y: 0, z: -2.5, zeit: 30 },
  { art: 'leben', x: -7.9, y: E, z: 1.2, zeit: 25 }, { art: 'leben', x: 7.9, y: E, z: -1.2, zeit: 25 }, { art: 'leben', x: -11.4, y: 0, z: -11.2, zeit: 20 }, { art: 'leben', x: 11.4, y: 0, z: 11.2, zeit: 20 }, { art: 'leben', x: -11.3, y: 0, z: 8.2, zeit: 20 }, { art: 'leben', x: 11.3, y: 0, z: -8.2, zeit: 20 },
  { art: 'granaten', x: -4, y: 0, z: -14, zeit: 25 }, { art: 'granaten', x: 4, y: 0, z: 14, zeit: 25 }, { art: 'panzer', x: -12.2, y: 0, z: 17.6, zeit: 35 }, { art: 'panzer', x: 12.2, y: 0, z: -17.6, zeit: 35 },
];
const holz = 'holz', beton = 'beton', stoffe = { haus: beton, teehaus: beton, schuppen: holz, hallenwand: beton, hallendach: beton, attika: beton, saeule: beton, bogen: beton, pfeiler: beton, beet: beton, baum: holz, steg: holz, treppe: holz, theke: holz, rueckwand: holz, markise: 'blatt', kiste: holz, kistenstapel: holz, hocker: holz, pflanzkasten: holz, waschkorb: holz, oberlicht: 'glas', kuehlregal: 'glas' };
const L = new URL('./karte-markt.lampen.json', import.meta.url), lampen = fs.existsSync(L) ? JSON.parse(fs.readFileSync(L)).map(l => ({ ...l, staerke: +(Math.min(...l.farbe) > .78 ? l.staerke * .1 : Math.min(24, l.staerke * .45)).toFixed(1) })) : [];   // gedämpft, sonst brennt der Glanz im Pflaster aus; weiße stärker, die sieht man nur als hellen Fleck
/* Kein Mond, nur Widerschein der Stadt: das Hauptlicht ist schwach und steht hoch im Südosten */
const sonne = [.34, .86, .38], l = Math.hypot(...sonne);
const flug = [[-6.3, 2.3, 3.1, -1.3, .05], [-1.5, 3.4, 3.2, -.55, -.06], [6.2, 2.6, 2.8, .75, .02], [3.2, 2.4, 12.6, .06, .06], [-3.2, 4.9, 6.8, .1, -.12]];
const stimmung = { klang: 'markt', nass: 1, voegel: 0, wetter: { art: 'regen', menge: 1, wind: [.6, .3] }, sonne: [.16, .2, .3], himmel: 1, himmelRoh: true, scheibe: 0, teilen: false, dunst: { kuehl: [.055, .062, .115], warm: [.12, .065, .095], hof: [.05, .03, .05], dichte: .013 }, belichtung: 1.35, fuell: [.40, .38, .54], umgebung: 2.2, ton: { satt: 1.12, schatten: [.96, 1, 1.08], licht: [1.02, 1, .97] },
  innen: [[-9.9, 0, 5.6, 1.9, E, 15.1]], spiegel: { ort: [-3.2, 2.2, 1.2], kasten: [-18.5, 18.5, -5.5, 5.5] }, lampen };
schreibe({ id: 'markt', name: 'Nachtmarkt', wasser: null, boden: 'beton', stoffe, flug, stimmung, grenzen: { x: [-24, 24], z: [-20, 20], y: [-1, 20] }, sonne: sonne.map(v => +(v / l).toFixed(4)), koerper: K, spawns, fundorte, basen: [{ x: -21, y: 0, z: -3 }, { x: 21, y: 0, z: 3 }], stellungen: [{ x: -1.5, y: 0, z: 1.5 }, { x: 4, y: 0, z: 16 }, { x: -4, y: 0, z: -16 }, { x: -2, y: 3.3, z: 10 }] });
