import type { BoardType, TenantId } from '../../../../shared/kernel/index.js';

/** Resort data the handoff needs (bridged from the catalog in the composition root). */
export interface HandoffResort {
  readonly tenantId: TenantId;
  readonly resortId: string;
  readonly slug: string;
  readonly currency: string;
  readonly timezone: string;
  readonly categories: ReadonlyArray<{ readonly id: string; readonly boardTypes: readonly BoardType[] }>;
  readonly rooms: ReadonlyArray<{ readonly roomId: string; readonly categoryId: string }>;
}

/** Throws NotFoundError for unknown or inactive tenants. */
export interface HandoffResortPort {
  forResort(slug: string): Promise<HandoffResort>;
}

export interface StayQuote {
  /** true = an old quote served because the engine failed. Never enough to send a guest to checkout. */
  readonly stale: boolean;
  readonly categories: ReadonlyArray<{ readonly categoryId: string; readonly available: boolean; readonly offers: ReadonlyArray<{ readonly boardType: string }> }>;
  readonly rooms: ReadonlyArray<{ readonly roomId: string; readonly available: boolean }>;
}

/** Current availability of the stay (the same quote the guest saw, through the cache). */
export interface StayQuotePort {
  forStay(slug: string, search: { checkIn: string; checkOut: string; occupancy: { adults: number; childrenAges: number[] } }): Promise<StayQuote>;
}
