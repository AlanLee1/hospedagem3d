import { IssueCollector } from '../../../../../shared/kernel/index.js';
import type { HandoffInput } from '../../../domain/handoff-selection.js';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Shape check of the C3 `HandoffRequest` body: types and unknown fields (a price or a tenant
 * in the body is rejected, never ignored). Business rules belong to the domain.
 * `search.filters` is accepted because the client sends the search it already made, but it is not used.
 */
export function parseHandoffBody(body: unknown): HandoffInput {
  const issues = new IssueCollector();
  const unknown = (obj: Json, allowed: string[], base: string) => {
    for (const key of Object.keys(obj)) if (!allowed.includes(key)) issues.add('FIELD_UNKNOWN', `Campo não permitido: "${key}".`, `${base}/${key}`);
  };
  const object = (parent: Json, key: string, base: string): Json | undefined => {
    const v = parent[key];
    if (isObject(v)) return v;
    issues.add(v === undefined ? 'FIELD_REQUIRED' : 'TYPE_OBJECT', `Campo "${key}" deve ser um objeto.`, `${base}/${key}`);
    return undefined;
  };
  const text = (obj: Json, key: string, base: string, required: boolean) => {
    const v = obj[key];
    if (v === undefined) {
      if (required) issues.add('FIELD_REQUIRED', `Campo obrigatório: "${key}".`, `${base}/${key}`);
    } else if (typeof v !== 'string') issues.add('TYPE_STRING', `"${key}" deve ser texto.`, `${base}/${key}`);
  };

  if (!isObject(body)) {
    issues.add('BODY_INVALID', 'O corpo deve ser um objeto JSON.', '');
    issues.throwIfAny();
  }
  const root = body as Json;
  unknown(root, ['selection', 'search'], '');
  const selection = object(root, 'selection', '');
  if (selection) {
    unknown(selection, ['categoryId', 'boardType', 'roomId'], '/selection');
    text(selection, 'categoryId', '/selection', true);
    text(selection, 'boardType', '/selection', true);
    text(selection, 'roomId', '/selection', false);
  }
  const search = object(root, 'search', '');
  if (search) {
    unknown(search, ['checkIn', 'checkOut', 'occupancy', 'filters'], '/search');
    text(search, 'checkIn', '/search', true);
    text(search, 'checkOut', '/search', true);
    if (search.filters !== undefined && !isObject(search.filters)) issues.add('TYPE_OBJECT', '"filters" deve ser um objeto.', '/search/filters');
    const occupancy = object(search, 'occupancy', '/search');
    if (occupancy) {
      unknown(occupancy, ['adults', 'childrenAges'], '/search/occupancy');
      if (typeof occupancy.adults !== 'number') issues.add(occupancy.adults === undefined ? 'FIELD_REQUIRED' : 'TYPE_NUMBER', '"adults" deve ser número.', '/search/occupancy/adults');
      const ages = occupancy.childrenAges;
      if (ages !== undefined && (!Array.isArray(ages) || ages.some((a) => typeof a !== 'number'))) {
        issues.add('TYPE_ARRAY', '"childrenAges" deve ser uma lista de números.', '/search/occupancy/childrenAges');
      }
    }
  }
  issues.throwIfAny();
  const { checkIn, checkOut, occupancy } = root.search as Json;
  return { selection: root.selection, search: { checkIn, checkOut, occupancy } } as unknown as HandoffInput;
}
