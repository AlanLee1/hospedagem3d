import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiProblemError, type AvailabilitySearchResult, type BoardType, type GuestApi, type PublicResort, type SceneManifestRoom } from '@resort3d/api-client';
import { isOutsideFilters, isSoldOut } from '@resort3d/domain';
import { Button, Dialog, Skeleton } from '@resort3d/ui';
import { useAnnounce } from '../../app/announcer';
import { useI18n } from '../../app/i18n';
import { clearFoot } from '../../app/scrollClearance';
import { boardName, floorName, unavailableText, viewName } from '../explore/labels';
import { CompareButton } from './CompareButton';
import { chosenOffer, offersOf, useRoomDetail } from './offers';
import { hasTour, RoomTour, tourImages } from './RoomTour';

export interface RoomCardProps {
  api: GuestApi;
  slug: string;
  resort: PublicResort;
  room: SceneManifestRoom;
  availability: AvailabilitySearchResult | null;
  /** Said in place of the price while there is none: no dates, still loading or failed. */
  noPriceText: string | null;
  /** `sheet` (sm/md, modal) or `panel` (lg+, side column). */
  variant: 'sheet' | 'panel';
  board: BoardType | null;
  compared: readonly string[];
  onBoard: (board: BoardType) => void;
  onToggleCompare: (roomId: string) => void;
  onBook: () => void;
  onShowOnPlan: () => void;
  /** Opens the ShareSheet with this room (the header is behind the sheet on phones). */
  onShare: () => void;
  /** Notice shown on top of the sheet (the page banners are behind it on phones), e.g. the ReturnBanner. */
  notice?: ReactNode;
  onNext: () => void;
  onNotFound: () => void;
  onClose: () => void;
}

