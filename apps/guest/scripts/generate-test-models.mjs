// Generates the synthetic glTF test models (spike F1) from the C5 example manifests: boxes only, no real data.
// Output under public/assets/<slug>/models/ = the relative URLs of the manifests (resolved against the app base).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modelFromManifest } from '../../../packages/scene/scripts/glb-writer.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const examples = resolve(here, '../../../contracts/scene/examples');
for (const slug of ['resort-demo', 'resort-teste']) {
  const manifest = JSON.parse(readFileSync(resolve(examples, `${slug}.manifest.json`), 'utf8'));
  const files = [
    [manifest.assets.model.url, modelFromManifest(manifest, { detail: true })],
    ...(manifest.assets.lods ?? []).map((l) => [l.url, modelFromManifest(manifest, { detail: l.level === 0 })]),
  ];
  for (const [url, bytes] of files) {
    const target = resolve(here, '../public', url.replace(/^\//, ''));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    console.log(`${url}: ${bytes.byteLength} bytes`);
  }
}
