/**
 * Optional cloud step for AI character generation (spec §9.1): asks the
 * server-side model router (task "character-design") for a structured JSON
 * patch. The result is validated field by field and clamped to legal ranges –
 * the model can never set an age under 18 or touch unknown fields.
 */
import type { Character } from './types';
import { clampAge } from './types';
import { TRAIT_IDS, type TraitId } from '../personality/traits';
import { FACE_PROFILES } from './faceProfiles';
import { HAIRSTYLES } from './hairstyles';

const SYSTEM = `You turn a user's description of an adult AI character into JSON for a character creator.
Return ONLY a JSON object, no prose. Allowed keys (all optional):
name (string), age (integer 18-90), faceArchetype (one of: ${[...new Set(FACE_PROFILES.map((p) => p.archetype))].join(', ')}),
hairLength (pixie|short|bob|medium|long|very long), hairTexture (straight|wavy|curly|coily), hairColor (#rrggbb), skinTone (#rrggbb), eyeColor (#rrggbb),
body (object of 0-100 numbers, 50 = average, keys: height, shoulders, chest, waist, hips, glutes, arms, thighs, muscle, fat),
personality (object of 0-100 numbers, keys: ${TRAIT_IDS.join(', ')}),
voice (object: pitch, depth, warmth, energy 0-100; style conversational|calm|upbeat|professional).
Characters are always adults (18+). Never describe or imply a minor. Do not use ethnic stereotypes; only map explicit appearance words.`;

const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
const pct = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : undefined);

export async function cloudDescribe(text: string): Promise<{ patch: (c: Character) => void; notes: string[] } | { error: string }> {
  let res: Response;
  try {
    res = await fetch('/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ system: SYSTEM, task: 'character-design', messages: [{ role: 'user', content: text.slice(0, 4000) }] }),
    });
  } catch { return { error: 'Could not reach the AI service.' }; }
  if (res.status === 503) return { error: 'Cloud AI is not configured on the server yet.' };
  if (!res.ok) return { error: `AI service error (${res.status}).` };
  const raw = await res.text();
  const m = raw.match(/\{[\s\S]*\}/);
  let j: Record<string, unknown>;
  try { j = JSON.parse(m?.[0] ?? ''); } catch { return { error: 'The AI answer was not valid JSON.' }; }

  const notes: string[] = [];
  const ops: ((c: Character) => void)[] = [];
  if (typeof j.name === 'string' && j.name.trim()) { const n = j.name.trim().slice(0, 40); ops.push((c) => { c.name = n; }); notes.push(`Name: ${n}`); }
  if (typeof j.age === 'number') { const a = clampAge(j.age); ops.push((c) => { c.appearance.age = a; }); notes.push(`Age: ${a}`); }
  if (typeof j.faceArchetype === 'string') {
    const fp = FACE_PROFILES.find((p) => p.archetype.toLowerCase() === String(j.faceArchetype).toLowerCase());
    if (fp) { ops.push((c) => { c.appearance.faceProfileId = fp.id; }); notes.push(`Face: ${fp.archetype}`); }
  }
  if (j.hairLength || j.hairTexture) {
    const h = HAIRSTYLES.find((x) => (!j.hairLength || x.length === j.hairLength) && (!j.hairTexture || x.texture === j.hairTexture));
    if (h) { ops.push((c) => { c.appearance.hair.styleId = h.id; }); notes.push(`Hairstyle: ${h.name}`); }
  }
  const hc = hex(j.hairColor); if (hc) ops.push((c) => { c.appearance.hair.color = hc; });
  const sk = hex(j.skinTone); if (sk) { ops.push((c) => { c.appearance.skinTone = sk; }); notes.push('Skin tone'); }
  const ec = hex(j.eyeColor); if (ec) ops.push((c) => { c.appearance.eyeColor = ec; });
  if (j.body && typeof j.body === 'object') {
    for (const [k, v] of Object.entries(j.body as Record<string, unknown>)) {
      const n = pct(v);
      if (n !== undefined && k in ({ height: 1, shoulders: 1, chest: 1, waist: 1, hips: 1, glutes: 1, arms: 1, thighs: 1, muscle: 1, fat: 1 })) {
        ops.push((c) => { (c.appearance.body as Record<string, number>)[k] = n; });
      }
    }
    notes.push('Body shape');
  }
  if (j.personality && typeof j.personality === 'object') {
    for (const [k, v] of Object.entries(j.personality as Record<string, unknown>)) {
      const n = pct(v);
      if (n !== undefined && (TRAIT_IDS as string[]).includes(k)) ops.push((c) => { c.personality[k as TraitId] = n; });
    }
    notes.push('Personality');
  }
  if (j.voice && typeof j.voice === 'object') {
    const v = j.voice as Record<string, unknown>;
    for (const k of ['pitch', 'depth', 'warmth', 'energy'] as const) { const n = pct(v[k]); if (n !== undefined) ops.push((c) => { c.voice[k] = n; }); }
    if (['conversational', 'calm', 'upbeat', 'professional'].includes(String(v.style))) ops.push((c) => { c.voice.style = v.style as Character['voice']['style']; });
    notes.push('Voice');
  }
  return { patch: (c) => ops.forEach((o) => o(c)), notes };
}
