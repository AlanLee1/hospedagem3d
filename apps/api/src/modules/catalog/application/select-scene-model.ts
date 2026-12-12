import { NotFoundError } from '../../../shared/application/errors.js';
import type { TenantId } from '../../../shared/kernel/index.js';
import { currentDraft, loadWorkingCopy } from './admin-catalog.js';
import type { ResortAdminRepository } from './ports/resort-admin-repository.js';
import type { SceneModelPort } from './ports/scene-model.js';

/** `SelectSceneModel`: the uploaded model (ready, same tenant) that the next publication will use. */
export class SelectSceneModel {
  constructor(
    private readonly repo: ResortAdminRepository,
    private readonly models: SceneModelPort,
  ) {}

  async execute(tenantId: TenantId, assetId: string): Promise<{ assetId: string }> {
    const copy = await loadWorkingCopy(this.repo, tenantId);
    if (!(await this.models.find(tenantId, assetId))) throw new NotFoundError('ModelAsset', assetId);
    await this.repo.saveDraft(tenantId, copy.live.id, { ...currentDraft(copy), modelAssetId: assetId });
    return { assetId };
  }
}
