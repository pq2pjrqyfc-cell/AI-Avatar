/**
 * Local persistence (IndexedDB). Each character's data is keyed by
 * characterId so memory, conversations and wardrobe are strictly separated
 * per character (spec §9, §14, §27).
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Character } from '../engines/customization/types';
import type { MemoryRecord, ChatMessage, Conversation } from '../engines/memory/types';

interface AiWomanDB extends DBSchema {
  characters: { key: string; value: Character };
  memories: { key: string; value: MemoryRecord; indexes: { byCharacter: string } };
  conversations: { key: string; value: Conversation; indexes: { byCharacter: string } };
  messages: { key: string; value: ChatMessage; indexes: { byConversation: string; byCharacter: string } };
  kv: { key: string; value: unknown };
}

let dbp: Promise<IDBPDatabase<AiWomanDB>> | null = null;

export function db() {
  if (!dbp) {
    dbp = openDB<AiWomanDB>('ai-woman', 1, {
      upgrade(d) {
        d.createObjectStore('characters', { keyPath: 'id' });
        const m = d.createObjectStore('memories', { keyPath: 'id' });
        m.createIndex('byCharacter', 'characterId');
        const c = d.createObjectStore('conversations', { keyPath: 'id' });
        c.createIndex('byCharacter', 'characterId');
        const msg = d.createObjectStore('messages', { keyPath: 'id' });
        msg.createIndex('byConversation', 'conversationId');
        msg.createIndex('byCharacter', 'characterId');
        d.createObjectStore('kv');
      },
    });
  }
  return dbp;
}

/** For tests: drop the cached connection. */
export function resetDbConnection() {
  dbp = null;
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key)) as T | undefined;
}
export async function kvSet(key: string, value: unknown) {
  await (await db()).put('kv', value, key);
}

export async function deleteCharacterData(characterId: string) {
  const d = await db();
  const tx = d.transaction(['characters', 'memories', 'conversations', 'messages'], 'readwrite');
  await tx.objectStore('characters').delete(characterId);
  for (const store of ['memories', 'conversations', 'messages'] as const) {
    const idx = tx.objectStore(store).index('byCharacter' as never);
    let cur = await idx.openCursor(IDBKeyRange.only(characterId));
    while (cur) {
      await cur.delete();
      cur = await cur.continue();
    }
  }
  await tx.done;
}
