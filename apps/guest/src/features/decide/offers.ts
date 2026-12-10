import { useQuery } from '@tanstack/react-query';
import type { AvailabilitySearchResult, BoardType, GuestApi, LanguageTag } from '@resort3d/api-client';

export type Offer = AvailabilitySearchResult['categories'][number]['offers'][number];

export const offersOf = (availability: AvailabilitySearchResult | null, categoryId: string): readonly Offer[] =>
  availability?.categories.find((c) => c.categoryId === categoryId)?.offers ?? [];

/** The chosen meal plan; without a choice, the cheapest one (the same "a partir de" of the list). */
export function chosenOffer(offers: readonly Offer[], board: BoardType | null): Offer | null {
  return offers.find((o) => o.boardType === board) ?? [...offers].sort((a, b) => a.nightlyFrom.amount - b.nightlyFrom.amount)[0] ?? null;
}

/** Free in every night (C3); without a search nothing is sold out. */
export const isSoldOut = (availability: AvailabilitySearchResult | null, roomId: string): boolean =>
  !!availability && !availability.rooms.find((r) => r.roomId === roomId)?.available;

export const roomQueryOptions = (api: GuestApi, slug: string, roomId: string, lang: LanguageTag) => ({
  queryKey: ['room', slug, roomId, lang],
  queryFn: ({ signal }: { signal: AbortSignal }) => api.getRoom(slug, roomId, lang, signal),
});

export const useRoomDetail = (api: GuestApi, slug: string, roomId: string, lang: LanguageTag) =>
  useQuery(roomQueryOptions(api, slug, roomId, lang));
