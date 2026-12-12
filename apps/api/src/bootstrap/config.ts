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
  readonly fakeEngine: {
    readonly latencyMs: number;
    readonly slowLatencyMs: number;
    readonly failureRate: number;
    readonly defaultScenario: FakeScenario;
    /** Accept X-Fake-Engine-Scenario per request. Test profiles only. */
    readonly scenariosEnabled: boolean;
  };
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
  return {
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
