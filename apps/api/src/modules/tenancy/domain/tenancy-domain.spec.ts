import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../../shared/kernel/index.js';
import { Tenant } from './tenant.js';
import { Theme, contrastRatio, type ThemeProps } from './theme.js';

const ID = '00000000-0000-4000-8000-000000000001';
const themeProps = (over: Partial<ThemeProps> = {}): ThemeProps => ({
  tenantId: ID, version: 1, brand: { primary: '#0E3B2E', accent: '#C8662B' }, font: { display: 'Fraunces', body: 'Manrope' },
  logo: { url: 'http://resort-demo.localhost/assets/logo.svg', alt: 'Resort Demo' }, radius: { scale: 1 }, ...over,
});
const codes = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues.map((i) => i.code);
    throw e;
  }
  return [];
};

describe('Theme (C1)', () => {
  it('computes WCAG contrast truncated to 2 decimals', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBe(21);
    expect(contrastRatio('#7FD1B9', '#FFFFFF')).toBe(1.79); // C1 bad-contrast example
    expect(contrastRatio('#E9B949', '#FFFFFF')).toBe(1.82);
  });
  it('warns (does not block) on low contrast', () => {
    expect(Theme.create(themeProps()).contrastWarnings()).toEqual([]);
    expect(Theme.create(themeProps({ brand: { primary: '#7FD1B9', accent: '#E9B949' } })).contrastWarnings()).toEqual(['THEME_PRIMARY_CONTRAST', 'THEME_ACCENT_CONTRAST']);
  });
  it('accepts only C1 values', () => {
    expect(codes(() => Theme.create(themeProps({ version: 0, brand: { primary: 'green', accent: '#12345' }, font: { display: '', body: 'x'.repeat(61) }, logo: { url: 'u', alt: '' }, radius: { scale: 2 } })))).toEqual([
      'THEME_VERSION_INVALID', 'THEME_COLOR_INVALID', 'THEME_COLOR_INVALID', 'THEME_FONT_INVALID', 'THEME_FONT_INVALID', 'THEME_LOGO_ALT_INVALID', 'THEME_RADIUS_INVALID',
    ]);
  });
  it('returns a defensive copy', () => {
    const t = Theme.create(themeProps());
    const json = t.toJSON() as { brand: { primary: string } };
    json.brand.primary = '#000000';
    expect(t.toJSON().brand.primary).toBe('#0E3B2E');
  });
});

describe('Tenant', () => {
  const tenant = (over = {}) => Tenant.create({ id: ID, slug: 'resort-demo', name: 'Resort Demo', status: 'active', hosts: ['resort-demo.localhost'], theme: Theme.create(themeProps()), ...over });
  it('serves its hosts, ignoring case and port', () => {
    const t = tenant();
    expect(t.isActive).toBe(true);
    expect(t.servesHost('Resort-Demo.localhost:8080')).toBe(true);
    expect(t.servesHost('resort-teste.localhost')).toBe(false);
  });
  it('rejects invalid data and a theme of another tenant', () => {
    expect(codes(() => tenant({ id: 'x', slug: 'Bad Slug', name: ' ', hosts: [], theme: Theme.create(themeProps({ tenantId: '00000000-0000-4000-8000-000000000002' })) }))).toEqual([
      'TENANT_ID_INVALID', 'TENANT_SLUG_INVALID', 'TENANT_NAME_REQUIRED', 'TENANT_HOST_REQUIRED', 'THEME_TENANT_MISMATCH',
    ]);
  });
  it('knows suspended tenants', () => {
    expect(tenant({ status: 'suspended' }).isActive).toBe(false);
  });
});
