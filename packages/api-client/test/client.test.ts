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
});
