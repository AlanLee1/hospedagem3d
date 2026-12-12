import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../../src/seed/index.js';
import { startTestApp, type TestApp } from '../helpers/app.js';
import { createContractsAjv, responseValidator } from '../helpers/contracts.js';

const ajv = createContractsAjv();
const TEMPLATE = '/v1/resorts/{slug}/handoff';
const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
const teste = seed.resorts.find((r) => r.slug === 'resort-teste')!;
/** resort-teste is sold out in January 2027 in the fake engine: it gets its own dates. */
const testeStay = { checkIn: '2027-03-01', checkOut: '2027-03-03', occupancy: { adults: 2, childrenAges: [] as number[] } };
const couple = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [] as number[] } };
let t: TestApp;
let category: (typeof demo.categories)[number];
let room: (typeof demo.rooms)[number];
let selection: { categoryId: string; boardType: string };
let testeSelection: { categoryId: string; boardType: string };

/** An offer the fake engine really has for the stay (its occupancy is deterministic). */
async function firstOffer(slug: string, stay = couple) {
  const res = await request(t.server).post(`/v1/resorts/${slug}/availability-search`).send(stay);
  const cat = res.body.categories.find((c: { available: boolean }) => c.available);
  const free = res.body.rooms.find((r: { categoryId: string; available: boolean }) => r.categoryId === cat.categoryId && r.available);
  return { categoryId: cat.categoryId as string, boardType: cat.offers[0].boardType as string, roomId: free.roomId as string };
}

beforeAll(async () => {
  t = await startTestApp();
  const offer = await firstOffer('resort-demo');
  category = demo.categories.find((c) => c.id === offer.categoryId)!;
  room = demo.rooms.find((r) => r.id === offer.roomId)!;
  selection = { categoryId: offer.categoryId, boardType: offer.boardType };
  const other = await firstOffer('resort-teste', testeStay);
  testeSelection = { categoryId: other.categoryId, boardType: other.boardType };
});
afterAll(() => t.app.close());

const handoff = (body: unknown, slug = 'resort-demo', headers: Record<string, string> = {}) =>
  request(t.server).post(`/v1/resorts/${slug}/handoff`).set(headers).send(body as object);

function expectContract(res: request.Response) {
  const mediaType = (res.headers['content-type'] ?? '').split(';')[0]!;
  const validate = responseValidator(ajv, 'post', TEMPLATE, res.status, mediaType);
  expect(validate(res.body), JSON.stringify(validate.errors)).toBe(true);
}

