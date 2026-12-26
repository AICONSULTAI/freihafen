/* Material der festen Welt: Streulicht aus der Lichtkarte, Sonne nur als Glanz und als Schatten der bewegten Figuren,
   Spiegelung aus einer einmal aufgenommenen Würfelkarte des Hofs, nasser Boden mit Pfützen. */
import * as T from 'three';
import { rauschTextur, dunstGLSL, LICHT } from './himmel.js';

export const gemeinsam = { uHof: { value: null }, uRausch: { value: rauschTextur() }, uGrund: { value: null }, uZeit: { value: 0 }, uGuete: { value: 2 }, uHofStaerke: { value: 1 } };
const n = T.ShaderChunk.lights_fragment_begin, a = n.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = n.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
const f = x => { const s = (+x).toFixed(4); return s; };

/* Sonnenanteil der Lichtkarte: Himmelslicht und Abprall haben höchstens KALT mal so viel Blau wie Rot fehlt, der Rest ist Sonne */
const licht = `
#ifdef USE_LIGHTMAP
  vec3 festLicht = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity, himmelTeil = festLicht; vec3 gN = inverseTransformDirection(nonPerturbedNormal, viewMatrix), wN = inverseTransformDirection(geometryNormal, viewMatrix); float anteil = 0.;
  #if ( NUM_DIR_LIGHTS > 0 )
  { directLight.direction = directionalLights[0].direction; directLight.color = directionalLights[0].color; directLight.visible = true;
    float ndl = saturate(dot(nonPerturbedNormal, directLight.direction)); vec3 voll = directLight.color * ndl;
    anteil = ndl < .01 ? 0. : smoothstep(.10, .92, (festLicht.r - festLicht.b * uKalt) / max(voll.r - voll.b * uKalt, .001));
    float hell = anteil;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if (anteil > .03 && receiveShadow) hell *= getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    himmelTeil = max(festLicht - voll * anteil, festLicht * .12);
    float nl = saturate(dot(geometryNormal, directLight.direction));
    festLicht = himmelTeil * clamp((1.25 + wN.y) / (1.25 + gN.y), .6, 1.5) + directLight.color * min(nl, ndl * 2.6 + .05) * hell;
    if (hell > .01) reflectedLight.directSpecular += nl * hell * directLight.color * min(BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material), vec3(uGlanzMax));
  }
  #endif
  float offen = smoothstep(.015, .42, dot(himmelTeil, vec3(.3333)) / uOffen);
#else
  float offen = mix(1., .16, innen);
`;
const maps = `
#if defined( RE_IndirectDiffuse )
  #ifdef USE_LIGHTMAP
    irradiance += festLicht;
  #elif defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
    irradiance += getIBLIrradiance( geometryNormal ) * offen;
  #endif
#endif
#if defined( RE_IndirectSpecular )
  radiance += hofBild(vWelt, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness, pfuetze) * offen * uHofStaerke;
#endif`;
const kopf = boden => `
varying vec3 vWelt; uniform samplerCube uHof; uniform sampler2D uRausch, uGrund; uniform float uZeit, uGuete, uHofStaerke, uKalt, uOffen, uGlanzMax;
float innen, pfuetze;
#ifndef USE_FOG
${dunstGLSL()}
#endif
/* Würfelkarte auf die Containerwände ringsum bezogen (x ±32, z 22, nach Norden offen), darüber unendlich fern */
vec3 hofBild(vec3 p, vec3 r, float rauh, float genau) {
  vec3 m = vec3(0., 2.2, -3.); float tx = (sign(r.x) * 32. - p.x) / (abs(r.x) > 1e-4 ? r.x : 1e-4), tz = r.z > 1e-4 ? (22. - p.z) / r.z : 1e4, t = min(tx, tz); vec3 h = p + r * t;
  float w = smoothstep(11., 6.5, h.y) * smoothstep(-26., -19., h.z) * step(0., r.y + .3); vec3 q = normalize(mix(r, normalize(h - m), w));
  vec3 c = textureLod(uHof, q, rauh * (1.75 - .75 * rauh) * 6.5).rgb;
  ${boden ? `/* Pfützen: nahe Container und Hallenwände aus der Höhenkarte des Hofs dazuspiegeln */
  if (genau > .35 && uGuete > 1.5 && r.y > .004) { vec2 k = vec2(1. / 72., 1. / 50.); float s = .35, vor = 0.; for (int i = 0; i < 15; i++) { vec3 o = p + r * s; vec4 g = textureLod(uGrund, (o.xz + vec2(36., 24.)) * k, 0.); if (o.y > 9.) break;
      if (g.a * 10. > o.y + .02) { float l = vor, u = s; for (int j = 0; j < 3; j++) { float y = .5 * (l + u); o = p + r * y; vec4 e = textureLod(uGrund, (o.xz + vec2(36., 24.)) * k, 0.); if (e.a * 10. > o.y + .02) { u = y; g = e; } else l = y; }
        float ab = max(-dot(r.xz, SONNE.xz), 0.); vec3 wand = g.rgb * g.rgb * (vec3(.36, .37, .40) + vec3(.95, .60, .32) * ab * smoothstep(.0, 2.5, o.y)); c = mix(c, wand, .92 * smoothstep(36., 24., u)); break; }
      vor = s; s = s * 1.34 + .12; } }` : ''}
  return c; }`;

