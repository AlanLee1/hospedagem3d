import type pg from 'pg';
import { exactRoomPolicyFromSeed } from '../modules/booking-handoff/index.js';
import { resortFromSeed } from '../modules/catalog/index.js';
import { tenantFromSeed } from '../modules/tenancy/index.js';
import type { Seed, SeedResort } from '../seed/types.js';

async function insert(client: pg.ClientBase, table: string, row: Record<string, unknown>): Promise<void> {
  const columns = Object.keys(row);
  await client.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(row),
  );
}

async function insertResort(client: pg.ClientBase, r: SeedResort): Promise<void> {
  const owner = { tenant_id: r.tenantId, resort_id: r.id };
  await insert(client, 'resorts', {
    id: r.id, tenant_id: r.tenantId, slug: r.slug, name: r.name, location: JSON.stringify(r.location), timezone: r.timezone,
    default_language: r.defaultLanguage, languages: r.languages, currency: r.currency, scene: JSON.stringify(r.scene),
  });
  let floorPosition = 0;
  for (const [position, b] of r.buildings.entries()) {
    await insert(client, 'buildings', { ...owner, id: b.id, position, label: b.label, node_name: b.nodeName ?? null });
    for (const f of b.floors) {
      await insert(client, 'floors', { ...owner, building_id: b.id, id: f.id, position: floorPosition++, level: f.level, plan2d_url: f.plan2dUrl });
    }
  }
  for (const [position, p] of r.pois.entries()) {
    await insert(client, 'pois', {
      ...owner, id: p.id, position, type: p.type, label: JSON.stringify(p.label), node_name: p.nodeName, viewpoint: JSON.stringify(p.viewpoint),
    });
  }
  for (const [position, c] of r.categories.entries()) {
    await insert(client, 'categories', {
      ...owner, id: c.id, position, code: c.code, name: JSON.stringify(c.name), description: JSON.stringify(c.description),
      area_m2: c.areaM2, view: c.view, max_adults: c.maxAdults, max_children: c.maxChildren, max_guests: c.maxGuests,
      board_types: c.boardTypes, accessible: c.accessible,
    });
  }
  for (const [position, m] of r.rooms.entries()) {
    await insert(client, 'rooms', {
      ...owner, id: m.id, position, number: m.number, category_id: m.categoryId, floor_id: m.floorId, view: m.view,
      accessible: m.accessible, pet_friendly: m.petFriendly, node_name: m.nodeName, plan2d_shape_id: m.plan2dShapeId,
      walking_minutes: JSON.stringify(m.walkingMinutes),
    });
  }
  const { policy } = exactRoomPolicyFromSeed(r);
  await insert(client, 'exact_room_policies', {
    ...owner, active: policy.active, fee_amount: policy.fee?.amount ?? null, fee_currency: policy.fee?.currency ?? null,
  });
}

/**
 * Loads the fictional tenants of the seed. Idempotent: their catalog is replaced by the seed's
 * (other tenants and analytics events are never touched). Run inside the caller's transaction.
 */
export async function seedDatabase(client: pg.ClientBase, seed: Seed): Promise<void> {
  // Same invariants as the in-memory adapters: invalid seed data never reaches the database.
  seed.tenants.forEach(tenantFromSeed);
  seed.resorts.forEach(resortFromSeed);

  for (const t of seed.tenants) {
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [t.id]);
    await client.query(
      `INSERT INTO tenants (id, slug, name, status, hosts, theme) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET slug = $2, name = $3, status = $4, hosts = $5, theme = $6`,
      [t.id, t.slug, t.name, t.status, t.hosts, JSON.stringify(t.theme)],
    );
    await client.query('DELETE FROM resorts WHERE tenant_id = $1', [t.id]);
    for (const resort of seed.resorts.filter((r) => r.tenantId === t.id)) await insertResort(client, resort);
  }
}
