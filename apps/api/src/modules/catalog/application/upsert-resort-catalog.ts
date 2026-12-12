import type { IdGenerator } from '../../../shared/application/errors.js';
import type { TenantId } from '../../../shared/kernel/index.js';
import { resortFromDraft, type CatalogDraft } from '../domain/catalog-draft.js';
import type { PointOfInterestProps } from '../domain/point-of-interest.js';
import type { RoomCategoryProps } from '../domain/room-category.js';
import { currentDraft, loadWorkingCopy, toCatalogView, type CatalogView } from './admin-catalog.js';
import type { ResortAdminRepository } from './ports/resort-admin-repository.js';

export interface CatalogInput {
  readonly buildings: CatalogDraft['buildings'];
  readonly categories: readonly RoomCategoryProps[];
  readonly rooms: ReadonlyArray<{
    readonly id?: string;
    readonly number: string;
    readonly categoryId: string;
    readonly floorId: string;
    readonly view: string;
    readonly accessible?: boolean;
    readonly petFriendly?: boolean;
    readonly walkingMinutes?: Readonly<Record<string, number>>;
  }>;
  readonly pois: readonly PointOfInterestProps[];
}

/**
 * `UpsertResortCatalog`: replaces blocks, floors, categories, rooms and POIs of the draft. Idempotent:
 * a room keeps its id (and its 3D/2D mapping) when its number is unchanged. Every domain invariant is
 * checked before anything is saved; the guest API sees nothing until the manifest is published.
 */
export class UpsertResortCatalog {
  constructor(
    private readonly repo: ResortAdminRepository,
    private readonly ids: IdGenerator,
  ) {}

  async execute(tenantId: TenantId, input: CatalogInput): Promise<CatalogView> {
    const copy = await loadWorkingCopy(this.repo, tenantId);
    const previous = currentDraft(copy);
    const byNumber = new Map(previous.rooms.map((r) => [r.number, r]));
    const draft: CatalogDraft = {
      buildings: input.buildings,
      categories: input.categories,
      pois: input.pois,
      modelAssetId: previous.modelAssetId,
      rooms: input.rooms.map((r) => {
        const before = byNumber.get(r.number);
        return {
          id: r.id ?? before?.id ?? this.ids.next(),
          number: r.number,
          categoryId: r.categoryId,
          floorId: r.floorId,
          view: r.view,
          accessible: r.accessible ?? false,
          petFriendly: r.petFriendly ?? false,
          walkingMinutes: r.walkingMinutes ?? before?.walkingMinutes ?? {},
          // Same id and number: the mapping stays. A renumbered room starts unmapped.
          scene: before && before.number === r.number && (r.id === undefined || r.id === before.id) ? before.scene : null,
        };
      }),
    };
    resortFromDraft(copy.live, draft); // throws DomainValidationError with every broken invariant
    await this.repo.saveDraft(tenantId, copy.live.id, draft);
    return toCatalogView({ ...copy, draft }, draft);
  }
}
