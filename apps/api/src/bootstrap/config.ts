import { FAKE_SCENARIOS, parseFakeScenario, type FakeScenario } from '../shared/booking-engine/fake/fake-scenario.js';
import type { LogLevel } from '../shared/http/json-logger.js';

/** Runtime configuration, only from environment variables (C8). Defaults suit local development. */
export interface AppConfig {
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly corsOrigins: readonly string[];
  /** Origin of the guest app for share links (`GET /v1/resorts/{slug}/share`). null = the request's own origin. */
  readonly appPublicUrl: string | null;
  /** null = in-memory repositories (dev and tests only). */
  readonly databaseUrl: string | null;
  /** null = in-memory availability cache (dev and tests only). */
  readonly cacheUrl: string | null;
  readonly bookingEngine: { readonly timeoutMs: number; readonly retries: number; readonly backoffMs: number };
  readonly availabilityCache: { readonly ttlMs: number; readonly staleTtlMs: number };
  /** Panel authentication (C4): OIDC in production; the local token issuer only with ADMIN_AUTH_DEV=enabled. */
  readonly admin: {
    readonly devAuth: boolean;
    readonly oidc: { readonly issuer: string; readonly audience: string; readonly jwksUrl: string | null } | null;
  };
  /** null = in-memory object storage (dev and tests only). */
  readonly storage: StorageConfig | null;
  /** Base64 of 32 bytes; null = integration credentials cannot be stored. */
  readonly secretsEncryptionKey: string | null;
  readonly fakeEngine: {
    readonly latencyMs: number;
    readonly slowLatencyMs: number;
    readonly failureRate: number;
    readonly defaultScenario: FakeScenario;
    /** Accept X-Fake-Engine-Scenario per request. Test profiles only. */
    readonly scenariosEnabled: boolean;
  };
}

export interface StorageConfig {
  /** S3 endpoint the API itself talks to (inside the compose network). */
  readonly endpoint: string;
  /** S3 endpoint put in pre-signed URLs: the one the browser can reach. */
  readonly uploadEndpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly forcePathStyle: boolean;
  /** Public base of the bucket (anonymous read), e.g. http://localhost:8080/media. */
  readonly publicBaseUrl: string;
}

type Env = Record<string, string | undefined>;

function int(env: Env, name: string, fallback: number, min = 0): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) throw new Error(`${name} deve ser inteiro ≥ ${min} (recebido "${raw}").`);
  return value;
}

