import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { AdminRole, isAdminRole } from '../../../../../shared/auth/admin-auth.js';
import { DevTokenIssuer } from '../../../../../shared/auth/dev-token-issuer.js';
import { NotFoundError } from '../../../../../shared/application/errors.js';
import { parseBody, t } from '../../../../../shared/http/shape.js';
import { DomainValidationError } from '../../../../../shared/kernel/index.js';
import { ResolveTenant } from '../../../application/resolve-tenant.js';

/**
 * Local token issuer. Registered ONLY when ADMIN_AUTH_DEV=enabled (never in production): without it
 * the route does not exist and answers 404 like any unknown path.
 */
@Controller('admin/v1/dev')
export class AdminDevAuthController {
  constructor(
    @Inject(DevTokenIssuer) private readonly issuer: DevTokenIssuer,
    @Inject(ResolveTenant) private readonly tenants: ResolveTenant,
  ) {}

  @Post('token')
  @HttpCode(201)
  async token(@Body() body: unknown): Promise<{ token: string; tokenType: 'Bearer'; expiresAt: string }> {
    const input = parseBody<{ tenant: string; role: string }>(t.object({ tenant: t.string(63), role: t.string(20) }, ['tenant', 'role']), body);
    if (!isAdminRole(input.role)) throw DomainValidationError.single('ROLE_INVALID', 'Papel deve ser owner, manager, operator ou internal.', '/role');
    const tenant = await this.tenants.bySlug(input.tenant);
    if (!tenant) throw new NotFoundError('Tenant', input.tenant);
    const issued = this.issuer.issue({ tenantId: tenant.tenantId, role: input.role as AdminRole, subject: `dev:${input.role}:${tenant.slug}` });
    return { token: issued.token, tokenType: 'Bearer', expiresAt: issued.expiresAt.toISOString() };
  }
}
