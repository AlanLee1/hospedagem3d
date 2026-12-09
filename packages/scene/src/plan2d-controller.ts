import type { SceneManifest, SceneManifestBuilding, SceneManifestFloor, SceneManifestRoom } from '@resort3d/api-client';
import { Listeners } from './emitter';
import { markOnce, PERF_MARKS } from './perf';
import { SceneLoadError, type FocusTarget, type LoadOptions, type RoomId, type RoomState, type SceneController, type Unsubscribe, type ZoomState } from './port';

/** What a tile shows; texts come already translated/formatted from the UI (i18n, BRL). */
export interface Plan2DRoomView {
  /** Room number. */
  readonly label: string;
  /** Price line, "Esgotado", or undefined (no dates / dimmed). */
  readonly detail?: string;
  /**
   * Full spoken description (room.a11y.*). The controller prefixes it with the visible text (label, detail,
   * position digit) so the accessible name starts with what is on screen (WCAG 2.5.3 Label in Name).
   */
  readonly ariaLabel: string;
  /** Non-chromatic cue: ✓ selected, 1–3 compared, × unavailable. */
  readonly glyph?: string;
}

export interface Plan2DOptions {
  describeRoom(room: SceneManifestRoom, state: RoomState): Plan2DRoomView;
  groupLabel(building: SceneManifestBuilding, floor: SceneManifestFloor): string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const TILE_W = 72;
const TILE_H = 64;
const GAP = 8;
const CORRIDOR_H = 28;
const MIN_TILE_PX = 44; // size.marker-min (C1)
const ZOOM_LEVELS = [1, 1.5, 2]; // C2 FloorPlan2D: never below 1×

const STATE_STYLE: Record<RoomState, { fill: string; stroke: string; text: string; dash?: string; width: number }> = {
  available: { fill: 'var(--color-3d-available-fill)', stroke: 'var(--color-3d-available-ring)', text: 'var(--color-3d-available-text)', width: 2 },
  selected: { fill: 'var(--color-3d-selected-fill)', stroke: 'var(--color-3d-selected-fill)', text: 'var(--color-3d-selected-text)', width: 4 },
  compared: { fill: 'var(--color-3d-compared-fill)', stroke: 'var(--color-3d-compared-ring)', text: 'var(--color-3d-compared-text)', width: 2 },
  dimmed: { fill: 'var(--color-3d-dimmed-fill)', stroke: 'var(--color-3d-dimmed-ring)', text: 'var(--color-3d-dimmed-text)', width: 1 },
  unavailable: { fill: 'var(--color-3d-unavailable-fill)', stroke: 'var(--color-3d-unavailable-ring)', text: 'var(--color-3d-unavailable-text)', dash: '4 3', width: 2 },
};

/**
 * Symbol glyphs are drawn as paths, not text, so they never count as visible text for WCAG 2.5.3
 * (axe label-content-name-mismatch); letters/digits (comparison position) stay text and enter the name.
 */
const GLYPH_PATHS: Record<string, string> = {
  '×': 'M-4 -4 L4 4 M4 -4 L-4 4',
  '✓': 'M-5 0 L-1.5 4 L5 -4',
  '–': 'M-4 0 L4 0',
};
const isTextGlyph = (glyph: string | undefined): glyph is string => !!glyph && !(glyph in GLYPH_PATHS);

/** Visible text first (WCAG 2.5.3), then the description; symbol glyphs (✓ × –) are shapes and stay out. */
export function accessibleName(view: Plan2DRoomView): string {
  const visible = [view.label, view.detail, isTextGlyph(view.glyph) ? view.glyph : undefined].filter(Boolean);
  return [...visible, view.ariaLabel].join(', ');
}

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

interface Tile {
  room: SceneManifestRoom;
  g: SVGGElement;
  rect: SVGRectElement;
  inner: SVGRectElement;
  number: SVGTextElement;
  strike: SVGLineElement;
  detail: SVGTextElement;
  glyph: SVGTextElement;
  glyphShape: SVGPathElement;
  row: number;
  col: number;
}

/**
 * Plan2DSceneController: the 2D floor plan behind the same SceneController port.
 * Floor shapes are generated from the manifest (rooms of the floor in two rows around a corridor),
 * because the plan2d SVG assets do not exist yet; ids follow C5 (`room-<number>`), test ids follow QA (`room-<number>`).
 */
export class Plan2DSceneController implements SceneController {
  private manifest: SceneManifest | null = null;
  private states: Readonly<Record<RoomId, RoomState>> = {};
  private floorId: string | null = null;
  private tiles = new Map<RoomId, Tile>();
  private svg: SVGSVGElement | null = null;
  private zoomIndex = 0;
  private activeRoomId: RoomId | null = null;
  private readonly picked = new Listeners<RoomId>();
  private readonly errors = new Listeners<SceneLoadError>();
  private disposed = false;

  constructor(private readonly container: HTMLElement, private options: Plan2DOptions) {}

