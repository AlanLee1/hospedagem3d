import {
  BookingEngineError,
  type AvailabilityResult,
  type BookingEngineCapabilities,
  type BookingEngineGateway,
  type CheckoutLink,
  type EngineCallOptions,
  type EngineSelection,
  type EngineStaySearch,
  type ResortRef,
} from './booking-engine.gateway.js';

export interface ResilienceOptions {
  /** Abort a call after this many milliseconds. */
  readonly timeoutMs: number;
  /** Extra attempts for idempotent calls after an `unavailable` failure. */
  readonly retries: number;
  /** Wait before retry n is backoffMs × 2^(n−1). */
  readonly backoffMs: number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Decorator that adds a short timeout to every call and retries (with exponential backoff)
 * only the idempotent search, only on `unavailable`. Timeouts and invalid data are not retried.
 */
export class ResilientBookingEngineGateway implements BookingEngineGateway {
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    private readonly inner: BookingEngineGateway,
    private readonly options: ResilienceOptions,
  ) {
    this.sleep = options.sleep ?? defaultSleep;
  }

  async searchAvailability(resort: ResortRef, search: EngineStaySearch): Promise<AvailabilityResult> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.withTimeout((opts) => this.inner.searchAvailability(resort, search, opts));
      } catch (error) {
        const retryable = error instanceof BookingEngineError && error.failure === 'unavailable';
        if (!retryable || attempt >= this.options.retries) throw error;
        await this.sleep(this.options.backoffMs * 2 ** attempt);
      }
    }
  }

  buildCheckoutLink(resort: ResortRef, selection: EngineSelection, search: EngineStaySearch): Promise<CheckoutLink> {
    return this.withTimeout((opts) => this.inner.buildCheckoutLink(resort, selection, search, opts));
  }

  capabilities(resort: ResortRef): BookingEngineCapabilities {
    return this.inner.capabilities(resort);
  }

  private async withTimeout<T>(call: (options: EngineCallOptions) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new BookingEngineError('timeout', `Motor de reservas não respondeu em ${this.options.timeoutMs} ms.`));
      }, this.options.timeoutMs);
    });
    try {
      return await Promise.race([call({ signal: controller.signal }), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
