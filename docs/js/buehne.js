/* Die Bühne: Zeichner, Welt, Himmel, Wasser, Licht, Kamera, Güte. Feste Welt aus der Weltdatei, sonst als Klötze aus der Karte. Alles Eigene einer Welt steht in karte.stimmung (himmel.js: LICHT). */
import * as T from 'three';
import { GLTFLoader } from './extern/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './extern/addons/libs/meshopt_decoder.module.js';
import { klemme, mische } from './konfig.js';
import { Welt } from './physik.js';
import { Himmel, baueMoewen, lichtSetzen, LICHT } from './himmel.js';
import { Wasser } from './wasser.js';
import { festerStoff, gemeinsam, grundKarte } from './weltstoff.js';
import { baueBahnen, baueSchein, baueStaub, baueWetter } from './luft.js';
import { ersatzWelt, LACK } from './ersatzwelt.js';
import { Funde } from './funde.js';
import { weltOrt } from './welten.js';

const ORT = new URL('../welt/', import.meta.url), WEITE = 22, LAMPEN = 3;
/* pv = höchstes Pixelverhältnis, takt = Schattenkarte alle n Bilder (0 = aus) */
const STUFE = { hoch: { pv: 2, takt: 1, staub: 1, wetter: 1, guete: 2 }, mittel: { pv: 1.5, takt: 2, staub: .5, wetter: .6, guete: 1.6 }, niedrig: { pv: 1, takt: 0, staub: 0, wetter: .3, guete: 1 } };
/* GitHub Pages hält Dateien zehn Minuten: Kürzel des Stands an alles hängen, was geladen wird (gilt auch für Modelle, die andere über den gemeinsamen Lader holen) */
const stand = document.querySelector('meta[name=fassung]')?.content; export const mitFassung = u => { const s = String(u); return !stand || /^(blob|data):|\?/.test(s) ? s : s + '?v=' + stand; };
T.DefaultLoadingManager.setURLModifier(mitFassung);
const v = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), rad = Math.PI / 180;

