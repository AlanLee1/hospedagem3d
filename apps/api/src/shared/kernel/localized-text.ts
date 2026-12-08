import { DEFAULT_LANGUAGE, type Language } from './enums.js';
import { DomainValidationError } from './domain-error.js';

/** Text in the supported languages; pt-BR is mandatory and is the fallback. */
export type LocalizedTextValue = { readonly 'pt-BR': string } & Partial<Record<Exclude<Language, 'pt-BR'>, string>>;

export class LocalizedText {
  private constructor(private readonly value: LocalizedTextValue) {}

  static of(value: LocalizedTextValue): LocalizedText {
    if (!value['pt-BR'] || value['pt-BR'].trim() === '') {
      throw DomainValidationError.single('TEXT_PT_BR_REQUIRED', 'Texto em pt-BR é obrigatório.');
    }
    return new LocalizedText({ ...value });
  }

  in(language: Language): string {
    return this.value[language] ?? this.value[DEFAULT_LANGUAGE];
  }

  toJSON(): LocalizedTextValue {
    return { ...this.value };
  }
}
