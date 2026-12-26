/* Funken, Rauch, Feuer, Leuchtspuren, Einschüsse. Alles liegt in festen Vorräten: Beim Auslösen werden ein paar Zahlen in einen
   Ringpuffer geschrieben, den Rest rechnet der Vertex-Shader aus der Zeit. Rauch und Glut teilen sich einen Zeichenaufruf. */
import * as THREE from 'three';
import { klemme } from './konfig.js';

/* ---------- Bildtafel: R,G = Wölbung (Normale), B = Feinzeichnung, A = Dichte. Kacheln 0–3 groß (Rauch), ab 4 klein, ab 20 die untere Reihe. ---------- */
const K = { rauch: 0, schein: 4, strich: 5, blitz: 6, blitz2: 7, ring: 8, tropfen: 9, staub: 10, splitter: 11, lochMetall: 12, lochBeton: 13, russ: 14, flamme: 15, gischt: 16, lack: 17, reif: 18, stern: 19, sprung: 20, delle: 21, blatt: 22, scherbe: 23 };
let _tafel = null;
export function tafel() {
  if (_tafel) return _tafel;
  const B = 1024, H = 640, d = new Uint8Array(B * H * 4), P = new Float32Array(4096);
  let saat = 7; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 4096; i++) P[i] = zufall();
  const rausch = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const h = (a, b) => P[((a & 63) + (b & 63) * 64)]; const a = h(X, Y), b = h(X, Y + 1); return a + (h(X + 1, Y) - a) * u + ((b + (h(X + 1, Y + 1) - b) * u) - (a + (h(X + 1, Y) - a) * u)) * v; };
  const wolke = (x, y, n) => { let s = 0, g = .5, f = 1; for (let i = 0; i < n; i++) { s += rausch(x * f, y * f) * g; f *= 2.03; g *= .5; } return s / (1 - g * 2); };
  const weich = (a, b, x) => { x = klemme((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /* f(x, y, r) mit x,y in −1…1 → [Dichte, Fein, Höhe]; die Normale entsteht aus der Höhe */
  const male = (kachel, f, steil = 1) => {
    const g = kachel < 4 ? 256 : 128, unten = kachel > 19, ox = kachel < 4 ? (kachel & 1) * 256 : unten ? (kachel - 20) * 128 : 512 + ((kachel - 4) & 3) * 128, oy = kachel < 4 ? (kachel >> 1) * 256 : unten ? 512 : ((kachel - 4) >> 2) * 128, h = new Float32Array(g * g);
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
      const x = (i + .5) / g * 2 - 1, y = (j + .5) / g * 2 - 1, r = Math.hypot(x, y), e = f(x, y, r), o = ((oy + j) * B + ox + i) * 4, rand = weich(1, .93, Math.max(Math.abs(x), Math.abs(y)));
      h[j * g + i] = e[2] || 0; d[o + 2] = klemme(e[1], 0, 1) * 255; d[o + 3] = klemme(e[0], 0, 1) * rand * 255;
    }
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
      const o = ((oy + j) * B + ox + i) * 4, a = j * g, nx = (h[a + Math.max(i - 1, 0)] - h[a + Math.min(i + 1, g - 1)]) * g * .25 * steil, ny = (h[Math.max(j - 1, 0) * g + i] - h[Math.min(j + 1, g - 1) * g + i]) * g * .25 * steil, l = Math.hypot(nx, ny, 1);
      d[o] = (nx / l * .5 + .5) * 255; d[o + 1] = (ny / l * .5 + .5) * 255;
    }
  };
  for (let k = 0; k < 4; k++) {   // Rauchballen: weiche Kugeln, ineinander verschmolzen, nur grobes Rauschen
    const s = k * 17.3 + 3, kugeln = [[0, 0, .5]]; for (let i = 0; i < 7; i++) { const w = i / 7 * 6.283 + zufall() * .7, q = .26 + zufall() * .2; kugeln.push([Math.cos(w) * q, Math.sin(w) * q, .26 + zufall() * .16]); }
    male(k, (x, y, r) => {
      const n = wolke(x * 1.3 + s, y * 1.3 + s, 2), f = wolke(x * 2.7 - s, y * 2.7 + s, 2), X = x + (n - .5) * .22, Y = y + (f - .5) * .22; let D = 0, h = 0;
      for (const [a, b, q] of kugeln) { const e = ((X - a) ** 2 + (Y - b) ** 2) / (q * q); D += Math.exp(-e * 1.5); h += Math.exp(Math.sqrt(Math.max(0, 1 - e * .72)) * q * 7); }
      return [(1 - Math.exp(-D * 1.05)) * weich(.99, .3, r) * (.78 + f * .4), .3 + f * .4, Math.log(h) / 7 * 1.25 + n * .1];
    }, .8);
  }
  male(K.schein, (x, y, r) => { const q = Math.max(0, 1 - r); return [q * q * (.35 + .65 * q), q ** 4]; });
  male(K.strich, (x, y) => { const a = Math.max(0, 1 - Math.abs(y)) ** 3, l = weich(-1, .5, x) * weich(1, .86, x); return [a * l, a ** 4 * l]; });
  const blitz = zacken => (x, y, r) => { const w = Math.atan2(y, x); let s = 0; for (const [wo, dick, lang] of zacken) { let a = Math.abs(((w - wo + Math.PI * 3) % (Math.PI * 2)) - Math.PI); s = Math.max(s, weich(dick * (1.15 - r / lang), 0, a) * weich(lang, 0, r)); } const n = wolke(x * 5 + 2, y * 5 + 5, 3), kern = Math.max(0, 1 - r * 2.1) ** 1.5; return [Math.min(1, s * (.65 + n * .7) + kern), kern * 1.3 + s * s * .35]; };
  male(K.blitz, blitz([[.2, .5, .95], [1.35, .42, .7], [2.3, .5, .85], [3.35, .4, .98], [4.3, .5, .75], [5.35, .42, .8]]));
  male(K.blitz2, blitz([[0, .42, .8], [1.1, .5, .97], [2.0, .3, .6], [2.9, .5, .8], [4.05, .45, .95], [5.0, .35, .65], [5.7, .3, .75]]));
  male(K.ring, (x, y, r) => { const n = wolke(x * 4 + 1, y * 4 + 7, 4), a = weich(.5, .86, r) * weich(.97, .88, r); return [a * (.45 + n * .8), weich(.8, .9, r) * weich(.97, .9, r)]; });
  const tropfen = []; for (let i = 0; i < 26; i++) { const w = zufall() * 6.28, q = Math.sqrt(zufall()) * .8; tropfen.push([Math.cos(w) * q, Math.sin(w) * q, .03 + zufall() * .09]); }
  male(K.tropfen, (x, y) => { let a = 0; for (const t of tropfen) a = Math.max(a, weich(t[2], t[2] * .45, Math.hypot(x - t[0], y - t[1]))); return [a, a * .7, a * .15]; });
  male(K.staub, (x, y, r) => { const n = wolke(x * 1.8 + 31, y * 1.8 + 4, 3), f = wolke(x * 4 + 3, y * 4 + 8, 2); return [weich(.25, .85, n * 1.35 + (1 - r) * .75 - .35) * weich(1, .55, r) * (.6 + f * .5), n, n * .9 + (1 - r) * .4]; });
  const ecken = (n, s) => { const e = []; for (let i = 0; i < n; i++) { const w = i / n * 6.283 + s; e.push([Math.cos(w), Math.sin(w), .42 + P[(i * 37 + s * 91 | 0) & 4095] * .4]); } return e; };
  const brocken = e => (x, y, r) => { let a = 9; for (const q of e) a = Math.min(a, q[2] - (x * q[0] + y * q[1])); const n = wolke(x * 6, y * 6, 3); return [weich(0, .05, a), .35 + n * .6, Math.min(a, .22) * 1.1 + n * .12]; };
  male(K.splitter, brocken(ecken(5, 1.3))); male(K.lack, brocken(ecken(4, .4)));
  male(K.lochMetall, (x, y, r) => { const n = wolke(x * 5 + 11, y * 5, 4), q = r + (n - .5) * .22, loch = weich(.27, .19, q), rand = weich(.2, .28, q) * weich(.46, .32, q), ab = weich(.66, .4, q + (wolke(x * 11, y * 11 + 4, 3) - .5) * .5); return [Math.max(loch, rand * .95, ab * .5), loch > .5 ? 0 : .12 + rand * .85, -loch * .3 + rand * .12]; });
  male(K.lochBeton, (x, y, r) => { const n = wolke(x * 4 + 5, y * 4 + 21, 4), w = Math.atan2(y, x), riss = Math.max(0, 1 - Math.abs(Math.sin(w * 2.5 + n * 5)) * 9) * weich(.98, .3, r), q = r + (n - .5) * .5, loch = weich(.24, .1, q), krater = weich(.62, .42, q); return [Math.max(loch, krater * .8, riss * .75), loch > .4 ? .02 : krater > .3 ? .35 + n * .7 : .08, -krater * .25 + n * .08]; });
  male(K.russ, (x, y, r) => { const n = wolke(x * 3 + 41, y * 3 + 2, 5), w = Math.atan2(y, x), str = wolke(Math.cos(w) * 5 + 9, Math.sin(w) * 5 + 9, 2); return [weich(1, .15, r + (n - .5) * .6 + (str - .5) * .5) * (.75 + n * .3), n * .14, 0]; });
  male(K.flamme, (x, y) => { const t = (x + 1) / 2, n = wolke(x * 3 + 3, y * 5 + 1, 4), breit = Math.sin(Math.min(1, t * 1.6 + .12) * 1.57) * (1 - t) ** .55 * .95 + .05, a = weich(1, .1, Math.abs(y + (n - .5) * .5 * t) / breit) * weich(1, .7, t + (n - .5) * .5); return [a * (1 - t * .45), a * a * (1 - t)]; });
  male(K.gischt, (x, y, r) => { const n = wolke(x * 3 + 13, y * 3 + 19, 5), f = wolke(x * 14 + 1, y * 14, 2); return [weich(.45, .8, n + (1 - r) * .45 - .08) * weich(1, .5, r) * (.45 + f * .9), f, n]; });
  male(K.reif, (x, y, r) => { const a = weich(.74, .84, r) * weich(.95, .87, r); return [a, a * a]; });
  male(K.stern, (x, y, r) => { const a = Math.max(0, 1 - Math.abs(x) * 9) * Math.max(0, 1 - Math.abs(y)) ** 2, b = Math.max(0, 1 - Math.abs(y) * 9) * Math.max(0, 1 - Math.abs(x)) ** 2; return [Math.min(1, a + b + Math.max(0, 1 - r * 3.4)), Math.max(0, 1 - r * 4)]; });
  /* Glas: Loch, davon ausgehend gezackte Sprünge und zwei unvollständige Ringe */
  const risse = Array.from({ length: 11 }, (_, i) => [i / 11 * 6.283 + zufall() * .4, .45 + zufall() * .5, zufall() * 9]);
  male(K.sprung, (x, y, r) => {
    const w = Math.atan2(y, x), n = wolke(x * 9 + 3, y * 9 + 12, 2) - .5; let a = 0;
    for (const [wo, lang, k] of risse) { const ab = Math.abs(Math.sin(w - wo + (rausch(r * 9 + k, k) - .5) * .5 * r)) * r + (Math.cos(w - wo) < 0 ? 1 : 0); a = Math.max(a, weich(.034 * (1.1 - r / lang), 0, ab) * weich(lang, lang * .75, r)); }
    for (const [q, k] of [[.3, 2], [.55, 5]]) a = Math.max(a, weich(.022, 0, Math.abs(r + n * .16 - q)) * weich(.42, .6, rausch(Math.cos(w) * 2 + k, Math.sin(w) * 2 + k)) * .8);
    const matt = weich(.34, .1, r + n * .2), loch = weich(.1, .06, r + n * .05); return [Math.max(a * .9, matt * .55, loch), loch > .5 ? .03 : .55 + a * .45, a * .1 - matt * .1];
  });
  male(K.delle, (x, y, r) => { const q = r + (wolke(x * 3 + 7, y * 3 + 2, 3) - .5) * .4, tief = weich(.5, .1, q), wall = weich(.36, .52, q) * weich(.86, .6, q); return [Math.max(tief, wall * .7), .34 + wall * .5 - tief * .12, wall * .24 - tief * .4]; });
  male(K.blatt, (x, y) => { const breit = .4 * Math.sin(Math.min(1, (x + .92) / 1.84) * 3.1416) ** .7 * (.9 + .2 * wolke(x * 5, y * 5 + 6, 2)), ader = Math.max(weich(.035, 0, Math.abs(y)), weich(.1, 0, Math.abs(((x * 4.5 - Math.abs(y) * 3 + 20) % 1) - .5)) * .5), riss = weich(.1, .16, Math.hypot(x - .5, y - .34)); return [Math.abs(x) > .92 ? 0 : weich(breit, breit * .88, Math.abs(y)) * riss, .5 + ader * .3 + rausch(x * 6, y * 6) * .15, ader * .05 + Math.abs(y) * .25]; });
  male(K.scherbe, (x, y) => { const a = Math.min(.55 + x * .35 - y * .9, .6 + y, .75 - x * 1.1 - y * .2), rand = weich(.14, .02, a); return [weich(0, .03, a) * (.45 + rand * .55), .45 + rand * .55, a * .2]; });
  const t = new THREE.DataTexture(d, B, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return (_tafel = t);
}

/* ---------- Vorrat: n Teilchen in einem Zeichenaufruf ---------- */
/* Licht für alles, was nicht selbst leuchtet. uGlut gleicht die Belichtung der Welt aus, damit Feuer überall gleich hell ist; uDeck: im Hellen verdeckt Feuer seinen Grund ein wenig, sonst ginge es vor Schnee unter. */
const HELL = [1, .569, .3], BELICHTUNG = 1.42;
export const licht = { uZeit: { value: 0 }, uSonne: { value: new THREE.Vector3(-.6, .35, -.7).normalize() }, uSonnenlicht: { value: new THREE.Color(1.3, .74, .39) }, uHimmel: { value: new THREE.Color(.27, .27, .33) }, uPx: { value: .003 }, uGlut: { value: 1 }, uDeck: { value: 0 } };
const VS = /* glsl */`
  attribute vec4 aOrt, aTempo, aForm, aArt, aFarbe, aWeise;
  uniform float uZeit, uPx; uniform vec3 uSonne; uniform vec4 uHaut;
  varying vec2 vUv; varying vec4 vFarbe, vD; varying vec3 vSonne; varying vec2 vHoehe;
  void main() {
    float t = uZeit - aOrt.w, L = aTempo.w, u = t / max(L, .001);
    if (L <= 0. || t < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float weise = aWeise.x, k = max(aArt.z, .05), e = (1. - exp(-k * t)) / k; vec3 p = aOrt.xyz, v = aTempo.xyz;
    vec3 re = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), ob = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y), hin = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
    vec2 c = position.xy; float blass = 1., dreh = aForm.z + aForm.w * t, cs = cos(dreh), sn = sin(dreh), g = mix(aForm.x, aForm.y, 1. - (1. - u) * (1. - u));
    vec3 w, sx = re, sy = ob;
    if (weise < 2.) {
      p += v * e; p.y -= aArt.y * (t - e) / k; v = v * exp(-k * t); v.y -= aArt.y * e;
      float unter = aArt.w - p.y; if (unter > 0. && aArt.y > .5) { p.y = aArt.w + .3 * unter * exp(-unter * 2.5) + .01; v.y = abs(v.y) * .3; }
      float ab = max(dot(hin, cameraPosition - p), .02);
      if (weise > .1 && weise < .5) { c.x *= cos(t * aForm.w * 1.3 + aOrt.x * 40.); p += re * sin(t * 5. + aOrt.z * 40.) * min(t, .6) * .12; }
      if (weise < .5) { sx = re * cs + ob * sn; sy = ob * cs - re * sn; w = p + (sx * c.x + sy * c.y) * g; blass = smoothstep(.1, .9, ab / max(g, .3)); if (uHaut.x > .5) blass = 1.; }
      else { vec3 q = v - hin * dot(v, hin); float lang = length(q); sx = lang > .001 ? q / lang : re; sy = cross(hin, sx); float b = max(aForm.x, uPx * ab); blass = aForm.x / b; w = p + sx * c.x * (b + lang * aForm.y) + sy * c.y * b; }
    } else if (weise < 2.5) {
      vec3 n = normalize(v), a = abs(n.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.); a = normalize(cross(a, n)); vec3 b = cross(n, a);
      sx = a * cs + b * sn; sy = b * cs - a * sn; w = p + n * .008 + (sx * c.x + sy * c.y) * g; w += (cameraPosition - w) * .003;
    } else {
      float lang = length(v), kopf = min(t * aForm.y, lang), fuss = clamp(t * aForm.y - aForm.z, 0., lang); vec3 r = v / max(lang, .001), m = p + r * mix(fuss, kopf, c.x * .5 + .5), zu = cameraPosition - m;
      float ab = max(length(zu), .02), b = max(aForm.x, uPx * ab * .8); blass = max(aForm.x / b, .35); sx = r; sy = normalize(cross(zu, r)); w = m + sy * c.y * b;
    }
    float i = aArt.x, gross = step(i, 3.5); vec2 o = gross > .5 ? vec2(mod(i, 2.), floor(i / 2.)) * vec2(.25, .5) : vec2(.5 + mod(i - 4., 4.) * .125, floor((i - 4.) / 4.) * .25); if (i > 19.5) o = vec2((i - 20.) * .125, 1.);
    vUv = (o + (position.xy * .485 + .5) * (gross > .5 ? vec2(.25, .5) : vec2(.125, .25))) * vec2(1., .8);   // Tafel 1024×640
    vFarbe = vec4(aFarbe.rgb, aFarbe.a * blass); vD = vec4(aWeise.yzw, u); vHoehe = vec2(w.y - aArt.w, max(g * .3, .02) * step(weise, .5));
    vSonne = vec3(dot(uSonne, sx), dot(uSonne, sy), dot(uSonne, weise > 1.5 && weise < 2.5 ? normalize(v) : hin));
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }`;
const FS = /* glsl */`
  uniform sampler2D uTafel; uniform vec3 uSonnenlicht, uHimmel; uniform float uGlut, uDeck;
  varying vec2 vUv; varying vec4 vFarbe, vD; varying vec3 vSonne; varying vec2 vHoehe;
  void main() {
    vec4 d = texture2D(uTafel, vUv); float add = vD.x, glut = vD.y, belichtet = vD.z, u = vD.w, a = d.a; vec3 f = vFarbe.rgb;
    if (belichtet > .5) {
      bool rauch = belichtet < 1.5; float duenn = 1. - d.a, zehr = u * .3; a = rauch ? smoothstep(zehr, zehr + .75 + u * .25, a) * smoothstep(0., .07, u) * pow(1. - u, 1.25) : a * smoothstep(1., .82, u);
      vec3 n = vec3(d.rg * 2. - 1., 0.); n.z = sqrt(max(0., 1. - dot(n, n))); float l = dot(n, vSonne), gegen = max(-vSonne.z, 0.);
      f *= (rauch ? .7 + d.b * .6 : d.b * 1.5) * (uHimmel * .8 + uSonnenlicht * (rauch ? max(0., l * .72 + .2) + gegen * gegen * mix(duenn * 1.3 + .08, .4, min(f.g * 1.3, 1.)) : max(0., l * .62 + .38)));
      float heiss = 1. - u * (rauch ? 2.1 : 24.), h = glut * (heiss + (d.b - .5) * 2.4 * clamp(heiss * .6 + .5, 0., 1.)) + (d.a - .75) * .7 * step(.01, glut);
      if (h > 0.) f = f * exp(-h * 3.) + (vec3(3., .66, .07) * h * h * (.4 + h) + vec3(.7, .55, .2) * pow(h, 4.)) * uGlut;
    } else { a *= add > .5 ? (1. - u) : (1. - u * u); f = mix(f, vec3(max(f.r, max(f.g, f.b))) * vec3(1.15, 1., .85), d.b * .3) * mix(uHimmel * .8 + uSonnenlicht * .5, vec3(uGlut), smoothstep(.35, .95, add)); }
    if (vHoehe.y > 0.) a *= smoothstep(0., vHoehe.y, vHoehe.x);
    a *= vFarbe.a; if (a < .003) discard;
    gl_FragColor = vec4(f, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - add * (1. - uDeck)));
  }`;
let _ecken = null;
export class Vorrat {
  constructor(n, hand = false) {
    this.n = n; this.i = 0; this.von = n; this.bis = -1; this.d = new Float32Array(n * 24); this.b = new THREE.InstancedInterleavedBuffer(this.d, 24); this.b.setUsage(THREE.DynamicDrawUsage);
    _ecken ||= [new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3), new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1)];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', _ecken[0]); g.setIndex(_ecken[1]); g.instanceCount = n;
    ['aOrt', 'aTempo', 'aForm', 'aArt', 'aFarbe', 'aWeise'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.b, 4, i * 4)));
    this.netz = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...licht, uTafel: { value: tafel() }, uHaut: { value: new THREE.Vector4(hand ? 1 : 0) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }));
    this.netz.frustumCulled = false; this.netz.visible = false; this.ende = 0; this.netz.onBeforeRender = z => { licht.uGlut.value = BELICHTUNG / z.toneMappingExposure; };
  }
  /* Reihenfolge: Ort, Tempo, Leben | Größe von/bis, Drehung, Drehtempo | Kachel, Schwere, Bremse, Boden | r,g,b,Deckung | Weise (0 zugewandt, .3 zugewandt und trudelnd, 1 gestreckt, 2 flach, 3 Spur), leuchtend, Glut, belichtet; spaeter = Verzögerung */
  neu(x, y, z, vx, vy, vz, leben, g0, g1, dreh, drehT, kachel, schwer, bremse, boden, r, g, b, a, weise, add, glut, bel, spaeter = 0) {
    const o = this.i * 24, d = this.d, t = licht.uZeit.value + spaeter; if (this.i < this.von) this.von = this.i; if (this.i > this.bis) this.bis = this.i; this.i = (this.i + 1) % this.n;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = leben; d[o + 8] = g0; d[o + 9] = g1; d[o + 10] = dreh; d[o + 11] = drehT; d[o + 12] = kachel; d[o + 13] = schwer; d[o + 14] = bremse; d[o + 15] = boden;
    d[o + 16] = r; d[o + 17] = g; d[o + 18] = b; d[o + 19] = a; d[o + 20] = weise; d[o + 21] = add; d[o + 22] = glut; d[o + 23] = bel; if (t + leben > this.ende) this.ende = t + leben;
  }
  bild() { this.netz.visible = this.ende > licht.uZeit.value; if (this.bis >= 0) { this.b.addUpdateRange(this.von * 24, (this.bis - this.von + 1) * 24); this.b.needsUpdate = true; this.von = this.n; this.bis = -1; } }
  leere() { this.d.fill(0); this.von = 0; this.bis = this.n - 1; this.ende = 0; }
}

