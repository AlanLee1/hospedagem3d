import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, EMPTY_SEARCH, nightsBetween, parseSearchParams, toSearchParams, toStaySearch, updateSearch } from '../src';

const parse = (q: string, today?: string) => parseSearchParams(new URLSearchParams(q), today);

describe('search state in the URL', () => {
  it('parses a full shared link and round-trips canonically', () => {
    const q = 'checkIn=2027-01-10&checkOut=2027-01-14&adults=2&childrenAges=4,9&room=A-214&view=3d&lang=es&building=a&floor=a-f2&place=water-park';
    const state = parse(q);
    expect(state.stay).toEqual({ checkIn: '2027-01-10', checkOut: '2027-01-14', adults: 2, childrenAges: [4, 9] });
    expect(state).toMatchObject({ room: 'A-214', view: '3d', lang: 'es', building: 'a', floor: 'a-f2', place: 'water-park', invalidParams: false });
    expect(decodeURIComponent(toSearchParams(state).toString())).toBe(
      'checkIn=2027-01-10&checkOut=2027-01-14&adults=2&childrenAges=4,9&room=A-214&building=a&floor=a-f2&place=water-park&view=3d&lang=es',
    );
  });

  it('no params → empty state (E0), not invalid', () => {
    expect(parse('')).toEqual(EMPTY_SEARCH);
  });

  it('defaults adults to 2 when only dates come from the resort site', () => {
    expect(parse('checkIn=2027-01-10&checkOut=2027-01-11').stay?.adults).toBe(2);
  });

  it.each([
    'checkIn=2027-01-10',
    'checkIn=2027-01-14&checkOut=2027-01-10',
    'checkIn=2027-02-30&checkOut=2027-03-02',
    'checkIn=2027-01-01&checkOut=2027-02-15',
    'checkIn=2027-01-10&checkOut=2027-01-14&adults=0',
    'checkIn=2027-01-10&checkOut=2027-01-14&adults=11',
    'checkIn=2027-01-10&checkOut=2027-01-14&adults=two',
    'checkIn=2027-01-10&checkOut=2027-01-14&childrenAges=4,18',
    'checkIn=2027-01-10&checkOut=2027-01-14&childrenAges=1,1,1,1,1,1,1',
    'adults=2',
  ])('rejects invalid stay params: %s', (q) => {
    const s = parse(q);
    expect(s.stay).toBeNull();
    expect(s.invalidParams).toBe(true);
  });

  it('rejects past check-in against the resort date', () => {
    expect(parse('checkIn=2026-12-01&checkOut=2026-12-03', '2026-12-07').invalidParams).toBe(true);
    expect(parse('checkIn=2026-12-07&checkOut=2026-12-08', '2026-12-07').invalidParams).toBe(false);
  });

  it('ignores unknown view/lang and malformed ids', () => {
    expect(parse('view=vr&lang=fr&room=a214&building=A B&category=nope')).toMatchObject({ view: null, lang: null, room: null, building: null, filters: EMPTY_FILTERS });
  });

  it('builds the C3 StaySearch body, with the category filter when present', () => {
    const cat = '445f08b4-2448-5087-8713-7188a9dc1bbc';
    const s = parse(`checkIn=2027-01-10&checkOut=2027-01-14&adults=3&childrenAges=5&category=${cat}`);
    expect(toStaySearch(s.stay, s.filters)).toEqual({
      checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 3, childrenAges: [5] }, filters: { categoryIds: [cat] },
    });
    expect(toStaySearch(EMPTY_SEARCH.stay)).toBeNull();
    expect(toSearchParams(updateSearch(s, { filters: EMPTY_FILTERS })).has('category')).toBe(false);
  });

  it('counts nights', () => {
    expect(nightsBetween('2027-01-10', '2027-01-14')).toBe(4);
    expect(nightsBetween('x', '2027-01-14')).toBe(0);
  });
});
