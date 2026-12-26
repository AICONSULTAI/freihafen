/* Karte der Gipfelstation: verlassene Bergstation nach Sonnenuntergang.
     node werkzeug/karte-gipfel.mjs && node werkzeug/pruefe-karte.mjs gipfel
   Norden (-z) ist der Abgrund, aus der Halle laufen die Seile dorthin ins Tal. Westen: Gasthaus mit Terrasse, Osten: Garage mit Pistenraupe.
   Höhenroute: Rampe außen → Balkon/Laufsteg → Galerie in der Halle → andere Seite, alles auf 2.8 m.
   `waende` und `gondeln` sind Zusätze für werkzeug/gipfel.py: Wände mit Löchern und ganze Kabinen, damit sie dort aus einem Guss werden. */
import { schreibe } from './pruefe-karte.mjs';
const K = [], waende = [], gondeln = [], R = Math.PI / 2, OBEN = 2.8;
const setze = (art, x, z, b, h, t, o = {}) => { const k = { art, form: 'quader', x, y: 0, z, b, h, t, dreh: 0, ...o }; K.push(k); return k; };
/* Rampe in Weltrichtung [dx, dz] ansteigend, Fuß bei (x, z) */
const rampe = (art, x, z, dx, dz, l, h, t, o = {}) => setze(art, x + dx * l / 2, z + dz * l / 2, l, h, t, { form: 'rampe', dreh: Math.atan2(-dz, dx), ...o });
/* Wand auf der Achse von (x0,z0) nach (x1,z1), Löcher [von, bis, unten, oben, art] entlang der Achse */
const wand = (art, x0, z0, x1, z1, h, d, loecher = [], o = {}) => {
  const laengs = Math.abs(x1 - x0) > .01, l = laengs ? x1 - x0 : z1 - z0, a0 = laengs ? x0 : z0; waende.push({ art, x0, z0, x1, z1, h, d, loecher, ...o });
  const stueck = (a, b, u, v) => { if (b - a < .02 || v - u < .02) return; const m = (a + b) / 2; setze(art, laengs ? m : x0, laengs ? z0 : m, laengs ? b - a : d, v - u, laengs ? d : b - a, { y: u }); };
  let a = a0; for (const [p, q, u, v] of loecher) { stueck(a, p, 0, h); stueck(p, q, 0, u); stueck(p, q, v, h); a = q; } stueck(a, a0 + l, 0, h);
};
/* Kabine: 4.4 lang (eigene x-Achse), 2.5 breit, Türen in beiden Längsseiten, Fenster ringsum ohne Scheiben */
const GL = 4.4, GB = 2.5, GH = 2.75, TUER = 2, SIMS = 1.02;
const gondel = (x, z, dreh, farbe) => {
  gondeln.push({ x, y: 0, z, dreh, farbe, offen: 1 }); const c = Math.cos(dreh), s = Math.sin(dreh), teil = (lx, lz, b, h, t, y = 0) => setze('gondel', x + lx * c + lz * s, z - lx * s + lz * c, b, h, t, { y, dreh });
  teil(0, 0, GL, .12, GB); teil(0, 0, GL, .28, GB, GH - .28); const seite = (GL - TUER) / 2;
  for (const u of [1, -1]) { teil(u * (GL / 2 - .06), 0, .12, SIMS, GB); for (const v of [1, -1]) { teil(u * (TUER / 2 + seite / 2), v * (GB / 2 - .06), seite, SIMS, .12); teil(u * (GL / 2 - .1), v * (GB / 2 - .1), .2, GH - .28 - SIMS, .2, SIMS); teil(u * (TUER / 2 + .07), v * (GB / 2 - .06), .14, GH - .28 - SIMS, .12, SIMS); } }
};

