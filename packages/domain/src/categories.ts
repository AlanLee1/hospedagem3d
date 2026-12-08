import type { AvailabilitySearchResult, Money, RoomCategory, SceneManifest } from '@resort3d/api-client';
import type { RoomStateMap } from './room-states';
import { roomsInOrder } from './spatial';

export interface CategoryListEntry {
  readonly category: RoomCategory;
  readonly fromNightly: Money | null;
  readonly fromTotal: Money | null;
  /** Rooms in state `available` (free and matching filters). */
  readonly freeRooms: number;
  readonly soldOut: boolean;
  /** First free room, for "Ver na planta". */
  readonly firstFreeRoomId: string | null;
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
    const soldOut = availability ? !offer?.available || free.length === 0 : false;
    return {
      category,
      fromNightly: offer?.fromNightly ?? null,
      fromTotal: offer?.fromTotal ?? null,
      freeRooms: free.length,
      soldOut,
      firstFreeRoomId: free[0]?.roomId ?? null,
    } satisfies CategoryListEntry;
  });
  return entries.sort((a, b) => {
    if (a.soldOut !== b.soldOut) return a.soldOut ? 1 : -1;
    const pa = a.fromNightly?.amount ?? Number.MAX_SAFE_INTEGER;
    const pb = b.fromNightly?.amount ?? Number.MAX_SAFE_INTEGER;
    return pa - pb || a.category.name.localeCompare(b.category.name);
  });
}

/** Nightly "a partir de" price of a room = its category's offer (C3 prices are per category). */
export function nightlyPriceOfRoom(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): Money | null {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.fromNightly ?? null;
}

export function totalPriceOfRoom(categoryId: string, availability: Pick<AvailabilitySearchResult, 'categories'> | null): Money | null {
  return availability?.categories.find((c) => c.categoryId === categoryId)?.fromTotal ?? null;
}
