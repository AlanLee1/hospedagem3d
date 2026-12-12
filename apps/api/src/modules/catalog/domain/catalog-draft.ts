import { IssueCollector, type LocalizedTextValue } from '../../../shared/kernel/index.js';
import { Building, type BuildingProps } from './building.js';
import { PointOfInterest, type PointOfInterestProps } from './point-of-interest.js';
import { Resort } from './resort.js';
import { RoomCategory, type RoomCategoryProps } from './room-category.js';
import { Room, type SceneBinding } from './room.js';
import type { SceneSetup } from './scene-setup.js';

/** Floor as the panel sends it: the 2D plan URL is derived from the floor id. */
export interface DraftFloor {
  readonly id: string;
  readonly level: number;
}

export interface DraftBuilding {
  readonly id: string;
  readonly label: string;
  readonly nodeName?: string;
  readonly floors: readonly DraftFloor[];
}

export interface DraftRoom {
  readonly id: string;
  readonly number: string;
  readonly categoryId: string;
  readonly floorId: string;
  readonly view: string;
  readonly accessible: boolean;
  readonly petFriendly: boolean;
  readonly walkingMinutes: Readonly<Record<string, number>>;
  readonly scene: SceneBinding | null;
}

/** Unpublished working copy of the catalog (plain data, stored as JSON). The guest API never reads it. */
export interface CatalogDraft {
  readonly buildings: readonly DraftBuilding[];
  readonly categories: readonly RoomCategoryProps[];
  readonly rooms: readonly DraftRoom[];
  readonly pois: readonly PointOfInterestProps[];
  /** Uploaded 3D model chosen for the next publication; null keeps the published one. */
  readonly modelAssetId: string | null;
}

export const plan2dUrlOf = (resortSlug: string, floorId: string) => `/assets/${resortSlug}/plans/${floorId}.svg`;

const text = (value: { toJSON(): LocalizedTextValue }) => value.toJSON();

export function draftFromResort(resort: Resort): CatalogDraft {
  return {
    buildings: resort.buildings.map((b) => ({ id: b.id, label: b.label, ...(b.nodeName ? { nodeName: b.nodeName } : {}), floors: b.floors.map((f) => ({ id: f.id, level: f.level })) })),
    categories: resort.categories.map((c) => ({
      id: c.id, code: c.code, name: text(c.name), description: text(c.description), areaM2: c.areaM2, view: c.view, maxAdults: c.maxAdults,
      maxChildren: c.maxChildren, maxGuests: c.maxGuests, boardTypes: [...c.boardTypes], accessible: c.accessible,
    })),
    rooms: resort.rooms.map((r) => ({
      id: r.id, number: r.number, categoryId: r.categoryId, floorId: r.floorId, view: r.view, accessible: r.accessible, petFriendly: r.petFriendly,
      walkingMinutes: Object.fromEntries([...r.walkingMinutes].map(([poi, d]) => [poi, d.minutes])), scene: r.scene ? { ...r.scene } : null,
    })),
    pois: resort.pois.map((p) => ({ id: p.id, type: p.type, label: text(p.label), nodeName: p.nodeName, viewpoint: { position: p.viewpoint.position, target: p.viewpoint.target } })),
    modelAssetId: null,
  };
}

/**
 * Builds the aggregate from a draft, applying every domain invariant. Issue pointers follow the
 * shape of the panel's catalog (`/rooms/3/floorId`). `scene` replaces the published 3D setup (new model).
 */
export function resortFromDraft(base: Resort, draft: CatalogDraft, scene?: SceneSetup): Resort {
  const issues = new IssueCollector();
  const buildings = draft.buildings.map((b, i) =>
    issues.attempt(() => Building.create({ ...b, floors: b.floors.map((f) => ({ ...f, plan2dUrl: plan2dUrlOf(base.slug, f.id) })) } satisfies BuildingProps), `/buildings/${i}`),
  );
  const categories = draft.categories.map((c, i) => issues.attempt(() => RoomCategory.create(c), `/categories/${i}`));
  const pois = draft.pois.map((p, i) => issues.attempt(() => PointOfInterest.create(p), `/pois/${i}`));
  const poiIds = new Set(draft.pois.map((p) => p.id));
  const rooms = draft.rooms.map((r, i) =>
    issues.attempt(() => Room.create({ ...r, walkingMinutes: Object.fromEntries(Object.entries(r.walkingMinutes).filter(([poi]) => poiIds.has(poi))) }), `/rooms/${i}`),
  );
  issues.throwIfAny();
  const props = base.toProps();
  return Resort.create({
    ...props,
    ...(scene ? { scene } : {}),
    buildings: buildings as Building[],
    categories: categories as RoomCategory[],
    pois: pois as PointOfInterest[],
    rooms: rooms as Room[],
  });
}
