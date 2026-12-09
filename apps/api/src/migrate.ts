import { loadMigrationConfig } from './bootstrap/config.js';
import { runMigrations } from './bootstrap/run-migrations.js';
import { seed } from './seed/index.js';
import { JsonLogger } from './shared/http/json-logger.js';

const logger = new JsonLogger('info', undefined, 'migrate');

try {
  const { databaseUrl } = loadMigrationConfig();
  const { applied } = await runMigrations(databaseUrl, seed);
  logger.write('info', 'migrations and seed done', { applied, tenants: seed.tenants.length });
} catch (error) {
  // pg error messages carry no credentials.
  logger.write('error', 'migration failed', { error: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
}
