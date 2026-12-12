import { SetMetadata, createParamDecorator, Inject, Injectable, UseGuards, applyDecorators, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthenticationError, ForbiddenError } from '../application/errors.js';
import type { AdminAuthenticator, AdminPrincipal, AdminRole } from '../auth/admin-auth.js';
import { requestContext } from './request-context.js';

export const ADMIN_AUTHENTICATOR = Symbol('ADMIN_AUTHENTICATOR');
const ROLES_KEY = 'admin:roles';
const PRINCIPAL_KEY = 'adminPrincipal';

/** Verifies the Bearer token, checks the role against the route's `x-roles` and pins the tenant of the request to the token's. */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    @Inject(ADMIN_AUTHENTICATOR) private readonly authenticator: AdminAuthenticator,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { [PRINCIPAL_KEY]?: AdminPrincipal }>();
    const header = req.header('authorization') ?? '';
    const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header);
    if (!match) throw new AuthenticationError('missing bearer token');
    const principal = await this.authenticator.authenticate(match[1]!);
    requestContext.setTenant(principal.tenantId);
    const roles = this.reflector.getAllAndOverride<readonly AdminRole[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (roles && !roles.includes(principal.role)) throw new ForbiddenError(principal.role);
    req[PRINCIPAL_KEY] = principal;
    return true;
  }
}

/** Protects a controller or route; `roles` mirror `x-roles` in contracts/api/admin.openapi.yaml. */
export const AdminOnly = (...roles: AdminRole[]) => applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(AdminAuthGuard));

/** The authenticated principal (set by `AdminAuthGuard`). */
export const Principal = createParamDecorator((_data: unknown, context: ExecutionContext): AdminPrincipal => {
  return context.switchToHttp().getRequest<{ [PRINCIPAL_KEY]: AdminPrincipal }>()[PRINCIPAL_KEY];
});
