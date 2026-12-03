/**
 * AI-based character generation (spec §9.1): turns a free-text (or spoken)
 * description into a concrete configuration. A deterministic local parser
 * handles the common vocabulary offline; when cloud AI is available the
 * Create screen also asks the model router (task "character-design") for a
 * JSON patch and merges it. Nothing is saved until the user approves.
 */
import type { Character, Undertone } from './types';
import { clampAge } from './types';
import { SKIN_TONES, HERITAGE_OPTIONS, EYE_COLORS } from './defaults';
import { HAIRSTYLES } from './hairstyles';
import { FACE_PROFILES } from './faceProfiles';
import type { TraitId } from '../personality/traits';

export interface DescribeResult { patch: (c: Character) => void; notes: string[] }

const HAIR_COLORS: Record<string, string> = {
  black: '#1a1412', 'dark brown': '#3b2a20', brown: '#5a3d2b', chestnut: '#6b3a22', auburn: '#7a3220', red: '#9c3b1f', ginger: '#b5562a',
  'light brown': '#8a6447', 'dirty blonde': '#a8875a', blonde: '#d8b977', platinum: '#e9e2cf', grey: '#9a9a9a', gray: '#9a9a9a', silver: '#c8c8cc', white: '#eeeeee',
  pink: '#d77fa1', blue: '#3d6fd1', purple: '#7d4bb5', green: '#3f8f5a',
};

const TRAIT_WORDS: [RegExp, TraitId, number][] = [
  [/\bfunny|humou?r|witty\b/, 'humor', 80], [/\bserious\b/, 'humor', 25], [/\bsarcastic\b/, 'sarcasm', 75],
  [/\bcaring|kind|sweet\b/, 'caring', 85], [/\bempath/, 'empathy', 85], [/\bconfident|bold\b/, 'confidence', 80],
  [/\bshy|introvert|quiet\b/, 'extroversion', 25], [/\boutgoing|extrovert|bubbly|energetic\b/, 'extroversion', 85],
  [/\bcurious\b/, 'curiosity', 85], [/\bcreative|artistic\b/, 'creativity', 85], [/\bpatient|calm\b/, 'patience', 80],
  [/\bprofessional|business\b/, 'professionalism', 85], [/\banalytic|smart|intellectual|nerdy\b/, 'analytical', 80],
  [/\badventur/, 'adventurous', 85], [/\bromantic\b/, 'romance', 75], [/\bdirect|blunt|straightforward\b/, 'directness', 85],
  [/\bwarm|affectionate\b/, 'warmth', 85], [/\bflirt/, 'flirtatious', 65], [/\bindependent\b/, 'independence', 80],
  [/\bphilosoph|deep thinker\b/, 'intellectualCuriosity', 85], [/\bself-?ironic|self-?deprecating\b/, 'selfIrony', 80],
];

