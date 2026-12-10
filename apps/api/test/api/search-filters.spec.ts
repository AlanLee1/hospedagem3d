import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../../src/seed/index.js';
import { startTestApp, TEST_NOW, type TestApp } from '../helpers/app.js';

/** S2-BE: filter combinations, determinism, child ages and `stale`, through the HTTP API. */
const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
const family = demo.categories.find((c) => c.code === 'familia-conjugado')!;
const base = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [4, 9] } };

interface Room { roomId: string; number: string; categoryId: string; available: boolean; matchesFilters: boolean }
interface Category { categoryId: string; available: boolean; matchingRooms: number; fromNightly: { amount: number } | null; offers: { boardType: string; total: { amount: number } }[] }
interface Result { stale: boolean; quotedAt: string; rooms: Room[]; categories: Category[] }

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.app.close());

async function search(filters?: object, over: object = {}): Promise<Result> {
  const res = await request(t.server).post('/v1/resorts/resort-demo/availability-search').send({ ...base, ...over, ...(filters ? { filters } : {}) });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Result;
}
const matching = (r: Result) => r.rooms.filter((x) => x.matchesFilters).map((x) => x.number);
const count = (r: Result) => r.rooms.filter((x) => x.available && x.matchesFilters).length;

const ATTRIBUTE_FILTERS = {
  categoryIds: { categoryIds: [family.id] },
  views: { views: ['lake', 'forest'] },
  near: { near: ['water-park'] },
  floors: { floors: [0, 3] },
  accessible: { accessible: true },
  petFriendly: { petFriendly: true },
};

describe('filter combinations', () => {
  const names = Object.keys(ATTRIBUTE_FILTERS) as (keyof typeof ATTRIBUTE_FILTERS)[];
  const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b] as const));

  it.each(pairs)('%s + %s matches exactly the intersection of each alone', async (a, b) => {
    const [one, two, both] = await Promise.all([search(ATTRIBUTE_FILTERS[a]), search(ATTRIBUTE_FILTERS[b]), search({ ...ATTRIBUTE_FILTERS[a], ...ATTRIBUTE_FILTERS[b] })]);
    const second = new Set(matching(two));
    expect(matching(both)).toEqual(matching(one).filter((n) => second.has(n)));
    expect(both.categories.reduce((sum, c) => sum + c.matchingRooms, 0)).toBe(count(both));
  });

  it('values inside a group add up (OR) and filters never change availability or prices', async () => {
    const [all, lake, forest, both] = await Promise.all([search(), search({ views: ['lake'] }), search({ views: ['forest'] }), search({ views: ['forest', 'lake'] })]);
    expect(matching(both).sort()).toEqual([...matching(lake), ...matching(forest)].sort());
    expect(both.rooms.map((r) => r.available)).toEqual(all.rooms.map((r) => r.available));
    expect(both.categories.map((c) => c.offers)).toEqual(all.categories.map((c) => c.offers));
  });

  it('board narrows offers, and the price range (inclusive) applies to the narrowed price', async () => {
    const board = await search({ boardTypes: ['all-inclusive'] });
    expect(board.categories.flatMap((c) => c.offers.map((o) => o.boardType))).toSatisfy((l: string[]) => l.length > 0 && l.every((b) => b === 'all-inclusive'));
    const prices = board.categories.flatMap((c) => (c.fromNightly ? [c.fromNightly.amount] : [])).sort((a, b) => a - b);
    const exact = await search({ boardTypes: ['all-inclusive'], priceRange: { min: prices[0], max: prices[0] } });
    const cheapest = board.categories.filter((c) => c.fromNightly?.amount === prices[0]).map((c) => c.categoryId);
    expect(exact.rooms.filter((r) => r.matchesFilters).every((r) => cheapest.includes(r.categoryId))).toBe(true);
    expect(count(exact)).toBeGreaterThan(0);
    // Same range without the board filter compares the cheaper breakfast price instead.
    const noBoard = await search({ priceRange: { min: prices[0], max: prices[0] } });
    expect(count(noBoard)).toBe(0);
  });

  it('an impossible combination returns every room, none matching', async () => {
    const r = await search({ accessible: true, views: ['lake'] });
    expect(r.rooms).toHaveLength(120);
    expect(count(r)).toBe(0);
    expect(r.categories.every((c) => c.matchingRooms === 0)).toBe(true);
  });

  it('is deterministic: value order, duplicates and age order do not change the result', async () => {
    const a = await search({ views: ['lake', 'pool'], near: ['water-park', 'kids-club'], floors: [0, 1] });
    const b = await search({ floors: [1, 0, 1], near: ['kids-club', 'water-park'], views: ['pool', 'lake'] }, { occupancy: { adults: 2, childrenAges: [9, 4] } });
    expect(b.rooms).toEqual(a.rooms);
    expect(b.categories).toEqual(a.categories);
  });
});

describe('child ages', () => {
  const total = async (age: number) => {
    const r = await search(undefined, { occupancy: { adults: 2, childrenAges: [age] } });
    return r.categories.find((c) => c.categoryId === family.id)!.offers.find((o) => o.boardType === 'breakfast')!.total.amount;
  };

  it('changes price only at the published bands (0–5, 6–11, 12–17)', async () => {
    const [a0, a5, a6, a11, a12, a17] = await Promise.all([0, 5, 6, 11, 12, 17].map(total));
    expect(a0).toBe(a5);
    expect(a6).toBeGreaterThan(a5!);
    expect(a6).toBe(a11);
    expect(a12).toBeGreaterThan(a11!);
    expect(a12).toBe(a17);
  });

  it('children count against the category capacity whatever their age', async () => {
    const r = await search(undefined, { occupancy: { adults: 2, childrenAges: [0, 0, 0] } });
    expect(r.categories.filter((c) => c.available).map((c) => c.categoryId)).toEqual([family.id]);
  });
});

describe('stale quote with filters', () => {
  it('keeps the original quotedAt and prices, still filtering', async () => {
    let now = TEST_NOW.getTime();
    let failing = false;
    const api = await startTestApp({ FAKE_ENGINE_FAILURE_RATE: '1' }, { clock: { now: () => new Date(now) }, random: () => (failing ? 0 : 1) });
    const post = (filters?: object) => request(api.server).post('/v1/resorts/resort-demo/availability-search').send({ ...base, ...(filters ? { filters } : {}) });
    const fresh = (await post()).body as Result;
    now += 120_000;
    failing = true;
    const stale = (await post({ petFriendly: true })).body as Result;
    expect(fresh.stale).toBe(false);
    expect(stale.stale).toBe(true);
    expect(stale.quotedAt).toBe(fresh.quotedAt);
    expect(stale.categories.map((c) => c.offers)).toEqual(fresh.categories.map((c) => c.offers));
    expect(matching(stale).sort()).toEqual(['A-409', 'A-410', 'C-103', 'C-104', 'C-105', 'C-106']);
    await api.app.close();
  });
});
