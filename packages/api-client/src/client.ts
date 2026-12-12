import type {
  CheckoutLink,
  CreateCheckoutHandoffData,
  GetPublicResortData,
  GetPublicResortResponse,
  GetRoomDetailData,
  GetRoomDetailResponse,
  GetSceneManifestData,
  GetSceneManifestResponse,
  HandoffRequest,
  LanguageTag,
  Problem,
  SearchAvailabilityData,
  SearchAvailabilityResponse,
} from './generated/guest';

export interface GuestApiOptions {
  /** API origin + optional prefix, e.g. "http://localhost:3000" or "" for same origin (mock). */
  readonly baseUrl: string;
  readonly fetch?: typeof fetch;
  /** Only honoured by the API with FAKE_ENGINE_SCENARIOS=enabled (tests). */
  readonly fakeEngineScenario?: NonNullable<SearchAvailabilityData['headers']>['X-Fake-Engine-Scenario'];
}

/** RFC 9457 error raised for any non-2xx response. Network failures surface as TypeError from fetch. */
export class ApiProblemError extends Error {
  readonly status: number;
  readonly problem: Problem;
  constructor(status: number, problem: Problem) {
    super(`${problem.title} (${status})`);
    this.name = 'ApiProblemError';
    this.status = status;
    this.problem = problem;
  }
  /** Short machine code from the problem type URN (urn:resort3d:problem:<code>). */
  get code(): string {
    return this.problem.type.split(':').pop() ?? String(this.status);
  }
}

export function isProblem(value: unknown): value is Problem {
  return typeof value === 'object' && value !== null && 'type' in value && 'title' in value && 'status' in value;
}

function fillPath<T extends string>(template: T, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(params[key] ?? ''));
}

export interface GuestApi {
  getResort(slug: string, lang: LanguageTag, signal?: AbortSignal): Promise<GetPublicResortResponse>;
  getSceneManifest(slug: string, signal?: AbortSignal): Promise<GetSceneManifestResponse>;
  getRoom(slug: string, roomId: string, lang: LanguageTag, signal?: AbortSignal): Promise<GetRoomDetailResponse>;
  searchAvailability(
    slug: string,
    body: SearchAvailabilityData['body'],
    lang: LanguageTag,
    signal?: AbortSignal,
  ): Promise<SearchAvailabilityResponse>;
  /** C3 1.3.0: asks the resort's booking engine for the checkout link (201). 409 = the selection is gone. */
  createCheckoutHandoff(slug: string, body: HandoffRequest, lang: LanguageTag, signal?: AbortSignal): Promise<CheckoutLink>;
}

export function createGuestApi(options: GuestApiOptions): GuestApi {
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const base = options.baseUrl.replace(/\/$/, '');

  async function request<R>(path: string, init: RequestInit): Promise<R> {
    const res = await doFetch(`${base}${path}`, init);
    const text = await res.text();
    const data: unknown = text ? JSON.parse(text) : undefined;
    if (!res.ok) {
      const problem: Problem = isProblem(data)
        ? data
        : { type: 'urn:resort3d:problem:unexpected', title: res.statusText || 'Erro', status: res.status };
      throw new ApiProblemError(res.status, problem);
    }
    return data as R;
  }

  return {
    getResort(slug, lang, signal) {
      const url: GetPublicResortData['url'] = '/v1/resorts/{slug}';
      return request(fillPath(url, { slug }), { headers: { 'Accept-Language': lang }, signal });
    },
    getSceneManifest(slug, signal) {
      const url: GetSceneManifestData['url'] = '/v1/resorts/{slug}/scene-manifest';
      return request(fillPath(url, { slug }), { signal });
    },
    getRoom(slug, roomId, lang, signal) {
      const url: GetRoomDetailData['url'] = '/v1/resorts/{slug}/rooms/{roomId}';
      return request(fillPath(url, { slug, roomId }), { headers: { 'Accept-Language': lang }, signal });
    },
    searchAvailability(slug, body, lang, signal) {
      const url: SearchAvailabilityData['url'] = '/v1/resorts/{slug}/availability-search';
      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Accept-Language': lang };
      if (options.fakeEngineScenario) headers['X-Fake-Engine-Scenario'] = options.fakeEngineScenario;
      return request(fillPath(url, { slug }), { method: 'POST', headers, body: JSON.stringify(body), signal });
    },
    createCheckoutHandoff(slug, body, lang, signal) {
      const url: CreateCheckoutHandoffData['url'] = '/v1/resorts/{slug}/handoff';
      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Accept-Language': lang };
      if (options.fakeEngineScenario) headers['X-Fake-Engine-Scenario'] = options.fakeEngineScenario;
      return request(fillPath(url, { slug }), { method: 'POST', headers, body: JSON.stringify(body), signal });
    },
  };
}
