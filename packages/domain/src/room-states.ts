import type { AvailabilitySearchResult } from '@resort3d/api-client';

/** The five room states of the SceneController port (C6). Same names in 3D, 2D plan and list. */
export const ROOM_STATES = ['available', 'dimmed', 'selected', 'compared', 'unavailable'] as const;
export type RoomState = (typeof ROOM_STATES)[number];
export type RoomStateMap = Record<string, RoomState>;

export interface RoomStateInput {
  /** Every room of the resort (manifest order). */
  readonly roomIds: readonly string[];
  /** Search result; null/undefined = no dates yet (state E0: every room shown as available, no price). */
  readonly availability?: Pick<AvailabilitySearchResult, 'rooms'> | null;
  readonly selectedRoomId?: string | null;
  /** Up to 3 rooms in comparison (S3). Order = badge number. */
  readonly comparedRoomIds?: readonly string[];
}

export const MAX_COMPARED = 3;

/**
 * Single rule that feeds the 3D scene, the 2D plan and the list (DRY):
 * - no search yet → available (no price);
 * - free and matches filters → available; free but outside filters → dimmed;
 * - not free or unknown to the engine → unavailable;
 * - compared (max 3) and selected override the base state (selected wins).
 */
export function computeRoomStates(input: RoomStateInput): RoomStateMap {
  const byId = new Map((input.availability?.rooms ?? []).map((r) => [r.roomId, r]));
  const compared = new Set((input.comparedRoomIds ?? []).slice(0, MAX_COMPARED));
  const states: RoomStateMap = {};
  for (const id of input.roomIds) {
    let state: RoomState;
    if (!input.availability) state = 'available';
    else {
      const room = byId.get(id);
      if (!room || !room.available) state = 'unavailable';
      else state = room.matchesFilters ? 'available' : 'dimmed';
    }
    if (compared.has(id)) state = 'compared';
    if (input.selectedRoomId === id) state = 'selected';
    states[id] = state;
  }
  return states;
}

/** 1-based badge position of a compared room, or null. */
export function comparedPosition(roomId: string, comparedRoomIds: readonly string[] = []): number | null {
  const i = comparedRoomIds.slice(0, MAX_COMPARED).indexOf(roomId);
  return i === -1 ? null : i + 1;
}

export function countByState(states: RoomStateMap): Record<RoomState, number> {
  const counts = Object.fromEntries(ROOM_STATES.map((s) => [s, 0])) as Record<RoomState, number>;
  for (const s of Object.values(states)) counts[s] += 1;
  return counts;
}
