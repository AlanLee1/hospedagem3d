import { describe, expect, it, vi } from 'vitest';
import { NullSceneController, SCENE_CONTROLLER_CONTRACT_VERSION, SceneLoadError } from '../src';
import { demoManifest } from './fixtures';

describe('NullSceneController', () => {
  it('records the port calls and simulates picks/errors', async () => {
    const c = new NullSceneController(1);
    const onProgress = vi.fn();
    await c.load(demoManifest, { quality: 'low', onProgress });
    expect(onProgress).toHaveBeenCalledWith({ loadedBytes: 1, totalBytes: 1, fraction: 1 });
    c.setRoomStates({ a: 'selected' });
    await c.focus({ kind: 'home' }, { animate: false });
    expect(await c.zoom('in')).toEqual({ canZoomIn: false, canZoomOut: true });
    expect(await c.zoom('out')).toEqual({ canZoomIn: true, canZoomOut: true });
    c.setReducedMotion(true);
    const picked = vi.fn();
    const unsubscribe = c.onRoomPicked(picked);
    c.pick('r1');
    unsubscribe();
    c.pick('r2');
    expect(picked).toHaveBeenCalledTimes(1);
    const err = vi.fn();
    c.onError(err);
    c.fail(new SceneLoadError('context-lost'));
    expect(err.mock.calls[0]![0].code).toBe('context-lost');
    c.dispose();
    c.dispose();
    expect(c.calls.map((x) => x.method)).toEqual(['load', 'setRoomStates', 'focus', 'zoom', 'zoom', 'setReducedMotion', 'dispose']);
    expect(SCENE_CONTROLLER_CONTRACT_VERSION).toBe('0.2.0');
  });
});
