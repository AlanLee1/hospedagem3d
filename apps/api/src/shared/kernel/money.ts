import { DomainValidationError } from './domain-error.js';

/** Amount in minor units (cents) of an ISO 4217 currency. Never a float. */
export class Money {
  private constructor(
    readonly amount: number,
    readonly currency: string,
  ) {}

  static of(amount: number, currency: string): Money {
    if (!Number.isSafeInteger(amount)) {
      throw DomainValidationError.single('MONEY_NOT_INTEGER', 'O valor deve ser um inteiro em centavos.');
    }
    if (amount < 0) {
      throw DomainValidationError.single('MONEY_NEGATIVE', 'O valor não pode ser negativo.');
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw DomainValidationError.single('MONEY_CURRENCY_INVALID', 'Moeda deve ser um código ISO 4217.');
    }
    return new Money(amount, currency);
  }

  static zero(currency: string): Money {
    return Money.of(0, currency);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.amount + other.amount, this.currency);
  }

  /** Integer division rounding down, for averages. */
  divideFloor(divisor: number): Money {
    if (!Number.isInteger(divisor) || divisor <= 0) {
      throw DomainValidationError.single('MONEY_DIVISOR_INVALID', 'Divisor deve ser inteiro positivo.');
    }
    return Money.of(Math.floor(this.amount / divisor), this.currency);
  }

  compare(other: Money): number {
    this.assertSameCurrency(other);
    return this.amount - other.amount;
  }

  equals(other: Money): boolean {
    return this.amount === other.amount && this.currency === other.currency;
  }

  static min(values: readonly Money[]): Money | null {
    return values.reduce<Money | null>((acc, m) => (acc === null || m.compare(acc) < 0 ? m : acc), null);
  }

  toJSON(): { amount: number; currency: string } {
    return { amount: this.amount, currency: this.currency };
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw DomainValidationError.single('MONEY_CURRENCY_MISMATCH', `Moedas diferentes: ${this.currency} e ${other.currency}.`);
    }
  }
}
