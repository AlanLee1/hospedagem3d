import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adminOpenApi, adminOperations, adminSchemaRef, contractPath, createAdminAjv } from '../helpers/contracts.js';

const ajv = createAdminAjv();
const EXAMPLES = contractPath('api/examples/admin');

describe('C4 · admin.openapi.yaml 1.0.0', () => {
  const doc = adminOpenApi();

  it('is frozen at 1.0.0 with bearer auth and a role list on every operation', () => {
    expect(doc.info.version).toBe('1.0.0');
    expect(doc.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    for (const op of adminOperations()) {
      if (op.devOnly) continue;
      expect(op.roles.length, op.operationId).toBeGreaterThan(0);
      expect(op.roles.every((r) => ['owner', 'manager', 'operator', 'internal'].includes(r)), op.operationId).toBe(true);
    }
  });

  it('documents 401, 403 and the not-found of other tenants on every tenant operation, as Problem Details', () => {
    for (const [path, item] of Object.entries<any>(doc.paths)) {
      for (const method of ['get', 'put', 'post']) {
        const op = item[method];
        if (!op || op['x-dev-only']) continue;
        for (const status of ['401', '403']) expect(op.responses[status], `${method} ${path} ${status}`).toBeDefined();
        expect(op.responses['404'] ?? op.responses['400'], `${method} ${path}`).toBeDefined();
      }
    }
  });

  it('the dev token route is flagged dev-only and needs no auth', () => {
    expect(doc.paths['/admin/v1/dev/token'].post).toMatchObject({ 'x-dev-only': true, security: [] });
  });

  it('every inline example in the contract is valid against its own schema', () => {
    const checked: string[] = [];
    for (const [path, item] of Object.entries<any>(doc.paths)) {
      for (const [method, op] of Object.entries<any>(item)) {
        for (const [where, content] of [['request', op.requestBody?.content], ...Object.entries<any>(op.responses ?? {}).map(([s, r]) => [`response ${s}`, r.content])] as Array<[string, any]>) {
          for (const [media, entry] of Object.entries<any>(content ?? {})) {
            for (const [name, example] of Object.entries<any>(entry.examples ?? {})) {
              const schema = entry.schema?.$ref
                ? { $ref: `https://contracts.resort3d.test/api/admin.openapi.yaml${entry.schema.$ref}` }
                : null;
              if (!schema) continue;
              const validate = ajv.compile(schema);
              expect(validate(example.value), `${method} ${path} ${where} ${media} ${name}: ${JSON.stringify(validate.errors)}`).toBe(true);
              checked.push(`${method} ${path} ${where} ${name}`);
            }
          }
        }
      }
    }
    expect(checked.length).toBeGreaterThan(8);
  });

  it('valid and invalid example files behave as named', () => {
    const files = readdirSync(EXAMPLES).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const [schemaName, kind] = file.split('.');
      const validate = ajv.compile(adminSchemaRef(schemaName!));
      const value = JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8'));
      const result = validate(value);
      expect(result, `${file}: ${JSON.stringify(validate.errors)}`).toBe(kind === 'valid');
    }
  });
});
