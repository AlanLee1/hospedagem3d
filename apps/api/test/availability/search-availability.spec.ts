import { describe, expect, it, vi } from 'vitest';
import { InMemoryAvailabilityCache } from '../../src/modules/availability/index.js';
import { SearchAvailability } from '../../src/modules/availability/application/search-availability.js';
import type { ResortInventory } from '../../src/modules/availability/application/ports/room-inventory.js';
import { NotFoundError } from '../../src/shared/application/errors.js';
import { BookingEngineError, type AvailabilityResult, type BookingEngineGateway } from '../../src/shared/booking-engine/booking-engine.gateway.js';
import { DomainValidationError, Money, tenantId } from '../../src/shared/kernel/index.js';

const CAT = '11111111-1111-4111-8111-000000000001';
const inventory: ResortInventory = {
  tenantId: tenantId('00000000-0000-4000-8000-000000000001'), resortId: '33333333-3333-4333-8333-333333333333', slug: 'r', currency: 'BRL',
  timezone: 'America/Sao_Paulo', poiIds: ['spa'], categories: [{ id: CAT, boardTypes: ['breakfast'] }],
  rooms: [{ roomId: 'r1', number: 'A-101', categoryId: CAT, floorLevel: 1, view: 'garden', accessible: false, petFriendly: false, walkingMinutes: { spa: 1 } }],
};
const quote = (amount: number): AvailabilityResult => ({
  currency: 'BRL', quotedAt: new Date('2026-12-07T10:00:00Z'),
  categories: [{ categoryId: CAT, availableRoomIds: ['r1'], rates: [{ boardType: 'breakfast', nightly: [Money.of(amount, 'BRL')], total: Money.of(amount, 'BRL') }] }],
});
const input = { checkIn: '2027-01-10', checkOut: '2027-01-11', occupancy: { adults: 2 } };

function setup(searchImpl: BookingEngineGateway['searchAvailability']) {
  let now = new Date('2026-12-07T12:00:00Z').getTime();
  const engine: BookingEngineGateway = {
    searchAvailability: vi.fn(searchImpl),
    buildCheckoutLink: vi.fn(),
    capabilities: () => ({ exactRoomSupported: true, childAgesSupported: true, boardTypesSupported: true }),
  };
  const cache = new InMemoryAvailabilityCache({ ttlMs: 60_000, staleTtlMs: 600_000, now: () => now });
  const useCase = new SearchAvailability(
    { forResort: async (slug) => { if (slug !== 'r') throw new NotFoundError('Resort', slug); return inventory; } },
    engine,
    cache,
    { forResort: async () => ({ active: false, fee: null }) },
    { now: () => new Date(now) },
  );
  return { useCase, engine, advance: (ms: number) => { now += ms; } };
}

describe('SearchAvailability', () => {
  it('validates before calling the engine', async () => {
    const { useCase, engine } = setup(async () => quote(100));
    await expect(useCase.execute('r', { ...input, occupancy: { adults: 2, childrenAges: [18] } })).rejects.toBeInstanceOf(DomainValidationError);
    await expect(useCase.execute('r', { ...input, checkIn: '2026-12-01', checkOut: '2026-12-02' })).rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'CHECKIN_IN_PAST' })] });
    expect(engine.searchAvailability).not.toHaveBeenCalled();
  });

  it('serves fresh results from cache without calling the engine again', async () => {
    const { useCase, engine } = setup(async () => quote(100));
    await useCase.execute('r', input);
    const second = await useCase.execute('r', { ...input, filters: { near: ['spa'] } });
    expect(engine.searchAvailability).toHaveBeenCalledTimes(1);
    expect(second.stale).toBe(false);
    expect(second.rooms[0]).toMatchObject({ matchesFilters: true, exactRoomSelectable: false });
  });

  it('falls back to the cached price marked stale when the engine fails', async () => {
    let fail = false;
    const { useCase, advance } = setup(async () => {
      if (fail) throw new BookingEngineError('unavailable', 'down');
      return quote(100);
    });
    await useCase.execute('r', input);
    advance(120_000);
    fail = true;
    const res = await useCase.execute('r', input);
    expect(res.stale).toBe(true);
    expect(res.categories[0]!.fromNightly).toEqual({ amount: 100, currency: 'BRL' });
  });

  it('rethrows when the engine fails and nothing usable is cached (no invented price)', async () => {
    const { useCase, advance } = setup(async () => { throw new BookingEngineError('timeout', 'slow'); });
    await expect(useCase.execute('r', input)).rejects.toMatchObject({ failure: 'timeout' });
    advance(1);
    await expect(useCase.execute('r', input)).rejects.toBeInstanceOf(BookingEngineError);
  });

  it('drops cache entries past the stale window', async () => {
    let fail = false;
    const { useCase, advance } = setup(async () => {
      if (fail) throw new BookingEngineError('unavailable', 'down');
      return quote(100);
    });
    await useCase.execute('r', input);
    advance(700_000);
    fail = true;
    await expect(useCase.execute('r', input)).rejects.toBeInstanceOf(BookingEngineError);
  });

  it('propagates unknown resort as NotFoundError', async () => {
    const { useCase } = setup(async () => quote(100));
    await expect(useCase.execute('x', input)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('InMemoryAvailabilityCache', () => {
  it('evicts the oldest entry and isolates namespaces and tenants', async () => {
    let ns = '';
    const cache = new InMemoryAvailabilityCache({ ttlMs: 10, staleTtlMs: 20, maxEntries: 2, now: () => 0, namespace: () => ns });
    await cache.set('t1:a', quote(1));
    await cache.set('t1:b', quote(2));
    await cache.set('t2:c', quote(3));
    expect(await cache.get('t1:a')).toBeNull();
    ns = 'down';
    expect(await cache.get('t1:b')).toBeNull();
    ns = '';
    cache.invalidateTenant('t1');
    expect(await cache.get('t1:b')).toBeNull();
    expect(await cache.get('t2:c')).not.toBeNull();
  });
});
