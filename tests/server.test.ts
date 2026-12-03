import { describe, it, expect } from 'vitest';
import { route, providerAvailable, MODELS } from '../netlify/functions/lib/modelRouter';
import { validateChat, rateLimit } from '../netlify/functions/lib/guard';

describe('model router', () => {
  it('needs a server-side key', () => {
    expect(providerAvailable({})).toBe(false);
    expect(providerAvailable({ ANTHROPIC_API_KEY: 'x' })).toBe(true);
  });
  it('routes by task', () => {
    expect(route({ task: 'chat', inputChars: 100 }).effort).toBe('low');
    expect(route({ task: 'deep', inputChars: 100 }).effort).toBe('high');
    expect(route({ task: 'summarize', inputChars: 100 }).model).toBe(MODELS.fast);
    expect(route({ task: 'chat', inputChars: 10, hasImage: true }).model).toBe(MODELS.flagship);
  });
});

describe('input validation', () => {
  it('rejects malformed payloads', () => {
    expect(validateChat(null).ok).toBe(false);
    expect(validateChat({ system: 's', messages: [{ role: 'assistant', content: 'x' }] }).ok).toBe(false);
    expect(validateChat({ system: 's', messages: [{ role: 'user', content: 'hi' }], image: { mediaType: 'text/html', data: 'x' } }).ok).toBe(false);
    expect(validateChat({ system: 's', messages: [{ role: 'user', content: 'hi' }] }).ok).toBe(true);
  });
  it('rate limits per client', () => {
    const k = `t${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(rateLimit(k, 3)).toBe(true);
    expect(rateLimit(k, 3)).toBe(false);
  });
});
