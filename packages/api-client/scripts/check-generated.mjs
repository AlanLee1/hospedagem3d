// Fails when src/generated is out of date with the OpenAPI contract (contract drift).
// Generates into a temp folder and compares: never rewrites the versioned files (runs in `lint`).
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createClient } from '@hey-api/openapi-ts';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, 'src/generated/guest');
const tmp = mkdtempSync(join(tmpdir(), 'r3d-openapi-'));
const read = (d) => Object.fromEntries(readdirSync(d).map((f) => [f, readFileSync(join(d, f), 'utf8').replace(/\r\n/g, '\n')]));
try {
  await createClient({
    input: join(root, '../../contracts/api/guest.openapi.yaml'),
    output: { path: tmp, clean: true },
    plugins: ['@hey-api/typescript'],
    logs: { level: 'silent' },
  });
  const current = read(dir);
  const expected = read(tmp);
  const changed = Object.keys({ ...current, ...expected }).filter((f) => current[f] !== expected[f]);
  if (changed.length) {
    console.error(`Tipos gerados desatualizados em relação ao OpenAPI: ${changed.join(', ')}. Rode npm run generate -w @resort3d/api-client e versione.`);
    process.exitCode = 1;
  } else {
    console.log('Tipos gerados em dia com contracts/api/guest.openapi.yaml.');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
