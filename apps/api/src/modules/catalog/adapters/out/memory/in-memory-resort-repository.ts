import type { SeedResort } from '../../../../../seed/types.js';
import { tenantId, type TenantId } from '../../../../../shared/kernel/index.js';
import type { ResortRepository } from '../../../application/ports/resort-repository.js';
import { Building } from '../../../domain/building.js';
import { PointOfInterest } from '../../../domain/point-of-interest.js';
import { Resort } from '../../../domain/resort.js';
import { Room } from '../../../domain/room.js';
import { RoomCategory } from '../../../domain/room-category.js';
import { SceneSetup } from '../../../domain/scene-setup.js';

export function resortFromSeed(s: SeedResort): Resort {
  return Resort.create({
    id: s.id,
    tenantId: tenantId(s.tenantId),
    slug: s.slug,
    name: s.name,
    location: s.location,
    timezone: s.timezone,
    defaultLanguage: s.defaultLanguage,
    languages: s.languages,
    currency: s.currency,
    scene: SceneSetup.create(s.scene),
    buildings: s.buildings.map((b) => Building.create(b)),
    pois: s.pois.map((p) => PointOfInterest.create(p)),
    categories: s.categories.map((c) => RoomCategory.create(c)),
    rooms: s.rooms.map((r) =>
      Room.create({ ...r, scene: { nodeName: r.nodeName, plan2dShapeId: r.plan2dShapeId } }),
    ),
  });
}

/** In-memory stand-in for the Postgres repository; same tenant scoping contract. */
export class InMemoryResortRepository implements ResortRepository {
  private resorts: Resort[];

  constructor(resorts: readonly Resort[]) {
    this.resorts = [...resorts];
  }

  /** Replaces the resort with the same id (what a publication does in Postgres). */
  save(resort: Resort): void {
    this.resorts = this.resorts.map((r) => (r.id === resort.id ? resort : r));
  }

  findByTenant(tenant: TenantId): Resort | null {
    return this.resorts.find((r) => r.tenantId === tenant) ?? null;
  }

  async findBySlug(tenant: TenantId, slug: string): Promise<Resort | null> {
    return this.resorts.find((r) => r.tenantId === tenant && r.slug === slug) ?? null;
  }
}
