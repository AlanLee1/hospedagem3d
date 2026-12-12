import { DomainValidationError, type DomainIssue } from '../kernel/index.js';

/**
 * Minimal shape check for panel request bodies: types, required fields and unknown fields.
 * Business rules stay in the domain. Unknown fields are ignored, never used (tenantId in a body is
 * therefore inert); `strict: true` rejects them.
 */
export type Shape =
  | { kind: 'string'; max?: number }
  | { kind: 'number'; integer?: boolean }
  | { kind: 'boolean' }
  | { kind: 'any' }
  | { kind: 'array'; item: Shape; max: number }
  | { kind: 'record'; value: Shape }
  | { kind: 'object'; props: Record<string, Shape>; required: readonly string[]; strict?: boolean };

export const t = {
  string: (max = 2000): Shape => ({ kind: 'string', max }),
  number: (): Shape => ({ kind: 'number' }),
  integer: (): Shape => ({ kind: 'number', integer: true }),
  boolean: (): Shape => ({ kind: 'boolean' }),
  any: (): Shape => ({ kind: 'any' }),
  array: (item: Shape, max = 2000): Shape => ({ kind: 'array', item, max }),
  record: (value: Shape): Shape => ({ kind: 'record', value }),
  object: (props: Record<string, Shape>, required: readonly string[] = [], strict = false): Shape => ({ kind: 'object', props, required, strict }),
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const escapeKey = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');

function check(shape: Shape, value: unknown, pointer: string, issues: DomainIssue[]): void {
  const add = (code: string, message: string): void => void issues.push({ code, message, pointer });
  switch (shape.kind) {
    case 'any':
      return;
    case 'string':
      if (typeof value !== 'string') return add('TYPE_STRING', 'Deve ser texto.');
      if (shape.max !== undefined && value.length > shape.max) add('TOO_LONG', `No máximo ${shape.max} caracteres.`);
      return;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return add('TYPE_NUMBER', 'Deve ser número.');
      if (shape.integer && !Number.isInteger(value)) add('TYPE_INTEGER', 'Deve ser inteiro.');
      return;
    case 'boolean':
      if (typeof value !== 'boolean') add('TYPE_BOOLEAN', 'Deve ser true ou false.');
      return;
    case 'array':
      if (!Array.isArray(value)) return add('TYPE_ARRAY', 'Deve ser uma lista.');
      if (value.length > shape.max) return add('TOO_MANY_ITEMS', `No máximo ${shape.max} itens.`);
      value.forEach((item, i) => check(shape.item, item, `${pointer}/${i}`, issues));
      return;
    case 'record':
      if (!isObject(value)) return add('TYPE_OBJECT', 'Deve ser um objeto.');
      for (const [k, v] of Object.entries(value)) check(shape.value, v, `${pointer}/${escapeKey(k)}`, issues);
      return;
    case 'object': {
      if (!isObject(value)) return add('TYPE_OBJECT', 'Deve ser um objeto.');
      for (const key of shape.required) {
        if (value[key] === undefined) issues.push({ code: 'FIELD_REQUIRED', message: `Campo obrigatório: "${key}".`, pointer: `${pointer}/${key}` });
      }
      for (const [key, v] of Object.entries(value)) {
        const prop = shape.props[key];
        if (prop) {
          if (v !== undefined) check(prop, v, `${pointer}/${key}`, issues);
        } else if (shape.strict) issues.push({ code: 'FIELD_UNKNOWN', message: `Campo não permitido: "${key}".`, pointer: `${pointer}/${key}` });
      }
    }
  }
}

/** Throws one DomainValidationError with every shape problem; otherwise returns the body typed as `T`. */
export function parseBody<T>(shape: Shape, body: unknown): T {
  const issues: DomainIssue[] = [];
  check(shape, body, '', issues);
  if (issues.length > 0) throw new DomainValidationError(issues);
  return body as T;
}
