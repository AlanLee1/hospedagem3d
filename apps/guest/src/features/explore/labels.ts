import type { AvailabilitySearchResult, BoardType, RoomCategory, SceneManifestBuilding, SceneManifestFloor, SceneManifestRoom } from '@resort3d/api-client';
import { comparedPosition, isGroundFloor, isOutsideFilters, nightlyPriceOfRoom, type RoomState, type Stay } from '@resort3d/domain';
import { resolveAssetUrl, type Plan2DOptions, type Plan2DRoomView } from '@resort3d/scene';
import { config } from '../../config';
import type { I18n } from '../../app/i18n';

export function floorName(i18n: I18n, level: number): string {
  return isGroundFloor(level) ? i18n.t('floor.ground') : i18n.t('floor.level', { level });
}

/** "2 adultos, 1 criança (6)" */
export function guestsText(i18n: I18n, stay: Stay): string {
  const adults = i18n.t('search.summary.adults', { adults: stay.adults });
  if (!stay.childrenAges.length) return adults;
  const children = i18n.t('search.summary.children', { count: stay.childrenAges.length, ages: i18n.list(stay.childrenAges) });
  return i18n.t('search.summary.guests', { adults, children });
}

const BOARD_KEYS = {
  'room-only': 'boardType.roomOnly',
  breakfast: 'boardType.breakfast',
  'half-board': 'boardType.halfBoard',
  'full-board': 'boardType.fullBoard',
  'all-inclusive': 'boardType.allInclusive',
} as const;

export const boardName = (i18n: I18n, board: BoardType): string => i18n.t(BOARD_KEYS[board]);
export const viewName = (i18n: I18n, view: RoomCategory['view']): string => i18n.t(`viewType.${view}`);

export function floorShort(i18n: I18n, level: number): string {
  return isGroundFloor(level) ? i18n.t('floor.groundShort') : i18n.t('floor.levelShort', { level });
}

export interface RoomLabelContext {
  i18n: I18n;
  categories: readonly RoomCategory[];
  availability: AvailabilitySearchResult | null;
  comparedRoomIds?: readonly string[];
}

/** Texts of one room in any view (2D tile, 3D label, list): one place, same words everywhere. */
export function describeRoom(ctx: RoomLabelContext, room: SceneManifestRoom, state: RoomState): Plan2DRoomView {
  const { i18n } = ctx;
  const category = ctx.categories.find((c) => c.id === room.categoryId)?.name ?? '';
  const price = nightlyPriceOfRoom(room.categoryId, ctx.availability);
  const priceText = price ? i18n.money(price) : null;
  const base = { number: room.number, category };
  switch (state) {
    case 'unavailable':
      return { label: room.number, detail: i18n.t('room.soldOut'), ariaLabel: i18n.t('room.a11y.unavailable', base), glyph: '×' };
    case 'dimmed':
      return { label: room.number, ariaLabel: i18n.t('room.a11y.dimmed', base), glyph: '–' };
    case 'compared': {
      const position = comparedPosition(room.roomId, ctx.comparedRoomIds) ?? 1;
      return { label: room.number, detail: priceText ?? undefined, ariaLabel: i18n.t('room.a11y.compared', { ...base, position }), glyph: String(position) };
    }
    case 'selected':
      return {
        label: room.number,
        detail: priceText ?? undefined,
        // A selected room that the filters leave out stays selected and says so.
        ariaLabel: [
          priceText ? i18n.t('room.a11y.selected', { ...base, price: priceText }) : i18n.t('room.a11y.availableNoPrice', base),
          isOutsideFilters(room.roomId, ctx.availability) ? i18n.t('legend.dimmed') : null,
        ]
          .filter(Boolean)
          .join('. '),
        glyph: '✓',
      };
    default:
      return priceText
        ? { label: room.number, detail: priceText, ariaLabel: i18n.t('room.a11y.available', { ...base, price: priceText }) }
        : { label: room.number, ariaLabel: i18n.t('room.a11y.availableNoPrice', base) };
  }
}

/** `plan2d.url` of the manifest; any failure leaves the generated plan on screen. */
async function loadPlan(url: string): Promise<string | null> {
  const res = await fetch(resolveAssetUrl(url, config.assetBaseUrl));
  return res.ok ? res.text() : null;
}

export function planOptions(ctx: RoomLabelContext): Plan2DOptions {
  return {
    describeRoom: (room, state) => describeRoom(ctx, room, state),
    groupLabel: (b: SceneManifestBuilding, f: SceneManifestFloor) => ctx.i18n.t('plan.a11y', { building: b.label, floor: floorName(ctx.i18n, f.level) }),
    loadPlan,
  };
}
