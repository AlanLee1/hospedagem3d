import { AsyncLocalStorage } from 'node:async_hooks';
import type { FakeScenario } from '../booking-engine/fake/fake-scenario.js';

export interface RequestContext {
  traceId: string;
  tenantId?: string;
  /** Only set when FAKE_ENGINE_SCENARIOS=enabled and the request sent X-Fake-Engine-Scenario. */
  fakeScenario?: FakeScenario;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const requestContext = {
  run<T>(context: RequestContext, fn: () => T): T {
    return storage.run(context, fn);
  },
  current(): RequestContext | undefined {
    return storage.getStore();
  },
  setTenant(tenantId: string): void {
    const ctx = storage.getStore();
    if (ctx) ctx.tenantId = tenantId;
  },
};
