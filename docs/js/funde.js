/* Fundstücke auf der Karte: schwebende, langsam drehende Gegenstände mit leuchtendem Bodenring. Alles Gleiche teilt sich einen Zeichenaufruf. */
import * as T from 'three';
import { mergeGeometries } from './extern/addons/utils/BufferGeometryUtils.js';

export const FUNDFARBE = { leben: '#4fe38a', panzer: '#45a6ff', granaten: '#ff8a3a', waffe: '#ffd27a' };
const mal = (g, farbe, glut = 0) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, c = new T.Color(farbe), a = new Float32Array(n * 3), e = new Float32Array(n).fill(glut); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.setAttribute('glut', new T.BufferAttribute(e, 1)); g.deleteAttribute('uv'); return g; };
const rund = (b, h, r) => { const s = new T.Shape(), x = b / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
const platte = (form, t, fase, seg = 3) => { const g = new T.ExtrudeGeometry(form, { depth: Math.max(.001, t - 2 * fase), bevelEnabled: true, bevelThickness: fase, bevelSize: fase, bevelOffset: -fase, bevelSegments: seg, curveSegments: 6 }); g.translate(0, 0, -t / 2 + fase); return g; };
const an = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

const MODELL = {
  leben() { const t = [mal(platte(rund(.46, .33, .055), .19, .022), '#e8e4d8'), mal(an(new T.BoxGeometry(.468, .012, .198), 0, .055), '#3a3d40')];
    for (const s of [1, -1]) { t.push(mal(an(platte(rund(.17, .17, .085), .012, .004, 1), 0, -.045, s * .098), '#1f8f56')); for (const [b, h] of [[.115, .036], [.036, .115]]) t.push(mal(an(platte(rund(b, h, .006), .012, .003, 1), 0, -.045, s * .104), '#a8ffd0', 1.5)); t.push(mal(an(new T.BoxGeometry(.05, .05, .014), s * .14, .055, .1), '#9da2a4')); }
    t.push(mal(an(new T.TorusGeometry(.07, .014, 8, 16, Math.PI), 0, .163), '#33363a')); return t; },
  panzer() { const s = new T.Shape(); s.moveTo(-.13, .27); s.lineTo(.13, .27); s.quadraticCurveTo(.16, .16, .235, .15); s.lineTo(.235, -.12); s.quadraticCurveTo(.2, -.25, 0, -.32); s.quadraticCurveTo(-.2, -.25, -.235, -.12); s.lineTo(-.235, .15); s.quadraticCurveTo(-.16, .16, -.13, .27);
    const i = new T.Shape(); i.moveTo(-.09, .2); i.lineTo(.09, .2); i.quadraticCurveTo(.11, .1, .17, .095); i.lineTo(.17, -.09); i.quadraticCurveTo(.14, -.18, 0, -.235); i.quadraticCurveTo(-.14, -.18, -.17, -.09); i.lineTo(-.17, .095); i.quadraticCurveTo(-.11, .1, -.09, .2);
    const t = [mal(platte(s, .085, .022), '#2b3a49')], w = new T.Shape(); w.moveTo(-.1, .05); w.lineTo(0, -.03); w.lineTo(.1, .05); w.lineTo(.1, .005); w.lineTo(0, -.075); w.lineTo(-.1, .005); for (const r of [1, -1]) { t.push(mal(an(platte(i, .03, .009), 0, 0, r * .045), '#4b6880')); for (const y of [.06, -.02]) t.push(mal(an(platte(w, .014, .004, 1), 0, y, r * .062), '#8fd0ff', 1.6)); } return t; },
  granaten() { const t = []; for (const [x, z, r] of [[-.105, 0, .12], [.105, .03, -.14]]) { const l = [[0, -.13], [.045, -.13], [.078, -.105], [.09, -.05], [.09, .03], [.074, .075], [.036, .1], [.036, .125], [0, .125]].map(p => new T.Vector2(...p)), dreh = g => an(g, x, 0, z, 0, 0, r);
      t.push(mal(dreh(new T.LatheGeometry(l, 22)), '#3f4a33')); t.push(mal(dreh(an(new T.CylinderGeometry(.0925, .0925, .018, 22, 1, true), 0, -.012)), '#ffb066', 1.8)); t.push(mal(dreh(an(new T.CylinderGeometry(.028, .034, .055, 12), 0, .15)), '#8b8f90')); t.push(mal(dreh(an(new T.BoxGeometry(.022, .15, .008), .07, .105, 0, 0, 0, .3)), '#8b8f90')); t.push(mal(dreh(an(new T.TorusGeometry(.027, .005, 6, 14), -.055, .155)), '#c9a24a')); } return t; },
};

export class Funde {
  /* liste = karte.fundorte, waffenModell(art) → Object3D, sonne(x, y, z) → 0…1 */
  constructor(szene, liste, waffenModell, sonne) {
    this.liste = liste.map((f, i) => ({ ...f, da: true, gr: 1, i })); this.zeit = 0; this.gruppe = new T.Group(); this.gruppe.name = 'funde'; szene.add(this.gruppe); this.arten = new Map();
    this.stoff = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .12 });
    this.stoff.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glut, inSonne; varying vec2 vGS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGS = vec2(glut, inSonne);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGS;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGS.x;').replace('#include <lights_fragment_end>', 'reflectedLight.directDiffuse *= vGS.y; reflectedLight.directSpecular *= vGS.y;\n#include <lights_fragment_end>'); };
    for (const art of Object.keys(MODELL)) { const hier = this.liste.filter(f => f.art === art); if (!hier.length) continue; const g = mergeGeometries(MODELL[art]()); g.scale(1.12, 1.12, 1.12); g.setAttribute('inSonne', new T.InstancedBufferAttribute(Float32Array.from(hier, f => sonne(f.x, f.y + .8, f.z)), 1));
      const m = new T.InstancedMesh(g, this.stoff, hier.length); m.frustumCulled = false; m.castShadow = true; m.name = 'fund_' + art; this.gruppe.add(m); this.arten.set(art, m); hier.forEach((f, k) => { f.k = k; f.netz = m; }); }
    for (const f of this.liste) if (!f.netz) { const m = waffenModell?.(f.art); if (!m) continue; const k = new T.Box3().setFromObject(m), mitte = k.getCenter(new T.Vector3()); m.position.sub(mitte); const h = new T.Group(); h.add(m); h.scale.setScalar(1.15); h.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.gruppe.add(h); f.ding = h; }
    this._ringe();
  }
  _ringe() {
    const s = new T.CircleGeometry(.62, 40); s.rotateX(-Math.PI / 2); const w = new T.CylinderGeometry(.44, .44, .34, 40, 1, true); w.translate(0, .17, 0); const g = mergeGeometries([s.toNonIndexed(), w.toNonIndexed()]);
    this.ring = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uZeit: { value: 0 } },
      vertexShader: 'varying vec3 vP; varying vec3 vF; varying float vA; void main() { vP = position; vF = instanceColor.rgb; vA = instanceMatrix[3].x; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vP; varying vec3 vF; varying float vA; uniform float uZeit;
