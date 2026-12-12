import { createServer, type Server } from 'node:http';
import { generateKeyPairSync, sign, createHmac, type KeyObject } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/bootstrap/config.js';
import { OidcJwksAuthenticator } from '../../src/shared/auth/oidc-authenticator.js';
import { seed } from '../../src/seed/index.js';
import { startTestApp } from '../helpers/app.js';
import { adminOperations, adminResponseValidator, createAdminAjv } from '../helpers/contracts.js';
import { adminCtx, startAdminApp, type AdminCtx } from '../helpers/admin.js';

const TENANT = seed.tenants[0]!.id;
const NOW = new Date('2026-12-07T15:00:00Z');
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

describe('panel authentication', () => {
  let ctx: AdminCtx;
  beforeAll(async () => {
    ctx = await startAdminApp();
  });
  afterAll(() => ctx.app.app.close());

  const ajv = createAdminAjv();
  const problem = (method: string, path: string, status: number) => adminResponseValidator(ajv, method, path, status, 'application/problem+json');

  it('refuses every operation without a token (401, Problem Details, WWW-Authenticate)', async () => {
    for (const op of adminOperations().filter((o) => !o.devOnly)) {
      const res = await ctx.call(op.method as 'get', op.path.replace(/\{[^}]+\}/g, '5a1f9e3c-0c4e-5b43-8b9e-6f1f0a1d2c3b').replace('metrics/funnel', 'metrics/funnel?from=2026-12-01&to=2026-12-02'), null, op.method === 'get' ? undefined : {});
      expect(res.status, op.operationId).toBe(401);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.headers['www-authenticate']).toBe('Bearer');
      expect(problem(op.method, op.path, 401)(res.body), op.operationId).toBe(true);
    }
  });

  it('enforces x-roles on every operation, for every role', async () => {
    const uuid = '5a1f9e3c-0c4e-5b43-8b9e-6f1f0a1d2c3b';
    for (const op of adminOperations().filter((o) => !o.devOnly)) {
      for (const role of ['owner', 'manager', 'operator', 'internal'] as const) {
        const path = op.path.replace(/\{[^}]+\}/g, uuid) + (op.path.endsWith('funnel') ? '?from=2026-12-01&to=2026-12-02' : '');
        const res = await ctx.call(op.method as 'get', path, ctx.token('resort-teste', role), op.method === 'get' ? undefined : {});
        if (op.roles.includes(role)) expect(res.status, `${op.operationId} as ${role}`).not.toBe(403);
        else {
          expect(res.status, `${op.operationId} as ${role}`).toBe(403);
          expect(problem(op.method, op.path, 403)(res.body)).toBe(true);
        }
        expect(res.status).not.toBe(401);
      }
    }
  });

  it('rejects forged, tampered, expired and wrong-audience tokens', async () => {
    const good = ctx.token('resort-demo');
    const [h, p, s] = good.split('.') as [string, string, string];
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    const status = async (token: string) => (await ctx.call('get', '/admin/v1/resort', token)).status;
    expect(await status(good)).toBe(200);
    expect(await status(`${h}.${b64({ ...claims, tenant_id: seed.tenants[1]!.id })}.${s}`)).toBe(401); // payload swapped, signature kept
    expect(await status(`${b64({ alg: 'none', typ: 'JWT' })}.${p}.`)).toBe(401);
    expect(await status(`${b64({ alg: 'HS256', typ: 'JWT' })}.${p}.${createHmac('sha256', 'x').update('a').digest('base64url')}`)).toBe(401);
    expect(await status('not-a-jwt')).toBe(401);
    const issuer = ctx.app.container.services.devTokens!;
    expect(await status(issuer.issue({ tenantId: TENANT, role: 'owner', ttlSeconds: -3600 }).token)).toBe(401);
    expect((await ctx.call('get', '/admin/v1/resort', null)).status).toBe(401);
    const res = await request(ctx.app.server).get('/admin/v1/resort').set('Authorization', `Basic ${good}`);
    expect(res.status).toBe(401);
  });

  it('a token without a valid tenant or role claim is refused', async () => {
    const issuer = ctx.app.container.services.devTokens!;
    expect((await ctx.call('get', '/admin/v1/resort', issuer.issue({ tenantId: 'not-a-uuid', role: 'owner' }).token)).status).toBe(401);
    expect((await ctx.call('get', '/admin/v1/resort', issuer.issue({ tenantId: TENANT, role: 'superuser' as never }).token)).status).toBe(401);
  });

  it('logs failures without the token', async () => {
    const lines: string[] = [];
    const app = await startTestApp({ ADMIN_AUTH_DEV: 'enabled' }, { logSink: (l) => lines.push(l) });
    const c = adminCtx(app);
    const token = c.token('resort-demo');
    await c.call('get', '/admin/v1/resort', `${token}x`);
    await c.call('get', '/admin/v1/resort', token);
    await app.app.close();
    const out = lines.join('\n');
    expect(out).toContain('panel authentication failed');
    expect(out).not.toContain(token.split('.')[2]!);
    expect(out).toContain(`"tenantId":"${TENANT}"`);
  });
});

