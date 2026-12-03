/**
 * Central controller – intent detection (spec §16). Recognises instructions
 * that must become *real* actions in the virtual world, before any language
 * model is involved, so the character never claims an action she did not do.
 */
export type WorldIntent =
  | { kind: 'sit'; target?: string }
  | { kind: 'stand' }
  | { kind: 'goto'; target: string }
  | { kind: 'come' }
  | { kind: 'look'; target: string }
  | { kind: 'wave' }
  | { kind: 'stop' };

export type Intent =
  | { type: 'world'; action: WorldIntent }
  | { type: 'memory'; action: 'recall-all' | 'forget-last' }
  | { type: 'expression'; expression: 'smile' | 'laugh' | 'surprise' }
  | { type: 'chat' };

const OBJ = '(sofa|couch|armchair|chair|coffee table|table|lamp|floor lamp|plant|bookshelf|shelf|window)';

export function detectIntent(text: string): Intent {
  const t = text.toLowerCase().trim();
  let m: RegExpMatchArray | null;
  if ((m = t.match(new RegExp(`\\b(?:sit|take a seat|have a seat|sit down)\\b(?:[^.?!]*?\\b(?:on|in|at)\\s+(?:the\\s+)?${OBJ})?`)))) {
    return { type: 'world', action: { kind: 'sit', target: m[1] } };
  }
  if (/\b(stand up|get up|rise)\b/.test(t)) return { type: 'world', action: { kind: 'stand' } };
  if (/\b(stop walking|stop moving|stay there|wait there|freeze)\b/.test(t)) return { type: 'world', action: { kind: 'stop' } };
  if ((m = t.match(new RegExp(`\\b(?:go|walk|move|head)\\s+(?:over\\s+)?(?:to|towards|toward|near|next to)\\s+(?:the\\s+)?${OBJ}`)))) {
    return { type: 'world', action: { kind: 'goto', target: m[1] } };
  }
  if (/\b(come (here|closer|over)|move closer|get closer|come to me)\b/.test(t)) return { type: 'world', action: { kind: 'come' } };
  if ((m = t.match(new RegExp(`\\blook (?:at|towards)\\s+(?:the\\s+)?${OBJ}`)))) return { type: 'world', action: { kind: 'look', target: m[1] } };
  if (/\b(wave|say hi with your hand)\b/.test(t)) return { type: 'world', action: { kind: 'wave' } };
  if (/\bwhat do you (remember|know) about me\b/.test(t)) return { type: 'memory', action: 'recall-all' };
  if (/\bforget (that|what i just said)\b/.test(t)) return { type: 'memory', action: 'forget-last' };
  return { type: 'chat' };
}
