/**
 * Contract validation for tests (Node only): validates payloads against the OpenAPI component
 * schemas and the C5 scene manifest schema, resolving the external $refs between contract files.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const CONTRACTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../../contracts');
export const contractsDir = CONTRACTS;
const BASE = 'file:///contracts/';

function readJson(rel: string): Record<string, unknown> {
  const doc = JSON.parse(readFileSync(resolve(CONTRACTS, rel), 'utf8')) as Record<string, unknown>;
  delete doc.$id;
  return doc;
}

export function createContractValidator() {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  (addFormats as unknown as (a: Ajv2020) => void)(ajv);
  const openapi = parse(readFileSync(resolve(CONTRACTS, 'api/guest.openapi.yaml'), 'utf8')) as Record<string, unknown>;
  ajv.addSchema(openapi, `${BASE}api/guest.openapi.yaml`);
  for (const rel of ['scene/scene-manifest.schema.json', 'design-tokens/tenant-theme.schema.json', 'analytics/events.schema.json']) {
    ajv.addSchema(readJson(rel), `${BASE}${rel}`);
  }
  const cache = new Map<string, ValidateFunction>();
  const get = (ref: string): ValidateFunction => {
    let fn = cache.get(ref);
    if (!fn) {
      fn = ajv.getSchema(ref);
      if (!fn) throw new Error(`schema não encontrado: ${ref}`);
      cache.set(ref, fn);
    }
    return fn;
  };
  const check = (ref: string, data: unknown): string[] => {
    const fn = get(ref);
    return fn(data) ? [] : (fn.errors ?? []).map((e) => `${e.instancePath} ${e.message ?? ''}`);
  };
  return {
    /** Errors of `data` against `#/components/schemas/<name>` of guest.openapi.yaml (empty = valid). */
    component: (name: string, data: unknown) => check(`${BASE}api/guest.openapi.yaml#/components/schemas/${name}`, data),
    sceneManifest: (data: unknown) => check(`${BASE}scene/scene-manifest.schema.json`, data),
    problem: (data: unknown) => check(`${BASE}api/guest.openapi.yaml#/components/schemas/Problem`, data),
    analyticsBatch: (data: unknown) => check(`${BASE}analytics/events.schema.json`, data),
  };
}
