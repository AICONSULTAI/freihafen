/* Material der festen Welt: Streulicht aus der Lichtkarte, Sonne nur als Glanz und als Schatten der bewegten Figuren,
   Spiegelung aus einer einmal aufgenommenen Würfelkarte des Hofs, nasser Boden mit Pfützen. */
import * as T from 'three';
import { rauschTextur, dunstGLSL, innenGLSL, LICHT } from './himmel.js';

export const gemeinsam = { uHof: { value: null }, uRausch: { value: rauschTextur() }, uGrund: { value: null }, uZeit: { value: 0 }, uGuete: { value: 2 }, uHofStaerke: { value: 1 },
  uGrundOrt: { value: new T.Vector4(-36, -24, 1 / 72, 1 / 50) }, uLampe: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 1)) }, uLampeF: { value: Array.from({ length: 6 }, () => new T.Vector3()) } };
const n = T.ShaderChunk.lights_fragment_begin, p0 = n.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), a = n.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = n.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
const f = x => (+x).toFixed(4), v3 = a => `vec3(${a.map(f)})`;

/* teilen: Sonnenanteil der Lichtkarte über die Farbe herausrechnen (uTrennung ist auf dem Himmelslicht null, in der Sonne groß), damit Figuren Schatten werfen und die Sonne glänzt. Sonst gilt die Lichtkarte, wie sie ist. Lampen überspringt die feste Welt immer. */
const licht = () => `
#ifdef USE_LIGHTMAP
  vec3 festLicht = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity, himmelTeil = festLicht; vec3 gN = inverseTransformDirection(nonPerturbedNormal, viewMatrix), wN = inverseTransformDirection(geometryNormal, viewMatrix); float anteil = 0.;
  ${LICHT.teilen ? `#if ( NUM_DIR_LIGHTS > 0 )
  { directLight.direction = directionalLights[0].direction; directLight.color = directionalLights[0].color; directLight.visible = true;
    float ndl = saturate(dot(nonPerturbedNormal, directLight.direction)); vec3 voll = uVoll * ndl;
    anteil = ndl < .01 ? 0. : smoothstep(.10, .92, dot(festLicht, uTrennung) / max(dot(voll, uTrennung), .001));
    float hell = anteil;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if (anteil > .03 && receiveShadow) hell *= getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    himmelTeil = max(festLicht - voll * anteil, festLicht * .12);
    float nl = saturate(dot(geometryNormal, directLight.direction)); directLight.color *= ${v3(LICHT.sonnenton)};
    festLicht = (himmelTeil * ${f(LICHT.heben)} + ${v3(LICHT.fuell)}) * clamp((1.25 + wN.y) / (1.25 + gN.y), .6, 1.5) + directLight.color * min(nl, ndl * 2.6 + .05) * hell;
    if (hell > .01) reflectedLight.directSpecular += nl * hell * directLight.color * min(BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material), vec3(uGlanzMax));
  }
  #endif` : `festLicht = (festLicht + ${v3(LICHT.fuell.map(x => x * .5))}) * clamp((1.25 + wN.y) / (1.25 + gN.y), .6, 1.5);`}
  float offen = smoothstep(.015, .42, dot(himmelTeil, vec3(.3333)) / uOffen);
#else
  float offen = mix(1., .16, innen);
`;
const maps = boden => `
#if defined( RE_IndirectDiffuse )
  #ifdef USE_LIGHTMAP
    irradiance += festLicht;
  #elif defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
    irradiance += getIBLIrradiance( geometryNormal ) * mix(1.8, .75, innen);
  #endif
#endif
#if defined( RE_IndirectSpecular )
  radiance += hofBild(vWelt, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness, pfuetze) * offen * uHofStaerke;
  ${boden && LICHT.lampen.length && LICHT.nass ? 'reflectedLight.directSpecular += lampenGlanz(vWelt, normalize(cameraPosition - vWelt), inverseTransformDirection(normal, viewMatrix), material.roughness) * nassHier;' : ''}
