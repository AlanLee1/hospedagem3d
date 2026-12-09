import { IssueCollector, assertSlug } from '../../../shared/kernel/index.js';

export interface FloorProps {
  readonly id: string;
  /** Ordinal of the floor: 0 = ground floor (C5). */
  readonly level: number;
  readonly plan2dUrl: string;
}

export interface BuildingProps {
  readonly id: string;
  readonly label: string;
  readonly nodeName?: string;
  readonly floors: readonly FloorProps[];
}

export class Floor {
  constructor(
    readonly id: string,
    readonly level: number,
    readonly plan2dUrl: string,
  ) {}
}

/** A block of the resort with its floors. Floor ids and levels are unique inside the building. */
export class Building {
  private constructor(
    readonly id: string,
    readonly label: string,
    readonly nodeName: string | undefined,
    readonly floors: readonly Floor[],
  ) {}

  static create(p: BuildingProps): Building {
    const issues = new IssueCollector();
    issues.attempt(() => assertSlug(p.id, 'BUILDING_ID_INVALID'), '/id');
    if (p.label.trim() === '') issues.add('BUILDING_LABEL_REQUIRED', 'Nome do bloco é obrigatório.', '/label');
    if (p.nodeName !== undefined && !/^BUILDING_[A-Za-z0-9_]+$/.test(p.nodeName)) issues.add('BUILDING_NODE_INVALID', 'Nó do bloco deve seguir BUILDING_<Id>.', '/nodeName');
    if (p.floors.length === 0) issues.add('BUILDING_FLOOR_REQUIRED', 'Bloco precisa de ao menos um andar.', '/floors');
    const levels = new Set<number>();
    p.floors.forEach((f, i) => {
      issues.attempt(() => assertSlug(f.id, 'FLOOR_ID_INVALID'), `/floors/${i}/id`);
      if (!Number.isInteger(f.level) || f.level < 0) issues.add('FLOOR_LEVEL_INVALID', 'Nível do andar deve ser inteiro ≥ 0.', `/floors/${i}/level`);
      if (levels.has(f.level)) issues.add('FLOOR_LEVEL_DUPLICATE', `Nível ${f.level} repetido no bloco.`, `/floors/${i}/level`);
      levels.add(f.level);
      if (f.plan2dUrl.trim() === '') issues.add('FLOOR_PLAN_REQUIRED', 'Andar precisa da URL da planta 2D.', `/floors/${i}/plan2dUrl`);
    });
    issues.throwIfAny();
    return new Building(p.id, p.label, p.nodeName, p.floors.map((f) => new Floor(f.id, f.level, f.plan2dUrl)));
  }
}
