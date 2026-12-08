import { Money, parseBoardType } from '../../kernel/index.js';
import {
  BookingEngineError,
  type AvailabilityResult,
  type BookingEngineCapabilities,
  type BookingEngineGateway,
  type CheckoutLink,
  type EngineCallOptions,
  type EngineCategoryAvailability,
  type EngineRate,
  type EngineSelection,
  type EngineStaySearch,
  type ResortRef,
} from '../booking-engine.gateway.js';
import { FakeEngineHttpError, type FakeEngineServer, type RawQuote, type RawRate, type RawSearchRequest } from './fake-engine-server.js';

/**
 * Adapter for the fake engine. Like a real adapter it translates the engine's raw payload
 * and rejects anything invalid: a missing or negative price becomes `invalid-response`,
 * never a made-up number.
 */
export class FakeBookingEngine implements BookingEngineGateway {
  constructor(private readonly server: FakeEngineServer) {}

  async searchAvailability(resort: ResortRef, search: EngineStaySearch, options?: EngineCallOptions): Promise<AvailabilityResult> {
    const raw = await this.call(() => this.server.search(toRawRequest(resort, search), options?.signal));
    return toAvailability(raw, resort, search.stay.nights);
  }

  async buildCheckoutLink(resort: ResortRef, selection: EngineSelection, search: EngineStaySearch, options?: EngineCallOptions): Promise<CheckoutLink> {
    const raw = await this.call(() =>
      this.server.checkoutLink(
        { ...toRawRequest(resort, search), room_type: selection.categoryId, rate_plan: selection.boardType, ...(selection.roomId ? { room: selection.roomId } : {}) },
        options?.signal,
      ),
    );
    const expiresAt = new Date(raw.expires_at);
    if (!raw.url.startsWith('https://') || Number.isNaN(expiresAt.getTime())) {
      throw new BookingEngineError('invalid-response', 'Link de checkout inválido.');
    }
    return { checkoutUrl: raw.url, expiresAt };
  }

  capabilities(resort: ResortRef): BookingEngineCapabilities {
    return { ...this.server.hotel(resort.resortId).fakeEngine.capabilities };
  }

  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof FakeEngineHttpError) {
        throw new BookingEngineError('unavailable', `Motor respondeu HTTP ${error.status}.`);
      }
      throw new BookingEngineError('unavailable', 'Falha de comunicação com o motor.');
    }
  }
}

function toRawRequest(resort: ResortRef, search: EngineStaySearch): RawSearchRequest {
  return {
    hotel_code: resort.resortId,
    checkin: search.stay.checkIn.toString(),
    checkout: search.stay.checkOut.toString(),
    adults: search.occupancy.adults,
    children_ages: [...search.occupancy.childrenAges],
  };
}

function invalid(reason: string): never {
  throw new BookingEngineError('invalid-response', `Resposta inválida do motor: ${reason}.`);
}

function toAvailability(raw: RawQuote, resort: ResortRef, nights: number): AvailabilityResult {
  if (raw.currency !== resort.currency) invalid(`moeda ${raw.currency} diferente de ${resort.currency}`);
  const quotedAt = new Date(raw.quoted_at);
  if (Number.isNaN(quotedAt.getTime())) invalid('quoted_at ausente');
  const categories: EngineCategoryAvailability[] = raw.categories.map((c) => ({
    categoryId: c.category_code,
    availableRoomIds: [...c.free_rooms],
    rates: c.rates.map((r) => toRate(r, raw.currency, nights)),
  }));
  return { currency: raw.currency, quotedAt, categories };
}

function toRate(raw: RawRate, currency: string, nights: number): EngineRate {
  let boardType;
  try {
    boardType = parseBoardType(raw.board);
  } catch {
    invalid(`regime desconhecido "${raw.board}"`);
  }
  if (raw.nights.length !== nights) invalid('quantidade de noites diferente da busca');
  const price = (value: number | null): Money => {
    if (value === null || !Number.isSafeInteger(value) || value < 0) invalid('preço ausente, fracionado ou negativo');
    return Money.of(value, currency);
  };
  const nightly = raw.nights.map((n) => price(n.price));
  const total = price(raw.total);
  const sum = nightly.reduce((acc, m) => acc + m.amount, 0);
  if (sum !== total.amount) invalid('total diferente da soma das noites');
  return { boardType, nightly, total };
}
