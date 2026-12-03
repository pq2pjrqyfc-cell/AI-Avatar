/** Input validation, rate limiting and safe errors for the API (spec §27). */
export interface ChatPayload {
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  task?: string;
  image?: { mediaType: string; data: string };
}

const MAX_MESSAGES = 60;
const MAX_CHARS = 120_000;

export function validateChat(body: unknown): { ok: true; value: ChatPayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid JSON body.' };
  const b = body as Record<string, unknown>;
  if (typeof b.system !== 'string' || b.system.length > 40_000) return { ok: false, error: 'Invalid system prompt.' };
  if (!Array.isArray(b.messages) || !b.messages.length || b.messages.length > MAX_MESSAGES) return { ok: false, error: 'Invalid messages.' };
  let total = 0;
  for (const m of b.messages) {
    if (!m || typeof m !== 'object') return { ok: false, error: 'Invalid message.' };
    const mm = m as Record<string, unknown>;
    if (mm.role !== 'user' && mm.role !== 'assistant') return { ok: false, error: 'Invalid role.' };
    if (typeof mm.content !== 'string' || !mm.content.trim()) return { ok: false, error: 'Invalid content.' };
    total += mm.content.length;
  }
  if (total > MAX_CHARS) return { ok: false, error: 'Conversation too long.' };
  if ((b.messages[0] as { role: string }).role !== 'user') return { ok: false, error: 'First message must be from the user.' };
  if (b.image !== undefined) {
    const img = b.image as Record<string, unknown>;
    if (!/^image\/(jpeg|png|webp)$/.test(String(img.mediaType)) || typeof img.data !== 'string' || img.data.length > 6_000_000) {
      return { ok: false, error: 'Invalid image.' };
    }
  }
  return { ok: true, value: b as unknown as ChatPayload };
}

// Best-effort in-memory sliding window per client (per warm function instance).
const hits = new Map<string, number[]>();
export function rateLimit(key: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return false; }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  return true;
}

export function json(status: number, data: unknown, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
  });
}
