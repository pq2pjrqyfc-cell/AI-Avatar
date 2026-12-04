/**
 * 100 designed face profiles (spec §9.6).
 *
 * Each profile is a vector of parametric facial deformation weights that the
 * ProceduralFaceRig turns into real morph-target geometry on the head mesh.
 * Profiles are built from 10 hand-designed face-shape archetypes × 10 feature
 * variations, then checked for a minimum distance so no two profiles are the
 * same face under a different name (see tests/faceProfiles.test.ts).
 */
export type FaceParam =
  | 'faceWidth' | 'faceLength' | 'jawWidth' | 'jawAngle' | 'chin' | 'chinWidth'
  | 'cheekbones' | 'cheeks' | 'forehead' | 'noseWidth' | 'noseLength' | 'noseBridge'
  | 'eyeSize' | 'eyeSpacing' | 'eyeTilt' | 'lipFullness' | 'mouthWidth' | 'browHeight';

export const FACE_PARAMS: { id: FaceParam; label: string }[] = [
  { id: 'faceWidth', label: 'Face width' },
  { id: 'faceLength', label: 'Face length' },
  { id: 'jawWidth', label: 'Jawline width' },
  { id: 'jawAngle', label: 'Jaw angle' },
  { id: 'chin', label: 'Chin projection' },
  { id: 'chinWidth', label: 'Chin width' },
  { id: 'cheekbones', label: 'Cheekbones' },
  { id: 'cheeks', label: 'Cheek fullness' },
  { id: 'forehead', label: 'Forehead height' },
  { id: 'noseWidth', label: 'Nose width' },
  { id: 'noseLength', label: 'Nose length' },
  { id: 'noseBridge', label: 'Nose bridge' },
  { id: 'eyeSize', label: 'Eye size' },
  { id: 'eyeSpacing', label: 'Eye spacing' },
  { id: 'eyeTilt', label: 'Eye tilt' },
  { id: 'lipFullness', label: 'Lip fullness' },
  { id: 'mouthWidth', label: 'Mouth width' },
  { id: 'browHeight', label: 'Brow height' },
];

export type FaceVector = Record<FaceParam, number>; // each -1..1

export interface FaceProfile {
  id: number; // 1..100
  name: string;
  archetype: string;
  values: FaceVector;
}

const zero = (): FaceVector =>
  Object.fromEntries(FACE_PARAMS.map((p) => [p.id, 0])) as FaceVector;

// Ten face-shape archetypes, designed by hand.
const ARCHETYPES: { name: string; v: Partial<FaceVector> }[] = [
  { name: 'Oval', v: { faceLength: 0.15, jawWidth: -0.15, cheekbones: 0.2 } },
  { name: 'Round', v: { faceWidth: 0.35, faceLength: -0.3, cheeks: 0.45, jawAngle: -0.3, chin: -0.15 } },
  { name: 'Heart', v: { forehead: 0.3, cheekbones: 0.35, jawWidth: -0.45, chinWidth: -0.4, chin: 0.15 } },
  { name: 'Square', v: { jawWidth: 0.5, jawAngle: 0.55, chinWidth: 0.35, faceLength: -0.1 } },
  { name: 'Long', v: { faceLength: 0.55, faceWidth: -0.25, chin: 0.25, forehead: 0.25 } },
  { name: 'Diamond', v: { cheekbones: 0.6, forehead: -0.25, jawWidth: -0.35, chinWidth: -0.3 } },
  { name: 'Soft triangle', v: { jawWidth: 0.35, forehead: -0.3, cheeks: 0.25, chinWidth: 0.25 } },
  { name: 'Sculpted', v: { cheekbones: 0.5, cheeks: -0.4, jawAngle: 0.35, noseBridge: 0.3 } },
  { name: 'Petite', v: { faceWidth: -0.2, faceLength: -0.2, eyeSize: 0.35, noseLength: -0.3, chin: -0.1 } },
  { name: 'Strong', v: { faceWidth: 0.2, jawWidth: 0.3, chin: 0.45, noseBridge: 0.35, browHeight: -0.25 } },
];

// Ten feature variations (eyes / nose / lips / brows).
const FEATURES: { name: string; v: Partial<FaceVector> }[] = [
  { name: 'balanced', v: {} },
  { name: 'wide-set almond eyes', v: { eyeSpacing: 0.45, eyeTilt: 0.35, eyeSize: -0.1 } },
  { name: 'large eyes, small nose', v: { eyeSize: 0.5, noseWidth: -0.35, noseLength: -0.25 } },
  { name: 'full lips, wide mouth', v: { lipFullness: 0.6, mouthWidth: 0.35 } },
  { name: 'narrow nose, high bridge', v: { noseWidth: -0.45, noseBridge: 0.5, noseLength: 0.2 } },
  { name: 'close-set eyes, low brows', v: { eyeSpacing: -0.4, browHeight: -0.4 } },
  { name: 'upturned eyes, thin lips', v: { eyeTilt: 0.6, lipFullness: -0.4, mouthWidth: -0.2 } },
  { name: 'broad nose, full lips', v: { noseWidth: 0.5, lipFullness: 0.4, noseLength: -0.15 } },
  { name: 'high brows, downturned eyes', v: { browHeight: 0.5, eyeTilt: -0.45, eyeSize: 0.15 } },
  { name: 'small mouth, long nose', v: { mouthWidth: -0.45, noseLength: 0.45, lipFullness: 0.1 } },
];

// Deterministic PRNG so profile N is always the same face.
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(): FaceProfile[] {
  const out: FaceProfile[] = [];
  const rand = mulberry32(20261203);
  let id = 1;
  for (const a of ARCHETYPES) {
    for (const f of FEATURES) {
      const v = zero();
      for (const p of FACE_PARAMS) {
        const jitter = (rand() - 0.5) * 0.16; // subtle natural asymmetry of taste
        v[p.id] = Math.max(-1, Math.min(1, (a.v[p.id] ?? 0) + (f.v[p.id] ?? 0) + jitter));
      }
      out.push({
        id,
        name: `${String(id).padStart(3, '0')} · ${a.name}, ${f.name}`,
        archetype: a.name,
        values: v,
      });
      id++;
    }
  }
  return out;
}

export const FACE_PROFILES: FaceProfile[] = build();

export function faceProfile(id: number): FaceProfile {
  return FACE_PROFILES[Math.max(0, Math.min(FACE_PROFILES.length - 1, id - 1))];
}

/** Profile values plus the user's manual fine tuning (-50..50 → -0.5..0.5). */
export function resolveFace(profileId: number, adjust: Record<string, number> = {}): FaceVector {
  const base = faceProfile(profileId).values;
  const out = { ...base };
  for (const p of FACE_PARAMS) {
    out[p.id] = Math.max(-1, Math.min(1, base[p.id] + (adjust[p.id] ?? 0) / 100));
  }
  return out;
}

export function faceDistance(a: FaceVector, b: FaceVector): number {
  let s = 0;
  for (const p of FACE_PARAMS) s += (a[p.id] - b[p.id]) ** 2;
  return Math.sqrt(s);
}
