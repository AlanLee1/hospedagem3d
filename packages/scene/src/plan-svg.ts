/**
 * Reads the geometry of a C5 `plan2d.url` SVG (shapes with `id="room-<number>"`). Only numbers are taken
 * from the file: no foreign markup is ever inserted into the page.
 */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PlanGeometry {
  readonly width: number;
  readonly height: number;
  /** By `plan2dShapeId`. */
  readonly rooms: ReadonlyMap<string, Box>;
  /** Non-clickable areas (corridor, elevator, stairs). */
  readonly extras: readonly Box[];
}

const num = (el: Element, name: string) => Number(el.getAttribute(name) ?? 0);

/** Sum of `translate()` transforms from the element up to the root; other transforms are not supported. */
function offsetOf(el: Element): { x: number; y: number } | null {
  let x = 0;
  let y = 0;
  for (let node: Element | null = el; node; node = node.parentElement) {
    const transform = node.getAttribute('transform')?.trim();
    if (!transform) continue;
    const m = /^translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)$/.exec(transform);
    if (!m) return null;
    x += Number(m[1]);
    y += Number(m[2] ?? 0);
  }
  return { x, y };
}

function boxOf(el: Element): Box | null {
  const rect = el.localName === 'rect' ? el : el.querySelector('rect');
  if (!rect) return null;
  const offset = offsetOf(rect);
  const box = offset && { x: offset.x + num(rect, 'x'), y: offset.y + num(rect, 'y'), w: num(rect, 'width'), h: num(rect, 'height') };
  return box && box.w > 0 && box.h > 0 && Number.isFinite(box.x + box.y + box.w + box.h) ? box : null;
}

/** Null when the text is not an SVG with a usable shape for every room of the floor (use the generated plan). */
export function parsePlanSvg(text: string, shapeIds: readonly string[]): PlanGeometry | null {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || !shapeIds.length) return null;
  const byId = new Map<string, Element>();
  for (const el of root.querySelectorAll('[id]')) byId.set(el.id, el);
  const rooms = new Map<string, Box>();
  for (const id of shapeIds) {
    const el = byId.get(id);
    const box = el && boxOf(el);
    if (!box) return null;
    rooms.set(id, box);
  }
  const viewBox = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const [minX = 0, minY = 0, width = num(root, 'width'), height = num(root, 'height')] = viewBox ?? [];
  if (!(width > 0 && height > 0)) return null;
  const extras: Box[] = [];
  for (const el of root.querySelectorAll('[id], [class]')) {
    if (!/corridor|elevator|lift|stair/i.test(`${el.id} ${el.getAttribute('class') ?? ''}`)) continue;
    const box = boxOf(el);
    if (box) extras.push(box);
  }
  const shift = (b: Box): Box => ({ ...b, x: b.x - minX, y: b.y - minY });
  return { width, height, rooms: new Map([...rooms].map(([k, b]) => [k, shift(b)])), extras: extras.map(shift) };
}

/** Uniform scale so the smallest room is at least one tile: text and touch sizes hold in any SVG unit. */
export function scalePlan(plan: PlanGeometry, minW: number, minH: number): PlanGeometry {
  const boxes = [...plan.rooms.values()];
  const k = Math.max(minW / Math.min(...boxes.map((b) => b.w)), minH / Math.min(...boxes.map((b) => b.h)));
  const s = (b: Box): Box => ({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });
  return { width: plan.width * k, height: plan.height * k, rooms: new Map([...plan.rooms].map(([id, b]) => [id, s(b)])), extras: plan.extras.map(s) };
}
