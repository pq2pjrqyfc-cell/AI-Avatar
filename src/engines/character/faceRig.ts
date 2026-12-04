/**
 * Procedural Face Rig.
 *
 * Meshy's auto-rig delivers a 24-bone body skeleton without facial bones or
 * blendshapes. This module builds a facial deformation system directly on the
 * generated mesh:
 *
 *  • Face profiles (static): the 18 FaceParams of the selected profile are
 *    baked into the head vertices (real geometry change, zero runtime cost).
 *  • Expressions & visemes (dynamic): a small set of morph targets
 *    (jawOpen, mouthWide, mouthRound, smile, blink, browUp, browDown) is
 *    generated and driven at runtime by the Lip Sync and Facial Expression
 *    engines through standard morphTargetInfluences.
 *
 * All deformations are defined as smooth Gaussian regions in a normalised
 * face frame computed from the vertices that are skinned to the Head bone.
 * Landmark positions are calibrated per base model (FaceCalibration) and
 * stored in the asset registry.
 */
import * as THREE from 'three';
import type { FaceVector } from '../customization/faceProfiles';

export interface FaceCalibration {
  /** Landmarks as fractions of the head-vertex bounding box height (0 = lowest, 1 = crown). */
  eyeV: number;
  browV: number;
  noseV: number;
  mouthV: number;
  chinV: number;
  /** Half distance between eye centres as a fraction of head half-width. */
  eyeU: number;
  mouthU: number;
  /** Lowest v that still belongs to the face (excludes neck). */
  faceBottomV: number;
}

/**
 * Generic fallback. Real values come from `calibrateFace()` (midline depth
 * profile) or from the asset registry for each base model.
 */
export const DEFAULT_CALIBRATION: FaceCalibration = {
  eyeV: 0.53, browV: 0.61, noseV: 0.37, mouthV: 0.295, chinV: 0.14, eyeU: 0.33, mouthU: 0.2, faceBottomV: 0.1,
};

export const DYNAMIC_TARGETS = ['jawOpen', 'mouthWide', 'mouthRound', 'smile', 'blink', 'browUp', 'browDown'] as const;
export type DynamicTarget = (typeof DYNAMIC_TARGETS)[number];

export interface FaceFrame {
  idx: Uint32Array; // vertex indices belonging to the head
  weight: Float32Array; // head skin weight per idx
  minY: number; maxY: number; cx: number; halfW: number; cz: number; frontZ: number; depth: number;
  forward: 1 | -1;
}

/** Find head vertices: those with significant skin weight on the head joints. */
export function computeFaceFrame(mesh: THREE.SkinnedMesh, headJointNames = ['Head', 'head_end', 'headfront']): FaceFrame | null {
  const g = mesh.geometry;
  const pos = g.getAttribute('position');
  const sj = g.getAttribute('skinIndex');
  const sw = g.getAttribute('skinWeight');
  if (!pos || !sj || !sw) return null;
  const headIdx = new Set<number>();
  mesh.skeleton.bones.forEach((b, i) => {
    if (headJointNames.includes(b.name)) headIdx.add(i);
  });
  if (!headIdx.size) return null;
  const idx: number[] = [];
  const wts: number[] = [];
  for (let v = 0; v < pos.count; v++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (headIdx.has(sj.getComponent(v, k))) w += sw.getComponent(v, k);
    if (w > 0.35) { idx.push(v); wts.push(w); }
  }
  if (idx.length < 50) return null;
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const v of idx) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  // Forward direction: the nose is the most protruding point in the lower-middle of the face.
  // Compare extremes of z in the band 35–55 % of the head height near x = centre.
  const cx = (minX + maxX) / 2;
  const halfW = (maxX - minX) / 2;
  let zPlus = -Infinity, zMinus = Infinity;
  for (const v of idx) {
    const y = (pos.getY(v) - minY) / (maxY - minY);
    if (y < 0.35 || y > 0.55 || Math.abs(pos.getX(v) - cx) > halfW * 0.15) continue;
    zPlus = Math.max(zPlus, pos.getZ(v));
    zMinus = Math.min(zMinus, pos.getZ(v));
  }
  const cz = (minZ + maxZ) / 2;
  const forward: 1 | -1 = zPlus - cz >= cz - zMinus ? 1 : -1;
  return {
    idx: Uint32Array.from(idx), weight: Float32Array.from(wts),
    minY, maxY, cx, halfW, cz, frontZ: forward === 1 ? maxZ : minZ, depth: maxZ - minZ, forward,
  };
}

