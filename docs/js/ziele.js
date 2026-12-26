/* Alles Räumliche der Modi: Flaggen mit Sockel, Stellung, Sturmwand, Kopfgeld. Gebaut wird erst beim ersten Gebrauch, danach bewegen sich nur Zahlen.
   Höchstens 6 Zeichenaufrufe: Masten und Sockel, Tücher, alle Bodenkreise, Sturmwand, Münze, ihr Schein. */
import * as T from 'three';
import { mergeGeometries } from './extern/addons/utils/BufferGeometryUtils.js';
import { dunstGLSL, rauschTextur, LICHT } from './himmel.js';
import { FLAGGE, TEAMFARBEN, klemme, winkel } from './konfig.js';

const HOCH = new T.Vector3(0, 1, 0), QUER = new T.Vector3(1, 0, 0), LAENGS = new T.Vector3(0, 0, 1), EINS = new T.Vector3(1, 1, 1);
const m1 = new T.Matrix4(), m2 = new T.Matrix4(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), c1 = new T.Color();
const sanft = (dt, tempo) => 1 - Math.exp(-dt * tempo);
const NEUTRAL = '#e6dcc4', GOLD = '#ffb638', TEAM = TEAMFARBEN.map(f => new T.Color(f)), MAST = 3, TUCH = [1.42, .94];
/* gleicht die Belichtung der Welt aus, damit Leuchtendes überall gleich hell ist (wie in effekte.js) */
const zeit = { value: 0 }, glut = { value: 1 }, messen = z => { glut.value = 1.42 / z.toneMappingExposure; };
const ENDE = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const DECKEND = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation };

/* ---------- Tuch und Münze teilen sich ein Bild: R = Anker (hell), G = Gewebe, Säume, Schmutz ---------- */
let _bild = null;
function ankerBild() {
  if (_bild) return _bild; const B = 768, H = 512, c = document.createElement('canvas'); c.width = B; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }), d = () => x.getImageData(0, 0, B, H);
  x.fillStyle = '#000'; x.fillRect(0, 0, B, H); x.strokeStyle = x.fillStyle = '#f00'; x.lineCap = 'round'; x.translate(B * .42, H / 2);
  x.lineWidth = 19; x.beginPath(); x.arc(0, -150, 27, 0, 7); x.stroke();                                                               // Ring
  x.beginPath(); x.moveTo(-15, -122); x.lineTo(15, -122); x.lineTo(20, 150); x.lineTo(-20, 150); x.fill();                              // Schaft
  x.lineWidth = 25; x.beginPath(); x.moveTo(-76, -82); x.lineTo(76, -82); x.stroke(); for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 80, -82, 18, 0, 7); x.fill(); }   // Stock
  x.beginPath(); x.moveTo(-142, 42); x.quadraticCurveTo(-118, 160, 0, 186); x.quadraticCurveTo(118, 160, 142, 42); x.lineTo(118, 62); x.quadraticCurveTo(84, 128, 0, 136); x.quadraticCurveTo(-84, 128, -118, 62); x.fill();   // Arme
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 150, 8); x.lineTo(s * 172, 92); x.lineTo(s * 88, 74); x.fill(); }                 // Flunken
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#f00'; x.fillRect(0, 0, 40, H);                                                       // heller Streifen am Mast
  const maske = d(); x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, B, H); let saat = 5; const zu = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const r = 50 + zu() * 130, a = zu() * B, b = zu() * H, g = x.createRadialGradient(a, b, 0, a, b, r), t = zu() < .6 ? '0,0,0' : '255,255,255'; g.addColorStop(0, `rgba(${t},.09)`); g.addColorStop(1, `rgba(${t},0)`); x.fillStyle = g; x.fillRect(a - r, b - r, 2 * r, 2 * r); }
  x.strokeStyle = 'rgba(0,0,0,.30)'; x.lineWidth = 2; for (const [y, l] of [[9, 7], [H - 9, 7], [17, 3], [H - 17, 3]]) { x.globalAlpha = l / 7; x.setLineDash([l * 1.6, 5]); x.beginPath(); x.moveTo(0, y); x.lineTo(B, y); x.stroke(); }
  x.setLineDash([]); x.globalAlpha = 1; x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(39, 0, 3, H);
  const g = d(); for (let i = 0; i < g.data.length; i += 4) { const p = i / 4, faden = ((p % B) & 3) < 2 !== ((p / B | 0) & 3) < 2 ? 5 : -5; g.data[i] = maske.data[i]; g.data[i + 1] = klemme(g.data[i + 1] + faden + (zu() - .5) * 14, 0, 255); g.data[i + 2] = 0; g.data[i + 3] = 255; }
  x.putImageData(g, 0, 0); _bild = new T.CanvasTexture(c); _bild.anisotropy = 4; return _bild;
}

