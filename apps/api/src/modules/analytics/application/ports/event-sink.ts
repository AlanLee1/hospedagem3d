import type { TenantId } from '../../../../shared/kernel/index.js';
import type { AnalyticsEvent } from '../../domain/analytics-event.js';

export interface AnalyticsEventSink {
  /** Idempotent by eventId. */
  append(tenantId: TenantId, events: readonly AnalyticsEvent[]): Promise<void>;
}
