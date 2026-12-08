import baseTokens from '../../../contracts/design-tokens/base.tokens.json';

/** C1 base tokens (W3C Design Tokens JSON), imported from the contract: never copied. */
export const tokens = baseTokens as unknown as TokenGroup;
export const TOKENS_VERSION: string = (baseTokens as { $extensions: { 'com.hotelaria.meta': { version: string } } }).$extensions['com.hotelaria.meta'].version;

interface TokenLeaf { $type: string; $value: unknown }
type TokenGroup = { [key: string]: TokenGroup | TokenLeaf | string | undefined };

const isLeaf = (n: unknown): n is TokenLeaf => typeof n === 'object' && n !== null && '$value' in n;

/** "color.brand.primary" → "--color-brand-primary". */
export const cssVarName = (path: string) => `--${path.replace(/\./g, '-')}`;

function lookup(path: string): TokenLeaf {
  let node: unknown = tokens;
  for (const part of path.split('.')) node = (node as TokenGroup)[part];
  if (!isLeaf(node)) throw new Error(`token inexistente: ${path}`);
  return node;
}

/** Resolved literal value of a token (follows {references}). */
export function tokenValue(path: string): unknown {
  const v = lookup(path).$value;
  return typeof v === 'string' && v.startsWith('{') ? tokenValue(v.slice(1, -1)) : v;
}

/** References become var() so a tenant override of the source cascades to derived tokens. */
const ref = (v: unknown): string => (typeof v === 'string' && v.startsWith('{') ? `var(${cssVarName(v.slice(1, -1))})` : String(v));

interface ShadowValue { color: string; offsetX: string; offsetY: string; blur: string; spread: string }
const shadow = (s: ShadowValue) => `${s.offsetX} ${s.offsetY} ${s.blur} ${s.spread} ${ref(s.color)}`;
const RADIUS_SCALED = new Set(['radius.sm', 'radius.md', 'radius.lg', 'radius.sheet']);

function leafToVars(path: string, leaf: TokenLeaf): Array<[string, string]> {
  const name = cssVarName(path);
  const v = leaf.$value;
  switch (leaf.$type) {
    case 'fontFamily':
      return [[name, (v as string[]).map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(', ')]];
    case 'typography': {
      const t = v as Record<string, string | number>;
      return Object.entries(t).map(([k, val]) => [`${name}-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, ref(val)]);
    }
    case 'shadow':
      return [[name, (Array.isArray(v) ? v : [v]).map((s) => shadow(s as ShadowValue)).join(', ')]];
    case 'transition': {
      const t = v as { duration: string; timingFunction: number[] };
      return [[`${name}-duration`, t.duration], [`${name}-easing`, `cubic-bezier(${t.timingFunction.join(', ')})`]];
    }
    case 'dimension':
      return [[name, RADIUS_SCALED.has(path) ? `calc(${String(v)} * var(--radius-scale))` : String(v)]];
    default:
      return [[name, ref(v)]];
  }
}

/** Every base token as a CSS custom property, in document order. */
export function baseTokenVariables(): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (node: TokenGroup, path: string[]) => {
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$') || child === undefined || typeof child === 'string') continue;
      const p = [...path, key];
      if (isLeaf(child)) for (const [k, v] of leafToVars(p.join('.'), child)) out[k] = v;
      else walk(child, p);
    }
  };
  walk(tokens, []);
  return out;
}

export function toCssBlock(selector: string, vars: Record<string, string>): string {
  return `${selector}{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}`;
}
