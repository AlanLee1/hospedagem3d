import { useRef, type KeyboardEvent } from 'react';
import { useI18n } from '../../app/i18n';
import { floorName, floorShort } from './labels';

export function FloorSelector(props: {
  floors: ReadonlyArray<{ id: string; level: number; hasAvailable: boolean }>;
  value: string | null;
  onChange: (floorId: string) => void;
  showAvailability: boolean;
}) {
  const i18n = useI18n();
  const group = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = props.floors.findIndex((f) => f.id === props.value);
    const next = props.floors[(i + d + props.floors.length) % props.floors.length];
    if (next) {
      props.onChange(next.id);
      group.current?.querySelector<HTMLElement>(`[data-floor="${next.id}"]`)?.focus();
    }
  };
  return (
    <div ref={group} role="radiogroup" aria-label={i18n.t('floor.label')} className="r3d-floors" onKeyDown={onKey}>
      {props.floors.map((f) => {
        const none = props.showAvailability && !f.hasAvailable;
        const checked = f.id === props.value;
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-floor={f.id}
            aria-label={none ? `${floorName(i18n, f.level)}, ${i18n.t('floor.noneAvailable')}` : floorName(i18n, f.level)}
            className={`r3d-floor${none ? ' r3d-floor--none' : ''}`}
            onClick={() => props.onChange(f.id)}
          >
            {floorShort(i18n, f.level)}
          </button>
        );
      })}
    </div>
  );
}
