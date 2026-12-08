// The WebGL adapter cannot render in jsdom; these tests cover loading, errors and the synthetic model.
import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ThreeSceneController } from '../src/three';
import { modelFromManifest } from '../scripts/glb-writer.mjs';
import { demoManifest } from './fixtures';

const colors = { fill: '#fff', ring: '#000' };
const options = (fetchImpl: typeof fetch) => ({
  assetBaseUrl: 'http://assets.test/base/',
  background: '#174A3A',
  stateColors: { available: colors, dimmed: colors, selected: colors, compared: colors, unavailable: colors },
  fetch: fetchImpl,
});

describe('synthetic test model', () => {
  it('is a valid GLB with every ROOM_/POI_/BUILDING_ node of the manifest', async () => {
    const glb = modelFromManifest(demoManifest);
    const gltf = await new GLTFLoader().parseAsync(glb.buffer as ArrayBuffer, '');
    const names = new Set<string>();
    gltf.scene.traverse((o) => names.add(o.name));
    for (const r of demoManifest.rooms) expect(names.has(r.nodeName)).toBe(true);
    for (const p of demoManifest.pois) expect(names.has(p.nodeName)).toBe(true);
    expect(names.has('BUILDING_A')).toBe(true);
    expect(glb.byteLength).toBeLessThan(64 * 1024);
  });
});

describe('ThreeSceneController loading errors', () => {
  it('resolves relative URLs against the asset base, picks the light LOD for low and maps 404 to network', async () => {
    const urls: string[] = [];
    const c = new ThreeSceneController(document.createElement('div'), options(async (u) => {
      urls.push(String(u));
      return new Response('nope', { status: 404 });
    }));
    await expect(c.load(demoManifest, { quality: 'low' })).rejects.toMatchObject({ code: 'network' });
    await expect(c.load(demoManifest, { quality: 'high' })).rejects.toMatchObject({ code: 'network' });
    expect(urls).toEqual([
      'http://assets.test/base/assets/resort-demo/models/resort-lod1.glb',
      'http://assets.test/base/assets/resort-demo/models/resort.glb',
    ]);
  });

  it('reports byte progress, rejects garbage as invalid-model', async () => {
    const progress: Array<number | null> = [];
    const c = new ThreeSceneController(document.createElement('div'), options(async () =>
      new Response(new Uint8Array(1000), { status: 200, headers: { 'Content-Length': '1000' } })));
    await expect(c.load(demoManifest, { quality: 'high', onProgress: (p) => progress.push(p.fraction) })).rejects.toMatchObject({ code: 'invalid-model' });
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(1);
  });

  it('aborting rejects with aborted', async () => {
    const ctrl = new AbortController();
    const c = new ThreeSceneController(document.createElement('div'), options(async (_u, init) => {
      ctrl.abort();
      throw init?.signal?.reason ?? new Error('aborted');
    }));
    await expect(c.load(demoManifest, { quality: 'medium', signal: ctrl.signal })).rejects.toMatchObject({ code: 'aborted' });
    expect(c.getZoomState()).toEqual({ canZoomIn: false, canZoomOut: false });
    c.dispose();
  });
});

describe('stress model for the load-time spike', () => {
  it('adds a dense uint32 terrain and stays a valid GLB', async () => {
    const glb = modelFromManifest(demoManifest, { terrainSegments: 64 });
    const gltf = await new GLTFLoader().parseAsync(glb.buffer as ArrayBuffer, '');
    expect(gltf.scene.getObjectByName('TERRAIN_STRESS')).toBeTruthy();
    expect(gltf.scene.getObjectByName('ROOM_A_101')).toBeTruthy();
  });
});