/* ---- Halle: außen x ±10.2, z −7.2 … 6.2, innen offen nach Norden ---- */
const HH = 6.4;
for (const s of [-1, 1]) {
  wand('hallenwand', 10 * s, -7.2, 10 * s, 6.2, HH, .4, [[-5.6, -2.9, 0, 2.7, 'tor'], [3.4, 5.5, OBEN, 5.1, 'tuer']], { innen: -s });
  wand('hallenwand', s < 0 ? -9.8 : 7, -7, s < 0 ? -7 : 9.8, -7, HH, .4, [], { innen: 1 });
  rampe('stahltreppe', 8.85 * s, -2.4, 0, 1, 5.4, OBEN, 1.9);
  setze('stahlstuetze', 7.72 * s, 3.2, .24, 2.6, .24); setze('stahlstuetze', 2.6 * s, 3.2, .24, 2.6, .24);
}
setze('hallenwand', 0, -7, 14, HH - 5.2, .4, { y: 5.2, sturz: 1 });
wand('hallenwand', -9.8, 6, 9.8, 6, HH, .4, [[-7.4, -4.8, 1.05, 2.2, 'fenster'], [-1.7, 1.7, 0, 2.6, 'tor'], [4.8, 7.4, 1.05, 2.2, 'fenster']], { innen: -1 });
setze('hallendach', 0, -.5, 20.4, .3, 13.4, { y: HH });
setze('galerie', 0, 4.4, 19.6, .2, 2.8, { y: OBEN - .2 }); setze('bruestung', 0, 3.05, 15.5, 1.02, .08, { y: OBEN });
/* Umlenkrad: Kranz aus zwölf Stücken, sechs Speichen, Antrieb darunter */
const RAD = { x: 0, y: 3.9, z: -.6, r: 3 };
for (let i = 0; i < 12; i++) { const w = i * Math.PI / 6; setze('radkranz', RAD.x + Math.sin(w) * 2.88, RAD.z + Math.cos(w) * 2.88, 1.62, .34, .34, { y: RAD.y - .17, dreh: w }); }
for (let i = 0; i < 3; i++) setze('radspeiche', RAD.x, RAD.z, 5.5, .22, .26, { y: RAD.y - .11, dreh: i * Math.PI / 3 });
setze('antrieb', 0, -.6, 2.3, 1.1, 3.4); setze('antriebswelle', 0, -.6, .9, 3.0, .9, { y: 1.1 });
setze('schaltschrank', -3.3, 5.5, 1.8, 2.05, .5); setze('schaltschrank', 5.6, 3.6, 1.6, 1.05, .6, { pult: 1 });
setze('kiste', 5.4, -2.6, 1.7, 1.1, 1.3, { dreh: .3 }); setze('kiste', 6.7, -1.2, 1, .8, 1, { dreh: -.2 });
setze('fass', -6.7, 1.2, .62, .9, .62); setze('fass', -6.1, 1.75, .62, .9, .62);
setze('kiste', -4.2, 5.1, 1.5, .95, .8, { y: OBEN }); setze('kiste', 4.0, 3.55, 1.5, .95, .8, { y: OBEN });
gondel(-3, -4.2, R, 'rot'); gondel(3, -9.4, R, 'gelb'); gondel(17.6, -11.4, .42, 'blau');
/* Kabine am Seil, unerreichbar über dem Vorplatz */
gondeln.push({ x: -3, y: 2.9, z: -13.4, dreh: R, farbe: 'blau' }); setze('haengegondel', -3, -13.4, GL, GH, GB, { y: 2.9, dreh: R });
/* Stütze am Abgrund */
for (const [x, z] of [[-1.7, -18.9], [1.7, -18.9], [-1.7, -15.7], [1.7, -15.7]]) { setze('mastfuss', x, z, .8, .6, .8); setze('mast', x, z, .36, 8.4, .36, { y: .6 }); }

