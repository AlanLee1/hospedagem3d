import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TenantTheme } from '@resort3d/api-client';
import { applyTheme, ratio, resolveTheme, themeVariables } from '../src';

const examples = resolve(import.meta.dirname, '../../../contracts/design-tokens/examples');
const read = <T>(f: string) => JSON.parse(readFileSync(resolve(examples, f), 'utf8')) as T;

describe('tenant theme fallback = C1 fixtures (.expected.json)', () => {
  for (const name of ['tenant-theme.valid', 'tenant-theme.bad-contrast']) {
    it(name, () => {
      const theme = read<TenantTheme>(`${name}.json`);
      const { file: _f, schemaValid: _v, schemaErrors: _e, ...expected } = read<Record<string, unknown>>(`${name}.expected.json`);
      expect(resolveTheme(theme)).toEqual(expected);
    });
  }

  it('effective colours always pass 4.5:1 (property over a sweep of bad inputs)', () => {
    for (const primary of ['#FFFFFF', '#FFFF00', '#7FD1B9', '#00FF00', '#AAAAAA', '#0E3B2E']) {
      for (const accent of ['#E9B949', '#FFC0CB', '#C8662B', '#000000']) {
        const r = resolveTheme({ brand: { primary, accent } });
        expect(ratio(r.effective['color.brand.primary'], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
        expect(ratio(r.effective['color.brand.primary'], '#F4EFE6')).toBeGreaterThanOrEqual(4.5);
        expect(ratio(r.effective['color.action.cta'], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('applyTheme', () => {
  it('sets only the overridable properties with effective colours and font fallbacks', () => {
    const theme = read<TenantTheme>('tenant-theme.bad-contrast.json');
    const vars = themeVariables(theme);
    expect(vars).toMatchObject({
      '--color-brand-primary': '#227A64',
      '--color-action-primary': '#227A64',
      '--color-action-cta': '#95710F',
      '--color-action-cta-hover': '#806009',
      '--color-brand-accent': '#E9B949',
      '--radius-scale': '1.5',
    });
    expect(vars['--font-display']).toBe('Fraunces, Georgia, serif');
    expect(Object.keys(vars).every((k) => /^--(color-(brand|action)-|font-|radius-scale)/.test(k))).toBe(true);
    const el = document.createElement('div');
    const remove = applyTheme(el, { ...theme, font: { display: 'Playfair Display', body: 'Inter' } });
    expect(el.style.getPropertyValue('--font-display')).toBe('"Playfair Display", Georgia, serif');
    expect(el.style.getPropertyValue('--font-body')).toBe('Inter, system-ui, sans-serif');
    remove();
    expect(el.style.getPropertyValue('--color-brand-primary')).toBe('');
  });
});
