import { generateKeyPairSync, randomUUID, sign, type KeyObject } from 'node:crypto';
import type { AdminAuthenticator, AdminPrincipal, AdminRole } from './admin-auth.js';
import { verifyJwt } from './jwt.js';
import { principalFromClaims } from './principal-from-claims.js';

export const DEV_ISSUER = 'urn:resort3d:dev-issuer';
export const DEV_AUDIENCE = 'resort3d-admin';

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * Local token issuer for development and tests ONLY (ADMIN_AUTH_DEV=enabled). It signs RS256 tokens with a key
 * generated at start-up and verifies them through the same code path as production (`verifyJwt`).
 */
export class DevTokenIssuer implements AdminAuthenticator {
  private readonly publicKey: KeyObject;
  private readonly privateKey: KeyObject;
  private readonly kid = randomUUID();

  constructor(private readonly now: () => Date = () => new Date()) {
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    this.publicKey = pair.publicKey;
    this.privateKey = pair.privateKey;
  }

  issue(input: { tenantId: string; role: AdminRole; subject?: string; ttlSeconds?: number }): { token: string; expiresAt: Date } {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    const exp = issuedAt + (input.ttlSeconds ?? 3600);
    const header = b64({ alg: 'RS256', typ: 'JWT', kid: this.kid });
    const payload = b64({ iss: DEV_ISSUER, aud: DEV_AUDIENCE, sub: input.subject ?? `dev:${input.role}`, iat: issuedAt, exp, tenant_id: input.tenantId, role: input.role });
    const signature = sign('sha256', Buffer.from(`${header}.${payload}`), this.privateKey).toString('base64url');
    return { token: `${header}.${payload}.${signature}`, expiresAt: new Date(exp * 1000) };
  }

  async authenticate(token: string): Promise<AdminPrincipal> {
    const claims = await verifyJwt(token, async (kid) => (kid === this.kid ? this.publicKey : null), { issuer: DEV_ISSUER, audience: DEV_AUDIENCE, now: this.now });
    return principalFromClaims(claims);
  }
}
