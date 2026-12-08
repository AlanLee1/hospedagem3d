/**
 * Generates contracts/scene/examples/<slug>.manifest.json from the seed (single source).
 *   npm run seed:manifest            → writes the files
 *   npm run seed:manifest -- --check → fails if the files are out of date (for CI)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resortFromSeed, toSceneManifest } from '../src/modules/catalog/index.js';
import { seed } from '../src/seed/index.js';

const here = dirname(fileURLToPath(import.meta.url));
export const EXAMPLES_DIR = resolve(here, '../../../contracts/scene/examples');

export function renderManifests(): Array<{ file: string; content: string }> {
  return seed.resorts.map((r) => ({
    file: resolve(EXAMPLES_DIR, `${r.slug}.manifest.json`),
    content: `${JSON.stringify(toSceneManifest(resortFromSeed(r)), null, 2)}\n`,
  }));
}

function main(): void {
  const check = process.argv.includes('--check');
  mkdirSync(EXAMPLES_DIR, { recursive: true });
  let stale = 0;
  for (const { file, content } of renderManifests()) {
    if (check) {
      let current = '';
      try {
        current = readFileSync(file, 'utf8');
      } catch {
        /* missing file counts as stale */
      }
      if (current.replace(/\r\n/g, '\n') !== content) {
        stale++;
        console.error(`desatualizado: ${file}`);
      }
    } else {
      writeFileSync(file, content);
      console.log(`gerado: ${file}`);
    }
  }
  if (stale > 0) {
    console.error('Rode "npm run seed:manifest -w apps/api".');
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
