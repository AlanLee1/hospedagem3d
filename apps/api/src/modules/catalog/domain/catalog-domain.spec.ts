import { describe, expect, it } from 'vitest';
import { DomainValidationError, tenantId } from '../../../shared/kernel/index.js';
import { Building, type BuildingProps } from './building.js';
import { PointOfInterest, type PointOfInterestProps } from './point-of-interest.js';
import { Resort, type ResortProps } from './resort.js';
import { Room, expectedNodeName, expectedShapeId, type RoomProps } from './room.js';
import { RoomCategory, type RoomCategoryProps } from './room-category.js';
import { SceneSetup, type SceneSetupProps } from './scene-setup.js';
import { Viewpoint } from './viewpoint.js';

const CAT = '11111111-1111-4111-8111-111111111111';
const ROOM1 = '22222222-2222-4222-8222-222222222221';
const ROOM2 = '22222222-2222-4222-8222-222222222222';

const codes = (fn: () => unknown): string[] => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues.map((i) => i.code);
    throw e;
  }
  return [];
};

const categoryProps = (over: Partial<RoomCategoryProps> = {}): RoomCategoryProps => ({
  id: CAT, code: 'luxo-vista-lago', name: { 'pt-BR': 'Luxo' }, description: { 'pt-BR': 'Desc' }, areaM2: 38, view: 'lake',
  maxAdults: 3, maxChildren: 2, maxGuests: 4, boardTypes: ['breakfast'], accessible: false, ...over,
});
const roomProps = (over: Partial<RoomProps> = {}): RoomProps => ({
  id: ROOM1, number: 'A-214', categoryId: CAT, floorId: 'a-f2', view: 'lake', accessible: false, petFriendly: false,
  scene: { nodeName: 'ROOM_A_214', plan2dShapeId: 'room-A-214' }, walkingMinutes: { 'water-park': 2 }, ...over,
});
const buildingProps = (over: Partial<BuildingProps> = {}): BuildingProps => ({
  id: 'a', label: 'Bloco A', nodeName: 'BUILDING_A', floors: [{ id: 'a-f2', level: 2, plan2dUrl: '/plans/a-f2.svg' }], ...over,
});
const poiProps = (over: Partial<PointOfInterestProps> = {}): PointOfInterestProps => ({
  id: 'water-park', type: 'water-park', label: { 'pt-BR': 'Parque aquático' }, nodeName: 'POI_WaterPark',
  viewpoint: { position: [0, 10, 10], target: [0, 0, 0] }, ...over,
});
const sceneProps = (over: Partial<SceneSetupProps> = {}): SceneSetupProps => ({
  model: { url: '/m.glb', format: 'glTF-binary', compression: ['meshopt'] },
  lods: [{ level: 0, url: '/l0.glb' }],
  camera: { home: { position: [0, 120, 200], target: [0, 0, 0] }, limits: { minDistance: 20, maxDistance: 400, minPolar: 0.2, maxPolar: 1.3 } },
  ...over,
});
const resortProps = (over: Partial<ResortProps> = {}): ResortProps => ({
  id: '33333333-3333-4333-8333-333333333333', tenantId: tenantId('00000000-0000-4000-8000-000000000001'), slug: 'resort-demo',
  name: 'Resort Demo', location: { city: 'Foz do Iguaçu', state: 'PR', country: 'BR' }, timezone: 'America/Sao_Paulo',
  defaultLanguage: 'pt-BR', languages: ['pt-BR', 'es', 'en'], currency: 'BRL', scene: SceneSetup.create(sceneProps()),
  buildings: [Building.create(buildingProps())], pois: [PointOfInterest.create(poiProps())],
  categories: [RoomCategory.create(categoryProps())], rooms: [Room.create(roomProps())], ...over,
});

