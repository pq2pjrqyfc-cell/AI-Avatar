import { describe, it, expect } from 'vitest';
import { NavGrid, pathLength, inRect } from '../src/engines/world/navigation';
import { LIVING_ROOM, obstacles, findObject } from '../src/engines/world/rooms';
import { stylistSuggestions, colorHarmony, garmentPrompt } from '../src/engines/fashion/stylist';
import { proactiveSuggestion, initiativeDelayMin } from '../src/engines/agent/agent';
import { newCharacter } from '../src/engines/customization/defaults';
import { qualityProfile, adaptQuality } from '../src/engines/performance/PerfMonitor';

describe('navigation', () => {
  const g = NavGrid.build(LIVING_ROOM.bounds, obstacles(LIVING_ROOM), 0.28);
  it('finds a collision-free path from spawn to the sofa approach point', () => {
    const p = g.findPath(LIVING_ROOM.spawn, { x: 0, z: -1.25 });
    expect(p).not.toBeNull();
    // the coffee table sits between them: the path must go around, never through it
    for (let i = 1; i < p!.length; i++) {
      const a = p![i - 1], b = p![i];
      for (let t = 0; t <= 1; t += 0.05) {
        const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        for (const o of obstacles(LIVING_ROOM)) expect(inRect(q, o, 0.15)).toBe(false);
      }
    }
    expect(pathLength(p!)).toBeGreaterThan(2.3); // detours around the table
    const end = p![p!.length - 1];
    expect(Math.hypot(end.x, end.z + 1.25)).toBeLessThan(0.15);
  });
  it('every seat approach is reachable', () => {
    for (const o of LIVING_ROOM.objects) for (const s of o.seats ?? []) expect(g.findPath(LIVING_ROOM.spawn, s.approach)).not.toBeNull();
  });
  it('object lookup understands synonyms', () => {
    expect(findObject(LIVING_ROOM, 'couch')?.id).toBe('sofa_1');
    expect(findObject(LIVING_ROOM, 'the chair')?.id).toBe('armchair_1');
  });
});

describe('fashion', () => {
  it('neutrals harmonise with anything', () => { expect(colorHarmony('#000000', '#ff0000')).toBe(1); });
  it('garment prompt describes an isolated adult garment', () => {
    expect(garmentPrompt({ id: 'g', name: 'x', category: 'dress', color: '#112233', material: 'silk', fit: 'slim', style: 'elegant', occasion: [], description: '', status: 'design', createdAt: 0 })).toMatch(/adult woman.*isolated garment/);
  });
  it('stylist flags missing shoes', () => {
    const s = stylistSuggestions([{ id: 'a', name: 'Tee', category: 't-shirt', color: '#ffffff', material: 'cotton', fit: 'regular', style: 'minimal', occasion: ['everyday'], description: '', status: 'design', createdAt: 0 }], 'everyday');
    expect(s.join(' ')).toMatch(/no shoes/i);
  });
});

describe('agent', () => {
  it('low autonomy never initiates', () => {
    const c = newCharacter(); c.settings.autonomy = 10;
    expect(initiativeDelayMin(10)).toBeNull();
    expect(proactiveSuggestion(c, 1e9, [], 0)).toBeNull();
  });
  it('follow-ups only use approved memories', () => {
    const c = newCharacter(); c.settings.autonomy = 90;
    const m = { id: 'm', characterId: c.id, level: 'personal' as const, category: 'goal', text: 'Run a marathon', createdAt: 0, updatedAt: 0, importance: 0.5, source: {} };
    expect(proactiveSuggestion(c, 1e9, [{ ...m, status: 'pending' }], 0)?.kind).toBe('check-in');
    expect(proactiveSuggestion(c, 1e9, [{ ...m, status: 'approved' }], 0)?.text).toMatch(/marathon/);
  });
});

describe('performance', () => {
  it('quality profiles map to LODs', () => {
    expect(qualityProfile('low').lod).toBe('mobile');
    expect(qualityProfile('ultra').lod).toBe('ultra');
  });
  it('auto quality steps down after sustained low FPS', () => {
    let s = { next: 'high' as const as 'low' | 'medium' | 'high' | 'ultra', lowStreak: 0 };
    for (let i = 0; i < 4; i++) s = adaptQuality(s.next, 20, s.lowStreak);
    expect(s.next).toBe('medium');
  });
});

describe('asset registry', async () => {
  const { CHARACTER_ASSETS, FURNITURE_ASSETS, propAsset } = await import('../src/engines/assets/registry');
  const { LIVING_ROOM } = await import('../src/engines/world/rooms');
  it('every look shares the hero animations and has 3 LODs and a skin reference', () => {
    const hero = CHARACTER_ASSETS[0];
    expect(CHARACTER_ASSETS.length).toBeGreaterThanOrEqual(3);
    for (const a of CHARACTER_ASSETS) {
      expect(a.animations).toEqual(hero.animations);
      expect(a.lods.map((l) => l.id)).toEqual(['mobile', 'high', 'ultra']);
      expect(a.skinSource).toMatch(/^#[0-9a-f]{6}$/);
      expect(a.look?.outfit).toBeTruthy();
    }
  });
  it('room furniture references registered Meshy assets', () => {
    const withAsset = LIVING_ROOM.objects.filter((o) => o.assetId);
    expect(withAsset.length).toBe(5);
    for (const o of withAsset) expect(propAsset(o.assetId)).toBeDefined();
    expect(FURNITURE_ASSETS.every((f) => f.meshyTaskIds.refine.length > 10)).toBe(true);
  });
});
