import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../../src/seed/index.js';
import { startTestApp, type TestApp } from '../helpers/app.js';
import { readJson } from '../helpers/contracts.js';

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp();
});
afterAll(async () => {
  await t.app.close();
});

const get = (url: string) => request(t.server).get(url).buffer(true).parse((res, done) => {
  let body = '';
  res.on('data', (chunk) => (body += chunk));
  res.on('end', () => done(null, body));
});

describe('floor plans at plan2d.url (C5, F2-GATE-D01)', () => {
  it.each(seed.resorts.map((r) => r.slug))('%s: every plan2d.url serves an SVG with one shape per room of the floor', async (slug) => {
    const manifest = readJson(`scene/examples/${slug}.manifest.json`) as any;
    for (const floor of manifest.buildings.flatMap((b: any) => b.floors)) {
      const res = await get(floor.plan2d.url);
      expect(res.status, floor.plan2d.url).toBe(200);
      expect(res.headers['content-type']).toContain('image/svg+xml');
      const ids = [...String(res.body).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      expect(ids).toEqual(manifest.rooms.filter((r: any) => r.floorId === floor.id).map((r: any) => r.plan2dShapeId));
    }
  });

  it('lays a floor out as two rows of five around a corridor', async () => {
    const res = await get('/assets/resort-demo/plans/a-f1.svg');
    const shapes = [...String(res.body).matchAll(/<rect [^>]*x="(\d+)" y="(\d+)"/g)];
    const rows = new Map<string, string[]>();
    for (const [, x, y] of shapes) rows.set(y!, [...(rows.get(y!) ?? []), x!]);
    expect([...rows.values()].map((xs) => xs.length)).toEqual([5, 5]);
    expect([...rows.values()][0]).toEqual([...rows.values()][1]);
  });

  it('answers 304 for the same ETag', async () => {
    const url = '/assets/resort-demo/plans/a-f1.svg';
    const first = await get(url);
    const second = await get(url).set('If-None-Match', first.headers.etag!);
    expect(second.status).toBe(304);
  });

  it.each(['/assets/resort-demo/plans/z-f9.svg', '/assets/nao-existe/plans/a-f1.svg', '/assets/resort-teste/plans/b-f1.svg'])('404 for %s', async (url) => {
    const res = await request(t.server).get(url);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });
});
