/** assets module: 3D model upload by pre-signed URL (S5) and inspection of the uploaded glTF. */
export { ModelUpload, checkSceneNodes, MAX_MODEL_BYTES } from './domain/model-upload.js';
export { CreateModelUploadUrl, CompleteModelUpload, FindReadyModel, type ModelAssetView } from './application/model-upload-admin.js';
export type { ObjectStorage } from './application/ports/object-storage.js';
export { S3ObjectStorage } from './adapters/out/s3/s3-object-storage.js';
export { InMemoryObjectStorage } from './adapters/out/memory/in-memory-object-storage.js';
export { InMemoryModelAssetRepository } from './adapters/out/memory/in-memory-model-asset-repository.js';
export { PostgresModelAssetRepository } from './adapters/out/db/postgres-model-asset-repository.js';
export { AdminAssetsController } from './adapters/in/http/admin-assets.controller.js';
