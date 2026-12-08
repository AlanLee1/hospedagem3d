import { IssueCollector } from '../../../shared/kernel/index.js';

const HEX = /^#[0-9A-Fa-f]{6}$/;
export const SURFACE_BASE = '#F4EFE6';
export const MIN_CONTRAST = 4.5;
/** C1: the SaaS default accent maps to a fixed, accessible CTA token. */
export const DEFAULT_ACCENT = '#C8662B';
export const DEFAULT_CTA = '#A9521F';

export interface ThemeProps {
  readonly tenantId: string;
  readonly version: number;
  readonly brand: { readonly primary: string; readonly accent: string };
  readonly font: { readonly display: string; readonly body: string };
  readonly logo: { readonly url: string; readonly alt: string };
  readonly radius?: { readonly scale: number };
}

export type ThemeWarningCode = 'THEME_PRIMARY_CONTRAST' | 'THEME_ACCENT_CONTRAST';

/** WCAG 2.x relative luminance contrast ratio, truncated to 2 decimals (4.499 stays 4.49), as C1 requires. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.floor(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/**
 * Tenant theme (C1). Only the fields C1 allows. Contrast is a warning, not a blocker:
 * the effective colours are derived by the Frontend/Design rule (OKLCH adjustment).
 */
export class Theme {
  private constructor(private readonly props: ThemeProps) {}

  static create(props: ThemeProps): Theme {
    const issues = new IssueCollector();
    if (!Number.isInteger(props.version) || props.version < 1) issues.add('THEME_VERSION_INVALID', 'Versão do tema deve ser inteiro ≥ 1.', '/version');
    if (!HEX.test(props.brand.primary)) issues.add('THEME_COLOR_INVALID', 'Cor principal deve ser #RRGGBB.', '/brand/primary');
    if (!HEX.test(props.brand.accent)) issues.add('THEME_COLOR_INVALID', 'Cor de destaque deve ser #RRGGBB.', '/brand/accent');
    for (const key of ['display', 'body'] as const) {
      const font = props.font[key];
      if (font.trim() === '' || font.length > 60) issues.add('THEME_FONT_INVALID', 'Fonte deve ter de 1 a 60 caracteres.', `/font/${key}`);
    }
    if (props.logo.alt.trim() === '' || props.logo.alt.length > 80) issues.add('THEME_LOGO_ALT_INVALID', 'Texto alternativo do logo: 1 a 80 caracteres.', '/logo/alt');
    if (props.radius && ![0.5, 1, 1.5].includes(props.radius.scale)) issues.add('THEME_RADIUS_INVALID', 'radius.scale deve ser 0.5, 1 ou 1.5.', '/radius/scale');
    issues.throwIfAny();
    return new Theme(structuredClone(props));
  }

  contrastWarnings(): ThemeWarningCode[] {
    const warnings: ThemeWarningCode[] = [];
    const { primary, accent } = this.props.brand;
    if (contrastRatio(primary, '#FFFFFF') < MIN_CONTRAST || contrastRatio(primary, SURFACE_BASE) < MIN_CONTRAST) warnings.push('THEME_PRIMARY_CONTRAST');
    const cta = accent.toUpperCase() === DEFAULT_ACCENT ? DEFAULT_CTA : accent;
    if (contrastRatio(cta, '#FFFFFF') < MIN_CONTRAST) warnings.push('THEME_ACCENT_CONTRAST');
    return warnings;
  }

  toJSON(): ThemeProps {
    return structuredClone(this.props);
  }
}
