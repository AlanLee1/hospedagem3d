import {
  IssueCollector,
  LANGUAGES,
  assertSlug,
  assertUuid,
  type DomainIssue,
  type Language,
  type TenantId,
} from '../../../shared/kernel/index.js';
import type { Building } from './building.js';
import type { PointOfInterest } from './point-of-interest.js';
import type { Room } from './room.js';
import type { RoomCategory } from './room-category.js';
import type { SceneSetup } from './scene-setup.js';

export interface ResortProps {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly slug: string;
  readonly name: string;
  readonly location: { readonly city: string; readonly state: string; readonly country: string };
  readonly timezone: string;
  readonly defaultLanguage: Language;
  readonly languages: readonly Language[];
  readonly currency: string;
  readonly scene: SceneSetup;
  readonly buildings: readonly Building[];
  readonly pois: readonly PointOfInterest[];
  readonly categories: readonly RoomCategory[];
  readonly rooms: readonly Room[];
}

/** Fields of the resort that the panel edits directly (they do not affect the scene manifest). */
export interface ResortSettings {
  readonly name: string;
  readonly location: { readonly city: string; readonly state: string; readonly country: string };
  readonly timezone: string;
  readonly defaultLanguage: Language;
  readonly languages: readonly Language[];
}

function duplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>();
  const dup = new Set<T>();
  for (const v of values) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Aggregate root of the spatial model. Invariants checked on creation:
 * unique room numbers/ids/nodes/shapes, rooms point to existing floors and categories,
 * walking distances point to existing POIs, unique POI/building/floor/category ids.
 */
export class Resort {
  private constructor(private readonly p: ResortProps) {}

  static create(p: ResortProps): Resort {
    const issues = new IssueCollector();
    issues.attempt(() => assertUuid(p.id, 'RESORT_ID_INVALID'), '/id');
    issues.attempt(() => assertSlug(p.slug, 'RESORT_SLUG_INVALID'), '/slug');
    if (p.name.trim() === '') issues.add('RESORT_NAME_REQUIRED', 'Nome do resort é obrigatório.', '/name');
    if (!/^[A-Z]{2}$/.test(p.location.country)) issues.add('RESORT_COUNTRY_INVALID', 'País deve ser ISO 3166-1 alfa-2.', '/location/country');
    if (!isValidTimeZone(p.timezone)) issues.add('RESORT_TIMEZONE_INVALID', `Fuso horário inválido: "${p.timezone}".`, '/timezone');
    if (!/^[A-Z]{3}$/.test(p.currency)) issues.add('RESORT_CURRENCY_INVALID', 'Moeda deve ser ISO 4217.', '/currency');
    if (!p.languages.includes(p.defaultLanguage)) issues.add('RESORT_DEFAULT_LANGUAGE_INVALID', 'Idioma padrão precisa estar entre os idiomas do resort.', '/defaultLanguage');
    p.languages.forEach((l, i) => {
      if (!(LANGUAGES as readonly string[]).includes(l)) issues.add('RESORT_LANGUAGE_INVALID', `Idioma não suportado: ${l}.`, `/languages/${i}`);
    });

    const report = (code: string, label: string, values: readonly string[], pointer: string) =>
      duplicates(values).forEach((v) => issues.add(code, `${label} repetido: ${v}.`, pointer));
    report('BUILDING_ID_DUPLICATE', 'Bloco', p.buildings.map((b) => b.id), '/buildings');
    const floorIds = p.buildings.flatMap((b) => b.floors.map((f) => f.id));
    report('FLOOR_ID_DUPLICATE', 'Andar', floorIds, '/buildings');
    report('POI_ID_DUPLICATE', 'POI', p.pois.map((x) => x.id), '/pois');
    report('POI_NODE_DUPLICATE', 'Nó de POI', p.pois.map((x) => x.nodeName), '/pois');
    report('CATEGORY_ID_DUPLICATE', 'Categoria', p.categories.map((c) => c.id), '/categories');
    report('CATEGORY_CODE_DUPLICATE', 'Código de categoria', p.categories.map((c) => c.code), '/categories');
    report('ROOM_ID_DUPLICATE', 'Id de quarto', p.rooms.map((r) => r.id), '/rooms');
    report('ROOM_NUMBER_DUPLICATE', 'Número de quarto', p.rooms.map((r) => r.number), '/rooms');
    const bound = p.rooms.flatMap((r) => (r.scene ? [r.scene] : []));
    report('ROOM_NODE_DUPLICATE', 'Nó 3D de quarto', bound.map((s) => s.nodeName), '/rooms');
    report('ROOM_SHAPE_DUPLICATE', 'Forma 2D de quarto', bound.map((s) => s.plan2dShapeId), '/rooms');

    const floors = new Set(floorIds);
    const categories = new Set(p.categories.map((c) => c.id));
    const pois = new Set(p.pois.map((x) => x.id));
    p.rooms.forEach((room, i) => {
      if (!floors.has(room.floorId)) issues.add('ROOM_FLOOR_UNKNOWN', `Quarto ${room.number} aponta para andar inexistente "${room.floorId}".`, `/rooms/${i}/floorId`);
      if (!categories.has(room.categoryId)) issues.add('ROOM_CATEGORY_UNKNOWN', `Quarto ${room.number} aponta para categoria inexistente.`, `/rooms/${i}/categoryId`);
      for (const poiId of room.walkingMinutes.keys()) {
        if (!pois.has(poiId)) issues.add('ROOM_POI_UNKNOWN', `Quarto ${room.number} cita POI inexistente "${poiId}".`, `/rooms/${i}/walkingMinutes/${poiId}`);
      }
    });
    issues.throwIfAny();
    return new Resort({ ...p, languages: [...p.languages], buildings: [...p.buildings], pois: [...p.pois], categories: [...p.categories], rooms: [...p.rooms] });
  }

