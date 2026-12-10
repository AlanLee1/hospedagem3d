import { describe, expect, it } from 'vitest';
import {
  buildCategoryList, changedFilters, computeRoomStates, EMPTY_FILTERS, filterItems, parseFilters, parseSearchParams, removeFilter, toSearchParams, toStayFilters, validateStay,
} from '../src';
import { manifest } from './fixtures';

const Q = 'near=water-park,kids-club&roomView=pool,lake&board=half-board&floors=0,2&accessible=1&pet=1&priceMin=800&priceMax=1200';

describe('S2 filters in the URL', () => {
  it('parses, converts price to cents and round-trips', () => {
    const f = parseFilters(new URLSearchParams(Q));
    expect(toStayFilters(f)).toEqual({
      views: ['lake', 'pool'], near: ['kids-club', 'water-park'], boardTypes: ['half-board'], floors: [0, 2], accessible: true, petFriendly: true,
      priceRange: { min: 80000, max: 120000 },
    });
    const state = parseSearchParams(new URLSearchParams(Q));
    expect(parseSearchParams(toSearchParams(state)).filters).toEqual(f);
  });

  it('ignores unknown values and an inverted price range', () => {
    expect(parseFilters(new URLSearchParams('roomView=sea&board=x&floors=a&accessible=true&priceMin=900&priceMax=100'))).toEqual(EMPTY_FILTERS);
    expect(toStayFilters(EMPTY_FILTERS)).toBeNull();
  });

  it('one chip per value, price as one; removing them all empties the filters', () => {
    let f = parseFilters(new URLSearchParams(Q));
    expect(filterItems(f)).toHaveLength(10);
    expect(changedFilters(EMPTY_FILTERS, f)).toEqual(['view', 'near', 'board', 'floor', 'accessible', 'pet', 'price']);
    for (const item of filterItems(f)) f = removeFilter(f, item);
    expect(f).toEqual(EMPTY_FILTERS);
  });
});

describe('form validation', () => {
  const draft = { checkIn: '2027-01-10', checkOut: '2027-01-14', adults: 2, childrenAges: [] as (number | null)[] };
  it.each([
    [{}, {}],
    [{ checkIn: '', checkOut: '' }, { checkIn: 'datesRequired', checkOut: 'datesRequired' }],
    [{ checkIn: '2026-12-01' }, { checkIn: 'pastCheckIn', checkOut: 'maxNights' }],
    [{ checkOut: '2027-01-10' }, { checkOut: 'checkOutBeforeCheckIn' }],
    [{ childrenAges: [null] }, { childrenAges: 'childAge' }],
  ])('%j', (patch, errors) => {
    expect(validateStay({ ...draft, ...patch }, '2026-12-09')).toEqual(errors);
  });
});

describe('category list with filters', () => {
  it('keeps filtered-out categories as free, last and marked outside the filters', () => {
    const room = manifest.rooms[0]!;
    const categories = [{ id: room.categoryId, name: 'A', view: 'lake' }] as never;
    const availability = {
      categories: [{ categoryId: room.categoryId, available: true, matchingRooms: 0, fromNightly: null, fromTotal: null }],
      rooms: manifest.rooms.map((r) => ({ roomId: r.roomId, available: true, matchesFilters: false })),
    } as never;
    const states = computeRoomStates({ roomIds: manifest.rooms.map((r) => r.roomId), availability });
    expect(buildCategoryList(categories, manifest, states, availability)[0]).toMatchObject({ soldOut: false, outsideFilters: true, freeRooms: 0 });
  });
});
