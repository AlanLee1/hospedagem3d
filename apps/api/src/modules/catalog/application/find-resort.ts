import { NotFoundError } from '../../../shared/application/errors.js';
import type { Resort } from '../domain/resort.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory, TenantInfo } from './ports/tenant-directory.js';

/** Shared step of the catalog use cases: slug → active tenant → that tenant's resort. */
export async function findResortBySlug(
  tenants: TenantDirectory,
  resorts: ResortRepository,
  slug: string,
): Promise<{ tenant: TenantInfo; resort: Resort }> {
  const tenant = await tenants.resolveBySlug(slug);
  const resort = tenant ? await resorts.findBySlug(tenant.tenantId, slug) : null;
  if (!tenant || !resort) throw new NotFoundError('Resort', slug);
  return { tenant, resort };
}