/* ---- Beide Seiten: gleiche Wege, andere Gebäude ---- */
for (const s of [-1, 1]) {
  const W = s < 0, haus = W ? 'hauswand' : 'garagenwand', A = 13.6, B = 25.6, HO = W ? 5.6 : 4.9, l = (p, q) => (W ? [-q, -p] : [p, q]);
  /* Nordwand mit Tür zur Terrasse, Schmalseiten, Rückwand */
  const nord = [[...l(18.4, 20.9), 0, 2.5, 'tuer'], [...l(22.2, 24.4), 1.02, 2.15, 'fenster']]; if (W) nord.reverse();
  wand(haus, W ? -B - .2 : A - .2, 8, W ? -A + .2 : B + .2, 8, HO, .4, nord, { innen: 1 });
  wand(haus, W ? -B - .2 : A - .2, 18, W ? -A + .2 : B + .2, 18, HO, .4, [], { innen: -1 });
  wand(haus, A * s, 8.2, A * s, 17.8, HO, .4, W ? [[9.6, 11.8, 1.02, 2.15, 'fenster'], [13.6, 16.2, 0, 2.5, 'tuer']] : [[9.8, 14.4, 0, 3.4, 'tor']], { innen: s });
  wand(haus, B * s, 8.2, B * s, 17.8, HO, .4, W ? [[10.2, 12.6, 0, 2.5, 'tuer']] : [[14.2, 16.6, 0, 2.5, 'tuer']], { innen: -s });
  setze(W ? 'hausdecke' : 'garagendach', 19.6 * s, 13, 11.6, .3, 9.6, { y: W ? 2.75 : 4.6 });
  /* Balkon bzw. Laufsteg, Eckpodest an der Halle, Rampe am Außenende */
  const steg = W ? 'balkon' : 'laufsteg', gel = W ? 'balkonbrett' : 'gitterbrett';
  setze(steg, 18.95 * s, 6.7, 17.5, .2, 2.2, { y: OBEN - .2 }); setze(steg, 11.8 * s, 4.35, 3.2, .2, 2.5, { y: OBEN - .2 });
  setze(gel, 19.55 * s, 5.65, 12.3, 1.02, .1, { y: OBEN }); setze(gel, 13.35 * s, 4.4, .1, 1.02, 2.4, { y: OBEN }); setze(gel, 11.75 * s, 3.15, 3.1, 1.02, .1, { y: OBEN });
  setze(gel, 11.8 * s, 7.75, 3.2, 1.02, .1, { y: OBEN }); setze(gel, 27.65 * s, 6.7, .1, 1.02, 2.2, { y: OBEN }); setze(gel, 26.75 * s, 7.75, 1.8, 1.02, .1, { y: OBEN });
  rampe(W ? 'holztreppe' : 'stahltreppe', 26.7 * s, .2, 0, 1, 5.4, OBEN, 1.9);
  for (const x of [13.35, 17.2, 22.4, 25.5]) setze(W ? 'holzpfosten' : 'stahlstuetze', x * s, 5.75, .22, 2.6, .22);
  setze(W ? 'holzpfosten' : 'stahlstuetze', 13.25 * s, 3.25, .22, 2.6, .22);
  /* Terrasse bzw. Betonplatte vor der Tür, mit Brüstung als Deckung */
  setze(W ? 'terrasse' : 'platte', 19.6 * s, 4.7, 11.4, .3, 6.2); for (const x of [15.4, 23.8]) setze(W ? 'terrassenbrett' : 'barriere', x * s, 1.72, 3, 1.05, W ? .14 : .5, { y: .3 });
}
/* Gasthaus: Kachelofen in der Mitte, Theke, Tische */
setze('ofen', -19.4, 12.6, 1.6, 2.2, 1.6); setze('theke', -22.2, 15.4, 4.4, 1.1, .7); setze('regal', -22.2, 17.55, 4.4, 2.1, .4);
setze('tisch', -16.2, 10.1, 1.7, .78, .85, { dreh: R }); setze('tisch', -16.4, 16.4, 1.7, .78, .85); setze('tisch', -23.6, 9.5, 1.7, .78, .85); setze('bank', -15, 10.1, .4, .45, 1.8); setze('bank', -16.4, 17.3, 1.8, .45, .4);
/* Garage: Pistenraupe quer, Werkbank, Regal */
setze('raupe', 20.3, 13.4, 5.6, 2.75, 2.7); setze('werkbank', 20.4, 17.35, 3.6, 1.75, .8); setze('spind', 23.9, 17.45, 1.6, 2, .6); setze('kiste', 15.2, 16.6, 1.5, 1.1, 1.3, { dreh: .12 }); setze('fass', 24.7, 9.1, .62, .9, .62); setze('fass', 24, 9, .62, .9, .62);
/* Draußen am Haus: Sitzgruppen und Schneefräse */
setze('biertisch', -16.4, 3.9, 1.9, .78, 1.6, { y: .3 }); setze('biertisch', -23, 3.9, 1.9, .78, 1.6, { y: .3 }); setze('kiste', 16.4, 4.2, 1.6, 1.1, 1.2, { y: .3, dreh: .2 }); setze('kabeltrommel', 23.4, 4.2, 1.5, 1.05, 1.5, { y: .3, liegt: 1 });

