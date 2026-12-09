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
