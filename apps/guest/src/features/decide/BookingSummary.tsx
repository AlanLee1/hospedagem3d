import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiProblemError, type AvailabilitySearchResult, type BoardType, type GuestApi, type PublicResort, type SceneManifestRoom } from '@resort3d/api-client';
import { isSoldOut, type Stay } from '@resort3d/domain';
import { Button, Dialog, StatusBanner } from '@resort3d/ui';
import { track } from '../../app/analytics';
import { useAnnounce } from '../../app/announcer';
import { useI18n } from '../../app/i18n';
import { boardName, guestsText } from '../explore/labels';
import { isExpired, isWebUrl, writeMarker } from '../handoff/marker';
import { chosenOffer, offersOf } from './offers';

const SLOW_MS = 4000;

type Phase =
  | { kind: 'default' }
  | { kind: 'busy'; slow: boolean }
  | { kind: 'redirecting'; url: string; expiresAt: string }
  | { kind: 'expired' }
  | { kind: 'unavailable' }
  | { kind: 'invalid' }
  | { kind: 'engine'; code: string; detail: string | null };

/** `mock-not-recorded` exists only in the demo build (no backend): its detail explains it better than the generic text. */
function failure(error: unknown): Phase {
  if (error instanceof ApiProblemError) {
    if (error.status === 409) return { kind: 'unavailable' };
    if (error.status === 400) return { kind: 'invalid' };
    return { kind: 'engine', code: error.code, detail: error.code === 'mock-not-recorded' ? error.problem.detail ?? null : null };
  }
  return { kind: 'engine', code: 'network', detail: null };
}

/**
 * C2 BookingSummary (S4): confirms what goes to the resort's checkout, asks the API for the link
 * (POST /handoff) and opens `checkoutUrl`. Nothing personal is sent; payment happens on the resort's site.
 */
