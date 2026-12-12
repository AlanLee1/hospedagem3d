import type { Database } from '../../../../../shared/db/postgres.js';
import type { Language, TenantId } from '../../../../../shared/kernel/index.js';
import type { ResortRepository } from '../../../application/ports/resort-repository.js';
import { Building } from '../../../domain/building.js';
import { PointOfInterest, type PointOfInterestProps } from '../../../domain/point-of-interest.js';
import { Resort, type ResortProps } from '../../../domain/resort.js';
import { RoomCategory, type RoomCategoryProps } from '../../../domain/room-category.js';
import { Room } from '../../../domain/room.js';
import { SceneSetup, type SceneSetupProps } from '../../../domain/scene-setup.js';

/** One round trip for the whole aggregate; `position` keeps the published order. */
const SELECT_RESORT_BASE = `
SELECT r.id, r.slug, r.name, r.location, r.timezone, r.default_language, r.languages, r.currency, r.scene,
  (SELECT coalesce(json_agg(b ORDER BY b.position), '[]') FROM buildings b WHERE b.resort_id = r.id) AS buildings,
  (SELECT coalesce(json_agg(f ORDER BY f.position), '[]') FROM floors f WHERE f.resort_id = r.id) AS floors,
  (SELECT coalesce(json_agg(p ORDER BY p.position), '[]') FROM pois p WHERE p.resort_id = r.id) AS pois,
  (SELECT coalesce(json_agg(c ORDER BY c.position), '[]') FROM categories c WHERE c.resort_id = r.id) AS categories,
  (SELECT coalesce(json_agg(m ORDER BY m.position), '[]') FROM rooms m WHERE m.resort_id = r.id) AS rooms
FROM resorts r
`;
const SELECT_RESORT = `${SELECT_RESORT_BASE}WHERE r.tenant_id = $1 AND r.slug = $2`;
/** The panel's resort: a tenant has one. */
export const SELECT_RESORT_BY_TENANT = `${SELECT_RESORT_BASE}WHERE r.tenant_id = $1 ORDER BY r.slug LIMIT 1`;

export interface ResortRow {
  id: string;
  slug: string;
  name: string;
  location: ResortProps['location'];
  timezone: string;
  default_language: Language;
  languages: Language[];
  currency: string;
  scene: SceneSetupProps;
  buildings: Array<{ id: string; label: string; node_name: string | null }>;
  floors: Array<{ id: string; building_id: string; level: number; plan2d_url: string }>;
  pois: Array<{ id: string; type: string; label: PointOfInterestProps['label']; node_name: string; viewpoint: PointOfInterestProps['viewpoint'] }>;
  categories: Array<{
    id: string; code: string; name: RoomCategoryProps['name']; description: RoomCategoryProps['description']; area_m2: number; view: string;
    max_adults: number; max_children: number; max_guests: number; board_types: string[]; accessible: boolean;
  }>;
  rooms: Array<{
    id: string; number: string; category_id: string; floor_id: string; view: string; accessible: boolean; pet_friendly: boolean;
    node_name: string | null; plan2d_shape_id: string | null; walking_minutes: Record<string, number>;
  }>;
}

export function toResort(tenantId: TenantId, row: ResortRow): Resort {
  return Resort.create({
    id: row.id,
    tenantId,
    slug: row.slug,
    name: row.name,
    location: row.location,
    timezone: row.timezone,
    defaultLanguage: row.default_language,
    languages: row.languages,
    currency: row.currency,
    scene: SceneSetup.create(row.scene),
    buildings: row.buildings.map((b) =>
      Building.create({
        id: b.id,
        label: b.label,
        ...(b.node_name === null ? {} : { nodeName: b.node_name }),
        floors: row.floors.filter((f) => f.building_id === b.id).map((f) => ({ id: f.id, level: f.level, plan2dUrl: f.plan2d_url })),
      }),
    ),
    pois: row.pois.map((p) => PointOfInterest.create({ id: p.id, type: p.type, label: p.label, nodeName: p.node_name, viewpoint: p.viewpoint })),
    categories: row.categories.map((c) =>
      RoomCategory.create({
        id: c.id, code: c.code, name: c.name, description: c.description, areaM2: c.area_m2, view: c.view,
        maxAdults: c.max_adults, maxChildren: c.max_children, maxGuests: c.max_guests, boardTypes: c.board_types, accessible: c.accessible,
      }),
    ),
    rooms: row.rooms.map((r) =>
      Room.create({
        id: r.id, number: r.number, categoryId: r.category_id, floorId: r.floor_id, view: r.view,
        accessible: r.accessible, petFriendly: r.pet_friendly, walkingMinutes: r.walking_minutes,
        scene: r.node_name !== null && r.plan2d_shape_id !== null ? { nodeName: r.node_name, plan2dShapeId: r.plan2d_shape_id } : null,
      }),
    ),
  });
}

export class PostgresResortRepository implements ResortRepository {
  constructor(private readonly db: Database) {}

  async findBySlug(tenant: TenantId, slug: string): Promise<Resort | null> {
    const { rows } = await this.db.withTenant(tenant, (c) => c.query<ResortRow>(SELECT_RESORT, [tenant, slug]));
    return rows[0] ? toResort(tenant, rows[0]) : null;
  }
}
