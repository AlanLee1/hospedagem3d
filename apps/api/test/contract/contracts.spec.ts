import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderManifests } from '../../scripts/generate-scene-manifests.js';
import { SCENE_MANIFEST_SCHEMA_VERSION } from '../../src/modules/catalog/index.js';
import { seed, seedIds, uuidV5 } from '../../src/seed/index.js';
import { VIEW_TYPES } from '../../src/shared/kernel/index.js';
import { CONTRACTS_DIR, contractPath, createContractsAjv, guestOpenApi, readJson, schemaRef } from '../helpers/contracts.js';

const ajv = createContractsAjv();
const manifestSchema = ajv.compile(schemaRef('scene/scene-manifest.schema.json'));
const eventsSchema = ajv.compile(schemaRef('analytics/events.schema.json'));
const themeSchema = ajv.compile(schemaRef('design-tokens/tenant-theme.schema.json'));

describe('C5 · scene manifest examples', () => {
  it.each(['resort-demo', 'resort-teste'])('%s example validates against the schema', (slug) => {
    const ok = manifestSchema(readJson(`scene/examples/${slug}.manifest.json`));
    expect(manifestSchema.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it('examples are up to date with the seed (run npm run seed:manifest)', () => {
    for (const { file, content } of renderManifests()) {
      expect(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), file).toBe(content);
    }
  });

  it('resort-demo: 3 blocks × 4 floors × 10 rooms, 8 POIs and the cross-reference invariants', () => {
    const m = readJson('scene/examples/resort-demo.manifest.json') as any;
    expect(m.rooms).toHaveLength(120);
    expect(m.buildings.map((b: any) => b.floors.length)).toEqual([4, 4, 4]);
    expect(m.pois).toHaveLength(8);
    const floorIds = new Set(m.buildings.flatMap((b: any) => b.floors.map((f: any) => f.id)));
    const poiIds = new Set(m.pois.map((p: any) => p.id));
    for (const key of ['roomId', 'number', 'nodeName', 'plan2dShapeId']) {
      expect(new Set(m.rooms.map((r: any) => r[key])).size, key).toBe(120);
    }
    for (const r of m.rooms) {
      expect(floorIds.has(r.floorId)).toBe(true);
      expect(Object.keys(r.walkingMinutes).every((k) => poiIds.has(k))).toBe(true);
      expect(r.nodeName).toBe(`ROOM_${r.number.replace('-', '_')}`);
      expect(r.plan2dShapeId).toBe(`room-${r.number}`);
    }
  });

  it('rejects a room without 3D node', () => {
    const m = structuredClone(readJson('scene/examples/resort-demo.manifest.json')) as any;
    delete m.rooms[0].nodeName;
    expect(manifestSchema(m)).toBe(false);
  });
});

/** Files named `<subject>.valid[.<case>].json` or `<subject>.invalid.<case>.json`. */
function conformanceCases(dir: string) {
  return readdirSync(contractPath(dir))
    .filter((f) => f.endsWith('.json'))
    .map((file) => {
      const [subject, verdict] = file.split('.') as [string, string];
      return { file, subject, valid: verdict === 'valid', data: readJson(`${dir}/${file}`) };
    });
}

describe('C5 1.1.0 · conformance examples', () => {
  const cases = conformanceCases('scene/examples/conformance');

  it('has valid and invalid examples', () => {
    expect(cases.some((c) => c.valid)).toBe(true);
    expect(cases.filter((c) => !c.valid).length).toBeGreaterThanOrEqual(5);
  });

  it.each(cases)('$file', ({ data, valid }) => {
    expect(manifestSchema(data), JSON.stringify(manifestSchema.errors)).toBe(valid);
  });

  it('level 0 is the ground floor in the published manifests', () => {
    for (const slug of ['resort-demo', 'resort-teste']) {
      const m = readJson(`scene/examples/${slug}.manifest.json`) as any;
      expect(m.schemaVersion).toBe('1.1.0');
      for (const b of m.buildings) expect(b.floors.map((f: any) => f.level)).toEqual(b.floors.map((_: unknown, i: number) => i));
    }
  });
});

describe('C5 1.1.0 · rooms[].view', () => {
  const schema = readJson('scene/scene-manifest.schema.json') as any;
  const view = schema.properties.rooms.items.properties.view;

  it('is optional, takes the C3 ViewType values and the version matches what the API declares', () => {
    expect(schema['x-version']).toBe('1.1.0');
    expect(SCENE_MANIFEST_SCHEMA_VERSION).toBe(schema['x-version']);
    expect(view.enum).toEqual(guestOpenApi().components.schemas.ViewType.enum);
    expect(view.enum).toEqual([...VIEW_TYPES]);
    expect(schema.properties.rooms.items.required).not.toContain('view');
  });

  it.each(seed.resorts)('$slug: every published room carries its own view from the seed', (resort) => {
    const m = readJson(`scene/examples/${resort.slug}.manifest.json`) as any;
    expect(m.rooms.map((r: any) => [r.number, r.view])).toEqual(resort.rooms.map((r) => [r.number, r.view]));
  });

  it('differs from the category view where the room does (S3-QA-D02: C-201 faces the forest)', () => {
    const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
    const room = demo.rooms.find((r) => r.number === 'C-201')!;
    expect(room.view).toBe('forest');
    expect(demo.categories.find((c) => c.id === room.categoryId)!.view).toBe('garden');
  });
});

describe('C3 1.3.0 · conformance examples', () => {
  const cases = conformanceCases('api/examples/guest');
  const component = (name: string) => ajv.compile(schemaRef(`api/guest.openapi.yaml#/components/schemas/${name}`));

  it('is at 1.3.0 with valid and invalid examples', () => {
    expect(guestOpenApi().info.version).toBe('1.3.0');
    for (const subject of new Set(cases.map((c) => c.subject))) {
      expect(cases.filter((c) => c.subject === subject).map((c) => c.valid), subject).toEqual(expect.arrayContaining([true, false]));
    }
  });

  it.each(cases)('$file', ({ subject, data, valid }) => {
    const validate = component(subject);
    expect(validate(data), JSON.stringify(validate.errors)).toBe(valid);
  });
});

describe('C9 · analytics events', () => {
  it('valid batch passes', () => {
    const ok = eventsSchema(readJson('analytics/examples/batch.valid.json'));
    expect(eventsSchema.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });
  it('a batch with personal data is rejected', () => {
    expect(eventsSchema(readJson('analytics/examples/batch.invalid-pii.json'))).toBe(false);
  });
  it('handoff_started and share_link_created (S4): accepted with their counts only, never a link or ages', () => {
    const base = readJson('analytics/examples/batch.valid.json') as any;
    const handoff = base.events[1];
    const withProps = (event: any, properties: object) => ({ ...base, events: [{ ...event, properties }] });
    const ok = { categoryId: handoff.properties.categoryId, boardType: 'breakfast', nights: 4, adults: 2, children: 0 };
    expect(eventsSchema(withProps(handoff, ok)), JSON.stringify(eventsSchema.errors)).toBe(true);
    expect(eventsSchema(withProps(handoff, { ...ok, roomId: '603e98d1-6472-54ab-bf19-793bf62ea409', totalAmount: 0 }))).toBe(true);
    for (const extra of [{ checkoutUrl: 'https://x.test/c' }, { childrenAges: [4] }, { email: 'a@b.co' }]) {
      expect(eventsSchema(withProps(handoff, { ...ok, ...extra })), JSON.stringify(extra)).toBe(false);
    }
    const share = { ...handoff, name: 'share_link_created' };
    for (const channel of ['whatsapp', 'copy', 'native']) expect(eventsSchema(withProps(share, { channel }))).toBe(true);
    expect(eventsSchema(withProps(share, { channel: 'whatsapp', url: 'https://x.test' }))).toBe(false);
  });
  it('each event name has its own properties', () => {
    const batch = structuredClone(readJson('analytics/examples/batch.valid.json')) as any;
    batch.events[0].properties = { poiId: 'water-park' }; // properties of poi_focused under scene_loaded
    expect(eventsSchema(batch)).toBe(false);
  });
});

describe('seed (single source of the fictional resorts)', () => {
  const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
  const teste = seed.resorts.find((r) => r.slug === 'resort-teste')!;

  it('uses stable UUID v5 ids derived from slug + number/code', () => {
    expect(uuidV5('resort-demo:room:A-101')).toBe(demo.rooms.find((r) => r.number === 'A-101')!.id);
    expect(uuidV5('x')).toBe(uuidV5('x'));
    expect(seedIds.room('resort-demo', 'A-101')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    // Pinned values: changing them breaks QA baselines and the frontend mock.
    expect(demo.id).toBe('1b5f6371-b226-5c6c-9817-a731ca1f34db');
    expect(seedIds.room('resort-demo', 'A-101')).toBe('603e98d1-6472-54ab-bf19-793bf62ea409');
  });

  it('resort-demo has 120 rooms in 6 categories and 8 POIs', () => {
    expect(demo.rooms).toHaveLength(120);
    expect(demo.categories.map((c) => c.name['pt-BR'])).toEqual(['Standard Jardim', 'Superior Piscina', 'Luxo Vista Lago', 'Família Conjugado', 'Suíte Master', 'Acessível Térreo']);
    expect(demo.pois.map((p) => p.id)).toEqual(['reception', 'main-pool', 'water-park', 'thermal-baths', 'kids-club', 'restaurant-main', 'spa', 'elevators']);
    for (const c of demo.categories) expect(demo.rooms.some((r) => r.categoryId === c.id), c.code).toBe(true);
  });

  it('has attributes so every filter has results and non-results', () => {
    expect(demo.rooms.filter((r) => r.accessible).every((r) => r.floorLevel === 0)).toBe(true);
    expect(demo.rooms.filter((r) => r.accessible)).toHaveLength(6);
    expect(demo.rooms.filter((r) => r.petFriendly).map((r) => r.number)).toEqual(['A-409', 'A-410', 'C-103', 'C-104', 'C-105', 'C-106']);
    expect(new Set(demo.rooms.map((r) => r.view))).toEqual(new Set(['lake', 'pool', 'garden', 'forest']));
    const waterPark = demo.rooms.map((r) => r.walkingMinutes['water-park']!);
    expect(Math.min(...waterPark)).toBeLessThanOrEqual(3);
    expect(Math.max(...waterPark)).toBeGreaterThan(3);
  });

  it('resort-teste reuses A-101..A-112 and the "Standard Jardim" name with different ids', () => {
    expect(teste.rooms.map((r) => r.number)).toEqual(Array.from({ length: 12 }, (_, i) => `A-1${String(i + 1).padStart(2, '0')}`));
    expect(teste.categories).toHaveLength(2);
    const sameName = teste.categories.find((c) => c.name['pt-BR'] === 'Standard Jardim')!;
    expect(demo.categories.find((c) => c.name['pt-BR'] === 'Standard Jardim')!.id).not.toBe(sameName.id);
    const demoIds = new Set(demo.rooms.map((r) => r.id));
    expect(teste.rooms.some((r) => demoIds.has(r.id))).toBe(false);
  });

  it('themes are valid C1 and match the Design examples (logo.url is a served relative path)', () => {
    for (const tenant of seed.tenants) {
      expect(themeSchema(tenant.theme), tenant.slug).toBe(true);
      expect(tenant.theme.logo.url).toBe(`/assets/${tenant.slug}/logo.svg`);
      const file = resolve(CONTRACTS_DIR, '../apps/guest/public', `.${tenant.theme.logo.url}`);
      expect(existsSync(file), `${file} must be served`).toBe(true);
    }
    expect(seed.tenants[0]!.theme).toEqual(readJson('design-tokens/examples/tenant-theme.valid.json'));
    expect(seed.tenants[1]!.theme).toEqual(readJson('design-tokens/examples/tenant-theme.bad-contrast.json'));
  });

  it('panel users use reserved example.test addresses and carry no credentials', () => {
    const users = [...seed.tenants.flatMap((t) => t.panelUsers), ...seed.internalUsers];
    expect(users.every((u) => u.email.endsWith('.example.test') || u.email.endsWith('@example.test'))).toBe(true);
    expect(JSON.stringify(seed)).not.toMatch(/password|senha|secret/i);
  });

  it('OpenAPI contract files exist', () => {
    expect(readFileSync(contractPath('api/guest.openapi.yaml'), 'utf8')).toContain('openapi: 3.1.0');
    expect(readFileSync(contractPath('api/admin.openapi.yaml'), 'utf8')).toContain('openapi: 3.1.0');
  });
});
