/**
 * @resort3d/api-client · C3 (guest API).
 * Every API type comes from src/generated (openapi-ts over contracts/api/guest.openapi.yaml).
 * Aliases below only rename generated types; none is written by hand.
 */
export type {
  AvailabilitySearchResult,
  BoardType,
  CategoryAvailability,
  CheckoutLink,
  HandoffRequest,
  Selection,
  LanguageTag,
  Money,
  Occupancy,
  PointOfInterestSummary,
  Problem,
  PublicResort,
  RoomAvailability,
  RoomCategory,
  RoomDetail,
  RoomTour,
  StayFilters,
  StaySearch,
  TenantTheme,
  ViewType,
} from './generated/guest';
export type { SceneManifestSchema as SceneManifest } from './generated/guest';
/** C9: body of POST /v1/events and one event of it. */
export type { EventsSchema as AnalyticsBatch, Event as AnalyticsEventBase } from './generated/guest';

import type { SceneManifestSchema } from './generated/guest';

export type SceneManifestRoom = SceneManifestSchema['rooms'][number];
export type SceneManifestPoi = SceneManifestSchema['pois'][number];
export type SceneManifestBuilding = SceneManifestSchema['buildings'][number];
export type SceneManifestFloor = SceneManifestBuilding['floors'][number];

export { ApiProblemError, createGuestApi, isProblem, type GuestApi, type GuestApiOptions } from './client';
