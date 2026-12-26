/* Himmelskuppel, Dunst (gemeinsam für alles) und Möwen. Alle Lichtwerte sind linear, 1 ≈ weiße Fläche im vollen Abendlicht. */
import * as T from 'three';

const f = n => { const s = (+n).toFixed(5); return s.includes('.') ? s : s + '.'; }, v3 = a => `vec3(${a.map(f)})`;
/* Farbe der Sonne (Bestrahlung einer ihr zugewandten Fläche), Dunst gegenüber und unter der Sonne, Hof um sie herum */
export const LICHT = { sonne: [4.6, 3.04, 1.75], kuehl: [.34, .38, .45], warm: [.86, .56, .31], hof: [1.55, .76, .27], himmel: 1.0, dichte: .0013 };

let gemeinsam = '';
export const dunstGLSL = () => gemeinsam;
/* Ersetzt die Nebelbausteine von three: Dunst hängt am Winkel zur Sonne und wird vor der Tonwertkurve eingerechnet, also in demselben Licht wie der Himmel. */
export function dunstEinbauen(sonne) {
  const flach = new T.Vector2(sonne.x, sonne.z).normalize(), C = T.ShaderChunk;
  gemeinsam = `
#define SONNE ${v3([sonne.x, sonne.y, sonne.z])}
vec3 dunstFarbe(vec3 d) { float s = max(dot(d, SONNE), 0.), h = .5 + .5 * dot(d.xz, vec2(${f(flach.x)}, ${f(flach.y)})) / max(length(d.xz), .001);
  return mix(${v3(LICHT.kuehl)}, ${v3(LICHT.warm)}, h * h * h) + ${v3(LICHT.hof)} * (pow(s, 9.) * .30 + pow(s, 48.) * .55); }
`;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vDunstWeg;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvDunstWeg = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vDunstWeg;\n${gemeinsam}\n#endif`;
  C.fog_fragment = '';
  C.tonemapping_fragment = `#ifdef USE_FOG
{ float weit = length(vDunstWeg); vec3 hin = vDunstWeg / max(weit, .01); float gegen = max(dot(hin, SONNE), 0.);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, dunstFarbe(hin), 1. - exp(-weit * ${f(LICHT.dichte)} * (1. + 2. * pow(gegen, 5.)))); }
#endif
#if defined( TONE_MAPPING )
gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
#endif`;
  /* Tonwertkurve: ACES, davor etwas mehr Sättigung, Schatten kühler, Lichter wärmer */
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) { float l = dot(color, vec3(.2126, .7152, .0722));
  color = max(mix(vec3(l), color, 1.16), 0.) * mix(vec3(.95, 1., 1.09), vec3(1.05, 1., .92), smoothstep(.02, .55, l)); return ACESFilmicToneMapping(color); }`);
}

/* kachelndes Rauschen: R grob, G mittel, B fein, A anderes grobes. Für Pfützen, Farbschwankung, Wolkendrift, Lichtbahnen */
let rausch;
export function rauschTextur() {
  if (rausch) return rausch;
  const N = 256, d = new Uint8Array(N * N * 4); let saat = 1; const zu = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  const feld = (zellen, okt) => { const e = new Float32Array(N * N); let a = 1, summe = 0;
    for (let o = 0; o < okt; o++, zellen *= 2, a *= .5) { const g = Float32Array.from({ length: zellen * zellen }, zu); summe += a;
      for (let y = 0; y < N; y++) { const v = y / N * zellen, yi = v | 0, fy = v - yi, wy = fy * fy * (3 - 2 * fy), y1 = (yi + 1) % zellen; for (let x = 0; x < N; x++) { const u = x / N * zellen, xi = u | 0, fx = u - xi, wx = fx * fx * (3 - 2 * fx), x1 = (xi + 1) % zellen;
        const p = g[yi * zellen + xi], q = g[yi * zellen + x1], r = g[y1 * zellen + xi], s = g[y1 * zellen + x1]; e[y * N + x] += a * (p + (q - p) * wx + (r + (s - r) * wx - p - (q - p) * wx) * wy); } } }
    let lo = 9, hi = -9; for (const w of e) { if (w < lo) lo = w; if (w > hi) hi = w; } for (let i = 0; i < e.length; i++) e[i] = (e[i] - lo) / (hi - lo); return e; };
  [feld(5, 5), feld(16, 4), feld(64, 2), feld(7, 4)].forEach((k, c) => k.forEach((w, i) => { d[i * 4 + c] = w * 255; }));
  rausch = new T.DataTexture(d, N, N); rausch.wrapS = rausch.wrapT = T.RepeatWrapping; rausch.magFilter = T.LinearFilter; rausch.minFilter = T.LinearMipmapLinearFilter; rausch.generateMipmaps = true; rausch.needsUpdate = true; return rausch;
}

/* himmelBild(d): Foto samt Dunst, ohne Sonnenscheibe; himmelHof(d): Schein um die Sonne */
export const himmelGLSL = sonne => `uniform sampler2D uHimmel;
vec3 himmelBild(vec3 d, float stufe) { float hoch = asin(clamp(d.y, 0., 1.)) * .63662, dreh = (atan(d.x, -d.z) - ${f(Math.atan2(sonne.x, -sonne.z))}) * .159155 + .5;
  vec3 c = textureLod(uHimmel, vec2(dreh, max(pow(hoch, .7), .003)), stufe).rgb; float l = dot(c, vec3(.2126, .7152, .0722));
  c = max(mix(vec3(l), c, 1.28), 0.) * mix(vec3(.90, .98, 1.10), vec3(1.16, 1., .80), smoothstep(-.02, .14, c.r - c.b * .82)); c *= ${f(LICHT.himmel)} * (.52 + 1.25 * l);
  return mix(c, dunstFarbe(d), exp(-max(d.y, 0.) * 11.) * .92); }
