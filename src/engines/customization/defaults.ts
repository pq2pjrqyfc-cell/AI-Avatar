import { defaultPersonality } from '../personality/traits';
import { BODY_PARAMS, type BodyShape, type Character, type CharacterSnapshot, uid } from './types';

export const SKIN_TONES: { name: string; hex: string }[] = [
  { name: 'Porcelain', hex: '#f6e3d6' },
  { name: 'Ivory', hex: '#efd3bf' },
  { name: 'Light beige', hex: '#e6c0a2' },
  { name: 'Warm sand', hex: '#d9ab86' },
  { name: 'Honey', hex: '#c99368' },
  { name: 'Olive', hex: '#b88f62' },
  { name: 'Caramel', hex: '#a8754b' },
  { name: 'Amber', hex: '#93613c' },
  { name: 'Chestnut', hex: '#7c4e30' },
  { name: 'Mocha', hex: '#653e26' },
  { name: 'Espresso', hex: '#4d2e1c' },
  { name: 'Ebony', hex: '#372014' },
];

export const HERITAGE_OPTIONS = [
  'Northern European', 'Southern European', 'Eastern European', 'West African', 'East African',
  'North African', 'Middle Eastern', 'South Asian', 'East Asian', 'Southeast Asian',
  'Latin American', 'Polynesian',
];

/** Eye colours with light / medium / dark shades (spec §9.7). */
export const EYE_COLORS: { name: string; shades: [string, string, string] }[] = [
  { name: 'Blue', shades: ['#8db8e0', '#4a7fb5', '#1f4a7a'] },
  { name: 'Green', shades: ['#9cc69b', '#4f8a4c', '#2b5a2a'] },
  { name: 'Brown', shades: ['#a8763e', '#6b4423', '#3b2312'] },
  { name: 'Grey', shades: ['#c3c8cc', '#8b9299', '#5a6066'] },
  { name: 'Turquoise', shades: ['#7fd6d0', '#2fa6a0', '#17645f'] },
  { name: 'Yellow', shades: ['#f2dc7a', '#d6b52e', '#9a7f12'] },
  { name: 'Red', shades: ['#e88a8a', '#c0392b', '#7b1d14'] },
  { name: 'Violet', shades: ['#c6a8e8', '#8e5cc9', '#58308a'] },
  { name: 'Orange', shades: ['#f5b77a', '#e07b24', '#9c4c0e'] },
  { name: 'Pink', shades: ['#f5b3cf', '#e0659c', '#a3305f'] },
  { name: 'Black', shades: ['#3a3a3a', '#1e1e1e', '#0a0a0a'] },
  { name: 'White', shades: ['#ffffff', '#ececec', '#d6d6d6'] },
];

export function neutralBody(): BodyShape {
  return Object.fromEntries(BODY_PARAMS.map((p) => [p.id, 50])) as BodyShape;
}

export const DEFAULT_MODEL_ID = 'aiwoman_hero_v1';

export function newCharacter(name = 'Aria'): Character {
  const now = Date.now();
  const c: Character = {
    id: uid('char'),
    name,
    createdAt: now,
    updatedAt: now,
    approved: false,
    appearance: {
      age: 28,
      heritage: [],
      skinTone: '#e6c0a2',
      skinLightness: 0,
      undertone: 'neutral',
      freckles: 0,
      eyeColor: '#7a6a3a',
      faceProfileId: 1,
      faceAdjust: {},
      hair: { styleId: 'hair_046', color: '#3b2a20', length: 50, volume: 50, density: 50, curlSize: 30, part: 'center', bangs: 0 },
      body: neutralBody(),
      bodyLocks: [],
      modelId: DEFAULT_MODEL_ID,
    },
    personality: defaultPersonality(),
    personalityDrift: {},
    voice: {
      provider: 'browser', lang: deviceLang(), pitch: 55, depth: 45, rate: 50, warmth: 65,
      energy: 50, expressiveness: 60, formality: 40, style: 'conversational',
    },
    wardrobe: { garments: [], outfits: [] },
    history: [],
    settings: { autonomy: 30, personalityEvolution: true, dailyLife: false, cloudMemory: false },
  };
  return c;
}

export function snapshot(c: Character): CharacterSnapshot {
  return structuredClone({ name: c.name, appearance: c.appearance, personality: c.personality, voice: c.voice });
}

/** Danish devices start with a Danish voice and Danish speech recognition. */
export function deviceLang(): string {
  const l = typeof navigator !== 'undefined' ? navigator.language ?? '' : '';
  return /^da\b/i.test(l) ? 'da-DK' : 'en-US';
}

