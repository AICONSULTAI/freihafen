/* Was in der Luft liegt: Lichtbahnen, Staub, Schnee, Regen, Blüten, Pollen. Je ein Zeichenaufruf, alles bewegt die Grafikkarte. */
import * as T from 'three';
import { dunstGLSL, innenGLSL, rauschTextur, LICHT } from './himmel.js';
import { gemeinsam, dachKarte } from './weltstoff.js';

const v3 = a => `vec3(${a.map(x => (+x).toFixed(4))})`, v = new T.Vector3();

/* ---- Lichtbahnen: schräge Körper von der Öffnung in Richtung des Lichts, Weg des Blicks durch die Bahn ausgerechnet. Je Bahn drei Ebenenpaare (0…1 = drinnen) ---- */
export function baueBahnen(s, karte) {
  const f = [], ecken = [], form = [], hafen = karte.id === 'hafen' && !LICHT.bahnen; if (!hafen && !LICHT.bahnen?.length || s.y < .03) return null;
  const bahn = (nachWelt, U, V, W, formen, grenzen = []) => { const p = (i, j, k) => nachWelt(U[i], V[j], W[k]); let fl = [[p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)], [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)]];
    for (const [n, d] of grenzen) fl = schneide(fl, n, d); const m = fl.flat().reduce((a, b) => a.map((x, i) => x + b[i]), [0, 0, 0]).map(x => x / fl.flat().length);
    for (const g of fl) for (let i = 1; i + 1 < g.length; i++) { let t = [g[0], g[i], g[i + 1]]; const [a, b, c] = t, k = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])); if (k.dot(v.set(a[0] - m[0], a[1] - m[1], a[2] - m[2])) < 0) t = [a, c, b]; for (const x of t) { ecken.push(...x); form.push(f.length / 3); } }
    f.push(...formen); };
  const ax = s.x / s.y, az = s.z / s.y, eins = (a, von, bis) => new T.Vector4(a[0], a[1], a[2], -von).divideScalar(bis - von);
  const vonOben = (x0, z0, x1, z1, y, tief, grenzen) => { const U = [x0 - y * ax, x1 - y * ax], V = [z0 - y * az, z1 - y * az], W = [y - tief, y]; bahn((a, b, h) => [a + h * ax, h, b + h * az], U, V, W, [eins([1, -ax, 0], ...U), eins([0, -az, 1], ...V), eins([0, 1, 0], ...W)], grenzen); };
  if (hafen) {   // Halle: zwei Oberlichter, zwei Tore, an den Wänden abgeschnitten
    const N = [[[0, 1, 0], 5.96], [[0, -1, 0], -.03], [[0, 0, 1], 21.82], [[1, 0, 0], 10.82], [[-1, 0, 0], 10.82]], bx = s.x / s.z, by = s.y / s.z;
    for (const x of [-6, 6]) vonOben(x - 1.12, 10.2, x + 1.12, 21.8, 6, 6, N);
    for (const x of [-5.8, 5.8]) { const U = [x - 2.15 - 10.15 * bx, x + 2.15 - 10.15 * bx], V = [-10.15 * by - 6, 4.15 - 10.15 * by]; bahn((a, b, zz) => [a + zz * bx, b + zz * by, zz], U, V, [10.2, 21.82], [eins([1, 0, -bx], ...U), eins([0, 1, -by], ...V), eins([0, 0, 1], 10.2, 21.82)], N); }
  } else for (const b of LICHT.bahnen.slice(0, 6)) { const [x0, z0, x1, z1] = b.von; vonOben(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), b.y, Math.min(b.tiefe || b.y, b.y - .03)); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ecken, 3)); g.setAttribute('nr', new T.Float32BufferAttribute(form, 1));
  const netz = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending, uniforms: { uForm: { value: f }, uRausch: { value: rauschTextur() }, uZeit: gemeinsam.uZeit },
    vertexShader: `attribute float nr; uniform vec4 uForm[${f.length}]; varying vec3 vP; flat varying vec4 vU, vV, vW; void main() { int i = int(nr + .5) * 3; vU = uForm[i]; vV = uForm[i + 1]; vW = uForm[i + 2]; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D uRausch; uniform float uZeit; varying vec3 vP; flat varying vec4 vU, vV, vW; ${dunstGLSL()}
void bis(vec4 f, vec3 o, vec3 d, inout float a, inout float b) { float n = dot(f.xyz, d), p = dot(f.xyz, o) + f.w; n = abs(n) < 1e-5 ? 1e-5 : n; float s = -p / n, t = (1. - p) / n; a = max(a, min(s, t)); b = min(b, max(s, t)); }
void main() { vec3 d = vP - cameraPosition; float b = length(d), a = 0.; d /= b; bis(vU, cameraPosition, d, a, b); bis(vV, cameraPosition, d, a, b); bis(vW, cameraPosition, d, a, b); float weg = max(b - a, 0.), summe = 0.;
  for (int i = 0; i < 4; i++) { vec3 p = cameraPosition + d * mix(a, b, (float(i) + .5) * .25); float u = dot(vU.xyz, p) + vU.w, w = dot(vV.xyz, p) + vV.w; vec4 r = texture2D(uRausch, vec2(u * .23 + vU.w, w * .61 + uZeit * .004));
    summe += ${hafen ? 'smoothstep(0., .10, u) * smoothstep(1., .90, u) * smoothstep(0., .03, w) * smoothstep(1., .97, w)' : '.32 * smoothstep(0., .22, u) * smoothstep(1., .78, u) * smoothstep(0., .16, w) * smoothstep(1., .84, w)'} * (.35 + 1.1 * r.g) * (.75 + .5 * texture2D(uRausch, p.xz * .06 + p.y * .11 + uZeit * .008).r)${hafen ? '' : ' * smoothstep(-.02, .35, dot(vW.xyz, p) + vW.w)'}; }
  float hin = dot(d, SONNE); gl_FragColor = vec4(${v3(LICHT.bahn)} * summe * .25 * min(weg, 9.) * (.011 + ${hafen ? '.038' : '.050'} * pow(.5 + .5 * hin, 5.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); netz.renderOrder = 70; netz.name = 'lichtbahnen'; netz.matrixAutoUpdate = false; netz.formen = f; g.computeBoundingSphere(); return netz;
}

/* ---- Staub im Gegenlicht: Punkte in einem Kasten, der mit der Kamera wandert. In den Räumen leuchtet er nur in den Bahnen. ---- */
export function baueStaub(formen, karte) {
  const n = 260, p = new Float32Array(n * 3), g = new T.BufferGeometry(), F = formen?.length || 0; for (let i = 0; i < p.length; i++) p[i] = Math.random(); g.setAttribute('position', new T.BufferAttribute(p, 3));
  const netz = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...(F ? { uForm: { value: formen } } : {}), uZeit: gemeinsam.uZeit, uHoch: { value: 400 } },
    vertexShader: `${F ? `uniform vec4 uForm[${F}];` : ''} uniform float uZeit, uHoch; varying float vA; ${dunstGLSL()} ${innenGLSL()}
