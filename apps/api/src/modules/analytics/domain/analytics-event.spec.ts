import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../../shared/kernel/index.js';
import { AnalyticsEvent, type AnalyticsEventProps } from './analytics-event.js';

const props = (over: Partial<AnalyticsEventProps> = {}): AnalyticsEventProps => ({
  eventId: '5b8a3f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b', name: 'poi_focused', occurredAt: '2027-01-10T12:00:00Z',
  sessionId: '6c9b4a1f-2d3e-4f5a-9b0c-1d2e3f4a5b6c', properties: { poiId: 'water-park' }, ...over,
});
const codes = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues.map((i) => i.code);
    throw e;
  }
  return [];
};

describe('AnalyticsEvent (LGPD guard)', () => {
  it('accepts an anonymous event', () => {
    expect(AnalyticsEvent.create(props()).name).toBe('poi_focused');
  });
  it('rejects personal data in keys or values', () => {
    expect(codes(() => AnalyticsEvent.create(props({ properties: { email: 'x' } })))).toEqual(['EVENT_PII_FORBIDDEN']);
    expect(codes(() => AnalyticsEvent.create(props({ properties: { note: 'ana@example.test' } })))).toEqual(['EVENT_PII_FORBIDDEN']);
    expect(codes(() => AnalyticsEvent.create(props({ properties: { tags: ['+55 45 99999-0000'] } })))).toEqual(['EVENT_PII_FORBIDDEN']);
  });
  it('validates ids, name and time', () => {
    expect(codes(() => AnalyticsEvent.create(props({ eventId: '1', sessionId: 'joao', name: 'clicked', occurredAt: 'ontem' })))).toEqual([
      'EVENT_ID_INVALID', 'SESSION_ID_INVALID', 'EVENT_NAME_UNKNOWN', 'EVENT_TIME_INVALID',
    ]);
  });
});
