import { DomainValidationError } from './domain-error.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type TenantId = string & { readonly __brand: 'TenantId' };

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export function assertUuid(value: string, code: string, pointer?: string): string {
  if (!isUuid(value)) throw DomainValidationError.single(code, `Identificador inválido: "${value}".`, pointer);
  return value;
}

export function tenantId(value: string): TenantId {
  return assertUuid(value, 'TENANT_ID_INVALID') as TenantId;
}

export function isSlug(value: string): boolean {
  return SLUG.test(value) && value.length <= 63;
}

export function assertSlug(value: string, code: string, pointer?: string): string {
  if (!isSlug(value)) throw DomainValidationError.single(code, `Slug inválido: "${value}".`, pointer);
  return value;
}
