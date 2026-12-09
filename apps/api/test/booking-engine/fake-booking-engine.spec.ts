import { describe, expect, it, vi } from 'vitest';
import { seed, seedIds } from '../../src/seed/index.js';
import { BookingEngineError, type BookingEngineGateway, type EngineStaySearch, type ResortRef } from '../../src/shared/booking-engine/booking-engine.gateway.js';
import { FakeBookingEngine } from '../../src/shared/booking-engine/fake/fake-booking-engine.js';
import { FakeEngineServer } from '../../src/shared/booking-engine/fake/fake-engine-server.js';
import { divideHalfUp, fnv1a, nightlyPrice, roomNightPrice, seasonFactor } from '../../src/shared/booking-engine/fake/fake-pricing.js';
import { parseFakeScenario, type FakeScenario } from '../../src/shared/booking-engine/fake/fake-scenario.js';
import { ResilientBookingEngineGateway } from '../../src/shared/booking-engine/resilient-booking-engine.js';
import { CalendarDate, DateRange, Occupancy, tenantId } from '../../src/shared/kernel/index.js';

const demo = seed.resorts[0]!;
const ref: ResortRef = { tenantId: tenantId(demo.tenantId), resortId: demo.id, slug: demo.slug, currency: 'BRL' };
const stay = (checkIn = '2027-01-08', checkOut = '2027-01-11', adults = 2, ages: number[] = []): EngineStaySearch => ({
  stay: DateRange.create(checkIn, checkOut),
  occupancy: Occupancy.create(adults, ages),
});

function engine(scenario: FakeScenario = 'ok', extra: Partial<ConstructorParameters<typeof FakeEngineServer>[1]> = {}) {
  const server = new FakeEngineServer(seed.resorts, { latencyMs: 0, slowLatencyMs: 50, failureRate: 0, scenario: () => scenario, now: () => new Date('2026-12-07T00:00:00Z'), ...extra });
  return new FakeBookingEngine(server);
}

describe('fake pricing (published formula)', () => {
  it('applies weekend and high-season factors', () => {
    expect(seasonFactor(CalendarDate.parse('2027-03-10'))).toBe(10000); // Wednesday, March
    expect(seasonFactor(CalendarDate.parse('2027-03-12'))).toBe(12000); // Friday
    expect(seasonFactor(CalendarDate.parse('2027-01-13'))).toBe(11500); // Wednesday, January
    expect(seasonFactor(CalendarDate.parse('2027-01-16'))).toBe(13800); // Saturday, January
  });

  it('rounds exact halves up with integer arithmetic (F1-BE-D01)', () => {
    expect([divideHalfUp(149, 100), divideHalfUp(150, 100), divideHalfUp(151, 100), divideHalfUp(5, 2), divideHalfUp(0, 2)]).toEqual([1, 2, 2, 3, 0]);
    const thursday = CalendarDate.parse('2027-01-07');
    expect(roomNightPrice(89000, thursday)).toBe(102400); // 102 350 → floating point gave 102 300
    expect(roomNightPrice(219000, thursday)).toBe(251900); // 251 850 → floating point gave 251 800
  });

  it('matches the published formula for every demo rate on every kind of night', () => {
    const nights = { '2027-03-10': 10000n, '2027-03-12': 12000n, '2027-01-07': 11500n, '2027-01-09': 13800n };
    for (const plan of Object.values(demo.fakeEngine.rates)) {
      for (const [date, factor] of Object.entries(nights)) {
        // Independent oracle in BigInt (exact): half-up to a multiple of 100 cents.
        const expected = ((BigInt(plan.baseNightly) * factor + 500_000n) / 1_000_000n) * 100n;
        expect(roomNightPrice(plan.baseNightly, CalendarDate.parse(date)), `${plan.baseNightly} ${date}`).toBe(Number(expected));
      }
    }
  });

  it('prices extra adults, children by age band and board supplements', () => {
    const plan = demo.fakeEngine.rates[seedIds.category('resort-demo', 'luxo-vista-lago')]!;
    const wednesday = CalendarDate.parse('2027-03-10');
    expect(nightlyPrice(plan, 'breakfast', wednesday, 2, [])).toBe(119000);
    expect(nightlyPrice(plan, 'breakfast', wednesday, 3, [4, 9, 15])).toBe(119000 + 26000 + 0 + 13000 + 26000);
    expect(nightlyPrice(plan, 'all-inclusive', wednesday, 2, [4, 9])).toBe(119000 + 13000 + 24000 * 2 + 12000);
  });

  it('hash is stable', () => {
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
  });
});

