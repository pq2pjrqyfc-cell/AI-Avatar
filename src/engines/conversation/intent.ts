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

/** `\b` that also treats æ, ø and å as letters (JS `\b` is ASCII-only). */
const U = (re: RegExp) => new RegExp(re.source.replace(/\\b/g, '(?:(?<=\\p{L})(?!\\p{L})|(?<!\\p{L})(?=\\p{L}))'), 'u');

/** Danish object words → the English object names used by the room. */
const DA_OBJECTS: [RegExp, string][] = [
  [U(/\b(?:sofabord(?:et)?|kaffebord(?:et)?|bord(?:et)?)\b/), 'coffee table'],
  [U(/\b(?:sofa(?:en)?|sofa'en|briks(?:en)?)\b/), 'sofa'],
  [U(/\b(?:lænestol(?:en)?|stol(?:en)?)\b/), 'armchair'],
  [U(/\b(?:standerlampe(?:n)?|gulvlampe(?:n)?|lampe(?:n)?)\b/), 'floor lamp'],
  [U(/\b(?:plante(?:n)?|potteplante(?:n)?|blomst(?:en)?)\b/), 'plant'],
  [U(/\b(?:bogreol(?:en)?|reol(?:en)?|hylde(?:n)?)\b/), 'bookshelf'],
  [U(/\b(?:vindue(?:t)?|vinduet)\b/), 'window'],
];
const daObject = (t: string) => DA_OBJECTS.find(([re]) => re.test(t))?.[1];

/** Danish phrasings of the same commands ("Kan du sætte dig i sofaen?"). */
function detectDanish(t: string): Intent | null {
  const obj = daObject(t);
  if (U(/\b(?:sæt(?:te)? dig|sid(?:de)? ned|tag plads|sætte dig ned)\b/).test(t)) return { type: 'world', action: { kind: 'sit', target: obj } };
  if (U(/\b(?:rejs(?:e)? dig|stå op|stil dig op|kom op at stå)\b/).test(t)) return { type: 'world', action: { kind: 'stand' } };
  if (U(/\b(?:stop med at gå|stands|bliv (?:der|stående)|stå stille|vent der)\b/).test(t)) return { type: 'world', action: { kind: 'stop' } };
  if (obj && U(/\b(?:gå|gå hen|bevæg dig|går)\b.*\b(?:til|hen til|over til|ved siden af|tæt på|mod)\b/).test(t)) return { type: 'world', action: { kind: 'goto', target: obj } };
  if (U(/\b(?:kom (?:her|herhen|hen til mig|tættere|nærmere)|kom over til mig|ryk tættere)\b/).test(t)) return { type: 'world', action: { kind: 'come' } };
  if (obj && U(/\b(?:kig|se|kigge|vend dig)\b.*\b(?:på|mod|hen mod)\b/).test(t)) return { type: 'world', action: { kind: 'look', target: obj } };
  if (U(/\b(?:vink(?:e)?|sig hej med hånden)\b/).test(t)) return { type: 'world', action: { kind: 'wave' } };
  if (U(/\bhvad (?:husker|ved) du om mig\b/).test(t)) return { type: 'memory', action: 'recall-all' };
  if (U(/\bglem (?:det|det jeg lige sagde|det sidste)\b/).test(t)) return { type: 'memory', action: 'forget-last' };
  return null;
}

/** Clearly English text (used so a Danish voice setting does not force Danish replies). */
export function looksEnglish(text: string): boolean {
  return /\b(the|you|your|what|how|please|tell|me|my|i|is|are|can|do|a|an|it|joke|hello|hi)\b/i.test(text) && !/[æøå]/i.test(text);
}

/** Rough language guess for offline replies: Danish if it has typical Danish words or letters. */
export function looksDanish(text: string): boolean {
  const t = text.toLowerCase();
  return /[æøå]/.test(t) || U(/\b(jeg|du|dig|mig|ikke|hvad|hvordan|kan|hej|tak|og|det|er|en|et|til|på|med|hedder)\b/).test(t) && !U(/\b(the|you|and|is|what|how)\b/).test(t);
}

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
  return detectDanish(t) ?? { type: 'chat' };
}
