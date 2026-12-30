// Materialsystem: MeshStandardMaterial + raumgebundene Lampen (max. 4 pro Raum) direkt im Shader.
// Vorteil: Licht dringt nie durch Wände, und viele Lampen kosten auf dem iPad fast nichts.
import * as THREE from 'three';
import { TEX, SCALE } from './textures.js';

export const NL = 4;
const PROP = { // metalness, Normalstärke
  metal: [.9, .6], rust: [.35, 1], brass: [.95, .5], porcelain: [0, .3]
};
export const lightUniforms = () => ({
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, 0, 0, 1)) },
  uLC: { value: Array.from({ length: NL }, () => new THREE.Color(0, 0, 0)) },
  uAmb: { value: new THREE.Color(.01, .012, .016) },
  uDis: { value: 0 }
});

export function patch(mat, U, { packedRough = true, dissolve = false, glas = false } = {}) {
  mat.userData.U = U;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aVis; attribute float aAO; varying vec4 vVis; varying float vAO; varying vec3 vWP; varying vec3 vOP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvVis=aVis; vAO=aAO; vOP=position; vWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform vec3 uAmb; uniform float uDis;
varying vec4 vVis; varying float vAO; varying vec3 vWP; varying vec3 vOP;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n31(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}`);
    if (packedRough) f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sampledDiffuseColor.a;');
    if (dissolve) f = f.replace('#include <map_fragment>', `float dn=n31(vOP*9.)*.7+n31(vOP*31.)*.3; if(uDis>0.&&dn<uDis) discard;\n#include <map_fragment>\nif(uDis>0.) diffuseColor.rgb*=smoothstep(uDis,uDis+.16,dn);`);
    if (dissolve) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor*=.45; material.specularColorBlended*=.45;');
    if (glas) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n diffuseColor.a=mix(diffuseColor.a,.85,pow(1.-abs(dot(normal,normalize(vViewPosition))),2.2));'); // Ränder von Glas sind dichter
    f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
{ IncidentLight rl; rl.visible=true;
${Array.from({ length: NL }, (_, i) => `{ vec3 L=uLP[${i}].xyz-vWP; float d=length(L),w=clamp(1.-pow(d/uLP[${i}].w,4.),0.,1.); float a=vVis[${i}]*w*w/(.35+d*d);
 if(a>.0005){ rl.color=uLC[${i}]*a; rl.direction=normalize((viewMatrix*vec4(L,0.)).xyz); RE_Direct(rl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);} }`).join('\n')}
}`).replace('#include <aomap_fragment>', `#include <aomap_fragment>
 reflectedLight.indirectDiffuse += uAmb*diffuseColor.rgb*vAO*(.75+.25*normalize((vec4(normal,0.)*viewMatrix).xyz).y);
 reflectedLight.directDiffuse *= mix(.55,1.,vAO);`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'gfe' + packedRough + dissolve + glas;
  return mat;
}

/** Materialsatz eines Raums – alle teilen Texturen und Shaderprogramme, aber eigene Lichtwerte. */
export class MatSet {
  constructor(U) { this.U = U; this.m = {}; }
  get(name) {
    if (this.m[name]) return this.m[name];
    const t = TEX[name], p = PROP[name] || [0, 1]; let m;
    if (name === 'glass') { m = patch(new THREE.MeshStandardMaterial({ map: TEX.plain.map, transparent: true, opacity: .22, roughness: .12, metalness: 0, vertexColors: true, depthWrite: false }), this.U, { glas: true }); }
    else m = patch(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(p[1], p[1]), metalness: p[0], roughness: 1, vertexColors: true, side: name === 'leaf' || name === 'linen' ? THREE.DoubleSide : THREE.FrontSide }), this.U);
    m.name = name; return this.m[name] = m;
  }
  dispose() { for (const k in this.m) this.m[k].dispose(); }
}
export const texScale = n => SCALE[n] || 1;
