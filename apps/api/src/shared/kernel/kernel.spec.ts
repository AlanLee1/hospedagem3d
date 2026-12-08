import { describe, expect, it } from 'vitest';
import {
  CalendarDate,
  DateRange,
  DomainValidationError,
  IssueCollector,
  LocalizedText,
  MAX_STAY_NIGHTS,
  Money,
  Occupancy,
  WalkingDistance,
  assertSlug,
  assertUuid,
  isSlug,
  parseBoardType,
  parseViewType,
  tenantId,
} from './index.js';

function issuesOf(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues;
    throw e;
  }
  throw new Error('expected DomainValidationError');
}

describe('Money', () => {
  it('keeps integer cents and currency', () => {
    expect(Money.of(12345, 'BRL').toJSON()).toEqual({ amount: 12345, currency: 'BRL' });
  });
  it.each([
    [1.5, 'BRL', 'MONEY_NOT_INTEGER'],
    [-1, 'BRL', 'MONEY_NEGATIVE'],
    [1, 'brl', 'MONEY_CURRENCY_INVALID'],
  ])('rejects %s %s', (amount, currency, code) => {
    expect(issuesOf(() => Money.of(amount, currency))[0]!.code).toBe(code);
  });
  it('adds, compares and finds the minimum', () => {
    const a = Money.of(100, 'BRL');
    const b = Money.of(250, 'BRL');
    expect(a.add(b).amount).toBe(350);
    expect(a.compare(b)).toBeLessThan(0);
    expect(Money.min([b, a])!.equals(a)).toBe(true);
    expect(Money.min([])).toBeNull();
    expect(Money.zero('BRL').amount).toBe(0);
  });
  it('divides rounding down and refuses bad divisors', () => {
    expect(Money.of(1001, 'BRL').divideFloor(4).amount).toBe(250);
    expect(issuesOf(() => Money.of(1, 'BRL').divideFloor(0))[0]!.code).toBe('MONEY_DIVISOR_INVALID');
  });
  it('never mixes currencies', () => {
    expect(issuesOf(() => Money.of(1, 'BRL').add(Money.of(1, 'USD')))[0]!.code).toBe('MONEY_CURRENCY_MISMATCH');
  });
});

describe('CalendarDate', () => {
  it('parses ISO dates and rejects impossible ones', () => {
    expect(CalendarDate.parse('2027-02-28').toString()).toBe('2027-02-28');
    expect(issuesOf(() => CalendarDate.parse('2027-02-30'))[0]!.code).toBe('DATE_INVALID');
    expect(issuesOf(() => CalendarDate.parse('10/01/2027'))[0]!.code).toBe('DATE_INVALID');
  });
  it('does calendar arithmetic', () => {
    const d = CalendarDate.parse('2027-12-31');
    expect(d.addDays(1).toString()).toBe('2028-01-01');
    expect(d.daysUntil(CalendarDate.parse('2028-01-10'))).toBe(10);
    expect(d.isBefore(d.addDays(1))).toBe(true);
    expect(d.equals(CalendarDate.parse('2027-12-31'))).toBe(true);
    expect(CalendarDate.parse('2027-01-15').dayOfWeek()).toBe(5); // Friday
    expect(d.month()).toBe(12);
    expect(JSON.stringify({ d })).toBe('{"d":"2027-12-31"}');
  });
  it('computes "today" in the resort time zone', () => {
    const instant = new Date('2027-01-10T02:30:00Z'); // 23:30 on the 9th in São Paulo
    expect(CalendarDate.today(instant, 'America/Sao_Paulo').toString()).toBe('2027-01-09');
    expect(CalendarDate.today(instant, 'UTC').toString()).toBe('2027-01-10');
  });
});

