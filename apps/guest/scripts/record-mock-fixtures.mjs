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
// A fixed clock keeps the recording reproducible. FAILURE_RATE 1 + `random` below let the recorder
// switch the engine off for requests without a scenario header, to record a real `stale` answer.
let now = Date.parse('2026-12-07T15:00:00Z');
let engineFails = false;
const config = loadConfig({
  LOG_LEVEL: 'error', FAKE_ENGINE_LATENCY_MS: '0', FAKE_ENGINE_SCENARIOS: 'enabled', PORT: '1',
  FAKE_ENGINE_FAILURE_RATE: '1', FAKE_ENGINE_SLOW_LATENCY_MS: '200', BOOKING_ENGINE_TIMEOUT_MS: '50',
});
const { app } = await createApp(config, { clock: { now: () => new Date(now) }, random: () => (engineFails ? 0 : 1) });
await app.listen(0, '127.0.0.1');
const base = await app.getUrl();

const stay = (adults, childrenAges, checkOut = '2027-01-14') => ({ checkIn: '2027-01-10', checkOut, occupancy: { adults, childrenAges } });
const couple = stay(2, []);
const family = stay(2, [4, 9]);

/** Canonical searches of the demo (shared in docs and used by the QA e2e; DS-xx: estrategia.md 4.2). */
export const SEARCHES = [
  { id: 'family', body: family }, // DS-02
  { id: 'couple', body: couple }, // DS-01 (DS-09: scenario sold-out; DS-10: scenarios down/slow/invalid)
  { id: 'big-family', body: stay(4, [2, 6, 10]) },
  { id: 'edge-ages', body: stay(2, [0, 17], '2027-01-12') }, // DS-03
  { id: 'no-fit', body: stay(6, [3, 5, 8, 11]) }, // DS-06
];
const SLUGS = ['resort-demo', 'resort-teste'];

/** Filtered searches, resort-demo only (POI and category ids are its own), scenario `ok`. */
const filteredSearches = (categories) => {
  const connecting = categories.find((c) => c.code === 'familia-conjugado').id;
  return [
    { id: 'accessible-ground', body: couple, filters: { accessible: true, floors: [0] } }, // DS-07
    { id: 'pet-lake', body: couple, filters: { views: ['lake'], petFriendly: true } }, // DS-08
    { id: 'view-pool', body: couple, filters: { views: ['pool'] } },
    { id: 'near-water-park', body: couple, filters: { near: ['water-park'] } },
    { id: 'half-board', body: couple, filters: { boardTypes: ['half-board'] } },
    { id: 'price-800-1200', body: couple, filters: { priceRange: { min: 80000, max: 120000 } } },
    { id: 'ground-floor', body: couple, filters: { floors: [0] } },
    { id: 'connecting', body: couple, filters: { categoryIds: [connecting] } },
    { id: 'empty', body: couple, filters: { views: ['lake'], accessible: true } }, // "empty by filters" state
    { id: 'family-pool-water-park', body: family, filters: { views: ['pool'], near: ['water-park'] } },
  ].map((s) => ({ id: s.id, body: { ...s.body, filters: s.filters } }));
};
const LANGS = ['pt-BR', 'es', 'en'];

async function call(path, init = {}) {
  const res = await fetch(`${base}${path}`, init);
  return { status: res.status, body: await res.json() };
}

