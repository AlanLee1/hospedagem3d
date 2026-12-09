import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed, seedIds } from '../../src/seed/index.js';
import { startTestApp, TEST_NOW, type TestApp } from '../helpers/app.js';
import { createContractsAjv, readJson, responseValidator } from '../helpers/contracts.js';

const ajv = createContractsAjv();
const SEARCH = '/v1/resorts/{slug}/availability-search';

/** Asserts the response matches C3 for that operation and status. */
function expectContract(res: request.Response, method: string, template: string) {
  const mediaType = (res.headers['content-type'] ?? '').split(';')[0]!;
  const validate = responseValidator(ajv, method, template, res.status, mediaType);
  const ok = validate(res.body);
  expect(validate.errors ?? [], `${method} ${template} ${res.status}`).toEqual([]);
  expect(ok).toBe(true);
}

const family = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [4, 9] } };
const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
const teste = seed.resorts.find((r) => r.slug === 'resort-teste')!;

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp();
});
afterAll(async () => {
  await t.app.close();
});

const search = (body: unknown, slug = 'resort-demo', headers: Record<string, string> = {}) =>
  request(t.server).post(`/v1/resorts/${slug}/availability-search`).set(headers).send(body as object);

describe('GET /v1/resorts/{slug}', () => {
  it('returns the public resort as documented in C3 (theme in C1 format)', async () => {
    const res = await request(t.server).get('/v1/resorts/resort-demo');
    expect(res.status).toBe(200);
    expectContract(res, 'get', '/v1/resorts/{slug}');
    expect(res.headers['content-language']).toBe('pt-BR');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f]{32}$/);
    expect(res.body).toMatchObject({ id: demo.id, slug: 'resort-demo', currency: 'BRL', exactRoomPolicy: { active: true, fee: { amount: 15000, currency: 'BRL' } } });
    expect(res.body.categories).toHaveLength(6);
    expect(res.body.pois).toHaveLength(8);
    const example = readJson('design-tokens/examples/tenant-theme.valid.json') as { logo: object };
    expect(res.body.theme).toEqual({ ...example, logo: { ...example.logo, url: '/assets/resort-demo/logo.svg' } });
  });

  it('localizes texts by Accept-Language', async () => {
    const res = await request(t.server).get('/v1/resorts/resort-demo').set('Accept-Language', 'es-AR,es;q=0.9,en;q=0.5');
    expect(res.headers['content-language']).toBe('es');
    expect(res.body.categories.map((c: { name: string }) => c.name)).toContain('Estándar Jardín');
  });

  it('answers 404 Problem Details for an unknown resort', async () => {
    const res = await request(t.server).get('/v1/resorts/nao-existe').set('X-Request-Id', 'trace-abc');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expectContract(res, 'get', '/v1/resorts/{slug}');
    expect(res.body).toMatchObject({ type: 'urn:resort3d:problem:not-found', status: 404, traceId: 'trace-abc', instance: '/v1/resorts/nao-existe' });
  });
});

describe('Problem Details texts and access log (F1-BE-D02, D03, D04)', () => {
  it.each([
    ['pt-BR', 'Recurso não encontrado', 'Resort "nao-existe" não encontrado.'],
    ['es', 'Recurso no encontrado', 'Resort "nao-existe" no encontrado.'],
    ['en', 'Resource not found', 'Resort "nao-existe" not found.'],
  ])('404 follows Accept-Language %s', async (language, title, detail) => {
    const res = await request(t.server).get('/v1/resorts/nao-existe').set('Accept-Language', language);
    expect(res.headers['content-language']).toBe(language);
    expect(res.headers.vary).toContain('Accept-Language');
    expect(res.body).toMatchObject({ type: 'urn:resort3d:problem:not-found', title, detail });
  });

  it.each([
    ['pt-BR', 'Corpo da requisição grande demais'],
    ['es', 'El cuerpo de la solicitud es demasiado grande'],
    ['en', 'Request body too large'],
  ])('413 has a localized title (%s)', async (language, title) => {
    const res = await search({ ...family, checkIn: 'x'.repeat(200_000) }, 'resort-demo', { 'Accept-Language': language });
    expect(res.status).toBe(413);
    expectContract(res, 'post', SEARCH);
    expect(res.body).toMatchObject({ type: 'urn:resort3d:problem:http-413', title });
  });

  it('localizes validation and engine failures, keeping the codes', async () => {
    const invalid = await search({ ...family, filters: { views: ['mar'] } }, 'resort-demo', { 'Accept-Language': 'en' });
    expect(invalid.body).toMatchObject({ title: 'Invalid request', detail: 'The request has 1 error.' });
    expect(invalid.body.errors[0]).toMatchObject({ code: 'VIEW_TYPE_INVALID', pointer: '/filters/views/0' });
    const down = await search(family, 'resort-demo', { 'Accept-Language': 'es', 'X-Fake-Engine-Scenario': 'down' });
    expect(down.body.title).toBe('Motor de reservas no disponible');
  });

  it('agrees in gender: "Vista inválida" and "Regime inválido"', async () => {
    const res = await search({ ...family, filters: { views: ['mar'] } });
    expect(res.body.detail).toBe('Vista inválida: "mar". Use: lake, pool, garden, forest.');
    const board = await search({ ...family, filters: { boardTypes: ['buffet'] } });
    expect(board.body.detail).toContain('Regime inválido: "buffet".');
  });

  it('logs the route template, never the raw URL, and does not echo free text', async () => {
    t.logs.length = 0;
    const typed = 'maria.silva@example.test';
    const long = 'a'.repeat(3000);
    const first = await search(family, typed);
    const second = await request(t.server).get(`/v1/resorts/${long}`);
    await request(t.server).get(`/nada/${typed}?cpf=123`);
    expect([first.status, second.status]).toEqual([404, 404]);
    expect(first.body.detail).toBe('Resort não encontrado.');
    expect(second.body.detail).toBe('Resort não encontrado.');
    expect(second.body.instance.length).toBeLessThanOrEqual(200);
    const routes = t.logs.map((l) => JSON.parse(l)).filter((l) => l.message === 'request completed').map((l) => l.route);
    expect(routes).toEqual(['/v1/resorts/:slug/availability-search', '/v1/resorts/:slug', 'unmatched']);
    expect(t.logs.join('\n')).not.toMatch(/maria|aaaaaaaaaa|cpf/);
  });
});

