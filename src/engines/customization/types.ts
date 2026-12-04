/**
 * Core data model for an AI Woman character.
 * Every character owns its own identity, model, personality, voice, memory
 * namespace, wardrobe, history and settings (spec §9).
 */
import type { TraitId } from '../personality/traits';

export const MIN_AGE = 18; // spec §9.2 – all characters are adults

export type BodyParam =
  | 'height'
  | 'shoulders'
  | 'upperBody'
  | 'chest'
  | 'waist'
  | 'belly'
  | 'hips'
  | 'glutes'
  | 'arms'
  | 'thighs'
  | 'calves'
  | 'muscle'
  | 'fat'
  | 'proportions';

export const BODY_PARAMS: { id: BodyParam; label: string }[] = [
  { id: 'height', label: 'Height' },
  { id: 'shoulders', label: 'Shoulder width' },
  { id: 'upperBody', label: 'Upper body' },
  { id: 'chest', label: 'Chest' },
  { id: 'waist', label: 'Waist' },
  { id: 'belly', label: 'Belly' },
  { id: 'hips', label: 'Hips' },
  { id: 'glutes', label: 'Glutes' },
  { id: 'arms', label: 'Arms' },
  { id: 'thighs', label: 'Thighs' },
  { id: 'calves', label: 'Calves' },
  { id: 'muscle', label: 'Muscle mass' },
  { id: 'fat', label: 'Fat distribution' },
  { id: 'proportions', label: 'Leg/torso proportions' },
];

/** All body values are 0..100, 50 = model default. */
export type BodyShape = Record<BodyParam, number>;

export type Undertone = 'warm' | 'cool' | 'neutral' | 'olive';

export interface HairSettings {
  styleId: string;
  color: string;
  length: number;
  volume: number;
  density: number;
  curlSize: number;
  part: 'left' | 'center' | 'right' | 'none';
  bangs: number;
}

export interface Appearance {
  age: number;
  heritage: string[]; // empty = skipped
  skinTone: string;
  skinLightness: number; // -50..50
  undertone: Undertone;
  freckles: number;
  eyeColor: string;
  faceProfileId: number; // 1..100
  faceAdjust: Record<string, number>; // fine tuning on top of profile, -50..50
  hair: HairSettings;
  body: BodyShape;
  bodyLocks: BodyParam[];
  modelId: string; // asset registry id of the base 3D model
}

export interface VoiceProfile {
  provider: 'browser' | 'cloud';
  voiceName?: string;
  lang: string; // BCP-47, en-US first; architecture supports da-DK etc.
  pitch: number; // 0..100
  depth: number;
  rate: number;
  warmth: number;
  energy: number;
  expressiveness: number;
  formality: number;
  style: 'conversational' | 'calm' | 'upbeat' | 'professional';
}

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  color: string;
  material: string;
  fit: string;
  style: string;
  occasion: string[];
  description: string;
  assetId?: string; // Meshy-generated asset once produced
  status: 'design' | 'generating' | 'ready' | 'failed';
  createdAt: number;
}

export type GarmentCategory =
  | 't-shirt' | 'shirt' | 'blouse' | 'sweater' | 'jacket' | 'trousers' | 'jeans'
  | 'skirt' | 'dress' | 'shoes' | 'accessory' | 'sportswear' | 'formal' | 'casual';

export interface Outfit {
  id: string;
  name: string;
  garmentIds: string[];
  occasion: string;
  collection?: string;
  createdAt: number;
}

export interface Wardrobe {
  garments: Garment[];
  outfits: Outfit[];
  currentOutfitId?: string;
}

export interface HistoryEntry {
  id: string;
  at: number;
  kind: 'created' | 'appearance' | 'personality' | 'voice' | 'wardrobe' | 'evolution' | 'restore' | 'interaction';
  summary: string;
  snapshot?: CharacterSnapshot;
}

export type CharacterSnapshot = Pick<Character, 'name' | 'appearance' | 'personality' | 'voice'>;

export interface CharacterSettings {
  autonomy: number; // 0..100
  personalityEvolution: boolean;
  dailyLife: boolean; // spec §24 – disabled by default
  cloudMemory: boolean;
}

export interface Character {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  approved: boolean;
  appearance: Appearance;
  personality: Record<TraitId, number>;
  personalityDrift: Partial<Record<TraitId, number>>; // learned evolution, reviewable & resettable
  voice: VoiceProfile;
  wardrobe: Wardrobe;
  history: HistoryEntry[];
  settings: CharacterSettings;
}

export function uid(prefix = 'id'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${rnd}`;
}

export function clampAge(age: number): number {
  if (!Number.isFinite(age)) return MIN_AGE;
  return Math.max(MIN_AGE, Math.min(90, Math.round(age)));
}
