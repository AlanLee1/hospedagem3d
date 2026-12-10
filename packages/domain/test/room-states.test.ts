import { describe, expect, it } from 'vitest';
import { comparedPosition, computeRoomStates, countByState, isOccupancyExceeded, isSoldOut } from '../src';
import { availability, roomIds } from './fixtures';

describe('computeRoomStates', () => {
  it('without a search (E0) every room is available', () => {
    expect(Object.values(computeRoomStates({ roomIds })).every((s) => s === 'available')).toBe(true);
  });

  it('maps availability + filters to available / dimmed / unavailable', () => {
    const s = computeRoomStates({ roomIds, availability });
    expect(s['id-A-102']).toBe('available');
    expect(s['id-A-110']).toBe('dimmed');
    expect(s['id-B-101']).toBe('unavailable');
  });

  it('rooms missing from the engine response are unavailable', () => {
    const s = computeRoomStates({ roomIds, availability: { rooms: [] } });
    expect(new Set(Object.values(s))).toEqual(new Set(['unavailable']));
  });

  it('selected wins over compared; compared caps at 3', () => {
    const s = computeRoomStates({
      roomIds,
      availability,
      selectedRoomId: 'id-A-102',
      comparedRoomIds: ['id-A-102', 'id-A-110', 'id-B-101', 'id-A-201'],
    });
    expect(s['id-A-102']).toBe('selected');
    expect(s['id-A-110']).toBe('compared');
    expect(s['id-B-101']).toBe('compared');
    expect(s['id-A-201']).toBe('available');
    expect(countByState(s)).toEqual({ available: 1, dimmed: 0, selected: 1, compared: 2, unavailable: 0 });
  });

  it('comparedPosition is 1-based', () => {
    expect(comparedPosition('b', ['a', 'b'])).toBe(2);
    expect(comparedPosition('z', ['a'])).toBeNull();
    expect(comparedPosition('z')).toBeNull();
  });
});

describe('why a room cannot be booked (S3-QA-D01/D06)', () => {
  it('sold out is a fact of the search, whatever the visual state is', () => {
    const states = computeRoomStates({ roomIds, availability, selectedRoomId: 'id-B-101' });
    expect(states['id-B-101']).toBe('selected');
    expect(isSoldOut('id-B-101', availability)).toBe(true);
    expect(isSoldOut('id-A-110', availability)).toBe(false);
    expect(isSoldOut('unknown', availability)).toBe(true);
    expect(isSoldOut('id-B-101', null)).toBe(false);
  });

  it('a group that does not fit is told apart from sold out', () => {
    const [first, ...rest] = availability.categories;
    const crowded = { categories: [{ ...first!, available: false, unavailableReason: 'occupancy-exceeded' as const }, ...rest] };
    expect(isOccupancyExceeded(first!.categoryId, crowded)).toBe(true);
    expect(isOccupancyExceeded(first!.categoryId, availability)).toBe(false);
    expect(isOccupancyExceeded(first!.categoryId, null)).toBe(false);
  });
});
