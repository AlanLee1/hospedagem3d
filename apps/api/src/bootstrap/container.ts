import { createHash } from 'node:crypto';
import { InMemoryEventSink, IngestAnalyticsEvents, PostgresEventSink } from '../modules/analytics/index.js';
import {
  AvailabilityController,
  InMemoryAvailabilityCache,
  RedisAvailabilityCache,
  SearchAvailability,
  type ExactRoomPolicyPort,
  type RoomInventoryPort,
} from '../modules/availability/index.js';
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
import { InMemoryTenantRepository, PostgresTenantRepository, ResolveTenant, tenantFromSeed } from '../modules/tenancy/index.js';
import { seed as defaultSeed, type Seed } from '../seed/index.js';
import { systemClock, type Clock } from '../shared/application/clock.js';
import type { BookingEngineGateway } from '../shared/booking-engine/booking-engine.gateway.js';
import { CircuitBreakerBookingEngineGateway } from '../shared/booking-engine/circuit-breaker.js';
import { FakeBookingEngine } from '../shared/booking-engine/fake/fake-booking-engine.js';
import { FakeEngineServer } from '../shared/booking-engine/fake/fake-engine-server.js';
import { ResilientBookingEngineGateway } from '../shared/booking-engine/resilient-booking-engine.js';
import { RedisCache } from '../shared/cache/redis.js';
import { Database } from '../shared/db/postgres.js';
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
  const resolveTenant = new ResolveTenant(
    db ? new PostgresTenantRepository(db) : new InMemoryTenantRepository(data.tenants.map(tenantFromSeed)),
  );
  const resortRepository = db ? new PostgresResortRepository(db) : new InMemoryResortRepository(data.resorts.map(resortFromSeed));
  const exactRoomPolicies = db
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
  const ingestAnalyticsEvents = new IngestAnalyticsEvents(db ? new PostgresEventSink(db) : new InMemoryEventSink());
  const getFloorPlan = new GetFloorPlan(tenantDirectory, resortRepository, hasher);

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
    ],
    controllers: [ResortsController, AvailabilityController, FloorPlansController, HandoffController, ShareController],
    // Exposed for tests and scripts.
    services: { getSceneManifest, getPublicResort, searchAvailability, availabilityCache },
  };
}

export type Container = ReturnType<typeof createContainer>;
