import { Redis } from 'ioredis';

/** The little the API needs from a key-value cache. */
export interface KeyValueCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
}

/** Redis protocol client that fails fast: a slow or missing cache must never hold a request. */
export class RedisCache implements KeyValueCache {
  private readonly client: Redis;

  constructor(url: string, onError?: (error: Error) => void) {
    this.client = new Redis(url, { connectTimeout: 2000, commandTimeout: 1000, maxRetriesPerRequest: 1 });
    this.client.on('error', (error: Error) => onError?.(error));
  }

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    await this.client.set(key, value, 'PX', ttlMs);
  }

  async ping(): Promise<boolean> {
    return (await this.client.ping()) === 'PONG';
  }

  close(): void {
    this.client.disconnect();
  }
}
