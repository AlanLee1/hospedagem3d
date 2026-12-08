import type { AvailabilityResult } from '../../../../../shared/booking-engine/booking-engine.gateway.js';
import type { AvailabilityCache, CachedAvailability } from '../../../application/ports/availability-cache.js';

export interface InMemoryCacheOptions {
  /** Fresh for this long (short: prices change). */
  readonly ttlMs: number;
  /** Kept as stale fallback for this long after storing. */
  readonly staleTtlMs: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
  /**
   * Optional key prefix taken per call. Used in test mode to keep one cache per fake-engine
   * scenario, so a cached `ok` answer never hides a `down` scenario.
   */
  readonly namespace?: () => string;
}

/** Stand-in for Redis. Same port; manual invalidation per tenant arrives with the panel (S5). */
export class InMemoryAvailabilityCache implements AvailabilityCache {
  private readonly entries = new Map<string, { result: AvailabilityResult; storedAt: number }>();
  private readonly now: () => number;

  constructor(private readonly options: InMemoryCacheOptions) {
    this.now = options.now ?? Date.now;
  }

  async get(key: string): Promise<CachedAvailability | null> {
    const fullKey = this.fullKey(key);
    const entry = this.entries.get(fullKey);
    if (!entry) return null;
    const age = this.now() - entry.storedAt;
    if (age > this.options.staleTtlMs) {
      this.entries.delete(fullKey);
      return null;
    }
    return { result: entry.result, fresh: age <= this.options.ttlMs };
  }

  async set(key: string, result: AvailabilityResult): Promise<void> {
    const fullKey = this.fullKey(key);
    this.entries.delete(fullKey);
    this.entries.set(fullKey, { result, storedAt: this.now() });
    const max = this.options.maxEntries ?? 10_000;
    while (this.entries.size > max) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.delete(oldest);
    }
  }

  invalidateTenant(tenantId: string): void {
    for (const key of [...this.entries.keys()]) if (key.includes(`${tenantId}:`)) this.entries.delete(key);
  }

  private fullKey(key: string): string {
    const ns = this.options.namespace?.() ?? '';
    return ns ? `${ns}|${key}` : key;
  }
}
