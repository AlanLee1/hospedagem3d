import {
  IssueCollector,
  isUuid,
  parseBoardType,
  parseViewType,
  type BoardType,
  type Money,
  type ViewType,
} from '../../../shared/kernel/index.js';
import type { InventoryRoom } from './inventory-room.js';

/** A POI counts as "near" when the walk takes at most this many minutes. */
export const NEAR_THRESHOLD_MINUTES = 3;

export interface FiltersInput {
  readonly categoryIds?: readonly string[];
  readonly views?: readonly string[];
  readonly near?: readonly string[];
  readonly boardTypes?: readonly string[];
  readonly accessible?: boolean;
  readonly petFriendly?: boolean;
  readonly floors?: readonly number[];
  readonly priceRange?: { readonly min?: number; readonly max?: number };
}

/**
 * Guest filters. One instance decides, for every room, whether it matches — so the 3D view,
 * the 2D plan and the list always show the same set.
 */
export class AvailabilityFilters {
  private constructor(
    readonly categoryIds: ReadonlySet<string>,
    readonly views: ReadonlySet<ViewType>,
    readonly near: readonly string[],
    readonly boardTypes: ReadonlySet<BoardType>,
    readonly accessibleOnly: boolean,
    readonly petFriendlyOnly: boolean,
    readonly floors: ReadonlySet<number>,
    readonly priceMin: number | undefined,
    readonly priceMax: number | undefined,
  ) {}

  static none(): AvailabilityFilters {
    return AvailabilityFilters.create({}, new Set());
  }

  /** `knownPoiIds`: POIs of this resort; `near` must reference them. */
  static create(input: FiltersInput, knownPoiIds: ReadonlySet<string>): AvailabilityFilters {
    const issues = new IssueCollector();
    (input.categoryIds ?? []).forEach((id, i) => {
      if (!isUuid(id)) issues.add('CATEGORY_ID_INVALID', `Categoria inválida: "${id}".`, `/categoryIds/${i}`);
    });
    const views = (input.views ?? []).map((v, i) => issues.attempt(() => parseViewType(v), `/views/${i}`));
    const boards = (input.boardTypes ?? []).map((b, i) => issues.attempt(() => parseBoardType(b), `/boardTypes/${i}`));
    (input.near ?? []).forEach((poi, i) => {
      if (!knownPoiIds.has(poi)) issues.add('NEAR_POI_UNKNOWN', `Ponto de interesse desconhecido: "${poi}".`, `/near/${i}`);
    });
    (input.floors ?? []).forEach((f, i) => {
      if (!Number.isInteger(f) || f < 0) issues.add('FLOOR_INVALID', 'Andar deve ser inteiro ≥ 0.', `/floors/${i}`);
    });
    const { min, max } = input.priceRange ?? {};
    for (const [key, value] of [['min', min], ['max', max]] as const) {
      if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
        issues.add('PRICE_RANGE_INVALID', 'Faixa de preço em centavos inteiros ≥ 0.', `/priceRange/${key}`);
      }
    }
    if (min !== undefined && max !== undefined && min > max) issues.add('PRICE_RANGE_INVERTED', 'Preço mínimo maior que o máximo.', '/priceRange');
    issues.throwIfAny();
    return new AvailabilityFilters(
      new Set(input.categoryIds ?? []),
      new Set(views as ViewType[]),
      [...(input.near ?? [])],
      new Set(boards as BoardType[]),
      input.accessible === true,
      input.petFriendly === true,
      new Set(input.floors ?? []),
      min,
      max,
    );
  }

  /** Attribute filters (everything except price and board). */
  matchesRoom(room: InventoryRoom): boolean {
    if (this.categoryIds.size > 0 && !this.categoryIds.has(room.categoryId)) return false;
    if (this.views.size > 0 && !this.views.has(room.view)) return false;
    if (this.accessibleOnly && !room.accessible) return false;
    if (this.petFriendlyOnly && !room.petFriendly) return false;
    if (this.floors.size > 0 && !this.floors.has(room.floorLevel)) return false;
    return this.near.every((poi) => {
      const minutes = room.walkingMinutes[poi];
      return minutes !== undefined && minutes <= NEAR_THRESHOLD_MINUTES;
    });
  }

  hasPriceOrBoardFilter(): boolean {
    return this.boardTypes.size > 0 || this.priceMin !== undefined || this.priceMax !== undefined;
  }

  /** Board filter: keeps offers of the requested boards (all when no board filter). */
  acceptsBoard(board: BoardType): boolean {
    return this.boardTypes.size === 0 || this.boardTypes.has(board);
  }

  /** Price filter on the category's "from" nightly price. No price → no match when a range is set. */
  acceptsNightlyFrom(price: Money | null): boolean {
    if (this.priceMin === undefined && this.priceMax === undefined) return true;
    if (price === null) return false;
    return (this.priceMin === undefined || price.amount >= this.priceMin) && (this.priceMax === undefined || price.amount <= this.priceMax);
  }
}
