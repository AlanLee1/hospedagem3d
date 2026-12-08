import { DomainValidationError } from './domain-error.js';

export const MAX_WALKING_MINUTES = 120;

/** Walking time in whole minutes from a room to a point of interest. */
export class WalkingDistance {
  private constructor(readonly minutes: number) {}

  static ofMinutes(minutes: number): WalkingDistance {
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > MAX_WALKING_MINUTES) {
      throw DomainValidationError.single('WALKING_MINUTES_INVALID', `Minutos de caminhada devem ser inteiros de 0 a ${MAX_WALKING_MINUTES}.`);
    }
    return new WalkingDistance(minutes);
  }

  isWithin(thresholdMinutes: number): boolean {
    return this.minutes <= thresholdMinutes;
  }
}
