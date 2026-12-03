import { describe, it, expect, beforeEach } from 'vitest';
import { addMemory, listMemories, recall, deleteMemory, extractPersonalFacts, startConversation, saveMessage, endConversation, exportCharacterData } from '../src/engines/memory/memoryEngine';
import { rank, isDuplicate } from '../src/engines/memory/search';


let C1 = '', C2 = '';
const fresh = () => { C1 = `c1_${Math.random()}`; C2 = `c2_${Math.random()}`; };

describe('memory engine', () => {
  beforeEach(fresh);
  it('personal facts are pending until approved and never recalled before', async () => {
    const { record } = await addMemory(C1, 'personal', 'interest', 'The user loves rock climbing.');
    expect(record.status).toBe('pending');
    expect(await recall(C1, 'climbing')).toHaveLength(0);
    await addMemory(C1, 'personal', 'interest', 'The user plays the cello.', {}, { status: 'approved' });
    const r = await recall(C1, 'what instrument do I play, cello?');
    expect(r.map((m) => m.text)).toContain('The user plays the cello.');
  });
  it('deduplicates near-identical memories', async () => {
    await addMemory(C1, 'episodic', 'event', 'We talked about Paris travel plans.');
    const r = await addMemory(C1, 'episodic', 'event', 'We talked about Paris travel plans!');
    expect(r.duplicateOf).toBeDefined();
    expect(await listMemories(C1)).toHaveLength(1);
  });
  it('memories are isolated per character and deletable', async () => {
    const { record } = await addMemory(C1, 'episodic', 'event', 'A');
    await addMemory(C2, 'episodic', 'event', 'B');
    expect(await listMemories(C1)).toHaveLength(1);
    await deleteMemory(record.id);
    expect(await listMemories(C1)).toHaveLength(0);
  });
  it('ending a conversation stores an episodic memory linked to its source', async () => {
    const conv = await startConversation(C1);
    await saveMessage({ id: 'm1', conversationId: conv.id, characterId: C1, role: 'user', text: 'hi', at: 1 });
    await endConversation(conv, 'We said hello.');
    const mems = await listMemories(C1);
    expect(mems[0].source.conversationId).toBe(conv.id);
    const exp = await exportCharacterData(C1);
    expect(exp.messages).toHaveLength(1);
  });
  it('extracts personal facts from natural sentences', () => {
    const f = extractPersonalFacts('I work as a nurse and I usually run in the morning.');
    expect(f.map((x) => x.category)).toEqual(expect.arrayContaining(['fact', 'habit']));
  });
});

describe('search', () => {
  it('ranks relevant documents first', () => {
    const r = rank('hiking trip', [{ id: 'a', text: 'The user likes cooking pasta.' }, { id: 'b', text: 'The user went on a hiking trip in Norway.' }]);
    expect(r[0].doc.id).toBe('b');
  });
  it('duplicate detection', () => {
    expect(isDuplicate('I love jazz music', 'i love jazz music.')).toBe(true);
    expect(isDuplicate('I love jazz music', 'My sister lives in Rome')).toBe(false);
  });
});
