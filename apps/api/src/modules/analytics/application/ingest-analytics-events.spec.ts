import { describe, expect, it } from 'vitest';
import { DomainValidationError, tenantId } from '../../../shared/kernel/index.js';
import type { AnalyticsEvent, AnalyticsEventProps } from '../domain/analytics-event.js';
import { IngestAnalyticsEvents, MAX_EVENTS_PER_BATCH } from './ingest-analytics-events.js';
import type { AnalyticsEventSink } from './ports/event-sink.js';

const TENANT = tenantId('00000000-0000-4000-8000-000000000001');

const event = (over: Partial<AnalyticsEventProps> = {}): AnalyticsEventProps => ({
  eventId: '5b8a3f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b',
  name: 'poi_focused',
  occurredAt: '2027-01-10T12:00:00.000Z',
  sessionId: '6c9b4a1f-2d3e-4f5a-9b0c-1d2e3f4a5b6c',
  properties: { poiId: 'water-park' },
  ...over,
});

function setup() {
  const appended: Array<{ tenant: string; events: readonly AnalyticsEvent[] }> = [];
  const sink: AnalyticsEventSink = {
    async append(tenant, events) {
      appended.push({ tenant, events });
    },
  };
  return { appended, useCase: new IngestAnalyticsEvents(sink) };
}

const failure = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(DomainValidationError);
  return (error as DomainValidationError).issues.map((i) => [i.code, i.pointer]);
};

describe('IngestAnalyticsEvents', () => {
  it('appends a valid batch to the sink of that tenant', async () => {
    const { appended, useCase } = setup();
    await expect(useCase.execute(TENANT, [event(), event({ name: 'tour_opened' })])).resolves.toEqual({ accepted: 2 });
    expect(appended).toHaveLength(1);
    expect(appended[0]!.tenant).toBe(TENANT);
    expect(appended[0]!.events.map((e) => e.name)).toEqual(['poi_focused', 'tour_opened']);
  });

  it.each([0, MAX_EVENTS_PER_BATCH + 1])('rejects a batch of %i events', async (size) => {
    const { appended, useCase } = setup();
    const issues = await failure(useCase.execute(TENANT, Array.from({ length: size }, () => event())));
    expect(issues).toContainEqual(['BATCH_SIZE_INVALID', '/events']);
    expect(appended).toEqual([]);
  });

  it('is all-or-nothing and points at the offending event', async () => {
    const { appended, useCase } = setup();
    const issues = await failure(useCase.execute(TENANT, [event(), event({ properties: { email: 'x' } })]));
    expect(issues).toEqual([['EVENT_PII_FORBIDDEN', '/events/1/properties/email']]);
    expect(appended).toEqual([]);
  });
});