/* ---- Nordhof: Westen Fels mit Gipfelkreuz, Osten abgestellte Kabine und Seiltrommel ---- */
setze('fels', -17.4, -11.6, 4.6, 2.9, 3, { dreh: .3 }); setze('kreuz', -17.4, -11.7, .26, 3.6, .26, { y: 2.6 }); setze('fels', -14.6, -13.4, 2, 1.15, 1.7, { dreh: -.5 }); setze('fels', -23.6, -16.6, 2.8, 2.2, 2.2, { dreh: -.25 });
setze('kabeltrommel', 23.6, -16.6, 2.3, 2.3, 1.5, { dreh: .3 }); setze('kiste', 14.6, -14.8, 1.8, 1.1, 1.3, { dreh: -.4 });
setze('schneewall', -23.9, -5.2, 4.6, 1.1, 1.5, { dreh: 1.2 }); setze('schneewall', 23.9, -5.2, 4.6, 1.1, 1.5, { dreh: -1.2 });
setze('schneewall', -9.3, -15.6, 4.4, 1.1, 1.5, { dreh: .25 }); setze('schneewall', 9.6, -16.4, 4.4, 1.1, 1.5, { dreh: -.2 });
setze('schneemobil', -15.4, -4.6, 2.9, 1.2, 1.15, { dreh: .5 }); setze('fels', 15.6, -4.8, 2.1, 1.15, 1.6, { dreh: .4 });
setze('schneewall', -13.6, -9.2 + .9, 2.6, 1.05, 1.3, { dreh: 1.4 }); setze('schneewall', 12.7, -8.2, 2.6, 1.05, 1.3, { dreh: 1.7 });
/* ---- Südhof: Skihütte, Holz, Skiständer ---- */
setze('huette', 0, 14, 5.4, 3, 3.4); setze('holzstapel', -7.6, 10.4, 3.4, 1.15, .9, { dreh: .12 }); setze('skistaender', 7.6, 10.4, 3.4, 1.1, .8, { dreh: -.1 });
setze('schneewall', -7.4, 16.6, 4, 1.1, 1.5, { dreh: -.5 }); setze('schneewall', 7.4, 16.6, 4, 1.1, 1.5, { dreh: .5 }); setze('holzstapel', -21, 20.55, 3, 1.5, .8); setze('fels', 20, 20.7, 2.6, 1.6, 1, { dreh: .05 });
/* Laternen */
for (const [x, z] of [[-20.5, -1.4], [20.5, -1.4], [-8.6, -19.4], [8.6, -19.4], [-11.2, 12], [11.2, 12]]) setze('laterne', x, z, .18, 3.9, .18);

