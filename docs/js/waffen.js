/* Waffe in der Hand: eigene Szene mit eigener Kamera, damit sie nie in Wänden steckt. Alle Bewegung kommt aus gedämpften Federn
   und kurzen Bewegungsspuren (Laden, Wurf, Repetieren), die sich addieren. Längen in Metern, Ursprung der Waffe = Pistolengriff. */
import * as THREE from 'three';
import { klemme, mische } from './konfig.js';
import { Vorrat, KACHEL as K, granateForm } from './effekte.js';

/* huefte: Ort und Drehung vor der Kamera. nah: Abstand Auge–Visier beim Zielen. links: Ort der Stützhand. stoss: Rückstoß [zurück, hoch, Kippen, Rollen], w = Eigenfrequenz der Feder.
   greif: Weg der Stützhand vom Vorderschaft zum Magazin. */
const ARTEN = {
  gewehr: { huefte: [.118, -.186, -.275, .015, .05, .02], nah: .125, links: [.006, .033, -.27], stoss: [.02, .002, .016, .02], w: 27, blitz: .16, auswurf: [.03, .125, -.07], huelse: ['#d8a545', .8], greif: [0, -.1, .165] },
  pistole: { huefte: [.105, -.142, -.40, .02, .05, .01], nah: .30, links: null, stoss: [.03, .004, .12, .03], w: 21, blitz: .15, auswurf: null, greif: [0, -.07, .02] },
  schrot: { huefte: [.128, -.212, -.215, .012, .05, .03], nah: .15, links: [.004, -.036, -.33], stoss: [.085, .008, .17, .06], w: 13.5, blitz: .28, auswurf: [.045, .1, -.2], huelse: ['#c23a26', 1.7], greif: [0, .0, .12] },
  praezision: { huefte: [.122, -.17, -.33, .015, .05, .02], nah: .07, links: [.006, -.012, -.335], stoss: [.095, .008, .12, .07], w: 12, blitz: .28, auswurf: [.03, .06, -.12], huelse: ['#d8a545', 1.5], greif: [0, -.05, .1] },
};
/* Bewegungsspuren: [Zeit 0…1, Ort x y z, Drehung x y z, Stützhand x y z, hältMagazin, Trommel in Umdrehungen] */
const g = ARTEN.gewehr.greif, s = ARTEN.schrot.greif, p = ARTEN.praezision.greif, q = ARTEN.pistole.greif;
const LADEN = {
  gewehr: [[0], [.12, -.02, .025, .015, .1, .1, -.3, g[0], g[1] * .4, g[2] * .6], [.22, -.035, .035, .03, .13, .17, -.5, ...g], [.27, -.035, .022, .03, .08, .17, -.52, ...g, 1], [.42, -.03, .045, .03, .16, .16, -.46, g[0] - .07, g[1] - .32, g[2] + .06, 1], [.52, -.03, .045, .03, .16, .16, -.46, g[0] - .07, g[1] - .32, g[2] + .06, 1], [.66, -.035, .03, .03, .11, .18, -.5, g[0], g[1] - .035, g[2] + .006, 1], [.695, -.035, .06, .028, .19, .17, -.48, ...g, 1], [.75, -.03, .034, .03, .11, .16, -.46, ...g], [.87, -.012, .012, .012, .05, .06, -.17], [.94, 0, -.012, .012, -.035, -.01, .05], [1]],
  pistole: [[0], [.16, -.035, .05, .03, .32, .22, -.38, q[0] - .03, q[1] - .1, q[2] + .03], [.25, -.04, .045, .035, .26, .24, -.42, q[0] - .05, q[1] - .24, q[2] + .08], [.45, -.04, .055, .035, .3, .24, -.42, q[0] - .05, q[1] - .26, q[2] + .08], [.62, -.04, .048, .035, .28, .24, -.42, q[0], q[1] - .02, q[2]], [.67, -.036, .082, .03, .4, .22, -.4, q[0], q[1] + .035, q[2]], [.76, -.03, .045, .03, .24, .18, -.3, 0, -.02, .01], [.86, -.01, .01, .045, .1, .05, -.08], [.92, 0, -.01, -.008, -.05, 0, .03], [1]],
  schrot: [[0], [.1, -.03, .045, .02, .18, .2, -.42, s[0], s[1] - .02, s[2]], [.17, -.03, .05, .02, .16, .22, -.5, s[0] - .06, s[1] - .2, s[2] + .06], [.26, -.03, .045, .02, .16, .22, -.5, s[0], s[1] - .03, s[2]], [.295, -.03, .066, .02, .21, .22, -.48, ...s, 0, .17], [.37, -.03, .05, .02, .16, .22, -.5, s[0] - .06, s[1] - .2, s[2] + .06, 0, .17], [.46, -.03, .045, .02, .16, .22, -.5, s[0], s[1] - .03, s[2], 0, .17], [.495, -.03, .066, .02, .21, .22, -.48, ...s, 0, .34], [.57, -.03, .05, .02, .16, .22, -.5, s[0] - .06, s[1] - .2, s[2] + .06, 0, .34], [.65, -.03, .045, .02, .16, .22, -.5, s[0], s[1] - .03, s[2], 0, .34], [.685, -.03, .066, .02, .21, .22, -.48, ...s, 0, .5], [.78, -.01, .02, .01, .08, .08, -.12, 0, 0, 0, 0, .55], [.85, 0, .012, .05, .06, .02, .06, 0, 0, .075, 0, 1.3], [.915, 0, -.01, -.02, -.05, 0, .04, 0, 0, -.012, 0, 1.9], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]],
  praezision: [[0], [.1, -.02, .03, .02, .1, .12, -.3, p[0], p[1] * .5, p[2] * .6], [.19, -.03, .04, .03, .12, .18, -.46, ...p], [.235, -.03, .026, .03, .08, .18, -.5, ...p, 1], [.37, -.03, .05, .03, .15, .17, -.44, p[0] - .07, p[1] - .3, p[2] + .05, 1], [.46, -.03, .05, .03, .15, .17, -.44, p[0] - .07, p[1] - .3, p[2] + .05, 1], [.58, -.03, .036, .03, .1, .19, -.48, p[0], p[1] - .035, p[2], 1], [.61, -.03, .062, .03, .17, .18, -.46, ...p, 1], [.68, -.02, .03, .02, .08, .1, -.3, ...p], [.77, 0, .01, .01, .04, .03, .16], [.82, .004, .012, .055, .07, .02, .24], [.88, 0, 0, -.012, -.03, 0, .1], [1]],
};
/* Durchladen nach dem Schuss (Schrot, Präzision) */
const REPETIER = { schrot: [.56, [[0], [.22], [.45, 0, -.006, .035, .05, .03, .1, 0, 0, .075, 0, .06], [.62, 0, .004, .03, .05, .03, .1, 0, 0, .075, 0, .12], [.8, 0, 0, -.018, -.045, 0, .03, 0, 0, -.01, 0, .1667], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .1667]]], praezision: [.8, [[0], [.3], [.46, .004, .006, .012, .03, .03, .2], [.6, .006, .01, .06, .08, .03, .24], [.7, .004, .006, .045, .05, .02, .22], [.82, 0, 0, -.015, -.04, 0, .08], [1]]] };
const WURF = [[0], [.2, .05, -.07, .03, -.1, -.2, -.22, -.12, -.2, .22], [.38, .065, -.095, .04, -.14, -.26, -.3, -.2, -.02, .18], [.55, .06, -.08, .03, -.1, -.22, -.25, -.1, .24, -.12], [.72, .04, -.05, .02, -.06, -.12, -.15, -.02, .06, -.3], [.86, .015, -.02, .01, -.02, -.04, -.05, -.04, -.12, .06], [1]];
const SPRINT = { lang: [-.05, -.035, .05, -.24, .66, .2], pistole: [-.02, -.03, .06, .42, .3, .12] };