export function BookingSummary(props: {
  api: GuestApi;
  slug: string;
  resort: PublicResort;
  room: SceneManifestRoom;
  stay: Stay;
  availability: AvailabilitySearchResult;
  board: BoardType | null;
  variant: 'sheet' | 'modal';
  /** Opens the link in the same tab (phones) or a new one (desktop). */
  sameTab: boolean;
  /** Back from the checkout with an expired link: the summary reopens in the expired state. */
  startExpired?: boolean;
  onClose: () => void;
  onRefreshPrices?: () => void;
  restoreFocus?: () => HTMLElement | null;
  onSeeOtherRooms: () => void;
  onChangeSearch: () => void;
}) {
  const i18n = useI18n();
  const { t, money, lang } = i18n;
  const announce = useAnnounce();
  const { room, stay, availability } = props;
  const soldOut = isSoldOut(room.roomId, availability);
  const offer = chosenOffer(offersOf(availability, room.categoryId), props.board);
  const exactRoom = availability.rooms.find((r) => r.roomId === room.roomId);
  const exact = !!exactRoom?.exactRoomSelectable;
  const fee = availability.exactRoomPolicy?.fee;
  const [phase, setPhase] = useState<Phase>(props.startExpired ? { kind: 'expired' } : { kind: 'default' });
  const pending = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (phase.kind === 'busy' && !phase.slow) {
      const timer = setTimeout(() => setPhase({ kind: 'busy', slow: true }), SLOW_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [phase]);
  // Errors and the expired notice take the focus; busy keeps it on the button.
  const focusKey = phase.kind === 'busy' || phase.kind === 'default' || phase.kind === 'redirecting' ? '' : phase.kind;
  useEffect(() => {
    if (focusKey) heading.current?.focus();
  }, [focusKey]);
  // Coming back (browser back, bfcache, or the tab again on desktop): the button is available again.
  const redirecting = phase.kind === 'redirecting';
  useEffect(() => {
    if (!redirecting) return undefined;
    const back = () => setPhase((p) => (p.kind === 'redirecting' ? (isExpired(p.expiresAt) ? { kind: 'expired' } : { kind: 'default' }) : p));
    const onShow = (e: PageTransitionEvent) => e.persisted && back();
    const onVisible = () => document.visibilityState === 'visible' && back();
    window.addEventListener('pageshow', onShow);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [redirecting]);

  const open = (url: string) => {
    if (props.sameTab) {
      window.location.assign(url);
      return;
    }
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
  };

  const start = async () => {
    if (!offer || soldOut || availability.stale) return;
    track('handoff_started', lang, {
      categoryId: room.categoryId,
      ...(exact ? { roomId: room.roomId } : {}),
      boardType: offer.boardType,
      nights: availability.nights,
      adults: stay.adults,
      children: stay.childrenAges.length,
      totalAmount: offer.total.amount,
    });
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setPhase({ kind: 'busy', slow: false });
    try {
      const link = await props.api.createCheckoutHandoff(
        props.slug,
        {
          selection: { categoryId: room.categoryId, boardType: offer.boardType, ...(exact ? { roomId: room.roomId } : {}) },
          // The engine ignores filters: the dates and guests of the search are all it needs.
          search: { checkIn: stay.checkIn, checkOut: stay.checkOut, occupancy: { adults: stay.adults, childrenAges: [...stay.childrenAges] } },
        },
        lang,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!isWebUrl(link.checkoutUrl)) throw new ApiProblemError(502, { type: 'urn:resort3d:problem:booking-engine-invalid-response', title: 'invalid link', status: 502 });
      writeMarker({ slug: props.slug, expiresAt: link.expiresAt, board: offer.boardType });
      setPhase({ kind: 'redirecting', url: link.checkoutUrl, expiresAt: link.expiresAt });
      announce(t('summary.redirecting'));
      open(link.checkoutUrl);
    } catch (error) {
      if (controller.signal.aborted) return;
      setPhase(failure(error));
    }
  };
  const cancelAndClose = () => {
    pending.current?.abort();
    props.onClose();
  };

  const rows: [string, string][] = [
    [t('summary.dates'), t('search.summary.dates', { dates: i18n.dates(stay.checkIn, stay.checkOut), nights: availability.nights })],
    [t('summary.guests'), guestsText(i18n, stay)],
    [t('summary.room'), `${props.resort.categories.find((c) => c.id === room.categoryId)?.name ?? ''} · ${room.number}`],
    ...(offer && !soldOut
      ? ([
          [t('summary.board'), boardName(i18n, offer.boardType)],
          [t('summary.total'), availability.stale ? `${money(offer.total)} ${t('state.offline.priceMayChange')}` : money(offer.total)],
        ] as [string, string][])
      : []),
  ];

  let status: ReactNode = null;
  let primary: ReactNode = null;
  let back: ReactNode = <Button variant="secondary" onClick={cancelAndClose}>{t('summary.back')}</Button>;
  const retryButton = (label: string) => <Button variant="cta" onClick={() => void start()}>{label}</Button>;
  const block = (title: string, text: string | null, extra?: ReactNode) => (
    <div className="r3d-summary__state" role="alert" data-testid={`summary-${phase.kind}`}>
      <h3 ref={heading} tabIndex={-1}>{title}</h3>
      {text ? <p>{text}</p> : null}
      {extra}
    </div>
  );
  switch (phase.kind) {
    case 'default':
      primary = availability.stale ? (
        props.onRefreshPrices ? <Button variant="cta" onClick={props.onRefreshPrices}>{t('state.stale.retry')}</Button> : null
      ) : offer && !soldOut ? <Button variant="cta" onClick={() => void start()}>{t('summary.continue')}</Button> : null;
      break;
    case 'busy':
      primary = <Button variant="cta" loading aria-disabled="true">{t('summary.continueBusy')}</Button>;
      status = phase.slow ? <p>{t('summary.slow')}</p> : null;
      break;
    case 'redirecting': {
      const { url, expiresAt } = phase;
      status = (
        <div className="r3d-summary__state">
          <p><strong>{t('summary.redirecting')}</strong></p>
          <p className="r3d-room__note">{t('summary.redirectingHelp')}</p>
        </div>
      );
      primary = (
        <a
          className="r3d-btn r3d-btn--cta r3d-btn--md"
          href={url}
          {...(props.sameTab ? {} : { target: '_blank' })}
          rel="noopener noreferrer"
          data-testid="summary-open"
          onClick={(e) => {
            if (isExpired(expiresAt)) {
              e.preventDefault();
              setPhase({ kind: 'expired' });
            }
          }}
        >
          {t('summary.openManually')}
        </a>
      );
      break;
    }
    case 'expired':
      status = (
        <StatusBanner
          tone="warn"
          text={`**${t('summary.expired.title')}.** ${t('summary.expired.text')}`}
          testId="summary-expired"
        />
      );
      primary = retryButton(t('summary.expired.retry'));
      break;
    case 'unavailable':
      status = block(t('summary.unavailable.title'), t('summary.unavailable.text'));
      primary = <Button variant="cta" onClick={props.onSeeOtherRooms}>{t('summary.unavailable.action')}</Button>;
      break;
    case 'invalid':
      status = block(t('summary.invalid.text'), null);
      back = <Button variant="cta" onClick={props.onChangeSearch}>{t('summary.back')}</Button>;
      break;
    case 'engine':
      status = block(t('summary.engineDown.title'), phase.detail ?? t('summary.engineDown.text'), <small className="r3d-summary__code">{phase.code}</small>);
      primary = retryButton(t('summary.engineDown.retry'));
      break;
  }
  const busy = phase.kind === 'busy';
  return (
    <Dialog
      title={t('summary.title')}
      closeLabel={t('roomCard.close')}
      variant={props.variant}
      onClose={cancelAndClose}
      restoreFocus={props.restoreFocus}
      testId="booking-summary"
      footer={
        <>
          <p className="r3d-room__note" data-testid="summary-payment">{t('summary.paymentNotice')}</p>
          {primary}
          {back}
        </>
      }
    >
      <dl className="r3d-room__facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {soldOut ? <p className="r3d-room__note">{t('roomCard.soldOut')}</p> : null}
      {availability.stale ? (
        <p className="r3d-room__note">{t('state.stale.text', { dates: i18n.dateTime(availability.quotedAt, props.resort.timezone) }).replaceAll('**', '')}</p>
      ) : null}
      {!exact ? <p>{t('summary.roomNotGuaranteed')}</p> : fee ? <p>{t('summary.exactRoomFee', { number: room.number, price: money(fee) })}</p> : null}
      {/* Live region: always in the DOM so changes are announced (errors use role="alert" inside). */}
      <div role="status" aria-live="polite" data-testid="summary-status" aria-busy={busy || undefined}>{phase.kind === 'busy' || phase.kind === 'redirecting' || phase.kind === 'expired' ? status : null}</div>
      {phase.kind === 'busy' || phase.kind === 'redirecting' || phase.kind === 'expired' ? null : status}
    </Dialog>
  );
}
