import { useId } from 'react';
import { MAX_COMPARED } from '@resort3d/domain';
import { useI18n } from '../../app/i18n';

/** "Comparar" / "Tirar da comparação"; with three rooms the others explain why they are off. */
export function CompareButton(props: { roomId: string; number?: string; compared: readonly string[]; onToggle: (roomId: string) => void; variant?: 'secondary' | 'link' }) {
  const { t } = useI18n();
  const id = useId();
  const on = props.compared.includes(props.roomId);
  const full = !on && props.compared.length >= MAX_COMPARED;
  const text = t(on ? 'compare.remove' : 'compare.add');
  return (
    <>
      <button
        type="button"
        className={`r3d-btn r3d-btn--${props.variant ?? 'secondary'} r3d-btn--sm`}
        aria-pressed={on}
        aria-label={props.number ? `${text} · ${props.number}` : undefined}
        aria-disabled={full || undefined}
        aria-describedby={full ? id : undefined}
        title={full ? t('compare.full') : undefined}
        onClick={() => (full ? undefined : props.onToggle(props.roomId))}
      >
        {text}
      </button>
      {full ? <span id={id} className="r3d-sr-only">{t('compare.full')}</span> : null}
    </>
  );
}