const gauss = (d2: number, r: number) => Math.exp(-d2 / (2 * r * r));

interface Local { u: number; v: number; f: number; } // u: -1..1 across, v: 0..1 up, f: 0 back .. 1 front

function toLocal(frame: FaceFrame, x: number, y: number, z: number): Local {
  const u = (x - frame.cx) / frame.halfW;
  const v = (y - frame.minY) / (frame.maxY - frame.minY);
  const f = frame.forward === 1 ? (z - (frame.frontZ - frame.depth)) / frame.depth : ((frame.frontZ + frame.depth) - z) / frame.depth;
  return { u, v, f };
}

/** Delta (in geometry units) for one face param at unit strength. */
type Field = (l: Local, c: FaceCalibration, H: number) => [number, number, number];

function frontMask(l: Local) {
  return THREE.MathUtils.smoothstep(l.f, 0.45, 0.75);
}

const PARAM_FIELDS: Record<keyof FaceVector, Field> = {
  faceWidth: (l, c, H) => { const m = THREE.MathUtils.smoothstep(l.v, c.faceBottomV, c.eyeV) * (1 - THREE.MathUtils.smoothstep(l.v, c.browV, 0.95)); return [l.u * 0.05 * H * m * 0.5, 0, 0]; },
  faceLength: (l, c, H) => { const m = l.v < c.eyeV ? (c.eyeV - l.v) / c.eyeV : 0; return [0, -m * 0.05 * H, 0]; },
  jawWidth: (l, c, H) => [Math.sign(l.u) * 0.03 * H * gauss((Math.abs(l.u) - 0.75) ** 2 + ((l.v - c.chinV - 0.05) * 2) ** 2, 0.25), 0, 0],
  jawAngle: (l, c, H) => { const g = gauss((Math.abs(l.u) - 0.8) ** 2 + ((l.v - c.mouthV + 0.04) * 2.5) ** 2, 0.18); return [Math.sign(l.u) * 0.025 * H * g, -0.01 * H * g, 0]; },
  chin: (l, c, H) => [0, -0.01 * H * gauss(l.u ** 2 + ((l.v - c.chinV) * 3) ** 2, 0.3), 0.035 * H * gauss(l.u ** 2 * 1.5 + ((l.v - c.chinV) * 3) ** 2, 0.3) * frontMask(l)],
  chinWidth: (l, c, H) => [l.u * 0.06 * H * gauss(((l.v - c.chinV) * 3) ** 2 + l.u ** 2 * 0.5, 0.35) * frontMask(l), 0, 0],
  cheekbones: (l, c, H) => { const g = gauss((Math.abs(l.u) - 0.65) ** 2 * 2 + ((l.v - c.noseV - 0.07) * 3) ** 2, 0.25); return [Math.sign(l.u) * 0.02 * H * g, 0.005 * H * g, 0.015 * H * g]; },
  cheeks: (l, c, H) => { const g = gauss((Math.abs(l.u) - 0.5) ** 2 * 2 + ((l.v - (c.mouthV + c.noseV) / 2) * 3) ** 2, 0.25); return [Math.sign(l.u) * 0.012 * H * g, 0, 0.022 * H * g * frontMask(l)]; },
  forehead: (l, c, H) => { const m = THREE.MathUtils.smoothstep(l.v, c.browV, 1); return [0, m * 0.04 * H * frontMask(l), 0]; },
  noseWidth: (l, c, H) => [l.u * 0.08 * H * gauss((l.u * 2.2) ** 2 + ((l.v - c.noseV) * 5) ** 2, 0.35) * frontMask(l), 0, 0],
  noseLength: (l, c, H) => [0, -0.025 * H * gauss((l.u * 3) ** 2 + ((l.v - c.noseV) * 6) ** 2, 0.35) * frontMask(l), 0.01 * H * gauss((l.u * 3) ** 2 + ((l.v - c.noseV) * 6) ** 2, 0.35) * frontMask(l)],
  noseBridge: (l, c, H) => [0, 0, 0.025 * H * gauss((l.u * 4) ** 2 + ((l.v - (c.noseV + c.eyeV) / 2) * 5) ** 2, 0.4) * frontMask(l)],
  eyeSize: (l, c, H) => { const du = Math.abs(l.u) - c.eyeU, dv = l.v - c.eyeV; const g = gauss((du * 2.2) ** 2 + (dv * 6) ** 2, 0.3) * frontMask(l); return [Math.sign(l.u) * du * 0.12 * H * g, dv * 0.25 * H * g, 0]; },
  eyeSpacing: (l, c, H) => [Math.sign(l.u) * 0.02 * H * gauss(((Math.abs(l.u) - c.eyeU) * 2.2) ** 2 + ((l.v - c.eyeV) * 6) ** 2, 0.35) * frontMask(l), 0, 0],
  eyeTilt: (l, c, H) => { const du = Math.abs(l.u) - c.eyeU; const g = gauss((du * 2.2) ** 2 + ((l.v - c.eyeV) * 6) ** 2, 0.35) * frontMask(l); return [0, du * 0.08 * H * g, 0]; },
  lipFullness: (l, c, H) => { const dv = l.v - c.mouthV; const g = gauss((l.u / (c.mouthU * 1.3)) ** 2 + (dv * 12) ** 2, 0.5) * frontMask(l); return [0, Math.sign(dv) * 0.008 * H * g, 0.012 * H * g]; },
  mouthWidth: (l, c, H) => [l.u * 0.1 * H * gauss((l.u / (c.mouthU * 1.6)) ** 2 + ((l.v - c.mouthV) * 9) ** 2, 0.5) * frontMask(l), 0, 0],
  browHeight: (l, c, H) => [0, 0.02 * H * gauss(((Math.abs(l.u) - c.eyeU) * 1.6) ** 2 + ((l.v - c.browV) * 6) ** 2, 0.45) * frontMask(l), 0],
};

