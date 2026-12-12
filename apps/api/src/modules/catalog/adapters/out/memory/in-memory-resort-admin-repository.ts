import type { TenantId } from '../../../../../shared/kernel/index.js';
import type { PublicationRecord, ResortAdminRepository, WorkingCopy } from '../../../application/ports/resort-admin-repository.js';
import type { CatalogDraft } from '../../../domain/catalog-draft.js';
import type { Resort, ResortSettings } from '../../../domain/resort.js';
import type { InMemoryResortRepository } from './in-memory-resort-repository.js';

interface State {
  draft: CatalogDraft | null;
  version: number | null;
  publication: PublicationRecord | null;
}

/** In-memory stand-in of the Postgres admin repository; shares the live resorts with the guest repository. */
export class InMemoryResortAdminRepository implements ResortAdminRepository {
  private readonly states = new Map<string, State>();

  constructor(private readonly live: InMemoryResortRepository) {}

  async load(tenantId: TenantId): Promise<WorkingCopy | null> {
    const live = this.live.findByTenant(tenantId);
    if (!live) return null;
    const state = this.states.get(tenantId);
    return { live, draft: state?.draft ?? null, draftVersion: state?.version ?? null, publication: state?.publication ?? null };
  }

  async updateSettings(tenantId: TenantId, resortId: string, settings: ResortSettings): Promise<void> {
    const live = this.live.findByTenant(tenantId);
    if (live?.id === resortId) this.live.save(live.withSettings(settings));
  }

  async saveDraft(tenantId: TenantId, _resortId: string, draft: CatalogDraft): Promise<void> {
    const state = this.states.get(tenantId) ?? { draft: null, version: null, publication: null };
    this.states.set(tenantId, { ...state, draft, version: (state.version ?? 0) + 1 });
  }

  async publish(tenantId: TenantId, resort: Resort, record: PublicationRecord, expectedDraftVersion: number | null): Promise<boolean> {
    const state = this.states.get(tenantId) ?? { draft: null, version: null, publication: null };
    if ((state.version ?? null) !== expectedDraftVersion) return false;
    this.live.save(resort);
    this.states.set(tenantId, { draft: null, version: null, publication: { etag: record.etag, publishedAt: record.publishedAt } });
    return true;
  }
}
