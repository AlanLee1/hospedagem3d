import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
import type { HandoffRequest, LanguageTag, Problem, StaySearch } from '@resort3d/api-client';
import recording from './fixtures/api-recording.json';
import type handoffsJson from './fixtures/api-recording.handoffs.json';
import type searchesJson from './fixtures/api-recording.searches.json';

/**
 * MSW handlers for the fictional resorts. Every response was recorded from the real API
 * (scripts/record-mock-fixtures.mjs): the mock never invents data or prices.
 */
type Recording = typeof recording;
const rec = recording as Recording;
type Searches = (typeof searchesJson)['searches'];
let searches: Promise<Searches> | null = null;
/** The recorded searches are the heavy part: fetched on the first search, never before the plan. */
export const loadSearches = () => (searches ??= import('./fixtures/api-recording.searches.json').then((m) => m.default.searches as Searches));
type Handoffs = (typeof handoffsJson)['handoffs'];
let handoffs: Promise<Handoffs> | null = null;
/** Handoff recordings (S4): lazy like the searches, only the checkout step needs them. */
const loadHandoffs = () => (handoffs ??= import('./fixtures/api-recording.handoffs.json').then((m) => m.default.handoffs as Handoffs));
let rooms: Promise<Record<string, Record<string, JsonBodyType>>> | null = null;
const loadRooms = () => (rooms ??= import('./fixtures/api-recording.rooms.json').then((m) => m.default.rooms as Record<string, Record<string, JsonBodyType>>));
const LANGS: LanguageTag[] = ['pt-BR', 'es', 'en'];

const problem = (status: number, body: Problem) => HttpResponse.json(body, { status, headers: { 'Content-Type': 'application/problem+json' } });

function langOf(request: Request): LanguageTag {
  const h = request.headers.get('Accept-Language') ?? 'pt-BR';
  return LANGS.find((l) => h.toLowerCase().startsWith(l.toLowerCase())) ?? LANGS.find((l) => h.startsWith(l.slice(0, 2))) ?? 'pt-BR';
}

/** Same filters in any key or value order (C3 1.1.0: order does not matter). */
function canonicalFilters(filters: StaySearch['filters']): unknown {
  const entries = Object.entries(filters ?? {})
    .filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.length ? entries : null;
}

/** Scenario of the recording for the request header (`stale` exists only in the mock). */
function recordedScenario(header: string | null): 'ok' | 'sold-out' | 'stale' | 'down' | 'slow' | 'invalid' {
  const aliases = { 'fora-do-ar': 'down', lento: 'slow', 'dados-invalidos': 'invalid', esgotado: 'sold-out' } as const;
  const value = header ?? 'ok';
  if (value in aliases) return aliases[value as keyof typeof aliases];
  return value === 'down' || value === 'slow' || value === 'invalid' || value === 'sold-out' || value === 'stale' ? value : 'ok';
}

function sameSearch(a: StaySearch, b: StaySearch): boolean {
  const norm = (s: StaySearch) =>
    JSON.stringify({
      checkIn: s.checkIn,
      checkOut: s.checkOut,
      adults: s.occupancy.adults,
      childrenAges: s.occupancy.childrenAges ?? [],
      filters: canonicalFilters(s.filters),
    });
  return norm(a) === norm(b);
}

