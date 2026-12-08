import type { TenantId } from '../../../../shared/kernel/index.js';
import type { ExactRoomPolicy } from '../../domain/exact-room-policy.js';

export interface ExactRoomPolicyRepository {
  /** Defaults to an inactive policy when nothing is configured. */
  forResort(tenantId: TenantId, resortId: string): Promise<ExactRoomPolicy>;
}
