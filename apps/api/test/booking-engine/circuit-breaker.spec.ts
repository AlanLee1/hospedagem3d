import { describe, expect, it, vi } from 'vitest';
import { BookingEngineError, type BookingEngineGateway, type ResortRef } from '../../src/shared/booking-engine/booking-engine.gateway.js';
import { CircuitBreakerBookingEngineGateway } from '../../src/shared/booking-engine/circuit-breaker.js';

const resort = { tenantId: 't1', resortId: 'r1', slug: 's', currency: 'BRL' } as unknown as ResortRef;
const other = { ...resort, resortId: 'r2' } as ResortRef;
const search = {} as never;
const ok = { currency: 'BRL', quotedAt: new Date(), categories: [] };

function setup() {
  let now = 0;
  const call = vi.fn(async () => ok);
  const inner = { searchAvailability: call, buildCheckoutLink: vi.fn(), capabilities: vi.fn() } as unknown as BookingEngineGateway;
  const breaker = new CircuitBreakerBookingEngineGateway(inner, { failureThreshold: 3, openMs: 1000, now: () => now });
  return { breaker, call, advance: (ms: number) => (now += ms) };
}

const fail = async () => {
  throw new BookingEngineError('timeout', 'x');
};

describe('circuit breaker', () => {
  it('opens after consecutive failures, per resort, keeping the failure kind', async () => {
    const { breaker, call } = setup();
    call.mockImplementation(fail);
    for (let i = 0; i < 3; i++) await expect(breaker.searchAvailability(resort, search)).rejects.toThrow();
    await expect(breaker.searchAvailability(resort, search)).rejects.toMatchObject({ failure: 'timeout' });
    expect(call).toHaveBeenCalledTimes(3);
    call.mockImplementation(async () => ok);
    await expect(breaker.searchAvailability(other, search)).resolves.toBe(ok);
  });

  it('a success resets the count', async () => {
    const { breaker, call } = setup();
    call.mockImplementationOnce(fail).mockImplementationOnce(fail);
    for (let i = 0; i < 2; i++) await expect(breaker.searchAvailability(resort, search)).rejects.toThrow();
    await breaker.searchAvailability(resort, search);
    call.mockImplementationOnce(fail);
    await expect(breaker.searchAvailability(resort, search)).rejects.toThrow();
    await expect(breaker.searchAvailability(resort, search)).resolves.toBe(ok);
  });

  it('lets one probe through after the pause: success closes, failure reopens', async () => {
    const { breaker, call, advance } = setup();
    call.mockImplementation(fail);
    for (let i = 0; i < 3; i++) await expect(breaker.searchAvailability(resort, search)).rejects.toThrow();
    advance(1000);
    await expect(breaker.searchAvailability(resort, search)).rejects.toThrow();
    await expect(breaker.searchAvailability(resort, search)).rejects.toThrow();
    expect(call).toHaveBeenCalledTimes(4);
    advance(1000);
    call.mockImplementation(async () => ok);
    await expect(breaker.searchAvailability(resort, search)).resolves.toBe(ok);
    await expect(breaker.searchAvailability(resort, search)).resolves.toBe(ok);
  });
});
