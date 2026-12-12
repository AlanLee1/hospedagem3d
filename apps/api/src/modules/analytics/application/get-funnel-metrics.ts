import { CalendarDate, DomainValidationError, type TenantId } from '../../../shared/kernel/index.js';
import type { FunnelReader } from './ports/funnel-reader.js';

/** Funnel stages in the order the guest goes through them (C9 event names). */
export const FUNNEL_EVENTS = ['scene_loaded', 'filter_changed', 'room_viewed', 'tour_opened', 'compare_opened', 'exact_room_chosen', 'share_link_created', 'handoff_started'] as const;
export const MAX_RANGE_DAYS = 366;

export interface FunnelMetrics {
  readonly from: string;
  readonly to: string;
  readonly steps: ReadonlyArray<{ readonly event: string; readonly sessions: number }>;
}

/** `GetFunnelMetrics`: distinct anonymous sessions per stage, days `from..to` inclusive (UTC). No personal data. */
export class GetFunnelMetrics {
  constructor(private readonly reader: FunnelReader) {}

  async execute(tenantId: TenantId, from: string, to: string): Promise<FunnelMetrics> {
    let start: CalendarDate | undefined;
    let end: CalendarDate | undefined;
    const issues: Array<{ code: string; message: string; pointer: string }> = [];
    try {
      start = CalendarDate.parse(from);
    } catch {
      issues.push({ code: 'DATE_INVALID', message: 'from deve ser uma data AAAA-MM-DD.', pointer: '/from' });
    }
    try {
      end = CalendarDate.parse(to);
    } catch {
      issues.push({ code: 'DATE_INVALID', message: 'to deve ser uma data AAAA-MM-DD.', pointer: '/to' });
    }
    if (start && end) {
      if (end.isBefore(start)) issues.push({ code: 'RANGE_INVALID', message: 'to não pode ser anterior a from.', pointer: '/to' });
      else if (start.daysUntil(end) + 1 > MAX_RANGE_DAYS) issues.push({ code: 'RANGE_TOO_LONG', message: `O período máximo é de ${MAX_RANGE_DAYS} dias.`, pointer: '/to' });
    }
    if (issues.length > 0 || !start || !end) throw new DomainValidationError(issues);
    const counts = await this.reader.sessionsByEvent(tenantId, new Date(`${from}T00:00:00.000Z`), new Date(`${end.addDays(1).toString()}T00:00:00.000Z`));
    return { from, to, steps: FUNNEL_EVENTS.map((event) => ({ event, sessions: counts.get(event) ?? 0 })) };
  }
}
