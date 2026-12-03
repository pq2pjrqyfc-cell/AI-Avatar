/**
 * POST /api/chat – Conversation Engine backend. Streams plain text deltas.
 * The API key lives only in the server environment (ANTHROPIC_API_KEY).
 */
import Anthropic from '@anthropic-ai/sdk';
import { json, rateLimit, validateChat } from './lib/guard';
import { providerAvailable, route, type TaskKind } from './lib/modelRouter';

export default async (req: Request) => {
  if (req.method === 'GET') {
    return json(200, { available: providerAvailable(process.env), provider: 'anthropic' });
  }
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  if (!providerAvailable(process.env)) {
    return json(503, { error: 'AI provider not configured', code: 'no_provider' });
  }
  const ip = req.headers.get('x-nf-client-connection-ip') ?? req.headers.get('x-forwarded-for') ?? 'anon';
  if (!rateLimit(ip)) return json(429, { error: 'Too many requests – please wait a moment.' }, { 'retry-after': '30' });

  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'Invalid JSON' }); }
  const v = validateChat(body);
  if (!v.ok) return json(400, { error: v.error });
  const p = v.value;

  const task = (['chat', 'deep', 'extract', 'summarize', 'vision', 'character-design'].includes(p.task ?? '') ? p.task : 'chat') as TaskKind;
  const r = route({ task, inputChars: p.messages.reduce((s, m) => s + m.content.length, 0), hasImage: !!p.image });

  const messages: Anthropic.Beta.BetaMessageParam[] = p.messages.map((m) => ({ role: m.role, content: m.content }));
  if (p.image) {
    const last = messages[messages.length - 1];
    if (last.role === 'user') {
      last.content = [
        { type: 'image', source: { type: 'base64', media_type: p.image.mediaType as 'image/jpeg', data: p.image.data } },
        { type: 'text', text: String(last.content) },
      ];
    }
  }

  const client = new Anthropic();
  const flagship = r.model.startsWith('claude-opus');
  const stream = client.beta.messages.stream({
    model: r.model,
    max_tokens: r.maxTokens,
    system: [{ type: 'text', text: p.system, cache_control: { type: 'ephemeral' } }],
    messages,
    output_config: { effort: r.effort },
    ...(flagship ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
  });

  const enc = new TextEncoder();
  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const ev of stream) {
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') controller.enqueue(enc.encode(ev.delta.text));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal') controller.enqueue(enc.encode('\n[I can\'t help with that request.]'));
      } catch (e) {
        const msg = e instanceof Anthropic.RateLimitError ? 'The AI service is busy – please try again shortly.'
          : e instanceof Anthropic.AuthenticationError ? 'The AI service key is invalid.'
          : 'The AI service had a problem answering.';
        controller.enqueue(enc.encode(`\n[${msg}]`));
      } finally {
        controller.close();
      }
    },
    cancel() { stream.abort(); },
  });
  return new Response(out, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-model': r.model, 'x-route-reason': r.reason },
  });
};

export const config = { path: '/api/chat' };
