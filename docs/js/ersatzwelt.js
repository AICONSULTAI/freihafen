/* Rückfall, wenn die Weltdatei fehlt: die Körper der Karte als texturierte Klötze, nach Material zusammengefasst. Jede Welt geht, Hafenteile bekommen eigene Formen. */
import * as T from 'three';
import { mergeGeometries } from './extern/addons/utils/BufferGeometryUtils.js';

export const LACK = { rot: '#8e2a20', blau: '#1f4c74', gruen: '#2f5d45', gelb: '#c08a1e', orange: '#b9521a', weiss: '#c9c4b6', grau: '#70757a', rost: '#6d3a26' };
const TON = { stahlrampe: '#6b6f70', hallentreppe: '#5f6466', steg: '#5c6063', podest: '#5c6063', kranbein: '#2c5f86', barriere: '#aaa598', kiste: '#8a6a45', fass: '#2d5a7a', reifen: '#1d1d1f', muellbox: '#3c5a42', hallenwand: '#8d8a80', dach: '#55585a', regal: '#a8551e', lastwagen: '#8c3b2a', stapler: '#c98a1a', aggregat: '#b8b2a2', poller: '#2a2b2d', bordstein: '#8f8c84' };

const STOFFTON = { metall: '#74797d', beton: '#8f8c84', holz: '#7d5c3a', glas: '#9fb4b4', schnee: '#dfe6ee', erde: '#5b4632', blatt: '#3f6a37' };

const kasten = (b, h, t, x, y, z, kachel) => { const g = new T.BoxGeometry(b, h, t); g.translate(x, y + h / 2, z); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;   // Kachelung in Metern
  for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], m = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs); u.setXY(i, (m[0] > .5 ? q[2] : q[0]) / kachel, (m[1] > .5 ? q[2] : q[1]) / kachel); } return g; };
const keil = (b, h, t, kachel) => { const g = new T.BufferGeometry(), x = b / 2, z = t / 2, e = [], v = (...p) => e.push(...p.flat()), A = [-x, 0, z], B = [x, 0, z], C = [x, h, z], a = [-x, 0, -z], c = [x, 0, -z], d = [x, h, -z];
  v(A, B, C, c, a, d, A, C, d, A, d, a, B, c, d, B, d, C); g.setAttribute('position', new T.Float32BufferAttribute(e, 3)); g.computeVertexNormals(); const u = []; for (let i = 0; i < e.length; i += 3) u.push((e[i] + (Math.abs(e[i + 2]) === z ? 0 : 0)) / kachel, (e[i + 2] + e[i + 1]) / kachel); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); return g; };