#endif`;
/* Helligkeit der gespiegelten Wände: Streulicht und Sonne, am Hafen gemessen */
const kopf = boden => { const g = LICHT.mond || !LICHT.teilen ? Math.max(...LICHT.kuehl, ...LICHT.warm) : 0, wand = g ? [LICHT.kuehl.map((x, i) => (x + LICHT.warm[i]) * .4), LICHT.sonne.map(x => x * .2)] : [[.36, .37, .40], LICHT.sonne[0] === 4.6 ? [.95, .60, .32] : LICHT.sonne.map(x => x * .2)]; return `
varying vec3 vWelt; uniform samplerCube uHof; uniform sampler2D uRausch, uGrund; uniform vec3 uVoll; uniform vec3 uTrennung; uniform vec4 uGrundOrt, uLampe[6]; uniform vec3 uLampeF[6]; uniform float uZeit, uGuete, uHofStaerke, uOffen, uGlanzMax;
float innen, pfuetze, nassHier = 0.; vec3 ebenN;
${innenGLSL()}
#ifndef USE_FOG
${dunstGLSL()}
#endif
/* Lampen im nassen Boden: Glanz am halben Winkel, im flachen Blick von selbst lang gezogen */
vec3 lampenGlanz(vec3 p, vec3 v, vec3 n, float rauh) { vec3 s = vec3(0.); float a = rauh * rauh, a2 = a * a;
  for (int i = 0; i < 6; i++) { vec3 L = uLampe[i].xyz - p; float d2 = dot(L, L), fen = clamp(1. - d2 * d2 * uLampe[i].w, 0., 1.); L *= inversesqrt(d2); vec3 h = normalize(L + v); float nh = max(dot(n, h), 0.), lh = max(dot(L, h), .0), q = nh * nh * (a2 - 1.) + 1.;
    s += uLampeF[i] * (fen * fen / (d2 + 1.) * max(dot(n, L), 0.) * (.05 + .95 * pow(1. - lh, 5.)) * min(a2 / (q * q * max(.1, lh * lh) * (4. * rauh + 2.)), 40.)); }
  return s; }
/* Würfelkarte auf die Wände ringsum bezogen, darüber unendlich fern; zum Wasser hin offen */
vec3 hofBild(vec3 p, vec3 r, float rauh, float genau) {
  vec3 m = ${v3(LICHT.spiegel.ort)}; float tx = ((r.x > 0. ? ${f(LICHT.spiegel.kasten[1])} : ${f(LICHT.spiegel.kasten[0])}) - p.x) / (abs(r.x) > 1e-4 ? r.x : 1e-4), tz = ((r.z > 0. ? ${f(LICHT.spiegel.kasten[3])} : ${f(LICHT.spiegel.kasten[2])}) - p.z) / (abs(r.z) > 1e-4 ? r.z : 1e-4), t = max(min(tx, tz), 0.); vec3 h = p + r * t;
  float w = smoothstep(11., 6.5, h.y) * ${LICHT.offenBei == null ? '1.' : `smoothstep(${f(LICHT.offenBei - 5.6)}, ${f(LICHT.offenBei + 1.4)}, h.z)`} * step(0., r.y + .3); vec3 q = normalize(mix(r, normalize(h - m), w));
  vec3 c = textureLod(uHof, q, rauh * (1.75 - .75 * rauh) * 6.5).rgb;${boden && LICHT.nass ? ' float flach = pow(1. - clamp(r.y, 0., 1.), 3.);   // Pfützen: steil von oben dunkles, graues Wasser, nur flach spiegelt es Farbe' : ''}
  ${boden && LICHT.nass ? `/* Pfützen: nahe Container und Hallenwände aus der Höhenkarte des Hofs dazuspiegeln */
  genau *= smoothstep(30., 15., length(vViewPosition)); if (genau > .02 && uGuete > 1.5) { r = inverseTransformDirection(reflect(-normalize(vViewPosition), ebenN), viewMatrix); r.y = max(r.y, .01); float s = .18, vor = 0.; for (int i = 0; i < 21; i++) { vec3 o = p + r * s; vec4 g = textureLod(uGrund, (o.xz - uGrundOrt.xy) * uGrundOrt.zw, 0.); if (o.y > 9.) break;
      if (g.a * 10. > o.y + .02) { float l = vor, u = s; for (int j = 0; j < 4; j++) { float y = .5 * (l + u); o = p + r * y; vec4 e = textureLod(uGrund, (o.xz - uGrundOrt.xy) * uGrundOrt.zw, 0.); if (e.a * 10. > o.y + .02) { u = y; g = e; } else l = y; }
        float ab = max(-dot(r.xz, SONNE.xz), 0.); vec3 wand = g.rgb * g.rgb * (${v3(wand[0])} + ${v3(wand[1])} * ab * smoothstep(.0, 2.5, o.y)); wand = mix(vec3(dot(wand, vec3(.3, .55, .15))), wand, .38) * (.12 + .50 * flach); c = mix(c, wand, .92 * smoothstep(24., 9., u) * smoothstep(.02, .75, genau) * smoothstep(.02, .30, g.a * 10. - p.y)); break; }
      vor = s; s = s * 1.19 + .14; } }` : ''}
  ${boden && LICHT.nass ? 'c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * (.35 + .65 * flach), genau * (1. - flach) * .8); c.r -= max(0., c.r - c.g * 1.6) * .9 * genau;' : ''}
  return c; }`; };