const Z = (a = 1, b) => (b === undefined ? (Math.random() * 2 - 1) * a : a + Math.random() * (b - a)), RUND = Math.PI * 2, TIEF = -1e3;
const _c = new THREE.Color(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _r = [0, 0, 0];
const NULL = new THREE.Matrix4().makeScale(0, 0, 0);
/* zufällige Richtung im Kegel um die Normale (weite 0…1) → _r */
function streu(n, weite) { let x = Z(), y = Z(), z = Z(); const l = Math.hypot(x, y, z) || 1; x = n.x + x / l * weite; y = n.y + y / l * weite; z = n.z + z / l * weite; const m = Math.hypot(x, y, z) || 1; _r[0] = x / m; _r[1] = y / m; _r[2] = z / m; return _r; }
const OBEN = { x: 0, y: 1, z: 0 }, i4 = () => Math.random() * 4 | 0;

function blechForm() {   // geknicktes Blechstück
  const g = new THREE.BufferGeometry(), v = [-.5, 0, -.35, .1, .06, -.5, .5, -.05, -.1, .35, .02, .45, -.3, .1, .4, .02, .12, 0], i = [0, 5, 1, 1, 5, 2, 2, 5, 3, 3, 5, 4, 4, 5, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(i); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
/* Granate: dunkler Körper mit Rillen, orangem Band und Bügel, ein Netz mit Farben je Punkt */
export function granateForm() {
  const teile = [], teil = (g, farbe, x = 0, y = 0, z = 0) => { g = g.toNonIndexed(); g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3); _c.set(farbe); for (let i = 0; i < n; i++) _c.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); teile.push(g); };
  const profil = [[0, -.058], [.026, -.056], [.041, -.044], [.047, -.026], [.044, -.022], [.048, -.016], [.048, -.008]], oben = [[.048, .012], [.047, .02], [.043, .024], [.046, .028], [.038, .046], [.022, .055], [0, .056]], v2 = l => l.map(([a, b]) => new THREE.Vector2(a, b));
  teil(new THREE.LatheGeometry(v2(profil), 14), '#23282b'); teil(new THREE.LatheGeometry(v2(oben), 14), '#23282b'); teil(new THREE.LatheGeometry(v2([[.048, -.008], [.0505, -.006], [.0505, .01], [.048, .012]]), 14), '#ff6a12');
  teil(new THREE.CylinderGeometry(.015, .018, .022, 10), '#8b9196', 0, .064, 0); teil(new THREE.BoxGeometry(.012, .06, .006), '#8b9196', .046, .045, 0); teil(new THREE.BoxGeometry(.05, .006, .012), '#8b9196', .022, .077, 0);
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const n = teile.reduce((a, t) => a + t.attributes[k].array.length, 0), f = new Float32Array(n); let o = 0; for (const t of teile) { f.set(t.attributes[k].array, o); o += t.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(f, 3)); } return g;
}

