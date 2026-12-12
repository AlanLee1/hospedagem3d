import type { TenantId } from '../../../shared/kernel/index.js';
import type { Resort, ResortSettings } from '../domain/resort.js';
import { loadWorkingCopy } from './admin-catalog.js';
import type { PublicationRecord, ResortAdminRepository } from './ports/resort-admin-repository.js';

export interface ResortSettingsView extends ResortSettings {
  readonly id: string;
  readonly slug: string;
  readonly currency: string;
  readonly hasUnpublishedChanges: boolean;
  readonly lastPublication: PublicationRecord | null;
}

const settingsOf = (resort: Resort): ResortSettings => ({
  name: resort.name,
  location: { ...resort.location },
  timezone: resort.timezone,
  defaultLanguage: resort.defaultLanguage,
  languages: [...resort.languages],
});

/** `GetResortSettings`: general data of the tenant's resort. */
export class GetResortSettings {
  constructor(private readonly repo: ResortAdminRepository) {}

  async execute(tenantId: TenantId): Promise<ResortSettingsView> {
    const copy = await loadWorkingCopy(this.repo, tenantId);
    return { ...settingsOf(copy.live), id: copy.live.id, slug: copy.live.slug, currency: copy.live.currency, hasUnpublishedChanges: copy.draft !== null, lastPublication: copy.publication };
  }
}

/** `UpdateResortSettings`: name, place, time zone and languages. Takes effect immediately (does not touch the scene manifest). */
export class UpdateResortSettings {
  constructor(private readonly repo: ResortAdminRepository) {}

  async execute(tenantId: TenantId, input: ResortSettings): Promise<ResortSettingsView> {
    const copy = await loadWorkingCopy(this.repo, tenantId);
    const next = copy.live.withSettings({ ...input, name: input.name.trim() });
    await this.repo.updateSettings(tenantId, copy.live.id, settingsOf(next));
    return new GetResortSettings(this.repo).execute(tenantId);
  }
}