void main() { float r = length(vP.xz), puls = .85 + .15 * sin(uZeit * 2.4 + vA), a = vP.y > .001 ? pow(max(1. - vP.y * 2.941, 0.), 2.6) * .16 : exp(-pow((r - .44) * 34., 2.)) + exp(-pow((r - .44) * 9., 2.)) * .32 + smoothstep(.44, 0., r) * .07;
  gl_FragColor = vec4(vF * a * puls * 1.25, 1.);
  #include <colorspace_fragment>
}` }), this.liste.length);
    const m = new T.Matrix4(), c = new T.Color(); this.liste.forEach((f, i) => { this.ring.setMatrixAt(i, m.makeTranslation(f.x, f.y + .03, f.z)); this.ring.setColorAt(i, c.set(FUNDFARBE[f.art] || FUNDFARBE.waffe)); }); this.ring.frustumCulled = false; this.ring.renderOrder = 60; this.ring.name = 'fundringe'; this.gruppe.add(this.ring);
  }
  /* Modelle der Waffen teilen ihre Geometrie mit waffen.js und werden nur ausgehängt */
  weg() { this.gruppe.removeFromParent(); for (const m of [...this.arten.values(), this.ring]) { m.geometry.dispose(); m.dispose(); } this.stoff.dispose(); this.ring.material.dispose(); }
  zeigen(i, da) { const f = this.liste[i]; if (f) f.da = da; }
  bild(dt, kamera) {
    this.zeit += dt; this.ring.material.uniforms.uZeit.value = this.zeit; let farben = false;
    for (const f of this.liste) {
      const vor = f.gr; f.gr += ((f.da ? 1 : 0) - f.gr) * Math.min(1, dt * (f.da ? 7 : 14)); if (f.gr < .004) f.gr = 0; if (f.gr > .996) f.gr = 1;
      if (vor !== f.gr || !f.farbe) { f.farbe = true; farben = true; c1.set(FUNDFARBE[f.art] || FUNDFARBE.waffe).multiplyScalar(.12 + .88 * f.gr); this.ring.setColorAt(f.i, c1); }
      const y = f.y + .82 + Math.sin(this.zeit * 1.7 + f.i * 1.3) * .055 + (1 - f.gr) * .35, d = this.zeit * .9 + f.i;
      if (f.netz) { q1.setFromAxisAngle(HOCH, d); f.netz.setMatrixAt(f.k, m1.compose(p1.set(f.x, y, f.z), q1, s1.setScalar(Math.max(f.gr, .0001)))); f.netz.instanceMatrix.needsUpdate = true; }
      else if (f.ding) { f.ding.visible = f.gr > 0; f.ding.position.set(f.x, y, f.z); f.ding.rotation.set(0, d, 0); f.ding.scale.setScalar(1.15 * Math.max(f.gr, .001)); }
    }
    if (farben) this.ring.instanceColor.needsUpdate = true;
  }
}
const HOCH = new T.Vector3(0, 1, 0), m1 = new T.Matrix4(), q1 = new T.Quaternion(), p1 = new T.Vector3(), s1 = new T.Vector3(), c1 = new T.Color();
