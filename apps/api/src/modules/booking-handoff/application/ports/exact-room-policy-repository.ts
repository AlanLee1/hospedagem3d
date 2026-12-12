import type { TenantId } from '../../../../shared/kernel/index.js';
import type { ExactRoomPolicy } from '../../domain/exact-room-policy.js';

export interface ExactRoomPolicyRepository {
  /** Defaults to an inactive policy when nothing is configured. */
  forResort(tenantId: TenantId, resortId: string): Promise<ExactRoomPolicy>;
}

/** The panel also writes the policy. */
export interface ExactRoomPolicyStore extends ExactRoomPolicyRepository {
  /** Creates or replaces the policy of the resort. */
  save(tenantId: TenantId, resortId: string, policy: ExactRoomPolicy): Promise<void>;
}
