import type { SeedPoi, Vec3 } from './types.js';

/** Effective walking pace of a family along paths (not straight lines), in metres per minute. */
const WALKING_METRES_PER_MINUTE = 25;
/** Extra minutes per floor above the ground floor (stairs or lift wait). */
const MINUTES_PER_FLOOR = 0.5;

export interface PoiPlacement {
  poi: SeedPoi;
  /** Ground position of the POI (metres). `perBuilding` POIs sit at each building's centre. */
  ground: Vec3 | 'perBuilding';
}

/**
 * Deterministic walking minutes from a room to every POI, derived from a simple layout:
 * straight-line distance on the ground plane, plus a per-floor penalty, rounded, minimum 1.
 */
export function walkingMinutes(
  roomGround: Vec3,
  buildingCentre: Vec3,
  floorLevel: number,
  pois: readonly PoiPlacement[],
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const { poi, ground } of pois) {
    const target = ground === 'perBuilding' ? buildingCentre : ground;
    const metres = Math.hypot(roomGround[0] - target[0], roomGround[2] - target[2]);
    const floorPenalty = ground === 'perBuilding' ? 0 : (floorLevel - 1) * MINUTES_PER_FLOOR;
    result[poi.id] = Math.max(1, Math.round(metres / WALKING_METRES_PER_MINUTE + floorPenalty));
  }
  return result;
}
