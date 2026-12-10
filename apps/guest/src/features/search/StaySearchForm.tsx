import { useId, useRef, useState, type FormEvent } from 'react';
import type { Problem } from '@resort3d/api-client';
import { LIMITS, nightsBetween, validateStay, type Stay, type StayDraft, type StayErrors } from '@resort3d/domain';
import { Button, Dialog } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';
import { GuestPicker } from './GuestPicker';

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const FIELD_OF_POINTER: Record<string, keyof StayErrors> = { checkIn: 'checkIn', checkOut: 'checkOut', occupancy: 'childrenAges' };

/** C2 StaySearchForm: sheet on sm/md, popover on lg+. Writes nothing itself; `onSubmit` goes to the URL. */
export function StaySearchForm(props: {
  stay: Stay | null;
  today: string;
  variant: 'sheet' | 'popover';
  loading: boolean;
  /** C3 400 of the last search: shown on the field named by `pointer`. */
  problem: Problem | null;
  onSubmit: (stay: Stay) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<StayDraft>(() => ({
    checkIn: props.stay?.checkIn ?? '',
    checkOut: props.stay?.checkOut ?? '',
    adults: props.stay?.adults ?? 2,
    childrenAges: props.stay?.childrenAges ?? [],
  }));
  const [errors, setErrors] = useState<StayErrors>({});
  const nights = nightsBetween(draft.checkIn, draft.checkOut);

  const serverFields = new Set((props.problem?.errors ?? []).map((e) => FIELD_OF_POINTER[e.pointer.split('/')[1] ?? '']));
  const message = (field: keyof StayErrors) => {
    const code = errors[field];
    if (code) return t(`search.error.${code}`, { n: LIMITS.maxNights });
    return serverFields.has(field) ? t('search.error.generic') : null;
  };
  const generic = props.problem && ![...serverFields].some(Boolean) ? t('search.error.generic') : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateStay(draft, props.today);
    setErrors(found);
    if (Object.keys(found).length) {
      // The attributes are on screen after this render.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    props.onSubmit({ checkIn: draft.checkIn, checkOut: draft.checkOut, adults: draft.adults, childrenAges: draft.childrenAges as number[] });
  };

  const date = (field: 'checkIn' | 'checkOut', min: string) => {
    const error = message(field);
    return (
      <label className="r3d-field">
        <span>{t(`search.form.${field}`)}</span>
        <input
          type="date"
          value={draft[field]}
          min={min}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-${field}` : undefined}
          onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
        />
        {error ? <span id={`${id}-${field}`} className="r3d-error">! {error}</span> : null}
      </label>
    );
  };

  return (
    <Dialog title={t('search.form.title')} closeLabel={t('search.form.close')} variant={props.variant} onClose={props.onClose} testId="search-form">
      <form ref={form} className="r3d-searchform" onSubmit={submit} noValidate>
        <div className="r3d-searchform__dates">
          {date('checkIn', props.today)}
          {date('checkOut', draft.checkIn ? addDays(draft.checkIn, 1) : addDays(props.today, 1))}
        </div>
        {nights > 0 ? <p className="r3d-searchform__nights">{t('search.form.nights', { nights })}</p> : null}
        <GuestPicker
          adults={draft.adults}
          childrenAges={draft.childrenAges}
          error={message('childrenAges')}
          errorId={`${id}-ages`}
          onChange={(adults, childrenAges) => setDraft((d) => ({ ...d, adults, childrenAges }))}
        />
        {generic ? <p role="alert" className="r3d-error">! {generic}</p> : null}
        <Button type="submit" variant={props.variant === 'sheet' ? 'cta' : 'primary'} loading={props.loading}>{t('search.form.submit')}</Button>
      </form>
    </Dialog>
  );
}
