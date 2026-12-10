import { useEffect, useId, useState } from 'react';
import type { PublicResort, SceneManifest } from '@resort3d/api-client';
import { BOARD_TYPES, isPriceInverted, toggleValue, VIEW_TYPES, type Filters } from '@resort3d/domain';
import { useI18n } from '../../app/i18n';
import { boardName, floorName, viewName } from '../explore/labels';

const PRIORITY_POIS = ['water-park', 'kids-club', 'pool'];

export interface FilterData {
  resort: PublicResort;
  manifest: SceneManifest;
  nearThresholdMinutes: number | null;
}

function Group<T extends string | number>(props: { legend: string; hint?: string | null; options: readonly { value: T; label: string }[]; selected: readonly T[]; onToggle: (v: T) => void }) {
  return (
    <fieldset className="r3d-filtergroup">
      <legend>{props.legend}</legend>
      {props.hint ? <p className="r3d-filtergroup__hint">{props.hint}</p> : null}
      <div className="r3d-filtergroup__chips">
        {props.options.map((o) => {
          const on = props.selected.includes(o.value);
          return (
            <button key={o.value} type="button" className="r3d-chip" aria-pressed={on} onClick={() => props.onToggle(o.value)}>
              {on ? <span aria-hidden="true">✓ </span> : null}
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function priceValue(text: string): number | null {
  const digits = text.replace(/\D/g, '').slice(0, 7);
  return digits ? Number(digits) : null;
}

/** Two numeric fields. `live` (sheet draft) reports while typing; else on blur or Enter. */
export const PRICE_ERROR_ID = 'r3d-price-error';

function PriceFields({ filters, live, onChange, onInverted }: { filters: Filters; live: boolean; onChange: (f: Filters) => void; onInverted?: (inverted: boolean) => void }) {
  const { t } = useI18n();
  const id = useId();
  const [min, setMin] = useState(filters.priceMin?.toString() ?? '');
  const [max, setMax] = useState(filters.priceMax?.toString() ?? '');
  // Outside changes (chip removed, "clear", back button) reset the fields.
  useEffect(() => setMin((s) => (priceValue(s) === filters.priceMin ? s : (filters.priceMin?.toString() ?? ''))), [filters.priceMin]);
  useEffect(() => setMax((s) => (priceValue(s) === filters.priceMax ? s : (filters.priceMax?.toString() ?? ''))), [filters.priceMax]);
  const inverted = isPriceInverted(priceValue(min), priceValue(max));
  useEffect(() => onInverted?.(inverted), [inverted, onInverted]);
  const commit = (nextMin: string, nextMax: string) => {
    const priceMin = priceValue(nextMin);
    const priceMax = priceValue(nextMax);
    if (!isPriceInverted(priceMin, priceMax) && (priceMin !== filters.priceMin || priceMax !== filters.priceMax)) onChange({ ...filters, priceMin, priceMax });
  };
  const field = (key: 'filters.priceMin' | 'filters.priceMax', value: string, set: (v: string) => void) => (
    <label className="r3d-field">
      <span>{t(key)}</span>
      <input
        type="text"
        inputMode="numeric"
        value={value}
        aria-invalid={inverted || undefined}
        aria-describedby={inverted ? PRICE_ERROR_ID : `${id}-hint`}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, 7);
          set(next);
          if (live) commit(key === 'filters.priceMin' ? next : min, key === 'filters.priceMax' ? next : max);
        }}
        onBlur={() => commit(min, max)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(min, max);
        }}
      />
    </label>
  );
  return (
    <fieldset className="r3d-filtergroup">
      <legend>{t('filters.price')}</legend>
      <div className="r3d-filtergroup__price">
        {field('filters.priceMin', min, setMin)}
        {field('filters.priceMax', max, setMax)}
      </div>
      <p id={`${id}-hint`} className="r3d-filtergroup__hint">{t('filters.priceHint')}</p>
      {inverted ? <p id={PRICE_ERROR_ID} className="r3d-error">! {t('filters.priceInverted')}</p> : null}
    </fieldset>
  );
}

/** Groups of the C2 FilterPanel, with options from the data only (family first). */
export function FilterFields({ data, filters, live, onChange, onPriceInverted }: { data: FilterData; filters: Filters; live: boolean; onChange: (f: Filters) => void; onPriceInverted?: (inverted: boolean) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { resort, manifest } = data;
  const rank = (type: string) => {
    const i = PRIORITY_POIS.indexOf(type);
    return i === -1 ? PRIORITY_POIS.length : i;
  };
  const pois = [...resort.pois].sort((a, b) => rank(a.type) - rank(b.type)).map((p) => ({ value: p.id, label: p.label }));
  const floors = [...new Set(manifest.buildings.flatMap((b) => b.floors.map((f) => f.level)))].sort((a, b) => a - b).map((level) => ({ value: level, label: floorName(i18n, level) }));
  const views = VIEW_TYPES.filter((v) => resort.categories.some((c) => c.view === v)).map((v) => ({ value: v, label: viewName(i18n, v) }));
  const boards = resort.bookingEngine.boardTypesSupported
    ? BOARD_TYPES.filter((b) => resort.categories.some((c) => c.boardTypes.includes(b))).map((b) => ({ value: b, label: boardName(i18n, b) }))
    : [];
  const categories = resort.categories.map((c) => ({ value: c.id, label: c.name }));
  const toggle = (key: 'near' | 'floors' | 'views' | 'boardTypes' | 'categoryIds', value: string | number) =>
    onChange({ ...filters, [key]: toggleValue<string | number>(filters[key], value) });
  return (
    <>
      <PriceFields filters={filters} live={live} onChange={onChange} onInverted={onPriceInverted} />
      <Group
        legend={t('filters.near')}
        hint={data.nearThresholdMinutes === null ? null : t('filters.nearHint', { minutes: data.nearThresholdMinutes })}
        options={pois}
        selected={filters.near}
        onToggle={(v) => toggle('near', v)}
      />
      <fieldset className="r3d-filtergroup">
        <legend>{t('filters.features')}</legend>
        <div className="r3d-filtergroup__chips">
          {(['accessible', 'petFriendly'] as const).map((key) => (
            <button key={key} type="button" className="r3d-chip" aria-pressed={filters[key]} onClick={() => onChange({ ...filters, [key]: !filters[key] })}>
              {filters[key] ? <span aria-hidden="true">✓ </span> : null}
              {t(`filters.${key}`)}
            </button>
          ))}
        </div>
      </fieldset>
      {floors.length > 1 ? <Group legend={t('filters.floor')} options={floors} selected={filters.floors} onToggle={(v) => toggle('floors', v)} /> : null}
      {views.length > 1 ? <Group legend={t('filters.view')} options={views} selected={filters.views} onToggle={(v) => toggle('views', v)} /> : null}
      {boards.length > 1 ? <Group legend={t('filters.board')} options={boards} selected={filters.boardTypes} onToggle={(v) => toggle('boardTypes', v)} /> : null}
      {categories.length > 1 ? <Group legend={t('filters.category')} options={categories} selected={filters.categoryIds} onToggle={(v) => toggle('categoryIds', v)} /> : null}
    </>
  );
}
