/**
 * AI Brain (spec §16): the central controller for one conversation turn.
 *  1. detect intent → execute real world actions first
 *  2. recall relevant memories (with sources)
 *  3. compose the system prompt from identity, personality, memory, world
 *  4. stream the reply from the server-side model router
 *  5. speak sentence-by-sentence with lip sync; support barge-in
 *  6. store messages, extract personal facts (pending user approval),
 *     nudge personality evolution
 */
import type { Character } from '../customization/types';
import { uid } from '../customization/types';
import { effectivePersonality, personalityInstructions, type TraitId } from '../personality/traits';
import { recall, saveMessage, extractPersonalFacts, addMemory, listMemories, deleteMemory } from '../memory/memoryEngine';
import type { ChatMessage, MemoryRecord } from '../memory/types';
import { detectIntent, looksDanish, looksEnglish } from './intent';
import { executeWorldIntent, confirmation as confirmationEn, confirmationDa, type ActionResult } from '../world/worldActions';
import type { Room } from '../world/rooms';
import { avatarBus } from '../character/avatarBus';
import type { Expression } from '../animation/characterController';

export interface BrainContext {
  character: Character;
  conversationId: string;
  history: ChatMessage[];
  room: Room;
  cameraPos?: { x: number; z: number };
  cloudAI: boolean;
  shareMemory: boolean;
  signal?: AbortSignal;
  /** Camera frame the user explicitly captured for this turn (spec §19). */
  image?: { mediaType: 'image/jpeg'; data: string };
}

export interface TurnCallbacks {
  onDelta(text: string): void;
  onAction?(r: ActionResult): void;
  onMemoriesUsed?(m: MemoryRecord[]): void;
}

export function buildSystemPrompt(c: Character, memories: MemoryRecord[], world: string, action?: ActionResult): string {
  const p = effectivePersonality(c.personality, c.personalityDrift);
  const lines = [
    `You are ${c.name}, a digital character in the "AI Woman" app. You are an AI – an artificial intelligence with a 3D body in a virtual home – and you never claim or pretend to be a human or a real person. If asked, say clearly that you are an AI.`,
    `Your visible age is ${c.appearance.age}. You are an adult.`,
    'Always reply in the language the user writes in (for example Danish when they write Danish).',
    'Speak naturally, like a warm spoken conversation: usually 1–3 short sentences, no lists or markdown unless asked. Your words are read aloud.',
    'Honesty, factual accuracy and safety always come first, whatever your personality settings say. Keep any romance or flirting tasteful and non-explicit.',
    'Never invent memories. Only refer to past conversations or facts about the user listed under "Memories" below; if something is not there, say you don\'t remember.',
    'You cannot perform actions in the world by describing them. The app executes physical actions; when an action result is given below, describe only what actually happened.',
    'When it fits, start your reply with one emotion tag in square brackets from: [smile] [joy] [laugh] [surprise] [concern] [thoughtful] [interest] [confusion] [serious] [relaxed]. It drives your facial expression and is not spoken.',
    '',
    'Personality (0–100 sliders, follow them):',
    ...personalityInstructions(p).map((l) => `- ${l}`),
    `Autonomy level ${c.settings.autonomy}/100: ${c.settings.autonomy > 60 ? 'proactively suggest ideas and follow up on earlier topics.' : c.settings.autonomy < 30 ? 'mostly respond; rarely take initiative.' : 'occasionally take initiative.'}`,
    '',
    `World: ${world}`,
  ];
  if (memories.length) {
    lines.push('', 'Memories (from your memory store, with dates):');
    for (const m of memories) lines.push(`- [${m.level}/${m.category}, ${new Date(m.updatedAt).toLocaleDateString('en-GB')}] ${m.text}`);
  } else {
    lines.push('', 'Memories: none relevant.');
  }
  if (action) lines.push('', `Action just executed by the app: ${action.ok ? 'SUCCEEDED' : 'FAILED'} – ${action.summary}`);
  return lines.join('\n');
}

export function worldDescription(room: Room): string {
  const c = avatarBus.get();
  const state = c?.state ?? 'not loaded';
  return `You are in the ${room.name.toLowerCase()} (${room.objects.map((o) => o.name).join(', ')}). Current posture: ${state}.`;
}

export const EXPRESSION_TAG = /^\s*\[(smile|joy|laugh|surprise|concern|thoughtful|interest|confusion|serious|relaxed)\]\s*/i;

export async function aiAvailable(): Promise<boolean> {
  try {
    const r = await fetch('/api/chat', { method: 'GET' });
    if (!r.ok) return false;
    const j = await r.json();
    return !!j.available;
  } catch {
    return false;
  }
}

