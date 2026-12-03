export type MemoryLevel = 'episodic' | 'personal' | 'relationship';
// Level 1 (working memory) is the live conversation window, see MemoryEngine.workingMemory().

export interface MemorySource {
  conversationId?: string;
  messageId?: string;
  quote?: string;
}

export interface MemoryRecord {
  id: string;
  characterId: string;
  level: MemoryLevel;
  category: string; // interest, preference, goal, habit, project, style, fact, event, shared-reference, self
  text: string;
  createdAt: number;
  updatedAt: number;
  importance: number; // 0..1
  status: 'pending' | 'approved'; // personal facts need user approval (spec §14 level 3)
  source: MemorySource;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  characterId: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  at: number;
  interrupted?: boolean;
  action?: string; // world action actually executed for this turn
}

export interface Conversation {
  id: string;
  characterId: string;
  startedAt: number;
  endedAt?: number;
  summary?: string;
}
