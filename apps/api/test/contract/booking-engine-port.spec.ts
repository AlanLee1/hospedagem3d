/**
 * C7 1.0.0 · conformance examples of the BookingEngineGateway port.
 * Type-level examples are checked by `npm run typecheck` (`satisfies` / `@ts-expect-error`);
 * runtime examples show which engine answers an adapter must accept or refuse.
 */
import { describe, expect, it } from 'vitest';
import { seed } from '../../src/seed/index.js';
import {
  BOOKING_ENGINE_PORT_VERSION,
  BookingEngineError,
  type AvailabilityResult,
  type BookingEngineCapabilities,
  type BookingEngineFailure,
  type EngineSelection,
  type ResortRef,
} from '../../src/shared/booking-engine/booking-engine.gateway.js';
import { FakeBookingEngine } from '../../src/shared/booking-engine/fake/fake-booking-engine.js';
import type { FakeEngineServer, RawQuote, RawRate } from '../../src/shared/booking-engine/fake/fake-engine-server.js';
import { DateRange, Money, Occupancy, tenantId } from '../../src/shared/kernel/index.js';

const demo = seed.resorts[0]!;
const ref: ResortRef = { tenantId: tenantId(demo.tenantId), resortId: demo.id, slug: demo.slug, currency: 'BRL' };
const search = { stay: DateRange.create('2027-01-10', '2027-01-12'), occupancy: Occupancy.create(2) };

// Valid values of the port.
export const validExamples = {
  selection: { categoryId: 'category', boardType: 'breakfast' } satisfies EngineSelection,
  capabilities: { exactRoomSupported: true, childAgesSupported: true, boardTypesSupported: true } satisfies BookingEngineCapabilities,
  result: {
    currency: 'BRL',
    quotedAt: new Date('2026-12-07T00:00:00Z'),
    categories: [{ categoryId: 'category', availableRoomIds: ['room'], rates: [{ boardType: 'breakfast', nightly: [Money.of(100, 'BRL')], total: Money.of(100, 'BRL') }] }],
  } satisfies AvailabilityResult,
};

// Invalid values of the port: each line must keep failing to compile.
export const invalidExamples = () => {
  // @ts-expect-error board type outside the closed list
  const board: EngineSelection = { categoryId: 'category', boardType: 'buffet' };
  // @ts-expect-error capabilities must declare all three flags
  const capabilities: BookingEngineCapabilities = { exactRoomSupported: true };
  // @ts-expect-error a price is Money, never a bare number
  const price: AvailabilityResult['categories'][number]['rates'][number]['total'] = 100;
  // @ts-expect-error unknown failure kind
  const failure: BookingEngineFailure = 'rate-limited';
  return { board, capabilities, price, failure };
};

const rate = (over: Partial<RawRate> = {}): RawRate => ({
  board: 'breakfast',
  nights: [{ date: '2027-01-10', price: 10000 }, { date: '2027-01-11', price: 12000 }],
  total: 22000,
  ...over,
});

const adapterFor = (quote: Partial<RawQuote> & { rate?: RawRate }) => {
  const { rate: only = rate(), ...over } = quote;
  const answer: RawQuote = { quoted_at: '2026-12-07T00:00:00Z', currency: 'BRL', categories: [{ category_code: 'category', free_rooms: ['room'], rates: [only] }], ...over };
  return new FakeBookingEngine({ search: async () => answer } as unknown as FakeEngineServer);
};

describe('C7 1.0.0 · BookingEngineGateway', () => {
  it('publishes its version', () => {
    expect(BOOKING_ENGINE_PORT_VERSION).toBe('1.0.0');
  });

  it('valid answer: integer prices, one per night, adding up to the total', async () => {
    const result = await adapterFor({}).searchAvailability(ref, search);
    const [only] = result.categories[0]!.rates;
    expect(only!.nightly.map((m) => m.toJSON())).toEqual([{ amount: 10000, currency: 'BRL' }, { amount: 12000, currency: 'BRL' }]);
    expect(only!.total.amount).toBe(22000);
  });

  it.each<[string, Parameters<typeof adapterFor>[0]]>([
    ['fractional price', { rate: rate({ nights: [{ date: '2027-01-10', price: 100.5 }, { date: '2027-01-11', price: 12000 }], total: 12100.5 }) }],
    ['missing total', { rate: rate({ total: null }) }],
    ['negative price', { rate: rate({ nights: [{ date: '2027-01-10', price: -1 }, { date: '2027-01-11', price: 22001 }] }) }],
    ['total different from the nights', { rate: rate({ total: 21999 }) }],
    ['one night missing', { rate: rate({ nights: [{ date: '2027-01-10', price: 22000 }] }) }],
    ['unknown board', { rate: rate({ board: 'buffet' }) }],
    ['other currency', { currency: 'USD' }],
  ])('invalid answer (%s) → invalid-response, never a price', async (_name, quote) => {
    const error = await adapterFor(quote).searchAvailability(ref, search).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BookingEngineError);
    expect((error as BookingEngineError).failure).toBe('invalid-response');
  });
});
