import type { SceneManifestDto } from './dto.js';
import { findResortBySlug } from './find-resort.js';
import type { ContentHasher } from './ports/content-hasher.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory } from './ports/tenant-directory.js';
import { toSceneManifest } from './scene-manifest.mapper.js';

export interface SceneManifestResult {
  readonly manifest: SceneManifestDto;
  /** Strong ETag (quoted) of the serialized manifest. */
  readonly etag: string;
}

export class GetSceneManifest {
  constructor(
    private readonly tenants: TenantDirectory,
    private readonly resorts: ResortRepository,
    private readonly hasher: ContentHasher,
  ) {}

  async execute(slug: string): Promise<SceneManifestResult> {
    const { resort } = await findResortBySlug(this.tenants, this.resorts, slug);
    const manifest = toSceneManifest(resort);
    return { manifest, etag: `"${this.hasher.hash(JSON.stringify(manifest))}"` };
  }
}
