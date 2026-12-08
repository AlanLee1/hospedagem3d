import { IssueCollector } from './domain-error.js';

export const MAX_ADULTS = 10;
export const MAX_CHILDREN = 6;
export const MAX_CHILD_AGE = 17;

/** Adults (≥ 1) plus the age of each child (integers 0–17). */
export class Occupancy {
  private constructor(
    readonly adults: number,
    readonly childrenAges: readonly number[],
  ) {}

  static create(adults: number, childrenAges: readonly number[] = []): Occupancy {
    const issues = new IssueCollector();
    if (!Number.isInteger(adults) || adults < 1) {
      issues.add('ADULTS_MIN', 'É preciso ao menos 1 adulto.', '/adults');
    } else if (adults > MAX_ADULTS) {
      issues.add('ADULTS_MAX', `No máximo ${MAX_ADULTS} adultos por busca.`, '/adults');
    }
    if (childrenAges.length > MAX_CHILDREN) {
      issues.add('CHILDREN_MAX', `No máximo ${MAX_CHILDREN} crianças por busca.`, '/childrenAges');
    }
    childrenAges.forEach((age, index) => {
      if (!Number.isInteger(age) || age < 0 || age > MAX_CHILD_AGE) {
        issues.add('CHILD_AGE_OUT_OF_RANGE', `A idade da criança deve ser um inteiro de 0 a ${MAX_CHILD_AGE}.`, `/childrenAges/${index}`);
      }
    });
    issues.throwIfAny();
    return new Occupancy(adults, Object.freeze([...childrenAges]));
  }

  get children(): number {
    return this.childrenAges.length;
  }

  get guests(): number {
    return this.adults + this.children;
  }

  /** Order-independent key: [4, 9] and [9, 4] are the same occupancy. */
  key(): string {
    return `${this.adults}a_${[...this.childrenAges].sort((a, b) => a - b).join('-')}`;
  }

  toJSON(): { adults: number; childrenAges: number[] } {
    return { adults: this.adults, childrenAges: [...this.childrenAges] };
  }
}