describe('dev token issuer is off by default', () => {
  it('without ADMIN_AUTH_DEV the route does not exist and the panel refuses everything', async () => {
    const app = await startTestApp();
    const issued = await request(app.server).post('/admin/v1/dev/token').send({ tenant: 'resort-demo', role: 'owner' });
    expect(issued.status).toBe(404);
    expect((await request(app.server).get('/admin/v1/resort').set('Authorization', 'Bearer a.b.c')).status).toBe(401);
    await app.app.close();
  });

  it('cannot be combined with an OIDC issuer', () => {
    expect(() => loadConfig({ ADMIN_AUTH_DEV: 'enabled', ADMIN_OIDC_ISSUER: 'https://id.example.test', ADMIN_OIDC_AUDIENCE: 'x' })).toThrow(/ADMIN_AUTH_DEV/);
    expect(() => loadConfig({ ADMIN_OIDC_ISSUER: 'https://id.example.test' })).toThrow(/AUDIENCE/);
  });

  it('issues a token usable on the API when enabled', async () => {
    const ctx = await startAdminApp();
    const res = await ctx.call('post', '/admin/v1/dev/token', null, { tenant: 'resort-teste', role: 'operator' });
    expect(res.status).toBe(201);
    expect(createAdminAjv() && adminResponseValidator(createAdminAjv(), 'post', '/admin/v1/dev/token', 201, 'application/json')(res.body)).toBe(true);
    const me = await ctx.call('get', '/admin/v1/me', res.body.token);
    expect(me.body).toMatchObject({ role: 'operator', tenant: { slug: 'resort-teste' } });
    expect((await ctx.call('post', '/admin/v1/dev/token', null, { tenant: 'nao-existe', role: 'owner' })).status).toBe(404);
    expect((await ctx.call('post', '/admin/v1/dev/token', null, { tenant: 'resort-demo', role: 'god' })).status).toBe(400);
    await ctx.app.app.close();
  });
});

describe('OIDC authenticator (production adapter) against a local JWKS', () => {
  let server: Server;
  let base = '';
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  let jwks: object = {};
  let hits = 0;

  beforeAll(async () => {
    server = createServer((req, res) => {
      hits += 1;
      res.setHeader('content-type', 'application/json');
      if (req.url === '/.well-known/openid-configuration') res.end(JSON.stringify({ jwks_uri: `${base}/jwks.json` }));
      else res.end(JSON.stringify(jwks));
    });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    jwks = {
      keys: [
        { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'rsa-1', use: 'sig', alg: 'RS256' },
        { ...ec.publicKey.export({ format: 'jwk' }), kid: 'ec-1', use: 'sig', alg: 'ES256' },
      ],
    };
  });
  afterAll(() => new Promise((ok) => server.close(ok)));

  const token = (kid: 'rsa-1' | 'ec-1', over: Record<string, unknown> = {}, key?: KeyObject) => {
    const alg = kid === 'rsa-1' ? 'RS256' : 'ES256';
    const head = b64({ alg, typ: 'JWT', kid });
    const body = b64({ iss: base, aud: 'resort3d-admin', sub: 'user-1', exp: NOW.getTime() / 1000 + 600, tenant_id: TENANT, role: 'manager', ...over });
    const sig = kid === 'rsa-1' ? sign('sha256', Buffer.from(`${head}.${body}`), key ?? rsa.privateKey) : sign('sha256', Buffer.from(`${head}.${body}`), { key: key ?? ec.privateKey, dsaEncoding: 'ieee-p1363' });
    return `${head}.${body}.${sig.toString('base64url')}`;
  };
  const auth = () => new OidcJwksAuthenticator({ issuer: base, audience: 'resort3d-admin', now: () => NOW });

  it('accepts RS256 and ES256 tokens, discovering the JWKS from the issuer', async () => {
    const a = auth();
    expect(await a.authenticate(token('rsa-1'))).toEqual({ subject: 'user-1', tenantId: TENANT, role: 'manager' });
    expect((await a.authenticate(token('ec-1', { roles: ['guest', 'owner'], role: undefined }))).role).toBe('owner');
    const before = hits;
    await a.authenticate(token('rsa-1'));
    expect(hits).toBe(before); // keys cached
  });

  it('refuses wrong issuer, audience, expiry, signature and unknown keys', async () => {
    const a = auth();
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
    for (const bad of [
      token('rsa-1', { iss: 'https://evil.example.test' }),
      token('rsa-1', { aud: 'other' }),
      token('rsa-1', { exp: NOW.getTime() / 1000 - 3600 }),
      token('rsa-1', { nbf: NOW.getTime() / 1000 + 3600 }),
      token('rsa-1', { sub: '' }),
      token('rsa-1', {}, other.privateKey),
      token('rsa-1', { tenant_id: 'x' }),
      token('rsa-1', { role: 'root' }),
    ]) {
      await expect(a.authenticate(bad)).rejects.toThrow(/authentication failed/);
    }
    await expect(a.authenticate(token('rsa-1').replace(/^[^.]+/, b64({ alg: 'RS256', kid: 'ghost' })))).rejects.toThrow(/authentication failed/);
  });

  it('reports the identity provider as unavailable when no key can be fetched', async () => {
    const a = new OidcJwksAuthenticator({ issuer: 'http://127.0.0.1:9', audience: 'x', now: () => NOW, fetchJson: async () => { throw new Error('down'); } });
    await expect(a.authenticate(token('rsa-1'))).rejects.toThrow(/identity-provider unavailable/);
  });
});
