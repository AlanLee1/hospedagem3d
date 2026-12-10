import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../../src/seed/index.js';
import { startTestApp, type TestApp } from '../helpers/app.js';
import { createContractsAjv, responseValidator } from '../helpers/contracts.js';

const TEMPLATE = '/v1/resorts/{slug}/rooms/{roomId}';
const ajv = createContractsAjv();
const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
const teste = seed.resorts.find((r) => r.slug === 'resort-teste')!;

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.app.close());

const get = (slug: string, roomId: string, language = 'pt-BR') =>
  request(t.server).get(`/v1/resorts/${slug}/rooms/${roomId}`).set('Accept-Language', language);

function expectContract(res: request.Response) {
  const mediaType = (res.headers['content-type'] ?? '').split(';')[0]!;
  const validate = responseValidator(ajv, 'get', TEMPLATE, res.status, mediaType);
  expect(validate(res.body), JSON.stringify(validate.errors)).toBe(true);
}

describe(`GET ${TEMPLATE}`, () => {
  it.each([demo, teste])('$slug: every room answers as documented in C3, with its seed data', async (resort) => {
    for (const room of resort.rooms) {
      const res = await get(resort.slug, room.id);
      expect(res.status).toBe(200);
      expectContract(res);
      expect(res.body).toMatchObject({
        number: room.number,
        buildingId: room.buildingId,
        floorLevel: room.floorLevel,
        view: room.view,
        areaM2: resort.categories.find((c) => c.id === room.categoryId)!.areaM2,
        walkingMinutes: room.walkingMinutes,
      });
    }
  });

  it('has no invented photos or tour, only placeholders', async () => {
    const { body } = await get('resort-demo', demo.rooms[0]!.id);
    expect(body.photos).toEqual([]);
    expect(body.tourUrl).toBeNull();
    expect(body.tour).toEqual({ status: 'placeholder', assets: [{ ref: '[A_PREENCHER]', alt: '[A_PREENCHER]' }] });
  });

  it.each([
    ['another tenant\'s room', 'resort-teste', demo.rooms[0]!.id],
    ['another tenant\'s room (reverse)', 'resort-demo', teste.rooms[0]!.id],
    ['an unknown room', 'resort-demo', '00000000-0000-4000-8000-00000000ffff'],
    ['a malformed id', 'resort-demo', 'A-101'],
    ['an unknown resort', 'nao-existe', demo.rooms[0]!.id],
  ])('answers 404 for %s', async (_case, slug, roomId) => {
    const res = await get(slug, roomId);
    expect(res.status).toBe(404);
    expect(res.body.type).toBe('urn:resort3d:problem:not-found');
    expectContract(res);
  });

  it.each([
    ['pt-BR', /^Quarto .* não encontrado\.$/],
    ['es', /^Habitación .* no encontrada\.$/],
    ['en', /^Room .* not found\.$/],
  ])('describes the missing room in %s', async (language, detail) => {
    const res = await get('resort-demo', teste.rooms[0]!.id, language);
    expect(res.body.detail).toMatch(detail);
  });
});
