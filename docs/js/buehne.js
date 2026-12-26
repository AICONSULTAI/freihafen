/* Die Bühne: Zeichner, Welt, Himmel, Wasser, Licht, Kamera, Güte. Feste Welt aus docs/welt/hafen.glb, sonst als Klötze aus der Karte. */
import * as T from 'three';
import { GLTFLoader } from './extern/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './extern/addons/libs/meshopt_decoder.module.js';
import { klemme, mische } from './konfig.js';
import { Welt } from './physik.js';
import { Himmel, baueMoewen, dunstEinbauen, dunstGLSL, rauschTextur, LICHT } from './himmel.js';
import { Wasser } from './wasser.js';
import { festerStoff, gemeinsam, grundKarte } from './weltstoff.js';
import { ersatzWelt, LACK } from './ersatzwelt.js';
import { Funde } from './funde.js';

const ORT = new URL('../welt/', import.meta.url), WEITE = 22, BELICHTUNG = 1.3;
/* pv = höchstes Pixelverhältnis, takt = Schattenkarte alle n Bilder (0 = aus) */
const STUFE = { hoch: { pv: 2, takt: 1, staub: 260, guete: 2 }, mittel: { pv: 1.5, takt: 2, staub: 130, guete: 1.6 }, niedrig: { pv: 1, takt: 0, staub: 0, guete: 1 } };
const v = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), rad = Math.PI / 180;

