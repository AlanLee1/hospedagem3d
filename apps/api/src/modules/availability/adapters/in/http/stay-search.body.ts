import { IssueCollector } from '../../../../../shared/kernel/index.js';
import type { StaySearchInput } from '../../../domain/stay-search.js';

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Shape check of the request body (C3 `StaySearch`): types and unknown fields.
 * Business rules (dates, ages, ranges) are enforced by the domain afterwards.
 */
export function parseStaySearchBody(body: unknown): StaySearchInput {
  const issues = new IssueCollector();
  const unknownFields = (obj: Json, allowed: string[], base: string) => {
    for (const key of Object.keys(obj)) {
      if (!allowed.includes(key)) issues.add('FIELD_UNKNOWN', `Campo não permitido: "${key}".`, `${base}/${key}`);
    }
  };
  const string = (obj: Json, key: string, base: string, required: boolean) => {
    const v = obj[key];
    if (v === undefined) {
      if (required) issues.add('FIELD_REQUIRED', `Campo obrigatório: "${key}".`, `${base}/${key}`);
      return;
    }
    if (typeof v !== 'string') issues.add('TYPE_STRING', `"${key}" deve ser texto.`, `${base}/${key}`);
  };
  const array = (obj: Json, key: string, base: string, item: 'string' | 'number') => {
    const v = obj[key];
    if (v === undefined) return;
    if (!Array.isArray(v)) return issues.add('TYPE_ARRAY', `"${key}" deve ser uma lista.`, `${base}/${key}`);
    v.forEach((x, i) => {
      if (typeof x !== item) issues.add(item === 'string' ? 'TYPE_STRING' : 'TYPE_NUMBER', `Item deve ser ${item === 'string' ? 'texto' : 'número'}.`, `${base}/${key}/${i}`);
    });
  };
  const boolean = (obj: Json, key: string, base: string) => {
    if (obj[key] !== undefined && typeof obj[key] !== 'boolean') issues.add('TYPE_BOOLEAN', `"${key}" deve ser true ou false.`, `${base}/${key}`);
  };
  const number = (obj: Json, key: string, base: string, required: boolean) => {
    const v = obj[key];
    if (v === undefined) {
      if (required) issues.add('FIELD_REQUIRED', `Campo obrigatório: "${key}".`, `${base}/${key}`);
      return;
    }
    if (typeof v !== 'number') issues.add('TYPE_NUMBER', `"${key}" deve ser número.`, `${base}/${key}`);
  };

  if (!isObject(body)) {
    issues.add('BODY_INVALID', 'O corpo deve ser um objeto JSON.', '');
    issues.throwIfAny();
  }
  const root = body as Json;
  unknownFields(root, ['checkIn', 'checkOut', 'occupancy', 'filters'], '');
  string(root, 'checkIn', '', true);
  string(root, 'checkOut', '', true);
  if (!isObject(root.occupancy)) {
    issues.add(root.occupancy === undefined ? 'FIELD_REQUIRED' : 'TYPE_OBJECT', 'Campo "occupancy" deve ser um objeto.', '/occupancy');
  } else {
    unknownFields(root.occupancy, ['adults', 'childrenAges'], '/occupancy');
    number(root.occupancy, 'adults', '/occupancy', true);
    array(root.occupancy, 'childrenAges', '/occupancy', 'number');
  }
  if (root.filters !== undefined) {
    if (!isObject(root.filters)) {
      issues.add('TYPE_OBJECT', 'Campo "filters" deve ser um objeto.', '/filters');
    } else {
      const f = root.filters;
      unknownFields(f, ['categoryIds', 'views', 'near', 'boardTypes', 'accessible', 'petFriendly', 'floors', 'priceRange'], '/filters');
      for (const key of ['categoryIds', 'views', 'near', 'boardTypes']) array(f, key, '/filters', 'string');
      array(f, 'floors', '/filters', 'number');
      boolean(f, 'accessible', '/filters');
      boolean(f, 'petFriendly', '/filters');
      if (f.priceRange !== undefined) {
        if (!isObject(f.priceRange)) issues.add('TYPE_OBJECT', '"priceRange" deve ser um objeto.', '/filters/priceRange');
        else {
          unknownFields(f.priceRange, ['min', 'max'], '/filters/priceRange');
          number(f.priceRange, 'min', '/filters/priceRange', false);
          number(f.priceRange, 'max', '/filters/priceRange', false);
        }
      }
    }
  }
  issues.throwIfAny();
  return root as unknown as StaySearchInput;
}
