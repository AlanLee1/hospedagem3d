import { useI18n } from '../../app/i18n';

/** C2 SelectionActionBar (ctaOnly in S1): mobile footer; hidden without dates (E0) and on lg+. */
export function SelectionActionBar(props: { selection: { number: string; price: string | null; total: string | null } | null; loading: boolean; onCta: () => void }) {
  const { t } = useI18n();
  const s = props.selection;
  return (
    <div role="region" aria-label={t('actionBar.label')} className="r3d-actionbar">
      <button type="button" className="r3d-btn r3d-btn--cta r3d-actionbar__cta" onClick={props.onCta} aria-busy={props.loading || undefined}>
        <span aria-live="polite">
          {s && s.price ? t('actionBar.viewRoom', { number: s.number, price: s.price }) : t('actionBar.seeAvailable')}
        </span>
        {s && s.total ? <small>{t('actionBar.total', { total: s.total })}</small> : null}
      </button>
    </div>
  );
}
