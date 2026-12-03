/**
 * Body shaping on the real skinned geometry (spec §9.5).
 *
 * Each slider scales one or more skeleton bones; because the mesh is skinned,
 * the actual vertices deform. Thickness changes scale the bone's two
 * perpendicular axes and are compensated on the direct child bones so they
 * do not cascade down the limb. Locked dimensions are never changed by the
 * global "muscle" / "fat" / "proportions" sliders.
 */
import * as THREE from 'three';
import type { BodyParam, BodyShape } from '../customization/types';

type Axis = 'thick' | 'length' | 'uniform';
interface Effect { bones: string[]; axis: Axis; amount: number }

// amount = relative scale change at slider 0 or 100 (±)
const EFFECTS: Record<Exclude<BodyParam, 'height' | 'muscle' | 'fat' | 'proportions'>, Effect[]> = {
  shoulders: [{ bones: ['LeftShoulder', 'RightShoulder'], axis: 'length', amount: 0.18 }],
  upperBody: [{ bones: ['Spine02'], axis: 'thick', amount: 0.1 }],
  chest: [{ bones: ['Spine02'], axis: 'thick', amount: 0.08 }],
  waist: [{ bones: ['Spine01'], axis: 'thick', amount: 0.14 }],
  belly: [{ bones: ['Spine'], axis: 'thick', amount: 0.12 }],
  hips: [{ bones: ['Hips'], axis: 'thick', amount: 0.12 }],
  glutes: [{ bones: ['LeftUpLeg', 'RightUpLeg'], axis: 'thick', amount: 0.06 }, { bones: ['Hips'], axis: 'thick', amount: 0.04 }],
  arms: [{ bones: ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'], axis: 'thick', amount: 0.16 }],
  thighs: [{ bones: ['LeftUpLeg', 'RightUpLeg'], axis: 'thick', amount: 0.16 }],
  calves: [{ bones: ['LeftLeg', 'RightLeg'], axis: 'thick', amount: 0.16 }],
};

/** Global modifiers distribute over local dimensions unless those are locked. */
const GLOBAL: Record<'muscle' | 'fat', Partial<Record<BodyParam, number>>> = {
  muscle: { shoulders: 0.4, upperBody: 0.5, arms: 0.8, thighs: 0.6, calves: 0.6, glutes: 0.4 },
  fat: { belly: 0.9, waist: 0.8, hips: 0.6, thighs: 0.6, arms: 0.4, chest: 0.4, glutes: 0.5 },
};

export function effectiveBody(shape: BodyShape, locks: BodyParam[]): BodyShape {
  const out = { ...shape };
  for (const g of ['muscle', 'fat'] as const) {
    const delta = shape[g] - 50;
    for (const [k, w] of Object.entries(GLOBAL[g]) as [BodyParam, number][]) {
      if (locks.includes(k)) continue;
      out[k] = Math.max(0, Math.min(100, out[k] + delta * w));
    }
  }
  return out;
}

export interface BodyRig {
  bones: Map<string, THREE.Bone>;
  rest: Map<string, { scale: THREE.Vector3; position: THREE.Vector3 }>;
  root: THREE.Object3D;
  rootScale: THREE.Vector3;
}

export function createBodyRig(root: THREE.Object3D): BodyRig {
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<string, { scale: THREE.Vector3; position: THREE.Vector3 }>();
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone && !bones.has(o.name)) {
      bones.set(o.name, o as THREE.Bone);
      rest.set(o.name, { scale: o.scale.clone(), position: o.position.clone() });
    }
  });
  return { bones, rest, root, rootScale: root.scale.clone() };
}

/** Which local axis points along the bone (towards its first child bone). */
function boneAxis(b: THREE.Bone): 'x' | 'y' | 'z' {
  const child = b.children.find((c) => (c as THREE.Bone).isBone);
  if (!child) return 'y';
  const p = child.position;
  const ax = Math.abs(p.x), ay = Math.abs(p.y), az = Math.abs(p.z);
  return ay >= ax && ay >= az ? 'y' : ax >= az ? 'x' : 'z';
}

/**
 * Bone-scale targets for a body shape. Called per frame after animation so
 * clips (which only write rotations/positions) never override the shape.
 */
export function applyBody(rig: BodyRig, shape: BodyShape, locks: BodyParam[]) {
  const eff = effectiveBody(shape, locks);
  const scales = new Map<string, THREE.Vector3>();
  const get = (n: string) => {
    if (!scales.has(n)) scales.set(n, new THREE.Vector3(1, 1, 1));
    return scales.get(n)!;
  };
  for (const [param, effects] of Object.entries(EFFECTS) as [keyof typeof EFFECTS, Effect[]][]) {
    const t = (eff[param] - 50) / 50; // -1..1
    for (const e of effects) {
      for (const name of e.bones) {
        const b = rig.bones.get(name);
        if (!b) continue;
        const s = get(name);
        const f = 1 + t * e.amount;
        const ax = boneAxis(b);
        if (e.axis === 'uniform') s.multiplyScalar(f);
        else if (e.axis === 'length') s[ax] *= f;
        else for (const a of ['x', 'y', 'z'] as const) if (a !== ax) s[a] *= f;
      }
    }
  }
  // Leg/torso proportion: lengthen legs vs torso.
  const prop = (eff.proportions - 50) / 50;
  for (const n of ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) {
    const b = rig.bones.get(n);
    if (b) get(n)[boneAxis(b)] *= 1 + prop * 0.06;
  }
  for (const n of ['Spine', 'Spine01']) {
    const b = rig.bones.get(n);
    if (b) get(n)[boneAxis(b)] *= 1 - prop * 0.05;
  }

  // Apply with child compensation so thickness does not cascade.
  for (const [name, b] of rig.bones) {
    const r = rig.rest.get(name)!;
    const s = scales.get(name) ?? new THREE.Vector3(1, 1, 1);
    const parent = b.parent as THREE.Bone;
    const ps = parent && (parent as THREE.Bone).isBone ? scales.get(parent.name) : undefined;
    const comp = new THREE.Vector3(1, 1, 1);
    if (ps) {
      // Undo the parent's thickness on our own scale (length is inherited on purpose
      // through position, so only divide axes that are not the parent's length axis).
      const pax = boneAxis(parent);
      for (const a of ['x', 'y', 'z'] as const) if (a !== pax) comp[a] = 1 / ps[a];
    }
    b.scale.set(r.scale.x * s.x * comp.x, r.scale.y * s.y * comp.y, r.scale.z * s.z * comp.z);
  }
  // Height: uniform scale of the whole character (150–190 cm around 170).
  const h = 1 + ((eff.height - 50) / 50) * 0.11;
  rig.root.scale.copy(rig.rootScale).multiplyScalar(h);
}

export function heightCm(shape: BodyShape, base = 170): number {
  return Math.round(base * (1 + ((shape.height - 50) / 50) * 0.11));
}
