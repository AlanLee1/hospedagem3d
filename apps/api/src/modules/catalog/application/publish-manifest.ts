import { ConflictError } from '../../../shared/application/errors.js';
import type { Clock } from '../../../shared/application/clock.js';
import { DomainValidationError, type TenantId } from '../../../shared/kernel/index.js';
import { resortFromDraft } from '../domain/catalog-draft.js';
import { checkNodes, currentDraft, loadWorkingCopy, modelOf, sceneFor, type ManifestIssue } from './admin-catalog.js';
import type { ContentHasher } from './ports/content-hasher.js';
import type { ResortAdminRepository } from './ports/resort-admin-repository.js';
import type { SceneModelPort } from './ports/scene-model.js';
import { toSceneManifest } from './scene-manifest.mapper.js';

export interface ManifestValidationReport {
  readonly valid: boolean;
  readonly issues: readonly ManifestIssue[];
  readonly summary: { readonly rooms: number; readonly mapped: number; readonly unmapped: number };
  readonly hasUnpublishedChanges: boolean;
}

async function analyse(repo: ResortAdminRepository, models: SceneModelPort, tenantId: TenantId) {
  const copy = await loadWorkingCopy(repo, tenantId);
  const draft = currentDraft(copy);
  const model = await modelOf(models, tenantId, draft);
  const issues: ManifestIssue[] = [];
  if (draft.modelAssetId && !model) issues.push({ code: 'NO_MODEL', severity: 'blocking', message: 'O modelo 3D escolhido não está mais disponível. Envie e escolha outro.' });
  const mapped = draft.rooms.filter((r) => r.scene !== null).length;
  draft.rooms.forEach((r) => {
    if (!r.scene) issues.push({ code: 'ROOM_WITHOUT_NODE', severity: 'blocking', roomNumber: r.number, roomId: r.id, message: `Quarto ${r.number} não está ligado a um nó 3D e a uma forma da planta 2D.` });
  });
  issues.push(...checkNodes(draft, model));
  return { copy, draft, model, issues, summary: { rooms: draft.rooms.length, mapped, unmapped: draft.rooms.length - mapped } };
}

/** `ValidateManifest`: pending mapping and node problems of the draft, without changing anything. */
export class ValidateManifest {
  constructor(
    private readonly repo: ResortAdminRepository,
    private readonly models: SceneModelPort,
  ) {}

  async execute(tenantId: TenantId): Promise<ManifestValidationReport> {
    const { copy, issues, summary } = await analyse(this.repo, this.models, tenantId);
    return { valid: !issues.some((i) => i.severity === 'blocking'), issues, summary, hasUnpublishedChanges: copy.draft !== null };
  }
}

export interface PublicationResult {
  readonly etag: string;
  readonly publishedAt: Date;
}

/**
 * `ValidateAndPublishManifest`: the draft becomes the live catalog (and the C5 manifest the guest app
 * reads) only when no blocking issue is left. The ETag is the one the guest API serves.
 */
export class PublishManifest {
  constructor(
    private readonly repo: ResortAdminRepository,
    private readonly models: SceneModelPort,
    private readonly hasher: ContentHasher,
    private readonly clock: Clock,
  ) {}

  async execute(tenantId: TenantId, publishedBy: string): Promise<PublicationResult> {
    const { copy, draft, model, issues } = await analyse(this.repo, this.models, tenantId);
    const blocking = issues.filter((i) => i.severity === 'blocking');
    if (blocking.length > 0) {
      throw new ConflictError(
        'manifest-not-publishable',
        `Há ${blocking.length} pendência(s) bloqueante(s); corrija e valide de novo.`,
        blocking.map((i) => ({ pointer: i.roomId ? `/rooms/${i.roomId}` : '', code: i.code, message: i.message })),
      );
    }
    let resort;
    try {
      resort = resortFromDraft(copy.live, draft, sceneFor(copy.live, model));
    } catch (error) {
      if (error instanceof DomainValidationError) throw new ConflictError('manifest-not-publishable', 'O rascunho não passa nas regras do catálogo.', error.issues.map((i) => ({ pointer: i.pointer ?? '', code: i.code, message: i.message })));
      throw error;
    }
    const etag = `"${this.hasher.hash(JSON.stringify(toSceneManifest(resort)))}"`;
    const record = { etag, publishedAt: this.clock.now(), publishedBy };
    if (!(await this.repo.publish(tenantId, resort, record, copy.draftVersion))) {
      throw new ConflictError('draft-changed', 'O rascunho mudou durante a publicação. Valide e publique de novo.');
    }
    return { etag, publishedAt: record.publishedAt };
  }
}
