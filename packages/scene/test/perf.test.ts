import { describe, expect, it, vi } from 'vitest';
import { createFrameSampler, detectCapabilities, markOnce, PERF_MARKS, perfSamplerFromUrl } from '../src';

describe('perf instrumentation', () => {
  it('marks once unless repeat', () => {
    performance.clearMarks();
    markOnce(PERF_MARKS.sceneRequested);
    markOnce(PERF_MARKS.sceneRequested);
    expect(performance.getEntriesByName('r3d:scene-requested')).toHaveLength(1);
    markOnce(PERF_MARKS.sceneRequested, true);
    expect(performance.getEntriesByName('r3d:scene-requested')).toHaveLength(2);
  });

  it('frame sampler summarises frame times', () => {
    const s = createFrameSampler();
    let t = 0;
    s.tick(t);
    for (const d of [16, 16, 17, 16, 60, 250]) s.tick((t += d));
    expect(s.frames).toHaveLength(6);
    expect(s.summary()).toEqual({ count: 6, medianFps: 58.8, p95FrameMs: 250, over50ms: 2, over200ms: 1 });
    s.reset();
    expect(s.summary().count).toBe(0);
    expect(s.summary().medianFps).toBe(0);
  });

  it('?perf=1 exposes window.__r3dPerf; off by default', () => {
    expect(perfSamplerFromUrl('?x=1')).toBeNull();
    const s = perfSamplerFromUrl('?perf=1');
    expect(s).toBe(window.__r3dPerf);
    expect(perfSamplerFromUrl('?perf=1')).toBe(s);
  });
});

describe('detectCapabilities', () => {
  it('reports webgl2 false in jsdom and reads navigator hints', () => {
    const nav = { deviceMemory: 4, connection: { saveData: true, effectiveType: '3g' } } as unknown as Navigator;
    expect(detectCapabilities(document, nav)).toEqual({ webgl2: false, deviceMemoryGb: 4, saveData: true, slowNetwork: true });
  });

  it('webgl2 true when a context exists; errors count as unavailable', () => {
    const lose = vi.fn();
    const doc = { createElement: () => ({ getContext: () => ({ getExtension: () => ({ loseContext: lose }) }) }) } as unknown as Document;
    expect(detectCapabilities(doc, {} as Navigator)).toEqual({ webgl2: true, saveData: false, slowNetwork: false });
    expect(lose).toHaveBeenCalled();
    const broken = { createElement: () => { throw new Error('x'); } } as unknown as Document;
    expect(detectCapabilities(broken, {} as Navigator).webgl2).toBe(false);
  });
});