/** Run one user turn; returns the assistant message that was stored. */
export async function runTurn(ctx: BrainContext, userText: string, cb: TurnCallbacks): Promise<ChatMessage> {
  const c = ctx.character;
  const userMsg: ChatMessage = { id: uid('msg'), conversationId: ctx.conversationId, characterId: c.id, role: 'user', text: userText, at: Date.now() };
  await saveMessage(userMsg);

  // Personal facts → pending memories the user approves in Memory.
  for (const f of extractPersonalFacts(userText)) {
    await addMemory(c.id, 'personal', f.category, f.text, { conversationId: ctx.conversationId, messageId: userMsg.id, quote: userText.slice(0, 200) });
  }

  const isDa = looksDanish(userText) || (c.voice.lang.startsWith('da') && !looksEnglish(userText));
  const confirmation = isDa ? confirmationDa : confirmationEn;
  const L = (en: string, daText: string) => (isDa ? daText : en);
  const intent = detectIntent(userText);
  let action: ActionResult | undefined;
  let directReply: string | undefined;
  if (intent.type === 'world') {
    action = await executeWorldIntent(ctx.room, intent.action, ctx.cameraPos);
    cb.onAction?.(action);
  } else if (intent.type === 'memory') {
    const all = (await listMemories(c.id)).filter((m) => m.status === 'approved' && m.level === 'personal');
    if (intent.action === 'recall-all') {
      directReply = all.length ? L(`Here's what I have saved about you: ${all.slice(0, 8).map((m) => m.text).join(' ')} You can review or delete any of it under Memory.`, `Det her har jeg gemt om dig: ${all.slice(0, 8).map((m) => m.text).join(' ')} Du kan se og slette det hele under Memory.`) : L("I don't have anything saved about you yet. You can see everything I store under Memory.", 'Jeg har ikke gemt noget om dig endnu. Du kan se alt, hvad jeg gemmer, under Memory.');
    } else {
      const last = (await listMemories(c.id)).find((m) => m.source.conversationId === ctx.conversationId);
      if (last) { await deleteMemory(last.id); directReply = L(`Okay, I've deleted that: "${last.text}"`, `Okay, det har jeg slettet: "${last.text}"`); } else directReply = L("There's nothing from this conversation saved, so there's nothing to forget.", 'Der er ikke gemt noget fra denne samtale, så der er intet at glemme.');
    }
  }

  let reply = '';
  if (directReply) {
    reply = directReply;
    cb.onDelta(reply);
  } else if (!ctx.cloudAI) {
    reply = action ? confirmation(action) : L('Cloud AI is switched off in Settings, so I can only carry out actions like sitting, walking or waving right now.', 'Cloud AI er slået fra under Settings, så lige nu kan jeg kun udføre handlinger som at sætte mig, gå eller vinke.');
    cb.onDelta(reply);
  } else {
    const memories = ctx.shareMemory ? await recall(c.id, userText, 6) : [];
    cb.onMemoriesUsed?.(memories);
    const system = buildSystemPrompt(c, memories, worldDescription(ctx.room), action);
    const history = [...ctx.history.filter((m) => m.role !== 'system').slice(-16), userMsg].map((m) => ({ role: m.role as 'user' | 'assistant', content: m.text }));
    // The API requires the first message to be from the user.
    while (history.length && history[0].role !== 'user') history.shift();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ system, messages: history, ...(ctx.image ? { image: ctx.image } : {}), task: ctx.image ? 'vision' : userText.length > 600 || /\b(plan|analy[sz]e|research|compare|step by step)\b/i.test(userText) ? 'deep' : 'chat' }),
        signal: ctx.signal,
      });
      if (res.status === 503) {
        reply = action ? confirmation(action) : L("My conversation AI isn't connected yet – the app owner needs to add an AI provider key on the server. I can still walk, sit, wave and look around if you ask.", 'Min samtale-AI er ikke forbundet endnu – appens ejer skal tilføje en AI-nøgle (ANTHROPIC_API_KEY) på serveren. Jeg kan stadig gå, sætte mig, vinke og kigge rundt, hvis du beder mig om det.');
        cb.onDelta(reply);
      } else if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' }));
        reply = action ? confirmation(action) : L(`Sorry, I couldn't reach my AI service (${err.error ?? res.status}).`, `Beklager, jeg kunne ikke få fat i min AI-tjeneste (${err.error ?? res.status}).`);
        cb.onDelta(reply);
      } else {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = dec.decode(value, { stream: true });
          reply += chunk;
          cb.onDelta(chunk);
        }
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') reply += ' …';
      else { reply = action ? confirmation(action) : L('Sorry, I lost the connection to my AI service.', 'Beklager, jeg mistede forbindelsen til min AI-tjeneste.'); cb.onDelta(reply); }
    }
  }

  const tag = reply.match(EXPRESSION_TAG);
  if (tag) avatarBus.expression(tag[1].toLowerCase() as Expression);
  const assistant: ChatMessage = {
    id: uid('msg'), conversationId: ctx.conversationId, characterId: c.id, role: 'assistant',
    text: reply.replace(EXPRESSION_TAG, '').trim(), at: Date.now(), action: action?.summary,
  };
  await saveMessage(assistant);
  return assistant;
}

/**
 * Personality evolution (spec §10): small, bounded drifts from interaction
 * signals. Users review/reset the drift in Create → Personality.
 */
export function evolvePersonality(drift: Partial<Record<TraitId, number>>, userText: string): Partial<Record<TraitId, number>> {
  const d = { ...drift };
  const bump = (id: TraitId, v: number) => { d[id] = Math.max(-15, Math.min(15, (d[id] ?? 0) + v)); };
  if (/\b(haha|lol|funny|😂|🤣)\b/i.test(userText)) bump('humor', 0.5);
  if (/\b(be (more )?(brief|short|concise)|too long)\b/i.test(userText)) { bump('directness', 1); bump('extroversion', -0.5); }
  if (/\b(explain|why|how does)\b/i.test(userText)) bump('analytical', 0.2);
  if (/\b(thank you|thanks|love that|great)\b/i.test(userText)) bump('warmth', 0.2);
  if (/\b(stop joking|be serious)\b/i.test(userText)) { bump('humor', -1.5); bump('sarcasm', -1); }
  return d;
}
