import type { Database } from '../../../../../shared/db/postgres.js';
import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { BookingEngineConfigRepository, StoredEngineConfig } from '../../../application/ports/booking-engine-ports.js';
import type { EngineProvider } from '../../../domain/booking-engine-config.js';

interface Row {
  provider: EngineProvider;
  settings: Record<string, unknown>;
  credentials_sealed: string | null;
  updated_at: Date;
}

export class PostgresBookingEngineConfigRepository implements BookingEngineConfigRepository {
  constructor(private readonly db: Database) {}

  async find(tenantId: TenantId, resortId: string): Promise<StoredEngineConfig | null> {
    const { rows } = await this.db.withTenant(tenantId, (c) =>
      c.query<Row>('SELECT provider, settings, credentials_sealed, updated_at FROM booking_engine_configs WHERE tenant_id = $1 AND resort_id = $2', [tenantId, resortId]),
    );
    const r = rows[0];
    return r ? { provider: r.provider, settings: r.settings, sealedCredentials: r.credentials_sealed, updatedAt: r.updated_at } : null;
  }

  async save(tenantId: TenantId, resortId: string, config: StoredEngineConfig): Promise<void> {
    await this.db.withTenant(tenantId, (c) =>
      c.query(
        `INSERT INTO booking_engine_configs (tenant_id, resort_id, provider, settings, credentials_sealed, updated_at) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (resort_id) DO UPDATE SET provider = $3, settings = $4, credentials_sealed = $5, updated_at = $6`,
        [tenantId, resortId, config.provider, JSON.stringify(config.settings), config.sealedCredentials, config.updatedAt],
      ),
    );
  }
}
