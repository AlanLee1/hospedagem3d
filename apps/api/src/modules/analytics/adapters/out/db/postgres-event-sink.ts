import type { Database } from '../../../../../shared/db/postgres.js';
import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { AnalyticsEventSink } from '../../../application/ports/event-sink.js';
import type { AnalyticsEvent } from '../../../domain/analytics-event.js';

export class PostgresEventSink implements AnalyticsEventSink {
  constructor(private readonly db: Database) {}

  async append(tenantId: TenantId, events: readonly AnalyticsEvent[]): Promise<void> {
    await this.db.withTenant(tenantId, async (c) => {
      for (const { props } of events) {
        await c.query(
          `INSERT INTO analytics_events (tenant_id, event_id, name, occurred_at, session_id, properties)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (tenant_id, event_id) DO NOTHING`,
          [tenantId, props.eventId, props.name, props.occurredAt, props.sessionId, JSON.stringify(props.properties)],
        );
      }
    });
  }
}
