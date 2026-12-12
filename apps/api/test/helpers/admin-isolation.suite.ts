import { describe, expect, it } from 'vitest';
import { AnalyticsEvent } from '../../src/modules/analytics/domain/analytics-event.js';
import type { InMemoryObjectStorage } from '../../src/modules/assets/index.js';
import { tenantId } from '../../src/shared/kernel/index.js';
import { adminOperations } from './contracts.js';
import { DEMO_SEED as demo, TESTE_SEED as teste, buildGlb, roomNodes, type AdminCtx } from './admin.js';

const DEMO = 'resort-demo' as const;
const TESTE = 'resort-teste' as const;

/** Uploads a tiny valid model as a tenant and returns its asset id (memory storage stands in for the browser PUT). */
export async function uploadModel(ctx: AdminCtx, slug: typeof DEMO | typeof TESTE, nodes: string[]): Promise<string> {
  const token = ctx.token(slug);
  const glb = buildGlb(nodes);
  const created = await ctx.call('post', '/admin/v1/assets/model-upload-url', token, { fileName: 'resort.glb', bytes: glb.length, format: 'glTF-binary' });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const tenant = (slug === DEMO ? demo : teste).tenantId;
  (ctx.app.container.services.storage as InMemoryObjectStorage).put(`models/${tenant}/${created.body.assetId}/resort.glb`, glb);
  const done = await ctx.call('post', `/admin/v1/assets/${created.body.assetId}/completion`, token);
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  return created.body.assetId as string;
}

const demoState = async (ctx: AdminCtx) => {
  const t = ctx.token(DEMO);
  const [resort, catalog, theme, engine, policy] = await Promise.all(
    ['resort', 'catalog', 'theme', 'booking-engine', 'exact-room-policy'].map(async (p) => (await ctx.call('get', `/admin/v1/${p}`, t)).body),
  );
  return { resort, catalog, theme, engine, policy };
};

type Case = (ctx: AdminCtx) => Promise<void>;

/**
 * Isolation of C4: for EVERY operation of admin.openapi.yaml, the credential of resort-teste is used against
 * the data of resort-demo and gets 404 (resource by id) or a view that is only its own (resource by token),
 * while resort-demo's state stays untouched. An operation without a case here fails the suite.
 */