  async load(manifest: SceneManifest, opts: LoadOptions): Promise<void> {
    if (opts.signal?.aborted) throw new SceneLoadError('aborted');
    this.manifest = manifest;
    const first = manifest.buildings[0]?.floors.slice().sort((a, b) => a.level - b.level)[0];
    this.showFloor(this.floorId && this.floorExists(this.floorId) ? this.floorId : first?.id ?? null);
    opts.onProgress?.({ loadedBytes: 1, totalBytes: 1, fraction: 1 });
  }

  /** Texts depend on language and prices; the UI swaps the describer and states re-render. */
  setOptions(options: Plan2DOptions): void {
    this.options = options;
    this.showFloor(this.floorId);
  }

  get currentFloorId(): string | null {
    return this.floorId;
  }

  setRoomStates(states: Readonly<Record<RoomId, RoomState>>): void {
    this.states = states;
    for (const tile of this.tiles.values()) this.paint(tile);
    this.updateRoving();
  }

  async focus(target: FocusTarget): Promise<void> {
    const m = this.manifest;
    if (!m) return;
    if (target.kind === 'floor') this.showFloor(target.id);
    else if (target.kind === 'building') {
      const b = m.buildings.find((x) => x.id === target.id);
      const current = b?.floors.find((f) => f.id === this.floorId);
      const lowest = b?.floors.slice().sort((x, y) => x.level - y.level)[0];
      if (!current && lowest) this.showFloor(lowest.id);
    } else if (target.kind === 'room') {
      const room = m.rooms.find((r) => r.roomId === target.id);
      if (!room) return;
      if (room.floorId !== this.floorId) this.showFloor(room.floorId);
      this.activeRoomId = room.roomId;
      this.updateRoving();
      this.tiles.get(room.roomId)?.g.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    }
    // home and poi keep the current floor: the plan has no camera.
  }

