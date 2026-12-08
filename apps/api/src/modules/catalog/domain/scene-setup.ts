import { IssueCollector } from '../../../shared/kernel/index.js';
import { Viewpoint, type Vec3 } from './viewpoint.js';

export type ModelFormat = 'glTF-binary' | 'glTF';
export type ModelCompression = 'meshopt' | 'draco' | 'ktx2';

export interface SceneSetupProps {
  readonly model: { readonly url: string; readonly format: ModelFormat; readonly compression: readonly ModelCompression[]; readonly bytes?: number };
  readonly lods: readonly { readonly level: number; readonly url: string }[];
  readonly camera: {
    readonly home: { readonly position: Vec3; readonly target: Vec3 };
    readonly limits: { readonly minDistance: number; readonly maxDistance: number; readonly minPolar: number; readonly maxPolar: number };
  };
}

/** 3D model, levels of detail and guided-camera limits of a resort. */
export class SceneSetup {
  private constructor(
    readonly props: SceneSetupProps,
    readonly home: Viewpoint,
  ) {}

  static create(p: SceneSetupProps): SceneSetup {
    const issues = new IssueCollector();
    if (p.model.url.trim() === '') issues.add('SCENE_MODEL_REQUIRED', 'URL do modelo 3D é obrigatória.', '/model/url');
    const { minDistance, maxDistance, minPolar, maxPolar } = p.camera.limits;
    if (!(minDistance > 0 && minDistance < maxDistance)) issues.add('CAMERA_DISTANCE_INVALID', 'Distâncias: 0 < minDistance < maxDistance.', '/camera/limits');
    if (!(minPolar >= 0 && minPolar < maxPolar && maxPolar <= Math.PI)) issues.add('CAMERA_POLAR_INVALID', 'Ângulos: 0 ≤ minPolar < maxPolar ≤ π.', '/camera/limits');
    const levels = p.lods.map((l) => l.level);
    if (new Set(levels).size !== levels.length) issues.add('LOD_LEVEL_DUPLICATE', 'Níveis de LOD repetidos.', '/lods');
    const home = issues.attempt(() => Viewpoint.create(p.camera.home.position, p.camera.home.target), '/camera/home');
    issues.throwIfAny();
    return new SceneSetup(structuredClone(p), home!);
  }
}
