import type { TenantId } from '../../../../shared/kernel/index.js';
import type { Resort } from '../../domain/resort.js';

/** Every lookup is scoped by tenant (models Postgres RLS: app.tenant_id per transaction). */
export interface ResortRepository {
  findBySlug(tenantId: TenantId, slug: string): Promise<Resort | null>;
}
