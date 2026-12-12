/**
 * Integration with a real Postgres (and Redis, when TEST_CACHE_URL is set). Skipped without
 * TEST_DATABASE_URL, which must point at a disposable database: the schema is recreated.
 *   TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/postgres npm run test:integration -w apps/api
 */
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/bootstrap/run-migrations.js';
import { PostgresEventSink } from '../../src/modules/analytics/index.js';
import { AnalyticsEvent } from '../../src/modules/analytics/domain/analytics-event.js';
import { PostgresResortRepository } from '../../src/modules/catalog/index.js';
import { PostgresTenantRepository } from '../../src/modules/tenancy/index.js';
import { seed } from '../../src/seed/index.js';
import { Database } from '../../src/shared/db/postgres.js';
import { tenantId } from '../../src/shared/kernel/index.js';
import { adminCtx, type AdminCtx } from '../helpers/admin.js';
import { defineAdminIsolation } from '../helpers/admin-isolation.suite.js';
import { startTestApp, type TestApp } from '../helpers/app.js';

const DATABASE_URL = process.env.TEST_DATABASE_URL;
const CACHE_URL = process.env.TEST_CACHE_URL;

const [demo, teste] = seed.resorts as [(typeof seed.resorts)[number], (typeof seed.resorts)[number]];
const DEMO = tenantId(demo.tenantId);
const TESTE = tenantId(teste.tenantId);
const TABLES = ['tenants', 'resorts', 'buildings', 'floors', 'pois', 'categories', 'rooms', 'exact_room_policies', 'analytics_events'];
const PANEL_TABLES = ['resort_drafts', 'scene_publications', 'model_assets', 'booking_engine_configs'];
const owner = (table: string) => (table === 'tenants' ? 'id' : 'tenant_id');

