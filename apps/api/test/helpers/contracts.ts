import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import { parse } from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
export const CONTRACTS_DIR = resolve(here, '../../../../contracts');
export const contractPath = (relative: string) => resolve(CONTRACTS_DIR, relative);
export const readJson = (relative: string): unknown => JSON.parse(readFileSync(contractPath(relative), 'utf8'));

/** Contracts use relative $ids; tests register them under an absolute base so relative $refs resolve. */
const BASE = 'https://contracts.resort3d.test/';
const GUEST_ID = `${BASE}api/guest.openapi.yaml`;
const addFormats = addFormatsModule as unknown as (ajv: Ajv2020) => Ajv2020;

/** One Ajv instance with every contract registered under its $id (relative refs resolve between them). */
export function createContractsAjv(): Ajv2020 {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  for (const file of ['scene/scene-manifest.schema.json', 'design-tokens/tenant-theme.schema.json', 'analytics/events.schema.json']) {
    ajv.addSchema({ ...(readJson(file) as object), $id: `${BASE}${file}` });
  }
  const guest = parse(readFileSync(contractPath('api/guest.openapi.yaml'), 'utf8')) as Record<string, unknown>;
  ajv.addSchema({ ...guest, $id: GUEST_ID });
  return ajv;
}

export const schemaRef = (file: string) => ({ $ref: `${BASE}${file}` });

export const guestOpenApi = (): any => parse(readFileSync(contractPath('api/guest.openapi.yaml'), 'utf8'));

const escape = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');

/**
 * Validator for a documented response of C3: picks the schema of `status` (or `default`),
 * following a `$ref` to components/responses.
 */
export function responseValidator(ajv: Ajv2020, method: string, pathTemplate: string, status: number, mediaType: string): ValidateFunction {
  const doc = guestOpenApi();
  const operation = doc.paths?.[pathTemplate]?.[method.toLowerCase()];
  if (!operation) throw new Error(`Operação ${method} ${pathTemplate} não documentada no C3.`);
  const key = String(status) in operation.responses ? String(status) : 'default';
  if (!(key in operation.responses)) throw new Error(`Status ${status} não documentado em ${method} ${pathTemplate}.`);
  let pointer = `/paths/${escape(pathTemplate)}/${method.toLowerCase()}/responses/${key}`;
  let response = operation.responses[key];
  if (response.$ref) {
    pointer = (response.$ref as string).slice(1);
    response = pointer.split('/').slice(1).reduce((node: any, part: string) => node[part.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
  }
  if (!response.content?.[mediaType]) throw new Error(`Media type ${mediaType} não documentado para ${status} em ${method} ${pathTemplate}.`);
  return ajv.compile({ $ref: `${GUEST_ID}#${pointer}/content/${escape(mediaType)}/schema` });
}
