import {
  BookingEngineError,
  type AvailabilityResult,
  type BookingEngineCapabilities,
  type BookingEngineFailure,
  type BookingEngineGateway,
  type CheckoutLink,
  type EngineSelection,
  type EngineStaySearch,
  type ResortRef,
} from './booking-engine.gateway.js';

export interface CircuitBreakerOptions {
  /** Consecutive failures that open the circuit. */
  readonly failureThreshold: number;
  /** While open, calls fail at once; after this, one probe call is let through. */
  readonly openMs: number;
  readonly now?: () => number;
  /** Extra key part (fake-engine scenario in test mode, so one scenario never trips another). */
  readonly scope?: () => string;
}

interface Circuit {
  failures: number;
  openedAt: number | null;
  probing: boolean;
  lastFailure: BookingEngineFailure;
}

/**
 * Circuit breaker per resort (each resort has its own engine). Wraps the retrying gateway, so one
 * counted failure is a call that failed after its retries. An open circuit raises the same kind of
 * BookingEngineError as the last real failure, so the stale-cache fallback keeps working.
 * State is per process on purpose: it is a protection, not data (each serverless instance keeps one).
 */
export class CircuitBreakerBookingEngineGateway implements BookingEngineGateway {
  private readonly circuits = new Map<string, Circuit>();
  private readonly now: () => number;

  constructor(
    private readonly inner: BookingEngineGateway,
    private readonly options: CircuitBreakerOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  searchAvailability(resort: ResortRef, search: EngineStaySearch): Promise<AvailabilityResult> {
    return this.guard(resort, () => this.inner.searchAvailability(resort, search));
  }

  buildCheckoutLink(resort: ResortRef, selection: EngineSelection, search: EngineStaySearch): Promise<CheckoutLink> {
    return this.guard(resort, () => this.inner.buildCheckoutLink(resort, selection, search));
  }

  capabilities(resort: ResortRef): BookingEngineCapabilities {
    return this.inner.capabilities(resort);
  }

  private async guard<T>(resort: ResortRef, call: () => Promise<T>): Promise<T> {
    const key = `${resort.tenantId}:${resort.resortId}:${this.options.scope?.() ?? ''}`;
    const current = this.circuits.get(key);
    if (current && current.openedAt !== null) {
      if (current.probing || this.now() - current.openedAt < this.options.openMs) {
        throw new BookingEngineError(current.lastFailure, 'Motor de reservas em pausa após falhas seguidas (circuit breaker aberto).');
      }
      current.probing = true;
    }
    try {
      const result = await call();
      this.circuits.delete(key);
      return result;
    } catch (error) {
      const circuit = this.circuits.get(key);
      if (error instanceof BookingEngineError) {
        const failures = (circuit?.failures ?? 0) + 1;
        this.circuits.set(key, {
          failures,
          openedAt: failures >= this.options.failureThreshold ? this.now() : null,
          probing: false,
          lastFailure: error.failure,
        });
      } else if (circuit) {
        circuit.probing = false;
      }
      throw error;
    }
  }
}