function search(slug, body, scenario) {
  return call(`/v1/resorts/${slug}/availability-search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': 'pt-BR', ...(scenario ? { 'X-Fake-Engine-Scenario': scenario } : {}) },
    body: JSON.stringify(body),
  });
}

async function record(slug, s, scenario) {
  const r = await search(slug, s.body, scenario);
  if (r.status !== 200) throw new Error(`${slug} ${s.id} ${scenario}: ${r.status} ${JSON.stringify(r.body)}`);
  searches.push({ slug, id: s.id, scenario, request: s.body, status: r.status, body: r.body });
}

const recordedFrom = 'apps/api (seed + FakeBookingEngine), in-process';
// Separate files: the mock loads searches and rooms lazily (src/mocks/handlers.ts), keeping them out of the first chunk.
const fixture = { recordedFrom, resorts: {}, manifests: {}, problems: {} };
const searches = [];
// Room details carry no localized text: one recording per room.
const rooms = {};
for (const slug of SLUGS) {
  fixture.resorts[slug] = {};
  for (const lang of LANGS) {
    const r = await call(`/v1/resorts/${slug}`, { headers: { 'Accept-Language': lang } });
    if (r.status !== 200) throw new Error(`GET resort ${slug} ${lang}: ${r.status}`);
    fixture.resorts[slug][lang] = r.body;
  }
  const m = await call(`/v1/resorts/${slug}/scene-manifest`);
  fixture.manifests[slug] = m.body;
  rooms[slug] = {};
  for (const room of m.body.rooms) {
    const r = await call(`/v1/resorts/${slug}/rooms/${room.roomId}`);
    if (r.status !== 200) throw new Error(`GET room ${slug} ${room.number}: ${r.status}`);
    rooms[slug][room.roomId] = r.body;
  }
  for (const s of SEARCHES) {
    for (const scenario of ['ok', 'sold-out']) await record(slug, s, scenario);
  }
  if (slug === 'resort-demo') {
    for (const s of filteredSearches(fixture.resorts[slug]['pt-BR'].categories)) await record(slug, s, 'ok');
  }
}

// Handoff (C3 1.3.0, S4): one recording per offer a recorded `ok` search shows (category x board, plus the
// first selectable exact room of each category), so the mock hands out only links the engine really built.
const handoffs = [];
function handoff(slug, body, scenario) {
  return call(`/v1/resorts/${slug}/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': 'pt-BR', ...(scenario ? { 'X-Fake-Engine-Scenario': scenario } : {}) },
    body: JSON.stringify(body),
  });
}
for (const hit of searches.filter((x) => x.scenario === 'ok' && !('filters' in x.request))) {
  for (const category of hit.body.categories.filter((c) => c.available)) {
    const selections = category.offers.map((o) => ({ categoryId: category.categoryId, boardType: o.boardType }));
    const exact = hit.body.rooms.find((r) => r.categoryId === category.categoryId && r.exactRoomSelectable);
    if (exact) selections.push({ categoryId: category.categoryId, boardType: category.offers[0].boardType, roomId: exact.roomId });
    for (const selection of selections) {
      const request = { selection, search: hit.request };
      const r = await handoff(hit.slug, request);
      if (r.status !== 201) throw new Error(`handoff ${hit.slug} ${hit.id} ${JSON.stringify(selection)}: ${r.status} ${JSON.stringify(r.body)}`);
      handoffs.push({ slug: hit.slug, searchId: hit.id, selection, search: hit.request, status: r.status, body: r.body });
    }
  }
}
// Failure scenarios: the same selection the demo couple would pick, with each engine behaviour.
const probe = handoffs.find((h) => h.slug === 'resort-demo' && h.searchId === 'couple' && !h.selection.roomId);
const handoffProblems = {};
for (const [name, scenario, status] of [['engineDown', 'down', 503], ['engineTimeout', 'slow', 504], ['engineInvalid', 'invalid', 502], ['soldOut', 'sold-out', 409]]) {
  const r = await handoff('resort-demo', { selection: probe.selection, search: probe.search }, scenario);
  if (r.status !== status) throw new Error(`handoff ${name}: ${r.status}`);
  handoffProblems[name] = { status: r.status, body: r.body };
}
fixture.problems.handoff = handoffProblems;

// `stale` (mock-only scenario name): cache a quote, let it expire, then fail the engine.
for (const s of SEARCHES.slice(0, 2)) {
  await search('resort-demo', s.body);
  now += 120_000;
  engineFails = true;
  const r = await search('resort-demo', s.body);
  engineFails = false;
  if (r.body.stale !== true) throw new Error(`stale ${s.id}: ${r.status}`);
  searches.push({ slug: 'resort-demo', id: s.id, scenario: 'stale', request: s.body, status: r.status, body: r.body });
}
const nf = await call('/v1/resorts/nao-existe');
fixture.problems.notFound = nf.body;
fixture.problems.roomNotFound = (await call('/v1/resorts/resort-demo/rooms/00000000-0000-4000-8000-00000000ffff')).body;
for (const [name, scenario, status] of [['engineDown', 'down', 503], ['engineTimeout', 'slow', 504], ['engineInvalid', 'invalid', 502]]) {
  const r = await search('resort-demo', SEARCHES[0].body, scenario);
  if (r.status !== status) throw new Error(`${name}: ${r.status}`);
  fixture.problems[name] = { status: r.status, body: r.body };
}
await app.close();

const write = (name, data) => writeFileSync(resolve(out, name), `${JSON.stringify(data, null, 1)}\n`);
write('api-recording.json', fixture);
write('api-recording.searches.json', { recordedFrom, searches });
write('api-recording.rooms.json', { recordedFrom, rooms });
write('api-recording.handoffs.json', { recordedFrom, handoffs });
console.log(`gravado: ${SLUGS.length} resorts × ${LANGS.length} idiomas, ${searches.length} buscas, ${handoffs.length} handoffs, problemas: ${Object.keys(fixture.problems).join(', ')}`);
