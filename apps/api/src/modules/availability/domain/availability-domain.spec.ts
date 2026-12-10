import { describe, expect, it } from 'vitest';
import { DomainValidationError, Money } from '../../../shared/kernel/index.js';
import { assembleAvailability, type CategoryQuote } from './assemble-availability.js';
import { AvailabilityFilters, NEAR_THRESHOLD_MINUTES } from './availability-filters.js';
import type { InventoryCategory, InventoryRoom } from './inventory-room.js';
import { StaySearch } from './stay-search.js';

const LAKE = '11111111-1111-4111-8111-000000000001';
const FAMILY = '11111111-1111-4111-8111-000000000002';
const POIS = new Set(['water-park', 'spa']);
const brl = (n: number) => Money.of(n, 'BRL');

const room = (over: Partial<InventoryRoom> & Pick<InventoryRoom, 'roomId' | 'number' | 'categoryId'>): InventoryRoom => ({
  floorLevel: 2, view: 'lake', accessible: false, petFriendly: false, walkingMinutes: { 'water-park': 2, spa: 6 }, ...over,
});
const categories: InventoryCategory[] = [
  { id: LAKE, boardTypes: ['breakfast', 'all-inclusive'] },
  { id: FAMILY, boardTypes: ['breakfast'] },
];
const rooms: InventoryRoom[] = [
  room({ roomId: 'r1', number: 'A-201', categoryId: LAKE }),
  room({ roomId: 'r2', number: 'A-202', categoryId: LAKE, petFriendly: true, walkingMinutes: { 'water-park': 5, spa: 1 } }),
  room({ roomId: 'r3', number: 'A-101', categoryId: LAKE, floorLevel: 1, accessible: true, view: 'garden' }),
  room({ roomId: 'r4', number: 'A-209', categoryId: FAMILY }),
];
const quote = (over: Partial<CategoryQuote> = {}): CategoryQuote => ({
  categoryId: LAKE,
  availableRoomIds: ['r1', 'r2', 'r3'],
  rates: [
    { boardType: 'breakfast', nightly: [brl(100000), brl(120000)], total: brl(220000) },
    { boardType: 'all-inclusive', nightly: [brl(180000), brl(200000)], total: brl(380000) },
  ],
  ...over,
});
const filters = (input = {}) => AvailabilityFilters.create(input, POIS);
const issues = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues;
    throw e;
  }
  return [];
};

describe('AvailabilityFilters', () => {
  it('matches everything without filters', () => {
    expect(rooms.every((r) => AvailabilityFilters.none().matchesRoom(r))).toBe(true);
    expect(AvailabilityFilters.none().hasPriceOrBoardFilter()).toBe(false);
  });
  it('filters by category, view, floor, accessibility and pets', () => {
    expect(rooms.filter((r) => filters({ categoryIds: [FAMILY] }).matchesRoom(r)).map((r) => r.roomId)).toEqual(['r4']);
    expect(rooms.filter((r) => filters({ views: ['garden'] }).matchesRoom(r)).map((r) => r.roomId)).toEqual(['r3']);
    expect(rooms.filter((r) => filters({ accessible: true, floors: [1] }).matchesRoom(r)).map((r) => r.roomId)).toEqual(['r3']);
    expect(rooms.filter((r) => filters({ petFriendly: true }).matchesRoom(r)).map((r) => r.roomId)).toEqual(['r2']);
    expect(rooms.filter((r) => filters({ accessible: false, petFriendly: false }).matchesRoom(r))).toHaveLength(4);
  });
  it(`treats a POI as near within ${NEAR_THRESHOLD_MINUTES} minutes, requiring all listed POIs`, () => {
    expect(rooms.filter((r) => filters({ near: ['water-park'] }).matchesRoom(r)).map((r) => r.roomId)).toEqual(['r1', 'r3', 'r4']);
    expect(rooms.filter((r) => filters({ near: ['water-park', 'spa'] }).matchesRoom(r))).toHaveLength(0);
    expect(filters({ near: ['spa'] }).matchesRoom(room({ roomId: 'x', number: 'X-1', categoryId: LAKE, walkingMinutes: {} }))).toBe(false);
  });
  it('applies board and price filters', () => {
    const f = filters({ boardTypes: ['all-inclusive'], priceRange: { min: 150000, max: 190000 } });
    expect(f.acceptsBoard('all-inclusive')).toBe(true);
    expect(f.acceptsBoard('breakfast')).toBe(false);
    expect(f.acceptsNightlyFrom(brl(180000))).toBe(true);
    expect(f.acceptsNightlyFrom(brl(100000))).toBe(false);
    expect(f.acceptsNightlyFrom(null)).toBe(false);
    expect(filters().acceptsNightlyFrom(null)).toBe(true);
    expect(filters({ priceRange: { max: 1 } }).acceptsNightlyFrom(brl(2))).toBe(false);
  });
  it('validates every filter with pointers', () => {
    const found = issues(() => filters({
      categoryIds: ['x'], views: ['sea'], boardTypes: ['buffet'], near: ['casino'], floors: [-1], priceRange: { min: 10, max: 5 },
    }));
    expect(found.map((i) => [i.code, i.pointer])).toEqual([
      ['CATEGORY_ID_INVALID', '/categoryIds/0'],
      ['VIEW_TYPE_INVALID', '/views/0'],
      ['BOARD_TYPE_INVALID', '/boardTypes/0'],
      ['NEAR_POI_UNKNOWN', '/near/0'],
      ['FLOOR_INVALID', '/floors/0'],
      ['PRICE_RANGE_INVERTED', '/priceRange'],
    ]);
    expect(issues(() => filters({ priceRange: { min: -1, max: 1.5 } })).map((i) => i.pointer)).toEqual(['/priceRange/min', '/priceRange/max']);
  });
});

