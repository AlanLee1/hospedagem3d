import type { Stay } from '@resort3d/domain';
import { nightsBetween } from '@resort3d/domain';
import { useI18n } from '../../app/i18n';

/** C2 SearchSummary (read-only in S1; "Alterar" stays hidden until the S2 search exists). */
export function SearchSummary({ stay }: { stay: Stay | null }) {
  const i18n = useI18n();
  const { t } = i18n;
  if (!stay) {
    return (
      <section className="r3d-summary" aria-label={t('search.summary.label')}>
        <p className="r3d-summary__line1">{t('search.summary.empty')}</p>
      </section>
    );
  }
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const adults = t('search.summary.adults', { adults: stay.adults });
  const children = stay.childrenAges.length ? t('search.summary.children', { count: stay.childrenAges.length, ages: i18n.list(stay.childrenAges) }) : '';
  const guests = children ? t('search.summary.guests', { adults, children }) : adults;
  const guestsLong = children
    ? t('search.summary.guests', { adults, children: t('search.summary.children', { count: stay.childrenAges.length, ages: i18n.list(stay.childrenAges.map((age) => t('search.summary.childAgeLong', { age }))) }) })
    : adults;
  return (
    <section className="r3d-summary" aria-label={t('search.summary.label')}>
      <p className="r3d-sr-only">{t('search.summary.a11y', { datesLong: i18n.datesLong(stay.checkIn, stay.checkOut), nights, guestsLong })}</p>
      <p className="r3d-summary__line1" aria-hidden="true">{t('search.summary.dates', { dates: i18n.dates(stay.checkIn, stay.checkOut), nights })}</p>
      <p className="r3d-summary__line2" aria-hidden="true">{guests}</p>
    </section>
  );
}