export function defineAdminIsolation(getCtx: () => AdminCtx): void {
  const cases: Record<string, Case> = {
    adminGetSession: async (ctx) => {
      const res = await ctx.call('get', `/admin/v1/me?tenantId=${demo.tenantId}`, ctx.token(TESTE));
      expect(res.body.tenant).toMatchObject({ id: teste.tenantId, slug: TESTE });
    },
    adminGetResort: async (ctx) => {
      const res = await ctx.call('get', `/admin/v1/resort?tenantId=${demo.tenantId}&slug=${DEMO}`, ctx.token(TESTE));
      expect(res.body).toMatchObject({ id: teste.id, slug: TESTE });
    },
    adminUpdateResort: async (ctx) => {
      const before = (await demoState(ctx)).resort;
      const res = await ctx.call('put', '/admin/v1/resort', ctx.token(TESTE), {
        tenantId: demo.tenantId, id: demo.id, slug: DEMO, name: 'Invadido', location: teste.location, timezone: teste.timezone, defaultLanguage: 'pt-BR', languages: ['pt-BR'],
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: teste.id, slug: TESTE, name: 'Invadido' });
      expect((await demoState(ctx)).resort).toEqual(before);
      await ctx.call('put', '/admin/v1/resort', ctx.token(TESTE), { name: teste.name, location: teste.location, timezone: teste.timezone, defaultLanguage: teste.defaultLanguage, languages: teste.languages });
    },
    adminGetCatalog: async (ctx) => {
      const res = await ctx.call('get', `/admin/v1/catalog?tenantId=${demo.tenantId}`, ctx.token(TESTE));
      const own = new Set(teste.rooms.map((r) => r.id));
      expect(res.body.rooms).toHaveLength(12);
      expect(res.body.rooms.every((r: { id: string }) => own.has(r.id))).toBe(true);
      const ownCategories = new Set(teste.categories.map((c) => c.id));
      expect(res.body.categories.every((c: { id: string }) => ownCategories.has(c.id))).toBe(true);
    },
    adminUpsertCatalog: async (ctx) => {
      const before = (await demoState(ctx)).catalog;
      const mine = (await ctx.call('get', '/admin/v1/catalog', ctx.token(TESTE))).body;
      // Referring to the other tenant's category or room id is rejected: they do not exist for this credential.
      const crossCategory = await ctx.call('put', '/admin/v1/catalog', ctx.token(TESTE), {
        ...mine, tenantId: demo.tenantId, rooms: [{ number: 'Z-101', categoryId: demo.categories[0]!.id, floorId: mine.buildings[0].floors[0].id, view: 'garden' }],
      });
      expect(crossCategory.status).toBe(400);
      expect(crossCategory.body.errors[0].code).toBe('ROOM_CATEGORY_UNKNOWN');
      const stolenId = await ctx.call('put', '/admin/v1/catalog', ctx.token(TESTE), {
        ...mine, rooms: [{ id: demo.rooms[0]!.id, number: 'Z-101', categoryId: mine.categories[0].id, floorId: 'nao-existe', view: 'garden' }],
      });
      // Reusing the other tenant's room id never reaches the other tenant's room (rejected here for the unknown floor).
      expect(stolenId.status).toBe(400);
      expect((await demoState(ctx)).catalog).toEqual(before);
    },
    adminMapRoomToSceneNode: async (ctx) => {
      const before = (await demoState(ctx)).catalog;
      const room = demo.rooms[0]!;
      const res = await ctx.call('put', `/admin/v1/rooms/${room.id}/scene-mapping`, ctx.token(TESTE), { nodeName: room.nodeName, plan2dShapeId: room.plan2dShapeId });
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(JSON.stringify(res.body)).not.toContain(demo.name);
      expect((await demoState(ctx)).catalog).toEqual(before);
    },
    adminSelectSceneModel: async (ctx) => {
      const assetId = await uploadModel(ctx, DEMO, roomNodes(demo));
      const res = await ctx.call('put', '/admin/v1/scene-model', ctx.token(TESTE), { assetId });
      expect(res.status).toBe(404);
      expect((await ctx.call('get', '/admin/v1/catalog', ctx.token(DEMO))).body.modelAssetId).toBeNull();
    },
    adminValidateManifest: async (ctx) => {
      const res = await ctx.call('post', '/admin/v1/scene-manifest/validation', ctx.token(TESTE));
      expect(res.body.summary.rooms).toBe(12);
      expect(JSON.stringify(res.body)).not.toContain(demo.rooms[0]!.id);
    },
    adminPublishManifest: async (ctx) => {
      const before = (await demoState(ctx)).resort;
      const res = await ctx.call('post', '/admin/v1/scene-manifest/publication', ctx.token(TESTE));
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect((await demoState(ctx)).resort).toEqual(before);
      expect((await ctx.call('get', '/admin/v1/resort', ctx.token(TESTE))).body.lastPublication.etag).toBe(res.body.etag);
    },
    adminGetTheme: async (ctx) => {
      const res = await ctx.call('get', `/admin/v1/theme?tenantId=${demo.tenantId}`, ctx.token(TESTE));
      expect(res.body.theme.tenantId).toBe(teste.tenantId);
    },
    adminUpdateTheme: async (ctx) => {
      const before = (await demoState(ctx)).theme;
      const res = await ctx.call('put', '/admin/v1/theme', ctx.token(TESTE), { tenantId: demo.tenantId, version: 99, brand: { primary: '#123456', accent: '#654321' }, font: before.theme.font, logo: before.theme.logo });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body.theme.tenantId).toBe(teste.tenantId);
      expect(res.body.theme.version).not.toBe(99);
      expect((await demoState(ctx)).theme).toEqual(before);
    },
    adminGetBookingEngine: async (ctx) => {
      await ctx.call('put', '/admin/v1/booking-engine', ctx.token(DEMO), { provider: 'omnibees', settings: { hotelCode: 'DEMO-ONLY' } });
      const res = await ctx.call('get', '/admin/v1/booking-engine', ctx.token(TESTE));
      expect(res.body.provider).toBe('fake');
      expect(JSON.stringify(res.body)).not.toContain('DEMO-ONLY');
      await ctx.call('put', '/admin/v1/booking-engine', ctx.token(DEMO), { provider: 'fake', settings: {} });
    },
    adminConfigureBookingEngine: async (ctx) => {
      const before = (await demoState(ctx)).engine;
      const res = await ctx.call('put', '/admin/v1/booking-engine', ctx.token(TESTE), { tenantId: demo.tenantId, provider: 'omnibees', settings: { hotelCode: 'TESTE-ONLY' } });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect({ ...(await demoState(ctx)).engine, updatedAt: null }).toEqual({ ...before, updatedAt: null });
      await ctx.call('put', '/admin/v1/booking-engine', ctx.token(TESTE), { provider: 'fake', settings: {} });
    },
    adminGetExactRoomPolicy: async (ctx) => {
      const res = await ctx.call('get', `/admin/v1/exact-room-policy?tenantId=${demo.tenantId}`, ctx.token(TESTE));
      expect(res.body).toMatchObject({ active: false, feeAmount: null }); // resort-teste's own (demo's is active at 15000)
      expect((await demoState(ctx)).policy).toMatchObject({ active: true, feeAmount: 15000 });
    },
    adminSetExactRoomPolicy: async (ctx) => {
      const before = (await demoState(ctx)).policy;
      const res = await ctx.call('put', '/admin/v1/exact-room-policy', ctx.token(TESTE), { tenantId: demo.tenantId, active: true, feeAmount: 1 });
      expect(res.status).toBe(409); // resort-teste's engine cannot book an exact room: its own capabilities decide, not demo's
      expect((await demoState(ctx)).policy).toEqual(before);
    },
    adminCreateModelUploadUrl: async (ctx) => {
      const res = await ctx.call('post', '/admin/v1/assets/model-upload-url', ctx.token(TESTE), { tenantId: demo.tenantId, fileName: 'a.glb', bytes: 100, format: 'glTF-binary' });
      expect(res.status).toBe(201);
      expect(res.body.uploadUrl).toContain(teste.tenantId);
      expect(res.body.uploadUrl).not.toContain(demo.tenantId);
    },
    adminCompleteModelUpload: async (ctx) => {
      const assetId = await uploadModel(ctx, DEMO, roomNodes(demo));
      const res = await ctx.call('post', `/admin/v1/assets/${assetId}/completion`, ctx.token(TESTE));
      expect(res.status).toBe(404);
    },
    adminGetFunnelMetrics: async (ctx) => {
      const event = AnalyticsEvent.create({ eventId: '33333333-3333-4333-8333-333333333333', sessionId: '44444444-4444-4444-8444-444444444444', name: 'handoff_started', occurredAt: '2026-12-10T12:00:00Z', properties: { categoryId: demo.categories[0]!.id, boardType: 'breakfast', nights: 2, adults: 2, children: 0 } });
      await ctx.app.container.services.eventSink.append(tenantId(demo.tenantId), [event]);
      const own = await ctx.call('get', `/admin/v1/metrics/funnel?from=2026-12-01&to=2026-12-31&tenantId=${demo.tenantId}`, ctx.token(TESTE));
      expect(own.status).toBe(200);
      expect(own.body.steps.find((s: { event: string }) => s.event === 'handoff_started').sessions).toBe(0);
      const mine = await ctx.call('get', '/admin/v1/metrics/funnel?from=2026-12-01&to=2026-12-31', ctx.token(DEMO));
      expect(mine.body.steps.find((s: { event: string }) => s.event === 'handoff_started').sessions).toBeGreaterThanOrEqual(1);
    },
  };

  describe('isolation of every C4 operation (resort-teste credential against resort-demo)', () => {
    const operations = adminOperations().filter((o) => !o.devOnly);

    it('has a case for every operation of the contract (and none for operations that do not exist)', () => {
      expect(Object.keys(cases).sort()).toEqual(operations.map((o) => o.operationId).sort());
    });

    for (const op of operations) {
      it(`${op.operationId} (${op.method.toUpperCase()} ${op.path})`, async () => {
        const run = cases[op.operationId];
        if (!run) throw new Error(`Operação ${op.operationId} sem caso de isolamento.`);
        await run(getCtx());
      });
    }
  });
}
