import type { TenantId } from '../../../../shared/kernel/index.js';

/** Aggregates over the tenant's anonymous events. Only counts leave the store. */
export interface FunnelReader {
  /** Distinct sessions per event name with `from <= occurredAt < to`. */
  sessionsByEvent(tenantId: TenantId, from: Date, to: Date): Promise<ReadonlyMap<string, number>>;
}
