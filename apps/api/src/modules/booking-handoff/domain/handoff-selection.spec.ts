import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../../shared/kernel/index.js';
import { HandoffSelection, type SelectableInventory } from './handoff-selection.js';

const CAT = '445f08b4-2448-5087-8713-7188a9dc1bbc';
const OTHER = '6b007804-5a21-5007-96e7-61c52bf8e527';
const ROOM = '603e98d1-6472-54ab-bf19-793bf62ea409';
const inventory: SelectableInventory = {
  categories: [{ id: CAT, boardTypes: ['breakfast', 'all-inclusive'] }],
  rooms: [{ roomId: ROOM, categoryId: CAT }],
};
const search = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [4] } };
const codes = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues.map((i) => i.code);
    throw e;
  }
  return [];
};

describe('HandoffSelection', () => {
  it('accepts a category + board, with or without the exact room', () => {
    const s = HandoffSelection.create({ selection: { categoryId: CAT, boardType: 'breakfast' }, search }, inventory);
    expect(s.roomId).toBeUndefined();
    expect(s.stay.nights).toBe(4);
    expect(s.occupancy.children).toBe(1);
    expect(HandoffSelection.create({ selection: { categoryId: CAT, boardType: 'all-inclusive', roomId: ROOM }, search }, inventory).roomId).toBe(ROOM);
  });

  it('rejects ids the resort does not know (another tenant looks exactly like this)', () => {
    expect(codes(() => HandoffSelection.create({ selection: { categoryId: OTHER, boardType: 'breakfast' }, search }, inventory))).toEqual(['CATEGORY_UNKNOWN']);
    expect(codes(() => HandoffSelection.create({ selection: { categoryId: CAT, boardType: 'breakfast', roomId: OTHER }, search }, inventory))).toEqual(['ROOM_UNKNOWN']);
  });

  it('rejects a board the category does not offer and malformed ids', () => {
    expect(codes(() => HandoffSelection.create({ selection: { categoryId: CAT, boardType: 'full-board' }, search }, inventory))).toEqual(['BOARD_TYPE_NOT_OFFERED']);
    expect(codes(() => HandoffSelection.create({ selection: { categoryId: 'x', boardType: 'nope', roomId: 'y' }, search }, inventory))).toEqual(
      expect.arrayContaining(['BOARD_TYPE_INVALID', 'CATEGORY_ID_INVALID', 'ROOM_ID_INVALID']),
    );
  });

  it('rejects a room from another category and a broken stay, all issues together', () => {
    const inv = { ...inventory, rooms: [{ roomId: ROOM, categoryId: OTHER }] };
    expect(codes(() => HandoffSelection.create({ selection: { categoryId: CAT, boardType: 'breakfast', roomId: ROOM }, search }, inv))).toEqual(['ROOM_NOT_IN_CATEGORY']);
    expect(codes(() => HandoffSelection.create({ selection: { categoryId: CAT, boardType: 'breakfast' }, search: { ...search, checkOut: '2027-01-10', occupancy: { adults: 0 } } }, inventory))).toHaveLength(2);
  });
});
