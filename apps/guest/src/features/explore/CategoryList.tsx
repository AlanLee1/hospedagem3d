import type { CategoryListEntry } from '@resort3d/domain';
import { Button } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';

/** C2 CategoryListItem list ("Ver em lista"): same content as 3D/2D, sorted by lowest price. */
export function CategoryList(props: { entries: CategoryListEntry[]; totalFree: number; hasDates: boolean; onShowOnPlan: (roomId: string) => void }) {
  const { t, money } = useI18n();
  const withRooms = props.entries.filter((e) => e.freeRooms > 0).length;
  return (
    <section className="r3d-list" aria-labelledby="r3d-list-title">
      <h2 id="r3d-list-title" className="r3d-list__header">
        {t('list.count', { rooms: props.totalFree })} {t('list.inCategories', { categories: withRooms })}
        <span className="r3d-list__sort"> · {t('list.sortLowestPrice')}</span>
      </h2>
      <ul className="r3d-list__items">
        {props.entries.map((e) => (
          <li key={e.category.id}>
            <article className="r3d-card" data-testid={`category-${e.category.code}`}>
              <div className="r3d-card__photo" aria-hidden="true">{t('list.photoPlaceholder')}</div>
              <h3>{e.category.name}</h3>
              <p className="r3d-card__attrs">{e.category.areaM2} m² · {e.category.description}</p>
              {e.soldOut ? (
                <p className="r3d-card__soldout">{t('list.soldOutDates')}</p>
              ) : e.fromNightly ? (
                <p className="r3d-card__price">
                  <strong>{t('room.pricePerNight', { price: money(e.fromNightly) })}</strong>
                  {e.fromTotal ? <span> · {t('room.total', { total: money(e.fromTotal) })}</span> : null}
                </p>
              ) : null}
              {props.hasDates && !e.soldOut ? <p className="r3d-card__free">{t('list.roomsFree', { count: e.freeRooms })}</p> : null}
              {e.firstFreeRoomId ? (
                <Button variant="link" onClick={() => props.onShowOnPlan(e.firstFreeRoomId!)}>{t('list.showOnPlan')}</Button>
              ) : null}
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