void main() { vec3 k = vec3(15., 7., 15.), m = position * k + vec3(sin(uZeit * .31 + position.y * 40.) * .5 + uZeit * .13, sin(uZeit * .23 + position.x * 50.) * .35 - uZeit * .03, cos(uZeit * .27 + position.z * 30.) * .5 + uZeit * .07);
  vec3 o = cameraPosition - k * .5, w = o + mod(m - o, k); ${karte.id === 'hafen' ? 'w.y = mod(m.y, k.y);' : ''} vec3 d = w - cameraPosition; float weit = length(d), drin = step(.5, innenBei(w)), bahn = 0.;
  ${F ? `if (drin > .5${karte.id === 'hafen' ? '' : ' || true'}) for (int i = 0; i < ${F / 3}; i++) { vec3 h = vec3(dot(uForm[i * 3].xyz, w) + uForm[i * 3].w, dot(uForm[i * 3 + 1].xyz, w) + uForm[i * 3 + 1].w, dot(uForm[i * 3 + 2].xyz, w) + uForm[i * 3 + 2].w); vec3 s = step(0., h) * step(h, vec3(1.)); bahn = max(bahn, s.x * s.y * s.z); }` : ''}
  float hin = max(dot(d / weit, SONNE), 0.); vA = max(mix(.05 + .95 * pow(hin, 5.), 0., drin), bahn * (.35 + .65 * hin)) * smoothstep(.5, 1.4, weit) * smoothstep(7.5, 4.5, weit) * (.5 + .5 * sin(uZeit * (1. + position.x * 2.) + position.z * 60.));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); gl_PointSize = clamp((.006 + .012 * position.y * position.y) * uHoch / gl_Position.w, 1.2, 9.); if (vA < .012) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(${v3(LICHT.staub)} * vA * smoothstep(.5, .1, r), 1.); }` }));
  netz.frustumCulled = false; netz.renderOrder = 71; netz.name = 'staub'; netz.matrixAutoUpdate = false; netz.menge = k => g.setDrawRange(0, Math.round(n * k)); return netz;
}

/* ---- Wetter: Vierecke in Kästen, die mit der Kamera wandern (nah dicht, fern grob). Unter Dächern der Karte und in den Räumen fällt nichts. ---- */
const ANZAHL = { schnee: 4200, regen: 2600, blueten: 420, pollen: 700 };
export function baueWetter(karte) {
  const w = LICHT.wetter; if (!w || !ANZAHL[w.art]) return null;
  const n = Math.round(ANZAHL[w.art] * Math.min(1, Math.max(0, w.menge ?? .6))), g = new T.InstancedBufferGeometry(), z = new Float32Array(n * 4); for (let i = 0; i < z.length; i++) z[i] = Math.random();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('zufall', new T.InstancedBufferAttribute(z, 4)); g.instanceCount = n;
  const dach = dachKarte(karte), wind = w.wind || [0, 0], hell = LICHT.kuehl.map((x, i) => (x * .75 + LICHT.warm[i] * .25)), lampen = LICHT.lampen.length > 0;
  /* art: Kasten k, Lage w, Achsen a (längs) und b (quer), halbe Maße, Deckkraft */
  const teil = {
    schnee: `float lage = mod(float(gl_InstanceID), 8.); vec3 k = lage < 3. ? vec3(9., 7., 9.) : lage < 6. ? vec3(26., 14., 26.) : vec3(70., 24., 70.); float gr = lage < 3. ? .005 + .009 * zufall.w * zufall.w : lage < 6. ? .014 + .016 * zufall.w : .035 + .04 * zufall.w;
  vec3 fall = vec3(WIND.x * (.7 + .6 * zufall.w), -(.9 + .8 * zufall.z), WIND.y * (.7 + .6 * zufall.w)); vec3 m = zufall.xyz * k + fall * uZeit + vec3(sin(uZeit * (.7 + zufall.x) + zufall.y * 40.), 0., cos(uZeit * (.6 + zufall.y) + zufall.x * 40.)) * .35;
  weltOrt(m, k); a = normalize(fall); lang = gr * (1. + .10 * length(fall)); breit = gr; deck = .9;`,
    regen: `float lage = mod(float(gl_InstanceID), 8.); vec3 fall = vec3(WIND.x, -9.5 - 2. * zufall.w, WIND.y); a = normalize(fall);
  if (lage < 6.) { vec3 k = lage < 3. ? vec3(9., 8., 9.) : vec3(30., 14., 30.); weltOrt(zufall.xyz * k + fall * uZeit, k); lang = lage < 3. ? .16 + .12 * zufall.w : .30; breit = lage < 3. ? .0016 : .004; deck = .40; }
  else { float takt = uZeit * (2.2 + zufall.w) + zufall.z * 9., p = fract(takt); vec2 h = fract(zufall.xy + floor(takt) * vec2(.618, .381)) * 18.; vec2 o2 = cameraPosition.xz - 9., q = o2 + mod(h - o2, 18.); w = vec3(q.x, dachBei(q) + .01, q.y); if (w.y > cameraPosition.y) deck = 0.; else deck = .34 * (1. - p);
    art = 1.; phase = p; if (lage < 7.) { a = vec3(0., 1., 0.); lang = breit = .018 + .034 * p; w.y += lang; } else { a = vec3(1., 0., 0.); quer = vec3(0., 0., 1.); fest = 1.; lang = breit = .015 + .075 * p; deck *= .7; art = 2.; } }`,
    blueten: `vec3 k = float(gl_InstanceID % 2) < .5 ? vec3(12., 7., 12.) : vec3(34., 14., 34.); vec3 fall = vec3(WIND.x * (.5 + zufall.w), -(.35 + .4 * zufall.z), WIND.y * (.5 + zufall.w)); weltOrt(zufall.xyz * k + fall * uZeit + vec3(sin(uZeit * .9 + zufall.y * 30.), 0., cos(uZeit * .8 + zufall.x * 30.)) * .5, k);
  float t = uZeit * (1.2 + 2. * zufall.w) + zufall.z * 30.; vec3 u = normalize(zufall.zxy - .5); a = normalize(cos(t) * normalize(cross(u, vec3(.3, 1., .2))) + sin(t) * cross(u, normalize(cross(u, vec3(.3, 1., .2))))); quer = normalize(cross(a, u + .4 * vec3(sin(t * .7), cos(t * .6), 0.))); fest = 1.; lang = .016 + .012 * zufall.w; breit = lang * .72; deck = .95; art = 3.;`,
    pollen: `vec3 k = float(gl_InstanceID % 3) < 1.5 ? vec3(10., 6., 10.) : vec3(24., 10., 24.); weltOrt(zufall.xyz * k + vec3(WIND.x * .3, -.04, WIND.y * .3) * uZeit + vec3(sin(uZeit * .31 + zufall.y * 40.), sin(uZeit * .23 + zufall.x * 50.) * .6, cos(uZeit * .27 + zufall.z * 30.)) * .6, k); a = vec3(0., 1., 0.); lang = breit = .0035 + .005 * zufall.w; deck = .55 + .45 * sin(uZeit * (1. + zufall.x * 2.) + zufall.z * 60.);`,
  }[w.art];
  const netz = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, premultipliedAlpha: true, uniforms: { uZeit: gemeinsam.uZeit, uDach: { value: dach.t }, uDachOrt: { value: new T.Vector4(...dach.ort) }, uPunkt: { value: .002 }, uLampe: gemeinsam.uLampe, uLampeF: gemeinsam.uLampeF },
    vertexShader: `attribute vec4 zufall; uniform float uZeit, uPunkt; uniform sampler2D uDach; uniform vec4 uDachOrt, uLampe[6]; uniform vec3 uLampeF[6]; varying vec2 vP; varying vec3 vF; varying vec2 vT; flat varying float vArt; ${dunstGLSL()} ${innenGLSL()}
