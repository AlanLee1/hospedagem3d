/**
 * DOM labels over the 3D canvas (C2 SceneViewport / RoomMarker `label`). Optional capability of an adapter,
 * outside the frozen C6 port: the UI creates the elements (text, keyboard, i18n) and the adapter only places
 * them, so labels never re-render per frame.
 */
export interface SceneLabel {
  readonly kind: 'room' | 'poi';
  /** roomId or POI id of the manifest. */
  readonly id: string;
  readonly element: HTMLElement;
  /** Higher wins when two labels collide. */
  readonly priority: number;
}

export interface SceneLabelHost {
  /** Replaces the whole set; an empty list removes it. No label is ever placed under an obstacle (overlays). */
  setLabels(labels: readonly SceneLabel[], obstacles?: readonly Element[]): void;
}

export const supportsLabels = (controller: object): controller is SceneLabelHost =>
  typeof (controller as Partial<SceneLabelHost>).setLabels === 'function';

export interface LabelRect {
  /** Anchor point: horizontal centre and bottom edge. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly priority: number;
}

/** Area covered by an overlay (camera controls, legend), relative to the viewport. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const OBSTACLE_GAP = 4;

/**
 * Keeps a label out from under the overlays: it may slide sideways while its anchor stays below it,
 * otherwise it is dropped (null).
 */
export function avoidObstacles(rect: LabelRect, obstacles: readonly Box[], viewportWidth: number): LabelRect | null {
  const half = rect.width / 2;
  const hits = (x: number) =>
    obstacles.some(
      (o) => x - half < o.right + OBSTACLE_GAP && o.left - OBSTACLE_GAP < x + half && rect.y - rect.height < o.bottom + OBSTACLE_GAP && o.top - OBSTACLE_GAP < rect.y,
    );
  if (!hits(rect.x)) return rect;
  const x = obstacles
    .flatMap((o) => [o.left - OBSTACLE_GAP - half, o.right + OBSTACLE_GAP + half])
    .filter((c) => Math.abs(c - rect.x) <= half && c - half >= 0 && c + half <= viewportWidth && !hits(c))
    .sort((a, b) => Math.abs(a - rect.x) - Math.abs(b - rect.x))[0];
  return x === undefined ? null : { ...rect, x };
}

/** Greedy decluttering: by priority, a label is shown only if it overlaps none already shown. */
export function declutter(rects: readonly LabelRect[]): boolean[] {
  const shown: LabelRect[] = [];
  const result = rects.map(() => false);
  const order = rects.map((_, i) => i).sort((a, b) => rects[b]!.priority - rects[a]!.priority || a - b);
  for (const i of order) {
    const r = rects[i]!;
    if (shown.some((s) => Math.abs(s.x - r.x) < (s.width + r.width) / 2 && r.y - r.height < s.y && s.y - s.height < r.y)) continue;
    shown.push(r);
    result[i] = true;
  }
  return result;
}
