import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SceneManifest } from '@resort3d/api-client';

export const demoManifest = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../../contracts/scene/examples/resort-demo.manifest.json'), 'utf8'),
) as SceneManifest;
