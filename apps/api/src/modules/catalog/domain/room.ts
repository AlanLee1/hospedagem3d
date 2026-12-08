import {
  IssueCollector,
  WalkingDistance,
  assertSlug,
  assertUuid,
  parseViewType,
  type ViewType,
} from '../../../shared/kernel/index.js';

const ROOM_NUMBER = /^[A-Z0-9]+-[0-9]+$/;

export interface SceneBinding {
  /** Node of the 3D model: ROOM_<number with '-' as '_'>. */
  readonly nodeName: string;
  /** Shape id in the floor's SVG plan: room-<number>. */
  readonly plan2dShapeId: string;
}

export interface RoomProps {
  readonly id: string;
  readonly number: string;
  readonly categoryId: string;
  readonly floorId: string;
  readonly view: string;
  readonly accessible: boolean;
  readonly petFriendly: boolean;
  readonly scene: SceneBinding | null;
  readonly walkingMinutes: Readonly<Record<string, number>>;
}

export const expectedNodeName = (number: string) => `ROOM_${number.replace('-', '_')}`;
export const expectedShapeId = (number: string) => `room-${number}`;

/** Physical room. It may exist unmapped (scene = null) while drafting; publication requires the binding. */
export class Room {
  private constructor(
    readonly id: string,
    readonly number: string,
    readonly categoryId: string,
    readonly floorId: string,
    readonly view: ViewType,
    readonly accessible: boolean,
    readonly petFriendly: boolean,
    readonly scene: SceneBinding | null,
    readonly walkingMinutes: ReadonlyMap<string, WalkingDistance>,
  ) {}

  static create(p: RoomProps): Room {
    const issues = new IssueCollector();
    issues.attempt(() => assertUuid(p.id, 'ROOM_ID_INVALID'), '/id');
    if (!ROOM_NUMBER.test(p.number)) issues.add('ROOM_NUMBER_INVALID', `Número de quarto inválido: "${p.number}" (ex.: A-214).`, '/number');
    issues.attempt(() => assertUuid(p.categoryId, 'ROOM_CATEGORY_INVALID'), '/categoryId');
    issues.attempt(() => assertSlug(p.floorId, 'ROOM_FLOOR_INVALID'), '/floorId');
    const view = issues.attempt(() => parseViewType(p.view), '/view');
    if (p.scene) {
      if (p.scene.nodeName !== expectedNodeName(p.number)) {
        issues.add('ROOM_NODE_MISMATCH', `Nó 3D deve ser ${expectedNodeName(p.number)}.`, '/scene/nodeName');
      }
      if (p.scene.plan2dShapeId !== expectedShapeId(p.number)) {
        issues.add('ROOM_SHAPE_MISMATCH', `Forma 2D deve ser ${expectedShapeId(p.number)}.`, '/scene/plan2dShapeId');
      }
    }
    const walking = new Map<string, WalkingDistance>();
    for (const [poiId, minutes] of Object.entries(p.walkingMinutes)) {
      const distance = issues.attempt(() => WalkingDistance.ofMinutes(minutes), `/walkingMinutes/${poiId}`);
      if (distance) walking.set(poiId, distance);
    }
    issues.throwIfAny();
    return new Room(p.id, p.number, p.categoryId, p.floorId, view!, p.accessible, p.petFriendly, p.scene ? { ...p.scene } : null, walking);
  }

  get isMappedToScene(): boolean {
    return this.scene !== null;
  }
}
