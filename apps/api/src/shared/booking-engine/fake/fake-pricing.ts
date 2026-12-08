import type { BoardType } from '../../kernel/index.js';
import { type CalendarDate } from '../../kernel/index.js';
import type { SeedRatePlan } from '../../../seed/types.js';

/**
 * Deterministic pricing of the fake engine (illustrative, not a business rule of the SaaS).
 * Published so QA can compute expected totals without calling the engine:
 *
 *   room(d)   = round100(baseNightly × season(d))
 *     season  = 1.20 on Friday and Saturday nights; × 1.15 in January, July and December
 *   extras(d) = extraAdultNightly × max(0, adults − 2)
 *             + Σ children: age 0–5 → 0; 6–11 → childNightly; 12–17 → extraAdultNightly
 *   board(d)  = supplement[board] × adults + round(supplement[board] / 2) × children aged 6–17
 *               (breakfast has supplement 0; a board without supplement is not offered,
 *                except breakfast)
 *   nightly(d) = room(d) + extras(d) + board(d);  total = Σ nightly(d)
 */
export function seasonFactor(night: CalendarDate): number {
  const weekday = night.dayOfWeek();
  const weekend = weekday === 5 || weekday === 6 ? 1.2 : 1;
  const high = [1, 7, 12].includes(night.month()) ? 1.15 : 1;
  return weekend * high;
}

const round100 = (cents: number) => Math.round(cents / 100) * 100;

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
  const room = round100(plan.baseNightly * seasonFactor(night));
  const extraAdults = Math.max(0, adults - 2) * plan.extraAdultNightly;
  const children = childrenAges.reduce((sum, age) => {
    if (age <= 5) return sum;
    return sum + (age <= 11 ? plan.childNightly : plan.extraAdultNightly);
  }, 0);
  const supplement = board === 'breakfast' ? 0 : (plan.boardSupplement[board] ?? 0);
  const payingChildren = childrenAges.filter((age) => age >= 6).length;
  const boardCost = supplement * adults + Math.round(supplement / 2) * payingChildren;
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