describe('StaySearch', () => {
  it('validates dates, occupancy and filters together', () => {
    const found = issues(() => StaySearch.create({ checkIn: '2027-01-14', checkOut: '2027-01-10', occupancy: { adults: 2, childrenAges: [18] }, filters: { views: ['sea'] } }, POIS));
    expect(found.map((i) => i.pointer)).toEqual(['/checkOut', '/occupancy/childrenAges/0', '/filters/views/0']);
  });
  it('builds a valid search with default children and filters', () => {
    const s = StaySearch.create({ checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2 } }, POIS);
    expect(s.stay.nights).toBe(4);
    expect(s.occupancy.childrenAges).toEqual([]);
    expect(s.filters.hasPriceOrBoardFilter()).toBe(false);
  });
});

describe('assembleAvailability', () => {
  const base = { categories, rooms, filters: AvailabilityFilters.none(), nights: 2, exactRoomAllowed: true };

  it('prices available categories only from the engine quote', () => {
    const view = assembleAvailability({ ...base, quotes: [quote()] });
    const lake = view.categories[0]!;
    expect(lake).toMatchObject({ available: true, availableRooms: 3, matchingRooms: 3 });
    expect(lake.fromNightly!.amount).toBe(100000);
    expect(lake.fromTotal!.amount).toBe(220000);
    expect(lake.offers.map((o) => [o.boardType, o.nightlyFrom.amount, o.nightlyAverage.amount, o.total.amount])).toEqual([
      ['breakfast', 100000, 110000, 220000],
      ['all-inclusive', 180000, 190000, 380000],
    ]);
  });
  it('marks a category missing from the quote as occupancy-exceeded, without price', () => {
    const family = assembleAvailability({ ...base, quotes: [quote()] }).categories[1]!;
    expect(family).toMatchObject({ available: false, availableRooms: 0, fromNightly: null, fromTotal: null, offers: [], unavailableReason: 'occupancy-exceeded' });
  });
  it('marks a quoted category without free rooms as sold-out', () => {
    const view = assembleAvailability({ ...base, quotes: [quote({ availableRoomIds: [], rates: [] })] });
    expect(view.categories[0]).toMatchObject({ available: false, unavailableReason: 'sold-out', fromNightly: null });
    expect(view.rooms.filter((r) => r.available)).toHaveLength(0);
  });
  it('ignores rates for boards the category does not sell and rooms of other categories', () => {
    const q = quote({ availableRoomIds: ['r1', 'r4'], rates: [{ boardType: 'full-board', nightly: [brl(1), brl(1)], total: brl(2) }] });
    const view = assembleAvailability({ ...base, quotes: [q] });
    expect(view.categories[0]).toMatchObject({ available: false, unavailableReason: 'sold-out' });
  });
  it('flags rooms per availability, filters and exact-room permission', () => {
    const view = assembleAvailability({ ...base, quotes: [quote({ availableRoomIds: ['r1', 'r2'] })], filters: filters({ petFriendly: true }) });
    const byId = Object.fromEntries(view.rooms.map((r) => [r.roomId, r]));
    expect(byId.r1).toMatchObject({ available: true, matchesFilters: false, exactRoomSelectable: true });
    expect(byId.r2).toMatchObject({ available: true, matchesFilters: true });
    expect(byId.r3).toMatchObject({ available: false, matchesFilters: false, exactRoomSelectable: false });
    expect(view.categories[0]!.matchingRooms).toBe(1);
    expect(assembleAvailability({ ...base, exactRoomAllowed: false, quotes: [quote()] }).rooms.some((r) => r.exactRoomSelectable)).toBe(false);
  });
  it('lists offers in canonical board order whatever the engine order', () => {
    const q = quote();
    const view = assembleAvailability({ ...base, quotes: [{ ...q, rates: [...q.rates].reverse() }] });
    expect(view.categories[0]!.offers.map((o) => o.boardType)).toEqual(['breakfast', 'all-inclusive']);
  });
  it('applies board filter to offers and price filter to the category', () => {
    const allInc = assembleAvailability({ ...base, quotes: [quote()], filters: filters({ boardTypes: ['all-inclusive'] }) }).categories[0]!;
    expect(allInc.offers.map((o) => o.boardType)).toEqual(['all-inclusive']);
    expect(allInc.fromNightly!.amount).toBe(180000);
    const cheap = assembleAvailability({ ...base, quotes: [quote()], filters: filters({ priceRange: { max: 50000 } }) });
    expect(cheap.categories[0]).toMatchObject({ available: true, matchingRooms: 0 });
    expect(cheap.rooms.every((r) => !r.matchesFilters)).toBe(true);
    const noBoard = assembleAvailability({ ...base, quotes: [quote()], filters: filters({ boardTypes: ['half-board'] }) }).categories[0]!;
    expect(noBoard).toMatchObject({ available: true, offers: [], fromNightly: null, matchingRooms: 0 });
  });
});