describe.skipIf(!DATABASE_URL)('PostgreSQL with RLS', () => {
  let db: Database;

  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: DATABASE_URL });
    await admin.connect();
    await admin.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT USAGE ON SCHEMA public TO PUBLIC');
    await admin.end();
    await runMigrations(DATABASE_URL!, seed);
    db = new Database({ connectionString: DATABASE_URL! });
    const event = AnalyticsEvent.create({
      eventId: '11111111-1111-4111-8111-111111111111', sessionId: '22222222-2222-4222-8222-222222222222',
      name: 'poi_focused', occurredAt: '2026-12-07T15:00:00Z', properties: { poiId: 'reception' },
    });
    const sink = new PostgresEventSink(db);
    await sink.append(DEMO, [event]);
    await sink.append(DEMO, [event]); // idempotent by eventId
    await sink.append(TESTE, [event]);
  });

  afterAll(async () => {
    await db.close();
  });

  it('migrations and seed are idempotent', async () => {
    expect(await runMigrations(DATABASE_URL!, seed)).toEqual({ applied: [] });
    expect(await db.isReady()).toBe(true);
    const { rows } = await db.withTenant(DEMO, (c) => c.query('SELECT count(*)::int AS n FROM rooms'));
    expect(rows[0].n).toBe(120);
  });

  it.each(TABLES)('%s: a query without WHERE only returns the current tenant', async (table) => {
    for (const tenant of [DEMO, TESTE]) {
      const { rows } = await db.withTenant(tenant, (c) => c.query(`SELECT DISTINCT ${owner(table)} AS t FROM ${table}`));
      expect(rows).toEqual([{ t: tenant }]);
    }
  });

  it.each([...TABLES, ...PANEL_TABLES])('%s: nothing is visible without a tenant', async (table) => {
    const { rows } = await db.withoutTenant((c) => c.query(`SELECT 1 FROM ${table}`));
    expect(rows).toEqual([]);
  });

  it('cannot read another tenant even when asking for it by id', async () => {
    const { rows } = await db.withTenant(TESTE, (c) => c.query('SELECT 1 FROM rooms WHERE tenant_id = $1', [DEMO]));
    expect(rows).toEqual([]);
    expect(await new PostgresResortRepository(db).findBySlug(TESTE, demo.slug)).toBeNull();
  });

  it('cannot write into another tenant, nor change the catalog at all', async () => {
    const insert = (target: string) =>
      db.withTenant(TESTE, (c) =>
        c.query(
          `INSERT INTO analytics_events VALUES ($1, gen_random_uuid(), 'scene_loaded', now(), gen_random_uuid(), '{}')`,
          [target],
        ),
      );
    await expect(insert(DEMO)).rejects.toThrow(/row-level security/);
    await expect(db.withTenant(TESTE, (c) => c.query('UPDATE rooms SET number = number'))).rejects.toThrow(/permission denied/);
    await expect(db.withTenant(TESTE, (c) => c.query('DELETE FROM tenants'))).rejects.toThrow(/permission denied/);
  });

  it('the tenant setting does not survive the transaction (pooled connections)', async () => {
    const single = new Database({ connectionString: DATABASE_URL!, max: 1 });
    await single.withTenant(DEMO, (c) => c.query('SELECT 1'));
    const { rows } = await single.withoutTenant((c) => c.query('SELECT 1 FROM rooms'));
    expect(rows).toEqual([]);
    await single.close();
  });

  it('resolves tenants by slug and by host', async () => {
    const tenants = new PostgresTenantRepository(db);
    expect((await tenants.findBySlug('resort-teste'))?.id).toBe(TESTE);
    expect((await tenants.findByHost('Resort-Demo.localhost:8080'))?.id).toBe(DEMO);
    expect(await tenants.findBySlug("x' OR '1'='1")).toBeNull();
  });

  describe('API over Postgres', () => {
    let memory: TestApp;
    let postgres: TestApp;
    beforeAll(async () => {
      memory = await startTestApp();
      postgres = await startTestApp({ DATABASE_URL: DATABASE_URL!, ...(CACHE_URL ? { CACHE_URL } : {}) });
    });
    afterAll(async () => {
      await memory.app.close();
      await postgres.app.close();
    });

    const search = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [4, 9] } };

    it('is ready only with the database (and cache) answering', async () => {
      const res = await request(postgres.server).get('/health/ready');
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(Object.keys(res.body.checks)).toEqual(['database', ...(CACHE_URL ? ['cache'] : []), 'booking-engine']);
    });

    it.each(['resort-demo', 'resort-teste'])('%s: same answers as the in-memory adapters', async (slug) => {
      for (const path of [`/v1/resorts/${slug}`, `/v1/resorts/${slug}/scene-manifest`, `/assets/${slug}/plans/a-f1.svg`]) {
        const [a, b] = await Promise.all([request(memory.server).get(path), request(postgres.server).get(path)]);
        expect(b.status, path).toBe(200);
        expect(b.text ?? b.body.toString(), path).toBe(a.text ?? a.body.toString());
      }
      const roomId = seed.resorts.find((r) => r.slug === slug)!.rooms[0]!.id;
      const room = (app: TestApp) => request(app.server).get(`/v1/resorts/${slug}/rooms/${roomId}`);
      expect((await room(postgres)).body).toEqual((await room(memory)).body);
      const send = (app: TestApp) => request(app.server).post(`/v1/resorts/${slug}/availability-search`).send(search);
      const first = await send(postgres);
      expect(first.body).toEqual((await send(memory)).body);
      expect((await send(postgres)).body).toEqual(first.body); // served from the cache
    });

    it('handoff and share: same answers as in memory, and no tenant crossing (S4)', async () => {
      const couple = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [] as number[] } };
      const quote = (await request(postgres.server).post('/v1/resorts/resort-demo/availability-search').send(couple)).body;
      const cat = quote.categories.find((c: { available: boolean }) => c.available);
      const free = quote.rooms.find((r: { categoryId: string; available: boolean }) => r.categoryId === cat.categoryId && r.available);
      const selection = { categoryId: cat.categoryId, boardType: cat.offers[0].boardType };
      const send = (app: TestApp, slug: string, body: unknown) => request(app.server).post(`/v1/resorts/${slug}/handoff`).send(body as object);

      const [a, b] = await Promise.all([send(memory, 'resort-demo', { selection, search: couple }), send(postgres, 'resort-demo', { selection, search: couple })]);
      expect(b.status).toBe(201);
      expect(b.body).toEqual(a.body);
      const exact = await send(postgres, 'resort-demo', { selection: { ...selection, roomId: free.roomId }, search: couple });
      expect(exact.status).toBe(201);
      expect(new URL(exact.body.checkoutUrl).searchParams.get('room')).toBe(free.roomId);

      // resort-teste (RLS: its own tenant) neither knows resort-demo's category/room nor sells exact rooms.
      const crossCategory = await send(postgres, 'resort-teste', { selection, search: couple });
      expect(crossCategory.status).toBe(400);
      expect(crossCategory.body.errors[0].code).toBe('CATEGORY_UNKNOWN');
      const ownCategory = teste.categories[0]!;
      const crossRoom = await send(postgres, 'resort-teste', { selection: { categoryId: ownCategory.id, boardType: ownCategory.boardTypes[0]!, roomId: demo.rooms[0]!.id }, search: couple });
      expect(crossRoom.status).toBe(400);
      expect(crossRoom.body.errors[0].code).toBe('ROOM_UNKNOWN');
      expect((await send(postgres, 'nao-existe', { selection, search: couple })).status).toBe(404);

      const only = demo.rooms.find((r) => !teste.rooms.some((x) => x.number === r.number))!;
      const pages = await Promise.all([memory, postgres].map((app) => request(app.server).get(`/v1/resorts/resort-teste/share?room=${only.number}`)));
      expect(pages[1]!.status).toBe(200);
      expect(pages[1]!.text.replace(/127\.0\.0\.1:\d+/g, 'H')).toBe(pages[0]!.text.replace(/127\.0\.0\.1:\d+/g, 'H'));
      expect(pages[1]!.text).not.toContain(demo.name);
      // The room number is echoed only in the redirect URL (validated query: meta refresh + link), so
      // assert on the card itself: resort-teste has no such room, hence no room line in the title nor
      // the demo's category name; og:url/canonical point to the resort alone.
      expect(pages[1]!.text).toMatch(/<meta property="og:url" content="[^"?]*\/resort-teste">/);
      const card = pages[1]!.text.replace(/<meta http-equiv="refresh"[^>]*>|<a href="[^"]*">/g, '');
      expect(card).not.toContain(only.number);
      expect(card).not.toMatch(/(?:Quarto|Habitaci[oó]n|Room) /);
    });

    it('never mixes tenants in a response', async () => {
      const res = await request(postgres.server).post('/v1/resorts/resort-teste/availability-search').send(search);
      const own = new Set(teste.rooms.map((r) => r.id));
      expect(res.body.rooms).toHaveLength(12);
      expect(res.body.rooms.every((r: { roomId: string }) => own.has(r.roomId))).toBe(true);
      expect((await request(postgres.server).get(`/v1/resorts/resort-teste/rooms/${demo.rooms[0]!.id}`)).status).toBe(404);
      expect((await request(postgres.server).get('/assets/resort-teste/plans/b-f1.svg')).status).toBe(404);
    });
  });

  describe('panel API (C4) over Postgres with RLS', () => {
    let panel: AdminCtx;
    beforeAll(async () => {
      panel = adminCtx(await startTestApp({ ADMIN_AUTH_DEV: 'enabled', DATABASE_URL: DATABASE_URL!, ...(CACHE_URL ? { CACHE_URL } : {}) }));
    });
    afterAll(async () => {
      await panel.app.app.close();
    });

    // The suite fails when an operation of admin.openapi.yaml has no isolation case.
    defineAdminIsolation(() => panel);

    it('migration 002 is idempotent (running its SQL again changes nothing)', async () => {
      const { readFile } = await import('node:fs/promises');
      const sql = await readFile(new URL('../../src/shared/db/migrations/002_admin_panel.sql', import.meta.url), 'utf8');
      const admin = new pg.Client({ connectionString: DATABASE_URL });
      await admin.connect();
      try {
        await admin.query(sql);
        await admin.query(sql);
        const { rows } = await admin.query("SELECT count(*)::int AS n FROM pg_policies WHERE tablename IN ('resort_drafts', 'scene_publications', 'model_assets', 'booking_engine_configs')");
        expect(rows[0].n).toBe(4);
      } finally {
        await admin.end();
      }
    });

    it('publishing an unchanged draft reproduces the guest manifest byte for byte, and RLS holds for the new tables', async () => {
      const token = panel.token('resort-demo', 'manager');
      const manifest = async () => (await request(panel.app.server).get('/v1/resorts/resort-demo/scene-manifest')).text;
      const before = await manifest();
      const catalog = (await panel.call('get', '/admin/v1/catalog', token)).body;
      expect((await panel.call('put', '/admin/v1/catalog', token, catalog)).status).toBe(200);
      expect((await panel.call('get', '/admin/v1/resort', token)).body.hasUnpublishedChanges).toBe(true);
      const published = await panel.call('post', '/admin/v1/scene-manifest/publication', token);
      expect(published.status, JSON.stringify(published.body)).toBe(201);
      expect(await manifest()).toBe(before);
      expect((await request(panel.app.server).get('/v1/resorts/resort-demo/scene-manifest')).headers.etag).toBe(published.body.etag);
      expect((await panel.call('get', '/admin/v1/resort', token)).body.hasUnpublishedChanges).toBe(false);
      for (const table of PANEL_TABLES) {
        for (const tenant of [DEMO, TESTE]) {
          const { rows } = await db.withTenant(tenant, (c) => c.query(`SELECT DISTINCT tenant_id AS t FROM ${table}`));
          expect(rows.every((r) => r.t === tenant), table).toBe(true);
        }
      }
      // The application role still cannot rewrite catalog rows in place, nor touch another tenant's draft.
      await expect(db.withTenant(DEMO, (c) => c.query('UPDATE rooms SET number = number'))).rejects.toThrow(/permission denied/);
      await expect(db.withTenant(TESTE, (c) => c.query('DELETE FROM rooms WHERE tenant_id = $1', [DEMO]))).resolves.toMatchObject({ rowCount: 0 });
      await expect(db.withTenant(TESTE, (c) => c.query('UPDATE tenants SET theme = theme WHERE id = $1', [DEMO]))).resolves.toMatchObject({ rowCount: 0 });
    });
  });
});
