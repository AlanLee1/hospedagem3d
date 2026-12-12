import type { Database } from '../../../../../shared/db/postgres.js';
import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { FunnelReader } from '../../../application/ports/funnel-reader.js';
import type { AnalyticsEventSink } from '../../../application/ports/event-sink.js';
import type { AnalyticsEvent } from '../../../domain/analytics-event.js';

export class PostgresEventSink implements AnalyticsEventSink, FunnelReader {
  constructor(private readonly db: Database) {}

  async sessionsByEvent(tenantId: TenantId, from: Date, to: Date): Promise<ReadonlyMap<string, number>> {
    const { rows } = await this.db.withTenant(tenantId, (c) =>
      c.query<{ name: string; sessions: number }>(
        'SELECT name, count(DISTINCT session_id)::int AS sessions FROM analytics_events WHERE tenant_id = $1 AND occurred_at >= $2 AND occurred_at < $3 GROUP BY name',
        [tenantId, from, to],
      ),
    );
    return new Map(rows.map((r) => [r.name, r.sessions]));
  }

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