/* ---- Rand: Geländer am Abgrund, Schneewände, Felswand ---- */
for (let i = 0; i < 10; i++) setze('gelaender', -27 + i * 6, -20.75, 6, 1.1, .1, { rand: 1 });
setze('unsichtbar', 0, -21.2, 64, 12, .4);
for (const s of [-1, 1]) for (const [z, t, h] of [[-16.2, 10, 2.6], [-6, 10.6, 3.1], [5, 11.6, 2.8], [15.8, 10.4, 3.4]]) setze('schneewand', 31.3 * s, z, 2.6, h, t, { rand: 1 });
for (const [x, b, h] of [[-25, 12.4, 8], [-12.6, 12.6, 10], [0, 12.8, 9], [12.6, 12.6, 10.5], [25, 12.4, 8]]) setze('felswand', x, 22.4, b, h, 2.8, { rand: 1 });

const blickAuf = (x, z, zx, zz) => +Math.atan2(x - zx, z - zz).toFixed(3), spawns = [];
for (const s of [-1, 1]) for (const [x, z, zx, zz] of [[28.6, -19.4, 6, -19.4], [28.8, -12.4, 20, -7], [28.8, -8, 10, -4], [28.8, -1.6, 10, -1.6], [28, 9.6, 27.6, -8], [28, 19.4, 0, 19.4]]) spawns.push({ x: x * s, y: 0, z, blick: blickAuf(x * s, z, zx * s, zz), team: s < 0 ? 0 : 1 });
for (const [x, z, zx, zz] of [[0, -12.6, 0, -20], [0, 8.8, 9, 9.6], [-6.2, -.6, -6.6, -12], [6.2, 1.4, 6.2, -12], [0, 19.2, -10, 19.2]]) spawns.push({ x, y: 0, z, blick: blickAuf(x, z, zx, zz), team: -1 });
const fundorte = [
  { art: 'praezision', x: 0, y: 0, z: -17.3, zeit: 40 }, { art: 'panzer', x: 0, y: OBEN, z: 4.5, zeit: 30 }, { art: 'schrot', x: 0, y: 0, z: 3.4, zeit: 30 }, { art: 'praezision', x: 0, y: 0, z: 17.6, zeit: 45 },
  { art: 'leben', x: -3, y: .12, z: -4.2, zeit: 20 }, { art: 'leben', x: 17.6, y: .12, z: -11.4, zeit: 20 }, { art: 'leben', x: -17.6, y: 0, z: -15.4, zeit: 20 },
  ...[-1, 1].flatMap(s => [{ art: 'leben', x: 17 * s, y: 0, z: s < 0 ? 13.4 : 10, zeit: 20 }, { art: 'schrot', x: 19.6 * s, y: OBEN, z: 6.7, zeit: 35 }, { art: 'granaten', x: (s < 0 ? 23.8 : 22) * s, y: 0, z: s < 0 ? 13.6 : 16, zeit: 25 }, { art: 'granaten', x: 10.4 * s, y: 0, z: 18.8, zeit: 25 }]),
];

