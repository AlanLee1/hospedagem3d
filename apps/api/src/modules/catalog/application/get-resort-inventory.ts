import type { ResortInventoryDto } from './dto.js';
import { findResortBySlug } from './find-resort.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory } from './ports/tenant-directory.js';

/** Public application service: rooms and attributes other modules may read (through the composition root). */
export class GetResortInventory {
  constructor(
    private readonly tenants: TenantDirectory,
    private readonly resorts: ResortRepository,
  ) {}

  async execute(slug: string): Promise<ResortInventoryDto> {
    const { resort } = await findResortBySlug(this.tenants, this.resorts, slug);
    return {
      tenantId: resort.tenantId,
      resortId: resort.id,
      slug: resort.slug,
      currency: resort.currency,
      timezone: resort.timezone,
      poiIds: resort.pois.map((p) => p.id),
      categories: resort.categories.map((c) => ({ id: c.id, boardTypes: [...c.boardTypes] })),
      rooms: resort.rooms.map((r) => ({
        roomId: r.id,
        number: r.number,
        categoryId: r.categoryId,
        floorLevel: resort.floorLevel(r.floorId)!,
        view: r.view,
        accessible: r.accessible,
        petFriendly: r.petFriendly,
        walkingMinutes: Object.fromEntries([...r.walkingMinutes].map(([poi, d]) => [poi, d.minutes])),
      })),
    };
  }
}