export function loadConfig(env: Env = process.env): AppConfig {
  const logLevel = (env.LOG_LEVEL ?? 'info') as LogLevel;
  if (!['debug', 'info', 'warn', 'error'].includes(logLevel)) throw new Error(`LOG_LEVEL inválido: "${logLevel}".`);
  const failureRate = Number(env.FAKE_ENGINE_FAILURE_RATE ?? '0');
  if (!(failureRate >= 0 && failureRate <= 1)) throw new Error('FAKE_ENGINE_FAILURE_RATE deve estar entre 0 e 1.');
  const scenario = parseFakeScenario(env.FAKE_ENGINE_SCENARIO ?? 'ok');
  if (!scenario) throw new Error(`FAKE_ENGINE_SCENARIO inválido. Use: ${FAKE_SCENARIOS.join(', ')}.`);
  const scenarios = env.FAKE_ENGINE_SCENARIOS ?? 'disabled';
  if (!['enabled', 'disabled'].includes(scenarios)) throw new Error('FAKE_ENGINE_SCENARIOS deve ser "enabled" ou "disabled".');
  const cacheUrl = env.CACHE_URL || null;
  if (cacheUrl && !/^rediss?:\/\//.test(cacheUrl)) throw new Error('CACHE_URL deve começar com redis:// ou rediss://.');
  const appPublicUrl = env.APP_PUBLIC_URL ? env.APP_PUBLIC_URL.replace(/\/+$/, '') : null;
  if (appPublicUrl && !/^https?:\/\/[^\s/?#]+$/.test(appPublicUrl)) throw new Error('APP_PUBLIC_URL deve ser uma origem http(s), sem caminho (ex.: https://app.exemplo.com).');
  const devAuth = env.ADMIN_AUTH_DEV ?? 'disabled';
  if (!['enabled', 'disabled'].includes(devAuth)) throw new Error('ADMIN_AUTH_DEV deve ser "enabled" ou "disabled".');
  const issuer = env.ADMIN_OIDC_ISSUER || null;
  if (devAuth === 'enabled' && issuer) throw new Error('ADMIN_AUTH_DEV=enabled não pode ser combinado com ADMIN_OIDC_ISSUER (emissor local só em dev e testes).');
  if (issuer && !/^https?:\/\/\S+$/.test(issuer)) throw new Error('ADMIN_OIDC_ISSUER deve ser uma URL http(s).');
  const audience = env.ADMIN_OIDC_AUDIENCE || null;
  if (issuer && !audience) throw new Error('ADMIN_OIDC_AUDIENCE é obrigatória com ADMIN_OIDC_ISSUER.');
  const jwksUrl = env.ADMIN_OIDC_JWKS_URL || null;
  if (jwksUrl && !/^https?:\/\//.test(jwksUrl)) throw new Error('ADMIN_OIDC_JWKS_URL deve ser uma URL http(s).');
  const secretsKey = env.SECRETS_ENCRYPTION_KEY || null;
  if (secretsKey && Buffer.from(secretsKey, 'base64').length !== 32) throw new Error('SECRETS_ENCRYPTION_KEY deve ser 32 bytes em base64.');
  const storageEndpoint = env.STORAGE_ENDPOINT ? env.STORAGE_ENDPOINT.replace(/\/+$/, '') : null;
  let storage: StorageConfig | null = null;
  if (storageEndpoint) {
    const origin = /^https?:\/\/[^\s/]+$/;
    if (!origin.test(storageEndpoint)) throw new Error('STORAGE_ENDPOINT deve ser uma origem http(s) sem caminho.');
    if (!env.STORAGE_ACCESS_KEY_ID || !env.STORAGE_SECRET_ACCESS_KEY) throw new Error('STORAGE_ACCESS_KEY_ID e STORAGE_SECRET_ACCESS_KEY são obrigatórias com STORAGE_ENDPOINT.');
    const uploadEndpoint = (env.STORAGE_UPLOAD_ENDPOINT || storageEndpoint).replace(/\/+$/, '');
    if (!origin.test(uploadEndpoint)) throw new Error('STORAGE_UPLOAD_ENDPOINT deve ser uma origem http(s) sem caminho.');
    const bucket = env.STORAGE_BUCKET || 'resort3d-assets';
    storage = {
      endpoint: storageEndpoint,
      uploadEndpoint,
      region: env.STORAGE_REGION || 'us-east-1',
      bucket,
      accessKeyId: env.STORAGE_ACCESS_KEY_ID,
      secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
      forcePathStyle: (env.STORAGE_FORCE_PATH_STYLE ?? 'true') !== 'false',
      publicBaseUrl: (env.STORAGE_PUBLIC_BASE_URL || `${storageEndpoint}/${bucket}`).replace(/\/+$/, ''),
    };
  }
  return {
    admin: { devAuth: devAuth === 'enabled', oidc: issuer ? { issuer, audience: audience!, jwksUrl } : null },
    storage,
    secretsEncryptionKey: secretsKey,
    databaseUrl: env.DATABASE_URL || null,
    appPublicUrl,
    cacheUrl,
    port: int(env, 'PORT', 3000, 1),
    logLevel,
    corsOrigins: (env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
    bookingEngine: {
      timeoutMs: int(env, 'BOOKING_ENGINE_TIMEOUT_MS', 3000, 1),
      retries: int(env, 'BOOKING_ENGINE_RETRIES', 1),
      backoffMs: int(env, 'BOOKING_ENGINE_BACKOFF_MS', 100),
    },
    availabilityCache: {
      ttlMs: int(env, 'AVAILABILITY_CACHE_TTL_SECONDS', 60) * 1000,
      staleTtlMs: int(env, 'AVAILABILITY_CACHE_STALE_SECONDS', 1800) * 1000,
    },
    fakeEngine: {
      latencyMs: int(env, 'FAKE_ENGINE_LATENCY_MS', 80),
      slowLatencyMs: int(env, 'FAKE_ENGINE_SLOW_LATENCY_MS', 5000),
      failureRate,
      defaultScenario: scenario,
      scenariosEnabled: scenarios === 'enabled',
    },
  };
}

/** The migrate job uses a direct connection (no pooler) when one is given. */
export function loadMigrationConfig(env: Env = process.env): { readonly databaseUrl: string } {
  const databaseUrl = env.MIGRATE_DATABASE_URL || env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Defina MIGRATE_DATABASE_URL ou DATABASE_URL.');
  return { databaseUrl };
}