/* gedämpfte Feder für n Werte, in kleinen Schritten gerechnet, damit sie auch bei Rucklern ruhig bleibt */
class Feder {
  constructor(n, w, daempf) { this.x = new Float32Array(n); this.v = new Float32Array(n); this.z = new Float32Array(n); this.w = w; this.d = daempf; }
  stoss(i, a) { this.v[i] += a * this.w * 2.2; }   // a ≈ größter Ausschlag
  bild(dt) { const n = Math.max(1, Math.ceil(dt / .007)), h = dt / n, k = this.w * this.w, c = 2 * this.d * this.w; for (let s = 0; s < n; s++) for (let i = 0; i < this.x.length; i++) { this.v[i] += (k * (this.z[i] - this.x[i]) - c * this.v[i]) * h; this.x[i] += this.v[i] * h; } }
  ruhe() { this.x.fill(0); this.v.fill(0); this.z.fill(0); }
}
const _w = new Float32Array(11);
function lies(spur, u, dazu, aus) {   // Bewegungsspur an der Stelle u, wird auf aus addiert
  let i = 1; while (i < spur.length - 1 && spur[i][0] < u) i++; const a = spur[i - 1], b = spur[i]; let t = klemme((u - a[0]) / (b[0] - a[0] || 1), 0, 1); t = t * t * (3 - 2 * t);
  for (let k = 0; k < 11; k++) { const x = a[k + 1] || 0, y = b[k + 1] || 0; aus[k] += (k === 9 ? (x && y ? 1 : 0) : x + (y - x) * t) * dazu; }
}
const glatt = (a, b, x) => { x = klemme((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/* Sonne für die Waffe dimmbar, das Mündungslicht bleibt davon frei */
function imSchatten(m, u) {
  m.onBeforeCompile = sh => { sh.uniforms.uSonne = u; sh.fragmentShader = 'uniform float uSonne;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uSonne;')); };
  m.customProgramCacheKey = () => 'waffe'; return m;
}
const PUNKT = `varying vec2 vUv; uniform float uAuf; void main(){ float r=length(vUv-.5)*2.; float a=smoothstep(.2,.1,r)*1.4+smoothstep(.07,.0,abs(r-.82))*.5+smoothstep(.9,.0,r)*.09; a=min(a,1.)*uAuf; gl_FragColor=vec4(mix(vec3(1.,.13,.03),vec3(1.,.55,.4),smoothstep(.13,.0,r))*a,a*.9); }`;
/* Blick durchs Zielfernrohr: schwarzer Rand, feines Fadenkreuz mit Teilstrichen, Leuchtpunkt */
const ROHR = `varying vec2 vUv; uniform float uAuf, uSeite; uniform vec2 uVersatz;
float strich(float d,float b){ return smoothstep(b+.0016,b,abs(d)); }
void main(){ vec2 p=(vUv-.5)*vec2(uSeite,1.); float r=length(p-uVersatz), R=.455;
  float rand=smoothstep(R-.02,R,r), hof=smoothstep(R*.55,R,r)*.5; vec2 q=abs(p); float in_=1.-smoothstep(R-.012,R,length(p));
  float k=max(strich(p.x,.0008)*step(.016,q.y),strich(p.y,.0008)*step(.016,q.x)); k=max(k,max(strich(p.x,.0042)*step(.24,q.y),strich(p.y,.0042)*step(.24,q.x)));
  float mil=.045; vec2 m=abs(fract(p/mil+.5)-.5)*mil; k=max(k,max(strich(m.x,.0008)*step(q.y,.0085)*step(.03,q.x),strich(m.y,.0008)*step(q.x,.0085)*step(.03,q.y))*step(max(q.x,q.y),.235)); k*=in_*.92;
  float punkt=smoothstep(.0046,.0026,length(p)); vec3 rot=vec3(1.,.13,.03);
  float a=max(max(rand,hof),k); vec3 f=vec3(.012)*max(rand,k)+vec3(.5,.22,.08)*smoothstep(.012,.0,abs(r-R+.012))*.35; a=max(a,punkt);
  gl_FragColor=vec4(mix(f,rot,punkt),a*uAuf); }`;
const FLAECHE = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', VOLL = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy*2.,0.,1.); }';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = new THREE.Vector3(), NULL = new THREE.Matrix4().makeScale(0, 0, 0);
const N_HUELSE = 10;
export class WaffenAnsicht {
  constructor(kamera) {
    this.haupt = kamera; this.szene = new THREE.Scene(); this.kamera = new THREE.PerspectiveCamera(55, 2, .015, 12); this.szene.add(this.kamera);
    this.sonne = new THREE.DirectionalLight(0xffd2a0, 3); this.sonne.position.set(-.6, .5, -.6); this.szene.add(this.sonne, this.sonne.target);
    this.feuerLicht = new THREE.PointLight(0xffa552, 0, 3, 1.6); this.szene.add(this.feuerLicht);
    this.arm = new THREE.Group(); this.halter = new THREE.Group(); this.arm.add(this.halter); this.szene.add(this.arm); this.uSonne = { value: 1 };
    this.art = 'gewehr'; this.waffen = {}; this.z = 0; this.zeit = 0; this.phase = 0; this.a = 0; this.warAmBoden = true; this.luft = 0; this.leuchten = 0; this.trommel = 0; this.wechsel = null; this.lad = null; this.rep = null; this.wurfT = -1;
    this.fOrt = new Feder(3, 27, .62); this.fDreh = new Feder(3, 27, .55); this.fZug = new Feder(3, 13, .72); this.fSprint = new Feder(1, 12, .85); this.fHoehe = new Feder(2, 15, .5);
    this.v = new Vorrat(48, true); this.v.netz.renderOrder = 20; this.szene.add(this.v.netz);
    const h = new THREE.CylinderGeometry(.0052, .0052, .024, 9); h.rotateX(Math.PI / 2); this.huelsen = new THREE.InstancedMesh(h, imSchatten(new THREE.MeshStandardMaterial({ metalness: .9, roughness: .28 }), this.uSonne), N_HUELSE); this.huelsen.frustumCulled = false; this.huelsen.visible = false; this.szene.add(this.huelsen); this.hI = 0;
    this.h = Array.from({ length: N_HUELSE }, (_, i) => { this.huelsen.setMatrixAt(i, NULL); this.huelsen.setColorAt(i, new THREE.Color('#d8a545')); return { t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), a: 0, b: 0, wa: 0, wb: 0, g: 1 }; });
    this.punkt = new THREE.Mesh(new THREE.PlaneGeometry(.0052, .0052), new THREE.ShaderMaterial({ vertexShader: FLAECHE, fragmentShader: PUNKT, uniforms: { uAuf: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.punkt.renderOrder = 15; this.halter.add(this.punkt);
    this.rohr = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: VOLL, fragmentShader: ROHR, uniforms: { uAuf: { value: 0 }, uSeite: { value: 2 }, uVersatz: { value: new THREE.Vector2() } }, transparent: true, depthTest: false, depthWrite: false })); this.rohr.renderOrder = 50; this.rohr.frustumCulled = false; this.rohr.visible = false; this.szene.add(this.rohr);
    this.links = new THREE.Group(); this.rechts = new THREE.Group(); this.halter.add(this.links, this.rechts);
    this.inHand = new THREE.Mesh(granateForm(), imSchatten(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .5, roughness: .45 }), this.uSonne)); this.inHand.position.set(-.012, .046, -.005); this.inHand.rotation.z = -.4; this.inHand.visible = false; this.links.add(this.inHand);
  }
  async lade(hol) {
    const datei = n => hol.loadAsync(new URL(`../modelle/waffe-${n}.glb`, import.meta.url).href), arten = Object.keys(ARTEN), [haende, ...glb] = await Promise.all([datei('haende'), ...arten.map(datei)]);
    const licht = o => o.traverse(m => { if (m.isMesh) { imSchatten(m.material, this.uSonne); m.frustumCulled = false; } });
    arten.forEach((art, i) => {
      const w = { ...ARTEN[art], netz: new THREE.Group(), teil: {} }, sz = glb[i].scene; sz.updateMatrixWorld(true); const hole = n => sz.getObjectByName(n);
      w.muendung = hole('muendung').getWorldPosition(new THREE.Vector3()); w.visier = hole('visier').getWorldPosition(new THREE.Vector3()); w.fern = hole('fern'); sz.attach(w.fern); w.fern.removeFromParent();
      for (const n of ['magazin', 'trommel']) { const o = hole(n); if (!o) continue; const g = new THREE.Group(); if (n === 'trommel') g.position.set(0, .0615, -.137); sz.add(g); g.updateMatrixWorld(true); g.attach(o); w.teil[n] = g; }
      while (sz.children.length) w.netz.add(sz.children[0]); licht(w.netz); w.netz.visible = false; this.halter.add(w.netz); this.waffen[art] = w;
    });
    licht(haende.scene); const [r, l, lp] = ['rechts', 'links', 'links-pistole'].map(n => haende.scene.getObjectByName(n)); this.rechts.add(r); this.links.add(l, lp); this.handLang = l; this.handPistole = lp; this.setze(this.art, true);
  }
  /* Waffe für fremde Figuren und Fundorte: grobes Netz, eigene Stoffe (Bilder geteilt), Knoten „muendung“ */
  modell(art) {
    const w = this.waffen[art] || this.waffen.gewehr, o = new THREE.Group(), n = w.fern.clone(), eigen = new Map(); n.traverse(m => { if (m.isMesh) { let k = eigen.get(m.material); if (!k) { k = m.material.clone(); k.onBeforeCompile = () => {}; k.customProgramCacheKey = () => ''; eigen.set(m.material, k); } m.material = k; } });
    const s = new THREE.Object3D(); s.name = 'muendung'; s.position.copy(w.muendung); o.add(n, s); o.name = 'waffe-' + art; o.userData.muendung = s; return o;
  }
  _zeige(art) { this.art = art; const w = this.waffen[art]; for (const a in this.waffen) this.waffen[a].netz.visible = a === art; this.fOrt.w = this.fDreh.w = w.w; this.handLang.visible = art !== 'pistole'; this.handPistole.visible = art === 'pistole'; this.lad = this.rep = null; this.trommel = 0; }
  setze(art, sofort = false) { if (!this.waffen[art]) { this.art = art; return; } this.lad = this.rep = null; this.wurfT = -1; if (sofort) { this.wechsel = null; this.fOrt.ruhe(); this.fDreh.ruhe(); this._zeige(art); } else this.wechsel = { t: 0, art }; }
  zoom(z) { this.z = z; }
  licht(v) { this.uSonne.value = v; }
  sichtbar(b) { this.szene.visible = b; }
  laden(dauer) { this.rep = null; this.lad = { t: 0, dauer, spur: LADEN[this.art] }; }
  wurf() { this.wurfT = 0; }
  get imRohr() { return this.art === 'praezision' && this.e > .86; }
  feuer() {
    const w = this.waffen[this.art]; if (!w) return; const [zurueck, hoch, kipp, roll] = w.stoss, e = this.e || 0, a = 1 - .45 * e, b = 1 - .72 * e, zu = Math.random() * 2 - 1;
    this.fOrt.stoss(2, zurueck * a); this.fOrt.stoss(1, hoch * b); this.fOrt.stoss(0, zu * .003 * a); this.fDreh.stoss(0, kipp * b); this.fDreh.stoss(1, zu * kipp * .22 * b); this.fDreh.stoss(2, (zu * .5 + .5) * roll * b);
    if (REPETIER[this.art]) this.rep = { t: 0, dauer: REPETIER[this.art][0], spur: REPETIER[this.art][1] }; this.lad = null;
    this.arm.updateMatrixWorld(true); this.halter.localToWorld(_v.copy(w.muendung)); _f.set(0, 0, -1).transformDirection(this.halter.matrixWorld); _r.set(1, 0, 0).applyQuaternion(this.arm.quaternion); _o.set(0, 1, 0).applyQuaternion(this.arm.quaternion);
    const v = this.v, g = w.blitz * (.85 + Math.random() * .35) * (1 - .35 * e), rohr = this.imRohr;
    if (!rohr) {
      this.leuchten = 1; this.feuerLicht.position.copy(_v).addScaledVector(_f, -.05).addScaledVector(_o, .05); const lang = g * 2.6, dreh = Math.random() * 6.28;
      v.neu(_v.x + _f.x * .02, _v.y + _f.y * .02, _v.z + _f.z * .02, 0, 0, 0, .055, g * .82, g * 1.15, dreh, 0, Math.random() < .5 ? K.blitz : K.blitz2, 0, 0, -1e3, 3.4, 1.3, .3, 1, 0, 1, 0, 0);
      v.neu(_v.x, _v.y, _v.z, _f.x * lang, _f.y * lang, _f.z * lang, .05, g * .42, 1e4, lang, 0, K.flamme, 0, 0, -1e3, 3.2, 1.15, .24, 1, 3, 1, 0, 0);
      v.neu(_v.x, _v.y, _v.z, 0, 0, 0, .075, g * 3.2, g * 3.6, 0, 0, K.schein, 0, 0, -1e3, 1.1, .4, .09, .6, 0, 1, 0, 0);
      for (let i = 0, n = REPETIER[this.art] ? 5 : 1; i < n; i++) { const t = 2 + Math.random() * 4; v.neu(_v.x, _v.y, _v.z, (_f.x + (Math.random() - .5) * .5) * t, (_f.y + (Math.random() - .5) * .5) * t, (_f.z + (Math.random() - .5) * .5) * t, .1 + Math.random() * .16, .0022, .012, 0, 0, K.strich, 6, 1, -1e3, 5, 2.4, .7, 1, 1, 1, 0, 0); }
    }
    for (let i = 0, n = rohr ? 0 : REPETIER[this.art] ? 4 : 1; i < n; i++) v.neu(_v.x, _v.y, _v.z, _f.x * (.5 + i * .35), _f.y * (.5 + i * .35) + .16, _f.z * (.5 + i * .35), .55 + Math.random() * .5, g * .22, g * (1.1 + i * .3), Math.random() * 6.28, (Math.random() - .5) * 1.4, Math.random() * 4 | 0, -.25, 3.2, -1e3, .34, .31, .28, REPETIER[this.art] ? .26 : .13, 0, 0, 0, 1, .02);
    if (w.auswurf && !rohr) {
      const h = this.h[this.hI]; this.huelsen.setColorAt(this.hI, h.f ||= new THREE.Color().set(w.huelse[0])); h.f.set(w.huelse[0]); this.huelsen.setColorAt(this.hI, h.f); this.huelsen.instanceColor.needsUpdate = true; this.hI = (this.hI + 1) % N_HUELSE;
      h.t = .8; h.g = w.huelse[1]; h.warte = REPETIER[this.art] ? REPETIER[this.art][0] * .5 : 0; h.art = this.art; h.neu = true;
    }
  }
  _huelsen(dt) {
    let da = false; for (let i = 0; i < N_HUELSE; i++) {
      const h = this.h[i]; if (h.t <= 0) continue; da = true; if (h.warte > 0) { h.warte -= dt; continue; }
      if (h.neu) { h.neu = false; this.halter.localToWorld(h.p.fromArray(this.waffen[h.art].auswurf)); _r.set(1, 0, 0).applyQuaternion(this.arm.quaternion); _o.set(0, 1, 0).applyQuaternion(this.arm.quaternion); _f.set(0, 0, 1).applyQuaternion(this.arm.quaternion); const z = Math.random(); h.v.copy(_r).multiplyScalar(1.1 + z * .5).addScaledVector(_o, 1.25 + Math.random() * .5).addScaledVector(_f, .25 + z * .3); h.a = z * 3; h.b = 0; h.wa = 14 + z * 16; h.wb = 9 + z * 8; }
      h.t -= dt; h.v.y -= 7.5 * dt; h.p.addScaledVector(h.v, dt); h.a += h.wa * dt; h.b += h.wb * dt; if (h.t <= 0) { this.huelsen.setMatrixAt(i, NULL); continue; }
      this.huelsen.setMatrixAt(i, _m.compose(h.p, _q.setFromEuler(_e.set(h.a, h.b, 0)), _s.setScalar(h.g)));
    } if (da) this.huelsen.instanceMatrix.needsUpdate = true; this.huelsen.visible = da;
  }
  bild(dt, { tempo = 0, amBoden = true, sprint = false, dBlick = 0, dNeig = 0 } = {}) {
    dt = Math.min(dt, .1); const H = this.haupt; H.getWorldQuaternion(this.arm.quaternion); this.kamera.quaternion.copy(this.arm.quaternion); if (this.kamera.aspect !== H.aspect) { this.kamera.aspect = H.aspect; this.kamera.updateProjectionMatrix(); }
    const w = this.waffen[this.art]; if (!w || !dt) return; this.zeit += dt; const t = this.zeit, e = this.e = glatt(0, 1, this.z), fest = 1 - e, k = this.halter;
    /* Wechsel: alte nach unten weg, neue hoch */
    let weg = 0; if (this.wechsel) { const c = this.wechsel; c.t += dt; if (c.t > .13 && c.art) { this._zeige(c.art); c.art = null; this.fDreh.x[0] = -.5; this.fDreh.x[2] = .25; this.fOrt.w = this.fDreh.w = 17; } weg = c.art ? glatt(0, .13, c.t) : 1 - glatt(.13, .33, c.t); if (c.t > .36) { this.wechsel = null; this.fOrt.w = this.fDreh.w = this.waffen[this.art].w; } }
    const W = this.waffen[this.art];
    /* Bewegungsspuren */
    _w.fill(0); if (this.lad) { this.lad.t += dt; const u = this.lad.t / this.lad.dauer; lies(this.lad.spur, Math.min(u, 1), 1, _w); if (u >= 1) this.lad = null; }
    if (this.rep) { this.rep.t += dt; const u = this.rep.t / this.rep.dauer; lies(this.rep.spur, Math.min(u, 1), this.imRohr ? 0 : 1 - .5 * e, _w); if (u >= 1) { this.rep = null; if (this.art === 'schrot') { this.trommel += 1 / 6; _w[10] = 0; } } }
    const wirft = this.wurfT >= 0; if (wirft) { this.wurfT += dt / .62; lies(WURF, Math.min(this.wurfT, 1), 1, _w); if (this.wurfT >= 1) this.wurfT = -1; }
    /* Federn */
    const beschaeftigt = this.lad || wirft || this.wechsel; this.fSprint.z[0] = sprint && !beschaeftigt ? 1 : 0; this.fSprint.bild(dt); this.fOrt.bild(dt); this.fDreh.bild(dt);
    const r = klemme(dBlick / dt, -7, 7), n = klemme(dNeig / dt, -5, 5), ruhig = 1 - .75 * e; this.fZug.z[0] = r * .0135 * ruhig; this.fZug.z[1] = n * .0125 * ruhig; this.fZug.z[2] = r * .016 * ruhig; this.fZug.bild(dt);
    if (amBoden !== this.warAmBoden) { if (amBoden) { this.fHoehe.stoss(0, -klemme(this.luft * .075, .012, .055) * (1 - .5 * e)); this.fHoehe.stoss(1, -klemme(this.luft * .14, .02, .1) * ruhig); } else { this.fHoehe.stoss(0, -.012); this.fHoehe.stoss(1, .03 * ruhig); } this.warAmBoden = amBoden; } this.luft = amBoden ? 0 : this.luft + dt; this.fHoehe.z[0] = amBoden ? 0 : .01 * fest; this.fHoehe.z[1] = amBoden ? 0 : -.035 * ruhig; this.fHoehe.bild(dt);
    /* Atmen und Schritte */
    this.a += (klemme(tempo / 4.7, 0, 1.5) - this.a) * Math.min(1, dt * 9); if (this.a > .02) this.phase += Math.PI * (1.15 + .3 * tempo) * dt; const S = this.fSprint.x[0], a = this.a * (1 - .86 * e) * (1 + S * .9), ph = this.phase, atem = 1 - .62 * e;
    const x = Math.sin(ph) * .0085 * a + Math.sin(t * .9) * .0011 * atem, y = -(Math.abs(Math.sin(ph)) ** 1.5) * .0105 * a + .004 * a + Math.sin(t * 1.55) * .0019 * atem, sp = this.art === 'pistole' ? SPRINT.pistole : SPRINT.lang, hu = W.huefte;
    const F = this.fOrt.x, D = this.fDreh.x, Zg = this.fZug.x, schmal = klemme((this.kamera.aspect - .45) / 1.1, .35, 1);   // hochkant rückt die Waffe zur Mitte
    k.position.set(mische(hu[0] * schmal, -W.visier.x, e) + x + F[0] + _w[0] + S * sp[0] + Zg[0] * .55, mische(hu[1], -W.visier.y, e) + y + F[1] + _w[1] + S * sp[1] - Zg[1] * .4 + this.fHoehe.x[0] - weg * .3, mische(hu[2], -W.nah - W.visier.z, e) + F[2] + _w[2] + S * sp[2]);
    k.rotation.set(hu[3] * fest + D[0] + _w[3] + S * sp[3] - Zg[1] + this.fHoehe.x[1] - weg * .75 + Math.sin(t * 1.55 + .7) * .0025 * atem + Math.abs(Math.cos(ph)) * .006 * a, hu[4] * fest + D[1] + _w[4] + S * sp[4] - Zg[0] + Math.cos(ph) * .009 * a, hu[5] * fest + D[2] + _w[5] + S * sp[5] + Zg[2] * .9 + Math.sin(ph) * .014 * a + weg * .3, 'YXZ');
    if (e > 0) { _v.copy(W.visier).applyEuler(k.rotation).sub(W.visier); k.position.addScaledVector(_v, -e * .85); }   // Visier bleibt beim Kippen vor dem Auge
    /* Teile und Hände */
    if (W.teil.magazin) { const an = _w[9] > .5, m = W.teil.magazin.position; if (an) m.set(_w[6] - W.greif[0], _w[7] - W.greif[1], _w[8] - W.greif[2]); else m.set(0, 0, 0); } if (W.teil.trommel) W.teil.trommel.rotation.x = -(this.trommel + _w[10]) * Math.PI * 2;
    const L = W.links; if (L) this.links.position.set(L[0] + _w[6], L[1] + _w[7], L[2] + _w[8]); else { this.handLang.visible = wirft; this.handPistole.visible = !wirft; if (wirft) this.links.position.set(-.05 + _w[6], -.02 + _w[7], -.06 + _w[8]); else this.links.position.set(_w[6], _w[7], _w[8]); } this.inHand.visible = wirft && this.wurfT < .6 && this.wurfT > .12;
    /* Visierpunkt: liegt wie echt auf der Achse der Waffe, wandert also bei Schieflage über das Glas */
    this.arm.updateMatrixWorld(true); const u = this.punkt.material.uniforms.uAuf, R = this.rohr.material.uniforms; if (this.art === 'gewehr' || this.art === 'schrot') { k.worldToLocal(_v2.set(0, 0, 0)); const dx = _v2.x - W.visier.x, dy = _v2.y - W.visier.y; this.punkt.position.set(_v2.x, _v2.y, W.visier.z + .001); u.value = glatt(.25, .9, e) * glatt(.0125, .008, Math.hypot(dx, dy)); } else u.value = 0; this.punkt.visible = u.value > .01;
    const rohr = this.art === 'praezision' ? glatt(.72, .97, e) : 0; this.rohr.visible = rohr > 0; if (rohr) { R.uAuf.value = rohr; R.uSeite.value = this.kamera.aspect; R.uVersatz.value.set(klemme(-Zg[0] * .9 - D[1] * .8, -.12, .12), klemme(-Zg[1] * .9 + D[0] * .9 + y * 1.5, -.12, .12)); } k.visible = !this.imRohr;
    this._huelsen(dt); this.leuchten = Math.max(0, this.leuchten - dt * 15); this.feuerLicht.intensity = this.leuchten * this.leuchten * W.blitz * 9; this.v.bild();
  }
  /* Mündung in Weltrichtung relativ zur Hauptkamera, so verschoben, dass sie im Hauptbild an derselben Stelle liegt wie hier gezeichnet */
  muendung(ziel) {
    const w = this.waffen[this.art]; if (!w || this.imRohr) return ziel.set(0, -.07, -.7).applyQuaternion(this.arm.quaternion); const f = Math.tan((this.haupt.fov || 60) * Math.PI / 360) / Math.tan(this.kamera.fov * Math.PI / 360);
    ziel.copy(w.muendung).applyMatrix4(this.halter.matrix); ziel.x *= f; ziel.y *= f; return ziel.applyQuaternion(this.arm.quaternion);
  }
}
