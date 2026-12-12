import { DependencyUnavailableError } from '../../../../../shared/application/errors.js';
import type { ObjectStorage } from '../../../application/ports/object-storage.js';
import { presignUrl, signRequest } from './sigv4.js';

const REQUEST_TIMEOUT_MS = 5000;

export interface S3Options {
  /** Endpoint the API itself talks to. */
  readonly endpoint: string;
  /** Endpoint put in pre-signed URLs (reachable by the browser). */
  readonly uploadEndpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly forcePathStyle: boolean;
  readonly publicBaseUrl: string;
  readonly now?: () => Date;
  readonly fetchFn?: typeof fetch;
}

const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

/** S3 adapter (any S3-compatible service: RustFS locally, the production provider later). */
export class S3ObjectStorage implements ObjectStorage {
  private readonly now: () => Date;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: S3Options) {
    this.now = options.now ?? (() => new Date());
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async presignPut(key: string, expiresInSeconds: number): Promise<{ url: string; expiresAt: Date }> {
    const now = this.now();
    const url = presignUrl({ ...this.credentials(), method: 'PUT', url: this.urlOf(this.options.uploadEndpoint, key), now, expiresInSeconds });
    return { url: url.toString(), expiresAt: new Date(now.getTime() + expiresInSeconds * 1000) };
  }

  async head(key: string): Promise<{ bytes: number } | null> {
    const response = await this.send('HEAD', key);
    if (response.status === 404) return null;
    if (!response.ok) throw this.unavailable(`HEAD ${response.status}`);
    const length = Number(response.headers.get('content-length'));
    if (!Number.isSafeInteger(length)) throw this.unavailable('HEAD without content-length');
    return { bytes: length };
  }

  async readRange(key: string, start: number, endInclusive: number): Promise<Uint8Array> {
    const response = await this.send('GET', key, { range: `bytes=${start}-${endInclusive}` });
    if (response.status === 416) return new Uint8Array();
    if (!response.ok) throw this.unavailable(`GET ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    const response = await this.send('DELETE', key);
    if (!response.ok && response.status !== 404) throw this.unavailable(`DELETE ${response.status}`);
  }

  publicUrl(key: string): string {
    return `${this.options.publicBaseUrl}/${encodeKey(key)}`;
  }

  private credentials() {
    const { accessKeyId, secretAccessKey, region } = this.options;
    return { accessKeyId, secretAccessKey, region };
  }

  private urlOf(endpoint: string, key: string): URL {
    const base = new URL(endpoint);
    if (this.options.forcePathStyle) return new URL(`${base.origin}/${this.options.bucket}/${encodeKey(key)}`);
    return new URL(`${base.protocol}//${this.options.bucket}.${base.host}/${encodeKey(key)}`);
  }

  private async send(method: string, key: string, extra: Record<string, string> = {}): Promise<Response> {
    const url = this.urlOf(this.options.endpoint, key);
    const headers = { ...signRequest({ ...this.credentials(), method, url, now: this.now() }), ...extra };
    try {
      return await this.fetchFn(url, { method, headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (error) {
      throw new DependencyUnavailableError('storage', error instanceof Error ? error : new Error(String(error)));
    }
  }

  private unavailable(what: string): DependencyUnavailableError {
    return new DependencyUnavailableError('storage', new Error(what));
  }
}
