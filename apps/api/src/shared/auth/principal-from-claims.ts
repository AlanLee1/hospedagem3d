import { AuthenticationError } from '../application/errors.js';
import { isUuid, tenantId } from '../kernel/index.js';
import { isAdminRole, type AdminPrincipal } from './admin-auth.js';
import type { JwtClaims } from './jwt.js';

/** C4: the token carries `tenant_id` (uuid) and `role` (one of the four roles, or `roles` with one of them). */
export function principalFromClaims(claims: JwtClaims): AdminPrincipal {
  const tenant = claims.tenant_id;
  if (typeof tenant !== 'string' || !isUuid(tenant)) throw new AuthenticationError('missing tenant_id claim');
  const candidates = Array.isArray(claims.roles) ? claims.roles : [claims.role];
  const role = candidates.find(isAdminRole);
  if (!role) throw new AuthenticationError('missing role claim');
  return { subject: String(claims.sub), tenantId: tenantId(tenant), role };
}
