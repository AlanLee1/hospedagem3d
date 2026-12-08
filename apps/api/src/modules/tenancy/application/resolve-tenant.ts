import type { TenantId } from '../../../shared/kernel/index.js';
import type { ThemeProps } from '../domain/theme.js';
import type { TenantRepository } from './ports/tenant-repository.js';

export interface ResolvedTenant {
  readonly tenantId: TenantId;
  readonly slug: string;
  readonly theme: ThemeProps;
}

/** Public application service of `tenancy`: only active tenants are resolved. */
export class ResolveTenant {
  constructor(private readonly tenants: TenantRepository) {}

  async bySlug(slug: string): Promise<ResolvedTenant | null> {
    return this.toResolved(await this.tenants.findBySlug(slug));
  }

  async byHost(host: string): Promise<ResolvedTenant | null> {
    return this.toResolved(await this.tenants.findByHost(host));
  }

  private toResolved(tenant: Awaited<ReturnType<TenantRepository['findBySlug']>>): ResolvedTenant | null {
    if (!tenant || !tenant.isActive) return null;
    return { tenantId: tenant.id, slug: tenant.slug, theme: tenant.theme.toJSON() };
  }
}
