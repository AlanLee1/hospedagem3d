// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { declutter, parsePlanSvg, Plan2DSceneController } from '../src';
import { demoManifest } from './fixtures';

const ids = demoManifest.rooms.filter((r) => r.floorId === 'a-f1').map((r) => r.plan2dShapeId);
/** One row of rooms in metres, inside a translated group, with a corridor below. */
const svgText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 12"><g transform="translate(1 1)">${ids
  .map((id, i) => `<rect id="${id}" x="${i * 4}" y="0" width="4" height="6"/>`)
  .join('')}<rect class="corridor" x="0" y="7" width="40" height="2"/></g></svg>`;

describe('plan2d.url SVG', () => {
  it('reads rooms and non-clickable areas, applying translate()', () => {
    const plan = parsePlanSvg(svgText, ids)!;
    expect(plan.rooms.get(ids[1]!)).toEqual({ x: 5, y: 1, w: 4, h: 6 });
    expect(plan.extras).toEqual([{ x: 1, y: 8, w: 40, h: 2 }]);
  });

  it('is rejected when it is not an SVG or misses a room (generated plan stays)', () => {
    expect(parsePlanSvg('<!doctype html><title>app</title>', ids)).toBeNull();
    expect(parsePlanSvg(svgText, [...ids, 'room-Z-999'])).toBeNull();
  });

  it('moves the tiles in place, scaled to the tile size, keeping the elements', async () => {
    const host = document.createElement('div');
    const loadPlan = vi.fn(async () => svgText);
    const c = new Plan2DSceneController(host, {
      describeRoom: (room) => ({ label: room.number, ariaLabel: room.number }),
      groupLabel: () => 'floor',
      loadPlan,
    });
    await c.load(demoManifest, { quality: 'low' });
    const first = host.querySelector('[data-testid="room-A-101"]')!;
    await vi.waitFor(() => expect(host.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 756 216'));
    expect(host.querySelector('[data-testid="room-A-101"]')).toBe(first);
    expect(first.getAttribute('transform')).toBe('translate(18 18)');
    expect(loadPlan).toHaveBeenCalledWith(demoManifest.buildings[0]!.floors[0]!.plan2d.url);
    c.dispose();
  });
});

describe('declutter', () => {
  it('keeps the higher priority label of an overlapping pair', () => {
    const box = { width: 90, height: 44, y: 100 };
    expect(declutter([{ ...box, x: 100, priority: 1 }, { ...box, x: 150, priority: 3 }, { ...box, x: 300, priority: 1 }])).toEqual([false, true, true]);
  });
});
