import type { AvailabilityResult } from '../../../../shared/booking-engine/booking-engine.gateway.js';

export interface CachedAvailability {
  readonly result: AvailabilityResult;
  /** false = older than the fresh TTL; usable only as a stale fallback when the engine fails. */
  readonly fresh: boolean;
}

/** Key: tenant + resort + dates + occupancy (filters are applied after the cache). */
export interface AvailabilityCache {
  get(key: string): Promise<CachedAvailability | null>;
  set(key: string, result: AvailabilityResult): Promise<void>;
}