export function createHandlers(opts: { latencyMs?: number } = {}) {
  const wait = () => (opts.latencyMs ? delay(opts.latencyMs) : Promise.resolve());
  const notFound = (path: string) => problem(404, { ...rec.problems.notFound, instance: path, detail: `Resort não encontrado: ${path}` });
  return [
    http.get('*/v1/resorts/:slug/scene-manifest', async ({ params, request }) => {
      await wait();
      const m = (rec.manifests as Record<string, JsonBodyType>)[String(params.slug)];
      return m ? HttpResponse.json(m, { headers: { 'Cache-Control': 'public, max-age=300' } }) : notFound(new URL(request.url).pathname);
    }),
    http.get('*/v1/resorts/:slug/rooms/:roomId', async ({ params, request }) => {
      await wait();
      const path = new URL(request.url).pathname;
      const hit = (await loadRooms())[String(params.slug)]?.[String(params.roomId)];
      return hit ? HttpResponse.json(hit) : problem(404, { ...rec.problems.roomNotFound, instance: path });
    }),
    http.get('*/v1/resorts/:slug', async ({ params, request }) => {
      await wait();
      const byLang = (rec.resorts as Record<string, Record<LanguageTag, JsonBodyType>>)[String(params.slug)];
      const lang = langOf(request);
      return byLang ? HttpResponse.json(byLang[lang], { headers: { 'Content-Language': lang } }) : notFound(new URL(request.url).pathname);
    }),
    http.post('*/v1/resorts/:slug/handoff', async ({ params, request }) => {
      await wait();
      const slug = String(params.slug);
      if (!(slug in rec.resorts)) return notFound(new URL(request.url).pathname);
      const scenario = recordedScenario(request.headers.get('X-Fake-Engine-Scenario'));
      const failures = rec.problems.handoff;
      const failure = { down: failures.engineDown, slow: failures.engineTimeout, invalid: failures.engineInvalid, 'sold-out': failures.soldOut } as const;
      if (scenario === 'down' || scenario === 'slow' || scenario === 'invalid' || scenario === 'sold-out') {
        return problem(failure[scenario].status, { ...(failure[scenario].body as Problem), instance: new URL(request.url).pathname });
      }
      const body = (await request.json()) as HandoffRequest;
      const { selection } = body;
      const hit = (await loadHandoffs()).find(
        (h) =>
          h.slug === slug &&
          h.selection.categoryId === selection.categoryId &&
          h.selection.boardType === selection.boardType &&
          ((h.selection as { roomId?: string }).roomId ?? null) === (selection.roomId ?? null) &&
          sameSearch(h.search as StaySearch, body.search),
      );
      if (hit) {
        // The recorded `expiresAt` is long past: the link of the demo is always fresh (same 30 min TTL of the fake engine).
        const fresh = hit.status === 201 ? { ...hit.body, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() } : hit.body;
        return HttpResponse.json(fresh, { status: hit.status });
      }
      return problem(503, {
        type: 'urn:resort3d:problem:mock-not-recorded',
        title: 'Checkout não gravado no mock',
        status: 503,
        detail: 'O modo demonstração só tem links de checkout gravados para as buscas e ofertas do resort fictício.',
      });
    }),
    http.post('*/v1/resorts/:slug/availability-search', async ({ params, request }) => {
      await wait();
      const slug = String(params.slug);
      if (!(slug in rec.resorts)) return notFound(new URL(request.url).pathname);
      const scenario = recordedScenario(request.headers.get('X-Fake-Engine-Scenario'));
      const failure = { down: rec.problems.engineDown, slow: rec.problems.engineTimeout, invalid: rec.problems.engineInvalid };
      if (scenario === 'down' || scenario === 'slow' || scenario === 'invalid') {
        return problem(failure[scenario].status, failure[scenario].body as Problem);
      }
      const body = (await request.json()) as StaySearch;
      const all = await loadSearches();
      const hit = all.find((s) => s.slug === slug && s.scenario === scenario && sameSearch(s.request as StaySearch, body));
      if (hit) return HttpResponse.json(hit.body, { status: hit.status });
      return problem(503, {
        type: 'urn:resort3d:problem:mock-not-recorded',
        title: 'Busca não gravada no mock',
        status: 503,
        detail: `O modo demonstração só tem preços gravados para: ${[...new Set(all.filter((s) => s.slug === slug).map((s) => `${s.request.checkIn}→${s.request.checkOut} ${s.request.occupancy.adults} adultos [${s.request.occupancy.childrenAges.join(',')}]`))].join('; ')}.`,
      });
    }),
  ];
}
