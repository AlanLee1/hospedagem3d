import type { Stay } from '@resort3d/domain';
import { nightsBetween } from '@resort3d/domain';
import { Button } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { guestsText } from './labels';

/** C2 SearchSummary: `compact` (sm/md) and `fields` (lg+, in the header). */
export function SearchSummary(props: { stay: Stay | null; variant: 'compact' | 'fields'; onChange: () => void; onUpdate: () => void; loading: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { stay } = props;
  const cls = `r3d-summary r3d-summary--${props.variant}`;
  if (!stay) {
    return (
      <section className={cls} aria-label={t('search.summary.label')}>
        <p className="r3d-summary__line1">{t('search.summary.empty')}</p>
        <Button variant="secondary" size="sm" onClick={props.onChange}>{t('state.noDates.action')}</Button>
      </section>
    );
  }
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const guests = guestsText(i18n, stay);
  if (props.variant === 'fields') {
    const field = (label: string, value: string) => (
      <button type="button" className="r3d-summary__field" onClick={props.onChange}>
        <span>{label}</span>
        <strong>{value}</strong>
      </button>
    );
    return (
      <section className={cls} aria-label={t('search.summary.label')}>
        {field(t('search.summary.datesField'), t('search.summary.dates', { dates: i18n.dates(stay.checkIn, stay.checkOut), nights }))}
        {field(t('search.summary.guestsField'), guests)}
        <Button variant="primary" size="sm" loading={props.loading} onClick={props.onUpdate}>{t('search.summary.update')}</Button>
      </section>
    );
  }
  const guestsLong = stay.childrenAges.length
    ? t('search.summary.guests', {
        adults: t('search.summary.adults', { adults: stay.adults }),
        children: t('search.summary.children', { count: stay.childrenAges.length, ages: i18n.list(stay.childrenAges.map((age) => t('search.summary.childAgeLong', { age }))) }),
      })
    : guests;
  return (
    <section className={cls} aria-label={t('search.summary.label')}>
      <div>
        <p className="r3d-sr-only">{t('search.summary.a11y', { datesLong: i18n.datesLong(stay.checkIn, stay.checkOut), nights, guestsLong })}</p>
        <p className="r3d-summary__line1" aria-hidden="true">{t('search.summary.dates', { dates: i18n.dates(stay.checkIn, stay.checkOut), nights })}</p>
        <p className="r3d-summary__line2" aria-hidden="true">{guests}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={props.onChange}>{t('search.summary.change')}</Button>
    </section>
  );
}
