import { ROOM_STATES, type RoomState } from '@resort3d/domain';
import { useI18n } from '../../app/i18n';

const GLYPH: Record<RoomState, string> = { available: 'R$', selected: '✓', compared: '1', dimmed: '–', unavailable: '×' };

/** C2 RoomStateLegend: the five states with the same glyphs as the markers (text is enough; glyphs aria-hidden). */
export function RoomStateLegend({ variant }: { variant: 'inline' | 'panel' }) {
  const { t } = useI18n();
  return (
    <ul aria-label={t('legend.label')} className={`r3d-legend r3d-legend--${variant}`}>
      {ROOM_STATES.map((s) => (
        <li key={s}>
          <span className={`r3d-legend__mark r3d-legend__mark--${s}`} aria-hidden="true">{GLYPH[s]}</span>
          {t(`legend.${s}`)}
        </li>
      ))}
    </ul>
  );
}