export class Buehne {
  constructor(leinwand, einst = {}) {
    this.leinwand = leinwand; this.einst = einst; this.szene = new T.Scene(); this.sonne = new T.Vector3(-.4342, .2924, -.8521).normalize();
    const z = this.zeichner = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: 'high-performance', stencil: false });
    z.toneMapping = T.CustomToneMapping; z.toneMappingExposure = LICHT.belichtung; z.shadowMap.enabled = true; z.shadowMap.type = T.PCFShadowMap; z.shadowMap.autoUpdate = false; z.info.autoReset = false;
    this.kamera = new T.PerspectiveCamera(50, 2, .06, 2400); this.kamera.rotation.order = 'YXZ'; this.szene.add(this.kamera);
    this.hol = new GLTFLoader(); this.hol.setMeshoptDecoder(MeshoptDecoder);
    this.faktor = this.faktorZiel = 1; this.ruck = 0; this.zeit = 0; this.bildNr = 0; this.aufrufe = 0; this.mess = { n: 0, summe: 0, vor: 0, ab: 0, hochAb: 0, warten: 15000, gut: null, fest: 0 };
    leinwand.addEventListener('webglcontextlost', () => { this.weg = true; }); leinwand.addEventListener('webglcontextrestored', () => { this.weg = false; this.blende?.neu(); if (this.himmel) this._umgebung(); });
    this.szene.fog = new T.FogExp2(0xc8b8a4, .001); this.licht = new T.DirectionalLight(); this.szene.add(this.licht, this.licht.target); this.lampen = []; this.lampenVorn = [];
    for (let i = 0; i < LAMPEN; i++) for (const l of [this.lampen, this.lampenVorn]) { const p = new T.PointLight(0xffffff, 0); p.visible = false; l.push(p); } this.szene.add(...this.lampen);
    const r = document.createElement('div'); r.className = 'vignette'; r.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 72% 78% at 50% 47%,rgba(12,8,20,0) 52%,rgba(12,8,20,.13) 78%,rgba(12,8,20,.42) 100%)'; leinwand.after(r);
    this.guete(einst.grafik || 'auto'); this.groesse();
  }

  /* ---- Laden ---- */
  /* Holt erst alles, tauscht dann. Scheitert das Netz, wirft lade() und die alte Welt bleibt stehen. Nur wenn es die Weltdatei nicht gibt (404), stehen Klötze da. */
  async lade(karte, eintrag, fortschritt = () => {}) {
    const lader = new T.TextureLoader(), teil = { himmel: 0, welt: 0, licht: 0 }, melde = () => fortschritt(Math.min(1, teil.himmel * .1 + teil.welt * .7 + teil.licht * .15)), da = n => { teil[n] = 1; melde(); };
    const bild = async n => { const u = n.startsWith('ersatz/') ? new URL(n, ORT).href : weltOrt(eintrag, n); try { return await lader.loadAsync(u); } catch { if ((await fetch(u)).status === 404) return null; throw new Error(n + ' lädt nicht'); } };
    const gebacken = async () => {
      const a = await fetch(weltOrt(eintrag, 'licht.json')); if (!a.ok && a.status !== 404) throw new Error('licht.json ' + a.status); const werte = a.ok ? await a.json() : null;
      const [glb, licht] = await Promise.all([this.hol.loadAsync(weltOrt(eintrag, eintrag.glb), x => { if (x.total) { teil.welt = x.loaded / x.total; melde(); } }).catch(f => { if (f?.response?.status === 404) return null; throw f; }), werte && bild('licht.webp').then(t => { da('licht'); return t; })]);
      if (glb) return { glb, licht, werte: licht ? werte : {} }; licht?.dispose(); return null;   // ohne Lichtkarte: Himmel und echte Schatten
    };
    const [foto, welt] = await Promise.all([bild('himmel.webp').then(t => { da('himmel'); return t || leererHimmel(); }), gebacken()]), klotz = welt ? null : (console.warn('Gebackene Welt fehlt, baue Klötze:', eintrag.id), await ersatzWelt(karte, bild));
    this.tausch = true; try {   // ab hier ohne Warten bis zum Übersetzen der Shader, solange steht das Bild
      this._raeume(); this.karte = karte; const S = this.szene, z = this.zeichner; this.sonne.set(...karte.sonne).normalize(); lichtSetzen(karte.stimmung, this.sonne); const g = karte.grenzen; LICHT.nr = this.weltNr = (this.weltNr || 0) + 1;
      LICHT.spiegel ??= { ort: [(g.x[0] + g.x[1]) / 2, 2.2, (g.z[0] + g.z[1]) / 2], kasten: [...g.x, ...g.z] }; LICHT.offenBei = karte.wasser?.vorn; this.auge = 0;
      this.himmel = new Himmel(foto, this.sonne); this.wasser = karte.wasser ? new Wasser(foto, this.sonne, karte.wasser.vorn, welt?.werte.wasser ?? karte.wasser.hoehe) : null; this.moewen = LICHT.voegel ? baueMoewen() : null;
      const l = this.licht, h = Math.max(...LICHT.sonne, 1e-4), s = l.shadow, k = s.camera, ohne = !welt?.licht, hoch = Math.round((WEITE * Math.max(0, this.sonne.y) + 2.57) * 10) / 10 + (ohne ? 6 : 0); l.color.setRGB(...LICHT.sonne.map(x => x / h)); l.intensity = h; l.castShadow = LICHT.teilen;
      const n = ohne ? 2048 : 1024; if (s.mapSize.x !== n) { s.map?.dispose(); s.map = null; s.mapSize.set(n, n); } k.left = -WEITE; k.right = WEITE; k.top = hoch; k.bottom = -hoch; k.near = 1; k.far = 130; k.updateProjectionMatrix(); s.radius = ohne ? 1.6 : 2.2; s.bias = -.0012; s.normalBias = .02;
      const vorhanden = LICHT.lampen.length > 0; this.lampenPlatz = this.lampen.map(() => ({ wer: null, an: 0 })); for (const p of [...this.lampen, ...this.lampenVorn]) { p.visible = vorhanden; p.intensity = 0; }
      gemeinsam.uGrund.value = LICHT.nass ? grundKarte(karte, FARBEN) : null; this.klotz = ohne; if (welt) this.fest = this._gebacken(welt); else { this.fest = klotz; this._klotz(); }
      this.fest.updateMatrixWorld(true); this.fest.traverse(o => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
      this.bahnen = baueBahnen(this.sonne, karte); this.wetter = baueWetter(karte); this.schein = baueSchein(); this.staub = !this.wetter || this.bahnen ? baueStaub(this.bahnen?.formen, karte) : null; this.blende = LICHT.scheibe && this.sonne.y > 0 ? new Blende(z, this.sonne) : null;
      for (const o of [this.himmel.netz, this.wasser?.netz, this.moewen, this.fest, this.bahnen, this.staub, this.wetter, this.schein, this.blende?.gruppe]) if (o) S.add(o);
      this._stufeSetzen(); this._umgebung(); teil.himmel = teil.welt = teil.licht = 1.05; melde(); await z.compileAsync(S, this.kamera); if (this.vorn) await z.compileAsync(this.vorn.szene, this.vorn.kamera); fortschritt(1); this.mess.ab = performance.now() + 3500;
    } finally { this.tausch = false; }
  }
  /* Die alte Welt samt Speicher weg. Waffenmodelle der Fundstücke gehören waffen.js und bleiben. */
  _raeume() {
    const S = this.szene, bilder = new Set(), weg = o => o?.traverse(n => { n.geometry?.dispose(); for (const m of n.material ? [n.material].flat() : []) { for (const t of Object.values(m)) if (t?.isTexture && t !== S.environment) bilder.add(t); m.dispose(); } });
    this.fundStuecke?.weg(); this.fundStuecke = null; if (this.fest) { weg(this.fest); S.remove(this.fest); } for (const t of bilder) { t.dispose(); t.source?.data?.close?.(); }
    for (const o of [this.bahnen, this.staub, this.wetter, this.schein, this.moewen, this.blende?.gruppe]) if (o) { weg(o); S.remove(o); } this.wetter?.dach.dispose(); this.blende?.weg(); gemeinsam.uGrund.value?.dispose();
    for (const o of [this.wasser, this.himmel]) if (o) { S.remove(o.netz); o.weg(); } this.fest = this.himmel = null; this.zeichner.renderLists.dispose();
  }
  _gebacken({ glb, licht, werte }) {
    this.werte = werte; if (!licht) { console.warn('Lichtkarte fehlt noch'); this.fest = glb.scene; this._klotz(); return this.fest; }
    licht.flipY = false; licht.colorSpace = T.SRGBColorSpace; licht.channel = 1; licht.anisotropy = 2;
    const { staerke: ss, farbe } = werte.sonne, hi = werte.himmel || {}, k = (LICHT.teilen ? Math.max(...LICHT.sonne) / (ss * Math.max(...farbe)) : 1) * LICHT.lichtfaktor, warm = farbe[0] > farbe[2] * 1.15; let trennung = [1, 0, -.95];
    if (!warm && hi.farbe) { const H = hi.farbe, t = farbe.reduce((a, x, i) => a + x * H[i], 0) / H.reduce((a, x) => a + x * x, 1e-6); trennung = farbe.map((x, i) => x - H[i] * t); if (LICHT.teilen && Math.hypot(...trennung) < .12) console.warn('Sonne und Himmel haben fast dieselbe Farbe, die Lichtkarte lässt sich nicht teilen. Besser stimmung.teilen: false'); }
    const o = { karte: licht, staerke: werte.skala * k, voll: farbe.map(x => x * ss * k), trennung, offen: (hi.offen ? hi.offen * 1.732 : 2.2 * (hi.staerke ?? 1)) * k }, max = this.zeichner.capabilities.getMaxAnisotropy(), stoffe = new Set(), g = glb.scene;
    g.traverse(n => { if (!n.isMesh) return; const m = n.material, name = m.name || ''; const fern = /_fern$/.test(name), glas = /_glas$/.test(name), glut = /_leuchtet$/.test(name); n.receiveShadow = !fern && !glas; n.castShadow = false; if (fern) n.renderOrder = 30;
      if (stoffe.has(m)) return; stoffe.add(m); const fein = Math.min(max, { hoch: 8, mittel: 4, niedrig: 2 }[this.stufe]); for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = fein; if (m.roughnessMap) m.roughnessMap.anisotropy = 2;
      if (glas) { m.transparent = true; m.depthWrite = false; } if (!fern && !glas && !glut && n.geometry.attributes.uv1) festerStoff(m, o); });
    return g;
  }
  _klotz() { this.fest.traverse(n => { if (!n.isMesh) return; const m = n.material; n.receiveShadow = !/_fern$/.test(m.name); n.castShadow = !/^boden|_(fern|glas|leuchtet)$/.test(m.name); if (/_glas$/.test(m.name)) { m.transparent = true; m.depthWrite = false; } if (m.name.endsWith('_fern')) n.renderOrder = 30; if (!m.name.endsWith('_fern') && !m.name.endsWith('_glas') && !m.name.endsWith('_leuchtet')) festerStoff(m, {}); }); }

  /* Einmal aus der Mitte aufgenommen: Würfelkarte für Spiegelungen der festen Welt, daraus PMREM für Figuren und Waffe */
  _umgebung() {
    const z = this.zeichner, S = this.szene, hoch = 256; this.hof ??= new T.WebGLCubeRenderTarget(hoch, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const weg = [this.himmel.netz, this.wasser?.netz, this.fest], neben = S.children.filter(c => !weg.includes(c) && !c.isLight && c !== this.licht.target), sicht = neben.map(c => c.visible); neben.forEach(c => { c.visible = false; });
    const pm = new T.PMREMGenerator(z), u = this.himmel.u.uScheibe, w = this.wasser?.u.uScheibe, ton = z.toneMapping; u.value = 0; if (w) w.value = .15;
    /* erst nur der Himmel, damit die Welt selbst Licht hat, dann der Hof */
    const nurHimmel = new T.Scene(); nurHimmel.add(this.himmel.netz); const erst = pm.fromScene(nurHimmel, 0, .1, 10); S.add(this.himmel.netz); S.environment = erst.texture; z.toneMapping = T.NoToneMapping;
    const kam = new T.CubeCamera(.1, 2000, this.hof); kam.position.set(...LICHT.spiegel.ort); kam.updateMatrixWorld(); gemeinsam.uHof.value = schwarz(); z.shadowMap.needsUpdate = this.klotz; kam.update(z, S);
    const alt = this.umgebung; this.umgebung = pm.fromCubemap(this.hof.texture); S.environment = this.umgebung.texture; S.environmentIntensity = LICHT.umgebung; gemeinsam.uHof.value = this.hof.texture; alt?.dispose(); erst.dispose(); pm.dispose();
    z.toneMapping = ton; u.value = 1; if (w) w.value = 1; neben.forEach((c, i) => { c.visible = sicht[i]; }); z.shadowMap.needsUpdate = true;
  }

  /* ---- Lampen: sechs für den Glanz im nassen Boden und das Wetter (stetig gewichtet), drei als echte Lichter für Figuren und Waffe (Plätze blenden um) ---- */
  _lampen(dt) {
    const L = LICHT.lampen; if (!L.length) return; const k = this.kamera.position; this.kamera.getWorldDirection(v); const fx = k.x + v.x * 5, fz = k.z + v.z * 5, wert = l => { const d2 = (l.ort[0] - fx) ** 2 + (l.ort[1] - 1.4) ** 2 + (l.ort[2] - fz) ** 2, w = l.weite || 10, n = 1 - (d2 / (w * w)) ** 2; return l.staerke * (.15 + Math.max(0, n)) / (d2 + 2); };
    for (const l of L) l.wert = wert(l); const r = this.lampenReihe = [...L].sort((a, b) => b.wert - a.wert), grenze = r[6]?.wert || 0;
    for (let i = 0; i < 6; i++) { const l = r[i], a = gemeinsam.uLampe.value[i], b = gemeinsam.uLampeF.value[i]; if (!l) { b.set(0, 0, 0); continue; } a.set(...l.ort, 1 / (l.weite || 10) ** 4); b.set(...l.farbe).multiplyScalar(l.staerke * klemme((l.wert - grenze) / (l.wert * .25), 0, 1)); }
    const P = this.lampenPlatz, best = r.slice(0, LAMPEN), schwach = Math.min(...P.map(p => p.wer?.wert ?? 0));
    P.forEach((p, i) => { const neu = best.find(l => !P.some(q => q.wer === l)), geht = !p.wer || (!best.includes(p.wer) && neu && p.wer.wert <= schwach && neu.wert > p.wer.wert * 1.2); p.an = klemme(p.an + dt * (geht ? -4 : 4), 0, 1); if (geht && p.an <= 0 && neu) p.wer = neu;
      for (const [n, o] of [[this.lampen[i], null], [this.lampenVorn[i], k]]) if (p.wer) { n.position.set(...p.wer.ort); if (o) n.position.sub(o); n.color.setRGB(...p.wer.farbe); n.intensity = p.wer.staerke * p.an; n.distance = p.wer.weite || 10; } });
  }

  /* Auge: aus einem Raum gegen die Sonne geschaut, wird dunkler belichtet, sonst frisst das Tor alles davor auf. Draußen bleibt es bei 1. */
  _auge(dt, k) {
    const p = k.position, m = k.matrixWorld.elements, s = this.sonne, w = Math.hypot(m[8], m[10]) * Math.hypot(s.x, s.z) || 1; let drin = 0;
    if (LICHT.scheibe && s.y > 0) for (const [x0, y0, z0, x1, y1, z1] of LICHT.innen) drin = Math.max(drin, klemme(Math.min(p.x - x0, x1 - p.x, p.z - z0, z1 - p.z) / 1.2, 0, 1) * (p.y > y0 && p.y < y1 ? 1 : 0));
    const ziel = 1 - .42 * drin * klemme((-(m[8] * s.x + m[10] * s.z) / w - .1) / .6, 0, 1); this.auge = this.auge ? mische(ziel, this.auge, Math.exp(-dt * 4)) : ziel; this.zeichner.toneMappingExposure = LICHT.belichtung * this.auge;
  }

  /* ---- Bild ---- */
  bild(dt, vorn) {
    if (this.weg || !this.himmel || this.tausch) return; const z = this.zeichner, k = this.kamera; this.zeit += dt; this._messen(); z.info.reset();
    gemeinsam.uZeit.value = this.zeit; this.himmel.bild(dt); this.wasser?.bild(dt); this.moewen?.bild(dt); this.fundStuecke?.bild(dt, k);
    this.faktor = mische(this.faktorZiel, this.faktor, Math.exp(-dt * 13)); this._linse();
    /* Kameraruck nur für dieses Bild, die Lage der Kamera gehört spiel.js */
    q.copy(k.quaternion); if (this.ruck > .002) { const t = this.zeit * 31, r = this.ruck * this.ruck * .045 + this.ruck * .006; k.quaternion.multiply(q2.setFromEuler(e.set((Math.sin(t) + Math.sin(t * 1.7 + 2) * .6) * r, (Math.sin(t * 1.21 + 1) + Math.sin(t * 2.1) * .5) * r * .8, Math.sin(t * .93 + 4) * r * .9))); this.ruck *= Math.exp(-dt * 7.5); }
    k.updateMatrixWorld();
    const takt = STUFE[this.stufe].takt; if (takt && this.licht.castShadow && this.bildNr++ % takt === 0) { this._schattenfolge(); z.shadowMap.needsUpdate = true; }
    this._auge(dt, k); this._lampen(dt); this.blende?.bild(dt, k); const px = Math.tan(k.fov * rad / 2) * 2 / this.leinwand.height; if (this.staub) this.staub.material.uniforms.uHoch.value = 1 / px; if (this.wetter) this.wetter.material.uniforms.uPunkt.value = px;
    if (this.bahnen && this.karte.id === 'hafen') this.bahnen.visible = Math.abs(k.position.x) < 24 && k.position.z > -8;
    z.render(this.szene, k); k.quaternion.copy(q); k.updateMatrixWorld();
    if (vorn?.szene) { const w = vorn.kamera; if (this.vorn !== vorn) { this.vorn = vorn; vorn.szene.add(...this.lampenVorn); } if (vorn.szene.environment !== this.umgebung.texture) { vorn.szene.environment = this.umgebung.texture; vorn.szene.environmentIntensity = this.szene.environmentIntensity; } if (w.aspect !== k.aspect) { w.aspect = k.aspect; w.updateProjectionMatrix(); }
      const s = vorn.sonne; if (s) { s.position.copy(this.sonne).multiplyScalar(10); s.color.copy(this.licht.color).multiply(ton1.setRGB(...LICHT.sonnenton)); s.intensity = this.licht.intensity; } z.autoClear = false; z.clearDepth(); z.render(vorn.szene, w); z.autoClear = true; }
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
  /* 0…1: Steht der Punkt in der Sonne (oder im Mondlicht)? Drei Strahlen, damit der Übergang weich wird; Glas lässt durch, Blätter zur Hälfte */
  sonneAn(welt, x, y, z) {
    const s = this.sonne, w = .22, stoffe = this.karte?.stoffe || {}; if (s.y <= 0) return 1; let a = 0;
    for (const [dx, dy, dz] of [[-s.z * w, .1, s.x * w], [s.z * w, .1, -s.x * w], [0, -.25, 0]]) { let ox = x + dx, oy = y + dy, oz = z + dz, frei = 1;
      for (let i = 0; i < 5; i++) { const t = welt.strahl(ox, oy, oz, s.x, s.y, s.z, 80); if (!t) break; const k = t.koerper, art = typeof k === 'object' ? k?.art ?? k?.k?.art : this.karte?.koerper[k]?.art, stoff = stoffe[art]; if (stoff === 'blatt') frei *= .5; else if (art !== 'oberlicht' && art !== 'unsichtbar' && stoff !== 'glas') { frei = 0; break; } ox = t.x + s.x * .3; oy = t.y + s.y * .3; oz = t.z + s.z * .3; }
      a += frei; } return a / 3;
  }
  funde(liste, waffenModell) { const w = new Welt(this.karte); this.fundStuecke?.weg(); this.fundStuecke = new Funde(this.szene, liste, waffenModell, (x, y, z) => this.sonneAn(w, x, y, z)); }
  fundZeigen(i, da) { this.fundStuecke?.zeigen(i, da); }

  /* ---- Güte ---- */
  guete(g) {
    this.auto = !STUFE[g]; const dpr = Math.min(window.devicePixelRatio || 1, 3); this.stufe = this.auto ? 'mittel' : g; this.pv = Math.min(dpr, STUFE[this.stufe].pv); Object.assign(this.mess, { n: 0, summe: 0, ab: performance.now() + 3000, hochAb: performance.now() + 8000, warten: 15000, gut: null, fest: 0 }); this._stufeSetzen(); this.groesse();
  }
  _stufeSetzen() { const s = STUFE[this.stufe]; gemeinsam.uGuete.value = s.guete; if (!this.himmel) return; if (this.staub) { this.staub.visible = s.staub > 0; this.staub.menge(s.staub); } this.wetter?.menge(s.wetter); this.licht.shadow.intensity = s.takt || !this.licht.shadow.map ? 1 : 0; if (this.blende) this.blende.klein = this.stufe === 'niedrig'; }
  /* 'auto': Mittel über 50 Bilder. Zu langsam → Auflösung herunter, unter .75 eine Stufe tiefer. Lange flüssig → in kleinen Schritten hinauf; geht ein Schritt schief,
     zurück auf den letzten guten Wert und erst nach doppelter Wartezeit wieder versuchen. Bleibt es selbst ganz unten bei 30 Bildern, hält das Gerät sie fest (Stromsparen): dann zählt 30 als flüssig. */
  _messen() {
    const m = this.mess, t = performance.now(), d = t - m.vor; m.vor = t; if (t < m.ab || d > 200) { m.n = m.summe = 0; return; } m.n++; m.summe += d; if (m.n < 50) return; const ms = m.summe / m.n; m.n = m.summe = 0; this.ms = ms; if (!this.auto) return;
    const ziel = m.fest || 16.7, dpr = Math.min(window.devicePixelRatio || 1, 2), stufe = s => { this.stufe = s; this._stufeSetzen(); };
    if (ms > ziel * 1.14) {
      if (m.gut) { const [s, pv] = m.gut; m.gut = null; m.warten = Math.min(m.warten * 2, 300000); m.hochAb = t + m.warten; if (s !== this.stufe) stufe(s); return this._pv(pv); }
      m.hochAb = t + m.warten; const neu = this.pv * klemme(Math.sqrt(ziel / ms) * .99, .8, .94); if (neu >= .75) return this._pv(neu);
      if (this.stufe !== 'niedrig') { stufe(this.stufe === 'hoch' ? 'mittel' : 'niedrig'); return this._pv(.9); }
      if (this.pv <= .76 && ms > 31.5 && ms < 35 && !m.fest) { m.fest = 33.4; stufe('mittel'); return this._pv(Math.min(dpr, 1.25)); } this._pv(.75);
    } else if (t > m.hochAb) {
      if (this.pv < dpr - .02) { m.gut = [this.stufe, this.pv]; m.hochAb = t + 2500; this._pv(Math.min(dpr, this.pv * 1.06)); } else if (this.stufe !== 'hoch') { m.gut = [this.stufe, this.pv]; m.hochAb = t + 9000; stufe(this.stufe === 'niedrig' ? 'mittel' : 'hoch'); } else m.gut = null;
    } else if (t > m.hochAb - 1000) m.gut = null;
  }
  _pv(x) { if (Math.abs(x - this.pv) < .012) return; this.pv = x; this.mess.ab = performance.now() + 350; this.groesse(); }
}
const FARBEN = { ...LACK, hallenwand: '#6d5a4c', kranbein: '#a5341f', lastwagen: '#b9b4a8', stapler: '#b3401c', kiste: '#5a4a34', barriere: '#8d8880' }, ton1 = new T.Color(), q2 = new T.Quaternion(), r1 = new T.Vector3(), h1 = new T.Vector3(); let _schwarz;
const schwarz = () => { if (_schwarz) return _schwarz; const c = () => { const x = document.createElement('canvas'); x.width = x.height = 4; const k = x.getContext('2d'); k.fillStyle = '#6a655c'; k.fillRect(0, 0, 4, 4); return x; }; _schwarz = new T.CubeTexture([c(), c(), c(), c(), c(), c()]); _schwarz.colorSpace = T.SRGBColorSpace; _schwarz.generateMipmaps = true; _schwarz.minFilter = T.LinearMipmapLinearFilter; _schwarz.needsUpdate = true; return _schwarz; };
/* fehlt himmel.webp noch: Verlauf in den Farben des Dunstes */
function leererHimmel() { const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#3d5a86'); g.addColorStop(.6, '#8fa3bb'); g.addColorStop(1, '#cfc4b8'); x.fillStyle = g; x.fillRect(0, 0, 8, 256); return new T.CanvasTexture(c); }

/* Blendung: weicher Schein um die Sonne über allem, wenn sie zu sehen ist. Ob sie verdeckt ist, sagt eine Verdeckungsabfrage der Grafikkarte (ein winziges Viereck in Sonnenrichtung). */
class Blende {
  constructor(zeichner, sonne) {
    this.gl = zeichner.getContext(); this.sonne = sonne; this.staerke = 0; this.ziel = 0; this.gruppe = new T.Group(); this.gruppe.name = 'blende'; this.neu();
    const n = Math.max(...LICHT.kugel), farbe = LICHT.kugel[0] === 46 ? '1.' : `vec3(${LICHT.kugel.map((x, i) => (x / n / [1, .8, .52][i] * LICHT.schein * Math.min(1, LICHT.scheibe)).toFixed(3))})`, viereck = new T.PlaneGeometry(2, 2), kopf = `uniform vec2 uGroesse; varying vec2 vP; void main() { vP = position.xy; vec4 m = projectionMatrix * vec4(mat3(viewMatrix) * vec3(${sonne.toArray().map(x => x.toFixed(5))}), 0.); gl_Position = m.w > 0. ? vec4(m.xy / m.w + position.xy * uGroesse, `;
    const t = this.test = new T.Mesh(viereck, new T.ShaderMaterial({ uniforms: { uGroesse: { value: new T.Vector2() } }, vertexShader: kopf + '.99999, 1.) : vec4(2., 2., 2., 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false, depthWrite: false })); t.renderOrder = 55; t.frustumCulled = false;
    t.onBeforeRender = () => { const f = this.frei.pop(); if (f && !this.offen) { this.offen = f; this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED, f); } }; t.onAfterRender = () => { if (this.offen) { this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED); this.laeuft.push(this.offen); this.offen = null; } };
    this.schein = new T.Mesh(viereck, new T.ShaderMaterial({ uniforms: { uGroesse: { value: new T.Vector2() }, uStark: { value: 0 } }, vertexShader: kopf + '0., 1.) : vec4(2., 2., 2., 1.); }', transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
      fragmentShader: `varying vec2 vP; uniform float uStark; void main() { float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), aus = 1. - r; aus *= aus; float strahl = pow(abs(cos(a * 3. + .4)), 26.) * .5 + pow(abs(cos(a * 5. + 1.3)), 34.) * .22;
  gl_FragColor = vec4((vec3(1., .72, .42) * (.17 * aus * aus + .05 * aus) + vec3(1., .86, .62) * (.45 * exp(-r * r * 420.) + .20 * exp(-r * 15.)) + vec3(1., .80, .52) * strahl * exp(-r * 9.) * .40) * uStark * ${farbe}, 1.); }` })); this.schein.renderOrder = 90; this.schein.frustumCulled = false; this.gruppe.add(t, this.schein);
  }
  weg() { for (const q of [...this.frei, ...this.laeuft]) this.gl.deleteQuery(q); this.test.geometry.dispose(); }
  neu() { this.frei = [0, 0, 0].map(() => this.gl.createQuery()); this.laeuft = []; this.offen = null; }
  bild(dt, k) {
    const gl = this.gl; while (this.laeuft.length && gl.getQueryParameter(this.laeuft[0], gl.QUERY_RESULT_AVAILABLE)) { const f = this.laeuft.shift(); this.ziel = gl.getQueryParameter(f, gl.QUERY_RESULT) ? 1 : 0; this.frei.push(f); }
    this.staerke += (this.ziel - this.staerke) * Math.min(1, dt * 11); const h = 1 / Math.tan(k.fov * rad / 2); this.test.material.uniforms.uGroesse.value.set(.007 * h / k.aspect, .007 * h); const g = this.klein ? .34 : .60; this.schein.material.uniforms.uGroesse.value.set(g * h / k.aspect, g * h); this.schein.material.uniforms.uStark.value = this.staerke; this.schein.visible = this.staerke > .01;
  }
}
