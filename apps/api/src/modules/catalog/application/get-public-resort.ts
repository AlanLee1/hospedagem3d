import type { Language } from '../../../shared/kernel/index.js';
import type { PublicResortDto } from './dto.js';
import { findResortBySlug } from './find-resort.js';
import type { GetSceneManifest } from './get-scene-manifest.js';
import type { BookingInfoPort } from './ports/booking-info.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory } from './ports/tenant-directory.js';
import { SCENE_MANIFEST_SCHEMA_VERSION } from './scene-manifest.mapper.js';

export class GetPublicResort {
  constructor(
    private readonly tenants: TenantDirectory,
    private readonly resorts: ResortRepository,
    private readonly bookingInfo: BookingInfoPort,
    private readonly manifests: GetSceneManifest,
  ) {}

  async execute(slug: string, requested: Language): Promise<{ resort: PublicResortDto; language: Language }> {
    const { tenant, resort } = await findResortBySlug(this.tenants, this.resorts, slug);
    const language = resort.languages.includes(requested) ? requested : resort.defaultLanguage;
    const [info, manifest] = await Promise.all([
      this.bookingInfo.forResort({ tenantId: resort.tenantId, resortId: resort.id, slug: resort.slug, currency: resort.currency }),
      this.manifests.execute(slug),
    ]);
    return {
      language,
      resort: {
        id: resort.id,
        slug: resort.slug,
        name: resort.name,
        location: { ...resort.location },
        timezone: resort.timezone,
        defaultLanguage: resort.defaultLanguage,
        languages: [...resort.languages],
        currency: resort.currency,
        theme: tenant.theme,
        sceneManifest: { url: `/v1/resorts/${resort.slug}/scene-manifest`, schemaVersion: SCENE_MANIFEST_SCHEMA_VERSION, etag: manifest.etag },
        categories: resort.categories.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name.in(language),
          description: c.description.in(language),
          areaM2: c.areaM2,
          view: c.view,
          maxAdults: c.maxAdults,
          maxChildren: c.maxChildren,
          maxGuests: c.maxGuests,
          boardTypes: [...c.boardTypes],
          accessible: c.accessible,
        })),
        pois: resort.pois.map((p) => ({ id: p.id, type: p.type, label: p.label.in(language) })),
        bookingEngine: { ...info.capabilities },
        exactRoomPolicy: { active: info.exactRoomPolicy.active, fee: info.exactRoomPolicy.fee ? { ...info.exactRoomPolicy.fee } : null },
      },
    };
  }
}
