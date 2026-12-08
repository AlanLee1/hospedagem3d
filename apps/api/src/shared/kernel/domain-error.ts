/** One broken rule. `pointer` is a JSON Pointer relative to the input that caused it. */
export interface DomainIssue {
  readonly code: string;
  readonly message: string;
  readonly pointer?: string;
}

/** Raised when an invariant is violated. Carries every issue found, not only the first. */
export class DomainValidationError extends Error {
  readonly issues: readonly DomainIssue[];

  constructor(issues: readonly DomainIssue[]) {
    super(issues.map((i) => `${i.code}: ${i.message}`).join('; '));
    this.name = 'DomainValidationError';
    this.issues = issues;
  }

  static single(code: string, message: string, pointer?: string): DomainValidationError {
    return new DomainValidationError([{ code, message, ...(pointer === undefined ? {} : { pointer }) }]);
  }

  /** Re-anchors issue pointers under a parent path, e.g. `/occupancy`. */
  prefixed(prefix: string): DomainValidationError {
    return new DomainValidationError(
      this.issues.map((i) => ({ ...i, pointer: `${prefix}${i.pointer ?? ''}` })),
    );
  }
}

/** Collects issues and throws once, so callers see all problems together. */
export class IssueCollector {
  private readonly issues: DomainIssue[] = [];

  add(code: string, message: string, pointer?: string): void {
    this.issues.push({ code, message, ...(pointer === undefined ? {} : { pointer }) });
  }

  addAll(error: DomainValidationError): void {
    this.issues.push(...error.issues);
  }

  /** Runs `fn`; a DomainValidationError it throws is collected (re-anchored under `prefix`). */
  attempt<T>(fn: () => T, prefix = ''): T | undefined {
    try {
      return fn();
    } catch (error) {
      if (error instanceof DomainValidationError) {
        this.addAll(prefix ? error.prefixed(prefix) : error);
        return undefined;
      }
      throw error;
    }
  }

  get hasIssues(): boolean {
    return this.issues.length > 0;
  }

  throwIfAny(): void {
    if (this.issues.length > 0) throw new DomainValidationError([...this.issues]);
  }
}
