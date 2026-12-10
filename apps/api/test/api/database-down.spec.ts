import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isConnectionFailure } from '../../src/shared/db/postgres.js';
import { startTestApp, type TestApp } from '../helpers/app.js';
import { createContractsAjv, responseValidator } from '../helpers/contracts.js';

/** S1-QA-D02: nothing listens on port 1, so the real pg client fails to connect. */
describe('database down', () => {
  let api: TestApp;
  beforeAll(async () => {
    api = await startTestApp({ DATABASE_URL: 'postgres://user:secret@127.0.0.1:1/resort3d' });
  });
  afterAll(() => api.app.close());

  const search = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [] } };

  it.each([
    ['get', '/v1/resorts/resort-demo'],
    ['get', '/v1/resorts/resort-demo/scene-manifest'],
    ['post', '/v1/resorts/resort-demo/availability-search'],
    ['get', '/assets/resort-demo/plans/a-f1.svg'],
    ['get', '/v1/resorts/resort-demo/rooms/603e98d1-6472-54ab-bf19-793bf62ea409'],
  ] as const)('%s %s answers 503 Problem Details without internals', async (method, path) => {
    const res = await request(api.server)[method](path).set('Accept-Language', 'en').send(method === 'post' ? search : undefined);
    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toEqual({
      type: 'urn:resort3d:problem:service-unavailable',
      title: 'Service unavailable',
      status: 503,
      detail: 'The service is temporarily unavailable. Please try again shortly.',
      instance: path,
      traceId: expect.any(String),
    });
    expect(res.text).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|secret|postgres/i);
  });

  it.each([
    ['get', '/v1/resorts/resort-demo', '/v1/resorts/{slug}'],
    ['get', '/v1/resorts/resort-demo/scene-manifest', '/v1/resorts/{slug}/scene-manifest'],
    ['post', '/v1/resorts/resort-demo/availability-search', '/v1/resorts/{slug}/availability-search'],
  ] as const)('C3 1.1.0 documents the 503 of %s %s', async (method, path, template) => {
    const res = await request(api.server)[method](path).send(method === 'post' ? search : undefined);
    const validate = responseValidator(createContractsAjv(), method, template, 503, 'application/problem+json');
    expect(validate(res.body), JSON.stringify(validate.errors)).toBe(true);
  });

  it('keeps liveness up and reports not ready', async () => {
    expect((await request(api.server).get('/health/live')).status).toBe(200);
    expect((await request(api.server).get('/health/ready')).status).toBe(503);
  });

  it('only classifies connection failures, not wrong queries', () => {
    const withCode = (code: string) => Object.assign(new Error('x'), { code });
    for (const code of ['ENOTFOUND', '57P01', '08006', '53300']) expect(isConnectionFailure(withCode(code))).toBe(true);
    expect(isConnectionFailure(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isConnectionFailure(withCode('42P01'))).toBe(false);
    expect(isConnectionFailure(new Error('boom'))).toBe(false);
  });
});
