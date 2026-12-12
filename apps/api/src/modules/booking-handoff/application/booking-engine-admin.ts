import type { Clock } from '../../../shared/application/clock.js';
import { ConflictError } from '../../../shared/application/errors.js';
import { DomainValidationError, Money, type TenantId } from '../../../shared/kernel/index.js';
import { BookingEngineConfig, type EngineConfigInput, type EngineProvider } from '../domain/booking-engine-config.js';
import { ExactRoomPolicy } from '../domain/exact-room-policy.js';
import type { BookingEngineConfigRepository, EngineCapabilitiesPort, EngineCapabilities, SecretSealer, TenantResortPort } from './ports/booking-engine-ports.js';
import type { ExactRoomPolicyStore } from './ports/exact-room-policy-repository.js';

export interface BookingEngineView {
  readonly provider: EngineProvider;
  readonly status: 'active' | 'adapter-unavailable';
  readonly capabilities: EngineCapabilities;
  readonly hasCredentials: boolean;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly updatedAt: Date | null;
}

/** `GetBookingEngine`: which engine the resort uses and what it can do. Secrets are never part of the answer. */
export class GetBookingEngine {
  constructor(
    private readonly configs: BookingEngineConfigRepository,
    private readonly capabilities: EngineCapabilitiesPort,
    private readonly resorts: TenantResortPort,
  ) {}

  async execute(tenantId: TenantId): Promise<BookingEngineView> {
    const resort = await this.resorts.forTenant(tenantId);
    const stored = await this.configs.find(tenantId, resort.resortId);
    const provider = stored?.provider ?? 'fake';
    const info = this.capabilities.forProvider(provider, { tenantId, ...resort });
    return {
      provider,
      status: info.adapterAvailable ? 'active' : 'adapter-unavailable',
      capabilities: info.capabilities,
      hasCredentials: stored?.sealedCredentials != null,
      settings: stored?.settings ?? {},
      updatedAt: stored?.updatedAt ?? null,
    };
  }
}

/** `ConfigureBookingEngine`: stores provider, settings and (encrypted) credentials; reports the detected capabilities. */
export class ConfigureBookingEngine {
  constructor(
    private readonly configs: BookingEngineConfigRepository,
    private readonly sealer: SecretSealer,
    private readonly resorts: TenantResortPort,
    private readonly clock: Clock,
    private readonly view: GetBookingEngine,
  ) {}

  async execute(tenantId: TenantId, input: EngineConfigInput): Promise<BookingEngineView> {
    const config = BookingEngineConfig.create(input);
    const resort = await this.resorts.forTenant(tenantId);
    const previous = await this.configs.find(tenantId, resort.resortId);
    const sealedCredentials = config.credentials
      ? this.sealer.seal(JSON.stringify(config.credentials))
      : config.provider === previous?.provider
        ? (previous?.sealedCredentials ?? null) // credentials omitted: keep the ones already stored
        : null;
    await this.configs.save(tenantId, resort.resortId, { provider: config.provider, settings: config.settings, sealedCredentials, updatedAt: this.clock.now() });
    return this.view.execute(tenantId);
  }
}

export interface ExactRoomPolicyView {
  readonly active: boolean;
  readonly feeAmount: number | null;
  readonly currency: string;
  /** Whether the configured engine can book a specific room. */
  readonly engineSupportsExactRoom: boolean;
}

/** `GetExactRoomPolicy` of the panel: the rule and whether the engine can honour it. */
export class GetExactRoomPolicyView {
  constructor(
    private readonly policies: ExactRoomPolicyStore,
    private readonly engine: GetBookingEngine,
    private readonly resorts: TenantResortPort,
  ) {}

  async execute(tenantId: TenantId): Promise<ExactRoomPolicyView> {
    const resort = await this.resorts.forTenant(tenantId);
    const policy = await this.policies.forResort(tenantId, resort.resortId);
    const { capabilities } = await this.engine.execute(tenantId);
    return { active: policy.active, feeAmount: policy.fee?.amount ?? null, currency: resort.currency, engineSupportsExactRoom: capabilities.exactRoomSupported };
  }
}

/** `SetExactRoomPolicy`: turns "choose the exact room" on or off and sets the fee (cents; may be zero). */
export class SetExactRoomPolicy {
  constructor(
    private readonly policies: ExactRoomPolicyStore,
    private readonly engine: GetBookingEngine,
    private readonly resorts: TenantResortPort,
    private readonly view: GetExactRoomPolicyView,
  ) {}

  async execute(tenantId: TenantId, input: { active: boolean; feeAmount?: number }): Promise<ExactRoomPolicyView> {
    const resort = await this.resorts.forTenant(tenantId);
    if (input.active && input.feeAmount === undefined) throw DomainValidationError.single('EXACT_ROOM_FEE_REQUIRED', 'Informe a taxa em centavos por estadia (pode ser 0).', '/feeAmount');
    let fee: Money | null;
    try {
      fee = input.active ? Money.of(input.feeAmount!, resort.currency) : null;
    } catch (error) {
      if (error instanceof DomainValidationError) throw new DomainValidationError(error.issues.map((i) => ({ ...i, pointer: '/feeAmount' })));
      throw error;
    }
    const policy = ExactRoomPolicy.create(input.active, fee);
    if (policy.active && !(await this.engine.execute(tenantId)).capabilities.exactRoomSupported) {
      throw new ConflictError('exact-room-not-supported', 'O motor de reservas configurado não aceita quarto exato; não é possível ativar.');
    }
    await this.policies.save(tenantId, resort.resortId, policy);
    return this.view.execute(tenantId);
  }
}
