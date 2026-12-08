import { DomainValidationError } from '../../../shared/kernel/index.js';

export type Vec3 = readonly [number, number, number];

function assertVec3(value: readonly number[], pointer: string): Vec3 {
  if (value.length !== 3 || !value.every((n) => Number.isFinite(n))) {
    throw DomainValidationError.single('VEC3_INVALID', 'Vetor deve ter 3 números finitos.', pointer);
  }
  return [value[0]!, value[1]!, value[2]!];
}

/** Camera position and look-at target in scene metres (Y up). */
export class Viewpoint {
  private constructor(
    readonly position: Vec3,
    readonly target: Vec3,
  ) {}

  static create(position: readonly number[], target: readonly number[]): Viewpoint {
    return new Viewpoint(assertVec3(position, '/position'), assertVec3(target, '/target'));
  }

  toJSON(): { position: number[]; target: number[] } {
    return { position: [...this.position], target: [...this.target] };
  }
}