/** C2 RoomCard: everything needed to decide about one room. Prices come from the active search. */
export function RoomCard(props: RoomCardProps) {
  const i18n = useI18n();
  const { t, money, lang } = i18n;
  const announce = useAnnounce();
  const { room, resort, availability } = props;
  const query = useRoomDetail(props.api, props.slug, room.roomId, lang);
  const detail = query.data;
  const category = resort.categories.find((c) => c.id === room.categoryId);
  const offers = offersOf(availability, room.categoryId);
  const offer = chosenOffer(offers, props.board);
  const soldOut = isSoldOut(room.roomId, availability);
  const [tourOpen, setTourOpen] = useState(false);
  const closeTour = useCallback(() => setTourOpen(false), []);
  const [shot, setShot] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  // Closing sends the focus back to where it came from, else to the room on screen: its marker (S3-QA-D09) or,
  // in the list, its "Details" button (shared link). The sheet's Dialog restores its opener too, but the plan
  // is redrawn under it and that marker may be gone (S3-QA-D12).
  const close = () => {
    props.onClose();
    setTimeout(() => {
      const markers = document.querySelectorAll<HTMLElement>(
        `[data-room-id="${room.roomId}"], [data-testid="scene-room-${room.number}"], [data-testid="list-room-${room.number}"] button`,
      );
      const marker = [...markers].find((m) => !m.closest('[hidden]'));
      (opener && opener !== document.body && opener.isConnected && !opener.closest('[hidden]') ? opener : marker)?.focus();
    });
  };

  const notFound = query.error instanceof ApiProblemError && query.error.status === 404;
  const { onNotFound } = props;
  useEffect(() => {
    if (!notFound) return;
    announce(t('roomCard.notFound'));
    onNotFound();
  }, [notFound, announce, t, onNotFound]);
  // The side panel takes focus on its title; keyboard shortcuts of the 3D scene keep theirs.
  useEffect(() => {
    if (props.variant === 'panel' && !document.activeElement?.closest('.r3d-scene')) heading.current?.focus({ preventScroll: true });
  }, [props.variant, room.roomId]);

  // The panel is not a Dialog: Esc closes it from anywhere on the page (S3-QA-D17). A dialog or menu on top
  // keeps its own Esc.
  useEffect(() => {
    if (props.variant !== 'panel') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const title = t('roomCard.title', { number: room.number });
  const price: ReactNode = !availability ? (
    <p className="r3d-room__note" role="status">{props.noPriceText}</p>
  ) : soldOut ? (
    <p className="r3d-room__note">{unavailableText(i18n, room.categoryId, availability, 'roomCard.soldOut')}</p>
  ) : offer ? (
    <div className="r3d-room__price" data-testid="room-price">
      <p>
        <strong>{t('room.pricePerNight', { price: money(offer.nightlyFrom) })}</strong>
        <span> · {t('room.total', { total: money(offer.total) })}</span>
      </p>
      <p className="r3d-room__note">
        {t('roomCard.nights', { nights: availability.nights })}
        {availability.stale ? ` · ${t('state.offline.priceMayChange')}` : ''}
      </p>
    </div>
  ) : null;
  const cta = offer && !soldOut ? <Button variant="cta" onClick={props.onBook}>{t('roomCard.book')}</Button> : null;

  const yesNo = (v: boolean) => t(v ? 'roomCard.yes' : 'roomCard.no');
  const facts: [string, string | null][] = detail
    ? [
        [t('roomCard.capacity'), category ? t('roomCard.capacityValue', { count: category.maxGuests }) : null],
        [t('roomCard.area'), detail.areaM2 === undefined ? null : t('roomCard.areaValue', { n: detail.areaM2 })],
        [t('roomCard.view'), viewName(i18n, detail.view)],
        [t('roomCard.floor'), floorName(i18n, detail.floorLevel)],
        [t('compare.accessible'), detail.accessible === undefined ? null : yesNo(detail.accessible)],
        [t('compare.petFriendly'), detail.petFriendly === undefined ? null : yesNo(detail.petFriendly)],
      ]
    : [];
  const walking = Object.entries(detail?.walkingMinutes ?? {})
    .map(([id, minutes]) => ({ id, minutes, label: resort.pois.find((p) => p.id === id)?.label }))
    .filter((w) => !!w.label)
    .sort((a, b) => a.minutes - b.minutes);
  const photos = detail ? tourImages(detail) : [];
  const photo = photos[shot] ?? photos[0];

  const content = (
    <>
      <p className="r3d-eyebrow">{category?.name}</p>
      {isOutsideFilters(room.roomId, availability) ? <p className="r3d-room__flag">{t('legend.dimmed')}</p> : null}
      {photo ? (
        <img className="r3d-room__photo" src={photo.url} alt={photo.alt} />
      ) : (
        <div className="r3d-card__photo">{t('list.photoPlaceholder')}</div>
      )}
      {photos.length > 1 ? (
        <ul className="r3d-room__thumbs">
          {photos.map((p, i) => (
            <li key={p.url}>
              <button type="button" aria-label={p.alt} aria-pressed={p === photo} onClick={() => setShot(i)}>
                <img src={p.url} alt="" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {detail && hasTour(detail) ? (
        <Button
          variant="secondary"
          onClick={() => {
            history.pushState(history.state, '');
            setTourOpen(true);
          }}
        >
          {t('roomCard.tour')}
        </Button>
      ) : null}
      {props.variant === 'panel' ? price : null}
      {offers.length > 1 && !soldOut ? (
        <fieldset className="r3d-room__boards">
          <legend>{t('roomCard.board')}</legend>
          {offers.map((o) => (
            <label key={o.boardType}>
              <input type="radio" name={`board-${room.roomId}`} checked={o.boardType === offer?.boardType} onChange={() => props.onBoard(o.boardType)} />
              {boardName(i18n, o.boardType)}
            </label>
          ))}
        </fieldset>
      ) : offer && !soldOut ? (
        <p className="r3d-room__note">{t('roomCard.board')}: {boardName(i18n, offer.boardType)}</p>
      ) : null}
      {query.isError && !notFound ? (
        <div>
          <p role="status">{t('roomCard.error')}</p>
          <Button variant="link" onClick={() => void query.refetch()}>{t('state.engineError.retry')}</Button>
        </div>
      ) : !detail ? (
        <Skeleton variant="list" label={t('roomCard.loading')} />
      ) : (
        <>
          <dl className="r3d-room__facts">
            {facts.map(([label, value]) =>
              value === null ? null : (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ),
            )}
          </dl>
          {walking.length ? (
            <section>
              <h3 className="r3d-room__subtitle">{t('roomCard.walking')}</h3>
              <ul className="r3d-room__walking">
                {walking.map((w) => (
                  <li key={w.id}>{t('plan.walkTo', { poi: w.label!, minutes: w.minutes })}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {category ? <p>{category.description}</p> : null}
        </>
      )}
      <div className="r3d-room__actions">
        {soldOut ? <Button variant="primary" onClick={props.onNext}>{t('scene.next')}</Button> : null}
        <CompareButton roomId={room.roomId} compared={props.compared} onToggle={props.onToggleCompare} />
        <Button variant="secondary" onClick={props.onShowOnPlan}>{t('roomCard.showOnPlan')}</Button>
        <Button variant="secondary" onClick={props.onShare}>{t('share.title')}</Button>
      </div>
    </>
  );

  return (
    <>
      {props.variant === 'sheet' ? (
        <Dialog
          title={title}
          closeLabel={t('roomCard.close')}
          variant="sheet"
          onClose={close}
          testId="room-card"
          footer={
            price || cta ? (
              <>
                {price}
                {cta}
              </>
            ) : undefined
          }
        >
          {props.notice}
          {content}
        </Dialog>
      ) : (
        <aside className="r3d-room-panel" aria-label={title} data-testid="room-card">
          <div className="r3d-room-panel__head">
            <h2 ref={heading} tabIndex={-1} className="r3d-title-2">{title}</h2>
            <button type="button" className="r3d-btn r3d-btn--icon" aria-label={t('roomCard.close')} onClick={close}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {content}
          {/* Stays at the bottom of the panel, never below its fold (S3-QA-D10). */}
          {cta ? <div ref={clearFoot} className="r3d-room-panel__foot">{cta}</div> : null}
        </aside>
      )}
      {tourOpen && detail ? <RoomTour room={detail} onClose={closeTour} /> : null}
    </>
  );
}
