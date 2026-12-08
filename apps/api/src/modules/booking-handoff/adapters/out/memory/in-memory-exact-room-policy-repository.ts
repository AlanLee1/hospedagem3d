import type { SeedResort } from '../../../../../seed/types.js';
import { Money, type TenantId } from '../../../../../shared/kernel/index.js';
import type { ExactRoomPolicyRepository } from '../../../application/ports/exact-room-policy-repository.js';
import { ExactRoomPolicy } from '../../../domain/exact-room-policy.js';

interface Entry {
  readonly tenantId: string;
  readonly resortId: string;
  readonly policy: ExactRoomPolicy;
}

export function exactRoomPolicyFromSeed(resort: SeedResort): Entry {
  const { active, feeAmount } = resort.exactRoomPolicy;
  return {
    tenantId: resort.tenantId,
    resortId: resort.id,
    policy: ExactRoomPolicy.create(active, feeAmount === null ? null : Money.of(feeAmount, resort.currency)),
  };
}

export class InMemoryExactRoomPolicyRepository implements ExactRoomPolicyRepository {
  constructor(private readonly entries: readonly Entry[]) {}

  async forResort(tenantId: TenantId, resortId: string): Promise<ExactRoomPolicy> {
    return this.entries.find((e) => e.tenantId === tenantId && e.resortId === resortId)?.policy ?? ExactRoomPolicy.inactive();
  }
}
