import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { ModelAssetRepository } from '../../../application/ports/model-asset-repository.js';
import type { ModelCompression } from '../../../domain/gltf-inspection.js';
import type { ModelAsset } from '../../../domain/model-asset.js';

export class InMemoryModelAssetRepository implements ModelAssetRepository {
  private readonly assets = new Map<string, ModelAsset>();

  async create(asset: ModelAsset): Promise<void> {
    this.assets.set(asset.id, asset);
  }

  async find(tenantId: TenantId, id: string): Promise<ModelAsset | null> {
    const asset = this.assets.get(id);
    return asset && asset.tenantId === tenantId ? asset : null;
  }

  async markReady(tenantId: TenantId, id: string, inspected: { nodeNames: readonly string[]; compression: readonly ModelCompression[] }): Promise<void> {
    const asset = await this.find(tenantId, id);
    if (asset) this.assets.set(id, { ...asset, status: 'ready', ...inspected });
  }

  async markRejected(tenantId: TenantId, id: string): Promise<void> {
    const asset = await this.find(tenantId, id);
    if (asset) this.assets.set(id, { ...asset, status: 'rejected' });
  }
}
