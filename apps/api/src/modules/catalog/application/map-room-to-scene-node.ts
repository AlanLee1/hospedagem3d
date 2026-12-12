import { NotFoundError } from '../../../shared/application/errors.js';
import { DomainValidationError, type TenantId } from '../../../shared/kernel/index.js';
import { resortFromDraft, type CatalogDraft } from '../domain/catalog-draft.js';
import { Room } from '../domain/room.js';
import { currentDraft, loadWorkingCopy } from './admin-catalog.js';
import type { ResortAdminRepository } from './ports/resort-admin-repository.js';

export interface SceneMappingInput {
  readonly nodeName: string;
  readonly plan2dShapeId: string;
}

/** `MapRoomToSceneNode`: links a room of the draft to its 3D node and 2D shape (C5 naming rule). */
export class MapRoomToSceneNode {
  constructor(private readonly repo: ResortAdminRepository) {}

  async execute(tenantId: TenantId, roomId: string, mapping: SceneMappingInput): Promise<void> {
    const copy = await loadWorkingCopy(this.repo, tenantId);
    const draft = currentDraft(copy);
    const index = draft.rooms.findIndex((r) => r.id === roomId);
    const room = draft.rooms[index];
    if (!room) throw new NotFoundError('Room', roomId);
    try {
      Room.create({ ...room, scene: { nodeName: mapping.nodeName, plan2dShapeId: mapping.plan2dShapeId } });
    } catch (error) {
      // Pointers are relative to the request body: /scene/nodeName → /nodeName.
      if (error instanceof DomainValidationError) throw new DomainValidationError(error.issues.map((i) => ({ ...i, pointer: i.pointer?.replace(/^\/scene/, '') })));
      throw error;
    }
    const next: CatalogDraft = { ...draft, rooms: draft.rooms.map((r, i) => (i === index ? { ...r, scene: { ...mapping } } : r)) };
    resortFromDraft(copy.live, next); // unique node and shape across the resort
    await this.repo.saveDraft(tenantId, copy.live.id, next);
  }
}
