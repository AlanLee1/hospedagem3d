import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { DependencyUnavailableError } from '../application/errors.js';

/** AES-256-GCM for integration secrets at rest. Format: `v1.<iv>.<tag>.<ciphertext>` (base64url). */
export class AesGcmSecretCipher {
  private readonly key: Buffer | null;

  /** `base64Key`: 32 random bytes in base64 (SECRETS_ENCRYPTION_KEY). Without it, secrets cannot be stored. */
  constructor(base64Key: string | null) {
    this.key = base64Key ? Buffer.from(base64Key, 'base64') : null;
    if (this.key && this.key.length !== 32) throw new Error('SECRETS_ENCRYPTION_KEY deve ter 32 bytes em base64.');
  }

  get enabled(): boolean {
    return this.key !== null;
  }

  encrypt(plain: string): string {
    if (!this.key) throw new DependencyUnavailableError('secrets', new Error('SECRETS_ENCRYPTION_KEY not set'));
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
  }

  decrypt(sealed: string): string {
    if (!this.key) throw new DependencyUnavailableError('secrets', new Error('SECRETS_ENCRYPTION_KEY not set'));
    const [version, iv, tag, body] = sealed.split('.');
    if (version !== 'v1' || !iv || !tag || !body) throw new Error('unsupported secret format');
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  }
}
