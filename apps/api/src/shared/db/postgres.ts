import pg from 'pg';
import { DependencyUnavailableError } from '../application/errors.js';
import type { TenantId } from '../kernel/index.js';
import { migrationNames } from './migrator.js';

export const APP_ROLE = 'resort3d_app';

export interface DatabaseOptions {
  readonly connectionString: string;
  /** Small on purpose: serverless instances and a transaction-mode pooler (ADR-0006). */
  readonly max?: number;
  readonly onError?: (error: Error) => void;
}

const NETWORK_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE']);
/** SQLSTATE: class 08 (connection), server shutting down or starting up, too many connections. */
const UNAVAILABLE_SQLSTATE = /^(08...|57P0[123]|53300)$/;
/** pg reports its own timeouts and dropped sockets without a code. */
const UNAVAILABLE_MESSAGE = /connection terminated|timeout exceeded when trying to connect|query read timeout|not queryable/i;

/** True when the database could not be reached, as opposed to a query that is wrong. */
export function isConnectionFailure(error: unknown): error is Error {
  if (!(error instanceof Error)) return false;
  const { code } = error as Error & { code?: unknown };
  if (typeof code === 'string' && (NETWORK_CODES.has(code) || UNAVAILABLE_SQLSTATE.test(code))) return true;
  return UNAVAILABLE_MESSAGE.test(error.message);
}

/**
 * Postgres access of the API. Every statement runs inside a transaction as the restricted
 * role, with `app.tenant_id` set locally, so Row Level Security applies and nothing leaks
 * to the next user of a pooled connection. No session state and no named statements.
 */
export class Database {
  private readonly pool: pg.Pool;

  constructor(options: DatabaseOptions) {
    this.pool = new pg.Pool({
      connectionString: options.connectionString,
      max: options.max ?? 3,
      connectionTimeoutMillis: 2000,
      query_timeout: 5000,
    });
    // An idle connection dropped by the server must not crash the process.
    this.pool.on('error', (error) => options.onError?.(error));
  }

  withTenant<T>(tenant: TenantId, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    return this.transaction(tenant, work);
  }

  /** No tenant: RLS hides every row. Only for the tenant resolvers and the health check. */
  withoutTenant<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    return this.transaction('', work);
  }

  /** Reachable and fully migrated. */
  async isReady(): Promise<boolean> {
    const expected = await migrationNames();
    const { rows } = await this.withoutTenant((c) =>
      c.query<{ applied: number }>('SELECT count(*)::int AS applied FROM schema_migrations WHERE name = ANY($1)', [expected]),
    );
    return rows[0]?.applied === expected.length;
  }

  close(): Promise<void> {
    return this.pool.end();
  }

  private async transaction<T>(tenant: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    try {
      return await this.run(tenant, work);
    } catch (error) {
      throw isConnectionFailure(error) ? new DependencyUnavailableError('database', error) : error;
    }
  }

  private async run<T>(tenant: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let broken = false;
    try {
      await client.query(`BEGIN; SET LOCAL ROLE ${APP_ROLE}`);
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenant]);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {
        broken = true;
      });
      throw error;
    } finally {
      client.release(broken);
    }
  }
}
