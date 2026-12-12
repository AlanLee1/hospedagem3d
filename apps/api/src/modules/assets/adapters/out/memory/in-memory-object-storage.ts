import type { ObjectStorage } from '../../../application/ports/object-storage.js';

/** Dev/test stand-in: no network. Tests "upload" with `put` instead of an HTTP PUT. */
export class InMemoryObjectStorage implements ObjectStorage {
  private readonly objects = new Map<string, Uint8Array>();

  constructor(
    private readonly publicBaseUrl = 'http://storage.invalid/media',
    private readonly now: () => Date = () => new Date(),
  ) {}

  put(key: string, bytes: Uint8Array): void {
    this.objects.set(key, bytes);
  }

  has(key: string): boolean {
    return this.objects.has(key);
  }

  async presignPut(key: string, expiresInSeconds: number): Promise<{ url: string; expiresAt: Date }> {
    const expiresAt = new Date(this.now().getTime() + expiresInSeconds * 1000);
    return { url: `http://storage.invalid/upload/${key}?X-Amz-Expires=${expiresInSeconds}`, expiresAt };
  }

  async head(key: string): Promise<{ bytes: number } | null> {
    const object = this.objects.get(key);
    return object ? { bytes: object.length } : null;
  }

  async readRange(key: string, start: number, endInclusive: number): Promise<Uint8Array> {
    return (this.objects.get(key) ?? new Uint8Array()).slice(start, endInclusive + 1);
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }
}
