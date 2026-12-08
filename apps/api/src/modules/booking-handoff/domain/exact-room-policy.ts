import { DomainValidationError, type Money } from '../../../shared/kernel/index.js';

/**
 * "Choose the exact room" upsell. Active only with a fee (may be zero) and only usable when
 * the resort's booking engine supports exact-room booking.
 */
export class ExactRoomPolicy {
  private constructor(
    readonly active: boolean,
    readonly fee: Money | null,
  ) {}

  static inactive(): ExactRoomPolicy {
    return new ExactRoomPolicy(false, null);
  }

  static active(fee: Money): ExactRoomPolicy {
    return new ExactRoomPolicy(true, fee);
  }

  static create(active: boolean, fee: Money | null): ExactRoomPolicy {
    if (active && fee === null) {
      throw DomainValidationError.single('EXACT_ROOM_FEE_REQUIRED', 'Política ativa precisa de taxa (pode ser zero).', '/fee');
    }
    return active ? ExactRoomPolicy.active(fee!) : ExactRoomPolicy.inactive();
  }

  /** Invariant of `Selection`: an exact room needs an active policy and an engine that supports it. */
  allowsExactRoom(engineSupportsExactRoom: boolean): boolean {
    return this.active && engineSupportsExactRoom;
  }

  assertExactRoomAllowed(engineSupportsExactRoom: boolean): void {
    if (!this.active) throw DomainValidationError.single('EXACT_ROOM_POLICY_INACTIVE', 'Este resort não vende quarto exato.', '/selection/roomId');
    if (!engineSupportsExactRoom) throw DomainValidationError.single('EXACT_ROOM_NOT_SUPPORTED', 'O motor de reservas não aceita quarto exato.', '/selection/roomId');
  }
}
