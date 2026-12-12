import type { SeedResort } from '../../../seed/types.js';
import { CalendarDate } from '../../kernel/index.js';
import { isRoomNightBooked, nightlyPrice, offeredBoards } from './fake-pricing.js';
import type { FakeScenario } from './fake-scenario.js';

/** Raw payloads, shaped like a third-party engine's JSON (snake_case, nullable prices). */
export interface RawRate {
  board: string;
  nights: Array<{ date: string; price: number | null }>;
  total: number | null;
}
export interface RawCategory {
  category_code: string;
  free_rooms: string[];
  rates: RawRate[];
}
export interface RawQuote {
  quoted_at: string;
  currency: string;
  categories: RawCategory[];
}
export interface RawSearchRequest {
  hotel_code: string;
  checkin: string;
  checkout: string;
  adults: number;
  children_ages: number[];
}

export class FakeEngineHttpError extends Error {
  constructor(readonly status: number) {
    super(`Fake engine HTTP ${status}`);
    this.name = 'FakeEngineHttpError';
  }
}

export interface FakeEngineServerOptions {
  /** Latency of every call in the `ok` scenario. */
  readonly latencyMs: number;
  /** Latency in the `slow` scenario (QA: 5 s). */
  readonly slowLatencyMs: number;
  /** Probability (0–1) of a random 503, on top of the scenario. */
  readonly failureRate: number;
  /** Scenario for the current call (default from env, or per request in test mode). */
  readonly scenario: () => FakeScenario;
  readonly random?: () => number;
  readonly now?: () => Date;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    }, { once: true });
  });
}

/**
 * Simulates the remote booking engine for the fictional resorts.
 * Deterministic: same resort, dates and occupancy → same rooms and prices.
 */
export class FakeEngineServer {
  private readonly hotels: Map<string, SeedResort>;
  private readonly random: () => number;
  private readonly now: () => Date;

  constructor(resorts: readonly SeedResort[], private readonly options: FakeEngineServerOptions) {
    this.hotels = new Map(resorts.map((r) => [r.id, r]));
    this.random = options.random ?? Math.random;
    this.now = options.now ?? (() => new Date());
  }

  hotel(hotelCode: string): SeedResort {
    const hotel = this.hotels.get(hotelCode);
    if (!hotel) throw new FakeEngineHttpError(404);
    return hotel;
  }

  async search(request: RawSearchRequest, signal?: AbortSignal): Promise<RawQuote> {
    const scenario = await this.beforeCall(signal);
    const hotel = this.hotel(request.hotel_code);
    const checkIn = CalendarDate.parse(request.checkin);
    const nights = Array.from({ length: checkIn.daysUntil(CalendarDate.parse(request.checkout)) }, (_, i) => checkIn.addDays(i));
    const guests = request.adults + request.children_ages.length;

    const categories: RawCategory[] = hotel.categories
      .filter((c) => request.adults <= c.maxAdults && request.children_ages.length <= c.maxChildren && guests <= c.maxGuests)
      .map((category) => {
        const plan = hotel.fakeEngine.rates[category.id];
        if (!plan) return null;
        const freeRooms =
          scenario === 'sold-out'
            ? []
            : hotel.rooms
                .filter((room) => room.categoryId === category.id)
                .filter((room) => nights.every((n) => !isRoomNightBooked(room.id, n, hotel.fakeEngine.occupancyPercent)))
                .map((room) => room.id);
        const rates: RawRate[] = freeRooms.length === 0 ? [] : offeredBoards(plan, category.boardTypes).map((board) => {
          const perNight = nights.map((n) => ({ date: n.toString(), price: nightlyPrice(plan, board, n, request.adults, request.children_ages) as number | null }));
          return { board, nights: perNight, total: perNight.reduce((sum, n) => sum + (n.price ?? 0), 0) as number | null };
        });
        return { category_code: category.id, free_rooms: freeRooms, rates };
      })
      .filter((c): c is RawCategory => c !== null);

    if (scenario === 'invalid') corrupt(categories);
    return { quoted_at: this.now().toISOString(), currency: hotel.currency, categories };
  }

  async checkoutLink(
    request: RawSearchRequest & { room_type: string; rate_plan: string; room?: string },
    signal?: AbortSignal,
  ): Promise<{ url: string; expires_at: string }> {
    const scenario = await this.beforeCall(signal);
    const hotel = this.hotel(request.hotel_code);
    // `invalid`: a broken engine hands back something that is not a usable link.
    if (scenario === 'invalid') return { url: '', expires_at: 'not-a-date' };
    const params = new URLSearchParams({
      checkin: request.checkin,
      checkout: request.checkout,
      adults: String(request.adults),
      children_ages: request.children_ages.join(','),
      room_type: request.room_type,
      rate_plan: request.rate_plan,
      ...(request.room ? { room: request.room } : {}),
    });
    const expires = new Date(this.now().getTime() + 30 * 60_000);
    return { url: `${hotel.fakeEngine.checkoutBaseUrl}/checkout?${params.toString()}`, expires_at: expires.toISOString() };
  }

  private async beforeCall(signal?: AbortSignal): Promise<FakeScenario> {
    const scenario = this.options.scenario();
    await delay(scenario === 'slow' ? this.options.slowLatencyMs : this.options.latencyMs, signal);
    if (scenario === 'down') throw new FakeEngineHttpError(503);
    if (this.options.failureRate > 0 && this.random() < this.options.failureRate) throw new FakeEngineHttpError(503);
    return scenario;
  }
}

/** `invalid` scenario: missing total and a negative nightly price, like a broken engine. */
function corrupt(categories: RawCategory[]): void {
  for (const category of categories) {
    const first = category.rates[0];
    if (!first) continue;
    first.total = null;
    if (first.nights[0]) first.nights[0].price = -1;
  }
}