/* ---------- Bauteile ---------- */
/* stoff = [rau, Metall, Glut]; lage = welche Matrix das Teil bewegt */
const teil = (g, farbe, stoff, lage) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3), b = new Float32Array(n * 4), c = new T.Color(farbe); for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b], i * 3); b.set([...stoff, lage], i * 4); } g.setAttribute('color', new T.BufferAttribute(a, 3)); g.setAttribute('stoff', new T.BufferAttribute(b, 4)); return g; };
const dreher = (punkte, n) => new T.LatheGeometry(punkte.map(([r, y]) => new T.Vector2(r, y)), n), huelse = (r, h, y, n = 9) => { const g = new T.CylinderGeometry(r, r, h, n, 1, true); g.translate(0, y, 0); return g; };
const EISEN = [.55, .75, 0], LACK = [.42, .05, 0], MESSING = [.27, 1, 0];
function festForm() {
  const t = [];
  for (const k of [0, 1]) {
    const s = k, m = k + 2, farbe = TEAMFARBEN[k];
    t.push(teil(dreher([[.62, 0], [.6, .035], [.5, .045]], 24), '#7b838a', EISEN, s), teil(dreher([[.5, .045], [.5, .052], [.445, .056]], 24), farbe, [.4, 0, 1.1], s), teil(dreher([[.445, .056], [.36, .085], [.13, .092], [.1, .12]], 24), '#646c73', EISEN, s));
    t.push(teil(dreher([[.062, .1], [.062, .34], [.05, .35], [.02, .35]], 12), '#6d747a', EISEN, s));
    for (let i = 0; i < 4; i++) { const r = new T.Shape(); r.moveTo(.05, .08); r.lineTo(.17, .085); r.lineTo(.066, .22); r.lineTo(.05, .22); const g = new T.ExtrudeGeometry(r, { depth: .012, bevelEnabled: false }); g.translate(0, 0, -.006); g.rotateY(i * Math.PI / 2 + .4); t.push(teil(g, '#727a81', EISEN, s)); }
    for (let i = 0; i < 6; i++) { const g = dreher([[.026, .04], [.026, .062], [0, .062]], 5), w = i / 6 * 6.283; g.translate(Math.cos(w) * .555, 0, Math.sin(w) * .555); t.push(teil(g, '#8d9293', EISEN, s)); }
    const stange = new T.CylinderGeometry(.018, .025, MAST, 9, 1, true); stange.translate(0, MAST / 2, 0); t.push(teil(stange, '#e4dfd2', LACK, m), teil(dreher([[0, -.2], [.027, .02], [.029, .16], [.025, .165]], 9), '#6d747a', EISEN, m));
    t.push(teil(dreher([[.02, 0], [.034, .012], [.03, .03], [.018, .04], [.044, .062], [.052, .092], [.044, .122], [.016, .15], [0, .19]].map(([r, y]) => [r, y + MAST - .02]), 8), '#d9a441', MESSING, m));
    for (const y of [MAST - .1, MAST - .1 - TUCH[1]]) t.push(teil(huelse(.026, .034, y), '#d9a441', MESSING, m)); for (const y of [.95, 1.03, 1.11]) t.push(teil(huelse(.0265, .045, y), farbe, [.4, 0, .5], m));
  }
  return mergeGeometries(t);
}
function festStoff(lage) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: T.DoubleSide });
  m.onBeforeCompile = s => { T.Material.prototype.onBeforeCompile.call(m, s); s.uniforms.uLage = lage;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 stoff; uniform mat4 uLage[4]; varying vec3 vStoff;').replace('#include <beginnormal_vertex>', 'mat4 lage = uLage[int(stoff.w + .5)]; vStoff = stoff.xyz; vec3 objectNormal = mat3(lage) * normal;').replace('#include <begin_vertex>', 'vec3 transformed = (lage * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStoff;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStoff.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStoff.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vStoff.z;').replace('#include <lights_fragment_end>', IM_FREIEN + '#include <lights_fragment_end>'); };
  m.customProgramCacheKey = () => 'ziel-fest'; return m;
}
/* Ob ein Ort in der Sonne liegt, weiß dieses Modul nicht: überall ein mittlerer Teil */
const IM_FREIEN = 'reflectedLight.directDiffuse *= .6; reflectedLight.directSpecular *= .6;\n';