describe('DateRange', () => {
  it('counts nights and lists them', () => {
    const r = DateRange.create('2027-01-10', '2027-01-14');
    expect(r.nights).toBe(4);
    expect(r.nightDates().map(String)).toEqual(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13']);
    expect(r.key()).toBe('2027-01-10_2027-01-14');
  });
  it('requires check-out after check-in', () => {
    expect(issuesOf(() => DateRange.create('2027-01-10', '2027-01-10'))).toEqual([
      expect.objectContaining({ code: 'CHECKOUT_NOT_AFTER_CHECKIN', pointer: '/checkOut' }),
    ]);
  });
  it('limits the stay length', () => {
    const start = CalendarDate.parse('2027-01-01');
    expect(DateRange.of(start, start.addDays(MAX_STAY_NIGHTS)).nights).toBe(MAX_STAY_NIGHTS);
    expect(issuesOf(() => DateRange.of(start, start.addDays(MAX_STAY_NIGHTS + 1)))[0]!.code).toBe('STAY_TOO_LONG');
  });
  it('reports both bad dates with pointers', () => {
    expect(issuesOf(() => DateRange.create('x', 'y')).map((i) => i.pointer)).toEqual(['/checkIn', '/checkOut']);
  });
  it('refuses a check-in in the past', () => {
    const r = DateRange.create('2027-01-10', '2027-01-12');
    expect(() => r.assertNotInPast(CalendarDate.parse('2027-01-10'))).not.toThrow();
    expect(issuesOf(() => r.assertNotInPast(CalendarDate.parse('2027-01-11')))[0]!.code).toBe('CHECKIN_IN_PAST');
  });
});

describe('Occupancy', () => {
  it('accepts child ages at the edges 0 and 17', () => {
    const o = Occupancy.create(2, [0, 17]);
    expect(o.children).toBe(2);
    expect(o.guests).toBe(4);
    expect(o.toJSON()).toEqual({ adults: 2, childrenAges: [0, 17] });
  });
  it.each([[[18]], [[-1]], [[4.5]]])('rejects child age %j', (ages) => {
    expect(issuesOf(() => Occupancy.create(2, ages))).toEqual([
      expect.objectContaining({ code: 'CHILD_AGE_OUT_OF_RANGE', pointer: '/childrenAges/0' }),
    ]);
  });
  it('requires at least one adult and caps adults and children', () => {
    expect(issuesOf(() => Occupancy.create(0))[0]!.code).toBe('ADULTS_MIN');
    expect(issuesOf(() => Occupancy.create(11))[0]!.code).toBe('ADULTS_MAX');
    expect(issuesOf(() => Occupancy.create(2, [1, 2, 3, 4, 5, 6, 7]))[0]!.code).toBe('CHILDREN_MAX');
  });
  it('builds an order-independent key', () => {
    expect(Occupancy.create(2, [9, 4]).key()).toBe(Occupancy.create(2, [4, 9]).key());
  });
});

describe('enums, text, distances and ids', () => {
  it('parses board and view types', () => {
    expect(parseBoardType('all-inclusive')).toBe('all-inclusive');
    expect(issuesOf(() => parseBoardType('buffet'))[0]!.code).toBe('BOARD_TYPE_INVALID');
    expect(parseViewType('lake')).toBe('lake');
    expect(issuesOf(() => parseViewType('sea', '/views/0'))[0]!.pointer).toBe('/views/0');
  });
  it('falls back to pt-BR text', () => {
    const t = LocalizedText.of({ 'pt-BR': 'Piscina', en: 'Pool' });
    expect(t.in('en')).toBe('Pool');
    expect(t.in('es')).toBe('Piscina');
    expect(t.toJSON()).toEqual({ 'pt-BR': 'Piscina', en: 'Pool' });
    expect(issuesOf(() => LocalizedText.of({ 'pt-BR': ' ' }))[0]!.code).toBe('TEXT_PT_BR_REQUIRED');
  });
  it('validates walking minutes', () => {
    expect(WalkingDistance.ofMinutes(3).isWithin(3)).toBe(true);
    expect(WalkingDistance.ofMinutes(4).isWithin(3)).toBe(false);
    expect(issuesOf(() => WalkingDistance.ofMinutes(-1))[0]!.code).toBe('WALKING_MINUTES_INVALID');
    expect(issuesOf(() => WalkingDistance.ofMinutes(1.5))[0]!.code).toBe('WALKING_MINUTES_INVALID');
  });
  it('validates uuids and slugs', () => {
    expect(tenantId('00000000-0000-4000-8000-000000000001')).toBe('00000000-0000-4000-8000-000000000001');
    expect(issuesOf(() => tenantId('nope'))[0]!.code).toBe('TENANT_ID_INVALID');
    expect(issuesOf(() => assertUuid('x', 'C', '/p'))[0]!.pointer).toBe('/p');
    expect(isSlug('resort-demo')).toBe(true);
    expect(isSlug('Resort_Demo')).toBe(false);
    expect(issuesOf(() => assertSlug('a--b', 'S'))[0]!.code).toBe('S');
  });
});

describe('IssueCollector', () => {
  it('collects issues from several attempts and prefixes pointers', () => {
    const c = new IssueCollector();
    c.attempt(() => Occupancy.create(0), '/occupancy');
    c.add('X', 'other');
    expect(c.hasIssues).toBe(true);
    expect(issuesOf(() => c.throwIfAny()).map((i) => i.pointer ?? null)).toEqual(['/occupancy/adults', null]);
  });
  it('rethrows unexpected errors', () => {
    expect(() => new IssueCollector().attempt(() => { throw new TypeError('boom'); })).toThrow(TypeError);
  });
  it('formats a readable message', () => {
    expect(DomainValidationError.single('A', 'b').message).toBe('A: b');
  });
});