const N_BLECH = 32, N_GRAN = 8;
const STAUB = { beton: [.46, .41, .35], erde: [.27, .19, .125], schnee: [.88, .92, .98] }; STAUB.blatt = STAUB.erde;
export class Effekte {
  constructor(szene, kamera) {
    this.szene = szene; this.kamera = kamera; this.menge = 1; this.boden = null; this.stimmung();   // menge: weniger Rauch auf schwachen Geräten; boden(x,z,y) → Standfläche darunter, für Ruß und liegende Teile
    this.v = new Vorrat(1000); this.v.netz.renderOrder = 20; this.ab = new Vorrat(64); this.ab.netz.renderOrder = 10; szene.add(this.ab.netz, this.v.netz);
    this.blech = new THREE.InstancedMesh(blechForm(), new THREE.MeshStandardMaterial({ metalness: .7, roughness: .38, side: THREE.DoubleSide }), N_BLECH); this.blech.frustumCulled = false; this.blech.visible = false; this.blechI = 0;
    this.stueck = Array.from({ length: N_BLECH }, (_, i) => { this.blech.setMatrixAt(i, NULL); this.blech.setColorAt(i, _c.set('#fff')); return { t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, b: 0, c: 0, wa: 0, wb: 0, wc: 0, g: 1, f: 1, boden: 0 }; });
    this.gran = new THREE.InstancedMesh(granateForm(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .5, roughness: .45 }), N_GRAN); this.gran.frustumCulled = false; this.gran.visible = false;
    this.wurf = Array.from({ length: N_GRAN }, (_, i) => { this.gran.setMatrixAt(i, NULL); return { nr: null, x: 0, y: 0, z: 0, w: 0, takt: 0, alter: 0 }; }); szene.add(this.blech, this.gran);
  }
  /* Nach jedem Weltwechsel. hell: Farbe und Stärke des Lichts, das auf Rauch, Staub und Splitter fällt (Hafen 1/.569/.3, trüber Tag um 1/1/1, Nacht um .1); boden: Stoff des Bodens, färbt Staub beim Landen und beim Knall */
  stimmung({ hell = HELL, boden = 'beton' } = {}) {
    const [r, g, b] = hell, l = r * .2126 + g * .7152 + b * .0722; licht.uSonnenlicht.value.setRGB(r, g, b).multiplyScalar(1.3); licht.uHimmel.value.setRGB(.42, .42, .515).multiplyScalar(l);
    licht.uDeck.value = klemme((l - .65) * 1.6, 0, .5); this.glanz = klemme(Math.sqrt(l / .64), .25, 1.2); this.staub = STAUB[boden] || STAUB.beton; this._sonne = null;
  }
  _unten(x, y, z) { if (!this.boden) return y - .05; const b = this.boden(x, z, y + .2); return Number.isFinite(b) ? b : y - .05; }
  _funken(p, n, zahl, tempo, weite, leben, r = 1.25, g = .34, b = .04, boden = TIEF, dick = .008) { for (let i = 0; i < zahl; i++) { streu(n, weite); const v = tempo * Z(.25, 1), l = leben * Z(.4, 1); this.v.neu(p.x, p.y, p.z, _r[0] * v, _r[1] * v, _r[2] * v, l, dick * Z(.7, 1.3), .011, 0, 0, K.strich, 11, 1.2, boden, r, g * Z(.7, 1.15), b * Z(.5, 1.3), 1, 1, 1, 0, 0); } }
  /* Leuchtspur: heller Strich, der vom Lauf zum Ziel jagt, dazu ein Hauch Rauch */
  spur(von, nach, farbe = '#ffd9a0') {
    const x = nach.x - von.x, y = nach.y - von.y, z = nach.z - von.z, l = Math.hypot(x, y, z); if (l < .6) return; _c.set(farbe); const lang = Math.min(l * .7, 5.5), tempo = 230;
    this.v.neu(von.x, von.y, von.z, x, y, z, (l + lang) / tempo, .011, tempo, lang, 0, K.strich, 0, 0, TIEF, _c.r * 2 + .3, _c.g * 2 + .2, _c.b * 2 + .12, 1, 3, 1, 0, 0);
  }
  /* Mündungsfeuer fremder Figuren */
  muendung(p, dir) {
    const g = Z(.2, .3); this.v.neu(p.x, p.y, p.z, 0, 0, 0, .06, g, g * 1.25, Z(3.14), 0, Math.random() < .5 ? K.blitz : K.blitz2, 0, 0, TIEF, 1.3, .42, .06, 1, 0, 1, 0, 0);
    this.v.neu(p.x, p.y, p.z, 0, 0, 0, .09, .7, .9, 0, 0, K.schein, 0, 0, TIEF, .5, .15, .02, .7, 0, 1, 0, 0);
    if (dir) { this.v.neu(p.x, p.y, p.z, dir.x * .6, dir.y * .6, dir.z * .6, .05, .1, 1e4, 1, 0, K.flamme, 0, 0, TIEF, 1.3, .4, .05, 1, 3, 1, 0, 0); this._funken(p, dir, 2, 9, .35, .25); }
    this.v.neu(p.x, p.y, p.z, dir ? dir.x * .8 : 0, .25, dir ? dir.z * .8 : 0, Z(.5, .8), .07, .32, Z(3.14), Z(.8), i4(), -.3, 2.5, TIEF, .3, .28, .26, .26, 0, 0, 0, 1);
  }
  einschlag(p, n, stoff = 'beton') {
    const v = this.v; n = n || OBEN;
    if (stoff === 'wasser') {
      for (let i = 0; i < 9; i++) { streu(OBEN, .5); const t = Z(2, 5.2); v.neu(p.x + Z(.05), p.y, p.z + Z(.05), _r[0] * t, _r[1] * t, _r[2] * t, Z(.35, .75), Z(.012, .026), .03, 0, 0, K.schein, 12, .4, p.y, 1.2, 1.2, 1.2, .75, 1, .25, 0, 0); }
      for (let i = 0; i < 3; i++) v.neu(p.x + Z(.06), p.y + .1 + i * .16, p.z + Z(.06), 0, 2.4 - i * .3, 0, Z(.4, .6), .1, .34 - i * .05, Z(3.14), Z(.6), K.gischt, 9, 1, p.y - .3, 1, .98, .95, .75, 0, 0, 0, 1);
      v.neu(p.x, p.y + .02, p.z, 0, 1, 0, .8, .08, .95, Z(3.14), 0, K.reif, 0, 0, TIEF, 1, 1, 1, .4, 2, .3, 0, 0); v.neu(p.x, p.y + .02, p.z, 0, 1, 0, 1.1, .02, .6, 0, 0, K.reif, 0, 0, TIEF, 1, 1, 1, .3, 2, .3, 0, 0, .15); return;
    }
    const x = p.x + n.x * .02, y = p.y + n.y * .02, z = p.z + n.z * .02, o = _p.set(x, y, z);
    if (stoff === 'metall') {
      this._funken(o, n, 8, 7, .85, .42); v.neu(x, y, z, 0, 0, 0, .07, .11, .16, Z(3.14), 0, K.blitz2, 0, 0, TIEF, 1.3, .5, .1, 1, 0, 1, 0, 0); v.neu(x, y, z, 0, 0, 0, .14, .3, .38, 0, 0, K.schein, 0, 0, TIEF, .45, .14, .02, .7, 0, 1, 0, 0);
      v.neu(x, y, z, n.x * .5, n.y * .5 + .2, n.z * .5, Z(.5, .8), .04, .24, Z(3.14), Z(), i4(), -.4, 2.5, TIEF, .26, .25, .24, .28, 0, 0, 0, 1);
      this.ab.neu(p.x, p.y, p.z, n.x, n.y, n.z, 24, Z(.045, .065), .06, Z(3.14), 0, K.lochMetall, 0, 0, TIEF, .2, .2, .2, .95, 2, 0, 1.1, 2); return;
    }
    if (stoff === 'glas') {
      for (let i = 0; i < 11; i++) { streu(n, .75); const t = Z(1, 4.2), h = Z(.75, 1.15); v.neu(x, y, z, _r[0] * t, _r[1] * t + .7, _r[2] * t, Z(.45, .9), Z(.014, .042), .012, Z(3.14), Z(13), K.scherbe, 11, .4, TIEF, .72 * h, .86 * h, .84 * h, .85, .3, 0, 0, 2); }
      for (let i = 0; i < 5; i++) { streu(n, .6); const q = Z(.05, .45), h = 1.1 * this.glanz; v.neu(x + _r[0] * q, y + _r[1] * q - q * .3, z + _r[2] * q, 0, -.8, 0, Z(.06, .12), Z(.03, .06), .02, Z(.5), 0, K.stern, 0, 0, TIEF, h, h, h * 1.05, 1, 0, 1, 0, 0, Z(.02, .4)); }
      v.neu(x, y, z, n.x * .4, n.y * .4, n.z * .4, .45, .05, .2, Z(3.14), Z(), i4(), .4, 3, TIEF, .7, .74, .74, .2, 0, 0, 0, 1); this.ab.neu(p.x, p.y, p.z, n.x, n.y, n.z, 24, Z(.11, .17), .17, Z(3.14), 0, K.sprung, 0, 0, TIEF, .62, .7, .7, .9, 2, 0, 0, 2); return;
    }
    if (stoff === 'schnee') {
      for (let i = 0; i < 5; i++) { streu(n, .5); const t = Z(.5, 2.2); v.neu(x, y, z, _r[0] * t, _r[1] * t + .3, _r[2] * t, Z(.55, 1.05), Z(.05, .1), Z(.3, .55), Z(3.14), Z(.6), i4(), .35, 3.4, TIEF, .88, .92, .98, .6, 0, 0, 0, 1); }
      for (let i = 0; i < 8; i++) { streu(n, .6); const t = Z(1.4, 3.8); v.neu(x, y, z, _r[0] * t, _r[1] * t + .9, _r[2] * t, Z(.4, .8), Z(.01, .026), .006, Z(3.14), Z(6), K.splitter, 10, .6, TIEF, 1.5, 1.52, 1.55, 1, 0, 0, 0, 2); }
      this.ab.neu(p.x, p.y, p.z, n.x, n.y, n.z, 24, Z(.08, .11), .1, Z(3.14), 0, K.delle, 0, 0, TIEF, .42, .5, .66, .85, 2, 0, 0, 2); return;
    }
    if (stoff === 'erde') {
      for (let i = 0; i < 10; i++) { streu(n, .55); const t = Z(1.4, 4.4), h = Z(.6, 1.1); v.neu(x, y, z, _r[0] * t, _r[1] * t + 1, _r[2] * t, Z(.45, .9), Z(.012, .036), .014, Z(3.14), Z(11), K.splitter, 12, .3, TIEF, .19 * h, .125 * h, .08 * h, 1, .3, 0, 0, 2); }
      for (let i = 0; i < 2; i++) { streu(n, .4); const t = Z(.5, 1.4); v.neu(x, y, z, _r[0] * t, _r[1] * t + .2, _r[2] * t, Z(.45, .8), .06, Z(.22, .34), Z(3.14), Z(.8), i ? i4() : K.staub, .1, 3.6, TIEF, .25, .175, .115, .34, 0, 0, 0, 1); }
      this.ab.neu(p.x, p.y, p.z, n.x, n.y, n.z, 24, Z(.07, .1), .09, Z(3.14), 0, K.delle, 0, 0, TIEF, .12, .08, .055, .9, 2, 0, 0, 2); return;
    }
    if (stoff === 'blatt') {
      for (let i = 0; i < 6; i++) { streu(n, .8); const t = Z(.9, 2.8), h = Z(.6, 1.15); v.neu(x, y, z, _r[0] * t, _r[1] * t + .9, _r[2] * t, Z(.9, 1.7), Z(.028, .062), .035, Z(3.14), Z(2, 5) * (i & 1 ? 1 : -1), K.blatt, 3.4, 3, TIEF, .2 * h, .36 * h, .085 * h, 1, .3, 0, 0, 2); }
      return;
    }
    const holz = stoff === 'holz', r = holz ? .3 : .36, g = holz ? .22 : .325, b = holz ? .145 : .285;
    for (let i = 0; i < 4; i++) { streu(n, .55); const t = Z(.6, 2.3); v.neu(x, y, z, _r[0] * t, _r[1] * t + .2, _r[2] * t, Z(.55, 1.15), Z(.05, .09), Z(.26, .46), Z(3.14), Z(.9), i ? i4() : K.staub, -.1, 3.6, TIEF, r, g, b, .5, 0, 0, 0, 1); }
    for (let i = 0; i < 5; i++) { streu(n, .7); const t = Z(1.8, 4.6); v.neu(x, y, z, _r[0] * t, _r[1] * t + .8, _r[2] * t, Z(.4, .8), Z(.012, .03), .012, Z(3.14), Z(14), K.splitter, 12, .3, TIEF, r * .5, g * .5, b * .5, 1, 0, 0, 0, 2); }
    if (!holz && Math.random() < .5) this._funken(o, n, 2, 6, .8, .25);
    this.ab.neu(p.x, p.y, p.z, n.x, n.y, n.z, 24, Z(.06, .085), .08, Z(3.14), 0, holz ? K.lochMetall : K.lochBeton, 0, 0, TIEF, r * .38, g * .38, b * .38, .95, 2, 0, 0, 2);
  }
  /* Treffer an einem Roboter */
  treffer(p, farbe = '#ff7a1a') {
    _s.subVectors(this.kamera.position, p).normalize(); const n = _s, v = this.v, x = p.x, y = p.y, z = p.z; this._funken(p, n, 11, 8, 1.1, .4, 1.5, .5, .09);
    v.neu(x, y, z, 0, 0, 0, .07, .16, .24, Z(3.14), 0, K.blitz, 0, 0, TIEF, 1.4, .55, .12, 1, 0, 1, 0, 0); v.neu(x, y, z, 0, 0, 0, .13, .42, .5, 0, 0, K.schein, 0, 0, TIEF, .5, .15, .02, .7, 0, 1, 0, 0);
    for (let i = 0; i < 2; i++) v.neu(x, y, z, Z(.5), .5, Z(.5), Z(.5, .8), .08, .34, Z(3.14), Z(.8), i4(), -.5, 2, TIEF, .13, .115, .1, .45, 0, 0, 0, 1);
    _c.set(farbe); for (let i = 0; i < 4; i++) { streu(n, 1); const t = Z(1.5, 4); v.neu(x, y, z, _r[0] * t, _r[1] * t + 1, _r[2] * t, Z(.4, .7), Z(.014, .03), .014, Z(3.14), Z(16), K.lack, 11, .4, TIEF, _c.r, _c.g, _c.b, 1, 0, 0, 0, 2); }
  }
  _blech(p, farbe, zahl, tempo) {
    const boden = this._unten(p.x, p.y, p.z);
    for (let i = 0; i < zahl; i++) { const k = this.blechI, s = this.stueck[k]; this.blechI = (k + 1) % N_BLECH; streu(OBEN, 1.1); const t = tempo * Z(.4, 1); s.t = Z(2.4, 3.6); s.x = p.x + Z(.15); s.y = p.y + Z(.2); s.z = p.z + Z(.15); s.vx = _r[0] * t; s.vy = _r[1] * t + 1; s.vz = _r[2] * t; s.a = Z(3); s.b = Z(3); s.c = Z(3); s.wa = Z(12); s.wb = Z(12); s.wc = Z(12); s.g = Z(.05, .15); s.f = Z(.35, .95); s.boden = boden + .02; this.blech.setColorAt(k, i % 3 ? _c.set(farbe).multiplyScalar(Z(.45, .95)) : _c.set('#4a4f53')); }
    this.blech.instanceColor.needsUpdate = true; this.blech.visible = true;
  }
  /* Roboter fällt aus */
  zerfall(p, farbe = '#ff7a1a') {
    const v = this.v, x = p.x, y = p.y, z = p.z, boden = this._unten(x, y - .6, z); this._funken(p, OBEN, 26, 9, 1.3, 1, 1.4, .38, .045, boden, .012);
    v.neu(x, y, z, 0, 0, 0, .1, .7, 1, Z(3.14), 0, K.blitz, 0, 0, TIEF, 1.5, .55, .1, 1, 0, 1, 0, 0); v.neu(x, y, z, 0, 0, 0, .28, 1.5, 1.9, 0, 0, K.schein, 0, 0, TIEF, .6, .17, .02, .8, 0, 1, 0, 0);
    for (let i = 0; i < 4; i++) v.neu(x + Z(.15), y + Z(.2), z + Z(.15), Z(1.6), Z(.4, 2), Z(1.6), Z(.35, .6), .22, .62, Z(3.14), Z(1.4), i4(), -.8, 3, boden, .16, .13, .11, .75, 0, 0, .95, 1);
    const n = Math.round(6 * this.menge); for (let i = 0; i < n; i++) v.neu(x + Z(.2), y + Z(.35), z + Z(.2), Z(.7), Z(.3, 1.1), Z(.7), Z(.85, 1.3), Z(.18, .3), Z(.7, 1.1), Z(3.14), Z(.5), i & 3, -.6, 1.5, boden, .15, .125, .105, .5, 0, 0, 0, 1, i * .035);
    for (let i = 0; i < 5; i++) { const t = .12 + i * Z(.09, .16), sx = x + Z(.3), sy = y + Z(.45), sz = z + Z(.3); v.neu(sx, sy, sz, 0, 0, 0, .07, .13, .2, Z(3.14), 0, K.stern, 0, 0, TIEF, .7, 1.7, 2.6, 1, 0, 1, 0, 0, t); }
    this._blech(p, farbe, 9, 5);
  }
  /* Granate: Blitz, Feuerball, der zu Rauch erkaltet, Druckwelle mit Staubkranz, Funken, Ruß */
  knall(p) {
    const v = this.v, x = p.x, y = p.y, z = p.z, m = this.menge, [sr, sg, sb] = this.staub, boden = this._unten(x, y, z), am = y - boden < 1.2; _s.set(x, y + .15, z);
    for (let i = 0, n = Math.round(9 * m); i < n; i++) v.neu(x + Z(.7), y + Z(.3, 1.3), z + Z(.7), Z(1.3), Z(.7, 2), Z(1.3), Z(1.1, 1.7), Z(.6, 1), Z(1.7, 2.6), Z(3.14), Z(.35), i & 3, -.7, 1.2, boden, .18, .152, .13, .5, 0, 0, 0, 1, Z(.12, .35));
    if (am) for (let i = 0, n = Math.round(14 * m); i < n; i++) { const w = i / n * RUND + Z(.2), t = Z(7, 11); v.neu(x + Math.cos(w) * .5, boden + .15, z + Math.sin(w) * .5, Math.cos(w) * t, .5, Math.sin(w) * t, Z(.7, 1.15), .3, Z(1, 1.5), Z(3.14), Z(.7), i & 3, -.1, 3.4, boden, sr * .55, sg * .52, sb * .5, .34, 0, 0, 0, 1); }
    if (am) { v.neu(x, boden + .03, z, 0, 1, 0, .55, 5, 7.5, 0, 0, K.schein, 0, 0, TIEF, .5, .16, .03, .8, 2, 1, 0, 0); v.neu(x, boden + .06, z, 0, 1, 0, .38, .6, 6.6, Z(3.14), 0, K.ring, 0, 0, TIEF, sr * 1.4, sg * 1.4, sb * 1.4, .26, 2, .4, 0, 0); }
    for (let i = 0, n = Math.round(15 * m); i < n; i++) { streu(OBEN, 1.05); const t = Z(2.5, 7.5); v.neu(x + _r[0] * .2, y + .2 + _r[1] * .2, z + _r[2] * .2, _r[0] * t, Math.abs(_r[1]) * t * .9, _r[2] * t, Z(.6, 1.1), Z(.4, .7), Z(1.2, 2), Z(3.14), Z(1.3), i & 3, -1.4, 3.8, boden, .17, .145, .125, .85, 0, 0, Z(1, 1.45), 1); }
    v.neu(x, y + .5, z, 0, 0, 0, .11, 2.6, 3.6, 0, 0, K.schein, 0, 0, boden, 1.4, .62, .18, .9, 0, 1, 0, 0); v.neu(x, y + .6, z, 0, 0, 0, .1, 2.2, 3.1, Z(3.14), 0, K.blitz, 0, 0, boden, 2.6, 1.2, .35, 1, 0, 1, 0, 0); v.neu(x, y + .7, z, 0, 1, 0, .5, 3.2, 4.2, 0, 0, K.schein, 0, 0, boden, .9, .27, .045, .7, 0, 1, 0, 0);
    this._funken(_s, OBEN, Math.round(38 * m), 17, 1.15, 1.25, 1.5, .42, .05, boden, .018); for (let i = 0; i < 12; i++) { streu(OBEN, 1); const t = Z(5, 12); v.neu(x, y + .15, z, _r[0] * t, Math.abs(_r[1]) * t, _r[2] * t, Z(.8, 1.5), Z(.03, .07), .04, Z(3.14), Z(14), K.splitter, 14, .3, boden, .3, .27, .25, 1, 0, 0, i < 5 ? .12 : 0, 2); }
    if (am && this.boden) this.ab.neu(x, boden, z, 0, 1, 0, 30, 1.7, 1.75, Z(3.14), 0, K.russ, 0, 0, TIEF, .3, .28, .26, .85, 2, 0, 0, 2);
  }
  landung(p) { const [r, g, b] = this.staub; for (let i = 0; i < 8; i++) { const w = i / 8 * RUND + Z(.3), t = Z(1.2, 2.2); this.v.neu(p.x + Math.cos(w) * .2, p.y + .05, p.z + Math.sin(w) * .2, Math.cos(w) * t, .25, Math.sin(w) * t, Z(.5, .85), .08, Z(.26, .4), Z(3.14), Z(.8), i & 3, -.1, 3.4, p.y - .02, r, g, b, .26, 0, 0, 0, 1); } }
  /* Lage einer fliegenden Granate, pos = null räumt sie weg */
  granate(nr, pos) {
    let w = this.wurf.find(g => g.nr === nr); if (!pos) { if (w) { w.nr = null; this.gran.setMatrixAt(this.wurf.indexOf(w), NULL); this.gran.instanceMatrix.needsUpdate = true; } return; }
    if (!w) { w = this.wurf.find(g => g.nr === null) || this.wurf[0]; w.nr = nr; w.alter = 0; w.takt = 0; w.w = 0; w.x = pos.x; w.y = pos.y; w.z = pos.z; } const weg = Math.hypot(pos.x - w.x, pos.y - w.y, pos.z - w.z); w.w += Math.min(weg * 6, .6); w.x = pos.x; w.y = pos.y; w.z = pos.z;
  }
  /* Fund aufgenommen: Reif, Schein, steigende Sterne */
  fund(p, art) {
    const v = this.v, leben = art === 'leben' || art === 'verband', r = leben ? .16 : 1.2, g = leben ? 1.1 : .52, b = leben ? .42 : .07, x = p.x, y = p.y, z = p.z;
    v.neu(x, y - .5, z, 0, 1, 0, .5, .2, 1.3, 0, 0, K.reif, 0, 0, TIEF, r, g, b, .9, 2, 1, 0, 0); v.neu(x, y, z, 0, 0, 0, .3, .7, 1, 0, 0, K.schein, 0, 0, TIEF, r * .6, g * .6, b * .6, .8, 0, 1, 0, 0);
    for (let i = 0; i < 12; i++) { const w = Z(3.14), q = Z(.2, .6); v.neu(x + Math.cos(w) * q, y + Z(-.5, .1), z + Math.sin(w) * q, 0, Z(.8, 2), 0, Z(.4, .9), Z(.03, .07), .01, Z(3.14), Z(3), K.stern, 0, 1.4, TIEF, r * 1.5, g * 1.5, b * 1.5, 1, 0, 1, 0, 0, Z(0, .15)); }
  }
  leere() { this.v.leere(); this.ab.leere(); this.stueck.forEach((s, i) => { s.t = 0; this.blech.setMatrixAt(i, NULL); }); this.blech.instanceMatrix.needsUpdate = true; this._sonne = null; for (const w of this.wurf) if (w.nr !== null) this.granate(w.nr, null); }
  bild(dt) {
    licht.uZeit.value += dt;
    if (!this._sonne) { this._sonne = 1; this.szene.traverse(o => { if (o.isDirectionalLight && this._sonne === 1) this._sonne = o; }); } if (this._sonne.isDirectionalLight) licht.uSonne.value.subVectors(this._sonne.position, this._sonne.target.position).normalize();
    licht.uPx.value = 1.1 * Math.tan((this.kamera.fov || 60) * Math.PI / 360) / (globalThis.innerHeight || 400);
    if (this.blech.visible) {
      let da = false; for (let i = 0; i < N_BLECH; i++) {
        const s = this.stueck[i]; if (s.t <= 0) continue; s.t -= dt; da = true; s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.a += s.wa * dt; s.b += s.wb * dt; s.c += s.wc * dt;
        if (s.y < s.boden) { s.y = s.boden; s.vy = Math.abs(s.vy) * .34; s.vx *= .55; s.vz *= .55; s.wa *= .45; s.wb *= .45; s.wc *= .45; if (s.vy < .6) { s.vy = 0; s.wa = s.wb = s.wc = 0; s.a *= .6; s.c *= .6; } }
        const g = s.t <= 0 ? 0 : s.g * Math.min(1, s.t * 2.5); _m.compose(_p.set(s.x, s.y, s.z), _q.setFromEuler(_e.set(s.a, s.b, s.c)), _s.set(g, g, g * s.f)); this.blech.setMatrixAt(i, _m);
      } this.blech.instanceMatrix.needsUpdate = true; this.blech.visible = da;
    }
    let da = false; for (let i = 0; i < N_GRAN; i++) {
      const w = this.wurf[i]; if (w.nr === null) continue; da = true; w.alter += dt; w.takt -= dt; _m.compose(_p.set(w.x, w.y, w.z), _q.setFromEuler(_e.set(w.w, w.w * .4, 0)), _s.set(1.35, 1.35, 1.35)); this.gran.setMatrixAt(i, _m); this.gran.instanceMatrix.needsUpdate = true;
      if (w.takt <= 0) { w.takt = klemme(.34 - w.alter * .13, .07, .34); this.v.neu(w.x, w.y + .08, w.z, 0, 0, 0, .1, .16, .22, 0, 0, K.schein, 0, 0, TIEF, 2.2, .12, .02, 1, 0, 1, 0, 0); this.v.neu(w.x, w.y + .08, w.z, 0, 0, 0, .1, .5, .6, 0, 0, K.schein, 0, 0, TIEF, .7, .03, .005, .7, 0, 1, 0, 0); }
    } this.gran.visible = da; this.v.bild(); this.ab.bild();
  }
}
export { K as KACHEL };
