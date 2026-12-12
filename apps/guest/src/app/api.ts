import { createGuestApi, type GuestApi } from '@resort3d/api-client';
import { config } from '../config';

type Scenario = Parameters<typeof createGuestApi>[0]['fakeEngineScenario'];
const SCENARIOS = ['ok', 'slow', 'down', 'invalid', 'sold-out'];

/**
 * In mock builds `?mockScenario=sold-out|down|…` drives the recorded FakeBookingEngine scenarios (demo/e2e) and
 * `?mockHandoff=…` does it for the checkout link only (the search keeps working, so the summary can be reached).
 */
export function createApi(search: string = typeof location === 'undefined' ? '' : location.search): GuestApi {
  const params = new URLSearchParams(search);
  const pick = (key: string): Scenario | undefined => {
    const value = params.get(key);
    return config.mock && value && SCENARIOS.includes(value) ? (value as Scenario) : undefined;
  };
  const scenario = pick('mockScenario');
  const api = createGuestApi({ baseUrl: config.apiBaseUrl, ...(scenario ? { fakeEngineScenario: scenario } : {}) });
  const handoff = pick('mockHandoff');
  if (!handoff) return api;
  const forHandoff = createGuestApi({ baseUrl: config.apiBaseUrl, fakeEngineScenario: handoff });
  return { ...api, createCheckoutHandoff: forHandoff.createCheckoutHandoff };
}
