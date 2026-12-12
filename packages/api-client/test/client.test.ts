import { describe, expect, it, vi } from 'vitest';
import { ApiProblemError, createGuestApi } from '../src';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createGuestApi', () => {
  it('builds paths, sends Accept-Language and the search body', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, { ok: true }));
    const api = createGuestApi({ baseUrl: 'http://api.test/', fetch: fetchMock });
    await api.getResort('resort-demo', 'es');
    await api.searchAvailability('resort-demo', { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2 } }, 'en');
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/v1/resorts/resort-demo');
    expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>)['Accept-Language']).toBe('es');
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe('http://api.test/v1/resorts/resort-demo/availability-search');
    expect(init!.method).toBe('POST');
    expect(JSON.parse(init!.body as string)).toMatchObject({ occupancy: { adults: 2 } });
  });

  it('throws ApiProblemError with the Problem Details code', async () => {
    const api = createGuestApi({
      baseUrl: '',
      fetch: async () => json(503, { type: 'urn:resort3d:problem:booking-engine-unavailable', title: 'x', status: 503 }),
    });
    const err = await api.getSceneManifest('x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiProblemError);
    expect((err as ApiProblemError).code).toBe('booking-engine-unavailable');
    expect((err as ApiProblemError).status).toBe(503);
  });

  it('sends the fake engine scenario header only when configured', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, {}));
    await createGuestApi({ baseUrl: '', fetch: fetchMock, fakeEngineScenario: 'sold-out' })
      .searchAvailability('r', { checkIn: '2027-01-10', checkOut: '2027-01-11', occupancy: { adults: 1 } }, 'pt-BR');
    expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>)['X-Fake-Engine-Scenario']).toBe('sold-out');
  });

  it('posts the handoff (C3 1.3.0) and surfaces the 409 as a problem', async () => {
    const body = { selection: { categoryId: '445f08b4-2448-5087-8713-7188a9dc1bbc', boardType: 'breakfast' as const }, search: { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2 } } };
    const ok = vi.fn<typeof fetch>(async () => json(201, { checkoutUrl: 'https://e.test/c', expiresAt: '2026-12-07T15:30:00.000Z' }));
    const link = await createGuestApi({ baseUrl: 'http://api.test', fetch: ok }).createCheckoutHandoff('resort-demo', body, 'es');
    expect(link.checkoutUrl).toBe('https://e.test/c');
    const [url, init] = ok.mock.calls[0]!;
    expect(url).toBe('http://api.test/v1/resorts/resort-demo/handoff');
    expect(init!.method).toBe('POST');
    expect((init!.headers as Record<string, string>)['Accept-Language']).toBe('es');
    const conflict = createGuestApi({ baseUrl: '', fetch: async () => json(409, { type: 'urn:resort3d:problem:selection-unavailable', title: 'x', status: 409 }) });
    expect(await conflict.createCheckoutHandoff('r', body, 'pt-BR').catch((e: ApiProblemError) => e.code)).toBe('selection-unavailable');
  });
});
