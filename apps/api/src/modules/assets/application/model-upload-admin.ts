import type { Clock } from '../../../shared/application/clock.js';
import { ConflictError, NotFoundError, type IdGenerator } from '../../../shared/application/errors.js';
import { DomainValidationError, type TenantId } from '../../../shared/kernel/index.js';
import { GLB_HEADER_BYTES, MAX_GLTF_JSON_BYTES, glbJsonLength, summarizeGltfJson, type ModelCompression } from '../domain/gltf-inspection.js';
import type { ModelAsset } from '../domain/model-asset.js';
import { ModelUpload } from '../domain/model-upload.js';
import type { ModelAssetRepository } from './ports/model-asset-repository.js';
import type { ObjectStorage } from './ports/object-storage.js';

export const UPLOAD_URL_TTL_SECONDS = 900;

export interface UploadUrlResult {
  readonly uploadUrl: string;
  readonly expiresAt: Date;
  readonly assetId: string;
}

/** `CreateModelUploadUrl`: validates the announced file and issues a pre-signed PUT. The API never receives the bytes. */
export class CreateModelUploadUrl {
  constructor(
    private readonly assets: ModelAssetRepository,
    private readonly storage: ObjectStorage,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(tenantId: TenantId, input: { fileName: string; bytes: number; format: string }): Promise<UploadUrlResult> {
    const upload = ModelUpload.create(input.fileName, input.bytes, input.format);
    const id = this.ids.next();
    const objectKey = `models/${tenantId}/${id}/${upload.fileName}`;
    const signed = await this.storage.presignPut(objectKey, UPLOAD_URL_TTL_SECONDS);
    await this.assets.create({
      id, tenantId, fileName: upload.fileName, bytes: upload.bytes, format: upload.format, objectKey, status: 'pending', nodeNames: [], compression: [], createdAt: this.clock.now(),
    });
    return { uploadUrl: signed.url, expiresAt: signed.expiresAt, assetId: id };
  }
}

export interface ModelAssetView {
  readonly assetId: string;
  readonly status: 'ready';
  readonly fileName: string;
  readonly bytes: number;
  readonly format: ModelAsset['format'];
  readonly compression: readonly ModelCompression[];
  readonly url: string;
  readonly nodes: { readonly total: number; readonly rooms: number; readonly pois: number };
}

const viewOf = (asset: ModelAsset, url: string): ModelAssetView => ({
  assetId: asset.id,
  status: 'ready',
  fileName: asset.fileName,
  bytes: asset.bytes,
  format: asset.format,
  compression: asset.compression,
  url,
  nodes: {
    total: asset.nodeNames.length,
    rooms: asset.nodeNames.filter((n) => n.startsWith('ROOM_')).length,
    pois: asset.nodeNames.filter((n) => n.startsWith('POI_')).length,
  },
});

/**
 * `CompleteModelUpload`: after the browser PUT, checks that the object is there with the announced size,
 * reads only the glTF description (never the whole file) and records its node names. A wrong file is
 * deleted and the asset rejected. Idempotent for a ready asset.
 */
export class CompleteModelUpload {
  constructor(
    private readonly assets: ModelAssetRepository,
    private readonly storage: ObjectStorage,
  ) {}

  async execute(tenantId: TenantId, assetId: string): Promise<ModelAssetView> {
    const asset = await this.assets.find(tenantId, assetId);
    if (!asset) throw new NotFoundError('ModelAsset', assetId);
    if (asset.status === 'ready') return viewOf(asset, this.storage.publicUrl(asset.objectKey));
    if (asset.status === 'rejected') throw new ConflictError('upload-rejected', 'Este envio foi recusado. Peça uma nova URL e envie o arquivo de novo.');

    const stored = await this.storage.head(asset.objectKey);
    if (!stored) throw new ConflictError('upload-missing', 'O arquivo ainda não chegou ao armazenamento. Conclua o envio e tente de novo.');
    if (stored.bytes !== asset.bytes) {
      await this.reject(tenantId, asset);
      throw new ConflictError('upload-size-mismatch', `O arquivo enviado tem ${stored.bytes} bytes, mas foram anunciados ${asset.bytes}. O envio foi descartado.`);
    }
    try {
      const json =
        asset.format === 'glTF-binary'
          ? await this.storage.readRange(asset.objectKey, GLB_HEADER_BYTES, GLB_HEADER_BYTES + glbJsonLength(await this.storage.readRange(asset.objectKey, 0, GLB_HEADER_BYTES - 1)) - 1)
          : await this.readWholeGltf(asset);
      const summary = summarizeGltfJson(json);
      await this.assets.markReady(tenantId, asset.id, summary);
      return viewOf({ ...asset, status: 'ready', ...summary }, this.storage.publicUrl(asset.objectKey));
    } catch (error) {
      if (error instanceof DomainValidationError) await this.reject(tenantId, asset);
      throw error;
    }
  }

  private async readWholeGltf(asset: ModelAsset): Promise<Uint8Array> {
    if (asset.bytes > MAX_GLTF_JSON_BYTES) throw DomainValidationError.single('MODEL_INVALID', 'Envie o modelo como .glb: um .gltf grande demais não é aceito.', '/assetId');
    return this.storage.readRange(asset.objectKey, 0, asset.bytes - 1);
  }

  private async reject(tenantId: TenantId, asset: ModelAsset): Promise<void> {
    await this.assets.markRejected(tenantId, asset.id);
    await this.storage.delete(asset.objectKey);
  }
}

/** Bridge target for `catalog`: a ready model of the tenant, with its public URL. */
export class FindReadyModel {
  constructor(
    private readonly assets: ModelAssetRepository,
    private readonly storage: ObjectStorage,
  ) {}

  async execute(tenantId: TenantId, assetId: string) {
    const asset = await this.assets.find(tenantId, assetId);
    if (!asset || asset.status !== 'ready') return null;
    return { assetId: asset.id, url: this.storage.publicUrl(asset.objectKey), format: asset.format, bytes: asset.bytes, compression: asset.compression, nodeNames: asset.nodeNames };
  }
}
