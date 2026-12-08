import type { TenantId } from '../../../../shared/kernel/index.js';

export interface BookingInfo {
  readonly capabilities: { readonly exactRoomSupported: boolean; readonly childAgesSupported: boolean; readonly boardTypesSupported: boolean };
  readonly exactRoomPolicy: { readonly active: boolean; readonly fee: { readonly amount: number; readonly currency: string } | null };
}

/** Engine capabilities and exact-room policy of a resort (from the gateway and `booking-handoff`). */
export interface BookingInfoPort {
  forResort(resort: { tenantId: TenantId; resortId: string; slug: string; currency: string }): Promise<BookingInfo>;
}
