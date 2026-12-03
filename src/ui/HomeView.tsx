/**
 * Home: the live character in her room, with text + voice conversation,
 * tap-to-interact objects, camera modes and explicit-only camera vision.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { WorldScene, viewer } from '../engines/world/WorldScene';
import { LIVING_ROOM, type WorldObject } from '../engines/world/rooms';
import { executeWorldIntent, walkToPoint, type ActionResult } from '../engines/world/worldActions';
import type { WorldIntent } from '../engines/conversation/intent';
import { runTurn, aiAvailable, evolvePersonality, EXPRESSION_TAG } from '../engines/conversation/brain';
import { startConversation, endConversation, localSummary, listMemories, saveMessage } from '../engines/memory/memoryEngine';
import type { ChatMessage, Conversation } from '../engines/memory/types';
import { browserTts, splitSentences, type SpeakHandle } from '../engines/voice/tts';
import { SpeechInput, sttSupported, isEcho } from '../engines/voice/stt';
import { CameraSession, cameraSupported, type CapturedFrame } from '../engines/vision/camera';
import { avatarBus } from '../engines/character/avatarBus';
import { effectivePersonality, prosodyBias } from '../engines/personality/traits';
import { proactiveSuggestion, notifications, dailyLifeActivity } from '../engines/agent/agent';
import { uid } from '../engines/customization/types';
import { Icon, useQuality } from './common';
import { takeWorldAction } from './pendingAction';

let primed = false;

type Menu = { o: WorldObject; x: number; y: number } | null;

export default function HomeView() {
  const { settings, camera, setCamera, updateCharacter } = useApp();
  const character = useApp((s) => s.active())!;
  const q = useQuality();
  const room = LIVING_ROOM;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<Menu>(null);
  const [toast, setToast] = useState('');
  const [ai, setAi] = useState<boolean | null>(null);
  const [camOpen, setCamOpen] = useState(false);
  const [frame, setFrame] = useState<CapturedFrame | null>(null);

  const conv = useRef<Conversation | null>(null);
  const msgsRef = useRef<ChatMessage[]>([]);
  msgsRef.current = messages;
  const abort = useRef<AbortController | null>(null);
  const stt = useRef<SpeechInput | null>(null);
  const cam = useRef(new CameraSession());
  const videoEl = useRef<HTMLVideoElement>(null);
  const lastActivity = useRef(Date.now());
  const proactiveCount = useRef(0);
  const transcriptEl = useRef<HTMLDivElement>(null);
  const charRef = useRef(character);
  charRef.current = character;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // --- speech output queue (sentence by sentence, with lip sync) ----------
  const speech = useRef({ queue: [] as string[], current: null as SpeakHandle | null, text: '', running: false });
  const pump = useCallback(async () => {
    const sp = speech.current;
    if (sp.running) return;
    sp.running = true;
    while (sp.queue.length) {
      const sentence = sp.queue.shift()!;
      const c = charRef.current;
      const h = browserTts.speak(sentence, c.voice, prosodyBias(effectivePersonality(c.personality, c.personalityDrift)));
      sp.current = h;
      sp.text = sentence;
      const ctl = avatarBus.get();
      if (ctl) ctl.speech = h;
      setSpeaking(true);
      const r = await h.done;
      if (r !== 'ended') { sp.queue = []; break; }
    }
    const ctl = avatarBus.get();
    if (ctl) ctl.speech = undefined;
    sp.current = null;
    sp.text = '';
    sp.running = false;
    setSpeaking(false);
  }, []);
  const say = useCallback((text: string) => {
    if (!settingsRef.current.speakReplies || !browserTts.available()) return;
    const clean = text.replace(EXPRESSION_TAG, '').replace(/\[[^\]]*\]/g, '').trim();
    if (!clean) return;
    speech.current.queue.push(clean);
    void pump();
  }, [pump]);
  const interrupt = useCallback(() => {
    speech.current.queue = [];
    speech.current.current?.cancel();
    abort.current?.abort();
  }, []);

  // --- conversation lifecycle --------------------------------------------
  useEffect(() => {
    let alive = true;
    void startConversation(character.id).then((c) => { if (alive) conv.current = c; });
    void aiAvailable().then((a) => alive && setAi(a));
    setMessages([]);
    proactiveCount.current = 0;
    return () => {
      alive = false;
      interrupt();
      const c = conv.current;
      const msgs = msgsRef.current;
      if (c && msgs.some((m) => m.role === 'user')) void endConversation(c, localSummary(msgs));
      conv.current = null;
    };
  }, [character.id, interrupt]);

  useEffect(() => { transcriptEl.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); }, [messages, streaming, interim]);

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast((x) => (x === t ? '' : x)), 3200); };

  // --- one conversation turn ---------------------------------------------
  const send = useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text || !conv.current) return;
    // iOS only allows speech after a user gesture: prime the synthesiser.
    if (browserTts.available() && !primed) { primed = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
    interrupt();
    lastActivity.current = Date.now();
    setInput('');
    setInterim('');
    setBusy(true);
    const c = charRef.current;
    const userEcho: ChatMessage = { id: uid('tmp'), conversationId: conv.current.id, characterId: c.id, role: 'user', text, at: Date.now() };
    setMessages((m) => [...m, userEcho]);
    setStreaming('');
    const ac = new AbortController();
    abort.current = ac;
    let full = '';
    let spokenUpTo = 0;
    const image = frame ?? undefined;
    setFrame(null);
    try {
      const reply = await runTurn({
        character: c, conversationId: conv.current.id, history: msgsRef.current.filter((m) => m.id !== userEcho.id),
        room, cameraPos: { x: viewer.x, z: viewer.z }, cloudAI: settingsRef.current.cloudAI,
        shareMemory: settingsRef.current.shareMemoryWithCloud, signal: ac.signal,
        image: image ? { mediaType: image.mediaType, data: image.data } : undefined,
      }, text, {
        onDelta(d) {
          full += d;
          const visible = full.replace(EXPRESSION_TAG, '');
          setStreaming(visible);
          // Speak each completed sentence while the rest is still streaming.
          const rest = visible.slice(spokenUpTo);
          const parts = splitSentences(rest);
          const complete = /[.!?]["')\]]*\s*$/.test(rest) ? parts : parts.slice(0, -1);
          for (const s of complete) { say(s); spokenUpTo = visible.indexOf(s, spokenUpTo) + s.length; }
        },
        onAction(r: ActionResult) { flash(r.ok ? `✓ ${r.summary}` : `✕ ${r.summary}`); },
      });
      const visible = full.replace(EXPRESSION_TAG, '');
      const tail = visible.slice(spokenUpTo).trim();
      if (tail && !ac.signal.aborted) say(tail);
      setMessages((m) => [...m.filter((x) => x.id !== userEcho.id), { ...userEcho, id: uid('msg') }, reply]);
      if (c.settings.personalityEvolution) {
        const next = evolvePersonality(c.personalityDrift, text);
        if (JSON.stringify(next) !== JSON.stringify(c.personalityDrift)) void updateCharacter(c.id, (x) => { x.personalityDrift = next; });
      }
    } finally {
      setStreaming(null);
      setBusy(false);
      lastActivity.current = Date.now();
    }
  }, [frame, interrupt, room, say, updateCharacter]);

  // --- microphone (explicit tap only) ------------------------------------
  const toggleMic = () => {
    if (listening) { stt.current?.stop(); stt.current = null; setListening(false); setInterim(''); return; }
    if (!sttSupported()) { flash('Speech recognition is not available in this browser.'); return; }
    const rec = new SpeechInput(charRef.current.voice.lang);
    stt.current = rec;
    rec.start({
      onInterim(t) {
        const sp = speech.current;
        if (sp.current && isEcho(t, sp.text)) return; // our own voice through the speaker
        if (sp.current && t.split(/\s+/).length >= 2) interrupt(); // barge-in
        setInterim(t);
        lastActivity.current = Date.now();
      },
      onFinal(t) {
        const sp = speech.current;
        if (sp.current && isEcho(t, sp.text)) return;
        setInterim('');
        void send(t);
      },
      onError(e) { flash(e); },
      onStateChange(on) { setListening(on); },
    });
  };
  useEffect(() => () => stt.current?.stop(), []);

  // --- camera (explicit, with indicator; stream closed after capture) -----
  const openCamera = async () => {
    if (!settings.cameraEnabled) { flash('Enable the camera in Settings → Privacy first.'); return; }
    if (!settings.cloudAI) { flash('Vision needs Cloud AI (Settings).'); return; }
    if (!cameraSupported()) { flash('No camera available.'); return; }
    setCamOpen(true);
  };
  useEffect(() => {
    if (!camOpen || !videoEl.current || cam.current.stream) return;
    cam.current.open(videoEl.current).catch(() => { flash('Camera permission was denied.'); setCamOpen(false); });
  }, [camOpen]);
  const closeCamera = () => { cam.current.close(); setCamOpen(false); };
  const capture = () => {
    const f = cam.current.capture();
    closeCamera();
    if (f) { setFrame(f); flash('Photo attached to your next message – it is not stored.'); }
  };
  useEffect(() => () => cam.current.close(), []);

  // --- objects -------------------------------------------------------------
  const runAction = async (o: WorldObject, label: string) => {
    setMenu(null);
    lastActivity.current = Date.now();
    const intent: WorldIntent = /sit/i.test(label) ? { kind: 'sit', target: o.name }
      : /stand/i.test(label) ? { kind: 'stand' }
      : /look/i.test(label) ? { kind: 'look', target: o.name }
      : { kind: 'goto', target: o.name };
    flash(`${label}…`);
    const ctl = avatarBus.get();
    // Sitting/walking from a seated pose: stand up first, then continue.
    if ((intent.kind === 'sit' || intent.kind === 'goto') && (ctl?.state === 'seated')) {
      const s = await executeWorldIntent(room, { kind: 'stand' });
      if (!s.ok) { flash(`✕ ${s.summary}`); return; }
    }
    const r = await executeWorldIntent(room, intent, { x: viewer.x, z: viewer.z });
    flash(r.ok ? `✓ ${r.summary}` : `✕ ${r.summary}`);
  };
  // Action queued from the World screen: run it once the character is loaded.
  useEffect(() => {
    const run = () => {
      const c = avatarBus.get();
      if (!c) return false;
      const p = takeWorldAction();
      if (p) setTimeout(() => void runAction(p.o, p.label), 600);
      return true;
    };
    if (run()) return;
    const un = avatarBus.subscribe((c) => { if (c) { run(); un(); } });
    return () => { un(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onFloorTap = async (p: { x: number; z: number }) => {
    setMenu(null);
    const r = await walkToPoint(room, p);
    if (!r.ok) flash(r.summary);
  };

  // --- autonomy: bounded proactive check-ins + optional daily life --------
  useEffect(() => {
    const id = setInterval(async () => {
      const c = charRef.current;
      if (busy || speech.current.running || !conv.current) return;
      const idle = Date.now() - lastActivity.current;
      const mems = await listMemories(c.id);
      const s = proactiveSuggestion(c, idle, mems, proactiveCount.current);
      if (s) {
        proactiveCount.current++;
        lastActivity.current = Date.now();
        const m: ChatMessage = { id: uid('msg'), conversationId: conv.current.id, characterId: c.id, role: 'assistant', text: s.text, at: Date.now() };
        await saveMessage(m);
        setMessages((x) => [...x, m]);
        say(s.text);
        notifications.show(c.name, s.text);
      }
      if (c.settings.dailyLife && idle > 45_000) {
        const ctl = avatarBus.get();
        const act = dailyLifeActivity(new Date().getHours());
        if (ctl?.state === 'idle' && act && ctl.has(act) && Math.random() < 0.35) ctl.play(act, 0.5);
      }
    }, 20_000);
    return () => clearInterval(id);
  }, [busy, say]);

  const shown = messages.slice(-30);
  return (
    <div className="stage">
      <WorldScene
        character={character} room={room} lod={q.lod} dpr={q.dpr} camera={camera} showStats={settings.showStats}
        onObjectTap={(o, s) => setMenu({ o, x: Math.min(s.x, innerWidth - 210), y: Math.min(s.y, innerHeight - 260) })}
        onFloorTap={onFloorTap}
      />
      <div className="hud-top">
        <div className="cam-modes" role="group" aria-label="Camera">
          {(['full', 'close', 'free'] as const).map((m) => (
            <button key={m} className={camera === m ? 'on' : ''} onClick={() => setCamera(m)}>{m === 'full' ? 'Full body' : m === 'close' ? 'Close-up' : 'Free'}</button>
          ))}
        </div>
        <div className="row">
          {listening && <span className="status-pill"><span className="dot live" />Mic on</span>}
          <span className="status-pill" title={ai ? 'Conversation AI connected' : 'Conversation AI not configured on the server'}>
            <span className={`dot ${ai ? 'ok' : ''}`} />{ai === null ? 'AI…' : ai && settings.cloudAI ? 'AI online' : 'AI offline'}
          </span>
        </div>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}

      {menu && (
        <div className="action-menu" style={{ left: menu.x, top: menu.y }} role="menu">
          <h4>{menu.o.name}</h4>
          {menu.o.actions.filter((a) => a !== 'Stand up' || avatarBus.get()?.state === 'seated').map((a) => (
            <button key={a} role="menuitem" onClick={() => void runAction(menu.o, a)}>{a}</button>
          ))}
          <button role="menuitem" className="muted" onClick={() => setMenu(null)}>Cancel</button>
        </div>
      )}

      <div className="chat">
        <div className="transcript" ref={transcriptEl} aria-live="polite">
          {shown.map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>{m.text}{m.action && <span className="meta">Action: {m.action}</span>}</div>
          ))}
          {streaming !== null && <div className="msg assistant">{streaming || '…'}</div>}
          {interim && <div className="msg user interim">{interim}</div>}
        </div>
        {frame && <div className="row"><span className="chip">📷 Photo attached <button className="lock" onClick={() => setFrame(null)} aria-label="Remove photo">✕</button></span></div>}
        <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
          <button type="button" className="icon-btn" onClick={() => void openCamera()} aria-label="Show something with the camera" title="Camera (asks every time)"><Icon.camera /></button>
          <textarea rows={1} value={input} placeholder={`Talk to ${character.name}… e.g. "Could you sit on the sofa?"`} aria-label="Message"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }} />
          {speaking || busy ? (
            <button type="button" className="icon-btn" onClick={interrupt} aria-label="Stop speaking"><Icon.stop /></button>
          ) : null}
          <button type="button" className={`icon-btn ${listening ? 'on' : ''}`} onClick={toggleMic} aria-pressed={listening} aria-label={listening ? 'Turn microphone off' : 'Turn microphone on'}><Icon.mic /></button>
          <button type="submit" className="icon-btn send" disabled={!input.trim()} aria-label="Send"><Icon.send /></button>
        </form>
      </div>

      {camOpen && (
        <div className="camera-sheet" role="dialog" aria-label="Camera">
          <span className="status-pill"><span className="dot live" />Camera is on – nothing is recorded</span>
          <video ref={videoEl} playsInline muted />
          <div className="row">
            <button className="btn ghost" onClick={closeCamera}>Cancel</button>
            <button className="btn primary" onClick={capture}>Capture one photo</button>
          </div>
          <p className="muted small" style={{ maxWidth: 420, textAlign: 'center' }}>One still image is sent with your next message to the AI service and then discarded. The camera turns off immediately after capture.</p>
        </div>
      )}
    </div>
  );
}
