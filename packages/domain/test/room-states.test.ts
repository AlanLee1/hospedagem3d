import { describe, expect, it } from 'vitest';
import { comparedPosition, computeRoomStates, countByState } from '../src';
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
