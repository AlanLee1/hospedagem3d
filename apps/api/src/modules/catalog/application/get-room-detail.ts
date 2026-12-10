import { NotFoundError } from '../../../shared/application/errors.js';
import type { RoomDetailDto } from './dto.js';
import { findResortBySlug } from './find-resort.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory } from './ports/tenant-directory.js';

/** No resort has delivered interior material yet; clients must not load these references. */
const PLACEHOLDER = '[A_PREENCHER]';

/** A room is only reachable through its own resort, so another tenant's id is simply not found. */
export class GetRoomDetail {
  constructor(
    private readonly tenants: TenantDirectory,
    private readonly resorts: ResortRepository,
  ) {}

  async execute(slug: string, roomId: string): Promise<RoomDetailDto> {
    const { resort } = await findResortBySlug(this.tenants, this.resorts, slug);
    const room = resort.rooms.find((r) => r.id === roomId);
    if (!room) throw new NotFoundError('Room', roomId);
    return {
      roomId: room.id,
      number: room.number,
      categoryId: room.categoryId,
      buildingId: resort.buildingOfFloor(room.floorId)!.id,
      floorLevel: resort.floorLevel(room.floorId)!,
      view: room.view,
      areaM2: resort.categories.find((c) => c.id === room.categoryId)!.areaM2,
      accessible: room.accessible,
      petFriendly: room.petFriendly,
      photos: [],
      tourUrl: null,
      walkingMinutes: Object.fromEntries([...room.walkingMinutes].map(([poi, d]) => [poi, d.minutes])),
      tour: { status: 'placeholder', assets: [{ ref: PLACEHOLDER, alt: PLACEHOLDER }] },
    };
  }
}
