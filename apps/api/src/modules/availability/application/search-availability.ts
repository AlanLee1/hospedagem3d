import type { Clock } from '../../../shared/application/clock.js';
import {
  BookingEngineError,
  type AvailabilityResult,
  type BookingEngineGateway,
  type ResortRef,
} from '../../../shared/booking-engine/booking-engine.gateway.js';
import { CalendarDate, type Money } from '../../../shared/kernel/index.js';
import { assembleAvailability } from '../domain/assemble-availability.js';
import { NEAR_THRESHOLD_MINUTES } from '../domain/availability-filters.js';
import { StaySearch, type StaySearchInput } from '../domain/stay-search.js';
import type { AvailabilityCache } from './ports/availability-cache.js';
import type { ExactRoomPolicyPort, ExactRoomPolicyView } from './ports/exact-room-policy.js';
import type { RoomInventoryPort } from './ports/room-inventory.js';

type MoneyJson = { amount: number; currency: string };
const json = (m: Money): MoneyJson => m.toJSON();
const jsonOrNull = (m: Money | null): MoneyJson | null => (m ? m.toJSON() : null);

/** Mirrors C3 `AvailabilitySearchResult`. */
export interface AvailabilitySearchResultDto {
  resortId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  occupancy: { adults: number; childrenAges: number[] };
  currency: string;
  stale: boolean;
  quotedAt: string;
  nearThresholdMinutes: number;
  exactRoomPolicy: ExactRoomPolicyView;
  categories: Array<{
    categoryId: string;
    available: boolean;
    availableRooms: number;
    matchingRooms: number;
    offers: Array<{ boardType: string; nightlyFrom: MoneyJson; nightlyAverage: MoneyJson; total: MoneyJson }>;
    fromNightly: MoneyJson | null;
    fromTotal: MoneyJson | null;
    unavailableReason?: 'sold-out' | 'occupancy-exceeded';
  }>;
  rooms: Array<{ roomId: string; number: string; categoryId: string; available: boolean; matchesFilters: boolean; exactRoomSelectable: boolean }>;
}

/**
 * SearchAvailability: validates the search, asks the engine (through the cache), and combines
 * the quote with the room inventory and filters. On engine failure it serves the last cached
 * quote marked `stale`, or rethrows. It never produces a price the engine did not give.
 */
export class SearchAvailability {
  constructor(
    private readonly inventory: RoomInventoryPort,
    private readonly engine: BookingEngineGateway,
    private readonly cache: AvailabilityCache,
    private readonly exactRoomPolicy: ExactRoomPolicyPort,
    private readonly clock: Clock,
  ) {}

  async execute(slug: string, input: StaySearchInput): Promise<AvailabilitySearchResultDto> {
    const resort = await this.inventory.forResort(slug);
    const search = StaySearch.create(input, new Set(resort.poiIds));
    search.stay.assertNotInPast(CalendarDate.today(this.clock.now(), resort.timezone));

    const ref: ResortRef = { tenantId: resort.tenantId, resortId: resort.resortId, slug: resort.slug, currency: resort.currency };
    const { result, stale } = await this.quote(ref, search);
    const policy = await this.exactRoomPolicy.forResort(resort.tenantId, resort.resortId);
    const exactRoomAllowed = policy.active && this.engine.capabilities(ref).exactRoomSupported;

    const view = assembleAvailability({
      categories: resort.categories,
      rooms: resort.rooms,
      quotes: result.categories,
      filters: search.filters,
      nights: search.stay.nights,
      exactRoomAllowed,
    });

    return {
      resortId: resort.resortId,
      checkIn: search.stay.checkIn.toString(),
      checkOut: search.stay.checkOut.toString(),
      nights: search.stay.nights,
      occupancy: search.occupancy.toJSON(),
      currency: result.currency,
      stale,
      quotedAt: result.quotedAt.toISOString(),
      nearThresholdMinutes: NEAR_THRESHOLD_MINUTES,
      exactRoomPolicy: policy,
      categories: view.categories.map((c) => ({
        categoryId: c.categoryId,
        available: c.available,
        availableRooms: c.availableRooms,
        matchingRooms: c.matchingRooms,
        offers: c.offers.map((o) => ({ boardType: o.boardType, nightlyFrom: json(o.nightlyFrom), nightlyAverage: json(o.nightlyAverage), total: json(o.total) })),
        fromNightly: jsonOrNull(c.fromNightly),
        fromTotal: jsonOrNull(c.fromTotal),
        ...(c.unavailableReason ? { unavailableReason: c.unavailableReason } : {}),
      })),
      rooms: view.rooms.map((r) => ({ ...r })),
    };
  }

  private async quote(ref: ResortRef, search: StaySearch): Promise<{ result: AvailabilityResult; stale: boolean }> {
    const key = `${ref.tenantId}:${ref.resortId}:${search.stay.key()}:${search.occupancy.key()}`;
    const cached = await this.cache.get(key);
    if (cached?.fresh) return { result: cached.result, stale: false };
    try {
      const result = await this.engine.searchAvailability(ref, { stay: search.stay, occupancy: search.occupancy });
      await this.cache.set(key, result);
      return { result, stale: false };
    } catch (error) {
      if (error instanceof BookingEngineError && cached) return { result: cached.result, stale: true };
      throw error;
    }
  }
}
