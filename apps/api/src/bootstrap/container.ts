import { createHash } from 'node:crypto';
import { InMemoryEventSink, IngestAnalyticsEvents } from '../modules/analytics/index.js';
import {
  AvailabilityController,
  InMemoryAvailabilityCache,
  SearchAvailability,
  type ExactRoomPolicyPort,
  type RoomInventoryPort,
} from '../modules/availability/index.js';
import { GetExactRoomPolicy, InMemoryExactRoomPolicyRepository, exactRoomPolicyFromSeed } from '../modules/booking-handoff/index.js';
import {
  GetPublicResort,
  GetResortInventory,
  GetSceneManifest,
  InMemoryResortRepository,
  ResortsController,
  resortFromSeed,
  type BookingInfoPort,
  type ContentHasher,
  type TenantDirectory,
} from '../modules/catalog/index.js';
import { InMemoryTenantRepository, ResolveTenant, tenantFromSeed } from '../modules/tenancy/index.js';
import { seed as defaultSeed, type Seed } from '../seed/index.js';
import { systemClock, type Clock } from '../shared/application/clock.js';
import type { BookingEngineGateway } from '../shared/booking-engine/booking-engine.gateway.js';
import { FakeBookingEngine } from '../shared/booking-engine/fake/fake-booking-engine.js';
import { FakeEngineServer } from '../shared/booking-engine/fake/fake-engine-server.js';
import { ResilientBookingEngineGateway } from '../shared/booking-engine/resilient-booking-engine.js';
import { JsonLogger, type LogSink } from '../shared/http/json-logger.js';
import { requestContext } from '../shared/http/request-context.js';
import { tenantId } from '../shared/kernel/index.js';
import type { AppConfig } from './config.js';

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
  const engine: BookingEngineGateway = new ResilientBookingEngineGateway(new FakeBookingEngine(fakeServer), {
    ...config.bookingEngine,
    ...(overrides.sleep ? { sleep: overrides.sleep } : {}),
  });

  // Modules.
  const resolveTenant = new ResolveTenant(new InMemoryTenantRepository(data.tenants.map(tenantFromSeed)));
  const resortRepository = new InMemoryResortRepository(data.resorts.map(resortFromSeed));
  const getExactRoomPolicy = new GetExactRoomPolicy(new InMemoryExactRoomPolicyRepository(data.resorts.map(exactRoomPolicyFromSeed)));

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

  const roomInventory: RoomInventoryPort = {
    async forResort(slug) {
      const inv = await getResortInventory.execute(slug);
      return { ...inv, tenantId: tenantId(inv.tenantId) };
    },
  };
  const exactRoomPolicy: ExactRoomPolicyPort = { forResort: (t, r) => getExactRoomPolicy.execute(t, r) };
  const availabilityCache = new InMemoryAvailabilityCache({
    ...config.availabilityCache,
    now: () => clock.now().getTime(),
    namespace: () => requestContext.current()?.fakeScenario ?? '',
  });
  const searchAvailability = new SearchAvailability(roomInventory, engine, availabilityCache, exactRoomPolicy, clock);
  const ingestAnalyticsEvents = new IngestAnalyticsEvents(new InMemoryEventSink());

  const readiness: ReadinessCheck[] = [
    { name: 'catalog', check: async () => ({ ok: data.resorts.length > 0, detail: `${data.resorts.length} resorts` }) },
    { name: 'booking-engine', check: async () => ({ ok: true, detail: 'fake' }) },
  ];

  return {
    config,
    logger,
    readiness,
    providers: [
      { provide: GetPublicResort, useValue: getPublicResort },
      { provide: GetSceneManifest, useValue: getSceneManifest },
      { provide: SearchAvailability, useValue: searchAvailability },
      { provide: IngestAnalyticsEvents, useValue: ingestAnalyticsEvents },
    ],
    controllers: [ResortsController, AvailabilityController],
    // Exposed for tests and scripts.
    services: { getSceneManifest, getPublicResort, searchAvailability, availabilityCache },
  };
}

export type Container = ReturnType<typeof createContainer>;
