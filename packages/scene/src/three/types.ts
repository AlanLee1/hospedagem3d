import type { RoomState } from '../port';
import type { FrameSampler } from '../perf';

/** Colours per state come from C1 (`color.3d.*`) via the UI; the adapter never hard-codes the palette. */
export type StateColors = Record<RoomState, { fill: string; ring: string }>;

export interface ThreeSceneControllerOptions {
  /** Base URL that relative manifest asset URLs resolve against (C5: uri-reference). */
  readonly assetBaseUrl: string;
  readonly stateColors: StateColors;
  /** C1 color.surface.scene. */
  readonly background: string;
  /** ?perf=1 frame sampler (window.__r3dPerf). */
  readonly frameSampler?: FrameSampler | null;
  /** motion.camera duration (ms) for animated focus. */
  readonly cameraDurationMs?: number;
  readonly fetch?: typeof fetch;
}