#define WIND vec2(${wind.map(x => (+x).toFixed(3))})
vec3 w; float rand;
float dachBei(vec2 p) { vec2 u = (p - uDachOrt.xy) * uDachOrt.zw; return any(greaterThan(abs(u - .5), vec2(.5))) ? 0. : textureLod(uDach, u, 0.).r * 25.5; }
void weltOrt(vec3 m, vec3 k) { vec3 o = cameraPosition - k * .5; w = o + mod(m - o, k); vec3 r = abs(w - cameraPosition) / k * 2.; rand = smoothstep(1., .8, max(r.x, max(r.y, r.z))); }
void main() { vec3 a = vec3(0., 1., 0.), quer = vec3(0.); float lang = .01, breit = .01, deck = 1., art = 0., phase = 0., fest = 0.; rand = 1.; w = vec3(0.);
  ${teil}
  vec3 zu = w - cameraPosition; float weit = length(zu); zu /= max(weit, .01); if (fest < .5) quer = normalize(cross(zu, a)); ${w.art === 'schnee' || w.art === 'pollen' ? 'a = normalize(a - zu * dot(a, zu) * .92); if (art < .5) a = cross(quer, zu);' : ''}
  float min1 = uPunkt * weit * .75; deck *= breit / max(breit, min1) * rand * smoothstep(.25, .9, weit); breit = max(breit, min1); lang = max(lang, min1);
  if (art < .5 || art > 2.5) deck *= step(dachBei(w.xz), w.y + .02) * step(0., w.y); deck *= 1. - step(.5, innenBei(w));
  float gegen = max(dot(zu, SONNE), 0.); vF = ${v3(hell)} * ${{ schnee: '2.8', regen: '2.6' }[w.art] || '2.2'} + ${v3(LICHT.sonne)} * (${w.art === 'pollen' ? '.03 + .55 * pow(gegen, 5.)' : '.05 + .20 * pow(gegen, 4.)'});
  ${lampen ? `for (int i = 0; i < 6; i++) { vec3 L = uLampe[i].xyz - w; float d2 = dot(L, L); vF += uLampeF[i] * (max(0., 1. - d2 * d2 * uLampe[i].w) / (d2 + 1.5) * ${w.art === 'regen' ? '.42' : '.24'}); }` : ''}
  vF = mix(dunstFarbe(zu), vF, exp(-weit * uWelt[0].w)); vP = position.xy; vT = vec2(deck, phase); vArt = art; vec3 q = w + a * position.y * lang + quer * position.x * breit; gl_Position = deck < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: `varying vec2 vP; varying vec3 vF; varying vec2 vT; flat varying float vArt; ${dunstGLSL()}
void main() { float r = length(vP), a; vec3 f = vF;
  ${{ schnee: 'a = smoothstep(1., .35, r);', pollen: 'a = smoothstep(1., .1, r);', blueten: 'float spitz = abs(vP.x) - (1. - vP.y * vP.y) * (.75 + .25 * vP.y); a = smoothstep(.06, -.06, spitz); f *= mix(vec3(1.5, .95, 1.1), vec3(1.7, 1.45, 1.5), smoothstep(-1., .8, vP.y)) * (gl_FrontFacing ? 1. : .8);',
      regen: `if (vArt < .5) a = smoothstep(1., .2, abs(vP.x)) * smoothstep(-1., -.2, vP.y) * smoothstep(1., .7, vP.y); else if (vArt < 1.5) { vec2 q = vec2(abs(vP.x), vP.y * .5 + .5); float bogen = abs(q.y - q.x * (1.7 - q.x * 1.1) * (1.2 - vT.y * .8)); a = smoothstep(.22, .0, bogen) * step(q.x, .25 + vT.y) * smoothstep(-.1, .25, fract(q.x * 3.7 + vT.y) - .25) * (1. - vT.y); } else a = smoothstep(.25, .0, abs(r - .74)) * .7;` }[w.art]}
  a *= vT.x; gl_FragColor = vec4(f, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, ${w.art === 'pollen' ? '0.' : 'a'}); }` }));
  netz.frustumCulled = false; netz.renderOrder = 72; netz.name = 'wetter'; netz.matrixAutoUpdate = false; netz.menge = k => { g.instanceCount = Math.max(8, Math.round(n * k)); }; netz.dach = dach.t; return netz;
}

