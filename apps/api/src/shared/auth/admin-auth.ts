import type { TenantId } from '../kernel/index.js';

/** Roles of the panel (C4): owner, manager, operator and SaaS staff. */
export const ADMIN_ROLES = ['owner', 'manager', 'operator', 'internal'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const isAdminRole = (value: unknown): value is AdminRole => typeof value === 'string' && (ADMIN_ROLES as readonly string[]).includes(value);

/** Who is calling the panel API. The tenant comes from the verified token, never from the request. */
export interface AdminPrincipal {
  /** Opaque identity-provider id (`sub`). Pseudonymous; never an e-mail. */
  readonly subject: string;
  readonly tenantId: TenantId;
  readonly role: AdminRole;
}

/** Port: turns a Bearer token into a principal or throws `AuthenticationError`. */
export interface AdminAuthenticator {
  authenticate(token: string): Promise<AdminPrincipal>;
}
