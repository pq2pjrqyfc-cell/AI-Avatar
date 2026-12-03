/**
 * Voice Engine – Speech-to-Text + Voice Activity Detection (spec §11, §23.3).
 *
 * Uses the platform speech recogniser (Safari iOS 14.5+, Chrome, Edge). The
 * microphone is only opened after an explicit user tap and the UI shows a
 * live indicator while it is open. A lightweight energy-based VAD on the mic
 * stream detects when the user starts talking while the character speaks
 * (barge-in) and measures speaking tempo/energy as *uncertain* signals.
 */
type Rec = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
};

export function sttSupported(): boolean {
  return typeof window !== 'undefined' && !!((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition);
}

export interface ListenCallbacks {
  onInterim(text: string): void;
  onFinal(text: string): void;
  onSpeechStart?(): void;
  onError?(err: string): void;
  onStateChange?(listening: boolean): void;
}

export class SpeechInput {
  private rec: Rec | null = null;
  private wanted = false;
  constructor(private lang = 'en-US') {}

  start(cb: ListenCallbacks) {
    const Ctor = (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;
    if (!Ctor) { cb.onError?.('Speech recognition is not supported in this browser.'); return; }
    this.wanted = true;
    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const t = r[0].transcript;
        if (r.isFinal) cb.onFinal(t.trim());
        else interim += t;
      }
      if (interim) cb.onInterim(interim.trim());
    };
    rec.onspeechstart = () => cb.onSpeechStart?.();
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      cb.onError?.(e.error === 'not-allowed' ? 'Microphone permission was denied.' : `Speech recognition error: ${e.error}`);
      if (e.error === 'not-allowed') this.stop();
    };
    rec.onend = () => {
      // Safari ends sessions after silence; keep listening while the user wants it.
      if (this.wanted) { try { rec.start(); } catch { /* already started */ } }
      else cb.onStateChange?.(false);
    };
    this.rec = rec;
    rec.start();
    cb.onStateChange?.(true);
  }

  stop() {
    this.wanted = false;
    try { this.rec?.stop(); } catch { /* ignore */ }
    this.rec = null;
  }
}

/** Energy-based VAD on a microphone stream. */
export class VoiceActivity {
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private raf = 0;
  level = 0;
  speaking = false;
  private noise = 0.01;

  async start(onChange: (speaking: boolean) => void) {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const an = this.ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let above = 0, below = 0;
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      const rms = Math.sqrt(s / buf.length);
      this.level = rms;
      if (!this.speaking) this.noise = this.noise * 0.995 + rms * 0.005;
      const on = rms > Math.max(0.02, this.noise * 3);
      if (on) { above++; below = 0; } else { below++; above = 0; }
      if (!this.speaking && above > 4) { this.speaking = true; onChange(true); }
      if (this.speaking && below > 25) { this.speaking = false; onChange(false); }
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.stream = undefined;
    this.ctx = undefined;
    this.speaking = false;
  }
}

/**
 * Returns true if recognised text is probably the character's own voice
 * picked up by the mic (echo), so it must not count as an interruption.
 */
export function isEcho(heard: string, speaking: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  const h = norm(heard);
  if (!h.length) return true;
  const s = new Set(norm(speaking));
  const overlap = h.filter((w) => s.has(w)).length / h.length;
  return overlap >= 0.75;
}
