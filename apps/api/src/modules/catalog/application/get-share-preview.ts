import type { Language } from '../../../shared/kernel/index.js';
import { findResortBySlug } from './find-resort.js';
import type { ResortRepository } from './ports/resort-repository.js';
import type { TenantDirectory } from './ports/tenant-directory.js';

/** Public facts for the preview card of a shared link. Nothing about a person, a stay or a price. */
export interface SharePreviewDto {
  slug: string;
  language: Language;
  resortName: string;
  location: { city: string; state: string; country: string };
  /** Only when the room number exists in THIS resort; otherwise the preview is the resort's own. */
  room: { number: string; categoryName: string } | null;
}

/** GetSharePreview: slug (+ optional room number) → text for the Open Graph card (C3 `GET .../share`). */
export class GetSharePreview {
  constructor(
    private readonly tenants: TenantDirectory,
    private readonly resorts: ResortRepository,
  ) {}

  async execute(slug: string, requested: Language, roomNumber: string | null): Promise<SharePreviewDto> {
    const { resort } = await findResortBySlug(this.tenants, this.resorts, slug);
    const language = resort.languages.includes(requested) ? requested : resort.defaultLanguage;
    const room = roomNumber === null ? undefined : resort.rooms.find((r) => r.number === roomNumber);
    const category = room ? resort.categories.find((c) => c.id === room.categoryId) : undefined;
    return {
      slug: resort.slug,
      language,
      resortName: resort.name,
      location: { ...resort.location },
      room: room && category ? { number: room.number, categoryName: category.name.in(language) } : null,
    };
  }
}
