import { createPublicKey, verify, type KeyObject } from 'node:crypto';
import { AuthenticationError } from '../application/errors.js';

export type JwtAlgorithm = 'RS256' | 'ES256';
export const ALLOWED_ALGORITHMS: readonly JwtAlgorithm[] = ['RS256', 'ES256'];

export interface JwtClaims {
  readonly iss?: unknown;
  readonly aud?: unknown;
  readonly sub?: unknown;
  readonly exp?: unknown;
  readonly nbf?: unknown;
  readonly [claim: string]: unknown;
}

export interface JwkLike {
  readonly kid?: string;
  readonly kty?: string;
  readonly use?: string;
  readonly alg?: string;
  readonly [member: string]: unknown;
}

/** Finds the verification key of a token; null when unknown. */
export type KeyResolver = (kid: string | undefined, alg: JwtAlgorithm) => Promise<KeyObject | null>;

export interface JwtOptions {
  readonly issuer: string;
  readonly audience: string;
  readonly now: () => Date;
  readonly clockToleranceSeconds?: number;
}

const b64urlJson = (part: string): unknown => {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    throw new AuthenticationError('malformed token');
  }
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** JWK → KeyObject for the key types we accept (RSA, P-256). */
export function keyFromJwk(jwk: JwkLike): KeyObject | null {
  if (jwk.kty !== 'RSA' && jwk.kty !== 'EC') return null;
  if (jwk.use !== undefined && jwk.use !== 'sig') return null;
  try {
    return createPublicKey({ key: jwk as never, format: 'jwk' });
  } catch {
    return null;
  }
}

/**
 * Verifies a compact JWS (RS256 or ES256 only: never "none", never HMAC) and the registered
 * claims: signature, issuer, audience, expiry, not-before and a non-empty subject.
 */
export async function verifyJwt(token: string, resolveKey: KeyResolver, options: JwtOptions): Promise<JwtClaims> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => p === '')) throw new AuthenticationError('malformed token');
  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];
  const header = b64urlJson(rawHeader);
  const payload = b64urlJson(rawPayload);
  if (!isObject(header) || !isObject(payload)) throw new AuthenticationError('malformed token');
  const alg = header.alg;
  if (!(ALLOWED_ALGORITHMS as readonly unknown[]).includes(alg)) throw new AuthenticationError('algorithm not allowed');
  const kid = typeof header.kid === 'string' ? header.kid : undefined;
  const key = await resolveKey(kid, alg as JwtAlgorithm);
  if (!key) throw new AuthenticationError('unknown signing key');
  const keyMatches = alg === 'RS256' ? key.asymmetricKeyType === 'rsa' : key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1';
  if (!keyMatches) throw new AuthenticationError('key does not match algorithm');
  const signature = Buffer.from(rawSignature, 'base64url');
  const data = Buffer.from(`${rawHeader}.${rawPayload}`);
  const ok = alg === 'RS256' ? verify('sha256', data, key, signature) : verify('sha256', data, { key, dsaEncoding: 'ieee-p1363' }, signature);
  if (!ok) throw new AuthenticationError('bad signature');

  const tolerance = options.clockToleranceSeconds ?? 30;
  const nowSeconds = options.now().getTime() / 1000;
  if (payload.iss !== options.issuer) throw new AuthenticationError('wrong issuer');
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(options.audience)) throw new AuthenticationError('wrong audience');
  if (typeof payload.exp !== 'number' || nowSeconds > payload.exp + tolerance) throw new AuthenticationError('token expired');
  if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || nowSeconds < payload.nbf - tolerance)) throw new AuthenticationError('token not yet valid');
  if (typeof payload.sub !== 'string' || payload.sub === '') throw new AuthenticationError('missing subject');
  return payload;
}
