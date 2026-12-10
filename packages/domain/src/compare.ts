import { MAX_COMPARED } from './room-states';

/** Adds or removes a room from the comparison (order = badge position); a 4th room is ignored. */
export function toggleCompared(ids: readonly string[], roomId: string): string[] {
  if (ids.includes(roomId)) return ids.filter((id) => id !== roomId);
  return ids.length >= MAX_COMPARED ? [...ids] : [...ids, roomId];
}

export type PriceComparison =
  | { readonly kind: 'cheapest' }
  | { readonly kind: 'same' }
  | { readonly kind: 'more'; readonly difference: number };

/**
 * C2 CompareView: the base is the lowest value (tie: the first). null = column outside the calculation.
 * The difference between two C3 amounts is the only price arithmetic of the frontend.
 */
export function compareAmounts(amounts: readonly (number | null)[]): (PriceComparison | null)[] {
  const known = amounts.filter((a): a is number => a !== null);
  if (known.length < 2) return amounts.map(() => null);
  const min = Math.min(...known);
  const base = amounts.indexOf(min);
  const allSame = known.every((a) => a === min);
  return amounts.map((a, i) => {
    if (a === null) return null;
    if (a !== min) return { kind: 'more', difference: a - min };
    return !allSame && i === base ? { kind: 'cheapest' } : { kind: 'same' };
  });
}
