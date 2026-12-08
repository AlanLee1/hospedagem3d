import type { TenantId } from '../../../shared/kernel/index.js';
import type { ExactRoomPolicyRepository } from './ports/exact-room-policy-repository.js';

export interface ExactRoomPolicyDto {
  readonly active: boolean;
  readonly fee: { readonly amount: number; readonly currency: string } | null;
}

/** Public application service of `booking-handoff`. */
export class GetExactRoomPolicy {
  constructor(private readonly policies: ExactRoomPolicyRepository) {}

  async execute(tenantId: TenantId, resortId: string): Promise<ExactRoomPolicyDto> {
    const policy = await this.policies.forResort(tenantId, resortId);
    return { active: policy.active, fee: policy.fee ? policy.fee.toJSON() : null };
  }
}
