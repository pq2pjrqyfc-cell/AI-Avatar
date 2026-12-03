/**
 * Memory (spec §14): every stored memory with level, category, date and
 * source; approve pending personal facts; search, edit, delete, export.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/store';
import { listMemories, updateMemory, deleteMemory, deleteAllMemories, addMemory, listConversations, conversationMessages, exportCharacterData } from '../engines/memory/memoryEngine';
import { rank } from '../engines/memory/search';
import type { ChatMessage, Conversation, MemoryLevel, MemoryRecord } from '../engines/memory/types';
import { download } from './common';

const LEVELS: { id: MemoryLevel | 'all' | 'pending'; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'pending', label: 'Needs approval' },
  { id: 'personal', label: 'About you' }, { id: 'episodic', label: 'Conversations' }, { id: 'relationship', label: 'Relationship' },
];

export default function MemoryView() {
  const character = useApp((s) => s.active())!;
  const [mems, setMems] = useState<MemoryRecord[]>([]);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [filter, setFilter] = useState<(typeof LEVELS)[number]['id']>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [newText, setNewText] = useState('');
  const [openConv, setOpenConv] = useState<{ id: string; msgs: ChatMessage[] } | null>(null);

  const reload = useCallback(async () => {
    setMems(await listMemories(character.id));
    setConvs(await listConversations(character.id));
  }, [character.id]);
  useEffect(() => { void reload(); }, [reload]);

  const shown = useMemo(() => {
    let list = mems.filter((m) => filter === 'all' || (filter === 'pending' ? m.status === 'pending' : m.level === filter));
    if (query.trim()) {
      const hits = rank(query, list.map((m) => ({ id: m.id, text: `${m.text} ${m.category}` })), 50);
      const order = new Map(hits.map((h, i) => [h.doc.id, i]));
      list = list.filter((m) => order.has(m.id) || m.text.toLowerCase().includes(query.toLowerCase())).sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
    }
    return list;
  }, [mems, filter, query]);
  const pending = mems.filter((m) => m.status === 'pending').length;

  const save = async (m: MemoryRecord, patch: Partial<MemoryRecord>) => { await updateMemory({ ...m, ...patch }); await reload(); };
  const exportAll = async () => download(`${character.name}-ai-woman-export.json`, await exportCharacterData(character.id));

  return (
    <div className="page">
      <div className="row spread"><h2>{character.name}'s memory</h2><button className="btn ghost" onClick={() => void exportAll()}>Export all (JSON)</button></div>
      <p className="muted small" style={{ marginTop: -6 }}>Stored only on this device. Personal facts are saved as "needs approval" and are never used until you approve them. {pending > 0 && <b>{pending} waiting for approval.</b>}</p>
      <input type="search" placeholder="Search memories…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search memories" />
      <div className="tabs" style={{ margin: '10px 0' }}>{LEVELS.map((l) => <button key={l.id} className={`chip ${filter === l.id ? 'on' : ''}`} onClick={() => setFilter(l.id)}>{l.label}</button>)}</div>
      <div className="card">
        {shown.map((m) => (
          <div key={m.id} className="list-item">
            <div className="body">
              {editing === m.id ? (
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Edit memory" />
              ) : <div>{m.text}</div>}
              <div className="muted small">
                {m.level} · {m.category} · {new Date(m.updatedAt).toLocaleDateString()} {m.status === 'pending' && <span className="tag warn">needs approval</span>}
                {m.source.quote && <> · from: “{m.source.quote.slice(0, 80)}{m.source.quote.length > 80 ? '…' : ''}”</>}
              </div>
            </div>
            <div className="actions">
              {m.status === 'pending' && <button className="btn primary" onClick={() => void save(m, { status: 'approved' })}>Approve</button>}
              {editing === m.id
                ? <button className="btn" onClick={() => { void save(m, { text: draft.trim() || m.text }); setEditing(null); }}>Save</button>
                : <button className="btn ghost" onClick={() => { setEditing(m.id); setDraft(m.text); }}>Edit</button>}
              <button className="btn danger" onClick={async () => { await deleteMemory(m.id); await reload(); }}>Delete</button>
            </div>
          </div>
        ))}
        {!shown.length && <p className="muted">No memories{query ? ' match your search' : ' yet'}.</p>}
      </div>
      <div className="card">
        <b>Add something she should know</b>
        <div className="row" style={{ marginTop: 8 }}>
          <input type="text" value={newText} onChange={(e) => setNewText(e.target.value)} placeholder="e.g. I prefer short answers in the morning" style={{ flex: 1 }} />
          <button className="btn primary" disabled={!newText.trim()} onClick={async () => { await addMemory(character.id, 'personal', 'preference', newText, { quote: 'Added manually in Memory' }, { status: 'approved' }); setNewText(''); await reload(); }}>Add</button>
        </div>
      </div>
      <h3>Conversation history</h3>
      <div className="card">
        {convs.map((c) => (
          <div key={c.id} className="list-item">
            <div className="body">
              <div>{new Date(c.startedAt).toLocaleString()}</div>
              <div className="muted small">{c.summary || (c.endedAt ? 'No summary' : 'Ongoing or not summarised')}</div>
              {openConv?.id === c.id && <div style={{ marginTop: 8 }}>{openConv.msgs.map((m) => <div key={m.id} className="small" style={{ margin: '4px 0' }}><b>{m.role === 'user' ? 'You' : character.name}:</b> {m.text}</div>)}</div>}
            </div>
            <div className="actions"><button className="btn ghost" onClick={async () => setOpenConv(openConv?.id === c.id ? null : { id: c.id, msgs: await conversationMessages(c.id) })}>{openConv?.id === c.id ? 'Hide' : 'Show'}</button></div>
          </div>
        ))}
        {!convs.length && <p className="muted">No conversations yet.</p>}
      </div>
      <button className="btn danger" onClick={async () => { if (confirm(`Delete ALL memories of ${character.name}? Conversations are kept.`)) { await deleteAllMemories(character.id); await reload(); } }}>Delete all memories</button>
    </div>
  );
}