export class Buehne {
  constructor(leinwand, einst = {}) {
    this.leinwand = leinwand; this.einst = einst; this.szene = new T.Scene(); this.sonne = new T.Vector3(-.4342, .2924, -.8521).normalize();
    const z = this.zeichner = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: 'high-performance', stencil: false });
    z.toneMapping = T.CustomToneMapping; z.toneMappingExposure = BELICHTUNG; z.shadowMap.enabled = true; z.shadowMap.type = T.PCFShadowMap; z.shadowMap.autoUpdate = false; z.info.autoReset = false;
    this.kamera = new T.PerspectiveCamera(50, 2, .06, 2400); this.kamera.rotation.order = 'YXZ'; this.szene.add(this.kamera);
    this.hol = new GLTFLoader(); this.hol.setMeshoptDecoder(MeshoptDecoder);
    this.faktor = this.faktorZiel = 1; this.ruck = 0; this.zeit = 0; this.bildNr = 0; this.aufrufe = 0; this.mess = { n: 0, summe: 0, vor: 0, ab: 0, hochAb: 0, warten: 9000, zaeh: 0, letzter: 0 };
    leinwand.addEventListener('webglcontextlost', () => { this.weg = true; }); leinwand.addEventListener('webglcontextrestored', () => { this.weg = false; this.blende?.neu(); if (this.himmel) this._umgebung(); });
    const r = document.createElement('div'); r.className = 'vignette'; r.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 72% 78% at 50% 47%,rgba(12,8,20,0) 52%,rgba(12,8,20,.13) 78%,rgba(12,8,20,.42) 100%)'; leinwand.after(r);
    this.guete(einst.grafik || 'auto'); this.groesse();
  }

  /* ---- Laden ---- */
  async lade(karte, fortschritt = () => {}) {
    this.sonne.set(...karte.sonne).normalize(); dunstEinbauen(this.sonne); this.karte = karte; const S = this.szene; S.fog = new T.FogExp2(0xc8b8a4, LICHT.dichte);
    const lader = new T.TextureLoader(), holBild = n => lader.loadAsync(new URL(n, ORT).href), teil = { himmel: 0, welt: 0, licht: 0 }, melde = () => fortschritt(Math.min(1, teil.himmel * .1 + teil.welt * .7 + teil.licht * .15));
    const himmelBild = holBild('himmel.webp').then(t => { teil.himmel = 1; melde(); return t; });
    const fertig = (async () => {
      const werte = await (await fetch(new URL('licht.json', ORT))).json();
      const [glb, licht] = await Promise.all([this.hol.loadAsync(new URL('hafen.glb', ORT).href, x => { if (x.total) { teil.welt = x.loaded / x.total; melde(); } }), holBild('licht.webp').then(t => { teil.licht = 1; melde(); return t; })]);
      return { glb, licht, werte };
    })().catch(f => { console.warn('Gebackene Welt fehlt, baue Klötze:', f.message || f); return null; });
    const [foto, welt] = await Promise.all([himmelBild, fertig]);
    this.himmel = new Himmel(foto, this.sonne); this.wasser = new Wasser(foto, this.sonne, -20.4, welt?.werte.wasser); S.add(this.himmel.netz, this.wasser.netz, this.moewen = baueMoewen(this.sonne));
    this.licht = new T.DirectionalLight(); const h = Math.max(...LICHT.sonne); this.licht.color.setRGB(...LICHT.sonne.map(x => x / h)); this.licht.intensity = h; S.add(this.licht, this.licht.target);
    const s = this.licht.shadow, k = s.camera; this.licht.castShadow = true; s.mapSize.set(1024, 1024); k.left = -WEITE; k.right = WEITE; k.near = 1; k.far = 130; s.radius = 2.2; s.bias = -.0012; s.normalBias = .02;
    if (welt) { this.fest = this._gebacken(welt); k.top = 9; k.bottom = -9; } else { this.fest = await ersatzWelt(karte, holBild); this._klotz(); s.mapSize.set(2048, 2048); k.top = 15; k.bottom = -15; s.radius = 1.6; }
    S.add(this.fest); this.fest.updateMatrixWorld(true); this.fest.traverse(o => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
    gemeinsam.uGrund.value = grundKarte(karte, LACK); this._bahnen(); this._staub(); this.blende = new Blende(this.zeichner, this.sonne); S.add(this.blende.gruppe);
    this._stufeSetzen(); this._umgebung(); teil.himmel = teil.welt = teil.licht = 1.1; melde(); await this.zeichner.compileAsync(S, this.kamera); fortschritt(1); this.mess.ab = performance.now() + 3500;
  }
  _gebacken({ glb, licht, werte }) {
    licht.flipY = false; licht.colorSpace = T.SRGBColorSpace; licht.channel = 1; licht.anisotropy = 2;
    const k = LICHT.sonne[0] / (werte.sonne.staerke * werte.sonne.farbe[0]), o = { karte: licht, staerke: werte.skala * k, kalt: .95, offen: 2.2 * k }, max = this.zeichner.capabilities.getMaxAnisotropy(), stoffe = new Set(), g = glb.scene; this.werte = werte;
    g.traverse(n => { if (!n.isMesh) return; const m = n.material, name = m.name || ''; const fern = /_fern$/.test(name), glas = /_glas$/.test(name), glut = /_leuchtet$/.test(name); n.receiveShadow = !fern && !glas; n.castShadow = false; if (fern) n.renderOrder = 30;
      if (stoffe.has(m)) return; stoffe.add(m); const fein = Math.min(max, { hoch: 8, mittel: 4, niedrig: 2 }[this.stufe]); for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = fein; if (m.roughnessMap) m.roughnessMap.anisotropy = 2;
      if (glas) { m.transparent = true; m.depthWrite = false; } if (!fern && !glas && !glut && n.geometry.attributes.uv1) festerStoff(m, o); });
    return g;
  }
  _klotz() { this.fest.traverse(n => { if (!n.isMesh) return; const m = n.material; n.receiveShadow = n.name !== 'fern'; n.castShadow = !['fern', 'glas', 'boden'].includes(n.name); if (m.name.endsWith('_fern')) n.renderOrder = 30; if (!m.name.endsWith('_fern') && !m.name.endsWith('_glas')) festerStoff(m, {}); }); }

  /* Einmal aus der Hofmitte aufgenommen: Würfelkarte für Spiegelungen der festen Welt, daraus PMREM für Figuren und Waffe */
  _umgebung() {
    const z = this.zeichner, S = this.szene, hoch = 256; this.hof ??= new T.WebGLCubeRenderTarget(hoch, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const weg = [this.himmel.netz, this.wasser.netz, this.fest], neben = S.children.filter(c => !weg.includes(c) && !c.isLight && c !== this.licht.target), sicht = neben.map(c => c.visible); neben.forEach(c => { c.visible = false; });
    const pm = new T.PMREMGenerator(z), u = this.himmel.u.uScheibe, w = this.wasser.u.uScheibe, ton = z.toneMapping; u.value = 0; w.value = .15;
    /* erst nur der Himmel, damit die Welt selbst Licht hat, dann der Hof */
    const nurHimmel = new T.Scene(); nurHimmel.add(this.himmel.netz); const erst = pm.fromScene(nurHimmel, 0, .1, 10); S.add(this.himmel.netz); S.environment = erst.texture; z.toneMapping = T.NoToneMapping;
    const kam = new T.CubeCamera(.1, 2000, this.hof); kam.position.set(0, 2.2, -3); kam.updateMatrixWorld(); gemeinsam.uHof.value = schwarz(); z.shadowMap.needsUpdate = this.klotz; kam.update(z, S);
    const alt = this.umgebung; this.umgebung = pm.fromCubemap(this.hof.texture); S.environment = this.umgebung.texture; gemeinsam.uHof.value = this.hof.texture; alt?.dispose(); erst.dispose(); pm.dispose();
    z.toneMapping = ton; u.value = 1; w.value = 1; neben.forEach((c, i) => { c.visible = sicht[i]; }); z.shadowMap.needsUpdate = true; this.schattenAlt = null;
  }

  /* ---- Lichtbahnen der Halle: vier schräge Körper (zwei Oberlichter, zwei Tore), Weg des Blicks durch die Bahn ausgerechnet ---- */
  _bahnen() {
    const s = this.sonne, f = [], ecken = [], form = [], N = [[[0, 1, 0], 5.96], [[0, -1, 0], -.03], [[0, 0, 1], 21.82], [[1, 0, 0], 10.82], [[-1, 0, 0], 10.82]];
    const bahn = (nachWelt, U, V, W, formen) => { const p = (i, j, k) => nachWelt(U[i], V[j], W[k]); let fl = [[p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)], [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)]];
      for (const [n, d] of N) fl = schneide(fl, n, d); const m = fl.flat().reduce((a, b) => a.map((x, i) => x + b[i]), [0, 0, 0]).map(x => x / fl.flat().length);
      for (const g of fl) for (let i = 1; i + 1 < g.length; i++) { let t = [g[0], g[i], g[i + 1]]; const [a, b, c] = t, k = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])); if (k.dot(v.set(a[0] - m[0], a[1] - m[1], a[2] - m[2])) < 0) t = [a, c, b]; for (const x of t) { ecken.push(...x); form.push(f.length / 3); } }
      f.push(...formen); };
    const ax = s.x / s.y, az = s.z / s.y, bx = s.x / s.z, by = s.y / s.z, eins = (a, von, bis) => new T.Vector4(a[0], a[1], a[2], -von).divideScalar(bis - von);
    for (const x of [-6, 6]) { const U = [x - 1.12 - 6 * ax, x + 1.12 - 6 * ax], V = [10.2 - 6 * az, 21.8 - 6 * az]; bahn((a, b, y) => [a + y * ax, y, b + y * az], U, V, [0, 6], [eins([1, -ax, 0], ...U), eins([0, -az, 1], ...V), eins([0, 1, 0], 0, 6)]); }
    for (const x of [-5.8, 5.8]) { const U = [x - 2.15 - 10.15 * bx, x + 2.15 - 10.15 * bx], V = [-10.15 * by - 6, 4.15 - 10.15 * by]; bahn((a, b, zz) => [a + zz * bx, b + zz * by, zz], U, V, [10.2, 21.82], [eins([1, 0, -bx], ...U), eins([0, 1, -by], ...V), eins([0, 0, 1], 10.2, 21.82)]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ecken, 3)); g.setAttribute('nr', new T.Float32BufferAttribute(form, 1)); this.formen = f;
    this.bahnen = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending, uniforms: { uForm: { value: f }, uRausch: { value: rauschTextur() }, uZeit: gemeinsam.uZeit },
      vertexShader: 'attribute float nr; uniform vec4 uForm[12]; varying vec3 vP; flat varying vec4 vU, vV, vW; void main() { int i = int(nr + .5) * 3; vU = uForm[i]; vV = uForm[i + 1]; vW = uForm[i + 2]; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D uRausch; uniform float uZeit; varying vec3 vP; flat varying vec4 vU, vV, vW; ${dunstGLSL()}
