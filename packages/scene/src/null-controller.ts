import type { SceneManifest } from '@resort3d/api-client';
import { Listeners } from './emitter';
import { SceneLoadError, type FocusTarget, type LoadOptions, type RoomId, type RoomState, type SceneController, type Unsubscribe, type ZoomState } from './port';

export type NullCall =
  | { method: 'load'; quality: string }
  | { method: 'setRoomStates'; states: Readonly<Record<RoomId, RoomState>> }
  | { method: 'focus'; target: FocusTarget; animate: boolean }
  | { method: 'zoom'; direction: 'in' | 'out' }
  | { method: 'setReducedMotion'; enabled: boolean }
  | { method: 'dispose' };

/** Test double: records every call; `pick()` simulates a user picking a room. No DOM, no WebGL. */
export class NullSceneController implements SceneController {
  readonly calls: NullCall[] = [];
  manifest: SceneManifest | null = null;
  states: Readonly<Record<RoomId, RoomState>> = {};
  reducedMotion = false;
  disposed = false;
  private zoomLevel = 0;
  private readonly picked = new Listeners<RoomId>();
  private readonly errors = new Listeners<SceneLoadError>();

  constructor(private readonly zoomSteps = 2) {}

  async load(manifest: SceneManifest, opts: LoadOptions): Promise<void> {
    this.calls.push({ method: 'load', quality: opts.quality });
    if (opts.signal?.aborted) throw new SceneLoadError('aborted');
    opts.onProgress?.({ loadedBytes: 1, totalBytes: 1, fraction: 1 });
    this.manifest = manifest;
  }
  setRoomStates(states: Readonly<Record<RoomId, RoomState>>): void {
    this.calls.push({ method: 'setRoomStates', states });
    this.states = states;
  }
  async focus(target: FocusTarget, opts?: { animate: boolean }): Promise<void> {
    this.calls.push({ method: 'focus', target, animate: opts?.animate ?? true });
  }
  async zoom(direction: 'in' | 'out'): Promise<ZoomState> {
    this.calls.push({ method: 'zoom', direction });
    this.zoomLevel = Math.max(-this.zoomSteps, Math.min(this.zoomSteps, this.zoomLevel + (direction === 'in' ? 1 : -1)));
    return this.getZoomState();
  }
  getZoomState(): ZoomState {
    return { canZoomIn: this.zoomLevel < this.zoomSteps, canZoomOut: this.zoomLevel > -this.zoomSteps };
  }
  onRoomPicked(handler: (roomId: RoomId) => void): Unsubscribe {
    return this.picked.add(handler);
  }
  onError(handler: (error: SceneLoadError) => void): Unsubscribe {
    return this.errors.add(handler);
  }
  setReducedMotion(enabled: boolean): void {
    this.calls.push({ method: 'setReducedMotion', enabled });
    this.reducedMotion = enabled;
  }
  dispose(): void {
    if (!this.disposed) this.calls.push({ method: 'dispose' });
    this.disposed = true;
    this.picked.clear();
    this.errors.clear();
  }
  /** Test helpers. */
  pick(roomId: RoomId): void {
    this.picked.emit(roomId);
  }
  fail(error: SceneLoadError): void {
    this.errors.emit(error);
  }
}
