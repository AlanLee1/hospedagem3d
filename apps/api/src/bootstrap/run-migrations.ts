import pg from 'pg';
import type { Seed } from '../seed/types.js';
import { migrate } from '../shared/db/migrator.js';
import { seedDatabase } from './seed-database.js';

/** Release step (C8 R9): migrations and seed in one transaction, over a direct connection. */
export async function runMigrations(connectionString: string, seed: Seed): Promise<{ applied: string[] }> {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    const applied = await migrate(client);
    await seedDatabase(client, seed);
    await client.query('COMMIT');
    return { applied };
  } finally {
    // Ending the connection rolls back anything left uncommitted.
    await client.end();
  }
}
