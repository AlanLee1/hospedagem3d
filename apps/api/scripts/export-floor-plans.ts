/**
 * Writes the floor plans of the seed as static files, under each `plan2d.url`, inside a public
 * directory. For builds without the API (static demo). A relative <dir> is resolved from the repository
 * root, whatever the current directory. Usage: npm run plans:export -w apps/api -- <dir>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderFloorPlanSvg, resortFromSeed } from '../src/modules/catalog/index.js';
import { seed } from '../src/seed/index.js';

const target = process.argv[2];
if (!target) {
  console.error('Informe o diretório de destino.');
  process.exit(1);
}
const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
const root = resolve(repositoryRoot, target);
for (const resort of seed.resorts.map(resortFromSeed)) {
  for (const floor of resort.buildings.flatMap((b) => b.floors)) {
    const file = resolve(root, `.${floor.plan2dUrl}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, renderFloorPlanSvg(resort, floor.id));
  }
}
