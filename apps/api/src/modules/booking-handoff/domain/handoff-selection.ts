import { DateRange, IssueCollector, Occupancy, isUuid, parseBoardType, type BoardType } from '../../../shared/kernel/index.js';

export interface HandoffInput {
  readonly selection: { readonly categoryId: string; readonly boardType: string; readonly roomId?: string };
  readonly search: { readonly checkIn: string; readonly checkOut: string; readonly occupancy: { readonly adults: number; readonly childrenAges?: readonly number[] } };
}

/** What the resort offers, as far as a selection needs to be checked (read model of the catalog). */
export interface SelectableInventory {
  readonly categories: ReadonlyArray<{ readonly id: string; readonly boardTypes: readonly BoardType[] }>;
  readonly rooms: ReadonlyArray<{ readonly roomId: string; readonly categoryId: string }>;
}

/**
 * The guest's choice plus the stay it was priced for. Never carries a price: the engine
 * prices the stay again at checkout. Ids are checked against this resort's own inventory,
 * so another tenant's category or room is simply unknown.
 */
export class HandoffSelection {
  private constructor(
    readonly categoryId: string,
    readonly boardType: BoardType,
    readonly roomId: string | undefined,
    readonly stay: DateRange,
    readonly occupancy: Occupancy,
  ) {}

  static create(input: HandoffInput, inventory: SelectableInventory): HandoffSelection {
    const issues = new IssueCollector();
    const { selection, search } = input;
    const stay = issues.attempt(() => DateRange.create(search.checkIn, search.checkOut), '/search');
    const occupancy = issues.attempt(() => Occupancy.create(search.occupancy.adults, search.occupancy.childrenAges ?? []), '/search/occupancy');
    const boardType = issues.attempt(() => parseBoardType(selection.boardType, '/selection/boardType'));
    if (!isUuid(selection.categoryId)) issues.add('CATEGORY_ID_INVALID', 'categoryId deve ser UUID.', '/selection/categoryId');
    if (selection.roomId !== undefined && !isUuid(selection.roomId)) issues.add('ROOM_ID_INVALID', 'roomId deve ser UUID.', '/selection/roomId');
    issues.throwIfAny();

    const category = inventory.categories.find((c) => c.id === selection.categoryId);
    if (!category) issues.add('CATEGORY_UNKNOWN', 'Categoria desconhecida neste resort.', '/selection/categoryId');
    else if (!category.boardTypes.includes(boardType!)) issues.add('BOARD_TYPE_NOT_OFFERED', 'A categoria não oferece este regime.', '/selection/boardType');
    if (selection.roomId !== undefined) {
      const room = inventory.rooms.find((r) => r.roomId === selection.roomId);
      if (!room) issues.add('ROOM_UNKNOWN', 'Quarto desconhecido neste resort.', '/selection/roomId');
      else if (room.categoryId !== selection.categoryId) issues.add('ROOM_NOT_IN_CATEGORY', 'O quarto não pertence à categoria escolhida.', '/selection/roomId');
    }
    issues.throwIfAny();
    return new HandoffSelection(selection.categoryId, boardType!, selection.roomId, stay!, occupancy!);
  }
}
