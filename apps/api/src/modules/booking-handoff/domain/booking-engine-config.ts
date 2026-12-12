import { IssueCollector } from '../../../shared/kernel/index.js';

/** Providers the panel can pick. `omnibees` is reserved for the real adapter (viability report pending). */
export const ENGINE_PROVIDERS = ['fake', 'omnibees'] as const;
export type EngineProvider = (typeof ENGINE_PROVIDERS)[number];

export const MAX_SETTINGS_BYTES = 8 * 1024;
export const MAX_CREDENTIALS = 20;

export interface EngineConfigInput {
  readonly provider: string;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly credentials?: Readonly<Record<string, string>>;
}

const isPlain = (v: unknown): boolean => {
  if (v === null || ['string', 'boolean'].includes(typeof v)) return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(isPlain);
  return typeof v === 'object' && Object.values(v as object).every(isPlain);
};

/** Validated engine configuration. Credentials are secrets: they only ever leave this class to be sealed. */
export class BookingEngineConfig {
  private constructor(
    readonly provider: EngineProvider,
    readonly settings: Readonly<Record<string, unknown>>,
    readonly credentials: Readonly<Record<string, string>> | null,
  ) {}

  static create(input: EngineConfigInput): BookingEngineConfig {
    const issues = new IssueCollector();
    if (!(ENGINE_PROVIDERS as readonly string[]).includes(input.provider)) issues.add('ENGINE_PROVIDER_INVALID', `Provedor inválido: "${input.provider}". Use: ${ENGINE_PROVIDERS.join(', ')}.`, '/provider');
    if (!isPlain(input.settings) || JSON.stringify(input.settings).length > MAX_SETTINGS_BYTES) {
      issues.add('ENGINE_SETTINGS_INVALID', `Configurações devem ser JSON simples de até ${MAX_SETTINGS_BYTES} caracteres.`, '/settings');
    }
    const credentials = input.credentials;
    if (credentials !== undefined) {
      const entries = Object.entries(credentials);
      if (input.provider === 'fake') issues.add('ENGINE_CREDENTIALS_NOT_ALLOWED', 'O motor de teste (fake) não usa credenciais.', '/credentials');
      if (entries.length === 0 || entries.length > MAX_CREDENTIALS) issues.add('ENGINE_CREDENTIALS_INVALID', `Informe de 1 a ${MAX_CREDENTIALS} credenciais.`, '/credentials');
      for (const [key, value] of entries) {
        if (!/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key) || typeof value !== 'string' || value === '' || value.length > 2000) {
          issues.add('ENGINE_CREDENTIALS_INVALID', 'Cada credencial tem nome simples e valor de texto não vazio (até 2000 caracteres).', `/credentials/${key.replace(/[~/]/g, '_')}`);
        }
      }
    }
    issues.throwIfAny();
    return new BookingEngineConfig(input.provider as EngineProvider, { ...input.settings }, credentials ? { ...credentials } : null);
  }
}
