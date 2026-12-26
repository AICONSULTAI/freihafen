/* Fremde Figuren: ein Droide je Person. Die Beine kommen aus gemischten Laufbewegungen und werden in die wirkliche
   Laufrichtung gedreht, der Oberkörper zielt unabhängig davon, die Hände greifen über Zwei-Knochen-IK an die Waffe.
   Gerechnet wird im Raum der Figur: Fußpunkt im Ursprung, Blick nach -z, rechts +x. */
import * as T from 'three';
import { clone } from './extern/addons/utils/SkeletonUtils.js';
import { imLicht } from './licht.js';
import { MAX_SPIELER, klemme, mische, winkel } from './konfig.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), HOCH = V(0, 1, 0), QUER = V(1, 0, 0), TIEFE = V(0, 0, 1);
/* Laufbewegungen: Meter je Durchlauf (zwei Schritte) und die Geschwindigkeit, für die sie gemacht sind. Takt 0 = linker Fuß setzt auf. */
const GANG = [['gehen', 1.27, 1.06], ['traben', 1.89, 2.18], ['rennen', 4.2, 6.3]];
/* griff: Waffenursprung ab rechter Schulter, links: Auflage der linken Hand an der Waffe, dreh: Oberkörper eingedreht, faust: linke Hand am Griff statt unter dem Lauf */
const HALTUNG = {
  gewehr: { griff: V(-.075, -.085, -.235), links: V(-.005, -.005, -.27), dreh: -.62 },
  schrot: { griff: V(-.075, -.1, -.2), links: V(-.005, -.03, -.28), dreh: -.62 },
  praezision: { griff: V(-.075, -.085, -.25), links: V(-.005, -.005, -.27), dreh: -.66 },
  pistole: { griff: V(-.13, -.02, -.4), links: V(-.02, -.045, -.012), dreh: -.2, faust: true },
};
const UNTEN = V(0, -1, 0), TRAGEN = V(-.16, -.27, -.2);
/* Hände im Raum der Waffe: Richtung der Finger, der Handfläche, Handwurzel dahinter und darüber, Ellbogen */
const GRIFF_R = [V(-.12, .12, -1), V(-1, 0, .1), .088, .008, V(.75, -1, .25)], GRIFF_P = [V(-.12, .05, -1), V(-1, 0, .1), .088, .008, V(.7, -1, .1)], GRIFF_L = [V(.72, .1, -.7), V(.05, 1, .1), .08, .03, V(-.45, -1, .1)], GRIFF_F = [V(.6, .05, -.8), V(.8, 0, .6), .08, .045, V(-.7, -1, .1)];
const BEINE = [['schenkelL', 'wadeL', 'fussL', -1], ['schenkelR', 'wadeR', 'fussR', 1]];
const RAND = [.22, .45];   // Schimmer am Umriss: Mitspieler, Gegner
const WEG = 2.4, WEG_DAUER = .7, DA_DAUER = .65;   // Ausblenden nach dem Sturz, Einblenden beim Einstieg

/* ---------- Lackierung ---------- */
/* farbe.webp: R Helligkeit, G Lack (wird getönt), B Leuchtstreifen.  orm.webp: R Verdeckung, G Rauheit, B Metall. */
const KOPF = `
uniform vec3 uFarbe; uniform sampler2D uOrm; uniform float uGlut, uRand, uBlitz, uSchutz, uAuf, uZeit; varying vec3 vOrt; vec3 dTon, dOrm; float dSaum = 0.;
float korn(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
`;
function lackiere(map, orm, norm, u) {
  const m = new T.MeshStandardMaterial({ map, normalMap: norm, normalScale: new T.Vector2(.9, .9), roughness: 1, metalness: 1, envMapIntensity: 1 });
  imLicht(m, u.uSonne); const licht = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    licht(s); Object.assign(s.uniforms, u, { uOrm: { value: orm } });
    s.vertexShader = 'varying vec3 vOrt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = position;');
    const f = (a, b) => { s.fragmentShader = s.fragmentShader.replace(`#include <${a}>`, b); };
    f('common', '#include <common>' + KOPF);
    f('map_fragment', `
      if (uAuf > 0.) { float k = korn(floor(vOrt * vec3(20., 26., 20.))) * .55 + (1. - vOrt.y / 1.9) * .45; k = k * .98 + .01; if (k < uAuf) discard; dSaum = 1. - smoothstep(uAuf, uAuf + .1, k); }
      dTon = texture2D(map, vMapUv).rgb; dOrm = texture2D(uOrm, vMapUv).rgb; float hell = dTon.r * dTon.r;
      diffuseColor.rgb = mix(vec3(hell * .8), uFarbe * hell, dTon.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .165, .135), smoothstep(.55, 0., vOrt.y) * smoothstep(.3, .8, dOrm.g) * .75);   // Hafenstaub an den Beinen`);
    f('roughnessmap_fragment', 'float roughnessFactor = roughness * dOrm.g;');
    f('metalnessmap_fragment', 'float metalnessFactor = metalness * dOrm.b;');
    f('emissivemap_fragment', `
      float rand = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.2), puls = .6 + .4 * sin(uZeit * 7.), band = pow(.5 + .5 * sin(vOrt.y * 21. - uZeit * 9.), 10.);
      totalEmissiveRadiance += (uFarbe + uFarbe * uFarbe * dTon.b) * dTon.b * dTon.b * uGlut + uFarbe * rand * uRand * (.45 + .55 * dTon.g)
        + mix(uFarbe, vec3(1.), .6) * uBlitz * (.12 + rand * .9) + mix(uFarbe, vec3(1.), .35) * uSchutz * puls * (rand * 1.5 + band * .35 + .04)
        + mix(uFarbe, vec3(1.), .4) * dSaum * 3.;`);
    f('aomap_fragment', 'reflectedLight.indirectDiffuse *= dOrm.r; reflectedLight.indirectSpecular *= dOrm.r;');
  };
  m.customProgramCacheKey = () => 'droide'; return m;
}

