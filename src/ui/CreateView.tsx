/**
 * Character Creator (spec §9). Every edit goes to a draft shown live on the
 * real 3D model; nothing is saved until the user presses Approve & save.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, type CameraMode } from '../state/store';
import { WorldScene } from '../engines/world/WorldScene';
import { BODY_PARAMS, MIN_AGE, clampAge, type Character } from '../engines/customization/types';
import { SKIN_TONES, HERITAGE_OPTIONS, EYE_COLORS } from '../engines/customization/defaults';
import { FACE_PROFILES, FACE_PARAMS } from '../engines/customization/faceProfiles';
import { HAIRSTYLES, hairstyle, type HairLength, type HairTexture } from '../engines/customization/hairstyles';
import { describeToPatch } from '../engines/customization/describe';
import { cloudDescribe } from '../engines/customization/cloudDescribe';
import { TRAITS, PERSONALITY_PRESETS, effectivePersonality, prosodyBias } from '../engines/personality/traits';
import { heightCm } from '../engines/character/bodyRig';
import { browserTts } from '../engines/voice/tts';
import { SpeechInput, sttSupported } from '../engines/voice/stt';
import { characterAsset, CHARACTER_ASSETS } from '../engines/assets/registry';
import { Slider, useQuality } from './common';

type Section = 'describe' | 'identity' | 'face' | 'skin' | 'hair' | 'body' | 'personality' | 'voice' | 'history';
const SECTIONS: { id: Section; label: string; cam: CameraMode }[] = [
  { id: 'describe', label: 'Describe', cam: 'full' },
  { id: 'identity', label: 'Identity', cam: 'full' },
  { id: 'face', label: 'Face', cam: 'close' },
  { id: 'skin', label: 'Skin & eyes', cam: 'close' },
  { id: 'hair', label: 'Hair', cam: 'close' },
  { id: 'body', label: 'Body', cam: 'full' },
  { id: 'personality', label: 'Personality', cam: 'full' },
  { id: 'voice', label: 'Voice', cam: 'close' },
  { id: 'history', label: 'History', cam: 'full' },
];

export default function CreateView() {
  const { draft, updateDraft, approveDraft, discardDraft, editCharacter, startNewCharacter, characters, activeId, settings } = useApp();
  const q = useQuality();
  const [section, setSection] = useState<Section>('describe');

  useEffect(() => {
    if (!draft) { if (activeId) editCharacter(activeId); else startNewCharacter(); }
  }, [draft, activeId, editCharacter, startNewCharacter]);
  if (!draft) return null;
  const saved = characters.find((c) => c.id === draft.id);
  const cam = SECTIONS.find((s) => s.id === section)!.cam;
  const set = (fn: (c: Character) => void) => updateDraft(fn);

  return (
    <div className="create">
      <div className="preview">
        <WorldScene character={draft} appearanceOverride={draft.appearance} lod={q.lod} dpr={q.dpr} camera={cam} studio showStats={settings.showStats} />
        <div className="approve-bar">
          {saved && <button className="btn ghost" onClick={discardDraft}>Discard changes</button>}
          <button className="btn primary" onClick={() => void approveDraft()} disabled={!draft.name.trim()} title={!draft.name.trim() ? 'Give the character a name first' : ''}>
            {saved ? 'Approve & save' : 'Approve & create'}
          </button>
        </div>
      </div>
      <div className="editor">
        <div className="row spread">
          <h2 style={{ margin: '4px 0' }}>{saved ? `Edit ${saved.name}` : 'New character'}</h2>
          <span className="ai-badge">AI · 18+</span>
        </div>
        <div className="tabs" role="tablist">
          {SECTIONS.filter((s) => s.id !== 'history' || saved).map((s) => (
            <button key={s.id} role="tab" aria-selected={section === s.id} className={`chip ${section === s.id ? 'on' : ''}`} onClick={() => setSection(s.id)}>{s.label}</button>
          ))}
        </div>
        {section === 'describe' && <Describe draft={draft} set={set} cloud={settings.cloudAI} onDone={() => setSection('identity')} />}
        {section === 'identity' && <Identity draft={draft} set={set} />}
        {section === 'face' && <Face draft={draft} set={set} />}
        {section === 'skin' && <Skin draft={draft} set={set} />}
        {section === 'hair' && <Hair draft={draft} set={set} />}
        {section === 'body' && <Body draft={draft} set={set} />}
        {section === 'personality' && <Personality draft={draft} set={set} />}
        {section === 'voice' && <Voice draft={draft} set={set} />}
        {section === 'history' && saved && <History character={saved} />}
      </div>
    </div>
  );
}

type P = { draft: Character; set(fn: (c: Character) => void): void };

function Describe({ draft, set, cloud, onDone }: P & { cloud: boolean; onDone(): void }) {
  const [text, setText] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<SpeechInput | null>(null);
  useEffect(() => () => rec.current?.stop(), []);
  const applyLocal = () => { const r = describeToPatch(text); set(r.patch); setNotes(r.notes.length ? r.notes : ['Nothing recognised – try words like "curly auburn hair", "green eyes", "athletic", "funny and caring".']); };
  const applyCloud = async () => {
    setBusy(true);
    const local = describeToPatch(text);
    set(local.patch);
    const r = await cloudDescribe(text);
    setBusy(false);
    if ('error' in r) { setNotes([...local.notes, `AI: ${r.error} Applied the offline interpretation only.`]); return; }
    set(r.patch);
    setNotes([...new Set([...local.notes, ...r.notes])]);
  };
  const toggleMic = () => {
    if (listening) { rec.current?.stop(); setListening(false); return; }
    const r = new SpeechInput(draft.voice.lang);
    rec.current = r;
    r.start({ onInterim() {}, onFinal(t) { setText((x) => `${x} ${t}`.trim()); }, onStateChange: setListening, onError(e) { setNotes([e]); } });
  };
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <p className="muted small" style={{ marginTop: 0 }}>Describe the character in your own words – typed or spoken. You'll see the result on the 3D model and can adjust everything before saving.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder='e.g. "A warm, witty woman in her early thirties named Nora, with long wavy auburn hair, green eyes and freckles, athletic build, calm soft voice."' aria-label="Character description" />
      <div className="row" style={{ marginTop: 8 }}>
        {sttSupported() && <button className={`btn ${listening ? 'danger' : 'ghost'}`} onClick={toggleMic}>{listening ? '● Stop dictation' : '🎤 Speak description'}</button>}
        <button className="btn" onClick={applyLocal} disabled={!text.trim()}>Apply (offline)</button>
        <button className="btn primary" onClick={() => void applyCloud()} disabled={!text.trim() || !cloud || busy}>{busy ? 'Designing…' : 'Design with AI'}</button>
      </div>
      {!cloud && <p className="muted small">Cloud AI is off in Settings – only the offline interpreter is used.</p>}
      {notes.length > 0 && (
        <div className="info">
          <b>Applied to the draft:</b>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{notes.map((n) => <li key={n}>{n}</li>)}</ul>
          <button className="btn ghost" style={{ marginTop: 8 }} onClick={onDone}>Review details →</button>
        </div>
      )}
    </div>
  );
}

function Identity({ draft, set }: P) {
  const a = draft.appearance;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <label className="field"><span>Name</span>
        <input type="text" value={draft.name} maxLength={40} onChange={(e) => set((c) => { c.name = e.target.value; })} placeholder="Name" />
      </label>
      <Slider label="Visible age" min={MIN_AGE} max={90} value={a.age} onChange={(v) => set((c) => { c.appearance.age = clampAge(v); })} />
      <p className="muted small">All characters are adults (minimum {MIN_AGE}). Age currently affects the AI's self-description; age-related geometry (skin detail, posture) needs dedicated Meshy variants and is not generated yet.</p>
      <h3>Look inspired by (optional)</h3>
      <p className="muted small" style={{ marginTop: 0 }}>Used only as a respectful visual reference for future model generation – never for personality or behaviour. You can skip this.</p>
      <div className="row">
        {HERITAGE_OPTIONS.map((h) => {
          const on = a.heritage.includes(h);
          return <button key={h} className={`chip ${on ? 'on' : ''}`} onClick={() => set((c) => { c.appearance.heritage = on ? c.appearance.heritage.filter((x) => x !== h) : [...c.appearance.heritage, h]; })}>{h}</button>;
        })}
      </div>
    </div>
  );
}

function Face({ draft, set }: P) {
  const a = draft.appearance;
  const [arch, setArch] = useState<string>('All');
  const archetypes = useMemo(() => ['All', ...new Set(FACE_PROFILES.map((p) => p.archetype))], []);
  const list = FACE_PROFILES.filter((p) => arch === 'All' || p.archetype === arch);
  return (
    <div style={{ marginTop: 10 }}>
      <div className="card">
        <div className="row spread"><b>Face profile {a.faceProfileId} / 100</b><span className="muted small">{FACE_PROFILES[a.faceProfileId - 1]?.name}</span></div>
        <div className="tabs" style={{ marginTop: 8 }}>{archetypes.map((x) => <button key={x} className={`chip ${arch === x ? 'on' : ''}`} onClick={() => setArch(x)}>{x}</button>)}</div>
        <div className="grid" style={{ marginTop: 8, maxHeight: 260, overflowY: 'auto' }}>
          {list.map((p) => (
            <button key={p.id} className={`tile ${a.faceProfileId === p.id ? 'on' : ''}`} onClick={() => set((c) => { c.appearance.faceProfileId = p.id; })}>
              <b>#{p.id}</b>{p.name}
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="row spread"><b>Fine tuning</b><button className="btn ghost" onClick={() => set((c) => { c.appearance.faceAdjust = {}; })}>Reset</button></div>
        {FACE_PARAMS.map((f) => (
          <Slider key={f.id} label={f.label} min={-50} max={50} value={a.faceAdjust[f.id] ?? 0} onChange={(v) => set((c) => { c.appearance.faceAdjust = { ...c.appearance.faceAdjust, [f.id]: v }; })} />
        ))}
        <p className="muted small">Face changes deform the real head mesh of the Meshy model.</p>
      </div>
    </div>
  );
}

function Skin({ draft, set }: P) {
  const a = draft.appearance;
  return (
    <div style={{ marginTop: 10 }}>
      <div className="card">
        <b>Skin tone</b>
        <div className="swatches" style={{ marginTop: 8 }}>
          {SKIN_TONES.map((s) => <button key={s.hex} className={`swatch ${a.skinTone === s.hex ? 'on' : ''}`} style={{ background: s.hex }} title={s.name} aria-label={s.name} onClick={() => set((c) => { c.appearance.skinTone = s.hex; })} />)}
          <label className="swatch" style={{ background: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)', overflow: 'hidden' }} title="Custom colour">
            <input type="color" value={a.skinTone} onChange={(e) => set((c) => { c.appearance.skinTone = e.target.value; })} style={{ opacity: 0, width: '100%', height: '100%' }} aria-label="Custom skin colour" />
          </label>
        </div>
        <Slider label="Lighter / darker" min={-50} max={50} value={a.skinLightness} onChange={(v) => set((c) => { c.appearance.skinLightness = v; })} />
        <div className="row" style={{ margin: '6px 0' }}>
          <span className="muted small">Undertone</span>
          {(['warm', 'neutral', 'cool', 'olive'] as const).map((u) => <button key={u} className={`chip ${a.undertone === u ? 'on' : ''}`} onClick={() => set((c) => { c.appearance.undertone = u; })}>{u}</button>)}
        </div>
        <Slider label="Freckles" value={a.freckles} onChange={(v) => set((c) => { c.appearance.freckles = v; })} />
        <p className="muted small">Skin re-toning is applied with a skin mask on the model's texture. Very large tone changes are approximate until per-tone texture variants are generated.</p>
      </div>
      <div className="card">
        <b>Eye colour</b>
        {EYE_COLORS.map((e) => (
          <div key={e.name} className="row" style={{ margin: '6px 0' }}>
            <span className="small" style={{ width: 90 }}>{e.name}</span>
            {e.shades.map((s) => <button key={s} className={`swatch ${a.eyeColor === s ? 'on' : ''}`} style={{ background: s, width: 28, height: 28 }} aria-label={`${e.name} ${s}`} onClick={() => set((c) => { c.appearance.eyeColor = s; })} />)}
          </div>
        ))}
        <p className="muted small">Shown on the 3D model by re-colouring the iris in the Meshy texture (the eyes are painted, not separate eyeballs).</p>
      </div>
    </div>
  );
}

const HAIR_COLORS = ['#1a1412', '#3b2a20', '#5a3d2b', '#6b3a22', '#7a3220', '#b5562a', '#8a6447', '#a8875a', '#d8b977', '#e9e2cf', '#9a9a9a', '#eeeeee', '#d77fa1', '#3d6fd1', '#7d4bb5'];

function Hair({ draft, set }: P) {
  const h = draft.appearance.hair;
  const [len, setLen] = useState<HairLength | 'all'>('all');
  const [tex, setTex] = useState<HairTexture | 'all'>('all');
  const list = HAIRSTYLES.filter((x) => (len === 'all' || x.length === len) && (tex === 'all' || x.texture === tex));
  const cur = hairstyle(h.styleId);
  const base = characterAsset(draft.appearance.modelId);
  return (
    <div style={{ marginTop: 10 }}>
      <LookPicker draft={draft} set={set} />
      <div className="notice">The haircut comes from the chosen look above ({base.look?.hairstyleId ?? 'built in'}); hair colour below is applied to it live. The 100 styles in the list are saved as a preference and Meshy designs – a style is only shown once it has its own 3D model.</div>
      <div className="card">
        <div className="row spread"><b>{cur?.name ?? h.styleId}</b>{cur?.assetId ? <span className="tag ok">3D ready</span> : <span className="tag off">Not generated</span>}</div>
        <div className="tabs" style={{ marginTop: 8 }}>
          {(['all', 'pixie', 'short', 'bob', 'medium', 'long', 'very long'] as const).map((x) => <button key={x} className={`chip ${len === x ? 'on' : ''}`} onClick={() => setLen(x)}>{x}</button>)}
        </div>
        <div className="tabs" style={{ marginTop: 6 }}>
          {(['all', 'straight', 'wavy', 'curly', 'coily'] as const).map((x) => <button key={x} className={`chip ${tex === x ? 'on' : ''}`} onClick={() => setTex(x)}>{x}</button>)}
        </div>
        <div className="grid" style={{ marginTop: 8, maxHeight: 260, overflowY: 'auto' }}>
          {list.map((x) => (
            <button key={x.id} className={`tile ${h.styleId === x.id ? 'on' : ''}`} onClick={() => set((c) => { c.appearance.hair.styleId = x.id; c.appearance.hair.part = x.part; })}>
              <b>{x.name}</b><span className="muted">{x.length} · {x.texture}</span>
            </button>
          ))}
        </div>
        <p className="muted small">{list.length} of {HAIRSTYLES.length} styles</p>
      </div>
      <div className="card">
        <b>Colour</b>
        <div className="swatches" style={{ marginTop: 8 }}>
          <button className={`chip ${!h.color ? 'on' : ''}`} onClick={() => set((x) => { x.appearance.hair.color = ''; })}>Model's own</button>
          {HAIR_COLORS.map((c) => <button key={c} className={`swatch ${h.color === c ? 'on' : ''}`} style={{ background: c }} aria-label={`Hair colour ${c}`} onClick={() => set((x) => { x.appearance.hair.color = c; })} />)}
        </div>
        <Slider label="Length" value={h.length} onChange={(v) => set((c) => { c.appearance.hair.length = v; })} />
        <Slider label="Volume" value={h.volume} onChange={(v) => set((c) => { c.appearance.hair.volume = v; })} />
        <Slider label="Density" value={h.density} onChange={(v) => set((c) => { c.appearance.hair.density = v; })} />
        <Slider label="Curl size" value={h.curlSize} onChange={(v) => set((c) => { c.appearance.hair.curlSize = v; })} />
        <Slider label="Bangs" value={h.bangs} onChange={(v) => set((c) => { c.appearance.hair.bangs = v; })} />
        <div className="row"><span className="muted small">Parting</span>{(['left', 'center', 'right', 'none'] as const).map((p) => <button key={p} className={`chip ${h.part === p ? 'on' : ''}`} onClick={() => set((c) => { c.appearance.hair.part = p; })}>{p}</button>)}</div>
        <p className="muted small">These settings are stored and will drive the hair asset once generated.</p>
      </div>
    </div>
  );
}

export function LookPicker({ draft, set }: P) {
  return (
    <div className="card">
      <b>Look – hair & outfit on the 3D model</b>
      <div className="grid" style={{ marginTop: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))' }}>
        {CHARACTER_ASSETS.map((a) => (
          <button key={a.id} className={`tile ${draft.appearance.modelId === a.id ? 'on' : ''}`} onClick={() => set((c) => { c.appearance.modelId = a.id; })}>
            <img src={a.preview} alt="" style={{ width: '100%', aspectRatio: '9 / 14', objectFit: 'cover', objectPosition: 'top', borderRadius: 8, background: '#ccc' }} />
            <b style={{ marginTop: 4 }}>{a.look?.hairstyleId}</b><span className="muted">{a.look?.outfit}</span>
          </button>
        ))}
      </div>
      <p className="muted small">Same face and body in every look; your face, skin and body settings apply on top. More looks can be generated with Meshy.</p>
    </div>
  );
}

function Body({ draft, set }: P) {
  const a = draft.appearance;
  const toggleLock = (id: (typeof BODY_PARAMS)[number]['id']) => set((c) => {
    c.appearance.bodyLocks = c.appearance.bodyLocks.includes(id) ? c.appearance.bodyLocks.filter((x) => x !== id) : [...c.appearance.bodyLocks, id];
  });
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="row spread"><b>Body shape</b><span className="muted small">≈ {heightCm(a.body)} cm</span></div>
      {BODY_PARAMS.map((p) => (
        <Slider key={p.id} label={p.label} value={a.body[p.id]} locked={a.bodyLocks.includes(p.id)} onLock={() => toggleLock(p.id)}
          onChange={(v) => set((c) => { c.appearance.body[p.id] = v; })} />
      ))}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn ghost" onClick={() => set((c) => { for (const p of BODY_PARAMS) if (!c.appearance.bodyLocks.includes(p.id)) c.appearance.body[p.id] = 50; })}>Reset unlocked</button>
      </div>
      <p className="muted small">Sliders scale the real skeleton of the model (bone-based shaping), so animation keeps working. Locked values are not changed by muscle/fat or resets.</p>
    </div>
  );
}

function Personality({ draft, set }: P) {
  const drift = Object.entries(draft.personalityDrift).filter(([, v]) => Math.abs(v ?? 0) >= 0.5);
  const eff = effectivePersonality(draft.personality, draft.personalityDrift);
  return (
    <div style={{ marginTop: 10 }}>
      <div className="card">
        <b>Presets</b>
        <div className="row" style={{ marginTop: 8 }}>
          {PERSONALITY_PRESETS.map((p) => <button key={p.id} className="chip" onClick={() => set((c) => { c.personality = { ...p.values }; })}>{p.name}</button>)}
        </div>
      </div>
      <div className="card">
        {TRAITS.map((t) => (
          <Slider key={t.id} label={t.label} value={draft.personality[t.id]} onChange={(v) => set((c) => { c.personality[t.id] = v; })} />
        ))}
        <p className="muted small">Each trait changes the instructions the AI follows, her facial expression and gesture tendencies, and voice prosody. Honesty and safety always take priority.</p>
      </div>
      <div className="card">
        <div className="row spread"><b>Learned evolution</b>
          <label className="row small"><input type="checkbox" checked={draft.settings.personalityEvolution} onChange={(e) => set((c) => { c.settings.personalityEvolution = e.target.checked; })} /> Allow</label>
        </div>
        {drift.length ? (
          <>
            <ul className="small" style={{ paddingLeft: 18 }}>
              {drift.map(([k, v]) => <li key={k}>{TRAITS.find((t) => t.id === k)?.label}: {v! > 0 ? '+' : ''}{v!.toFixed(1)} (now {Math.round(eff[k as keyof typeof eff])})</li>)}
            </ul>
            <button className="btn danger" onClick={() => set((c) => { c.personalityDrift = {}; })}>Reset evolution</button>
          </>
        ) : <p className="muted small">No learned changes yet. Small, bounded shifts (max ±15) come from how you talk with her, and you can review or reset them here.</p>}
      </div>
    </div>
  );
}

function Voice({ draft, set }: P) {
  const v = draft.voice;
  const [voices, setVoices] = useState<{ name: string; lang: string }[]>([]);
  useEffect(() => { void browserTts.voices(v.lang).then(setVoices); }, [v.lang]);
  const preview = () => {
    const p = effectivePersonality(draft.personality, draft.personalityDrift);
    browserTts.speak(v.lang.startsWith('da') ? `Hej, jeg hedder ${draft.name || 'din nye figur'}. Jeg er en AI, og sådan lyder jeg.` : `Hi, I'm ${draft.name || 'your new character'}. I'm an AI, and this is how I sound.`, v, prosodyBias(p));
  };
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <label className="field"><span>Language / accent</span>
        <select value={v.lang} onChange={(e) => set((c) => { c.voice.lang = e.target.value; c.voice.voiceName = undefined; })}>
          <option value="en-US">English (US)</option><option value="en-GB">English (UK)</option><option value="en-AU">English (Australia)</option>
          <option value="en-IE">English (Ireland)</option><option value="da-DK">Danish</option>
        </select>
      </label>
      <label className="field"><span>Voice ({voices.length} available on this device)</span>
        <select value={v.voiceName ?? ''} onChange={(e) => set((c) => { c.voice.voiceName = e.target.value || undefined; })}>
          <option value="">Automatic (best natural voice)</option>
          {voices.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
        </select>
      </label>
      <Slider label="Pitch" value={v.pitch} onChange={(n) => set((c) => { c.voice.pitch = n; })} />
      <Slider label="Depth" value={v.depth} onChange={(n) => set((c) => { c.voice.depth = n; })} />
      <Slider label="Tempo" value={v.rate} onChange={(n) => set((c) => { c.voice.rate = n; })} />
      <Slider label="Warmth" value={v.warmth} onChange={(n) => set((c) => { c.voice.warmth = n; })} />
      <Slider label="Energy" value={v.energy} onChange={(n) => set((c) => { c.voice.energy = n; })} />
      <Slider label="Expressiveness" value={v.expressiveness} onChange={(n) => set((c) => { c.voice.expressiveness = n; })} />
      <Slider label="Formality" value={v.formality} onChange={(n) => set((c) => { c.voice.formality = n; })} />
      <div className="row" style={{ margin: '8px 0' }}>
        {(['conversational', 'calm', 'upbeat', 'professional'] as const).map((s) => <button key={s} className={`chip ${v.style === s ? 'on' : ''}`} onClick={() => set((c) => { c.voice.style = s; })}>{s}</button>)}
      </div>
      <button className="btn primary" onClick={preview} disabled={!browserTts.available()}>▶ Preview voice</button>
      <p className="muted small">Uses the device's built-in voices (best quality: iOS "Enhanced"/"Premium" voices, downloadable in iOS Settings → Accessibility → Spoken Content). A premium cloud voice provider can be plugged in server-side; none is configured.</p>
    </div>
  );
}

function History({ character }: { character: Character }) {
  const restore = useApp((s) => s.restoreVersion);
  const edit = useApp((s) => s.editCharacter);
  const entries = [...character.history].reverse();
  return (
    <div className="card" style={{ marginTop: 10 }}>
      {entries.map((h) => (
        <div key={h.id} className="list-item">
          <div className="body"><div>{h.summary}</div><div className="muted small">{new Date(h.at).toLocaleString()} · {h.kind}</div></div>
          {h.snapshot && <div className="actions"><button className="btn ghost" onClick={async () => { await restore(character.id, h.id); edit(character.id); }}>Restore</button></div>}
        </div>
      ))}
      {!entries.length && <p className="muted">No history yet.</p>}
    </div>
  );
}
