import type { Database } from '../../../../../shared/db/postgres.js';
import { tenantId as asTenantId, type TenantId } from '../../../../../shared/kernel/index.js';
import type { ModelAssetRepository } from '../../../application/ports/model-asset-repository.js';
import type { ModelCompression } from '../../../domain/gltf-inspection.js';
import type { ModelAsset, ModelAssetStatus } from '../../../domain/model-asset.js';
import type { ModelFormat } from '../../../domain/model-upload.js';

interface Row {
  id: string;
  tenant_id: string;
  file_name: string;
  bytes: string | number;
  format: ModelFormat;
  object_key: string;
  status: ModelAssetStatus;
  node_names: string[];
  compression: ModelCompression[];
  created_at: Date;
}

export class PostgresModelAssetRepository implements ModelAssetRepository {
  constructor(private readonly db: Database) {}

  async create(a: ModelAsset): Promise<void> {
    await this.db.withTenant(a.tenantId, (c) =>
      c.query(
        `INSERT INTO model_assets (tenant_id, id, file_name, bytes, format, object_key, status, node_names, compression, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [a.tenantId, a.id, a.fileName, a.bytes, a.format, a.objectKey, a.status, JSON.stringify(a.nodeNames), JSON.stringify(a.compression), a.createdAt],
      ),
    );
  }

  async find(tenant: TenantId, id: string): Promise<ModelAsset | null> {
    const { rows } = await this.db.withTenant(tenant, (c) =>
      c.query<Row>('SELECT id, tenant_id, file_name, bytes, format, object_key, status, node_names, compression, created_at FROM model_assets WHERE tenant_id = $1 AND id = $2', [tenant, id]),
    );
    const r = rows[0];
    return r
      ? { id: r.id, tenantId: asTenantId(r.tenant_id), fileName: r.file_name, bytes: Number(r.bytes), format: r.format, objectKey: r.object_key, status: r.status, nodeNames: r.node_names, compression: r.compression, createdAt: r.created_at }
      : null;
  }

  async markReady(tenant: TenantId, id: string, inspected: { nodeNames: readonly string[]; compression: readonly ModelCompression[] }): Promise<void> {
    await this.db.withTenant(tenant, (c) =>
      c.query("UPDATE model_assets SET status = 'ready', node_names = $3, compression = $4 WHERE tenant_id = $1 AND id = $2", [tenant, id, JSON.stringify(inspected.nodeNames), JSON.stringify(inspected.compression)]),
    );
  }

  async markRejected(tenant: TenantId, id: string): Promise<void> {
    await this.db.withTenant(tenant, (c) => c.query("UPDATE model_assets SET status = 'rejected' WHERE tenant_id = $1 AND id = $2", [tenant, id]));
  }
}