/* ---- Schein um die Lampen: weiche Scheiben, bei Regen und Schnee größer. lampe.hof = Stärke (Vorgabe 1, 0 = ohne) ---- */
export function baueSchein() {
  const L = LICHT.lampen.filter(l => l.hof !== 0); if (!L.length) return null; const g = new T.InstancedBufferGeometry(), gr = LICHT.wetter ? 1.25 : 1;
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = L.length;
  g.setAttribute('ort', new T.InstancedBufferAttribute(Float32Array.from(L.flatMap(l => [...l.ort, klemme((l.weite || 10) * .085, .35, 1.3) * gr])), 4)); g.setAttribute('ton', new T.InstancedBufferAttribute(Float32Array.from(L.flatMap(l => { const h = Math.max(...l.farbe, .01); return l.farbe.map(x => x / h * (l.hof ?? 1) * klemme(l.staerke * LICHT.belichtung / 4, .35, 1) / LICHT.belichtung); })), 3));
  const netz = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec4 ort; attribute vec3 ton; varying vec2 vP; varying vec3 vF; void main() { vec4 m = viewMatrix * vec4(ort.xyz, 1.); float weit = length(m.xyz); m.xyz *= 1. - min(.45, weit * .5) / max(weit, .01); m.xy += position.xy * ort.w * (1. + weit * .012); vP = position.xy; vF = ton * smoothstep(.6, 2.5, weit) * exp(-weit * .012); gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec2 vP; varying vec3 vF; void main() { float r = length(vP); if (r > 1.) discard; float k = 1. - r; gl_FragColor = vec4(vF * (.16 * k * k + .22 * exp(-r * r * 14.) * k), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); netz.frustumCulled = false; netz.renderOrder = 65; netz.name = 'lampenschein'; netz.matrixAutoUpdate = false; return netz;
}
const klemme = (x, a, b) => Math.min(b, Math.max(a, x));

/* konvexe Flächen an der Ebene n·p ≤ d abschneiden und den Schnitt schließen */
function schneide(fl, n, d) {
  const ab = p => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d, aus = [], kante = [];
  for (const g of fl) { const h = []; for (let i = 0; i < g.length; i++) { const a = g[i], b = g[(i + 1) % g.length], u = ab(a), w = ab(b); if (u <= 1e-6) h.push(a); if ((u < -1e-6 && w > 1e-6) || (u > 1e-6 && w < -1e-6)) { const t = u / (u - w), p = a.map((x, j) => x + (b[j] - x) * t); h.push(p); kante.push(p); } } if (h.length > 2) aus.push(h); }
  if (kante.length > 2) { const m = [0, 1, 2].map(i => kante.reduce((s, p) => s + p[i], 0) / kante.length), a = Math.abs(n[1]) > .5 ? [1, 0, 0] : [0, 1, 0], b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], w = p => Math.atan2(p.reduce((s, x, i) => s + (x - m[i]) * a[i], 0), p.reduce((s, x, i) => s + (x - m[i]) * b[i], 0)); aus.push(kante.sort((x, y) => w(x) - w(y))); }
  return aus;
}
