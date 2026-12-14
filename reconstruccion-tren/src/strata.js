// Material procedural de roca estratificada (GLSL en espacio de mundo).
// Mantiene iluminación PBR, sombras y niebla de MeshStandardMaterial.
import * as THREE from 'three';

const NOISE = /* glsl */`
float sh_hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sh_noise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sh_hash(i), sh_hash(i + vec3(1,0,0)), f.x), mix(sh_hash(i + vec3(0,1,0)), sh_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sh_hash(i + vec3(0,0,1)), sh_hash(i + vec3(1,0,1)), f.x), mix(sh_hash(i + vec3(0,1,1)), sh_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float sh_fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * sh_noise(p); p *= 2.03; a *= 0.5; } return v; }
float sh_fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ v += a * sh_noise(p); p *= 2.03; a *= 0.5; } return v; }
`;

/**
 * mode: 0 = bandas anchas con manchas (pared naranja), 1 = estratos finos con
 * estrías (garganta), 2 = vetas onduladas (cañón estrecho)
 */
export function strataMaterial({ palette, mode = 0, bandH = 6, scale = 1, depth = null, blue = '#1d2f9e', veinColor = '#ffb8a0', shadowColor = '#3a0a14', roughness = 0.95, seed = 0 } = {}) {
  const pal = palette.map(c => new THREE.Color(c));
  while (pal.length < 8) pal.push(pal[pal.length % palette.length].clone());
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, metalness: 0 });
  const uniforms = {
    uPal: { value: pal }, uN: { value: palette.length }, uMode: { value: mode }, uBandH: { value: bandH }, uScale: { value: scale },
    uDepth: { value: new THREE.Vector2(...(depth || [-1e6, -1e6 - 10])) }, uBlue: { value: new THREE.Color(blue) },
    uVein: { value: new THREE.Color(veinColor) }, uShadowC: { value: new THREE.Color(shadowColor) }, uSeed: { value: seed },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSWorld;\nvarying vec3 vSNormal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vSWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vSNormal = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSWorld; varying vec3 vSNormal;
uniform vec3 uPal[8]; uniform int uN; uniform int uMode; uniform float uBandH; uniform float uScale;
uniform vec2 uDepth; uniform vec3 uBlue; uniform vec3 uVein; uniform vec3 uShadowC; uniform float uSeed;
${NOISE}
vec3 palAt(float k){ int i = int(mod(k, float(uN))); vec3 c = uPal[0];
  for (int j = 0; j < 8; j++) if (j == i) c = uPal[j]; return c; }
`)
      .replace('#include <map_fragment>', `
{
  vec3 P = vSWorld * uScale + vec3(uSeed * 17.0, 0.0, uSeed * 31.0);
  vec3 col;
  if (uMode == 0) {
    float warp = (sh_fbm3(P * vec3(0.05, 0.12, 0.05)) - 0.5) * 2.2 * uBandH;
    float t = (P.y + warp) / uBandH;
    float k = floor(t), f = fract(t);
    col = palAt(k + floor(sh_hash(vec3(k, 1.0, 3.0)) * 3.0));
    col = mix(col, palAt(k + 1.0), smoothstep(0.82, 1.0, f) * 0.6);
    float mott = sh_fbm(P * vec3(0.22, 0.35, 0.22));
    float big = sh_fbm3(P * vec3(0.03, 0.07, 0.03) + vec3(0.0, P.x * 0.01, 0.0));
    col *= mix(0.62, 1.12, smoothstep(0.25, 0.75, mott));
    col = mix(col, uShadowC, smoothstep(0.48, 0.66, big) * 0.75);
    col = mix(col, col * 1.25 + vec3(0.04, 0.02, 0.0), smoothstep(0.62, 0.8, mott) * 0.6);
    col *= 0.85 + 0.15 * smoothstep(0.0, 0.08, f);
  } else if (uMode == 1) {
    float warp = (sh_fbm3(P * vec3(0.02, 0.05, 0.02)) - 0.5) * 1.3 * uBandH + sin(P.x * 0.02 + P.z * 0.015) * 0.35 * uBandH;
    float t = (P.y + warp) / uBandH;
    float k = floor(t), f = fract(t);
    col = palAt(floor(sh_hash(vec3(k, 7.0, 1.0)) * 8.0));
    float fine = sin((P.y + warp) * 6.2831 / (uBandH * 0.22) + sh_noise(P * 0.3) * 3.0);
    col *= 0.84 + 0.16 * fine;
    col = mix(col, col * 1.18, smoothstep(0.0, 0.12, f) * smoothstep(0.3, 0.12, f));
    float streak = sh_fbm(vec3(P.x * 0.35, P.y * 0.012, P.z * 0.35));
    col = mix(col, col * 0.45 + uShadowC * 0.3, smoothstep(0.55, 0.75, streak) * 0.7);
    col = mix(col, col * 1.3 + uVein * 0.15, smoothstep(0.42, 0.25, streak) * 0.6);
    col = mix(col, uShadowC, smoothstep(0.9, 1.0, f) * 0.35);
  } else {
    float warp = sh_fbm(P * vec3(0.05, 0.03, 0.05)) * 9.0;
    float vein = sin((P.z * 0.35 + P.x * 0.35 + warp * 1.6 + P.y * 0.08) * 3.14159);
    float band = sh_fbm(vec3(P.x * 0.08, P.y * 0.12 + warp * 0.3, P.z * 0.08));
    col = mix(palAt(0.0), palAt(1.0), smoothstep(0.3, 0.55, band));
    col = mix(col, palAt(2.0), smoothstep(0.55, 0.75, band));
    col = mix(col, uVein, pow(abs(vein), 22.0) * 0.6);
    col = mix(col, uShadowC, pow(max(0.0, -vein), 30.0) * 0.5);
    col *= 0.8 + 0.3 * sh_fbm3(P * 0.6);
  }
  float dd = smoothstep(0.0, 1.0, clamp((uDepth.x - vSWorld.y) / max(1.0, uDepth.x - uDepth.y), 0.0, 1.0));
  col = mix(col, uBlue, dd);
  diffuseColor.rgb *= col;
}
`);
  };
  m.customProgramCacheKey = () => 'strata' + mode;
  m.userData.uniforms = uniforms;
  return m;
}
