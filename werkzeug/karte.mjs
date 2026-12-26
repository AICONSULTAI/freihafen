/* Die Karte: eine Quelle für Kollision, KI, Blender-Szene und Abholpunkte.
     node werkzeug/karte.mjs   schreibt docs/welt/karte.json und werkzeug/karte.svg (Draufsicht)
   Meter, y nach oben, Norden (Wasser) ist -z. Körper: Mitte der Grundfläche (x,y,z), Maße b (x) h (y) t (z), dreh um y (rad).
   form 'rampe': steigt entlang der eigenen +x-Achse von y auf y+h. */
import fs from 'node:fs'; import path from 'node:path';
const K = [], R = Math.PI / 2; let nr = 0;
const setze = (art, x, z, b, h, t, o = {}) => { K.push({ id: nr++, art, form: 'quader', x, y: 0, z, b, h, t, dreh: 0, ...o }); };
const C40 = [12.19, 2.59, 2.44], C20 = [6.06, 2.59, 2.44];
const c40 = (x, z, o) => setze('container40', x, z, ...C40, o), c20 = (x, z, o) => setze('container20', x, z, ...C20, o);
/* s = 1 Osten, s = -1 Westen: gleiche Wege für beide Teams, andere Farben */
for (const s of [1, -1]) {
  const f = (ost, west) => (s > 0 ? ost : west);
  c40(22 * s, -10, { dreh: R, farbe: f('rot', 'blau') }); c40(22 * s, -10, { y: 2.59, dreh: R, farbe: f('gruen', 'rost') });
  c40(19 * s, 5, { farbe: f('orange', 'gruen') });
  setze('stahlrampe', 27.9 * s, 5, 5.6, 2.59, 1.7, { form: 'rampe', dreh: s > 0 ? Math.PI : 0 });
  /* offener Container: man läuft hindurch */
  for (const [dz, teil] of [[-1.16, 'a'], [1.16, 'b']]) setze('offenwand', 15 * s, -3 + dz, 6.06, 2.45, .12, { teil, farbe: f('blau', 'rot') });
  setze('offendach', 15 * s, -3, 6.06, .14, 2.44, { y: 2.45, farbe: f('blau', 'rot') });
  setze('steg', 14.4 * s, 1.0, 1.3, .1, 5.9, { y: 2.55 });
  c20(12.5 * s, -13, { farbe: f('gelb', 'weiss') });
  c20(27 * s, 14, { dreh: R, farbe: f('weiss', 'orange') });
  c20(17.3 * s, 14.6, { dreh: R, farbe: f('blau', 'gelb') }); c20(17.3 * s, 14.6, { y: 2.59, dreh: R, farbe: f('rost', 'rot') });
  /* Rand */
  for (const [z, a, b] of [[-14, 'rost', 'blau'], [-1.7, 'blau', 'gruen'], [10.6, 'gruen', 'rot']]) for (const h of [0, 1, 2]) c40(33.3 * s, z, { y: h * 2.59, dreh: R, farbe: [f(a, b), f(b, a), 'weiss'][h], rand: 1 });
  c20(33.3 * s, 19.9, { dreh: R, farbe: 'rot', rand: 1 }); c20(33.3 * s, 19.9, { y: 2.59, dreh: R, farbe: 'grau', rand: 1 });
  for (const h of [0, 1, 2]) c40(26 * s, 23.3, { y: h * 2.59, farbe: ['orange', 'blau', 'gruen'][(h + (s > 0 ? 0 : 1)) % 3], rand: 1 });
  for (const h of [0, 1]) c20(15.3 * s, 23.3, { y: h * 2.59, b: 8.6, farbe: ['grau', 'rost'][h], rand: 1 });
  /* Kran: vier Beine */
  for (const z of [-18, -7]) setze('kranbein', 10 * s, z, 1.2, 14, 1.2);
  /* niedrige Deckung */
  setze('barriere', 5.2 * s, -9.6, 2.6, .95, .6, { dreh: .18 * s }); setze('barriere', 17 * s, -8.6, .6, .95, 2.6);
  setze('barriere', 27.2 * s, -4.6, 2.6, .95, .6, { dreh: -.3 * s }); setze('kiste', 28.6 * s, -13.4, 1.6, 1.15, 1.2, { dreh: .2 });
  setze('kiste', 7.7 * s, 3.4, 1.5, 1.15, 1.2, { dreh: .35 * s }); setze('kiste', 22.6 * s, 11, 1.6, 1.15, 1.2, { dreh: -.15 });
  setze('fass', 25.3 * s, 1.9, .62, .9, .62); setze('fass', 24.6 * s, 2.3, .62, .9, .62); setze('fass', 13.6 * s, 11.4, .62, .9, .62);
  setze('reifen', 19 * s, -18.2, 1.3, .85, 1.3); setze('muellbox', 13.4 * s, 20.6, 2.1, 1.3, 1.3);
  /* Halle: Seitenwände mit Tür (z 16.8 bis 19.4) */
  setze('hallenwand', 11 * s, 13.4, .3, 6, 6.8); setze('hallenwand', 11 * s, 20.7, .3, 6, 2.6); setze('hallenwand', 11 * s, 18.1, .3, 3.3, 2.6, { y: 2.7 });
  setze('hallentreppe', 8.35 * s, 20.8, 4.7, 2.8, 1.7, { form: 'rampe', dreh: s > 0 ? Math.PI : 0 });
  setze('regal', 7.6 * s, 14.6, 1.1, 2.4, 4.2); setze('kiste', 3.2 * s, 12.4, 1.5, 1.15, 1.2, { dreh: .1 * s });
}
/* Mitte: Lastwagen, Stapler, Aggregat */
setze('lastwagen', -2.6, -4.4, 6.6, 3.0, 2.3, { dreh: .28 }); setze('stapler', 3.6, .4, 3.4, 2.1, 1.35, { dreh: -.7 });
setze('aggregat', .4, 5.4, 1.7, 1.3, 1.1, { dreh: .15 }); setze('barriere', -.2, -13.6, 2.6, .95, .6);
/* Halle Nordwand: zwei Tore (|x| 3.6 bis 8, h 4.2) */
setze('hallenwand', 0, 10, 7.2, 6, .3); for (const s of [1, -1]) { setze('hallenwand', 9.5 * s, 10, 3, 6, .3); setze('hallenwand', 5.8 * s, 10, 4.4, 1.8, .3, { y: 4.2 }); }
setze('hallenwand', 0, 22, 22.3, 6, .3); setze('podest', 0, 20.8, 12, .16, 1.7, { y: 2.64 });
/* Dach mit zwei Oberlichtern (x -7.2 bis -4.8 und 4.8 bis 7.2, Glas) */
for (const [x, b] of [[0, 9.6], [-9.2, 4], [9.2, 4]]) setze('dach', x, 16, b, .25, 12.3, { y: 6 });
for (const x of [-6, 6]) setze('oberlicht', x, 16, 2.4, .08, 12.3, { y: 6.1 });
/* Kaimauer: Poller sichtbar, dahinter unsichtbare Wand */
for (const x of [-27, -18, -4, 4, 18, 27]) setze('poller', x, -19.5, .55, .6, .55);
setze('bordstein', 0, -20.15, 66, .3, .5); setze('unsichtbar', 0, -20.6, 70, 12, .4);

