import type { Tenant } from '../../domain/tenant.js';

export interface TenantRepository {
  findBySlug(slug: string): Promise<Tenant | null>;
  findByHost(host: string): Promise<Tenant | null>;
}
