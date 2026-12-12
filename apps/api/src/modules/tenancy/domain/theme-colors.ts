import { DEFAULT_ACCENT, DEFAULT_CTA, MIN_CONTRAST, SURFACE_BASE, type ThemeWarningCode } from './theme.js';

/**
 * C1 contrast rule, line-by-line port of docs/design/tools/contrast.py (`resolve_theme`): same
 * constants and rounding, so Backend, Frontend and the `.expected.json` fixtures agree on every colour.
 */
const WHITE = '#FFFFFF';
const L_STEP = 0.02;
const HOVER_DELTA = 0.06;
const MAX_STEPS = 50;
/** Token base `color.action.cta-hover`, paired with `DEFAULT_CTA`. */
export const DEFAULT_CTA_HOVER = '#8E4318';

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255) as [number, number, number];

function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG ratio truncated to 2 decimals (4.499 never becomes 4.5). */
export function ratio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return Math.floor(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100;
}

const cbrt = (x: number) => Math.sign(x) * Math.abs(x) ** (1 / 3);

function toOklch(hex: string): [number, number, number] {
  const [r, g, b] = rgbOf(hex).map(lin) as [number, number, number];
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), (((Math.atan2(bb, a) * 180) / Math.PI) % 360 + 360) % 360];
}

/** Python's round(): half to even. */
function roundHalfEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

const encode = (c: number) => roundHalfEven(Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)) * 255);

/** Out of gamut: reduce the chroma 5% at a time (keeps lightness and hue). */
function fromOklch(L: number, C: number, H: number): string {
  const lightness = Math.min(1, Math.max(0, L));
  let chroma = C;
  let rgb: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 40; i++) {
    const a = chroma * Math.cos((H * Math.PI) / 180);
    const b = chroma * Math.sin((H * Math.PI) / 180);
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (rgb.every((x) => x >= -1e-4 && x <= 1 + 1e-4)) break;
    chroma *= 0.95;
  }
  return `#${rgb.map((x) => encode(x).toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

function shiftLightness(hex: string, delta: number): string {
  const [L, C, H] = toOklch(hex);
  return fromOklch(L + delta, C, H);
}

function fixAgainst(color: string, other: string): { color: string; steps: number } {
  if (ratio(color, other) >= MIN_CONTRAST) return { color: color.toUpperCase(), steps: 0 };
  const direction = luminance(other) > 0.18 ? -1 : 1;
  const [L, C, H] = toOklch(color);
  for (let step = 1; step <= MAX_STEPS; step++) {
    const candidate = fromOklch(L + direction * L_STEP * step, C, H);
    if (ratio(candidate, other) >= MIN_CONTRAST) return { color: candidate, steps: step };
  }
  throw new Error(`no accessible pair for ${color} against ${other}`);
}

export interface ThemeWarning {
  readonly code: ThemeWarningCode;
  readonly field: 'brand.primary' | 'brand.accent';
  readonly message: string;
}

export interface EffectiveTheme {
  /** Keys are the C1 token names; values are #RRGGBB. */
  readonly effective: Readonly<Record<'color.brand.primary' | 'color.action.primary' | 'color.brand.accent' | 'color.action.cta' | 'color.action.cta-hover', string>>;
  readonly warnings: readonly ThemeWarning[];
  readonly status: 'ok' | 'fallback-applied';
}

/** Effective colours and the warnings shown by the panel (saving never blocks on contrast). */
export function resolveEffectiveTheme(brand: { readonly primary: string; readonly accent: string }): EffectiveTheme {
  const primary = brand.primary.toUpperCase();
  const accent = brand.accent.toUpperCase();
  const first = fixAgainst(primary, WHITE);
  const second = fixAgainst(first.color, SURFACE_BASE);
  const primaryEffective = second.color;
  const primarySteps = first.steps + second.steps;

  const isDefaultAccent = accent === DEFAULT_ACCENT;
  const ctaFix = isDefaultAccent ? { color: DEFAULT_CTA, steps: 0 } : fixAgainst(accent, WHITE);
  const hover = isDefaultAccent ? DEFAULT_CTA_HOVER : shiftLightness(ctaFix.color, -HOVER_DELTA);

  const warnings: ThemeWarning[] = [];
  if (primarySteps > 0) {
    warnings.push({
      code: 'THEME_PRIMARY_CONTRAST',
      field: 'brand.primary',
      message: `A cor principal ${primary} tem contraste ${ratio(primary, WHITE)}:1 com texto branco e ${ratio(primary, SURFACE_BASE)}:1 sobre o fundo. Usaremos ${primaryEffective} (${ratio(primaryEffective, WHITE)}:1 e ${ratio(primaryEffective, SURFACE_BASE)}:1).`,
    });
  }
  if (ctaFix.steps > 0) {
    warnings.push({
      code: 'THEME_ACCENT_CONTRAST',
      field: 'brand.accent',
      message: `A cor de destaque ${accent} tem contraste ${ratio(accent, WHITE)}:1 com texto branco. Os botões de ação usarão ${ctaFix.color} (${ratio(ctaFix.color, WHITE)}:1). A cor original segue em ilustrações.`,
    });
  }
  return {
    effective: {
      'color.brand.primary': primaryEffective,
      'color.action.primary': primaryEffective,
      'color.brand.accent': accent,
      'color.action.cta': ctaFix.color,
      'color.action.cta-hover': hover,
    },
    warnings,
    status: warnings.length > 0 ? 'fallback-applied' : 'ok',
  };
}
