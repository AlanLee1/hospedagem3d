import type { TenantId } from '../../../../shared/kernel/index.js';
import type { EngineProvider } from '../../domain/booking-engine-config.js';

export interface StoredEngineConfig {
  readonly provider: EngineProvider;
  readonly settings: Readonly<Record<string, unknown>>;
  /** Sealed (encrypted) credentials, or null. Never returned by the API. */
  readonly sealedCredentials: string | null;
  readonly updatedAt: Date;
}

export interface BookingEngineConfigRepository {
  find(tenantId: TenantId, resortId: string): Promise<StoredEngineConfig | null>;
  save(tenantId: TenantId, resortId: string, config: StoredEngineConfig): Promise<void>;
}

/** Encrypts integration secrets for storage. Throws a dependency error when no key is configured. */
export interface SecretSealer {
  seal(plain: string): string;
}

export interface EngineCapabilities {
  readonly exactRoomSupported: boolean;
  readonly childAgesSupported: boolean;
  readonly boardTypesSupported: boolean;
}

export interface ProviderInfo {
  readonly capabilities: EngineCapabilities;
  /** False while the real adapter does not exist: the configuration is saved but nothing can be sold through it. */
  readonly adapterAvailable: boolean;
}

export interface EngineCapabilitiesPort {
  forProvider(provider: EngineProvider, resort: { tenantId: TenantId; resortId: string; slug: string; currency: string }): ProviderInfo;
}

/** The tenant's resort (bridge to `catalog`). */
export interface TenantResortPort {
  forTenant(tenantId: TenantId): Promise<{ resortId: string; slug: string; currency: string }>;
}
