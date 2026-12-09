import type { Database } from '../../../../../shared/db/postgres.js';
import type { TenantRepository } from '../../../application/ports/tenant-repository.js';
import { Tenant, type TenantStatus } from '../../../domain/tenant.js';
import { Theme, type ThemeProps } from '../../../domain/theme.js';

interface TenantRow {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
  hosts: string[];
  theme: ThemeProps;
}

/** Resolves tenants through the SECURITY DEFINER functions, the only reads without a tenant set. */
export class PostgresTenantRepository implements TenantRepository {
  constructor(private readonly db: Database) {}

  findBySlug(slug: string): Promise<Tenant | null> {
    return this.resolve('SELECT * FROM resolve_tenant_by_slug($1)', slug);
  }

  findByHost(host: string): Promise<Tenant | null> {
    return this.resolve('SELECT * FROM resolve_tenant_by_host($1)', host.toLowerCase().replace(/:\d+$/, ''));
  }

  private async resolve(sql: string, value: string): Promise<Tenant | null> {
    // Postgres text cannot hold NUL; such a slug simply does not exist.
    if (value.includes('\0')) return null;
    const { rows } = await this.db.withoutTenant((c) => c.query<TenantRow>(sql, [value]));
    const row = rows[0];
    return row ? Tenant.create({ ...row, theme: Theme.create(row.theme) }) : null;
  }
}
