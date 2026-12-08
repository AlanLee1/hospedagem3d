import { CalendarDate } from './calendar-date.js';
import { DomainValidationError, IssueCollector } from './domain-error.js';

export const MAX_STAY_NIGHTS = 30;

/** A stay: check-in strictly before check-out, at most MAX_STAY_NIGHTS nights. */
export class DateRange {
  private constructor(
    readonly checkIn: CalendarDate,
    readonly checkOut: CalendarDate,
  ) {}

  static create(checkIn: string, checkOut: string): DateRange {
    const issues = new IssueCollector();
    const start = issues.attempt(() => CalendarDate.parse(checkIn), '/checkIn');
    const end = issues.attempt(() => CalendarDate.parse(checkOut), '/checkOut');
    issues.throwIfAny();
    return DateRange.of(start as CalendarDate, end as CalendarDate);
  }

  static of(checkIn: CalendarDate, checkOut: CalendarDate): DateRange {
    if (!checkIn.isBefore(checkOut)) {
      throw DomainValidationError.single('CHECKOUT_NOT_AFTER_CHECKIN', 'O check-out deve ser depois do check-in.', '/checkOut');
    }
    const nights = checkIn.daysUntil(checkOut);
    if (nights > MAX_STAY_NIGHTS) {
      throw DomainValidationError.single('STAY_TOO_LONG', `A estadia pode ter no máximo ${MAX_STAY_NIGHTS} noites.`, '/checkOut');
    }
    return new DateRange(checkIn, checkOut);
  }

  get nights(): number {
    return this.checkIn.daysUntil(this.checkOut);
  }

  /** Each night of the stay, identified by its date (check-in … check-out − 1). */
  nightDates(): CalendarDate[] {
    return Array.from({ length: this.nights }, (_, i) => this.checkIn.addDays(i));
  }

  /** Rule for guest searches: the stay cannot start before `today`. */
  assertNotInPast(today: CalendarDate): void {
    if (this.checkIn.isBefore(today)) {
      throw DomainValidationError.single('CHECKIN_IN_PAST', 'O check-in não pode estar no passado.', '/checkIn');
    }
  }

  key(): string {
    return `${this.checkIn.toString()}_${this.checkOut.toString()}`;
  }
}
