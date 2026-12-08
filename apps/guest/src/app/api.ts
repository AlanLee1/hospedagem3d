import { createGuestApi, type GuestApi } from '@resort3d/api-client';
import { config } from '../config';

type Scenario = Parameters<typeof createGuestApi>[0]['fakeEngineScenario'];
const SCENARIOS = ['ok', 'slow', 'down', 'invalid', 'sold-out'];

/** In mock builds `?mockScenario=sold-out|down|…` drives the recorded FakeBookingEngine scenarios (demo/e2e). */
export function createApi(search: string = typeof location === 'undefined' ? '' : location.search): GuestApi {
  const scenario = new URLSearchParams(search).get('mockScenario');
  return createGuestApi({
    baseUrl: config.apiBaseUrl,
    ...(config.mock && scenario && SCENARIOS.includes(scenario) ? { fakeEngineScenario: scenario as Scenario } : {}),
  });
}
