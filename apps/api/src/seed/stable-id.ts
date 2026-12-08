import { createHash } from 'node:crypto';

/** Fixed namespace for every seed identifier. Never change it: QA baselines depend on it. */
export const SEED_NAMESPACE = '6f1c1b4e-3a0d-4b7e-9c2a-0d4e8b1f7a20';

/** RFC 9562 UUID v5 (SHA-1, name-based): same name, same id, on every run. */
export function uuidV5(name: string, namespace: string = SEED_NAMESPACE): string {
  const ns = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  const hash = createHash('sha1').update(ns).update(name, 'utf8').digest();
  const bytes = hash.subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const seedIds = {
  resort: (slug: string) => uuidV5(`${slug}:resort`),
  category: (slug: string, code: string) => uuidV5(`${slug}:category:${code}`),
  room: (slug: string, number: string) => uuidV5(`${slug}:room:${number}`),
};
