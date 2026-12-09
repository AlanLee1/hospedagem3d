import type { BoardType } from '../../kernel/index.js';
import { type CalendarDate } from '../../kernel/index.js';
import type { SeedRatePlan } from '../../../seed/types.js';

/**
 * Deterministic pricing of the fake engine (illustrative, not a business rule of the SaaS).
 * Published so QA can compute expected totals without calling the engine:
 *
 *   room(d)   = roundToReal(baseNightly × season(d))
 *     season  = (120 % on Friday and Saturday nights, else 100 %)
 *             × (115 % in January, July and December, else 100 %)
 *     roundToReal = nearest multiple of 100 cents, exact halves rounded up
 *   extras(d) = extraAdultNightly × max(0, adults − 2)
 *             + Σ children: age 0–5 → 0; 6–11 → childNightly; 12–17 → extraAdultNightly
 *   board(d)  = supplement[board] × adults + halfUp(supplement[board] / 2) × children aged 6–17
 *               (breakfast has supplement 0; a board without supplement is not offered,
 *                except breakfast)
 *   nightly(d) = room(d) + extras(d) + board(d);  total = Σ nightly(d)
 *
 * Integer arithmetic only: no floating-point factor ever touches an amount.
 */

/** Season factor in ten-thousandths: 10000, 11500, 12000 or 13800 (both). */
export function seasonFactor(night: CalendarDate): number {
  const weekday = night.dayOfWeek();
  const weekendPercent = weekday === 5 || weekday === 6 ? 120 : 100;
  const highPercent = [1, 7, 12].includes(night.month()) ? 115 : 100;
  return weekendPercent * highPercent;
}

/** Integer division of non-negative integers, rounding halves up. */
export function divideHalfUp(dividend: number, divisor: number): number {
  const doubled = 2 * dividend + divisor;
  return (doubled - (doubled % (2 * divisor))) / (2 * divisor);
}

/** Room price of one night: base × factor (ten-thousandths), rounded to whole reais (100 cents). */
export function roomNightPrice(baseNightly: number, night: CalendarDate): number {
  return divideHalfUp(baseNightly * seasonFactor(night), 10_000 * 100) * 100;
}

export function offeredBoards(plan: SeedRatePlan, categoryBoards: readonly BoardType[]): BoardType[] {
  return categoryBoards.filter((b) => b === 'breakfast' || plan.boardSupplement[b] !== undefined);
}

export function nightlyPrice(
  plan: SeedRatePlan,
  board: BoardType,
  night: CalendarDate,
  adults: number,
  childrenAges: readonly number[],
): number {
  const room = roomNightPrice(plan.baseNightly, night);
  const extraAdults = Math.max(0, adults - 2) * plan.extraAdultNightly;
  const children = childrenAges.reduce((sum, age) => {
    if (age <= 5) return sum;
    return sum + (age <= 11 ? plan.childNightly : plan.extraAdultNightly);
  }, 0);
  const supplement = board === 'breakfast' ? 0 : (plan.boardSupplement[board] ?? 0);
  const payingChildren = childrenAges.filter((age) => age >= 6).length;
  const boardCost = supplement * adults + divideHalfUp(supplement, 2) * payingChildren;
  return room + extraAdults + children + boardCost;
}

/** FNV-1a 32-bit: stable hash for deterministic "already booked" room-nights. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function isRoomNightBooked(roomId: string, night: CalendarDate, occupancyPercent: number): boolean {
  return fnv1a(`${roomId}|${night.toString()}`) % 100 < occupancyPercent;
}
