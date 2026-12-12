/** Port to an S3-compatible bucket (RustFS in dev; the provider chosen for production). */
export interface ObjectStorage {
  /** URL the browser PUTs the file to, valid for `expiresInSeconds`. */
  presignPut(key: string, expiresInSeconds: number): Promise<{ url: string; expiresAt: Date }>;
  /** Size of the stored object, or null when it is not there. */
  head(key: string): Promise<{ bytes: number } | null>;
  /** Bytes `start..endInclusive` (clamped to the object size). */
  readRange(key: string, start: number, endInclusive: number): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
  /** Anonymous read URL of the object (what the manifest points to). */
  publicUrl(key: string): string;
}
