/**
 * Lip Sync Engine – text → viseme timeline (spec §12).
 *
 * Words are converted to a grapheme-based phoneme approximation (English
 * digraphs handled), each phoneme maps to one of 9 viseme classes, and the
 * classes are timed using per-class durations scaled by the speaking rate.
 * The timeline is re-anchored to the real speech on every word-boundary event
 * from the TTS engine, so mouth shapes follow the actual audio timing.
 */
export type Viseme = 'sil' | 'PP' | 'FF' | 'TH' | 'DD' | 'kk' | 'CH' | 'SS' | 'nn' | 'RR' | 'aa' | 'E' | 'I' | 'O' | 'U';

/** Morph weights for each viseme on the procedural face rig targets. */
export const VISEME_SHAPES: Record<Viseme, { jawOpen: number; mouthWide: number; mouthRound: number }> = {
  sil: { jawOpen: 0, mouthWide: 0, mouthRound: 0 },
  PP: { jawOpen: 0, mouthWide: 0, mouthRound: 0.15 },
  FF: { jawOpen: 0.12, mouthWide: 0.2, mouthRound: 0 },
  TH: { jawOpen: 0.2, mouthWide: 0.1, mouthRound: 0 },
  DD: { jawOpen: 0.25, mouthWide: 0.15, mouthRound: 0 },
  kk: { jawOpen: 0.3, mouthWide: 0.1, mouthRound: 0 },
  CH: { jawOpen: 0.2, mouthWide: 0, mouthRound: 0.5 },
  SS: { jawOpen: 0.12, mouthWide: 0.35, mouthRound: 0 },
  nn: { jawOpen: 0.18, mouthWide: 0.1, mouthRound: 0 },
  RR: { jawOpen: 0.2, mouthWide: 0, mouthRound: 0.35 },
  aa: { jawOpen: 0.75, mouthWide: 0.2, mouthRound: 0 },
  E: { jawOpen: 0.4, mouthWide: 0.5, mouthRound: 0 },
  I: { jawOpen: 0.25, mouthWide: 0.65, mouthRound: 0 },
  O: { jawOpen: 0.5, mouthWide: 0, mouthRound: 0.7 },
  U: { jawOpen: 0.25, mouthWide: 0, mouthRound: 0.85 },
};

const DIGRAPHS: [string, Viseme][] = [
  ['tch', 'CH'], ['sch', 'SS'], ['th', 'TH'], ['sh', 'CH'], ['ch', 'CH'], ['ph', 'FF'], ['wh', 'U'], ['ng', 'nn'],
  ['ck', 'kk'], ['qu', 'kk'], ['oo', 'U'], ['ou', 'O'], ['ow', 'O'], ['ee', 'I'], ['ea', 'I'], ['ai', 'E'], ['ay', 'E'],
  ['oa', 'O'], ['oi', 'O'], ['au', 'O'], ['aw', 'O'], ['ie', 'I'], ['ei', 'E'], ['ey', 'E'],
];

const SINGLE: Record<string, Viseme> = {
  a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I',
  b: 'PP', p: 'PP', m: 'PP', f: 'FF', v: 'FF', w: 'U',
  t: 'DD', d: 'DD', l: 'DD', n: 'nn', k: 'kk', g: 'kk', c: 'kk', q: 'kk', x: 'kk', h: 'kk',
  s: 'SS', z: 'SS', j: 'CH', r: 'RR',
};

const DURATION: Record<Viseme, number> = {
  sil: 0.12, PP: 0.07, FF: 0.08, TH: 0.07, DD: 0.06, kk: 0.07, CH: 0.09, SS: 0.09, nn: 0.06, RR: 0.07,
  aa: 0.12, E: 0.1, I: 0.09, O: 0.12, U: 0.11,
};

export function wordToVisemes(word: string): Viseme[] {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  const out: Viseme[] = [];
  let i = 0;
  while (i < w.length) {
    const d = DIGRAPHS.find(([g]) => w.startsWith(g, i));
    if (d) { out.push(d[1]); i += d[0].length; continue; }
    // silent final e
    if (w[i] === 'e' && i === w.length - 1 && w.length > 2) { i++; continue; }
    const v = SINGLE[w[i]];
    if (v && out[out.length - 1] !== v) out.push(v);
    i++;
  }
  return out;
}

export interface VisemeKey { t: number; v: Viseme; wordIndex: number }
export interface WordSpan { word: string; charIndex: number; start: number; end: number }

export interface VisemeTimeline { keys: VisemeKey[]; words: WordSpan[]; duration: number }

/** rate: 1 = normal speaking rate. */
export function buildTimeline(text: string, rate = 1): VisemeTimeline {
  const keys: VisemeKey[] = [];
  const words: WordSpan[] = [];
  let t = 0;
  const re = /[A-Za-z']+|[.,!?;:]/g;
  let m: RegExpExecArray | null;
  let wi = 0;
  while ((m = re.exec(text))) {
    const tok = m[0];
    if (/^[.,!?;:]$/.test(tok)) {
      const pause = tok === ',' || tok === ';' || tok === ':' ? 0.18 : 0.32;
      keys.push({ t, v: 'sil', wordIndex: wi - 1 });
      t += pause / rate;
      continue;
    }
    const vs = wordToVisemes(tok);
    const start = t;
    for (const v of vs) {
      keys.push({ t, v, wordIndex: wi });
      t += DURATION[v] / rate;
    }
    t += 0.03 / rate; // inter-word gap
    words.push({ word: tok, charIndex: m.index, start, end: t });
    wi++;
  }
  keys.push({ t, v: 'sil', wordIndex: wi });
  return { keys, words, duration: t };
}

/** Index of the word whose text starts at or before a TTS boundary charIndex. */
export function wordAtChar(tl: VisemeTimeline, charIndex: number): number {
  let idx = 0;
  for (let i = 0; i < tl.words.length; i++) if (tl.words[i].charIndex <= charIndex) idx = i;
  return idx;
}

/** Smoothly blended mouth weights at time t (co-articulation via crossfade). */
export function sampleTimeline(tl: VisemeTimeline, t: number) {
  const k = tl.keys;
  if (!k.length || t <= 0) return VISEME_SHAPES.sil;
  let i = 0;
  while (i < k.length - 1 && k[i + 1].t <= t) i++;
  const a = k[i];
  const b = k[Math.min(i + 1, k.length - 1)];
  const span = Math.max(0.001, b.t - a.t);
  const x = Math.min(1, Math.max(0, (t - a.t) / span));
  // ease towards next shape in the last 40 % of the segment
  const blend = x < 0.6 ? 0 : (x - 0.6) / 0.4;
  const A = VISEME_SHAPES[a.v], B = VISEME_SHAPES[b.v];
  return {
    jawOpen: A.jawOpen + (B.jawOpen - A.jawOpen) * blend,
    mouthWide: A.mouthWide + (B.mouthWide - A.mouthWide) * blend,
    mouthRound: A.mouthRound + (B.mouthRound - A.mouthRound) * blend,
  };
}
