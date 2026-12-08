import type { LanguageTag, StaySearch } from '@resort3d/api-client';

/** URL is the source of truth for search, selection and view (contexto §3.7). */
export const VIEW_MODES = ['plan', '3d', 'list'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];
export const LANGUAGES: readonly LanguageTag[] = ['pt-BR', 'es', 'en'];

export interface Stay {
  readonly checkIn: string;
  readonly checkOut: string;
  readonly adults: number;
  readonly childrenAges: readonly number[];
}

export interface SearchState {
  readonly stay: Stay | null;
  /** Room number (A-214): readable and stable in shared links. */
  readonly room: string | null;
  readonly view: ViewMode | null;
  readonly lang: LanguageTag | null;
  readonly building: string | null;
  readonly floor: string | null;
  readonly place: string | null;
  readonly category: string | null;
  /** True when the URL carried stay params that were rejected (SearchSummary shows search.invalidParams). */
  readonly invalidParams: boolean;
}

export const EMPTY_SEARCH: SearchState = {
  stay: null, room: null, view: null, lang: null, building: null, floor: null, place: null, category: null, invalidParams: false,
};

export const LIMITS = { maxNights: 30, minAdults: 1, maxAdults: 10, maxChildren: 6, maxChildAge: 17 } as const;
const DEFAULT_ADULTS = 2;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROOM_NUMBER = /^[A-Z0-9]+-[0-9]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseIsoDate(value: string): number | null {
  if (!ISO_DATE.test(value)) return null;
  const t = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== value) return null;
  return t;
}

/** Nights between two ISO dates (stays have no time of day). */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const a = parseIsoDate(checkIn);
  const b = parseIsoDate(checkOut);
  if (a === null || b === null) return 0;
  return Math.round((b - a) / 86_400_000);
}

function parseIntStrict(value: string): number | null {
  return /^\d+$/.test(value) ? Number(value) : null;
}

/** Validates stay params with the same limits as C3. `today` (ISO, resort date) rejects past check-ins. */
export function parseStay(params: URLSearchParams, today?: string): { stay: Stay | null; invalid: boolean } {
  const checkIn = params.get('checkIn');
  const checkOut = params.get('checkOut');
  const adultsRaw = params.get('adults');
  const childrenRaw = params.get('childrenAges');
  const any = checkIn !== null || checkOut !== null || adultsRaw !== null || childrenRaw !== null;
  if (!any) return { stay: null, invalid: false };
  if (!checkIn || !checkOut) return { stay: null, invalid: true };
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > LIMITS.maxNights) return { stay: null, invalid: true };
  if (today && checkIn < today) return { stay: null, invalid: true };
  const adults = adultsRaw === null ? DEFAULT_ADULTS : parseIntStrict(adultsRaw);
  if (adults === null || adults < LIMITS.minAdults || adults > LIMITS.maxAdults) return { stay: null, invalid: true };
  const childrenAges: number[] = [];
  if (childrenRaw) {
    for (const part of childrenRaw.split(',')) {
      const age = parseIntStrict(part.trim());
      if (age === null || age > LIMITS.maxChildAge) return { stay: null, invalid: true };
      childrenAges.push(age);
    }
    if (childrenAges.length > LIMITS.maxChildren) return { stay: null, invalid: true };
  }
  return { stay: { checkIn, checkOut, adults, childrenAges }, invalid: false };
}

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

function match(value: string | null, re: RegExp): string | null {
  return value !== null && re.test(value) ? value : null;
}

export function parseSearchParams(params: URLSearchParams, today?: string): SearchState {
  const { stay, invalid } = parseStay(params, today);
  return {
    stay,
    invalidParams: invalid,
    room: match(params.get('room'), ROOM_NUMBER),
    view: pick(params.get('view'), VIEW_MODES),
    lang: pick(params.get('lang'), LANGUAGES),
    building: match(params.get('building'), SLUG_ID),
    floor: match(params.get('floor'), SLUG_ID),
    place: match(params.get('place'), SLUG_ID),
    category: match(params.get('category'), UUID),
  };
}

/** Canonical, stable param order so shared links are identical for the same state. */
export function toSearchParams(state: SearchState): URLSearchParams {
  const p = new URLSearchParams();
  if (state.stay) {
    p.set('checkIn', state.stay.checkIn);
    p.set('checkOut', state.stay.checkOut);
    p.set('adults', String(state.stay.adults));
    if (state.stay.childrenAges.length) p.set('childrenAges', state.stay.childrenAges.join(','));
  }
  if (state.category) p.set('category', state.category);
  if (state.room) p.set('room', state.room);
  if (state.building) p.set('building', state.building);
  if (state.floor) p.set('floor', state.floor);
  if (state.place) p.set('place', state.place);
  if (state.view) p.set('view', state.view);
  if (state.lang) p.set('lang', state.lang);
  return p;
}

/** Body of POST availability-search (C3), or null when there are no dates (E0). */
export function toStaySearch(state: SearchState): StaySearch | null {
  if (!state.stay) return null;
  return {
    checkIn: state.stay.checkIn,
    checkOut: state.stay.checkOut,
    occupancy: { adults: state.stay.adults, childrenAges: [...state.stay.childrenAges] },
    ...(state.category ? { filters: { categoryIds: [state.category] } } : {}),
  };
}

export function updateSearch(state: SearchState, patch: Partial<SearchState>): SearchState {
  return { ...state, ...patch };
}
