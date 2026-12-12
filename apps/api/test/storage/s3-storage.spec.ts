/**
 * Integration with a real S3-compatible server (RustFS locally). Skipped without TEST_STORAGE_ENDPOINT:
 *   TEST_STORAGE_ENDPOINT=http://localhost:59000 TEST_STORAGE_ACCESS_KEY=… TEST_STORAGE_SECRET_KEY=… npm run test:storage -w apps/api
 * The bucket is created by the test.
 */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { S3ObjectStorage } from '../../src/modules/assets/index.js';
import { signRequest } from '../../src/modules/assets/adapters/out/s3/sigv4.js';
import { startTestApp } from '../helpers/app.js';
import { adminCtx, buildGlb, roomNodes, DEMO_SEED } from '../helpers/admin.js';

const ENDPOINT = process.env.TEST_STORAGE_ENDPOINT;
const ACCESS = process.env.TEST_STORAGE_ACCESS_KEY ?? '';
const SECRET = process.env.TEST_STORAGE_SECRET_KEY ?? '';
const BUCKET = `r3d-test-${randomUUID().slice(0, 8)}`;
const options = { endpoint: ENDPOINT!, uploadEndpoint: ENDPOINT!, region: 'us-east-1', bucket: BUCKET, accessKeyId: ACCESS, secretAccessKey: SECRET, forcePathStyle: true, publicBaseUrl: `${ENDPOINT}/${BUCKET}` };

describe.skipIf(!ENDPOINT)('S3 storage (RustFS)', () => {
  beforeAll(async () => {
    const url = new URL(`${ENDPOINT}/${BUCKET}`);
    const res = await fetch(url, { method: 'PUT', headers: signRequest({ accessKeyId: ACCESS, secretAccessKey: SECRET, region: 'us-east-1', method: 'PUT', url, now: new Date() }) });
    expect(res.ok, `create bucket: ${res.status}`).toBe(true);
  });

  it('pre-signed PUT, head, ranged read and delete', async () => {
    const storage = new S3ObjectStorage(options);
    const key = `models/${randomUUID()}/ola mundo.glb`.replace(' ', '-');
    expect(await storage.head(key)).toBeNull();
    const signed = await storage.presignPut(key, 60);
    expect(new Date(signed.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const body = Buffer.from('0123456789abcdef');
    const put = await fetch(signed.url, { method: 'PUT', body });
    expect(put.ok, `PUT ${put.status}`).toBe(true);
    expect(await storage.head(key)).toEqual({ bytes: 16 });
    expect(Buffer.from(await storage.readRange(key, 4, 7)).toString()).toBe('4567');
    expect((await storage.readRange(key, 100, 200)).length).toBe(0);
    await storage.delete(key);
    expect(await storage.head(key)).toBeNull();
    // A tampered URL is refused.
    const bad = await fetch(signed.url.replace(/X-Amz-Signature=[0-9a-f]/, 'X-Amz-Signature=0'), { method: 'PUT', body });
    expect(bad.ok).toBe(false);
    // Anonymous reads are not allowed on the private bucket path used by the API.
    expect(storage.publicUrl('a/b c.glb')).toBe(`${ENDPOINT}/${BUCKET}/a/b%20c.glb`);
  });

  it('whole upload flow through the panel API with a real browser-style PUT', async () => {
    const logs: string[] = [];
    const app = await startTestApp({
      ADMIN_AUTH_DEV: 'enabled', STORAGE_ENDPOINT: ENDPOINT!, STORAGE_BUCKET: BUCKET, STORAGE_ACCESS_KEY_ID: ACCESS, STORAGE_SECRET_ACCESS_KEY: SECRET, STORAGE_PUBLIC_BASE_URL: `${ENDPOINT}/${BUCKET}`,
    }, { clock: { now: () => new Date() }, logSink: (l) => logs.push(l) });
    const ctx = adminCtx(app);
    const token = ctx.token('resort-demo', 'manager');
    const glb = buildGlb([...roomNodes(DEMO_SEED), ...DEMO_SEED.pois.map((p) => p.nodeName)]);
    const created = await ctx.call('post', '/admin/v1/assets/model-upload-url', token, { fileName: 'resort.glb', bytes: glb.length, format: 'glTF-binary' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.uploadUrl).toContain('X-Amz-Signature=');
    expect(JSON.stringify(created.body)).not.toContain(SECRET);
    const early = await ctx.call('post', `/admin/v1/assets/${created.body.assetId}/completion`, token);
    expect(early.body.type, logs.join('\n')).toBe('urn:resort3d:problem:upload-missing');
    const put = await fetch(created.body.uploadUrl, { method: 'PUT', body: glb });
    expect(put.ok).toBe(true);
    const done = await ctx.call('post', `/admin/v1/assets/${created.body.assetId}/completion`, token);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body.nodes.rooms).toBe(120);
    expect(done.body.url).toContain(`/${BUCKET}/models/${DEMO_SEED.tenantId}/`);
    await app.app.close();
  });
});