/* Tuch: Wellen laufen vom Mast zum freien Ende und werden dort höher, das Ende ist eingeschnitten wie bei einem Stander */
function tuchForm() {
  const nu = 18, nv = 8, p = [], uv = [], nr = [], i = [];
  for (const k of [0, 1]) for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { if (a < nu && b < nv) { const o = p.length / 3, u = o + nu + 1; i.push(o, u, o + 1, o + 1, u, u + 1); } p.push(a / nu, b / nv, 0); uv.push(a / nu, 1 - b / nv); nr.push(k); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(p.length), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('nr', new T.Float32BufferAttribute(nr, 1)); g.setIndex(i); return g;
}
function tuchStoff(lage, wehen) {
  const m = new T.MeshStandardMaterial({ map: ankerBild(), roughness: .82, metalness: 0, side: T.DoubleSide });
  m.onBeforeCompile = s => { T.Material.prototype.onBeforeCompile.call(m, s); Object.assign(s.uniforms, { uLage: lage, uWehen: wehen, uTeam: { value: TEAM }, uGlut: glut });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float nr; uniform mat4 uLage[2]; uniform vec4 uWehen[2]; uniform vec3 uTeam[2]; varying vec3 vTeam;').replace('#include <beginnormal_vertex>', `
  int n = int(nr + .5); mat4 lage = uLage[n]; vec4 w = uWehen[n]; vTeam = uTeam[n]; float u = position.x, v = position.y, a = w.x * pow(u, .75), p1 = 6.6 * u + 1.5 * v - w.z, p2 = 12.4 * u - 2.4 * v - w.z * 1.57 + 1.7;
  float welle = sin(p1) + .36 * sin(p2), nachU = a * (6.6 * cos(p1) + 4.46 * cos(p2)) + w.x * .75 * pow(u + .02, -.25) * welle, nachV = a * (1.5 * cos(p1) - .86 * cos(p2));
  float spitz = 1. - abs(2. * v - 1.), lang = ${TUCH[0].toFixed(3)} * (1. - .27 * spitz * u * u) * (1. - w.x * 1.1 * u);
  vec3 objectNormal = mat3(lage) * vec3(-nachU / lang, nachV / ${TUCH[1].toFixed(3)}, 1.);`).replace('#include <begin_vertex>', `
  vec3 transformed = (lage * vec4(.02 + u * lang, ${(MAST - .1).toFixed(3)} - v * ${TUCH[1].toFixed(3)}, a * welle, 1.)).xyz; transformed.y -= w.y * u * u * (1. - .25 * v) * length(lage[1].xyz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTeam; uniform float uGlut;').replace('#include <map_fragment>', 'vec4 tuch = texture2D(map, vMapUv); diffuseColor.rgb = mix(vTeam, vec3(.90, .85, .74), tuch.r) * (.35 + .8 * tuch.g);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .10 * uGlut;')
      .replace('#include <lights_fragment_end>', `${IM_FREIEN}#if NUM_DIR_LIGHTS > 0
  reflectedLight.directDiffuse += directionalLights[0].color * max(dot(-geometryNormal, directionalLights[0].direction), 0.) * diffuseColor.rgb * .11;   // die Sonne scheint durch
#endif
#include <lights_fragment_end>`); };
  m.customProgramCacheKey = () => 'ziel-tuch'; return m;
}

/* ---------- Bodenkreise: alle in einem Aufruf. Flacher Ring plus niedriger, auslaufender Rand, der auch auf Stufen die Linie zeigt ---------- */
const KREISE = 6;
function kreisNetz(u) {
  const n = 48, p = [], i = []; for (let a = 0; a <= n; a++) { const w = a / n * Math.PI * 2; for (let k = 0; k < 4; k++) p.push(Math.cos(w), Math.sin(w), k); if (a < n) { const o = a * 4; i.push(o, o + 4, o + 1, o + 1, o + 4, o + 5, o + 2, o + 6, o + 3, o + 3, o + 6, o + 7); } }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(i); g.instanceCount = 0;
  const netz = new T.Mesh(g, new T.ShaderMaterial({ ...DECKEND, uniforms: { ...u, uZeit: zeit, uGlut: glut, uRausch: { value: rauschTextur() } },
    vertexShader: `uniform vec4 uOrt[${KREISE}], uFarbe[${KREISE}], uArt[${KREISE}]; varying vec2 vP; varying float vHoch, vWand, vWeit, vFlach; flat varying vec4 vF, vA; flat varying float vR;
void main() { vec4 o = uOrt[gl_InstanceID]; vA = uArt[gl_InstanceID]; vF = uFarbe[gl_InstanceID]; vR = o.w; float k = position.z, q = o.w; vec3 w = o.xyz; w.xz += position.xy * q; float weit = distance(w, cameraPosition);
  vWand = step(1.5, k); vHoch = 0.; if (k < .5) q = vA.z > 0. ? 0. : max(q * .72 - weit * .03, 0.); else if (k < 1.5) q += .3 + weit * .03; else vHoch = k < 2.5 ? -.6 : vA.y;
  vP = position.xy * q; vWeit = weit; vFlach = abs(dot(position.xy, normalize(cameraPosition.xz - w.xz + 1e-4))); w = o.xyz + vec3(vP.x, vHoch + .02, vP.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  vec4 vor = projectionMatrix * viewMatrix * vec4(w + (cameraPosition - w) * min(.012 + .1 / max(weit, .2), .5), 1.); gl_Position.z = vor.z / vor.w * gl_Position.w; }`,   // ein wenig nach vorn geholt, damit kleine Unebenheiten ihn nicht schlucken
    fragmentShader: `varying vec2 vP; varying float vHoch, vWand, vWeit, vFlach; flat varying vec4 vF, vA; flat varying float vR; uniform float uZeit, uGlut; uniform sampler2D uRausch; ${dunstGLSL()}
void main() { float r = length(vP), e = r - vR, b = max(vA.x, fwidth(r) * .75), w = atan(vP.y, vP.x) * .159155, a, dunkel = 0.;
  if (vWand < .5) { a = exp(-e * e / (b * b)) * sqrt(vA.x / b); dunkel = exp(-abs(e) * 5.) * .35; a += (e < 0. ? exp(e * 7. / (vR + .6)) : exp(-e * 9.)) * .20;
    if (e < 0.) a += vA.z * r / vR * (.6 + .8 * texture2D(uRausch, vP * .11 + uZeit * .02).r);
    if (vA.w > .5 && vA.w < 1.5) { float s = abs(fract(w * 32. + .5) - .5) / 32. * 6.2832 * r, lang = mod(floor(w * 32. + .5), 4.) < .5 ? .62 : .28; a += smoothstep(.026 + fwidth(r) * .5, .012, s) * step(-lang, e) * step(e, 0.) * .75; }   // Teilstriche wie auf einer Kompassrose
    else if (vA.w > 2.5) { float f = fract(uZeit * .45), d = r - vR * f; a += exp(-d * d / (b * b * 2.)) * f * (1. - f) * 2.2; } }
  else { float h = clamp(vHoch / vA.y, 0., 1.); a = (pow(1. - h, 2.2) * (.10 + .80 * texture2D(uRausch, vec2(w * floor(vR * 1.2 + 1.) + uZeit * .015, vHoch * .05 + uZeit * .03)).r) + exp(-max(vHoch, 0.) * 22.) * .3) * smoothstep(0., .5, vFlach) * smoothstep(-.6, -.05, vHoch); }
  a = clamp(a, 0., 1.) * vF.a * exp(-vWeit * uWelt[0].w * .5); dunkel *= vF.a; if (max(a, dunkel) < .004) discard; gl_FragColor = vec4(vF.rgb * uGlut * .62, 1.);${ENDE}
  gl_FragColor = vec4(gl_FragColor.rgb * a, max(a * .8, dunkel)); }` }));
  netz.renderOrder = 61; return netz;
}

/* ---------- Sturmwand ---------- */
/* Eine einzige Fläche. Das Rauschen liegt in ganzen Kacheln um den Kreis; schrumpft er, blendet es weich in die halbe Kachelzahl über, damit die Schwaden gleich groß bleiben. */
function wandNetz(u) {
  const n = 96, p = [], i = []; for (let a = 0; a <= n; a++) { p.push(a / n, 0, 0, a / n, 1, 0); if (a < n) { const o = a * 2; i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(i);
  const netz = new T.Mesh(g, new T.ShaderMaterial({ ...DECKEND, uniforms: { ...u, uZeit: zeit, uGlut: glut, uRausch: { value: rauschTextur() } },
    vertexShader: `uniform vec4 uKreis; varying vec3 vW; varying float vU;
void main() { float w = position.x * 6.2831853; vU = position.x; vW = vec3(uKreis.x + cos(w) * uKreis.z, mix(-1.5, 14., position.y), uKreis.y + sin(w) * uKreis.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: `uniform vec4 uKreis; uniform vec2 uKachel; uniform float uZeit, uGlut; uniform sampler2D uRausch; varying vec3 vW; varying float vU; ${dunstGLSL()}
vec4 schwade(float u, float v) { return mix(texture2D(uRausch, vec2(u * uKachel.x, v)), texture2D(uRausch, vec2(u * uKachel.x * 2., v)), uKachel.y); }
void main() { vec3 d = vW - cameraPosition; float weit = length(d), y = max(vW.y, 0.), h = y / 14., t = uZeit; d /= weit;
  float um = t / uKachel.x; vec4 a = schwade(vU + um * .021 + y * .004 / uKachel.x, y * .045 - t * .012), b = schwade(vU - um * .034, y * .075 - t * .035 + a.r * .22 + .4);
  float dicht = a.r * .62 + b.a * .55, st = schwade(vU * 11. + um * .13 + h * .9 / uKachel.x, y * .012 + t * .13).g, strich = smoothstep(.50, .95, st) * (1. - h);
  float deck = smoothstep(0., .48, dicht + .42 - h * 1.05) * smoothstep(1., .5, h), fuss = exp(-y * .9), kante = exp(-y * 10.), nah = smoothstep(1., 14., weit), ballen = smoothstep(.22, .80, b.r * .62 + a.g * .38 + .06);
  deck *= mix(.56, .98, nah); if (gl_FrontFacing) deck *= smoothstep(0., .3, abs(dot(normalize(vW.xz - uKreis.xy), normalize(d.xz))));   // von außen läuft die Rundung weich aus
 
  vec3 f = mix(dunstFarbe(d) * .24, vec3(.020, .010, .050) * uGlut, .5) * (.25 + 1.5 * ballen);
  vec3 g = vec3(.30, .085, .86) * mix(.6, 1., nah) * (fuss * (.16 + .75 * b.g) + strich * .26 + pow(max(b.a - .42, 0.) * 2., 2.) * .8 * (1. - h) * ballen) + vec3(.60, .40, 1.5) * kante * .75;
  gl_FragColor = vec4(f + g * uGlut, 1.);${ENDE}
  deck = clamp(max(deck, max(kante, strich * .5) * mix(.45, .95, nah)), 0., 1.) * uKreis.w * smoothstep(.1, .8, weit); gl_FragColor = vec4(gl_FragColor.rgb * deck, deck); }` }));
  netz.renderOrder = 80; return netz;
}

/* ---------- Kopfgeld ---------- */
function muenzNetz() {
  const g = dreher([[0, .013], [.158, .013], [.166, .024], [.192, .024], [.2, .016], [.2, -.016], [.192, -.024], [.166, -.024], [.158, -.013], [0, -.013]], 26); g.rotateX(Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, .42 + p.getX(i) * 1.62 * Math.sign(p.getZ(i) || 1), .5 + p.getY(i) * 2.42);
  const m = new T.MeshStandardMaterial({ color: GOLD, map: ankerBild(), bumpMap: ankerBild(), bumpScale: 3, metalness: 1, roughness: .3, emissive: GOLD });
  m.onBeforeCompile = s => { T.Material.prototype.onBeforeCompile.call(m, s); s.uniforms.uGlut = glut; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlut;').replace('#include <map_fragment>', 'float relief = length(vMapUv - vec2(.42, .5)) < .39 ? texture2D(map, vMapUv).r : 1.; diffuseColor.rgb *= .45 + .55 * relief;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= (.10 + .42 * relief) * uGlut;'); };
  m.customProgramCacheKey = () => 'ziel-muenze'; return new T.Mesh(g, m);
}
function scheinNetz() {
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ ...DECKEND, uniforms: { uGlut: glut }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * length(modelMatrix[0].xyz) * .62; m.z -= .05; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec2 vP; uniform float uGlut; void main() { float k = max(1. - length(vP), 0.); gl_FragColor = vec4(vec3(1., .62, .16) * uGlut, 1.);${ENDE}\n  gl_FragColor *= k * k * .42; gl_FragColor.a *= .35; }` }));
  m.renderOrder = 62; return m;
}

export class Ziele {
  constructor(szene) { this.szene = szene; this.gruppe = new T.Group(); this.gruppe.name = 'ziele'; this.kreise = {}; this.fahnen = this.wand = this.muenze = this.ringe = null; }
  _rein(...netze) { for (const n of netze) { n.frustumCulled = false; n.matrixAutoUpdate = false; n.visible = false; this.gruppe.add(n); } netze[0].onBeforeRender = messen; }
  _an() { if (!this.gruppe.parent) this.szene.add(this.gruppe); }

  /* soll 0…1 blendet, farbe zieht weich nach */
  _kreis(name, o, farbe, form) {
    if (!this.ringe) { this.ringe = { uOrt: { value: new Float32Array(KREISE * 4) }, uFarbe: { value: new Float32Array(KREISE * 4) }, uArt: { value: new Float32Array(KREISE * 4) } }; this.ringe.netz = kreisNetz(this.ringe); this._rein(this.ringe.netz); }
    const k = this.kreise[name] ??= { x: 0, y: 0, z: 0, r: 1, an: 0, soll: 0, staerke: 1, farbe: new T.Color(), ziel: new T.Color(), form, neu: null }; if (!o) { k.soll = 0; return k; }
    if (k.an > .02 && k.soll && Math.hypot(k.x - o.x, k.z - o.z) > 1.5) k.weg = true;   // erst hier ausblenden, dann dort erscheinen
    k.nx = o.x; k.ny = o.y; k.nz = o.z; k.nr = o.r; k.soll = 1; k.ziel.set(farbe); if (k.an < .02) { k.x = o.x; k.y = o.y; k.z = o.z; k.r = o.r; k.farbe.copy(k.ziel); k.weg = false; } else if (!k.weg) { k.x = o.x; k.y = o.y; k.z = o.z; } this._an(); return k;
  }

  _baueFahnen() {
    const fest = Array.from({ length: 4 }, () => new T.Matrix4().makeScale(0, 0, 0)), tuch = [fest[2].clone(), fest[3].clone()], wehen = [0, 1].map(i => new T.Vector4(.1, .1, i * 2, 0));
    const a = new T.Mesh(festForm(), festStoff({ value: fest })), b = new T.Mesh(tuchForm(), tuchStoff({ value: tuch }, { value: wehen })); this._rein(a); this._rein(b);
    this.fahnen = { fest, tuch, wehen, netz: a, stoff: b, f: [0, 1].map(i => ({ i, art: null, basis: false, x: 0, y: 0, z: 0, blick: 0, vx: 0, vz: 0, ax: 0, az: 0, dreh: i * .3, phase: i * 2, nah: false })) };
  }
  basis(team, o) {
    if (!o && !this.fahnen) return; if (!this.fahnen) this._baueFahnen(); const F = this.fahnen, f = F.f[team]; f.basis = !!o; if (o) { F.fest[team].makeTranslation(o.x, o.y, o.z); this._an(); } else F.fest[team].makeScale(0, 0, 0);
    this._kreis('basis' + team, o && { x: o.x, y: o.y, z: o.z, r: FLAGGE.nahe }, TEAMFARBEN[team], [.028, .55, 0, 0]).staerke = .85;
  }
  flagge(team, o) {
    if (!o && !this.fahnen) return; if (!this.fahnen) this._baueFahnen(); const f = this.fahnen.f[team], alt = f.art; f.art = o ? o.art : null;
    this._kreis('liegt' + team, o?.art === 'liegt' ? { x: o.x, y: o.y, z: o.z, r: FLAGGE.nahe } : null, TEAMFARBEN[team], [.022, .4, 0, 3]).staerke = .8; if (!o) { this._lege(f); return; }
    f.x = o.x; f.y = o.y; f.z = o.z; f.blick = o.blick || 0; if (alt !== f.art) { f.ax = f.x; f.az = f.z; f.vx = f.vz = 0; } this._an(); this._lege(f);
  }
  /* Mast und Tuch ausrichten. Getragen folgt der Mast der Figur ohne jede Glättung, nur die Richtung des Tuchs ist weich. */
  _lege(f) {
    const F = this.fahnen, M = F.fest[f.i + 2]; if (!f.art || f.nah) { M.makeScale(0, 0, 0); F.tuch[f.i].copy(M); return; }
    if (f.art === 'heim') M.compose(v1.set(f.x, f.y + .1, f.z), q1.identity(), v2.setScalar(1.25));
    else { q1.setFromAxisAngle(HOCH, f.blick); M.compose(v1.set(f.x, f.y, f.z), q1, EINS);
      if (f.art === 'liegt') m1.compose(v1.set(0, -.04, 0), q1.setFromAxisAngle(QUER, .42).multiply(q2.setFromAxisAngle(LAENGS, .2)), v2.setScalar(1)); else m1.compose(v1.set(.1, .66, .22), q1.setFromAxisAngle(QUER, .24).multiply(q2.setFromAxisAngle(LAENGS, -.1)), v2.setScalar(.78)); M.multiply(m1); }
    F.tuch[f.i].multiplyMatrices(M, m2.makeRotationY(f.dreh - (f.art === 'heim' ? 0 : f.blick)));
  }

  stellung(o) {
    if (!o) { if (this.kreise.stellung) this.kreise.stellung.soll = 0; return; }
    const k = this._kreis('stellung', o, o.farbe || NEUTRAL, [.05, 1.05, .05, 1]); k.streit = !!o.streit;
  }

  zone(jetzt, naechste) {
    if (naechste) this._kreis('naechste', { x: naechste.x, y: 0, z: naechste.z, r: Math.max(naechste.r, .6) }, '#fffaf0', [.045, .5, 0, 0]); else if (this.kreise.naechste) this.kreise.naechste.soll = 0;
    if (!jetzt) { if (this.wand) this.wand.soll = 0; return; }
    if (!this.wand) { const u = { uKreis: { value: new T.Vector4(0, 0, 45, 0) }, uKachel: { value: new T.Vector2(8, 0) } }; this.wand = { u, netz: wandNetz(u), soll: 0, r: 0, x: 0, z: 0 }; this._rein(this.wand.netz); }
    const w = this.wand, k = w.u.uKreis.value; w.x = jetzt.x; w.z = jetzt.z; w.r = Math.max(0, jetzt.r); if (!w.soll || Math.abs(k.z - w.r) > 6) k.set(w.x, w.z, w.r, w.soll ? k.w : 0); w.soll = 1; this._an();
  }

  kopfgeld(o) {
    if (!o) { if (this.muenze) this.muenze.da = false; return; }
    if (!this.muenze) { this.muenze = { netz: muenzNetz(), schein: scheinNetz(), da: false, x: 0, y: 0, z: 0, gr: 0 }; this._rein(this.muenze.netz, this.muenze.schein); }
    const m = this.muenze; if (!m.da) m.gr = 0; m.da = true; m.x = o.x; m.y = o.y; m.z = o.z; this._an();
  }

  bild(dt, kamera) {
    if (!this.gruppe.parent) return; const t = zeit.value += dt, K = kamera?.position;
    if (this.fahnen) {
      const F = this.fahnen; let sockel = false, tuch = false; const w = LICHT.wetter?.wind, l = w ? Math.hypot(w[0], w[1]) : 0, wx = l > .05 ? w[0] / l : .8, wz = l > .05 ? w[1] / l : .6;
      for (const f of F.f) { sockel ||= f.basis || !!f.art; if (!f.art) continue; tuch = true;
        if (dt > 0) { const s = sanft(dt, 6); f.vx += (klemme((f.x - f.ax) / dt, -9, 9) - f.vx) * s; f.vz += (klemme((f.z - f.az) / dt, -9, 9) - f.vz) * s; f.ax = f.x; f.az = f.z; }
        const getragen = f.art === 'getragen', stand = f.art === 'liegt', qx = Math.cos(f.blick), qz = -Math.sin(f.blick), quer = qx * wx + qz * wz < 0 ? -1.3 : 1.3;   // steht sie, weht das Tuch quer zu blick: von dort, wohin sie schaut, sieht man es breit
        const bx = getragen ? wx * 1.5 - f.vx : wx * .4 + qx * quer, bz = getragen ? wz * 1.5 - f.vz : wz * .4 + qz * quer, tempo = Math.hypot(bx, bz), boe = .5 + .5 * Math.sin(t * .53 + f.i * 2.1) * Math.sin(t * .31 + f.i);
        f.dreh += winkel(Math.atan2(-bz, bx) + Math.sin(t * .7 + f.i * 1.9) * .16 - f.dreh) * sanft(dt, 5); f.phase += dt * (3.6 + boe * 1.6 + Math.min(tempo, 7) * .9);
        F.wehen[f.i].set(stand ? .045 : .07 + boe * .03 + Math.min(tempo, 7) * .004, stand ? .62 : klemme(.34 - boe * .16 - tempo * .035, .05, .4), f.phase, 0);
        f.nah = getragen && !!K && Math.hypot(K.x - f.x, K.z - f.z) < .5 && Math.abs(K.y - f.y - 1.3) < .8; this._lege(f);   // der eigenen Kamera weht nichts vors Auge
      } F.netz.visible = sockel; F.stoff.visible = tuch;
    }
    if (this.ringe) {
      const R = this.ringe, O = R.uOrt.value, C = R.uFarbe.value, A = R.uArt.value; let n = 0;
      for (const name in this.kreise) { const k = this.kreise[name], soll = k.weg ? 0 : k.soll; k.an += (soll - k.an) * sanft(dt, k.weg ? 9 : 5); if (k.an < .02) { if (k.weg) { k.weg = false; k.x = k.nx; k.y = k.ny; k.z = k.nz; k.r = k.nr; k.farbe.copy(k.ziel); } if (!k.soll) { k.an = 0; continue; } }
        k.r += (k.nr - k.r) * sanft(dt, 6); let f = k.ziel; if (k.streit) { const s = Math.sin(t * 7.1) + .45 * Math.sin(t * 16.7 + 1); f = c1.copy(TEAM[0]).lerp(TEAM[1], klemme(.5 + s * 1.3, 0, 1)); } k.farbe.lerp(f, sanft(dt, k.streit ? 18 : 5));
        const o = n++ * 4; O[o] = k.x; O[o + 1] = k.y; O[o + 2] = k.z; O[o + 3] = k.r; C[o] = k.farbe.r; C[o + 1] = k.farbe.g; C[o + 2] = k.farbe.b; C[o + 3] = k.an * k.staerke; A.set(k.form, o); }
      R.netz.geometry.instanceCount = n; R.netz.visible = n > 0;
    }
    if (this.wand) {
      const w = this.wand, k = w.u.uKreis.value, s = sanft(dt, 9); k.x += (w.x - k.x) * s; k.y += (w.z - k.y) * s; k.z += (w.r - k.z) * s; k.w += (w.soll - k.w) * sanft(dt, 2.5); const kacheln = Math.log2(Math.max(k.z * 6.2832 / 20, 1)), g = Math.floor(kacheln); w.u.uKachel.value.set(2 ** g, kacheln - g);
      w.netz.visible = k.w > .01 && k.z > .03;
    }
    if (this.muenze) {
      const m = this.muenze; m.gr += ((m.da ? 1 : 0) - m.gr) * sanft(dt, 8); m.netz.visible = m.schein.visible = m.gr > .02; const weit = K ? Math.hypot(K.x - m.x, K.y - m.y - 2.6, K.z - m.z) : 8, s = m.gr * klemme(weit / 14, 1, 2.2);   // in der Ferne größer, damit man es noch erkennt
      m.netz.matrix.compose(v1.set(m.x, m.y + 2.42 + .2 * s + Math.sin(t * 1.9) * .05, m.z), q1.setFromAxisAngle(HOCH, t * 1.5), v2.setScalar(s)); m.schein.matrix.compose(v1, q1.identity(), v2); m.netz.matrixWorldNeedsUpdate = m.schein.matrixWorldNeedsUpdate = true;
    }
  }

  /* Räumt die Szene; das Gebaute bleibt liegen und steht beim nächsten Gebrauch sofort bereit */
  leere() {
    this.gruppe.removeFromParent(); for (const k in this.kreise) Object.assign(this.kreise[k], { an: 0, soll: 0, weg: false, streit: false }); if (this.fahnen) for (const f of this.fahnen.f) { f.art = null; f.basis = false; this.fahnen.fest[f.i].makeScale(0, 0, 0); this._lege(f); }
    if (this.wand) { this.wand.soll = 0; this.wand.u.uKreis.value.w = 0; } if (this.muenze) { this.muenze.da = false; this.muenze.gr = 0; } for (const n of this.gruppe.children) n.visible = false;
  }
}
