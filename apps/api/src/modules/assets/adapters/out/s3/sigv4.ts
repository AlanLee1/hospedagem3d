import { createHash, createHmac } from 'node:crypto';

/** AWS Signature Version 4 for S3, with node:crypto only (no SDK: any S3-compatible provider works). */

export const EMPTY_PAYLOAD_SHA256 = createHash('sha256').update('').digest('hex');
const hmac = (key: Buffer | string, data: string) => createHmac('sha256', key).update(data, 'utf8').digest();
const sha256 = (data: string) => createHash('sha256').update(data, 'utf8').digest('hex');
const encode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export interface SigningKeyInput {
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly region: string;
}

/** `20130524T000000Z` */
export const amzDate = (now: Date) => now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function signature(secret: string, region: string, date: string, stringToSign: string): string {
  const key = hmac(hmac(hmac(hmac(`AWS4${secret}`, date.slice(0, 8)), region), 's3'), 'aws4_request');
  return createHmac('sha256', key).update(stringToSign, 'utf8').digest('hex');
}

const canonicalQuery = (params: ReadonlyArray<readonly [string, string]>) =>
  [...params].map(([k, v]) => [encode(k), encode(v)] as const).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');

/** Pre-signed URL (query authentication) with only `host` signed and an unsigned payload. */
export function presignUrl(input: SigningKeyInput & { method: string; url: URL; now: Date; expiresInSeconds: number }): URL {
  const date = amzDate(input.now);
  const scope = `${date.slice(0, 8)}/${input.region}/s3/aws4_request`;
  const params: Array<readonly [string, string]> = [
    ...[...input.url.searchParams.entries()],
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${input.accessKeyId}/${scope}`],
    ['X-Amz-Date', date],
    ['X-Amz-Expires', String(input.expiresInSeconds)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  const query = canonicalQuery(params);
  const canonical = [input.method, input.url.pathname.split('/').map((s) => encode(decodeURIComponent(s))).join('/'), query, `host:${input.url.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', date, scope, sha256(canonical)].join('\n');
  const signed = new URL(input.url);
  signed.search = `${query}&X-Amz-Signature=${signature(input.secretAccessKey, input.region, date, toSign)}`;
  return signed;
}

/** Headers (including `Authorization`) of a signed request without a body. */
export function signRequest(input: SigningKeyInput & { method: string; url: URL; now: Date }): Record<string, string> {
  const date = amzDate(input.now);
  const scope = `${date.slice(0, 8)}/${input.region}/s3/aws4_request`;
  const headers = { host: input.url.host, 'x-amz-content-sha256': EMPTY_PAYLOAD_SHA256, 'x-amz-date': date };
  const signedNames = Object.keys(headers).sort().join(';');
  const canonicalHeaders = Object.entries(headers).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}:${v}\n`).join('');
  const canonical = [input.method, input.url.pathname.split('/').map((s) => encode(decodeURIComponent(s))).join('/'), canonicalQuery([...input.url.searchParams.entries()]), canonicalHeaders, signedNames, EMPTY_PAYLOAD_SHA256].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', date, scope, sha256(canonical)].join('\n');
  return {
    'x-amz-content-sha256': EMPTY_PAYLOAD_SHA256,
    'x-amz-date': date,
    authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${signedNames}, Signature=${signature(input.secretAccessKey, input.region, date, toSign)}`,
  };
}