const DYN_FIELDS: Record<DynamicTarget, Field> = {
  // Lower face rotates down around a jaw pivot behind the cheeks; upper lip stays.
  jawOpen: (l, c, H) => {
    if (l.v > c.mouthV + 0.01 || l.v < c.faceBottomV - 0.08) return [0, 0, 0];
    const below = THREE.MathUtils.smoothstep(c.mouthV + 0.01 - l.v, 0, 0.03);
    const fade = THREE.MathUtils.smoothstep(l.v, c.faceBottomV - 0.08, c.faceBottomV + 0.02);
    const side = 1 - THREE.MathUtils.smoothstep(Math.abs(l.u), 0.7, 0.95);
    const k = below * fade * side * (0.4 + 0.6 * frontMask(l));
    return [0, -0.06 * H * k, -0.015 * H * k];
  },
  mouthWide: (l, c, H) => { const g = gauss(((Math.abs(l.u) - c.mouthU) * 3) ** 2 + ((l.v - c.mouthV) * 9) ** 2, 0.5) * frontMask(l); return [Math.sign(l.u) * 0.018 * H * g, 0.004 * H * g, -0.004 * H * g]; },
  mouthRound: (l, c, H) => { const g = gauss((l.u / (c.mouthU * 1.4)) ** 2 + ((l.v - c.mouthV) * 8) ** 2, 0.5) * frontMask(l); return [-l.u * 0.06 * H * g, 0, 0.012 * H * g]; },
  smile: (l, c, H) => {
    const corner = gauss(((Math.abs(l.u) - c.mouthU) * 3) ** 2 + ((l.v - c.mouthV) * 8) ** 2, 0.45);
    const cheek = gauss(((Math.abs(l.u) - 0.5) * 2) ** 2 + ((l.v - c.noseV) * 5) ** 2, 0.4);
    const m = frontMask(l);
    return [Math.sign(l.u) * 0.016 * H * corner * m, (0.02 * corner + 0.008 * cheek) * H * m, 0.008 * H * cheek * m];
  },
  blink: (l, c, H) => {
    const du = Math.abs(l.u) - c.eyeU;
    const dv = l.v - c.eyeV;
    const lid = gauss((du * 2.4) ** 2, 0.4) * frontMask(l);
    if (dv > 0 && dv < 0.07) return [0, -dv * 0.85 * (H) * lid * (1 - dv / 0.07) * 1.0, 0];
    if (dv <= 0 && dv > -0.04) return [0, -dv * 0.3 * H * lid, 0];
    return [0, 0, 0];
  },
  browUp: (l, c, H) => [0, 0.012 * H * gauss(((Math.abs(l.u) - c.eyeU) * 1.4) ** 2 + ((l.v - c.browV) * 6) ** 2, 0.5) * frontMask(l), 0],
  browDown: (l, c, H) => { const g = gauss(((Math.abs(l.u) - c.eyeU * 0.6) * 2) ** 2 + ((l.v - c.browV) * 6) ** 2, 0.45) * frontMask(l); return [-Math.sign(l.u) * 0.006 * H * g, -0.01 * H * g, 0]; },
};