/* roh: MeshStandardMaterial aus der Weltdatei. o.karte = Lichtkarte, o.staerke = Faktor darauf (→ Bestrahlung), o.kalt = Rot je Blau im Himmelslicht, o.offen = mittlere Bestrahlung unter freiem Himmel */
export function festerStoff(roh, o) {
  const boden = roh.name.startsWith('boden'), m = roh; if (o.karte) { m.lightMap = o.karte; m.lightMapIntensity = o.staerke; }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, gemeinsam, { uKalt: { value: o.kalt ?? .75 }, uOffen: { value: o.offen ?? 1 }, uGlanzMax: { value: boden ? 9 : 5 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWelt;').replace('#include <project_vertex>', '#include <project_vertex>\nvWelt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', kopf(boden) + '\nvoid main() {\ninnen = smoothstep(11.2, 10.8, abs(vWelt.x)) * smoothstep(9.8, 10.6, vWelt.z) * smoothstep(6.3, 5.9, vWelt.y); pfuetze = 0.;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (boden ? nass : alt))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (boden ? 'material.specularColor = mix(material.specularColor, vec3(.11), pfuetze); material.specularColorBlended = mix(material.specularColorBlended, vec3(.11), pfuetze);' : ''))
      .replace('#include <lights_fragment_begin>', n.slice(0, a) + licht + n.slice(a, b) + '#endif\n' + n.slice(b))
      .replace('#include <lights_fragment_maps>', maps);
  };
  m.customProgramCacheKey = () => 'fest' + (boden ? 'nass' : ''); return m;
}
const alt = `{ vec4 g = texture2D(uRausch, vec2(vWelt.x + vWelt.z, vWelt.y * 1.3) * .07); diffuseColor.rgb *= .90 + .20 * g.r; roughnessFactor = clamp(roughnessFactor + (g.g - .5) * .16, .05, 1.); }`;
const nass = `{ vec4 g = texture2D(uRausch, vWelt.xz * .0293), k = texture2D(uRausch, vWelt.xz * .1571 + .37);
  float trocken = max(innen, smoothstep(-.02, -.10, vWelt.y)), h = g.r * .60 + k.r * .24 + k.g * .10 + (texture2D(uRausch, vWelt.xz * .71).r - .5) * .09;
  float feucht = smoothstep(.36, .56, h) * (1. - trocken); pfuetze = smoothstep(.520, .585, h) * (1. - trocken) * smoothstep(.8, .95, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y);
  diffuseColor.rgb *= (.80 + .40 * g.a) * (.90 + .20 * k.b); diffuseColor.rgb *= mix(vec3(1.), vec3(.50, .52, .55), feucht); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.42, .43, .42), pfuetze);
  roughnessFactor = mix(clamp(roughnessFactor * (.92 + .16 * k.g), .3, 1.), .36 + .16 * k.g, feucht * .85); roughnessFactor = mix(roughnessFactor, .045, pfuetze);
  /* ein Hauch Wind auf dem Wasser */
  vec2 w = (texture2D(uRausch, vWelt.xz * .55 + uZeit * vec2(.021, .013)).gb - .5) * .035 + (texture2D(uRausch, vWelt.zx * .41 - uZeit * vec2(.017, .011)).gb - .5) * .03;
  vec3 eben = normalize(nonPerturbedNormal + (viewMatrix * vec4(w.x, 0., w.y, 0.)).xyz * .55); normal = normalize(mix(normal, eben, max(pfuetze, feucht * .35))); }`;

/* Draufsicht des Hofs für die Pfützenspiegelung: RGB = Farbe (Wurzel), A = Höhe / 10 m */
export function grundKarte(karte, farben) {
  const B = 288, H = 200, k = B / 72, eine = () => { const c = document.createElement('canvas'); c.width = B; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, B, H); return x; }, cf = eine(), ch = eine();
  const oben = q => q.y + q.h, gut = karte.koerper.filter(q => q.form === 'quader' && !['unsichtbar', 'dach', 'oberlicht', 'steg', 'podest', 'offendach'].includes(q.art) && !(q.art === 'hallenwand' && q.y > 1)).sort((u, v) => oben(u) - oben(v));
  for (const x of [cf, ch]) for (const q of gut) { x.save(); x.translate((q.x + 36) * k, (q.z + 24) * k); x.rotate(-q.dreh); const c = new T.Color(farben[q.farbe] || farben[q.art] || '#77736c'); c.convertSRGBToLinear();
    x.fillStyle = x === ch ? `rgb(${Array(3).fill(Math.min(255, Math.round(oben(q) * 25.5)))})` : `rgb(${[c.r, c.g, c.b].map(w => Math.round(Math.sqrt(w) * 255))})`; x.fillRect(-q.b / 2 * k, -q.t / 2 * k, q.b * k, q.t * k); x.restore(); }
  const p = cf.getImageData(0, 0, B, H).data, h = ch.getImageData(0, 0, B, H).data; for (let i = 0; i < p.length; i += 4) p[i + 3] = h[i];
  const t = new T.DataTexture(new Uint8Array(p.buffer), B, H); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
}
