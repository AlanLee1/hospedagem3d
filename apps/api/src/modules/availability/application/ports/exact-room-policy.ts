import type { TenantId } from '../../../../shared/kernel/index.js';

export interface ExactRoomPolicyView {
  readonly active: boolean;
  readonly fee: { readonly amount: number; readonly currency: string } | null;
}

export interface ExactRoomPolicyPort {
  forResort(tenantId: TenantId, resortId: string): Promise<ExactRoomPolicyView>;
}