export interface FaceRig {
  frame: FaceFrame;
  basePositions: Float32Array; // pristine head vertex positions for re-baking
  targets: Record<DynamicTarget, number>; // morph index
}

/**
 * Install the face rig on a skinned mesh: creates dynamic morph targets and
 * remembers the pristine positions so profiles can be re-baked any time.
 */
export function installFaceRig(mesh: THREE.SkinnedMesh, cal: FaceCalibration = DEFAULT_CALIBRATION): FaceRig | null {
  const frame = computeFaceFrame(mesh);
  if (!frame) return null;
  const g = mesh.geometry;
  // Positions must be float to bake profiles; dequantise if needed.
  let pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (!(pos.array instanceof Float32Array) || pos.normalized) {
    const f = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { f[i * 3] = pos.getX(i); f[i * 3 + 1] = pos.getY(i); f[i * 3 + 2] = pos.getZ(i); }
    pos = new THREE.BufferAttribute(f, 3);
    g.setAttribute('position', pos);
  }
  const basePositions = new Float32Array(frame.idx.length * 3);
  frame.idx.forEach((v, i) => { basePositions[i * 3] = pos.getX(v); basePositions[i * 3 + 1] = pos.getY(v); basePositions[i * 3 + 2] = pos.getZ(v); });

  const H = frame.maxY - frame.minY;
  const morphs: THREE.BufferAttribute[] = [];
  const targets = {} as Record<DynamicTarget, number>;
  DYNAMIC_TARGETS.forEach((name, ti) => {
    const arr = new Float32Array(pos.count * 3);
    const field = DYN_FIELDS[name];
    frame.idx.forEach((v, i) => {
      const l = toLocal(frame, basePositions[i * 3], basePositions[i * 3 + 1], basePositions[i * 3 + 2]);
      const [dx, dy, dz] = field(l, cal, H);
      const w = frame.weight[i];
      arr[v * 3] = dx * w; arr[v * 3 + 1] = dy * w; arr[v * 3 + 2] = dz * frame.forward * w;
    });
    const attr = new THREE.BufferAttribute(arr, 3);
    attr.name = name;
    morphs.push(attr);
    targets[name] = ti;
  });
  g.morphAttributes.position = morphs;
  g.morphTargetsRelative = true;
  mesh.updateMorphTargets();
  mesh.morphTargetInfluences = new Array(morphs.length).fill(0);
  mesh.morphTargetDictionary = Object.fromEntries(DYNAMIC_TARGETS.map((n, i) => [n, i]));
  return { frame, basePositions, targets };
}

/** Bake a face profile vector into the head geometry (idempotent). */
export function applyFaceProfile(mesh: THREE.SkinnedMesh, rig: FaceRig, face: FaceVector, cal: FaceCalibration = DEFAULT_CALIBRATION) {
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const { frame, basePositions } = rig;
  const H = frame.maxY - frame.minY;
  const keys = Object.keys(PARAM_FIELDS) as (keyof FaceVector)[];
  frame.idx.forEach((v, i) => {
    const x = basePositions[i * 3], y = basePositions[i * 3 + 1], z = basePositions[i * 3 + 2];
    const l = toLocal(frame, x, y, z);
    let dx = 0, dy = 0, dz = 0;
    for (const k of keys) {
      const s = face[k];
      if (!s) continue;
      const [a, b, c] = PARAM_FIELDS[k](l, cal, H);
      dx += a * s; dy += b * s; dz += c * s;
    }
    const w = frame.weight[i];
    pos.setXYZ(v, x + dx * w, y + dy * w, z + dz * frame.forward * w);
  });
  pos.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
}

/** Debug helper used by calibration tests: local coords of a vertex. */
export function localOf(frame: FaceFrame, x: number, y: number, z: number) {
  return toLocal(frame, x, y, z);
}
