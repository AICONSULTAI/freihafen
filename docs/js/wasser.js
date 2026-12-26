/* Hafenwasser: eine Fläche, zwei wandernde Wellenmuster, Himmel per Fresnel, Sonnenbahn. Kein zweiter Szenendurchlauf. */
import * as T from 'three';
import { dunstGLSL, himmelGLSL, LICHT } from './himmel.js';

/* kachelndes Wellenbild aus Sinuswellen: RG = Neigung, B = Höhe */
function wellen(N = 256) {
  const d = new Uint8Array(N * N * 4), W = []; let s = 11; const z = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) { const k = 1.6 + 15 * Math.pow(z(), 1.5), a = -.9 + (z() - .5) * 2.5, kx = Math.round(Math.sin(a) * k), kz = Math.round(Math.cos(a) * k) || 1; W.push([kx, kz, z() * 6.28, .55 / Math.pow(Math.hypot(kx, kz), 1.12)]); }
  const T2 = Math.PI * 2 / N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0, nx = 0, nz = 0; for (const [kx, kz, p, a] of W) { const w = (kx * x + kz * y) * T2 + p, c = Math.cos(w) * a; h += Math.sin(w) * a; nx += c * kx; nz += c * kz; }
    const i = (y * N + x) * 4; d[i] = 128 + Math.max(-127, Math.min(127, nx * 34)); d[i + 1] = 128 + Math.max(-127, Math.min(127, nz * 34)); d[i + 2] = 128 + h * 40; d[i + 3] = 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

let bild;
export class Wasser {
  constructor(foto, sonne, vorn = -20.4, hoehe = -1.6) {
    this.u = { uHimmel: { value: foto }, uWellen: { value: bild ??= wellen() }, uZeit: { value: 0 }, uScheibe: { value: 1 } };
    const stoff = new T.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec3 vWelt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vWelt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; varying vec3 vWelt; uniform sampler2D uWellen; uniform float uZeit, uScheibe; ${dunstGLSL()} ${himmelGLSL(sonne)}
void main() { vec3 v = vWelt - cameraPosition; float weit = length(v); v /= weit; vec2 p = vWelt.xz;
  vec3 a = texture2D(uWellen, p * .085 + uZeit * vec2(.011, .017)).xyz * 2. - 1., b = texture2D(uWellen, mat2(.80, .60, -.60, .80) * p * .019 + uZeit * vec2(-.006, .008)).xyz * 2. - 1., c = texture2D(uWellen, mat2(.6, -.8, .8, .6) * p * .31 + uZeit * vec2(.05, -.03)).xyz * 2. - 1.;
  vec2 neig = a.xy * .115 + b.xy * .10 + c.xy * .05 * exp(-weit * .02); float ruhig = 1. / (1. + weit * .0045);
  vec3 n = normalize(vec3(-neig.x * ruhig, 1., -neig.y * ruhig)), r = reflect(v, n); r.y = abs(r.y) + .012;  r = normalize(r);
  float cosN = clamp(dot(-v, n), 0., 1.), fres = .02 + .98 * pow(1. - cosN, 5.) * mix(1., .72, clamp(weit * .004, 0., 1.));
  /* Farbe aus der Tiefe, an Wellenkämmen heller durchleuchtet */
  float gegen = pow(max(dot(normalize(v.xz), normalize(SONNE.xz)), 0.), 3.); vec3 tief = mix(vec3(.006, .034, .042), vec3(.014, .075, .078), clamp(b.z * .5 + a.z * .4 + .35, 0., 1.)) * (.8 + .7 * gegen);
  vec3 farbe = mix(tief, himmelBild(r, 3.) + himmelHof(r) * .5, fres);
  /* Sonnenbahn: Glanz am gekippten Wellenspiegel, senkrecht gestreckt, dazu Funkeln */
  vec3 q = r; q.y = mix(q.y, SONNE.y, .62); q = normalize(q); float s = max(dot(q, SONNE), 0.), funkel = smoothstep(.12, .75, a.z * .55 + c.z * .5 + b.z * .25 + .1);
  farbe += ${`vec3(${LICHT.sonne.map(x => (x * .9).toFixed(3))})`} * (pow(s, 90.) * .16 + pow(s, 420.) * (.25 + 2.6 * funkel * funkel)) * (.35 + fres) * uScheibe;
  float dunst = 1. - exp(-weit * uWelt[0].w * 1.1); vec3 f = dunstFarbe(v); farbe = mix(farbe, f, max(dunst * .8, smoothstep(520., 1150., weit)));
  gl_FragColor = vec4(farbe, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    const g = new T.PlaneGeometry(2600, 1300); g.rotateX(-Math.PI / 2); g.translate(0, hoehe, vorn - 650);
    this.netz = new T.Mesh(g, stoff); this.netz.name = 'wasser'; this.netz.matrixAutoUpdate = false; this.netz.renderOrder = 40; this.netz.frustumCulled = false;
  }
  weg() { this.netz.geometry.dispose(); this.netz.material.dispose(); }
  bild(dt) { this.u.uZeit.value += dt; }
}
