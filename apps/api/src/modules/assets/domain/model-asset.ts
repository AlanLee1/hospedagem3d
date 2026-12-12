import type { TenantId } from '../../../shared/kernel/index.js';
import type { ModelFormat } from './model-upload.js';
import type { ModelCompression } from './gltf-inspection.js';

export type ModelAssetStatus = 'pending' | 'ready' | 'rejected';

/** A 3D model the manager uploaded (or is about to). `nodeNames` and `compression` are known once it is ready. */
export interface ModelAsset {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly fileName: string;
  /** Size announced when the upload URL was requested; checked against the stored object. */
  readonly bytes: number;
  readonly format: ModelFormat;
  readonly objectKey: string;
  readonly status: ModelAssetStatus;
  readonly nodeNames: readonly string[];
  readonly compression: readonly ModelCompression[];
  readonly createdAt: Date;
}
