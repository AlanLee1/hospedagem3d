import { IssueCollector, assertSlug, tenantId, type TenantId } from '../../../shared/kernel/index.js';
import type { Theme } from './theme.js';

export type TenantStatus = 'active' | 'suspended';

export interface TenantProps {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly status: TenantStatus;
  readonly hosts: readonly string[];
  readonly theme: Theme;
}

/** A resort customer of the SaaS. Resolved from host or path slug, never from a request body. */
export class Tenant {
  private constructor(
    readonly id: TenantId,
    readonly slug: string,
    readonly name: string,
    readonly status: TenantStatus,
    readonly hosts: readonly string[],
    readonly theme: Theme,
  ) {}

  static create(props: TenantProps): Tenant {
    const issues = new IssueCollector();
    const id = issues.attempt(() => tenantId(props.id), '/id');
    issues.attempt(() => assertSlug(props.slug, 'TENANT_SLUG_INVALID'), '/slug');
    if (props.name.trim() === '') issues.add('TENANT_NAME_REQUIRED', 'Nome do tenant é obrigatório.', '/name');
    if (props.hosts.length === 0) issues.add('TENANT_HOST_REQUIRED', 'Tenant precisa de ao menos um host.', '/hosts');
    if (props.theme.toJSON().tenantId !== props.id) issues.add('THEME_TENANT_MISMATCH', 'O tema pertence a outro tenant.', '/theme/tenantId');
    issues.throwIfAny();
    return new Tenant(id as TenantId, props.slug, props.name, props.status, [...props.hosts], props.theme);
  }

  /** Same tenant with another theme (which must belong to it). */
  withTheme(theme: Theme): Tenant {
    return Tenant.create({ id: this.id, slug: this.slug, name: this.name, status: this.status, hosts: this.hosts, theme });
  }

  get isActive(): boolean {
    return this.status === 'active';
  }

  servesHost(host: string): boolean {
    return this.hosts.includes(host.toLowerCase().replace(/:\d+$/, ''));
  }
}
