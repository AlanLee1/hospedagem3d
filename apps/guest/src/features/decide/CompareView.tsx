import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { AvailabilitySearchResult, BoardType, GuestApi, PublicResort, RoomDetail, SceneManifestRoom } from '@resort3d/api-client';
import { BOARD_TYPES, compareAmounts, isSoldOut } from '@resort3d/domain';
import { Button, Dialog } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { boardName, floorName, unavailableText, viewName } from '../explore/labels';
import { offersOf, roomQueryOptions, type Offer } from './offers';

interface Row {
  key: string;
  label: string;
  cells: { text: string; note?: string }[];
  differs: boolean;
}

/** C2 CompareView: what changes between the rooms and how much more it costs. */
export function CompareView(props: {
  api: GuestApi;
  slug: string;
  resort: PublicResort;
  rooms: readonly SceneManifestRoom[];
  availability: AvailabilitySearchResult | null;
  /** Said in place of the prices while there are none: no dates, still loading or failed. */
  noPriceText: string | null;
  variant: 'modal' | 'full';
  onRemove: (roomId: string) => void;
  onBook: (roomId: string, board: BoardType) => void;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t, money, lang } = i18n;
  const { rooms, availability, resort } = props;
  const queries = useQueries({ queries: rooms.map((r) => roomQueryOptions(props.api, props.slug, r.roomId, lang)) });
  const [chosen, setChosen] = useState<BoardType | null>(null);
  const [onlyDifferences, setOnlyDifferences] = useState(false);

  const offers = rooms.map((r) => (isSoldOut(r.roomId, availability) ? [] : offersOf(availability, r.categoryId)));
  const boards = BOARD_TYPES.filter((b) => offers.some((list) => list.some((o) => o.boardType === b)));
  const offeredBy = (b: BoardType) => offers.filter((list) => list.some((o) => o.boardType === b)).length;
  // Same meal plan in every column; by default the one most of the rooms offer.
  const board = chosen && boards.includes(chosen) ? chosen : ([...boards].sort((a, b) => offeredBy(b) - offeredBy(a))[0] ?? null);
  const columns: (Offer | null)[] = offers.map((list) => list.find((o) => o.boardType === board) ?? null);
  const category = (r: SceneManifestRoom) => resort.categories.find((c) => c.id === r.categoryId);
  const missing = (i: number) =>
    isSoldOut(rooms[i]!.roomId, availability) ? unavailableText(i18n, rooms[i]!.categoryId, availability) : t('compare.boardUnavailable');

  const priceRow = (key: 'nightlyFrom' | 'total'): Row => {
    const amounts = columns.map((o) => o?.[key].amount ?? null);
    const comparison = compareAmounts(amounts);
    const cells = columns.map((offer, i) => {
      if (!offer) return { text: missing(i) };
      const text = money(offer[key]);
      const c = comparison[i];
      if (c?.kind === 'more') {
        const value = money({ amount: c.difference, currency: offer[key].currency });
        return { text, note: key === 'total' ? t('compare.moreTotal', { total: value }) : t('compare.moreNightly', { price: value }) };
      }
      // "Menor preço" / "Mesmo preço" are said once, under the nightly price.
      return c && key === 'nightlyFrom' ? { text, note: t(c.kind === 'cheapest' ? 'compare.cheapest' : 'compare.samePrice') } : { text };
    });
    return { key, label: t(key === 'total' ? 'compare.totalPrice' : 'compare.pricePerNight'), cells, differs: new Set(amounts.filter((a) => a !== null)).size > 1 };
  };

  /** A row of room facts; a missing value says so (nothing is invented). */
  const factRow = (key: string, label: string, value: (d: RoomDetail, i: number) => string | null): Row => {
    const values = queries.map((q, i) => (q.data ? (value(q.data, i) ?? t('compare.notInformed')) : null));
    const cells = values.map((v, i) => ({ text: v ?? t(queries[i]!.isError ? 'roomCard.error' : 'roomCard.loading') }));
    return { key, label, cells, differs: new Set(values.filter((v) => v !== null)).size > 1 };
  };

  const yesNo = (v: boolean | undefined) => (v === undefined ? null : t(v ? 'roomCard.yes' : 'roomCard.no'));
  const rows: Row[] = [
    ...(availability && columns.some(Boolean) ? [priceRow('nightlyFrom'), priceRow('total')] : []),
    ...(availability && board
      ? [{ key: 'board', label: t('roomCard.board'), cells: columns.map((o, i) => ({ text: o ? boardName(i18n, o.boardType) : missing(i) })), differs: !columns.every(Boolean) }]
      : []),
    factRow('capacity', t('roomCard.capacity'), (_, i) => {
      const c = category(rooms[i]!);
      return c ? t('roomCard.capacityValue', { count: c.maxGuests }) : null;
    }),
    factRow('area', t('roomCard.area'), (d) => (d.areaM2 === undefined ? null : t('roomCard.areaValue', { n: d.areaM2 }))),
    factRow('view', t('roomCard.view'), (d) => viewName(i18n, d.view)),
    factRow('floor', t('roomCard.floor'), (d) => floorName(i18n, d.floorLevel)),
    ...resort.pois
      .filter((p) => queries.some((q) => q.data?.walkingMinutes[p.id] !== undefined))
      .map((p) => factRow(p.id, p.label, (d) => (d.walkingMinutes[p.id] === undefined ? null : `${d.walkingMinutes[p.id]} min`))),
    factRow('accessible', t('compare.accessible'), (d) => yesNo(d.accessible)),
    factRow('pet', t('compare.petFriendly'), (d) => yesNo(d.petFriendly)),
  ];
  const visible = onlyDifferences ? rows.filter((r) => r.differs) : rows;

  return (
    <Dialog title={t('compare.title')} closeLabel={t('compare.close')} variant={props.variant} onClose={props.onClose} testId="compare-view">
      <div className="r3d-compare__tools">
        {boards.length ? (
          <label className="r3d-field">
            <span>{t('roomCard.board')}</span>
            <select value={board ?? ''} onChange={(e) => setChosen(e.target.value as BoardType)}>
              {boards.map((b) => (
                <option key={b} value={b}>{boardName(i18n, b)}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="r3d-compare__toggle">
          <input type="checkbox" checked={onlyDifferences} onChange={(e) => setOnlyDifferences(e.target.checked)} />
          {t('compare.onlyDifferences')}
        </label>
      </div>
      {availability ? null : <p role="status">{props.noPriceText}</p>}
      {availability?.stale ? <p className="r3d-room__note">{t('state.offline.priceMayChange')}</p> : null}
      <div className="r3d-compare__scroll" role="region" aria-label={t('compare.title')} tabIndex={0}>
        <table className="r3d-compare">
          <caption className="r3d-sr-only">{t('compare.title')}</caption>
          <thead>
            <tr>
              <td />
              {rooms.map((r) => (
                <th key={r.roomId} scope="col">
                  <div className="r3d-card__photo" aria-hidden="true">{t('list.photoPlaceholder')}</div>
                  <span className="r3d-compare__number">{r.number}</span>
                  <span>{category(r)?.name}</span>
                  <button type="button" className="r3d-btn r3d-btn--icon" aria-label={t('compare.removeA11y', { number: r.number })} onClick={() => props.onRemove(r.roomId)}>
                    <span aria-hidden="true">×</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.key} data-differs={row.differs || undefined} data-row={row.key}>
                <th scope="row">
                  {row.label}
                  {row.differs ? <small> {t('compare.differs')}</small> : null}
                </th>
                {row.cells.map((cell, i) => (
                  <td key={rooms[i]!.roomId}>
                    {cell.text}
                    {cell.note ? <span className="r3d-compare__chip">{cell.note}</span> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {availability ? (
            <tfoot>
              <tr>
                <td />
                {rooms.map((r, i) => (
                  <td key={r.roomId}>
                    {columns[i] ? (
                      <Button variant="cta" size="sm" aria-label={`${t('roomCard.book')} · ${r.number}`} onClick={() => props.onBook(r.roomId, columns[i]!.boardType)}>
                        {t('roomCard.book')}
                      </Button>
                    ) : null}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </Dialog>
  );
}