/* Abendrot tief im Nordnordwesten, über dem Tal */
const hoehe = 9 * Math.PI / 180, azimut = 24 * Math.PI / 180, sonne = [-Math.sin(azimut) * Math.cos(hoehe), Math.sin(hoehe), -Math.cos(azimut) * Math.cos(hoehe)].map(v => +v.toFixed(4));
const stoffe = { hallenwand: 'holz', hallendach: 'metall', galerie: 'metall', gondel: 'metall', antrieb: 'beton', mastfuss: 'beton', kiste: 'holz', hauswand: 'holz', garagenwand: 'metall', hausdecke: 'holz', balkon: 'holz', balkonbrett: 'holz', holztreppe: 'holz', holzpfosten: 'holz', terrasse: 'holz', terrassenbrett: 'holz', platte: 'beton', barriere: 'beton', ofen: 'beton', theke: 'holz', regal: 'holz', tisch: 'holz', bank: 'holz', biertisch: 'holz', werkbank: 'holz', kabeltrommel: 'holz', fels: 'beton', felswand: 'beton', schneewall: 'schnee', schneewand: 'schnee', huette: 'holz', holzstapel: 'holz', skistaender: 'holz' };
/* Lampen: staerke = Bestrahlung in 1 m Abstand. gipfel.py backt dieselbe Liste */
const warm = [1, .6, .27], lampe = (x, y, z, staerke, weite, farbe = warm) => ({ ort: [x, y, z], farbe, staerke, weite }), LAMPEN = [
  ...[-5.2, 0, 5.2].map(x => lampe(x, 5.0, x ? -3.6 : 1.4, 27, 13, [1, .70, .40])), lampe(-6.6, 2.35, 4.6, 9, 7), lampe(6.6, 2.35, 4.6, 9, 7), lampe(0, 4.75, -7.75, 22, 14, [1, .68, .37]),
  lampe(-16.4, 2.2, 11, 9, 7), lampe(-22.6, 2.2, 10.2, 8, 7), lampe(-22.2, 2.2, 14.6, 10, 7), lampe(-16.4, 2.2, 15.6, 9, 7), lampe(-19.6, 2.3, 5.4, 8, 8), lampe(-14.4, 2.3, 7.2, 5, 6), lampe(-25, 2.3, 5.6, 5, 6),
  lampe(17, 4.1, 10.6, 17, 10, [1, .77, .50]), lampe(22.8, 4.1, 10.6, 15, 10, [1, .77, .50]), lampe(18.6, 4.1, 16.2, 15, 9, [1, .77, .50]), lampe(19.6, 2.35, 5.4, 6, 7), lampe(12.9, 3.75, 12.1, 9, 8), lampe(24.6, 2.35, 5.4, 4, 6),
  lampe(-3, 2.2, -4.2, 2, 4), lampe(3, 2.2, -9.4, 2, 4), lampe(17.6, 2.2, -11.4, 2.4, 5), lampe(0, 2.45, 11.9, 6, 7), lampe(0, 2.2, 16.2, 6, 7), lampe(-24.6, 2.45, 18.75, 7, 8), lampe(24.6, 2.45, 18.75, 7, 8),
  ...[[-20.5, -1.4], [20.5, -1.4], [-8.6, -19.4], [8.6, -19.4], [-11.2, 12], [11.2, 12]].map(([x, z]) => lampe(x, 3.55, z, 26, 13)),
];
const stimmung = {
    klang: 'gipfel', sonne: [.62, .4, .46], himmel: .55, himmelRoh: true, scheibe: 0, dunst: { kuehl: [.075, .105, .175], warm: [.15, .105, .15], hof: [.20, .08, .05], dichte: .0004 },
  belichtung: 1.35, ton: { satt: 1.1, schatten: [.94, 1, 1.1], licht: [1.04, 1, .93] }, lichtfaktor: 1, fuell: [.045, .045, .06], teilen: false, nass: 0, sterne: .3, wetter: { art: 'schnee', menge: .7, wind: [1.4, .5] },
  innen: [[-9.8, 0, -7, 9.8, 6.4, 5.8], [-25.4, 0, 8.2, -13.8, 2.75, 17.8], [13.8, 0, 8.2, 25.4, 4.6, 17.8]], bahnen: [], spiegel: { ort: [0, 2.2, -10], kasten: [-30, 30, -40, 21] },
lampen: LAMPEN, voegel: 0,
};
schreibe({ id: 'gipfel', name: 'Gipfelstation', wasser: null, boden: 'schnee', stoffe, grenzen: { x: [-30, 30], z: [-20.7, 21], y: [-1, 20] }, sonne, flug: [[-14, 4.6, -17, -1.1, -.06], [12, 5.5, -18.5, .9, -.08], [21, 3.6, -13, 1.35, .02], [4.9, 3.2, -4.4, .35, .06], [-6.5, 4.2, -11.5, -.02, 0], [-24, 3.8, -10.5, -1.7, .02]], stimmung, koerper: K, spawns, fundorte, waende, gondeln, basen: [{ x: -27, y: 0, z: -2 }, { x: 27, y: 0, z: -2 }], stellungen: [{ x: 0, y: 0, z: 7 }, { x: 0, y: 0, z: -11.5 }, { x: 0, y: 0, z: 17 }, { x: 1, y: 0, z: -4 }] });
