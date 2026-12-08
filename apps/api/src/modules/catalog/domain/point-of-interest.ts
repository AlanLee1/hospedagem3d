import { IssueCollector, LocalizedText, assertSlug, type LocalizedTextValue } from '../../../shared/kernel/index.js';
import { Viewpoint, type Vec3 } from './viewpoint.js';

export const POI_TYPES = ['reception', 'pool', 'water-park', 'thermal-baths', 'kids-club', 'restaurant', 'spa', 'elevator', 'other'] as const;
export type PoiType = (typeof POI_TYPES)[number];

export interface PointOfInterestProps {
  readonly id: string;
  readonly type: string;
  readonly label: LocalizedTextValue;
  readonly nodeName: string;
  readonly viewpoint: { readonly position: Vec3; readonly target: Vec3 };
}

export class PointOfInterest {
  private constructor(
    readonly id: string,
    readonly type: PoiType,
    readonly label: LocalizedText,
    readonly nodeName: string,
    readonly viewpoint: Viewpoint,
  ) {}

  static create(p: PointOfInterestProps): PointOfInterest {
    const issues = new IssueCollector();
    issues.attempt(() => assertSlug(p.id, 'POI_ID_INVALID'), '/id');
    if (!(POI_TYPES as readonly string[]).includes(p.type)) issues.add('POI_TYPE_INVALID', `Tipo de POI inválido: "${p.type}".`, '/type');
    const label = issues.attempt(() => LocalizedText.of(p.label), '/label');
    if (!/^POI_[A-Za-z0-9_]+$/.test(p.nodeName)) issues.add('POI_NODE_INVALID', 'Nó do POI deve seguir POI_<Id>.', '/nodeName');
    const viewpoint = issues.attempt(() => Viewpoint.create(p.viewpoint.position, p.viewpoint.target), '/viewpoint');
    issues.throwIfAny();
    return new PointOfInterest(p.id, p.type as PoiType, label!, p.nodeName, viewpoint!);
  }
}
