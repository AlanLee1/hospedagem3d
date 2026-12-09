import type { BoardType, Language, LocalizedTextValue, ViewType } from '../shared/kernel/index.js';

/** Plain data shapes of the seed. The seed is the single source of the fictional resorts' data. */

export type Vec3 = [number, number, number];

export interface SeedTheme {
  tenantId: string;
  version: number;
  brand: { primary: string; accent: string };
  font: { display: string; body: string };
  logo: { url: string; alt: string };
  radius?: { scale: 0.5 | 1 | 1.5 };
}

export interface SeedPanelUser {
  /** Only reserved example.test addresses. No passwords: authentication is OIDC (S5). */
  email: string;
  role: 'owner' | 'manager' | 'operator' | 'internal';
}

export interface SeedTenant {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'suspended';
  hosts: string[];
  theme: SeedTheme;
  panelUsers: SeedPanelUser[];
}

export interface SeedCategory {
  id: string;
  code: string;
  name: LocalizedTextValue;
  description: LocalizedTextValue;
  areaM2: number;
  view: ViewType;
  maxAdults: number;
  maxChildren: number;
  maxGuests: number;
  boardTypes: BoardType[];
  accessible: boolean;
}

export interface SeedPoi {
  id: string;
  type: 'reception' | 'pool' | 'water-park' | 'thermal-baths' | 'kids-club' | 'restaurant' | 'spa' | 'elevator' | 'other';
  label: LocalizedTextValue;
  nodeName: string;
  viewpoint: { position: Vec3; target: Vec3 };
}

export interface SeedFloor {
  id: string;
  /** C5 ordinal: 0 = ground floor. */
  level: number;
  plan2dUrl: string;
}

export interface SeedBuilding {
  id: string;
  label: string;
  nodeName: string;
  floors: SeedFloor[];
}

export interface SeedRoom {
  id: string;
  number: string;
  categoryId: string;
  buildingId: string;
  floorId: string;
  floorLevel: number;
  view: ViewType;
  accessible: boolean;
  petFriendly: boolean;
  nodeName: string;
  plan2dShapeId: string;
  walkingMinutes: Record<string, number>;
}

/** Rate plan the fake booking engine uses (illustrative prices, in cents). */
export interface SeedRatePlan {
  /** 2 adults, breakfast, per night, before seasonal factors. */
  baseNightly: number;
  extraAdultNightly: number;
  /** Children aged 6–11, per night. 0–5 are free; 12–17 pay as an extra adult. */
  childNightly: number;
  /** Per paying person per night, added to breakfast. Children 6–17 pay half. */
  boardSupplement: Partial<Record<BoardType, number>>;
}

export interface SeedFakeEngine {
  capabilities: { exactRoomSupported: boolean; childAgesSupported: boolean; boardTypesSupported: boolean };
  /** Share (0–100) of room-nights already booked, spread deterministically. */
  occupancyPercent: number;
  checkoutBaseUrl: string;
  rates: Record<string, SeedRatePlan>;
}

export interface SeedResort {
  id: string;
  tenantId: string;
  slug: string;
  name: string;
  location: { city: string; state: string; country: string };
  timezone: string;
  defaultLanguage: Language;
  languages: Language[];
  currency: string;
  scene: {
    model: { url: string; format: 'glTF-binary'; compression: Array<'meshopt' | 'ktx2' | 'draco'> };
    lods: Array<{ level: number; url: string }>;
    camera: {
      home: { position: Vec3; target: Vec3 };
      limits: { minDistance: number; maxDistance: number; minPolar: number; maxPolar: number };
    };
  };
  buildings: SeedBuilding[];
  pois: SeedPoi[];
  categories: SeedCategory[];
  rooms: SeedRoom[];
  exactRoomPolicy: { active: boolean; feeAmount: number | null };
  fakeEngine: SeedFakeEngine;
}

export interface Seed {
  tenants: SeedTenant[];
  resorts: SeedResort[];
  /** SaaS staff, not tied to a tenant. */
  internalUsers: SeedPanelUser[];
}