/** Danish words → the English vocabulary below, so Danish descriptions work offline too. */
const DA_WORDS: [RegExp, string][] = [
  [/(?:hedder|ved navn|navnet er|navn er|hendes navn er)/g, 'named'],
  [/(?<![\p{L}])(\d{2})\s*år(?:s|ig)?(?![\p{L}])(?:\s*gammel)?/gu, '$1 years old'],
  [/i (?:starten|begyndelsen) af (?:tyverne|20'erne)/g, 'early twenties'], [/i (?:slutningen|midten) af (?:tyverne|20'erne)|i tyverne/g, 'in her twenties'],
  [/i (?:starten|begyndelsen) af (?:trediverne|30'erne)/g, 'early thirties'], [/i trediverne|i 30'erne/g, 'in her thirties'],
  [/i fyrrerne|i 40'erne/g, 'in her forties'], [/i halvtredserne|i 50'erne/g, 'in her fifties'],
  [/meget langt/g, 'very long'], [/(?<![\p{L}])langt?(?![\p{L}])/gu, 'long'], [/(?<![\p{L}])kort(?:t)?(?![\p{L}])/gu, 'short'], [/skulderlangt?|mellemlangt?/g, 'medium'],
  [/krøllet|krøller|krøllede/g, 'curly'], [/bølget|bølgede|bølger/g, 'wavy'], [/glat(?:te)?(?![\p{L}])/gu, 'straight'],
  [/hestehale/g, 'ponytail'], [/knold(?:en)?|hårknude/g, 'bun'], [/fletninger/g, 'braids'], [/fletning/g, 'braid'], [/pagehår|page(?![\p{L}])/gu, 'bob'],
  [/(?<![\p{L}])hår(?:et)?(?![\p{L}])/gu, 'hair'], [/øjne(?:ne)?/g, 'eyes'],
  [/mørkebrun[et]?/g, 'dark brown'], [/lysebrun[et]?/g, 'light brown'], [/kastanjebrun[et]?/g, 'chestnut'], [/rødbrun[et]?/g, 'auburn'],
  [/(?<![\p{L}])(?:lyst|lyse|blond[et]?|lys)(?![\p{L}])/gu, 'blonde'], [/platinblond[et]?/g, 'platinum'],
  [/(?<![\p{L}])sort[e]?(?![\p{L}])/gu, 'black'], [/(?<![\p{L}])brun[et]?(?![\p{L}])/gu, 'brown'], [/(?<![\p{L}])rød[te]?(?![\p{L}])|rødhåret/gu, 'red'],
  [/(?<![\p{L}])grå[t]?(?![\p{L}])/gu, 'grey'], [/sølv/g, 'silver'], [/(?<![\p{L}])hvid[te]?(?![\p{L}])/gu, 'white'],
  [/(?<![\p{L}])blå[t]?(?![\p{L}])/gu, 'blue'], [/(?<![\p{L}])grøn(?:ne|t)?(?![\p{L}])/gu, 'green'], [/hasselnød(?:de)?(?:brune)?/g, 'hazel'], [/lyserød[et]?/g, 'pink'], [/lilla/g, 'purple'],
  [/fregne(?:r|t)?/g, 'freckles'], [/bleg|lys hud/g, 'pale'], [/solbrun[et]?|brunet hud/g, 'tanned'], [/mørk hud/g, 'dark skin'],
  [/atletisk|sportslig|veltrænet/g, 'athletic'], [/kurvet|kurver|yppig/g, 'curvy'], [/slank|spinkel|petite|tynd/g, 'slim'], [/(?<![\p{L}])høj(?![\p{L}])/gu, 'tall'], [/(?<![\p{L}])(?:lav|lille)(?![\p{L}])/gu, 'small'], [/muskuløs|stærk/g, 'muscular'],
  [/rundt ansigt/g, 'round face'], [/hjerteformet/g, 'heart-shaped'], [/høje kindben/g, 'high cheekbones'], [/ovalt ansigt/g, 'oval face'],
  [/sjov|humoristisk|vittig/g, 'witty'], [/seriøs/g, 'serious'], [/sarkastisk/g, 'sarcastic'], [/omsorgsfuld|venlig|sød/g, 'kind'], [/empatisk/g, 'empathetic'],
  [/selvsikker|modig/g, 'confident'], [/genert|stille|introvert/g, 'shy'], [/udadvendt|energisk|livlig/g, 'outgoing'], [/nysgerrig/g, 'curious'], [/kreativ|kunstnerisk/g, 'creative'],
  [/tålmodig|rolig/g, 'calm'], [/professionel/g, 'professional'], [/klog|intelligent|analytisk/g, 'smart'], [/eventyrlysten/g, 'adventurous'], [/romantisk/g, 'romantic'],
  [/direkte|ligefrem/g, 'direct'], [/(?<![\p{L}])varm(?![\p{L}])|kærlig/gu, 'warm'], [/flirtende|flirtende/g, 'flirty'], [/selvstændig/g, 'independent'], [/filosofisk/g, 'philosophical'],
  [/(?:dyb|mørk) stemme/g, 'deep voice'], [/(?:blød|blid|rolig) stemme/g, 'soft voice'],
];

function translateDanish(text: string): { text: string; danish: boolean } {
  const danish = /[æøå]/i.test(text) || /(?<![\p{L}])(og|med|hun|hedder|en|der|har)(?![\p{L}])/iu.test(text);
  if (!danish) return { text, danish };
  let t = text.toLowerCase();
  for (const [re, en] of DA_WORDS) t = t.replace(re, en);
  // Keep the name's capital letter for the name rule.
  t = t.replace(/named\s+([\p{L}'-]+)/u, (_, n: string) => `named ${n.charAt(0).toUpperCase()}${n.slice(1)}`);
  return { text: t, danish };
}

export function describeToPatch(input: string): DescribeResult {
  const { text, danish } = translateDanish(input);
  const t = text.toLowerCase();
  const notes: string[] = [];
  const ops: ((c: Character) => void)[] = [];

  const name = text.match(/\b(?:named|called|name is|her name is)\s+([A-ZÆØÅ][\p{L}'-]{1,30})/u);
  if (name) { ops.push((c) => { c.name = name[1]; }); notes.push(`Name: ${name[1]}`); }

  const age = t.match(/\b(\d{2})\s*(?:-?\s*years?(?:\s*old)?|yo|år)\b/) ?? t.match(/\bage[d]?\s*(\d{2})\b/);
  const decade = t.match(/\b(?:in her|early|mid|late)\s*(twenties|thirties|forties|fifties|sixties|20s|30s|40s|50s|60s)\b/);
  let a: number | undefined;
  if (age) a = Number(age[1]);
  else if (decade) a = ({ twenties: 25, '20s': 25, thirties: 35, '30s': 35, forties: 45, '40s': 45, fifties: 55, '50s': 55, sixties: 65, '60s': 65 } as Record<string, number>)[decade[1]];
  if (a !== undefined) {
    const clamped = clampAge(a);
    if (a < 18) notes.push('Age was raised to 18 – all characters are adults.');
    ops.push((c) => { c.appearance.age = clamped; });
    notes.push(`Age: ${clamped}`);
  }

  const heritage = HERITAGE_OPTIONS.filter((h) => t.includes(h.toLowerCase()) || t.includes(h.toLowerCase().replace(' european', '').replace(' african', '')) && h.toLowerCase().split(' ')[0].length > 5 && t.includes(h.toLowerCase().split(' ')[0]));
  if (heritage.length) { ops.push((c) => { c.appearance.heritage = heritage; }); notes.push(`Look inspired by: ${heritage.join(', ')}`); }

  const skin = SKIN_TONES.find((s) => t.includes(s.name.toLowerCase()))
    ?? (/\b(pale|fair)\b/.test(t) ? SKIN_TONES[1] : /\b(tan|tanned)\b/.test(t) ? SKIN_TONES[4] : /\b(dark skin|deep skin)\b/.test(t) ? SKIN_TONES[10] : /\bbrown skin\b/.test(t) ? SKIN_TONES[8] : undefined);
  if (skin) { ops.push((c) => { c.appearance.skinTone = skin.hex; }); notes.push(`Skin: ${skin.name}`); }
  const und = (['warm', 'cool', 'neutral', 'olive'] as Undertone[]).find((u) => t.includes(`${u} undertone`) || (u === 'olive' && t.includes('olive skin')));
  if (und) ops.push((c) => { c.appearance.undertone = und; });
  if (/\bfreckle/.test(t)) { ops.push((c) => { c.appearance.freckles = 60; }); notes.push('Freckles'); }

  const eye = EYE_COLORS.find((e) => new RegExp(`\\b${e.name.toLowerCase()}(?:[- ]eyed| eyes)\\b`).test(t)) ?? (/\bhazel eyes\b/.test(t) ? EYE_COLORS[2] : undefined);
  if (eye) { ops.push((c) => { c.appearance.eyeColor = eye.shades[1]; }); notes.push(`Eyes: ${eye.name}`); }

  const hairColor = Object.keys(HAIR_COLORS).sort((x, y) => y.length - x.length).find((k) => new RegExp(`\\b${k}(?:[- ]haired|(?: [a-z]+){0,2} hair)\\b`).test(t) || (k === 'blonde' && /\bblonde?\b/.test(t)) || (k === 'red' && /\bredhead\b/.test(t)));
  const length = /\bpixie\b/.test(t) ? 'pixie' : /\bbob\b/.test(t) ? 'bob' : /\bvery long\b/.test(t) ? 'very long' : /\blong(?: [a-z]+){0,2} hair\b/.test(t) ? 'long' : /\bshort(?: [a-z]+){0,2} hair\b/.test(t) ? 'short' : /\b(shoulder|medium)\b/.test(t) ? 'medium' : undefined;
  const texture = /\bcoily|afro|kinky\b/.test(t) ? 'coily' : /\bcurl/.test(t) ? 'curly' : /\bwav/.test(t) ? 'wavy' : /\bstraight\b/.test(t) ? 'straight' : undefined;
  const form = /\bponytail\b/.test(t) ? 'ponytail' : /\bbun\b/.test(t) ? 'low bun' : /\bbraids\b/.test(t) ? 'two braids' : /\bbraid\b/.test(t) ? 'braid' : undefined;
  if (length || texture || form) {
    const best = HAIRSTYLES.map((h) => ({ h, s: (length && h.length === length ? 3 : 0) + (texture && h.texture === texture ? 2 : 0) + (form && h.form === form ? 2 : 0) + (h.form === 'loose' ? 0.5 : 0) }))
      .sort((a2, b) => b.s - a2.s)[0].h;
    ops.push((c) => { c.appearance.hair.styleId = best.id; });
    notes.push(`Hairstyle: ${best.name}`);
  }
  if (hairColor) { ops.push((c) => { c.appearance.hair.color = HAIR_COLORS[hairColor]; }); notes.push(`Hair colour: ${hairColor}`); }

  const body: [RegExp, (c: Character) => void, string][] = [
    [/\b(athletic|fit|sporty)\b/, (c) => { c.appearance.body.muscle = 68; c.appearance.body.fat = 38; }, 'Athletic build'],
    [/\b(curvy|voluptuous)\b/, (c) => { c.appearance.body.hips = 72; c.appearance.body.chest = 68; c.appearance.body.waist = 45; c.appearance.body.glutes = 70; }, 'Curvy build'],
    [/\b(slim|slender|petite|thin)\b/, (c) => { c.appearance.body.fat = 30; c.appearance.body.waist = 38; }, 'Slim build'],
    [/\b(plus[- ]size|full[- ]figured|heavier)\b/, (c) => { c.appearance.body.fat = 80; }, 'Fuller figure'],
    [/\b(tall)\b/, (c) => { c.appearance.body.height = 75; }, 'Tall'],
    [/\b(short|small)\b(?! hair)/, (c) => { c.appearance.body.height = 28; }, 'Shorter height'],
    [/\b(muscular|strong)\b/, (c) => { c.appearance.body.muscle = 85; }, 'Muscular'],
  ];
  for (const [re, fn, label] of body) if (re.test(t)) { ops.push(fn); notes.push(label); }

  const face: [RegExp, string][] = [[/\bround face\b/, 'Round'], [/\bheart[- ]shaped\b/, 'Heart'], [/\bsquare (face|jaw)\b/, 'Square'], [/\boval face\b/, 'Oval'], [/\b(high cheekbones|sculpted)\b/, 'Sculpted'], [/\blong face\b/, 'Long'], [/\bdiamond\b/, 'Diamond']];
  for (const [re, arch] of face) if (re.test(t)) {
    const fp = FACE_PROFILES.find((p) => p.archetype === arch);
    if (fp) { ops.push((c) => { c.appearance.faceProfileId = fp.id; }); notes.push(`Face: ${arch}`); }
    break;
  }

  for (const [re, id, v] of TRAIT_WORDS) if (re.test(t)) { ops.push((c) => { c.personality[id] = v; }); notes.push(`Personality: ${id} ${v}`); }

  if (danish) ops.push((c) => { c.voice.lang = 'da-DK'; c.voice.voiceName = undefined; });
  if (/\b(british|english accent)\b/.test(t)) ops.push((c) => { c.voice.lang = 'en-GB'; });
  if (/\b(australian)\b/.test(t)) ops.push((c) => { c.voice.lang = 'en-AU'; });
  if (/\b(deep|low) voice\b/.test(t)) ops.push((c) => { c.voice.depth = 75; c.voice.pitch = 35; });
  if (/\b(soft|gentle) voice\b/.test(t)) ops.push((c) => { c.voice.warmth = 85; c.voice.energy = 35; });

  return { patch: (c) => ops.forEach((o) => o(c)), notes };
}