describe('GET /v1/resorts/{slug}/scene-manifest', () => {
  it('serves the C5 manifest, identical to the published example, with ETag', async () => {
    const res = await request(t.server).get('/v1/resorts/resort-demo/scene-manifest');
    expect(res.status).toBe(200);
    expectContract(res, 'get', '/v1/resorts/{slug}/scene-manifest');
    expect(res.body).toEqual(readJson('scene/examples/resort-demo.manifest.json'));
    expect(res.body.rooms).toHaveLength(120);
    expect(res.headers.etag).toMatch(/^"[0-9a-f]{16}"$/);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    const resort = await request(t.server).get('/v1/resorts/resort-demo');
    expect(resort.body.sceneManifest.etag).toBe(res.headers.etag);

    const again = await request(t.server).get('/v1/resorts/resort-demo/scene-manifest').set('If-None-Match', res.headers.etag!);
    expect(again.status).toBe(304);
  });
});

describe('POST /v1/resorts/{slug}/availability-search', () => {
  it('DS-02: family search answers per C3, deterministic prices, Família Conjugado offered', async () => {
    const res = await search(family);
    expect(res.status).toBe(200);
    expectContract(res, 'post', SEARCH);
    expect(res.body).toMatchObject({ nights: 4, currency: 'BRL', stale: false, occupancy: family.occupancy });
    expect(res.body.rooms).toHaveLength(120);
    const familyCat = res.body.categories.find((c: { categoryId: string }) => c.categoryId === seedIds.category('resort-demo', 'familia-conjugado'));
    expect(familyCat.available).toBe(true);
    expect(familyCat.fromNightly.amount).toBeGreaterThan(0);
    const second = await search(family);
    expect(second.body.categories).toEqual(res.body.categories);
    expect(second.body.rooms).toEqual(res.body.rooms);
  });

  it('DS-01: Superior Piscina totals follow the published rounding (F1-BE-D01)', async () => {
    const res = await search({ checkIn: '2027-01-07', checkOut: '2027-01-11', occupancy: { adults: 2 } });
    const superior = res.body.categories.find((c: any) => c.categoryId === seedIds.category('resort-demo', 'superior-piscina'));
    const breakfast = superior.offers.find((o: any) => o.boardType === 'breakfast');
    expect([breakfast.nightlyFrom.amount, breakfast.total.amount]).toEqual([102400, 450400]); // 2 × 102 400 (Thu, Sun) + 2 × 122 800 (Fri, Sat)
  });

  it('DS-03: accepts child ages 0 and 17', async () => {
    const res = await search({ checkIn: '2027-01-10', checkOut: '2027-01-12', occupancy: { adults: 2, childrenAges: [0, 17] } });
    expect(res.status).toBe(200);
  });

  it.each([[[18]], [[-1]]])('DS-04: child age %j → 400 with pointer', async (ages) => {
    const res = await search({ ...family, occupancy: { adults: 2, childrenAges: ages } });
    expect(res.status).toBe(400);
    expectContract(res, 'post', SEARCH);
    expect(res.body.errors).toEqual([expect.objectContaining({ pointer: '/occupancy/childrenAges/0', code: 'CHILD_AGE_OUT_OF_RANGE' })]);
  });

  it('DS-05: check-out not after check-in, and check-in in the past → 400', async () => {
    const swapped = await search({ ...family, checkIn: '2027-01-14', checkOut: '2027-01-10' });
    expect(swapped.status).toBe(400);
    expect(swapped.body.errors[0]).toMatchObject({ code: 'CHECKOUT_NOT_AFTER_CHECKIN', pointer: '/checkOut' });
    const past = await search({ ...family, checkIn: '2026-12-06', checkOut: '2026-12-08' });
    expect(past.status).toBe(400);
    expect(past.body.errors[0]).toMatchObject({ code: 'CHECKIN_IN_PAST', pointer: '/checkIn' });
  });

  it('DS-06: 6 adults + 4 children → no category fits, no price', async () => {
    const res = await search({ ...family, occupancy: { adults: 6, childrenAges: [1, 2, 3, 4] } });
    expect(res.status).toBe(200);
    expect(res.body.categories.every((c: any) => !c.available && c.unavailableReason === 'occupancy-exceeded' && c.fromNightly === null)).toBe(true);
    expect(res.body.rooms.some((r: { available: boolean }) => r.available)).toBe(false);
  });

  it('DS-07: accessible + ground floor → only Acessível Térreo rooms match', async () => {
    const res = await search({ ...family, occupancy: { adults: 2 }, filters: { accessible: true, floors: [0] } });
    const matching = res.body.rooms.filter((r: any) => r.matchesFilters).map((r: any) => r.number).sort();
    expect(matching).toEqual(['A-101', 'A-102', 'B-101', 'B-102', 'C-101', 'C-102']);
    const accessibleCategory = seedIds.category('resort-demo', 'acessivel-terreo');
    expect(res.body.rooms.filter((r: any) => r.matchesFilters).every((r: any) => r.categoryId === accessibleCategory)).toBe(true);
  });

  it('DS-08: pet friendly + lake view → small known set', async () => {
    const res = await search({ ...family, occupancy: { adults: 2 }, filters: { petFriendly: true, views: ['lake'] } });
    expect(res.body.rooms.filter((r: any) => r.matchesFilters).map((r: any) => r.number)).toEqual(['A-409', 'A-410']);
  });

  it('rejects unknown fields and wrong types (C3 StaySearch is closed)', async () => {
    const res = await search({ ...family, tenantId: 'x', occupancy: { adults: '2' }, filters: { views: 'lake', priceRange: [] } });
    expect(res.status).toBe(400);
    expectContract(res, 'post', SEARCH);
    expect(res.body.errors.map((e: any) => [e.code, e.pointer])).toEqual([
      ['FIELD_UNKNOWN', '/tenantId'],
      ['TYPE_NUMBER', '/occupancy/adults'],
      ['TYPE_ARRAY', '/filters/views'],
      ['TYPE_OBJECT', '/filters/priceRange'],
    ]);
    const malformed = await request(t.server).post('/v1/resorts/resort-demo/availability-search').set('Content-Type', 'application/json').send('{bad');
    expect(malformed.status).toBe(400);
    expect(malformed.headers['content-type']).toContain('application/problem+json');
  });

  it('rejects an unknown POI in "near"', async () => {
    const res = await search({ ...family, filters: { near: ['casino'] } });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toMatchObject({ code: 'NEAR_POI_UNKNOWN', pointer: '/filters/near/0' });
  });
});

