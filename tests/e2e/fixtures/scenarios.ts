/**
 * Cenários canônicos de busca (estrategia.md 4.2) no formato da URL do apps/guest.
 *
 * Desvio registrado: o mock do build estático só responde às buscas gravadas da API
 * (apps/guest/src/mocks/fixtures/api-recording.searches.json), todas em 2027-01-10 → 2027-01-14.
 * Por isso, contra o mock, as datas são fixas. Contra o compose (E2E_BASE_URL), o FakeBookingEngine
 * aceita datas relativas e estes cenários passam a usar D+30 (pendência para S1).
 */
export const SLUG = 'resort-demo';

export interface StayScenario {
  id: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
}

export const DS01: StayScenario = { id: 'DS-01', checkIn: '2027-01-10', checkOut: '2027-01-14', adults: 2, childrenAges: [] };
export const DS02: StayScenario = { id: 'DS-02', checkIn: '2027-01-10', checkOut: '2027-01-14', adults: 2, childrenAges: [4, 9] };

export const DS03: StayScenario = { id: 'DS-03', checkIn: '2027-01-10', checkOut: '2027-01-12', adults: 2, childrenAges: [0, 17] };
export const DS06: StayScenario = { id: 'DS-06', checkIn: '2027-01-10', checkOut: '2027-01-14', adults: 6, childrenAges: [3, 5, 8, 11] };

/** Quarto livre conhecido em DS-01/DS-02 no seed atual (bloco A, 3º andar, Suíte Master). */
export const FREE_ROOM = { number: 'A-403', floorLabel: '3º', floorId: 'a-f4' } as const;

export function resortUrl(s: StayScenario, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams({ checkIn: s.checkIn, checkOut: s.checkOut, adults: String(s.adults) });
  if (s.childrenAges.length) p.set('childrenAges', s.childrenAges.join(','));
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return `/${SLUG}?${p.toString().replace(/%2C/g, ',')}`;
}
