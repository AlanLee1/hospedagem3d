import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
import type { LanguageTag, Problem, StaySearch } from '@resort3d/api-client';
import recording from './fixtures/api-recording.json';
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
const LANGS: LanguageTag[] = ['pt-BR', 'es', 'en'];

const problem = (status: number, body: Problem) => HttpResponse.json(body, { status, headers: { 'Content-Type': 'application/problem+json' } });

function langOf(request: Request): LanguageTag {
  const h = request.headers.get('Accept-Language') ?? 'pt-BR';
  return LANGS.find((l) => h.toLowerCase().startsWith(l.toLowerCase())) ?? LANGS.find((l) => h.startsWith(l.slice(0, 2))) ?? 'pt-BR';
}

function sameSearch(a: StaySearch, b: StaySearch): boolean {
  const norm = (s: StaySearch) =>
    JSON.stringify({
      checkIn: s.checkIn,
      checkOut: s.checkOut,
      adults: s.occupancy.adults,
      childrenAges: s.occupancy.childrenAges ?? [],
      filters: s.filters && Object.keys(s.filters).length ? s.filters : null,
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
    http.get('*/v1/resorts/:slug', async ({ params, request }) => {
      await wait();
      const byLang = (rec.resorts as Record<string, Record<LanguageTag, JsonBodyType>>)[String(params.slug)];
      const lang = langOf(request);
      return byLang ? HttpResponse.json(byLang[lang], { headers: { 'Content-Language': lang } }) : notFound(new URL(request.url).pathname);
    }),
    http.post('*/v1/resorts/:slug/availability-search', async ({ params, request }) => {
      await wait();
      const slug = String(params.slug);
      if (!(slug in rec.resorts)) return notFound(new URL(request.url).pathname);
      const scenario = request.headers.get('X-Fake-Engine-Scenario') ?? 'ok';
      if (scenario === 'down') return problem(rec.problems.engineDown.status, rec.problems.engineDown.body as Problem);
      const body = (await request.json()) as StaySearch;
      const all = await loadSearches();
      const hit = all.find((s) => s.slug === slug && s.scenario === (scenario === 'sold-out' ? 'sold-out' : 'ok') && sameSearch(s.request as StaySearch, body));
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
