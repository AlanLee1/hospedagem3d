import type { TenantId } from '../../../../shared/kernel/index.js';

/** Tenant theme as published by C1 (plain data). */
export interface PublicTheme {
  readonly tenantId: string;
  readonly version: number;
  readonly brand: { readonly primary: string; readonly accent: string };
  readonly font: { readonly display: string; readonly body: string };
  readonly logo: { readonly url: string; readonly alt: string };
  readonly radius?: { readonly scale: number };
}

export interface TenantInfo {
  readonly tenantId: TenantId;
  readonly theme: PublicTheme;
}

/** Resolves an active tenant from the public slug. Implemented by the composition root over `tenancy`. */
export interface TenantDirectory {
  resolveBySlug(slug: string): Promise<TenantInfo | null>;
}
