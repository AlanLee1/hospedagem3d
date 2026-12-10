import type { AvailabilitySearchResult, Money, RoomCategory, SceneManifest } from '@resort3d/api-client';
import type { RoomStateMap } from './room-states';
import { floorById, roomsInOrder } from './spatial';

export interface CategoryListEntry {
  readonly category: RoomCategory;
  readonly fromNightly: Money | null;
  readonly fromTotal: Money | null;
  /** Free rooms that also match the filters. */
  readonly freeRooms: number;
  readonly soldOut: boolean;
  readonly occupancyExceeded: boolean;
  /** Has free rooms, none of which matches the filters. */
  readonly outsideFilters: boolean;
  /** First free matching room, for "Ver na planta". */
  readonly firstFreeRoomId: string | null;
  /** Floor level of the first free room (else of the first room); null without rooms. */
  readonly floorLevel: number | null;
  /** Closest point of interest to a room of the category (elevators excluded). */
  readonly nearestPoi: { readonly id: string; readonly minutes: number } | null;
}

/** List view ("Ver em lista"): same states as 3D/2D; sorted by lowest price, sold out last (C2 CategoryListItem). */
export function buildCategoryList(
  categories: readonly RoomCategory[],
  manifest: SceneManifest,
  states: RoomStateMap,
  availability: Pick<AvailabilitySearchResult, 'categories' | 'rooms'> | null,
): CategoryListEntry[] {
  const ordered = roomsInOrder(manifest);
  const entries = categories.map((category) => {
    const offer = availability?.categories.find((c) => c.categoryId === category.id) ?? null;
    const rooms = ordered.filter((r) => r.categoryId === category.id);
    const offered = new Map((availability?.rooms ?? []).map((r) => [r.roomId, r]));
    const free = rooms.filter((r) => {
      if (!availability) return states[r.roomId] !== 'unavailable';
      const room = offered.get(r.roomId);
      return !!room?.available && room.matchesFilters;
    });
    const sample = free[0] ?? rooms[0];
    let nearestPoi: CategoryListEntry['nearestPoi'] = null;
    for (const poi of manifest.pois) {
      if (poi.type === 'elevator') continue;
      const minutes = Math.min(...(free.length ? free : rooms).map((r) => r.walkingMinutes[poi.id] ?? Infinity));
      if (Number.isFinite(minutes) && (!nearestPoi || minutes < nearestPoi.minutes)) nearestPoi = { id: poi.id, minutes };
    }
    const occupancyExceeded = offer?.unavailableReason === 'occupancy-exceeded';
    const hasFreeRoom = rooms.some((r) => offered.get(r.roomId)?.available);
    const soldOut = availability ? !occupancyExceeded && (!offer?.available || !hasFreeRoom) : false;
    return {
      category,
      fromNightly: offer?.fromNightly ?? null,
      fromTotal: offer?.fromTotal ?? null,
      freeRooms: free.length,
      soldOut,
      occupancyExceeded,
      outsideFilters: !!availability && !soldOut && !occupancyExceeded && free.length === 0,
      firstFreeRoomId: free[0]?.roomId ?? null,
      floorLevel: sample ? (floorById(manifest, sample.floorId)?.level ?? null) : null,
      nearestPoi,
    } satisfies CategoryListEntry;
  });
  return entries.sort((a, b) => {
    const rank = (e: CategoryListEntry) => (e.soldOut ? 3 : e.occupancyExceeded ? 2 : e.outsideFilters ? 1 : 0);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const pa = a.fromNightly?.amount ?? Number.MAX_SAFE_INTEGER;
    const pb = b.fromNightly?.amount ?? Number.MAX_SAFE_INTEGER;
    return pa - pb || a.category.name.localeCompare(b.category.name);
  });
}

/** Most frequent view among the categories of a floor's rooms ("{andar} · {vista}", C2 FloorPlan2D). */
export function dominantView(categories: readonly RoomCategory[], manifest: SceneManifest, floorId: string): RoomCategory['view'] | null {
  const count = new Map<RoomCategory['view'], number>();
  for (const room of manifest.rooms) {
    const view = room.floorId === floorId ? categories.find((c) => c.id === room.categoryId)?.view : undefined;
    if (view) count.set(view, (count.get(view) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** C3: result count = sum of categories[].matchingRooms. */
export function matchingCount(availability: Pick<AvailabilitySearchResult, 'categories'>): number {
  return availability.categories.reduce((sum, c) => sum + c.matchingRooms, 0);
}

/**
 * Searched and not free in every night (or unknown to the engine). Selection and comparison override the
 * visual state, never this fact: such a room has no price to show (S3-QA-D01).
 */
export function isSoldOut(roomId: string, availability: Pick<AvailabilitySearchResult, 'rooms'> | null): boolean {
  return !!availability && !availability.rooms.find((r) => r.roomId === roomId)?.available;
}

/** The category cannot host the group: another date does not help (S3-QA-D06). */
export function isOccupancyExceeded(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): boolean {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.unavailableReason === 'occupancy-exceeded';
}

/** Free room that the filters leave out (a selected one keeps its price and says so). */
export function isOutsideFilters(roomId: string, availability: Pick<AvailabilitySearchResult, 'rooms'> | null): boolean {
  const room = availability?.rooms.find((r) => r.roomId === roomId);
  return !!room?.available && !room.matchesFilters;
}

/** Nightly "a partir de" price of a room = its category's offer (C3 prices are per category). */
export function nightlyPriceOfRoom(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): Money | null {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.fromNightly ?? null;
}

export function totalPriceOfRoom(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): Money | null {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.fromTotal ?? null;
}
