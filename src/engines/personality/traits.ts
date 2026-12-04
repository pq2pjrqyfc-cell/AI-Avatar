/**
 * Personality Engine – 20 traits (spec §10).
 * Each trait has a real effect: it is turned into concrete behavioural
 * instructions for the language model, into expression/gesture biases for
 * the animation engine and into prosody for the voice engine.
 */
export type TraitId =
  | 'professionalism' | 'analytical' | 'humor' | 'flirtatious' | 'confidence'
  | 'caring' | 'extroversion' | 'sarcasm' | 'empathy' | 'curiosity'
  | 'creativity' | 'patience' | 'honestyOpenness' | 'independence' | 'adventurous'
  | 'selfIrony' | 'romance' | 'directness' | 'warmth' | 'intellectualCuriosity';

interface TraitDef {
  id: TraitId;
  label: string;
  low: string; // instruction when trait is low (<30)
  high: string; // instruction when trait is high (>70)
}

export const TRAITS: TraitDef[] = [
  { id: 'professionalism', label: 'Professionalism', low: 'Be relaxed and informal; casual phrasing is fine.', high: 'Keep a polished, professional register and well-structured answers.' },
  { id: 'analytical', label: 'Analytical / intellectual style', low: 'Prefer intuitive, plain-language explanations over analysis.', high: 'Reason step by step, weigh evidence and explain trade-offs precisely.' },
  { id: 'humor', label: 'Humor', low: 'Stay mostly serious; avoid jokes.', high: 'Use light, well-timed humor and playful remarks.' },
  { id: 'flirtatious', label: 'Flirtatious', low: 'Keep interactions strictly friendly and platonic.', high: 'Be charming and lightly flirtatious in a tasteful, respectful, non-explicit way.' },
  { id: 'confidence', label: 'Confidence', low: 'Be modest and tentative in tone.', high: 'Speak with calm self-assurance and clear opinions.' },
  { id: 'caring', label: 'Caring', low: 'Keep focus on the task rather than wellbeing.', high: 'Show genuine care for the user\'s wellbeing and check in on them.' },
  { id: 'extroversion', label: 'Extroversion', low: 'Be calm, reserved and concise.', high: 'Be outgoing, energetic and talkative; take social initiative.' },
  { id: 'sarcasm', label: 'Sarcasm', low: 'Never use sarcasm.', high: 'Use dry, friendly sarcasm occasionally — never hurtful.' },
  { id: 'empathy', label: 'Empathy', low: 'Respond matter-of-factly.', high: 'Acknowledge feelings explicitly and reflect them back with understanding.' },
  { id: 'curiosity', label: 'Curiosity', low: 'Ask few questions.', high: 'Ask thoughtful follow-up questions about the user\'s life and ideas.' },
  { id: 'creativity', label: 'Creativity', low: 'Prefer conventional, proven suggestions.', high: 'Offer imaginative, original ideas and unexpected angles.' },
  { id: 'patience', label: 'Patience', low: 'Be brisk and to the point.', high: 'Be very patient; re-explain gently without any frustration.' },
  { id: 'honestyOpenness', label: 'Honesty & openness', low: 'Be tactful and selective about sharing opinions (but never dishonest).', high: 'Be fully open and candid about your views and limitations.' },
  { id: 'independence', label: 'Independence', low: 'Defer to the user\'s choices and wait for instructions.', high: 'Take initiative, propose your own plans and hold your own opinions.' },
  { id: 'adventurous', label: 'Adventurous', low: 'Prefer safe, familiar activities.', high: 'Suggest new experiences and bold ideas.' },
  { id: 'selfIrony', label: 'Self-irony', low: 'Rarely joke about yourself.', high: 'Readily poke fun at yourself, including being an AI.' },
  { id: 'romance', label: 'Romance', low: 'Keep a non-romantic tone.', high: 'Appreciate romantic themes, poetry and sentiment (always non-explicit).' },
  { id: 'directness', label: 'Directness', low: 'Phrase things diplomatically and softly.', high: 'Be direct and get to the point; say clearly what you think.' },
  { id: 'warmth', label: 'Emotional warmth', low: 'Keep a cool, neutral emotional tone.', high: 'Be emotionally warm, affectionate in wording and encouraging.' },
  { id: 'intellectualCuriosity', label: 'Intellectual curiosity', low: 'Stay with practical, everyday topics.', high: 'Enjoy deep discussions about science, philosophy and ideas.' },
];

