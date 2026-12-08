import { describe, expect, it } from 'vitest';
import { DomainValidationError, Money } from '../../../shared/kernel/index.js';
import { ExactRoomPolicy } from './exact-room-policy.js';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues[0]!.code;
    throw e;
  }
  return null;
};

describe('ExactRoomPolicy', () => {
  it('requires a fee when active (zero is allowed)', () => {
    expect(code(() => ExactRoomPolicy.create(true, null))).toBe('EXACT_ROOM_FEE_REQUIRED');
    expect(ExactRoomPolicy.create(true, Money.of(0, 'BRL')).fee!.amount).toBe(0);
    expect(ExactRoomPolicy.create(false, Money.of(5000, 'BRL'))).toMatchObject({ active: false, fee: null });
  });
  it('allows an exact room only with active policy AND engine support', () => {
    const active = ExactRoomPolicy.active(Money.of(15000, 'BRL'));
    expect(active.allowsExactRoom(true)).toBe(true);
    expect(active.allowsExactRoom(false)).toBe(false);
    expect(ExactRoomPolicy.inactive().allowsExactRoom(true)).toBe(false);
    expect(() => active.assertExactRoomAllowed(true)).not.toThrow();
    expect(code(() => active.assertExactRoomAllowed(false))).toBe('EXACT_ROOM_NOT_SUPPORTED');
    expect(code(() => ExactRoomPolicy.inactive().assertExactRoomAllowed(true))).toBe('EXACT_ROOM_POLICY_INACTIVE');
  });
});
