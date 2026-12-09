import { DomainValidationError } from './domain-error.js';

export const BOARD_TYPES = ['room-only', 'breakfast', 'half-board', 'full-board', 'all-inclusive'] as const;
export type BoardType = (typeof BOARD_TYPES)[number];

export const VIEW_TYPES = ['lake', 'pool', 'garden', 'forest'] as const;
export type ViewType = (typeof VIEW_TYPES)[number];

export const LANGUAGES = ['pt-BR', 'es', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'pt-BR';

function parser<T extends string>(values: readonly T[], code: string, invalidLabel: string) {
  return (value: string, pointer?: string): T => {
    if ((values as readonly string[]).includes(value)) return value as T;
    throw DomainValidationError.single(code, `${invalidLabel}: "${value}". Use: ${values.join(', ')}.`, pointer);
  };
}

export const parseBoardType = parser(BOARD_TYPES, 'BOARD_TYPE_INVALID', 'Regime inválido');
export const parseViewType = parser(VIEW_TYPES, 'VIEW_TYPE_INVALID', 'Vista inválida');
