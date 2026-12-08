import { IssueCollector, type TenantId } from '../../../shared/kernel/index.js';
import { AnalyticsEvent, type AnalyticsEventProps } from '../domain/analytics-event.js';
import type { AnalyticsEventSink } from './ports/event-sink.js';

export const MAX_EVENTS_PER_BATCH = 50;

/** IngestAnalyticsEvents (endpoint POST /v1/events arrives in S6). All-or-nothing per batch. */
export class IngestAnalyticsEvents {
  constructor(private readonly sink: AnalyticsEventSink) {}

  async execute(tenantId: TenantId, batch: readonly AnalyticsEventProps[]): Promise<{ accepted: number }> {
    const issues = new IssueCollector();
    if (batch.length === 0 || batch.length > MAX_EVENTS_PER_BATCH) {
      issues.add('BATCH_SIZE_INVALID', `Lote deve ter de 1 a ${MAX_EVENTS_PER_BATCH} eventos.`, '/events');
    }
    const events = batch.map((e, i) => issues.attempt(() => AnalyticsEvent.create(e), `/events/${i}`));
    issues.throwIfAny();
    await this.sink.append(tenantId, events as AnalyticsEvent[]);
    return { accepted: events.length };
  }
}
