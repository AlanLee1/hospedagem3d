import type { TenantId } from '../../../../shared/kernel/index.js';
import type { InventoryCategory, InventoryRoom } from '../../domain/inventory-room.js';

export interface ResortInventory {
  readonly tenantId: TenantId;
  readonly resortId: string;
  readonly slug: string;
  readonly currency: string;
  readonly timezone: string;
  readonly poiIds: readonly string[];
  readonly categories: readonly InventoryCategory[];
  readonly rooms: readonly InventoryRoom[];
}

/** Rooms of a resort by public slug. Throws NotFoundError for unknown or inactive tenants. */
export interface RoomInventoryPort {
  forResort(slug: string): Promise<ResortInventory>;
}
