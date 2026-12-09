/** Public API of the tenancy module. Other modules never import it; only the composition root does. */
export { ResolveTenant, type ResolvedTenant } from './application/resolve-tenant.js';
export { InMemoryTenantRepository, tenantFromSeed } from './adapters/out/memory/in-memory-tenant-repository.js';
export { PostgresTenantRepository } from './adapters/out/db/postgres-tenant-repository.js';
