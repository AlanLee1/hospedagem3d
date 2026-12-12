import { NotFoundError } from '../../../shared/application/errors.js';
import { DomainValidationError, type TenantId } from '../../../shared/kernel/index.js';
import { resolveEffectiveTheme, type EffectiveTheme } from '../domain/theme-colors.js';
import { Theme, type ThemeProps } from '../domain/theme.js';
import type { TenantRepository } from './ports/tenant-repository.js';

/** What the panel may change: C1 allows only these fields. `tenantId` and `version` are never taken from the request. */
export type ThemeInput = Pick<ThemeProps, 'brand' | 'font' | 'logo'> & { readonly radius?: ThemeProps['radius'] };

export interface ThemeResult extends EffectiveTheme {
  readonly theme: ThemeProps;
}

const present = (theme: Theme): ThemeResult => {
  const props = theme.toJSON();
  return { theme: props, ...resolveEffectiveTheme(props.brand) };
};

/** `GetTheme`: the saved theme with the effective colours and contrast warnings. */
export class GetTheme {
  constructor(private readonly tenants: TenantRepository) {}

  async execute(tenantId: TenantId): Promise<ThemeResult> {
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant) throw new NotFoundError('Tenant', tenantId);
    return present(tenant.theme);
  }
}

/** `UpdateTheme`: validates C1, bumps the version and saves. Low contrast is a warning, never an error. */
export class UpdateTheme {
  constructor(private readonly tenants: TenantRepository) {}

  async execute(tenantId: TenantId, input: ThemeInput): Promise<ThemeResult> {
    let rejected: DomainValidationError | null = null;
    const saved = await this.tenants.updateTheme(tenantId, (current) => {
      try {
        return Theme.create({ ...input, tenantId, version: current.toJSON().version + 1 });
      } catch (error) {
        if (error instanceof DomainValidationError) rejected = error;
        throw error;
      }
    });
    if (rejected) throw rejected;
    if (!saved) throw new NotFoundError('Tenant', tenantId);
    return present(saved);
  }
}