describe(`POST ${TEMPLATE}`, () => {
  it('creates the checkout link (201, C3) from the engine, without any price in it', async () => {
    const res = await handoff({ selection, search: couple });
    expect(res.status).toBe(201);
    expectContract(res);
    const url = new URL(res.body.checkoutUrl);
    expect(url.origin + url.pathname).toBe('https://checkout.fake-engine.invalid/resort-demo/checkout');
    expect(url.searchParams.get('room_type')).toBe(category.id);
    expect(url.searchParams.get('rate_plan')).toBe(selection.boardType);
    expect(url.searchParams.has('room')).toBe(false);
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.parse('2026-12-07T15:00:00Z'));
  });

  it('exact room: allowed when the policy is active and the engine supports it', async () => {
    const res = await handoff({ selection: { ...selection, roomId: room.id }, search: couple });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(new URL(res.body.checkoutUrl).searchParams.get('room')).toBe(room.id);
  });

  it('exact room: 409 when the resort does not sell it (policy inactive)', async () => {
    const tr = teste.rooms.find((r) => r.categoryId === testeSelection.categoryId)!;
    const res = await handoff({ selection: { ...testeSelection, roomId: tr.id }, search: testeStay }, 'resort-teste');
    expect(res.status).toBe(409);
    expectContract(res);
    expect(res.body).toMatchObject({ type: 'urn:resort3d:problem:selection-unavailable', errors: [{ code: 'EXACT_ROOM_NOT_ALLOWED', pointer: '/selection/roomId' }] });
  });

  it('409 when the category is sold out (engine scenario sold-out)', async () => {
    const res = await handoff({ selection, search: couple }, 'resort-demo', { 'X-Fake-Engine-Scenario': 'sold-out' });
    expect(res.status).toBe(409);
    expectContract(res);
    expect(res.body.errors[0]).toMatchObject({ code: 'SELECTION_UNAVAILABLE' });
  });

  it('409 when the occupancy no longer fits the category', async () => {
    const res = await handoff({ selection, search: { ...couple, occupancy: { adults: 2, childrenAges: [3, 5, 8, 11] } } });
    expect(res.status).toBe(409);
  });

  it.each([
    ['down', 503, 'booking-engine-unavailable'],
    ['invalid', 502, 'booking-engine-invalid-response'],
    ['slow', 504, 'booking-engine-timeout'],
  ])('engine scenario %s answers %i without ever returning a link', async (scenario, status, problem) => {
    const res = await handoff({ selection, search: couple }, 'resort-demo', { 'X-Fake-Engine-Scenario': scenario });
    expect(res.status).toBe(status);
    expectContract(res);
    expect(res.body.type).toBe(`urn:resort3d:problem:${problem}`);
    expect(res.body.checkoutUrl).toBeUndefined();
  });

  it('the engine failing only at link time is also an error, not a link (invalid link)', async () => {
    // Warm the cache so the search passes, then break the engine: the cache is per scenario in tests,
    // so exercise the adapter rule directly.
    const { FakeBookingEngine } = await import('../../src/shared/booking-engine/fake/fake-booking-engine.js');
    const { FakeEngineServer } = await import('../../src/shared/booking-engine/fake/fake-engine-server.js');
    const server = new FakeEngineServer(seed.resorts, { latencyMs: 0, slowLatencyMs: 0, failureRate: 0, scenario: () => 'invalid', now: () => new Date('2026-12-07T15:00:00Z') });
    const engine = new FakeBookingEngine(server);
    const { DateRange, Occupancy, tenantId } = await import('../../src/shared/kernel/index.js');
    const ref = { tenantId: tenantId(demo.tenantId), resortId: demo.id, slug: demo.slug, currency: demo.currency };
    await expect(engine.buildCheckoutLink(ref, { categoryId: category.id, boardType: 'breakfast' }, { stay: DateRange.create('2027-01-10', '2027-01-14'), occupancy: Occupancy.create(2) })).rejects.toMatchObject({ failure: 'invalid-response' });
  });

  it('400 for what does not exist in this resort: category, board type, room outside the category', async () => {
    const otherCategory = demo.categories.find((c) => c.id !== category.id)!;
    const otherRoom = demo.rooms.find((r) => r.categoryId === otherCategory.id)!;
    for (const [sel, code] of [
      [{ ...selection, categoryId: '00000000-0000-4000-8000-000000000000' }, 'CATEGORY_UNKNOWN'],
      [{ ...selection, boardType: 'gourmet' }, 'BOARD_TYPE_INVALID'],
      [{ ...selection, roomId: otherRoom.id }, 'ROOM_NOT_IN_CATEGORY'],
      [{ ...selection, roomId: 'abc' }, 'ROOM_ID_INVALID'],
    ] as const) {
      const res = await handoff({ selection: sel, search: couple });
      expect(res.status, code).toBe(400);
      expectContract(res);
      expect(res.body.errors.map((e: { code: string }) => e.code)).toContain(code);
    }
  });

  it('400 for a bad stay, a price or a tenant in the body, and a body that is not JSON', async () => {
    expect((await handoff({ selection, search: { ...couple, checkOut: '2027-01-10' } })).status).toBe(400);
    expect((await handoff({ selection, search: { ...couple, checkIn: '2020-01-10', checkOut: '2020-01-12' } })).status).toBe(400);
    const price = await handoff({ selection: { ...selection, price: 1 }, search: couple });
    expect(price.status).toBe(400);
    expect(price.body.errors[0]).toMatchObject({ code: 'FIELD_UNKNOWN', pointer: '/selection/price' });
    expect((await handoff({ tenantId: demo.tenantId, selection, search: couple })).status).toBe(400);
    expect((await handoff('nope')).status).toBe(400);
    expect((await handoff({})).status).toBe(400);
  });

  it('404 for an unknown resort, in the requested language', async () => {
    const res = await handoff({ selection, search: couple }, 'nao-existe', { 'Accept-Language': 'en' });
    expect(res.status).toBe(404);
    expect(res.body.title).toBe('Resource not found');
  });

  it('409 texts follow Accept-Language', async () => {
    const res = await handoff({ selection, search: couple }, 'resort-demo', { 'X-Fake-Engine-Scenario': 'sold-out', 'Accept-Language': 'es' });
    expect(res.body.title).toBe('Selección no disponible');
  });

  it('does not log the checkout link', async () => {
    t.logs.length = 0;
    await handoff({ selection, search: couple });
    expect(t.logs.join('\n')).not.toContain('checkout.fake-engine');
    expect(t.logs.join('\n')).toContain('/v1/resorts/:slug/handoff');
  });

  describe('tenant isolation', () => {
    it("another tenant's category and room are unknown here (400), never a link", async () => {
      const tCat = teste.categories[0]!;
      const tRoom = teste.rooms[0]!;
      const a = await handoff({ selection: { categoryId: tCat.id, boardType: 'breakfast' }, search: couple }, 'resort-demo');
      expect(a.status).toBe(400);
      expect(a.body.errors[0].code).toBe('CATEGORY_UNKNOWN');
      const b = await handoff({ selection: { ...selection, roomId: tRoom.id }, search: couple });
      expect(b.status).toBe(400);
      expect(b.body.errors[0].code).toBe('ROOM_UNKNOWN');
      const c = await handoff({ selection, search: couple }, 'resort-teste');
      expect(c.status).toBe(400);
      expect(c.body.errors[0].code).toBe('CATEGORY_UNKNOWN');
      for (const res of [a, b, c]) expect(res.body.checkoutUrl).toBeUndefined();
    });

    it('a link is always built for the resort of the path (hotel code of that resort)', async () => {
      const res = await handoff({ selection: testeSelection, search: testeStay }, 'resort-teste');
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body.checkoutUrl).toContain('/resort-teste/checkout');
      expect(res.body.checkoutUrl).not.toContain(demo.id);
    });
  });
});
