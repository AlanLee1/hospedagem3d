import type { SceneManifest, SceneManifestFloor, SceneManifestRoom } from '@resort3d/api-client';
import type { RoomStateMap } from './room-states';

/** C5: floor level 1 = ground floor (térreo). */
export const GROUND_LEVEL = 1;
export const isGroundFloor = (level: number): boolean => level === GROUND_LEVEL;

export function floorById(manifest: SceneManifest, floorId: string): (SceneManifestFloor & { buildingId: string }) | null {
  for (const b of manifest.buildings) {
    const f = b.floors.find((x) => x.id === floorId);
    if (f) return { ...f, buildingId: b.id };
  }
  return null;
}

export function roomsOnFloor(manifest: SceneManifest, floorId: string): SceneManifestRoom[] {
  return manifest.rooms.filter((r) => r.floorId === floorId).sort(compareRoomNumbers);
}

export function roomByNumber(manifest: SceneManifest, number: string): SceneManifestRoom | null {
  return manifest.rooms.find((r) => r.number === number) ?? null;
}

export function roomById(manifest: SceneManifest, roomId: string): SceneManifestRoom | null {
  return manifest.rooms.find((r) => r.roomId === roomId) ?? null;
}

function compareRoomNumbers(a: SceneManifestRoom, b: SceneManifestRoom): number {
  return a.number.localeCompare(b.number, 'en', { numeric: true });
}

/** Rooms in navigation order: building (manifest order) → floor level → room number. */
export function roomsInOrder(manifest: SceneManifest): SceneManifestRoom[] {
  const floorRank = new Map<string, number>();
  manifest.buildings.forEach((b, bi) => b.floors.forEach((f) => floorRank.set(f.id, bi * 1000 + f.level)));
  return [...manifest.rooms].sort((a, b) => (floorRank.get(a.floorId) ?? 0) - (floorRank.get(b.floorId) ?? 0) || compareRoomNumbers(a, b));
}

/**
 * "Próximo quarto disponível" (SceneControls): next `available` room after `fromRoomId`
 * in navigation order (same building, floor, number), wrapping around. Null if none.
 */
export function nextAvailableRoom(manifest: SceneManifest, states: RoomStateMap, fromRoomId?: string | null): SceneManifestRoom | null {
  const ordered = roomsInOrder(manifest);
  const start = fromRoomId ? ordered.findIndex((r) => r.roomId === fromRoomId) : -1;
  for (let i = 1; i <= ordered.length; i++) {
    const room = ordered[(start + i + ordered.length) % ordered.length]!;
    if (states[room.roomId] === 'available') return room;
  }
  return null;
}

/** Floors of a building with whether any room there is `available` (FloorSelector indicator). */
export function floorSummaries(manifest: SceneManifest, buildingId: string, states: RoomStateMap) {
  const building = manifest.buildings.find((b) => b.id === buildingId);
  if (!building) return [];
  return [...building.floors]
    .sort((a, b) => a.level - b.level)
    .map((f) => ({ ...f, hasAvailable: manifest.rooms.some((r) => r.floorId === f.id && states[r.roomId] === 'available') }));
}

/** Building whose rooms are closest (walking minutes) to a POI; used by the plan when a POI chip is chosen. */
export function nearestBuilding(manifest: SceneManifest, poiId: string): { buildingId: string; minutes: number } | null {
  let best: { buildingId: string; minutes: number } | null = null;
  for (const room of manifest.rooms) {
    const minutes = room.walkingMinutes[poiId];
    if (minutes === undefined) continue;
    const buildingId = floorById(manifest, room.floorId)?.buildingId;
    if (buildingId && (!best || minutes < best.minutes)) best = { buildingId, minutes };
  }
  return best;
}

/** Display number of a C5 level: ground (1) → 0, first floor above ground (2) → 1, … */
export const floorDisplayNumber = (level: number): number => level - GROUND_LEVEL;
