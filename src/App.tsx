import { lazy, Suspense, useEffect } from 'react';
import { useApp, type Tab } from './state/store';
import { Icon } from './ui/common';
import { UpdatePrompt } from './ui/UpdatePrompt';
import { ErrorBoundary } from './ui/ErrorBoundary';

const HomeView = lazy(() => import('./ui/HomeView'));
const CreateView = lazy(() => import('./ui/CreateView'));
const FashionView = lazy(() => import('./ui/FashionView'));
const WorldView = lazy(() => import('./ui/WorldView'));
const MemoryView = lazy(() => import('./ui/MemoryView'));
const SettingsView = lazy(() => import('./ui/SettingsView'));

const TABS: { id: Tab; label: string; icon: () => React.ReactElement }[] = [
  { id: 'home', label: 'Home', icon: Icon.home },
  { id: 'create', label: 'Create', icon: Icon.create },
  { id: 'fashion', label: 'Fashion', icon: Icon.fashion },
  { id: 'world', label: 'World', icon: Icon.world },
  { id: 'memory', label: 'Memory', icon: Icon.memory },
  { id: 'settings', label: 'Settings', icon: Icon.settings },
];

function TopBar() {
  const { characters, activeId, setActive, startNewCharacter, setTab } = useApp();
  return (
    <header className="topbar">
      <div className="brand">AI <span>Woman</span></div>
      <span className="ai-badge" title="Every character in this app is an artificial intelligence, not a real person.">AI CHARACTER</span>
      <div className="switcher">
        {characters.length > 0 && (
          <select aria-label="Active character" value={activeId} onChange={(e) => { void setActive(e.target.value); setTab('home'); }}>
            {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </div>
      <button className="btn-new" onClick={startNewCharacter}>+ New Character</button>
    </header>
  );
}

export default function App() {
  const { ready, load, tab, setTab, activeId } = useApp();
  useEffect(() => { void load(); }, [load]);
  if (!ready) return <div className="boot">AI Woman</div>;
  const needsCharacter = !activeId && tab !== 'create' && tab !== 'settings';
  return (
    <div className="app">
      <TopBar />
      <main className="main">
        <ErrorBoundary key={tab}>
        <Suspense fallback={<div className="boot">Loading…</div>}>
          {(needsCharacter || tab === 'create') && <CreateView />}
          {!needsCharacter && tab === 'home' && <HomeView />}
          {!needsCharacter && tab === 'fashion' && <FashionView />}
          {!needsCharacter && tab === 'world' && <WorldView />}
          {!needsCharacter && tab === 'memory' && <MemoryView />}
          {tab === 'settings' && <SettingsView />}
        </Suspense>
        </ErrorBoundary>
      </main>
      <nav className="nav" aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            <t.icon />{t.label}
          </button>
        ))}
      </nav>
      <UpdatePrompt />
    </div>
  );
}
