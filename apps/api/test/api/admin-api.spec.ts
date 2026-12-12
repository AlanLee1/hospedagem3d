import type { ValidateFunction } from 'ajv/dist/2020.js';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { InMemoryObjectStorage } from '../../src/modules/assets/index.js';
import { startTestApp } from '../helpers/app.js';
import { createAdminAjv, adminResponseValidator, schemaRef } from '../helpers/contracts.js';
import { DEMO_SEED as demo, adminCtx, buildGlb, roomNodes, startAdminApp, type AdminCtx } from '../helpers/admin.js';
import { uploadModel } from '../helpers/admin-isolation.suite.js';

const ajv = createAdminAjv();
const ok = (method: string, path: string, status: number, body: unknown, media = 'application/json') => {
  const validate: ValidateFunction = adminResponseValidator(ajv, method, path, status, media);
  expect(validate(body), JSON.stringify(validate.errors)).toBe(true);
};
const problem = (method: string, path: string, status: number, body: unknown) => ok(method, path, status, body, 'application/problem+json');

describe('panel API over the in-memory adapters (C4 responses validate against the contract)', () => {
  let ctx: AdminCtx;
  let manager: string;
  let owner: string;
  beforeAll(async () => {
    ctx = await startAdminApp();
    manager = ctx.token('resort-demo', 'manager');
    owner = ctx.token('resort-demo', 'owner');
  });
  afterAll(() => ctx.app.app.close());

  it('session, resort data and theme', async () => {
    const me = await ctx.call('get', '/admin/v1/me', manager);
    ok('get', '/admin/v1/me', 200, me.body);
    expect(me.headers['cache-control']).toBe('no-store');

    const resort = await ctx.call('get', '/admin/v1/resort', manager);
    ok('get', '/admin/v1/resort', 200, resort.body);
    expect(resort.body).toMatchObject({ slug: 'resort-demo', hasUnpublishedChanges: false, lastPublication: null });

    const body = { name: '  Resort Demo Foz  ', location: demo.location, timezone: demo.timezone, defaultLanguage: 'pt-BR', languages: ['pt-BR', 'en'] };
    const put = await ctx.call('put', '/admin/v1/resort', manager, body);
    ok('put', '/admin/v1/resort', 200, put.body);
    expect(put.body.name).toBe('Resort Demo Foz');
    expect((await request(ctx.app.server).get('/v1/resorts/resort-demo')).body.name).toBe('Resort Demo Foz'); // immediate for the guest

    const bad = await ctx.call('put', '/admin/v1/resort', manager, { ...body, timezone: 'Mars/Base', defaultLanguage: 'es', location: { ...demo.location, country: 'br' } });
    expect(bad.status).toBe(400);
    problem('put', '/admin/v1/resort', 400, bad.body);
    expect(bad.body.errors.map((e: { code: string }) => e.code).sort()).toEqual(['RESORT_COUNTRY_INVALID', 'RESORT_DEFAULT_LANGUAGE_INVALID', 'RESORT_TIMEZONE_INVALID']);
    expect((await ctx.call('put', '/admin/v1/resort', manager, { name: 1 })).status).toBe(400);
    await ctx.call('put', '/admin/v1/resort', manager, { ...body, name: 'Resort Demo', languages: ['pt-BR', 'es', 'en'] });
  });

  it('theme: saves, warns about contrast without blocking, returns effective colours and bumps the version', async () => {
    const current = (await ctx.call('get', '/admin/v1/theme', manager)).body;
    ok('get', '/admin/v1/theme', 200, current);
    expect(current).toMatchObject({ status: 'ok', warnings: [] });
    const put = await ctx.call('put', '/admin/v1/theme', manager, { brand: { primary: '#7FD1B9', accent: '#E9B949' }, font: current.theme.font, logo: current.theme.logo, radius: { scale: 1.5 } });
    expect(put.status).toBe(200);
    ok('put', '/admin/v1/theme', 200, put.body);
    expect(put.body.theme.version).toBe(current.theme.version + 1);
    expect(put.body.effective['color.brand.primary']).toBe('#227A64');
    expect(put.body.warnings.map((w: { code: string }) => w.code)).toEqual(['THEME_PRIMARY_CONTRAST', 'THEME_ACCENT_CONTRAST']);
    const guest = (await request(ctx.app.server).get('/v1/resorts/resort-demo')).body;
    expect(guest.theme.brand).toEqual({ primary: '#7FD1B9', accent: '#E9B949' }); // the original colour is kept; the app applies the fallback
    const bad = await ctx.call('put', '/admin/v1/theme', manager, { brand: { primary: 'green', accent: '#12345' }, font: { display: '', body: 'x' }, logo: { url: '/l.svg', alt: '' } });
    expect(bad.status).toBe(400);
    problem('put', '/admin/v1/theme', 400, bad.body);
    expect(bad.body.errors.map((e: { pointer: string }) => e.pointer)).toEqual(expect.arrayContaining(['/brand/primary', '/brand/accent', '/font/display', '/logo/alt']));
    await ctx.call('put', '/admin/v1/theme', manager, { brand: current.theme.brand, font: current.theme.font, logo: current.theme.logo, radius: current.theme.radius });
  });

  it('catalog draft → mapping → validation → publication, with the guest unaffected until published', async () => {
    const guestRooms = async () => (await request(ctx.app.server).get('/v1/resorts/resort-demo/scene-manifest')).body.rooms.length;
    expect(await guestRooms()).toBe(120);

    const got = await ctx.call('get', '/admin/v1/catalog', manager);
    ok('get', '/admin/v1/catalog', 200, got.body);
    expect(got.body.rooms).toHaveLength(120);
    expect(got.body.rooms.every((r: { scene: unknown }) => r.scene !== null)).toBe(true);

    // Idempotent: the same catalog twice changes nothing (ids and mapping stay).
    const first = await ctx.call('put', '/admin/v1/catalog', manager, got.body);
    ok('put', '/admin/v1/catalog', 200, first.body);
    expect(first.body.rooms).toEqual(got.body.rooms);
    const again = await ctx.call('put', '/admin/v1/catalog', manager, got.body);
    expect(again.body).toEqual(first.body);

    // A new room: draft only, no mapping yet.
    const floor = got.body.buildings[0].floors[0].id;
    const withNew = { ...got.body, rooms: [...got.body.rooms, { number: 'A-999', categoryId: got.body.categories[0].id, floorId: floor, view: 'lake' }] };
    const saved = await ctx.call('put', '/admin/v1/catalog', manager, withNew);
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    const added = saved.body.rooms.find((r: { number: string }) => r.number === 'A-999');
    expect(added.scene).toBeNull();
    expect(saved.body.hasUnpublishedChanges).toBe(true);
    expect(await guestRooms()).toBe(120);
    expect((await ctx.call('get', '/admin/v1/resort', manager)).body.hasUnpublishedChanges).toBe(true);

    // Every invariant problem comes back at once, anchored at the field.
    const broken = await ctx.call('put', '/admin/v1/catalog', manager, {
      ...got.body,
      rooms: [{ number: 'A-1', categoryId: got.body.categories[0].id, floorId: floor, view: 'lake' }, { number: 'A-1', categoryId: got.body.categories[0].id, floorId: 'nope', view: 'sea' }, { number: 'bad', categoryId: 'x', floorId: floor, view: 'lake' }],
    });
    expect(broken.status).toBe(400);
    problem('put', '/admin/v1/catalog', 400, broken.body);
    expect(broken.body.errors.length).toBeGreaterThanOrEqual(3);
    expect(broken.body.errors.every((e: { pointer: string }) => e.pointer.startsWith('/rooms/'))).toBe(true);
    expect((await ctx.call('get', '/admin/v1/catalog', manager)).body.rooms).toHaveLength(121); // nothing was saved

    const validation = await ctx.call('post', '/admin/v1/scene-manifest/validation', ctx.token('resort-demo', 'operator'));
    ok('post', '/admin/v1/scene-manifest/validation', 200, validation.body);
    expect(validation.body.valid).toBe(false);
    expect(validation.body.summary).toEqual({ rooms: 121, mapped: 120, unmapped: 1 });
    expect(validation.body.issues).toContainEqual(expect.objectContaining({ code: 'ROOM_WITHOUT_NODE', severity: 'blocking', roomNumber: 'A-999', roomId: added.id }));

    const refused = await ctx.call('post', '/admin/v1/scene-manifest/publication', manager);
    expect(refused.status).toBe(409);
    problem('post', '/admin/v1/scene-manifest/publication', 409, refused.body);
    expect(refused.body.type).toBe('urn:resort3d:problem:manifest-not-publishable');

    const wrong = await ctx.call('put', `/admin/v1/rooms/${added.id}/scene-mapping`, manager, { nodeName: 'ROOM_B_1', plan2dShapeId: 'room-A-999' });
    expect(wrong.status).toBe(400);
    problem('put', '/admin/v1/rooms/{roomId}/scene-mapping', 400, wrong.body);
    expect(wrong.body.errors[0]).toMatchObject({ pointer: '/nodeName', code: 'ROOM_NODE_MISMATCH' });
    expect((await ctx.call('put', '/admin/v1/rooms/not-a-uuid/scene-mapping', manager, { nodeName: 'x', plan2dShapeId: 'y' })).status).toBe(404);

    const mapped = await ctx.call('put', `/admin/v1/rooms/${added.id}/scene-mapping`, ctx.token('resort-demo', 'operator'), { nodeName: 'ROOM_A_999', plan2dShapeId: 'room-A-999' });
    expect(mapped.status).toBe(204);

    const valid = await ctx.call('post', '/admin/v1/scene-manifest/validation', manager);
    expect(valid.body.valid).toBe(true);
    expect(valid.body.issues.map((i: { code: string }) => i.code)).toEqual(['MODEL_NODES_UNKNOWN']);

    const published = await ctx.call('post', '/admin/v1/scene-manifest/publication', manager);
    expect(published.status, JSON.stringify(published.body)).toBe(201);
    ok('post', '/admin/v1/scene-manifest/publication', 201, published.body);
    const manifest = await request(ctx.app.server).get('/v1/resorts/resort-demo/scene-manifest');
    expect(manifest.body.rooms).toHaveLength(121);
    expect(manifest.headers.etag).toBe(published.body.etag); // the same ETag the guest API serves
    expect(createAdminAjv().validate(schemaRef('scene/scene-manifest.schema.json'), manifest.body)).toBe(true);
    const plan = await request(ctx.app.server).get(`/assets/resort-demo/plans/${floor}.svg`);
    expect((plan.text ?? plan.body.toString())).toContain('id="room-A-999"');
    const after = await ctx.call('get', '/admin/v1/resort', manager);
    expect(after.body).toMatchObject({ hasUnpublishedChanges: false, lastPublication: { etag: published.body.etag } });
  });

  it('model upload: pre-signed URL, completion checks, node check at validation, publication with the new model', async () => {
    const storage = ctx.app.container.services.storage as InMemoryObjectStorage;
    const glb = buildGlb([...roomNodes(demo), 'ROOM_A_999', ...demo.pois.map((p) => p.nodeName), 'ROOM_Z_1'], ['EXT_meshopt_compression']);

    const url = await ctx.call('post', '/admin/v1/assets/model-upload-url', manager, { fileName: 'resort.glb', bytes: glb.length, format: 'glTF-binary' });
    expect(url.status).toBe(201);
    ok('post', '/admin/v1/assets/model-upload-url', 201, url.body);
    const key = `models/${demo.tenantId}/${url.body.assetId}/resort.glb`;
    const complete = () => ctx.call('post', `/admin/v1/assets/${url.body.assetId}/completion`, manager);

    const missing = await complete();
    expect(missing.status).toBe(409);
    expect(missing.body.type).toBe('urn:resort3d:problem:upload-missing');
    problem('post', '/admin/v1/assets/{assetId}/completion', 409, missing.body);

    storage.put(key, new Uint8Array(glb.length - 1));
    expect((await complete()).body.type).toBe('urn:resort3d:problem:upload-size-mismatch');
    expect(storage.has(key)).toBe(false); // discarded
    expect((await complete()).body.type).toBe('urn:resort3d:problem:upload-rejected');

    // Not a glb at all (right size, wrong content): 400 and discarded.
    const second = await ctx.call('post', '/admin/v1/assets/model-upload-url', manager, { fileName: 'fake.glb', bytes: 64, format: 'glTF-binary' });
    storage.put(`models/${demo.tenantId}/${second.body.assetId}/fake.glb`, new Uint8Array(64));
    const notGlb = await ctx.call('post', `/admin/v1/assets/${second.body.assetId}/completion`, manager);
    expect(notGlb.status).toBe(400);
    expect(notGlb.body.errors[0].code).toBe('MODEL_INVALID');

    for (const bad of [{ fileName: '../x.glb', bytes: 10, format: 'glTF-binary' }, { fileName: 'a.glb', bytes: 60 * 1024 * 1024, format: 'glTF-binary' }, { fileName: 'a.gltf', bytes: 10, format: 'glTF-binary' }]) {
      const res = await ctx.call('post', '/admin/v1/assets/model-upload-url', manager, bad);
      expect(res.status).toBe(400);
      problem('post', '/admin/v1/assets/model-upload-url', 400, res.body);
    }

    const good = await ctx.call('post', '/admin/v1/assets/model-upload-url', manager, { fileName: 'resort.glb', bytes: glb.length, format: 'glTF-binary' });
    storage.put(`models/${demo.tenantId}/${good.body.assetId}/resort.glb`, glb);
    const done = await ctx.call('post', `/admin/v1/assets/${good.body.assetId}/completion`, manager);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    ok('post', '/admin/v1/assets/{assetId}/completion', 200, done.body);
    expect(done.body).toMatchObject({ compression: ['meshopt'], nodes: { rooms: 122, pois: demo.pois.length } });
    expect((await ctx.call('post', `/admin/v1/assets/${good.body.assetId}/completion`, manager)).body).toEqual(done.body); // idempotent

    const select = await ctx.call('put', '/admin/v1/scene-model', manager, { assetId: good.body.assetId });
    expect(select.status).toBe(200);
    expect((await ctx.call('put', '/admin/v1/scene-model', manager, { assetId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' })).status).toBe(404);

    const report = await ctx.call('post', '/admin/v1/scene-manifest/validation', manager);
    expect(report.body.valid, JSON.stringify(report.body.issues.slice(0, 3))).toBe(true);
    expect(report.body.issues).toEqual([expect.objectContaining({ code: 'ORPHAN_NODE', severity: 'warning', nodeName: 'ROOM_Z_1' })]);

    const published = await ctx.call('post', '/admin/v1/scene-manifest/publication', manager);
    expect(published.status).toBe(201);
    const manifest = (await request(ctx.app.server).get('/v1/resorts/resort-demo/scene-manifest')).body;
    expect(manifest.assets.model.url).toBe(done.body.url);
    expect(manifest.assets.model).toMatchObject({ compression: ['meshopt'], bytes: glb.length });
    expect(createAdminAjv().validate(schemaRef('scene/scene-manifest.schema.json'), manifest)).toBe(true);

    // A model that lacks mapped nodes blocks publication.
    const lacking = await uploadModel(ctx, 'resort-demo', ['ROOM_A_101']);
    await ctx.call('put', '/admin/v1/scene-model', manager, { assetId: lacking });
    const blocked = await ctx.call('post', '/admin/v1/scene-manifest/validation', manager);
    expect(blocked.body.valid).toBe(false);
    expect(blocked.body.issues.filter((i: { code: string }) => i.code === 'NODE_MISSING_IN_MODEL').length).toBeGreaterThan(100);
    expect((await ctx.call('post', '/admin/v1/scene-manifest/publication', manager)).status).toBe(409);
  });

  it('booking engine and exact-room rule', async () => {
    const engine = await ctx.call('get', '/admin/v1/booking-engine', manager);
    ok('get', '/admin/v1/booking-engine', 200, engine.body);
    expect(engine.body).toMatchObject({ provider: 'fake', status: 'active', hasCredentials: false, capabilities: { exactRoomSupported: true } });
    const policy = await ctx.call('get', '/admin/v1/exact-room-policy', manager);
    ok('get', '/admin/v1/exact-room-policy', 200, policy.body);
    expect(policy.body).toEqual({ active: true, feeAmount: 15000, currency: 'BRL', engineSupportsExactRoom: true });

    expect((await ctx.call('put', '/admin/v1/exact-room-policy', manager, { active: true })).body.errors[0]).toMatchObject({ pointer: '/feeAmount', code: 'EXACT_ROOM_FEE_REQUIRED' });
    expect((await ctx.call('put', '/admin/v1/exact-room-policy', manager, { active: true, feeAmount: -5 })).status).toBe(400);
    const zero = await ctx.call('put', '/admin/v1/exact-room-policy', manager, { active: true, feeAmount: 0 });
    ok('put', '/admin/v1/exact-room-policy', 200, zero.body);
    expect(zero.body.feeAmount).toBe(0);
    const off = await ctx.call('put', '/admin/v1/exact-room-policy', manager, { active: false });
    expect(off.body).toMatchObject({ active: false, feeAmount: null });
    // The guest sees the rule right away.
    expect((await request(ctx.app.server).get('/v1/resorts/resort-demo')).body.exactRoomPolicy.active).toBe(false);

    expect((await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'nope', settings: {} })).status).toBe(400);
    expect((await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'fake', settings: {}, credentials: { token: 'x' } })).body.errors[0].code).toBe('ENGINE_CREDENTIALS_NOT_ALLOWED');
    const omni = await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'omnibees', settings: { hotelCode: 'H1' } });
    ok('put', '/admin/v1/booking-engine', 200, omni.body);
    expect(omni.body).toMatchObject({ provider: 'omnibees', status: 'adapter-unavailable', capabilities: { exactRoomSupported: false } });
    const refused = await ctx.call('put', '/admin/v1/exact-room-policy', manager, { active: true, feeAmount: 100 });
    expect(refused.status).toBe(409);
    expect(refused.body.type).toBe('urn:resort3d:problem:exact-room-not-supported');
    problem('put', '/admin/v1/exact-room-policy', 409, refused.body);
    // Credentials need the encryption key.
    const noKey = await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'omnibees', settings: {}, credentials: { apiKey: 'S3CRET-VALUE' } });
    expect(noKey.status).toBe(503);
    expect(JSON.stringify(noKey.body)).not.toContain('S3CRET');
    await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'fake', settings: {} });
  });

  it('funnel metrics: validation and counts', async () => {
    const bad = await ctx.call('get', '/admin/v1/metrics/funnel?from=2026-13-01&to=2026-01-01', manager);
    expect(bad.status).toBe(400);
    problem('get', '/admin/v1/metrics/funnel', 400, bad.body);
    expect((await ctx.call('get', '/admin/v1/metrics/funnel?from=2026-12-02&to=2026-12-01', manager)).status).toBe(400);
    expect((await ctx.call('get', '/admin/v1/metrics/funnel?from=2025-01-01&to=2026-12-01', manager)).status).toBe(400);
    expect((await ctx.call('get', '/admin/v1/metrics/funnel', manager)).status).toBe(400);
    const okRes = await ctx.call('get', '/admin/v1/metrics/funnel?from=2026-12-01&to=2026-12-31', manager);
    ok('get', '/admin/v1/metrics/funnel', 200, okRes.body);
    expect(okRes.body.steps[0]).toEqual({ event: 'scene_loaded', sessions: 0 });
  });
});

describe('integration secrets', () => {
  it('are encrypted, never returned and never logged', async () => {
    const key = Buffer.alloc(32, 7).toString('base64');
    const lines: string[] = [];
    const app = await startTestApp({ ADMIN_AUTH_DEV: 'enabled', SECRETS_ENCRYPTION_KEY: key }, { logSink: (l) => lines.push(l) });
    const ctx = adminCtx(app);
    const owner = ctx.token('resort-demo', 'owner');
    const put = await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'omnibees', settings: { hotelCode: 'H1' }, credentials: { apiKey: 'S3CRET-VALUE' } });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    expect(put.body.hasCredentials).toBe(true);
    const again = await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'omnibees', settings: { hotelCode: 'H2' } });
    expect(again.body.hasCredentials).toBe(true); // omitted credentials keep the stored ones
    const switched = await ctx.call('put', '/admin/v1/booking-engine', owner, { provider: 'fake', settings: {} });
    expect(switched.body.hasCredentials).toBe(false);
    expect(JSON.stringify([put.body, again.body, switched.body, ...lines])).not.toContain('S3CRET');
    await app.app.close();
  });
});
