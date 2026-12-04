import { describe, it, expect } from 'vitest';
import { detectIntent, looksDanish } from '../src/engines/conversation/intent';
import { extractPersonalFacts } from '../src/engines/memory/memoryEngine';
import { describeToPatch } from '../src/engines/customization/describe';
import { newCharacter } from '../src/engines/customization/defaults';
import { confirmationDa } from '../src/engines/world/worldActions';

describe('Danish commands', () => {
  it.each([
    ['Kan du sætte dig i sofaen?', { kind: 'sit', target: 'sofa' }],
    ['Sæt dig i lænestolen', { kind: 'sit', target: 'armchair' }],
    ['Rejs dig op', { kind: 'stand' }],
    ['Gå hen til vinduet', { kind: 'goto', target: 'window' }],
    ['Kom herhen', { kind: 'come' }],
    ['Kig på lampen', { kind: 'look', target: 'floor lamp' }],
    ['Vink til mig', { kind: 'wave' }],
    ['Bliv der', { kind: 'stop' }],
  ])('%s', (t, action) => {
    expect(detectIntent(t)).toEqual({ type: 'world', action });
  });
  it('memory and plain chat', () => {
    expect(detectIntent('Hvad husker du om mig?')).toEqual({ type: 'memory', action: 'recall-all' });
    expect(detectIntent('Hvordan har du det i dag?').type).toBe('chat');
    expect(detectIntent('Stop talking about that').type).toBe('chat');
  });
  it('language guess', () => {
    expect(looksDanish('Hvordan har du det?')).toBe(true);
    expect(looksDanish('How are you today?')).toBe(false);
  });
  it('Danish action replies', () => {
    expect(confirmationDa({ ok: true, summary: 'Walked to the sofa and sat down.' })).toBe('Så, nu sidder jeg i sofaen.');
  });
});

describe('personal facts', () => {
  it('stops the name at "and"/"og"', () => {
    expect(extractPersonalFacts('My name is Mads and I love strong coffee').map((f) => f.text)).toEqual(['The user\'s name is Mads.', 'The user likes strong coffee.']);
    expect(extractPersonalFacts('Jeg hedder Mads og jeg elsker kaffe').map((f) => f.text)).toEqual(['The user\'s name is Mads.', 'The user likes kaffe (said in Danish).']);
    expect(extractPersonalFacts('jeg bor i Aarhus')[0].text).toBe('The user lives in Aarhus.');
  });
});

describe('Danish description', () => {
  it('fills name, age, hair, eyes and voice', () => {
    const c = newCharacter('x');
    describeToPatch('En rolig kvinde på 35 år der hedder Freja, med langt lyst krøllet hår og blå øjne.').patch(c);
    expect(c.name).toBe('Freja');
    expect(c.appearance.age).toBe(35);
    expect(c.appearance.hair.color).toBe('#d8b977');
    expect(c.appearance.eyeColor).toBe('#4a7fb5');
    expect(c.voice.lang).toBe('da-DK');
  });
  it('still clamps to adults', () => {
    const c = newCharacter('x');
    describeToPatch('En pige på 16 år der hedder Ida').patch(c);
    expect(c.appearance.age).toBe(18);
  });
});
