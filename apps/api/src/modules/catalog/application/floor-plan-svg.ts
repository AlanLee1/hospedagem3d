import type { Resort } from '../domain/resort.js';

const ROOM_WIDTH = 40;
const ROOM_DEPTH = 60;
const GAP = 4;
const CORRIDOR = 24;
const MARGIN = 12;

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "A-214" → "214". */
const shortNumber = (number: string) => number.slice(number.indexOf('-') + 1);

/**
 * 2D plan of one floor (C5 convention: one shape per room with id `room-<number>`).
 * Schematic layout, narrow enough for phones: two rows facing a corridor, in number order
 * (first half on top, left to right). Colours follow `currentColor`,
 * so an inlining client can restyle shapes by id or by the `room` class. No scripts.
 */
export function renderFloorPlanSvg(resort: Resort, floorId: string): string {
  const building = resort.buildings.find((b) => b.floors.some((f) => f.id === floorId));
  const level = resort.floorLevel(floorId);
  const rooms = resort.rooms
    .filter((r) => r.floorId === floorId && r.scene !== null)
    .sort((a, b) => Number(shortNumber(a.number)) - Number(shortNumber(b.number)));
  const perRow = Math.max(1, Math.ceil(rooms.length / 2));
  const width = MARGIN * 2 + perRow * (ROOM_WIDTH + GAP) - GAP;
  const height = MARGIN * 2 + ROOM_DEPTH * 2 + CORRIDOR;

  const shapes = rooms.map((room, i) => {
    const x = MARGIN + (i % perRow) * (ROOM_WIDTH + GAP);
    const y = i < perRow ? MARGIN : MARGIN + ROOM_DEPTH + CORRIDOR;
    return [
      `  <rect id="${escapeXml(room.scene!.plan2dShapeId)}" class="room" data-room-number="${escapeXml(room.number)}" x="${x}" y="${y}" width="${ROOM_WIDTH}" height="${ROOM_DEPTH}" rx="3" fill="transparent" stroke="currentColor"/>`,
      `  <text x="${x + ROOM_WIDTH / 2}" y="${y + ROOM_DEPTH / 2 + 4}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="currentColor" pointer-events="none">${escapeXml(shortNumber(room.number))}</text>`,
    ].join('\n');
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" data-floor-id="${escapeXml(floorId)}" data-floor-level="${level}">`,
    `  <title>${escapeXml(`${building?.label ?? ''} · ${floorId}`)}</title>`,
    ...shapes,
    '</svg>',
    '',
  ].join('\n');
}
