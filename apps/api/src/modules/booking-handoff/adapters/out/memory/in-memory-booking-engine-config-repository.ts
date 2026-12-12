import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { BookingEngineConfigRepository, StoredEngineConfig } from '../../../application/ports/booking-engine-ports.js';

export class InMemoryBookingEngineConfigRepository implements BookingEngineConfigRepository {
  private readonly configs = new Map<string, StoredEngineConfig>();

  async find(tenantId: TenantId, resortId: string): Promise<StoredEngineConfig | null> {
    return this.configs.get(`${tenantId}:${resortId}`) ?? null;
  }

  async save(tenantId: TenantId, resortId: string, config: StoredEngineConfig): Promise<void> {
    this.configs.set(`${tenantId}:${resortId}`, config);
  }
}
