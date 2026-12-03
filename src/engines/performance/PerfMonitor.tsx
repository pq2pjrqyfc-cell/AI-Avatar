/**
 * Performance Optimization Engine (spec §31): measures real FPS / frame time,
 * draw calls and triangles, exposes them to the diagnostics overlay and
 * drives the "Automatic" quality mode (adaptive DPR + LOD).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { create } from 'zustand';

export interface PerfStats { fps: number; frameMs: number; calls: number; triangles: number; memoryMB?: number; samples: number }

export const usePerf = create<{ stats: PerfStats; set(s: PerfStats): void }>((set) => ({
  stats: { fps: 0, frameMs: 0, calls: 0, triangles: 0, samples: 0 },
  set: (stats) => set({ stats }),
}));

export function PerfMonitor({ show }: { show: boolean }) {
  const gl = useThree((s) => s.gl);
  const acc = useRef({ t: 0, n: 0, worst: 0 });
  const setStats = usePerf((s) => s.set);
  useFrame((_, dt) => {
    const a = acc.current;
    a.t += dt; a.n++; a.worst = Math.max(a.worst, dt);
    if (a.t >= 1) {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      setStats({
        fps: Math.round(a.n / a.t),
        frameMs: Math.round((a.t / a.n) * 1000 * 10) / 10,
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        memoryMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : undefined,
        samples: usePerf.getState().stats.samples + 1,
      });
      a.t = 0; a.n = 0; a.worst = 0;
    }
  });
  void show;
  return null;
}

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export function qualityProfile(q: QualityLevel): { lod: 'mobile' | 'high' | 'ultra'; dpr: [number, number] } {
  switch (q) {
    case 'low': return { lod: 'mobile', dpr: [0.75, 1] };
    case 'medium': return { lod: 'mobile', dpr: [1, 1.5] };
    case 'high': return { lod: 'high', dpr: [1, 2] };
    case 'ultra': return { lod: 'ultra', dpr: [1.5, 2] };
  }
}

/** Initial automatic guess from device capabilities; refined by measured FPS. */
export function autoQuality(): QualityLevel {
  if (typeof navigator === 'undefined') return 'high';
  const ua = navigator.userAgent;
  const mobile = /iPhone|iPad|Android|Mobile/i.test(ua);
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
  if (mobile) return mem >= 6 ? 'high' : 'medium';
  return mem >= 8 ? 'ultra' : 'high';
}

/** Step quality down when measured FPS is below target for several seconds. */
export function adaptQuality(current: QualityLevel, fps: number, lowStreak: number): { next: QualityLevel; lowStreak: number } {
  const order: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
  if (fps > 0 && fps < 28) {
    const streak = lowStreak + 1;
    if (streak >= 4) {
      const i = Math.max(0, order.indexOf(current) - 1);
      return { next: order[i], lowStreak: 0 };
    }
    return { next: current, lowStreak: streak };
  }
  return { next: current, lowStreak: 0 };
}
