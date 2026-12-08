/**
 * Performance instrumentation agreed with QA (docs/qa/estrategia.md §6):
 * User Timing marks and, with ?perf=1, a frame-time sampler read through window.__r3dPerf.
 */
export const PERF_MARKS = {
  plan2dInteractive: 'r3d:plan2d-interactive',
  sceneRequested: 'r3d:scene-requested',
  sceneReady: 'r3d:scene-ready',
} as const;
export type PerfMark = (typeof PERF_MARKS)[keyof typeof PERF_MARKS];

/** Marks once per page load unless `repeat` (scene-requested/ready repeat on every 3D attempt). */
export function markOnce(name: PerfMark, repeat = false): void {
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
  if (!repeat && performance.getEntriesByName(name, 'mark').length > 0) return;
  performance.mark(name);
}

export interface FrameSampler {
  /** Call once per rendered frame (inside requestAnimationFrame / setAnimationLoop). */
  tick(now: number): void;
  reset(): void;
  readonly frames: readonly number[];
  summary(): FrameSummary;
}

export interface FrameSummary {
  count: number;
  medianFps: number;
  p95FrameMs: number;
  over50ms: number;
  over200ms: number;
}

const MAX_FRAMES = 36_000; // 10 min at 60 fps; bounded so a forgotten ?perf=1 never leaks memory.

export function createFrameSampler(): FrameSampler {
  let last: number | null = null;
  let frames: number[] = [];
  return {
    tick(now) {
      if (last !== null && frames.length < MAX_FRAMES) frames.push(now - last);
      last = now;
    },
    reset() {
      frames = [];
      last = null;
    },
    get frames() {
      return frames;
    },
    summary() {
      const sorted = [...frames].sort((a, b) => a - b);
      const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
      const median = at(0.5);
      return {
        count: frames.length,
        medianFps: median > 0 ? Math.round((1000 / median) * 10) / 10 : 0,
        p95FrameMs: Math.round(at(0.95) * 10) / 10,
        over50ms: frames.filter((f) => f > 50).length,
        over200ms: frames.filter((f) => f > 200).length,
      };
    },
  };
}

declare global {
  interface Window {
    __r3dPerf?: FrameSampler;
  }
}

/** ?perf=1 enables the sampler and exposes it as window.__r3dPerf; off by default (harmless in production). */
export function perfSamplerFromUrl(search: string = typeof location === 'undefined' ? '' : location.search): FrameSampler | null {
  if (new URLSearchParams(search).get('perf') !== '1' || typeof window === 'undefined') return null;
  window.__r3dPerf ??= createFrameSampler();
  return window.__r3dPerf;
}
