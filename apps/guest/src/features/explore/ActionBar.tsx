import { useI18n } from '../../app/i18n';

/** C2 SelectionActionBar `withFilters`: mobile footer; hidden without dates (E0) and on lg+. */
export function SelectionActionBar(props: {
  selection: { number: string; price: string | null; total: string | null; unavailable: string | null; outsideFilters: boolean } | null;
  loading: boolean;
  stale: boolean;
  filterCount: number;
  onFilters: () => void;
  onCta: () => void;
}) {
  const { t } = useI18n();
  const s = props.selection;
  const details = s
    ? [
        s.total ? t('actionBar.total', { total: s.total }) : null,
        s.total && props.stale ? t('state.offline.priceMayChange') : null,
        s.outsideFilters ? `· ${t('legend.dimmed')}` : null,
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  return (
    <div role="region" aria-label={t('actionBar.label')} className="r3d-actionbar">
      <button
        type="button"
        className="r3d-btn r3d-btn--secondary"
        aria-label={t('filters.openA11y', { count: props.filterCount })}
        data-testid="filters-open"
        onClick={props.onFilters}
      >
        {t('filters.open', { count: props.filterCount })}
      </button>
      <button type="button" className="r3d-btn r3d-btn--cta r3d-actionbar__cta" onClick={props.onCta} aria-busy={props.loading || undefined}>
        <span aria-live="polite">
          {s?.unavailable
            ? `${t('roomCard.title', { number: s.number })} · ${s.unavailable}`
            : s && s.price
              ? t('actionBar.viewRoom', { number: s.number, price: s.price })
              : t('actionBar.seeAvailable')}
        </span>
        {details ? <small>{details}</small> : null}
      </button>
    </div>
  );
}
