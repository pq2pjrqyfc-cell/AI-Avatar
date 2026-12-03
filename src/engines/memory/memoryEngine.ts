/**
 * Memory Engine – four levels (spec §14):
 *  1 Working memory  – the last N messages of the live conversation.
 *  2 Episodic        – summaries of past conversations/events, with source links.
 *  3 Personal        – user interests/preferences/goals/habits/projects; only
 *                      used once the user approves them.
 *  4 Relationship    – the character's own identity, shared references and history.
 * Memories are only recalled from stored records with sources – the character
 * never invents a memory (the prompt says so explicitly and only these records
 * are offered as recall).
 */
import { db } from '../../state/db';
import { uid } from '../customization/types';
import type { ChatMessage, Conversation, MemoryLevel, MemoryRecord } from './types';
import { isDuplicate, rank } from './search';

export const WORKING_MEMORY_SIZE = 16;

export async function listMemories(characterId: string): Promise<MemoryRecord[]> {
  const all = await (await db()).getAllFromIndex('memories', 'byCharacter', characterId);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function addMemory(
  characterId: string,
  level: MemoryLevel,
  category: string,
  text: string,
  source: MemoryRecord['source'] = {},
  opts: { importance?: number; status?: MemoryRecord['status'] } = {},
): Promise<{ record: MemoryRecord; duplicateOf?: string }> {
  const existing = await listMemories(characterId);
  const dup = existing.find((m) => m.level === level && isDuplicate(m.text, text));
  if (dup) {
    dup.updatedAt = Date.now();
    dup.importance = Math.min(1, dup.importance + 0.1);
    await (await db()).put('memories', dup);
    return { record: dup, duplicateOf: dup.id };
  }
  const now = Date.now();
  const record: MemoryRecord = {
    id: uid('mem'),
    characterId,
    level,
    category,
    text: text.trim(),
    createdAt: now,
    updatedAt: now,
    importance: opts.importance ?? 0.5,
    status: opts.status ?? (level === 'personal' ? 'pending' : 'approved'),
    source,
  };
  await (await db()).put('memories', record);
  return { record };
}

export async function updateMemory(record: MemoryRecord) {
  record.updatedAt = Date.now();
  await (await db()).put('memories', record);
}

export async function deleteMemory(id: string) {
  await (await db()).delete('memories', id);
}

export async function deleteAllMemories(characterId: string) {
  const d = await db();
  for (const m of await listMemories(characterId)) await d.delete('memories', m.id);
}

/** Relevant approved memories for a query, ranked with recency + importance. */
export async function recall(characterId: string, query: string, limit = 6): Promise<MemoryRecord[]> {
  const usable = (await listMemories(characterId)).filter((m) => m.status === 'approved');
  const ranked = rank(query, usable, limit * 2);
  const now = Date.now();
  return ranked
    .map(({ doc, score }) => {
      const ageDays = (now - doc.updatedAt) / 86_400_000;
      return { doc, s: score * (0.7 + 0.3 * doc.importance) * (1 / (1 + ageDays / 60)) };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.doc);
}

// ---------- conversations / working memory ----------

export async function startConversation(characterId: string): Promise<Conversation> {
  const c: Conversation = { id: uid('conv'), characterId, startedAt: Date.now() };
  await (await db()).put('conversations', c);
  return c;
}

export async function saveMessage(m: ChatMessage) {
  await (await db()).put('messages', m);
}

export async function conversationMessages(conversationId: string): Promise<ChatMessage[]> {
  const all = await (await db()).getAllFromIndex('messages', 'byConversation', conversationId);
  return all.sort((a, b) => a.at - b.at);
}

export function workingMemory(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((m) => m.role !== 'system').slice(-WORKING_MEMORY_SIZE);
}

export async function listConversations(characterId: string): Promise<Conversation[]> {
  const all = await (await db()).getAllFromIndex('conversations', 'byCharacter', characterId);
  return all.sort((a, b) => b.startedAt - a.startedAt);
}

/** Close a conversation: store an episodic memory that links back to it. */
export async function endConversation(conv: Conversation, summary: string) {
  conv.endedAt = Date.now();
  conv.summary = summary;
  await (await db()).put('conversations', conv);
  if (summary.trim()) {
    await addMemory(conv.characterId, 'episodic', 'event', summary, { conversationId: conv.id });
  }
}

/** Local summary when no cloud model is available: first user topics + count. */
export function localSummary(messages: ChatMessage[]): string {
  const user = messages.filter((m) => m.role === 'user');
  if (!user.length) return '';
  const date = new Date(user[0].at).toLocaleDateString('en-GB');
  const topics = user.slice(0, 3).map((m) => `"${m.text.slice(0, 80)}"`).join(', ');
  return `Conversation on ${date} (${messages.length} messages). The user talked about ${topics}.`;
}

// ---------- extraction of personal facts ----------

const PATTERNS: { re: RegExp; category: string; fmt: (m: RegExpMatchArray) => string }[] = [
  { re: /\bmy name is ([\p{L}'-]{2,30}(?: (?!(?:and|but|og|men|jeg|i)(?:\s|$))[\p{L}'-]{2,30})?)(?=$|\s*[.,!?]|\s+(?:and|but|og|men|jeg|i)(?:\s|$))/iu, category: 'fact', fmt: (m) => `The user's name is ${m[1].trim()}.` },
  { re: /\bi (?:really )?(?:like|love|enjoy) ([^.!?]{3,80})/i, category: 'interest', fmt: (m) => `The user likes ${m[1].trim()}.` },
  { re: /\bi (?:don't|do not|hate|dislike) (?:like )?([^.!?]{3,80})/i, category: 'preference', fmt: (m) => `The user dislikes ${m[1].trim()}.` },
  { re: /\bi prefer ([^.!?]{3,80})/i, category: 'preference', fmt: (m) => `The user prefers ${m[1].trim()}.` },
  { re: /\bmy goal is (?:to )?([^.!?]{3,100})/i, category: 'goal', fmt: (m) => `The user's goal is to ${m[1].trim()}.` },
  { re: /\bi(?:'m| am) working on ([^.!?]{3,100})/i, category: 'project', fmt: (m) => `The user is working on ${m[1].trim()}.` },
  { re: /\bi work as (?:an? )?([^.!?]{3,60})/i, category: 'fact', fmt: (m) => `The user works as ${m[1].trim()}.` },
  { re: /\bi usually ([^.!?]{3,100})/i, category: 'habit', fmt: (m) => `The user usually ${m[1].trim()}.` },
  { re: /\b(?:please )?remember (?:that )?([^.!?]{3,140})/i, category: 'fact', fmt: (m) => `${m[1].trim().replace(/^i /i, 'The user ')}.` },
  { re: /\bi live in ([^.!?,]{2,60})/i, category: 'fact', fmt: (m) => `The user lives in ${m[1].trim()}.` },
  // Danish
  { re: /(?:^|[^\p{L}])(?:jeg hedder|mit navn er) ([\p{L}'-]{2,30}(?: (?!(?:and|but|og|men|jeg|i)(?:\s|$))[\p{L}'-]{2,30})?)(?=$|\s*[.,!?]|\s+(?:and|but|og|men|jeg|i)(?:\s|$))/iu, category: 'fact', fmt: (m) => `The user's name is ${m[1].trim()}.` },
  { re: /(?:^|[^\p{L}])jeg (?:kan (?:godt |rigtig godt )?lide|elsker|nyder) ([^.!?]{3,80})/iu, category: 'interest', fmt: (m) => `The user likes ${m[1].trim()} (said in Danish).` },
  { re: /(?:^|[^\p{L}])jeg (?:kan ikke lide|hader|bryder mig ikke om) ([^.!?]{3,80})/iu, category: 'preference', fmt: (m) => `The user dislikes ${m[1].trim()} (said in Danish).` },
  { re: /(?:^|[^\p{L}])jeg foretrækker ([^.!?]{3,80})/iu, category: 'preference', fmt: (m) => `The user prefers ${m[1].trim()} (said in Danish).` },
  { re: /(?:^|[^\p{L}])mit mål er (?:at )?([^.!?]{3,100})/iu, category: 'goal', fmt: (m) => `The user's goal is: ${m[1].trim()} (said in Danish).` },
  { re: /(?:^|[^\p{L}])jeg arbejder (?:som|med) ([^.!?]{3,80})/iu, category: 'fact', fmt: (m) => `The user works as/with ${m[1].trim()} (said in Danish).` },
  { re: /(?:^|[^\p{L}])jeg arbejder på ([^.!?]{3,100})/iu, category: 'project', fmt: (m) => `The user is working on ${m[1].trim()} (said in Danish).` },
  { re: /(?:^|[^\p{L}])jeg bor i ([^.!?,]{2,60})/iu, category: 'fact', fmt: (m) => `The user lives in ${m[1].trim()}.` },
  { re: /(?:^|[^\p{L}])husk (?:at )?([^.!?]{3,140})/iu, category: 'fact', fmt: (m) => `${m[1].trim()} (said in Danish).` },
];

export function extractPersonalFacts(text: string): { category: string; text: string }[] {
  const out: { category: string; text: string }[] = [];
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (m) out.push({ category: p.category, text: p.fmt(m) });
  }
  return out;
}

/** Export everything stored for a character (spec §14, §27). */
export async function exportCharacterData(characterId: string) {
  const d = await db();
  const [character, memories, conversations, messages] = await Promise.all([
    d.get('characters', characterId),
    d.getAllFromIndex('memories', 'byCharacter', characterId),
    d.getAllFromIndex('conversations', 'byCharacter', characterId),
    d.getAllFromIndex('messages', 'byCharacter', characterId),
  ]);
  return { exportedAt: new Date().toISOString(), format: 'ai-woman-export/1', character, memories, conversations, messages };
}
