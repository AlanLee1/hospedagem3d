import { useEffect, useState, type ReactNode } from 'react';
import { floorById, isSoldOut, roomsInOrder, type CategoryListEntry, type RoomStateMap } from '@resort3d/domain';
import type { AvailabilitySearchResult, SceneManifest } from '@resort3d/api-client';
import { Button } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { poiLabel } from './PlaceChips';
import { floorName, viewName } from './labels';
import { CompareButton } from '../decide/CompareButton';

/** C2 CategoryListItem list ("Ver em lista"): same content as 3D/2D, sorted by lowest price. */
export function CategoryList(props: { entries: CategoryListEntry[]; manifest: SceneManifest; states: RoomStateMap; compared: readonly string[]; selectedRoomId: string | null; onDetails: (roomId: string) => void; onToggleCompare: (roomId: string) => void; availability: AvailabilitySearchResult | null; filtered: boolean; stale: boolean; notice?: ReactNode; onShowOnPlan: (roomId: string) => void }) {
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
  // Header = sum of the cards: a selected room outside the filters does not count (S2-QA-D01).
  const totalFree = props.entries.reduce((n, e) => n + e.freeRooms, 0);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const selectedCategory = props.manifest.rooms.find((r) => r.roomId === props.selectedRoomId)?.categoryId;
  // The category opened by a linked room stays open after the card closes: the focus returns to its row.
  useEffect(() => {
    if (selectedCategory) setToggled((s) => (selectedCategory in s ? s : { ...s, [selectedCategory]: true }));
  }, [selectedCategory]);
  const ordered = roomsInOrder(props.manifest);
  const nearest = (minutes: SceneManifest['rooms'][number]['walkingMinutes']) =>
    props.manifest.pois
      .filter((p) => p.type !== 'elevator' && minutes[p.id] !== undefined)
      .map((p) => ({ id: p.id, minutes: minutes[p.id]! }))
      .sort((a, b) => a.minutes - b.minutes)[0];
  const roomRow = (e: CategoryListEntry, r: SceneManifest['rooms'][number]) => {
    const state = props.states[r.roomId] ?? 'available';
    const level = floorById(props.manifest, r.floorId)?.level;
    const poi = nearest(r.walkingMinutes);
    // A room outside the filters or sold out never shows a price; selected or compared, it still says
    // that it is sold out (S3-QA-D01).
    const soldOut = isSoldOut(r.roomId, props.availability);
    const priced = state !== 'dimmed' && !soldOut ? e.fromNightly : null;
    const facts = [
      level === undefined ? null : floorName(i18n, level),
      // The room's own view (C5 1.1.0) may differ from its category's (S3-QA-D02).
      viewName(i18n, r.view ?? e.category.view),
      poi ? t('plan.walkTo', { poi: poiLabel(props.manifest, poi.id, lang), minutes: poi.minutes }) : null,
    ].filter(Boolean);
    return (
      <li key={r.roomId} className="r3d-room-row" data-testid={`list-room-${r.number}`} data-state={state}>
        <p>
          <strong>{r.number}</strong>
          {` · ${facts.join(' · ')}`}
        </p>
        <p>
          {t(`legend.${state}`)}
          {soldOut && state !== 'unavailable' ? ` · ${t('legend.unavailable')}` : ''}
          {priced ? ` · ${t('room.pricePerNight', { price: money(priced) })}` : ''}
          {priced && e.fromTotal ? ` · ${t('room.total', { total: money(e.fromTotal) })}` : ''}
          {priced && props.stale ? ` ${t('state.offline.priceMayChange')}` : ''}
        </p>
        <div className="r3d-room-row__actions">
          <button type="button" className="r3d-btn r3d-btn--link r3d-btn--sm" aria-label={t('list.detailsA11y', { number: r.number })} onClick={() => props.onDetails(r.roomId)}>
            {t('list.details')}
          </button>
          <CompareButton roomId={r.roomId} number={r.number} compared={props.compared} onToggle={props.onToggleCompare} variant="link" />
        </div>
      </li>
    );
  };
  const withRooms = props.entries.filter((e) => e.freeRooms > 0).length;
  return (
    <section className="r3d-list" aria-labelledby="r3d-list-title">
      <h2 id="r3d-list-title" className="r3d-list__header">
        {t('list.count', { rooms: totalFree })} {t('list.inCategories', { categories: withRooms })}
        <span className="r3d-list__sort"> · {t('list.sortLowestPrice')}</span>
      </h2>
      {props.notice}
      <ul className="r3d-list__items">
        {props.entries.map((e) => {
          const open = toggled[e.category.id] ?? e.category.id === selectedCategory;
          const rooms = ordered.filter((r) => r.categoryId === e.category.id);
          return (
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
              ) : props.availability && !e.soldOut ? (
                <p className="r3d-card__free">{t(props.filtered ? 'list.matching' : 'list.roomsFree', { count: e.freeRooms })}</p>
              ) : null}
              {e.firstFreeRoomId ? (
                <Button variant="link" onClick={() => props.onShowOnPlan(e.firstFreeRoomId!)}>{t('list.showOnPlan')}</Button>
              ) : null}
              <Button variant="secondary" size="sm" aria-expanded={open} onClick={() => setToggled((s) => ({ ...s, [e.category.id]: !open }))}>
                {open ? t('list.hideRooms') : t('list.showRooms', { count: rooms.length })}
              </Button>
              {open ? <ul className="r3d-room-rows">{rooms.map((r) => roomRow(e, r))}</ul> : null}
            </article>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