describe('RoomCategory', () => {
  it('creates a valid category with localized text', () => {
    const c = RoomCategory.create(categoryProps({ name: { 'pt-BR': 'Luxo', en: 'Deluxe' } }));
    expect(c.name.in('en')).toBe('Deluxe');
    expect(c.boardTypes).toEqual(['breakfast']);
  });
  it('enforces capacity and data rules', () => {
    expect(codes(() => RoomCategory.create(categoryProps({ maxGuests: 7 })))).toContain('CATEGORY_MAX_GUESTS_INVALID');
    expect(codes(() => RoomCategory.create(categoryProps({ maxAdults: 0, maxGuests: 0 })))).toContain('CATEGORY_MAX_ADULTS_INVALID');
    expect(codes(() => RoomCategory.create(categoryProps({ maxChildren: -1 })))).toContain('CATEGORY_MAX_CHILDREN_INVALID');
    expect(codes(() => RoomCategory.create(categoryProps({ boardTypes: [] })))).toContain('CATEGORY_BOARD_REQUIRED');
    expect(codes(() => RoomCategory.create(categoryProps({ boardTypes: ['buffet'] })))).toContain('BOARD_TYPE_INVALID');
    expect(codes(() => RoomCategory.create(categoryProps({ areaM2: 0, id: 'x', code: 'X', view: 'sea' })))).toEqual(
      expect.arrayContaining(['CATEGORY_AREA_INVALID', 'CATEGORY_ID_INVALID', 'CATEGORY_CODE_INVALID', 'VIEW_TYPE_INVALID']),
    );
  });
});

describe('Room', () => {
  it('derives node and shape names from the number', () => {
    expect(expectedNodeName('A-214')).toBe('ROOM_A_214');
    expect(expectedShapeId('A-214')).toBe('room-A-214');
    const room = Room.create(roomProps());
    expect(room.isMappedToScene).toBe(true);
    expect(room.walkingMinutes.get('water-park')!.minutes).toBe(2);
  });
  it('may be drafted without a scene binding', () => {
    expect(Room.create(roomProps({ scene: null })).isMappedToScene).toBe(false);
  });
  it('rejects nodes and shapes that break the naming convention', () => {
    expect(codes(() => Room.create(roomProps({ scene: { nodeName: 'Room214', plan2dShapeId: 'r214' } })))).toEqual(['ROOM_NODE_MISMATCH', 'ROOM_SHAPE_MISMATCH']);
  });
  it('rejects bad numbers, ids and distances', () => {
    expect(codes(() => Room.create(roomProps({ number: 'a214', scene: null, id: 'x', categoryId: 'y', floorId: 'A F', walkingMinutes: { spa: -2 } })))).toEqual(
      expect.arrayContaining(['ROOM_ID_INVALID', 'ROOM_NUMBER_INVALID', 'ROOM_CATEGORY_INVALID', 'ROOM_FLOOR_INVALID', 'WALKING_MINUTES_INVALID']),
    );
  });
});

describe('Building, POI, Viewpoint, SceneSetup', () => {
  it('validates floors', () => {
    expect(Building.create(buildingProps()).floors[0]!.level).toBe(2);
    expect(codes(() => Building.create(buildingProps({ floors: [] })))).toContain('BUILDING_FLOOR_REQUIRED');
    const dup = [{ id: 'a-f1', level: 1, plan2dUrl: '/1.svg' }, { id: 'a-f1b', level: 1, plan2dUrl: '' }];
    expect(codes(() => Building.create(buildingProps({ floors: dup })))).toEqual(['FLOOR_LEVEL_DUPLICATE', 'FLOOR_PLAN_REQUIRED']);
    expect(codes(() => Building.create(buildingProps({ id: 'A', label: ' ', nodeName: 'Bloco', floors: [{ id: 'F', level: -1, plan2dUrl: '/x' }] })))).toEqual(
      expect.arrayContaining(['BUILDING_ID_INVALID', 'BUILDING_LABEL_REQUIRED', 'BUILDING_NODE_INVALID', 'FLOOR_ID_INVALID', 'FLOOR_LEVEL_INVALID']),
    );
  });
  it('validates POIs', () => {
    expect(PointOfInterest.create(poiProps()).viewpoint.toJSON()).toEqual({ position: [0, 10, 10], target: [0, 0, 0] });
    expect(codes(() => PointOfInterest.create(poiProps({ id: 'Water Park', type: 'casino', nodeName: 'WaterPark', viewpoint: { position: [0, 0] as never, target: [0, 0, 0] } })))).toEqual(
      expect.arrayContaining(['POI_ID_INVALID', 'POI_TYPE_INVALID', 'POI_NODE_INVALID', 'VEC3_INVALID']),
    );
  });
  it('rejects non-finite vectors', () => {
    expect(codes(() => Viewpoint.create([0, Number.NaN, 0], [0, 0, 0]))).toEqual(['VEC3_INVALID']);
  });
  it('validates camera limits and LODs', () => {
    expect(SceneSetup.create(sceneProps()).home.toJSON().position).toEqual([0, 120, 200]);
    const limits = { minDistance: 50, maxDistance: 10, minPolar: 1.5, maxPolar: 1 };
    expect(codes(() => SceneSetup.create(sceneProps({ camera: { ...sceneProps().camera, limits } })))).toEqual(['CAMERA_DISTANCE_INVALID', 'CAMERA_POLAR_INVALID']);
    expect(codes(() => SceneSetup.create(sceneProps({ lods: [{ level: 0, url: 'a' }, { level: 0, url: 'b' }], model: { url: '', format: 'glTF', compression: [] } })))).toEqual(['SCENE_MODEL_REQUIRED', 'LOD_LEVEL_DUPLICATE']);
  });
});

