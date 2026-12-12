/** Public API of the tenancy module. Other modules never import it; only the composition root does. */
export { ResolveTenant, type ResolvedTenant } from './application/resolve-tenant.js';
export { GetTheme, UpdateTheme, type ThemeInput, type ThemeResult } from './application/theme-admin.js';
export { GetAdminSession } from './application/get-admin-session.js';
export { resolveEffectiveTheme } from './domain/theme-colors.js';
export { InMemoryTenantRepository, tenantFromSeed } from './adapters/out/memory/in-memory-tenant-repository.js';
export { PostgresTenantRepository } from './adapters/out/db/postgres-tenant-repository.js';
export { AdminTenancyController } from './adapters/in/http/admin-tenancy.controller.js';
export { AdminDevAuthController } from './adapters/in/http/admin-dev-auth.controller.js';
