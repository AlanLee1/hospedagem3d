import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { LanguageTag, Money } from '@resort3d/api-client';
import { createTranslator, formatDateRange, formatDateRangeLong, formatDateTime, formatList, formatMoney, type Translate } from '@resort3d/i18n';

export interface I18n {
  lang: LanguageTag;
  t: Translate;
  money: (m: Money) => string;
  dates: (checkIn: string, checkOut: string) => string;
  datesLong: (checkIn: string, checkOut: string) => string;
  list: (items: readonly (string | number)[]) => string;
  dateTime: (iso: string, timeZone: string) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ lang, children }: { lang: LanguageTag; children: ReactNode }) {
  const value = useMemo<I18n>(
    () => ({
      lang,
      t: createTranslator(lang),
      money: (m) => formatMoney(m, lang),
      dates: (a, b) => formatDateRange(a, b, lang),
      datesLong: (a, b) => formatDateRangeLong(a, b, lang),
      list: (items) => formatList(items, lang),
      dateTime: (iso, timeZone) => formatDateTime(iso, lang, timeZone),
    }),
    [lang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n fora do I18nProvider');
  return v;
}
