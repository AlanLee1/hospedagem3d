import type { AvailabilitySearchResult, BoardType, PublicResort, SceneManifestRoom } from '@resort3d/api-client';
import { isSoldOut, type Stay } from '@resort3d/domain';
import { Button, Dialog } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { boardName, guestsText } from '../explore/labels';
import { chosenOffer, offersOf } from './offers';

/** C2 BookingSummary. The handoff to the resort's checkout is S4: the last button only says "soon". */
export function BookingSummary(props: {
  resort: PublicResort;
  room: SceneManifestRoom;
  stay: Stay;
  availability: AvailabilitySearchResult;
  board: BoardType | null;
  variant: 'sheet' | 'modal';
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t, money } = i18n;
  const { room, stay, availability } = props;
  const soldOut = isSoldOut(room.roomId, availability);
  const offer = chosenOffer(offersOf(availability, room.categoryId), props.board);
  const exact = availability.rooms.find((r) => r.roomId === room.roomId)?.exactRoomSelectable;
  const fee = availability.exactRoomPolicy?.fee;
  const rows: [string, string][] = [
    [t('summary.dates'), t('search.summary.dates', { dates: i18n.dates(stay.checkIn, stay.checkOut), nights: availability.nights })],
    [t('summary.guests'), guestsText(i18n, stay)],
    [t('summary.room'), `${props.resort.categories.find((c) => c.id === room.categoryId)?.name ?? ''} · ${room.number}`],
    ...(offer && !soldOut
      ? ([
          [t('summary.board'), boardName(i18n, offer.boardType)],
          [t('summary.total'), money(offer.total)],
        ] as [string, string][])
      : []),
  ];
  return (
    <Dialog
      title={t('summary.title')}
      closeLabel={t('roomCard.close')}
      variant={props.variant}
      onClose={props.onClose}
      testId="booking-summary"
      footer={
        <>
          <Button variant="cta" aria-disabled="true" aria-describedby="r3d-summary-soon">{t('summary.continue')}</Button>
          <p id="r3d-summary-soon" className="r3d-room__note">{t('summary.soon')}</p>
          <Button variant="secondary" onClick={props.onClose}>{t('summary.back')}</Button>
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
      <p className="r3d-room__note">{t('summary.paymentNotice')}</p>
    </Dialog>
  );
}
