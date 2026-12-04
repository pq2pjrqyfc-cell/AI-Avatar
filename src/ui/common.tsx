import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { usePerf, autoQuality, adaptQuality, qualityProfile, type QualityLevel } from '../engines/performance/PerfMonitor';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, viewBox: '0 0 24 24' };
export const Icon = {
  home: () => <svg {...P}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>,
  create: () => <svg {...P}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /><path d="M19 3v4M17 5h4" /></svg>,
  fashion: () => <svg {...P}><path d="M8 3l4 3 4-3 5 4-3 3v11H6V10L3 7z" /></svg>,
  world: () => <svg {...P}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 14h18M9 14v6M15 14v6" /></svg>,
  memory: () => <svg {...P}><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 3 5 3 3 0 0 0 5 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-3 5 3 3 0 0 1-5 1" /></svg>,
  settings: () => <svg {...P}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>,
  mic: () => <svg {...P}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>,
  send: () => <svg {...P}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  camera: () => <svg {...P}><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></svg>,
  stop: () => <svg {...P}><rect x="6" y="6" width="12" height="12" rx="2" /></svg>,
};

export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, locked, onLock, format }: {
  label: string; value: number; onChange(v: number): void; min?: number; max?: number; step?: number;
  locked?: boolean; onLock?(): void; format?(v: number): string;
}) {
  return (
    <div className="slider">
      <label>{label}</label>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} disabled={locked}
        onChange={(e) => onChange(Number(e.target.value))} />
      <output>{format ? format(value) : Math.round(value)}</output>
      {onLock ? <button className={`lock ${locked ? 'on' : ''}`} onClick={onLock} aria-label={locked ? `Unlock ${label}` : `Lock ${label}`} title={locked ? 'Locked' : 'Lock'}>{locked ? '🔒' : '🔓'}</button> : <span />}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean }) {
  return (
    <label className="toggle">
      <span><span>{label}</span>{hint && <span className="muted small" style={{ display: 'block' }}>{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** Resolves the render quality; in Auto mode it steps down when FPS stays below target. */
export function useQuality() {
  const q = useApp((s) => s.settings.quality);
  const [auto, setAuto] = useState<QualityLevel>(() => autoQuality());
  const streak = useRef(0);
  useEffect(() => {
    if (q !== 'auto') return;
    const id = setInterval(() => {
      const fps = usePerf.getState().stats.fps;
      setAuto((cur) => {
        const r = adaptQuality(cur, fps, streak.current);
        streak.current = r.lowStreak;
        return r.next;
      });
    }, 2000);
    return () => clearInterval(id);
  }, [q]);
  const level: QualityLevel = q === 'auto' ? auto : q;
  return { level, ...qualityProfile(level) };
}

export function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
