import type { TenantId } from '../../../../../shared/kernel/index.js';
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

  async findById(id: TenantId): Promise<Tenant | null> {
    const { rows } = await this.db.withTenant(id, (c) => c.query<TenantRow>('SELECT id, slug, name, status, hosts, theme FROM tenants WHERE id = $1', [id]));
    const row = rows[0];
    return row ? Tenant.create({ ...row, theme: Theme.create(row.theme) }) : null;
  }

  async updateTheme(id: TenantId, next: (current: Theme) => Theme): Promise<Theme | null> {
    return this.db.withTenant(id, async (c) => {
      const { rows } = await c.query<{ theme: ThemeProps }>('SELECT theme FROM tenants WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) return null;
      const theme = next(Theme.create(rows[0].theme));
      await c.query('UPDATE tenants SET theme = $2 WHERE id = $1', [id, JSON.stringify(theme.toJSON())]);
      return theme;
    });
  }

  private async resolve(sql: string, value: string): Promise<Tenant | null> {
    // Postgres text cannot hold NUL; such a slug simply does not exist.
    if (value.includes('\0')) return null;
    const { rows } = await this.db.withoutTenant((c) => c.query<TenantRow>(sql, [value]));
    const row = rows[0];
    return row ? Tenant.create({ ...row, theme: Theme.create(row.theme) }) : null;
  }
}
