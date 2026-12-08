// Fails when src/generated is out of date with the OpenAPI contract (contract drift).
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'src/generated/guest';
const snapshot = () => Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
const before = snapshot();
execSync('npx openapi-ts', { stdio: 'inherit' });
const after = snapshot();
const changed = Object.keys({ ...before, ...after }).filter((f) => before[f] !== after[f]);
if (changed.length) {
  console.error(`Tipos gerados desatualizados em relação ao OpenAPI: ${changed.join(', ')}. Rode npm run generate e versione.`);
  process.exit(1);
}
console.log('Tipos gerados em dia com contracts/api/guest.openapi.yaml.');
