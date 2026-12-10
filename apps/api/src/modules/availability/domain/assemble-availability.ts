import { BOARD_TYPES, Money, type BoardType } from '../../../shared/kernel/index.js';
import type { AvailabilityFilters } from './availability-filters.js';
import type { InventoryCategory, InventoryRoom } from './inventory-room.js';

/** Engine quote for one category, already validated by the engine adapter. */
export interface CategoryQuote {
  readonly categoryId: string;
  readonly availableRoomIds: readonly string[];
  readonly rates: readonly { readonly boardType: BoardType; readonly nightly: readonly Money[]; readonly total: Money }[];
}

export interface BoardOfferView {
  readonly boardType: BoardType;
  readonly nightlyFrom: Money;
  readonly nightlyAverage: Money;
  readonly total: Money;
}

export interface CategoryAvailabilityView {
  readonly categoryId: string;
  readonly available: boolean;
  readonly availableRooms: number;
  readonly matchingRooms: number;
  readonly offers: readonly BoardOfferView[];
  readonly fromNightly: Money | null;
  readonly fromTotal: Money | null;
  readonly unavailableReason?: 'sold-out' | 'occupancy-exceeded';
}

export interface RoomAvailabilityView {
  readonly roomId: string;
  readonly number: string;
  readonly categoryId: string;
  readonly available: boolean;
  readonly matchesFilters: boolean;
  readonly exactRoomSelectable: boolean;
}

export interface AvailabilityView {
  readonly categories: readonly CategoryAvailabilityView[];
  readonly rooms: readonly RoomAvailabilityView[];
}

export interface AssembleInput {
  readonly categories: readonly InventoryCategory[];
  readonly rooms: readonly InventoryRoom[];
  /** Categories missing here could not host the occupancy. */
  readonly quotes: readonly CategoryQuote[];
  readonly filters: AvailabilityFilters;
  readonly nights: number;
  /** Exact-room policy active AND engine supports it. */
  readonly exactRoomAllowed: boolean;
}

/**
 * Combines inventory, engine quotes and filters into one view. Prices only ever come from
 * the quotes: a category without a quote has no price (null), never an estimated one.
 */
export function assembleAvailability(input: AssembleInput): AvailabilityView {
  const quotes = new Map(input.quotes.map((q) => [q.categoryId, q]));
  const roomViews: RoomAvailabilityView[] = [];
  const categoryViews: CategoryAvailabilityView[] = [];

  for (const category of input.categories) {
    const quote = quotes.get(category.id);
    const categoryRooms = input.rooms.filter((r) => r.categoryId === category.id);
    const free = new Set(quote?.availableRoomIds ?? []);
    const freeRooms = categoryRooms.filter((r) => free.has(r.roomId)).length;
    const sellableRates = quote ? quote.rates.filter((rate) => category.boardTypes.includes(rate.boardType)) : [];
    const sellable = freeRooms > 0 && sellableRates.length > 0;

    const offers: BoardOfferView[] = sellable
      ? sellableRates
          .filter((rate) => input.filters.acceptsBoard(rate.boardType))
          // Canonical board order, whatever order the engine answers in.
          .sort((a, b) => BOARD_TYPES.indexOf(a.boardType) - BOARD_TYPES.indexOf(b.boardType))
          .map((rate) => ({
            boardType: rate.boardType,
            nightlyFrom: Money.min(rate.nightly)!,
            nightlyAverage: rate.total.divideFloor(input.nights),
            total: rate.total,
          }))
      : [];
    const fromNightly = Money.min(offers.map((o) => o.nightlyFrom));
    const fromTotal = Money.min(offers.map((o) => o.total));
    // Board and price filters need prices; without an offer they cannot be satisfied.
    const priceAndBoardOk = !input.filters.hasPriceOrBoardFilter() || (offers.length > 0 && input.filters.acceptsNightlyFrom(fromNightly));

    let matchingRooms = 0;
    for (const room of categoryRooms) {
      const available = sellable && free.has(room.roomId);
      const matchesFilters = priceAndBoardOk && input.filters.matchesRoom(room);
      if (available && matchesFilters) matchingRooms++;
      roomViews.push({
        roomId: room.roomId,
        number: room.number,
        categoryId: room.categoryId,
        available,
        matchesFilters,
        exactRoomSelectable: available && input.exactRoomAllowed,
      });
    }

    categoryViews.push({
      categoryId: category.id,
      available: sellable,
      availableRooms: sellable ? freeRooms : 0,
      matchingRooms,
      offers,
      fromNightly,
      fromTotal,
      ...(sellable ? {} : { unavailableReason: quote ? ('sold-out' as const) : ('occupancy-exceeded' as const) }),
    });
  }
  return { categories: categoryViews, rooms: roomViews };
}
