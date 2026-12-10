import type { BoardType, Language, ViewType } from '../../../shared/kernel/index.js';
import type { BookingInfo } from './ports/booking-info.js';
import type { PublicTheme } from './ports/tenant-directory.js';

/** Shapes returned to adapters; they mirror C3 (PublicResort) and C5 (scene manifest). */

export interface RoomCategoryDto {
  id: string;
  code: string;
  name: string;
  description: string;
  areaM2: number;
  view: ViewType;
  maxAdults: number;
  maxChildren: number;
  maxGuests: number;
  boardTypes: BoardType[];
  accessible: boolean;
}

export interface PublicResortDto {
  id: string;
  slug: string;
  name: string;
  location: { city: string; state: string; country: string };
  timezone: string;
  defaultLanguage: Language;
  languages: Language[];
  currency: string;
  theme: PublicTheme;
  sceneManifest: { url: string; schemaVersion: string; etag: string };
  categories: RoomCategoryDto[];
  pois: Array<{ id: string; type: string; label: string }>;
  bookingEngine: BookingInfo['capabilities'];
  exactRoomPolicy: BookingInfo['exactRoomPolicy'];
}

type LocalizedJson = { 'pt-BR': string; es?: string; en?: string };
type Vec3Json = number[];

export interface SceneManifestDto {
  schemaVersion: string;
  resortId: string;
  resortSlug: string;
  assets: {
    model: { url: string; format: string; compression: string[]; bytes?: number };
    lods: Array<{ level: number; url: string }>;
  };
  camera: {
    home: { position: Vec3Json; target: Vec3Json };
    limits: { minDistance: number; maxDistance: number; minPolar: number; maxPolar: number };
  };
  pois: Array<{ id: string; type: string; label: LocalizedJson; nodeName: string; viewpoint: { position: Vec3Json; target: Vec3Json } }>;
  buildings: Array<{ id: string; label: string; nodeName?: string; floors: Array<{ id: string; level: number; plan2d: { url: string } }> }>;
  rooms: Array<{ roomId: string; number: string; categoryId: string; floorId: string; view?: ViewType; nodeName: string; plan2dShapeId: string; walkingMinutes: Record<string, number> }>;
}

/** C3 RoomDetail. */
export interface RoomDetailDto {
  roomId: string;
  number: string;
  categoryId: string;
  buildingId: string;
  floorLevel: number;
  view: ViewType;
  areaM2: number;
  accessible: boolean;
  petFriendly: boolean;
  photos: Array<{ url: string; alt: string }>;
  tourUrl: string | null;
  walkingMinutes: Record<string, number>;
  tour: { status: 'placeholder' | 'available'; assets: Array<{ ref: string; alt: string }> };
}

/** Read model consumed (through a bridge) by `availability`. */
export interface ResortInventoryDto {
  tenantId: string;
  resortId: string;
  slug: string;
  currency: string;
  timezone: string;
  poiIds: string[];
  categories: Array<{ id: string; boardTypes: BoardType[] }>;
  rooms: Array<{
    roomId: string;
    number: string;
    categoryId: string;
    floorLevel: number;
    view: ViewType;
    accessible: boolean;
    petFriendly: boolean;
    walkingMinutes: Record<string, number>;
  }>;
}
