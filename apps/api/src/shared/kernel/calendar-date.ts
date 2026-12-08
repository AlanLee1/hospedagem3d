import { DomainValidationError } from './domain-error.js';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** A date without time (YYYY-MM-DD), in the resort's local calendar. */
export class CalendarDate {
  private constructor(private readonly epochDay: number) {}

  static parse(value: string): CalendarDate {
    const match = ISO_DATE.exec(value);
    if (!match) {
      throw DomainValidationError.single('DATE_INVALID', `Data inválida: "${value}". Use AAAA-MM-DD.`);
    }
    const [, y, m, d] = match;
    const ms = Date.UTC(Number(y), Number(m) - 1, Number(d));
    const back = new Date(ms);
    if (back.getUTCFullYear() !== Number(y) || back.getUTCMonth() !== Number(m) - 1 || back.getUTCDate() !== Number(d)) {
      throw DomainValidationError.single('DATE_INVALID', `Data inexistente: "${value}".`);
    }
    return new CalendarDate(ms / DAY_MS);
  }

  /** Calendar date of `instant` in the given IANA time zone. */
  static today(instant: Date, timeZone: string): CalendarDate {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
    return CalendarDate.parse(parts);
  }

  addDays(days: number): CalendarDate {
    return new CalendarDate(this.epochDay + days);
  }

  daysUntil(other: CalendarDate): number {
    return other.epochDay - this.epochDay;
  }

  isBefore(other: CalendarDate): boolean {
    return this.epochDay < other.epochDay;
  }

  equals(other: CalendarDate): boolean {
    return this.epochDay === other.epochDay;
  }

  /** 0 = Sunday … 6 = Saturday. */
  dayOfWeek(): number {
    return new Date(this.epochDay * DAY_MS).getUTCDay();
  }

  /** 1 = January … 12 = December. */
  month(): number {
    return new Date(this.epochDay * DAY_MS).getUTCMonth() + 1;
  }

  toString(): string {
    return new Date(this.epochDay * DAY_MS).toISOString().slice(0, 10);
  }

  toJSON(): string {
    return this.toString();
  }
}