void bis(vec4 f, vec3 o, vec3 d, inout float a, inout float b) { float n = dot(f.xyz, d), p = dot(f.xyz, o) + f.w; n = abs(n) < 1e-5 ? 1e-5 : n; float s = -p / n, t = (1. - p) / n; a = max(a, min(s, t)); b = min(b, max(s, t)); }
void main() { vec3 d = vP - cameraPosition; float b = length(d), a = 0.; d /= b; bis(vU, cameraPosition, d, a, b); bis(vV, cameraPosition, d, a, b); bis(vW, cameraPosition, d, a, b); float weg = max(b - a, 0.), summe = 0.;
  for (int i = 0; i < 4; i++) { vec3 p = cameraPosition + d * mix(a, b, (float(i) + .5) * .25); float u = dot(vU.xyz, p) + vU.w, w = dot(vV.xyz, p) + vV.w; vec4 r = texture2D(uRausch, vec2(u * .23 + vU.w, w * .61 + uZeit * .004));
    summe += smoothstep(0., .10, u) * smoothstep(1., .90, u) * smoothstep(0., .03, w) * smoothstep(1., .97, w) * (.35 + 1.1 * r.g) * (.75 + .5 * texture2D(uRausch, p.xz * .06 + p.y * .11 + uZeit * .008).r); }
  float hin = dot(d, SONNE); gl_FragColor = vec4(vec3(1.25, .80, .43) * summe * .25 * min(weg, 9.) * (.011 + .050 * pow(.5 + .5 * hin, 5.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); this.bahnen.renderOrder = 70; this.bahnen.name = 'lichtbahnen'; this.bahnen.matrixAutoUpdate = false; this.szene.add(this.bahnen);
  }
  /* Staub im Gegenlicht: Punkte in einem Kasten, der mit der Kamera wandert. In der Halle leuchtet er nur in den Bahnen. */
  _staub() {
    const n = 260, p = new Float32Array(n * 3), g = new T.BufferGeometry(); for (let i = 0; i < p.length; i++) p[i] = Math.random(); g.setAttribute('position', new T.BufferAttribute(p, 3));
    this.staub = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uForm: { value: this.formen }, uZeit: gemeinsam.uZeit, uHoch: { value: 400 } },
      vertexShader: `uniform vec4 uForm[12]; uniform float uZeit, uHoch; varying float vA; ${dunstGLSL()}
void main() { vec3 k = vec3(15., 7., 15.), m = position * k + vec3(sin(uZeit * .31 + position.y * 40.) * .5 + uZeit * .13, sin(uZeit * .23 + position.x * 50.) * .35 - uZeit * .03, cos(uZeit * .27 + position.z * 30.) * .5 + uZeit * .07);
  vec3 o = cameraPosition - k * .5, w = o + mod(m - o, k); w.y = mod(m.y, k.y); vec3 d = w - cameraPosition; float weit = length(d), drin = step(abs(w.x), 11.) * step(10., w.z) * step(w.y, 6.), bahn = 0.;
  if (drin > .5) for (int i = 0; i < 4; i++) { vec3 h = vec3(dot(uForm[i * 3].xyz, w) + uForm[i * 3].w, dot(uForm[i * 3 + 1].xyz, w) + uForm[i * 3 + 1].w, dot(uForm[i * 3 + 2].xyz, w) + uForm[i * 3 + 2].w); vec3 s = step(0., h) * step(h, vec3(1.)); bahn = max(bahn, s.x * s.y * s.z); }
  float hin = max(dot(d / weit, SONNE), 0.); vA = mix(.05 + .95 * pow(hin, 5.), bahn * (.35 + .65 * hin), drin) * smoothstep(.5, 1.4, weit) * smoothstep(7.5, 4.5, weit) * (.5 + .5 * sin(uZeit * (1. + position.x * 2.) + position.z * 60.));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); gl_PointSize = clamp((.006 + .012 * position.y * position.y) * uHoch / gl_Position.w, 1.2, 9.); if (vA < .012) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .80, .52) * vA * smoothstep(.5, .1, r) * .75, 1.); }' }));
    this.staub.frustumCulled = false; this.staub.renderOrder = 71; this.staub.name = 'staub'; this.staub.matrixAutoUpdate = false; this.szene.add(this.staub);
  }

  /* ---- Bild ---- */
  bild(dt, vorn) {
    if (this.weg || !this.himmel) return; const z = this.zeichner, k = this.kamera; this.zeit += dt; this._messen(); z.info.reset();
    gemeinsam.uZeit.value = this.zeit; this.himmel.bild(dt); this.wasser.bild(dt); this.moewen.bild(dt); this.fundStuecke?.bild(dt, k);
    this.faktor = mische(this.faktorZiel, this.faktor, Math.exp(-dt * 13)); this._linse();
    /* Kameraruck nur für dieses Bild, die Lage der Kamera gehört spiel.js */
    q.copy(k.quaternion); if (this.ruck > .002) { const t = this.zeit * 31, r = this.ruck * this.ruck * .045 + this.ruck * .006; k.quaternion.multiply(q2.setFromEuler(e.set((Math.sin(t) + Math.sin(t * 1.7 + 2) * .6) * r, (Math.sin(t * 1.21 + 1) + Math.sin(t * 2.1) * .5) * r * .8, Math.sin(t * .93 + 4) * r * .9))); this.ruck *= Math.exp(-dt * 7.5); }
    k.updateMatrixWorld();
    const takt = STUFE[this.stufe].takt; if (takt && this.bildNr++ % takt === 0) { this._schattenfolge(); z.shadowMap.needsUpdate = true; }
    this.blende.bild(dt, k); this.staub.material.uniforms.uHoch.value = this.leinwand.height / Math.tan(k.fov * rad / 2) / 2;
    this.bahnen.visible = Math.abs(k.position.x) < 24 && k.position.z > -8;
    z.render(this.szene, k); k.quaternion.copy(q); k.updateMatrixWorld();
    if (vorn?.szene) { const w = vorn.kamera; if (vorn.szene.environment !== this.umgebung.texture) vorn.szene.environment = this.umgebung.texture; if (w.aspect !== k.aspect) { w.aspect = k.aspect; w.updateProjectionMatrix(); }
      const s = vorn.sonne; if (s) { s.position.copy(this.sonne).multiplyScalar(10); s.color.copy(this.licht.color); s.intensity = this.licht.intensity; } z.autoClear = false; z.clearDepth(); z.render(vorn.szene, w); z.autoClear = true; }
    this.aufrufe = z.info.render.calls;
  }
  /* Sonnenkamera läuft mit, auf ganze Schattenpunkte gerastet, damit die Kanten stehen bleiben */
  _schattenfolge() {
    const l = this.licht, k = this.kamera, s = l.shadow, b = 2 * WEITE / s.mapSize.x, h = (s.camera.top - s.camera.bottom) / s.mapSize.y; k.getWorldDirection(v); v.y = 0; v.multiplyScalar(7).add(k.position); v.y = Math.max(0, k.position.y - 1.5);
    const S = this.sonne; r1.set(S.z, 0, -S.x).normalize(); h1.crossVectors(S, r1); const a = v.dot(r1), c = v.dot(h1); v.addScaledVector(r1, Math.round(a / b) * b - a).addScaledVector(h1, Math.round(c / h) * h - c);
    l.target.position.copy(v); l.position.copy(v).addScaledVector(S, 65); l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }
  groesse() {
    const w = this.leinwand, b = Math.max(1, w.clientWidth || innerWidth), h = Math.max(1, w.clientHeight || innerHeight); this.zeichner.setPixelRatio(this.pv); this.zeichner.setSize(b, h, false); this.kamera.aspect = b / h; this.linseAlt = 0; this._linse();
  }
  sichtfeld(faktor) { this.faktorZiel = Math.max(.2, faktor || 1); }
  _linse() { const g = klemme(this.einst.sichtfeld || 72, 40, 110), k = this.kamera, s = Math.tan(g * rad / 2) / this.faktor, hoch = klemme(2 * Math.atan(s / k.aspect) / rad, 4, 88), neu = hoch + k.aspect * 1000; if (Math.abs(neu - this.linseAlt) > .0005) { this.linseAlt = neu; k.fov = hoch; k.updateProjectionMatrix(); } }
  stoss(staerke) { this.ruck = Math.min(1.2, Math.max(this.ruck, 0) + (staerke || 0) * .8); }
  /* 0…1: Steht der Punkt in der Sonne? Drei Strahlen, damit der Übergang weich wird; Glas der Oberlichter lässt durch */
  sonneAn(welt, x, y, z) {
    const s = this.sonne, w = .22; let a = 0; for (const [dx, dy, dz] of [[-s.z * w, .1, s.x * w], [s.z * w, .1, -s.x * w], [0, -.25, 0]]) { let ox = x + dx, oy = y + dy, oz = z + dz, frei = true;
      for (let i = 0; i < 3; i++) { const t = welt.strahl(ox, oy, oz, s.x, s.y, s.z, 80); if (!t) break; const k = t.koerper, art = typeof k === 'object' ? k?.art ?? k?.k?.art : this.karte?.koerper[k]?.art; if (art !== 'oberlicht') { frei = false; break; } ox = t.x + s.x * .3; oy = t.y + s.y * .3; oz = t.z + s.z * .3; }
      if (frei) a++; } return a / 3;
  }
  funde(liste, waffenModell) { const w = new Welt(this.karte); this.fundStuecke = new Funde(this.szene, liste, waffenModell, (x, y, z) => this.sonneAn(w, x, y, z)); }
  fundZeigen(i, da) { this.fundStuecke?.zeigen(i, da); }

  /* ---- Güte ---- */
  guete(g) {
    this.auto = !STUFE[g]; const dpr = Math.min(window.devicePixelRatio || 1, 3); this.stufe = this.auto ? 'mittel' : g; this.pv = Math.min(dpr, STUFE[this.stufe].pv); Object.assign(this.mess, { n: 0, summe: 0, ab: performance.now() + 3000, hochAb: performance.now() + 8000, warten: 9000, zaeh: 0, letzter: 0, fest: 0 }); this._stufeSetzen(); this.groesse();
  }
  _stufeSetzen() { const s = STUFE[this.stufe]; gemeinsam.uGuete.value = s.guete; if (!this.licht) return; this.staub.visible = s.staub > 0; this.staub.geometry.setDrawRange(0, s.staub); this.licht.shadow.intensity = s.takt || !this.licht.shadow.map ? 1 : 0; if (this.blende) this.blende.klein = this.stufe === 'niedrig'; }
  /* 'auto': Mittel über 50 Bilder. Zu langsam → Auflösung sofort herunter, unter .75 eine Stufe tiefer. Lange flüssig → in kleinen Schritten hinauf;
     geht das schief, wird die Wartezeit bis zum nächsten Versuch verdoppelt. Hält das Gerät selbst 30 Bilder fest (Stromsparen), bleibt die Auflösung. */
  _messen() {
    const m = this.mess, t = performance.now(), d = t - m.vor; m.vor = t; if (t < m.ab || d > 200) { m.n = m.summe = 0; return; } m.n++; m.summe += d; if (m.n < 50) return; const ms = m.summe / m.n; m.n = m.summe = 0; this.ms = ms; if (!this.auto) return;
    const ziel = m.fest || 16.7, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (ms > ziel * 1.14) { if (ms > 32 && ms < 34.6 && Math.abs(ms - m.letzter) < .7 && ++m.zaeh >= 2) { m.fest = 33.4; m.zaeh = 0; this._pv(Math.min(dpr, 1.25)); return; } m.letzter = ms; if (t < m.probe) m.warten = Math.min(m.warten * 2, 240000); m.hochAb = t + m.warten;
      const neu = this.pv * klemme(Math.sqrt(ziel / ms) * .99, .72, .94); if (neu < .75) { if (this.stufe === 'niedrig') return this._pv(.75); this.stufe = this.stufe === 'hoch' ? 'mittel' : 'niedrig'; this._stufeSetzen(); this._pv(.85); } else this._pv(neu); }
    else if (t > m.hochAb) { m.zaeh = 0; if (this.pv < dpr - .01) { m.probe = t + 4000; m.hochAb = t + 2500; this._pv(Math.min(dpr, this.pv * 1.06)); } else if (this.stufe !== 'hoch') { m.probe = t + 4000; m.hochAb = t + 9000; this.stufe = this.stufe === 'niedrig' ? 'mittel' : 'hoch'; this._stufeSetzen(); } }
  }
  _pv(x) { if (Math.abs(x - this.pv) < .02) return; this.pv = x; this.mess.ab = performance.now() + 350; this.groesse(); }
}
const q2 = new T.Quaternion(), r1 = new T.Vector3(), h1 = new T.Vector3(); let _schwarz;
const schwarz = () => { if (_schwarz) return _schwarz; const c = () => { const x = document.createElement('canvas'); x.width = x.height = 4; const k = x.getContext('2d'); k.fillStyle = '#6a655c'; k.fillRect(0, 0, 4, 4); return x; }; _schwarz = new T.CubeTexture([c(), c(), c(), c(), c(), c()]); _schwarz.colorSpace = T.SRGBColorSpace; _schwarz.generateMipmaps = true; _schwarz.minFilter = T.LinearMipmapLinearFilter; _schwarz.needsUpdate = true; return _schwarz; };
/* konvexe Flächen an der Ebene n·p ≤ d abschneiden und den Schnitt schließen */
function schneide(fl, n, d) {
  const ab = p => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d, aus = [], kante = [];
  for (const g of fl) { const h = []; for (let i = 0; i < g.length; i++) { const a = g[i], b = g[(i + 1) % g.length], u = ab(a), w = ab(b); if (u <= 1e-6) h.push(a); if ((u < -1e-6 && w > 1e-6) || (u > 1e-6 && w < -1e-6)) { const t = u / (u - w), p = a.map((x, j) => x + (b[j] - x) * t); h.push(p); kante.push(p); } } if (h.length > 2) aus.push(h); }
  if (kante.length > 2) { const m = [0, 1, 2].map(i => kante.reduce((s, p) => s + p[i], 0) / kante.length), a = Math.abs(n[1]) > .5 ? [1, 0, 0] : [0, 1, 0], b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], w = p => Math.atan2(p.reduce((s, x, i) => s + (x - m[i]) * a[i], 0), p.reduce((s, x, i) => s + (x - m[i]) * b[i], 0)); aus.push(kante.sort((x, y) => w(x) - w(y))); }
  return aus;
}

/* Blendung: weicher Schein um die Sonne über allem, wenn sie zu sehen ist. Ob sie verdeckt ist, sagt eine Verdeckungsabfrage der Grafikkarte (ein winziges Viereck in Sonnenrichtung). */
class Blende {
  constructor(zeichner, sonne) {
    this.gl = zeichner.getContext(); this.sonne = sonne; this.staerke = 0; this.ziel = 0; this.gruppe = new T.Group(); this.gruppe.name = 'blende'; this.neu();
    const viereck = new T.PlaneGeometry(2, 2), kopf = `uniform vec2 uGroesse; varying vec2 vP; void main() { vP = position.xy; vec4 m = projectionMatrix * vec4(mat3(viewMatrix) * vec3(${sonne.toArray().map(x => x.toFixed(5))}), 0.); gl_Position = m.w > 0. ? vec4(m.xy / m.w + position.xy * uGroesse, `;
    const t = this.test = new T.Mesh(viereck, new T.ShaderMaterial({ uniforms: { uGroesse: { value: new T.Vector2() } }, vertexShader: kopf + '.99999, 1.) : vec4(2., 2., 2., 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false, depthWrite: false })); t.renderOrder = 55; t.frustumCulled = false;
    t.onBeforeRender = () => { const f = this.frei.pop(); if (f && !this.offen) { this.offen = f; this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED, f); } }; t.onAfterRender = () => { if (this.offen) { this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED); this.laeuft.push(this.offen); this.offen = null; } };
    this.schein = new T.Mesh(viereck, new T.ShaderMaterial({ uniforms: { uGroesse: { value: new T.Vector2() }, uStark: { value: 0 } }, vertexShader: kopf + '0., 1.) : vec4(2., 2., 2., 1.); }', transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
      fragmentShader: `varying vec2 vP; uniform float uStark; void main() { float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), aus = 1. - r; aus *= aus; float strahl = pow(abs(cos(a * 3. + .4)), 26.) * .5 + pow(abs(cos(a * 5. + 1.3)), 34.) * .22;
  gl_FragColor = vec4((vec3(1., .72, .42) * (.30 * aus * aus + .10 * aus) + vec3(1., .86, .62) * (.75 * exp(-r * r * 260.) + .30 * exp(-r * 13.)) + vec3(1., .80, .52) * strahl * exp(-r * 8.5) * .55) * uStark, 1.); }` })); this.schein.renderOrder = 90; this.schein.frustumCulled = false; this.gruppe.add(t, this.schein);
  }
  neu() { this.frei = [0, 0, 0].map(() => this.gl.createQuery()); this.laeuft = []; this.offen = null; }
  bild(dt, k) {
    const gl = this.gl; while (this.laeuft.length && gl.getQueryParameter(this.laeuft[0], gl.QUERY_RESULT_AVAILABLE)) { const f = this.laeuft.shift(); this.ziel = gl.getQueryParameter(f, gl.QUERY_RESULT) ? 1 : 0; this.frei.push(f); }
    this.staerke += (this.ziel - this.staerke) * Math.min(1, dt * 11); const h = 1 / Math.tan(k.fov * rad / 2); this.test.material.uniforms.uGroesse.value.set(.007 * h / k.aspect, .007 * h); const g = this.klein ? .34 : .60; this.schein.material.uniforms.uGroesse.value.set(g * h / k.aspect, g * h); this.schein.material.uniforms.uStark.value = this.staerke; this.schein.visible = this.staerke > .01;
  }
}
