import { NotFoundError } from '../../../shared/application/errors.js';
import { findResortBySlug } from './find-resort.js';
import { renderFloorPlanSvg } from './floor-plan-svg.js';
import type { ContentHasher } from './ports/content-hasher.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory } from './ports/tenant-directory.js';

export interface FloorPlanResult {
  readonly svg: string;
  readonly etag: string;
}

/** The plan published at `plan2d.url` of the manifest: looked up by that exact path. */
export class GetFloorPlan {
  constructor(
    private readonly tenants: TenantDirectory,
    private readonly resorts: ResortRepository,
    private readonly hasher: ContentHasher,
  ) {}

  async execute(slug: string, path: string): Promise<FloorPlanResult> {
    const { resort } = await findResortBySlug(this.tenants, this.resorts, slug);
    const floor = resort.buildings.flatMap((b) => b.floors).find((f) => f.plan2dUrl === path);
    if (!floor) throw new NotFoundError('FloorPlan', path);
    const svg = renderFloorPlanSvg(resort, floor.id);
    return { svg, etag: `"${this.hasher.hash(svg)}"` };
  }
}
