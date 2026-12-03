/**
 * Skin rendering (spec §8.2). Upgrades the Meshy PBR material:
 *  • MeshPhysicalMaterial with a warm sheen lobe to soften the plastic look
 *    (a cheap stand-in for subsurface scattering on mobile GPUs).
 *  • A skin-mask shader that re-tones only skin-coloured texels to the chosen
 *    skin tone / undertone / lightness, leaving clothes and hair untouched.
 *  • Optional freckle noise inside the skin mask.
 */
import * as THREE from 'three';
import type { Undertone } from '../customization/types';

export interface SkinUniforms {
  uSkinTarget: { value: THREE.Color };
  uSkinSource: { value: THREE.Color };
  uSkinAmount: { value: number };
  uFreckles: { value: number };
}

const UNDERTONE: Record<Undertone, [number, number, number]> = {
  warm: [1.04, 1.0, 0.92],
  cool: [0.97, 0.99, 1.05],
  neutral: [1, 1, 1],
  olive: [0.98, 1.03, 0.92],
};

export function skinTargetColor(hex: string, lightness: number, undertone: Undertone): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + lightness / 250, 0.05, 0.95));
  const u = UNDERTONE[undertone];
  c.r *= u[0]; c.g *= u[1]; c.b *= u[2];
  return c;
}

export function upgradeSkinMaterial(src: THREE.MeshStandardMaterial, quality: 'low' | 'medium' | 'high' | 'ultra'): { material: THREE.Material; uniforms: SkinUniforms } {
  const m = quality === 'low'
    ? src.clone()
    : new THREE.MeshPhysicalMaterial({
        map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap,
        roughness: 1, metalness: src.metalness, side: THREE.FrontSide,
        sheen: 0.12, sheenRoughness: 0.6, sheenColor: new THREE.Color('#e8b7a8'),
        envMapIntensity: 0.9,
      });
  m.side = THREE.FrontSide;
  if (m.map) m.map.anisotropy = quality === 'ultra' ? 8 : 4;
  const uniforms: SkinUniforms = {
    uSkinTarget: { value: new THREE.Color('#e6c0a2') },
    uSkinSource: { value: new THREE.Color('#d8ad92') },
    uSkinAmount: { value: 0 },
    uFreckles: { value: 0 },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkinTarget; uniform vec3 uSkinSource; uniform float uSkinAmount; uniform float uFreckles;
float skinHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 c = diffuseColor.rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float chroma = c.r - c.b;
  // hue gate (b/r) keeps cream/beige fabrics out of the skin mask
  float mask = smoothstep(0.04, 0.12, chroma) * smoothstep(0.18, 0.3, lum) * step(c.b, c.g + 0.02) * step(c.g, c.r + 0.02) * (1.0 - smoothstep(0.58, 0.66, c.b / max(c.r, 0.01)));
  vec3 ratio = uSkinTarget / max(uSkinSource, vec3(0.05));
  diffuseColor.rgb = mix(c, clamp(c * ratio, 0.0, 1.0), mask * uSkinAmount);
  #ifdef USE_MAP
  float f = skinHash(floor(vMapUv * 900.0));
  float fr = step(1.0 - 0.06 * uFreckles, f) * mask;
  diffuseColor.rgb *= 1.0 - fr * 0.25;
  #endif
}`);
  };
  m.customProgramCacheKey = () => `skin-${quality}`;
  return { material: m, uniforms };
}
