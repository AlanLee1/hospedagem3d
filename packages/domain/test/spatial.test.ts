import { describe, expect, it } from 'vitest';
import {
  buildCategoryList, canUse3d, floorDisplayNumber, nearestBuilding, chooseQuality, computeRoomStates, defaultViewMode, floorById, floorSummaries, isGroundFloor,
  nextAvailableRoom, nightlyPriceOfRoom, roomById, roomByNumber, roomsInOrder, roomsOnFloor, totalPriceOfRoom,
} from '../src';
import { availability, CAT_A, CAT_B, category, manifest, roomIds } from './fixtures';

const states = computeRoomStates({ roomIds, availability });

describe('spatial helpers', () => {
  it('orders rooms by building → floor level → number', () => {
    expect(roomsInOrder(manifest).map((r) => r.number)).toEqual(['A-102', 'A-110', 'A-201', 'B-101']);
    expect(roomsOnFloor(manifest, 'a-f1').map((r) => r.number)).toEqual(['A-102', 'A-110']);
  });

  it('finds floors and rooms', () => {
    expect(floorById(manifest, 'b-f1')).toMatchObject({ buildingId: 'b', level: 1 });
    expect(floorById(manifest, 'zz')).toBeNull();
    expect(roomByNumber(manifest, 'A-201')?.roomId).toBe('id-A-201');
    expect(roomByNumber(manifest, 'Z-1')).toBeNull();
    expect(roomById(manifest, 'id-B-101')?.number).toBe('B-101');
    expect(roomById(manifest, 'nope')).toBeNull();
    expect(isGroundFloor(1)).toBe(true);
    expect(isGroundFloor(0)).toBe(false);
  });

  it('nearest building to a POI and floor display numbers (C5 level 1 = ground)', () => {
    expect(nearestBuilding(manifest, 'spa')).toEqual({ buildingId: 'b', minutes: 1 });
    expect(nearestBuilding(manifest, 'nope')).toBeNull();
    expect(floorDisplayNumber(1)).toBe(0);
    expect(floorDisplayNumber(3)).toBe(2);
  });

  it('next available room skips dimmed/unavailable and wraps', () => {
    expect(nextAvailableRoom(manifest, states)?.number).toBe('A-102');
    expect(nextAvailableRoom(manifest, states, 'id-A-102')?.number).toBe('A-201');
    expect(nextAvailableRoom(manifest, states, 'id-A-201')?.number).toBe('A-102');
    expect(nextAvailableRoom(manifest, computeRoomStates({ roomIds, availability: { rooms: [] } }))).toBeNull();
  });

  it('floor summaries flag floors without available rooms, sorted by level', () => {
    expect(floorSummaries(manifest, 'a', states).map((f) => [f.id, f.hasAvailable])).toEqual([['a-f1', true], ['a-f2', true]]);
    expect(floorSummaries(manifest, 'b', states)[0]!.hasAvailable).toBe(false);
    expect(floorSummaries(manifest, 'zz', states)).toEqual([]);
  });
});

describe('category list', () => {
  const cats = [category(CAT_A, 'Luxo'), category(CAT_B, 'Standard')];

  it('sorts by lowest price, sold out last, counting the same states as the plan', () => {
    const list = buildCategoryList(cats, manifest, states, availability);
    expect(list.map((e) => [e.category.name, e.freeRooms, e.soldOut])).toEqual([['Standard', 1, false], ['Luxo', 1, false]]);
    expect(list[0]!.firstFreeRoomId).toBe('id-A-201');
    const soldOutB = { ...availability, categories: availability.categories.map((c) => (c.categoryId === CAT_B ? { ...c, available: false, fromNightly: null, fromTotal: null } : c)) };
    const list2 = buildCategoryList(cats, manifest, states, soldOutB);
    expect(list2.map((e) => e.category.name)).toEqual(['Luxo', 'Standard']);
    expect(list2[1]!.soldOut).toBe(true);
  });

  it('without dates nothing is sold out and there is no price', () => {
    const list = buildCategoryList(cats, manifest, computeRoomStates({ roomIds }), null);
    expect(list.every((e) => !e.soldOut && e.fromNightly === null)).toBe(true);
  });

  it('room prices come from the category offer (no client-side math)', () => {
    expect(nightlyPriceOfRoom(CAT_A, availability)?.amount).toBe(90000);
    expect(totalPriceOfRoom(CAT_A, availability)?.amount).toBe(360000);
    expect(nightlyPriceOfRoom(CAT_A, null)).toBeNull();
    expect(totalPriceOfRoom('x', availability)).toBeNull();
  });
});

describe('device policy', () => {
  it('chooses quality by breakpoint, network and memory', () => {
    expect(chooseQuality({ viewportWidth: 390, slowNetwork: false })).toBe('low');
    expect(chooseQuality({ viewportWidth: 800, slowNetwork: false })).toBe('medium');
    expect(chooseQuality({ viewportWidth: 1440, slowNetwork: false })).toBe('high');
    expect(chooseQuality({ viewportWidth: 1440, slowNetwork: true })).toBe('low');
    expect(chooseQuality({ viewportWidth: 1440, slowNetwork: false, deviceMemoryGb: 2 })).toBe('low');
  });

  it('3D needs WebGL2, no saveData and ≥ 2 GB', () => {
    expect(canUse3d({ webgl2: true, saveData: false })).toBe(true);
    expect(canUse3d({ webgl2: false, saveData: false })).toBe(false);
    expect(canUse3d({ webgl2: true, saveData: true })).toBe(false);
    expect(canUse3d({ webgl2: true, saveData: false, deviceMemoryGb: 1 })).toBe(false);
  });

  it('default view: 3D only on desktop with 3D possible and fast network', () => {
    expect(defaultViewMode(1440, true, false)).toBe('3d');
    expect(defaultViewMode(390, true, false)).toBe('plan');
    expect(defaultViewMode(1440, false, false)).toBe('plan');
    expect(defaultViewMode(1440, true, true)).toBe('plan');
  });
});
