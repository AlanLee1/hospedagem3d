import { describe, expect, it, vi } from 'vitest';
import { BookingEngineError, type BookingEngineGateway } from '../../../shared/booking-engine/booking-engine.gateway.js';
import { SelectionConflictError } from '../../../shared/application/errors.js';
import { Money, tenantId } from '../../../shared/kernel/index.js';
import { ExactRoomPolicy } from '../domain/exact-room-policy.js';
import { CreateCheckoutHandoff } from './create-checkout-handoff.js';
import type { HandoffResortPort, StayQuote, StayQuotePort } from './ports/handoff-ports.js';

const CAT = '445f08b4-2448-5087-8713-7188a9dc1bbc';
const ROOM = '603e98d1-6472-54ab-bf19-793bf62ea409';
const T = tenantId('0b1d8d4e-1f0a-5c7e-9a53-4f5d2a2b9c11');
const now = new Date('2026-12-07T15:00:00Z');
const input = { selection: { categoryId: CAT, boardType: 'breakfast' }, search: { checkIn: '2027-01-10', checkOut: '2027-01-14', occupancy: { adults: 2 } } };

const resorts: HandoffResortPort = {
  forResort: async (slug) => ({ tenantId: T, resortId: 'r1', slug, currency: 'BRL', timezone: 'America/Sao_Paulo', categories: [{ id: CAT, boardTypes: ['breakfast'] }], rooms: [{ roomId: ROOM, categoryId: CAT }] }),
};
const free: StayQuote = { stale: false, categories: [{ categoryId: CAT, available: true, offers: [{ boardType: 'breakfast' }] }], rooms: [{ roomId: ROOM, available: true }] };

function build(opts: { quote?: StayQuote | Error; exact?: ExactRoomPolicy; exactSupported?: boolean } = {}) {
  const buildCheckoutLink = vi.fn(async (..._args: unknown[]) => ({ checkoutUrl: 'https://engine.test/c', expiresAt: new Date('2026-12-07T15:30:00Z') }));
  const engine = {
    searchAvailability: vi.fn(),
    buildCheckoutLink,
    capabilities: () => ({ exactRoomSupported: opts.exactSupported ?? true, childAgesSupported: true, boardTypesSupported: true }),
  } as unknown as BookingEngineGateway;
  const quotes: StayQuotePort = { forStay: async () => { if (opts.quote instanceof Error) throw opts.quote; return opts.quote ?? free; } };
  const policies = { forResort: async () => opts.exact ?? ExactRoomPolicy.inactive() };
  return { useCase: new CreateCheckoutHandoff(resorts, quotes, policies, engine, { now: () => now }), buildCheckoutLink };
}

describe('CreateCheckoutHandoff', () => {
  it('asks the engine for the link of the selection and returns it with its expiry', async () => {
    const { useCase, buildCheckoutLink } = build();
    expect(await useCase.execute('resort-demo', input)).toEqual({ checkoutUrl: 'https://engine.test/c', expiresAt: '2026-12-07T15:30:00.000Z' });
    expect(buildCheckoutLink.mock.calls[0]![1]).toEqual({ categoryId: CAT, boardType: 'breakfast' });
  });

  it('sends the exact room only when the policy is active and the engine supports it', async () => {
    const withRoom = { ...input, selection: { ...input.selection, roomId: ROOM } };
    const ok = build({ exact: ExactRoomPolicy.active(Money.of(0, 'BRL')) });
    await ok.useCase.execute('x', withRoom);
    expect(ok.buildCheckoutLink.mock.calls[0]![1]).toMatchObject({ roomId: ROOM });
    for (const denied of [build(), build({ exact: ExactRoomPolicy.active(Money.of(0, 'BRL')), exactSupported: false })]) {
      await expect(denied.useCase.execute('x', withRoom)).rejects.toMatchObject({ code: 'EXACT_ROOM_NOT_ALLOWED' });
      expect(denied.buildCheckoutLink).not.toHaveBeenCalled();
    }
  });

  it('conflicts (409) when the category, board or room is no longer free', async () => {
    const soldOut = { ...free, categories: [{ categoryId: CAT, available: false, offers: [] }] };
    const roomTaken = { ...free, rooms: [{ roomId: ROOM, available: false }] };
    const exact = ExactRoomPolicy.active(Money.of(0, 'BRL'));
    const cases = [
      build({ quote: soldOut }),
      build({ quote: { ...free, categories: [{ categoryId: CAT, available: true, offers: [{ boardType: 'half-board' }] }] } }),
      build({ quote: { ...free, categories: [] } }),
    ];
    for (const c of cases) await expect(c.useCase.execute('x', input)).rejects.toBeInstanceOf(SelectionConflictError);
    const taken = build({ quote: roomTaken, exact });
    await expect(taken.useCase.execute('x', { ...input, selection: { ...input.selection, roomId: ROOM } })).rejects.toBeInstanceOf(SelectionConflictError);
    expect(taken.buildCheckoutLink).not.toHaveBeenCalled();
  });

  it('never goes to checkout on a stale quote, and passes engine failures on untouched', async () => {
    const stale = build({ quote: { ...free, stale: true } });
    await expect(stale.useCase.execute('x', input)).rejects.toMatchObject({ failure: 'unavailable' });
    expect(stale.buildCheckoutLink).not.toHaveBeenCalled();
    const down = build({ quote: new BookingEngineError('timeout', 'x') });
    await expect(down.useCase.execute('x', input)).rejects.toMatchObject({ failure: 'timeout' });
  });

  it('rejects a stay in the past before calling the engine', async () => {
    const past = build();
    await expect(past.useCase.execute('x', { ...input, search: { ...input.search, checkIn: '2026-12-01', checkOut: '2026-12-03' } })).rejects.toThrow();
    expect(past.buildCheckoutLink).not.toHaveBeenCalled();
  });
});
