import { useRef, type KeyboardEvent } from 'react';
import type { ViewMode } from '@resort3d/domain';
import { useI18n } from '../../app/i18n';

export type ThreeStatus = { phase: 'idle' } | { phase: 'loading'; percent: number | null } | { phase: 'ready' } | { phase: 'error' };

/** C2 LoadProgress `progress-ring`; decorative, the progressbar below carries the value. */
function ProgressRing({ percent }: { percent: number | null }) {
  return (
    <svg className={`r3d-ring${percent === null ? ' r3d-ring--indeterminate' : ''}`} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <circle cx="10" cy="10" r="8" pathLength="100" />
      <circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray={`${percent ?? 30} 100`} />
    </svg>
  );
}

/**
 * C2 ViewModeSwitch: radiogroup; 3D shows progress while loading and is aria-disabled without WebGL.
 * Variants: `three` (sm/md: Planta, 3D, Lista) and `two` (lg+: 3D, Planta; Lista via the header link).
 */
export function ViewModeSwitch(props: {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
  threeDAvailable: boolean;
  threeStatus: ThreeStatus;
  onCancel3d: () => void;
  variant?: 'three' | 'two';
}) {
  const { t } = useI18n();
  const group = useRef<HTMLDivElement>(null);
  const modes: ViewMode[] = props.variant === 'two' ? ['3d', 'plan'] : ['plan', '3d', 'list'];
  // In `two`, view=list has no segment: keep the first enabled option reachable by Tab.
  const tabStop = modes.includes(props.value) ? props.value : (modes.find((m) => m !== '3d' || props.threeDAvailable) ?? 'plan');
  const label = (m: ViewMode) => {
    if (m === '3d' && props.threeStatus.phase === 'loading') return t('view.3dLoading', { percent: props.threeStatus.percent ?? 0 });
    if (m === 'plan') return t(props.variant === 'two' ? 'view.plan2d' : 'view.plan');
    return t(m === '3d' ? 'view.3d' : 'view.list');
  };
  const choose = (m: ViewMode) => {
    if (m === '3d' && !props.threeDAvailable) return;
    props.onChange(m);
  };
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    let i = modes.indexOf(tabStop);
    do i = (i + d + modes.length) % modes.length;
    while (modes[i] === '3d' && !props.threeDAvailable);
    choose(modes[i]!);
    group.current?.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus();
  };
  return (
    <div className="r3d-viewswitch-wrap">
      <div ref={group} role="radiogroup" aria-label={t('view.label')} className="r3d-viewswitch" onKeyDown={onKey}>
        {modes.map((m) => {
          const disabled = m === '3d' && !props.threeDAvailable;
          const checked = props.value === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={disabled || undefined}
              aria-describedby={disabled ? 'r3d-no-webgl-short' : undefined}
              aria-busy={m === '3d' && props.threeStatus.phase === 'loading' ? true : undefined}
              tabIndex={m === tabStop ? 0 : -1}
              className="r3d-viewswitch__option"
              onClick={() => choose(m)}
            >
              {disabled ? <span aria-hidden="true">× </span> : null}
              {m === '3d' && props.threeStatus.phase === 'loading' ? <ProgressRing percent={props.threeStatus.percent} /> : null}
              {label(m)}
            </button>
          );
        })}
      </div>
      {!props.threeDAvailable ? <span id="r3d-no-webgl-short" className="r3d-sr-only">{t('state.noWebgl.short')}</span> : null}
      {props.threeStatus.phase === 'loading' ? (
        <>
          <div
            className="r3d-sr-only"
            role="progressbar"
            aria-label={label('3d')}
            aria-valuemin={0}
            aria-valuemax={100}
            {...(props.threeStatus.percent === null ? {} : { 'aria-valuenow': props.threeStatus.percent })}
          >
          </div>
          <button type="button" className="r3d-btn r3d-btn--link r3d-btn--sm" onClick={props.onCancel3d}>{t('view.3dCancel')}</button>
        </>
      ) : null}
    </div>
  );
}