describe('fake engine scenarios (X-Fake-Engine-Scenario, test mode)', () => {
  const scenario = (name: string) => search(family, 'resort-demo', { 'X-Fake-Engine-Scenario': name });

  it.each([
    ['down', 503, 'booking-engine-unavailable'],
    ['fora-do-ar', 503, 'booking-engine-unavailable'],
    ['invalid', 502, 'booking-engine-invalid-response'],
    ['dados-invalidos', 502, 'booking-engine-invalid-response'],
    ['slow', 504, 'booking-engine-timeout'],
  ])('%s → %i Problem Details and no price', async (name, status, type) => {
    const res = await scenario(name);
    expect(res.status).toBe(status);
    expectContract(res, 'post', SEARCH);
    expect(res.body.type).toBe(`urn:resort3d:problem:${type}`);
    expect(JSON.stringify(res.body)).not.toMatch(/amount/);
  });

  it.each(['sold-out', 'esgotado'])('%s → 200 with every category sold out', async (name) => {
    const res = await scenario(name);
    expect(res.status).toBe(200);
    expectContract(res, 'post', SEARCH);
    expect(res.body.categories.filter((c: any) => c.available)).toHaveLength(0);
    expect(res.body.categories.some((c: any) => c.unavailableReason === 'sold-out')).toBe(true);
  });

  it('normal → same result as without header', async () => {
    const plain = await search(family);
    const normal = await scenario('normal');
    expect(normal.body.categories).toEqual(plain.body.categories);
  });

  it('unknown scenario → 400', async () => {
    const res = await scenario('meteoro');
    expect(res.status).toBe(400);
    expect(res.body.type).toBe('urn:resort3d:problem:validation');
  });

  it('header is ignored when FAKE_ENGINE_SCENARIOS is not enabled', async () => {
    const prod = await startTestApp({ FAKE_ENGINE_SCENARIOS: 'disabled' });
    try {
      const res = await request(prod.server).post('/v1/resorts/resort-demo/availability-search').set('X-Fake-Engine-Scenario', 'down').send(family);
      expect(res.status).toBe(200);
    } finally {
      await prod.app.close();
    }
  });
});

