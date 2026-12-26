/* Bewegtes (Figuren, Waffe) bekommt die Sonne nur, wenn es wirklich in ihr steht: Die feste Welt ist gebacken und wirft
   auf Bewegtes keinen Schatten, also misst spiel.js mit einem Strahl zur Sonne und dreht hier das direkte Licht herunter. */
export function imLicht(material, u = { value: 1 }) {
  material.onBeforeCompile = s => { s.uniforms.uSonne = u; s.fragmentShader = 'uniform float uSonne;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', 'reflectedLight.directDiffuse *= uSonne; reflectedLight.directSpecular *= uSonne;\n#include <lights_fragment_end>'); };
  material.customProgramCacheKey = () => 'imLicht'; return u;
}
