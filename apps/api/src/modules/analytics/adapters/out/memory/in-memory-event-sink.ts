import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { FunnelReader } from '../../../application/ports/funnel-reader.js';
import type { AnalyticsEventSink } from '../../../application/ports/event-sink.js';
import type { AnalyticsEvent } from '../../../domain/analytics-event.js';

export class InMemoryEventSink implements AnalyticsEventSink, FunnelReader {
  private readonly byTenant = new Map<string, Map<string, AnalyticsEvent>>();

  async append(tenantId: TenantId, events: readonly AnalyticsEvent[]): Promise<void> {
    const store = this.byTenant.get(tenantId) ?? new Map<string, AnalyticsEvent>();
    for (const e of events) store.set(e.props.eventId, e);
    this.byTenant.set(tenantId, store);
  }

  async sessionsByEvent(tenantId: TenantId, from: Date, to: Date): Promise<ReadonlyMap<string, number>> {
    const sessions = new Map<string, Set<string>>();
    for (const { props } of this.byTenant.get(tenantId)?.values() ?? []) {
      const at = Date.parse(props.occurredAt);
      if (at >= from.getTime() && at < to.getTime()) sessions.set(props.name, (sessions.get(props.name) ?? new Set()).add(props.sessionId));
    }
    return new Map([...sessions].map(([name, ids]) => [name, ids.size]));
  }

  count(tenantId: TenantId): number {
    return this.byTenant.get(tenantId)?.size ?? 0;
  }
}
