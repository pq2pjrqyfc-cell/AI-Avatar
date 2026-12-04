/**
 * Voice Engine – Text-to-Speech (spec §11).
 *
 * Provider interface so the app is not tied to one vendor. The built-in
 * provider uses the platform speech synthesiser (works offline in Safari on
 * iPhone, Chrome, Edge). A cloud provider (server-side key) can be added via
 * /api/tts without changing callers.
 */
import type { VoiceProfile } from '../customization/types';
import { buildTimeline, wordAtChar, type VisemeTimeline } from '../lipsync/visemes';

export interface SpeakHandle {
  timeline: VisemeTimeline;
  /** Seconds into the timeline right now (re-anchored on boundaries). */
  position(): number;
  cancel(): void;
  done: Promise<'ended' | 'interrupted' | 'error'>;
}

export interface TtsProvider {
  id: string;
  available(): boolean;
  voices(lang: string): Promise<{ name: string; lang: string }[]>;
  speak(text: string, voice: VoiceProfile, bias?: { rate: number; pitch: number }): SpeakHandle;
}

/** Map 0..100 profile values to SpeechSynthesis parameters. */
export function prosody(v: VoiceProfile, bias = { rate: 1, pitch: 1 }) {
  const style = { conversational: 1, calm: 0.92, upbeat: 1.08, professional: 0.98 }[v.style];
  const rate = (0.75 + (v.rate / 100) * 0.6) * (0.9 + v.energy / 500) * style * bias.rate;
  // depth lowers pitch, pitch raises it, warmth slightly lowers & slows
  const pitch = (0.7 + (v.pitch / 100) * 0.7 - (v.depth / 100) * 0.3 - (v.warmth / 100) * 0.05) * bias.pitch;
  return {
    rate: Math.min(1.6, Math.max(0.6, rate)),
    pitch: Math.min(2, Math.max(0.4, pitch)),
    volume: 1,
  };
}

let voicesCache: SpeechSynthesisVoice[] = [];
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve([]);
  const v = speechSynthesis.getVoices();
  if (v.length) { voicesCache = v; return Promise.resolve(v); }
  return new Promise((res) => {
    const t = setTimeout(() => res(speechSynthesis.getVoices()), 1500);
    speechSynthesis.onvoiceschanged = () => { clearTimeout(t); voicesCache = speechSynthesis.getVoices(); res(voicesCache); };
  });
}

/** Rank voices: prefer natural/enhanced/premium female voices in the language. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string, name?: string) {
  if (name) {
    const exact = voices.find((v) => v.name === name);
    if (exact) return exact;
  }
  const inLang = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  const score = (v: SpeechSynthesisVoice) =>
    (/premium|enhanced|natural|neural/i.test(v.name) ? 4 : 0) +
    (/samantha|ava|allison|susan|zoe|serena|karen|moira|tessa|aria|jenny|libby|sonia|female|google us english|google uk english female/i.test(v.name) ? 3 : 0) +
    (v.lang.toLowerCase() === lang.toLowerCase() ? 1 : 0) + (v.localService ? 0.5 : 0);
  return inLang.sort((a, b) => score(b) - score(a))[0] ?? voices[0];
}

export const browserTts: TtsProvider = {
  id: 'browser',
  available: () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  async voices(lang) {
    const v = await loadVoices();
    return v.filter((x) => x.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())).map((x) => ({ name: x.name, lang: x.lang }));
  },
  speak(text, voice, bias) {
    const p = prosody(voice, bias);
    const timeline = buildTimeline(text, p.rate);
    let anchorWall = performance.now();
    let anchorPos = 0;
    let started = false;
    let resolve!: (r: 'ended' | 'interrupted' | 'error') => void;
    const done = new Promise<'ended' | 'interrupted' | 'error'>((r) => (resolve = r));
    let cancelled = false;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice.lang;
    u.rate = p.rate;
    u.pitch = p.pitch;
    u.volume = p.volume;
    const v = pickVoice(voicesCache.length ? voicesCache : speechSynthesis.getVoices(), voice.lang, voice.voiceName);
    if (v) u.voice = v;
    u.onstart = () => { started = true; anchorWall = performance.now(); anchorPos = 0; };
    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return;
      const wi = wordAtChar(timeline, e.charIndex);
      anchorPos = timeline.words[wi]?.start ?? anchorPos;
      anchorWall = performance.now();
    };
    u.onend = () => resolve(cancelled ? 'interrupted' : 'ended');
    u.onerror = (e) => resolve(e.error === 'interrupted' || e.error === 'canceled' || cancelled ? 'interrupted' : 'error');
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    return {
      timeline,
      position: () => (started ? Math.min(timeline.duration, anchorPos + (performance.now() - anchorWall) / 1000) : 0),
      cancel: () => { cancelled = true; speechSynthesis.cancel(); resolve('interrupted'); },
      done,
    };
  },
};

/** Split long replies into sentences so speech starts quickly (streaming). */
export function splitSentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
}