vec3 himmelHof(vec3 d) { float s = max(dot(d, SONNE), 0.); return ${v3(LICHT.hof)} * (pow(s, 14.) * .24 + pow(s, 120.) * .85 + pow(s, 900.) * 2.2); }
`;

export class Himmel {
  constructor(foto, sonne) {
    foto.colorSpace = T.SRGBColorSpace; foto.wrapS = T.RepeatWrapping; foto.generateMipmaps = true; foto.minFilter = T.LinearMipmapLinearFilter; foto.magFilter = T.LinearFilter;
    this.foto = foto; this.zeit = 0;
    this.u = { uHimmel: { value: foto }, uRausch: { value: rauschTextur() }, uScheibe: { value: 1 }, uZeit: { value: 0 } };
    const stoff = new T.ShaderMaterial({ uniforms: this.u, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vHin; void main() { vHin = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vHin; uniform sampler2D uRausch; uniform float uScheibe, uZeit; ${dunstGLSL()} ${himmelGLSL(sonne)}
void main() { vec3 d = normalize(vHin); vec3 c = himmelBild(d, 0.);
  /* feine Struktur auf Pixelgröße, nur in den Wolken sichtbar */
  vec2 p = d.xz / (max(d.y, 0.) + .22); float k = texture2D(uRausch, p * .9 + uZeit * .0006).g * .6 + texture2D(uRausch, p * 3.1 - uZeit * .0009).g * .4 - .5; float l = dot(c, vec3(.33));
  c *= 1. + k * .30 * smoothstep(.02, .3, d.y) * smoothstep(.20, .55, l) * uScheibe;
  c += himmelHof(d) * mix(.35, 1., uScheibe);
  float w = acos(clamp(dot(d, SONNE), -1., 1.)); c += vec3(1., .80, .52) * (smoothstep(.0135, .0095, w) * 46. * uScheibe);
  /* unter dem Horizont: Dunst, der ins Dunkle ausläuft; für die Umgebung nasser Hafenboden */
  c = mix(c, dunstFarbe(d) * mix(.32, .62, uScheibe) * exp(d.y * 2.2), smoothstep(0., -.045, d.y));
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    this.netz = new T.Mesh(new T.SphereGeometry(1, 40, 24), stoff); this.netz.frustumCulled = false; this.netz.renderOrder = 50; this.netz.matrixAutoUpdate = false; this.netz.name = 'himmel';
  }
  bild(dt) { this.u.uZeit.value += dt; }
}

/* Möwen: ein Zeichenaufruf, Flug und Flügelschlag rechnet die Grafikkarte */
export function baueMoewen(sonne, anzahl = 9) {
  const g = new T.InstancedBufferGeometry(), p = [], a = [];   // Rumpf und zwei zweiteilige Flügel; a = Anteil Flügelschlag
  const drei = (...e) => e.forEach(([x, y, z, w]) => { p.push(x, y, z); a.push(w); });
  drei([-.07, 0, .32, 0], [.07, 0, .32, 0], [0, .02, -.36, 0], [-.07, 0, .32, 0], [0, .07, .05, 0], [.07, 0, .32, 0], [-.06, 0, .5, 0], [.06, 0, .5, 0], [0, 0, .28, 0]);
  for (const s of [1, -1]) drei([.05 * s, .02, -.12, 0], [.05 * s, .02, .12, 0], [.48 * s, .05, .05, .5], [.05 * s, .02, -.12, 0], [.48 * s, .05, -.16, .5], [.48 * s, .05, .05, .5], [.48 * s, .05, -.16, .5], [.48 * s, .05, .05, .5], [1.02 * s, .02, .14, 1]);
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('schlag', new T.Float32BufferAttribute(a, 1));
  const b = [], c = []; for (let i = 0; i < anzahl; i++) { const z = (n => n - Math.floor(n)); const r = k => z(Math.sin(i * 12.9 + k * 78.2) * 43758.5); b.push(-70 + r(1) * 130, 13 + r(2) * 20, -55 - r(3) * 75, 9 + r(4) * 17); c.push(r(5) * 6.28, (.16 + r(6) * .12) * (r(7) > .5 ? 1 : -1), r(8) * 6.28, 1 + r(9) * .35); }
  g.setAttribute('bahn', new T.InstancedBufferAttribute(new Float32Array(b), 4)); g.setAttribute('takt', new T.InstancedBufferAttribute(new Float32Array(c), 4)); g.instanceCount = anzahl;
  const stoff = new T.ShaderMaterial({ side: T.DoubleSide, fog: true, uniforms: { uZeit: { value: 0 }, fogColor: { value: new T.Color() }, fogDensity: { value: 0 } },
    vertexShader: `attribute float schlag; attribute vec4 bahn, takt; uniform float uZeit; varying float vHell;
