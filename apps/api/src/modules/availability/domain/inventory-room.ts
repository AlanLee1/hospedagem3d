import type { BoardType, ViewType } from '../../../shared/kernel/index.js';

/** What availability needs to know about a room (read model owned by this module). */
export interface InventoryRoom {
  readonly roomId: string;
  readonly number: string;
  readonly categoryId: string;
  readonly floorLevel: number;
  readonly view: ViewType;
  readonly accessible: boolean;
  readonly petFriendly: boolean;
  readonly walkingMinutes: Readonly<Record<string, number>>;
}

export interface InventoryCategory {
  readonly id: string;
  readonly boardTypes: readonly BoardType[];
}
