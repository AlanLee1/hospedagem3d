import type { TenantId } from '../../../../shared/kernel/index.js';
import type { ModelCompression } from '../../domain/gltf-inspection.js';
import type { ModelAsset } from '../../domain/model-asset.js';

/** Scoped by tenant (RLS): another tenant's asset is never found. */
export interface ModelAssetRepository {
  create(asset: ModelAsset): Promise<void>;
  find(tenantId: TenantId, id: string): Promise<ModelAsset | null>;
  markReady(tenantId: TenantId, id: string, inspected: { nodeNames: readonly string[]; compression: readonly ModelCompression[] }): Promise<void>;
  markRejected(tenantId: TenantId, id: string): Promise<void>;
}