  /** Plain data of the aggregate (to rebuild it with changes; `create` validates again). */
  toProps(): ResortProps {
    return { ...this.p, languages: [...this.p.languages], buildings: [...this.p.buildings], pois: [...this.p.pois], categories: [...this.p.categories], rooms: [...this.p.rooms] };
  }

  /** Same resort with new general settings (name, place, time zone, languages); invariants are checked again. */
  withSettings(settings: ResortSettings): Resort {
    return Resort.create({ ...this.toProps(), ...settings });
  }

  get id(): string { return this.p.id; }
  get tenantId(): TenantId { return this.p.tenantId; }
  get slug(): string { return this.p.slug; }
  get name(): string { return this.p.name; }
  get location() { return this.p.location; }
  get timezone(): string { return this.p.timezone; }
  get defaultLanguage(): Language { return this.p.defaultLanguage; }
  get languages(): readonly Language[] { return this.p.languages; }
  get currency(): string { return this.p.currency; }
  get scene(): SceneSetup { return this.p.scene; }
  get buildings(): readonly Building[] { return this.p.buildings; }
  get pois(): readonly PointOfInterest[] { return this.p.pois; }
  get categories(): readonly RoomCategory[] { return this.p.categories; }
  get rooms(): readonly Room[] { return this.p.rooms; }

  buildingOfFloor(floorId: string): Building | undefined {
    return this.p.buildings.find((b) => b.floors.some((f) => f.id === floorId));
  }

  floorLevel(floorId: string): number | undefined {
    for (const b of this.p.buildings) {
      const floor = b.floors.find((f) => f.id === floorId);
      if (floor) return floor.level;
    }
    return undefined;
  }

  /** Issues that block publishing the scene manifest (e.g. a room without 3D node or 2D shape). */
  publicationIssues(): DomainIssue[] {
    return this.p.rooms
      .map((room, i) => ({ room, i }))
      .filter(({ room }) => !room.isMappedToScene)
      .map(({ room, i }) => ({ code: 'ROOM_NOT_MAPPED', message: `Quarto ${room.number} não tem nó 3D e forma 2D.`, pointer: `/rooms/${i}/scene` }));
  }

  get isPublishable(): boolean {
    return this.publicationIssues().length === 0;
  }
}
