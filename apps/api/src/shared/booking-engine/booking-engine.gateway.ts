import type { BoardType, DateRange, Money, Occupancy, TenantId } from '../kernel/index.js';

/**
 * C7 · BookingEngineGateway (port). Every call to a hotel booking engine goes through it.
 * Domain and use cases never import an engine SDK; adapters (FakeBookingEngine, real engines)
 * translate and validate the engine's data before it reaches the application.
 *
 * Frozen at 1.0.0 (F2). Incompatible changes require 2.0.0.
 * Changelog:
 * - 1.0.0: same surface as 0.1.0, now with the adapter obligations below stated and tested
 *   (examples: apps/api/test/contract/booking-engine-port.spec.ts).
 * - 0.1.0: `capabilities(resort)` (ADR-0005).
 *
 * Adapter obligations: every amount is a non-negative integer in minor units of `ResortRef.currency`;
 * `rates[].nightly` has one entry per night and adds up to `total`; failures are raised as
 * BookingEngineError and never carry or invent a price.
 */

export const BOOKING_ENGINE_PORT_VERSION = '1.0.0';

export interface ResortRef {
  readonly tenantId: TenantId;
  readonly resortId: string;
  readonly slug: string;
  readonly currency: string;
}

/** What the engine needs to quote a stay. Guest filters never reach the engine. */
export interface EngineStaySearch {
  readonly stay: DateRange;
  readonly occupancy: Occupancy;
}

export interface EngineRate {
  readonly boardType: BoardType;
  /** One price per night, in stay order. */
  readonly nightly: readonly Money[];
  readonly total: Money;
}

export interface EngineCategoryAvailability {
  readonly categoryId: string;
  /** Rooms free on every night of the stay (empty = sold out). */
  readonly availableRoomIds: readonly string[];
  readonly rates: readonly EngineRate[];
}

export interface AvailabilityResult {
  readonly currency: string;
  readonly quotedAt: Date;
  /** Only categories that can host the occupancy. A missing category means "does not fit". */
  readonly categories: readonly EngineCategoryAvailability[];
}

export interface EngineSelection {
  readonly categoryId: string;
  readonly boardType: BoardType;
  /** Only when the engine supports exact room and the resort policy is active. */
  readonly roomId?: string;
}

export interface CheckoutLink {
  readonly checkoutUrl: string;
  readonly expiresAt: Date;
}

export interface BookingEngineCapabilities {
  readonly exactRoomSupported: boolean;
  readonly childAgesSupported: boolean;
  readonly boardTypesSupported: boolean;
}

export interface EngineCallOptions {
  readonly signal?: AbortSignal;
}

export type BookingEngineFailure = 'unavailable' | 'timeout' | 'invalid-response';

/** The only error adapters may raise. Never carries a price. */
export class BookingEngineError extends Error {
  constructor(
    readonly failure: BookingEngineFailure,
    message: string,
  ) {
    super(message);
    this.name = 'BookingEngineError';
  }
}

export interface BookingEngineGateway {
  searchAvailability(resort: ResortRef, search: EngineStaySearch, options?: EngineCallOptions): Promise<AvailabilityResult>;
  buildCheckoutLink(resort: ResortRef, selection: EngineSelection, search: EngineStaySearch, options?: EngineCallOptions): Promise<CheckoutLink>;
  /** Per resort: each resort has its own engine configuration. */
  capabilities(resort: ResortRef): BookingEngineCapabilities;
}
