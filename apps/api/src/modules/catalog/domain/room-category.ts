import {
  IssueCollector,
  LocalizedText,
  assertSlug,
  assertUuid,
  parseBoardType,
  parseViewType,
  type BoardType,
  type LocalizedTextValue,
  type ViewType,
} from '../../../shared/kernel/index.js';

export interface RoomCategoryProps {
  readonly id: string;
  readonly code: string;
  readonly name: LocalizedTextValue;
  readonly description: LocalizedTextValue;
  readonly areaM2: number;
  readonly view: string;
  readonly maxAdults: number;
  readonly maxChildren: number;
  readonly maxGuests: number;
  readonly boardTypes: readonly string[];
  readonly accessible: boolean;
}

/** Sellable room type. Price and availability come per category from the booking engine. */
export class RoomCategory {
  private constructor(
    readonly id: string,
    readonly code: string,
    readonly name: LocalizedText,
    readonly description: LocalizedText,
    readonly areaM2: number,
    readonly view: ViewType,
    readonly maxAdults: number,
    readonly maxChildren: number,
    readonly maxGuests: number,
    readonly boardTypes: readonly BoardType[],
    readonly accessible: boolean,
  ) {}

  static create(p: RoomCategoryProps): RoomCategory {
    const issues = new IssueCollector();
    issues.attempt(() => assertUuid(p.id, 'CATEGORY_ID_INVALID'), '/id');
    issues.attempt(() => assertSlug(p.code, 'CATEGORY_CODE_INVALID'), '/code');
    const name = issues.attempt(() => LocalizedText.of(p.name), '/name');
    const description = issues.attempt(() => LocalizedText.of(p.description), '/description');
    const view = issues.attempt(() => parseViewType(p.view), '/view');
    if (!(p.areaM2 > 0)) issues.add('CATEGORY_AREA_INVALID', 'Área deve ser maior que zero.', '/areaM2');
    if (!Number.isInteger(p.maxAdults) || p.maxAdults < 1) issues.add('CATEGORY_MAX_ADULTS_INVALID', 'Categoria deve aceitar ao menos 1 adulto.', '/maxAdults');
    if (!Number.isInteger(p.maxChildren) || p.maxChildren < 0) issues.add('CATEGORY_MAX_CHILDREN_INVALID', 'Máximo de crianças deve ser inteiro ≥ 0.', '/maxChildren');
    if (!Number.isInteger(p.maxGuests) || p.maxGuests < p.maxAdults || p.maxGuests > p.maxAdults + p.maxChildren) {
      issues.add('CATEGORY_MAX_GUESTS_INVALID', 'Máximo de hóspedes deve ficar entre maxAdults e maxAdults + maxChildren.', '/maxGuests');
    }
    if (p.boardTypes.length === 0) issues.add('CATEGORY_BOARD_REQUIRED', 'Categoria precisa de ao menos um regime.', '/boardTypes');
    const boards = p.boardTypes.map((b, i) => issues.attempt(() => parseBoardType(b), `/boardTypes/${i}`));
    issues.throwIfAny();
    return new RoomCategory(p.id, p.code, name!, description!, p.areaM2, view!, p.maxAdults, p.maxChildren, p.maxGuests, boards as BoardType[], p.accessible);
  }
}
