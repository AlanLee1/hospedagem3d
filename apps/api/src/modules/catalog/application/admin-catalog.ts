import { NotFoundError } from '../../../shared/application/errors.js';
import type { TenantId } from '../../../shared/kernel/index.js';
import { draftFromResort, type CatalogDraft, type DraftRoom } from '../domain/catalog-draft.js';
import type { Resort } from '../domain/resort.js';
import { SceneSetup } from '../domain/scene-setup.js';
import type { ResortAdminRepository, WorkingCopy } from './ports/resort-admin-repository.js';
import type { SceneModelInfo, SceneModelPort } from './ports/scene-model.js';

/** Loads the tenant's working copy or fails with 404 (the tenant has no resort). */
export async function loadWorkingCopy(repo: ResortAdminRepository, tenantId: TenantId): Promise<WorkingCopy> {
  const copy = await repo.load(tenantId);
  if (!copy) throw new NotFoundError('Resort', tenantId);
  return copy;
}

/** The draft being edited: the saved one, or a copy of what is live. */
export const currentDraft = (copy: WorkingCopy): CatalogDraft => copy.draft ?? draftFromResort(copy.live);

/** Scene setup of the next publication: the live one, or the chosen model with the live camera. */
export function sceneFor(live: Resort, model: SceneModelInfo | null): SceneSetup | undefined {
  if (!model) return undefined;
  const { camera } = live.scene.props;
  return SceneSetup.create({
    model: { url: model.url, format: model.format, compression: [...model.compression], bytes: model.bytes },
    lods: [],
    camera: structuredClone(camera),
  });
}

export async function modelOf(models: SceneModelPort, tenantId: TenantId, draft: CatalogDraft): Promise<SceneModelInfo | null> {
  return draft.modelAssetId ? models.find(tenantId, draft.modelAssetId) : null;
}

export interface RoomView extends Omit<DraftRoom, 'scene'> {
  readonly scene: DraftRoom['scene'];
}

export interface CatalogView extends Omit<CatalogDraft, 'rooms'> {
  readonly rooms: readonly RoomView[];
  readonly hasUnpublishedChanges: boolean;
}

export const toCatalogView = (copy: WorkingCopy, draft: CatalogDraft = currentDraft(copy)): CatalogView => ({ ...draft, hasUnpublishedChanges: copy.draft !== null });

/** `GetCatalog`: blocks, floors, categories, rooms (with their scene mapping) and POIs of the working copy. */
export class GetCatalog {
  constructor(private readonly repo: ResortAdminRepository) {}

  async execute(tenantId: TenantId): Promise<CatalogView> {
    return toCatalogView(await loadWorkingCopy(this.repo, tenantId));
  }
}

export type ManifestIssueCode =
  | 'ROOM_WITHOUT_NODE'
  | 'ROOM_WITHOUT_SHAPE'
  | 'ORPHAN_NODE'
  | 'ORPHAN_SHAPE'
  | 'DUPLICATE_NODE'
  | 'UNKNOWN_POI'
  | 'NODE_MISSING_IN_MODEL'
  | 'NO_MODEL'
  | 'MODEL_NODES_UNKNOWN'
  | 'SCHEMA';

export interface ManifestIssue {
  readonly code: ManifestIssueCode;
  readonly severity: 'blocking' | 'warning';
  readonly message: string;
  readonly roomNumber?: string;
  readonly roomId?: string;
  readonly nodeName?: string;
}

/** Compares the nodes the draft expects (mapped rooms and POIs) with the nodes found in the chosen model. */
export function checkNodes(draft: CatalogDraft, model: SceneModelInfo | null): ManifestIssue[] {
  if (!model) {
    return [{ code: 'MODEL_NODES_UNKNOWN', severity: 'warning', message: 'Os nós do modelo 3D publicado não são verificados; envie e escolha um modelo para conferir.' }];
  }
  const inModel = new Set(model.nodeNames);
  const expected = new Map<string, { roomNumber?: string; roomId?: string }>();
  for (const r of draft.rooms) if (r.scene) expected.set(r.scene.nodeName, { roomNumber: r.number, roomId: r.id });
  for (const p of draft.pois) expected.set(p.nodeName, {});
  const issues: ManifestIssue[] = [];
  for (const [nodeName, who] of expected) {
    if (!inModel.has(nodeName)) {
      issues.push({ code: 'NODE_MISSING_IN_MODEL', severity: 'blocking', nodeName, ...who, message: `O nó ${nodeName} não existe no modelo 3D enviado.` });
    }
  }
  for (const nodeName of model.nodeNames) {
    if (/^(ROOM|POI)_/.test(nodeName) && !expected.has(nodeName)) {
      issues.push({ code: 'ORPHAN_NODE', severity: 'warning', nodeName, message: `O nó ${nodeName} do modelo não corresponde a nenhum quarto ligado nem POI.` });
    }
  }
  return issues;
}