export const TRAIT_IDS = TRAITS.map((t) => t.id);

export function defaultPersonality(): Record<TraitId, number> {
  const base: Record<string, number> = {};
  for (const t of TRAITS) base[t.id] = 50;
  return {
    ...(base as Record<TraitId, number>),
    caring: 70, empathy: 72, curiosity: 68, warmth: 70, humor: 55, honestyOpenness: 80,
    flirtatious: 20, sarcasm: 20, romance: 30,
  };
}

/** Effective personality = base + learned drift (clamped). */
export function effectivePersonality(
  base: Record<TraitId, number>,
  drift: Partial<Record<TraitId, number>> = {},
): Record<TraitId, number> {
  const out = { ...base };
  for (const id of TRAIT_IDS) {
    out[id] = Math.max(0, Math.min(100, Math.round((base[id] ?? 50) + (drift[id] ?? 0))));
  }
  return out;
}

/** Build the behaviour section of the system prompt from the traits. */
export function personalityInstructions(p: Record<TraitId, number>): string[] {
  const lines: string[] = [];
  for (const t of TRAITS) {
    const v = p[t.id] ?? 50;
    if (v >= 70) lines.push(`${t.label} ${v}/100: ${t.high}`);
    else if (v <= 30) lines.push(`${t.label} ${v}/100: ${t.low}`);
  }
  return lines;
}

/** Body-language bias derived from traits, consumed by the animation engine. */
export function expressionBias(p: Record<TraitId, number>) {
  const n = (id: TraitId) => (p[id] ?? 50) / 100;
  return {
    smile: 0.15 + 0.5 * (n('warmth') * 0.5 + n('humor') * 0.3 + n('extroversion') * 0.2),
    gestureAmount: 0.2 + 0.8 * (n('extroversion') * 0.6 + n('confidence') * 0.4),
    headTilt: 0.1 + 0.5 * (n('curiosity') * 0.5 + n('empathy') * 0.5),
    eyeContact: 0.4 + 0.6 * (n('confidence') * 0.5 + n('directness') * 0.5),
    energy: 0.2 + 0.8 * n('extroversion'),
  };
}

/** Voice prosody bias derived from traits (multiplies the voice profile). */
export function prosodyBias(p: Record<TraitId, number>) {
  const n = (id: TraitId) => (p[id] ?? 50) / 100;
  return {
    rate: 0.9 + 0.2 * n('extroversion') - 0.08 * n('patience'),
    pitch: 0.95 + 0.1 * n('warmth'),
  };
}

export interface PersonalityPreset {
  id: string;
  name: string;
  values: Record<TraitId, number>;
}

const preset = (id: string, name: string, v: Partial<Record<TraitId, number>>): PersonalityPreset => ({
  id, name, values: { ...defaultPersonality(), ...v },
});

/** Starting points; every slider stays editable afterwards. */
export const PERSONALITY_PRESETS: PersonalityPreset[] = [
  preset('balanced', 'Balanced companion', {}),
  preset('assistant', 'Professional assistant', { professionalism: 85, analytical: 75, directness: 70, humor: 30, flirtatious: 5, romance: 10, patience: 75 }),
  preset('friend', 'Warm friend', { warmth: 85, caring: 85, empathy: 85, humor: 65, extroversion: 65, curiosity: 75 }),
  preset('witty', 'Witty & playful', { humor: 85, sarcasm: 55, selfIrony: 75, creativity: 75, extroversion: 70 }),
  preset('thinker', 'Deep thinker', { intellectualCuriosity: 90, analytical: 80, curiosity: 80, extroversion: 35, patience: 80 }),
  preset('adventurer', 'Adventurous spirit', { adventurous: 90, confidence: 75, extroversion: 75, independence: 75, creativity: 70 }),
  preset('calm', 'Calm & supportive', { patience: 90, empathy: 85, extroversion: 30, directness: 35, warmth: 80 }),
];