describe('Resort aggregate invariants', () => {
  it('creates a consistent resort', () => {
    const r = Resort.create(resortProps());
    expect(r.rooms).toHaveLength(1);
    expect(r.floorLevel('a-f2')).toBe(2);
    expect(r.floorLevel('zz')).toBeUndefined();
    expect(r.isPublishable).toBe(true);
    expect([r.slug, r.name, r.currency, r.timezone, r.defaultLanguage]).toEqual(['resort-demo', 'Resort Demo', 'BRL', 'America/Sao_Paulo', 'pt-BR']);
    expect(r.location.city).toBe('Foz do Iguaçu');
    expect(r.languages).toHaveLength(3);
  });
  it('keeps room numbers unique per resort', () => {
    const twin = Room.create(roomProps({ id: ROOM2 }));
    expect(codes(() => Resort.create(resortProps({ rooms: [Room.create(roomProps()), twin] })))).toEqual(
      expect.arrayContaining(['ROOM_NUMBER_DUPLICATE', 'ROOM_NODE_DUPLICATE', 'ROOM_SHAPE_DUPLICATE']),
    );
  });
  it('requires rooms to reference existing floors, categories and POIs', () => {
    const orphan = Room.create(roomProps({ floorId: 'b-f9', categoryId: '44444444-4444-4444-8444-444444444444', walkingMinutes: { casino: 1 } }));
    expect(codes(() => Resort.create(resortProps({ rooms: [orphan] })))).toEqual(['ROOM_FLOOR_UNKNOWN', 'ROOM_CATEGORY_UNKNOWN', 'ROOM_POI_UNKNOWN']);
  });
  it('rejects duplicated ids of buildings, floors, POIs and categories', () => {
    const b = Building.create(buildingProps());
    const p = PointOfInterest.create(poiProps());
    const c = RoomCategory.create(categoryProps());
    const r1 = Room.create(roomProps());
    const r2 = Room.create(roomProps({ number: 'A-215', scene: null }));
    expect(codes(() => Resort.create(resortProps({ buildings: [b, b], pois: [p, p], categories: [c, c], rooms: [r1, r2, r1] })))).toEqual(
      expect.arrayContaining(['BUILDING_ID_DUPLICATE', 'FLOOR_ID_DUPLICATE', 'POI_ID_DUPLICATE', 'POI_NODE_DUPLICATE', 'CATEGORY_ID_DUPLICATE', 'CATEGORY_CODE_DUPLICATE', 'ROOM_ID_DUPLICATE']),
    );
  });
  it('validates resort-level fields', () => {
    expect(codes(() => Resort.create(resortProps({ id: 'x', slug: 'Resort', name: '', timezone: 'Mars/Base', currency: 'R$', defaultLanguage: 'en', languages: ['pt-BR', 'fr' as never], location: { city: 'X', state: 'Y', country: 'Brasil' } })))).toEqual(
      expect.arrayContaining(['RESORT_ID_INVALID', 'RESORT_SLUG_INVALID', 'RESORT_NAME_REQUIRED', 'RESORT_TIMEZONE_INVALID', 'RESORT_CURRENCY_INVALID', 'RESORT_DEFAULT_LANGUAGE_INVALID', 'RESORT_LANGUAGE_INVALID', 'RESORT_COUNTRY_INVALID']),
    );
  });
  it('blocks publication while a room has no 3D node / 2D shape', () => {
    const r = Resort.create(resortProps({ rooms: [Room.create(roomProps({ scene: null }))] }));
    expect(r.isPublishable).toBe(false);
    expect(r.publicationIssues()).toEqual([expect.objectContaining({ code: 'ROOM_NOT_MAPPED', pointer: '/rooms/0/scene' })]);
  });
});
