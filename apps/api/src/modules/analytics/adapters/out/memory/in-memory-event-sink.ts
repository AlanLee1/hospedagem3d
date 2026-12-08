import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { AnalyticsEventSink } from '../../../application/ports/event-sink.js';
import type { AnalyticsEvent } from '../../../domain/analytics-event.js';

export class InMemoryEventSink implements AnalyticsEventSink {
  private readonly byTenant = new Map<string, Map<string, AnalyticsEvent>>();

  async append(tenantId: TenantId, events: readonly AnalyticsEvent[]): Promise<void> {
    const store = this.byTenant.get(tenantId) ?? new Map<string, AnalyticsEvent>();
    for (const e of events) store.set(e.props.eventId, e);
    this.byTenant.set(tenantId, store);
  }

  count(tenantId: TenantId): number {
    return this.byTenant.get(tenantId)?.size ?? 0;
  }
}
