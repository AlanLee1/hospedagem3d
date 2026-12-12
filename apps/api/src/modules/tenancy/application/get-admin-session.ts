import { NotFoundError } from '../../../shared/application/errors.js';
import type { TenantId } from '../../../shared/kernel/index.js';
import type { TenantRepository } from './ports/tenant-repository.js';

export interface AdminSessionDto {
  readonly tenant: { readonly id: string; readonly slug: string; readonly name: string };
}

/** Who the token's tenant is, for the panel header. Suspended tenants can still sign in to read. */
export class GetAdminSession {
  constructor(private readonly tenants: TenantRepository) {}

  async execute(tenantId: TenantId): Promise<AdminSessionDto> {
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant) throw new NotFoundError('Tenant', tenantId);
    return { tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name } };
  }
}
