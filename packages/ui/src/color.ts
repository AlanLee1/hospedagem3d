/**
 * WCAG 2.x contrast and OKLCH lightness shift. Line-by-line port of the C1 normative reference
 * docs/design/tools/contrast.py (same constants, same rounding), so Backend, Frontend and the
 * .expected.json fixtures agree on every effective colour.
 */
export const WHITE = '#FFFFFF';
export const MIN_TEXT = 4.5;
export const L_STEP = 0.02;
export const HOVER_DELTA = 0.06;
export const MAX_STEPS = 50;

function hexToRgb(h: string): [number, number, number] {
  const s = h.replace(/^#/, '').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as [number, number, number];
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function luminance(h: string): number {
  const [r, g, b] = hexToRgb(h).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Truncated to 2 decimals (4.499 never becomes 4.5). */
export function ratio(a: string, b: string): number {
  return Math.floor(contrast(a, b) * 100) / 100;
}

const cbrt = (x: number) => Math.sign(x) * Math.abs(x) ** (1 / 3);

function srgbToOklab(h: string): [number, number, number] {
  const [r, g, b] = hexToRgb(h).map(lin) as [number, number, number];
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const toDegrees = (rad: number) => (rad * 180) / Math.PI;
const toRadians = (deg: number) => (deg * Math.PI) / 180;

export function toOklch(h: string): [number, number, number] {
  const [L, a, b] = srgbToOklab(h);
  return [L, Math.hypot(a, b), ((toDegrees(Math.atan2(b, a)) % 360) + 360) % 360];
}

/** Python's round(): half to even. */
function roundHalfEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

function enc(c: number): number {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return roundHalfEven(Math.min(1, Math.max(0, v)) * 255);
}

/** To sRGB hex; out of gamut → reduce chroma 5% at a time (keeps L and hue). */
export function fromOklch(L: number, C: number, H: number): string {
  const l = Math.min(1, Math.max(0, L));
  let chroma = C;
  let rgb: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 40; i++) {
    rgb = oklabToLinear(l, chroma * Math.cos(toRadians(H)), chroma * Math.sin(toRadians(H)));
    if (rgb.every((x) => x >= -1e-4 && x <= 1 + 1e-4)) break;
    chroma *= 0.95;
  }
  return `#${rgb.map((x) => enc(x).toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

export function shiftLightness(h: string, delta: number): string {
  const [L, C, H] = toOklch(h);
  return fromOklch(L + delta, C, H);
}

/** Steps of 2% L (OKLCH) until `color` reaches `minimum` against `other`; darkens on light backgrounds. */
export function fixAgainst(color: string, other: string, minimum = MIN_TEXT): { color: string; steps: number } {
  if (ratio(color, other) >= minimum) return { color: color.toUpperCase(), steps: 0 };
  const direction = luminance(other) > 0.18 ? -1 : 1;
  const [L, C, H] = toOklch(color);
  for (let step = 1; step <= MAX_STEPS; step++) {
    const cand = fromOklch(L + direction * L_STEP * step, C, H);
    if (ratio(cand, other) >= minimum) return { color: cand, steps: step };
  }
  throw new Error(`sem par acessível para ${color} contra ${other}`);
}
