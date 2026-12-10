import type { BoardType, StayFilters, ViewType } from '@resort3d/api-client';

/** S2 filters as they live in the URL (components.md "Regras comuns"). Prices are whole reais here. */
export interface Filters {
  readonly categoryIds: readonly string[];
  readonly views: readonly ViewType[];
  /** POI ids; the room must be near all of them. */
  readonly near: readonly string[];
  readonly boardTypes: readonly BoardType[];
  /** C5 ordinals, 0 = ground floor. */
  readonly floors: readonly number[];
  readonly accessible: boolean;
  readonly petFriendly: boolean;
  readonly priceMin: number | null;
  readonly priceMax: number | null;
}

export const EMPTY_FILTERS: Filters = {
  categoryIds: [], views: [], near: [], boardTypes: [], floors: [], accessible: false, petFriendly: false, priceMin: null, priceMax: null,
};

export const VIEW_TYPES: readonly ViewType[] = ['lake', 'pool', 'garden', 'forest'];
export const BOARD_TYPES: readonly BoardType[] = ['room-only', 'breakfast', 'half-board', 'full-board', 'all-inclusive'];
export const FILTER_PARAMS = ['category', 'roomView', 'near', 'board', 'floors', 'accessible', 'pet', 'priceMin', 'priceMax'] as const;

const SLUG_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const list = (value: string | null): string[] => [...new Set((value ?? '').split(',').map((v) => v.trim()).filter(Boolean))].sort();
const whole = (value: string | null): number | null => (value !== null && /^\d{1,7}$/.test(value) ? Number(value) : null);

export const isPriceInverted = (min: number | null, max: number | null): boolean => min !== null && max !== null && min > max;

/** Unknown values are ignored (never an error): a shared link keeps working. */
export function parseFilters(params: URLSearchParams): Filters {
  let priceMin = whole(params.get('priceMin'));
  let priceMax = whole(params.get('priceMax'));
  if (isPriceInverted(priceMin, priceMax)) priceMin = priceMax = null;
  return {
    categoryIds: list(params.get('category')).filter((v) => UUID.test(v)),
    views: list(params.get('roomView')).filter((v): v is ViewType => (VIEW_TYPES as readonly string[]).includes(v)),
    near: list(params.get('near')).filter((v) => SLUG_ID.test(v)),
    boardTypes: list(params.get('board')).filter((v): v is BoardType => (BOARD_TYPES as readonly string[]).includes(v)),
    floors: list(params.get('floors')).filter((v) => /^\d{1,2}$/.test(v)).map(Number).sort((a, b) => a - b),
    accessible: params.get('accessible') === '1',
    petFriendly: params.get('pet') === '1',
    priceMin,
    priceMax,
  };
}

export function writeFilters(f: Filters, p: URLSearchParams): void {
  const set = (key: string, values: readonly (string | number)[]) => {
    if (values.length) p.set(key, values.join(','));
  };
  set('category', f.categoryIds);
  set('roomView', f.views);
  set('near', f.near);
  set('board', f.boardTypes);
  set('floors', f.floors);
  if (f.accessible) p.set('accessible', '1');
  if (f.petFriendly) p.set('pet', '1');
  if (f.priceMin !== null) p.set('priceMin', String(f.priceMin));
  if (f.priceMax !== null) p.set('priceMax', String(f.priceMax));
}

/** C3 StayFilters (price in cents), or null when nothing filters. */
export function toStayFilters(f: Filters): StayFilters | null {
  const out: StayFilters = {
    ...(f.categoryIds.length ? { categoryIds: [...f.categoryIds] } : {}),
    ...(f.views.length ? { views: [...f.views] } : {}),
    ...(f.near.length ? { near: [...f.near] } : {}),
    ...(f.boardTypes.length ? { boardTypes: [...f.boardTypes] } : {}),
    ...(f.floors.length ? { floors: [...f.floors] } : {}),
    ...(f.accessible ? { accessible: true } : {}),
    ...(f.petFriendly ? { petFriendly: true } : {}),
    ...(f.priceMin !== null || f.priceMax !== null
      ? { priceRange: { ...(f.priceMin !== null ? { min: f.priceMin * 100 } : {}), ...(f.priceMax !== null ? { max: f.priceMax * 100 } : {}) } }
      : {}),
  };
  return Object.keys(out).length ? out : null;
}

/** One chip per value; the price range is a single one. */
export type FilterItem =
  | { readonly group: 'category' | 'near'; readonly value: string }
  | { readonly group: 'view'; readonly value: ViewType }
  | { readonly group: 'board'; readonly value: BoardType }
  | { readonly group: 'floor'; readonly value: number }
  | { readonly group: 'accessible' | 'pet' | 'price' };

export function filterItems(f: Filters): FilterItem[] {
  return [
    ...(f.priceMin !== null || f.priceMax !== null ? [{ group: 'price' } as const] : []),
    ...f.near.map((value) => ({ group: 'near', value }) as const),
    ...(f.accessible ? [{ group: 'accessible' } as const] : []),
    ...(f.petFriendly ? [{ group: 'pet' } as const] : []),
    ...f.floors.map((value) => ({ group: 'floor', value }) as const),
    ...f.views.map((value) => ({ group: 'view', value }) as const),
    ...f.boardTypes.map((value) => ({ group: 'board', value }) as const),
    ...f.categoryIds.map((value) => ({ group: 'category', value }) as const),
  ];
}

export function removeFilter(f: Filters, item: FilterItem): Filters {
  const drop = <T>(values: readonly T[], value: T) => values.filter((v) => v !== value);
  switch (item.group) {
    case 'price':
      return { ...f, priceMin: null, priceMax: null };
    case 'accessible':
      return { ...f, accessible: false };
    case 'pet':
      return { ...f, petFriendly: false };
    case 'floor':
      return { ...f, floors: drop(f.floors, item.value) };
    case 'view':
      return { ...f, views: drop(f.views, item.value) };
    case 'board':
      return { ...f, boardTypes: drop(f.boardTypes, item.value) };
    case 'near':
      return { ...f, near: drop(f.near, item.value) };
    case 'category':
      return { ...f, categoryIds: drop(f.categoryIds, item.value) };
  }
}

export function toggleValue<T extends string | number>(values: readonly T[], value: T): T[] {
  return (values.includes(value) ? values.filter((v) => v !== value) : [...values, value]).sort();
}

/** Category and POI ids that this resort does not have are ignored. */
export function sanitizeFilters(f: Filters, known: { categoryIds: readonly string[]; poiIds: readonly string[] }): Filters {
  return { ...f, categoryIds: f.categoryIds.filter((id) => known.categoryIds.includes(id)), near: f.near.filter((id) => known.poiIds.includes(id)) };
}

/** C9 `filter_changed.filter` names of the groups that differ. */
export function changedFilters(a: Filters, b: Filters) {
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const groups = [
    ['category', same(a.categoryIds, b.categoryIds)],
    ['view', same(a.views, b.views)],
    ['near', same(a.near, b.near)],
    ['board', same(a.boardTypes, b.boardTypes)],
    ['floor', same(a.floors, b.floors)],
    ['accessible', a.accessible === b.accessible],
    ['pet', a.petFriendly === b.petFriendly],
    ['price', a.priceMin === b.priceMin && a.priceMax === b.priceMax],
  ] as const;
  return groups.filter(([, equal]) => !equal).map(([name]) => name);
}
