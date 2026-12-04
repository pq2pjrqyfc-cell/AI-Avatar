import { describe, it, expect } from 'vitest';
import { detectIntent } from '../src/engines/conversation/intent';
import { buildSystemPrompt, evolvePersonality, EXPRESSION_TAG } from '../src/engines/conversation/brain';
import { newCharacter } from '../src/engines/customization/defaults';
import { personalityInstructions, defaultPersonality, PERSONALITY_PRESETS, TRAITS } from '../src/engines/personality/traits';
import { isEcho } from '../src/engines/voice/stt';
import { splitSentences } from '../src/engines/voice/tts';
import { buildTimeline, sampleTimeline, wordToVisemes } from '../src/engines/lipsync/visemes';

describe('intent detection', () => {
  it('turns the spec example into a real sit action', () => {
    expect(detectIntent('Could you sit on the sofa?')).toEqual({ type: 'world', action: { kind: 'sit', target: 'sofa' } });
  });
  it.each([
    ['please stand up', 'stand'], ['come closer', 'come'], ['walk to the window', 'goto'], ['look at the plant', 'look'], ['wave to me', 'wave'], ['stop walking', 'stop'],
  ])('%s → %s', (t, kind) => {
    const i = detectIntent(t);
    expect(i.type).toBe('world');
    expect(i.type === 'world' && i.action.kind).toBe(kind);
  });
  it('plain chat stays chat', () => {
    expect(detectIntent('How was your day?').type).toBe('chat');
  });
  it('memory commands', () => {
    expect(detectIntent('What do you remember about me?')).toEqual({ type: 'memory', action: 'recall-all' });
  });
});

describe('system prompt', () => {
  const c = newCharacter('Aria');
  it('always discloses AI identity and adulthood', () => {
    const s = buildSystemPrompt(c, [], 'room');
    expect(s).toMatch(/You are an AI/i);
    expect(s).toMatch(/never claim or pretend to be a human/i);
    expect(s).toMatch(/adult/i);
  });
  it('forbids invented memories and lists real ones with dates', () => {
    const s = buildSystemPrompt(c, [{ id: 'm', characterId: c.id, level: 'personal', category: 'interest', text: 'The user loves hiking.', createdAt: 0, updatedAt: Date.UTC(2026, 0, 2), importance: 0.5, status: 'approved', source: {} }], 'room');
    expect(s).toMatch(/Never invent memories/);
    expect(s).toMatch(/The user loves hiking/);
  });
  it('reports the real action result', () => {
    expect(buildSystemPrompt(c, [], 'room', { ok: false, summary: 'No path.' })).toMatch(/FAILED – No path/);
  });
});

describe('personality', () => {
  it('20 traits, presets complete', () => {
    expect(TRAITS).toHaveLength(20);
    for (const p of PERSONALITY_PRESETS) expect(Object.keys(p.values)).toHaveLength(20);
  });
  it('extreme traits produce instructions', () => {
    const p = { ...defaultPersonality(), humor: 95, sarcasm: 5 };
    const ins = personalityInstructions(p).join(' ');
    expect(ins).toMatch(/humor/i);
    expect(ins).toMatch(/Never use sarcasm/);
  });
  it('evolution is bounded to ±15', () => {
    let d = {};
    for (let i = 0; i < 100; i++) d = evolvePersonality(d, 'stop joking');
    expect((d as Record<string, number>).humor).toBe(-15);
  });
});

describe('voice & lip sync', () => {
  it('echo detection ignores own speech but not new words', () => {
    expect(isEcho('the sofa looks comfy', 'I think the sofa looks comfy today')).toBe(true);
    expect(isEcho('wait stop please', 'I think the sofa looks comfy today')).toBe(false);
  });
  it('sentences split for streaming speech', () => {
    expect(splitSentences('Hi there! How are you? Fine.')).toEqual(['Hi there!', 'How are you?', 'Fine.']);
  });
  it('builds a monotonic viseme timeline with open mouth on vowels', () => {
    const tl = buildTimeline('Hello Mads, nice to meet you.');
    expect(tl.duration).toBeGreaterThan(0.5);
    for (let i = 1; i < tl.keys.length; i++) expect(tl.keys[i].t).toBeGreaterThanOrEqual(tl.keys[i - 1].t);
    expect(wordToVisemes('map')).toContain('PP');
    const mid = sampleTimeline(tl, tl.words[0].start + 0.1);
    expect(mid.jawOpen).toBeGreaterThan(0);
  });
  it('emotion tag is parsed and stripped', () => {
    expect('[smile] Hi!'.replace(EXPRESSION_TAG, '')).toBe('Hi!');
  });
});
