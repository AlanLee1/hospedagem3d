import { IntlMessageFormat } from 'intl-messageformat';
import type { LanguageTag } from '@resort3d/api-client';
import { messages, type MessageKey } from './messages.gen';

export const SUPPORTED_LANGUAGES: readonly LanguageTag[] = ['pt-BR', 'es', 'en'];
export const DEFAULT_LANGUAGE: LanguageTag = 'pt-BR';

export type MessageValues = Record<string, string | number>;
export type Translate = (key: MessageKey, values?: MessageValues) => string;

/** ICU MessageFormat translator; formats are compiled once per key and language. */
export function createTranslator(lang: LanguageTag): Translate {
  const cache = new Map<MessageKey, IntlMessageFormat>();
  const table = messages[lang] as Record<MessageKey, string>;
  return (key, values) => {
    let fmt = cache.get(key);
    if (!fmt) {
      fmt = new IntlMessageFormat(table[key], lang);
      cache.set(key, fmt);
    }
    return String(fmt.format(values));
  };
}

/** URL `lang` → browser languages → resort default, restricted to the resort's languages. */
export function resolveLanguage(opts: {
  urlLang?: string | null;
  browserLanguages?: readonly string[];
  resortLanguages?: readonly LanguageTag[];
  resortDefault?: LanguageTag;
}): LanguageTag {
  const allowed = opts.resortLanguages?.length ? opts.resortLanguages : SUPPORTED_LANGUAGES;
  const match = (tag: string | null | undefined): LanguageTag | null => {
    if (!tag) return null;
    const exact = allowed.find((l) => l.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const base = tag.split('-')[0]!.toLowerCase();
    return allowed.find((l) => l.split('-')[0]!.toLowerCase() === base) ?? null;
  };
  if (opts.urlLang) {
    const fromUrl = match(opts.urlLang);
    if (fromUrl) return fromUrl;
  }
  for (const tag of opts.browserLanguages ?? []) {
    const m = match(tag);
    if (m) return m;
  }
  return opts.resortDefault && allowed.includes(opts.resortDefault) ? opts.resortDefault : allowed[0] ?? DEFAULT_LANGUAGE;
}

/** Splits "**Bold start.** rest" (StatusBanner texts) into parts; rendering is the UI's job. */
export function splitBold(text: string): Array<{ text: string; bold: boolean }> {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) => (part.startsWith('**') ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }));
}