const spawns = []; for (const s of [1, -1]) for (const [x, z, zx, zz] of [[30.4, -17.6, 0, -17], [30.2, -8.6, 26.5, -2], [30.4, .6, 0, .6], [30.3, 9.4, 0, 8.6], [29.6, 18.8, 0, 18.4], [22.5, 19.4, 0, 18.2]]) spawns.push({ x: x * s, y: 0, z, blick: +Math.atan2((x - zx) * s, z - zz).toFixed(3), team: s > 0 ? 1 : 0 });   // Blick auf (zx, zz): eine freie Gasse, keine Wand
for (const [x, z] of [[0, 15.6], [0, -17.6], [-6.5, .8], [8, -4.6], [0, 8]]) spawns.push({ x, y: 0, z, blick: +(z > 12 ? -.8 : Math.atan2(x, z)).toFixed(3), team: -1 });
const fundorte = [
  { art: 'praezision', x: 0, y: 0, z: -16.4, zeit: 40 }, { art: 'schrot', x: 0, y: 2.8, z: 20.8, zeit: 30 },
  { art: 'panzer', x: 0, y: 0, z: 1.6, zeit: 30 }, { art: 'schrot', x: 19, y: 2.59, z: 5, zeit: 35 }, { art: 'praezision', x: -19, y: 2.59, z: 5, zeit: 45 },
  ...[1, -1].flatMap(s => [{ art: 'leben', x: 15 * s, y: 0, z: -3, zeit: 20 }, { art: 'leben', x: 5.8 * s, y: 0, z: 17.4, zeit: 20 }, { art: 'granaten', x: 26 * s, y: 0, z: -17.6, zeit: 25 }, { art: 'granaten', x: 21.5 * s, y: 0, z: 16.6, zeit: 25 }, { art: 'leben', x: 15 * s, y: 0, z: -17.2, zeit: 20 }]),
].map((f, id) => ({ id, ...f }));
for (const k of K) for (const n of ['x', 'y', 'z', 'b', 'h', 't', 'dreh']) k[n] = +k[n].toFixed(4);
/* Richtung ZUR Sonne: über dem Wasser, tief */
const hoehe = 17 * Math.PI / 180, azimut = 27 * Math.PI / 180;
/* Was die Bühne, der Klang und die Einschläge wissen müssen. Format siehe ARCHITEKTUR.md, Abschnitt Welten */
const wasser = { vorn: -20.4, hoehe: -1.6 }, boden = 'beton', stoffe = { kiste: 'holz', regal: 'holz', reifen: 'holz', barriere: 'beton', hallenwand: 'beton', bordstein: 'beton' };
const flug = [[3, 3.1, 9.5, .05, .02], [11.4, 3.4, 8, .5, .02], [8, 2.7, 5, .62, .03], [-4, 3.3, 5.6, .32, .02]], halle = [-11, 0, 10, 11, 6, 22];
const stimmung = { klang: 'hafen', nass: 1, voegel: 1, innen: [halle], spiegel: { ort: [0, 2.2, -3], kasten: [-32, 32, -40, 22] } };
const karte = { id: 'hafen', name: 'Freihafen', wasser, boden, stoffe, flug, stimmung, grenzen: { x: [-32, 32], z: [-20.3, 22], y: [-1, 20] }, sonne: [-Math.sin(azimut) * Math.cos(hoehe), Math.sin(hoehe), -Math.cos(azimut) * Math.cos(hoehe)].map(v => +v.toFixed(4)), koerper: K, spawns, fundorte, basen: [{ x: -27, y: 0, z: 0 }, { x: 27, y: 0, z: 0 }], stellungen: [{ x: -2, y: 0, z: 2 }, { x: 0, y: 0, z: 16 }, { x: 0, y: 0, z: -8 }, { x: 0, y: 0, z: -15 }] };
const wurzel = path.resolve(import.meta.dirname, '..');
fs.writeFileSync(path.join(wurzel, 'docs/welt/karte.json'), '{\n' + Object.entries(karte).map(([k, v]) => `"${k}": ${Array.isArray(v) && typeof v[0] === 'object' ? '[\n' + v.map(e => JSON.stringify(e)).join(',\n') + '\n]' : JSON.stringify(v)}`).join(',\n') + '\n}\n');
const F = { container40: '#c96', container20: '#da7', stahlrampe: '#8af', hallentreppe: '#8af', steg: '#5cf', podest: '#5cf', dach: '#0001', oberlicht: '#0cf2', unsichtbar: '#f002', lastwagen: '#777', stapler: '#e62', offendach: '#9cf6' };
const svg = K.slice().sort((a, b) => a.y - b.y).map(k => `<g transform="translate(${k.x} ${k.z}) rotate(${-k.dreh * 180 / Math.PI})"><rect x="${-k.b / 2}" y="${-k.t / 2}" width="${k.b}" height="${k.t}" fill="${F[k.art] || '#999'}" stroke="#222" stroke-width=".06"/>${k.form === 'rampe' ? `<path d="M${-k.b / 2 + .3} 0H${k.b / 2 - .3}l-.6 -.5m.6 .5l-.6 .5" stroke="#000" stroke-width=".12" fill="none"/>` : ''}</g>`).join('');
fs.writeFileSync(path.join(wurzel, 'werkzeug/karte.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -24 72 50" width="1440" height="1000"><rect x="-36" y="-24" width="72" height="50" fill="#eee"/><rect x="-36" y="-24" width="72" height="3.7" fill="#9cd"/>${svg}${spawns.map(s => `<circle cx="${s.x}" cy="${s.z}" r=".5" fill="${['#29f', '#f33', '#2a2'][s.team < 0 ? 2 : s.team]}"/><path d="M${s.x} ${s.z}l${-Math.sin(s.blick) * 1.4} ${-Math.cos(s.blick) * 1.4}" stroke="#000" stroke-width=".12"/>`).join('')}${fundorte.map(f => `<text x="${f.x}" y="${f.z}" font-size="1.1" text-anchor="middle">${f.art[0].toUpperCase()}</text>`).join('')}</svg>`);
console.log(K.length, 'Körper,', spawns.length, 'Startpunkte,', fundorte.length, 'Fundorte');
