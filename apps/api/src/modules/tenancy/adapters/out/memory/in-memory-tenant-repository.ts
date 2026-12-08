import type { SeedTenant } from '../../../../../seed/types.js';
import type { TenantRepository } from '../../../application/ports/tenant-repository.js';
import { Tenant } from '../../../domain/tenant.js';
import { Theme } from '../../../domain/theme.js';

export function tenantFromSeed(seed: SeedTenant): Tenant {
  return Tenant.create({ ...seed, theme: Theme.create(seed.theme) });
}

export class InMemoryTenantRepository implements TenantRepository {
  private readonly tenants: readonly Tenant[];

  constructor(tenants: readonly Tenant[]) {
    this.tenants = [...tenants];
  }

  async findBySlug(slug: string): Promise<Tenant | null> {
    return this.tenants.find((t) => t.slug === slug) ?? null;
  }

  async findByHost(host: string): Promise<Tenant | null> {
    return this.tenants.find((t) => t.servesHost(host)) ?? null;
  }
}