/* ---------- Namensschild ---------- */
function schild(name, farbe) {
  const c = document.createElement('canvas'), h = 64; let x = c.getContext('2d'); const schrift = '600 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  x.font = schrift; const b = Math.ceil(Math.min(300, x.measureText(name).width)) + 58; c.width = b; c.height = h; x = c.getContext('2d'); x.font = schrift; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(12,17,22,.62)'; x.beginPath(); x.roundRect(4, 8, b - 8, h - 16, 12); x.fill(); x.fillStyle = farbe; x.beginPath(); x.arc(25, h / 2, 8, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.fillText(name, 42, h / 2 + 2, 300);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 2;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false })); s.center.set(.5, 0); s.userData.seite = b / h; s.renderOrder = 5; s.visible = false; return s;
}
function flamme() {   // kleiner Mündungsblitz
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.translate(32, 32);
  for (let i = 0; i < 9; i++) { x.rotate(Math.PI * 2 / 9 + (i % 2) * .2); const l = 16 + (i * 7 % 5) * 3.5, g = x.createLinearGradient(0, 0, l, 0); g.addColorStop(0, 'rgba(255,225,170,.9)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -5); x.lineTo(l, 0); x.lineTo(0, 5); x.fill(); }
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 15); g.addColorStop(0, '#fff'); g.addColorStop(.35, 'rgba(255,220,150,.9)'); g.addColorStop(1, 'rgba(255,140,40,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.SpriteMaterial({ map: t, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
}

function flecken() {   // weiche Schatten unter den Füßen, ein Zeichenaufruf für alle; ohne sie schweben Figuren, die selbst im Schatten stehen
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(.35, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX_SPIELER);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 1; return m;
}

/* ---------- Rechnen ohne Zuteilungen ---------- */
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), k1 = V(), k2 = V(), k3 = V(), k4 = V(), k5 = V(), k6 = V(), m1 = new T.Matrix4(), m2 = new T.Matrix4(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), q5 = Q(), q6 = Q();
const pB = V(), qB = Q(), qF = Q(), dB = Q(), dK = Q(), dA = Q(), sR = V(), qR = Q();   // Becken, Hüftdrehung, Drehungen gegenüber der Ruhe, Schulter
/* Drehung, die zwei Achsen (lang, flach) der Ruhehand auf die gewünschten legt */
function achsen(ziel, lang, flach, rLang, rFlach) {
  a1.copy(lang).normalize(); a2.copy(flach).addScaledVector(a1, -flach.dot(a1)).normalize(); a3.crossVectors(a1, a2); m1.makeBasis(a1, a2, a3);
  a1.copy(rLang).normalize(); a2.copy(rFlach).addScaledVector(a1, -rFlach.dot(a1)).normalize(); a3.crossVectors(a1, a2); m2.makeBasis(a1, a2, a3).transpose();
  return ziel.setFromRotationMatrix(m1.multiply(m2));
}
/* Mittelgelenk für eine Zwei-Knochen-Kette von a nach ziel, Knick in Richtung pol. Zieht ziel heran, wenn es zu weit weg ist. */
function gelenk(aus, a, ziel, l1, l2, pol) {
  a1.subVectors(ziel, a); let d = a1.length(); const max = (l1 + l2) * .995; a1.divideScalar(d || 1); if (d > max) { d = max; ziel.copy(a).addScaledVector(a1, d); } d = Math.max(d, Math.abs(l1 - l2) + .02);
  const c = klemme((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1); a2.copy(pol).addScaledVector(a1, -pol.dot(a1)).normalize();
  return aus.copy(a).addScaledVector(a1, l1 * c).addScaledVector(a2, l1 * Math.sqrt(1 - c * c));
}
const feder = (von, zu, k, dt) => von + (zu - von) * (1 - Math.exp(-k * dt));

export class Figuren {
  constructor(szene) { this.szene = szene; this.alle = new Map(); this.zeit = 0; this.boden = null; }   // boden: (x, z, vonY) => y, falls gesetzt fallen Tote darauf

  async lade(hol, waffenModell) {
    const g = await hol.loadAsync(new URL('../modelle/droide.glb', import.meta.url).href); this.vorlage = g.scene; this.waffenModell = waffenModell;
    this.clips = Object.fromEntries(g.animations.map(a => [a.name, a])); g.scene.updateMatrixWorld(true);
    const netz = g.scene.getObjectByProperty('isSkinnedMesh', true), m = netz.material; this.bilder = [m.map, m.roughnessMap, m.normalMap]; m.map.colorSpace = T.NoColorSpace;
    for (const t of this.bilder) { t.anisotropy = 4; t.needsUpdate = true; } m.dispose(); netz.name = 'netz';
    /* Ruhehaltung: Weltdrehung je Knochen und Längen der Glieder */
    this.ruhe = {}; g.scene.traverse(o => { if (o.isBone) this.ruhe[o.name] = { q: o.getWorldQuaternion(Q()), p: o.getWorldPosition(V()) }; });
    const lang = (a, b) => this.ruhe[a].p.distanceTo(this.ruhe[b].p); this.mass = { schenkel: lang('schenkelL', 'wadeL'), wade: lang('wadeL', 'fussL'), ober: lang('oberarmL', 'unterarmL'), unter: lang('unterarmL', 'handL') };
    const arm = s => { const O = this.ruhe['oberarm' + s], U = this.ruhe['unterarm' + s], H = this.ruhe['hand' + s], iO = O.q.clone().invert(), iU = U.q.clone().invert(); return { qO: O.q, qH: H.q, iU, zU: iO.clone().multiply(U.q), lO: U.p.clone().sub(O.p).normalize().applyQuaternion(iO), lU: H.p.clone().sub(U.p).normalize().applyQuaternion(iU), lang: V(s === 'R' ? 1 : -1, .08, .05) }; };
    this.arm = { L: arm('L'), R: arm('R') };
    this.flamme = flamme(); this.muendungen = {}; this.szene.add(this.flecken = flecken());
  }

  neu(id, { name, farbe, feind }) {
    let f = this.alle.get(id); if (f) this.weg(id);
    const u = { uSonne: { value: 1 }, uFarbe: { value: new T.Color(farbe) }, uGlut: { value: 1.6 }, uRand: { value: feind ? RAND[1] : RAND[0] }, uBlitz: { value: 0 }, uSchutz: { value: 0 }, uAuf: { value: 1.01 }, uZeit: { value: 0 } };
    const wurzel = new T.Group(), koerper = clone(this.vorlage), netz = koerper.getObjectByName('netz'), b = {};
    koerper.traverse(o => { if (o.isBone) b[o.name] = o; }); netz.material = lackiere(...this.bilder, u); netz.castShadow = true; netz.receiveShadow = true; netz.boundingSphere = new T.Sphere(V(0, .9, 0), 1.7);
    const figur = koerper.getObjectByName('figur'), waffe = new T.Group(), blitz = new T.Sprite(this.flamme), tafel = schild(name, farbe); blitz.visible = false; waffe.add(blitz); wurzel.add(koerper, waffe, tafel); wurzel.visible = false; this.szene.add(wurzel);
    const mischer = new T.AnimationMixer(koerper), akt = {}; for (const n in this.clips) { const a = akt[n] = mischer.clipAction(this.clips[n]); a.play(); a.weight = 0; a.timeScale = 0; }
    f = { id, u, wurzel, koerper, figur, netz, b, waffe, blitz, tafel, mischer, akt, feind: !!feind, name, farbe, lage: null, waffen: {}, art: null, stoffe: [], licht: u.uSonne,
      vv: 0, vs: 0, tempo: 0, takt: Math.random(), rueck: false, huefte: 0, rest: 0, stehBlick: 0, stand: 1, luft: 0, duck: 0, duckV: 0, fallV: 0, altY: 0, grund: undefined, dreh: -.6, neig: 0, lauf: 0, ruhig: 0, schritt: 1, umtritt: false, g: [1, 0, 0], halt: [0, 1].map(() => ({ x: 0, z: 0, ax: 0, az: 0, da: false })), versatz: Math.random(),
      frei: ['wirbel1', 'wirbel2', 'wirbel3', 'hals', 'kopf', ...['L', 'R'].flatMap(s => ['schluessel', 'oberarm', 'unterarm', 'hand', 'schenkel', 'wade', 'fuss'].map(n => n + s))].map(n => { b[n].roh = b[n].quaternion.clone(); return b[n]; }),
      stoss: 0, zuck: 0, zuckR: V(), blitzAn: 0, schutz: 0, da: 0, tot: -1, sahTot: false, todR: 0, todArt: 0, wv: V(), wd: V(), sehbar: true, tafelA: 0, rechne: 0, warte: 0, muend: V(0, 1.4, -.8) };
    this.alle.set(id, f); return f;
  }

  setze(id, s) {
    const f = this.alle.get(id); if (!f) return; const erste = !f.lage; f.lage ||= { x: 0, y: 0, z: 0, blick: 0, neig: 0, vx: 0, vz: 0, amBoden: true, sprint: false, lebt: true, schutz: 0 }; const l = f.lage;
    if (f.tot >= 0) { if (!s.lebt) f.sahTot = true; else if (f.sahTot || f.tot > 2.9) this.#auferstehen(f); else return; if (f.tot >= 0) { l.y = Math.min(l.y, s.y); return; } }
    if (!s.lebt) { if ((f.warte += 1) > 12) { this.stirb(id, [0, 0]); f.sahTot = true; } return; }
    f.warte = 0; l.x = s.x; l.y = s.y; l.z = s.z; l.blick = s.blick; l.neig = s.neig; l.vx = s.vx || 0; l.vz = s.vz || 0; l.amBoden = s.amBoden !== false; l.sprint = !!s.sprint; l.schutz = +s.schutz || 0;
    if (erste) { f.stehBlick = l.blick; f.altY = l.y; f.neig = l.neig; } if (s.waffe && s.waffe !== f.art) this.#waffe(f, s.waffe);
  }
  feuer(id) { const f = this.alle.get(id); if (!f || f.tot >= 0) return; f.stoss = Math.min(1.5, f.stoss + (f.art === 'gewehr' ? .6 : 1)); f.blitzAn = .05; f.blitz.visible = true; f.blitz.material.rotation = Math.random() * 6.28; f.ruhig = .5; }
  treffer(id) { const f = this.alle.get(id); if (!f || f.tot >= 0) return; f.u.uBlitz.value = 1; f.zuck = 1; f.zuckR.set(Math.random() - .3, Math.random() - .5, Math.random() - .5).normalize(); }
  licht(id, w) { const f = this.alle.get(id); if (f) f.licht.value = w; }
  sichtbar(id, an) { const f = this.alle.get(id); if (f) f.sehbar = !!an; }
  stirb(id, r = [0, 0]) {
    const f = this.alle.get(id); if (!f || f.tot >= 0 || !f.lage) return; f.tot = 0; f.sahTot = false; f.u.uBlitz.value = 1.3; f.blitz.visible = false; f.u.uSchutz.value = 0;
    const l = f.lage, ohne = !r[0] && !r[1], w = ohne ? (Math.random() - .5) * 2 : winkel(Math.atan2(-r[0], -r[1]) - l.blick);   // Schussrichtung im Raum der Figur, 0 = nach vorn
    f.todArt = Math.abs(w) < 1.75 ? 0 : 1; f.todR = f.todArt ? winkel(w - Math.PI) : w; f.wv.set(-Math.sin(w) * 1.2, 1.6, -Math.cos(w) * 1.2); f.wd.set(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3); f.duckV = 0; f.duck = 0;
  }
  weg(id) {
    const f = this.alle.get(id); if (!f) return; this.alle.delete(id); this.szene.remove(f.wurzel); f.mischer.stopAllAction(); f.mischer.uncacheRoot(f.koerper);
    f.netz.material.dispose(); f.netz.skeleton.dispose(); f.tafel.material.map.dispose(); f.tafel.material.dispose(); f.stoffe.forEach(m => m.dispose());
  }
  leere() { for (const id of [...this.alle.keys()]) this.weg(id); if (this.flecken) this.flecken.count = 0; }
  muendung(id, ziel) { const f = this.alle.get(id); if (!f?.lage) return ziel; return ziel.copy(f.muend).applyAxisAngle(HOCH, f.lage.blick).add(f.wurzel.position.set(f.lage.x, f.lage.y, f.lage.z)); }

  #auferstehen(f) { f.tot = -1; f.sahTot = false; f.da = 0; f.lage = null; f.figur.rotation.set(0, 0, 0); f.figur.position.set(0, 0, 0); f.vv = f.vs = f.luft = f.duck = f.duckV = f.stoss = f.zuck = 0; f.lage = { x: 0, y: 0, z: 0, blick: 0, neig: 0, vx: 0, vz: 0, amBoden: true, sprint: false, lebt: true, schutz: 0 }; f.neuDa = true; f.halt[0].da = f.halt[1].da = false; f.grund = undefined; }

  #waffe(f, art) {
    if (!HALTUNG[art]) art = 'gewehr'; if (f.art === art) return; if (f.art) f.waffen[f.art].o.visible = false; f.art = art;
    let w = f.waffen[art];
    if (!w) {
      const o = this.waffenModell(art), tausch = new Map(); o.traverse(k => { if (!k.isMesh) return; k.castShadow = true; k.frustumCulled = true; const neu = m => { if (!tausch.has(m)) { const c = m.clone(); imLicht(c, f.licht); tausch.set(m, c); f.stoffe.push(c); } return tausch.get(m); }; k.material = Array.isArray(k.material) ? k.material.map(neu) : neu(k.material); });
      w = f.waffen[art] = { o, muendung: this.muendungen[art] ||= this.#mass(o) }; f.waffe.add(o);
    }
    w.o.visible = true; f.blitz.position.copy(w.muendung); f.blitz.position.z -= .05; f.haltung = HALTUNG[art];
  }
  #mass(o) {   // Laufende: Knoten „muendung“, sonst die Mitte der vordersten Punkte
    const k = o.getObjectByName('muendung'); if (k) return k.position.clone(); o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), p = []; o.traverse(k => { if (!k.isMesh || !k.visible) return; const a = k.geometry.attributes.position, m = inv.clone().multiply(k.matrixWorld); for (let i = 0; i < a.count; i++) p.push(V().fromBufferAttribute(a, i).applyMatrix4(m)); });
    const z = p.reduce((s, v) => Math.min(s, v.z), 0), n = p.filter(v => v.z < z + .015), s = n.reduce((s, v) => s.add(v), V()); return s.divideScalar(n.length || 1).setZ(z);
  }

  bild(dt, kamera) {
    this.zeit += dt; const k = kamera.position; kamera.getWorldDirection(a4); const vx = a4.x, vy = a4.y, vz = a4.z, bildpunkt = 2 * Math.tan(kamera.fov * Math.PI / 360) / kamera.zoom / innerHeight;   // Meter je Bildpunkt in 1 m Abstand
    let n = 0;
    for (const f of this.alle.values()) {
      const l = f.lage; if (!l) continue; if (f.neuDa) { f.neuDa = false; f.stehBlick = l.blick; f.altY = l.y; }
      const u = f.u, dx = l.x - k.x, dy = l.y + 1 - k.y, dz = l.z - k.z, weit = Math.hypot(dx, dy, dz), vorn = weit < 4 || (dx * vx + dy * vy + dz * vz) / weit > .45; let auf = 0;
      if (f.tot < 0) { f.da += dt; auf = 1 - f.da / DA_DAUER; } else { f.tot += dt; auf = (f.tot - WEG) / WEG_DAUER; }
      auf = klemme(auf, 0, 1.01); u.uAuf.value = auf; const zeigen = auf < 1, w = f.wurzel; w.visible = zeigen; f.netz.castShadow = auf < .5; f.waffe.visible = f.tot < 0 ? auf < .4 : auf < .2;
      if (!zeigen) { f.tafelA = 0; continue; }
      w.position.set(l.x, l.y, l.z); w.rotation.y = l.blick;
      if (l.amBoden || f.grund === undefined || l.y < f.grund) f.grund = l.y; const hoch = l.y - f.grund;
      if (vorn && weit < 40 && n < MAX_SPIELER && hoch < 1.2) { const g = (f.tot >= 0 ? 1.5 : .95 + .15 * f.stand) * (1 - auf) * (1 - hoch * .6); this.flecken.setMatrixAt(n++, m1.makeScale(g, 1, g).setPosition(l.x, f.grund + .012, l.z)); }
      u.uZeit.value = this.zeit; u.uBlitz.value = feder(u.uBlitz.value, 0, 11, dt); f.schutz = feder(f.schutz, l.schutz && f.tot < 0 ? 1 : 0, 9, dt); u.uSchutz.value = f.schutz;
      if (f.tot >= 0) { const t = f.tot; u.uGlut.value = t > 1.5 ? 0 : 2 * (1 - t / 1.5) * (Math.sin(t * 61) * Math.sin(t * 37 + 1) > -.15 ? 1 : .08); u.uRand.value = (f.feind ? RAND[1] : RAND[0]) * Math.max(0, 1 - t / .8); } else { u.uGlut.value = 1.6; u.uRand.value = f.feind ? RAND[1] : RAND[0]; }
      if (f.blitzAn > 0) { f.blitzAn -= dt; const g = (.2 + Math.random() * .1) * (f.art === 'schrot' ? 1.5 : 1); f.blitz.scale.set(g, g, 1); } else f.blitz.visible = false;
      this.#tafel(f, dt, weit, vorn, bildpunkt);
      /* Ferne und unsichtbare Figuren seltener rechnen */
      f.rechne += dt; const takt = !vorn ? 4 : weit > 35 ? 2 : 1; if (takt > 1 && (f.n = (f.n || 0) + 1) % takt) continue;
      this.#haltung(f, Math.min(f.rechne, .1)); f.rechne = 0;
    }
    this.flecken.count = n; this.flecken.instanceMatrix.needsUpdate = n > 0;
  }
  #tafel(f, dt, weit, vorn, bildpunkt) {
    const an = f.tot < 0 && f.sehbar && vorn && (!f.feind || weit < 18) && f.da > .4; f.tafelA = feder(f.tafelA, an ? 1 : 0, an ? 10 : 16, dt); const s = f.tafel; s.visible = f.tafelA > .02; if (!s.visible) return;
    s.material.opacity = f.tafelA; const h = Math.max(weit, 2.2) * bildpunkt * klemme(innerHeight * .052, 19, 32); s.scale.set(h * s.userData.seite, h, 1); s.position.set(0, 1.93 + f.duck * -1 + h * .12, 0);
  }

  /* ---------- Haltung ---------- */
  #haltung(f, dt) {
    const l = f.lage, tot = f.tot >= 0, A = f.akt, F = f.figur, inLuft = !l.amBoden && !tot;
    if (!tot) this.#gang(f, dt, inLuft);
    /* Mischer: Gewichte und Zeiten setzen wir selbst */
    let sturz = 0, kipp = 0; if (tot) { const e = klemme(f.tot / .14, 0, 1); if (f.todArt) { kipp = e; f.stand = feder(f.stand, 1, 5, dt); } else sturz = e; }
    const still = f.stand, rest = 1 - sturz, luft = Math.max(f.luft * .85, kipp * klemme(f.tot * 1.6, .15, .45)), zeit = (a, t) => { a.time = (t % 1) * a.getClip().duration * .9999; };
    A.ruhe.weight = rest * (1 - luft) * still; zeit(A.ruhe, this.zeit * .55 + f.versatz); A.luft.weight = rest * luft; zeit(A.luft, this.zeit * .5 + f.versatz); A.sturz.weight = sturz; if (sturz) zeit(A.sturz, Math.min(.999, .12 + f.tot * 1.15));
    for (let i = 0; i < 3; i++) { const a = A[GANG[i][0]]; a.weight = rest * (1 - luft) * (1 - still) * f.g[i]; zeit(a, f.takt); }
    for (const b of f.frei) b.quaternion.copy(b.roh);   // der Mischer schreibt nur, was sich geändert hat: vorher seinen eigenen letzten Stand zurücklegen
    f.mischer.update(0); for (const b of f.frei) b.roh.copy(b.quaternion);

    f.stoss = feder(f.stoss, 0, 13, dt); f.zuck = feder(f.zuck, 0, 9, dt);
    const steh = tot ? 0 : still * (1 - luft); F.position.set(0, 0, 0); F.rotation.set(0, f.huefte, 0);
    if (tot) this.#fallen(f, dt); else F.position.y = -(f.duck + steh * .06 + f.zuck * .03 + (1 - still) * (1 - luft) * .03);
    const halt = tot ? klemme(1 - f.tot / .16, 0, 1) : 1; if (halt <= 0) return;
    const B = f.b.becken; qF.copy(F.quaternion); pB.copy(B.position).applyQuaternion(qF).add(F.position); qB.multiplyQuaternions(qF, B.quaternion);
    if (!tot) this.#beine(f, steh, mische(f.schritt, 1, still), dt);
    this.#oben(f, dt, halt, inLuft);
  }

  /* Tempo, Laufrichtung und Takt. Rückwärts läuft die Bewegung umgekehrt, seitlich drehen sich Hüfte und Schritte. */
  #gang(f, dt, inLuft) {
    const l = f.lage, s = Math.sin(l.blick), c = Math.cos(l.blick), g = f.g;
    f.vv = feder(f.vv, -s * l.vx - c * l.vz, 14, dt); f.vs = feder(f.vs, c * l.vx - s * l.vz, 14, dt); let tempo = Math.hypot(f.vv, f.vs);
    f.luft = feder(f.luft, inLuft ? 1 : 0, inLuft ? 9 : 16, dt); const vy = (l.y - f.altY) / Math.max(dt, .001); f.altY = l.y;
    if (inLuft) f.fallV = Math.min(0, vy); else { if (f.fallV < -1.5) f.duckV += klemme(-f.fallV * .42, 0, 3); f.fallV = 0; }   // Landen: Beine federn ein
    f.duckV += (-f.duck * 95 - f.duckV * 13) * dt; f.duck = klemme(f.duck + f.duckV * dt, -.04, .34);
    let hz = 0, rz = 0, quer = 0; const laeuft = tempo > .3;
    if (laeuft) {
      const a = Math.atan2(-f.vs, f.vv); if (Math.abs(a) > 1.95) f.rueck = true; else if (Math.abs(a) < 1.3) f.rueck = false;
      const r = f.rueck ? winkel(a - Math.PI) : a; hz = klemme(r * .6, -.95, .95); rz = r - hz; quer = Math.abs(Math.sin(r)); f.stehBlick = l.blick + f.huefte; f.umtritt = false;
    } else {   // im Stand bleiben die Füße stehen, bis der Oberkörper zu weit dreht, dann treten sie nach
      hz = winkel(f.stehBlick - l.blick); if (Math.abs(hz) > .8) f.umtritt = true; if (f.umtritt) { hz = feder(hz, 0, 8, dt); if (Math.abs(hz) < .08) f.umtritt = false; } hz = klemme(hz, -1.1, 1.1); f.stehBlick = l.blick + hz;
    }
    f.huefte = laeuft ? feder(f.huefte, hz, 12, dt) : hz; f.rest = feder(f.rest, rz, 12, dt);
    if (!laeuft && f.umtritt) tempo = .75; const t = tempo * (f.rueck ? .8 : 1) * (1 - .3 * quer); f.stand = feder(f.stand, klemme(1 - t / .9, 0, 1), 12, dt);
    const [ga, tr, re] = GANG; g[0] = g[1] = g[2] = 0; if (t < ga[2]) g[0] = 1; else if (t < tr[2]) g[0] = 1 - (g[1] = (t - ga[2]) / (tr[2] - ga[2])); else g[1] = 1 - (g[2] = klemme((t - tr[2]) / (re[2] - tr[2]), 0, 1));
    const meter = g[0] * ga[1] + g[1] * tr[1] + g[2] * re[1], nenn = g[0] * ga[2] + g[1] * tr[2] + g[2] * re[2]; f.schritt = klemme(Math.sqrt(tempo / nenn), .7, 1.3) * (1 - .18 * quer);   // Mehrtempo teilt sich auf Schrittweite und Takt auf
    f.takt = (f.takt + (f.rueck ? -1 : 1) * tempo / (meter * f.schritt) * dt * (1 - f.luft * .85) + 1) % 1; f.tempo = tempo;
  }

  /* Füße dorthin setzen, wo sie bei dieser Laufrichtung und Schrittweite aufkommen */
  #beine(f, steh, schritt, dt) {
    const b = f.b, tief = f.figur.position.y; q1.setFromAxisAngle(HOCH, f.rest * (1 - steh)); q1.premultiply(qF); q2.copy(qF).invert();   // q1: Laufrichtung
    for (const [os, us, fu, seite] of BEINE) {
      const S = b[os], W = b[us], U = b[fu], h = k1.copy(S.position).applyQuaternion(qB).add(pB), qS = q3.multiplyQuaternions(qB, S.quaternion), knie = k2.copy(W.position).applyQuaternion(qS).add(h), qW = q4.multiplyQuaternions(qS, W.quaternion), kn = k3.copy(U.position).applyQuaternion(qW).add(knie), qU = q5.multiplyQuaternions(qW, U.quaternion);
      a4.subVectors(kn, pB).applyQuaternion(q2);   // Knöchel im Raum der Hüfte
      const ziel = k4.set(a4.x + seite * .04 * steh, 0, seite * .12 * steh).applyQuaternion(qF); a5.set(0, 0, a4.z * schritt).applyQuaternion(q1); ziel.add(a5); ziel.x += pB.x; ziel.z += pB.z; ziel.y = kn.y - tief;
      this.#halt(f, f.halt[seite > 0 ? 1 : 0], b[seite > 0 ? 'zehenR' : 'zehenL'], kn, qU, ziel, tief, steh, dt);
      a4.set(0, 0, -.25).applyQuaternion(q1); const pol = k5.copy(knie).multiplyScalar(2).sub(h).sub(kn).multiplyScalar(2).add(a4);
      const neu = gelenk(k6, h, ziel, this.mass.schenkel, this.mass.wade, pol);
      a4.subVectors(knie, h).normalize(); a5.subVectors(neu, h).normalize(); q6.setFromUnitVectors(a4, a5); qS.premultiply(q6); qW.premultiply(q6);
      a4.subVectors(kn, knie).applyQuaternion(q6).normalize(); a5.subVectors(ziel, neu).normalize(); q6.setFromUnitVectors(a4, a5); qW.premultiply(q6);
      q6.setFromAxisAngle(HOCH, f.rest * .4 * (1 - steh) + (seite > 0 ? -.55 : -.12) * steh); qU.premultiply(q6);
      S.quaternion.copy(q6.copy(qB).invert()).multiply(qS); W.quaternion.copy(q6.copy(qS).invert()).multiply(qW); U.quaternion.copy(q6.copy(qW).invert()).multiply(qU);
    }
  }

  /* Solange die Zehen am Boden sind, bewegt sich der Fuß genau mit dem Boden, der Unterschied zur Aufnahme verteilt sich auf die Schwungphase */
  #halt(f, h, zehen, kn, qU, ziel, tief, steh, dt) {
    a4.copy(zehen.position).applyQuaternion(qU); const x = ziel.x + a4.x, z = ziel.z + a4.z, t = klemme((.08 - (kn.y + a4.y - tief)) / .045, 0, 1) * (1 - steh) * (1 - f.luft);
    if (h.da) { h.x += (-f.vs * dt - (x - h.ax)) * t; h.z += (f.vv * dt - (z - h.az)) * t; } h.da = true; h.ax = x; h.az = z;
    const k = Math.exp(-(1 - t) * 14 * dt); h.x = klemme(h.x * k, -.22, .22); h.z = klemme(h.z * k, -.22, .22); ziel.x += h.x; ziel.z += h.z;
  }

  /* Ein Glied der Kette pB/qB weiter: gewünschte Drehung gegenüber der Ruhehaltung, halt < 1 mischt zurück zur Bewegung */
  #glied(b, name, dreh, p, q, halt) {
    const o = b[name]; q6.copy(q).invert().multiply(dreh).multiply(this.ruhe[name].q); if (halt < 1) o.quaternion.slerp(q6, halt); else o.quaternion.copy(q6);
    p.add(a4.copy(o.position).applyQuaternion(q)); q.multiply(o.quaternion);
  }
  #oben(f, dt, halt, inLuft) {
    const l = f.lage, b = f.b, R = this.ruhe, H = f.haltung || HALTUNG.gewehr, renn = l.sprint && f.tempo > 5 && !inLuft && f.ruhig <= 0 && halt === 1 ? 1 : 0;
    f.ruhig -= dt; f.lauf = feder(f.lauf, renn, renn ? 7 : 16, dt); f.neig = feder(f.neig, l.neig, 25, dt); f.dreh = feder(f.dreh, mische(H.dreh, -.2, f.lauf), 10, dt);
    /* Drehungen gegenüber der Ruhehaltung: Becken, Brust, Blick */
    dB.copy(R.becken.q).invert().premultiply(qB); dA.setFromAxisAngle(QUER, f.neig);
    dK.setFromAxisAngle(QUER, f.neig * .6 - .13 - f.lauf * .16 - f.duck * .9 - (1 - f.stand) * .06 + f.stoss * .04).multiply(q1.setFromAxisAngle(HOCH, f.dreh)); if (f.zuck > .01) dK.premultiply(q1.setFromAxisAngle(f.zuckR, f.zuck * .3)); dK.slerp(dB, .1);
    const p = pB, q = qB; this.#glied(b, 'wirbel1', q1.copy(dB).slerp(dK, .35), p, q, halt); this.#glied(b, 'wirbel2', q1.copy(dB).slerp(dK, .7), p, q, halt); this.#glied(b, 'wirbel3', dK, p, q, halt);
    k1.copy(p); q5.copy(q);   // Kopf: Blickrichtung, Wange leicht zum Schaft
    this.#glied(b, 'hals', q1.copy(dK).slerp(dA, .55), k1, q5, halt); this.#glied(b, 'kopf', q1.copy(dA).multiply(q2.setFromAxisAngle(TIEFE, -.1 * (1 - f.lauf) * (H.faust ? 0 : 1))), k1, q5, halt);
    /* Waffe: hängt an der rechten Schulter und zeigt genau dahin, wohin geblickt wird; beim Sprint schräg vor der Brust */
    const W = f.waffe; sR.copy(p); qR.copy(q); this.#glied(b, 'schluesselR', dK, sR, qR, halt); sR.add(a4.copy(b.oberarmR.position).applyQuaternion(qR));
    if (f.tot < 0) {
      W.quaternion.copy(dA); if (f.lauf > .01) W.quaternion.multiply(q1.setFromAxisAngle(HOCH, .85 * f.lauf)).multiply(q2.setFromAxisAngle(QUER, -.55 * f.lauf)); if (f.stoss > .01) W.quaternion.multiply(q1.setFromAxisAngle(QUER, f.stoss * .03));
      a5.copy(H.griff); a5.z += f.stoss * .035; a5.lerp(TRAGEN, f.lauf); W.position.copy(a5.applyQuaternion(dA)).add(sR); if (f.art) f.muend.copy(f.waffen[f.art].muendung).applyQuaternion(W.quaternion).add(W.position);
    }
    this.#arm(f, 'R', sR, qR, k5.set(0, 0, 0), H.faust ? GRIFF_P : GRIFF_R, halt);
    sR.copy(p); qR.copy(q); this.#glied(b, 'schluesselL', q1.copy(dK).multiply(q2.setFromAxisAngle(HOCH, H.faust ? -.1 : -.22)), sR, qR, halt); sR.add(a4.copy(b.oberarmL.position).applyQuaternion(qR));
    this.#arm(f, 'L', sR, qR, k5.copy(H.links), H.faust ? GRIFF_F : GRIFF_L, halt);
  }
  /* Arm von der Schulter s zum Punkt an der Waffe; griff: [Handlänge, Handfläche, Abstand Handwurzel, Ellbogen] im Raum der Waffe */
  #arm(f, seite, s, qS, punkt, griff, halt) {
    const b = f.b, r = this.arm[seite], O = b['oberarm' + seite], U = b['unterarm' + seite], H = b['hand' + seite], W = f.waffe;
    const lang = k1.copy(griff[0]).applyQuaternion(W.quaternion), flach = k2.copy(griff[1]).applyQuaternion(W.quaternion), ziel = k3.copy(punkt).applyQuaternion(W.quaternion).add(W.position).addScaledVector(lang, -griff[2]).addScaledVector(flach, -griff[3]);
    const pol = k4.copy(griff[4]).applyQuaternion(q1.identity().slerp(dA, .5)), ell = gelenk(k6, s, ziel, this.mass.ober, this.mass.unter, pol);
    const qO = q3.copy(dK).multiply(r.qO); a4.copy(r.lO).applyQuaternion(qO); a5.subVectors(ell, s).normalize(); qO.premultiply(q1.setFromUnitVectors(a4, a5));
    const qU = q4.copy(qO).multiply(r.zU); a4.copy(r.lU).applyQuaternion(qU); a5.subVectors(ziel, ell).normalize(); qU.premultiply(q1.setFromUnitVectors(a4, a5));
    achsen(q5, lang, flach, r.lang, UNTEN); a4.copy(UNTEN).applyQuaternion(q5);   // Unterarm dreht sich zur Hälfte mit der Hand
    a2.copy(UNTEN).applyQuaternion(q2.copy(qU).multiply(r.iU)); a2.addScaledVector(a5, -a2.dot(a5)).normalize(); a4.addScaledVector(a5, -a4.dot(a5)).normalize(); const w = Math.atan2(a1.crossVectors(a2, a4).dot(a5), a2.dot(a4)); qU.premultiply(q1.setFromAxisAngle(a5, w * .55)); q5.multiply(r.qH);
    lege(O, q1.copy(qS).invert().multiply(qO), halt); lege(U, q1.copy(qO).invert().multiply(qU), halt); lege(H, q1.copy(qU).invert().multiply(q5), halt);
  }

  /* Sturz: nach vorn die aufgenommene Bewegung in Schussrichtung gedreht, nach hinten kippt die Figur als Ganzes um die Fersen */
  #fallen(f, dt) {
    const l = f.lage, F = f.figur, t = f.tot, y = this.boden ? this.boden(l.x, l.z, l.y + .1) : l.y; if (l.y > y) l.y = Math.max(y, l.y - (2 + 9 * t) * dt);
    if (!f.todArt) { const e = klemme(t / .45, 0, 1); F.rotation.y = f.huefte + (f.todR - f.huefte) * e * e * (3 - 2 * e); }
    else { let k = t / .75; k = k < 1 ? k * k * (.4 + .6 * k) : 1 - .06 * Math.sin(Math.min(1, (k - 1) * 3.5) * Math.PI); q1.setFromAxisAngle(a1.set(Math.cos(f.todR), 0, -Math.sin(f.todR)), k * 1.55); F.quaternion.premultiply(q1); F.position.y = .12 * k; }
    const W = f.waffe, v = f.wv; if (W.position.y > .05) { v.y -= 14 * dt; W.position.addScaledVector(v, dt); a1.copy(f.wd); const n = a1.length(); W.quaternion.premultiply(q1.setFromAxisAngle(a1.divideScalar(n), n * dt)); if (W.position.y <= .05) { W.position.y = .04; q1.setFromAxisAngle(HOCH, f.wd.x).multiply(q2.setFromAxisAngle(TIEFE, 1.5)); W.quaternion.copy(q1); } }
  }
}
const lege = (o, q, halt) => { if (halt < 1) o.quaternion.slerp(q, halt); else o.quaternion.copy(q); };
