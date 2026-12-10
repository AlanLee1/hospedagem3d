import type { PublicResort } from '@resort3d/api-client';
import type { Filters, FilterItem } from '@resort3d/domain';
import type { I18n } from '../../app/i18n';
import { boardName, floorName, viewName } from '../explore/labels';

/** Text of one active filter, the same words as in the panel. */
export function filterText(i18n: I18n, resort: PublicResort, filters: Filters, item: FilterItem): string {
  switch (item.group) {
    case 'category':
      return resort.categories.find((c) => c.id === item.value)?.name ?? item.value;
    case 'near':
      return `${i18n.t('filters.near')}: ${resort.pois.find((p) => p.id === item.value)?.label ?? item.value}`;
    case 'view':
      return viewName(i18n, item.value);
    case 'board':
      return boardName(i18n, item.value);
    case 'floor':
      return floorName(i18n, item.value);
    case 'accessible':
      return i18n.t('filters.accessible');
    case 'pet':
      return i18n.t('filters.petFriendly');
    case 'price': {
      const money = (reais: number) => i18n.money({ amount: reais * 100, currency: resort.currency });
      const part = (key: 'filters.priceMin' | 'filters.priceMax', v: number | null) => (v === null ? null : `${i18n.t(key)} ${money(v)}`);
      return [part('filters.priceMin', filters.priceMin), part('filters.priceMax', filters.priceMax)].filter(Boolean).join(' · ');
    }
  }
}
