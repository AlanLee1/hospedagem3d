import { LIMITS } from '@resort3d/domain';
import { useI18n } from '../../app/i18n';

function Stepper(props: { label: string; hint?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const { t } = useI18n();
  const button = (delta: 1 | -1) => {
    const off = delta < 0 ? props.value <= props.min : props.value >= props.max;
    return (
      <button
        type="button"
        className="r3d-btn r3d-btn--icon"
        aria-label={t(delta < 0 ? 'search.form.remove' : 'search.form.add', { category: props.label })}
        aria-disabled={off || undefined}
        onClick={() => (off ? undefined : props.onChange(props.value + delta))}
      >
        <span aria-hidden="true">{delta < 0 ? '−' : '+'}</span>
      </button>
    );
  };
  return (
    <div className="r3d-stepper">
      <span className="r3d-stepper__label">
        {props.label}
        {props.hint ? <small> · {props.hint}</small> : null}
      </span>
      {button(-1)}
      <output aria-live="polite" aria-label={props.label}>{props.value}</output>
      {button(1)}
    </div>
  );
}

/** C2 GuestPicker: adults, children and one age per child (none preselected). */
export function GuestPicker(props: {
  adults: number;
  childrenAges: readonly (number | null)[];
  error: string | null;
  errorId: string;
  onChange: (adults: number, childrenAges: (number | null)[]) => void;
}) {
  const { t } = useI18n();
  const ages = [...props.childrenAges];
  return (
    <fieldset className="r3d-guests">
      <legend className="r3d-sr-only">{t('search.summary.guestsField')}</legend>
      <Stepper label={t('search.form.adults')} value={props.adults} min={LIMITS.minAdults} max={LIMITS.maxAdults} onChange={(v) => props.onChange(v, ages)} />
      <Stepper
        label={t('search.form.children')}
        hint={t('search.form.childrenHint')}
        value={ages.length}
        min={0}
        max={LIMITS.maxChildren}
        onChange={(v) => props.onChange(props.adults, v > ages.length ? [...ages, null] : ages.slice(0, v))}
      />
      {ages.map((age, i) => (
        <label key={i} className="r3d-field">
          <span>{t('search.form.childAge', { n: i + 1 })}</span>
          <select
            value={age ?? ''}
            aria-invalid={(props.error !== null && age === null) || undefined}
            aria-describedby={props.error !== null && age === null ? props.errorId : undefined}
            onChange={(e) => props.onChange(props.adults, ages.map((a, j) => (j === i ? (e.target.value === '' ? null : Number(e.target.value)) : a)))}
          >
            <option value="">{t('search.form.childAgePlaceholder')}</option>
            {Array.from({ length: LIMITS.maxChildAge + 1 }, (_, n) => (
              <option key={n} value={n}>{t('search.form.childAgeOption', { age: n })}</option>
            ))}
          </select>
        </label>
      ))}
      {props.error ? <p id={props.errorId} className="r3d-error">! {props.error}</p> : null}
    </fieldset>
  );
}
