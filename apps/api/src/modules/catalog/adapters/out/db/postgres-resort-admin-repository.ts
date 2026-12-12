import type pg from 'pg';
import type { Database } from '../../../../../shared/db/postgres.js';
import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { PublicationRecord, ResortAdminRepository, WorkingCopy } from '../../../application/ports/resort-admin-repository.js';
import type { CatalogDraft } from '../../../domain/catalog-draft.js';
import type { Resort, ResortSettings } from '../../../domain/resort.js';
import { SELECT_RESORT_BY_TENANT, toResort, type ResortRow } from './postgres-resort-repository.js';

interface DraftRow {
  catalog: CatalogDraft;
  version: number;
}

async function insertCatalog(c: pg.PoolClient, resort: Resort): Promise<void> {
  const owner = [resort.tenantId, resort.id] as const;
  let floorPosition = 0;
  for (const [position, b] of resort.buildings.entries()) {
    await c.query('INSERT INTO buildings (tenant_id, resort_id, id, position, label, node_name) VALUES ($1, $2, $3, $4, $5, $6)', [...owner, b.id, position, b.label, b.nodeName ?? null]);
    for (const f of b.floors) {
      await c.query('INSERT INTO floors (tenant_id, resort_id, building_id, id, position, level, plan2d_url) VALUES ($1, $2, $3, $4, $5, $6, $7)', [...owner, b.id, f.id, floorPosition++, f.level, f.plan2dUrl]);
    }
  }
  for (const [position, p] of resort.pois.entries()) {
    await c.query('INSERT INTO pois (tenant_id, resort_id, id, position, type, label, node_name, viewpoint) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [
      ...owner, p.id, position, p.type, JSON.stringify(p.label.toJSON()), p.nodeName, JSON.stringify(p.viewpoint.toJSON()),
    ]);
  }
  for (const [position, k] of resort.categories.entries()) {
    await c.query(
      `INSERT INTO categories (tenant_id, resort_id, id, position, code, name, description, area_m2, view, max_adults, max_children, max_guests, board_types, accessible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [...owner, k.id, position, k.code, JSON.stringify(k.name.toJSON()), JSON.stringify(k.description.toJSON()), k.areaM2, k.view, k.maxAdults, k.maxChildren, k.maxGuests, k.boardTypes, k.accessible],
    );
  }
  for (const [position, r] of resort.rooms.entries()) {
    await c.query(
      `INSERT INTO rooms (tenant_id, resort_id, id, position, number, category_id, floor_id, view, accessible, pet_friendly, node_name, plan2d_shape_id, walking_minutes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        ...owner, r.id, position, r.number, r.categoryId, r.floorId, r.view, r.accessible, r.petFriendly, r.scene?.nodeName ?? null, r.scene?.plan2dShapeId ?? null,
        JSON.stringify(Object.fromEntries([...r.walkingMinutes].map(([poi, d]) => [poi, d.minutes]))),
      ],
    );
  }
}

export class PostgresResortAdminRepository implements ResortAdminRepository {
  constructor(private readonly db: Database) {}

  async load(tenantId: TenantId): Promise<WorkingCopy | null> {
    return this.db.withTenant(tenantId, async (c) => {
      const { rows } = await c.query<ResortRow>(SELECT_RESORT_BY_TENANT, [tenantId]);
      if (!rows[0]) return null;
      const live = toResort(tenantId, rows[0]);
      const draft = await c.query<DraftRow>('SELECT catalog, version FROM resort_drafts WHERE tenant_id = $1 AND resort_id = $2', [tenantId, live.id]);
      const pub = await c.query<{ etag: string; published_at: Date }>(
        'SELECT etag, published_at FROM scene_publications WHERE tenant_id = $1 AND resort_id = $2 ORDER BY id DESC LIMIT 1',
        [tenantId, live.id],
      );
      const publication: PublicationRecord | null = pub.rows[0] ? { etag: pub.rows[0].etag, publishedAt: pub.rows[0].published_at } : null;
      return { live, draft: draft.rows[0]?.catalog ?? null, draftVersion: draft.rows[0]?.version ?? null, publication };
    });
  }

  async updateSettings(tenantId: TenantId, resortId: string, s: ResortSettings): Promise<void> {
    await this.db.withTenant(tenantId, (c) =>
      c.query('UPDATE resorts SET name = $3, location = $4, timezone = $5, default_language = $6, languages = $7 WHERE tenant_id = $1 AND id = $2', [
        tenantId, resortId, s.name, JSON.stringify(s.location), s.timezone, s.defaultLanguage, s.languages,
      ]),
    );
  }

  async saveDraft(tenantId: TenantId, resortId: string, draft: CatalogDraft): Promise<void> {
    await this.db.withTenant(tenantId, (c) =>
      c.query(
        `INSERT INTO resort_drafts (tenant_id, resort_id, catalog, version, updated_at) VALUES ($1, $2, $3, 1, now())
         ON CONFLICT (resort_id) DO UPDATE SET catalog = $3, version = resort_drafts.version + 1, updated_at = now()`,
        [tenantId, resortId, JSON.stringify(draft)],
      ),
    );
  }

  async publish(tenantId: TenantId, resort: Resort, record: PublicationRecord & { publishedBy: string }, expectedDraftVersion: number | null): Promise<boolean> {
    return this.db.withTenant(tenantId, async (c) => {
      const { rows } = await c.query<{ version: number }>('SELECT version FROM resort_drafts WHERE tenant_id = $1 AND resort_id = $2 FOR UPDATE', [tenantId, resort.id]);
      if ((rows[0]?.version ?? null) !== expectedDraftVersion) return false;
      // Children first (rooms reference categories and floors).
      for (const table of ['rooms', 'categories', 'floors', 'buildings', 'pois']) await c.query(`DELETE FROM ${table} WHERE tenant_id = $1 AND resort_id = $2`, [tenantId, resort.id]);
      await insertCatalog(c, resort);
      await c.query('UPDATE resorts SET scene = $3 WHERE tenant_id = $1 AND id = $2', [tenantId, resort.id, JSON.stringify(resort.scene.props)]);
      await c.query('DELETE FROM resort_drafts WHERE tenant_id = $1 AND resort_id = $2', [tenantId, resort.id]);
      await c.query('INSERT INTO scene_publications (tenant_id, resort_id, etag, published_at, published_by) VALUES ($1, $2, $3, $4, $5)', [
        tenantId, resort.id, record.etag, record.publishedAt, record.publishedBy,
      ]);
      return true;
    });
  }
}
