import { describe, it, expect } from 'vitest';
import { FACE_PROFILES, resolveFace, faceDistance } from '../src/engines/customization/faceProfiles';
import { HAIRSTYLES } from '../src/engines/customization/hairstyles';
import { describeToPatch } from '../src/engines/customization/describe';
import { newCharacter, SKIN_TONES, HERITAGE_OPTIONS, EYE_COLORS } from '../src/engines/customization/defaults';
import { clampAge, MIN_AGE } from '../src/engines/customization/types';
import { effectiveBody, heightCm } from '../src/engines/character/bodyRig';

describe('face profiles', () => {
  it('has 100 profiles with unique ids', () => {
    expect(FACE_PROFILES).toHaveLength(100);
    expect(new Set(FACE_PROFILES.map((p) => p.id)).size).toBe(100);
  });
  it('every pair of profiles is measurably different', () => {
    let min = Infinity;
    for (let i = 0; i < 100; i++) for (let j = i + 1; j < 100; j++) min = Math.min(min, faceDistance(FACE_PROFILES[i].values, FACE_PROFILES[j].values));
    expect(min).toBeGreaterThan(0.15);
  });
  it('fine tuning shifts the resolved face', () => {
    const a = resolveFace(1, {});
    const b = resolveFace(1, { jawWidth: 40 });
    expect(b.jawWidth).not.toBe(a.jawWidth);
  });
});

describe('libraries', () => {
  it('100 unique hairstyles with Meshy prompts', () => {
    expect(HAIRSTYLES).toHaveLength(100);
    expect(new Set(HAIRSTYLES.map((h) => h.id)).size).toBe(100);
    expect(new Set(HAIRSTYLES.map((h) => `${h.length}|${h.texture}|${h.form}|${h.part}|${h.bangs}`)).size).toBe(100);
    expect(HAIRSTYLES.every((h) => h.meshyPrompt.length > 40)).toBe(true);
  });
  it('12 skin tones, 12 heritage options, 12 eye colours × 3 shades', () => {
    expect(SKIN_TONES).toHaveLength(12);
    expect(HERITAGE_OPTIONS).toHaveLength(12);
    expect(EYE_COLORS).toHaveLength(12);
    expect(EYE_COLORS.every((e) => e.shades.length === 3)).toBe(true);
  });
});

describe('adult-only rule', () => {
  it('clamps every age to 18+', () => {
    expect(clampAge(12)).toBe(MIN_AGE);
    expect(clampAge(NaN)).toBe(MIN_AGE);
    expect(clampAge(34.6)).toBe(35);
  });
  it('describe() never produces a minor and says so', () => {
    const r = describeToPatch('She is 16 years old');
    const c = newCharacter('x');
    r.patch(c);
    expect(c.appearance.age).toBe(18);
    expect(r.notes.join(' ')).toMatch(/raised to 18/);
  });
  it('new characters default to adult, daily life off', () => {
    const c = newCharacter();
    expect(c.appearance.age).toBeGreaterThanOrEqual(18);
    expect(c.settings.dailyLife).toBe(false);
  });
});

describe('describeToPatch', () => {
  it('maps a natural description to concrete settings', () => {
    const c = newCharacter('');
    const r = describeToPatch('A funny, caring woman named Nora in her early thirties with long wavy auburn hair, green eyes, freckles, athletic and tall');
    r.patch(c);
    expect(c.name).toBe('Nora');
    expect(c.appearance.age).toBe(35);
    expect(c.appearance.hair.color).toBe('#7a3220');
    expect(c.appearance.freckles).toBeGreaterThan(0);
    expect(c.appearance.body.height).toBeGreaterThan(50);
    expect(c.appearance.body.muscle).toBeGreaterThan(50);
    expect(c.personality.humor).toBeGreaterThan(70);
    expect(c.personality.caring).toBeGreaterThan(70);
  });
});

describe('body', () => {
  it('locked parameters are not changed by global muscle/fat', () => {
    const base = newCharacter().appearance.body;
    const shape = { ...base, muscle: 100, fat: 0 };
    const unlocked = effectiveBody(shape, []);
    const locked = effectiveBody(shape, ['arms']);
    expect(locked.arms).toBe(shape.arms);
    expect(unlocked.arms).not.toBe(shape.arms);
  });
  it('height slider changes the height', () => {
    const b = newCharacter().appearance.body;
    expect(heightCm({ ...b, height: 100 })).toBeGreaterThan(heightCm(b));
  });
});
