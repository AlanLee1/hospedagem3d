import type { TenantTheme } from '@resort3d/api-client';
import { fixAgainst, HOVER_DELTA, ratio, shiftLightness, WHITE } from './color';
import { cssVarName, tokenValue } from './tokens';

export type ThemeWarningCode = 'THEME_PRIMARY_CONTRAST' | 'THEME_ACCENT_CONTRAST';

/** Same shape as contracts/design-tokens/examples/*.expected.json (minus file/schema fields). */
export interface ResolvedTheme {
  input: { primary: string; accent: string };
  contrastInput: { primaryVsWhite: number; primaryOnSurfaceBase: number; accentVsWhite: number };
  effective: {
    'color.brand.primary': string;
    'color.action.primary': string;
    'color.brand.accent': string;
    'color.action.cta': string;
    'color.action.cta-hover': string;
  };
  contrastEffective: { primaryVsWhite: number; primaryOnSurfaceBase: number; ctaVsWhite: number; ctaHoverVsWhite: number };
  steps: { primary: number; cta: number };
  ctaSource: 'token base color.action.cta' | 'derivado de brand.accent';
  status: 'ok' | 'fallback-applied';
  warnings: Array<{ code: ThemeWarningCode; field: 'brand.primary' | 'brand.accent'; message: string }>;
}

const tok = (path: string) => String(tokenValue(path)).toUpperCase();

/** C1 x-contrast-rule (resolve_theme in docs/design/tools/contrast.py). */
export function resolveTheme(theme: Pick<TenantTheme, 'brand'>): ResolvedTheme {
  const surface = tok('color.surface.base');
  const primary = theme.brand.primary.toUpperCase();
  const accent = theme.brand.accent.toUpperCase();
  const defaultAccent = tok('color.brand.accent');

  const p1 = fixAgainst(primary, WHITE);
  const p2 = fixAgainst(p1.color, surface);
  const pEff = p2.color;
  const pSteps = p1.steps + p2.steps;

  let cta: string;
  let cSteps = 0;
  let ctaSource: ResolvedTheme['ctaSource'];
  let hover: string;
  if (accent === defaultAccent) {
    cta = tok('color.action.cta');
    ctaSource = 'token base color.action.cta';
    hover = tok('color.action.cta-hover');
  } else {
    const fixed = fixAgainst(accent, WHITE);
    cta = fixed.color;
    cSteps = fixed.steps;
    ctaSource = 'derivado de brand.accent';
    hover = shiftLightness(cta, -HOVER_DELTA);
  }

  const warnings: ResolvedTheme['warnings'] = [];
  if (pSteps) {
    warnings.push({
      code: 'THEME_PRIMARY_CONTRAST',
      field: 'brand.primary',
      message:
        `A cor principal ${primary} tem contraste ${ratio(primary, WHITE)}:1 com texto branco e ` +
        `${ratio(primary, surface)}:1 sobre o fundo. Usaremos ${pEff} (${ratio(pEff, WHITE)}:1 e ` +
        `${ratio(pEff, surface)}:1).`,
    });
  }
  if (cSteps) {
    warnings.push({
      code: 'THEME_ACCENT_CONTRAST',
      field: 'brand.accent',
      message:
        `A cor de destaque ${accent} tem contraste ${ratio(accent, WHITE)}:1 com texto branco. ` +
        `Os botões de ação usarão ${cta} (${ratio(cta, WHITE)}:1). A cor original segue em ilustrações.`,
    });
  }
  return {
    input: { primary, accent },
    contrastInput: { primaryVsWhite: ratio(primary, WHITE), primaryOnSurfaceBase: ratio(primary, surface), accentVsWhite: ratio(accent, WHITE) },
    effective: {
      'color.brand.primary': pEff,
      'color.action.primary': pEff,
      'color.brand.accent': accent,
      'color.action.cta': cta,
      'color.action.cta-hover': hover,
    },
    contrastEffective: {
      primaryVsWhite: ratio(pEff, WHITE),
      primaryOnSurfaceBase: ratio(pEff, surface),
      ctaVsWhite: ratio(cta, WHITE),
      ctaHoverVsWhite: ratio(hover, WHITE),
    },
    steps: { primary: pSteps, cta: cSteps },
    ctaSource,
    status: warnings.length ? 'fallback-applied' : 'ok',
    warnings,
  };
}

const fontStack = (family: string, fallbackPath: string) => {
  const fallback = (tokenValue(fallbackPath) as string[]).slice(1).join(', ');
  return `${/\s/.test(family) ? `"${family}"` : family}, ${fallback}`;
};

/** CSS custom properties the tenant may override (C1: brand, fonts, radius scale), with effective colours. */
export function themeVariables(theme: TenantTheme): Record<string, string> {
  const resolved = resolveTheme(theme);
  const vars: Record<string, string> = {};
  for (const [path, value] of Object.entries(resolved.effective)) vars[cssVarName(path)] = value;
  vars[cssVarName('font.display')] = fontStack(theme.font.display, 'font.display');
  vars[cssVarName('font.body')] = fontStack(theme.font.body, 'font.body');
  vars['--radius-scale'] = String(theme.radius?.scale ?? 1);
  return vars;
}

/** Applies the tenant theme on an element (usually <html>); returns a function that removes it. */
export function applyTheme(el: HTMLElement, theme: TenantTheme): () => void {
  const vars = themeVariables(theme);
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  return () => {
    for (const k of Object.keys(vars)) el.style.removeProperty(k);
  };
}
