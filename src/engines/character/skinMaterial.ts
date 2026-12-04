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
  uHairTarget: { value: THREE.Color };
  uHairSource: { value: THREE.Color };
  uHairAmount: { value: number };
  uEyeTarget: { value: THREE.Color };
  uEyeAmount: { value: number };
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
    uHairTarget: { value: new THREE.Color('#3b2a20') },
    uHairSource: { value: new THREE.Color('#3b2a20') },
    uHairAmount: { value: 0 },
    uEyeTarget: { value: new THREE.Color('#4a7fb5') },
    uEyeAmount: { value: 0 },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // aRegion (x = hair zone, y = eye zone) comes from computeRegions().
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aRegion;\nvarying vec2 vRegion;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRegion = aRegion;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkinTarget; uniform vec3 uSkinSource; uniform float uSkinAmount; uniform float uFreckles;
uniform vec3 uHairTarget; uniform vec3 uHairSource; uniform float uHairAmount; uniform vec3 uEyeTarget; uniform float uEyeAmount;
varying vec2 vRegion;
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
  // Eyes: darker, non-skin texels inside the eye zone are the iris → new hue, same shading.
  float eyeMask = vRegion.y * (1.0 - mask) * (1.0 - smoothstep(0.42, 0.62, lum));
  float eyeLum = max(dot(uEyeTarget, vec3(0.299, 0.587, 0.114)), 0.05);
  diffuseColor.rgb = mix(diffuseColor.rgb, clamp(uEyeTarget * (lum / eyeLum) * 1.15, 0.0, 1.0), eyeMask * uEyeAmount);
  // Hair: non-skin texels in the hair zone whose colour matches the model's hair.
  float srcLum = max(dot(uHairSource, vec3(0.299, 0.587, 0.114)), 0.03);
  vec3 n = c / max(c.r + c.g + c.b, 0.02);
  vec3 ns = uHairSource / max(uHairSource.r + uHairSource.g + uHairSource.b, 0.02);
  float hueMatch = 1.0 - smoothstep(0.05, 0.1, length(n - ns));
  float lumMatch = 1.0 - smoothstep(srcLum * 3.0, srcLum * 4.5, lum + 0.001);
  float headZone = step(0.75, vRegion.x);
  float bodyLum = smoothstep(srcLum * 0.3, srcLum * 0.5, lum) * (1.0 - smoothstep(srcLum * 2.0, srcLum * 2.6, lum));
  float hung = step(0.55, vRegion.x); // hangs from head/neck bones: shadowed strands count too
  float bodyMatch = max(hueMatch * bodyLum, hung * step(lum, srcLum * 0.7));
  float hairMask = step(0.25, vRegion.x) * (1.0 - mask) * (1.0 - vRegion.y) * mix(bodyMatch, max(hueMatch, step(lum, 0.06)) * lumMatch, headZone);
  vec3 hairCol = uHairTarget * pow(clamp(lum / srcLum, 0.0, 3.0), 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, clamp(hairCol, 0.0, 1.0), hairMask * uHairAmount);
  #ifdef USE_MAP
  float f = skinHash(floor(vMapUv * 900.0));
  float fr = step(1.0 - 0.06 * uFreckles, f) * mask;
  diffuseColor.rgb *= 1.0 - fr * 0.25;
  #endif
}`);
  };
  m.customProgramCacheKey = () => `skin2-${quality}`;
  return { material: m, uniforms };
}

/**
 * Per-vertex regions for hair and eye recolouring (bind pose, same frame as
 * the face rig): x = hair zone (head and the area above the chest, minus the
 * face), y = eye zone (ellipses around both eyes on the front of the face).
 * Also measures the model's own hair colour from the texture at the crown.
 */
export function computeRegions(mesh: THREE.SkinnedMesh, frame: { idx: Uint32Array; minY: number; maxY: number; cx: number; halfW: number; frontZ: number; depth: number; forward: 1 | -1 }, cal: { eyeV: number; eyeU: number; browV: number; chinV: number }): { hairSource?: THREE.Color } {
  const g = mesh.geometry;
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const sj = g.getAttribute('skinIndex');
  const sw = g.getAttribute('skinWeight');
  const upper = new Set<number>();
  mesh.skeleton.bones.forEach((bn, i) => { if (/neck|head/i.test(bn.name)) upper.add(i); });
  const region = new Float32Array(pos.count * 2);
  const H = frame.maxY - frame.minY;
  const inHead = new Uint8Array(pos.count);
  frame.idx.forEach((v) => { inHead[v] = 1; });
  const hairUVs: [number, number][] = [];
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    const u = (x - frame.cx) / frame.halfW;
    const lv = (y - frame.minY) / H;
    const f = frame.forward === 1 ? (z - (frame.frontZ - frame.depth)) / frame.depth : ((frame.frontZ + frame.depth) - z) / frame.depth;
    let hair = 0, eye = 0;
    if (inHead[v]) {
      const face = f > 0.5 && lv > cal.chinV - 0.05 && lv < cal.browV - 0.03 && Math.abs(u) < 0.62;
      hair = face ? (Math.abs(u) > 0.4 ? 0.6 : 0.5) : 1; // face: colour match only (brows, strands over the cheeks)
      const du = Math.abs(u) - cal.eyeU, dv = lv - cal.eyeV;
      if (f > 0.6) eye = 1 - THREE.MathUtils.smoothstep((du * 9) ** 2 + (dv * 16) ** 2, 0.6, 1.0);
      if (uv && !face && (lv > 0.75 || f < 0.35)) hairUVs.push([uv.getX(v), uv.getY(v)]);
    } else {
      let w = 0;
      if (sj && sw) for (let k = 0; k < 4; k++) if (upper.has(sj.getComponent(v, k))) w += sw.getComponent(v, k);
      // Long hair hangs from the head/neck bones; the colour match decides the rest.
      if (w > 0.25) hair = 0.6; else if (y > frame.minY - 2.5 * H) hair = 0.5;
    }
    region[v * 2] = hair;
    region[v * 2 + 1] = eye;
  }
  g.setAttribute('aRegion', new THREE.BufferAttribute(region, 2));
  return { hairSource: sampleHair((mesh.material as THREE.MeshStandardMaterial).map, hairUVs) };
}

/** Median colour of the non-skin texels under the given UVs (the model's hair colour). */
function sampleHair(map: THREE.Texture | null | undefined, uvs: [number, number][]): THREE.Color | undefined {
  const img = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !uvs.length || typeof document === 'undefined') return undefined;
  try {
    const W = Math.min(512, img.width), Hh = Math.min(512, img.height);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = Hh;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, W, Hh);
    const data = ctx.getImageData(0, 0, W, Hh).data;
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    const step = Math.max(1, Math.floor(uvs.length / 1500));
    for (let i = 0; i < uvs.length; i += step) {
      const [u, v] = uvs[i];
      const px = Math.min(W - 1, Math.max(0, Math.floor(u * W)));
      const py = Math.min(Hh - 1, Math.max(0, Math.floor((map!.flipY ? 1 - v : v) * Hh)));
      const k = (py * W + px) * 4;
      const r = data[k] / 255, gg = data[k + 1] / 255, bb = data[k + 2] / 255;
      const lum = 0.299 * r + 0.587 * gg + 0.114 * bb;
      const skinLike = r - bb > 0.06 && lum > 0.3 && bb / Math.max(r, 0.01) < 0.75;
      if (skinLike) continue;
      rs.push(r); gs.push(gg); bs.push(bb);
    }
    if (rs.length < 10) return undefined;
    const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
    return new THREE.Color().setRGB(med(rs), med(gs), med(bs), THREE.SRGBColorSpace);
  } catch {
    return undefined;
  }
}
