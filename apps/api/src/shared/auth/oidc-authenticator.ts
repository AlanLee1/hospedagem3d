import type { KeyObject } from 'node:crypto';
import { AuthenticationError, DependencyUnavailableError } from '../application/errors.js';
import type { AdminAuthenticator, AdminPrincipal } from './admin-auth.js';
import { keyFromJwk, verifyJwt, type JwkLike, type KeyResolver } from './jwt.js';
import { principalFromClaims } from './principal-from-claims.js';

export interface OidcOptions {
  readonly issuer: string;
  readonly audience: string;
  /** Defaults to the `jwks_uri` of `<issuer>/.well-known/openid-configuration`. */
  readonly jwksUrl?: string | null;
  readonly now?: () => Date;
  readonly fetchJson?: (url: string) => Promise<unknown>;
  readonly cacheMs?: number;
  /** Minimum time between two refreshes triggered by unknown key ids. */
  readonly refreshCooldownMs?: number;
}

const safeUrl = (url: string): boolean => /^https:\/\//.test(url) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(url);

async function defaultFetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(3000), headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/**
 * Production adapter: validates Bearer JWTs of an OIDC issuer against its JWKS. Keys are public;
 * the in-process cache is only an optimisation (a cold instance simply fetches them again).
 */
export class OidcJwksAuthenticator implements AdminAuthenticator {
  private keys = new Map<string, KeyObject>();
  private loadedAt = 0;
  private lastRefreshAt = 0;
  private jwksUrl: string | null;
  private readonly now: () => Date;
  private readonly fetchJson: (url: string) => Promise<unknown>;

  constructor(private readonly options: OidcOptions) {
    this.jwksUrl = options.jwksUrl ?? null;
    this.now = options.now ?? (() => new Date());
    this.fetchJson = options.fetchJson ?? defaultFetchJson;
  }

  async authenticate(token: string): Promise<AdminPrincipal> {
    const claims = await verifyJwt(token, this.resolveKey, { issuer: this.options.issuer, audience: this.options.audience, now: this.now });
    return principalFromClaims(claims);
  }

  private readonly resolveKey: KeyResolver = async (kid) => {
    const age = this.now().getTime() - this.loadedAt;
    if (this.keys.size === 0 || age > (this.options.cacheMs ?? 600_000)) await this.refresh();
    let key = this.lookup(kid);
    if (!key && this.now().getTime() - this.lastRefreshAt > (this.options.refreshCooldownMs ?? 60_000)) {
      await this.refresh();
      key = this.lookup(kid);
    }
    return key;
  };

  private lookup(kid: string | undefined): KeyObject | null {
    if (kid !== undefined) return this.keys.get(kid) ?? null;
    // A token without kid is only accepted when the issuer publishes a single key.
    return this.keys.size === 1 ? [...this.keys.values()][0]! : null;
  }

  private async refresh(): Promise<void> {
    this.lastRefreshAt = this.now().getTime();
    try {
      if (!this.jwksUrl) {
        const discovery = (await this.fetchJson(`${this.options.issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`)) as { jwks_uri?: unknown };
        if (typeof discovery.jwks_uri !== 'string' || !safeUrl(discovery.jwks_uri)) throw new Error('discovery without a usable jwks_uri');
        this.jwksUrl = discovery.jwks_uri;
      }
      const document = (await this.fetchJson(this.jwksUrl)) as { keys?: JwkLike[] };
      const next = new Map<string, KeyObject>();
      for (const jwk of document.keys ?? []) {
        const key = keyFromJwk(jwk);
        if (key && typeof jwk.kid === 'string') next.set(jwk.kid, key);
      }
      if (next.size === 0) throw new Error('JWKS without usable keys');
      this.keys = next;
      this.loadedAt = this.now().getTime();
    } catch (error) {
      // Keep serving with the keys we have; with none, the identity provider is a dependency that is down.
      if (this.keys.size === 0) throw new DependencyUnavailableError('identity-provider', error instanceof Error ? error : new Error(String(error)));
    }
  }
}

/** Used when neither OIDC nor the dev issuer is configured: the panel API refuses everything. */
export class DisabledAdminAuthenticator implements AdminAuthenticator {
  async authenticate(): Promise<AdminPrincipal> {
    throw new AuthenticationError('admin authentication is not configured');
  }
}
