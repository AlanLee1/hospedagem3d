import type { LanguageTag } from '@resort3d/api-client';

/**
 * C9 events, shaped by contracts/analytics/events.schema.json (no personal data; random session id).
 * Sending in batches to POST /v1/events is S6; until then events are queued in memory and exposed
 * as window.__r3dAnalytics for tests (QA checks webgl_unavailable / scene_loaded / fallback_list_opened).
 */
export type AnalyticsName = 'scene_loaded' | 'poi_focused' | 'room_viewed' | 'fallback_list_opened' | 'webgl_unavailable' | 'share_link_created';

export interface AnalyticsEvent {
  eventId: string;
  name: AnalyticsName;
  occurredAt: string;
  sessionId: string;
  lang: LanguageTag;
  surface: 'page' | 'widget';
  device: { type: 'mobile' | 'tablet' | 'desktop'; viewportWidth?: number; webgl?: boolean };
  properties: Record<string, string | number | boolean>;
}

declare global {
  interface Window {
    __r3dAnalytics?: AnalyticsEvent[];
  }
}

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : '00000000-0000-4000-8000-000000000000'.replace(/0/g, () => Math.floor(Math.random() * 16).toString(16));

let sessionId: string | null = null;

export function track(name: AnalyticsName, lang: LanguageTag, properties: AnalyticsEvent['properties'], webgl?: boolean): AnalyticsEvent {
  sessionId ??= uuid();
  const width = typeof window === 'undefined' ? 0 : window.innerWidth;
  const event: AnalyticsEvent = {
    eventId: uuid(),
    name,
    occurredAt: new Date().toISOString(),
    sessionId,
    lang,
    surface: 'page',
    device: { type: width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop', viewportWidth: width, ...(webgl === undefined ? {} : { webgl }) },
    properties,
  };
  if (typeof window !== 'undefined') (window.__r3dAnalytics ??= []).push(event);
  return event;
}
