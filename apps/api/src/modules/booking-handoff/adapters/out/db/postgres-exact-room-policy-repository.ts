import type { Database } from '../../../../../shared/db/postgres.js';
import { Money, type TenantId } from '../../../../../shared/kernel/index.js';
import type { ExactRoomPolicyStore } from '../../../application/ports/exact-room-policy-repository.js';
import { ExactRoomPolicy } from '../../../domain/exact-room-policy.js';

export class PostgresExactRoomPolicyRepository implements ExactRoomPolicyStore {
  constructor(private readonly db: Database) {}

  async save(tenantId: TenantId, resortId: string, policy: ExactRoomPolicy): Promise<void> {
    await this.db.withTenant(tenantId, (c) =>
      c.query(
        `INSERT INTO exact_room_policies (tenant_id, resort_id, active, fee_amount, fee_currency) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (resort_id) DO UPDATE SET active = $3, fee_amount = $4, fee_currency = $5`,
        [tenantId, resortId, policy.active, policy.fee?.amount ?? null, policy.fee?.currency ?? null],
      ),
    );
  }

  async forResort(tenantId: TenantId, resortId: string): Promise<ExactRoomPolicy> {
    const { rows } = await this.db.withTenant(tenantId, (c) =>
      c.query<{ active: boolean; fee_amount: number | null; fee_currency: string | null }>(
        'SELECT active, fee_amount, fee_currency FROM exact_room_policies WHERE tenant_id = $1 AND resort_id = $2',
        [tenantId, resortId],
      ),
    );
    const row = rows[0];
    if (!row) return ExactRoomPolicy.inactive();
    const fee = row.fee_amount !== null && row.fee_currency !== null ? Money.of(row.fee_amount, row.fee_currency) : null;
    return ExactRoomPolicy.create(row.active, fee);
  }
}
