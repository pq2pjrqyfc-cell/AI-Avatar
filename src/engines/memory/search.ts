/**
 * Local semantic-ish search for the Memory Engine.
 *
 * Uses BM25 over normalised tokens plus a hashed character-trigram vector
 * (cosine) so paraphrases with shared stems still match. Works fully
 * offline; the cloud backend can swap in pgvector embeddings later through
 * the same `rank` interface (see ARCHITECTURE.md).
 */
const STOP = new Set(
  'a an the and or but if of to in on at for with is are was were be been am i you me my your we our it this that these those do does did have has had not no yes so as by from about what which who how when where why can could would should will just like'.split(' '),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

/** Very small English stemmer (plural/verb endings). */
export function stem(t: string): string {
  if (t.length > 5 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 4 && t.endsWith('ed')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

const DIM = 256;
export function trigramVector(text: string): Float32Array {
  const v = new Float32Array(DIM);
  const s = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  for (let i = 0; i < s.length - 2; i++) {
    let h = 2166136261;
    for (let j = 0; j < 3; j++) h = Math.imul(h ^ s.charCodeAt(i + j), 16777619);
    v[(h >>> 0) % DIM] += 1;
  }
  let n = 0;
  for (let i = 0; i < DIM; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < DIM; i++) v[i] /= n;
  return v;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export interface Doc { id: string; text: string; }

export function rank<T extends Doc>(query: string, docs: T[], limit = 8): { doc: T; score: number }[] {
  const q = tokenize(query);
  if (!docs.length) return [];
  const toks = docs.map((d) => tokenize(d.text));
  const avg = toks.reduce((s, t) => s + t.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  const qv = trigramVector(query);
  const k1 = 1.4, b = 0.75, N = docs.length;
  const scored = docs.map((doc, i) => {
    const tf = new Map<string, number>();
    for (const w of toks[i]) tf.set(w, (tf.get(w) ?? 0) + 1);
    let bm = 0;
    for (const w of q) {
      const f = tf.get(w);
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      bm += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks[i].length) / avg)));
    }
    const sem = cosine(qv, trigramVector(doc.text));
    return { doc, score: bm + 2 * sem };
  });
  return scored.filter((s) => s.score > 0.35).sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Near-duplicate check used before writing a new memory. */
export function isDuplicate(a: string, b: string): boolean {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (!ta.size || !tb.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  const jaccard = inter / (ta.size + tb.size - inter);
  return jaccard >= 0.8 || cosine(trigramVector(a), trigramVector(b)) > 0.93;
}
