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
  it('accepts the S4 events: handoff_started (counts, no ages) and share_link_created', () => {
    const handoff = { categoryId: '445f08b4-2448-5087-8713-7188a9dc1bbc', boardType: 'breakfast', nights: 4, adults: 2, children: 1, totalAmount: 120000 };
    expect(AnalyticsEvent.create(props({ name: 'handoff_started', properties: handoff })).name).toBe('handoff_started');
    expect(AnalyticsEvent.create(props({ name: 'share_link_created', properties: { channel: 'whatsapp' } })).name).toBe('share_link_created');
  });
  it('does not mistake a UUID of digits for a phone number (ids are not personal data)', () => {
    const digits = '12345678-2448-5087-8713-718812345678';
    expect(AnalyticsEvent.create(props({ name: 'room_viewed', properties: { roomId: digits, source: 'list' } })).name).toBe('room_viewed');
    expect(codes(() => AnalyticsEvent.create(props({ properties: { note: '2448-5087-8713-7188' } })))).toEqual(['EVENT_PII_FORBIDDEN']);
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
