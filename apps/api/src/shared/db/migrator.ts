import { readFile, readdir } from 'node:fs/promises';
import type pg from 'pg';

const MIGRATIONS_DIR = new URL('./migrations/', import.meta.url);
/** Arbitrary constant: only one migration job runs at a time. */
const LOCK_ID = 7_310_522;

export async function migrationNames(): Promise<string[]> {
  return (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
}

/**
 * Applies pending SQL migrations in file-name order. Idempotent. Must run inside a transaction
 * opened by the caller: all or nothing, and safe behind a transaction-mode pooler.
 */
export async function migrate(client: pg.ClientBase): Promise<string[]> {
  await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_ID]);
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  const applied: string[] = [];
  for (const name of await migrationNames()) {
    if (done.has(name)) continue;
    await client.query(await readFile(new URL(name, MIGRATIONS_DIR), 'utf8'));
    await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    applied.push(name);
  }
  return applied;
}