describe('engine failure with cached quote → stale price, never invented', () => {
  it('serves the last quote marked stale after the fresh TTL', async () => {
    let now = TEST_NOW.getTime();
    let failing = false;
    const s = await startTestApp(
      { FAKE_ENGINE_FAILURE_RATE: '1', AVAILABILITY_CACHE_TTL_SECONDS: '60' },
      { clock: { now: () => new Date(now) }, random: () => (failing ? 0 : 1) },
    );
    try {
      const fresh = await request(s.server).post('/v1/resorts/resort-demo/availability-search').send(family);
      expect(fresh.body.stale).toBe(false);
      now += 120_000;
      failing = true;
      const stale = await request(s.server).post('/v1/resorts/resort-demo/availability-search').send(family);
      expect(stale.status).toBe(200);
      expectContract(stale, 'post', SEARCH);
      expect(stale.body.stale).toBe(true);
      expect(stale.body.quotedAt).toBe(fresh.body.quotedAt);
      expect(stale.body.categories).toEqual(fresh.body.categories);
      const other = await request(s.server).post('/v1/resorts/resort-demo/availability-search').send({ ...family, checkOut: '2027-01-15' });
      expect(other.status).toBe(503);
    } finally {
      await s.app.close();
    }
  });
});

describe('tenant isolation (resort-teste reuses room numbers and a category name)', () => {
  it('each slug sees only its own tenant data', async () => {
    const res = await request(t.server).get('/v1/resorts/resort-teste');
    expect(res.status).toBe(200);
    expectContract(res, 'get', '/v1/resorts/{slug}');
    expect(res.body.theme.tenantId).toBe(teste.tenantId);
    expect(res.body.categories.map((c: any) => c.id).sort()).toEqual(teste.categories.map((c) => c.id).sort());
    expect(res.body.bookingEngine.exactRoomSupported).toBe(false);

    const avail = await search({ ...family, occupancy: { adults: 2 } }, 'resort-teste');
    expect(avail.body.resortId).toBe(teste.id);
    expect(avail.body.rooms).toHaveLength(12);
    const demoIds = new Set([...demo.rooms.map((r) => r.id), ...demo.categories.map((c) => c.id)]);
    const leaked = [...avail.body.rooms.map((r: any) => r.roomId), ...avail.body.categories.map((c: any) => c.categoryId)].filter((id) => demoIds.has(id));
    expect(leaked).toEqual([]);
    expect(avail.body.rooms.some((r: any) => r.exactRoomSelectable)).toBe(false);
  });

  it('a category id of another tenant matches nothing', async () => {
    const res = await search({ ...family, occupancy: { adults: 2 }, filters: { categoryIds: [seedIds.category('resort-demo', 'standard-jardim')] } }, 'resort-teste');
    expect(res.status).toBe(200);
    expect(res.body.rooms.filter((r: any) => r.matchesFilters)).toHaveLength(0);
  });

  it('manifests are separate', async () => {
    const res = await request(t.server).get('/v1/resorts/resort-teste/scene-manifest');
    expect(res.body.resortId).toBe(teste.id);
    expect(res.body).toEqual(readJson('scene/examples/resort-teste.manifest.json'));
  });
});

describe('health and logs (C8)', () => {
  it('exposes live and ready', async () => {
    const live = await request(t.server).get('/health/live');
    expect(live.status).toBe(200);
    expectContract(live, 'get', '/health/live');
    const ready = await request(t.server).get('/health/ready');
    expect(ready.status).toBe(200);
    expectContract(ready, 'get', '/health/ready');
  });

  it('writes JSON log lines with traceId and tenantId, without request bodies', async () => {
    t.logs.length = 0;
    await search(family).set('X-Request-Id', 'log-check-1');
    const lines = t.logs.map((l) => JSON.parse(l));
    const access = lines.find((l) => l.message === 'request completed' && l.traceId === 'log-check-1');
    expect(access).toMatchObject({ level: 'info', method: 'POST', status: 200, tenantId: demo.tenantId });
    expect(t.logs.join('\n')).not.toContain('childrenAges');
  });
});
