import { describe, expect, it, vi } from 'vitest';
import { RedisAvailabilityCache } from '../../src/modules/availability/index.js';
import type { KeyValueCache } from '../../src/shared/cache/redis.js';
import { Money } from '../../src/shared/kernel/index.js';

const money = (n: number) => Money.of(n, 'BRL');
const result = {
  currency: 'BRL',
  quotedAt: new Date('2026-12-07T15:00:00Z'),
  categories: [{ categoryId: 'c', availableRoomIds: ['r'], rates: [{ boardType: 'breakfast' as const, nightly: [money(100), money(200)], total: money(300) }] }],
};

function memoryStore(): KeyValueCache {
  const data = new Map<string, string>();
  return { get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v) };
}

describe('Redis availability cache', () => {
  it('round-trips prices as Money and ages from fresh to stale to gone', async () => {
    let now = 0;
    const cache = new RedisAvailabilityCache(memoryStore(), { ttlMs: 10, staleTtlMs: 100, now: () => now });
    await cache.set('k', result);
    expect(await cache.get('k')).toEqual({ result, fresh: true });
    now = 50;
    expect((await cache.get('k'))?.fresh).toBe(false);
    now = 101;
    expect(await cache.get('k')).toBeNull();
  });

  it('treats a broken cache as a miss and reports it', async () => {
    const down = async () => {
      throw new Error('down');
    };
    const onError = vi.fn();
    const cache = new RedisAvailabilityCache({ get: down, set: down }, { ttlMs: 10, staleTtlMs: 100, onError });
    expect(await cache.get('k')).toBeNull();
    await cache.set('k', result);
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
