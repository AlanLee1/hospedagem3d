import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { GuestApi, LanguageTag } from '@resort3d/api-client';
import { EMPTY_FILTERS, filterItems, matchingCount, toStaySearch, type Filters, type Stay } from '@resort3d/domain';
import { Button, Dialog } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { availabilityQueryOptions } from './availability';
import { FilterFields, PRICE_ERROR_ID, type FilterData } from './FilterFields';

const COUNT_DEBOUNCE_MS = 300;

/** lg+ left column: applies at once. */
export function FilterSidePanel(props: { data: FilterData; filters: Filters; count: number | null; counting: boolean; disabled: boolean; onChange: (f: Filters) => void }) {
  const { t } = useI18n();
  return (
    <aside className="r3d-filters" aria-label={t('filters.title')} data-testid="filters-side">
      <h2 className="r3d-title-2">{t('filters.title')}</h2>
      <p role="status" className="r3d-filters__count">
        {props.disabled ? t('filters.needDates') : props.count === null ? '' : t('filters.count', { count: props.count })}
        {props.counting ? <><span className="r3d-spinner" aria-hidden="true" /><span className="r3d-sr-only">{t('filters.counting')}</span></> : null}
      </p>
      <fieldset className="r3d-filters__fields" disabled={props.disabled}>
        <FilterFields data={props.data} filters={props.filters} live={false} onChange={props.onChange} />
      </fieldset>
      {filterItems(props.filters).length ? <Button variant="link" onClick={() => props.onChange(EMPTY_FILTERS)}>{t('filters.clear')}</Button> : null}
    </aside>
  );
}

function useDebounced<T>(value: T, ms: number): T {
  const [late, setLate] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setLate(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return late;
}

/** sm/md sheet: local draft with a live count; only "Mostrar N quartos" writes to the URL. */
export function FilterSheet(props: {
  data: FilterData;
  filters: Filters;
  stay: Stay;
  api: GuestApi;
  slug: string;
  lang: LanguageTag;
  onApply: (f: Filters) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(props.filters);
  /** A typed range with min > max is not in the draft: nothing may be applied then (S2-QA-D02). */
  const [inverted, setInverted] = useState(false);
  /** "Clear" remounts the fields, so uncommitted price text goes too. */
  const [generation, setGeneration] = useState(0);
  const counted = useDebounced(draft, COUNT_DEBOUNCE_MS);
  const query = useQuery({
    ...availabilityQueryOptions(props.api, props.slug, props.lang, toStaySearch(props.stay, counted)),
    placeholderData: keepPreviousData,
  });
  const count = query.isError || !query.data ? null : matchingCount(query.data);
  const counting = query.isFetching || counted !== draft;
  const none = count === 0 && !counting;
  const blocked = none || inverted;
  return (
    <Dialog
      title={t('filters.title')}
      closeLabel={t('search.form.close')}
      variant="sheet"
      onClose={props.onClose}
      testId="filters-sheet"
      footer={
        <>
          {none ? <p id="r3d-zero-hint" className="r3d-filters__count">{t('filters.zeroHint')}</p> : null}
          <div className="r3d-filters__actions">
            <Button variant="link" onClick={() => {
              setDraft(EMPTY_FILTERS);
              setGeneration((g) => g + 1);
            }}>{t('filters.clear')}</Button>
            <Button
              variant="cta"
              aria-disabled={blocked || undefined}
              aria-describedby={inverted ? PRICE_ERROR_ID : none ? 'r3d-zero-hint' : undefined}
              onClick={() => (blocked ? undefined : props.onApply(draft))}
              data-testid="filters-apply"
            >
              {counting ? <span className="r3d-spinner" aria-hidden="true" /> : null}
              {count === null ? t('filters.title') : t('filters.apply', { count })}
            </Button>
          </div>
          <p role="status" className="r3d-sr-only">{counting ? t('filters.counting') : count === null ? '' : t('filters.count', { count })}</p>
        </>
      }
    >
      <FilterFields key={generation} data={props.data} filters={draft} live onChange={setDraft} onPriceInverted={setInverted} />
    </Dialog>
  );
}
