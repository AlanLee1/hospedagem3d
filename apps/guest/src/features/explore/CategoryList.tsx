import type { ReactNode } from 'react';
import type { CategoryListEntry } from '@resort3d/domain';
import type { SceneManifest } from '@resort3d/api-client';
import { Button } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { poiLabel } from './PlaceChips';
import { viewName } from './labels';

/** C2 CategoryListItem list ("Ver em lista"): same content as 3D/2D, sorted by lowest price. */
export function CategoryList(props: { entries: CategoryListEntry[]; manifest: SceneManifest; totalFree: number; hasDates: boolean; filtered: boolean; stale: boolean; notice?: ReactNode; onShowOnPlan: (roomId: string) => void }) {
  const i18n = useI18n();
  const { t, money, lang } = i18n;
  const attributes = (e: CategoryListEntry) =>
    [
      viewName(i18n, e.category.view),
      e.floorLevel === null ? null : t('list.attrFloor', { floor: e.floorLevel }),
      e.nearestPoi ? t('plan.walkTo', { poi: poiLabel(props.manifest, e.nearestPoi.id, lang), minutes: e.nearestPoi.minutes }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
  const withRooms = props.entries.filter((e) => e.freeRooms > 0).length;
  return (
    <section className="r3d-list" aria-labelledby="r3d-list-title">
      <h2 id="r3d-list-title" className="r3d-list__header">
        {t('list.count', { rooms: props.totalFree })} {t('list.inCategories', { categories: withRooms })}
        <span className="r3d-list__sort"> · {t('list.sortLowestPrice')}</span>
      </h2>
      {props.notice}
      <ul className="r3d-list__items">
        {props.entries.map((e) => (
          <li key={e.category.id}>
            <article className="r3d-card" data-testid={`category-${e.category.code}`}>
              <div className="r3d-card__photo" aria-hidden="true">{t('list.photoPlaceholder')}</div>
              <h3>{e.category.name}</h3>
              <p className="r3d-card__attrs" data-testid="category-attrs">{attributes(e)}</p>
              <p className="r3d-card__attrs">{e.category.areaM2} m² · {e.category.description}</p>
              {e.soldOut ? (
                <p className="r3d-card__soldout">{t('list.soldOutDates')}</p>
              ) : e.fromNightly ? (
                <p className="r3d-card__price">
                  <strong>{t('room.pricePerNight', { price: money(e.fromNightly) })}</strong>
                  {e.fromTotal ? <span> · {t('room.total', { total: money(e.fromTotal) })}</span> : null}
                  {props.stale ? <span> {t('state.offline.priceMayChange')}</span> : null}
                </p>
              ) : null}
              {e.occupancyExceeded ? (
                <p className="r3d-card__soldout">{t('list.occupancyExceeded')}</p>
              ) : e.outsideFilters ? (
                <p className="r3d-card__soldout">{t('list.outsideFilters')}</p>
              ) : props.hasDates && !e.soldOut ? (
                <p className="r3d-card__free">{t(props.filtered ? 'list.matching' : 'list.roomsFree', { count: e.freeRooms })}</p>
              ) : null}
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
