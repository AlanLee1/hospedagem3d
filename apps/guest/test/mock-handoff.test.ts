import { describe, expect, it } from 'vitest';
import { createGuestApi, type ApiProblemError, type HandoffRequest } from '@resort3d/api-client';
import { setupMockServer } from './helpers';

setupMockServer();

const couple = { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2, childrenAges: [] as number[] } };

/** The first offer the (recorded) couple search shows for resort-demo. */
async function request(): Promise<HandoffRequest> {
  const result = await createGuestApi({ baseUrl: 'http://localhost' }).searchAvailability('resort-demo', couple, 'pt-BR');
  const category = result.categories.find((c) => c.available)!;
  return { selection: { categoryId: category.categoryId, boardType: category.offers[0]!.boardType }, search: couple };
}
const handoff = (scenario?: 'down' | 'invalid' | 'sold-out', slug = 'resort-demo') =>
  request().then((body) => createGuestApi({ baseUrl: 'http://localhost', ...(scenario ? { fakeEngineScenario: scenario } : {}) }).createCheckoutHandoff(slug, body, 'pt-BR'));
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: ApiProblemError) => `${e.status}:${e.code}`);

describe('mock of POST /handoff (recorded from the real API)', () => {
  it('ok: the recorded checkout link of the offer', async () => {
    const link = await handoff();
    expect(link.checkoutUrl).toMatch(/^https:\/\/checkout\.fake-engine\.invalid\/resort-demo\/checkout\?/);
    expect(new Date(link.expiresAt).toString()).not.toBe('Invalid Date');
  });

  it('down, invalid and sold-out answer like the real API', async () => {
    expect(await code(handoff('down'))).toBe('503:booking-engine-unavailable');
    expect(await code(handoff('invalid'))).toBe('502:booking-engine-invalid-response');
    expect(await code(handoff('sold-out'))).toBe('409:selection-unavailable');
  });

  it('an offer that was not recorded is a clear 503, never an invented link', async () => {
    const body = await request();
    const api = createGuestApi({ baseUrl: 'http://localhost' });
    expect(await code(api.createCheckoutHandoff('resort-demo', { ...body, selection: { ...body.selection, boardType: 'full-board', categoryId: '00000000-0000-4000-8000-000000000000' } }, 'pt-BR'))).toBe('503:mock-not-recorded');
    expect(await code(api.createCheckoutHandoff('nao-existe', body, 'pt-BR'))).toBe('404:not-found');
  });
});
