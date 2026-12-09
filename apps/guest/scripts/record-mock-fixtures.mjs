// Records the mock fixtures from the real API (seed + FakeBookingEngine), in-process, so the MSW mock
// never invents data: the backend seed stays the single source (docs/review/F1-DES.md "Dados").
// Requires `npm run build -w apps/api` first. Usage: npm run mocks:record -w apps/guest
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const apiDist = resolve(here, '../../api/dist');
const out = resolve(here, '../src/mocks/fixtures');
mkdirSync(out, { recursive: true });

const { loadConfig } = await import(pathToFileURL(resolve(apiDist, 'bootstrap/config.js')).href);
const { createApp } = await import(pathToFileURL(resolve(apiDist, 'bootstrap/create-app.js')).href);
const config = loadConfig({ LOG_LEVEL: 'error', FAKE_ENGINE_LATENCY_MS: '0', FAKE_ENGINE_SCENARIOS: 'enabled', PORT: '1' });
const { app } = await createApp(config);
await app.listen(0, '127.0.0.1');
const base = await app.getUrl();

/** Canonical searches of the demo (shared in docs and used by the QA smoke test). */
export const SEARCHES = [
  { id: 'family', body: { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [4, 9] } } },
  { id: 'couple', body: { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [] } } },
  { id: 'big-family', body: { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 4, childrenAges: [2, 6, 10] } } },
];
const SLUGS = ['resort-demo', 'resort-teste'];
const LANGS = ['pt-BR', 'es', 'en'];

async function call(path, init = {}) {
  const res = await fetch(`${base}${path}`, init);
  return { status: res.status, body: await res.json() };
}

const recordedFrom = 'apps/api (seed + FakeBookingEngine), in-process';
// Two files: the mock loads the searches lazily (src/mocks/handlers.ts), keeping them out of the first chunk.
const fixture = { recordedFrom, resorts: {}, manifests: {}, problems: {} };
const searches = [];
for (const slug of SLUGS) {
  fixture.resorts[slug] = {};
  for (const lang of LANGS) {
    const r = await call(`/v1/resorts/${slug}`, { headers: { 'Accept-Language': lang } });
    if (r.status !== 200) throw new Error(`GET resort ${slug} ${lang}: ${r.status}`);
    fixture.resorts[slug][lang] = r.body;
  }
  const m = await call(`/v1/resorts/${slug}/scene-manifest`);
  fixture.manifests[slug] = m.body;
  for (const s of SEARCHES) {
    for (const scenario of ['ok', 'sold-out']) {
      const r = await call(`/v1/resorts/${slug}/availability-search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': 'pt-BR', 'X-Fake-Engine-Scenario': scenario },
        body: JSON.stringify(s.body),
      });
      searches.push({ slug, id: s.id, scenario, request: s.body, status: r.status, body: r.body });
    }
  }
}
const nf = await call('/v1/resorts/nao-existe');
fixture.problems.notFound = nf.body;
const down = await call('/v1/resorts/resort-demo/availability-search', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Fake-Engine-Scenario': 'down' },
  body: JSON.stringify(SEARCHES[0].body),
});
fixture.problems.engineDown = { status: down.status, body: down.body };
await app.close();

const write = (name, data) => writeFileSync(resolve(out, name), `${JSON.stringify(data, null, 1)}\n`);
write('api-recording.json', fixture);
write('api-recording.searches.json', { recordedFrom, searches });
console.log(`gravado: ${SLUGS.length} resorts × ${LANGS.length} idiomas, ${searches.length} buscas, problemas: ${Object.keys(fixture.problems).join(', ')}`);
