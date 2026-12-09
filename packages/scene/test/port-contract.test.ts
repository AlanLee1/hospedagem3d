// C6 contract: the same expectations for the three implementations of the SceneController port.
// The typed factories make `typecheck` verify the signatures. jsdom has no WebGL, so a successful
// Three load is covered by the e2e suite, not here.
import { describe, expect, it, vi } from 'vitest';
import {
  NullSceneController,
  Plan2DSceneController,
  SCENE_CONTROLLER_CONTRACT_VERSION,
  SceneLoadError,
  type SceneController,
} from '../src';
import { ThreeSceneController } from '../src/three';
import { demoManifest } from './fixtures';

const colors = { fill: '#fff', ring: '#000' };
const implementations: ReadonlyArray<{ name: string; loadsWithoutWebgl: boolean; create: () => SceneController }> = [
  { name: 'NullSceneController', loadsWithoutWebgl: true, create: () => new NullSceneController() },
  {
    name: 'Plan2DSceneController',
    loadsWithoutWebgl: true,
    create: () =>
      new Plan2DSceneController(document.createElement('div'), {
        describeRoom: (room) => ({ label: room.number, ariaLabel: room.number }),
        groupLabel: (building) => building.label,
      }),
  },
  {
    name: 'ThreeSceneController',
    loadsWithoutWebgl: false,
    create: () =>
      new ThreeSceneController(document.createElement('div'), {
        assetBaseUrl: 'http://assets.test/',
        background: '#000',
        stateColors: { available: colors, dimmed: colors, selected: colors, compared: colors, unavailable: colors },
        fetch: async (_url, init) => {
          init?.signal?.throwIfAborted();
          return new Response(null, { status: 404 });
        },
      }),
  },
];

it('the port is frozen at 1.0.0', () => {
  expect(SCENE_CONTROLLER_CONTRACT_VERSION).toBe('1.0.0');
});

describe.each(implementations)('C6 · $name', ({ create, loadsWithoutWebgl }) => {
  it('rejects an aborted load with SceneLoadError("aborted")', async () => {
    const c = create();
    const load = c.load(demoManifest, { quality: 'low', signal: AbortSignal.abort() });
    await expect(load).rejects.toBeInstanceOf(SceneLoadError);
    await expect(load).rejects.toMatchObject({ code: 'aborted' });
    c.dispose();
  });

  it('accepts every port call before load and disposes idempotently', async () => {
    const c = create();
    c.setRoomStates({ [demoManifest.rooms[0]!.roomId]: 'selected' });
    c.setReducedMotion(true);
    await expect(c.focus({ kind: 'home' }, { animate: false })).resolves.toBeUndefined();
    const zoom = await c.zoom('in', { animate: false });
    expect(zoom).toEqual({ canZoomIn: expect.any(Boolean), canZoomOut: expect.any(Boolean) });
    expect(c.getZoomState()).toEqual(zoom);
    for (const unsubscribe of [c.onRoomPicked(vi.fn()), c.onError(vi.fn())]) {
      expect(unsubscribe).toBeTypeOf('function');
      unsubscribe();
    }
    c.dispose();
    expect(() => c.dispose()).not.toThrow();
  });

  it.runIf(loadsWithoutWebgl)('loads, ends progress at 1 and focuses every target kind', async () => {
    const c = create();
    const onProgress = vi.fn();
    await c.load(demoManifest, { quality: 'low', onProgress });
    expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ fraction: 1 }));
    const building = demoManifest.buildings[0]!;
    for (const target of [
      { kind: 'home' },
      { kind: 'poi', id: demoManifest.pois[0]!.id },
      { kind: 'room', id: demoManifest.rooms[0]!.roomId },
      { kind: 'building', id: building.id },
      { kind: 'floor', id: building.floors[0]!.id },
    ] as const) {
      await expect(c.focus(target, { animate: false })).resolves.toBeUndefined();
    }
    c.dispose();
  });
});
