import type { LanguageTag } from '@resort3d/api-client';

/**
 * Demo builds only: the mock answers recorded searches and says so for any other.
 * Not part of C2 (no i18n key), it never appears against the real API.
 */
export const NOT_RECORDED: Record<LanguageTag, string> = {
  'pt-BR': '**Demonstração.** Não há preços gravados para essa combinação; a planta aparece sem preços e sem filtro. Gravadas: 10 a 14/01/2027.',
  es: '**Demostración.** No hay precios grabados para esta combinación; el plano se muestra sin precios ni filtro. Grabadas: 10 al 14/01/2027.',
  en: '**Demo.** No prices were recorded for this combination; the map shows without prices or filters. Recorded: Jan 10 to 14, 2027.',
};