  async zoom(direction: 'in' | 'out'): Promise<ZoomState> {
    this.zoomIndex = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, this.zoomIndex + (direction === 'in' ? 1 : -1)));
    this.applySize();
    return this.getZoomState();
  }

  getZoomState(): ZoomState {
    return { canZoomIn: this.zoomIndex < ZOOM_LEVELS.length - 1, canZoomOut: this.zoomIndex > 0 };
  }

  onRoomPicked(handler: (roomId: RoomId) => void): Unsubscribe {
    return this.picked.add(handler);
  }

  onError(handler: (error: SceneLoadError) => void): Unsubscribe {
    return this.errors.add(handler);
  }

  setReducedMotion(): void {
    // The plan has no animation of its own; CSS honours prefers-reduced-motion.
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.svg?.remove();
    this.svg = null;
    this.tiles.clear();
    this.picked.clear();
    this.errors.clear();
  }

  private floorExists(id: string): boolean {
    return !!this.manifest?.buildings.some((b) => b.floors.some((f) => f.id === id));
  }

  private showFloor(floorId: string | null): void {
    const m = this.manifest;
    if (!m || this.disposed) return;
    const building = m.buildings.find((b) => b.floors.some((f) => f.id === floorId));
    const floor = building?.floors.find((f) => f.id === floorId);
    const hadFocus = !!this.svg && this.svg.contains(document.activeElement);
    this.svg?.remove();
    this.tiles.clear();
    this.floorId = floor ? floor.id : null;
    if (!building || !floor) return;

    const rooms = m.rooms.filter((r) => r.floorId === floor.id).sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }));
    const cols = Math.max(1, Math.ceil(rooms.length / 2));
    const width = cols * (TILE_W + GAP) + GAP;
    const height = TILE_H * 2 + CORRIDOR_H + GAP * 4;
    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, 'data-testid': 'floor-plan', 'data-floor': floor.id });
    svg.style.display = 'block';
    svg.style.height = 'auto';
    const group = el('g', { role: 'group', 'aria-label': this.options.groupLabel(building, floor) });
    const corridor = el('rect', { x: GAP, y: GAP * 2 + TILE_H, width: width - GAP * 2, height: CORRIDOR_H, rx: 4, 'aria-hidden': 'true' });
    corridor.style.fill = 'var(--color-surface-sunken)';
    group.append(corridor);

    rooms.forEach((room, i) => {
      const row = i < cols ? 0 : 1;
      const col = row === 0 ? i : i - cols;
      const x = GAP + col * (TILE_W + GAP);
      const y = row === 0 ? GAP : GAP * 3 + TILE_H + CORRIDOR_H;
      const g = el('g', { id: room.plan2dShapeId, 'data-testid': `room-${room.number}`, 'data-room-id': room.roomId, role: 'button', tabindex: -1, transform: `translate(${x} ${y})` });
      g.style.cursor = 'pointer';
      const rect = el('rect', { width: TILE_W, height: TILE_H, rx: 8 });
      const inner = el('rect', { x: 4, y: 4, width: TILE_W - 8, height: TILE_H - 8, rx: 5, fill: 'none', 'aria-hidden': 'true' });
      const number = el('text', { x: TILE_W / 2, y: 26, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, 'aria-hidden': 'true' });
      const strike = el('line', { x1: 14, x2: TILE_W - 14, y1: 21, y2: 21, 'stroke-width': 1.5, 'aria-hidden': 'true' });
      const detail = el('text', { x: TILE_W / 2, y: 46, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, 'aria-hidden': 'true' });
      const glyph = el('text', { x: TILE_W - 8, y: 16, 'text-anchor': 'end', 'font-size': 13, 'font-weight': 800, 'aria-hidden': 'true' });
      const glyphShape = el('path', { transform: `translate(${TILE_W - 12} 12)`, fill: 'none', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
      // Whitespace text nodes (not rendered in SVG) keep the visible words apart for text extraction:
      // "A-101 Esgotado", not "A-101Esgotado" (WCAG 2.5.3 / axe label-content-name-mismatch).
      const gap = () => document.createTextNode(' ');
      g.append(rect, inner, number, gap(), strike, detail, gap(), glyph, glyphShape);
      g.addEventListener('click', () => this.pick(room.roomId));
      g.addEventListener('keydown', (e) => this.onKey(e, room.roomId));
      group.append(g);
      const tile: Tile = { room, g, rect, inner, number, strike, detail, glyph, glyphShape, row, col };
      this.tiles.set(room.roomId, tile);
      this.paint(tile);
    });
    svg.append(group);
    this.container.append(svg);
    this.svg = svg;
    this.applySize();
    this.updateRoving();
    if (hadFocus) this.focusTile(this.activeRoomId);
    markOnce(PERF_MARKS.plan2dInteractive);
  }

  private applySize(): void {
    if (!this.svg) return;
    const vbWidth = Number(this.svg.getAttribute('viewBox')?.split(' ')[2] ?? 0);
    const zoom = ZOOM_LEVELS[this.zoomIndex] ?? 1;
    this.svg.style.width = `${zoom * 100}%`;
    this.svg.style.minWidth = `${Math.ceil(((vbWidth * MIN_TILE_PX) / TILE_W) * zoom)}px`;
  }

  private paint(tile: Tile): void {
    const state = this.states[tile.room.roomId] ?? 'available';
    const view = this.options.describeRoom(tile.room, state);
    const s = STATE_STYLE[state];
    tile.g.setAttribute('aria-label', accessibleName(view));
    tile.g.setAttribute('data-state', state);
    if (state === 'selected') tile.g.setAttribute('aria-pressed', 'true');
    else tile.g.removeAttribute('aria-pressed');
    Object.assign(tile.rect.style, { fill: s.fill, stroke: s.stroke, strokeWidth: String(s.width), strokeDasharray: s.dash ?? '' });
    tile.inner.style.stroke = state === 'selected' ? 'var(--color-3d-selected-ring)' : 'none';
    tile.inner.style.strokeWidth = '1.5';
    for (const t of [tile.number, tile.detail, tile.glyph]) t.style.fill = s.text;
    tile.strike.style.stroke = state === 'unavailable' ? s.text : 'none';
    tile.number.textContent = view.label;
    tile.detail.textContent = view.detail ?? '';
    tile.glyph.textContent = isTextGlyph(view.glyph) ? view.glyph : '';
    const path = view.glyph ? GLYPH_PATHS[view.glyph] : undefined;
    if (path) tile.glyphShape.setAttribute('d', path);
    else tile.glyphShape.removeAttribute('d');
    tile.glyphShape.style.stroke = s.text;
  }

  private pick(roomId: RoomId): void {
    this.activeRoomId = roomId;
    this.updateRoving();
    this.picked.emit(roomId);
  }

  /** Roving tabindex: one tab stop per plan (selected, else last active, else first room). */
  private updateRoving(): void {
    const selected = [...this.tiles.values()].find((t) => this.states[t.room.roomId] === 'selected');
    const active = (this.activeRoomId && this.tiles.get(this.activeRoomId)) || selected || this.tiles.values().next().value;
    for (const t of this.tiles.values()) t.g.setAttribute('tabindex', t === active ? '0' : '-1');
  }

  private focusTile(roomId: RoomId | null): void {
    const tile = roomId ? this.tiles.get(roomId) : undefined;
    if (!tile) return;
    this.activeRoomId = roomId;
    this.updateRoving();
    tile.g.focus();
  }

  private onKey(e: KeyboardEvent, roomId: RoomId): void {
    const tile = this.tiles.get(roomId);
    if (!tile) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.pick(roomId);
      return;
    }
    const delta: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault();
    const row = Math.max(0, Math.min(1, tile.row + d[0]));
    const col = tile.col + d[1];
    const next = [...this.tiles.values()].find((t) => t.row === row && t.col === col);
    if (next) this.focusTile(next.room.roomId);
  }
}
