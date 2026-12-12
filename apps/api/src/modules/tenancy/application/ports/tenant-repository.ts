import type { TenantId } from '../../../../shared/kernel/index.js';
import type { Tenant } from '../../domain/tenant.js';
import type { Theme } from '../../domain/theme.js';

export interface TenantRepository {
  findBySlug(slug: string): Promise<Tenant | null>;
  findByHost(host: string): Promise<Tenant | null>;
  /** Scoped by tenant (RLS): another tenant's id simply is not found. */
  findById(id: TenantId): Promise<Tenant | null>;
  /** Reads the current theme and stores the one `next` builds from it, atomically (one transaction in Postgres). */
  updateTheme(id: TenantId, next: (current: Theme) => Theme): Promise<Theme | null>;
}
