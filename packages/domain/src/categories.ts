import type { AvailabilitySearchResult, Money, RoomCategory, SceneManifest } from '@resort3d/api-client';
import type { RoomStateMap } from './room-states';
import { floorById, roomsInOrder } from './spatial';

export interface CategoryListEntry {
  readonly category: RoomCategory;
  readonly fromNightly: Money | null;
  readonly fromTotal: Money | null;
  /** Rooms in state `available` (free and matching filters). */
  readonly freeRooms: number;
  readonly soldOut: boolean;
  /** First free room, for "Ver na planta". */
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
  availability: Pick<AvailabilitySearchResult, 'categories'> | null,
): CategoryListEntry[] {
  const ordered = roomsInOrder(manifest);
  const entries = categories.map((category) => {
    const offer = availability?.categories.find((c) => c.categoryId === category.id) ?? null;
    const free = ordered.filter((r) => r.categoryId === category.id && states[r.roomId] === 'available');
    const rooms = ordered.filter((r) => r.categoryId === category.id);
    const sample = free[0] ?? rooms[0];
    let nearestPoi: CategoryListEntry['nearestPoi'] = null;
    for (const poi of manifest.pois) {
      if (poi.type === 'elevator') continue;
      const minutes = Math.min(...(free.length ? free : rooms).map((r) => r.walkingMinutes[poi.id] ?? Infinity));
      if (Number.isFinite(minutes) && (!nearestPoi || minutes < nearestPoi.minutes)) nearestPoi = { id: poi.id, minutes };
    }
    const soldOut = availability ? !offer?.available || free.length === 0 : false;
    return {
      category,
      fromNightly: offer?.fromNightly ?? null,
      fromTotal: offer?.fromTotal ?? null,
      freeRooms: free.length,
      soldOut,
      firstFreeRoomId: free[0]?.roomId ?? null,
      floorLevel: sample ? (floorById(manifest, sample.floorId)?.level ?? null) : null,
      nearestPoi,
    } satisfies CategoryListEntry;
  });
  return entries.sort((a, b) => {
    if (a.soldOut !== b.soldOut) return a.soldOut ? 1 : -1;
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

/** Nightly "a partir de" price of a room = its category's offer (C3 prices are per category). */
export function nightlyPriceOfRoom(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): Money | null {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.fromNightly ?? null;
}

export function totalPriceOfRoom(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): Money | null {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.fromTotal ?? null;
}
