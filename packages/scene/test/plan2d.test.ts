import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessibleName, Plan2DSceneController, PERF_MARKS, type Plan2DOptions } from '../src';
import { demoManifest } from './fixtures';

const options: Plan2DOptions = {
  describeRoom: (room, state) => ({
    label: room.number,
    detail: state === 'unavailable' ? 'Esgotado' : state === 'available' ? 'R$ 900' : undefined,
    ariaLabel: `Quarto ${room.number}, ${state}`,
    glyph: state === 'selected' ? '✓' : undefined,
  }),
  groupLabel: (b, f) => `Planta do ${b.label}, nível ${f.level}`,
};

const tile = (n: string) => document.querySelector<SVGGElement>(`[data-testid="room-${n}"]`)!;

describe('Plan2DSceneController', () => {
  let host: HTMLElement;
  let c: Plan2DSceneController;
  beforeEach(async () => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.append(host);
    c = new Plan2DSceneController(host, options);
    await c.load(demoManifest, { quality: 'low' });
  });

  it('draws the lowest floor of the first building with C5 ids, QA test ids and an accessible group', () => {
    expect(c.currentFloorId).toBe('a-f1');
    expect(host.querySelectorAll('[role="button"]')).toHaveLength(10);
    expect(tile('A-101').id).toBe('room-A-101');
    expect(host.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Planta do Bloco A, nível 1');
    expect(performance.getEntriesByName(PERF_MARKS.plan2dInteractive, 'mark')).toHaveLength(1);
  });

  it('paints states with text cues and aria-pressed, keeping one tab stop', () => {
    const ids = Object.fromEntries(demoManifest.rooms.map((r) => [r.number, r.roomId]));
    c.setRoomStates({ [ids['A-101']!]: 'unavailable', [ids['A-102']!]: 'selected', [ids['A-103']!]: 'dimmed' });
    expect(tile('A-101').getAttribute('data-state')).toBe('unavailable');
    expect(tile('A-101').textContent).toContain('Esgotado');
    expect(tile('A-101').querySelector('rect')!.style.strokeDasharray).toBe('4 3');
    expect(tile('A-102').getAttribute('aria-pressed')).toBe('true');
    expect(tile('A-102').textContent).not.toContain('✓'); // drawn as a path (WCAG 2.5.3)
    expect(tile('A-102').querySelector('path')!.getAttribute('d')).toBeTruthy();
    expect(tile('A-103').textContent).not.toContain('R$');
    // WCAG 2.5.3: the name starts with the visible text (number, price/status); ✓ stays out.
    expect(tile('A-104').getAttribute('aria-label')).toBe('A-104, R$ 900, Quarto A-104, available');
    expect(tile('A-101').getAttribute('aria-label')).toBe('A-101, Esgotado, Quarto A-101, unavailable');
    expect(tile('A-102').getAttribute('aria-label')).toBe('A-102, Quarto A-102, selected');
    expect(host.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(tile('A-102').getAttribute('tabindex')).toBe('0');
  });

  it('click, Enter and Space pick; arrows move focus between neighbours', () => {
    const picked = vi.fn();
    c.onRoomPicked(picked);
    tile('A-103').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    tile('A-103').focus();
    tile('A-103').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(tile('A-104'));
    tile('A-104').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(tile('A-109'));
    tile('A-109').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    tile('A-109').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    tile('A-109').dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    const id = (n: string) => demoManifest.rooms.find((r) => r.number === n)!.roomId;
    expect(picked.mock.calls.map((x) => x[0])).toEqual([id('A-103'), id('A-109'), id('A-109')]);
  });

  it('focus switches floors/buildings; home and poi keep the floor', async () => {
    await c.focus({ kind: 'floor', id: 'b-f3' });
    expect(c.currentFloorId).toBe('b-f3');
    await c.focus({ kind: 'building', id: 'b' });
    expect(c.currentFloorId).toBe('b-f3');
    await c.focus({ kind: 'building', id: 'c' });
    expect(c.currentFloorId).toBe('c-f1');
    const room = demoManifest.rooms.find((r) => r.number === 'A-405')!;
    await c.focus({ kind: 'room', id: room.roomId });
    expect(c.currentFloorId).toBe('a-f4');
    expect(tile('A-405').getAttribute('tabindex')).toBe('0');
    await c.focus({ kind: 'home' });
    await c.focus({ kind: 'poi', id: 'spa' });
    await c.focus({ kind: 'room', id: 'nope' });
    expect(c.currentFloorId).toBe('a-f4');
  });

  it('zoom never goes below 1× and keeps the 44 px minimum tile', async () => {
    const svg = host.querySelector('svg')!;
    expect(c.getZoomState()).toEqual({ canZoomIn: true, canZoomOut: false });
    expect(svg.style.width).toBe('100%');
    expect(parseInt(svg.style.minWidth, 10)).toBeGreaterThanOrEqual(5 * 44);
    await c.zoom('in');
    expect(await c.zoom('in')).toEqual({ canZoomIn: false, canZoomOut: true });
    expect(svg.style.width).toBe('200%');
    await c.zoom('out');
    await c.zoom('out');
    expect(await c.zoom('out')).toEqual({ canZoomIn: true, canZoomOut: false });
  });

  it('setOptions re-renders texts (language change); dispose removes the DOM', () => {
    c.setOptions({ ...options, describeRoom: (room) => ({ label: room.number, ariaLabel: `Room ${room.number}` }) });
    expect(tile('A-101').getAttribute('aria-label')).toBe('A-101, Room A-101');
    c.setReducedMotion();
    c.onError(() => undefined);
    c.dispose();
    c.dispose();
    expect(host.querySelector('svg')).toBeNull();
  });
});

describe('accessibleName', () => {
  it('keeps a comparison position digit (visible) and drops decorative glyphs', () => {
    expect(accessibleName({ label: 'A-403', detail: 'R$ 2.518', glyph: '2', ariaLabel: 'Quarto A-403, na comparação, posição 2' })).toBe('A-403, R$ 2.518, 2, Quarto A-403, na comparação, posição 2');
    expect(accessibleName({ label: 'A-403', glyph: '–', ariaLabel: 'Quarto A-403, fora dos filtros' })).toBe('A-403, Quarto A-403, fora dos filtros');
  });
});
