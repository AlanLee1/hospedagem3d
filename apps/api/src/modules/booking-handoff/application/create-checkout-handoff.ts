import { SelectionConflictError } from '../../../shared/application/errors.js';
import type { Clock } from '../../../shared/application/clock.js';
import {
  BookingEngineError,
  type BookingEngineGateway,
  type EngineSelection,
  type ResortRef,
} from '../../../shared/booking-engine/booking-engine.gateway.js';
import { CalendarDate } from '../../../shared/kernel/index.js';
import { HandoffSelection, type HandoffInput } from '../domain/handoff-selection.js';
import type { ExactRoomPolicyRepository } from './ports/exact-room-policy-repository.js';
import type { HandoffResortPort, StayQuotePort } from './ports/handoff-ports.js';

/** Mirrors C3 `CheckoutLink`. */
export interface CheckoutLinkDto {
  checkoutUrl: string;
  expiresAt: string;
}

/**
 * CreateCheckoutHandoff: validates the selection against the resort, checks it is still
 * available, applies the exact-room policy and asks the engine for the checkout link.
 * No price is read or invented here and the link is never logged: it may carry the stay.
 */
export class CreateCheckoutHandoff {
  constructor(
    private readonly resorts: HandoffResortPort,
    private readonly quotes: StayQuotePort,
    private readonly policies: ExactRoomPolicyRepository,
    private readonly engine: BookingEngineGateway,
    private readonly clock: Clock,
  ) {}

  async execute(slug: string, input: HandoffInput): Promise<CheckoutLinkDto> {
    const resort = await this.resorts.forResort(slug);
    const choice = HandoffSelection.create(input, resort);
    choice.stay.assertNotInPast(CalendarDate.today(this.clock.now(), resort.timezone));

    const ref: ResortRef = { tenantId: resort.tenantId, resortId: resort.resortId, slug: resort.slug, currency: resort.currency };
    if (choice.roomId !== undefined) {
      const policy = await this.policies.forResort(resort.tenantId, resort.resortId);
      if (!policy.allowsExactRoom(this.engine.capabilities(ref).exactRoomSupported)) {
        throw new SelectionConflictError('EXACT_ROOM_NOT_ALLOWED', 'Este resort não vende quarto exato agora.', '/selection/roomId');
      }
    }

    const quote = await this.quotes.forStay(slug, {
      checkIn: choice.stay.checkIn.toString(),
      checkOut: choice.stay.checkOut.toString(),
      occupancy: choice.occupancy.toJSON(),
    });
    if (quote.stale) throw new BookingEngineError('unavailable', 'Disponibilidade só em cache: não é seguro enviar ao checkout.');
    const category = quote.categories.find((c) => c.categoryId === choice.categoryId);
    const roomFree = choice.roomId === undefined || quote.rooms.some((r) => r.roomId === choice.roomId && r.available);
    if (!category?.available || !category.offers.some((o) => o.boardType === choice.boardType) || !roomFree) {
      throw new SelectionConflictError('SELECTION_UNAVAILABLE', 'A seleção não está mais disponível.', '/selection');
    }

    const selection: EngineSelection = { categoryId: choice.categoryId, boardType: choice.boardType, ...(choice.roomId ? { roomId: choice.roomId } : {}) };
    const link = await this.engine.buildCheckoutLink(ref, selection, { stay: choice.stay, occupancy: choice.occupancy });
    return { checkoutUrl: link.checkoutUrl, expiresAt: link.expiresAt.toISOString() };
  }
}
