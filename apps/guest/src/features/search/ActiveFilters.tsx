import { useRef } from 'react';
import type { PublicResort } from '@resort3d/api-client';
import { EMPTY_FILTERS, filterItems, removeFilter, type Filters } from '@resort3d/domain';
import { Button } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { filterText } from './filterText';

/** C2 ActiveFilters: one removable chip per value, including those that came from a link. */
export function ActiveFilters(props: { resort: PublicResort; filters: Filters; onChange: (f: Filters) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const root = useRef<HTMLDivElement>(null);
  const items = filterItems(props.filters);
  if (!items.length) return null;
  const remove = (index: number) => {
    props.onChange(removeFilter(props.filters, items[index]!));
    // Focus goes to the next chip, else to the Filters button (C2).
    requestAnimationFrame(() => {
      const chips = root.current?.querySelectorAll<HTMLElement>('.r3d-chip');
      const next = chips?.[Math.min(index, chips.length - 1)] ?? document.querySelector<HTMLElement>('[data-testid="filters-open"]');
      next?.focus();
    });
  };
  return (
    <div ref={root} className="r3d-chips r3d-active-filters" data-testid="active-filters">
      {items.map((item, i) => {
        const text = filterText(i18n, props.resort, props.filters, item);
        return (
          <button
            key={`${item.group}-${'value' in item ? item.value : ''}`}
            type="button"
            className="r3d-chip"
            aria-label={`${text}, ${t('filters.removeA11y', { category: text })}`}
            onClick={() => remove(i)}
          >
            {text} <span aria-hidden="true">×</span>
          </button>
        );
      })}
      <Button variant="link" size="sm" onClick={() => props.onChange(EMPTY_FILTERS)}>{t('filters.clear')}</Button>
    </div>
  );
}
