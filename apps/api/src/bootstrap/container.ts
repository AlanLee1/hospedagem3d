import { createHash, randomUUID } from 'node:crypto';
import { AdminMetricsController, GetFunnelMetrics, InMemoryEventSink, IngestAnalyticsEvents, PostgresEventSink } from '../modules/analytics/index.js';
import {
  AdminAssetsController,
  CompleteModelUpload,
  CreateModelUploadUrl,
  FindReadyModel,
  InMemoryModelAssetRepository,
  InMemoryObjectStorage,
  PostgresModelAssetRepository,
  S3ObjectStorage,
  type ObjectStorage,
} from '../modules/assets/index.js';
import {
  AvailabilityController,
  InMemoryAvailabilityCache,
  RedisAvailabilityCache,
  SearchAvailability,
  type ExactRoomPolicyPort,
  type RoomInventoryPort,
} from '../modules/availability/index.js';
import {
  AdminBookingController,
  ConfigureBookingEngine,
  GetBookingEngine,
  GetExactRoomPolicyView,
  InMemoryBookingEngineConfigRepository,
  PostgresBookingEngineConfigRepository,
  SetExactRoomPolicy,
  type EngineCapabilitiesPort,
  type ExactRoomPolicyStore,
  type SecretSealer,
  type TenantResortPort,
} from '../modules/booking-handoff/index.js';
import {
  CreateCheckoutHandoff,
  GetExactRoomPolicy,
  HandoffController,
  InMemoryExactRoomPolicyRepository,
  PostgresExactRoomPolicyRepository,
  exactRoomPolicyFromSeed,
  type HandoffResortPort,
  type StayQuotePort,
} from '../modules/booking-handoff/index.js';
import {
  AdminCatalogController,
  GetCatalog,
  GetResortSettings,
  InMemoryResortAdminRepository,
  MapRoomToSceneNode,
  PostgresResortAdminRepository,
  PublishManifest,
  SelectSceneModel,
  UpdateResortSettings,
  UpsertResortCatalog,
  ValidateManifest,
  type SceneModelPort,
} from '../modules/catalog/index.js';
import {
  FloorPlansController,
  GetFloorPlan,
  GetPublicResort,
  GetResortInventory,
  GetRoomDetail,
  GetSceneManifest,
  GetSharePreview,
  InMemoryResortRepository,
  PostgresResortRepository,
  ResortsController,
  SHARE_APP_ORIGIN,
  ShareController,
  resortFromSeed,
  type BookingInfoPort,
  type ContentHasher,
  type TenantDirectory,
} from '../modules/catalog/index.js';
import {
  AdminDevAuthController,
  AdminTenancyController,
  GetAdminSession,
  GetTheme,
  InMemoryTenantRepository,
  PostgresTenantRepository,
  ResolveTenant,
  UpdateTheme,
  tenantFromSeed,
} from '../modules/tenancy/index.js';
import { seed as defaultSeed, type Seed } from '../seed/index.js';
import { systemClock, type Clock } from '../shared/application/clock.js';
import type { IdGenerator } from '../shared/application/errors.js';
import type { AdminAuthenticator } from '../shared/auth/admin-auth.js';
import { DevTokenIssuer } from '../shared/auth/dev-token-issuer.js';
import { DisabledAdminAuthenticator, OidcJwksAuthenticator } from '../shared/auth/oidc-authenticator.js';
import { AesGcmSecretCipher } from '../shared/crypto/secret-cipher.js';
import type { BookingEngineGateway } from '../shared/booking-engine/booking-engine.gateway.js';
import { CircuitBreakerBookingEngineGateway } from '../shared/booking-engine/circuit-breaker.js';
import { FakeBookingEngine } from '../shared/booking-engine/fake/fake-booking-engine.js';
import { FakeEngineServer } from '../shared/booking-engine/fake/fake-engine-server.js';
import { ResilientBookingEngineGateway } from '../shared/booking-engine/resilient-booking-engine.js';
import { RedisCache } from '../shared/cache/redis.js';
import { Database } from '../shared/db/postgres.js';
import { ADMIN_AUTHENTICATOR } from '../shared/http/admin-guard.js';
import { JsonLogger, type LogSink } from '../shared/http/json-logger.js';
import { requestContext } from '../shared/http/request-context.js';
import { tenantId } from '../shared/kernel/index.js';
import type { AppConfig } from './config.js';

