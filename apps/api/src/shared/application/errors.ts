/** Application-level failures shared by every module. Mapped to Problem Details by the HTTP adapter. */

/** A backing service cannot be reached. `cause` is for logs only and never leaves the API. */
export class DependencyUnavailableError extends Error {
  constructor(readonly dependency: string, cause: Error) {
    super(`${dependency} unavailable: ${cause.message}`, { cause });
    this.name = 'DependencyUnavailableError';
  }
}

export class NotFoundError extends Error {
  constructor(
    readonly resource: string,
    readonly identifier: string,
  ) {
    super(`${resource} "${identifier}" não encontrado.`);
    this.name = 'NotFoundError';
  }
}

/** The guest's choice no longer holds (sold out, policy changed). Mapped to 409 Conflict. */
export class SelectionConflictError extends Error {
  constructor(
    readonly code: 'SELECTION_UNAVAILABLE' | 'EXACT_ROOM_NOT_ALLOWED',
    message: string,
    readonly pointer: string,
  ) {
    super(message);
    this.name = 'SelectionConflictError';
  }
}

/** No valid credential (missing, expired, wrong issuer or audience…). Mapped to 401. `reason` is for logs only. */
export class AuthenticationError extends Error {
  constructor(readonly reason: string) {
    super(`authentication failed: ${reason}`);
    this.name = 'AuthenticationError';
  }
}

/** Authenticated, but the role may not do this. Mapped to 403. */
export class ForbiddenError extends Error {
  constructor(readonly role: string) {
    super(`role "${role}" not allowed`);
    this.name = 'ForbiddenError';
  }
}

/**
 * The request is well formed but conflicts with the current state (blocking publication issues,
 * engine without exact-room support…). Mapped to 409 with type `urn:resort3d:problem:<code>`.
 */
export class ConflictError extends Error {
  constructor(
    /** kebab-case, becomes the problem type. */
    readonly code: string,
    message: string,
    readonly issues: ReadonlyArray<{ readonly pointer: string; readonly code: string; readonly message: string }> = [],
  ) {
    super(message);
    this.name = 'ConflictError';
  }
}

/** Source of new identifiers (UUID). A port so use cases stay deterministic in tests. */
export interface IdGenerator {
  next(): string;
}
