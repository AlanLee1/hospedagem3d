import { IssueCollector, isUuid } from '../../../shared/kernel/index.js';

/** C9 event names. */
export const EVENT_NAMES = [
  'scene_loaded', 'filter_changed', 'poi_focused', 'room_viewed', 'tour_opened', 'compare_opened',
  'exact_room_chosen', 'share_link_created', 'handoff_started', 'fallback_list_opened', 'webgl_unavailable',
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

const PII_KEY = /(name|nome|e-?mail|phone|telefone|cpf|rg|document|passport|passaporte|address|endereco)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE = /\+?\d[\d\s().-]{8,}\d/;

export type PropertyValue = string | number | boolean | readonly string[];

export interface AnalyticsEventProps {
  readonly eventId: string;
  readonly name: string;
  readonly occurredAt: string;
  readonly sessionId: string;
  readonly properties: Readonly<Record<string, PropertyValue>>;
}

/**
 * Anonymous usage event (LGPD). Defence in depth behind the C9 schema: rejects keys or values
 * that look like personal data, even if a future schema change lets them through.
 */
export class AnalyticsEvent {
  private constructor(readonly props: AnalyticsEventProps) {}

  static create(p: AnalyticsEventProps): AnalyticsEvent {
    const issues = new IssueCollector();
    if (!isUuid(p.eventId)) issues.add('EVENT_ID_INVALID', 'eventId deve ser UUID.', '/eventId');
    if (!isUuid(p.sessionId)) issues.add('SESSION_ID_INVALID', 'sessionId deve ser UUID anônimo.', '/sessionId');
    if (!(EVENT_NAMES as readonly string[]).includes(p.name)) issues.add('EVENT_NAME_UNKNOWN', `Evento desconhecido: "${p.name}".`, '/name');
    if (Number.isNaN(Date.parse(p.occurredAt))) issues.add('EVENT_TIME_INVALID', 'occurredAt deve ser data-hora ISO 8601.', '/occurredAt');
    for (const [key, value] of Object.entries(p.properties)) {
      if (PII_KEY.test(key)) issues.add('EVENT_PII_FORBIDDEN', `Propriedade com cara de dado pessoal: "${key}".`, `/properties/${key}`);
      // Ids (UUID v5 of categories and rooms) can hold 10+ digits in a row and look like a phone number.
      const texts = (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).filter((t) => !isUuid(t));
      if (texts.some((t) => EMAIL.test(t) || PHONE.test(t))) issues.add('EVENT_PII_FORBIDDEN', 'Valor parece e-mail ou telefone.', `/properties/${key}`);
    }
    issues.throwIfAny();
    return new AnalyticsEvent({ ...p, properties: { ...p.properties } });
  }

  get name(): EventName {
    return this.props.name as EventName;
  }
}