/* roh: MeshStandardMaterial aus der Weltdatei. o.karte = Lichtkarte, o.staerke = Faktor darauf (→ Bestrahlung), o.voll = gebackene Sonne, o.trennung = Farbachse zwischen Sonne und Himmel, o.offen = mittlere Bestrahlung unter freiem Himmel */
export function festerStoff(roh, o) {
  const boden = roh.name.startsWith('boden'), schnee = /schnee/.test(roh.name), m = roh; if (o.karte) { m.lightMap = o.karte; m.lightMapIntensity = o.staerke; }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, gemeinsam, { uVoll: { value: new T.Vector3(...(o.voll || LICHT.sonne)) }, uTrennung: { value: new T.Vector3(...(o.trennung || [1, 0, -.95])) }, uOffen: { value: o.offen ?? 1 }, uGlanzMax: { value: boden ? 9 : 5 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWelt;').replace('#include <project_vertex>', '#include <project_vertex>\nvWelt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', kopf(boden) + '\nvoid main() {\ninnen = innenBei(vWelt); pfuetze = 0.;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (!boden ? alt : LICHT.nass ? nass() : trocken) + (schnee ? glitzer() : ''))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (boden && LICHT.nass ? 'material.specularColor = mix(material.specularColor, vec3(.07), pfuetze); material.specularColorBlended = mix(material.specularColorBlended, vec3(.07), pfuetze);' : ''))
      .replace('#include <lights_fragment_begin>', n.slice(0, o.karte ? p0 : a) + licht() + n.slice(a, b) + '#endif\n' + n.slice(b))
      .replace('#include <lights_fragment_maps>', maps(boden));
  };
  const nr = LICHT.nr; m.customProgramCacheKey = () => `fest${nr}${boden ? 'nass' : ''}${schnee ? 'schnee' : ''}`; return m;
}
const alt = `{ vec4 g = texture2D(uRausch, vec2(vWelt.x + vWelt.z, vWelt.y * 1.3) * .07); diffuseColor.rgb *= .90 + .20 * g.r; roughnessFactor = clamp(roughnessFactor + (g.g - .5) * .16, .05, 1.);
  /* liegende Flächen im Streiflicht: Dellen dämpfen, sonst werden Containerdächer fleckig */
  normal = normalize(mix(normal, nonPerturbedNormal, .62 * smoothstep(.6, .9, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y))); }`;
/* Schneekristalle: funkeln nah und wechseln mit dem Blick */
const glitzer = () => `{ float weit = length(vViewPosition); if (weit < 11.) { vec2 q = vWelt.xz + vWelt.y; float s = smoothstep(.70, .85, texture2D(uRausch, q * 1.9, -2.).b) * smoothstep(.30, .65, texture2D(uRausch, q * .11).r) * smoothstep(.56, .72, texture2D(uRausch, q * 1.3 + cameraPosition.xz * .21 + cameraPosition.y * .1, -2.).b); totalEmissiveRadiance += s * ${v3(LICHT.sonne.map((x, i) => x * 2.5 + LICHT.kuehl[i] * 5))} * smoothstep(11., 3., weit); } }`;
const trocken = `{ vec4 g = texture2D(uRausch, vWelt.xz * .0293); diffuseColor.rgb *= .88 + .24 * g.a; roughnessFactor = clamp(roughnessFactor + (g.g - .5) * .16, .05, 1.); }`;
const nass = () => { const regen = LICHT.wetter?.art === 'regen', n = LICHT.nass; return `{ float weit = length(vViewPosition), nahe = 1. / (1. + weit * weit * .004); vec4 g = texture2D(uRausch, vWelt.xz * .0293), k = texture2D(uRausch, vWelt.xz * .1571 + .37);
  /* Pfützen: trocken → feuchter, dunkler Saum → Wasser. Feine Zacken verschwinden mit der Entfernung, der Übergang wird dort breiter: nichts flimmert */
  float trocken = max(innen, smoothstep(-.02, -.10, vWelt.y)), h = g.r * .66 + ${f(.18 - (1 - n) * .22)} + (k.r - .5) * .24 * mix(.45, 1., nahe) + (texture2D(uRausch, vWelt.xz * .71).r - .5) * .07 * nahe, rand = .038 + weit * .0011 + 1.2 * fwidth(h);
  float saum = smoothstep(.40, .565, h) * (1. - trocken), feucht = max(saum, smoothstep(.30, .60, g.a) * ${f(.45 * n)} * (1. - trocken));${regen ? ` feucht = max(feucht, ${f(.9 * n)} * (1. - trocken));` : ''} pfuetze = smoothstep(.585 - rand, .585 + rand, h) * (1. - trocken) * smoothstep(.8, .95, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y);
  diffuseColor.rgb *= (.80 + .40 * g.a) * (.90 + .20 * k.b) * mix(vec3(1.), vec3(.46, .47, .50), feucht); diffuseColor.rgb *= mix(vec3(1.), vec3(.50, .52, .52), pfuetze);
  roughnessFactor = mix(clamp(roughnessFactor * (.92 + .16 * k.g), .3, 1.), .42 + .14 * k.g, feucht * .8); roughnessFactor = mix(roughnessFactor, .05 + min(weit * .0015, .06), smoothstep(.25, 1., pfuetze));
  /* ein Hauch Wind auf dem Wasser */
  vec2 w = nahe * (texture2D(uRausch, vWelt.xz * .55 + uZeit * vec2(.021, .013)).gb - .5) * .035 + nahe * (texture2D(uRausch, vWelt.zx * .41 - uZeit * vec2(.017, .011)).gb - .5) * .03;
  vec3 eben = normalize(nonPerturbedNormal + (viewMatrix * vec4(w.x, 0., w.y, 0.)).xyz * .55); ebenN = eben; normal = normalize(mix(normal, eben, max(smoothstep(0., .55, pfuetze), feucht * ${regen ? '.7' : '.4'}))); nassHier = max(feucht, pfuetze);${regen ? `
  roughnessFactor = min(roughnessFactor, mix(1., .15 + .20 * k.g + .10 * g.b, nassHier));
  /* Regenringe in den Pfützen */
  if (uGuete > 1.5 && weit < 14. && pfuetze > .2) for (int i = 0; i < 2; i++) { vec2 q = vWelt.xz * (3.1 + float(i) * 1.7) + float(i) * 7.3, zelle = floor(q); vec2 z = fract(sin(vec2(dot(zelle, vec2(12.99, 78.2)), dot(zelle, vec2(39.3, 11.1)))) * 43758.5); float t = fract(uZeit * (1.1 + z.x * .5) + z.y); vec2 l = fract(q) - .3 - .4 * z; float r = length(l), welle = sin((r - t * .5) * 42.) * smoothstep(.09, .0, abs(r - t * .5)) * (1. - t); normal = normalize(normal + (viewMatrix * vec4(l.x, 0., l.y, 0.)).xyz / max(r, .02) * welle * .22 * pfuetze * smoothstep(14., 5., weit)); }` : ''} }`; };

/* Draufsichten, 4 Punkte je Meter: Karte des Hofs samt 4 m Rand. uGrundOrt = Ecke und 1 / Maße */
const HOCHOBEN = ['dach', 'oberlicht', 'steg', 'podest', 'offendach'];
function malerei(karte) {
  const { x, z } = karte.grenzen, x0 = Math.round(x[0] - 4), z0 = Math.round(z[0] - 3.7), b = Math.round(x[1] + 4) - x0, t = Math.round(z[1] + 4) - z0, k = Math.min(4, 1024 / Math.max(b, t)), B = Math.round(b * k), H = Math.round(t * k);
  const blatt = () => { const c = document.createElement('canvas'); c.width = B; c.height = H; const s = c.getContext('2d', { willReadFrequently: true }); s.fillStyle = '#000'; s.fillRect(0, 0, B, H); return s; };
  const male = (s, q, w, rand) => { s.save(); s.translate((q.x - x0) * k, (q.z - z0) * k); s.rotate(-q.dreh || 0); s.fillStyle = w; const m = 2 * rand; s.fillRect((-q.b / 2 - rand) * k, (-q.t / 2 - rand) * k, (q.b + m) * k, (q.t + m) * k); s.restore(); };
  return { blatt, male, ort: [x0, z0, 1 / b, 1 / t], B, H };
}
const oben = q => q.y + q.h, bild = (d, B, H) => { const t = new T.DataTexture(new Uint8Array(d.buffer), B, H); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t; };
/* für die Pfützenspiegelung: RGB = Farbe (Wurzel), A = Höhe / 10 m. Nur was auf dem Boden oder aufeinander steht; geschlossene Räume als voller Klotz, dünne Wände würde der Strahl überspringen */
export function grundKarte(karte, farben) {
  const { blatt, male, ort, B, H } = malerei(karte), cf = blatt(), ch = blatt(), hafen = karte.id === 'hafen'; gemeinsam.uGrundOrt.value.set(...ort);
  const quader = karte.koerper.filter(q => q.form === 'quader' && q.art !== 'unsichtbar'), traegt = q => q.y < .6 || quader.some(p => p !== q && Math.abs(oben(p) - q.y) < .25 && Math.hypot(p.x - q.x, p.z - q.z) < Math.max(p.b, p.t) * .5);
  const gut = (hafen ? quader.filter(q => !HOCHOBEN.includes(q.art) && !(q.art === 'hallenwand' && q.y > 1)) : quader.filter(q => q.h > .3 && traegt(q))).sort((u, v) => oben(u) - oben(v)), hof = (karte.grenzen.x[1] - karte.grenzen.x[0]) * (karte.grenzen.z[1] - karte.grenzen.z[0]);
  for (const [a, y, c, d, h, e] of LICHT.innen) if ((d - a) * (e - c) < hof * .3) gut.push({ x: (a + d) / 2, y, z: (c + e) / 2, b: d - a + .3, h: h - y, t: e - c + .3, dreh: 0, art: 'hallenwand' });
  const ton = q => { const c = new T.Color(/^#/.test(q.farbe) ? q.farbe : farben[q.farbe] || farben[q.art] || '#77736c'); return `rgb(${[c.r, c.g, c.b].map(w => Math.round(Math.sqrt(w) * 255))})`; };
  for (const rand of [.7, 0]) for (const q of gut) male(cf, q, ton(q), rand);   // Farbe über den Rand hinaus, sonst dunkle Säume
  for (const q of gut) male(ch, q, `rgb(${Array(3).fill(Math.min(255, Math.round(oben(q) * 25.5)))})`, 0);
  const p = cf.getImageData(0, 0, B, H).data, h = ch.getImageData(0, 0, B, H).data; for (let i = 0; i < p.length; i += 4) p[i + 3] = h[i]; return bild(p, B, H);
}
/* für das Wetter: R = Oberkante des Höchsten an dieser Stelle / 25,5 m, darunter fällt nichts */
export function dachKarte(karte) {
  const { blatt, male, ort, B, H } = malerei(karte), c = blatt(); for (const q of karte.koerper.filter(q => q.art !== 'unsichtbar').sort((u, v) => oben(u) - oben(v))) male(c, q, `rgb(${Array(3).fill(Math.min(255, Math.round(oben(q) * 10)))})`, 0);
  const t = bild(c.getImageData(0, 0, B, H).data, B, H); t.magFilter = t.minFilter = T.NearestFilter; return { t, ort };
}
