import type { TenantId } from '../../../../shared/kernel/index.js';
import type { CatalogDraft } from '../../domain/catalog-draft.js';
import type { Resort, ResortSettings } from '../../domain/resort.js';

export interface PublicationRecord {
  readonly etag: string;
  readonly publishedAt: Date;
}

/** The tenant's resort as the panel sees it: what is live plus the unpublished draft, if any. */
export interface WorkingCopy {
  readonly live: Resort;
  readonly draft: CatalogDraft | null;
  /** Increments on every draft save; publication refuses a draft that changed since it was validated. */
  readonly draftVersion: number | null;
  readonly publication: PublicationRecord | null;
}

/** Every call is scoped by tenant (Postgres RLS): a resort of another tenant is never found. */
export interface ResortAdminRepository {
  load(tenantId: TenantId): Promise<WorkingCopy | null>;
  updateSettings(tenantId: TenantId, resortId: string, settings: ResortSettings): Promise<void>;
  saveDraft(tenantId: TenantId, resortId: string, draft: CatalogDraft): Promise<void>;
  /**
   * Replaces the live catalog and 3D setup by `resort`, drops the draft and records the publication,
   * atomically. Returns false (nothing changed) when the draft is no longer at `expectedDraftVersion`.
   */
  publish(tenantId: TenantId, resort: Resort, record: PublicationRecord & { readonly publishedBy: string }, expectedDraftVersion: number | null): Promise<boolean>;
}