#include <fog_pars_vertex>
void main() { float w = takt.x + uZeit * takt.y, gleit = smoothstep(-.2, .5, sin(uZeit * .31 + takt.z)), hub = sin(uZeit * 7.5 * takt.w + takt.z) * gleit * .8 + .14;
  vec3 q = position * 1.25; q.y += hub * schlag * schlag * .62; float s = sign(takt.y), kipp = -.38 * s, ck = cos(kipp), sk = sin(kipp); q.xy = mat2(ck, sk, -sk, ck) * q.xy;
  float r = w + (s > 0. ? 3.14159 : 0.); q.xz = mat2(cos(r), sin(r), -sin(r), cos(r)) * q.xz;
  vec4 welt = vec4(q + vec3(bahn.x + cos(w) * bahn.w, bahn.y + sin(uZeit * .23 + takt.z) * 1.6, bahn.z + sin(w) * bahn.w), 1.); vHell = .5 + .5 * schlag;
  vec4 mvPosition = viewMatrix * welt; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `varying float vHell;
#include <fog_pars_fragment>
void main() { gl_FragColor = vec4(vec3(.20, .175, .17) * (1.1 - vHell * .55), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new T.Mesh(g, stoff); m.frustumCulled = false; m.name = 'moewen'; m.matrixAutoUpdate = false; m.bild = dt => { stoff.uniforms.uZeit.value += dt; }; return m;
}
