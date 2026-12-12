import type { SeedTenant } from '../../../../../seed/types.js';
import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { TenantRepository } from '../../../application/ports/tenant-repository.js';
import { Tenant } from '../../../domain/tenant.js';
import { Theme } from '../../../domain/theme.js';

export function tenantFromSeed(seed: SeedTenant): Tenant {
  return Tenant.create({ ...seed, theme: Theme.create(seed.theme) });
}

export class InMemoryTenantRepository implements TenantRepository {
  private tenants: Tenant[];

  constructor(tenants: readonly Tenant[]) {
    this.tenants = [...tenants];
  }

  async findBySlug(slug: string): Promise<Tenant | null> {
    return this.tenants.find((t) => t.slug === slug) ?? null;
  }

  async findByHost(host: string): Promise<Tenant | null> {
    return this.tenants.find((t) => t.servesHost(host)) ?? null;
  }

  async findById(id: TenantId): Promise<Tenant | null> {
    return this.tenants.find((t) => t.id === id) ?? null;
  }

  async updateTheme(id: TenantId, next: (current: Theme) => Theme): Promise<Theme | null> {
    const current = this.tenants.find((t) => t.id === id);
    if (!current) return null;
    const theme = next(current.theme);
    this.tenants = this.tenants.map((t) => (t.id === id ? t.withTheme(theme) : t));
    return theme;
  }
}
