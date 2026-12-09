import type { AvailabilityResult } from '../../../../../shared/booking-engine/booking-engine.gateway.js';
import type { KeyValueCache } from '../../../../../shared/cache/redis.js';
import { Money, type BoardType } from '../../../../../shared/kernel/index.js';
import type { AvailabilityCache, CachedAvailability } from '../../../application/ports/availability-cache.js';

export interface RedisCacheOptions {
  readonly ttlMs: number;
  readonly staleTtlMs: number;
  readonly now?: () => number;
  /** Same role as in the in-memory cache: one cache per fake-engine scenario in test mode. */
  readonly namespace?: () => string;
  readonly onError?: (error: unknown) => void;
}

interface StoredResult {
  storedAt: number;
  currency: string;
  quotedAt: string;
  categories: Array<{
    categoryId: string;
    availableRoomIds: string[];
    rates: Array<{ boardType: BoardType; nightly: number[]; total: number }>;
  }>;
}

function serialize(result: AvailabilityResult, storedAt: number): string {
  const stored: StoredResult = {
    storedAt,
    currency: result.currency,
    quotedAt: result.quotedAt.toISOString(),
    categories: result.categories.map((c) => ({
      categoryId: c.categoryId,
      availableRoomIds: [...c.availableRoomIds],
      rates: c.rates.map((r) => ({ boardType: r.boardType, nightly: r.nightly.map((m) => m.amount), total: r.total.amount })),
    })),
  };
  return JSON.stringify(stored);
}

function deserialize(stored: StoredResult): AvailabilityResult {
  const money = (amount: number) => Money.of(amount, stored.currency);
  return {
    currency: stored.currency,
    quotedAt: new Date(stored.quotedAt),
    categories: stored.categories.map((c) => ({
      categoryId: c.categoryId,
      availableRoomIds: c.availableRoomIds,
      rates: c.rates.map((r) => ({ boardType: r.boardType, nightly: r.nightly.map(money), total: money(r.total) })),
    })),
  };
}

/**
 * Shared cache (no state in the API process). A cache failure is reported and treated as a
 * miss: the search still goes to the engine.
 */
export class RedisAvailabilityCache implements AvailabilityCache {
  private readonly now: () => number;

  constructor(
    private readonly store: KeyValueCache,
    private readonly options: RedisCacheOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  async get(key: string): Promise<CachedAvailability | null> {
    try {
      const raw = await this.store.get(this.fullKey(key));
      if (raw === null) return null;
      const stored = JSON.parse(raw) as StoredResult;
      const age = this.now() - stored.storedAt;
      if (age > this.options.staleTtlMs) return null;
      return { result: deserialize(stored), fresh: age <= this.options.ttlMs };
    } catch (error) {
      this.options.onError?.(error);
      return null;
    }
  }

  async set(key: string, result: AvailabilityResult): Promise<void> {
    try {
      const ttl = Math.max(this.options.ttlMs, this.options.staleTtlMs);
      if (ttl > 0) await this.store.set(this.fullKey(key), serialize(result, this.now()), ttl);
    } catch (error) {
      this.options.onError?.(error);
    }
  }

  private fullKey(key: string): string {
    const ns = this.options.namespace?.() ?? '';
    return ns ? `availability:${ns}|${key}` : `availability:${key}`;
  }
}
