import type { LanguageTag, Money } from '@resort3d/api-client';

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/**
 * Decision D01 (docs/review/F1-DES.md) + i18n-s1: currency is always the resort's (BRL in the MVP),
 * narrow symbol (R$), no cents; order and separators follow the guest's language.
 * Amounts come from C3 in cents; the frontend never computes prices.
 */
export function formatMoney(money: Money, lang: LanguageTag): string {
  const key = `${lang}|${money.currency}`;
  let fmt = moneyFormatters.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(lang, {
      style: 'currency',
      currency: money.currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    moneyFormatters.set(key, fmt);
  }
  return fmt.format(money.amount / 100);
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Short stay range ("12–15 de mar."), UTC because stays have no time of day. */
export function formatDateRange(checkIn: string, checkOut: string, lang: LanguageTag): string {
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(utc(checkIn), utc(checkOut));
}

/** Long range for accessible labels (month spelled out). */
export function formatDateRangeLong(checkIn: string, checkOut: string, lang: LanguageTag): string {
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }).formatRange(utc(checkIn), utc(checkOut));
}

/** "4, 9" → list of ages in the guest's language ("4 e 9"). */
export function formatList(items: readonly (string | number)[], lang: LanguageTag): string {
  return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(items.map(String));
}

/** Moment of a quote ("preços de …"), in the resort's time zone. */
export function formatDateTime(iso: string, lang: LanguageTag, timeZone: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short', timeZone }).format(new Date(iso));
}
