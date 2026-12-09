import type { LanguageTag, RoomCategory } from '@resort3d/api-client';

/**
 * Names of the C3 `view` values. Provisional: i18n-s1.md (C2) has no keys for them yet; once Design adds
 * `viewType.*` this table goes away in favour of the generated messages.
 */
const VIEW_LABELS: Record<LanguageTag, Record<RoomCategory['view'], string>> = {
  'pt-BR': { lake: 'Vista lago', pool: 'Vista piscina', garden: 'Vista jardim', forest: 'Vista mata' },
  es: { lake: 'Vista al lago', pool: 'Vista a la piscina', garden: 'Vista al jardín', forest: 'Vista al bosque' },
  en: { lake: 'Lake view', pool: 'Pool view', garden: 'Garden view', forest: 'Forest view' },
};

export const viewLabel = (lang: LanguageTag, view: RoomCategory['view']): string => VIEW_LABELS[lang][view];
