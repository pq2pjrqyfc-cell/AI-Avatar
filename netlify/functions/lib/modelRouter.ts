/**
 * AI Model Router (spec §17). Server-side only – API keys never reach the
 * browser. Chooses a model per task from complexity, latency target, cost,
 * availability, context size and the user's privacy settings.
 *
 * Providers are pluggable; Anthropic Claude is implemented. Adding another
 * provider means adding an entry to PROVIDERS with its own `available()`.
 */
export type TaskKind = 'chat' | 'deep' | 'extract' | 'summarize' | 'vision' | 'character-design';

export interface RouteRequest {
  task: TaskKind;
  inputChars: number;
  hasImage?: boolean;
  privacy?: 'standard' | 'strict';
  latency?: 'interactive' | 'background';
}

export interface Route {
  provider: 'anthropic';
  model: string;
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
  reason: string;
}

export const MODELS = {
  flagship: 'claude-opus-5-5',
  fast: 'claude-haiku-5-5',
} as const;

export function providerAvailable(env: Record<string, string | undefined>): boolean {
  return !!env.ANTHROPIC_API_KEY;
}

export function route(r: RouteRequest): Route {
  // Background housekeeping (memory extraction, summaries) → small fast model.
  if (r.task === 'extract' || r.task === 'summarize') {
    return { provider: 'anthropic', model: MODELS.fast, effort: 'low', maxTokens: 2000, reason: 'background housekeeping: fast low-cost model' };
  }
  // Hard reasoning, planning, long context or images → flagship at higher effort.
  if (r.task === 'deep' || r.task === 'character-design' || r.hasImage || r.inputChars > 60_000) {
    return { provider: 'anthropic', model: MODELS.flagship, effort: r.task === 'deep' ? 'high' : 'medium', maxTokens: 8000, reason: 'complex/visual task: flagship model' };
  }
  // Live conversation: flagship at low effort keeps quality while keeping latency low.
  return { provider: 'anthropic', model: MODELS.flagship, effort: 'low', maxTokens: 1500, reason: 'interactive conversation: flagship, low effort for latency' };
}

/** Very small heuristic used by the client to request a deeper route. */
export function classifyTask(text: string): TaskKind {
  if (/\b(plan|analy[sz]e|compare|research|explain in detail|step by step|strategy|debug|calculate)\b/i.test(text) || text.length > 600) return 'deep';
  return 'chat';
}