function wellblech() {   // Neigung eines Trapezprofils, 28 cm je Welle, eine Kachel = 4 Wellen
  const N = 256, d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { const p = ((i % N) / N * 4) % 1, s = p < .14 ? p / .14 : p < .5 ? 1 : p < .64 ? 1 - (p - .5) / .14 : 0, nx = p < .14 ? -1 : p > .5 && p < .64 ? 1 : 0; d[i * 4] = 128 + nx * 92; d[i * 4 + 1] = 128; d[i * 4 + 2] = nx ? 214 : 255; d[i * 4 + 3] = s * 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export async function ersatzWelt(karte, holBild) {
  const bild = async (n, farbe) => { const t = await holBild('ersatz/' + n); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (farbe) t.colorSpace = T.SRGBColorSpace; return t; };
  const [asphalt, asphaltN, schmutz] = await Promise.all([bild('boden.webp', true), bild('boden-n.webp'), bild('schmutz.webp', true)]), blech = wellblech();
  const stoff = { boden: new T.MeshStandardMaterial({ name: 'boden', map: asphalt, normalMap: asphaltN, roughness: .92 }), lack: new T.MeshStandardMaterial({ name: 'lack', vertexColors: true, map: schmutz, normalMap: blech, roughness: .52, metalness: .15 }),
    glatt: new T.MeshStandardMaterial({ name: 'glatt', vertexColors: true, map: schmutz, roughness: .72 }), glas: new T.MeshStandardMaterial({ name: 'oberlicht_glas', color: '#9fb4b4', roughness: .1, transparent: true, opacity: .22 }), fern: new T.MeshStandardMaterial({ name: 'kulisse_fern', vertexColors: true, roughness: 1 }) };
  const teile = { boden: [], lack: [], glatt: [], glas: [], fern: [] };
  const dazu = (wo, g, farbe, k) => { if (k) { g.rotateY(k.dreh); g.translate(k.x, k.y, k.z); } if (g.index) g = g.toNonIndexed(); if (wo !== 'boden' && wo !== 'glas') { const c = new T.Color(farbe), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); } teile[wo].push(g); };
  const hafen = karte.id === 'hafen', G = karte.grenzen, W = karte.stoffe || {}, ton = k => TON[k.art] || STOFFTON[W[k.art] || 'metall'];
  if (hafen) dazu('boden', kasten(140, 3, 80, 0, -3, 19.6, 3.2)); else { dazu('boden', kasten(G.x[1] - G.x[0] + 60, 3, G.z[1] - G.z[0] + 60, (G.x[0] + G.x[1]) / 2, -3, (G.z[0] + G.z[1]) / 2, 3.2)); if (karte.boden && karte.boden !== 'beton') { stoff.boden.color.set(STOFFTON[karte.boden]).multiplyScalar(2); if (karte.boden === 'schnee') { stoff.boden.map = null; stoff.boden.name = 'boden_schnee'; } } }
  for (const k of karte.koerper) {
    const { b, h, t, art } = k; if (art === 'unsichtbar') continue;
    if (k.form === 'rampe') { const g = keil(b, h, t, 1.5); g.rotateY(k.dreh); g.translate(k.x, k.y, k.z); dazu('glatt', g, ton(k)); continue; }
    if (!hafen) { if (W[art] === 'glas') dazu('glas', kasten(b, h, t, 0, 0, 0, 1), 0, k); else dazu('glatt', kasten(b, h, t, 0, 0, 0, 2), /^#/.test(k.farbe) ? k.farbe : LACK[k.farbe] || ton(k), k); continue; }
    if (art === 'oberlicht') { dazu('glas', kasten(b, h, t, 0, 0, 0, 1), 0, k); continue; }
    if (art.startsWith('container') || art.startsWith('offen')) { const l = LACK[k.farbe];
      dazu('lack', kasten(b - .06, h - .04, t - (art === 'offenwand' ? 0 : .06), 0, .02, 0, 1.12), l, k);
      if (art.startsWith('container')) { const r = new T.Color(l).multiplyScalar(.72); for (const s of [1, -1]) { for (const q of [1, -1]) dazu('glatt', kasten(.16, h, .16, s * (b / 2 - .08), 0, q * (t / 2 - .08), 2), r, k); for (const y of [0, h - .13]) dazu('glatt', kasten(b, .13, .1, 0, y, s * (t / 2 - .05), 2), r, k); for (const y of [0, h - .13]) dazu('glatt', kasten(.1, .13, t, s * (b / 2 - .05), y, 0, 2), r, k); } }
      continue; }
    if (art === 'hallenwand') { dazu('lack', kasten(b, h, t, 0, 0, 0, 1.12), TON[art], k); continue; }
    if (art === 'fass') { const g = new T.CylinderGeometry(b / 2, b / 2, h, 20); g.translate(0, h / 2, 0); dazu('glatt', g, TON[art], k); continue; }
    if (art === 'poller') { const g = new T.CylinderGeometry(b * .3, b * .42, h, 16); g.translate(0, h / 2, 0); dazu('glatt', g, TON[art], k); const o = new T.CylinderGeometry(b * .5, b * .42, .14, 16); o.translate(0, h - .04, 0); dazu('glatt', o, TON[art], k); continue; }
    if (art === 'lastwagen') { dazu('glatt', kasten(b * .72, h * .8, t, -b * .14, .62, 0, 2), '#a9a59a', k); dazu('glatt', kasten(b * .24, h * .78, t * .96, b * .37, .5, 0, 2), TON[art], k); dazu('glatt', kasten(b * .98, .5, t * .7, 0, .35, 0, 2), '#26282a', k); for (const x of [-.36, -.2, .36]) for (const s of [1, -1]) { const g = new T.CylinderGeometry(.5, .5, .32, 18); g.rotateX(Math.PI / 2); g.translate(x * b, .5, s * (t / 2 - .2)); dazu('glatt', g, '#151617', k); } continue; }
    if (art === 'stapler') { dazu('glatt', kasten(1.9, .8, t * .92, -.4, .3, 0, 2), TON[art], k); for (const s of [1, -1]) { dazu('glatt', kasten(.08, 1.4, .08, -.9, .7, s * .5, 2), '#1c1d1f', k); dazu('glatt', kasten(.08, 1.4, .08, .3, .7, s * .5, 2), '#1c1d1f', k); dazu('glatt', kasten(.1, 2, .1, .7, .1, s * .35, 2), '#2a2c2e', k); dazu('glatt', kasten(1, .06, .12, 1.2, .12, s * .28, 2), '#2a2c2e', k); } dazu('glatt', kasten(1.3, .06, 1.15, -.3, 2.04, 0, 2), '#1c1d1f', k); continue; }
    dazu('glatt', kasten(b, h, t, 0, 0, 0, 2), TON[art] || '#77736c', k);
  }
  if (hafen) {
  /* Kranbrücken über dem Hof, gegenüber Kräne, Schiff und Ufer als Schattenriss */
  for (const x of [-10, 10]) dazu('glatt', kasten(1.4, 1.6, 46, x, 14, -22, 3), TON.kranbein); dazu('glatt', kasten(21, 1.2, 1.2, 0, 14.2, -7, 3), TON.kranbein); dazu('glatt', kasten(21, 1.2, 1.2, 0, 14.2, -18, 3), TON.kranbein); dazu('glatt', kasten(4, 2.4, 5, 0, 11.6, -13, 3), '#8d8a80');
  dazu('fern', kasten(1600, 5, 30, 0, -2, -640, 9), '#4a5148'); for (let i = 0; i < 46; i++) { const r = k => { const q = Math.sin(i * 12.99 + k * 78.2) * 43758.5; return q - Math.floor(q); }; dazu('fern', kasten(14 + r(1) * 30, 7 + r(2) * r(5) * 34, 12, -560 + i * 25 + r(3) * 14, 2, -628 - r(4) * 20, 9), '#5b5a58'); }
  for (const [x, z, s] of [[95, -520, 1], [150, -530, 1.05], [205, -515, 1], [-250, -560, .9]]) { for (const dx of [-8, 8]) for (const dz of [-8, 8]) dazu('fern', kasten(1.8 * s, 46 * s, 1.8 * s, x + dx * s, 0, z + dz * s, 9), '#3d5668'); dazu('fern', kasten(3 * s, 3 * s, 86 * s, x, 42 * s, z + 12 * s, 9), '#3d5668'); dazu('fern', kasten(2, 26 * s, 2, x, 45 * s, z - 4, 9), '#3d5668'); }
  dazu('fern', kasten(150, 11, 22, 140, -2, -430, 9), '#243240'); dazu('fern', kasten(12, 20, 20, 78, 8, -430, 9), '#b9b2a4'); for (let i = 0; i < 9; i++) for (let j = 0; j < 1 + (i * 7 % 3); j++) dazu('fern', kasten(12, 2.6 * 1.6, 18, 95 + i * 13, 9 + j * 4.2, -430, 9), Object.values(LACK)[(i * 5 + j * 3) % 8]);
  }
  const g = new T.Group(); g.name = 'ersatzwelt'; for (const [n, l] of Object.entries(teile)) { if (!l.length) continue; const m = new T.Mesh(mergeGeometries(l), stoff[n]); m.name = n; g.add(m); } return g;
}