describe('FakeBookingEngine', () => {
  it('is deterministic for the same dates and occupancy, and totals match the formula', async () => {
    const a = await engine().searchAvailability(ref, stay('2027-01-08', '2027-01-11', 2, [4, 9]));
    const b = await engine().searchAvailability(ref, stay('2027-01-08', '2027-01-11', 2, [4, 9]));
    expect(b.categories).toEqual(a.categories);
    const luxo = a.categories.find((c) => c.categoryId === seedIds.category('resort-demo', 'luxo-vista-lago'))!;
    const plan = demo.fakeEngine.rates[luxo.categoryId]!;
    const rate = luxo.rates.find((r) => r.boardType === 'breakfast')!;
    const expected = ['2027-01-08', '2027-01-09', '2027-01-10'].map((d) => nightlyPrice(plan, 'breakfast', CalendarDate.parse(d), 2, [4, 9]));
    expect(rate.nightly.map((m) => m.amount)).toEqual(expected);
    expect(rate.total.amount).toBe(expected.reduce((x, y) => x + y, 0));
  });

  it('omits categories that cannot host the occupancy', async () => {
    const r = await engine().searchAvailability(ref, stay('2027-01-08', '2027-01-11', 4, [1, 2]));
    expect(r.categories.map((c) => c.categoryId)).toEqual([seedIds.category('resort-demo', 'familia-conjugado')]);
  });

  it('only offers boards with a supplement (plus breakfast)', async () => {
    const r = await engine().searchAvailability(ref, stay());
    const standard = r.categories.find((c) => c.categoryId === seedIds.category('resort-demo', 'standard-jardim'))!;
    expect(standard.rates.map((x) => x.boardType)).toEqual(['breakfast', 'half-board', 'all-inclusive']);
  });

  it('sold-out → categories without rooms or rates', async () => {
    const r = await engine('sold-out').searchAvailability(ref, stay());
    expect(r.categories.every((c) => c.availableRoomIds.length === 0 && c.rates.length === 0)).toBe(true);
  });

  it('invalid data → invalid-response error, never a price', async () => {
    await expect(engine('invalid').searchAvailability(ref, stay())).rejects.toMatchObject({ failure: 'invalid-response' });
  });

  it('down or random failure → unavailable', async () => {
    await expect(engine('down').searchAvailability(ref, stay())).rejects.toMatchObject({ failure: 'unavailable' });
    await expect(engine('ok', { failureRate: 0.5, random: () => 0.1 }).searchAvailability(ref, stay())).rejects.toBeInstanceOf(BookingEngineError);
    const unknown = { ...ref, resortId: '00000000-0000-4000-8000-00000000dead' };
    await expect(engine().searchAvailability(unknown, stay())).rejects.toMatchObject({ failure: 'unavailable' });
  });

  it('builds a checkout deep link and reports per-resort capabilities', async () => {
    const link = await engine().buildCheckoutLink(ref, { categoryId: 'cat', boardType: 'all-inclusive', roomId: 'room-1' }, stay('2027-01-10', '2027-01-14', 2, [4, 9]));
    expect(link.checkoutUrl).toBe('https://checkout.fake-engine.invalid/resort-demo/checkout?checkin=2027-01-10&checkout=2027-01-14&adults=2&children_ages=4%2C9&room_type=cat&rate_plan=all-inclusive&room=room-1');
    expect(link.expiresAt.toISOString()).toBe('2026-12-07T00:30:00.000Z');
    expect(engine().capabilities(ref).exactRoomSupported).toBe(true);
    const teste = seed.resorts[1]!;
    expect(engine().capabilities({ ...ref, resortId: teste.id }).exactRoomSupported).toBe(false);
  });

  it('parses scenario names and Portuguese aliases', () => {
    expect(parseFakeScenario('LENTO')).toBe('slow');
    expect(parseFakeScenario('down')).toBe('down');
    expect(parseFakeScenario('x')).toBeUndefined();
    expect(parseFakeScenario(undefined)).toBeUndefined();
  });
});

describe('ResilientBookingEngineGateway', () => {
  const failing = (failure: 'unavailable' | 'invalid-response', times: number): BookingEngineGateway & { calls: number } => {
    const inner = {
      calls: 0,
      async searchAvailability() {
        inner.calls++;
        if (inner.calls <= times) throw new BookingEngineError(failure, 'x');
        return { currency: 'BRL', quotedAt: new Date(), categories: [] };
      },
      buildCheckoutLink: () => new Promise<never>(() => {}),
      capabilities: () => ({ exactRoomSupported: true, childAgesSupported: true, boardTypesSupported: true }),
    };
    return inner;
  };

  it('retries unavailable with exponential backoff, up to the limit', async () => {
    const sleep = vi.fn(async () => {});
    const inner = failing('unavailable', 2);
    const gw = new ResilientBookingEngineGateway(inner, { timeoutMs: 1000, retries: 2, backoffMs: 100, sleep });
    await expect(gw.searchAvailability(ref, stay())).resolves.toMatchObject({ currency: 'BRL' });
    expect(sleep.mock.calls).toEqual([[100], [200]]);
    const gw1 = new ResilientBookingEngineGateway(failing('unavailable', 5), { timeoutMs: 1000, retries: 1, backoffMs: 1, sleep });
    await expect(gw1.searchAvailability(ref, stay())).rejects.toMatchObject({ failure: 'unavailable' });
  });

  it('does not retry invalid data', async () => {
    const inner = failing('invalid-response', 1);
    const gw = new ResilientBookingEngineGateway(inner, { timeoutMs: 1000, retries: 3, backoffMs: 1 });
    await expect(gw.searchAvailability(ref, stay())).rejects.toMatchObject({ failure: 'invalid-response' });
    expect(inner.calls).toBe(1);
  });

  it('times out slow engines (search and checkout link) and aborts the call', async () => {
    const gw = new ResilientBookingEngineGateway(engine('slow'), { timeoutMs: 10, retries: 1, backoffMs: 1 });
    await expect(gw.searchAvailability(ref, stay())).rejects.toMatchObject({ failure: 'timeout' });
    await expect(gw.buildCheckoutLink(ref, { categoryId: 'c', boardType: 'breakfast' }, stay())).rejects.toMatchObject({ failure: 'timeout' });
    expect(gw.capabilities(ref).childAgesSupported).toBe(true);
  });
});
