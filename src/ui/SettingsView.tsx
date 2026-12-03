/**
 * Settings (spec §22, §27, §28): quality, privacy, AI connection, autonomy,
 * daily life (off by default), data export/deletion and AI disclosure.
 */
import { useEffect, useState } from 'react';
import { useApp, type Quality } from '../state/store';
import { aiAvailable } from '../engines/conversation/brain';
import { exportCharacterData } from '../engines/memory/memoryEngine';
import { notifications } from '../engines/agent/agent';
import { usePerf } from '../engines/performance/PerfMonitor';
import { characterAsset } from '../engines/assets/registry';
import { Slider, Toggle, download, useQuality } from './common';

export default function SettingsView() {
  const { settings, updateSettings, updateCharacter, deleteCharacter, editCharacter } = useApp();
  const character = useApp((s) => s.active());
  const [ai, setAi] = useState<boolean | null>(null);
  const [notif, setNotif] = useState(notifications.permission());
  const stats = usePerf((s) => s.stats);
  const q = useQuality();
  useEffect(() => { void aiAvailable().then(setAi); }, []);
  const setChar = (fn: Parameters<typeof updateCharacter>[1]) => character && updateCharacter(character.id, fn);
  const asset = character ? characterAsset(character.appearance.modelId) : undefined;

  return (
    <div className="page">
      <h2>Settings</h2>

      <h3>Graphics & performance</h3>
      <div className="card">
        <div className="row">
          {(['auto', 'low', 'medium', 'high', 'ultra'] as Quality[]).map((x) => <button key={x} className={`chip ${settings.quality === x ? 'on' : ''}`} onClick={() => void updateSettings({ quality: x })}>{x[0].toUpperCase() + x.slice(1)}</button>)}
        </div>
        <p className="muted small">Active: {q.level} (model detail: {q.lod}). Auto starts from the device class and steps down if the frame rate stays below 28 FPS.{stats.samples > 0 && ` Last measured: ${stats.fps.toFixed(0)} FPS.`}</p>
        <Toggle label="Show performance stats" checked={settings.showStats} onChange={(v) => void updateSettings({ showStats: v })} />
      </div>

      <h3>AI & privacy</h3>
      <div className="card">
        <div className="row spread"><span>Conversation AI on the server</span>
          <span className={`tag ${ai ? 'ok' : 'warn'}`}>{ai === null ? 'checking…' : ai ? 'connected' : 'not configured'}</span></div>
        {ai === false && <div className="notice">The app owner must add an AI provider key (ANTHROPIC_API_KEY) to the server environment. Until then she can still carry out actions (sit, walk, wave, look) and memory works offline.</div>}
        <Toggle label="Use cloud AI for conversation" hint="Your messages are sent to the AI provider through this app's server. Off = actions only." checked={settings.cloudAI} onChange={(v) => void updateSettings({ cloudAI: v })} />
        <Toggle label="Share relevant memories with the AI" hint="Only approved memories that match the current topic are included." checked={settings.shareMemoryWithCloud} onChange={(v) => void updateSettings({ shareMemoryWithCloud: v })} disabled={!settings.cloudAI} />
        <Toggle label="Speak replies aloud" checked={settings.speakReplies} onChange={(v) => void updateSettings({ speakReplies: v })} />
        <Toggle label="Allow camera for vision" hint="Even when allowed, the camera only opens when you tap the camera button, shows a red indicator, and closes after one photo." checked={settings.cameraEnabled} onChange={(v) => void updateSettings({ cameraEnabled: v })} />
        <Toggle label="Notifications" hint={notifications.supported() ? 'Only for proactive messages while the app is in the background.' : 'Not supported here. On iPhone, add the app to the Home Screen first (iOS 16.4+).'}
          checked={notif === 'granted'} disabled={!notifications.supported() || notif === 'denied'}
          onChange={async (v) => { if (v) setNotif(await notifications.request()); }} />
        <p className="muted small">The microphone only listens while the mic button is on (red indicator). Nothing is recorded or stored as audio.</p>
      </div>

      {character && (
        <>
          <h3>{character.name}</h3>
          <div className="card">
            <Slider label="Autonomy" value={character.settings.autonomy} onChange={(v) => void setChar((c) => { c.settings.autonomy = v; })} />
            <p className="muted small" style={{ marginTop: 0 }}>{character.settings.autonomy < 30 ? 'Responds when spoken to; never starts conversations.' : character.settings.autonomy < 60 ? 'May occasionally check in after a few quiet minutes.' : 'Proactively follows up on your goals and suggests ideas.'}</p>
            <Toggle label="Personality evolution" hint="Small, reviewable shifts from how you talk. Review or reset in Create → Personality." checked={character.settings.personalityEvolution} onChange={(v) => void setChar((c) => { c.settings.personalityEvolution = v; })} />
            <Toggle label="Daily life" hint="Off by default. When on, she occasionally stretches or looks around while idle. She never pretends to have a real life outside the app." checked={character.settings.dailyLife} onChange={(v) => void setChar((c) => { c.settings.dailyLife = v; })} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" onClick={() => editCharacter(character.id)}>Edit in Create</button>
              <button className="btn ghost" onClick={async () => download(`${character.name}-ai-woman-export.json`, await exportCharacterData(character.id))}>Export data</button>
              <button className="btn danger" onClick={async () => { if (confirm(`Delete ${character.name} with all memories and conversations? This cannot be undone.`)) await deleteCharacter(character.id); }}>Delete character</button>
            </div>
          </div>
          {asset && (
            <div className="card small">
              <b>3D model</b>
              <p className="muted">{asset.name} · Meshy · {asset.qualityStatus.replace(/-/g, ' ')}</p>
              <ul className="muted" style={{ paddingLeft: 18 }}>{asset.qualityNotes.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          )}
        </>
      )}

      <h3>About</h3>
      <div className="card small">
        <p><b>Every character in AI Woman is an artificial intelligence.</b> She is not a real person, has no life outside this app, and will say so if asked. All characters are adults (18+).</p>
        <p className="muted">Data lives on this device (IndexedDB). Conversations are only sent to the AI provider when cloud AI is on. API keys are kept on the server, never in the app.</p>
        <p className="muted">Version {__APP_VERSION__}</p>
      </div>
    </div>
  );
}
