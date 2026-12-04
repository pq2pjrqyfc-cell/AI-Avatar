import { create } from 'zustand';
import type { Character, HistoryEntry } from '../engines/customization/types';
import { uid } from '../engines/customization/types';
import { newCharacter, snapshot } from '../engines/customization/defaults';
import { db, deleteCharacterData, kvGet, kvSet } from './db';

export type Tab = 'home' | 'create' | 'fashion' | 'world' | 'memory' | 'settings';
export type CameraMode = 'full' | 'close' | 'free';
export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

export interface AppSettings {
  quality: Quality;
  showStats: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  cloudAI: boolean; // allow sending conversation to cloud AI provider
  shareMemoryWithCloud: boolean;
  preferredProvider: 'auto' | 'anthropic' | 'openai';
  language: string;
  speakReplies: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  quality: 'auto',
  showStats: false,
  micEnabled: false,
  cameraEnabled: false,
  cloudAI: true,
  shareMemoryWithCloud: true,
  preferredProvider: 'auto',
  language: 'en-US',
  speakReplies: true,
};

interface State {
  ready: boolean;
  tab: Tab;
  camera: CameraMode;
  characters: Character[];
  activeId?: string;
  draft?: Character; // character being created/edited in Create (saved on approve)
  settings: AppSettings;
  load(): Promise<void>;
  setTab(t: Tab): void;
  setCamera(c: CameraMode): void;
  active(): Character | undefined;
  setActive(id: string): Promise<void>;
  startNewCharacter(): void;
  editCharacter(id: string): void;
  updateDraft(fn: (c: Character) => void): void;
  discardDraft(): void;
  approveDraft(): Promise<Character | undefined>;
  updateCharacter(id: string, fn: (c: Character) => void, history?: Omit<HistoryEntry, 'id' | 'at'>): Promise<void>;
  restoreVersion(id: string, entryId: string): Promise<void>;
  deleteCharacter(id: string): Promise<void>;
  updateSettings(p: Partial<AppSettings>): Promise<void>;
}

export const useApp = create<State>((set, get) => ({
  ready: false,
  tab: 'home',
  camera: 'full',
  characters: [],
  settings: DEFAULT_SETTINGS,

  async load() {
    const d = await db();
    const characters = (await d.getAll('characters')).sort((a, b) => a.createdAt - b.createdAt);
    const activeId = (await kvGet<string>('activeId')) ?? characters[0]?.id;
    const settings = { ...DEFAULT_SETTINGS, ...((await kvGet<AppSettings>('settings')) ?? {}) };
    set({ characters, activeId, settings, ready: true, tab: characters.length ? 'home' : 'create' });
    if (!characters.length) get().startNewCharacter();
  },

  setTab: (tab) => set({ tab }),
  setCamera: (camera) => set({ camera }),
  active: () => get().characters.find((c) => c.id === get().activeId),

  async setActive(id) {
    set({ activeId: id });
    await kvSet('activeId', id);
  },

  startNewCharacter() {
    set({ draft: newCharacter(''), tab: 'create' });
  },

  editCharacter(id) {
    const c = get().characters.find((x) => x.id === id);
    if (c) set({ draft: structuredClone(c), tab: 'create' });
  },

  updateDraft(fn) {
    const d = get().draft;
    if (!d) return;
    const next = structuredClone(d);
    fn(next);
    set({ draft: next });
  },

  discardDraft() {
    set({ draft: undefined });
  },

  async approveDraft() {
    const draft = get().draft;
    if (!draft) return;
    const exists = get().characters.find((c) => c.id === draft.id);
    const c = structuredClone(draft);
    c.name = c.name.trim() || 'Unnamed';
    c.approved = true;
    c.updatedAt = Date.now();
    c.history = [
      ...c.history,
      { id: uid('hist'), at: Date.now(), kind: exists ? 'appearance' : 'created', summary: exists ? 'Character edited in Create' : `Character "${c.name}" created`, snapshot: snapshot(c) },
    ];
    await (await db()).put('characters', c);
    const characters = exists ? get().characters.map((x) => (x.id === c.id ? c : x)) : [...get().characters, c];
    set({ characters, draft: undefined, tab: 'home' });
    await get().setActive(c.id);
    return c;
  },

  async updateCharacter(id, fn, history) {
    const c = get().characters.find((x) => x.id === id);
    if (!c) return;
    const next = structuredClone(c);
    fn(next);
    next.updatedAt = Date.now();
    if (history) next.history = [...next.history, { ...history, id: uid('hist'), at: Date.now(), snapshot: history.snapshot ?? snapshot(next) }];
    await (await db()).put('characters', next);
    set({ characters: get().characters.map((x) => (x.id === id ? next : x)) });
  },

  async restoreVersion(id, entryId) {
    const c = get().characters.find((x) => x.id === id);
    const entry = c?.history.find((h) => h.id === entryId);
    if (!c || !entry?.snapshot) return;
    const s = structuredClone(entry.snapshot);
    await get().updateCharacter(id, (x) => {
      x.name = s.name;
      x.appearance = s.appearance;
      x.personality = s.personality;
      x.voice = s.voice;
    }, { kind: 'restore', summary: `Restored version from ${new Date(entry.at).toLocaleString()}` });
  },

  async deleteCharacter(id) {
    await deleteCharacterData(id);
    const characters = get().characters.filter((c) => c.id !== id);
    set({ characters });
    if (get().activeId === id) {
      if (characters[0]) await get().setActive(characters[0].id);
      else { set({ activeId: undefined }); get().startNewCharacter(); }
    }
  },

  async updateSettings(p) {
    const settings = { ...get().settings, ...p };
    set({ settings });
    await kvSet('settings', settings);
  },
}));