/** Not environment variables: C8 1.0.0 has none for the circuit breaker. */
const CIRCUIT_BREAKER = { failureThreshold: 5, openMs: 30_000 };

export interface ContainerOverrides {
  readonly clock?: Clock;
  readonly random?: () => number;
  readonly logSink?: LogSink;
  readonly seed?: Seed;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly ids?: IdGenerator;
  /** Test double for the S3 bucket. */
  readonly storage?: ObjectStorage;
}

export interface ReadinessCheck {
  readonly name: string;
  check(): Promise<{ ok: boolean; detail?: string }>;
}

/**
 * Composition root. The only place that knows every module: it wires ports to adapters and
 * bridges one module's public application service to another module's port.
 */
export function createContainer(config: AppConfig, overrides: ContainerOverrides = {}) {
  const data = overrides.seed ?? defaultSeed;
  const clock = overrides.clock ?? systemClock;
  const logger = new JsonLogger(config.logLevel, overrides.logSink);

  // Booking engine: fake server + adapter, wrapped with timeout/retry.
  const fakeServer = new FakeEngineServer(data.resorts, {
    latencyMs: config.fakeEngine.latencyMs,
    slowLatencyMs: config.fakeEngine.slowLatencyMs,
    failureRate: config.fakeEngine.failureRate,
    scenario: () => requestContext.current()?.fakeScenario ?? config.fakeEngine.defaultScenario,
    now: () => clock.now(),
    ...(overrides.random ? { random: overrides.random } : {}),
  });
  /** Test mode keeps cache entries and circuits apart per fake-engine scenario. */
  const fakeScenario = () => requestContext.current()?.fakeScenario ?? '';
  const resilient = new ResilientBookingEngineGateway(new FakeBookingEngine(fakeServer), {
    ...config.bookingEngine,
    ...(overrides.sleep ? { sleep: overrides.sleep } : {}),
  });
  const engine: BookingEngineGateway = new CircuitBreakerBookingEngineGateway(resilient, {
    ...CIRCUIT_BREAKER,
    now: () => clock.now().getTime(),
    scope: fakeScenario,
  });

  // Outbound adapters: chosen by the environment variables, never by NODE_ENV.
  const warn = (message: string) => (error: unknown) =>
    logger.write('warn', message, { error: error instanceof Error ? error.message : String(error) });
  const db = config.databaseUrl ? new Database({ connectionString: config.databaseUrl, onError: warn('database connection error') }) : null;
  const redis = config.cacheUrl ? new RedisCache(config.cacheUrl, warn('cache connection error')) : null;

  // Modules.
  const tenantRepository = db ? new PostgresTenantRepository(db) : new InMemoryTenantRepository(data.tenants.map(tenantFromSeed));
  const resolveTenant = new ResolveTenant(tenantRepository);
  const memoryResorts = db ? null : new InMemoryResortRepository(data.resorts.map(resortFromSeed));
  const resortRepository = db ? new PostgresResortRepository(db) : memoryResorts!;
  const exactRoomPolicies: ExactRoomPolicyStore = db
    ? new PostgresExactRoomPolicyRepository(db)
    : new InMemoryExactRoomPolicyRepository(data.resorts.map(exactRoomPolicyFromSeed));
  const getExactRoomPolicy = new GetExactRoomPolicy(exactRoomPolicies);

  // Bridges (module A's public service → module B's port).
  const tenantDirectory: TenantDirectory = {
    async resolveBySlug(slug) {
      const tenant = await resolveTenant.bySlug(slug);
      if (tenant) requestContext.setTenant(tenant.tenantId);
      return tenant ? { tenantId: tenant.tenantId, theme: tenant.theme } : null;
    },
  };
  const bookingInfo: BookingInfoPort = {
    async forResort(ref) {
      return { capabilities: engine.capabilities(ref), exactRoomPolicy: await getExactRoomPolicy.execute(ref.tenantId, ref.resortId) };
    },
  };
  const hasher: ContentHasher = { hash: (text) => createHash('sha256').update(text).digest('hex').slice(0, 16) };

  const getSceneManifest = new GetSceneManifest(tenantDirectory, resortRepository, hasher);
  const getPublicResort = new GetPublicResort(tenantDirectory, resortRepository, bookingInfo, getSceneManifest);
  const getResortInventory = new GetResortInventory(tenantDirectory, resortRepository);

  const getRoomDetail = new GetRoomDetail(tenantDirectory, resortRepository);

  const roomInventory: RoomInventoryPort = {
    async forResort(slug) {
      const inv = await getResortInventory.execute(slug);
      return { ...inv, tenantId: tenantId(inv.tenantId) };
    },
  };
  const exactRoomPolicy: ExactRoomPolicyPort = { forResort: (t, r) => getExactRoomPolicy.execute(t, r) };
  const cacheOptions = { ...config.availabilityCache, now: () => clock.now().getTime(), namespace: fakeScenario };
  const availabilityCache = redis
    ? new RedisAvailabilityCache(redis, { ...cacheOptions, onError: warn('availability cache error') })
    : new InMemoryAvailabilityCache(cacheOptions);
  const searchAvailability = new SearchAvailability(roomInventory, engine, availabilityCache, exactRoomPolicy, clock);

  // booking-handoff reads the catalog and the availability quote only through these bridges.
  const handoffResort: HandoffResortPort = {
    async forResort(slug) {
      const inv = await getResortInventory.execute(slug);
      return {
        tenantId: tenantId(inv.tenantId),
        resortId: inv.resortId,
        slug: inv.slug,
        currency: inv.currency,
        timezone: inv.timezone,
        categories: inv.categories,
        rooms: inv.rooms.map((r) => ({ roomId: r.roomId, categoryId: r.categoryId })),
      };
    },
  };
  const stayQuote: StayQuotePort = {
    async forStay(slug, search) {
      const result = await searchAvailability.execute(slug, search);
      return { stale: result.stale, categories: result.categories, rooms: result.rooms };
    },
  };
  const createCheckoutHandoff = new CreateCheckoutHandoff(handoffResort, stayQuote, exactRoomPolicies, engine, clock);
  const getSharePreview = new GetSharePreview(tenantDirectory, resortRepository);
  const eventSink = db ? new PostgresEventSink(db) : new InMemoryEventSink();
  const ingestAnalyticsEvents = new IngestAnalyticsEvents(eventSink);
  const getFloorPlan = new GetFloorPlan(tenantDirectory, resortRepository, hasher);

  // Panel (S5 · C4): authentication, then one use case per operation. The tenant always comes from the token.
  const ids: IdGenerator = overrides.ids ?? { next: () => randomUUID() };
  const devTokens = config.admin.devAuth ? new DevTokenIssuer(() => clock.now()) : null;
  const authenticator: AdminAuthenticator =
    devTokens ??
    (config.admin.oidc
      ? new OidcJwksAuthenticator({ issuer: config.admin.oidc.issuer, audience: config.admin.oidc.audience, jwksUrl: config.admin.oidc.jwksUrl, now: () => clock.now() })
      : new DisabledAdminAuthenticator());
  if (devTokens) logger.write('warn', 'ADMIN_AUTH_DEV=enabled: local token issuer active (development and tests only)');
  if (!devTokens && !config.admin.oidc) logger.write('warn', 'panel authentication not configured: /admin/v1 refuses every request (set ADMIN_OIDC_ISSUER)');

  const storage: ObjectStorage =
    overrides.storage ??
    (config.storage ? new S3ObjectStorage({ ...config.storage, now: () => clock.now() }) : new InMemoryObjectStorage(undefined, () => clock.now()));
  const modelAssets = db ? new PostgresModelAssetRepository(db) : new InMemoryModelAssetRepository();
  const findReadyModel = new FindReadyModel(modelAssets, storage);
  const sceneModels: SceneModelPort = { find: (tenant, assetId) => findReadyModel.execute(tenant, assetId) };

  const resortAdmin = db ? new PostgresResortAdminRepository(db) : new InMemoryResortAdminRepository(memoryResorts!);
  const getResortSettings = new GetResortSettings(resortAdmin);
  const tenantResort: TenantResortPort = {
    async forTenant(tenant) {
      const resort = await getResortSettings.execute(tenant);
      return { resortId: resort.id, slug: resort.slug, currency: resort.currency };
    },
  };
  const capabilities: EngineCapabilitiesPort = {
    forProvider: (provider, ref) =>
      provider === 'fake'
        ? { capabilities: engine.capabilities(ref), adapterAvailable: true }
        : { capabilities: { exactRoomSupported: false, childAgesSupported: false, boardTypesSupported: false }, adapterAvailable: false },
  };
  const cipher = new AesGcmSecretCipher(config.secretsEncryptionKey);
  const sealer: SecretSealer = { seal: (plain) => cipher.encrypt(plain) };
  const engineConfigs = db ? new PostgresBookingEngineConfigRepository(db) : new InMemoryBookingEngineConfigRepository();
  const getBookingEngine = new GetBookingEngine(engineConfigs, capabilities, tenantResort);
  const getExactRoomPolicyView = new GetExactRoomPolicyView(exactRoomPolicies, getBookingEngine, tenantResort);

  const readiness: ReadinessCheck[] = [
    ...(db
      ? [{ name: 'database', check: async () => ((await db.isReady()) ? { ok: true } : { ok: false, detail: 'migrations pending' }) }]
      : [{ name: 'catalog', check: async () => ({ ok: data.resorts.length > 0, detail: `${data.resorts.length} resorts` }) }]),
    ...(redis ? [{ name: 'cache', check: async () => ({ ok: await redis.ping() }) }] : []),
    { name: 'booking-engine', check: async () => ({ ok: true, detail: 'fake' }) },
  ];

  /** Releases the connections on shutdown (C8 R12). */
  const close = async () => {
    redis?.close();
    await db?.close();
  };

  return {
    config,
    logger,
    readiness,
    close,
    providers: [
      { provide: GetPublicResort, useValue: getPublicResort },
      { provide: GetSceneManifest, useValue: getSceneManifest },
      { provide: GetRoomDetail, useValue: getRoomDetail },
      { provide: SearchAvailability, useValue: searchAvailability },
      { provide: IngestAnalyticsEvents, useValue: ingestAnalyticsEvents },
      { provide: GetFloorPlan, useValue: getFloorPlan },
      { provide: CreateCheckoutHandoff, useValue: createCheckoutHandoff },
      { provide: GetSharePreview, useValue: getSharePreview },
      { provide: SHARE_APP_ORIGIN, useValue: config.appPublicUrl },
      // Panel
      { provide: ADMIN_AUTHENTICATOR, useValue: authenticator },
      { provide: ResolveTenant, useValue: resolveTenant },
      ...(devTokens ? [{ provide: DevTokenIssuer, useValue: devTokens }] : []),
      { provide: GetAdminSession, useValue: new GetAdminSession(tenantRepository) },
      { provide: GetTheme, useValue: new GetTheme(tenantRepository) },
      { provide: UpdateTheme, useValue: new UpdateTheme(tenantRepository) },
      { provide: GetResortSettings, useValue: getResortSettings },
      { provide: UpdateResortSettings, useValue: new UpdateResortSettings(resortAdmin) },
      { provide: GetCatalog, useValue: new GetCatalog(resortAdmin) },
      { provide: UpsertResortCatalog, useValue: new UpsertResortCatalog(resortAdmin, ids) },
      { provide: MapRoomToSceneNode, useValue: new MapRoomToSceneNode(resortAdmin) },
      { provide: SelectSceneModel, useValue: new SelectSceneModel(resortAdmin, sceneModels) },
      { provide: ValidateManifest, useValue: new ValidateManifest(resortAdmin, sceneModels) },
      { provide: PublishManifest, useValue: new PublishManifest(resortAdmin, sceneModels, hasher, clock) },
      { provide: CreateModelUploadUrl, useValue: new CreateModelUploadUrl(modelAssets, storage, ids, clock) },
      { provide: CompleteModelUpload, useValue: new CompleteModelUpload(modelAssets, storage) },
      { provide: GetBookingEngine, useValue: getBookingEngine },
      { provide: ConfigureBookingEngine, useValue: new ConfigureBookingEngine(engineConfigs, sealer, tenantResort, clock, getBookingEngine) },
      { provide: GetExactRoomPolicyView, useValue: getExactRoomPolicyView },
      { provide: SetExactRoomPolicy, useValue: new SetExactRoomPolicy(exactRoomPolicies, getBookingEngine, tenantResort, getExactRoomPolicyView) },
      { provide: GetFunnelMetrics, useValue: new GetFunnelMetrics(eventSink) },
    ],
    controllers: [
      ResortsController, AvailabilityController, FloorPlansController, HandoffController, ShareController,
      AdminTenancyController, AdminCatalogController, AdminAssetsController, AdminBookingController, AdminMetricsController,
      ...(devTokens ? [AdminDevAuthController] : []),
    ],
    // Exposed for tests and scripts.
    services: { getSceneManifest, getPublicResort, searchAvailability, availabilityCache, devTokens, storage, eventSink },
  };
}

export type Container = ReturnType<typeof createContainer>;
