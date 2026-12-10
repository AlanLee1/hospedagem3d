import type { GuestApi, LanguageTag, StaySearch } from '@resort3d/api-client';

/** One query key for the page search and the sheet count: applying a counted draft hits the cache. */
export function availabilityQueryOptions(api: GuestApi, slug: string, lang: LanguageTag, search: StaySearch | null) {
  return {
    queryKey: ['availability', slug, lang, JSON.stringify(search)],
    queryFn: ({ signal }: { signal: AbortSignal }) => api.searchAvailability(slug, search!, lang, signal),
    enabled: !!search,
  };
}
